import { decrypt, safeEqual } from "./security";

type FlowReason = "missing_cookie" | "invalid_cookie" | "invalid_state" | "expired_flow";
export class OAuthFlowError extends Error {
  constructor(readonly reason: FlowReason) { super(reason); this.name = "OAuthFlowError"; }
}

export function readOAuthFlow(encrypted: string | undefined, state: string | null, key: Buffer, now = Date.now()): { state: string; verifier: string } {
  if (!encrypted) throw new OAuthFlowError("missing_cookie");
  let flow;
  try { flow = JSON.parse(decrypt(encrypted, key, "oauth")); }
  catch { throw new OAuthFlowError("invalid_cookie"); }
  if (!flow || typeof flow.state !== "string" || typeof flow.verifier !== "string" || typeof flow.createdAt !== "number") throw new OAuthFlowError("invalid_cookie");
  if (!state || !safeEqual(flow.state, state)) throw new OAuthFlowError("invalid_state");
  if (now - flow.createdAt > 600_000 || flow.createdAt > now) throw new OAuthFlowError("expired_flow");
  return { state: flow.state, verifier: flow.verifier };
}

export type LoginStage = "configuration" | "flow" | "token_exchange" | "membership" | "session";
export function safeOAuthDiagnostic(error: unknown, stage: LoginStage) {
  // Never include error.message, URLs, bodies, causes, authorization codes or tokens.
  const source = error as { error?: unknown; code?: unknown; response?: unknown } | null;
  const allowedErrors = ["invalid_client", "invalid_grant", "invalid_request", "invalid_scope", "unsupported_grant_type", "access_denied"];
  const providerError = typeof source?.error === "string" && allowedErrors.includes(source.error) ? source.error : undefined;
  const protocolCode = typeof source?.code === "string" && /^OAUTH_[A-Z_]{1,60}$/.test(source.code) ? source.code : undefined;
  const type = error instanceof Error && /^[A-Za-z]+Error$|^Error$/.test(error.name) ? error.name : "UnknownError";
  return {
    stage, type,
    ...(error instanceof OAuthFlowError ? { reason: error.reason } : {}),
    ...(providerError ? { providerError } : {}),
    ...(protocolCode ? { protocolCode } : {}),
    ...(source?.response instanceof Response ? { status: source.response.status } : {}),
  };
}
