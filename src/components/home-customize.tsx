"use client";

import { useState, useTransition } from "react";
import {
  resetHomeLayoutAction,
  savePersonalHomeLayoutAction,
  type HomeActionResult,
} from "@/app/home-actions";
import {
  catalogForScope,
  type HomeLayout,
  type HomeWidgetEntry,
  type HomeWidgetScope,
} from "@/lib/home-widgets";
import { useRouter } from "@/lib/use-router";

function moveEntry(widgets: HomeWidgetEntry[], index: number, delta: number): HomeWidgetEntry[] {
  const next = [...widgets];
  const target = index + delta;
  if (target < 0 || target >= next.length) return next;
  const tmp = next[index];
  next[index] = next[target];
  next[target] = tmp;
  return next;
}

export function HomeCustomizePanel({
  orgSid,
  initialLayout,
  source,
  hasPersonalOverride,
  open,
  onClose,
}: {
  orgSid: string | null;
  initialLayout: HomeLayout;
  source: "personal" | "org_default" | "builtin";
  hasPersonalOverride: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const layoutKey = JSON.stringify(initialLayout);
  const [layout, setLayout] = useState(initialLayout);
  const [layoutBaseline, setLayoutBaseline] = useState(layoutKey);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const scope: HomeWidgetScope = orgSid ? "org" : "personal";
  const catalog = catalogForScope(scope);

  if (layoutKey !== layoutBaseline) {
    setLayoutBaseline(layoutKey);
    setLayout(initialLayout);
  }

  if (!open) return null;

  function run(task: () => Promise<HomeActionResult>) {
    setMessage(null);
    startTransition(async () => {
      const result = await task();
      setMessage(
        result.ok ? { kind: "ok", text: result.notice } : { kind: "error", text: result.error },
      );
      router.refresh();
      if (result.ok) onClose();
    });
  }

  const sourceLabel =
    source === "personal"
      ? orgSid
        ? "Your override of the org default"
        : "Your personal layout"
      : source === "org_default"
        ? "Organisation default"
        : "Built-in default";

  return (
    <section
      className="panel home-customize"
      aria-labelledby="home-customize-heading"
      data-testid="home-customize"
    >
      <div className="panel-header">
        <div>
          <h2 id="home-customize-heading">Customize homepage</h2>
          <p className="panel-lead">
            Toggle and reorder widgets. Currently showing: <strong>{sourceLabel}</strong>.
          </p>
        </div>
        <button type="button" className="btn-ghost" onClick={onClose} disabled={pending}>
          Close
        </button>
      </div>

      <ol className="home-customize-list" data-testid="home-customize-list">
        {layout.widgets.map((entry, index) => {
          const meta = catalog.find((item) => item.id === entry.id);
          if (!meta) return null;
          return (
            <li key={entry.id} className="home-customize-row" data-testid={`home-widget-${entry.id}`}>
              <label className="home-customize-toggle">
                <input
                  type="checkbox"
                  checked={entry.enabled}
                  disabled={pending}
                  onChange={() => {
                    setLayout((prev) => ({
                      widgets: prev.widgets.map((item) =>
                        item.id === entry.id ? { ...item, enabled: !item.enabled } : item,
                      ),
                    }));
                  }}
                  aria-label={`Show ${meta.label}`}
                />
                <span>
                  <strong>{meta.label}</strong>
                  <span className="form-hint">{meta.description}</span>
                </span>
              </label>
              <div className="home-customize-order">
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={pending || index === 0}
                  aria-label={`Move ${meta.label} up`}
                  onClick={() =>
                    setLayout((prev) => ({
                      widgets: moveEntry(prev.widgets, index, -1),
                    }))
                  }
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={pending || index === layout.widgets.length - 1}
                  aria-label={`Move ${meta.label} down`}
                  onClick={() =>
                    setLayout((prev) => ({
                      widgets: moveEntry(prev.widgets, index, 1),
                    }))
                  }
                >
                  ↓
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="form-actions home-customize-actions">
        <button
          type="button"
          className="btn-primary"
          data-testid="home-customize-save"
          disabled={pending}
          onClick={() => run(() => savePersonalHomeLayoutAction(layout, orgSid))}
        >
          {pending ? "Saving…" : "Save my layout"}
        </button>
        {(hasPersonalOverride || source === "personal") && (
          <button
            type="button"
            className="btn-secondary"
            data-testid="home-customize-reset"
            disabled={pending}
            onClick={() => run(() => resetHomeLayoutAction(orgSid))}
          >
            {orgSid ? "Use org default" : "Reset to built-in"}
          </button>
        )}
      </div>

      {message ? (
        <p className={message.kind === "ok" ? "form-notice" : "form-error"} role="status">
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
