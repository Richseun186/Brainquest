/**
 * Illustration generation for auto-generated questions.
 *
 * Reuses the same text-to-image endpoint the seed script uses, uploading the
 * result to Supabase Storage. Best-effort: callers treat a throw as "skip this
 * question" so a flaky image service never blocks the daily job.
 */
import { uploadBytes } from "@/server/blob";

const IMAGE_ENDPOINT = "https://core-normal.trae.ai/api/ide/v1/text_to_image";

function shortId(): string {
  return Math.random().toString(36).slice(2, 8);
}

/** Generate one illustration from a prompt and return its public storage URL. */
export async function generateIllustration(prompt: string, key: string, timeoutMs = 25000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `${IMAGE_ENDPOINT}?prompt=${encodeURIComponent(prompt)}&image_size=square_hd`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Illustration generation failed (${res.status}).`);
    const contentType = res.headers.get("content-type") ?? "image/png";
    const bytes = Buffer.from(await res.arrayBuffer());
    const { url: blobUrl } = await uploadBytes(`questions/generated/${key}-${shortId()}.png`, bytes, contentType);
    return blobUrl;
  } finally {
    clearTimeout(timer);
  }
}
