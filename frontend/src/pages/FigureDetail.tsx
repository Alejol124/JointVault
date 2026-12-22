import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { accessoriesApi } from "../api/accessories";
import { figuresApi, photosApi } from "../api/figures";
import { financesApi } from "../api/finances";
import { errorText } from "../api/http";
import { isOpPending, isPending } from "../api/source";
import { AccessoryCard, AccessoryViewer, DeleteAccessoryMessage } from "../components/accessories";
import { FigureArt, artName } from "../components/figures";
import { PhotoManager } from "../components/gallery";
import { AccessoryModal, ExpenseModal, SavingsModal } from "../components/forms";
import { AsyncView, ConfirmDialog, EmptyState, EnumBadge, NotBuiltState, PageHeader, Panel, Progress } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../hooks/useToast";
import {
  ACQUISITION_STATUS,
  COMMERCIAL_STATUS,
  EXPENSE_KIND,
  ITEM_TYPE,
  OWNED_STATES,
  PRIORITY,
  labelOf,
} from "../lib/enums";
import { cop, dateLabel, releaseLabel } from "../lib/format";
import type { Accessory, AccessorySummary, FigureDetail } from "../types/domain";

export function FigureDetailPage() {
  const { id } = useParams();
  const figureId = Number(id);
  const state = useAsync(() => figuresApi.get(figureId), [figureId]);

  return (
    <AsyncView state={state} label="Loading figure">
      {(figure) => <Detail figure={figure} reload={state.reload} />}
    </AsyncView>
  );
}

type Dialog =
  | { kind: "none" }
  | { kind: "delete" }
  | { kind: "viewAccessory"; accessory: AccessorySummary }
  | { kind: "accessory"; accessory: AccessorySummary | null }
  | { kind: "deleteAccessory"; accessory: AccessorySummary }
  | { kind: "expense" }
  | { kind: "savings" };

function Detail({ figure, reload }: { figure: FigureDetail; reload: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>({ kind: "none" });
  const close = () => setDialog({ kind: "none" });

  const owned = OWNED_STATES.includes(figure.acquisition_status);
  // Modules set to Live whose endpoints don't exist yet answer empty; hide their buttons
  const uploadPending = isOpPending("photos", "upload");
  const setPrimaryPending = isOpPending("photos", "setPrimary");
  const removePhotoPending = isOpPending("photos", "remove");
  const accessoriesPending = isPending("accessories");
  const financesPending = isPending("finances");

  /** After creating or editing an accessory, show it in the viewer so photos can be added right away. */
  function accessorySaved(saved: Accessory, before: AccessorySummary | null) {
    reload();
    setDialog({
      kind: "viewAccessory",
      accessory: { primary_photo_url: before?.primary_photo_url ?? null, photo_count: before?.photo_count ?? 0, ...saved },
    });
  }

  const costByKind = EXPENSE_KIND.map((k) => ({
    ...k,
    total: figure.expenses.filter((e) => e.kind === k.value).reduce((s, e) => s + e.amount, 0),
  })).filter((k) => k.total > 0);
  const remaining = figure.estimated_price !== null ? Math.max(0, figure.estimated_price - figure.total_saved) : null;

  async function toggleArchive() {
    try {
      await figuresApi.setArchived(figure.id, !figure.is_archived);
      toast.success(figure.is_archived ? "Figure restored to the catalog" : "Figure archived");
      reload();
    } catch (err) {
      toast.error(errorText(err));
    }
  }

  async function removeExpense(expenseId: number) {
    try {
      await financesApi.removeExpense(expenseId);
      toast.success("Payment removed");
      reload();
    } catch (err) {
      toast.error(errorText(err));
    }
  }

  return (
    <>
      <PageHeader
        kicker="フィギュア"
        eyebrow={figure.product_line_name ?? undefined}
        title={figure.name}
        back={{ to: "/figures", label: "Catalog" }}
        actions={
          <>
            <Link to={`/figures/${figure.id}/edit`} className="btn btn-primary">Edit</Link>
            <button type="button" className="btn" onClick={toggleArchive}>{figure.is_archived ? "Restore" : "Archive"}</button>
            <button type="button" className="btn btn-danger" onClick={() => setDialog({ kind: "delete" })}>Delete</button>
          </>
        }
      />

      {figure.is_archived && (
        <div className="notice warn">
          <strong>Archived.</strong> This figure is hidden from the catalog and stats, but its photos and money history are kept.
        </div>
      )}

      <div className="detail">
        <PhotoManager
          photos={figure.photos}
          alt={figure.name}
          placeholder={<FigureArt url={null} name={figure.name} characterName={artName(figure)} franchiseId={figure.franchise_id} seed={figure.id} />}
          upload={uploadPending ? null : (file) => photosApi.upload(figure.id, file)}
          setPrimary={setPrimaryPending ? null : (photoId) => photosApi.setPrimary(photoId)}
          remove={removePhotoPending ? null : (photoId) => photosApi.remove(photoId)}
          onChanged={reload}
          primaryLabel="Use in catalog"
          primaryDone="This photo now shows in the catalog"
          pendingNote="Photos arrive with the figure photos module. Until then, this art stands in for your figure."
          emptyNote="The first photo you add becomes the catalog photo."
        />

        <div className="stack" style={{ gap: 22 }}>
          <div className="badges">
            {figure.item_type === "Set de accesorios" && <EnumBadge options={ITEM_TYPE} value={figure.item_type} />}
            <EnumBadge options={ACQUISITION_STATUS} value={figure.acquisition_status} />
            <EnumBadge options={COMMERCIAL_STATUS} value={figure.commercial_status} />
            {figure.purchase_priority && !owned && (
              <EnumBadge options={PRIORITY} value={figure.purchase_priority} />
            )}
          </div>

          <dl className="facts">
            <Fact
              label={figure.characters.length > 1 ? "Characters" : "Character"}
              value={
                <span className="char-links">
                  {figure.characters.map((c) => (
                    <Link key={c.id} to={`/figures?character_id=${c.id}`}>{c.name}</Link>
                  ))}
                </span>
              }
            />
            <Fact label="Franchise" value={<Link to={`/figures?franchise_id=${figure.franchise_id}`}>{figure.franchise_name}</Link>} />
            <Fact label="Product line" value={figure.product_line_name ?? "—"} />
            <Fact label="Story arc" value={figure.arc_name ?? "—"} />
            <Fact label="Release" value={releaseLabel(figure.release_year, figure.release_month)} />
            <Fact label="Announced" value={dateLabel(figure.announcement_date)} />
            {owned && <Fact label="Acquired" value={dateLabel(figure.acquisition_date)} />}
            <Fact label="Estimated price" value={<span className="price">{cop(figure.estimated_price)}</span>} />
            <Fact label="Buying order" value={figure.purchase_order ? `#${figure.purchase_order}` : "—"} />
          </dl>

          {figure.description && <p className="prose">{figure.description}</p>}
          {figure.personal_notes && (
            <div className="note-card">
              <span className="label">MEMO · </span>
              <span className="prose">{figure.personal_notes}</span>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-2">
        <Panel
          title="Money spent"
          jp="支出"
          tools={financesPending ? undefined : <button type="button" className="btn btn-sm btn-primary" onClick={() => setDialog({ kind: "expense" })}>Log payment</button>}
        >
          {financesPending ? (
            <NotBuiltState module="Finances" compact>Payments, shipping and fees for this figure will show here.</NotBuiltState>
          ) : figure.expenses.length === 0 ? (
            <EmptyState face="$">No payments yet. Log the price, shipping and fees separately to see the real cost.</EmptyState>
          ) : (
            <div className="stack">
              <div className="list">
                {costByKind.map((k) => (
                  <div key={k.value} className="row-between list-item">
                    <span>{k.label}</span>
                    <span className="price">{cop(k.total)}</span>
                  </div>
                ))}
              </div>
              <div className="cost-total">
                <span className="form-section-title">Real cost</span>
                <span className="price">{cop(figure.total_spent)}</span>
              </div>
              <details>
                <summary>All payments ({figure.expenses.length})</summary>
                <div className="table-wrap" style={{ marginTop: 8 }}>
                  <table className="table">
                    <tbody>
                      {figure.expenses.map((e) => (
                        <tr key={e.id}>
                          <td className="num">{dateLabel(e.date)}</td>
                          <td>{labelOf(EXPENSE_KIND, e.kind)}{e.note && <span className="dim"> · {e.note}</span>}</td>
                          <td className="right price">{cop(e.amount)}</td>
                          <td className="actions">
                            <button type="button" className="btn-icon danger" aria-label="Remove payment" onClick={() => removeExpense(e.id)}>×</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>
          )}
        </Panel>

        {financesPending ? (
          <Panel title="Savings jar" jp="貯金" tone="cyan">
            <NotBuiltState module="Finances" compact>
              {owned ? "Savings history for this figure will show here." : "Track what you set aside to buy this figure."}
            </NotBuiltState>
          </Panel>
        ) : !owned || figure.total_saved > 0 ? (
          <Panel
            title="Savings jar"
            jp="貯金"
            tone="cyan"
            tools={<button type="button" className="btn btn-sm btn-cyan" onClick={() => setDialog({ kind: "savings" })}>Add or withdraw</button>}
          >
            <div className="stack">
              <div className="row-between">
                <span className="stat-value">{cop(figure.total_saved)}</span>
                <span className="dim">{figure.estimated_price !== null ? `of ${cop(figure.estimated_price)}` : "No target price yet"}</span>
              </div>
              {figure.estimated_price !== null && (
                <>
                  <Progress value={figure.total_saved} max={figure.estimated_price} label="Savings progress" />
                  <span className="dim">{remaining === 0 ? "You saved enough to buy it." : `${cop(remaining)} to go.`}</span>
                </>
              )}
              {figure.savings.length > 0 && (
                <div className="list">
                  {figure.savings.map((s) => (
                    <div className="row-between list-item" key={s.id}>
                      <span className="num dim">{dateLabel(s.date)}{s.note && ` · ${s.note}`}</span>
                      <span className="price" style={{ color: s.amount < 0 ? "var(--red)" : undefined }}>
                        {s.amount > 0 ? "+" : ""}{cop(s.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Panel>
        ) : (
          <Panel title="Savings jar" jp="貯金" tone="cyan">
            <EmptyState face="✓">This figure is already yours, so there's nothing to save for.</EmptyState>
          </Panel>
        )}
      </div>

      <Panel
        title="Accessories"
        jp="パーツ"
        tone="red"
        tools={accessoriesPending ? undefined : <button type="button" className="btn btn-sm btn-primary" onClick={() => setDialog({ kind: "accessory", accessory: null })}>Add accessory</button>}
      >
        {accessoriesPending ? (
          <NotBuiltState module="Accessories" compact>Effect parts, extra hands and stands for this figure will show here.</NotBuiltState>
        ) : figure.accessories.length === 0 ? (
          <EmptyState>No accessories yet. Add effect parts, extra hands, stands or clothing for this figure.</EmptyState>
        ) : (
          <div className="card-grid acc-grid">
            {figure.accessories.map((a) => (
              <AccessoryCard key={a.id} accessory={a} onOpen={() => setDialog({ kind: "viewAccessory", accessory: a })} />
            ))}
          </div>
        )}
      </Panel>

      <AccessoryViewer
        accessory={dialog.kind === "viewAccessory" ? dialog.accessory : null}
        onClose={close}
        onEdit={() => dialog.kind === "viewAccessory" && setDialog({ kind: "accessory", accessory: dialog.accessory })}
        onDelete={() => dialog.kind === "viewAccessory" && setDialog({ kind: "deleteAccessory", accessory: dialog.accessory })}
        onChanged={reload}
      />

      <ConfirmDialog
        open={dialog.kind === "delete"}
        title="Delete figure?"
        confirmLabel="Delete forever"
        message={
          <p>
            <strong>{figure.name}</strong> will be removed for good. Figures with photos, accessories or payments can't be
            deleted; archive them instead to keep their history.
          </p>
        }
        onClose={close}
        onConfirm={async () => {
          await figuresApi.remove(figure.id);
          toast.success("Figure deleted");
          navigate("/figures");
        }}
      />
      <ConfirmDialog
        open={dialog.kind === "deleteAccessory"}
        title="Delete accessory?"
        confirmLabel="Delete"
        message={<DeleteAccessoryMessage accessory={dialog.kind === "deleteAccessory" ? dialog.accessory : null} />}
        onClose={close}
        onConfirm={async () => {
          if (dialog.kind !== "deleteAccessory") return;
          await accessoriesApi.remove(dialog.accessory.id);
          toast.success("Accessory deleted");
          reload();
        }}
      />
      <AccessoryModal
        open={dialog.kind === "accessory"}
        accessory={dialog.kind === "accessory" ? dialog.accessory : null}
        figureId={figure.id}
        onClose={close}
        onSaved={(saved) => accessorySaved(saved, dialog.kind === "accessory" ? dialog.accessory : null)}
      />
      <ExpenseModal open={dialog.kind === "expense"} figureId={figure.id} onClose={close} onSaved={reload} />
      <SavingsModal
        open={dialog.kind === "savings"}
        figureId={figure.id}
        figureName={figure.name}
        balance={figure.total_saved}
        onClose={close}
        onSaved={reload}
      />
    </>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
