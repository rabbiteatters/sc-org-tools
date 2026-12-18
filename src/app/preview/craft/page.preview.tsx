import { LegacyRedirect } from "@/components/legacy-redirect";
import { paths } from "@/lib/app-paths";

export default function LegacyPreviewCraftRedirect() {
  return <LegacyRedirect to={paths.craft} />;
}
