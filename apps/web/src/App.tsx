import { useEffect, useMemo, useRef, useState } from "react";
import { sliceAtUnit } from "@unspoiled/core/domain";
import type { Universe } from "@unspoiled/core/schema";
import { api, type UnitMeta, type UnitText } from "./api.ts";
import { ReaderPane } from "./components/ReaderPane.tsx";
import { ChapterControl } from "./components/ChapterControl.tsx";
import { Connections } from "./components/Connections.tsx";
import { People } from "./components/People.tsx";
import { Mysteries } from "./components/Mysteries.tsx";
import { Ask } from "./components/Ask.tsx";
import { Details } from "./components/Details.tsx";
import { AddBook } from "./components/AddBook.tsx";
import type { Library } from "./api.ts";

type Tab = "people" | "connections" | "mysteries" | "ask";
type Theme = "day" | "night";

const PARAMS = new URLSearchParams(window.location.search);
const CORPUS = PARAMS.get("corpus") ?? "sherlock";
const RAW_TAB = PARAMS.get("tab");
const INITIAL_TAB: Tab =
  RAW_TAB === "people" || RAW_TAB === "dossier"
    ? "people"
    : RAW_TAB === "connections" || RAW_TAB === "web"
      ? "connections"
      : RAW_TAB === "mysteries"
        ? "mysteries"
        : RAW_TAB === "ask"
          ? "ask"
          : "connections";
const RAW_UNIT = Number(PARAMS.get("unit"));
const HAS_UNIT = PARAMS.get("unit") !== null && Number.isFinite(RAW_UNIT);
const INITIAL_CHAR = PARAMS.get("char");
const INITIAL_DETAILS = PARAMS.get("proof") === "1";
const INITIAL_PANEL = PARAMS.get("panel") === "1" || RAW_TAB !== null;

const TABS: { id: Tab; label: string }[] = [
  { id: "people", label: "People" },
  { id: "connections", label: "Connections" },
  { id: "mysteries", label: "Mysteries" },
  { id: "ask", label: "Ask" },
];

function initialTheme(): Theme {
  const stored = window.localStorage.getItem("unspoiled-theme");
  if (stored === "day" || stored === "night") return stored;
  return "day";
}

function SunIcon() {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
    </svg>
  );
}

function PanelIcon() {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M15 4v16" />
    </svg>
  );
}

export function App() {
  const [universe, setUniverse] = useState<Universe | null>(null);
  const [units, setUnits] = useState<UnitMeta[]>([]);
  const [currentUnit, setCurrentUnit] = useState(HAS_UNIT ? RAW_UNIT : 0);
  const [unitText, setUnitText] = useState<UnitText | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(INITIAL_CHAR);
  const [tab, setTab] = useState<Tab>(INITIAL_TAB);
  const [companionOpen, setCompanionOpen] = useState(INITIAL_PANEL);
  const [detailsOpen, setDetailsOpen] = useState(INITIAL_DETAILS);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [error, setError] = useState<string | null>(null);
  const [library, setLibrary] = useState<Library | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    api.library().then(setLibrary).catch(() => undefined);
  }, []);
  const readerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("unspoiled-theme", theme);
  }, [theme]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.universe(CORPUS), api.units(CORPUS)])
      .then(([nextUniverse, nextUnits]) => {
        if (cancelled) return;
        setUniverse(nextUniverse);
        setUnits(nextUnits);
        const max = Math.min(nextUniverse.meta.unitCount, nextUnits.length) - 1;
        setCurrentUnit(Math.max(0, Math.min(HAS_UNIT ? RAW_UNIT : 0, max)));
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : String(caught));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setUnitText(null);
    api
      .unit(CORPUS, currentUnit)
      .then((next) => {
        if (!cancelled) setUnitText(next);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : String(caught));
      });
    return () => {
      cancelled = true;
    };
  }, [currentUnit]);

  const maxUnit = universe
    ? Math.max(0, Math.min(universe.meta.unitCount, units.length || universe.meta.unitCount) - 1)
    : 0;

  const sliced = useMemo(
    () => (universe ? sliceAtUnit(universe, currentUnit) : null),
    [universe, currentUnit],
  );

  const ticks = useMemo(() => {
    const result: { index: number; label: string }[] = [];
    const hasBooks = units.some((unit) => /^BOOK\s+\d+/i.test(unit.label));
    if (hasBooks) {
      let lastBook = "";
      for (const unit of units) {
        const match = unit.label.match(/^BOOK\s+(\d+)/i);
        if (!match?.[1] || match[1] === lastBook) continue;
        lastBook = match[1];
        result.push({ index: unit.index, label: `Book ${match[1]}` });
      }
    } else {
      let lastFile = "";
      for (const unit of units) {
        if (unit.sourceFile === lastFile) continue;
        lastFile = unit.sourceFile;
        result.push({
          index: unit.index,
          label: unit.sourceFile.replace(/^\d+-/, "").replace(/\.txt$/, ""),
        });
      }
    }
    return result.slice(0, 24);
  }, [units]);

  const sectionLabel = (index: number): string => {
    const label = units[index]?.label ?? `Section ${index + 1}`;
    return label
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^CHAPTER ([IVXLCDM]+)\. \((\d+)\)$/, "Chapter $1 · $2");
  };

  const shortLabel = (index: number, max = 58): string => {
    const label = sectionLabel(index);
    return label.length > max ? `${label.slice(0, max - 1)}…` : label;
  };

  const jumpTo = (index: number): void => {
    setCurrentUnit(Math.max(0, Math.min(index, maxUnit)));
  };

  useEffect(() => {
    readerRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [currentUnit]);

  useEffect(() => {
    if (!universe) return;
    const next = new URLSearchParams(window.location.search);
    next.set("unit", String(currentUnit));
    if (companionOpen) next.set("tab", tab);
    else next.delete("tab");
    if (selectedId && sliced?.characters.some((c) => c.id === selectedId)) next.set("char", selectedId);
    else next.delete("char");
    if (companionOpen) next.set("panel", "1");
    else next.delete("panel");
    if (detailsOpen) next.set("proof", "1");
    else next.delete("proof");
    window.history.replaceState(null, "", `${window.location.pathname}?${next.toString()}`);
  }, [universe, currentUnit, tab, selectedId, companionOpen, detailsOpen, sliced]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        if (detailsOpen) {
          setDetailsOpen(false);
          return;
        }
        if (companionOpen) setCompanionOpen(false);
        return;
      }
      if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement)
        return;
      if (event.target instanceof HTMLSelectElement) return;
      if (event.key === "ArrowRight") setCurrentUnit((value) => Math.min(value + 1, maxUnit));
      if (event.key === "ArrowLeft") setCurrentUnit((value) => Math.max(value - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [maxUnit, companionOpen, detailsOpen]);

  const openTab = (next: Tab): void => {
    setTab(next);
    setCompanionOpen(true);
  };

  if (error && !universe) {
    return (
      <div className="app">
        <div className="empty-state">{error}</div>
      </div>
    );
  }

  if (!universe || !sliced) {
    return (
      <div className="app">
        <div className="empty-state">Opening the book…</div>
      </div>
    );
  }

  return (
    <div className="app" data-unit={currentUnit} data-theme={theme}>
      <header className="topbar">
        <div className="brand">
          <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="10" r="7" fill="#ff985e" />
            <path d="M1 10q9 0 14 7v13q-6-6-14-6zm30 0q-9 0-14 7v13q6-6 14-6z" fill="var(--teal)" />
          </svg>
          Unspoiled
        </div>
        {library && (library.corpora.length > 1 || library.canAdd) ? (
          <label className="book-picker">
            <span className="sr-only">Book</span>
            <select
              value={CORPUS}
              onChange={(event) => {
                if (event.target.value === "__add") {
                  setAddOpen(true);
                  return;
                }
                window.location.search = `?corpus=${event.target.value}`;
              }}
            >
              {library.corpora.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.title}
                </option>
              ))}
              {library.canAdd && <option value="__add">Add a book…</option>}
            </select>
          </label>
        ) : (
          <div className="book-title">{universe.meta.title.replace(" (opening excerpt)", "")}</div>
        )}
        <div className="topbar-actions">
          <button
            className="icon-button"
            onClick={() => setTheme((value) => (value === "day" ? "night" : "day"))}
            aria-label={theme === "day" ? "Switch to night view" : "Switch to day view"}
            aria-pressed={theme === "night"}
          >
            {theme === "day" ? <MoonIcon /> : <SunIcon />}
            <span className="button-text">{theme === "day" ? "Night" : "Day"}</span>
          </button>
          <button className="text-button" onClick={() => setDetailsOpen(true)}>
            Details
          </button>
          <button
            className="icon-button"
            onClick={() => setCompanionOpen((value) => !value)}
            aria-label="Companions"
            aria-expanded={companionOpen}
            aria-controls="companion"
          >
            <PanelIcon />
            <span className="button-text">Companions</span>
          </button>
        </div>
      </header>

      <main className={companionOpen ? "main companions-open" : "main"}>
        <div className="reader-scroll" ref={readerRef}>
          <ReaderPane
            london={CORPUS === "sherlock"}
            unit={unitText}
            characters={sliced.characters}
            onSelect={(id) => {
              setSelectedId(id);
              openTab("people");
            }}
          />
        </div>

        {companionOpen && (
          <aside id="companion" className="companion" aria-label="Companions">
            <div className="companion-head">
              <nav className="companion-tabs" role="tablist" aria-label="Companions">
                {TABS.map((entry) => (
                  <button
                    key={entry.id}
                    role="tab"
                    aria-selected={tab === entry.id}
                    className={`companion-tab ${tab === entry.id ? "active" : ""}`}
                    onClick={() => setTab(entry.id)}
                  >
                    {entry.label}
                  </button>
                ))}
              </nav>
              <button
                className="icon-button companion-close"
                onClick={() => setCompanionOpen(false)}
                aria-label="Close companions"
              >
                <svg
                  className="icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <div className="companion-body">
              {tab === "people" && (
                <People
                  characters={sliced.characters}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  sectionLabel={sectionLabel}
                  onJump={jumpTo}
                />
              )}
              {tab === "connections" && (
                <Connections
                  characters={sliced.characters}
                  edges={sliced.edges}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                />
              )}
              {tab === "mysteries" && (
                <Mysteries
                  mysteries={sliced.mysteries}
                  callbacks={sliced.callbacks}
                  onJump={jumpTo}
                  sectionLabel={sectionLabel}
                />
              )}
              {tab === "ask" && (
                <Ask
                  corpus={CORPUS}
                  currentUnit={currentUnit}
                  sectionLabel={sectionLabel}
                  onJump={jumpTo}
                />
              )}
            </div>
          </aside>
        )}
      </main>

      <ChapterControl
        current={currentUnit}
        max={maxUnit}
        onChange={jumpTo}
        label={shortLabel(currentUnit)}
        ticks={ticks}
      />

      {detailsOpen && <Details corpus={CORPUS} onClose={() => setDetailsOpen(false)} />}
      {addOpen && <AddBook onClose={() => setAddOpen(false)} />}
    </div>
  );
}
