import { StorageView } from "@/components/views/storage-view";
import { listLocalBlueprints } from "@/lib/blueprints";
import { getCraftCatalog } from "@/lib/craft-catalog";
import { craftMaterialNames } from "@/lib/craft-materials";
import { listInventory } from "@/lib/inventory";
import { getMinables } from "@/lib/minables";
import { listMiningEntries } from "@/lib/mining";
import { getBaseLocation } from "@/lib/settings";
import { listCrewmates } from "@/lib/reputations";
import { listStockItems } from "@/lib/stock";
import { craftedItemNames, lootItemNames } from "@/lib/storage-items";

export const dynamic = "force-dynamic";

export default async function StoragePage() {
  const [entries, inventory, stock, crewmates, minables, recipes, baseLocation] =
    await Promise.all([
      listMiningEntries(),
      listInventory(),
      listStockItems(),
      listCrewmates(),
      getMinables(),
      Promise.all([
        getCraftCatalog().then((catalog) => catalog.recipes).catch(() => []),
        listLocalBlueprints(),
      ]).then(([catalog, local]) => [...catalog, ...local]),
      getBaseLocation(),
    ]);

  const materialNames = [
    ...minables.materials.map((m) => m.name),
    ...craftMaterialNames(recipes),
  ];

  return (
    <StorageView
      entries={entries}
      inventory={inventory}
      stock={stock}
      crewmates={crewmates}
      materialNames={materialNames}
      lootNames={lootItemNames(recipes, materialNames)}
      craftedNames={craftedItemNames(recipes)}
      minables={minables}
      baseLocation={baseLocation}
    />
  );
}
