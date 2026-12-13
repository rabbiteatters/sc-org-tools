import {
  FALLBACK_ORE_QUALITY,
  FALLBACK_ORE_QUALITY_EXTRACTED,
  FALLBACK_ORE_QUALITY_VERSION,
} from "@/lib/ore-quality-fallback";
import { ORE_QUALITY_ATTRIBUTION } from "@/lib/ore-quality";
import { QUALITY_BANDS, type OreQualityPayload } from "@/lib/ore-quality-types";

/** The static preview makes no network calls: the bundled snapshot is the data. */
export const PREVIEW_ORE_QUALITY: OreQualityPayload = {
  ores: FALLBACK_ORE_QUALITY,
  bands: [...QUALITY_BANDS],
  source: "fallback",
  provider: "bundled",
  gameVersion: FALLBACK_ORE_QUALITY_VERSION,
  fetchedAt: null,
  statusMessage: `Preview uses the bundled snapshot (${FALLBACK_ORE_QUALITY_VERSION}, extracted ${FALLBACK_ORE_QUALITY_EXTRACTED.slice(0, 10)}); no network requests.`,
  attribution: ORE_QUALITY_ATTRIBUTION,
  count: FALLBACK_ORE_QUALITY.length,
};
