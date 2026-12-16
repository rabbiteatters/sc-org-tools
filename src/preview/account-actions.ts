import {
  claimLandingHandle,
  signOutLandingDemo,
  unlinkHandle,
  verifyLandingHandle,
  type LandingAuthResult,
} from "@/preview/landing-auth";

export type ActionResult =
  | { ok: true; notice: string }
  | { ok: false; error: string };

function fromLanding(result: LandingAuthResult): ActionResult {
  return result.ok
    ? { ok: true, notice: result.notice }
    : { ok: false, error: result.error };
}

export async function startHandleClaimAction(formData?: FormData): Promise<ActionResult> {
  return fromLanding(
    claimLandingHandle(
      String(formData?.get("orgSid") ?? ""),
      String(formData?.get("handle") ?? ""),
    ),
  );
}

export async function verifyHandleAction(formData?: FormData): Promise<ActionResult> {
  void formData;
  return fromLanding(verifyLandingHandle());
}

export async function recheckOrgAction(formData?: FormData): Promise<ActionResult> {
  void formData;
  const result = verifyLandingHandle();
  if (result.ok && result.state.handleVerified) {
    return {
      ok: true,
      notice: `Local org check for ${result.state.orgSid ?? "your org"} is up to date.`,
    };
  }
  return fromLanding(result);
}

export async function unlinkHandleAction(): Promise<ActionResult> {
  return fromLanding(unlinkHandle());
}

export async function logoutAction(): Promise<ActionResult> {
  return fromLanding(signOutLandingDemo());
}
