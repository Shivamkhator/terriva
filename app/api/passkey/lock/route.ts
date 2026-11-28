import { NextResponse } from "next/server";
import { clearPasskeyUnlockCookie } from "@/lib/passkeyCookie";

export async function POST() {
  const res = NextResponse.json({ success: true });
  clearPasskeyUnlockCookie(res);
  return res;
}
