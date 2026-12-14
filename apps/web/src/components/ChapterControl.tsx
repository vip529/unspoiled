export type Tick = { index: number; label: string };

export function ChapterControl({
  current,
  max,
  onChange,
  label,
  ticks,
}: {
  current: number;
  max: number;
  onChange: (index: number) => void;
  label: string;
  ticks: Tick[];
}) {
  return (
    <footer className="chapter-control">
      <div className="chapter-inner">
        <button
          className="chapter-button"
          onClick={() => onChange(current - 1)}
          disabled={current <= 0}
          aria-label="Previous section"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <div className="chapter-center">
          <div className="chapter-label" title={label}>
            {label}
          </div>
          <div className="chapter-meta">
            {current + 1} of {max + 1}
          </div>
          <input
            className="chapter-range"
            type="range"
            min={0}
            max={max}
            value={current}
            onChange={(event) => onChange(Number(event.target.value))}
            aria-label="Reading position"
          />
          <div className="chapter-ticks" aria-hidden="true">
            {ticks.map((tick) => (
              <span
                key={`${tick.index}-${tick.label}`}
                className="tick"
                style={{ left: `${max > 0 ? (tick.index / max) * 100 : 0}%` }}
              />
            ))}
          </div>
        </div>
        <button
          className="chapter-button"
          onClick={() => onChange(current + 1)}
          disabled={current >= max}
          aria-label="Next section"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </footer>
  );
}
