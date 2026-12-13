import { MiningView } from "@/components/views/mining-view";
import { listInventory } from "@/lib/inventory";
import { getLocations } from "@/lib/locations";
import { getMinables } from "@/lib/minables";
import { getOreQuality } from "@/lib/ore-quality";
import { listMiningEntries, summarizeByMaterial } from "@/lib/mining";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [entries, byMaterial, inventory, minables, oreQuality, locationsPayload] =
    await Promise.all([
      listMiningEntries(),
      summarizeByMaterial(),
      listInventory(),
      getMinables(),
      getOreQuality(),
      getLocations(),
    ]);

  return (
    <MiningView
      entries={entries}
      byMaterial={byMaterial}
      inventory={inventory}
      minables={minables}
      oreQuality={oreQuality}
      locations={locationsPayload.locations}
    />
  );
}
