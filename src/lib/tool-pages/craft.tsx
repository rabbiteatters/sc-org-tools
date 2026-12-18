import { CraftView } from "@/components/views/craft-view";
import { listLocalBlueprints, listCraftCompletions } from "@/lib/blueprints";
import { getCraftCatalog } from "@/lib/craft-catalog";
import { listInventory } from "@/lib/inventory";
import { getMinables } from "@/lib/minables";
import { listMiningEntries } from "@/lib/mining";

export async function CraftToolPage({
  viewOrgSid = null,
}: {
  viewOrgSid?: string | null;
}) {
  const [catalog, inventory, crafts, localBlueprints, minables, entries] =
    await Promise.all([
      getCraftCatalog(),
      listInventory(),
      listCraftCompletions(),
      listLocalBlueprints(),
      getMinables(),
      listMiningEntries(),
    ]);

  return (
    <CraftView
      catalog={catalog}
      inventory={inventory}
      crafts={crafts}
      localBlueprints={localBlueprints}
      minables={minables}
      entries={entries}
      viewOrgSid={viewOrgSid}
    />
  );
}
