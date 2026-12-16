import { LegacyRedirect } from "@/components/legacy-redirect";
import { paths } from "@/lib/app-paths";

export default function LegacyAccountRedirect() {
  return <LegacyRedirect to={paths.profile} />;
}
