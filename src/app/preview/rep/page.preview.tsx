import { LegacyRedirect } from "@/components/legacy-redirect";
import { paths } from "@/lib/app-paths";

export default function LegacyPreviewRepRedirect() {
  return <LegacyRedirect to={paths.rep} />;
}
