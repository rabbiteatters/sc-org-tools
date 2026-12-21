import {
  PublicProfileUnavailable,
  PublicProfileView,
} from "@/components/views/public-profile-view";
import { loadVisibleProfile } from "@/lib/auth/profile-access";

export const dynamic = "force-dynamic";

export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle: raw } = await params;
  const handle = decodeURIComponent(raw ?? "");
  const profile = await loadVisibleProfile(handle);
  if (!profile) return <PublicProfileUnavailable />;
  return <PublicProfileView profile={profile} />;
}
