import { LegacyRedirect } from "@/components/legacy-redirect";
import { paths } from "@/lib/app-paths";

export default function LegacyPreviewRedirect() {
  return <LegacyRedirect to={paths.mine} />;
}
