import { gateOrgRoute, type OrgRouteParams } from "@/lib/org-route";
import { StorageToolPage } from "@/lib/tool-pages/storage";

export const dynamic = "force-dynamic";

export default async function OrgStoragePage({ params }: { params: OrgRouteParams }) {
  const gate = await gateOrgRoute(params);
  if ("denied" in gate) return gate.denied;
  return <StorageToolPage viewOrgSid={gate.sid} />;
}
