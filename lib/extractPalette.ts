/** Extract a small palette of dominant colors from an image.
 *
 *  Draws the image to a tiny canvas, buckets pixels into a coarse color grid
 *  (averaging the true color inside each bucket), then greedily picks the most
 *  populous buckets that are visually distinct from ones already chosen. This
 *  yields a diverse, representative palette rather than five near-identical
 *  shades of the dominant color.
 *
 *  Same-origin sources (`blob:` / `data:`) reuse the displayed element (canvas-
 *  safe, avoids a decode() hang); remote URLs load a CORS copy (Supabase public
 *  objects send `Access-Control-Allow-Origin: *`). Returns #RRGGBB hexes, or
 *  null if the pixels can't be read (CORS-tainted or the image fails to load).
 */
export async function extractPalette(
  displayed: HTMLImageElement,
  url: string,
  count = 5
): Promise<string[] | null> {
  const sameOrigin = url.startsWith("blob:") || url.startsWith("data:");
  let source: HTMLImageElement = displayed;

  if (!sameOrigin) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const ok = await new Promise<boolean>((resolve) => {
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
    if (!ok) return null;
    source = img;
  }

  const nw = source.naturalWidth;
  const nh = source.naturalHeight;
  if (!nw || !nh) return null;

  // downscale so we sample a manageable number of pixels
  const scale = Math.min(1, 96 / Math.max(nw, nh));
  const w = Math.max(1, Math.round(nw * scale));
  const h = Math.max(1, Math.round(nh * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);

  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, w, h).data;
  } catch {
    return null; // canvas tainted (CORS blocked)
  }

  // bucket into a coarse grid (5 bits/channel → 32 levels), accumulating the
  // true summed RGB so we can average within each bucket for an accurate color
  type Bucket = { count: number; r: number; g: number; b: number };
  const buckets = new Map<number, Bucket>();

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a < 125) continue; // skip transparent pixels (cut-outs / stickers)
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.count++;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }

  if (buckets.size === 0) return null;

  // average each bucket, then rank by popularity
  const ranked = [...buckets.values()]
    .map((bk) => ({
      count: bk.count,
      r: Math.round(bk.r / bk.count),
      g: Math.round(bk.g / bk.count),
      b: Math.round(bk.b / bk.count),
    }))
    .sort((a, b) => b.count - a.count);

  // greedily pick popular colors that are distinct from ones already chosen
  const MIN_DIST = 48; // euclidean RGB distance below which colors are "same"
  const picked: { r: number; g: number; b: number }[] = [];
  for (const c of ranked) {
    if (picked.length >= count) break;
    const tooClose = picked.some((p) => {
      const dr = p.r - c.r;
      const dg = p.g - c.g;
      const db = p.b - c.b;
      return Math.sqrt(dr * dr + dg * dg + db * db) < MIN_DIST;
    });
    if (!tooClose) picked.push(c);
  }
  // if the image is very monochrome we may not have filled `count` — pad from
  // the ranked list so we still return something useful
  if (picked.length === 0) picked.push(ranked[0]);

  return picked.map(
    (c) =>
      (
        "#" +
        [c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, "0")).join("")
      ).toUpperCase()
  );
}
