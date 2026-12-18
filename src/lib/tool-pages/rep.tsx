import { RepView } from "@/components/views/rep-view";
import { getFactionCatalog } from "@/lib/faction-catalog";
import { listCrewmates, listReputations } from "@/lib/reputations";

export async function RepToolPage({
  viewOrgSid = null,
}: {
  viewOrgSid?: string | null;
}) {
  const [catalog, crewmates, reputations] = await Promise.all([
    getFactionCatalog(),
    listCrewmates(),
    listReputations(),
  ]);

  return (
    <RepView
      catalog={catalog}
      crewmates={crewmates}
      reputations={reputations}
      viewOrgSid={viewOrgSid}
    />
  );
}
