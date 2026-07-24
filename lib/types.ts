export type ItemType = "image" | "note" | "swatch";

export type Sticker = {
  emoji: string;
  /** which corner of the frame the sticker sits on */
  corner: "tl" | "tr" | "bl" | "br";
};

export type ItemContent = {
  /** image items: public storage URL */
  url?: string;
  /** image items: rendered frameless (transparent cut-out) like a sticker */
  sticker?: boolean;
  /** note items: the note text */
  text?: string;
  /** note items: background color hex */
  color?: string;
  /** note items: font key (see lib/fonts.ts), defaults to "rounded" */
  font?: string;
  /** note items: text color hex, defaults to ink */
  textColor?: string;
  /** swatch items: list of color hexes rendered as strips */
  colors?: string[];
  /** optional caption shown as a pill tab on the bottom edge */
  caption?: string;
  /** decorative stickers pinned to frame corners */
  stickers?: Sticker[];
};

export type BoardItem = {
  id: string;
  board_id: string;
  type: ItemType;
  content: ItemContent;
  position_x: number;
  position_y: number;
  width: number;
  height: number;
  rotation: number;
  z_order: number;
  created_by: string | null;
  created_at: string;
};

export type Profile = {
  id: string;
  display_name: string;
  color: string;
};

export type Reaction = {
  id: string;
  item_id: string;
  user_id: string;
  emoji: string;
};

export type Comment = {
  id: string;
  item_id: string;
  user_id: string;
  body: string;
  created_at: string;
};

export type Board = {
  id: string;
  title: string;
  created_by: string;
  invite_token: string;
  created_at: string;
};

export type PresenceUser = {
  user_id: string;
  name: string;
  color: string;
};
