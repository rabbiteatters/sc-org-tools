import { gateOrgRoute, type OrgRouteParams } from "@/lib/org-route";
import { MineToolPage } from "@/lib/tool-pages/mine";

export const dynamic = "force-dynamic";

export default async function OrgMinePage({ params }: { params: OrgRouteParams }) {
  const gate = await gateOrgRoute(params);
  if ("denied" in gate) return gate.denied;
  return <MineToolPage viewOrgSid={gate.sid} />;
}
