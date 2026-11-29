import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { productLinesApi } from "../api/catalog";
import { figuresApi } from "../api/figures";
import { NameModal, SourceChip, tryCreate } from "../components/library";
import { AsyncView, ConfirmDialog, EmptyState, Field, PageHeader, Panel } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../hooks/useToast";
import { plural } from "../lib/format";
import type { ProductLine } from "../types/domain";

export function ProductLines() {
  const toast = useToast();
  const state = useAsync(() => Promise.all([productLinesApi.list(), figuresApi.list()]), []);
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<ProductLine | null>(null);
  const [deleting, setDeleting] = useState<ProductLine | null>(null);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setErrors({ name: "Product line name cannot be empty" });
      return;
    }
    setBusy(true);
    const result = await tryCreate(() => productLinesApi.create({ name: name.trim() }));
    setBusy(false);
    if (result.ok) {
      toast.success(`${name.trim()} added`);
      setName("");
      setErrors({});
      state.reload();
    } else setErrors({ ...result.fields, form: result.message });
  }

  return (
    <>
      <PageHeader
        kicker="シリーズ"
        title="Product lines"
        subtitle="The toy line a figure is sold under, like S.H.Figuarts or Revoltech. Optional on each figure."
        actions={<SourceChip module="productLines" />}
      />

      <div className="grid grid-wide-right">
        <Panel title="New product line" jp="追加">
          <form className="form" onSubmit={create} noValidate>
            <Field label="Name" htmlFor="pl-name" error={errors.name} hint="Max 90 characters">
              <input id="pl-name" className="input" maxLength={90} value={name} placeholder="e.g. MAFEX" onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name) || undefined} />
            </Field>
            {errors.form && <div className="notice error" role="alert">{errors.form}</div>}
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Adding…" : "Add product line"}</button>
          </form>
        </Panel>

        <Panel title="All product lines" jp="一覧" tone="cyan">
          <AsyncView state={state} label="Loading product lines">
            {([lines, figures]) =>
              lines.length === 0 ? (
                <EmptyState>No product lines yet.</EmptyState>
              ) : (
                <div className="list">
                  {lines.map((l) => {
                    const count = figures.filter((f) => f.product_line_id === l.id).length;
                    return (
                      <div className="list-item" key={l.id}>
                        <div className="list-main">
                          <span className="list-title">{l.name}</span>
                          <Link to={`/figures?product_line_id=${l.id}`} className="list-sub">{plural(count, "figure")}</Link>
                        </div>
                        <div className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
                          <button type="button" className="btn-icon" aria-label={`Rename ${l.name}`} onClick={() => setRenaming(l)}>✎</button>
                          <button type="button" className="btn-icon danger" aria-label={`Delete ${l.name}`} onClick={() => setDeleting(l)}>×</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            }
          </AsyncView>
        </Panel>
      </div>

      <NameModal
        open={renaming !== null}
        title="Rename product line"
        label="Name"
        initial={renaming?.name ?? ""}
        onClose={() => setRenaming(null)}
        onSubmit={async (value) => {
          await productLinesApi.update(renaming!.id, { name: value });
          toast.success("Product line renamed");
          state.reload();
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete product line?"
        confirmLabel="Delete"
        message={<p><strong>{deleting?.name}</strong> can only be deleted when no figures use it.</p>}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          await productLinesApi.remove(deleting!.id);
          toast.success("Product line deleted");
          state.reload();
        }}
      />
    </>
  );
}
