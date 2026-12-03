import { uploadBytes } from "../../src/server/blob";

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
 * Generate a question illustration from a text prompt and upload it to
 * Supabase Storage. Returns the public URL.
 */
export async function generateAndUploadImage(
  prompt: string,
  opts: { key: string; imageSize?: ImageSize } = { key: "image" },
): Promise<string> {
  const url = `${IMAGE_ENDPOINT}?prompt=${encodeURIComponent(prompt)}&image_size=${opts.imageSize ?? "square_hd"}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Illustration generation failed (${res.status}).`);

  const contentType = res.headers.get("content-type") ?? "image/png";
  const bytes = Buffer.from(await res.arrayBuffer());
  const uploaded = await uploadBytes(
    `questions/${opts.key}-${slugify(prompt).slice(0, 40)}.png`,
    bytes,
    contentType,
  );
  return uploaded.url;
}
