import type { CSSProperties } from "react";
import { Link } from "react-router";
import { accessoryPhotosApi } from "../api/accessories";
import { isOpPending } from "../api/source";
import { useAsync } from "../hooks/useAsync";
import { ACCESSORY_STATUS, ACCESSORY_TYPE, labelOf, type AccessoryType } from "../lib/enums";
import { cop, dateLabel } from "../lib/format";
import type { AccessorySummary } from "../types/domain";
import { PhotoManager } from "./gallery";
import { EnumBadge, ErrorState, Loading, Modal } from "./ui";

/** One kanji per accessory type, drawn on the placeholder art. */
const TYPE_KANJI: Record<AccessoryType, string> = {
  "Figura adicional": "人",
  Rostro: "顔",
  Manos: "手",
  Armas: "刀",
  Efectos: "効",
  Vestimenta: "服",
  Base: "台",
  Escenario: "景",
  Piezas: "部",
  Otros: "他",
};

const TYPE_HUE: Record<AccessoryType, number> = {
  "Figura adicional": 265,
  Rostro: 195,
  Manos: 205,
  Armas: 350,
  Efectos: 40,
  Vestimenta: 285,
  Base: 230,
  Escenario: 150,
  Piezas: 220,
  Otros: 240,
};

/** Square art for an accessory: its cover photo, shown whole, or a screentone panel with the type's kanji. */
export function AccessoryArt({ url, name, type }: { url: string | null; name: string; type: AccessoryType }) {
  return (
    <div className="figure-art accessory-art" style={{ "--hue": TYPE_HUE[type] } as CSSProperties}>
      {url ? (
        <img src={url} alt={name} loading="lazy" />
      ) : (
        <>
          <span className="figure-art-initials accessory-kanji" aria-hidden="true">{TYPE_KANJI[type]}</span>
          <span className="figure-art-tag">No photo yet<span aria-hidden="true">写真なし</span></span>
        </>
      )}
    </div>
  );
}

/** Card in an accessory grid. The whole card opens the accessory viewer. */
export function AccessoryCard({
  accessory: a,
  figureName,
  onOpen,
}: {
  accessory: AccessorySummary;
  /** Shown on the Accessories page, where cards of many figures mix. */
  figureName?: string;
  onOpen: () => void;
}) {
  return (
    <button type="button" className="figure-card acc-card" onClick={onOpen} aria-label={`Open ${a.name}`}>
      <div className="figure-card-media">
        <AccessoryArt url={a.primary_photo_url ?? null} name={a.name} type={a.type} />
        <span className="figure-card-flag">
          <EnumBadge options={ACCESSORY_STATUS} value={a.status} />
        </span>
        {(a.photo_count ?? 0) > 1 && <span className="acc-card-count">{a.photo_count} photos</span>}
      </div>
      <div className="figure-card-body">
        <span className="figure-line">{labelOf(ACCESSORY_TYPE, a.type)}</span>
        <span className="figure-name">{a.name}</span>
        {figureName && <span className="figure-meta">For {figureName}</span>}
        <div className="figure-foot">
          <span className="price">{a.price === null ? <span className="dim">Included</span> : cop(a.price)}</span>
          {a.purchase_date && <span className="dim">{dateLabel(a.purchase_date)}</span>}
        </div>
      </div>
    </button>
  );
}

/** Delete confirmation text. Deleting an accessory also deletes its photos, so say how many. */
export function DeleteAccessoryMessage({ accessory }: { accessory: AccessorySummary | null }) {
  if (!accessory) return null;
  const photos = accessory.photo_count ?? 0;
  return (
    <p>
      <strong>{accessory.name}</strong> will be removed
      {photos > 0 && <>, together with its {photos === 1 ? "photo" : `${photos} photos`}</>}. Payments linked to it stay in your
      history.
    </p>
  );
}

/**
 * Accessory detail in a modal: photo gallery (upload, cover, delete, zoom) plus its facts.
 * Edit and delete are handed back to the page, which owns those dialogs.
 */
export function AccessoryViewer(props: {
  accessory: (AccessorySummary & { figure_name?: string }) | null;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  /** Photos changed: reload the cards so the cover and count update. */
  onChanged: () => void;
}) {
  const a = props.accessory;
  return (
    <Modal open={a !== null} onClose={props.onClose} title={a?.name ?? "Accessory"} jp="パーツ" wide>
      {a && <ViewerBody {...props} accessory={a} />}
    </Modal>
  );
}

function ViewerBody({
  accessory: a,
  onEdit,
  onDelete,
  onChanged,
}: {
  accessory: AccessorySummary & { figure_name?: string };
  onEdit: () => void;
  onDelete: () => void;
  onChanged: () => void;
}) {
  const photos = useAsync(() => accessoryPhotosApi.list(a.id), [a.id]);
  const uploadPending = isOpPending("accessoryPhotos", "upload");
  const setPrimaryPending = isOpPending("accessoryPhotos", "setPrimary");
  const removePending = isOpPending("accessoryPhotos", "remove");

  function changed() {
    photos.reload();
    onChanged();
  }

  return (
    <div className="acc-viewer">
      <div>
        {photos.error ? (
          <ErrorState error={photos.error} onRetry={photos.reload} />
        ) : photos.data === undefined ? (
          <Loading label="Loading photos" />
        ) : (
          <PhotoManager
            photos={photos.data}
            alt={a.name}
            square
            placeholder={<AccessoryArt url={null} name={a.name} type={a.type} />}
            upload={uploadPending ? null : (file) => accessoryPhotosApi.upload(a.id, file)}
            setPrimary={setPrimaryPending ? null : (id) => accessoryPhotosApi.setPrimary(id)}
            remove={removePending ? null : (id) => accessoryPhotosApi.remove(id)}
            onChanged={changed}
            primaryLabel="Use as cover"
            primaryDone="This photo is now the accessory's cover"
            pendingNote="Accessory photos arrive with the accessory photos module."
            emptyNote="The first photo you add becomes the cover."
          />
        )}
      </div>

      <div className="stack" style={{ gap: 18 }}>
        <div className="badges">
          <EnumBadge options={ACCESSORY_TYPE} value={a.type} />
          <EnumBadge options={ACCESSORY_STATUS} value={a.status} />
        </div>
        <dl className="facts acc-facts">
          {a.figure_name && (
            <div className="fact">
              <dt>For figure</dt>
              <dd><Link to={`/figures/${a.figure_id}`}>{a.figure_name}</Link></dd>
            </div>
          )}
          <div className="fact">
            <dt>Price</dt>
            <dd>{a.price === null ? <span className="dim">Included with the figure</span> : <span className="price">{cop(a.price)}</span>}</dd>
          </div>
          <div className="fact">
            <dt>Bought</dt>
            <dd>{dateLabel(a.purchase_date)}</dd>
          </div>
          <div className="fact">
            <dt>Store</dt>
            <dd>{a.store_url ? <a href={a.store_url} target="_blank" rel="noreferrer">Open store page ↗</a> : "—"}</dd>
          </div>
        </dl>
        <div className="row">
          <button type="button" className="btn btn-sm btn-primary" onClick={onEdit}>Edit</button>
          <button type="button" className="btn btn-sm btn-danger" onClick={onDelete}>Delete</button>
        </div>
      </div>
    </div>
  );
}
