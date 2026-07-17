/** Return the first actual emoji (grapheme cluster with a pictographic char)
 *  in a string, or null. Ignores plain typed letters so an emoji-input can
 *  fire only once a real emoji is entered. */
export function firstEmoji(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const graphemes =
    typeof Intl !== "undefined" && "Segmenter" in Intl
      ? [
          ...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(
            s
          ),
        ].map((x) => x.segment)
      : Array.from(s);
  for (const g of graphemes) {
    if (/\p{Extended_Pictographic}/u.test(g)) return g;
  }
  return null;
}
