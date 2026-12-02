import { put } from "@vercel/blob";

const IMAGE_ENDPOINT = "https://core-normal.trae.ai/api/ide/v1/text_to_image";

export type ImageSize =
  | "square_hd"
  | "square"
  | "portrait_4_3"
  | "portrait_16_9"
  | "landscape_4_3"
  | "landscape_16_9";

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/**
 * Generate a question illustration from a text prompt and upload it to Vercel
 * Blob. Returns the public URL. Requires BLOB_READ_WRITE_TOKEN.
 */
export async function generateAndUploadImage(
  prompt: string,
  opts: { key: string; imageSize?: ImageSize } = { key: "image" },
): Promise<string> {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) throw new Error("BLOB_READ_WRITE_TOKEN is required to upload illustrations.");

  const url = `${IMAGE_ENDPOINT}?prompt=${encodeURIComponent(prompt)}&image_size=${opts.imageSize ?? "square_hd"}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Illustration generation failed (${res.status}).`);

  const contentType = res.headers.get("content-type") ?? "image/png";
  const bytes = Buffer.from(await res.arrayBuffer());

  const blob = await put(`questions/${opts.key}-${slugify(prompt).slice(0, 40)}.png`, bytes, {
    access: "public",
    addRandomSuffix: true,
    contentType,
    token,
  });
  return blob.url;
}
