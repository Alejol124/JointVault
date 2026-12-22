import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { arcsApi, productLinesApi } from "../api/catalog";
import { charactersApi } from "../api/characters";
import { figuresApi } from "../api/figures";
import { franchisesApi } from "../api/franchises";
import { FigureCard } from "../components/figures";
import { EmptyState, EnumSelect, ErrorState, Field, Loading, PageHeader } from "../components/ui";
import { useAsync } from "../hooks/useAsync";
import { ACQUISITION_STATUS, COMMERCIAL_STATUS, ITEM_TYPE, PRIORITY, type AcquisitionStatus, type CommercialStatus, type ItemType, type Priority } from "../lib/enums";
import type { FigureFilters } from "../types/domain";

const SORTS: { value: NonNullable<FigureFilters["sort"]>; label: string }[] = [
  { value: "acquired", label: "Recently acquired" },
  { value: "newest", label: "Recently added" },
  { value: "name", label: "Name (A–Z)" },
  { value: "release", label: "Release date" },
  { value: "price", label: "Price (high to low)" },
  { value: "priority", label: "Buying order" },
];

const FILTER_KEYS = ["q", "item_type", "franchise_id", "character_id", "product_line_id", "arc_id", "commercial_status", "acquisition_status", "purchase_priority", "archived"];

function num(value: string | null): number | undefined {
  return value ? Number(value) : undefined;
}

export function Catalog() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");

  const filters: FigureFilters = {
    q: params.get("q") ?? undefined,
    item_type: (params.get("item_type") as ItemType) || undefined,
    franchise_id: num(params.get("franchise_id")),
    character_id: num(params.get("character_id")),
    product_line_id: num(params.get("product_line_id")),
    arc_id: num(params.get("arc_id")),
    commercial_status: (params.get("commercial_status") as CommercialStatus) || undefined,
    acquisition_status: (params.get("acquisition_status") as AcquisitionStatus) || undefined,
    purchase_priority: (params.get("purchase_priority") as Priority) || undefined,
    archived: params.get("archived") === "true",
    sort: (params.get("sort") as FigureFilters["sort"]) || "acquired",
  };

  const refs = useAsync(
    () => Promise.all([franchisesApi.list(), charactersApi.list(), productLinesApi.list(), arcsApi.list()]),
    [],
  );
  const figures = useAsync(() => figuresApi.list(filters), [params.toString()]);

  // Debounce the search box so we don't request on every keystroke
  useEffect(() => {
    const handle = setTimeout(() => {
      if ((params.get("q") ?? "") !== search) update({ q: search });
    }, 300);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  function update(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  }

  const [franchises, characters, lines, arcs] = refs.data ?? [[], [], [], []];
  const franchise = franchises.find((f) => f.id === filters.franchise_id);
  const visibleCharacters = filters.franchise_id ? characters.filter((c) => c.franchise_id === filters.franchise_id) : characters;
  const visibleArcs = arcs.filter((a) => a.franchise_id === filters.franchise_id);
  const activeFilters = FILTER_KEYS.filter((k) => params.get(k)).length;

  return (
    <>
      <PageHeader
        kicker="カタログ"
        title="Catalog"
        subtitle="Every figure you own, want or are waiting for. Filter by franchise, line or status."
        actions={<Link to="/figures/new" className="btn btn-primary">Add figure</Link>}
      />

      <section className="panel flat" aria-label="Filters">
        {refs.error && <ErrorState error={refs.error} onRetry={refs.reload} />}
        <div className="filters">
          <Field label="Search" htmlFor="f-q" className="search">
            <input
              id="f-q"
              className="input"
              type="search"
              placeholder="Name, character, franchise, arc…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Field>
          <Field label="Franchise" htmlFor="f-franchise">
            <select
              id="f-franchise"
              className="select"
              value={filters.franchise_id ?? ""}
              onChange={(e) => update({ franchise_id: e.target.value, character_id: undefined, arc_id: undefined })}
            >
              <option value="">All franchises</option>
              {franchises.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </Field>
          <Field label="Character" htmlFor="f-character">
            <select id="f-character" className="select" value={filters.character_id ?? ""} onChange={(e) => update({ character_id: e.target.value })}>
              <option value="">All characters</option>
              {visibleCharacters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Product line" htmlFor="f-line">
            <select id="f-line" className="select" value={filters.product_line_id ?? ""} onChange={(e) => update({ product_line_id: e.target.value })}>
              <option value="">All lines</option>
              {lines.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </Field>
          {franchise?.uses_arcs && (
            <Field label="Arc" htmlFor="f-arc">
              <select id="f-arc" className="select" value={filters.arc_id ?? ""} onChange={(e) => update({ arc_id: e.target.value })}>
                <option value="">All arcs</option>
                {visibleArcs.map((a) => <option key={a.id} value={a.id}>{a.arc_name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Type" htmlFor="f-type">
            <EnumSelect id="f-type" options={ITEM_TYPE} value={filters.item_type ?? ""} placeholder="Figures and packs" onChange={(v) => update({ item_type: v })} />
          </Field>
          <Field label="In your hands?" htmlFor="f-acq">
            <EnumSelect id="f-acq" options={ACQUISITION_STATUS} value={filters.acquisition_status ?? ""} placeholder="Any status" onChange={(v) => update({ acquisition_status: v })} />
          </Field>
          <Field label="In stores?" htmlFor="f-com">
            <EnumSelect id="f-com" options={COMMERCIAL_STATUS} value={filters.commercial_status ?? ""} placeholder="Any status" onChange={(v) => update({ commercial_status: v })} />
          </Field>
          <Field label="Priority" htmlFor="f-prio">
            <EnumSelect id="f-prio" options={PRIORITY} value={filters.purchase_priority ?? ""} placeholder="Any priority" onChange={(v) => update({ purchase_priority: v })} />
          </Field>
          <Field label="Sort by" htmlFor="f-sort">
            <select id="f-sort" className="select" value={filters.sort} onChange={(e) => update({ sort: e.target.value })}>
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Field>
        </div>
        <div className="row-between" style={{ marginTop: 16 }}>
          <div className="segmented" role="group" aria-label="Archived figures">
            <button type="button" aria-pressed={!filters.archived} onClick={() => update({ archived: undefined })}>Active</button>
            <button type="button" aria-pressed={filters.archived} onClick={() => update({ archived: "true" })}>Archived</button>
          </div>
          <div className="row">
            {figures.data && (
              <span className="result-count">{figures.data.length} {figures.data.length === 1 ? "figure" : "figures"}</span>
            )}
            {activeFilters > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => {
                  setSearch("");
                  setParams(new URLSearchParams(filters.sort !== "acquired" ? { sort: filters.sort! } : {}), { replace: true });
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </section>

      {figures.error ? (
        <ErrorState error={figures.error} onRetry={figures.reload} />
      ) : !figures.data ? (
        <Loading label="Loading figures" />
      ) : figures.data.length === 0 ? (
        filters.archived ? (
          <EmptyState face="箱">No archived figures. Archive a figure from its page to keep its history without showing it here.</EmptyState>
        ) : activeFilters > 0 ? (
          <EmptyState
            face="…"
            actions={
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setSearch("");
                  setParams(new URLSearchParams(filters.sort !== "acquired" ? { sort: filters.sort! } : {}), { replace: true });
                }}
              >
                Clear filters
              </button>
            }
          >
            No figure matches these filters. Try clearing some of them.
          </EmptyState>
        ) : (
          <EmptyState
            face="空"
            title="The shelves are empty"
            actions={
              <>
                <Link to="/figures/new" className="btn btn-primary">Add your first figure</Link>
                <Link to="/franchises" className="btn btn-ghost">Set up franchises</Link>
              </>
            }
          >
            Every figure you own, pre-order or want will line up here. Start with one, even if it's only on your wishlist.
          </EmptyState>
        )
      ) : (
        <div className="card-grid" style={{ opacity: figures.loading ? 0.6 : 1, transition: "opacity .15s" }}>
          {figures.data.map((f) => <FigureCard key={f.id} figure={f} />)}
        </div>
      )}
    </>
  );
}
