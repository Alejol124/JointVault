import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import type { FigureSummary } from "../types/domain";
import { ACQUISITION_STATUS, COMMERCIAL_STATUS, OWNED_STATES } from "../lib/enums";
import { characterNames, cop, dateLabel, initials, releaseLabel } from "../lib/format";
import { EnumBadge } from "./ui";

/** Katakana sound effects printed on placeholder art, picked per figure. */
const SFX = ["ドン", "ゴゴゴ", "バン", "ドドド", "シャキン", "ズドン"];

/**
 * Shows the figure's photo, or a screen-tone placeholder tinted per franchise
 * with the character's initials when there's no photo yet.
 */
export function FigureArt(props: {
  url: string | null;
  name: string;
  characterName: string;
  franchiseId: number;
  seed: number;
  small?: boolean;
}) {
  const hue = (props.franchiseId * 67 + 12) % 360;
  return (
    <div className={`figure-art ${props.small ? "small" : ""}`} style={{ "--hue": hue } as CSSProperties}>
      {props.url ? (
        <img src={props.url} alt={props.name} loading="lazy" />
      ) : (
        <>
          <span className="figure-art-initials" aria-hidden="true">{initials(props.characterName)}</span>
          <span className="figure-art-sfx" aria-hidden="true">{SFX[props.seed % SFX.length]}</span>
          <span className="figure-art-tag">No photo yet<span aria-hidden="true">写真なし</span></span>
        </>
      )}
    </div>
  );
}

/** Text for the placeholder art: a figure shows its character's initials, a pack the pack's own. */
export function artName(figure: Pick<FigureSummary, "item_type" | "name" | "characters">): string {
  return figure.item_type === "Figura" ? figure.characters[0]?.name ?? figure.name : figure.name;
}

export function FigureCard({ figure }: { figure: FigureSummary }) {
  const owned = OWNED_STATES.includes(figure.acquisition_status);
  return (
    <Link to={`/figures/${figure.id}`} className={`figure-card ${figure.is_archived ? "archived-card" : ""}`}>
      <div className="figure-card-media">
        <FigureArt
          url={figure.primary_photo_url}
          name={figure.name}
          characterName={artName(figure)}
          franchiseId={figure.franchise_id}
          seed={figure.id}
        />
        <span className="figure-card-flag">
          <EnumBadge options={ACQUISITION_STATUS} value={figure.acquisition_status} />
        </span>
      </div>
      <div className="figure-card-body">
        <span className="figure-line">
          {figure.item_type === "Set de accesorios" && <span className="figure-line-pack">Accessory pack · </span>}
          {figure.product_line_name ?? "No product line"}
        </span>
        <span className="figure-name">{figure.name}</span>
        <span className="figure-meta">
          {characterNames(figure.characters)} · {figure.franchise_name}
          {figure.arc_name && ` · ${figure.arc_name}`}
        </span>
        <div className="figure-foot">
          {owned && figure.total_spent > 0 ? (
            <span title="Total paid, including shipping and extras">
              <span className="dim">Paid </span>
              <span className="price">{cop(figure.total_spent)}</span>
            </span>
          ) : (
            <span title="Estimated price">
              <span className="price">{figure.estimated_price !== null ? cop(figure.estimated_price) : "No price"}</span>
            </span>
          )}
          {owned && figure.acquisition_date ? (
            // The catalog is sorted by this date by default, so show it on figures you own
            <span className="dim" title="Acquired on">{dateLabel(figure.acquisition_date)}</span>
          ) : figure.commercial_status === "Disponible" ? (
            <span className="dim">{releaseLabel(figure.release_year, figure.release_month)}</span>
          ) : (
            <EnumBadge options={COMMERCIAL_STATUS} value={figure.commercial_status} />
          )}
        </div>
      </div>
    </Link>
  );
}

/** Compact row used in dashboard lists. */
export function FigureRow({ figure, aside }: { figure: FigureSummary; aside?: ReactNode }) {
  return (
    <div className="list-item">
      <FigureArt
        small
        url={figure.primary_photo_url}
        name={figure.name}
        characterName={artName(figure)}
        franchiseId={figure.franchise_id}
        seed={figure.id}
      />
      <div className="list-main">
        <Link to={`/figures/${figure.id}`} className="list-title">{figure.name}</Link>
        <span className="list-sub">{characterNames(figure.characters)} · {figure.franchise_name}</span>
      </div>
      {aside}
    </div>
  );
}
