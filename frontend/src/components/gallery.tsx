import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { PHOTO_TYPES, photoProblem } from "../api/figures";
import { errorText } from "../api/http";
import { useToast } from "../hooks/useToast";
import type { ID } from "../types/domain";

const MIN_ZOOM = 1;
const MAX_ZOOM = 8;

/** What the gallery needs from a photo row (figure_photos and accessories_photos both fit). */
export type GalleryPhoto = { id: ID; url: string; is_primary: boolean };

type Props = {
  photos: GalleryPhoto[];
  index: number;
  onIndex: (index: number) => void;
  alt: string;
};

/**
 * Main photo of a detail view. The photo is shown whole (never cropped or blown up),
 * with side arrows to move between photos and a click to open the zoomable viewer.
 */
export function PhotoStage({ photos, index, onIndex, alt, square }: Props & { square?: boolean }) {
  const [zoomOpen, setZoomOpen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const photo = photos[index];
  const many = photos.length > 1;
  const step = (delta: number) => onIndex((index + delta + photos.length) % photos.length);

  // ← / → change photo, unless the user is typing or a dialog this stage isn't in is on top
  useEffect(() => {
    if (!many) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      const dialogs = document.querySelectorAll("dialog[open]");
      const top = dialogs[dialogs.length - 1];
      if (top && !top.contains(stageRef.current)) return;
      e.preventDefault();
      onIndex((index + (e.key === "ArrowLeft" ? -1 : 1) + photos.length) % photos.length);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [many, index, photos.length, onIndex]);

  if (!photo) return null;

  return (
    <div ref={stageRef} className={`photo-stage${square ? " square" : ""}`}>
      <button type="button" className="photo-stage-view" onClick={() => setZoomOpen(true)} aria-label="Open photo viewer to zoom">
        <img src={photo.url} alt={alt} />
      </button>

      {many && (
        <>
          <button type="button" className="photo-nav prev" aria-label="Previous photo" onClick={() => step(-1)}>
            <Chevron dir="left" />
          </button>
          <button type="button" className="photo-nav next" aria-label="Next photo" onClick={() => step(1)}>
            <Chevron dir="right" />
          </button>
        </>
      )}

      <div className="photo-stage-bar" aria-hidden="true">
        {photo.is_primary && <span className="thumb-star">MAIN</span>}
        {many && <span className="photo-count">{index + 1} / {photos.length}</span>}
      </div>
      <button type="button" className="btn-icon photo-zoom-btn" aria-label="Zoom" title="Zoom" onClick={() => setZoomOpen(true)}>
        <ZoomIcon />
      </button>

      {zoomOpen && <PhotoLightbox photos={photos} index={index} onIndex={onIndex} alt={alt} onClose={() => setZoomOpen(false)} />}
    </div>
  );
}

/**
 * Full photo gallery: main stage, thumbnails, upload tile and photo actions.
 * Pass null for an action whose endpoint doesn't exist yet and its button is hidden.
 */
export function PhotoManager(props: {
  photos: GalleryPhoto[];
  alt: string;
  /** Shown in the frame while there are no photos. */
  placeholder: ReactNode;
  upload: ((file: File) => Promise<unknown>) | null;
  setPrimary: ((photoId: ID) => Promise<unknown>) | null;
  remove: ((photoId: ID) => Promise<unknown>) | null;
  /** Called after any successful change, to reload the data. */
  onChanged: () => void;
  primaryLabel: string;
  primaryDone: string;
  /** Hint when uploads aren't available yet. */
  pendingNote: string;
  /** Hint when uploads work and there are no photos. */
  emptyNote: string;
  square?: boolean;
}) {
  const toast = useToast();
  const [selected, setSelected] = useState<ID | null>(null);
  const [uploading, setUploading] = useState(false);
  const { photos } = props;
  const index = Math.max(0, photos.findIndex((p) => p.id === selected));
  const photo = photos[index] ?? null;

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length || !props.upload) return;

    // Bad files are reported right away and skipped; the good ones still go up
    const problems = files.map(photoProblem).filter((p): p is string => p !== null);
    const valid = files.filter((f) => photoProblem(f) === null);
    for (const problem of problems) toast.error(problem);
    if (!valid.length) return;

    // One request per file, in order, so the first one becomes the primary photo.
    // A failure doesn't stop the rest, and the data reloads with whatever made it.
    setUploading(true);
    let added = 0;
    for (const file of valid) {
      try {
        await props.upload(file);
        added++;
      } catch (err) {
        toast.error(valid.length > 1 ? `${file.name}: ${errorText(err)}` : errorText(err));
      }
    }
    setUploading(false);
    if (added) {
      toast.success(added === 1 ? "Photo added" : `${added} photos added`);
      props.onChanged();
    }
  }

  async function act(action: "primary" | "delete") {
    if (!photo) return;
    try {
      if (action === "primary" && props.setPrimary) {
        await props.setPrimary(photo.id);
        toast.success(props.primaryDone);
      } else if (action === "delete" && props.remove) {
        await props.remove(photo.id);
        setSelected(null);
        toast.success("Photo deleted");
      }
      props.onChanged();
    } catch (err) {
      toast.error(errorText(err));
    }
  }

  return (
    <div>
      <div className="gallery-main">
        {photo ? (
          <PhotoStage photos={photos} index={index} onIndex={(i) => setSelected(photos[i]?.id ?? null)} alt={props.alt} square={props.square} />
        ) : (
          props.placeholder
        )}
      </div>
      <div className="thumbs">
        {photos.map((p) => (
          <button
            type="button"
            key={p.id}
            className="thumb"
            aria-pressed={p.id === photo?.id}
            aria-label={p.is_primary ? "Main photo" : "Photo"}
            onClick={() => setSelected(p.id)}
          >
            <img src={p.url} alt="" />
            {p.is_primary && <span className="thumb-star">MAIN</span>}
          </button>
        ))}
        {!props.upload ? (
          <span className="upload-tile disabled" title={props.pendingNote}>Photos soon</span>
        ) : (
          <label className={`upload-tile${uploading ? " busy" : ""}`} title="JPEG, PNG or WEBP · up to 10 MB each">
            <input type="file" accept={PHOTO_TYPES.join(",")} multiple onChange={upload} disabled={uploading} />
            {uploading ? "Uploading…" : "+ Add photo"}
          </label>
        )}
      </div>
      {photo && (props.setPrimary || props.remove) && (
        <div className="row" style={{ marginTop: 12 }}>
          {!photo.is_primary && props.setPrimary && (
            <button type="button" className="btn btn-sm" onClick={() => act("primary")}>{props.primaryLabel}</button>
          )}
          {props.remove && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => act("delete")}>Delete photo</button>
          )}
        </div>
      )}
      <p className="field-hint" style={{ marginTop: 10 }}>
        {!props.upload
          ? photos.length === 0 && props.pendingNote
          : photos.length === 0
            ? `${props.emptyNote} JPEG, PNG or WEBP, up to 10 MB each.`
            : "JPEG, PNG or WEBP, up to 10 MB each."}
      </p>
    </div>
  );
}

type View = { s: number; x: number; y: number };
const FIT: View = { s: 1, x: 0, y: 0 };

/** Full-screen viewer: wheel / double-click / buttons to zoom, drag to pan, arrows to move. */
function PhotoLightbox({ photos, index, onIndex, alt, onClose }: Props & { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null);
  const [view, setView] = useState<View>(FIT);
  const photo = photos[index];
  const many = photos.length > 1;
  const step = (delta: number) => onIndex((index + delta + photos.length) % photos.length);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // New photo starts fitted
  useEffect(() => setView(FIT), [index]);

  /** Zoom by `factor`, keeping the point under (clientX, clientY) still. Defaults to the center. */
  function zoomAt(factor: number, clientX?: number, clientY?: number) {
    const rect = stageRef.current?.getBoundingClientRect();
    const px = rect && clientX !== undefined ? clientX - (rect.left + rect.width / 2) : 0;
    const py = rect && clientY !== undefined ? clientY - (rect.top + rect.height / 2) : 0;
    setView((v) => {
      const s = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.s * factor));
      if (s === MIN_ZOOM) return FIT;
      const k = s / v.s;
      return { s, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }

  // React's wheel listener is passive, so preventDefault needs a native one
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY);
    }
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, []);

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (view.s === 1 || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, x: view.x, y: view.y, moved: false };
  }
  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    d.moved = true;
    setView((v) => ({ ...v, x: d.x + e.clientX - d.px, y: d.y + e.clientY - d.py }));
  }
  function onPointerUp() {
    drag.current = null;
  }

  function onKeyDown(e: ReactKeyboardEvent) {
    if (e.key === "ArrowLeft" && many) step(-1);
    else if (e.key === "ArrowRight" && many) step(1);
    else if (e.key === "+" || e.key === "=") zoomAt(1.4);
    else if (e.key === "-") zoomAt(1 / 1.4);
    else if (e.key === "0") setView(FIT);
    else return;
    e.preventDefault();
  }

  if (!photo) return null;

  return (
    <dialog
      ref={dialogRef}
      className="lightbox"
      aria-label={`${alt} — photo ${index + 1} of ${photos.length}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={onKeyDown}
    >
      <div
        ref={stageRef}
        className={`lightbox-stage${view.s > 1 ? " zoomed" : ""}${drag.current ? " dragging" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => (view.s > 1 ? setView(FIT) : zoomAt(2.5, e.clientX, e.clientY))}
      >
        <img
          src={photo.url}
          alt={alt}
          draggable={false}
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
        />
      </div>

      {many && (
        <>
          <button type="button" className="photo-nav prev" aria-label="Previous photo" onClick={() => step(-1)}>
            <Chevron dir="left" />
          </button>
          <button type="button" className="photo-nav next" aria-label="Next photo" onClick={() => step(1)}>
            <Chevron dir="right" />
          </button>
        </>
      )}

      <div className="lightbox-bar">
        {many && <span className="photo-count">{index + 1} / {photos.length}</span>}
        <button type="button" className="btn-icon" aria-label="Zoom out" disabled={view.s <= MIN_ZOOM} onClick={() => zoomAt(1 / 1.4)}>−</button>
        <span className="lightbox-level">{Math.round(view.s * 100)}%</span>
        <button type="button" className="btn-icon" aria-label="Zoom in" disabled={view.s >= MAX_ZOOM} onClick={() => zoomAt(1.4)}>+</button>
        <button type="button" className="btn btn-sm btn-ghost" disabled={view.s === 1} onClick={() => setView(FIT)}>Fit</button>
        <button type="button" className="btn-icon" aria-label="Close viewer" onClick={onClose} autoFocus>×</button>
      </div>
      <p className="lightbox-hint" aria-hidden="true">Scroll or double-click to zoom · drag to move · ← → to change photo</p>
    </dialog>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square">
      <path d={dir === "left" ? "M15 4 7 12l8 8" : "M9 4l8 8-8 8"} />
    </svg>
  );
}

function ZoomIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5 21 21M10.5 7.5v6M7.5 10.5h6" strokeLinecap="square" />
    </svg>
  );
}
