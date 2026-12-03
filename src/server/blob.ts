import { createClient } from "@supabase/supabase-js";
import { requiredEnv } from "@/server/env";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/avif", "image/svg+xml"];
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export type UploadedImage = { url: string; pathname: string; size: number };

let storageClient: ReturnType<typeof createClient> | undefined;

function getStorageClient() {
  storageClient ??= createClient(
    requiredEnv("SUPABASE_URL"),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  return storageClient;
}

function bucketName() {
  return process.env.SUPABASE_STORAGE_BUCKET || "question-images";
}

function safePath(path: string) {
  const segments = path
    .split("/")
    .filter(Boolean)
    .map((segment) => segment.replace(/[^a-zA-Z0-9._-]/g, "-"));
  if (segments.length === 0 || segments.some((segment) => segment === "." || segment === "..")) {
    throw new Error("Invalid image path.");
  }
  return segments.join("/");
}

async function store(path: string, body: Blob | ArrayBuffer | Buffer, contentType: string, size: number) {
  const bucket = bucketName();
  const { data, error } = await getStorageClient()
    .storage
    .from(bucket)
    .upload(path, body, { contentType, upsert: false });
  if (error) throw error;

  const { data: publicData } = getStorageClient().storage.from(bucket).getPublicUrl(data.path);
  return { url: publicData.publicUrl, pathname: data.path, size };
}

/**
 * Upload a question illustration (or mascot/badge) to the public Supabase bucket.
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
  const path = safePath(`${folder}/${crypto.randomUUID()}-${safeName}`);
  return store(path, file, file.type, file.size);
}

/** Upload raw bytes (used by the seed image generator). */
export async function uploadBytes(
  pathname: string,
  bytes: ArrayBuffer | Buffer,
  contentType = "image/png",
): Promise<UploadedImage> {
  const body = bytes instanceof Buffer ? bytes : Buffer.from(new Uint8Array(bytes));
  const uniquePath = safePath(`${pathname.replace(/(\.[a-zA-Z0-9]+)$/, `-${crypto.randomUUID()}$1`)}`);
  return store(uniquePath, body, contentType, body.byteLength);
}

export async function deleteImage(url: string): Promise<void> {
  const bucket = bucketName();
  const pathname = new URL(url).pathname;
  const prefix = `/storage/v1/object/public/${bucket}/`;
  if (!pathname.startsWith(prefix)) {
    throw new Error("This image is not stored in the configured Supabase bucket.");
  }
  const objectPath = decodeURIComponent(pathname.slice(prefix.length));
  const { error } = await getStorageClient().storage.from(bucket).remove([objectPath]);
  if (error) throw error;
}
