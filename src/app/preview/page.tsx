import { redirect } from "next/navigation";
import { paths } from "@/lib/app-paths";

export default function LegacyPreviewRedirect() {
  redirect(paths.mine);
}
