"use client";

import { useRef, useState } from "react";
import type { BoardItem, Comment, ItemContent, Profile, Reaction, Sticker } from "@/lib/types";
import { INK, NOTE_COLORS, STICKER_EMOJIS, TEXT_COLORS } from "@/lib/palette";
import { NOTE_FONTS, noteFontFamily } from "@/lib/fonts";
import { sampleColorAt } from "@/lib/sampleColor";
import { extractPalette } from "@/lib/extractPalette";
import CustomEmojiButton from "./CustomEmojiButton";
import type { Tool } from "./Toolbar";
import ReactionPicker from "./ReactionPicker";
import CommentPopover from "./CommentPopover";

const CORNERS: Sticker["corner"][] = ["tl", "tr", "bl", "br"];
const CORNER_CLASS: Record<Sticker["corner"], string> = {
  tl: "-top-3.5 -left-3.5",
  tr: "-top-3.5 -right-3.5",
  bl: "-bottom-3.5 -left-3.5",
  br: "-bottom-3.5 -right-3.5",
};

type Props = {
  item: BoardItem;
  zIndex: number;
  scale: number;
  tool: Tool;
  selected: boolean;
  popover: "comments" | "reactions" | null;
  reactions: Reaction[];
  comments: Comment[];
  profiles: Record<string, Profile>;
  myUserId: string;
  onSelect: (id: string) => void;
  /** live=drag in progress (broadcast only); commit=persist to DB.
   *  `origin` is the pre-gesture snapshot, passed on commit for undo history. */
  onMove: (item: BoardItem, commit: boolean, origin?: BoardItem) => void;
  onEditContent: (id: string, content: ItemContent) => void;
  onDelete: (id: string) => void;
  /** layering: move this item one step forward / backward in the stack */
  onBringForward: (id: string) => void;
  onSendBackward: (id: string) => void;
  onToggleReaction: (itemId: string, emoji: string) => void;
  onAddComment: (itemId: string, body: string) => void;
  onOpenPopover: (id: string, kind: "comments" | "reactions") => void;
  onClosePopover: () => void;
  /** eyedropper: a color was sampled from this image item */
  onEyedrop: (hex: string | null, sourceItem: BoardItem) => void;
  /** extract a dominant-color palette from this image into a swatch */
  onExtractPalette: (hexes: string[] | null, sourceItem: BoardItem) => void;
  /** remove this photo's background, turning it into a sticker */
  onRemoveBackground: (item: BoardItem) => void;
  /** clone this item */
  onDuplicate: (id: string) => void;
};

export default function ItemFrame({
  item,
  zIndex,
  scale,
  tool,
  selected,
  popover,
  reactions,
  comments,
  profiles,
  myUserId,
  onSelect,
  onMove,
  onEditContent,
  onDelete,
  onBringForward,
  onSendBackward,
  onToggleReaction,
  onAddComment,
  onOpenPopover,
  onClosePopover,
  onEyedrop,
  onExtractPalette,
  onRemoveBackground,
  onDuplicate,
}: Props) {
  const [editingText, setEditingText] = useState(false);
  const [showStickerPicker, setShowStickerPicker] = useState(false);
  const [showFontPicker, setShowFontPicker] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const dragSession = useRef<{
    startX: number;
    startY: number;
    origin: BoardItem;
    mode: "move" | "resize" | "rotate";
    moved: boolean;
    pointerId: number;
    captured: boolean;
    // rotate mode only: frame center in client coords + pointer's start angle
    centerX: number;
    centerY: number;
    startAngle: number;
  } | null>(null);

  // ---- drag / resize / rotate -------------------------------------------

  function startPointer(e: React.PointerEvent, mode: "move" | "resize" | "rotate") {
    e.stopPropagation();
    if (e.button !== 0 || editingText) return;

    if (mode === "move") {
      if (tool === "comment") {
        onOpenPopover(item.id, "comments");
        return;
      }
      if (tool === "react") {
        onOpenPopover(item.id, "reactions");
        return;
      }
      if (tool === "eyedropper") {
        if (item.type === "image" && item.content.url) {
          const imgEl = rootRef.current?.querySelector("img");
          const { clientX, clientY } = e;
          if (imgEl) {
            void sampleColorAt(imgEl, item.content.url, clientX, clientY).then(
              (hex) => onEyedrop(hex, item)
            );
          }
        }
        return;
      }
      onSelect(item.id);
    }

    // rotate needs the frame's center + the pointer's starting angle
    let centerX = 0;
    let centerY = 0;
    let startAngle = 0;
    if (mode === "rotate" && rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      centerX = rect.left + rect.width / 2;
      centerY = rect.top + rect.height / 2;
      startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX);
    }

    dragSession.current = {
      startX: e.clientX,
      startY: e.clientY,
      origin: item,
      mode,
      moved: false,
      pointerId: e.pointerId,
      captured: false,
      centerX,
      centerY,
      startAngle,
    };
    // NOTE: pointer capture happens lazily on first movement — capturing
    // here would retarget the subsequent click/dblclick events and break
    // double-click-to-edit on notes.
  }

  function movePointer(e: React.PointerEvent) {
    const session = dragSession.current;
    if (!session) return;
    const dx = (e.clientX - session.startX) / scale;
    const dy = (e.clientY - session.startY) / scale;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) session.moved = true;
    if (session.moved && !session.captured) {
      session.captured = true;
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(session.pointerId);
      } catch {
        // best-effort; pointer may already be released
      }
    }

    if (session.mode === "move") {
      onMove(
        {
          ...session.origin,
          position_x: session.origin.position_x + dx,
          position_y: session.origin.position_y + dy,
        },
        false
      );
    } else if (session.mode === "resize") {
      onMove(
        {
          ...session.origin,
          width: Math.max(80, session.origin.width + dx),
          height: Math.max(80, session.origin.height + dy),
        },
        false
      );
    } else {
      // rotate: delta between current and starting pointer angle
      const angle = Math.atan2(e.clientY - session.centerY, e.clientX - session.centerX);
      let deg = session.origin.rotation + ((angle - session.startAngle) * 180) / Math.PI;
      if (e.shiftKey) deg = Math.round(deg / 15) * 15; // hold shift to snap
      onMove({ ...session.origin, rotation: deg }, false);
    }
  }

  function endPointer() {
    const session = dragSession.current;
    if (!session) return;
    dragSession.current = null;
    if (session.moved) onMove(item, true, session.origin);
  }

  // ---- content editing ---------------------------------------------------

  // pull the image's dominant colors (uses the displayed <img>, canvas-safe)
  async function extractPaletteFromImage() {
    if (item.type !== "image" || !item.content.url) return;
    const imgEl = rootRef.current?.querySelector("img");
    if (!imgEl) return;
    const hexes = await extractPalette(imgEl, item.content.url, 5);
    onExtractPalette(hexes, item);
  }

  function editCaption() {
    const caption = window.prompt(
      "Caption this ✏️ (leave empty to remove)",
      item.content.caption ?? ""
    );
    if (caption === null) return;
    onEditContent(item.id, { ...item.content, caption: caption || undefined });
  }

  function addSticker(emoji: string) {
    const stickers = item.content.stickers ?? [];
    const used = new Set(stickers.map((s) => s.corner));
    const corner = CORNERS.find((c) => !used.has(c)) ?? "tl";
    onEditContent(item.id, {
      ...item.content,
      stickers: [...stickers, { emoji, corner }],
    });
    setShowStickerPicker(false);
  }

  function removeSticker(index: number) {
    const stickers = [...(item.content.stickers ?? [])];
    stickers.splice(index, 1);
    onEditContent(item.id, { ...item.content, stickers });
  }

  // ---- swatch strip editing ----------------------------------------------

  function setStripColor(index: number, color: string) {
    const colors = [...(item.content.colors ?? [])];
    colors[index] = color.toUpperCase();
    onEditContent(item.id, { ...item.content, colors });
  }

  function addStrip() {
    const colors = [...(item.content.colors ?? ["#8FAE8B"])];
    onEditContent(item.id, {
      ...item.content,
      colors: [...colors, colors[colors.length - 1] ?? "#8FAE8B"],
    });
  }

  function removeStrip() {
    const colors = [...(item.content.colors ?? [])];
    if (colors.length <= 1) return;
    colors.pop();
    onEditContent(item.id, { ...item.content, colors });
  }

  // input[type=color] needs a 7-char #rrggbb; fall back if anything odd
  const asHex = (c: string | undefined, fallback: string) =>
    c && /^#[0-9a-fA-F]{6}$/.test(c) ? c : fallback;

  const isSticker = item.type === "image" && !!item.content.sticker;

  // ---- reaction pills ----------------------------------------------------

  const reactionGroups = new Map<string, { count: number; mine: boolean }>();
  for (const r of reactions) {
    const g = reactionGroups.get(r.emoji) ?? { count: 0, mine: false };
    g.count += 1;
    if (r.user_id === myUserId) g.mine = true;
    reactionGroups.set(r.emoji, g);
  }

  return (
    <div
      ref={rootRef}
      className="absolute touch-none select-none"
      style={{
        left: item.position_x,
        top: item.position_y,
        width: item.width,
        height: item.height,
        transform: `rotate(${item.rotation}deg)`,
        zIndex,
      }}
      onPointerDown={(e) => startPointer(e, "move")}
      onPointerMove={movePointer}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
    >
      {/* THE FRAME — identical treatment for photo / note / swatch */}
      <div
        className={`h-full w-full cursor-grab active:cursor-grabbing ${
          isSticker ? "" : "frame overflow-hidden"
        } ${
          selected
            ? "rounded-[20px] outline-3 outline-offset-3 outline-sky outline-dashed"
            : ""
        }`}
      >
        {item.type === "image" &&
          (isSticker ? (
            // frameless cut-out: show the whole subject with a sticker shadow
            <img
              src={item.content.url}
              alt={item.content.caption ?? "sticker"}
              draggable={false}
              className="pointer-events-none h-full w-full object-contain"
              style={{ filter: "drop-shadow(2px 3px 2px rgba(43,43,43,0.35))" }}
            />
          ) : (
            <img
              src={item.content.url}
              alt={item.content.caption ?? "board photo"}
              draggable={false}
              className="pointer-events-none h-full w-full object-cover"
            />
          ))}

        {item.type === "note" && (
          <div
            className="flex h-full w-full items-center justify-center p-4"
            style={{ backgroundColor: item.content.color ?? NOTE_COLORS[0] }}
            onDoubleClick={() => setEditingText(true)}
          >
            {editingText ? (
              <textarea
                autoFocus
                defaultValue={item.content.text ?? ""}
                onPointerDown={(e) => e.stopPropagation()}
                onBlur={(e) => {
                  setEditingText(false);
                  onEditContent(item.id, {
                    ...item.content,
                    text: e.target.value,
                  });
                }}
                onKeyDown={(e) => {
                  // Enter inserts a newline (multi-line notes). Escape finishes.
                  if (e.key === "Escape") {
                    (e.target as HTMLTextAreaElement).blur();
                  }
                }}
                style={{
                  fontFamily: noteFontFamily(item.content.font),
                  color: item.content.textColor ?? INK,
                }}
                className="h-full w-full resize-none bg-transparent text-center text-lg font-semibold outline-none"
              />
            ) : (
              <p
                style={{
                  fontFamily: noteFontFamily(item.content.font),
                  color: item.content.textColor ?? INK,
                }}
                className="line-clamp-6 text-center text-lg font-semibold whitespace-pre-wrap"
              >
                {item.content.text || "double-click to write ✏️"}
              </p>
            )}
          </div>
        )}

        {item.type === "swatch" && (
          <div className="flex h-full w-full">
            {(item.content.colors ?? ["#8FAE8B"]).map((color, i) => (
              <div key={i} className="h-full flex-1" style={{ backgroundColor: color }} />
            ))}
          </div>
        )}
      </div>

      {/* decorative stickers — sit on TOP of the frame */}
      {(item.content.stickers ?? []).map((s, i) => (
        <button
          key={`${s.corner}-${i}`}
          title="Click to remove sticker"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => removeSticker(i)}
          className={`absolute z-10 text-2xl drop-shadow-sm transition-transform hover:scale-125 ${CORNER_CLASS[s.corner]}`}
        >
          {s.emoji}
        </button>
      ))}

      {/* caption tab */}
      {item.content.caption && (
        <div className="pill absolute -bottom-3.5 left-1/2 z-10 max-w-[90%] -translate-x-1/2 truncate bg-tangerine px-3 py-0.5 font-display text-xs font-bold whitespace-nowrap text-white">
          {item.content.caption}
        </div>
      )}

      {/* reaction pills */}
      {reactionGroups.size > 0 && (
        <div className="absolute -bottom-3 -left-2 z-10 flex gap-1">
          {[...reactionGroups.entries()].map(([emoji, g]) => (
            <button
              key={emoji}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onToggleReaction(item.id, emoji)}
              className={`pill flex items-center gap-0.5 px-1.5 py-0.5 text-xs ${
                g.mine ? "bg-coral text-white" : "bg-card"
              }`}
            >
              <span>{emoji}</span>
              <span className="stat-pill">{g.count}</span>
            </button>
          ))}
        </div>
      )}

      {/* comment count badge */}
      {comments.length > 0 && (
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onOpenPopover(item.id, "comments")}
          className="pill absolute -top-3 -right-2 z-10 flex items-center gap-1 bg-sky px-2 py-0.5 text-xs text-white"
        >
          💬 <span className="stat-pill">{comments.length}</span>
        </button>
      )}

      {/* selected controls */}
      {selected && tool === "select" && !editingText && (
        <div
          className="pill absolute -top-13 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 bg-ink p-1"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <ControlButton title="Duplicate (⌘D)" onClick={() => onDuplicate(item.id)}>
            <span className="text-base text-cream">⧉</span>
          </ControlButton>
          <ControlButton title="Caption" onClick={editCaption}>
            🏷️
          </ControlButton>
          <ControlButton title="Sticker" onClick={() => setShowStickerPicker((v) => !v)}>
            ✨
          </ControlButton>
          {item.type === "image" && !item.content.sticker && (
            <ControlButton
              title="Extract color palette"
              onClick={extractPaletteFromImage}
            >
              🌈
            </ControlButton>
          )}
          {item.type === "image" && !item.content.sticker && (
            <ControlButton
              title="Remove background (make sticker)"
              onClick={() => onRemoveBackground(item)}
            >
              ✂️
            </ControlButton>
          )}
          {item.type === "note" && (
            <ControlButton
              title="Text style"
              onClick={() => setShowFontPicker((v) => !v)}
            >
              <span className="font-display text-sm font-bold text-cream">
                Aa
              </span>
            </ControlButton>
          )}
          {item.type === "note" &&
            NOTE_COLORS.map((color) => (
              <button
                key={color}
                title="Note color"
                onClick={() =>
                  onEditContent(item.id, { ...item.content, color })
                }
                className="h-8 w-8 rounded-full border-2 border-cream transition-transform hover:scale-110 sm:h-6 sm:w-6"
                style={{ backgroundColor: color }}
              />
            ))}
          {item.type === "note" && (
            <input
              type="color"
              title="Custom note color"
              value={asHex(item.content.color, "#FBF7EE")}
              onChange={(e) =>
                onEditContent(item.id, { ...item.content, color: e.target.value })
              }
              className="color-chip h-8 w-8 sm:h-6 sm:w-6"
            />
          )}

          {/* swatch: edit each strip's color + add / remove strips */}
          {item.type === "swatch" &&
            (item.content.colors ?? ["#8FAE8B"]).map((color, i) => (
              <input
                key={i}
                type="color"
                title="Strip color"
                value={asHex(color, "#8FAE8B")}
                onChange={(e) => setStripColor(i, e.target.value)}
                className="color-chip h-8 w-8 sm:h-6 sm:w-6"
              />
            ))}
          {item.type === "swatch" && (
            <>
              <ControlButton title="Add color" onClick={addStrip}>
                <span className="text-sm text-cream">➕</span>
              </ControlButton>
              {(item.content.colors ?? []).length > 1 && (
                <ControlButton title="Remove color" onClick={removeStrip}>
                  <span className="text-sm text-cream">➖</span>
                </ControlButton>
              )}
            </>
          )}

          {/* layering */}
          <ControlButton
            title="Send backward"
            onClick={() => onSendBackward(item.id)}
          >
            <span className="text-cream">⤓</span>
          </ControlButton>
          <ControlButton
            title="Bring forward"
            onClick={() => onBringForward(item.id)}
          >
            <span className="text-cream">⤒</span>
          </ControlButton>

          <ControlButton title="Delete" onClick={() => onDelete(item.id)}>
            🗑️
          </ControlButton>
        </div>
      )}

      {/* text style popover (notes): font + text color */}
      {showFontPicker && selected && item.type === "note" && (
        <div
          className="pill absolute -top-32 left-1/2 z-30 flex -translate-x-1/2 flex-col gap-1 bg-card p-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {NOTE_FONTS.map((f) => (
            <button
              key={f.key}
              onClick={() =>
                onEditContent(item.id, { ...item.content, font: f.key })
              }
              style={{ fontFamily: f.family }}
              className={`rounded-full px-3 py-0.5 text-base whitespace-nowrap transition-transform hover:scale-105 hover:bg-cream ${
                (item.content.font ?? "rounded") === f.key ? "bg-cream" : ""
              }`}
            >
              {f.label}
            </button>
          ))}
          {/* text color row */}
          <div className="mt-1 flex items-center justify-center gap-1 border-t-2 border-dashed border-ink/15 pt-2">
            {TEXT_COLORS.map((color) => (
              <button
                key={color}
                title="Text color"
                onClick={() =>
                  onEditContent(item.id, { ...item.content, textColor: color })
                }
                className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform hover:scale-110 ${
                  (item.content.textColor ?? INK) === color
                    ? "border-ink"
                    : "border-transparent"
                }`}
                style={{ color }}
              >
                <span className="font-display text-sm font-extrabold">A</span>
              </button>
            ))}
            <input
              type="color"
              title="Custom text color"
              value={asHex(item.content.textColor, INK)}
              onChange={(e) =>
                onEditContent(item.id, {
                  ...item.content,
                  textColor: e.target.value,
                })
              }
              className="color-chip h-7 w-7"
            />
          </div>
        </div>
      )}

      {/* sticker picker */}
      {showStickerPicker && selected && (
        <div
          className="pill absolute -top-24 left-1/2 z-30 flex -translate-x-1/2 items-center gap-0.5 bg-card p-1.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {STICKER_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              onClick={() => addSticker(emoji)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-lg transition-transform hover:scale-125 hover:bg-cream"
            >
              {emoji}
            </button>
          ))}
          <CustomEmojiButton onPick={addSticker} size="h-8 w-8" />
        </div>
      )}

      {/* resize handle */}
      {selected && tool === "select" && (
        <div
          onPointerDown={(e) => startPointer(e, "resize")}
          className="absolute -right-3.5 -bottom-3.5 z-20 h-8 w-8 cursor-nwse-resize touch-none rounded-full border-2 border-ink bg-sky sm:-right-2.5 sm:-bottom-2.5 sm:h-5 sm:w-5"
        />
      )}

      {/* rotate handle — drag it around the frame center to spin the item.
          Sits on the left edge, clear of the controls bar (top), resize handle
          (bottom-right), and reaction pills (bottom-left). */}
      {selected && tool === "select" && (
        <div
          onPointerDown={(e) => startPointer(e, "rotate")}
          title="Drag to rotate (hold Shift to snap)"
          className="absolute top-1/2 -left-3.5 z-20 flex h-8 w-8 -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-full border-2 border-ink bg-sage text-sm active:cursor-grabbing sm:-left-2.5 sm:h-6 sm:w-6 sm:text-xs"
        >
          ↻
        </div>
      )}

      {/* popovers */}
      {popover === "reactions" && (
        <ReactionPicker
          onPick={(emoji) => {
            onToggleReaction(item.id, emoji);
            onClosePopover();
          }}
        />
      )}
      {popover === "comments" && (
        <CommentPopover
          comments={comments}
          profiles={profiles}
          onAdd={(body) => onAddComment(item.id, body)}
          onClose={onClosePopover}
        />
      )}
    </div>
  );
}

function ControlButton({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      className="flex h-9 w-9 items-center justify-center rounded-full text-base transition-transform hover:scale-110 hover:bg-white/15 sm:h-7 sm:w-7 sm:text-sm"
    >
      {children}
    </button>
  );
}
