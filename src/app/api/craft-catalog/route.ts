import { getCraftCatalog } from "@/lib/craft-catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await getCraftCatalog();
  return Response.json(payload, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=21600",
    },
  });
}
