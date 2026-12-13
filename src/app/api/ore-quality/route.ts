import { getOreQuality } from "@/lib/ore-quality";

export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await getOreQuality();
  return Response.json(payload, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
    },
  });
}
