import { FALLBACK_MINABLES } from "./minables-fallback";

/** @deprecated Prefer getMinables(). Name list derived from UEX fallback snapshot. */
export const MATERIAL_SUGGESTIONS = FALLBACK_MINABLES.map(
  (material) => material.name,
);
