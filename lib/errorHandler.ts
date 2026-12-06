import "server-only";
import { NextResponse } from "next/server";

/**
 * Logs only a safe, generic operational message without exposing raw error
 * objects, database queries, stack traces, or user identifiers.
 */
export function logServerError(scope: string): void {
  console.error(`[Terriva] Internal error in ${scope}`);
}

/**
 * Returns a standardized generic JSON error response so internal details are
 * never exposed to API clients.
 */
export function jsonError(
  message: string,
  status: number,
  headers?: Record<string, string>,
): NextResponse {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers,
    },
  );
}
