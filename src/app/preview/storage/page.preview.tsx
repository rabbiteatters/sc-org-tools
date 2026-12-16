import { LegacyRedirect } from "@/components/legacy-redirect";
import { paths } from "@/lib/app-paths";

export default function LegacyPreviewStorageRedirect() {
  return <LegacyRedirect to={paths.storage} />;
}
