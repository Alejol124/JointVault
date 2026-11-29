import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ApiError } from "../api/http";
import { getSource, MODULES, type ModuleKey } from "../api/source";
import { Field, Modal } from "./ui";

/** Shows whether a page's data comes from the real API or the simulated one. */
export function SourceChip({ module }: { module: ModuleKey }) {
  const live = getSource(module) === "live";
  const built = MODULES.find((m) => m.key === module)?.built ?? false;
  return (
    <Link to="/backend" className="chip" title="Change in Backend Map">
      <span className={`status-dot ${live ? "ok" : ""}`} style={{ marginRight: 0 }} />
      {live ? "Live API" : "Simulated data"}
      {!built && <span className="dim">· endpoint not built yet</span>}
    </Link>
  );
}

/** Small modal with one text field, used for renaming things. */
export function NameModal(props: {
  open: boolean;
  title: string;
  label: string;
  initial: string;
  hint?: string;
  submitLabel?: string;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(props.initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (props.open) {
      setName(props.initial);
      setError(null);
    }
  }, [props.open, props.initial]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("This can't be empty.");
      return;
    }
    setBusy(true);
    try {
      await props.onSubmit(name.trim());
      props.onClose();
    } catch (err) {
      setError(err instanceof ApiError && err.issues[0] ? err.issues[0].message : err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={props.open} onClose={props.onClose} title={props.title}>
      <form className="form" onSubmit={submit} noValidate>
        <Field label={props.label} htmlFor="name-modal" error={error ?? undefined} hint={props.hint}>
          <input id="name-modal" className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus aria-invalid={Boolean(error) || undefined} />
        </Field>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={props.onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : props.submitLabel ?? "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Wraps a create call: returns field errors for the inline "add" forms. */
export async function tryCreate(run: () => Promise<unknown>): Promise<{ ok: true } | { ok: false; message: string; fields: Record<string, string> }> {
  try {
    await run();
    return { ok: true };
  } catch (err) {
    if (err instanceof ApiError) return { ok: false, message: err.message, fields: err.fieldErrors() };
    return { ok: false, message: String(err), fields: {} };
  }
}
