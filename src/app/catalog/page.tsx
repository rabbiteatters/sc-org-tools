import { CatalogView } from "@/components/views/catalog-view";
import { listInventory } from "@/lib/inventory";
import { listCrewmates, listReputations } from "@/lib/reputations";
import { getScmdbCatalog } from "@/lib/scmdb-catalog";

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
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
    />
  );
}
