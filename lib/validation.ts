import "server-only";
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";

export type ValidationSuccess<T> = { ok: true; data: T };
export type ValidationFailure = { ok: false; error: string };
export type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

const CONTROL_CHAR_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;
const CRLF_REGEX = /[\r\n]/;

// Strict SQLi checks for structured identifiers, emails, dates, and device names
const STRICT_SQLI_REGEX =
  /(--|\/\*|\*\/|['"`\\;]|(\b(select|insert|update|delete|drop|alter|create|truncate|union|exec|execute|xp_cmdshell|pg_sleep|waitfor|information_schema)\b))/i;

// Contextual SQLi checks for natural-language free text (avoids false positives on English words)
const TEXT_SQLI_REGEX =
  /(\/\*|\*\/|['"`]\s*--|;\s*(select|insert|update|delete|drop|alter|create|truncate|exec|execute|union|grant|revoke)\b|\bunion\s+(all\s+)?select\b|(['"`])\s*(or|and)\s+(['"`]?\w+['"`]?\s*=\s*['"`]?\w+['"`]?|\d+\s*=\s*\d+)|\b(or|and)\s+\d+\s*=\s*\d+\s*(--|#|;|\/\*|$)|\b(pg_sleep|sleep|benchmark|waitfor\s+delay|xp_cmdshell|information_schema|pg_catalog|load_file|into\s+outfile)\b)/i;

const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

const ISO_DATE_REGEX =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})?)?$/;

const ENTITY_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;
const BASE64URL_REGEX = /^[A-Za-z0-9_-]+$/;
const SAFE_DEVICE_NAME_REGEX = /^[a-zA-Z0-9 ._()-]{1,64}$/;

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

export function hasOnlyAllowedKeys(
  obj: Record<string, unknown>,
  allowedKeys: readonly string[],
): boolean {
  const allowed = new Set(allowedKeys);
  return Object.keys(obj).every((k) => allowed.has(k));
}

export function containsSqlInjection(
  value: string,
  mode: "strict" | "text" = "strict",
): boolean {
  if (CONTROL_CHAR_REGEX.test(value)) return true;
  if (mode === "strict") {
    return STRICT_SQLI_REGEX.test(value);
  }
  return TEXT_SQLI_REGEX.test(value);
}

export async function parseJsonBody(
  req: Request,
  maxBytes = 32 * 1024,
): Promise<ValidationResult<Record<string, unknown>>> {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return { ok: false, error: "Invalid request format" };
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return { ok: false, error: "Invalid request body" };
  }

  if (!rawText || Buffer.byteLength(rawText, "utf8") > maxBytes) {
    return { ok: false, error: "Invalid request payload" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "Invalid JSON payload" };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: "Invalid request payload" };
  }

  return { ok: true, data: parsed };
}

export function validateEmailAddress(
  value: unknown,
): ValidationResult<string> {
  if (typeof value !== "string") {
    return { ok: false, error: "Invalid email format" };
  }
  if (
    value.length < 3 ||
    value.length > 254 ||
    value !== value.trim() ||
    CRLF_REGEX.test(value) ||
    CONTROL_CHAR_REGEX.test(value) ||
    !EMAIL_REGEX.test(value)
  ) {
    return { ok: false, error: "Invalid email format" };
  }
  // Reject SQL comment/quote tokens in email
  if (/(--|\/\*|\*\/|['"`\\;])/.test(value)) {
    return { ok: false, error: "Invalid email format" };
  }
  return { ok: true, data: value };
}

export function validateStrictDateString(
  value: unknown,
): ValidationResult<Date> {
  if (typeof value !== "string") {
    return { ok: false, error: "Invalid date format" };
  }
  if (
    value.length < 10 ||
    value.length > 35 ||
    CRLF_REGEX.test(value) ||
    CONTROL_CHAR_REGEX.test(value) ||
    !ISO_DATE_REGEX.test(value)
  ) {
    return { ok: false, error: "Invalid date format" };
  }

  // Verify calendar validity for YYYY-MM-DD prefix
  const [yearStr, monthStr, dayStr] = value.slice(0, 10).split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return { ok: false, error: "Date out of valid range" };
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return { ok: false, error: "Invalid calendar date" };
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false, error: "Invalid date value" };
  }

  return { ok: true, data: parsed };
}

export function validateEntityId(value: unknown): ValidationResult<string> {
  if (typeof value !== "string" || !ENTITY_ID_REGEX.test(value)) {
    return { ok: false, error: "Invalid identifier" };
  }
  return { ok: true, data: value };
}

export function validateFlowCreateInput(
  body: Record<string, unknown>,
): ValidationResult<{ date: Date; intensity: 0 | 1 | 2 | 3 }> {
  if (!hasOnlyAllowedKeys(body, ["date", "intensity"])) {
    return { ok: false, error: "Invalid request fields" };
  }

  const dateRes = validateStrictDateString(body.date);
  if (!dateRes.ok) return dateRes;

  if (
    typeof body.intensity !== "number" ||
    !Number.isInteger(body.intensity) ||
    body.intensity < 0 ||
    body.intensity > 3
  ) {
    return { ok: false, error: "Invalid flow intensity" };
  }

  return {
    ok: true,
    data: {
      date: dateRes.data,
      intensity: body.intensity as 0 | 1 | 2 | 3,
    },
  };
}

export function validateFlowDeleteInput(
  body: Record<string, unknown>,
): ValidationResult<{ date: Date }> {
  if (!hasOnlyAllowedKeys(body, ["date"])) {
    return { ok: false, error: "Invalid request fields" };
  }
  const dateRes = validateStrictDateString(body.date);
  if (!dateRes.ok) return dateRes;

  return { ok: true, data: { date: dateRes.data } };
}

export function validatePeriodCreateInput(
  body: Record<string, unknown>,
): ValidationResult<{ startDate: Date; endDate: Date | null }> {
  if (!hasOnlyAllowedKeys(body, ["startDate", "endDate"])) {
    return { ok: false, error: "Invalid request fields" };
  }

  const startRes = validateStrictDateString(body.startDate);
  if (!startRes.ok) return startRes;

  let endDate: Date | null = null;
  if (body.endDate !== undefined && body.endDate !== null) {
    const endRes = validateStrictDateString(body.endDate);
    if (!endRes.ok) return endRes;
    if (endRes.data.getTime() < startRes.data.getTime()) {
      return { ok: false, error: "End date cannot be before start date" };
    }
    endDate = endRes.data;
  }

  return {
    ok: true,
    data: {
      startDate: startRes.data,
      endDate,
    },
  };
}

export function validateUserPreferencesInput(
  body: Record<string, unknown>,
): ValidationResult<{
  defaultCycleLength: number;
  defaultPeriodLength: number;
}> {
  if (
    !hasOnlyAllowedKeys(body, ["defaultCycleLength", "defaultPeriodLength"])
  ) {
    return { ok: false, error: "Invalid request fields" };
  }

  if (
    typeof body.defaultCycleLength !== "number" ||
    !Number.isInteger(body.defaultCycleLength) ||
    body.defaultCycleLength < 15 ||
    body.defaultCycleLength > 60
  ) {
    return { ok: false, error: "Cycle length must be between 15 and 60 days." };
  }

  if (
    typeof body.defaultPeriodLength !== "number" ||
    !Number.isInteger(body.defaultPeriodLength) ||
    body.defaultPeriodLength < 1 ||
    body.defaultPeriodLength > 15
  ) {
    return { ok: false, error: "Period length must be between 1 and 15 days." };
  }

  return {
    ok: true,
    data: {
      defaultCycleLength: body.defaultCycleLength,
      defaultPeriodLength: body.defaultPeriodLength,
    },
  };
}

export function validateEmailPreferenceInput(
  body: Record<string, unknown>,
): ValidationResult<{ enabled: boolean }> {
  if (!hasOnlyAllowedKeys(body, ["enabled"])) {
    return { ok: false, error: "Invalid request fields" };
  }
  if (typeof body.enabled !== "boolean") {
    return { ok: false, error: "Invalid email preference value" };
  }
  return { ok: true, data: { enabled: body.enabled } };
}

export interface ValidatedChatMessage {
  role: "user" | "assistant";
  content: string;
  time?: string;
}

export function validateAiChatInput(body: Record<string, unknown>): ValidationResult<{
  question: string;
  conversationHistory: ValidatedChatMessage[];
  limitReached?: boolean;
}> {
  if (!hasOnlyAllowedKeys(body, ["question", "conversationHistory"])) {
    return { ok: false, error: "Invalid request fields" };
  }

  if (typeof body.question !== "string") {
    return { ok: false, error: "Invalid question" };
  }

  const trimmedQuestion = body.question.trim();
  if (
    trimmedQuestion.length < 1 ||
    trimmedQuestion.length > 1000 ||
    containsSqlInjection(body.question, "text")
  ) {
    return { ok: false, error: "Invalid question" };
  }

  const validatedHistory: ValidatedChatMessage[] = [];
  if (body.conversationHistory !== undefined) {
    if (!Array.isArray(body.conversationHistory)) {
      return { ok: false, error: "Invalid conversation history" };
    }
    if (body.conversationHistory.length >= 10) {
      return {
        ok: true,
        data: {
          question: trimmedQuestion,
          conversationHistory: [],
          limitReached: true,
        },
      };
    }

    for (const item of body.conversationHistory) {
      if (
        !isPlainObject(item) ||
        !hasOnlyAllowedKeys(item, ["role", "content", "time"])
      ) {
        return { ok: false, error: "Invalid conversation history" };
      }
      if (item.role !== "user" && item.role !== "assistant") {
        return { ok: false, error: "Invalid conversation history" };
      }
      if (
        typeof item.content !== "string" ||
        item.content.trim().length < 1 ||
        item.content.length > 4000 ||
        containsSqlInjection(item.content, "text")
      ) {
        return { ok: false, error: "Invalid conversation history" };
      }
      if (
        item.time !== undefined &&
        (typeof item.time !== "string" ||
          item.time.length > 32 ||
          CONTROL_CHAR_REGEX.test(item.time) ||
          CRLF_REGEX.test(item.time))
      ) {
        return { ok: false, error: "Invalid conversation history" };
      }

      validatedHistory.push({
        role: item.role,
        content: item.content,
        ...(item.time !== undefined ? { time: item.time } : {}),
      });
    }
  }

  return {
    ok: true,
    data: {
      question: trimmedQuestion,
      conversationHistory: validatedHistory,
    },
  };
}

export function validateNotifyPeriodInput(
  body: Record<string, unknown>,
): ValidationResult<{ email: string; name: string; daysLeft: number }> {
  if (!hasOnlyAllowedKeys(body, ["email", "name", "daysLeft"])) {
    return { ok: false, error: "Invalid request fields" };
  }

  const emailRes = validateEmailAddress(body.email);
  if (!emailRes.ok) return emailRes;

  let name = "there";
  if (body.name !== undefined && body.name !== null) {
    if (
      typeof body.name !== "string" ||
      body.name.trim().length < 1 ||
      body.name.length > 100 ||
      CRLF_REGEX.test(body.name) ||
      CONTROL_CHAR_REGEX.test(body.name) ||
      /[<>]/.test(body.name) ||
      containsSqlInjection(body.name, "strict")
    ) {
      return { ok: false, error: "Invalid name" };
    }
    name = body.name.trim();
  }

  if (
    typeof body.daysLeft !== "number" ||
    !Number.isInteger(body.daysLeft) ||
    body.daysLeft < 0 ||
    body.daysLeft > 365
  ) {
    return { ok: false, error: "Invalid daysLeft value" };
  }

  return {
    ok: true,
    data: {
      email: emailRes.data,
      name,
      daysLeft: body.daysLeft,
    },
  };
}

function validateBase64Url(
  value: unknown,
  minLen: number,
  maxLen: number,
): value is string {
  return (
    typeof value === "string" &&
    value.length >= minLen &&
    value.length <= maxLen &&
    BASE64URL_REGEX.test(value)
  );
}

const VALID_TRANSPORTS = new Set([
  "ble",
  "cable",
  "hybrid",
  "internal",
  "nfc",
  "smart-card",
  "usb",
]);

export function validatePasskeyAuthVerifyInput(
  body: Record<string, unknown>,
): ValidationResult<AuthenticationResponseJSON> {
  if (
    !hasOnlyAllowedKeys(body, [
      "id",
      "rawId",
      "response",
      "type",
      "clientExtensionResults",
      "authenticatorAttachment",
    ])
  ) {
    return { ok: false, error: "Invalid passkey payload" };
  }

  if (
    !validateBase64Url(body.id, 1, 512) ||
    !validateBase64Url(body.rawId, 1, 512) ||
    body.type !== "public-key"
  ) {
    return { ok: false, error: "Invalid passkey payload" };
  }

  if (
    body.authenticatorAttachment !== undefined &&
    body.authenticatorAttachment !== "platform" &&
    body.authenticatorAttachment !== "cross-platform"
  ) {
    return { ok: false, error: "Invalid passkey payload" };
  }

  if (
    body.clientExtensionResults !== undefined &&
    !isPlainObject(body.clientExtensionResults)
  ) {
    return { ok: false, error: "Invalid passkey payload" };
  }

  if (!isPlainObject(body.response)) {
    return { ok: false, error: "Invalid passkey response" };
  }

  if (
    !hasOnlyAllowedKeys(body.response, [
      "clientDataJSON",
      "authenticatorData",
      "signature",
      "userHandle",
    ])
  ) {
    return { ok: false, error: "Invalid passkey response" };
  }

  if (
    !validateBase64Url(body.response.clientDataJSON, 1, 4096) ||
    !validateBase64Url(body.response.authenticatorData, 1, 4096) ||
    !validateBase64Url(body.response.signature, 1, 1024)
  ) {
    return { ok: false, error: "Invalid passkey response" };
  }

  if (
    body.response.userHandle !== undefined &&
    body.response.userHandle !== null &&
    !validateBase64Url(body.response.userHandle, 1, 256)
  ) {
    return { ok: false, error: "Invalid passkey response" };
  }

  return { ok: true, data: body as unknown as AuthenticationResponseJSON };
}

export function validatePasskeyRegisterVerifyInput(
  body: Record<string, unknown>,
): ValidationResult<{
  payload: RegistrationResponseJSON;
  deviceName?: string;
}> {
  if (
    !hasOnlyAllowedKeys(body, [
      "id",
      "rawId",
      "response",
      "type",
      "clientExtensionResults",
      "authenticatorAttachment",
      "deviceName",
    ])
  ) {
    return { ok: false, error: "Invalid passkey registration payload" };
  }

  if (
    !validateBase64Url(body.id, 1, 512) ||
    !validateBase64Url(body.rawId, 1, 512) ||
    body.type !== "public-key"
  ) {
    return { ok: false, error: "Invalid passkey registration payload" };
  }

  if (
    body.authenticatorAttachment !== undefined &&
    body.authenticatorAttachment !== "platform" &&
    body.authenticatorAttachment !== "cross-platform"
  ) {
    return { ok: false, error: "Invalid passkey registration payload" };
  }

  if (
    body.clientExtensionResults !== undefined &&
    !isPlainObject(body.clientExtensionResults)
  ) {
    return { ok: false, error: "Invalid passkey registration payload" };
  }

  let deviceName: string | undefined;
  if (body.deviceName !== undefined) {
    if (
      typeof body.deviceName !== "string" ||
      !SAFE_DEVICE_NAME_REGEX.test(body.deviceName) ||
      containsSqlInjection(body.deviceName, "strict")
    ) {
      return { ok: false, error: "Invalid device name" };
    }
    deviceName = body.deviceName;
  }

  if (!isPlainObject(body.response)) {
    return { ok: false, error: "Invalid passkey registration response" };
  }

  if (
    !hasOnlyAllowedKeys(body.response, [
      "clientDataJSON",
      "attestationObject",
      "transports",
      "authenticatorData",
      "publicKey",
      "publicKeyAlgorithm",
    ])
  ) {
    return { ok: false, error: "Invalid passkey registration response" };
  }

  if (
    !validateBase64Url(body.response.clientDataJSON, 1, 4096) ||
    !validateBase64Url(body.response.attestationObject, 1, 16384)
  ) {
    return { ok: false, error: "Invalid passkey registration response" };
  }

  if (
    body.response.authenticatorData !== undefined &&
    !validateBase64Url(body.response.authenticatorData, 1, 4096)
  ) {
    return { ok: false, error: "Invalid passkey registration response" };
  }

  if (
    body.response.publicKey !== undefined &&
    !validateBase64Url(body.response.publicKey, 1, 4096)
  ) {
    return { ok: false, error: "Invalid passkey registration response" };
  }

  if (
    body.response.publicKeyAlgorithm !== undefined &&
    (typeof body.response.publicKeyAlgorithm !== "number" ||
      !Number.isInteger(body.response.publicKeyAlgorithm))
  ) {
    return { ok: false, error: "Invalid passkey registration response" };
  }

  if (body.response.transports !== undefined) {
    if (
      !Array.isArray(body.response.transports) ||
      body.response.transports.length > 10 ||
      !body.response.transports.every(
        (t) => typeof t === "string" && VALID_TRANSPORTS.has(t),
      )
    ) {
      return { ok: false, error: "Invalid passkey transports" };
    }
  }

  return {
    ok: true,
    data: {
      payload: body as unknown as RegistrationResponseJSON,
      deviceName,
    },
  };
}

export function validateCallbackUrl(value: unknown): ValidationResult<string> {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) {
    return { ok: false, error: "Invalid callback URL" };
  }
  if (CRLF_REGEX.test(value) || CONTROL_CHAR_REGEX.test(value)) {
    return { ok: false, error: "Invalid callback URL" };
  }
  // Allow relative internal paths (not protocol-relative //)
  if (value.startsWith("/") && !value.startsWith("//")) {
    return { ok: true, data: value };
  }
  try {
    const parsed = new URL(value);
    const allowedBase = process.env.NEXTAUTH_URL
      ? new URL(process.env.NEXTAUTH_URL)
      : null;
    if (allowedBase && parsed.origin === allowedBase.origin) {
      return { ok: true, data: value };
    }
    if (
      parsed.origin === "https://terriva.vercel.app" ||
      parsed.origin === "http://localhost:3000"
    ) {
      return { ok: true, data: value };
    }
  } catch {
    return { ok: false, error: "Invalid callback URL" };
  }
  return { ok: false, error: "Invalid callback URL" };
}
