// Photos for the journal (and bill photos from Money): resize big images before upload.
export const MAX_PHOTOS = 20;
export const MAX_EDGE = 1280;

// Scale (w, h) to fit within `max` on the long edge, never upscaling.
export function fitSize(w, h, max = MAX_EDGE) {
  const k = Math.min(1, max / Math.max(w || 1, h || 1));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}
export const roomFor = (trip) => Math.max(0, MAX_PHOTOS - (trip?.photos || []).length);

// File -> JPEG data URL, at most MAX_EDGE on the long edge. Browser only.
export async function photoDataUrl(file, max = MAX_EDGE, quality = 0.82) {
  if (!file || !/^image\//.test(file.type || "image/")) throw new Error("Choose a photo.");
  let source, w, h;
  try {
    source = await createImageBitmap(file, { imageOrientation: "from-image" });
    w = source.width;
    h = source.height;
  } catch {
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("That photo could not be read. Try a JPEG or PNG."));
      };
      img.src = url;
    });
    w = source.naturalWidth;
    h = source.naturalHeight;
  }
  const size = fitSize(w, h, max);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.drawImage(source, 0, 0, size.width, size.height);
  source.close?.();
  return canvas.toDataURL("image/jpeg", quality);
}
