/** Nooked brand palette */
export const INK = "#2B2B2B";
export const CREAM = "#F3ECDD";
export const CARD = "#FBF7EE";
export const SAGE = "#8FAE8B";
export const SKY = "#6FA8C4";
export const TANGERINE = "#E8935C";
export const CORAL = "#E27D6B";

export const ACCENTS = [SAGE, SKY, TANGERINE, CORAL];

/** colors offered for sticky notes */
export const NOTE_COLORS = ["#FBF7EE", "#F6E3B0", "#DCE8DA", "#DBE9F1", "#F7DCD5"];

/** text colors offered for note text (brand palette) */
export const TEXT_COLORS = [INK, CORAL, SKY, SAGE, TANGERINE];

/** starter strips for new swatch items */
export const SWATCH_PRESETS: string[][] = [
  [SAGE, "#DCE8DA", CREAM, INK],
  [SKY, "#DBE9F1", TANGERINE, CREAM],
  [CORAL, "#F7DCD5", SAGE, "#2B2B2B"],
  [TANGERINE, "#F6E3B0", SKY, CARD],
];

export const REACTION_EMOJIS = ["❤️", "✨", "🔥", "😂", "👀", "🥹"];

export const STICKER_EMOJIS = ["✨", "🐾", "🌸", "⭐", "🍄", "🎀", "🌈", "💫"];

/** deterministic per-user color from the accent palette */
export function colorForUser(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return ACCENTS[hash % ACCENTS.length];
}

/** collage feel: small random tilt of roughly ±2–5 degrees */
export function randomTilt(): number {
  const magnitude = 2 + Math.random() * 3;
  return Math.random() > 0.5 ? magnitude : -magnitude;
}

const GUEST_ADJECTIVES = ["cozy", "sunny", "peachy", "minty", "fuzzy", "snug", "merry", "plucky"];
const GUEST_ANIMALS = ["otter", "fox", "bunny", "cub", "moth", "finch", "koala", "newt"];

/** a cute display-name suggestion for anonymous guests */
export function randomGuestName(): string {
  const a = GUEST_ADJECTIVES[Math.floor(Math.random() * GUEST_ADJECTIVES.length)];
  const b = GUEST_ANIMALS[Math.floor(Math.random() * GUEST_ANIMALS.length)];
  return `${a} ${b}`;
}
