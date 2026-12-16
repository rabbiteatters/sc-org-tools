import { gateOrgRoute, type OrgRouteParams } from "@/lib/org-route";
import { CraftToolPage } from "@/lib/tool-pages/craft";

export const dynamic = "force-dynamic";

export default async function OrgCraftPage({ params }: { params: OrgRouteParams }) {
  const gate = await gateOrgRoute(params);
  if ("denied" in gate) return gate.denied;
  return <CraftToolPage viewOrgSid={gate.sid} />;
}
