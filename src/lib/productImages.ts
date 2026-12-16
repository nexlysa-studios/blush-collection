const extensions = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/avif", "avif"],
]);

export const productImageAccept = [...extensions.keys()].join(",");
export const productImageMaxBytes = 6 * 1024 * 1024;

export function productImageExtension(file: File) {
  return extensions.get(file.type);
}
