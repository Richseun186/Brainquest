import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { checkAuthRateLimit, requestIp } from "@/server/auth-limits";
import { hashPassword } from "@/server/password";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const registrationSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(20)
    .regex(/^[A-Za-z0-9_]+$/)
    .transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).origin !== req.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = registrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Choose a 3–20 character username (letters, numbers, underscore) and a password of at least 8 characters." },
      { status: 400 },
    );
  }

  try {
    const allowed = await checkAuthRateLimit("registration-ip", requestIp(req), 5, 60 * 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again later." },
        { status: 429 },
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    await db.insert(users).values({
      username: parsed.data.username,
      passwordHash,
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    if ((error as { code?: string })?.code === "23505") {
      return NextResponse.json({ error: "That username is already taken." }, { status: 409 });
    }
    console.error("[auth] Registration failed.", error);
    return NextResponse.json(
      { error: "Registration is temporarily unavailable due to a server problem. Please try again in a moment." },
      { status: 503 },
    );
  }
}
