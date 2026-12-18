"use client";

import { useId, useRef, useState, useTransition } from "react";

import {
  addStockItemAction,
  claimHoldingAction,
  deleteStockItemAction,
  setHoldingAction,
} from "@/app/stock-actions";
import { useHoldingAccess } from "@/components/holding-access";
import { VisibilityFields } from "@/components/visibility-fields";
import type { AccountOrg } from "@/lib/auth/account-types";
import type { Crewmate } from "@/lib/faction-types";
import { STOCK_CATEGORIES, type Holding, type StockCategory } from "@/lib/stock-types";
import { useRouter } from "@/lib/use-router";

function formatQty(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export function crewLabel(crewmates: Crewmate[], id: string | null): string {
  if (!id) return "Org";
  const crew = crewmates.find((c) => c.id === id);
  if (!crew) return "Unknown member";
  return crew.callsign ? `${crew.name} (${crew.callsign})` : crew.name;
}

function useAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function run(task: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await task();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }
  return { pending, error, run };
}

function MemberSelect({
  crewmates,
  value,
  onChange,
  label,
  emptyLabel,
  disabled,
}: {
  crewmates: Crewmate[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  emptyLabel: string;
  disabled?: boolean;
}) {
  return (
    <select
      className="holding-select"
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{emptyLabel}</option>
      {crewmates.map((crew) => (
        <option key={crew.id} value={crew.id}>
          {crew.callsign ? `${crew.name} (${crew.callsign})` : crew.name}
        </option>
      ))}
    </select>
  );
}

/** Take control for a shared line: pick who takes it and confirm. */
function TakeControl({
  holding,
  crewmates,
  onDone,
}: {
  holding: Holding;
  crewmates: Crewmate[];
  onDone?: () => void;
}) {
  const { pending: busy, error, run } = useAction();
  const { canManage, reason } = useHoldingAccess();
  const pending = busy || !canManage;
  const [claimer, setClaimer] = useState("");
  const options = crewmates.filter((crew) => crew.id !== holding.holderId);
  return (
    <span className="holding-take" title={reason ?? undefined}>
      <MemberSelect
        crewmates={options}
        value={claimer}
        onChange={setClaimer}
        label={`Take ${holding.itemName} as`}
        emptyLabel="Take as…"
        disabled={pending}
      />
      <button
        type="button"
        className="btn-secondary"
        disabled={pending || !claimer}
        onClick={() =>
          run(async () => {
            const result = await claimHoldingAction(holding.kind, holding.id, claimer);
            if (result.ok) {
              setClaimer("");
              onDone?.();
            }
            return result;
          })
        }
      >
        Take
      </button>
      {error ? <span className="form-error">{error}</span> : null}
    </span>
  );
}

function HoldingRow({
  holding,
  crewmates,
  showItem,
}: {
  holding: Holding;
  crewmates: Crewmate[];
  showItem?: boolean;
}) {
  const { pending: busy, error, run } = useAction();
  const { canManage, reason } = useHoldingAccess();
  const pending = busy || !canManage;
  const canDelete = holding.kind === "stock";
  return (
    <li className="holding-row" data-testid="holding-row" data-shared={holding.shared || undefined}>
      <div className="holding-main">
        {showItem ? <strong className="holding-item">{holding.itemName}</strong> : null}
        <span className="holding-qty">{formatQty(holding.quantity)}</span>
        <span className="source-tag">{holding.origin}</span>
        {holding.notes ? <span className="holding-notes">{holding.notes}</span> : null}
      </div>
      <div className="holding-controls" title={reason ?? undefined}>
        <MemberSelect
          crewmates={crewmates}
          value={holding.holderId ?? ""}
          onChange={(id) =>
            run(() => setHoldingAction(holding.kind, holding.id, id || null, holding.shared))
          }
          label={`Holder of ${formatQty(holding.quantity)} ${holding.itemName}`}
          emptyLabel="Org (nobody)"
          disabled={pending}
        />
        <label className="holding-share">
          <input
            type="checkbox"
            checked={holding.shared}
            disabled={pending || !holding.holderId}
            onChange={(event) =>
              run(() =>
                setHoldingAction(holding.kind, holding.id, holding.holderId, event.target.checked),
              )
            }
          />
          Shared
        </label>
        {holding.shared ? <TakeControl holding={holding} crewmates={crewmates} /> : null}
        {canDelete ? (
          <button
            type="button"
            className="btn-ghost"
            disabled={pending}
            onClick={() => run(() => deleteStockItemAction(holding.id))}
            aria-label={`Delete ${formatQty(holding.quantity)} ${holding.itemName}`}
          >
            Delete
          </button>
        ) : null}
      </div>
      {error ? <p className="form-error">{error}</p> : null}
    </li>
  );
}

export function HoldingsList({
  holdings,
  crewmates,
  showItem,
  empty,
}: {
  holdings: Holding[];
  crewmates: Crewmate[];
  showItem?: boolean;
  empty: string;
}) {
  if (holdings.length === 0) return <p className="empty-state compact">{empty}</p>;
  return (
    <ul className="holding-list" data-testid="holdings-list">
      {holdings.map((holding) => (
        <HoldingRow
          key={`${holding.kind}-${holding.id}`}
          holding={holding}
          crewmates={crewmates}
          showItem={showItem}
        />
      ))}
    </ul>
  );
}

/** Adds a counted line: any in-game item name, not only catalog picks. */
export function AddStockForm({
  category = "loot",
  itemName,
  suggestions,
  crewmates,
  orgs = [],
  selectedOrgSid = null,
  allowAnyItem = false,
  onAdded,
}: {
  category?: StockCategory;
  itemName?: string;
  suggestions?: string[];
  crewmates: Crewmate[];
  orgs?: AccountOrg[];
  selectedOrgSid?: string | null;
  /** Free-type any in-game name and pick a category (storage “Add item”). */
  allowAnyItem?: boolean;
  onAdded?: () => void;
}) {
  const { pending: busy, error, run } = useAction();
  const { canManage, reason } = useHoldingAccess();
  const pending = busy || !canManage;
  const formRef = useRef<HTMLFormElement>(null);
  const listId = useId();
  return (
    <form
      ref={formRef}
      className="entry-form add-stock-form"
      data-testid="add-stock-form"
      action={(formData) =>
        run(async () => {
          const result = await addStockItemAction(formData);
          if (result.ok) {
            formRef.current?.reset();
            onAdded?.();
          }
          return result;
        })
      }
    >
      {allowAnyItem ? null : <input type="hidden" name="category" value={category} />}
      <div className="form-grid">
        <label className="field">
          <span>Item</span>
          <input
            name="itemName"
            required
            defaultValue={itemName}
            key={itemName ?? "any-item"}
            list={suggestions?.length ? listId : undefined}
            placeholder={allowAnyItem ? "Any in-game item name" : "Item name"}
            autoComplete="off"
            data-testid="stock-item-name"
          />
          {suggestions?.length ? (
            <datalist id={listId}>
              {suggestions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          ) : null}
        </label>
        {allowAnyItem ? (
          <label className="field">
            <span>Type</span>
            <select
              name="category"
              defaultValue={category}
              data-testid="stock-item-category"
            >
              {STOCK_CATEGORIES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="field">
          <span>Quantity</span>
          <input
            name="quantity"
            type="number"
            min="0"
            step="any"
            required
            placeholder="1"
            data-testid="stock-item-quantity"
          />
        </label>
        <label className="field">
          <span>Held by</span>
          <select name="holderId" defaultValue="">
            <option value="">Org (nobody)</option>
            {crewmates.map((crew) => (
              <option key={crew.id} value={crew.id}>
                {crew.callsign ? `${crew.name} (${crew.callsign})` : crew.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Notes</span>
          <input name="notes" placeholder="Where it came from" autoComplete="off" />
        </label>
        <label className="holding-share field-span">
          <input type="checkbox" name="shared" />
          Share with other guild members (needs a holder)
        </label>
      </div>
      {allowAnyItem ? (
        <p className="help-text" data-testid="add-item-hint">
          Type any Star Citizen item name. Catalog names autocomplete when known; unknown
          names are still saved.
        </p>
      ) : null}
      <VisibilityFields
        orgs={orgs}
        selectedOrgSid={selectedOrgSid}
        defaultVisibility={selectedOrgSid ? "shared" : "private"}
        defaultSharedOrgSids={selectedOrgSid ? [selectedOrgSid] : []}
      />
      {error ? <p className="form-error">{error}</p> : null}
      <div className="form-actions">
        <button
          type="submit"
          className="btn-primary"
          disabled={pending}
          title={reason ?? undefined}
          data-testid="add-stock-submit"
        >
          {busy ? "Adding…" : "Add stock"}
        </button>
      </div>
    </form>
  );
}
