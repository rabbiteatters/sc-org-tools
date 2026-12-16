"use client";

import { useState, useTransition } from "react";
import { initOrgAction } from "@/app/account-actions";
import { notifyAuthChanged } from "@/lib/auth/session-events";
import { useRouter } from "@/lib/use-router";

/** Initialize an org from the hub when the viewer is a member and it is not set up. */
export function InitOrgButton({ orgSid }: { orgSid: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  return (
    <div className="org-hub-init">
      <button
        type="button"
        className="btn-primary"
        data-testid="org-hub-init"
        disabled={pending}
        onClick={() => {
          setMessage(null);
          const data = new FormData();
          data.set("orgSid", orgSid);
          startTransition(async () => {
            const result = await initOrgAction(data);
            setMessage(
              result.ok
                ? { kind: "ok", text: result.notice }
                : { kind: "error", text: result.error },
            );
            notifyAuthChanged();
            if (result.ok) router.refresh();
          });
        }}
      >
        {pending ? "Initializing…" : "Init"}
      </button>
      <p className="form-hint">
        Load the public RSI member list and rank defaults into this app for {orgSid}.
      </p>
      {message ? (
        <p className={message.kind === "ok" ? "form-notice" : "form-error"} role="status">
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
