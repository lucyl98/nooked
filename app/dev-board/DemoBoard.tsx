"use client";

import BoardCanvas from "@/components/board/BoardCanvas";
import type { BoardItem } from "@/lib/types";

const now = new Date().toISOString();

// a colorful same-origin sample image so image features (eyedropper, palette,
// duplicate) can be exercised offline on the dev board
const sampleImage =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320'>
      <rect width='320' height='320' fill='#6FA8C4'/>
      <rect width='320' height='140' fill='#E27D6B'/>
      <circle cx='160' cy='170' r='80' fill='#8FAE8B'/>
      <rect x='0' y='270' width='320' height='50' fill='#E8935C'/>
    </svg>`
  );

// a couple of starter items so the board isn't empty
const items: BoardItem[] = [
  {
    id: "11111111-1111-1111-1111-111111111111",
    board_id: "demo",
    type: "note",
    content: { text: "drag me, rotate me,\ndouble-tap to edit ✏️", color: "#F6E3B0" },
    position_x: 90,
    position_y: 150,
    width: 210,
    height: 210,
    rotation: -3,
    z_order: 1,
    created_by: "demo",
    created_at: now,
  },
  {
    id: "22222222-2222-2222-2222-222222222222",
    board_id: "demo",
    type: "swatch",
    content: { colors: ["#8FAE8B", "#DCE8DA", "#F3ECDD", "#2B2B2B"] },
    position_x: 120,
    position_y: 420,
    width: 220,
    height: 120,
    rotation: 3,
    z_order: 2,
    created_by: "demo",
    created_at: now,
  },
  {
    id: "33333333-3333-3333-3333-333333333333",
    board_id: "demo",
    type: "image",
    content: { url: sampleImage, caption: "sample" },
    position_x: 420,
    position_y: 170,
    width: 240,
    height: 240,
    rotation: 0,
    z_order: 3,
    created_by: "demo",
    created_at: now,
  },
];

/**
 * Offline demo of the canvas — no auth, no Supabase. Photos become local
 * object URLs (they won't persist or sync). Handy for testing touch gestures,
 * uploads, editing, rotate, fonts, and undo/redo on a phone.
 */
export default function DemoBoard() {
  return (
    <BoardCanvas
      demo
      board={{
        id: "demo",
        title: "Demo board (offline)",
        created_by: "demo",
        invite_token: "demo",
        created_at: now,
      }}
      initialItems={items}
      initialReactions={[]}
      initialComments={[]}
      memberProfiles={[{ id: "demo", display_name: "you", color: "#E27D6B" }]}
      me={{ id: "demo", display_name: "you", color: "#E27D6B" }}
    />
  );
}
