export type ApiErrorCode = "bad_request" | "validation_failed" | "rate_limited" | "internal";

/** Standard error body: { error: { code, message, fields? } }. */
export function apiError(
  status: 400 | 422 | 429 | 500,
  code: ApiErrorCode,
  message: string,
  extra: { fields?: Record<string, string>; retryAfter?: number } = {},
): Response {
  const headers: HeadersInit = extra.retryAfter ? { "Retry-After": String(extra.retryAfter) } : {};
  return Response.json(
    { error: { code, message, ...(extra.fields ? { fields: extra.fields } : {}) } },
    { status, headers },
  );
}

export const INTERNAL_MESSAGE = "잠시 후 다시 시도해 주세요.";
