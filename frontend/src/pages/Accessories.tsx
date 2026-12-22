import { useState } from "react";
import { accessoriesApi } from "../api/accessories";
import { figuresApi } from "../api/figures";
import { isPending } from "../api/source";
import { AccessoryCard, AccessoryViewer, DeleteAccessoryMessage } from "../components/accessories";
import { AccessoryModal } from "../components/forms";
import { AsyncView, ConfirmDialog, EmptyState, EnumSelect, Field, NotBuiltState, PageHeader, Panel, Stat } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../hooks/useToast";
import { ACCESSORY_STATUS, ACCESSORY_TYPE, type AccessoryStatus, type AccessoryType } from "../lib/enums";
import { cop } from "../lib/format";
import type { Accessory, AccessoryRow, ID } from "../types/domain";

type Dialog =
  | { kind: "none" }
  | { kind: "view"; accessory: AccessoryRow }
  | { kind: "edit"; accessory: AccessoryRow | null }
  | { kind: "delete"; accessory: AccessoryRow };

export function Accessories() {
  const toast = useToast();
  const [figureId, setFigureId] = useState<ID | "">("");
  const [type, setType] = useState<AccessoryType | "">("");
  const [status, setStatus] = useState<AccessoryStatus | "">("");
  const [dialog, setDialog] = useState<Dialog>({ kind: "none" });
  const close = () => setDialog({ kind: "none" });
  const state = useAsync(
    () => accessoriesApi.list({ figure_id: figureId || undefined, type: type || undefined, status: status || undefined }),
    [figureId, type, status],
  );
  const figures = useAsync(() => figuresApi.list({ sort: "name" }), []);
  const filtered = Boolean(figureId || type || status);

  /** After creating or editing, open the accessory so photos can be added right away. */
  function saved(row: Accessory, before: AccessoryRow | null) {
    state.reload();
    setDialog({
      kind: "view",
      accessory: {
        primary_photo_url: before?.primary_photo_url ?? null,
        photo_count: before?.photo_count ?? 0,
        figure_name: before?.figure_name ?? figures.data?.find((f) => f.id === row.figure_id)?.name ?? `Figure #${row.figure_id}`,
        ...row,
      },
    });
  }

  if (isPending("accessories")) {
    return (
      <>
        <PageHeader
          kicker="パーツ"
          title="Accessories"
          subtitle="Effect parts, extra hands, stands and clothing, across all your figures."
        />
        <NotBuiltState module="Accessories">
          The figure_accessories table is ready; once its endpoints exist, every accessory of every figure shows here with its
          photos, totals by status and value.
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
        actions={<button type="button" className="btn btn-primary" onClick={() => setDialog({ kind: "edit", accessory: null })}>Add accessory</button>}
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
                    <Field label="Figure" htmlFor="acc-f-figure">
                      <select
                        id="acc-f-figure"
                        className="select"
                        value={figureId}
                        onChange={(e) => setFigureId(e.target.value ? Number(e.target.value) : "")}
                      >
                        <option value="">{figures.loading && !figures.data ? "Loading figures…" : "All figures"}</option>
                        {figures.data?.map((f) => (
                          <option key={f.id} value={f.id}>{f.name}</option>
                        ))}
                      </select>
                    </Field>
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
                    {filtered ? "No accessory matches these filters." : "No accessories yet. Add one here or from a figure's page."}
                  </EmptyState>
                ) : (
                  <div className="card-grid acc-grid">
                    {rows.map((a) => (
                      <AccessoryCard
                        key={a.id}
                        accessory={a}
                        figureName={figureId ? undefined : a.figure_name}
                        onOpen={() => setDialog({ kind: "view", accessory: a })}
                      />
                    ))}
                  </div>
                )}
              </Panel>
            </>
          );
        }}
      </AsyncView>

      <AccessoryViewer
        accessory={dialog.kind === "view" ? dialog.accessory : null}
        onClose={close}
        onEdit={() => dialog.kind === "view" && setDialog({ kind: "edit", accessory: dialog.accessory })}
        onDelete={() => dialog.kind === "view" && setDialog({ kind: "delete", accessory: dialog.accessory })}
        onChanged={state.reload}
      />
      <AccessoryModal
        open={dialog.kind === "edit"}
        accessory={dialog.kind === "edit" ? dialog.accessory : null}
        figureId={figureId || undefined}
        onClose={close}
        onSaved={(row) => saved(row, dialog.kind === "edit" ? dialog.accessory : null)}
      />
      <ConfirmDialog
        open={dialog.kind === "delete"}
        title="Delete accessory?"
        confirmLabel="Delete"
        message={<DeleteAccessoryMessage accessory={dialog.kind === "delete" ? dialog.accessory : null} />}
        onClose={close}
        onConfirm={async () => {
          if (dialog.kind !== "delete") return;
          await accessoriesApi.remove(dialog.accessory.id);
          toast.success("Accessory deleted");
          state.reload();
        }}
      />
    </>
  );
}
