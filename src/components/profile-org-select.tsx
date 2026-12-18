"use client";

import { useEffect, useId, useRef, useState } from "react";
import { RankDisplay } from "@/components/rank-display";
import type { AccountOrg } from "@/lib/auth/account-types";

const NONE_VALUE = "";

function OrgOptionBody({
  org,
  allRanks,
  isDefault = false,
}: {
  org: AccountOrg;
  allRanks: string[];
  isDefault?: boolean;
}) {
  return (
    <>
      <span className="profile-org-dd-name">
        {org.name ?? org.sid}
        {org.main ? <span className="badge">Main</span> : null}
        {isDefault ? <span className="badge badge-accent">Default</span> : null}
        {org.configured ? null : <span className="badge">Not set up</span>}
      </span>
      <RankDisplay
        rank={org.rank}
        allRanks={allRanks}
        empty="—"
        className="profile-org-dd-rank"
      />
    </>
  );
}

/**
 * Custom profile org dropdown: each option shows org name, star rank, and rank name.
 * `-None-` clears to personal (no org), matching ViewOrgControl.
 */
export function ProfileOrgSelect({
  value,
  orgs,
  defaultSid = "",
  disabled = false,
  onChange,
}: {
  value: string;
  orgs: AccountOrg[];
  /** Persisted default SID — drives `data-selected` on options. */
  defaultSid?: string;
  disabled?: boolean;
  onChange: (nextSid: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const allRanks = orgs.map((org) => org.rank).filter((rank): rank is string => Boolean(rank));
  const selected =
    value === NONE_VALUE
      ? null
      : (orgs.find((org) => org.sid.toUpperCase() === value.toUpperCase()) ?? null);
  const defaultUpper = defaultSid.toUpperCase();
  const noneIsDefault = defaultUpper === "";
  const selectedIsDefault = Boolean(
    selected && defaultUpper === selected.sid.toUpperCase(),
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function pick(next: string) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div
      className="profile-org-dd"
      ref={rootRef}
      data-open={open ? "true" : "false"}
      data-testid="account-org-list"
    >
      <button
        type="button"
        className="profile-org-dd-trigger"
        data-testid="org-select"
        data-value={value}
        aria-label="Organisation"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      >
        {selected ? (
          <OrgOptionBody
            org={selected}
            allRanks={allRanks}
            isDefault={selectedIsDefault}
          />
        ) : (
          <span className="profile-org-dd-name">
            <span className="profile-org-dd-none">-None-</span>
            {noneIsDefault ? (
              <span className="badge badge-accent">Default</span>
            ) : null}
          </span>
        )}
        <span className="profile-org-dd-caret" aria-hidden="true">
          ▾
        </span>
      </button>

      {open ? (
        <ul
          id={listboxId}
          className="profile-org-dd-menu"
          role="listbox"
          aria-label="Organisation"
        >
          <li role="presentation">
            <button
              type="button"
              role="option"
              className="profile-org-dd-option"
              data-testid="account-org-none"
              data-value={NONE_VALUE}
              data-selected={noneIsDefault ? "true" : "false"}
              aria-selected={value === NONE_VALUE}
              onClick={() => pick(NONE_VALUE)}
            >
              <span className="profile-org-dd-name">
                <span className="profile-org-dd-none">-None-</span>
                {noneIsDefault ? (
                  <span className="badge badge-accent">Default</span>
                ) : null}
              </span>
              <span className="profile-org-dd-option-hint">Personal (no org)</span>
            </button>
          </li>
          {orgs.map((org) => {
            const isValue = value.toUpperCase() === org.sid.toUpperCase();
            const isDefault = defaultUpper === org.sid.toUpperCase();
            return (
              <li key={org.sid} role="presentation">
                <button
                  type="button"
                  role="option"
                  className="profile-org-dd-option"
                  data-testid={`account-org-${org.sid}`}
                  data-value={org.sid}
                  data-configured={org.configured ? "true" : "false"}
                  data-selected={isDefault ? "true" : "false"}
                  aria-selected={isValue}
                  onClick={() => pick(org.sid)}
                >
                  <OrgOptionBody
                    org={org}
                    allRanks={allRanks}
                    isDefault={isDefault}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
