import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import { ApiError } from "../api/http";
import { findOption, type EnumOption, type Tone } from "../lib/enums";
import { groupDots } from "../lib/format";

/* ---------- Page header ---------- */

/**
 * Anime title card: English title with a brush underline, and the Japanese
 * `kicker` written vertically (tategaki) beside it, like a manga chapter page.
 */
export function PageHeader(props: {
  kicker: string;
  title: string;
  eyebrow?: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  back?: { to: string; label: string };
}) {
  return (
    <header className="stack" style={{ gap: 10 }}>
      {props.back && (
        <Link to={props.back.to} className="back-link">
          ← {props.back.label}
        </Link>
      )}
      <div className="page-header">
        <div className="page-heading">
          {props.eyebrow && <span className="page-eyebrow">{props.eyebrow}</span>}
          <div className="page-title-row">
            <h1 className="page-title">{props.title}</h1>
            <span className="page-jp" aria-hidden="true">{props.kicker}</span>
          </div>
          {props.subtitle && <p className="page-sub">{props.subtitle}</p>}
        </div>
        {props.actions && <div className="page-actions">{props.actions}</div>}
      </div>
    </header>
  );
}

/* ---------- Panel with caption box ---------- */

export function Panel(props: {
  title: string;
  jp?: string;
  tone?: "yellow" | "red" | "cyan";
  tools?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const tone = props.tone && props.tone !== "yellow" ? ` ${props.tone}` : "";
  return (
    <section className={`panel ${props.className ?? ""}`} aria-label={props.title}>
      <div className={`panel-caption${tone}`}>
        <h2>{props.title}</h2>
        {props.jp && <span className="jp" aria-hidden="true">{props.jp}</span>}
      </div>
      {props.tools && <div className="panel-tools">{props.tools}</div>}
      {props.children}
    </section>
  );
}

/* ---------- Badges ---------- */

export function Badge({ tone, children, title }: { tone: Tone; children: ReactNode; title?: string }) {
  return (
    <span className={`badge tone-${tone}`} title={title}>
      <span>{children}</span>
    </span>
  );
}

export function EnumBadge<V extends string>({ options, value }: { options: readonly EnumOption<V>[]; value: V | null | undefined }) {
  const opt = findOption(options, value);
  if (!opt) return null;
  return <Badge tone={opt.tone} title={opt.hint}>{opt.label}</Badge>;
}

/* ---------- Form field ---------- */

export function Field(props: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`field ${props.className ?? ""}`}>
      <label className="field-label" htmlFor={props.htmlFor}>
        {props.label} {props.optional && <span className="opt">(optional)</span>}
      </label>
      {props.children}
      {props.error ? (
        <span className="field-error" id={`${props.htmlFor}-error`}>{props.error}</span>
      ) : (
        props.hint && <span className="field-hint">{props.hint}</span>
      )}
    </div>
  );
}

export function EnumSelect<V extends string>(props: {
  id: string;
  options: readonly EnumOption<V>[];
  value: V | "" | null;
  onChange: (value: V | "") => void;
  placeholder?: string;
  invalid?: boolean;
}) {
  return (
    <select
      id={props.id}
      className="select"
      value={props.value ?? ""}
      aria-invalid={props.invalid || undefined}
      onChange={(e) => props.onChange(e.target.value as V | "")}
    >
      {props.placeholder !== undefined && <option value="">{props.placeholder}</option>}
      {props.options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export function MoneyInput(props: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  placeholder?: string;
}) {
  return (
    <div className="input-prefix">
      <span>$</span>
      <input
        id={props.id}
        className="input"
        inputMode="numeric"
        placeholder={props.placeholder ?? "0"}
        // Shown as 289.000 while typing; the state keeps only digits ("289000")
        value={groupDots(props.value)}
        aria-invalid={props.invalid || undefined}
        onChange={(e) => props.onChange(e.target.value.replace(/\D/g, ""))}
      />
    </div>
  );
}

export function Switch(props: { id: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <label className="switch" htmlFor={props.id}>
      <input
        id={props.id}
        type="checkbox"
        role="switch"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(e) => props.onChange(e.target.checked)}
      />
      <span className="switch-track" />
      <span className="sr-only">{props.label}</span>
    </label>
  );
}

/* ---------- States ---------- */

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="loading" role="status">
      {label}
      <i /> <i /> <i />
    </div>
  );
}

export function EmptyState({
  children,
  face = "!?",
  title,
  actions,
}: {
  children: ReactNode;
  face?: string;
  /** Optional bold line above the bubble, for page-level empty states. */
  title?: string;
  /** Buttons or links that get the person out of the empty state. */
  actions?: ReactNode;
}) {
  return (
    <div className={`empty ${title ? "empty-lg" : ""}`}>
      {title && <strong className="empty-title">{title}</strong>}
      <div className="speech">{children}</div>
      <div className="empty-foot">
        <div className="empty-face" aria-hidden="true">{face}</div>
        {actions && <div className="row">{actions}</div>}
      </div>
    </div>
  );
}

/**
 * Shown where a module is set to Live but its backend endpoints don't exist yet.
 * Looks like a "coming soon" page stamp, so it reads as planned, not broken.
 */
export function NotBuiltState({
  module,
  children,
  compact,
}: {
  module: string;
  children?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`not-built ${compact ? "compact" : ""}`}>
      <span className="not-built-stamp" aria-hidden="true">
        <b>準備中</b>
        <small>Coming soon</small>
      </span>
      <div className="stack" style={{ gap: 6, minWidth: 0 }}>
        <strong>{module} isn't in your backend yet</strong>
        <span className="dim">
          {children ?? "This section stays empty until its endpoints exist."}{" "}
          <Link to="/backend">See what to build</Link>
        </span>
      </div>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const network = error instanceof ApiError && error.isNetwork;
  return (
    <div className="error-state" role="alert">
      <div className="burst" aria-hidden="true">{network ? "ZZT!" : "OOPS!"}</div>
      <div className="stack">
        <strong>{network ? "The backend isn't answering" : "Something went wrong"}</strong>
        <p className="dim">{error.message}</p>
        <div className="row">
          {onRetry && (
            <button type="button" className="btn btn-sm" onClick={onRetry}>
              Try again
            </button>
          )}
          {network && (
            <Link to="/backend" className="btn btn-sm btn-ghost">
              Open Backend Map
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

/** Renders loading / error / content for a useAsync result. */
export function AsyncView<T>(props: {
  state: { data: T | undefined; error: Error | undefined; loading: boolean; reload: () => void };
  children: (data: T) => ReactNode;
  label?: string;
}) {
  const { data, error, loading, reload } = props.state;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (data === undefined || (loading && data === undefined)) return <Loading label={props.label} />;
  return <>{props.children(data)}</>;
}

/* ---------- Stats & progress ---------- */

export function Stat(props: { label: string; value: ReactNode; note?: ReactNode; tone?: Tone }) {
  const color = props.tone && props.tone !== "muted" ? `var(--${props.tone})` : props.tone === "muted" ? "var(--muted)" : undefined;
  return (
    <div className="stat" style={color ? ({ "--stat-tone": color } as CSSProperties) : undefined}>
      <span className="stat-label">{props.label}</span>
      <span className="stat-value">{props.value}</span>
      {props.note && <span className="stat-note">{props.note}</span>}
    </div>
  );
}

export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div
      className={`progress ${pct >= 100 ? "done" : ""}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div className="progress-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ---------- Modal (native <dialog>: focus trap + Esc for free) ---------- */

export function Modal(props: { open: boolean; onClose: () => void; title: string; jp?: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (props.open && !dialog.open) dialog.showModal();
    if (!props.open && dialog.open) dialog.close();
  }, [props.open]);

  return (
    <dialog
      ref={ref}
      className="modal"
      style={props.wide ? { width: "min(760px, calc(100vw - 32px))" } : undefined}
      onCancel={(e) => {
        e.preventDefault();
        props.onClose();
      }}
    >
      {props.open && (
        <>
          <div className="panel-caption">
            <h2>{props.title}</h2>
            {props.jp && <span className="jp" aria-hidden="true">{props.jp}</span>}
          </div>
          <button type="button" className="btn-icon modal-close" aria-label="Close" onClick={props.onClose}>
            ×
          </button>
          <div className="modal-inner">{props.children}</div>
        </>
      )}
    </dialog>
  );
}

/**
 * Asks before a destructive action. Shows the API error inside the dialog
 * (for example a 409 "still has figures") instead of closing silently.
 */
export function ConfirmDialog(props: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (props.open) setError(null);
  }, [props.open]);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await props.onConfirm();
      props.onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={props.open} onClose={props.onClose} title={props.title}>
      <div className="stack">
        <div>{props.message}</div>
        {error && <div className="notice error" role="alert">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={props.onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={run} disabled={busy}>
            {busy ? "Working…" : props.confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- Misc ---------- */

/** Unique ids for form controls inside reusable components. */
export function useFieldId(name: string): string {
  return `${name}-${useId().replace(/:/g, "")}`;
}

/** Turns a form string into an int or null. "" -> null, "12.5" -> NaN (caught by validation). */
export function toIntOrNull(value: string): number | null {
  const t = value.trim();
  if (t === "") return null;
  return Number(t);
}
