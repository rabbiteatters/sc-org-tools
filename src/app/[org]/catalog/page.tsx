import { gateOrgRoute, type OrgRouteParams } from "@/lib/org-route";
import { CatalogToolPage } from "@/lib/tool-pages/catalog";

export const dynamic = "force-dynamic";

export default async function OrgCatalogPage({ params }: { params: OrgRouteParams }) {
  const gate = await gateOrgRoute(params);
  if ("denied" in gate) return gate.denied;
  return <CatalogToolPage viewOrgSid={gate.sid} />;
}
