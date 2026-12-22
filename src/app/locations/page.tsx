import { LocationsDemoView } from "@/components/views/locations-demo-view";
import { getLocations } from "@/lib/locations";

export const dynamic = "force-dynamic";

export default async function LocationsDemoPage() {
  const payload = await getLocations();
  return <LocationsDemoView payload={payload} />;
}
