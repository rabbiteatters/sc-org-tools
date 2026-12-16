import { redirect } from "next/navigation";
import { orgPath } from "@/lib/app-paths";
import { gateOrgRoute, type OrgRouteParams } from "@/lib/org-route";

export const dynamic = "force-dynamic";

/** `/{ORG}` → `/{ORG}/home` (or Access Denied). */
export default async function OrgIndexPage({ params }: { params: OrgRouteParams }) {
  const gate = await gateOrgRoute(params);
  if ("denied" in gate) return gate.denied;
  redirect(orgPath(gate.sid, "home"));
}
