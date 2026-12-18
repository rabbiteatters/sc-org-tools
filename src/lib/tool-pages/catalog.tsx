import { CatalogView } from "@/components/views/catalog-view";
import { listInventory } from "@/lib/inventory";
import { listCrewmates, listReputations } from "@/lib/reputations";
import { getScmdbCatalog } from "@/lib/scmdb-catalog";

export async function CatalogToolPage({
  viewOrgSid = null,
}: {
  viewOrgSid?: string | null;
}) {
  const [catalog, crewmates, reputations, inventory] = await Promise.all([
    getScmdbCatalog(),
    listCrewmates(),
    listReputations(),
    listInventory(),
  ]);

  return (
    <CatalogView
      catalog={catalog}
      crewmates={crewmates}
      reputations={reputations}
      inventory={inventory}
      viewOrgSid={viewOrgSid}
    />
  );
}
