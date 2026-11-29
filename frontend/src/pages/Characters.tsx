import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { charactersApi } from "../api/characters";
import { franchisesApi } from "../api/franchises";
import { NameModal, SourceChip, tryCreate } from "../components/library";
import { AsyncView, ConfirmDialog, EmptyState, ErrorState, Field, PageHeader, Panel } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../hooks/useToast";
import { initials } from "../lib/format";
import type { Character } from "../types/domain";

export function Characters() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const franchiseFilter = params.get("franchise_id") ?? "";

  const franchises = useAsync(() => franchisesApi.list(), []);
  // With a franchise picked we call GET /api/characters/:franchiseId, the route your backend already has
  const characters = useAsync(
    () => (franchiseFilter ? charactersApi.listByFranchise(Number(franchiseFilter)) : charactersApi.list()),
    [franchiseFilter],
  );

  const [name, setName] = useState("");
  const [franchiseId, setFranchiseId] = useState(franchiseFilter);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<Character | null>(null);
  const [deleting, setDeleting] = useState<Character | null>(null);

  async function create(e: FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!name.trim()) local.name = "Character name cannot be empty";
    if (!franchiseId) local.franchise_id = "Pick a franchise";
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    const result = await tryCreate(() => charactersApi.create({ name: name.trim(), franchise_id: Number(franchiseId) }));
    setBusy(false);
    if (result.ok) {
      toast.success(`${name.trim()} added`);
      setName("");
      characters.reload();
    } else setErrors({ ...result.fields, form: result.message });
  }

  const franchiseName = (id: number) => franchises.data?.find((f) => f.id === id)?.name ?? `Franchise #${id}`;

  return (
    <>
      <PageHeader
        kicker="キャラ"
        title="Characters"
        subtitle="Each character belongs to one franchise. A figure needs a character from its own franchise."
        actions={<SourceChip module="characters" />}
      />

      <div className="grid grid-wide-right">
        <Panel title="New character" jp="追加">
          {franchises.error ? (
            <ErrorState error={franchises.error} onRetry={franchises.reload} />
          ) : (
            <form className="form" onSubmit={create} noValidate>
              <Field label="Name" htmlFor="ch-name" error={errors.name}>
                <input id="ch-name" className="input" value={name} placeholder="e.g. Nico Robin" onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name) || undefined} />
              </Field>
              <Field label="Franchise" htmlFor="ch-franchise" error={errors.franchise_id}>
                <select id="ch-franchise" className="select" value={franchiseId} onChange={(e) => setFranchiseId(e.target.value)} aria-invalid={Boolean(errors.franchise_id) || undefined}>
                  <option value="">Pick a franchise</option>
                  {franchises.data?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </Field>
              {errors.form && <div className="notice error" role="alert">{errors.form}</div>}
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Adding…" : "Add character"}</button>
            </form>
          )}
        </Panel>

        <Panel
          title="Roster"
          jp="名簿"
          tone="cyan"
          tools={
            <Field label="Show" htmlFor="ch-filter">
              <select
                id="ch-filter"
                className="select"
                value={franchiseFilter}
                onChange={(e) => {
                  setParams(e.target.value ? { franchise_id: e.target.value } : {}, { replace: true });
                  if (e.target.value) setFranchiseId(e.target.value);
                }}
              >
                <option value="">All franchises</option>
                {franchises.data?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
          }
        >
          <AsyncView state={characters} label="Loading characters">
            {(list) =>
              list.length === 0 ? (
                <EmptyState>{franchiseFilter ? "No characters in this franchise yet." : "No characters yet. Add one with the form."}</EmptyState>
              ) : (
                <div className="list">
                  {list.map((c) => (
                    <div className="list-item" key={c.id}>
                      <div className="empty-face" style={{ width: 40, height: 40, margin: 0, fontSize: "1.05rem" }} aria-hidden="true">
                        {initials(c.name)}
                      </div>
                      <div className="list-main">
                        <span className="list-title">{c.name}</span>
                        <span className="list-sub">{franchiseName(c.franchise_id)}</span>
                      </div>
                      <div className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
                        <Link to={`/figures?franchise_id=${c.franchise_id}&character_id=${c.id}`} className="btn btn-sm btn-ghost">Figures</Link>
                        <button type="button" className="btn-icon" aria-label={`Rename ${c.name}`} onClick={() => setRenaming(c)}>✎</button>
                        <button type="button" className="btn-icon danger" aria-label={`Delete ${c.name}`} onClick={() => setDeleting(c)}>×</button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            }
          </AsyncView>
        </Panel>
      </div>

      <NameModal
        open={renaming !== null}
        title="Rename character"
        label="Name"
        initial={renaming?.name ?? ""}
        onClose={() => setRenaming(null)}
        onSubmit={async (value) => {
          await charactersApi.update(renaming!.id, { name: value });
          toast.success("Character renamed");
          characters.reload();
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete character?"
        confirmLabel="Delete"
        message={<p><strong>{deleting?.name}</strong> can only be deleted when no figures use it.</p>}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          await charactersApi.remove(deleting!.id);
          toast.success("Character deleted");
          characters.reload();
        }}
      />
    </>
  );
}
