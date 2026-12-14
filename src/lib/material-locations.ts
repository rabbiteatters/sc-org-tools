import { baseMaterialName } from "@/lib/material-form";

/** Locations each material was logged at (key: lower-case base material name). */
export function locationIndex(
  entries: { material_name: string; location: string | null }[],
): Map<string, string[]> {
  const index = new Map<string, Set<string>>();
  for (const entry of entries) {
    const place = entry.location?.trim();
    if (!place) continue;
    const key = baseMaterialName(entry.material_name).toLowerCase();
    const places = index.get(key) ?? new Set<string>();
    places.add(place);
    index.set(key, places);
  }
  return new Map([...index].map(([key, places]) => [key, [...places]]));
}
