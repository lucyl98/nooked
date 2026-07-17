"use client";

import { useState } from "react";
import Avatar from "@/components/ui/Avatar";
import type { Comment, Profile } from "@/lib/types";

export default function CommentPopover({
  comments,
  profiles,
  onAdd,
  onClose,
}: {
  comments: Comment[];
  profiles: Record<string, Profile>;
  onAdd: (body: string) => void;
  onClose: () => void;
}) {
  const [body, setBody] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setBody("");
  }

  return (
    <div
      className="frame absolute top-0 left-full z-50 ml-3 w-64 p-3"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="font-display text-sm font-bold">
          💬 Thread{comments.length > 0 && ` · ${comments.length}`}
        </span>
        <button
          onClick={onClose}
          className="flex h-6 w-6 items-center justify-center rounded-full text-sm hover:bg-cream"
        >
          ✕
        </button>
      </div>

      <div className="mb-2 flex max-h-48 flex-col gap-2 overflow-y-auto">
        {comments.length === 0 && (
          <p className="py-2 text-center text-xs text-ink/50">
            No comments yet — say something nice!
          </p>
        )}
        {comments.map((c) => {
          const author = profiles[c.user_id];
          return (
            <div key={c.id} className="flex items-start gap-2">
              <Avatar
                name={author?.display_name ?? "?"}
                color={author?.color ?? "#8FAE8B"}
                size={22}
              />
              <div className="min-w-0">
                <span className="font-display text-xs font-bold">
                  {author?.display_name ?? "friend"}
                </span>
                <p className="text-xs break-words text-ink/80">{c.body}</p>
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={submit} className="flex gap-1.5">
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Add a comment…"
          className="pill min-w-0 flex-1 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky"
        />
        <button
          type="submit"
          className="btn-pill shrink-0 bg-coral px-3 py-1.5 text-xs text-white"
        >
          ↑
        </button>
      </form>
    </div>
  );
}
