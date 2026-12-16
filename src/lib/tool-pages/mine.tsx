import { MiningView } from "@/components/views/mining-view";
import { listInventory } from "@/lib/inventory";
import { getLocations } from "@/lib/locations";
import { getMinables } from "@/lib/minables";
import { getOreQuality } from "@/lib/ore-quality";
import { listMiningEntries } from "@/lib/mining";
import { materialInventory, minableInventory } from "@/lib/holdings";
import { getBaseLocation } from "@/lib/settings";
import { listStockItems } from "@/lib/stock";

export async function MineToolPage({ viewOrgSid = null }: { viewOrgSid?: string | null }) {
  const [entries, fullInventory, stock, minables, oreQuality, locationsPayload, baseLocation] =
    await Promise.all([
      listMiningEntries(),
      listInventory(),
      listStockItems(),
      getMinables(),
      getOreQuality(),
      getLocations(),
      getBaseLocation(viewOrgSid),
    ]);

  const inventory = minableInventory(materialInventory(fullInventory, stock, entries), minables);

  return (
    <MiningView
      entries={entries}
      inventory={inventory}
      minables={minables}
      oreQuality={oreQuality}
      locations={locationsPayload.locations}
      baseLocation={baseLocation}
      viewOrgSid={viewOrgSid}
    />
  );
}
