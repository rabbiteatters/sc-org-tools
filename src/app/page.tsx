import { LandingPage } from "@/components/landing-page";
import { getAccountState } from "@/lib/auth/accounts";

export const dynamic = "force-dynamic";

export default async function Home() {
  const state = await getAccountState();
  return <LandingPage state={state} />;
}
