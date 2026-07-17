/** Downscale an image File so its longest side is at most `maxDim` px, to keep
 *  uploads small and background-removal fast on phones. Returns the (possibly
 *  re-encoded) blob plus its dimensions. Preserves PNG transparency; other
 *  types are re-encoded as JPEG. Falls back to the original on any failure. */
export async function downscaleImage(
  file: File,
  maxDim = 1600
): Promise<{ blob: Blob; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h || Math.max(w, h) <= maxDim) {
      return { blob: file, width: w || 320, height: h || 320 };
    }

    const scale = maxDim / Math.max(w, h);
    const nw = Math.round(w * scale);
    const nh = Math.round(h * scale);
    const canvas = document.createElement("canvas");
    canvas.width = nw;
    canvas.height = nh;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { blob: file, width: w, height: h };
    ctx.drawImage(img, 0, 0, nw, nh);

    const isPng = file.type === "image/png";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, isPng ? "image/png" : "image/jpeg", 0.9)
    );
    return blob
      ? { blob, width: nw, height: nh }
      : { blob: file, width: w, height: h };
  } catch {
    return { blob: file, width: 320, height: 320 };
  } finally {
    URL.revokeObjectURL(url);
  }
}
