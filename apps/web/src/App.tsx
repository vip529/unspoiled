import { useEffect, useMemo, useState } from "react";
import { nextUnlockUnit, sliceAtUnit } from "@unspoiled/core/domain";
import type { Universe } from "@unspoiled/core/schema";
import { api, type UnitMeta, type UnitText } from "./api.ts";
import { ReaderPane } from "./components/ReaderPane.tsx";
import { Timeline } from "./components/Timeline.tsx";
import { RelationshipWeb } from "./components/RelationshipWeb.tsx";
import { Dossier } from "./components/Dossier.tsx";
import { MysteryBoard } from "./components/MysteryBoard.tsx";
import { AskPanel } from "./components/AskPanel.tsx";
import { ProofDrawer } from "./components/ProofDrawer.tsx";

type Tab = "web" | "dossier" | "mysteries" | "ask";

const PARAMS = new URLSearchParams(window.location.search);
const CORPUS = PARAMS.get("corpus") ?? "sherlock";
const RAW_TAB = PARAMS.get("tab");
const INITIAL_TAB: Tab =
  RAW_TAB === "dossier" || RAW_TAB === "mysteries" || RAW_TAB === "ask" ? RAW_TAB : "web";
const RAW_UNIT = Number(PARAMS.get("unit"));
const HAS_UNIT = PARAMS.get("unit") !== null && Number.isFinite(RAW_UNIT);
const INITIAL_CHAR = PARAMS.get("char");
const INITIAL_PROOF = PARAMS.get("proof") === "1";

const TABS: { id: Tab; label: string }[] = [
  { id: "web", label: "Web" },
  { id: "dossier", label: "Dossier" },
  { id: "mysteries", label: "Mysteries" },
  { id: "ask", label: "Ask" },
];

export function App() {
  const [universe, setUniverse] = useState<Universe | null>(null);
  const [units, setUnits] = useState<UnitMeta[]>([]);
  const [currentUnit, setCurrentUnit] = useState(0);
  const [unitText, setUnitText] = useState<UnitText | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(INITIAL_CHAR);
  const [tab, setTab] = useState<Tab>(INITIAL_TAB);
  const [proofOpen, setProofOpen] = useState(INITIAL_PROOF);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.universe(CORPUS), api.units(CORPUS)])
      .then(([nextUniverse, nextUnits]) => {
        if (cancelled) return;
        setUniverse(nextUniverse);
        setUnits(nextUnits);
        const max = Math.min(nextUniverse.meta.unitCount, nextUnits.length) - 1;
        const start = HAS_UNIT ? RAW_UNIT : Math.floor(max * 0.2);
        setCurrentUnit(Math.max(0, Math.min(start, max)));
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
  const nextUnlock = useMemo(
    () => (universe ? nextUnlockUnit(universe, currentUnit) : null),
    [universe, currentUnit],
  );

  const unitLabel = (index: number): string => {
    const label = units[index]?.label ?? `Unit ${index}`;
    const clean = label.replace(/\s+/g, " ").trim();
    return clean.length > 44 ? `${clean.slice(0, 44)}...` : clean;
  };

  const jumpTo = (index: number): void => setCurrentUnit(Math.max(0, Math.min(index, maxUnit)));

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

  useEffect(() => {
    if (!universe) return;
    const next = new URLSearchParams(window.location.search);
    next.set("unit", String(currentUnit));
    next.set("tab", tab);
    if (selectedId) next.set("char", selectedId);
    window.history.replaceState(null, "", `${window.location.pathname}?${next.toString()}`);
  }, [universe, currentUnit, tab, selectedId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) return;
      if (event.key === "ArrowRight") setCurrentUnit((value) => Math.min(value + 1, maxUnit));
      if (event.key === "ArrowLeft") setCurrentUnit((value) => Math.max(value - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [maxUnit]);

  if (error && !universe) return <div className="boot-error">{error}</div>;
  if (!universe || !sliced) return <div className="boot">Opening the story...</div>;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          UNSPOILED<span className="brand-dot" />
        </div>
        <div className="corpus-name">{universe.meta.title}</div>
        <div className="lock-badge">
          SPOILER LOCK · {currentUnit + 1}/{maxUnit + 1}
        </div>
        <button className="ghost-button" onClick={() => setProofOpen(true)}>
          RAG vs Savant proof
        </button>
      </header>

      <main className="main">
        <section className="reader-pane">
          <ReaderPane
            unit={unitText}
            characters={sliced.characters}
            onSelect={(id) => {
              setSelectedId(id);
              setTab("dossier");
            }}
          />
        </section>

        <aside className="side-pane">
          <nav className="tabs">
            {TABS.map((entry) => (
              <button
                key={entry.id}
                className={`tab ${tab === entry.id ? "active" : ""}`}
                onClick={() => setTab(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </nav>
          <div className="tab-body">
            {tab === "web" && (
              <RelationshipWeb
                characters={sliced.characters}
                edges={sliced.edges}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            )}
            {tab === "dossier" && (
              <Dossier
                characters={sliced.characters}
                selectedId={selectedId}
                onSelect={setSelectedId}
                unitLabel={unitLabel}
              />
            )}
            {tab === "mysteries" && (
              <MysteryBoard
                mysteries={sliced.mysteries}
                callbacks={sliced.callbacks}
                onJump={jumpTo}
                unitLabel={unitLabel}
              />
            )}
            {tab === "ask" && <AskPanel corpus={CORPUS} currentUnit={currentUnit} onJump={jumpTo} />}
          </div>
        </aside>
      </main>

      <Timeline
        current={currentUnit}
        max={maxUnit}
        onChange={jumpTo}
        label={unitLabel(currentUnit)}
        nextUnlock={nextUnlock}
        nextUnlockLabel={nextUnlock !== null ? unitLabel(nextUnlock) : null}
        ticks={ticks}
      />

      {proofOpen && <ProofDrawer corpus={CORPUS} onClose={() => setProofOpen(false)} />}
    </div>
  );
}
