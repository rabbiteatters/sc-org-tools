import { getLocations } from "@/lib/locations";

export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await getLocations();
  return Response.json(payload, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
    },
  });
}
