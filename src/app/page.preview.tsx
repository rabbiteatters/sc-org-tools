import { LandingPage } from "@/components/landing-page";
import type { AccountState } from "@/lib/auth/account-types";

const previewState: AccountState = {
  enabled: false,
  missing: [],
  guildRequired: false,
  orgSid: null,
  account: null,
  demo: true,
};

export default function PreviewHome() {
  // Static landing: Enter preview only. Discord / RSI bio verification needs the live app.
  return <LandingPage state={previewState} />;
}
