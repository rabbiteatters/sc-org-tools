import type { ReactNode } from "react";

type PanelProps = {
  /** Anchor id for in-page links. */
  id?: string;
  /** Id for the heading, referenced by aria-labelledby. */
  headingId: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
};

export function Panel({
  id,
  headingId,
  title,
  description,
  actions,
  children,
}: PanelProps) {
  return (
    <section id={id} className="panel" aria-labelledby={headingId}>
      <div className="panel-header">
        <div>
          <h2 id={headingId}>{title}</h2>
          {description ? <p className="panel-lead">{description}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}