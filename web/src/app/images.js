// Photos are shrunk on the phone before upload: quicker on mobile data, and under the
// 4 MB request limit of the hosted API. The server re-encodes and strips metadata anyway.

// The size that fits within `max` on its longer side, never enlarging.
export function fitWithin(width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// File or Blob -> WebP Blob at most `max` px on its longer side. Respects EXIF rotation.
export async function shrinkImage(file, { max = 1600, quality = 0.82 } = {}) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
  const canvas = typeof OffscreenCanvas === "function"
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement("canvas"), { width, height });
  canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const blob = canvas.convertToBlob
    ? await canvas.convertToBlob({ type: "image/webp", quality })
    : await new Promise((ok) => canvas.toBlob(ok, "image/webp", quality));
  if (!blob) throw new Error("This photo could not be read. Try another one.");
  return blob;
}

// POST a Blob as the raw request body (e.g. "avatar", "media"); returns the JSON reply.
// onProgress(0..1) is called while uploading when the browser reports progress.
export function uploadImage(path, blob, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/" + path);
    xhr.setRequestHeader("Content-Type", blob.type || "image/webp");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      let body = {};
      try { body = JSON.parse(xhr.responseText || "{}"); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(Object.assign(new Error(body.detail || "Upload failed. Try again."), { status: xhr.status }));
    };
    xhr.onerror = () => reject(new Error("You seem to be offline. Try again."));
    xhr.send(blob);
  });
}
