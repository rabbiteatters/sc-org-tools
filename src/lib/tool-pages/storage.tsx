import { currentAccess } from "@/lib/auth/accounts";
import { StorageView } from "@/components/views/storage-view";
import { listLocalBlueprints } from "@/lib/blueprints";
import { getCraftCatalog } from "@/lib/craft-catalog";
import { craftMaterialNames } from "@/lib/craft-materials";
import { listInventory } from "@/lib/inventory";
import { getLocations } from "@/lib/locations";
import { getMinables } from "@/lib/minables";
import { getOreQuality } from "@/lib/ore-quality";
import { listMiningEntries } from "@/lib/mining";
import { getBaseLocation } from "@/lib/settings";
import { listCrewmates } from "@/lib/reputations";
import { listStockItems } from "@/lib/stock";
import { craftedItemNames, lootItemNames } from "@/lib/storage-items";

export async function StorageToolPage({
  viewOrgSid = null,
}: {
  viewOrgSid?: string | null;
}) {
  const [
    entries,
    inventory,
    stock,
    crewmates,
    minables,
    oreQuality,
    locationsPayload,
    recipes,
    access,
    baseLocation,
  ] = await Promise.all([
    listMiningEntries(),
    listInventory(),
    listStockItems(),
    listCrewmates(),
    getMinables(),
    getOreQuality(),
    getLocations(),
    Promise.all([
      getCraftCatalog()
        .then((catalog) => catalog.recipes)
        .catch(() => []),
      listLocalBlueprints(),
    ]).then(([catalog, local]) => [...catalog, ...local]),
    currentAccess(),
    getBaseLocation(viewOrgSid),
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
      access={access}
      minables={minables}
      oreQuality={oreQuality}
      locations={locationsPayload.locations}
      baseLocation={baseLocation}
      viewOrgSid={viewOrgSid}
    />
  );
}
