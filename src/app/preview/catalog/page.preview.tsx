import { LegacyRedirect } from "@/components/legacy-redirect";
import { paths } from "@/lib/app-paths";

export default function LegacyPreviewCatalogRedirect() {
  return <LegacyRedirect to={paths.catalog} />;
}
