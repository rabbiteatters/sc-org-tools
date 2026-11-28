import { getScmdbCatalog } from "@/lib/scmdb-catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await getScmdbCatalog();
  return Response.json(payload, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=21600",
    },
  });
}
