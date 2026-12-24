import { createHash } from "node:crypto";
import {
  DEFAULT_DAILY_CAP,
  HARD_MAX_SESSION_CALLS,
  MAX_SESSION_REGULAR_CALLS,
  MAX_SESSION_RETRIES,
  type QuotaFailureCode,
  type SlotLifecycleStatus,
  type UsageSnapshot,
} from "@/lib/previewGuards";
import type { PreviewVariant } from "@/lib/types";

export {
  DEFAULT_DAILY_CAP,
  HARD_MAX_SESSION_CALLS,
  MAX_SESSION_REGULAR_CALLS,
  MAX_SESSION_RETRIES,
};
export type { QuotaFailureCode, SlotLifecycleStatus, UsageSnapshot };

export const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours
export const DAILY_TTL_SECONDS = 60 * 60 * 48; // 48 hours
export const SESSION_MINT_WINDOW_TTL_SECONDS = 120; // 2 minutes
export const DEFAULT_SESSION_CREATE_PER_MIN_CAP = 120;
export const REDIS_KEY_PREFIX = "beardbrief:v1";
const UPSTASH_TIMEOUT_MS = 5_000;

export interface SessionConsentStatus {
  granted: boolean;
  version: string | null;
  grantedAtMs: number | null;
}

export class QuotaStoreError extends Error {
  readonly code: QuotaFailureCode;
  readonly httpStatus: number;

  constructor(code: QuotaFailureCode, message: string, httpStatus: number) {
    super(message);
    this.name = "QuotaStoreError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export type ReserveResult =
  { ok: true; usage: UsageSnapshot } | { ok: false; error: QuotaStoreError };

export interface PreviewQuotaStore {
  readonly mode: "memory-dev" | "upstash-redis";
  readonly isDurable: boolean;
  checkAndReserve(params: {
    sessionId: string;
    optionVariant: PreviewVariant;
    isRetry: boolean;
    dailyCap: number;
    now?: Date;
  }): Promise<ReserveResult>;
  markOptionSucceeded(params: {
    sessionId: string;
    optionVariant: PreviewVariant;
    now?: Date;
  }): Promise<void>;
  markOptionFailed(params: {
    sessionId: string;
    optionVariant: PreviewVariant;
    now?: Date;
  }): Promise<void>;
  getSessionSnapshot(
    sessionId: string,
    dailyCap: number,
    now?: Date
  ): Promise<UsageSnapshot>;
  recordConsent(params: {
    sessionId: string;
    version: string;
    now?: Date;
  }): Promise<void>;
  revokeConsent(params: { sessionId: string; now?: Date }): Promise<void>;
  getConsentStatus(sessionId: string, now?: Date): Promise<SessionConsentStatus>;
  checkSessionMintAllowance(params: {
    perMinuteCap: number;
    now?: Date;
  }): Promise<boolean>;
}

/**
 * Hashes session identifiers before building Redis keys so raw cookie tokens
 * are never stored in Redis or exposed in administrative key listings.
 */
export function buildSessionRedisKey(sessionId: string): string {
  const hash = createHash("sha256").update(sessionId).digest("hex");
  return `${REDIS_KEY_PREFIX}:session:${hash}`;
}

export function buildDailyRedisKey(now = new Date()): string {
  const day = now.toISOString().slice(0, 10);
  return `${REDIS_KEY_PREFIX}:daily:${day}`;
}

export function buildSessionMintRedisKey(now = new Date()): string {
  // Minute bucket YYYYMMDDHHMM in UTC (no IPs or personal data stored).
  const bucket = now.toISOString().slice(0, 16).replace(/[-:T]/g, "");
  return `${REDIS_KEY_PREFIX}:session_mint:${bucket}`;
}

function getQuotaErrorForCode(code: string): QuotaStoreError {
  switch (code) {
    case "daily_cap_exceeded":
      return new QuotaStoreError(
        "daily_cap_exceeded",
        "Daily preview limit reached. Please try again later.",
        429
      );
    case "retry_cap_exceeded":
      return new QuotaStoreError(
        "retry_cap_exceeded",
        "Retry limit reached for this session. Please try again later.",
        429
      );
    case "variant_already_succeeded":
      return new QuotaStoreError(
        "variant_already_succeeded",
        "This preview option was already generated for your session.",
        409
      );
    case "request_in_flight":
      return new QuotaStoreError(
        "request_in_flight",
        "This preview option is already being generated. Please wait.",
        409
      );
    case "session_cap_exceeded":
    default:
      return new QuotaStoreError(
        "session_cap_exceeded",
        "Preview limit reached for this session. Please try again later.",
        429
      );
  }
}

interface InMemorySessionRecord {
  totalCalls: number;
  regularCalls: number;
  retriesUsed: number;
  primaryStatus: SlotLifecycleStatus;
  softerStatus: SlotLifecycleStatus;
  consentGranted: boolean;
  consentVersion: string | null;
  consentAtMs: number | null;
  expiresAtMs: number;
}

const MAX_TRACKED_DEV_SESSIONS = 1000;

/**
 * Non-production, single-process in-memory quota store for local development and tests.
 * Never used as a silent production fallback when live previews are enabled.
 */
export class InMemoryPreviewQuotaStore implements PreviewQuotaStore {
  readonly mode = "memory-dev" as const;
  readonly isDurable = false;

  private dailyCounts = new Map<string, number>();
  private sessionMintCounts = new Map<string, number>();
  private sessions = new Map<string, InMemorySessionRecord>();

  private getTodayKey(now: Date): string {
    return now.toISOString().slice(0, 10);
  }

  private prune(now: Date) {
    const todayKey = this.getTodayKey(now);
    for (const key of this.dailyCounts.keys()) {
      if (key !== todayKey) {
        this.dailyCounts.delete(key);
      }
    }

    const nowMs = now.getTime();
    for (const [key, record] of this.sessions.entries()) {
      if (record.expiresAtMs <= nowMs) {
        this.sessions.delete(key);
      }
    }

    if (this.sessions.size > MAX_TRACKED_DEV_SESSIONS) {
      const oldestKey = this.sessions.keys().next().value;
      if (oldestKey) {
        this.sessions.delete(oldestKey);
      }
    }
  }

  private getActiveRecord(
    sessionKey: string,
    now: Date
  ): InMemorySessionRecord | undefined {
    const existing = this.sessions.get(sessionKey);
    if (!existing) return undefined;
    if (existing.expiresAtMs <= now.getTime()) {
      this.sessions.delete(sessionKey);
      return undefined;
    }
    return existing;
  }

  async checkAndReserve(params: {
    sessionId: string;
    optionVariant: PreviewVariant;
    isRetry: boolean;
    dailyCap: number;
    now?: Date;
  }): Promise<ReserveResult> {
    const now = params.now ?? new Date();
    this.prune(now);

    const todayKey = this.getTodayKey(now);
    const dailyUsed = this.dailyCounts.get(todayKey) ?? 0;
    if (dailyUsed >= params.dailyCap) {
      return { ok: false, error: getQuotaErrorForCode("daily_cap_exceeded") };
    }

    const sessionKey = buildSessionRedisKey(params.sessionId);
    const existing = this.getActiveRecord(sessionKey, now) ?? {
      totalCalls: 0,
      regularCalls: 0,
      retriesUsed: 0,
      primaryStatus: "none" as SlotLifecycleStatus,
      softerStatus: "none" as SlotLifecycleStatus,
      consentGranted: false,
      consentVersion: null,
      consentAtMs: null,
      expiresAtMs: now.getTime() + SESSION_TTL_SECONDS * 1000,
    };

    const statusField =
      params.optionVariant === "primary" ? "primaryStatus" : "softerStatus";
    const slotStatus = existing[statusField];

    if (slotStatus === "succeeded") {
      return { ok: false, error: getQuotaErrorForCode("variant_already_succeeded") };
    }
    if (slotStatus === "pending") {
      return { ok: false, error: getQuotaErrorForCode("request_in_flight") };
    }
    if (existing.totalCalls >= HARD_MAX_SESSION_CALLS) {
      return { ok: false, error: getQuotaErrorForCode("session_cap_exceeded") };
    }

    if (params.isRetry) {
      if (existing.retriesUsed >= MAX_SESSION_RETRIES) {
        return { ok: false, error: getQuotaErrorForCode("retry_cap_exceeded") };
      }
      if (slotStatus !== "failed") {
        return { ok: false, error: getQuotaErrorForCode("retry_cap_exceeded") };
      }
    } else {
      if (existing.regularCalls >= MAX_SESSION_REGULAR_CALLS) {
        return { ok: false, error: getQuotaErrorForCode("session_cap_exceeded") };
      }
      if (slotStatus === "failed") {
        return { ok: false, error: getQuotaErrorForCode("session_cap_exceeded") };
      }
    }

    const updated: InMemorySessionRecord = {
      ...existing,
      totalCalls: existing.totalCalls + 1,
      regularCalls: existing.regularCalls + (params.isRetry ? 0 : 1),
      retriesUsed: existing.retriesUsed + (params.isRetry ? 1 : 0),
      [statusField]: "pending",
      expiresAtMs: now.getTime() + SESSION_TTL_SECONDS * 1000,
    };

    this.sessions.set(sessionKey, updated);
    this.dailyCounts.set(todayKey, dailyUsed + 1);

    return {
      ok: true,
      usage: {
        sessionCallsUsed: updated.totalCalls,
        maxSessionCalls: HARD_MAX_SESSION_CALLS,
        retriesUsed: updated.retriesUsed,
        retriesRemaining: Math.max(0, MAX_SESSION_RETRIES - updated.retriesUsed),
        dailyCallsUsed: dailyUsed + 1,
        dailyCap: params.dailyCap,
        primaryStatus: updated.primaryStatus,
        softerStatus: updated.softerStatus,
      },
    };
  }

  async markOptionSucceeded(params: {
    sessionId: string;
    optionVariant: PreviewVariant;
    now?: Date;
  }): Promise<void> {
    const now = params.now ?? new Date();
    const sessionKey = buildSessionRedisKey(params.sessionId);
    const existing = this.getActiveRecord(sessionKey, now);
    if (!existing) return;

    const statusField =
      params.optionVariant === "primary" ? "primaryStatus" : "softerStatus";
    existing[statusField] = "succeeded";
    existing.expiresAtMs = now.getTime() + SESSION_TTL_SECONDS * 1000;
  }

  async markOptionFailed(params: {
    sessionId: string;
    optionVariant: PreviewVariant;
    now?: Date;
  }): Promise<void> {
    const now = params.now ?? new Date();
    const sessionKey = buildSessionRedisKey(params.sessionId);
    const existing = this.getActiveRecord(sessionKey, now);
    if (!existing) return;

    const statusField =
      params.optionVariant === "primary" ? "primaryStatus" : "softerStatus";
    existing[statusField] = "failed";
    existing.expiresAtMs = now.getTime() + SESSION_TTL_SECONDS * 1000;
  }

  async getSessionSnapshot(
    sessionId: string,
    dailyCap: number,
    now = new Date()
  ): Promise<UsageSnapshot> {
    this.prune(now);
    const todayKey = this.getTodayKey(now);
    const dailyUsed = this.dailyCounts.get(todayKey) ?? 0;
    const existing = this.getActiveRecord(buildSessionRedisKey(sessionId), now);
    const totalCalls = existing?.totalCalls ?? 0;
    const retriesUsed = existing?.retriesUsed ?? 0;

    return {
      sessionCallsUsed: totalCalls,
      maxSessionCalls: HARD_MAX_SESSION_CALLS,
      retriesUsed,
      retriesRemaining: Math.max(0, MAX_SESSION_RETRIES - retriesUsed),
      dailyCallsUsed: dailyUsed,
      dailyCap,
      primaryStatus: existing?.primaryStatus ?? "none",
      softerStatus: existing?.softerStatus ?? "none",
    };
  }

  async recordConsent(params: {
    sessionId: string;
    version: string;
    now?: Date;
  }): Promise<void> {
    const now = params.now ?? new Date();
    this.prune(now);
    const sessionKey = buildSessionRedisKey(params.sessionId);
    const existing = this.getActiveRecord(sessionKey, now) ?? {
      totalCalls: 0,
      regularCalls: 0,
      retriesUsed: 0,
      primaryStatus: "none" as SlotLifecycleStatus,
      softerStatus: "none" as SlotLifecycleStatus,
      consentGranted: false,
      consentVersion: null,
      consentAtMs: null,
      expiresAtMs: now.getTime() + SESSION_TTL_SECONDS * 1000,
    };
    existing.consentGranted = true;
    existing.consentVersion = params.version;
    existing.consentAtMs = now.getTime();
    existing.expiresAtMs = now.getTime() + SESSION_TTL_SECONDS * 1000;
    this.sessions.set(sessionKey, existing);
  }

  async revokeConsent(params: { sessionId: string; now?: Date }): Promise<void> {
    const now = params.now ?? new Date();
    const sessionKey = buildSessionRedisKey(params.sessionId);
    const existing = this.getActiveRecord(sessionKey, now);
    if (!existing) return;
    // Clear consent acknowledgement only — NEVER reset preview call or retry counters.
    existing.consentGranted = false;
    existing.consentVersion = null;
    existing.consentAtMs = null;
    existing.expiresAtMs = now.getTime() + SESSION_TTL_SECONDS * 1000;
  }

  async getConsentStatus(
    sessionId: string,
    now = new Date()
  ): Promise<SessionConsentStatus> {
    this.prune(now);
    const existing = this.getActiveRecord(buildSessionRedisKey(sessionId), now);
    if (!existing || !existing.consentGranted) {
      return { granted: false, version: null, grantedAtMs: null };
    }
    return {
      granted: true,
      version: existing.consentVersion,
      grantedAtMs: existing.consentAtMs,
    };
  }

  async checkSessionMintAllowance(params: {
    perMinuteCap: number;
    now?: Date;
  }): Promise<boolean> {
    const now = params.now ?? new Date();
    const bucketKey = buildSessionMintRedisKey(now);
    for (const key of this.sessionMintCounts.keys()) {
      if (key !== bucketKey) {
        this.sessionMintCounts.delete(key);
      }
    }
    const current = this.sessionMintCounts.get(bucketKey) ?? 0;
    if (current >= params.perMinuteCap) {
      return false;
    }
    this.sessionMintCounts.set(bucketKey, current + 1);
    return true;
  }

  reset() {
    this.dailyCounts.clear();
    this.sessionMintCounts.clear();
    this.sessions.clear();
  }
}

/**
 * Atomic Redis Lua script:
 * Checks daily cap, per-variant idempotency/in-flight state, 2 regular calls,
 * 1 retry allowance, and 3 hard max atomically in a single Redis round-trip.
 */
export const RESERVE_LUA_SCRIPT = `
local sessionKey = KEYS[1]
local dailyKey = KEYS[2]

local statusField = ARGV[1]
local isRetry = tonumber(ARGV[2])
local dailyCap = tonumber(ARGV[3])
local maxRegular = tonumber(ARGV[4])
local maxRetries = tonumber(ARGV[5])
local hardMax = tonumber(ARGV[6])
local sessionTtl = tonumber(ARGV[7])
local dailyTtl = tonumber(ARGV[8])

local dailyUsed = tonumber(redis.call("GET", dailyKey) or "0")
if dailyUsed >= dailyCap then
  return {"ERR", "daily_cap_exceeded"}
end

local totalCalls = tonumber(redis.call("HGET", sessionKey, "totalCalls") or "0")
local regularCalls = tonumber(redis.call("HGET", sessionKey, "regularCalls") or "0")
local retriesUsed = tonumber(redis.call("HGET", sessionKey, "retriesUsed") or "0")
local primaryStatus = redis.call("HGET", sessionKey, "primaryStatus") or "none"
local softerStatus = redis.call("HGET", sessionKey, "softerStatus") or "none"

local slotStatus = primaryStatus
if statusField == "softerStatus" then
  slotStatus = softerStatus
end

if slotStatus == "succeeded" then
  return {"ERR", "variant_already_succeeded"}
end
if slotStatus == "pending" then
  return {"ERR", "request_in_flight"}
end
if totalCalls >= hardMax then
  return {"ERR", "session_cap_exceeded"}
end

if isRetry == 1 then
  if retriesUsed >= maxRetries then
    return {"ERR", "retry_cap_exceeded"}
  end
  if slotStatus ~= "failed" then
    return {"ERR", "retry_cap_exceeded"}
  end
  retriesUsed = retriesUsed + 1
else
  if regularCalls >= maxRegular then
    return {"ERR", "session_cap_exceeded"}
  end
  if slotStatus == "failed" then
    return {"ERR", "session_cap_exceeded"}
  end
  regularCalls = regularCalls + 1
end

totalCalls = totalCalls + 1
if statusField == "softerStatus" then
  softerStatus = "pending"
else
  primaryStatus = "pending"
end

redis.call("HSET", sessionKey,
  "totalCalls", tostring(totalCalls),
  "regularCalls", tostring(regularCalls),
  "retriesUsed", tostring(retriesUsed),
  "primaryStatus", primaryStatus,
  "softerStatus", softerStatus
)
redis.call("EXPIRE", sessionKey, sessionTtl)

local newDailyUsed = redis.call("INCR", dailyKey)
if newDailyUsed == 1 or redis.call("TTL", dailyKey) < 0 then
  redis.call("EXPIRE", dailyKey, dailyTtl)
end

return {"OK", tostring(totalCalls), tostring(retriesUsed), tostring(newDailyUsed), primaryStatus, softerStatus}
`;

export const MARK_SLOT_LUA_SCRIPT = `
local sessionKey = KEYS[1]
local statusField = ARGV[1]
local newStatus = ARGV[2]
local sessionTtl = tonumber(ARGV[3])

if redis.call("EXISTS", sessionKey) == 1 then
  redis.call("HSET", sessionKey, statusField, newStatus)
  redis.call("EXPIRE", sessionKey, sessionTtl)
end
return "OK"
`;

export const SNAPSHOT_LUA_SCRIPT = `
local sessionKey = KEYS[1]
local dailyKey = KEYS[2]

local dailyUsed = tonumber(redis.call("GET", dailyKey) or "0")
local totalCalls = tonumber(redis.call("HGET", sessionKey, "totalCalls") or "0")
local retriesUsed = tonumber(redis.call("HGET", sessionKey, "retriesUsed") or "0")
local primaryStatus = redis.call("HGET", sessionKey, "primaryStatus") or "none"
local softerStatus = redis.call("HGET", sessionKey, "softerStatus") or "none"

return {tostring(totalCalls), tostring(retriesUsed), tostring(dailyUsed), primaryStatus, softerStatus}
`;

export const RECORD_CONSENT_LUA_SCRIPT = `
local sessionKey = KEYS[1]
local version = ARGV[1]
local grantedAtMs = ARGV[2]
local sessionTtl = tonumber(ARGV[3])

redis.call("HSET", sessionKey,
  "consentGranted", "1",
  "consentVersion", version,
  "consentAtMs", grantedAtMs
)
redis.call("EXPIRE", sessionKey, sessionTtl)
return "OK"
`;

export const REVOKE_CONSENT_LUA_SCRIPT = `
local sessionKey = KEYS[1]
local sessionTtl = tonumber(ARGV[1])

if redis.call("EXISTS", sessionKey) == 1 then
  redis.call("HSET", sessionKey, "consentGranted", "0")
  redis.call("HDEL", sessionKey, "consentVersion", "consentAtMs")
  redis.call("EXPIRE", sessionKey, sessionTtl)
end
return "OK"
`;

export const GET_CONSENT_LUA_SCRIPT = `
local sessionKey = KEYS[1]
local granted = redis.call("HGET", sessionKey, "consentGranted") or "0"
local version = redis.call("HGET", sessionKey, "consentVersion") or ""
local grantedAtMs = redis.call("HGET", sessionKey, "consentAtMs") or ""
return {granted, version, grantedAtMs}
`;

export const CHECK_SESSION_MINT_LUA_SCRIPT = `
local mintKey = KEYS[1]
local cap = tonumber(ARGV[1])
local ttl = tonumber(ARGV[2])

local current = tonumber(redis.call("GET", mintKey) or "0")
if current >= cap then
  return 0
end
local nextVal = redis.call("INCR", mintKey)
if nextVal == 1 or redis.call("TTL", mintKey) < 0 then
  redis.call("EXPIRE", mintKey, ttl)
end
return 1
`;

export interface UpstashRedisConfig {
  url: string;
  token: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

function parseSlotStatus(raw: unknown): SlotLifecycleStatus {
  if (raw === "pending" || raw === "succeeded" || raw === "failed") {
    return raw;
  }
  return "none";
}

/**
 * Durable, distributed quota store backed by Upstash Redis REST API.
 * Uses zero external dependencies and stores only hashed session keys, numeric
 * counters, and slot status enums — never photos, prompts, or raw session tokens.
 */
export class UpstashRedisQuotaStore implements PreviewQuotaStore {
  readonly mode = "upstash-redis" as const;
  readonly isDurable = true;

  private readonly url: string;
  private readonly token: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(config: UpstashRedisConfig) {
    this.url = config.url.replace(/\/+$/, "");
    this.token = config.token;
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.timeoutMs = config.timeoutMs ?? UPSTASH_TIMEOUT_MS;
  }

  private async runEval(
    script: string,
    keys: string[],
    args: string[]
  ): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    let response: Response;
    try {
      response = await this.fetchImpl(this.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(["EVAL", script, String(keys.length), ...keys, ...args]),
        signal: controller.signal,
      });
    } catch {
      throw new QuotaStoreError(
        "storage_unavailable",
        "Preview quota service is temporarily unavailable. Please try again later.",
        503
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new QuotaStoreError(
        "storage_unavailable",
        "Preview quota service is temporarily unavailable. Please try again later.",
        503
      );
    }

    let payload: { result?: unknown; error?: unknown };
    try {
      payload = (await response.json()) as { result?: unknown; error?: unknown };
    } catch {
      throw new QuotaStoreError(
        "storage_unavailable",
        "Preview quota service returned an invalid response. Please try again later.",
        503
      );
    }

    if (payload.error) {
      throw new QuotaStoreError(
        "storage_unavailable",
        "Preview quota service encountered an error. Please try again later.",
        503
      );
    }

    return payload.result;
  }

  async checkAndReserve(params: {
    sessionId: string;
    optionVariant: PreviewVariant;
    isRetry: boolean;
    dailyCap: number;
    now?: Date;
  }): Promise<ReserveResult> {
    const now = params.now ?? new Date();
    const sessionKey = buildSessionRedisKey(params.sessionId);
    const dailyKey = buildDailyRedisKey(now);
    const statusField =
      params.optionVariant === "primary" ? "primaryStatus" : "softerStatus";

    const result = await this.runEval(
      RESERVE_LUA_SCRIPT,
      [sessionKey, dailyKey],
      [
        statusField,
        params.isRetry ? "1" : "0",
        String(params.dailyCap),
        String(MAX_SESSION_REGULAR_CALLS),
        String(MAX_SESSION_RETRIES),
        String(HARD_MAX_SESSION_CALLS),
        String(SESSION_TTL_SECONDS),
        String(DAILY_TTL_SECONDS),
      ]
    );

    if (!Array.isArray(result) || result.length < 2) {
      throw new QuotaStoreError(
        "storage_unavailable",
        "Preview quota service returned an unexpected result. Please try again later.",
        503
      );
    }

    if (result[0] === "ERR") {
      return { ok: false, error: getQuotaErrorForCode(String(result[1])) };
    }

    if (result[0] !== "OK" || result.length < 6) {
      throw new QuotaStoreError(
        "storage_unavailable",
        "Preview quota service returned an unexpected result. Please try again later.",
        503
      );
    }

    const totalCalls = Number.parseInt(String(result[1]), 10);
    const retriesUsed = Number.parseInt(String(result[2]), 10);
    const dailyCallsUsed = Number.parseInt(String(result[3]), 10);

    return {
      ok: true,
      usage: {
        sessionCallsUsed: totalCalls,
        maxSessionCalls: HARD_MAX_SESSION_CALLS,
        retriesUsed,
        retriesRemaining: Math.max(0, MAX_SESSION_RETRIES - retriesUsed),
        dailyCallsUsed,
        dailyCap: params.dailyCap,
        primaryStatus: parseSlotStatus(result[4]),
        softerStatus: parseSlotStatus(result[5]),
      },
    };
  }

  async markOptionSucceeded(params: {
    sessionId: string;
    optionVariant: PreviewVariant;
    now?: Date;
  }): Promise<void> {
    const statusField =
      params.optionVariant === "primary" ? "primaryStatus" : "softerStatus";
    await this.runEval(
      MARK_SLOT_LUA_SCRIPT,
      [buildSessionRedisKey(params.sessionId)],
      [statusField, "succeeded", String(SESSION_TTL_SECONDS)]
    );
  }

  async markOptionFailed(params: {
    sessionId: string;
    optionVariant: PreviewVariant;
    now?: Date;
  }): Promise<void> {
    const statusField =
      params.optionVariant === "primary" ? "primaryStatus" : "softerStatus";
    await this.runEval(
      MARK_SLOT_LUA_SCRIPT,
      [buildSessionRedisKey(params.sessionId)],
      [statusField, "failed", String(SESSION_TTL_SECONDS)]
    );
  }

  async getSessionSnapshot(
    sessionId: string,
    dailyCap: number,
    now = new Date()
  ): Promise<UsageSnapshot> {
    const result = await this.runEval(
      SNAPSHOT_LUA_SCRIPT,
      [buildSessionRedisKey(sessionId), buildDailyRedisKey(now)],
      []
    );

    if (!Array.isArray(result) || result.length < 5) {
      throw new QuotaStoreError(
        "storage_unavailable",
        "Preview quota service returned an unexpected snapshot. Please try again later.",
        503
      );
    }

    const totalCalls = Number.parseInt(String(result[0]), 10);
    const retriesUsed = Number.parseInt(String(result[1]), 10);
    const dailyCallsUsed = Number.parseInt(String(result[2]), 10);

    return {
      sessionCallsUsed: totalCalls,
      maxSessionCalls: HARD_MAX_SESSION_CALLS,
      retriesUsed,
      retriesRemaining: Math.max(0, MAX_SESSION_RETRIES - retriesUsed),
      dailyCallsUsed,
      dailyCap,
      primaryStatus: parseSlotStatus(result[3]),
      softerStatus: parseSlotStatus(result[4]),
    };
  }

  async recordConsent(params: {
    sessionId: string;
    version: string;
    now?: Date;
  }): Promise<void> {
    const now = params.now ?? new Date();
    await this.runEval(
      RECORD_CONSENT_LUA_SCRIPT,
      [buildSessionRedisKey(params.sessionId)],
      [params.version, String(now.getTime()), String(SESSION_TTL_SECONDS)]
    );
  }

  async revokeConsent(params: { sessionId: string; now?: Date }): Promise<void> {
    await this.runEval(
      REVOKE_CONSENT_LUA_SCRIPT,
      [buildSessionRedisKey(params.sessionId)],
      [String(SESSION_TTL_SECONDS)]
    );
  }

  async getConsentStatus(sessionId: string): Promise<SessionConsentStatus> {
    const result = await this.runEval(
      GET_CONSENT_LUA_SCRIPT,
      [buildSessionRedisKey(sessionId)],
      []
    );
    if (!Array.isArray(result) || result.length < 3) {
      throw new QuotaStoreError(
        "storage_unavailable",
        "Preview consent service returned an unexpected status. Please try again later.",
        503
      );
    }
    const granted = String(result[0]) === "1";
    const version = String(result[1] || "") || null;
    const rawTs = String(result[2] || "");
    const parsedTs = rawTs ? Number.parseInt(rawTs, 10) : NaN;

    return {
      granted,
      version: granted ? version : null,
      grantedAtMs: granted && Number.isFinite(parsedTs) ? parsedTs : null,
    };
  }

  async checkSessionMintAllowance(params: {
    perMinuteCap: number;
    now?: Date;
  }): Promise<boolean> {
    const now = params.now ?? new Date();
    const result = await this.runEval(
      CHECK_SESSION_MINT_LUA_SCRIPT,
      [buildSessionMintRedisKey(now)],
      [String(params.perMinuteCap), String(SESSION_MINT_WINDOW_TTL_SECONDS)]
    );
    return Number(result) === 1;
  }
}

export const defaultDevInMemoryQuotaStore = new InMemoryPreviewQuotaStore();

export function getQuotaStoreConfigStatus(
  env: Record<string, string | undefined> = process.env,
  options: { liveProviderActive?: boolean } = {}
): {
  mode: "upstash-redis" | "memory-dev" | "unconfigured";
  durableConfigured: boolean;
} {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const isProd = env.NODE_ENV === "production";
  const requireDurable =
    env.REQUIRE_DURABLE_QUOTA?.toLowerCase() === "true" ||
    (isProd && options.liveProviderActive === true);

  if (url && token) {
    if (isProd && !url.startsWith("https://")) {
      return { mode: "unconfigured", durableConfigured: false };
    }
    return { mode: "upstash-redis", durableConfigured: true };
  }

  // Partial credentials are always treated as misconfigured.
  if (url || token || requireDurable) {
    return { mode: "unconfigured", durableConfigured: false };
  }

  return { mode: "memory-dev", durableConfigured: false };
}

/**
 * Resolves the active PreviewQuotaStore.
 * Production with live previews (or REQUIRE_DURABLE_QUOTA=true) MUST configure
 * Upstash Redis; it never silently falls back to in-memory storage.
 */
export function resolvePreviewQuotaStore(
  env: Record<string, string | undefined> = process.env,
  options: { liveProviderActive?: boolean; fetchImpl?: typeof fetch } = {}
): { ok: true; store: PreviewQuotaStore } | { ok: false; error: QuotaStoreError } {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const status = getQuotaStoreConfigStatus(env, options);

  if (status.mode === "upstash-redis" && url && token) {
    return {
      ok: true,
      store: new UpstashRedisQuotaStore({
        url,
        token,
        fetchImpl: options.fetchImpl,
      }),
    };
  }

  if (status.mode === "unconfigured") {
    return {
      ok: false,
      error: new QuotaStoreError(
        "storage_not_configured",
        "Durable preview quota storage is not properly configured. Please try again later.",
        503
      ),
    };
  }

  return {
    ok: true,
    store: defaultDevInMemoryQuotaStore,
  };
}
