import { getMinables } from "@/lib/minables";

export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await getMinables();
  return Response.json(payload, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
    },
  });
}
