"use client";

import BoardCanvas from "@/components/board/BoardCanvas";
import type { BoardItem } from "@/lib/types";

const now = new Date().toISOString();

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
