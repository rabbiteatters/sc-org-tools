import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { paths } from "@/lib/app-paths";

export function AccessDenied({
  orgSid,
  reason,
}: {
  orgSid: string;
  reason: string;
}) {
  return (
    <div className="app-shell" data-testid="access-denied">
      <SiteNav />
      <PageHeader
        title="Access denied"
        description={`You do not have permission to open organisation ${orgSid}.`}
      />
      <Panel headingId="access-denied-heading" title="Organisation locked" narrow>
        <p className="panel-lead" data-testid="access-denied-reason">
          {reason}
        </p>
        <div className="form-actions">
          <Link href={paths.home} className="btn-primary" data-testid="access-denied-home">
            Personal home
          </Link>
          <Link href={paths.org} className="btn-secondary" data-testid="access-denied-org">
            Organisation page
          </Link>
          <Link href={paths.profile} className="btn-ghost">
            Profile
          </Link>
        </div>
      </Panel>
    </div>
  );
}
