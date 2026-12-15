import { SID_PATTERN } from "@/lib/rsi/parse";
import { configuredOrgSid } from "@/lib/rsi/client";

/** Normalise a user-entered org SID; fall back to the server ORG_SID. */
export function resolveOrgSid(input: string | null | undefined): string | null {
  const typed = input?.trim().toUpperCase() ?? "";
  if (typed && SID_PATTERN.test(typed)) return typed;
  return configuredOrgSid();
}
