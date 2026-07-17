/** Sample the pixel color of a displayed <img> at a screen point.
 *
 *  For same-origin sources (`blob:` / `data:` — e.g. the offline demo) the
 *  already-decoded displayed element is reused directly; it's canvas-safe and
 *  avoids a `decode()` hang seen on blob URLs. For remote URLs (Supabase public
 *  objects, which send `Access-Control-Allow-Origin: *`) a CORS copy is loaded
 *  so the canvas isn't tainted. Returns a #RRGGBB hex, or null if the pixel
 *  can't be read (origin doesn't allow CORS reads, or the image fails to load).
 *  Maps through `object-fit: cover` so the sample matches what the user tapped.
 */
export async function sampleColorAt(
  displayed: HTMLImageElement,
  url: string,
  clientX: number,
  clientY: number
): Promise<string | null> {
  const rect = displayed.getBoundingClientRect();
  const fx = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  const fy = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));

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

  // object-fit: cover — the image is scaled to cover the frame, centered, and
  // cropped. Reverse that to find the source pixel under the tap.
  const scale = Math.max(rect.width / nw, rect.height / nh);
  const cropX = (nw * scale - rect.width) / 2;
  const cropY = (nh * scale - rect.height) / 2;
  const srcX = Math.floor((cropX + fx * rect.width) / scale);
  const srcY = Math.floor((cropY + fy * rect.height) / scale);

  const canvas = document.createElement("canvas");
  canvas.width = nw;
  canvas.height = nh;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0);

  try {
    const [r, g, b] = ctx.getImageData(
      Math.min(nw - 1, Math.max(0, srcX)),
      Math.min(nh - 1, Math.max(0, srcY)),
      1,
      1
    ).data;
    return (
      "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")
    ).toUpperCase();
  } catch {
    return null; // canvas tainted (CORS blocked)
  }
}
