"use client";

import { useState, useTransition } from "react";
import {
  createAnnouncementAction,
  deleteAnnouncementAction,
  saveOrgHomeLayoutAction,
  updateAnnouncementAction,
  type HomeActionResult,
} from "@/app/home-actions";
import {
  catalogForScope,
  normalizeHomeLayout,
  type HomeLayout,
  type HomeWidgetEntry,
} from "@/lib/home-widgets";
import type { OrgAnnouncement } from "@/lib/auth/org-announcements";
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

export function OrgHomeManagePanel({
  orgSid,
  canEdit,
  initialLayout,
  announcements,
}: {
  orgSid: string;
  canEdit: boolean;
  initialLayout: HomeLayout;
  announcements: OrgAnnouncement[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const normalizedInitial = normalizeHomeLayout(initialLayout, "org");
  const layoutKey = JSON.stringify(normalizedInitial);
  const [layout, setLayout] = useState(normalizedInitial);
  const [layoutBaseline, setLayoutBaseline] = useState(layoutKey);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const catalog = catalogForScope("org");

  if (layoutKey !== layoutBaseline) {
    setLayoutBaseline(layoutKey);
    setLayout(normalizedInitial);
  }

  function run(task: () => Promise<HomeActionResult>) {
    setMessage(null);
    startTransition(async () => {
      const result = await task();
      setMessage(
        result.ok ? { kind: "ok", text: result.notice } : { kind: "error", text: result.error },
      );
      if (result.ok) {
        setTitle("");
        setBody("");
        setPinned(false);
      }
      router.refresh();
    });
  }

  return (
    <div className="org-home-manage" data-testid="org-home-manage">
      <h3 className="account-orgs-title">Homepage default</h3>
      <p className="form-hint">
        Members without their own override see this layout on{" "}
        <code>/{orgSid}/home</code>. Editors: RSI star ranks 4–5, top two ranks, or the app
        owner.
      </p>

      <ol className="home-customize-list">
        {layout.widgets.map((entry, index) => {
          const meta = catalog.find((item) => item.id === entry.id);
          if (!meta) return null;
          return (
            <li key={entry.id} className="home-customize-row">
              <label className="home-customize-toggle">
                <input
                  type="checkbox"
                  checked={entry.enabled}
                  disabled={pending || !canEdit}
                  onChange={() => {
                    if (!canEdit) return;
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
                  disabled={pending || !canEdit || index === 0}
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
                  disabled={pending || !canEdit || index === layout.widgets.length - 1}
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

      {canEdit ? (
        <div className="form-actions">
          <button
            type="button"
            className="btn-secondary"
            data-testid="save-org-home-layout"
            disabled={pending}
            onClick={() => run(() => saveOrgHomeLayoutAction(orgSid, layout))}
          >
            {pending ? "Saving…" : "Save homepage default"}
          </button>
        </div>
      ) : (
        <p className="form-hint">
          View only — ranks with 4–5 stars, top two ranks, or the app owner can edit.
        </p>
      )}

      <h3 className="account-orgs-title">Announcements</h3>
      <p className="form-hint">Published announcements appear on the org homepage widget.</p>

      {canEdit ? (
        <div className="org-announcement-form" data-testid="org-announcement-form">
          <label className="field">
            <span>Title</span>
            <input
              type="text"
              value={title}
              disabled={pending}
              maxLength={200}
              data-testid="announcement-title"
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Body</span>
            <textarea
              value={body}
              disabled={pending}
              maxLength={4000}
              rows={4}
              data-testid="announcement-body"
              onChange={(event) => setBody(event.target.value)}
            />
          </label>
          <label className="account-rank-check">
            <input
              type="checkbox"
              checked={pinned}
              disabled={pending}
              data-testid="announcement-pinned"
              onChange={() => setPinned((value) => !value)}
            />
            Pin to top
          </label>
          <div className="form-actions">
            <button
              type="button"
              className="btn-primary"
              data-testid="announcement-create"
              disabled={pending || !title.trim() || !body.trim()}
              onClick={() =>
                run(() =>
                  createAnnouncementAction({
                    orgSid,
                    title,
                    body,
                    pinned,
                    published: true,
                  }),
                )
              }
            >
              {pending ? "Saving…" : "Post announcement"}
            </button>
          </div>
        </div>
      ) : null}

      {announcements.length === 0 ? (
        <p className="form-hint" data-testid="org-announcements-empty">
          No announcements yet.
        </p>
      ) : (
        <ul className="home-announcement-list" data-testid="org-announcement-manage-list">
          {announcements.map((item) => (
            <li key={item.id} className="home-announcement">
              <div className="home-announcement-title-row">
                {item.pinned ? <span className="badge badge-accent">Pinned</span> : null}
                {!item.published ? <span className="badge">Draft</span> : null}
                <strong>{item.title}</strong>
              </div>
              <p className="home-announcement-body">{item.body}</p>
              {canEdit ? (
                <div className="form-actions">
                  <button
                    type="button"
                    className="btn-ghost"
                    disabled={pending}
                    onClick={() =>
                      run(() =>
                        updateAnnouncementAction({
                          id: item.id,
                          pinned: !item.pinned,
                        }),
                      )
                    }
                  >
                    {item.pinned ? "Unpin" : "Pin"}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    disabled={pending}
                    onClick={() =>
                      run(() =>
                        updateAnnouncementAction({
                          id: item.id,
                          published: !item.published,
                        }),
                      )
                    }
                  >
                    {item.published ? "Unpublish" : "Publish"}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    disabled={pending}
                    data-testid={`announcement-delete-${item.id}`}
                    onClick={() => run(() => deleteAnnouncementAction(item.id))}
                  >
                    Delete
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {message ? (
        <p className={message.kind === "ok" ? "form-notice" : "form-error"} role="status">
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
