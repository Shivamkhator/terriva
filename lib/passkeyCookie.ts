import "server-only";
import crypto from "crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

const COOKIE_NAME = "terriva_passkey_unlock";
const UNLOCK_TTL_SECONDS = 4 * 60 * 60; // 4 hours, matching PasskeyGuard

function signPayload(payload: string): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) return "";
  return crypto
    .createHmac("sha256", secret + ":passkey-unlock")
    .update(payload)
    .digest("base64url");
}

export function setPasskeyUnlockCookie(res: NextResponse, userId: string) {
  const expiresAt = Date.now() + UNLOCK_TTL_SECONDS * 1000;
  const payload = `${userId}.${expiresAt}`;
  const sig = signPayload(payload);
  if (!sig) return;

  res.cookies.set(COOKIE_NAME, `${payload}.${sig}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: UNLOCK_TTL_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}

export function clearPasskeyUnlockCookie(res: NextResponse) {
  res.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function isPasskeyCookieValid(userId?: string): Promise<boolean> {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_ENABLE_PASSKEY_IN_DEV !== "true"
  ) {
    return true;
  }
  if (!userId) return false;

  try {
    const store = await cookies();
    const raw = store.get(COOKIE_NAME)?.value;
    if (!raw) return false;

    const parts = raw.split(".");
    if (parts.length !== 3) return false;

    const [cookieUserId, expiresStr, sig] = parts;
    if (cookieUserId !== userId) return false;

    const expiresAt = Number(expiresStr);
    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return false;

    const expectedSig = signPayload(`${cookieUserId}.${expiresStr}`);
    if (!expectedSig || expectedSig.length !== sig.length) return false;

    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig));
  } catch {
    return false;
  }
}
