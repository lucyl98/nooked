"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type {
  Board,
  BoardItem,
  Comment,
  ItemContent,
  ItemType,
  PresenceUser,
  Profile,
  Reaction,
} from "@/lib/types";
import { NOTE_COLORS, SWATCH_PRESETS, randomTilt } from "@/lib/palette";
import { downscaleImage } from "@/lib/image";
import Toolbar, { type Tool } from "./Toolbar";
import TopBar from "./TopBar";
import ItemFrame from "./ItemFrame";
import CursorLayer, { type LiveCursor } from "./CursorLayer";

const MIN_SCALE = 0.25;
const MAX_SCALE = 2.5;
const HISTORY_LIMIT = 100;

/** one reversible edit made by this user, for local undo/redo */
type HistoryEntry =
  | { kind: "create"; item: BoardItem }
  | { kind: "delete"; item: BoardItem }
  | { kind: "update"; before: BoardItem; after: BoardItem };

type Props = {
  board: Board;
  initialItems: BoardItem[];
  initialReactions: Reaction[];
  initialComments: Comment[];
  memberProfiles: Profile[];
  me: Profile;
  /** dev-only: skip all Supabase (no auth/persist/realtime); photos become
   *  local object URLs. Used by the /dev-board route for offline UI testing. */
  demo?: boolean;
};

export default function BoardCanvas({
  board,
  initialItems,
  initialReactions,
  initialComments,
  memberProfiles,
  me,
  demo = false,
}: Props) {
  const supabase = useMemo(() => createClient(), []);

  // ---- state --------------------------------------------------------------
  const [items, setItems] = useState<Record<string, BoardItem>>(() =>
    Object.fromEntries(initialItems.map((i) => [i.id, i]))
  );
  const [zOrder, setZOrder] = useState<string[]>(() =>
    [...initialItems]
      .sort((a, b) => a.z_order - b.z_order)
      .map((i) => i.id)
  );
  const [reactions, setReactions] = useState<Reaction[]>(initialReactions);
  const [comments, setComments] = useState<Comment[]>(initialComments);
  const [tool, setTool] = useState<Tool>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [popover, setPopover] = useState<{
    id: string;
    kind: "comments" | "reactions";
  } | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const [cursors, setCursors] = useState<Record<string, LiveCursor>>({});
  const [online, setOnline] = useState<PresenceUser[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [pickHint, setPickHint] = useState<string | null>(null);
  const [cutting, setCutting] = useState(false);
  const [past, setPast] = useState<HistoryEntry[]>([]);
  const [future, setFuture] = useState<HistoryEntry[]>([]);

  const viewportRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const panSession = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  // all pointers currently pressed on the bare canvas (for pinch detection)
  const activePointers = useRef<Map<number, { x: number; y: number }>>(
    new Map()
  );
  const pinchSession = useRef<{
    startDist: number;
    startScale: number;
    startViewX: number;
    startViewY: number;
    startMidX: number; // midpoint in element coords at pinch start
    startMidY: number;
  } | null>(null);
  const lastCursorSent = useRef(0);
  const lastItemSent = useRef(0);

  const profilesById = useMemo(() => {
    const map: Record<string, Profile> = {};
    for (const p of memberProfiles) map[p.id] = p;
    map[me.id] = me;
    return map;
  }, [memberProfiles, me]);

  // ---- realtime channel -----------------------------------------------------
  useEffect(() => {
    if (demo) return; // offline dev mode: no realtime
    const channel = supabase.channel(`board:${board.id}`, {
      config: { presence: { key: me.id }, broadcast: { self: false } },
    });
    channelRef.current = channel;

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<PresenceUser>();
        const users = Object.values(state).flat();
        setOnline(users);
        // drop cursors of users who left
        setCursors((prev) => {
          const ids = new Set(users.map((u) => u.user_id));
          return Object.fromEntries(
            Object.entries(prev).filter(([id]) => ids.has(id))
          );
        });
      })
      .on("broadcast", { event: "cursor" }, ({ payload }) => {
        const c = payload as LiveCursor;
        setCursors((prev) => ({ ...prev, [c.user_id]: c }));
      })
      .on("broadcast", { event: "item-upsert" }, ({ payload }) => {
        const item = payload.item as BoardItem;
        setItems((prev) => ({ ...prev, [item.id]: item }));
        setZOrder((prev) =>
          prev.includes(item.id) ? prev : [...prev, item.id]
        );
      })
      .on("broadcast", { event: "item-delete" }, ({ payload }) => {
        removeItemLocal(payload.id as string);
      })
      .on("broadcast", { event: "reaction-add" }, ({ payload }) => {
        const r = payload.reaction as Reaction;
        setReactions((prev) =>
          prev.some((x) => x.id === r.id) ? prev : [...prev, r]
        );
      })
      .on("broadcast", { event: "reaction-remove" }, ({ payload }) => {
        setReactions((prev) => prev.filter((r) => r.id !== payload.id));
      })
      .on("broadcast", { event: "comment-add" }, ({ payload }) => {
        const c = payload.comment as Comment;
        setComments((prev) =>
          prev.some((x) => x.id === c.id) ? prev : [...prev, c]
        );
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            user_id: me.id,
            name: me.display_name,
            color: me.color,
          } satisfies PresenceUser);
        }
      });

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board.id, me.id]);

  function broadcast(event: string, payload: Record<string, unknown>) {
    channelRef.current?.send({ type: "broadcast", event, payload });
  }

  // ---- coordinate helpers ---------------------------------------------------
  const screenToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const rect = viewportRef.current!.getBoundingClientRect();
      return {
        x: (clientX - rect.left - view.x) / view.scale,
        y: (clientY - rect.top - view.y) / view.scale,
      };
    },
    [view]
  );

  function viewportCenterInCanvas() {
    const rect = viewportRef.current!.getBoundingClientRect();
    return screenToCanvas(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2
    );
  }

  // ---- pan & zoom -------------------------------------------------------------
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.01);
        const rect = el.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        setView((v) => {
          const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
          const k = scale / v.scale;
          return {
            scale,
            x: px - (px - v.x) * k,
            y: py - (py - v.y) * k,
          };
        });
      } else {
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  function zoomBy(factor: number) {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = rect.width / 2;
    const py = rect.height / 2;
    setView((v) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
      const k = scale / v.scale;
      return { scale, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }

  const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

  function onViewportPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    // only pan/pinch/place when pressing the canvas itself — pressing an item
    // or toolbar chrome must not start a canvas gesture (items stopPropagation,
    // so their pointers never reach here)
    if (e.target !== e.currentTarget) return;

    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // pointer may already be gone; capture is best-effort
    }
    setPopover(null);

    if (activePointers.current.size >= 2) {
      // second finger down → hand off from single-finger pan to pinch-zoom
      panSession.current = null;
      const rect = viewportRef.current!.getBoundingClientRect();
      const pts = [...activePointers.current.values()];
      pinchSession.current = {
        startDist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1,
        startScale: view.scale,
        startViewX: view.x,
        startViewY: view.y,
        startMidX: (pts[0].x + pts[1].x) / 2 - rect.left,
        startMidY: (pts[0].y + pts[1].y) / 2 - rect.top,
      };
      return;
    }

    // single finger → pan
    panSession.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: view.x,
      originY: view.y,
      moved: false,
    };
  }

  function onViewportPointerMove(e: React.PointerEvent) {
    if (activePointers.current.has(e.pointerId)) {
      activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // ---- pinch-zoom (two fingers) ----
    const pinch = pinchSession.current;
    if (pinch && activePointers.current.size >= 2) {
      const rect = viewportRef.current!.getBoundingClientRect();
      const pts = [...activePointers.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      const scale = clampScale(pinch.startScale * (dist / pinch.startDist));
      const k = scale / pinch.startScale;
      // anchor the canvas point under the initial midpoint to the current
      // midpoint — this gives zoom-around-focal AND two-finger drag together
      setView({
        scale,
        x: midX - (pinch.startMidX - pinch.startViewX) * k,
        y: midY - (pinch.startMidY - pinch.startViewY) * k,
      });
      return;
    }

    // live cursor broadcast (throttled), in canvas coordinates
    const now = performance.now();
    if (now - lastCursorSent.current > 50) {
      lastCursorSent.current = now;
      const p = screenToCanvas(e.clientX, e.clientY);
      broadcast("cursor", {
        user_id: me.id,
        x: p.x,
        y: p.y,
        name: me.display_name,
        color: me.color,
      });
    }

    // ---- single-finger pan ----
    const session = panSession.current;
    if (!session) return;
    const dx = e.clientX - session.startX;
    const dy = e.clientY - session.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) session.moved = true;
    if (session.moved) {
      setView((v) => ({
        ...v,
        x: session.originX + dx,
        y: session.originY + dy,
      }));
    }
  }

  function onViewportPointerUp(e: React.PointerEvent) {
    activePointers.current.delete(e.pointerId);
    // once fewer than two fingers remain, the pinch is over; don't let the
    // lingering finger immediately resume panning (avoids a jump)
    if (activePointers.current.size < 2) pinchSession.current = null;
    if (activePointers.current.size >= 1) return;

    const session = panSession.current;
    panSession.current = null;
    if (!session || session.moved) return;

    // it was a tap on empty canvas
    const p = screenToCanvas(e.clientX, e.clientY);
    if (tool === "note") {
      addNote(p);
      setTool("select");
    } else if (tool === "swatch") {
      addSwatch(p);
      setTool("select");
    } else if (tool === "photo") {
      fileInputRef.current?.click();
    } else {
      setSelectedId(null);
    }
  }

  function onViewportPointerCancel(e: React.PointerEvent) {
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) pinchSession.current = null;
    if (activePointers.current.size === 0) panSession.current = null;
  }

  // ---- item mutations ----------------------------------------------------------
  async function persistItem(item: BoardItem) {
    if (demo) return;
    const { error } = await supabase.from("board_items").upsert(item);
    if (error) {
      console.error("save failed:", error.message);
      setSaveError(true);
    }
  }

  // layering: swap the item one step up/down the stack, persist to database
  const bringForward = useCallback((id: string) => {
    setZOrder((prev) => {
      const i = prev.indexOf(id);
      if (i < 0 || i === prev.length - 1) return prev;
      const next = [...prev];
      [next[i], next[i + 1]] = [next[i + 1], next[i]];
      // update z_order on both items and persist
      setItems((items) => {
        const id1 = next[i];
        const id2 = next[i + 1];
        const item1 = items[id1];
        const item2 = items[id2];
        if (item1 && item2) {
          const updated1 = { ...item1, z_order: i + 1 };
          const updated2 = { ...item2, z_order: i };
          persistItem(updated1);
          persistItem(updated2);
          return {
            ...items,
            [id1]: updated1,
            [id2]: updated2,
          };
        }
        return items;
      });
      return next;
    });
  }, []);

  const sendBackward = useCallback((id: string) => {
    setZOrder((prev) => {
      const i = prev.indexOf(id);
      if (i <= 0) return prev;
      const next = [...prev];
      [next[i - 1], next[i]] = [next[i], next[i - 1]];
      // update z_order on both items and persist
      setItems((items) => {
        const id1 = next[i - 1];
        const id2 = next[i];
        const item1 = items[id1];
        const item2 = items[id2];
        if (item1 && item2) {
          const updated1 = { ...item1, z_order: i };
          const updated2 = { ...item2, z_order: i - 1 };
          persistItem(updated1);
          persistItem(updated2);
          return {
            ...items,
            [id1]: updated1,
            [id2]: updated2,
          };
        }
        return items;
      });
      return next;
    });
  }, []);

  // ---- low-level ops (local state + broadcast + persist, NO history) --------
  function applyPut(item: BoardItem) {
    setItems((prev) => ({ ...prev, [item.id]: item }));
    setZOrder((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
    broadcast("item-upsert", { item });
    persistItem(item);
  }

  function applyDrop(id: string) {
    removeItemLocal(id);
    broadcast("item-delete", { id });
    if (demo) return;
    supabase
      .from("board_items")
      .delete()
      .eq("id", id)
      .then(({ error }) => {
        if (error) setSaveError(true);
      });
  }

  function pushHistory(entry: HistoryEntry) {
    setPast((p) => [...p, entry].slice(-HISTORY_LIMIT));
    setFuture([]);
  }

  /** live updates broadcast only; commit persists AND records undo history.
   *  `origin` is the pre-gesture snapshot (for move/resize/rotate). */
  function handleMove(item: BoardItem, commit: boolean, origin?: BoardItem) {
    setItems((prev) => ({ ...prev, [item.id]: item }));
    if (commit) {
      broadcast("item-upsert", { item });
      persistItem(item);
      if (origin) pushHistory({ kind: "update", before: origin, after: item });
    } else {
      const now = performance.now();
      if (now - lastItemSent.current > 40) {
        lastItemSent.current = now;
        broadcast("item-upsert", { item });
      }
    }
  }

  // ---- undo / redo ----------------------------------------------------------
  function undo() {
    if (past.length === 0) return;
    const entry = past[past.length - 1];
    if (entry.kind === "create") applyDrop(entry.item.id);
    else if (entry.kind === "delete") applyPut(entry.item);
    else applyPut(entry.before);
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [...f, entry]);
  }

  function redo() {
    if (future.length === 0) return;
    const entry = future[future.length - 1];
    if (entry.kind === "create") applyPut(entry.item);
    else if (entry.kind === "delete") applyDrop(entry.item.id);
    else applyPut(entry.after);
    setFuture((f) => f.slice(0, -1));
    setPast((p) => [...p, entry]);
  }

  // keep the latest undo/redo reachable from the mount-once key handler
  const undoRef = useRef(undo);
  const redoRef = useRef(redo);
  undoRef.current = undo;
  redoRef.current = redo;
  // keep duplicate reachable from the mount-once key handler with fresh `items`
  const duplicateRef = useRef(duplicateItem);
  duplicateRef.current = duplicateItem;

  function createItem(
    type: ItemType,
    content: ItemContent,
    at: { x: number; y: number },
    width: number,
    height: number
  ) {
    const maxZ = Math.max(0, ...Object.values(items).map((i) => i.z_order));
    const item: BoardItem = {
      id: crypto.randomUUID(),
      board_id: board.id,
      type,
      content,
      position_x: at.x - width / 2,
      position_y: at.y - height / 2,
      width,
      height,
      rotation: 0,
      z_order: maxZ + 1,
      created_by: me.id,
      created_at: new Date().toISOString(),
    };
    applyPut(item);
    setSelectedId(item.id);
    pushHistory({ kind: "create", item });
  }

  function addNote(at: { x: number; y: number }) {
    createItem(
      "note",
      { text: "", color: NOTE_COLORS[1 + Math.floor(Math.random() * (NOTE_COLORS.length - 1))] },
      at,
      200,
      200
    );
  }

  // eyedropper: turn a sampled photo color into a swatch tacked beside it
  function handleEyedrop(hex: string | null, source: BoardItem) {
    if (!hex) {
      setPickHint("Couldn't read that image's colors 😖");
      setTimeout(() => setPickHint(null), 2400);
      return;
    }
    createItem(
      "swatch",
      { colors: [hex], caption: hex },
      {
        x: source.position_x + source.width / 2,
        y: source.position_y + source.height + 70,
      },
      150,
      90
    );
    setPickHint(`Grabbed ${hex} 🎨`);
    setTimeout(() => setPickHint(null), 1800);
  }

  // palette extraction: turn a photo's dominant colors into a swatch below it
  function handleExtractPalette(hexes: string[] | null, source: BoardItem) {
    if (!hexes || hexes.length === 0) {
      setPickHint("Couldn't read that image's colors 😖");
      setTimeout(() => setPickHint(null), 2400);
      return;
    }
    createItem(
      "swatch",
      { colors: hexes, caption: "palette" },
      {
        x: source.position_x + source.width / 2,
        y: source.position_y + source.height + 80,
      },
      Math.max(220, hexes.length * 52),
      120
    );
    setPickHint(`Pulled a ${hexes.length}-color palette 🎨`);
    setTimeout(() => setPickHint(null), 1800);
  }

  // duplicate: clone an item slightly offset, on top, as a fresh undoable item
  function duplicateItem(id: string) {
    const item = items[id];
    if (!item) return;
    const maxZ = Math.max(0, ...Object.values(items).map((i) => i.z_order));
    const copy: BoardItem = {
      ...item,
      id: crypto.randomUUID(),
      content: structuredClone(item.content),
      position_x: item.position_x + 24,
      position_y: item.position_y + 24,
      z_order: maxZ + 1,
      created_by: me.id,
      created_at: new Date().toISOString(),
    };
    applyPut(copy);
    setSelectedId(copy.id);
    pushHistory({ kind: "create", item: copy });
  }

  function addSwatch(at: { x: number; y: number }) {
    const colors =
      SWATCH_PRESETS[Math.floor(Math.random() * SWATCH_PRESETS.length)];
    createItem("swatch", { colors }, at, 220, 120);
  }

  function handleEditContent(id: string, content: ItemContent) {
    const item = items[id];
    if (!item) return;
    const updated = { ...item, content };
    applyPut(updated);
    pushHistory({ kind: "update", before: item, after: updated });
  }

  const removeItemLocal = useCallback((id: string) => {
    setItems((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setZOrder((prev) => prev.filter((x) => x !== id));
    setSelectedId((sel) => (sel === id ? null : sel));
    setPopover((p) => (p?.id === id ? null : p));
  }, []);

  function handleDelete(id: string) {
    const item = items[id];
    if (!item) return;
    applyDrop(id);
    pushHistory({ kind: "delete", item });
  }

  // ---- uploads --------------------------------------------------------------
  /** store an image blob and return a URL (object URL in demo mode) */
  async function uploadImageBlob(
    blob: Blob,
    name: string
  ): Promise<string | null> {
    if (demo) return URL.createObjectURL(blob);
    const path = `${board.id}/${crypto.randomUUID()}-${name.replace(/[^a-zA-Z0-9.\-_]/g, "_")}`;
    const { error } = await supabase.storage
      .from("board-images")
      .upload(path, blob);
    if (error) {
      console.error("upload failed:", error.message);
      setSaveError(true);
      return null;
    }
    return supabase.storage.from("board-images").getPublicUrl(path).data
      .publicUrl;
  }

  async function uploadPhotos(files: File[], at: { x: number; y: number }) {
    setUploading(true);
    let offset = 0;
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;

      // shrink huge phone photos before upload (faster, lighter, avoids mobile
      // memory crashes) — also gives us the natural aspect ratio
      const { blob, width, height } = await downscaleImage(file, 1600);
      const publicUrl = await uploadImageBlob(blob, file.name);
      if (!publicUrl) continue;

      const k = 320 / Math.max(width, height);
      createItem(
        "image",
        { url: publicUrl },
        { x: at.x + offset, y: at.y + offset },
        Math.max(120, width * k),
        Math.max(120, height * k)
      );
      offset += 32; // cascade multiple drops slightly
    }
    setUploading(false);
  }

  // ---- background removal (photo → sticker) ---------------------------------
  async function handleRemoveBackground(item: BoardItem) {
    if (!item.content.url || cutting) return;
    setCutting(true);
    try {
      // heavy WASM/model — load only when actually used
      const { removeBackground } = await import("@imgly/background-removal");
      const cutout = await removeBackground(item.content.url);
      const url = await uploadImageBlob(cutout, "sticker.png");
      if (!url) return;
      const current = items[item.id];
      if (!current) return;
      handleEditContent(item.id, { ...current.content, url, sticker: true });
      setPickHint("Sticker ready! ✂️");
      setTimeout(() => setPickHint(null), 1800);
    } catch (err) {
      console.error("background removal failed:", err);
      setPickHint("Couldn't remove the background 😖");
      setTimeout(() => setPickHint(null), 2600);
    } finally {
      setCutting(false);
    }
  }

  function onFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length) uploadPhotos(files, viewportCenterInCanvas());
    setTool("select");
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length) uploadPhotos(files, screenToCanvas(e.clientX, e.clientY));
  }

  // ---- reactions & comments ----------------------------------------------------
  async function toggleReaction(itemId: string, emoji: string) {
    const existing = reactions.find(
      (r) => r.item_id === itemId && r.user_id === me.id && r.emoji === emoji
    );
    if (existing) {
      setReactions((prev) => prev.filter((r) => r.id !== existing.id));
      broadcast("reaction-remove", { id: existing.id });
      if (!demo) await supabase.from("reactions").delete().eq("id", existing.id);
    } else {
      const reaction: Reaction = {
        id: crypto.randomUUID(),
        item_id: itemId,
        user_id: me.id,
        emoji,
      };
      setReactions((prev) => [...prev, reaction]);
      broadcast("reaction-add", { reaction });
      if (demo) return;
      const { error } = await supabase.from("reactions").insert(reaction);
      if (error) setSaveError(true);
    }
  }

  async function addComment(itemId: string, body: string) {
    const comment: Comment = {
      id: crypto.randomUUID(),
      item_id: itemId,
      user_id: me.id,
      body,
      created_at: new Date().toISOString(),
    };
    setComments((prev) => [...prev, comment]);
    broadcast("comment-add", { comment });
    if (demo) return;
    const { error } = await supabase.from("comments").insert(comment);
    if (error) setSaveError(true);
  }

  // ---- keyboard -------------------------------------------------------------
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "TEXTAREA" || target.tagName === "INPUT") return;
      if (e.key === "Escape") {
        setPopover(null);
        setSelectedId(null);
        setTool("select");
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        handleDelete(selectedId);
      }
      // duplicate the selected item (⌘/Ctrl-D)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d" && selectedId) {
        e.preventDefault();
        duplicateRef.current(selectedId);
      }
      // undo / redo (refs keep these current without re-subscribing)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redoRef.current();
        else undoRef.current();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redoRef.current();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // ---- render -----------------------------------------------------------------
  const itemList = zOrder.map((id) => items[id]).filter(Boolean);

  // contextual hint for the armed tool — discoverable on touch, where the
  // toolbar's hover tooltips and the desktop hover-cursor never appear
  const TOOL_HINTS: Partial<Record<Tool, string>> = {
    note: "Tap anywhere to drop your note 📝",
    swatch: "Tap anywhere to drop a swatch 🎨",
    photo: "Tap anywhere to add a photo 📷",
    eyedropper: "Tap a photo to grab its color 🖍️",
    comment: "Tap an item to leave a comment 💬",
    react: "Tap an item to react 😍",
  };
  const toolHint = TOOL_HINTS[tool];

  return (
    <main
      ref={viewportRef}
      className="corkboard relative h-[100dvh] w-screen touch-none overflow-hidden"
      onPointerDown={onViewportPointerDown}
      onPointerMove={onViewportPointerMove}
      onPointerUp={onViewportPointerUp}
      onPointerCancel={onViewportPointerCancel}
      onDrop={onDrop}
      onDragOver={(e) => e.preventDefault()}
      style={{
        cursor:
          tool === "eyedropper"
            ? "crosshair"
            : tool === "note" || tool === "swatch" || tool === "photo"
              ? "copy"
              : undefined,
      }}
    >
      {/* transformed canvas layer */}
      <div
        className="absolute top-0 left-0"
        style={{
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          transformOrigin: "0 0",
        }}
      >
        {itemList.map((item, i) => (
          <ItemFrame
            key={item.id}
            item={item}
            zIndex={i + 1}
            scale={view.scale}
            tool={tool}
            selected={selectedId === item.id}
            popover={popover?.id === item.id ? popover.kind : null}
            reactions={reactions.filter((r) => r.item_id === item.id)}
            comments={comments.filter((c) => c.item_id === item.id)}
            profiles={profilesById}
            myUserId={me.id}
            onSelect={(id) => setSelectedId(id)}
            onMove={handleMove}
            onEditContent={handleEditContent}
            onDelete={handleDelete}
            onBringForward={bringForward}
            onSendBackward={sendBackward}
            onToggleReaction={toggleReaction}
            onAddComment={addComment}
            onOpenPopover={(id, kind) => setPopover({ id, kind })}
            onClosePopover={() => setPopover(null)}
            onEyedrop={handleEyedrop}
            onExtractPalette={handleExtractPalette}
            onRemoveBackground={handleRemoveBackground}
            onDuplicate={duplicateItem}
          />
        ))}
        <CursorLayer cursors={cursors} scale={view.scale} />
      </div>

      {/* chrome */}
      <TopBar
        board={board}
        online={online}
        members={memberProfiles}
        itemCount={itemList.length}
      />
      <Toolbar tool={tool} onSelect={setTool} />

      {/* contextual tool hint — tells (touch) users to tap the canvas/an item
          to place or act, since there's no hover cursor on a phone */}
      {toolHint && (
        <div className="pointer-events-none absolute left-1/2 top-[calc(4.75rem+env(safe-area-inset-top))] z-40 flex -translate-x-1/2 items-center gap-2">
          <div className="pill bg-ink px-4 py-2 font-display text-sm font-bold text-cream shadow-tack-lg">
            {toolHint}
          </div>
        </div>
      )}

      {/* undo / redo — raised clear of the centered toolbar on mobile,
          dropped to the corner on wider screens */}
      <div className="pill absolute left-4 bottom-[calc(7rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-0.5 bg-card p-1 sm:bottom-5">
        <button
          onClick={undo}
          disabled={past.length === 0}
          aria-label="Undo"
          title="Undo (⌘Z)"
          className="flex h-10 w-10 items-center justify-center rounded-full text-xl transition-transform hover:scale-110 disabled:opacity-30 disabled:hover:scale-100 sm:h-8 sm:w-8 sm:text-lg"
        >
          ↶
        </button>
        <button
          onClick={redo}
          disabled={future.length === 0}
          aria-label="Redo"
          title="Redo (⌘⇧Z)"
          className="flex h-10 w-10 items-center justify-center rounded-full text-xl transition-transform hover:scale-110 disabled:opacity-30 disabled:hover:scale-100 sm:h-8 sm:w-8 sm:text-lg"
        >
          ↷
        </button>
      </div>

      {/* zoom controls — raised above the toolbar on mobile so they don't
          collide with it, dropped to the corner on wider screens */}
      <div className="absolute right-4 bottom-[calc(7rem+env(safe-area-inset-bottom))] z-40 flex flex-col gap-1.5 sm:bottom-5">
        <button
          onClick={() => zoomBy(1.25)}
          aria-label="Zoom in"
          className="pill flex h-12 w-12 items-center justify-center bg-card font-display text-xl font-bold sm:h-10 sm:w-10 sm:text-lg"
        >
          +
        </button>
        <button
          onClick={() => zoomBy(0.8)}
          aria-label="Zoom out"
          className="pill flex h-12 w-12 items-center justify-center bg-card font-display text-xl font-bold sm:h-10 sm:w-10 sm:text-lg"
        >
          −
        </button>
        <div className="stat-pill pill bg-ink px-1.5 py-1 text-center text-cream">
          {Math.round(view.scale * 100)}%
        </div>
      </div>

      {/* toasts */}
      {uploading && (
        <div className="pill absolute bottom-24 left-1/2 z-50 -translate-x-1/2 bg-ink px-4 py-2 font-display text-sm font-bold text-cream">
          Tacking up your photo… 📌
        </div>
      )}
      {pickHint && (
        <div className="pill absolute bottom-24 left-1/2 z-50 -translate-x-1/2 bg-sage px-4 py-2 font-display text-sm font-bold text-white">
          {pickHint}
        </div>
      )}
      {cutting && (
        <div className="pill absolute bottom-24 left-1/2 z-50 -translate-x-1/2 bg-ink px-4 py-2 font-display text-sm font-bold text-cream">
          Cutting out your sticker… ✂️ (a few seconds)
        </div>
      )}
      {saveError && (
        <button
          onClick={() => setSaveError(false)}
          className="pill absolute bottom-24 left-1/2 z-50 -translate-x-1/2 bg-coral px-4 py-2 font-display text-sm font-bold text-white"
        >
          Couldn&apos;t save — is Supabase configured? (tap to dismiss)
        </button>
      )}

      {/* hidden file input for the photo tool */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={onFilePicked}
      />
    </main>
  );
}
