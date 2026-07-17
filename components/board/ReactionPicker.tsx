"use client";

import { REACTION_EMOJIS } from "@/lib/palette";
import CustomEmojiButton from "./CustomEmojiButton";

export default function ReactionPicker({
  onPick,
}: {
  onPick: (emoji: string) => void;
}) {
  return (
    <div
      className="pill absolute -top-14 left-1/2 z-50 flex -translate-x-1/2 items-center gap-0.5 bg-card p-1.5"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {REACTION_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          onClick={() => onPick(emoji)}
          className="flex h-9 w-9 items-center justify-center rounded-full text-xl transition-transform hover:scale-125 hover:bg-cream"
        >
          {emoji}
        </button>
      ))}
      <CustomEmojiButton onPick={onPick} size="h-9 w-9" />
    </div>
  );
}
