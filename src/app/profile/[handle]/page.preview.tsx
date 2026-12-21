import { PreviewPublicProfile } from "./preview-public-profile";

export function generateStaticParams() {
  return [{ handle: "Local_Pilot" }, { handle: "Demo_Pilot" }];
}

export default function PreviewPublicProfilePage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  return <PreviewPublicProfile params={params} />;
}
