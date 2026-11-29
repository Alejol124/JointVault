import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { charactersApi } from "../api/characters";
import { franchisesApi } from "../api/franchises";
import { NameModal, SourceChip, tryCreate } from "../components/library";
import { AsyncView, Badge, ConfirmDialog, EmptyState, Field, PageHeader, Panel, Switch } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../hooks/useToast";
import { plural } from "../lib/format";
import type { Franchise } from "../types/domain";

export function Franchises() {
  const toast = useToast();
  const state = useAsync(() => Promise.all([franchisesApi.list(), charactersApi.list()]), []);
  const [name, setName] = useState("");
  const [usesArcs, setUsesArcs] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<Franchise | null>(null);
  const [deleting, setDeleting] = useState<Franchise | null>(null);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setErrors({ name: "Franchise name cannot be empty" });
      return;
    }
    setBusy(true);
    const result = await tryCreate(() => franchisesApi.create({ name: name.trim(), uses_arcs: usesArcs }));
    setBusy(false);
    if (result.ok) {
      toast.success(`${name.trim()} added`);
      setName("");
      setUsesArcs(false);
      setErrors({});
      state.reload();
    } else {
      setErrors({ ...result.fields, form: result.message });
    }
  }

  async function toggleArcs(f: Franchise, value: boolean) {
    try {
      await franchisesApi.update(f.id, { uses_arcs: value });
      toast.success(value ? `${f.name} now uses story arcs` : `Arcs turned off for ${f.name}`);
      state.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <PageHeader
        kicker="作品"
        title="Franchises"
        subtitle="The series your figures come from. Turn on story arcs for long series like One Piece."
        actions={<SourceChip module="franchises" />}
      />

      <div className="grid grid-wide-right">
        <Panel title="New franchise" jp="追加">
          <form className="form" onSubmit={create} noValidate>
            <Field label="Name" htmlFor="fr-name" error={errors.name}>
              <input id="fr-name" className="input" value={name} placeholder="e.g. Naruto" onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name) || undefined} />
            </Field>
            <div className="row-between">
              <label htmlFor="fr-arcs" className="field-label">Organize figures by story arc</label>
              <Switch id="fr-arcs" checked={usesArcs} onChange={setUsesArcs} label="Uses arcs" />
            </div>
            {errors.form && <div className="notice error" role="alert">{errors.form}</div>}
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Adding…" : "Add franchise"}</button>
          </form>
        </Panel>

        <Panel title="All franchises" jp="一覧" tone="cyan">
          <AsyncView state={state} label="Loading franchises">
            {([franchises, characters]) =>
              franchises.length === 0 ? (
                <EmptyState>No franchises yet. Add the first one with the form.</EmptyState>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr><th>Name</th><th>Characters</th><th>Story arcs</th><th /></tr>
                    </thead>
                    <tbody>
                      {franchises.map((f) => {
                        const count = characters.filter((c) => c.franchise_id === f.id).length;
                        return (
                          <tr key={f.id}>
                            <td>
                              <strong>{f.name}</strong> <span className="dim mono">#{f.id}</span>
                            </td>
                            <td>
                              <Link to={`/characters?franchise_id=${f.id}`}>{plural(count, "character")}</Link>
                            </td>
                            <td>
                              <div className="row" style={{ flexWrap: "nowrap" }}>
                                <Switch id={`arcs-${f.id}`} checked={f.uses_arcs} onChange={(v) => toggleArcs(f, v)} label={`Story arcs for ${f.name}`} />
                                {f.uses_arcs ? <Badge tone="yellow">On</Badge> : <span className="dim">Off</span>}
                              </div>
                            </td>
                            <td className="actions">
                              <div className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
                                <Link to={`/figures?franchise_id=${f.id}`} className="btn btn-sm btn-ghost">Figures</Link>
                                <button type="button" className="btn-icon" aria-label={`Rename ${f.name}`} onClick={() => setRenaming(f)}>✎</button>
                                <button type="button" className="btn-icon danger" aria-label={`Delete ${f.name}`} onClick={() => setDeleting(f)}>×</button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            }
          </AsyncView>
        </Panel>
      </div>

      <NameModal
        open={renaming !== null}
        title="Rename franchise"
        label="Name"
        initial={renaming?.name ?? ""}
        onClose={() => setRenaming(null)}
        onSubmit={async (value) => {
          await franchisesApi.update(renaming!.id, { name: value });
          toast.success("Franchise renamed");
          state.reload();
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete franchise?"
        confirmLabel="Delete"
        message={
          <p>
            <strong>{deleting?.name}</strong> can only be deleted when no characters, arcs or figures use it.
          </p>
        }
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          await franchisesApi.remove(deleting!.id);
          toast.success("Franchise deleted");
          state.reload();
        }}
      />
    </>
  );
}
