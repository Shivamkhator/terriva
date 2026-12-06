import { NextRequest, NextResponse } from "next/server";
import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  checkAuthBackoff,
  checkEndpointRateLimit,
  RATE_LIMIT_POLICIES,
} from "@/lib/rateLimit";
import {
  validateCallbackUrl,
  validateEmailAddress,
  containsSqlInjection,
} from "@/lib/validation";
import { logServerError } from "@/lib/errorHandler";

const nextAuthHandler = NextAuth(authOptions);

type RouteContext = {
  params: Promise<{ nextauth: string[] }>;
};

async function extractAuthBodyParams(req: NextRequest): Promise<{
  email?: string;
  callbackUrl?: string;
  hasInvalidShape?: boolean;
}> {
  const contentType = (req.headers.get("content-type") ?? "").toLowerCase();
  try {
    const cloned = req.clone();
    if (contentType.includes("application/json")) {
      const raw = await cloned.text();
      if (!raw || Buffer.byteLength(raw, "utf8") > 8192) {
        return { hasInvalidShape: true };
      }
      const parsed = JSON.parse(raw);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return { hasInvalidShape: true };
      }
      return {
        email: typeof parsed.email === "string" ? parsed.email : undefined,
        callbackUrl:
          typeof parsed.callbackUrl === "string" ? parsed.callbackUrl : undefined,
        hasInvalidShape:
          (parsed.email !== undefined && typeof parsed.email !== "string") ||
          (parsed.callbackUrl !== undefined &&
            typeof parsed.callbackUrl !== "string"),
      };
    }

    if (contentType.includes("application/x-www-form-urlencoded")) {
      const raw = await cloned.text();
      if (Buffer.byteLength(raw, "utf8") > 8192) {
        return { hasInvalidShape: true };
      }
      const params = new URLSearchParams(raw);
      return {
        email: params.get("email") ?? undefined,
        callbackUrl: params.get("callbackUrl") ?? undefined,
      };
    }
  } catch {
    return { hasInvalidShape: true };
  }
  return {};
}

function authErrorResponse(
  req: NextRequest,
  status: number,
  message: string,
  errorCode: string,
  headers?: Record<string, string>,
  retryAfter?: number,
) {
  const origin = req.nextUrl.origin;
  const errorUrl = `${origin}/login?error=${encodeURIComponent(errorCode)}`;
  return NextResponse.json(
    {
      error: message,
      url: errorUrl,
      ...(retryAfter !== undefined ? { retryAfter } : {}),
    },
    { status, headers },
  );
}

async function handleAuthRequest(req: NextRequest, context: RouteContext) {
  try {
    const { nextauth } = await context.params;
    const segments = Array.isArray(nextauth) ? nextauth : [];
    const action = segments[0] ?? "";
    const provider = segments[1] ?? "";

    // 1) Read endpoints: /api/auth/session, /api/auth/csrf, /api/auth/providers, /api/auth/error
    if (
      req.method === "GET" &&
      (action === "session" ||
        action === "csrf" ||
        action === "providers" ||
        action === "error")
    ) {
      const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.authRead);
      if (!rl.allowed) {
        return authErrorResponse(
          req,
          429,
          "Too many requests. Please try again shortly.",
          "TooManyRequests",
          rl.headers,
          rl.retryAfterSeconds,
        );
      }
      return await nextAuthHandler(req, context);
    }

    // 2) Email magic-link signin / signup
    if (action === "signin" && provider === "email" && req.method === "POST") {
      const bodyParams = await extractAuthBodyParams(req);
      if (bodyParams.hasInvalidShape) {
        return authErrorResponse(
          req,
          400,
          "Invalid sign-in request.",
          "InvalidRequest",
        );
      }

      const emailCheck = validateEmailAddress(bodyParams.email);
      if (!emailCheck.ok) {
        return authErrorResponse(
          req,
          400,
          "Please enter a valid email address.",
          "InvalidEmail",
        );
      }

      if (bodyParams.callbackUrl !== undefined) {
        const cbCheck = validateCallbackUrl(bodyParams.callbackUrl);
        if (!cbCheck.ok) {
          return authErrorResponse(
            req,
            400,
            "Invalid callback URL.",
            "InvalidRequest",
          );
        }
      }

      const rl = checkAuthBackoff(
        req,
        RATE_LIMIT_POLICIES.authEmailSignIn,
        emailCheck.data,
        { consumeAttempt: true },
      );

      if (!rl.allowed) {
        return authErrorResponse(
          req,
          429,
          "Too many sign-in attempts. Please wait before trying again.",
          "TooManyRequests",
          rl.headers,
          rl.retryAfterSeconds,
        );
      }

      return await nextAuthHandler(req, context);
    }

    // 3) Email magic-link callback verification
    if (action === "callback" && provider === "email") {
      const emailParam = req.nextUrl.searchParams.get("email");
      const tokenParam = req.nextUrl.searchParams.get("token");
      const callbackUrlParam = req.nextUrl.searchParams.get("callbackUrl");

      if (emailParam !== null) {
        const emailCheck = validateEmailAddress(emailParam);
        if (!emailCheck.ok) {
          return authErrorResponse(
            req,
            400,
            "Invalid verification request.",
            "Verification",
          );
        }
      }

      if (
        tokenParam !== null &&
        (tokenParam.length === 0 ||
          tokenParam.length > 256 ||
          !/^[a-zA-Z0-9._-]+$/.test(tokenParam) ||
          containsSqlInjection(tokenParam, "strict"))
      ) {
        return authErrorResponse(
          req,
          400,
          "Invalid verification token.",
          "Verification",
        );
      }

      if (callbackUrlParam !== null) {
        const cbCheck = validateCallbackUrl(callbackUrlParam);
        if (!cbCheck.ok) {
          return authErrorResponse(
            req,
            400,
            "Invalid callback URL.",
            "InvalidRequest",
          );
        }
      }

      const rl = checkAuthBackoff(
        req,
        RATE_LIMIT_POLICIES.authEmailSignIn,
        emailParam,
        { consumeAttempt: true },
      );
      if (!rl.allowed) {
        return authErrorResponse(
          req,
          429,
          "Too many verification attempts. Please wait before trying again.",
          "TooManyRequests",
          rl.headers,
          rl.retryAfterSeconds,
        );
      }

      return await nextAuthHandler(req, context);
    }

    // 4) OAuth signin / callback (e.g., Google) & generic signin
    if (action === "signin" || action === "callback") {
      let accountHint: string | null = null;
      if (req.method === "POST") {
        const bodyParams = await extractAuthBodyParams(req);
        if (bodyParams.hasInvalidShape) {
          return authErrorResponse(
            req,
            400,
            "Invalid sign-in request.",
            "InvalidRequest",
          );
        }
        if (bodyParams.callbackUrl !== undefined) {
          const cbCheck = validateCallbackUrl(bodyParams.callbackUrl);
          if (!cbCheck.ok) {
            return authErrorResponse(
              req,
              400,
              "Invalid callback URL.",
              "InvalidRequest",
            );
          }
        }
        if (bodyParams.email) {
          const emailCheck = validateEmailAddress(bodyParams.email);
          if (!emailCheck.ok) {
            return authErrorResponse(
              req,
              400,
              "Invalid email address.",
              "InvalidEmail",
            );
          }
          accountHint = emailCheck.data;
        }
      }

      const rl = checkAuthBackoff(
        req,
        RATE_LIMIT_POLICIES.authOAuth,
        accountHint,
        { consumeAttempt: true },
      );
      if (!rl.allowed) {
        return authErrorResponse(
          req,
          429,
          "Too many authentication attempts. Please wait before trying again.",
          "TooManyRequests",
          rl.headers,
          rl.retryAfterSeconds,
        );
      }

      return await nextAuthHandler(req, context);
    }

    // 5) Signout and other auth mutations
    const rl = checkEndpointRateLimit(req, RATE_LIMIT_POLICIES.dataWrite);
    if (!rl.allowed) {
      return authErrorResponse(
        req,
        429,
        "Too many requests. Please try again shortly.",
        "TooManyRequests",
        rl.headers,
        rl.retryAfterSeconds,
      );
    }

    return await nextAuthHandler(req, context);
  } catch {
    logServerError("auth.handler");
    return authErrorResponse(
      req,
      500,
      "Authentication service unavailable.",
      "Default",
    );
  }
}

export async function GET(req: NextRequest, context: RouteContext) {
  return handleAuthRequest(req, context);
}

export async function POST(req: NextRequest, context: RouteContext) {
  return handleAuthRequest(req, context);
}
