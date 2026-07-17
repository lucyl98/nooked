"use client";

import { useState } from "react";
import { firstEmoji } from "@/lib/emoji";

/** A "➕" that opens a tiny input. Focusing it lets you use your keyboard's
 *  emoji picker (the emoji/globe key on iOS, Ctrl+Cmd+Space on macOS) to pick
 *  ANY emoji — applied the moment a real emoji is entered. */
export default function CustomEmojiButton({
  onPick,
  size = "h-9 w-9",
}: {
  onPick: (emoji: string) => void;
  size?: string;
}) {
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState("");

  function apply(raw: string) {
    const e = firstEmoji(raw);
    if (e) {
      onPick(e);
      setVal("");
      setOpen(false);
    }
  }

  if (!open) {
    return (
      <button
        title="Any emoji"
        onClick={() => setOpen(true)}
        className={`flex ${size} items-center justify-center rounded-full text-lg text-ink/50 transition-transform hover:scale-125 hover:bg-cream`}
      >
        ➕
      </button>
    );
  }

  return (
    <input
      autoFocus
      value={val}
      inputMode="text"
      placeholder="🙂"
      onPointerDown={(e) => e.stopPropagation()}
      onChange={(e) => {
        setVal(e.target.value);
        if (e.target.value.trim()) apply(e.target.value); // fires on emoji
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") apply(val);
        if (e.key === "Escape") {
          setOpen(false);
          setVal("");
        }
      }}
      onBlur={() => {
        setOpen(false);
        setVal("");
      }}
      className={`${size} rounded-full border-2 border-sky bg-white text-center text-lg outline-none`}
    />
  );
}
