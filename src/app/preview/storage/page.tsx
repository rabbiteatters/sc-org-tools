import { redirect } from "next/navigation";
import { paths } from "@/lib/app-paths";

export default function LegacyPreviewStorageRedirect() {
  redirect(paths.storage);
}
