import { StorageView } from "@/components/views/storage-view";
import { getCraftCatalog } from "@/lib/craft-catalog";
import { craftMaterialNames } from "@/lib/craft-materials";
import { listInventory } from "@/lib/inventory";
import { getMinables } from "@/lib/minables";
import { listMiningEntries } from "@/lib/mining";

export const dynamic = "force-dynamic";

export default async function StoragePage() {
  const [entries, inventory, minables, craftMaterials] = await Promise.all([
    listMiningEntries(),
    listInventory(),
    getMinables(),
    getCraftCatalog()
      .then((catalog) => craftMaterialNames(catalog.recipes))
      .catch(() => []),
  ]);

  return (
    <StorageView
      entries={entries}
      inventory={inventory}
      catalogNames={[...minables.materials.map((m) => m.name), ...craftMaterials]}
    />
  );
}
