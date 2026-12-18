import Link from "next/link";
import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  description?: string | null;
  actions?: ReactNode;
  /** Optional back link shown beside the title (hub / manage). */
  backHref?: string;
  backLabel?: string;
  backTestId?: string;
};

export function PageHeader({
  title,
  description,
  actions,
  backHref,
  backLabel = "Back",
  backTestId,
}: PageHeaderProps) {
  return (
    <header className="page-header">
      <div>
        {backHref ? (
          <div className="org-hub-title-row">
            <Link href={backHref} className="org-hub-back" data-testid={backTestId}>
              {backLabel}
            </Link>
            <h1>{title}</h1>
          </div>
        ) : (
          <h1>{title}</h1>
        )}
        {description ? <p className="page-description">{description}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}