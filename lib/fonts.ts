/** Selectable fonts for note items. `family` references the CSS variables set
 *  on <body> by next/font in app/layout.tsx. */
export type NoteFont = {
  key: string;
  label: string;
  family: string;
};

export const NOTE_FONTS: NoteFont[] = [
  { key: "rounded", label: "Rounded", family: 'var(--font-baloo), "Baloo 2", cursive' },
  { key: "hand", label: "Handwritten", family: 'var(--font-hand), "Patrick Hand", cursive' },
  { key: "script", label: "Script", family: 'var(--font-script), "Caveat", cursive' },
  { key: "pixel", label: "Pixel", family: 'var(--font-silkscreen), "Silkscreen", monospace' },
  { key: "serif", label: "Serif", family: 'var(--font-serif), "DM Serif Display", serif' },
];

export const DEFAULT_NOTE_FONT = "rounded";

export function noteFontFamily(key: string | undefined): string {
  const found = NOTE_FONTS.find((f) => f.key === key);
  return (found ?? NOTE_FONTS[0]).family;
}
