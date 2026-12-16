import {
  claimLandingHandle,
  recheckLandingOrg,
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
  return fromLanding(recheckLandingOrg(String(formData?.get("orgSid") ?? "")));
}

export async function unlinkHandleAction(): Promise<ActionResult> {
  return fromLanding(unlinkHandle());
}

export async function logoutAction(): Promise<ActionResult> {
  return fromLanding(signOutLandingDemo());
}
