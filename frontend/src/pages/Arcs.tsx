import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { arcsApi } from "../api/catalog";
import { franchisesApi } from "../api/franchises";
import { NameModal, SourceChip, tryCreate } from "../components/library";
import { AsyncView, ConfirmDialog, EmptyState, Field, Loading, PageHeader, Panel } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../hooks/useToast";
import type { Arc } from "../types/domain";

export function Arcs() {
  const toast = useToast();
  const franchises = useAsync(() => franchisesApi.list(), []);
  const withArcs = franchises.data?.filter((f) => f.uses_arcs) ?? [];
  const [franchiseId, setFranchiseId] = useState("");

  useEffect(() => {
    if (!franchiseId && withArcs[0]) setFranchiseId(String(withArcs[0].id));
  }, [withArcs, franchiseId]);

  const arcs = useAsync(() => (franchiseId ? arcsApi.list(Number(franchiseId)) : Promise.resolve([])), [franchiseId]);
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<Arc | null>(null);
  const [deleting, setDeleting] = useState<Arc | null>(null);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setErrors({ arc_name: "Arc name cannot be empty" });
      return;
    }
    setBusy(true);
    const result = await tryCreate(() => arcsApi.create({ arc_name: name.trim(), franchise_id: Number(franchiseId), sort_order: null }));
    setBusy(false);
    if (result.ok) {
      toast.success(`${name.trim()} added`);
      setName("");
      setErrors({});
      arcs.reload();
    } else setErrors({ ...result.fields, form: result.message });
  }

  /** Swaps sort_order with the neighbour. In SQL, run both UPDATEs in one transaction. */
  async function move(list: Arc[], index: number, delta: -1 | 1) {
    const a = list[index]!;
    const b = list[index + delta]!;
    try {
      const orderA = a.sort_order ?? index + 1;
      const orderB = b.sort_order ?? index + 1 + delta;
      await Promise.all([arcsApi.update(a.id, { sort_order: orderB }), arcsApi.update(b.id, { sort_order: orderA })]);
      arcs.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }

  const franchise = withArcs.find((f) => String(f.id) === franchiseId);

  return (
    <>
      <PageHeader
        kicker="編"
        title="Story arcs"
        subtitle="Chapters of a long series, in story order. Only franchises with arcs turned on appear here."
        actions={<SourceChip module="arcs" />}
      />

      {franchises.loading && !franchises.data ? (
        <Loading />
      ) : withArcs.length === 0 ? (
        <EmptyState>
          No franchise uses story arcs yet. Turn them on in <Link to="/franchises">Franchises</Link>.
        </EmptyState>
      ) : (
        <div className="grid grid-wide-right">
          <Panel title="New arc" jp="追加">
            <form className="form" onSubmit={create} noValidate>
              <Field label="Franchise" htmlFor="arc-franchise">
                <select id="arc-franchise" className="select" value={franchiseId} onChange={(e) => setFranchiseId(e.target.value)}>
                  {withArcs.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </Field>
              <Field label="Arc name" htmlFor="arc-name" error={errors.arc_name} hint="Max 60 characters. Must be unique within the franchise.">
                <input id="arc-name" className="input" maxLength={60} value={name} placeholder="e.g. Enies Lobby" onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.arc_name) || undefined} />
              </Field>
              {errors.form && <div className="notice error" role="alert">{errors.form}</div>}
              <button type="submit" className="btn btn-primary" disabled={busy || !franchiseId}>{busy ? "Adding…" : "Add arc"}</button>
              <p className="field-hint">New arcs go to the end. Use the arrows to put them in story order.</p>
            </form>
          </Panel>

          <Panel title={franchise ? `${franchise.name} arcs` : "Arcs"} jp="順番" tone="cyan">
            <AsyncView state={arcs} label="Loading arcs">
              {(list) =>
                list.length === 0 ? (
                  <EmptyState>No arcs for this franchise yet.</EmptyState>
                ) : (
                  <ol className="list" style={{ margin: 0, padding: 0, listStyle: "none" }}>
                    {list.map((a, i) => (
                      <li className="list-item" key={a.id}>
                        <span className="result-count" style={{ minWidth: 30, color: "var(--accent)" }}>{String(i + 1).padStart(2, "0")}</span>
                        <div className="list-main">
                          <span className="list-title">{a.arc_name}</span>
                          <Link to={`/figures?franchise_id=${a.franchise_id}&arc_id=${a.id}`} className="list-sub">See figures from this arc</Link>
                        </div>
                        <div className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
                          <button type="button" className="btn-icon" aria-label={`Move ${a.arc_name} earlier`} disabled={i === 0} onClick={() => move(list, i, -1)}>↑</button>
                          <button type="button" className="btn-icon" aria-label={`Move ${a.arc_name} later`} disabled={i === list.length - 1} onClick={() => move(list, i, 1)}>↓</button>
                          <button type="button" className="btn-icon" aria-label={`Rename ${a.arc_name}`} onClick={() => setRenaming(a)}>✎</button>
                          <button type="button" className="btn-icon danger" aria-label={`Delete ${a.arc_name}`} onClick={() => setDeleting(a)}>×</button>
                        </div>
                      </li>
                    ))}
                  </ol>
                )
              }
            </AsyncView>
          </Panel>
        </div>
      )}

      <NameModal
        open={renaming !== null}
        title="Rename arc"
        label="Arc name"
        initial={renaming?.arc_name ?? ""}
        onClose={() => setRenaming(null)}
        onSubmit={async (value) => {
          await arcsApi.update(renaming!.id, { arc_name: value });
          toast.success("Arc renamed");
          arcs.reload();
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete arc?"
        confirmLabel="Delete"
        message={<p><strong>{deleting?.arc_name}</strong> can only be deleted when no figures use it.</p>}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          await arcsApi.remove(deleting!.id);
          toast.success("Arc deleted");
          arcs.reload();
        }}
      />
    </>
  );
}
