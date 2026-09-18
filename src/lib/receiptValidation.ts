const IMAGE_SIGNATURES: Record<string, number[]> = {
  "image/jpeg": [0xff, 0xd8, 0xff],
  "image/png": [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  "image/gif": [0x47, 0x49, 0x46, 0x38],
  "image/webp": [0x52, 0x49, 0x46, 0x46]
};

export function isSupportedReceiptImage(mimeType: string, bytes: Uint8Array) {
  const signature = IMAGE_SIGNATURES[mimeType];
  if (!signature || bytes.length < signature.length || !signature.every((value, index) => bytes[index] === value)) return false;
  // RIFF is also used by other formats; WEBP has a required form marker.
  return mimeType !== "image/webp" || String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
}
