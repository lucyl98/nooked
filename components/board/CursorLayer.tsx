"use client";

export type LiveCursor = {
  user_id: string;
  x: number;
  y: number;
  name: string;
  color: string;
};

/**
 * Renders other users' live cursors. Lives inside the transformed canvas
 * layer (canvas coordinates) but counter-scales so cursors stay a constant
 * size at any zoom level.
 */
export default function CursorLayer({
  cursors,
  scale,
}: {
  cursors: Record<string, LiveCursor>;
  scale: number;
}) {
  return (
    <>
      {Object.values(cursors).map((c) => (
        <div
          key={c.user_id}
          className="pointer-events-none absolute z-[9999] transition-transform duration-75 ease-linear"
          style={{
            transform: `translate(${c.x}px, ${c.y}px) scale(${1 / scale})`,
            transformOrigin: "0 0",
          }}
        >
          <svg width="20" height="22" viewBox="0 0 20 22">
            <path
              d="M2 1 L18 10 L10.5 12 L7 20 Z"
              fill={c.color}
              stroke="#2B2B2B"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
          <div
            className="cursor-tag ml-3 -mt-1 w-max rounded-full border-2 border-ink px-2 py-0.5 text-white"
            style={{ backgroundColor: c.color }}
          >
            {c.name}
          </div>
        </div>
      ))}
    </>
  );
}
