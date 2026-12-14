import type { ReactNode } from "react";

type PanelProps = {
  /** Anchor id for in-page links. */
  id?: string;
  /** Id for the heading, referenced by aria-labelledby. */
  headingId: string;
  title: ReactNode;
  description?: string;
  actions?: ReactNode;
  /** Cap the width for single-panel views such as forms and lists. */
  narrow?: boolean;
  children: ReactNode;
};

export function Panel({
  id,
  headingId,
  title,
  description,
  actions,
  narrow,
  children,
}: PanelProps) {
  return (
    <section
      id={id}
      className={narrow ? "panel panel-narrow" : "panel"}
      aria-labelledby={headingId}
    >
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