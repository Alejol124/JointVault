/**
 * Shrinks a picture before storing it, so a phone photo (often 4-8 MB)
 * becomes a ~150 KB JPEG. The simulated backend keeps photos in the
 * browser, which has little space. A real backend would receive the
 * original file via multipart/form-data instead.
 */
export async function resizeImage(file: File, maxSide = 1000, quality = 0.82): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("That file is not an image. Use a JPG, PNG or WebP photo.");
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't process images.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", quality);
}
