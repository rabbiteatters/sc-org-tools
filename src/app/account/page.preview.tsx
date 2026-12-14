import { AccountView } from "@/components/views/account-view";
import { DEMO_ACCOUNT, type AccountState } from "@/lib/auth/account-types";

const DEMO_STATE: AccountState = {
  enabled: true,
  missing: [],
  guildRequired: true,
  orgSid: "DEMO",
  account: DEMO_ACCOUNT,
  demo: true,
};

export default function PreviewAccountPage() {
  return <AccountView state={DEMO_STATE} />;
}
