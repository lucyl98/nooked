"use client";

import { useState } from "react";
import Link from "next/link";
import Avatar from "@/components/ui/Avatar";
import type { Board, PresenceUser, Profile } from "@/lib/types";

export default function TopBar({
  board,
  online,
  members,
  itemCount,
}: {
  board: Board;
  online: PresenceUser[];
  members: Profile[];
  itemCount: number;
}) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${window.location.origin}/invite/${board.invite_token}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const onlineIds = new Set(online.map((u) => u.user_id));
  // online members first, then the rest
  const sorted = [...members].sort(
    (a, b) => Number(onlineIds.has(b.id)) - Number(onlineIds.has(a.id))
  );

  return (
    <div className="safe-t pointer-events-none absolute left-1/2 z-40 w-[min(94vw,860px)] -translate-x-1/2">
      <div className="pill pointer-events-auto flex items-center gap-3 bg-card px-3 py-2">
        <Link
          href="/boards"
          title="Back to boards"
          className="pill flex h-9 w-9 shrink-0 items-center justify-center bg-cream text-lg transition-transform hover:-translate-x-0.5"
        >
          ←
        </Link>

        <h1 className="min-w-0 flex-1 truncate font-display text-xl font-extrabold">
          {board.title}
        </h1>

        <span className="stat-pill pill hidden bg-ink px-2.5 py-1 text-cream sm:block">
          {itemCount} PIN{itemCount === 1 ? "" : "S"}
        </span>

        {/* presence avatar stack */}
        <div className="flex items-center -space-x-2">
          {sorted.slice(0, 5).map((m) => (
            <div key={m.id} className="relative">
              <Avatar name={m.display_name} color={m.color} size={30} ring />
              {onlineIds.has(m.id) && (
                <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-card bg-sage" />
              )}
            </div>
          ))}
          {sorted.length > 5 && (
            <div className="pill flex h-[30px] w-[30px] items-center justify-center bg-cream text-[11px] font-bold">
              +{sorted.length - 5}
            </div>
          )}
        </div>

        <button
          onClick={share}
          className={`btn-pill shrink-0 px-4 py-1.5 text-sm text-white ${
            copied ? "bg-sage" : "bg-sky"
          }`}
        >
          {copied ? "Copied! 🎉" : "Share"}
        </button>
      </div>
    </div>
  );
}
