import { useState } from "react";
import { Link } from "react-router";
import { accessoriesApi } from "../api/accessories";
import { isPending } from "../api/source";
import { AccessoryModal } from "../components/forms";
import { AsyncView, ConfirmDialog, EmptyState, EnumBadge, EnumSelect, Field, NotBuiltState, PageHeader, Panel, Stat } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../hooks/useToast";
import { ACCESSORY_STATUS, ACCESSORY_TYPE, labelOf, type AccessoryStatus, type AccessoryType } from "../lib/enums";
import { cop, dateLabel } from "../lib/format";
import type { AccessoryRow } from "../types/domain";

export function Accessories() {
  const toast = useToast();
  const [type, setType] = useState<AccessoryType | "">("");
  const [status, setStatus] = useState<AccessoryStatus | "">("");
  const [editing, setEditing] = useState<AccessoryRow | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<AccessoryRow | null>(null);
  const state = useAsync(() => accessoriesApi.list({ type: type || undefined, status: status || undefined }), [type, status]);

  if (isPending("accessories")) {
    return (
      <>
        <PageHeader
          kicker="パーツ"
          title="Accessories"
          subtitle="Effect parts, extra hands, stands and clothing, across all your figures."
        />
        <NotBuiltState module="Accessories">
          The figure_accessories table is ready; once its endpoints exist, every accessory of every figure is listed here, with
          totals by status and value.
        </NotBuiltState>
      </>
    );
  }

  return (
    <>
      <PageHeader
        kicker="パーツ"
        title="Accessories"
        subtitle="Effect parts, extra hands, stands and clothing, across all your figures."
        actions={<button type="button" className="btn btn-primary" onClick={() => setEditing(null)}>Add accessory</button>}
      />

      <AsyncView state={state} label="Loading accessories">
        {(rows) => {
          const owned = rows.filter((r) => ["Recibido", "En uso", "Almacenado"].includes(r.status));
          const wanted = rows.filter((r) => r.status === "Deseado");
          const value = rows.reduce((s, r) => s + (r.price ?? 0), 0);
          return (
            <>
              <div className="stats">
                <Stat label="Accessories" value={rows.length} tone="yellow" />
                <Stat label="In hand" value={owned.length} tone="green" note="Received, on display or stored" />
                <Stat label="Wanted" value={wanted.length} tone="violet" />
                <Stat label="Total value" value={cop(value)} tone="cyan" note="Sum of listed prices" />
              </div>

              <Panel
                title="All accessories"
                jp="一覧"
                tools={
                  <div className="row" style={{ alignItems: "flex-end" }}>
                    <Field label="Type" htmlFor="acc-f-type">
                      <EnumSelect id="acc-f-type" options={ACCESSORY_TYPE} value={type} placeholder="All types" onChange={setType} />
                    </Field>
                    <Field label="Status" htmlFor="acc-f-status">
                      <EnumSelect id="acc-f-status" options={ACCESSORY_STATUS} value={status} placeholder="All statuses" onChange={setStatus} />
                    </Field>
                  </div>
                }
              >
                {rows.length === 0 ? (
                  <EmptyState face="手">
                    {type || status ? "No accessory matches these filters." : "No accessories yet. Add one here or from a figure's page."}
                  </EmptyState>
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Accessory</th>
                          <th>For figure</th>
                          <th>Type</th>
                          <th>Status</th>
                          <th className="right">Price</th>
                          <th>Bought</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((a) => (
                          <tr key={a.id}>
                            <td>
                              <strong>{a.name}</strong>
                              {a.store_url && <> · <a href={a.store_url} target="_blank" rel="noreferrer">Store</a></>}
                            </td>
                            <td><Link to={`/figures/${a.figure_id}`}>{a.figure_name}</Link></td>
                            <td>{labelOf(ACCESSORY_TYPE, a.type)}</td>
                            <td><EnumBadge options={ACCESSORY_STATUS} value={a.status} /></td>
                            <td className="right price">{a.price === null ? <span className="dim">Included</span> : cop(a.price)}</td>
                            <td className="num">{dateLabel(a.purchase_date)}</td>
                            <td className="actions">
                              <div className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
                                <button type="button" className="btn-icon" aria-label={`Edit ${a.name}`} onClick={() => setEditing(a)}>✎</button>
                                <button type="button" className="btn-icon danger" aria-label={`Delete ${a.name}`} onClick={() => setDeleting(a)}>×</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            </>
          );
        }}
      </AsyncView>

      <AccessoryModal open={editing !== undefined} accessory={editing ?? null} onClose={() => setEditing(undefined)} onSaved={state.reload} />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete accessory?"
        confirmLabel="Delete"
        message={<p><strong>{deleting?.name}</strong> will be removed. Payments linked to it stay in your history.</p>}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await accessoriesApi.remove(deleting.id);
          toast.success("Accessory deleted");
          state.reload();
        }}
      />
    </>
  );
}
