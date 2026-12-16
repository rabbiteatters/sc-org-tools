import { RepView } from "@/components/views/rep-view";
import { getFactionCatalog } from "@/lib/faction-catalog";
import { listCrewmates, listReputations } from "@/lib/reputations";

export const dynamic = "force-dynamic";

export default async function RepPage() {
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
    />
  );
}
