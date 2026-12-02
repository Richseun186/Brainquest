import { del, put } from "@vercel/blob";
import { requiredEnv } from "@/server/env";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/avif", "image/svg+xml"];
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export type UploadedImage = { url: string; pathname: string; size: number };

/**
 * Upload a question illustration (or mascot/badge) to Vercel Blob.
 * Called from the admin server action and the seed/upload scripts.
 */
export async function uploadImage(file: File, folder = "questions"): Promise<UploadedImage> {
  if (!IMAGE_TYPES.includes(file.type)) {
    throw new Error(`Unsupported image type "${file.type}". Use PNG, JPEG, WEBP, AVIF or SVG.`);
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("Image is larger than 4 MB. Please compress it first.");
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").toLowerCase();
  const blob = await put(`${folder}/${safeName}`, file, {
    access: "public",
    addRandomSuffix: true,
    contentType: file.type,
    token: requiredEnv("BLOB_READ_WRITE_TOKEN"),
  });

  return { url: blob.url, pathname: blob.pathname, size: file.size };
}

/** Upload raw bytes (used by the seed image generator). */
export async function uploadBytes(
  pathname: string,
  bytes: ArrayBuffer | Buffer,
  contentType = "image/png",
): Promise<UploadedImage> {
  const body = bytes instanceof Buffer ? bytes : Buffer.from(new Uint8Array(bytes));
  const blob = await put(pathname, body, {
    access: "public",
    addRandomSuffix: true,
    contentType,
    token: requiredEnv("BLOB_READ_WRITE_TOKEN"),
  });
  return { url: blob.url, pathname: blob.pathname, size: body.byteLength };
}

export async function deleteImage(url: string): Promise<void> {
  await del(url, { token: requiredEnv("BLOB_READ_WRITE_TOKEN") });
}
