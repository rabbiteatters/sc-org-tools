import { MiningView } from "@/components/views/mining-view";
import { listInventory } from "@/lib/inventory";
import { craftMaterialNames } from "@/lib/craft-materials";
import { getCraftCatalog } from "@/lib/craft-catalog";
import { getLocations } from "@/lib/locations";
import { getMinables } from "@/lib/minables";
import { getOreQuality } from "@/lib/ore-quality";
import { listMiningEntries } from "@/lib/mining";
import { materialInventory } from "@/lib/holdings";
import { listStockItems } from "@/lib/stock";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [entries, fullInventory, stock, minables, oreQuality, locationsPayload, craftMaterials] =
    await Promise.all([
      listMiningEntries(),
      listInventory(),
      listStockItems(),
      getMinables(),
      getOreQuality(),
      getLocations(),
      getCraftCatalog()
        .then((catalog) => craftMaterialNames(catalog.recipes))
        .catch(() => []),
    ]);

  const inventory = materialInventory(fullInventory, stock, entries);

  return (
    <MiningView
      entries={entries}
      inventory={inventory}
      minables={minables}
      oreQuality={oreQuality}
      locations={locationsPayload.locations}
      craftMaterials={craftMaterials}
    />
  );
}
