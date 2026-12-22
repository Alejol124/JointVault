import { useEffect, useState, type FormEvent } from "react";
import { accessoriesApi } from "../api/accessories";
import { figuresApi } from "../api/figures";
import { financesApi } from "../api/finances";
import { ApiError } from "../api/http";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../hooks/useToast";
import {
  ACCESSORY_STATUS,
  ACCESSORY_TYPE,
  EXPENSE_KIND,
  type AccessoryStatus,
  type AccessoryType,
  type ExpenseKind,
} from "../lib/enums";
import { todayIso } from "../lib/format";
import type { Accessory, ID } from "../types/domain";
import { EnumSelect, ErrorState, Field, Loading, Modal, MoneyInput, toIntOrNull } from "./ui";

/** Shared submit logic: runs the request, maps API field errors, toasts on success. */
function useSubmit() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  async function run(local: Record<string, string>, request: () => Promise<unknown>, success: string): Promise<boolean> {
    setErrors(local);
    setFormError(null);
    if (Object.keys(local).length) return false;
    setBusy(true);
    try {
      await request();
      toast.success(success);
      return true;
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fieldErrors());
        setFormError(err.message);
      } else setFormError(String(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setErrors({});
    setFormError(null);
  }

  return { busy, errors, formError, run, reset };
}

/** Lets the user pick a figure when the form isn't opened from a figure page. */
function FigurePicker(props: { id: string; value: string; onChange: (v: string) => void; error?: string }) {
  const figures = useAsync(() => figuresApi.list({ sort: "name" }), []);
  return (
    <Field label="Figure" htmlFor={props.id} error={props.error}>
      <select id={props.id} className="select" value={props.value} aria-invalid={Boolean(props.error) || undefined} onChange={(e) => props.onChange(e.target.value)}>
        <option value="">{figures.loading ? "Loading figures…" : "Pick a figure"}</option>
        {figures.data?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
    </Field>
  );
}

/* ================= Accessory ================= */

export function AccessoryModal(props: {
  open: boolean;
  onClose: () => void;
  /** Receives the saved row, so a new accessory can be opened right away to add photos. */
  onSaved: (saved: Accessory) => void;
  figureId?: ID;
  accessory?: Accessory | null;
}) {
  const { busy, errors, formError, run, reset } = useSubmit();
  const [figureId, setFigureId] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<AccessoryType | "">("Efectos");
  const [status, setStatus] = useState<AccessoryStatus | "">("Deseado");
  const [price, setPrice] = useState("");
  const [date, setDate] = useState("");
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (!props.open) return;
    reset();
    const a = props.accessory;
    setFigureId(String(a?.figure_id ?? props.figureId ?? ""));
    setName(a?.name ?? "");
    setType(a?.type ?? "Efectos");
    setStatus(a?.status ?? "Deseado");
    setPrice(a?.price != null ? String(a.price) : "");
    setDate(a?.purchase_date ?? "");
    setUrl(a?.store_url ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.open]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!figureId) local.figure_id = "Pick a figure.";
    if (!name.trim()) local.name = "Give the accessory a name.";
    if (!type) local.type = "Pick a type.";
    if (!status) local.status = "Pick a status.";
    const p = toIntOrNull(price);
    if (p !== null && (!Number.isInteger(p) || p < 0)) local.price = "Use whole pesos, 0 or more.";
    if (url.trim() && !/^https?:\/\/.+/i.test(url.trim())) local.store_url = "Links must start with http:// or https://";

    const input = {
      figure_id: Number(figureId),
      name,
      type: type as AccessoryType,
      status: status as AccessoryStatus,
      price: p,
      purchase_date: date || null,
      store_url: url.trim() || null,
    };
    let saved: Accessory | undefined;
    const ok = await run(
      local,
      async () => {
        saved = props.accessory ? await accessoriesApi.update(props.accessory.id, input) : await accessoriesApi.create(input);
      },
      props.accessory ? "Accessory saved" : "Accessory added",
    );
    if (ok && saved) {
      props.onClose();
      props.onSaved(saved);
    }
  }

  return (
    <Modal open={props.open} onClose={props.onClose} title={props.accessory ? "Edit accessory" : "Add accessory"} jp="パーツ">
      <form className="form" onSubmit={submit} noValidate>
        <div className="form-grid">
          {props.figureId === undefined && !props.accessory && (
            <div className="span-2">
              <FigurePicker id="acc-figure" value={figureId} onChange={setFigureId} error={errors.figure_id} />
            </div>
          )}
          <Field label="Name" htmlFor="acc-name" error={errors.name} className="span-2">
            <input id="acc-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Gear 4 effect parts" aria-invalid={Boolean(errors.name) || undefined} />
          </Field>
          <Field label="Type" htmlFor="acc-type" error={errors.type}>
            <EnumSelect id="acc-type" options={ACCESSORY_TYPE} value={type} onChange={setType} />
          </Field>
          <Field label="Status" htmlFor="acc-status" error={errors.status}>
            <EnumSelect id="acc-status" options={ACCESSORY_STATUS} value={status} onChange={setStatus} />
          </Field>
          <Field label="Price (COP)" htmlFor="acc-price" optional error={errors.price} hint="Leave empty if it came in the box">
            <MoneyInput id="acc-price" value={price} onChange={setPrice} invalid={Boolean(errors.price)} placeholder="Included" />
          </Field>
          <Field label="Bought on" htmlFor="acc-date" optional>
            <input id="acc-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Store link" htmlFor="acc-url" optional error={errors.store_url} className="span-2">
            <input id="acc-url" className="input" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" aria-invalid={Boolean(errors.store_url) || undefined} />
          </Field>
        </div>
        {formError && <div className="notice error" role="alert">{formError}</div>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={props.onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : props.accessory ? "Save" : "Add accessory"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ================= Expense (payment) ================= */

export function ExpenseModal(props: { open: boolean; onClose: () => void; onSaved: () => void; figureId?: ID }) {
  const { busy, errors, formError, run, reset } = useSubmit();
  const [figureId, setFigureId] = useState("");
  const [kind, setKind] = useState<ExpenseKind | "">("purchase");
  const [accessoryId, setAccessoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState("");

  const sources = useAsync(() => (props.open ? financesApi.sources() : Promise.resolve([])), [props.open]);
  const accessories = useAsync(
    () => (props.open && figureId ? accessoriesApi.list({ figure_id: Number(figureId) }) : Promise.resolve([])),
    [props.open, figureId],
  );

  useEffect(() => {
    if (!props.open) return;
    reset();
    setFigureId(props.figureId ? String(props.figureId) : "");
    setKind("purchase");
    setAccessoryId("");
    setAmount("");
    setDate(todayIso());
    setNote("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.open]);

  useEffect(() => {
    if (!sourceId && sources.data?.[0]) setSourceId(String(sources.data[0].id));
  }, [sources.data, sourceId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    const value = toIntOrNull(amount);
    if (!figureId) local.figure_id = "Pick a figure.";
    if (value === null || !Number.isInteger(value) || value <= 0) local.amount = "Enter the amount in whole pesos.";
    if (!sourceId) local.source_id = "Pick where the money came from.";
    if (kind === "accessory" && !accessoryId) local.accessory_id = "Pick the accessory you paid for.";
    if (!date) local.date = "Pick a date.";
    const ok = await run(
      local,
      () =>
        financesApi.addExpense({
          figure_id: Number(figureId),
          accessory_id: kind === "accessory" ? Number(accessoryId) : null,
          kind: kind as ExpenseKind,
          amount: value ?? 0,
          source_id: Number(sourceId),
          date,
          note: note.trim() || null,
        }),
      "Payment logged",
    );
    if (ok) {
      props.onSaved();
      props.onClose();
    }
  }

  return (
    <Modal open={props.open} onClose={props.onClose} title="Log a payment" jp="支払い">
      {sources.error ? (
        <ErrorState error={sources.error} onRetry={sources.reload} />
      ) : !sources.data ? (
        <Loading />
      ) : (
        <form className="form" onSubmit={submit} noValidate>
          <div className="form-grid">
            {props.figureId === undefined && (
              <div className="span-2">
                <FigurePicker id="exp-figure" value={figureId} onChange={(v) => { setFigureId(v); setAccessoryId(""); }} error={errors.figure_id} />
              </div>
            )}
            <Field label="What did you pay for?" htmlFor="exp-kind" error={errors.kind}>
              <EnumSelect id="exp-kind" options={EXPENSE_KIND} value={kind} onChange={setKind} />
            </Field>
            <Field label="Amount (COP)" htmlFor="exp-amount" error={errors.amount}>
              <MoneyInput id="exp-amount" value={amount} onChange={setAmount} invalid={Boolean(errors.amount)} />
            </Field>
            {kind === "accessory" && (
              <Field label="Accessory" htmlFor="exp-acc" error={errors.accessory_id} className="span-2">
                <select id="exp-acc" className="select" value={accessoryId} onChange={(e) => setAccessoryId(e.target.value)} disabled={!figureId}>
                  <option value="">{accessories.data?.length === 0 ? "This figure has no accessories yet" : "Pick an accessory"}</option>
                  {accessories.data?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
            )}
            <Field label="Paid from" htmlFor="exp-source" error={errors.source_id}>
              <select id="exp-source" className="select" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
                {sources.data.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Date" htmlFor="exp-date" error={errors.date}>
              <input id="exp-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Note" htmlFor="exp-note" optional className="span-2">
              <input id="exp-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Pre-order deposit" />
            </Field>
          </div>
          <p className="field-hint">Each figure keeps its own shipping. If one box brought several figures, log each figure's share separately.</p>
          {formError && <div className="notice error" role="alert">{formError}</div>}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={props.onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Log payment"}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/* ================= Savings ================= */

export function SavingsModal(props: { open: boolean; onClose: () => void; onSaved: () => void; figureId: ID; figureName: string; balance: number }) {
  const { busy, errors, formError, run, reset } = useSubmit();
  const [mode, setMode] = useState<"add" | "withdraw">("add");
  const [amount, setAmount] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState("");
  const sources = useAsync(() => (props.open ? financesApi.sources() : Promise.resolve([])), [props.open]);

  useEffect(() => {
    if (!props.open) return;
    reset();
    setMode("add");
    setAmount("");
    setDate(todayIso());
    setNote("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.open]);

  useEffect(() => {
    if (!sourceId && sources.data?.[0]) setSourceId(String(sources.data[0].id));
  }, [sources.data, sourceId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    const value = toIntOrNull(amount);
    if (value === null || !Number.isInteger(value) || value <= 0) local.amount = "Enter the amount in whole pesos.";
    else if (mode === "withdraw" && value > props.balance) local.amount = "You can't take out more than you saved.";
    const ok = await run(
      local,
      () =>
        financesApi.addSavings({
          figure_id: props.figureId,
          amount: mode === "add" ? (value ?? 0) : -(value ?? 0),
          source_id: Number(sourceId),
          date,
          note: note.trim() || null,
        }),
      mode === "add" ? "Savings added" : "Withdrawal logged",
    );
    if (ok) {
      props.onSaved();
      props.onClose();
    }
  }

  return (
    <Modal open={props.open} onClose={props.onClose} title="Savings jar" jp="貯金">
      <form className="form" onSubmit={submit} noValidate>
        <p className="dim">For <strong style={{ color: "var(--text)" }}>{props.figureName}</strong></p>
        <div className="segmented" role="group" aria-label="Savings movement">
          <button type="button" aria-pressed={mode === "add"} onClick={() => setMode("add")}>Put money in</button>
          <button type="button" aria-pressed={mode === "withdraw"} onClick={() => setMode("withdraw")} disabled={props.balance <= 0}>Take money out</button>
        </div>
        <div className="form-grid">
          <Field label="Amount (COP)" htmlFor="sav-amount" error={errors.amount}>
            <MoneyInput id="sav-amount" value={amount} onChange={setAmount} invalid={Boolean(errors.amount)} />
          </Field>
          <Field label={mode === "add" ? "From" : "Back to"} htmlFor="sav-source">
            <select id="sav-source" className="select" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
              {sources.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Date" htmlFor="sav-date">
            <input id="sav-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Note" htmlFor="sav-note" optional>
            <input id="sav-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        {formError && <div className="notice error" role="alert">{formError}</div>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={props.onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy || !sourceId}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}
