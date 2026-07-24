"use client";

export type Tool =
  | "select"
  | "photo"
  | "note"
  | "swatch"
  | "eyedropper"
  | "comment"
  | "react";

const TOOLS: { id: Tool; icon: string; label: string }[] = [
  { id: "select", icon: "🖐️", label: "Move around" },
  { id: "photo", icon: "📷", label: "Add photo" },
  { id: "note", icon: "📝", label: "Add note" },
  { id: "swatch", icon: "🎨", label: "Add color swatch" },
  { id: "eyedropper", icon: "🖍️", label: "Grab a color from a photo" },
  { id: "comment", icon: "💬", label: "Comment mode" },
  { id: "react", icon: "😍", label: "Reaction mode" },
];

export default function Toolbar({
  tool,
  onSelect,
}: {
  tool: Tool;
  onSelect: (tool: Tool) => void;
}) {
  return (
    <div className="safe-b pointer-events-auto absolute left-1/2 z-40 max-w-[96vw] -translate-x-1/2">
      <div className="no-scrollbar pill flex items-center gap-1 overflow-x-auto bg-ink p-1.5 shadow-tack-lg">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            title={t.label}
            aria-label={t.label}
            onClick={() => onSelect(t.id)}
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl transition-transform hover:scale-110 sm:h-11 sm:w-11 ${
              tool === t.id ? "bg-coral" : "hover:bg-white/10"
            }`}
          >
            {t.icon}
          </button>
        ))}
      </div>
    </div>
  );
}
