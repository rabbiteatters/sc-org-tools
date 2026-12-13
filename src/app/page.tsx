import { MiningView } from "@/components/views/mining-view";
import { listInventory } from "@/lib/inventory";
import { getMinables } from "@/lib/minables";
import {
  listMiningEntries,
  summarizeByMaterial,
  summarizeByQuality,
} from "@/lib/mining";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [entries, byMaterial, byQuality, inventory, minables] =
    await Promise.all([
      listMiningEntries(),
      summarizeByMaterial(),
      summarizeByQuality(),
      listInventory(),
      getMinables(),
    ]);

  return (
    <MiningView
      entries={entries}
      byMaterial={byMaterial}
      byQuality={byQuality}
      inventory={inventory}
      minables={minables}
    />
  );
}
