import { useState, type ChangeEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { accessoriesApi } from "../api/accessories";
import { PHOTO_TYPES, figuresApi, photoProblem, photosApi } from "../api/figures";
import { financesApi } from "../api/finances";
import { errorText } from "../api/http";
import { isOpPending, isPending } from "../api/source";
import { FigureArt } from "../components/figures";
import { AccessoryModal, ExpenseModal, SavingsModal } from "../components/forms";
import { AsyncView, ConfirmDialog, EmptyState, EnumBadge, NotBuiltState, PageHeader, Panel, Progress } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { useToast } from "../hooks/useToast";
import {
  ACCESSORY_STATUS,
  ACCESSORY_TYPE,
  ACQUISITION_STATUS,
  COMMERCIAL_STATUS,
  EXPENSE_KIND,
  OWNED_STATES,
  PRIORITY,
  labelOf,
} from "../lib/enums";
import { cop, dateLabel, releaseLabel } from "../lib/format";
import type { Accessory, FigureDetail } from "../types/domain";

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
  | { kind: "accessory"; accessory: Accessory | null }
  | { kind: "deleteAccessory"; accessory: Accessory }
  | { kind: "expense" }
  | { kind: "savings" };

function Detail({ figure, reload }: { figure: FigureDetail; reload: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>({ kind: "none" });
  const [selectedPhoto, setSelectedPhoto] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const close = () => setDialog({ kind: "none" });

  const owned = OWNED_STATES.includes(figure.acquisition_status);
  // Modules set to Live whose endpoints don't exist yet answer empty; hide their buttons
  const uploadPending = isOpPending("photos", "upload");
  const setPrimaryPending = isOpPending("photos", "setPrimary");
  const removePhotoPending = isOpPending("photos", "remove");
  const accessoriesPending = isPending("accessories");
  const financesPending = isPending("finances");
  const photo = figure.photos.find((p) => p.id === selectedPhoto) ?? figure.photos[0] ?? null;

  const costByKind = EXPENSE_KIND.map((k) => ({
    ...k,
    total: figure.expenses.filter((e) => e.kind === k.value).reduce((s, e) => s + e.amount, 0),
  })).filter((k) => k.total > 0);
  const remaining = figure.estimated_price !== null ? Math.max(0, figure.estimated_price - figure.total_saved) : null;

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;

    // Bad files are reported right away and skipped; the good ones still go up
    const problems = files.map(photoProblem).filter((p): p is string => p !== null);
    const valid = files.filter((f) => photoProblem(f) === null);
    for (const problem of problems) toast.error(problem);
    if (!valid.length) return;

    // One request per file, in order, so the first one becomes the catalog photo.
    // A failure doesn't stop the rest, and the page reloads with whatever made it.
    setUploading(true);
    let added = 0;
    for (const file of valid) {
      try {
        await photosApi.upload(figure.id, file);
        added++;
      } catch (err) {
        toast.error(valid.length > 1 ? `${file.name}: ${errorText(err)}` : errorText(err));
      }
    }
    setUploading(false);
    if (added) {
      toast.success(added === 1 ? "Photo added" : `${added} photos added`);
      reload();
    }
  }

  async function photoAction(action: "primary" | "delete") {
    if (!photo) return;
    try {
      if (action === "primary") {
        await photosApi.setPrimary(photo.id);
        toast.success("This photo now shows in the catalog");
      } else {
        await photosApi.remove(photo.id);
        setSelectedPhoto(null);
        toast.success("Photo deleted");
      }
      reload();
    } catch (err) {
      toast.error(errorText(err));
    }
  }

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
        <div>
          <div className="gallery-main">
            <FigureArt url={photo?.url ?? null} name={figure.name} characterName={figure.character_name} franchiseId={figure.franchise_id} seed={figure.id} />
          </div>
          <div className="thumbs">
            {figure.photos.map((p) => (
              <button
                type="button"
                key={p.id}
                className="thumb"
                aria-pressed={p.id === photo?.id}
                aria-label={p.is_primary ? "Catalog photo" : "Photo"}
                onClick={() => setSelectedPhoto(p.id)}
              >
                <img src={p.url} alt="" />
                {p.is_primary && <span className="thumb-star">MAIN</span>}
              </button>
            ))}
            {uploadPending ? (
              <span className="upload-tile disabled" title="Photo uploads arrive with the figure photos module">Photos soon</span>
            ) : (
              <label className={`upload-tile${uploading ? " busy" : ""}`} title="JPEG, PNG or WEBP · up to 10 MB each">
                <input type="file" accept={PHOTO_TYPES.join(",")} multiple onChange={upload} disabled={uploading} />
                {uploading ? "Uploading…" : "+ Add photo"}
              </label>
            )}
          </div>
          {photo && (!setPrimaryPending || !removePhotoPending) && (
            <div className="row" style={{ marginTop: 12 }}>
              {!photo.is_primary && !setPrimaryPending && (
                <button type="button" className="btn btn-sm" onClick={() => photoAction("primary")}>Use in catalog</button>
              )}
              {!removePhotoPending && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => photoAction("delete")}>Delete photo</button>
              )}
            </div>
          )}
          <p className="field-hint" style={{ marginTop: 10 }}>
            {uploadPending
              ? figure.photos.length === 0 && "Photos arrive with the figure photos module. Until then, this art stands in for your figure."
              : figure.photos.length === 0
                ? "The first photo you add becomes the catalog photo. JPEG, PNG or WEBP, up to 10 MB each."
                : "JPEG, PNG or WEBP, up to 10 MB each."}
          </p>
        </div>

        <div className="stack" style={{ gap: 22 }}>
          <div className="badges">
            <EnumBadge options={ACQUISITION_STATUS} value={figure.acquisition_status} />
            <EnumBadge options={COMMERCIAL_STATUS} value={figure.commercial_status} />
            {figure.purchase_priority && !owned && (
              <EnumBadge options={PRIORITY} value={figure.purchase_priority} />
            )}
          </div>

          <dl className="facts">
            <Fact label="Character" value={<Link to={`/figures?character_id=${figure.character_id}`}>{figure.character_name}</Link>} />
            <Fact label="Franchise" value={<Link to={`/figures?franchise_id=${figure.franchise_id}`}>{figure.franchise_name}</Link>} />
            <Fact label="Product line" value={figure.product_line_name ?? "—"} />
            <Fact label="Story arc" value={figure.arc_name ?? "—"} />
            <Fact label="Release" value={releaseLabel(figure.release_year, figure.release_month)} />
            <Fact label="Announced" value={dateLabel(figure.announcement_date)} />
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
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Accessory</th><th>Type</th><th>Status</th><th className="right">Price</th><th>Bought</th><th /></tr>
              </thead>
              <tbody>
                {figure.accessories.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.name}</strong>
                      {a.store_url && <> · <a href={a.store_url} target="_blank" rel="noreferrer">Store</a></>}
                    </td>
                    <td>{labelOf(ACCESSORY_TYPE, a.type)}</td>
                    <td><EnumBadge options={ACCESSORY_STATUS} value={a.status} /></td>
                    <td className="right price">{a.price === null ? <span className="dim">Included</span> : cop(a.price)}</td>
                    <td className="num">{dateLabel(a.purchase_date)}</td>
                    <td className="actions">
                      <div className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
                        <button type="button" className="btn-icon" aria-label={`Edit ${a.name}`} onClick={() => setDialog({ kind: "accessory", accessory: a })}>✎</button>
                        <button type="button" className="btn-icon danger" aria-label={`Delete ${a.name}`} onClick={() => setDialog({ kind: "deleteAccessory", accessory: a })}>×</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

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
        message={<p>Payments linked to <strong>{dialog.kind === "deleteAccessory" ? dialog.accessory.name : ""}</strong> stay in your history.</p>}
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
        onSaved={reload}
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
