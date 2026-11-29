import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { MODULES, getSource } from "../api/source";

const NAV = [
  {
    label: "Collection",
    items: [
      { to: "/", text: "Dashboard", jp: "ホーム", end: true },
      { to: "/figures", text: "Catalog", jp: "カタログ" },
      { to: "/releases", text: "Releases & wishlist", jp: "予定" },
      { to: "/accessories", text: "Accessories", jp: "パーツ" },
      { to: "/finances", text: "Finances", jp: "お金" },
    ],
  },
  {
    label: "Library",
    items: [
      { to: "/franchises", text: "Franchises", jp: "作品" },
      { to: "/characters", text: "Characters", jp: "キャラ" },
      { to: "/arcs", text: "Story arcs", jp: "編" },
      { to: "/product-lines", text: "Product lines", jp: "シリーズ" },
    ],
  },
  {
    label: "Developer",
    items: [{ to: "/backend", text: "Backend Map", jp: "API" }],
  },
];

type Health = "checking" | "ok" | "down";

function Logo() {
  return (
    <Link to="/" className="logo" aria-label="JointVault home">
      {/* 宝 = treasure: a hanko seal for the vault */}
      <span className="seal" aria-hidden="true">宝</span>
      <span className="logo-text">
        <span className="logo-word">JOINT</span>
        <span className="logo-word outline">VAULT</span>
      </span>
    </Link>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const [health, setHealth] = useState<Health>("checking");
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    let active = true;
    fetch("/health")
      .then((r) => r.json() as Promise<{ status?: string }>)
      .then((body) => active && setHealth(body.status === "ok" ? "ok" : "down"))
      .catch(() => active && setHealth("down"));
    return () => {
      active = false;
    };
  }, []);

  const live = MODULES.filter((m) => getSource(m.key) === "live" && m.built);
  const pending = MODULES.filter((m) => getSource(m.key) === "live" && !m.built);
  const simulated = MODULES.filter((m) => getSource(m.key) === "mock");
  const summary = [
    live.length > 0 && `Live: ${live.map((m) => m.label).join(", ")}`,
    pending.length > 0 && `Coming soon: ${pending.map((m) => m.label).join(", ")}`,
    simulated.length > 0 && `Simulated: ${simulated.map((m) => m.label).join(", ")}`,
  ].filter(Boolean);

  return (
    <div className="app">
      <div className="topbar">
        <Logo />
        <button type="button" className="btn btn-sm" aria-expanded={open} aria-controls="sidebar" onClick={() => setOpen(true)}>
          Menu
        </button>
      </div>
      <div className={`scrim ${open ? "open" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />

      <aside id="sidebar" className={`sidebar ${open ? "open" : ""}`}>
        <div>
          <Logo />
          <span className="logo-jp">ジョイント・ボールト</span>
        </div>
        <nav className="nav" aria-label="Main">
          {NAV.map((group) => (
            <div className="nav-group" key={group.label}>
              <span className="nav-label">{group.label}</span>
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} end={"end" in item} className="nav-link">
                  <span>{item.text}</span>
                  <span className="jp" aria-hidden="true">{item.jp}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span>
            <span className={`status-dot ${health === "ok" ? "ok" : health === "down" ? "down" : ""}`} />
            {health === "checking" ? "Checking backend…" : health === "ok" ? "Backend online" : "Backend offline"}
          </span>
          <Link to="/backend" className="dim stack" style={{ gap: 4 }}>
            {summary.map((line) => <span key={String(line)}>{line}</span>)}
          </Link>
        </div>
      </aside>

      <main className="main" id="main">
        <Outlet />
      </main>
    </div>
  );
}
