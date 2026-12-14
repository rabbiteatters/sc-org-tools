export type ActionResult =
  | { ok: true; notice: string }
  | { ok: false; error: string };

const DEMO: ActionResult = {
  ok: false,
  error: "Demo only: the static preview cannot sign in or call RSI.",
};

export async function startHandleClaimAction(): Promise<ActionResult> {
  return DEMO;
}
export async function verifyHandleAction(): Promise<ActionResult> {
  return DEMO;
}
export async function recheckOrgAction(): Promise<ActionResult> {
  return DEMO;
}
export async function unlinkHandleAction(): Promise<ActionResult> {
  return DEMO;
}
export async function logoutAction(): Promise<ActionResult> {
  return DEMO;
}
