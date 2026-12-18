import { gateOrgRoute, type OrgRouteParams } from "@/lib/org-route";
import { RepToolPage } from "@/lib/tool-pages/rep";

export const dynamic = "force-dynamic";

export default async function OrgRepPage({ params }: { params: OrgRouteParams }) {
  const gate = await gateOrgRoute(params);
  if ("denied" in gate) return gate.denied;
  return <RepToolPage viewOrgSid={gate.sid} />;
}
