import type { ReactNode } from "react";

type PanelProps = {
  /** Anchor id for in-page links. */
  id?: string;
  /** Id for the heading, referenced by aria-labelledby. */
  headingId: string;
  title: ReactNode;
  description?: string;
  actions?: ReactNode;
  /** Put the actions on the title row, top right, with the description full width below. */
  actionsOnTitleRow?: boolean;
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
  actionsOnTitleRow,
  narrow,
  children,
}: PanelProps) {
  return (
    <section
      id={id}
      className={narrow ? "panel panel-narrow" : "panel"}
      aria-labelledby={headingId}
    >
      <div className={actionsOnTitleRow ? "panel-header panel-header-title-row" : "panel-header"}>
        {actionsOnTitleRow ? (
          <>
            <h2 id={headingId}>{title}</h2>
            {actions}
            {description ? <p className="panel-lead">{description}</p> : null}
          </>
        ) : (
          <>
            <div>
              <h2 id={headingId}>{title}</h2>
              {description ? <p className="panel-lead">{description}</p> : null}
            </div>
            {actions}
          </>
        )}
      </div>
      {children}
    </section>
  );
}