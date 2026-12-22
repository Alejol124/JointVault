import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { arcsApi, productLinesApi } from "../api/catalog";
import { charactersApi } from "../api/characters";
import { figuresApi } from "../api/figures";
import { franchisesApi } from "../api/franchises";
import { ApiError } from "../api/http";
import { AsyncView, EnumSelect, Field, MoneyInput, PageHeader, Panel, toIntOrNull } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../hooks/useToast";
import {
  ACQUISITION_STATUS,
  COMMERCIAL_STATUS,
  ITEM_TYPE,
  OWNED_STATES,
  PRIORITY,
  type ItemType,
  type AcquisitionStatus,
  type CommercialStatus,
  type Priority,
} from "../lib/enums";
import { monthLong, todayIso } from "../lib/format";
import type { Arc, Character, FigureInput, FigureSummary, Franchise, ProductLine } from "../types/domain";

interface FormState {
  name: string;
  item_type: ItemType;
  franchise_id: string;
  /** One id for a figure, one or more for an accessory pack */
  character_ids: string[];
  product_line_id: string;
  arc_id: string;
  commercial_status: CommercialStatus | "";
  acquisition_status: AcquisitionStatus | "";
  acquisition_date: string;
  announcement_date: string;
  release_year: string;
  release_month: string;
  estimated_price: string;
  purchase_priority: Priority | "";
  purchase_order: string;
  description: string;
  personal_notes: string;
}

const EMPTY: FormState = {
  name: "",
  item_type: "Figura",
  franchise_id: "",
  character_ids: [],
  product_line_id: "",
  arc_id: "",
  commercial_status: "Disponible",
  acquisition_status: "Deseada",
  acquisition_date: "",
  announcement_date: "",
  release_year: "",
  release_month: "",
  estimated_price: "",
  purchase_priority: "",
  purchase_order: "",
  description: "",
  personal_notes: "",
};

function fromFigure(f: FigureSummary): FormState {
  const s = (v: number | null) => (v === null ? "" : String(v));
  return {
    name: f.name,
    item_type: f.item_type,
    franchise_id: String(f.franchise_id),
    character_ids: f.characters.map((c) => String(c.id)),
    product_line_id: s(f.product_line_id),
    arc_id: s(f.arc_id),
    commercial_status: f.commercial_status,
    acquisition_status: f.acquisition_status,
    acquisition_date: f.acquisition_date ?? "",
    announcement_date: f.announcement_date ?? "",
    release_year: s(f.release_year),
    release_month: s(f.release_month),
    estimated_price: s(f.estimated_price),
    purchase_priority: f.purchase_priority ?? "",
    purchase_order: s(f.purchase_order),
    description: f.description ?? "",
    personal_notes: f.personal_notes ?? "",
  };
}

/** Paid for already: Comprada, En tránsito or En colección. Only these have an acquisition date. */
function isOwned(status: AcquisitionStatus | ""): boolean {
  return status !== "" && OWNED_STATES.includes(status);
}

/** Same rules as the CHECK constraints, FKs and triggers, checked before sending. */
function validate(form: FormState, franchises: Franchise[], characters: Character[]): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.name.trim()) errors.name = "Give the figure a name.";
  if (!form.franchise_id) errors.franchise_id = "Pick a franchise.";
  if (form.character_ids.length === 0) {
    errors.character_ids = form.item_type === "Figura" ? "Pick a character." : "Pick at least one character.";
  }
  if (form.item_type === "Figura" && form.character_ids.length > 1) errors.character_ids = "A figure has one character. Switch to accessory pack for several.";
  const foreign = form.character_ids
    .map((id) => characters.find((c) => String(c.id) === id))
    .find((c) => c && String(c.franchise_id) !== form.franchise_id);
  if (foreign) errors.character_ids = `${foreign.name} belongs to another franchise.`;
  const franchise = franchises.find((f) => String(f.id) === form.franchise_id);
  if (form.arc_id && franchise && !franchise.uses_arcs) errors.arc_id = `${franchise.name} doesn't use arcs.`;
  if (!form.commercial_status) errors.commercial_status = "Pick a status.";
  if (!form.acquisition_status) errors.acquisition_status = "Pick a status.";
  if (isOwned(form.acquisition_status) && form.acquisition_date > todayIso()) errors.acquisition_date = "That day hasn't happened yet.";

  const year = toIntOrNull(form.release_year);
  if (year !== null && (!Number.isInteger(year) || year < 1900 || year > 2100)) errors.release_year = "Use a year between 1900 and 2100.";
  if (form.release_month && year === null) errors.release_month = "Set the release year first.";

  const price = toIntOrNull(form.estimated_price);
  if (price !== null && (!Number.isInteger(price) || price < 0)) errors.estimated_price = "Use whole pesos, 0 or more.";
  if (price !== null && price > 9_999_999) errors.estimated_price = "The database allows up to $9.999.999.";

  const order = toIntOrNull(form.purchase_order);
  if (order !== null && (!Number.isInteger(order) || order < 1)) errors.purchase_order = "Use a whole number, starting at 1.";
  return errors;
}

function toInput(form: FormState): FigureInput {
  const id = (v: string) => (v ? Number(v) : null);
  const text = (v: string) => (v.trim() ? v.trim() : null);
  return {
    name: form.name.trim(),
    item_type: form.item_type,
    franchise_id: Number(form.franchise_id),
    character_ids: form.character_ids.map(Number),
    product_line_id: id(form.product_line_id),
    arc_id: id(form.arc_id),
    description: text(form.description),
    commercial_status: form.commercial_status as CommercialStatus,
    acquisition_status: form.acquisition_status as AcquisitionStatus,
    // Only paid figures keep a date (CHECK chk_acquisition_date_status). Empty on a figure that
    // just became paid → the backend puts today; empty on one that already was → stays empty.
    acquisition_date: isOwned(form.acquisition_status) ? text(form.acquisition_date) : null,
    announcement_date: text(form.announcement_date),
    release_year: toIntOrNull(form.release_year),
    release_month: toIntOrNull(form.release_month),
    estimated_price: toIntOrNull(form.estimated_price),
    purchase_priority: form.purchase_priority || null,
    purchase_order: toIntOrNull(form.purchase_order),
    personal_notes: text(form.personal_notes),
  };
}

export function FigureFormPage() {
  const { id } = useParams();
  const editing = id !== undefined;

  const state = useAsync(
    () =>
      Promise.all([
        franchisesApi.list(),
        charactersApi.list(),
        productLinesApi.list(),
        arcsApi.list(),
        editing ? figuresApi.get(Number(id)) : Promise.resolve(null),
      ]),
    [id],
  );

  return (
    <>
      <PageHeader
        kicker={editing ? "編集" : "新規"}
        title={editing ? "Edit figure" : "New figure"}
        subtitle="Franchise and character are required. Everything else can wait until you know it."
        back={editing ? { to: `/figures/${id}`, label: "Back to figure" } : { to: "/figures", label: "Back to catalog" }}
      />
      <AsyncView state={state} label="Loading form">
        {([franchises, characters, lines, arcs, figure]) => (
          <FigureForm franchises={franchises} characters={characters} lines={lines} arcs={arcs} figure={figure} />
        )}
      </AsyncView>
    </>
  );
}

function FigureForm(props: { franchises: Franchise[]; characters: Character[]; lines: ProductLine[]; arcs: Arc[]; figure: FigureSummary | null }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState<FormState>(props.figure ? fromFigure(props.figure) : EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);

  const franchise = props.franchises.find((f) => String(f.id) === form.franchise_id);
  const characters = props.characters.filter((c) => String(c.franchise_id) === form.franchise_id);
  const arcs = props.arcs.filter((a) => String(a.franchise_id) === form.franchise_id);

  // Re-validate live once the user has tried to submit
  useEffect(() => {
    if (touched) setErrors(validate(form, props.franchises, props.characters));
  }, [form, touched, props.franchises, props.characters]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function changeFranchise(value: string) {
    // Characters and arc depend on the franchise, so they reset with it
    setForm((f) => ({ ...f, franchise_id: value, character_ids: [], arc_id: "" }));
  }

  function changeItemType(value: ItemType) {
    // A figure has one character: going back from pack to figure keeps only the first one picked
    setForm((f) => ({ ...f, item_type: value, character_ids: value === "Figura" ? f.character_ids.slice(0, 1) : f.character_ids }));
  }

  function toggleCharacter(characterId: string, on: boolean) {
    setForm((f) => ({
      ...f,
      character_ids: on ? [...f.character_ids, characterId] : f.character_ids.filter((x) => x !== characterId),
    }));
  }

  const isPack = form.item_type === "Set de accesorios";
  const noCharactersHint = form.franchise_id && characters.length === 0 ? <>No characters yet. <Link to="/characters">Add one</Link>.</> : undefined;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    setFormError(null);
    const found = validate(form, props.franchises, props.characters);
    setErrors(found);
    if (Object.keys(found).length) {
      setFormError("Some fields need attention.");
      return;
    }
    setSaving(true);
    try {
      const input = toInput(form);
      const saved = props.figure ? await figuresApi.update(props.figure.id, input) : await figuresApi.create(input);
      toast.success(props.figure ? "Figure saved" : "Figure added to your vault");
      navigate(`/figures/${saved.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors((prev) => ({ ...prev, ...err.fieldErrors() }));
        setFormError(err.message);
      } else {
        setFormError(String(err));
      }
    } finally {
      setSaving(false);
    }
  }

  const err = (key: keyof FormState) => errors[key];
  const invalid = (key: keyof FormState) => Boolean(errors[key]) || undefined;

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="grid grid-2">
        <Panel title="Who is it?" jp="キャラ">
          <div className="form-grid">
            <div className="field span-2">
              <span className="field-label" id="item_type_label">What is it?</span>
              <div className="segmented" role="group" aria-labelledby="item_type_label">
                {ITEM_TYPE.map((t) => (
                  <button key={t.value} type="button" aria-pressed={form.item_type === t.value} onClick={() => changeItemType(t.value)}>
                    {t.label}
                  </button>
                ))}
              </div>
              {isPack && <span className="field-hint">An accessory pack can be for several characters, like a party expansion set.</span>}
            </div>
            <Field
              label="Name"
              htmlFor="name"
              error={err("name")}
              className="span-2"
              hint={isPack ? "As printed on the box, e.g. Straw Hat Pirates option parts set" : "As printed on the box, e.g. Monkey D. Luffy -Gear 5-"}
            >
              <input id="name" className="input" value={form.name} aria-invalid={invalid("name")} onChange={(e) => set("name", e.target.value)} autoFocus={!props.figure} />
            </Field>
            <Field label="Franchise" htmlFor="franchise_id" error={err("franchise_id")}>
              <select id="franchise_id" className="select" value={form.franchise_id} aria-invalid={invalid("franchise_id")} onChange={(e) => changeFranchise(e.target.value)}>
                <option value="">Pick a franchise</option>
                {props.franchises.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
            {isPack ? (
              <fieldset className="field span-2 char-picks-field">
                <legend className="field-label">Characters</legend>
                {!form.franchise_id ? (
                  <span className="field-hint">Pick a franchise first.</span>
                ) : characters.length === 0 ? (
                  <span className="field-hint">{noCharactersHint}</span>
                ) : (
                  <div className="char-picks">
                    {characters.map((c) => {
                      const on = form.character_ids.includes(String(c.id));
                      return (
                        <label key={c.id} className={`char-pick${on ? " on" : ""}`}>
                          <input type="checkbox" checked={on} onChange={(e) => toggleCharacter(String(c.id), e.target.checked)} />
                          {c.name}
                        </label>
                      );
                    })}
                  </div>
                )}
                {err("character_ids") ? (
                  <span className="field-error" role="alert">{err("character_ids")}</span>
                ) : (
                  form.franchise_id && characters.length > 0 && <span className="field-hint">Every character the pack is for. It shows up when you filter by any of them.</span>
                )}
              </fieldset>
            ) : (
              <Field label="Character" htmlFor="character_id" error={err("character_ids")} hint={noCharactersHint}>
                <select
                  id="character_id"
                  className="select"
                  value={form.character_ids[0] ?? ""}
                  disabled={!form.franchise_id}
                  aria-invalid={invalid("character_ids")}
                  onChange={(e) => set("character_ids", e.target.value ? [e.target.value] : [])}
                >
                  <option value="">{form.franchise_id ? "Pick a character" : "Pick a franchise first"}</option>
                  {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
            )}
            <Field label="Product line" htmlFor="product_line_id" optional>
              <select id="product_line_id" className="select" value={form.product_line_id} onChange={(e) => set("product_line_id", e.target.value)}>
                <option value="">None</option>
                {props.lines.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </Field>
            <Field
              label="Story arc"
              htmlFor="arc_id"
              optional
              error={err("arc_id")}
              hint={franchise && !franchise.uses_arcs ? `${franchise.name} doesn't use arcs.` : franchise && arcs.length === 0 ? <>No arcs yet. <Link to="/arcs">Add one</Link>.</> : undefined}
            >
              <select
                id="arc_id"
                className="select"
                value={form.arc_id}
                disabled={!franchise?.uses_arcs}
                aria-invalid={invalid("arc_id")}
                onChange={(e) => set("arc_id", e.target.value)}
              >
                <option value="">None</option>
                {arcs.map((a) => <option key={a.id} value={a.id}>{a.arc_name}</option>)}
              </select>
            </Field>
          </div>
        </Panel>

        <Panel title="In stores" jp="発売" tone="cyan">
          <div className="form-grid">
            <Field label="Commercial status" htmlFor="commercial_status" error={err("commercial_status")} className="span-2" hint="Where the figure is in its life on the market">
              <EnumSelect id="commercial_status" options={COMMERCIAL_STATUS} value={form.commercial_status} invalid={invalid("commercial_status")} onChange={(v) => set("commercial_status", v)} />
            </Field>
            <Field label="Release year" htmlFor="release_year" optional error={err("release_year")}>
              <input id="release_year" className="input" inputMode="numeric" placeholder="2027" value={form.release_year} aria-invalid={invalid("release_year")} onChange={(e) => set("release_year", e.target.value.replace(/\D/g, ""))} />
            </Field>
            <Field label="Release month" htmlFor="release_month" optional error={err("release_month")}>
              <select id="release_month" className="select" value={form.release_month} aria-invalid={invalid("release_month")} onChange={(e) => set("release_month", e.target.value)}>
                <option value="">Unknown</option>
                {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthLong(i + 1)}</option>)}
              </select>
            </Field>
            <Field label="Announced on" htmlFor="announcement_date" optional>
              <input id="announcement_date" className="input" type="date" value={form.announcement_date} onChange={(e) => set("announcement_date", e.target.value)} />
            </Field>
            <Field label="Estimated price (COP)" htmlFor="estimated_price" optional error={err("estimated_price")}>
              <MoneyInput id="estimated_price" value={form.estimated_price} invalid={invalid("estimated_price")} onChange={(v) => set("estimated_price", v)} placeholder="Unknown" />
            </Field>
          </div>
        </Panel>

        <Panel title="Your plan" jp="計画" tone="red">
          <div className="form-grid">
            <Field label="Do you have it?" htmlFor="acquisition_status" error={err("acquisition_status")} className={isOwned(form.acquisition_status) ? undefined : "span-2"}>
              <EnumSelect id="acquisition_status" options={ACQUISITION_STATUS} value={form.acquisition_status} invalid={invalid("acquisition_status")} onChange={(v) => set("acquisition_status", v)} />
            </Field>
            {isOwned(form.acquisition_status) && (
              <Field
                label="Paid on"
                htmlFor="acquisition_date"
                optional
                error={err("acquisition_date")}
                hint="The day you bought it. Leave it empty when you mark it as bought and today is used."
              >
                <input id="acquisition_date" className="input" type="date" max={todayIso()} value={form.acquisition_date} aria-invalid={invalid("acquisition_date")} onChange={(e) => set("acquisition_date", e.target.value)} />
              </Field>
            )}
            <Field label="Priority" htmlFor="purchase_priority" optional hint="Only matters while it's on your wishlist">
              <EnumSelect id="purchase_priority" options={PRIORITY} value={form.purchase_priority} placeholder="No priority" onChange={(v) => set("purchase_priority", v)} />
            </Field>
            <Field label="Buying order" htmlFor="purchase_order" optional error={err("purchase_order")} hint="1 = buy first">
              <input id="purchase_order" className="input" inputMode="numeric" value={form.purchase_order} aria-invalid={invalid("purchase_order")} onChange={(e) => set("purchase_order", e.target.value.replace(/\D/g, ""))} />
            </Field>
          </div>
        </Panel>

        <Panel title="Notes" jp="メモ">
          <div className="form-grid">
            <Field label="Description" htmlFor="description" optional className="span-2" hint="What comes in the box, sculpt details, edition">
              <textarea id="description" className="textarea" value={form.description} onChange={(e) => set("description", e.target.value)} />
            </Field>
            <Field label="Personal notes" htmlFor="personal_notes" optional className="span-2" hint="Only for you: where you bought it, poses you like, reminders">
              <textarea id="personal_notes" className="textarea" value={form.personal_notes} onChange={(e) => set("personal_notes", e.target.value)} />
            </Field>
          </div>
        </Panel>
      </div>

      {formError && <div className="notice error" role="alert">{formError}</div>}
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Link to={props.figure ? `/figures/${props.figure.id}` : "/figures"} className="btn btn-ghost">Cancel</Link>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Saving…" : props.figure ? "Save changes" : "Add figure"}
        </button>
      </div>
    </form>
  );
}
