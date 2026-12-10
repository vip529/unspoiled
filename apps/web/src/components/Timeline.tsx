export type Tick = { index: number; label: string };

export function Timeline({
  current,
  max,
  onChange,
  label,
  nextUnlock,
  nextUnlockLabel,
  ticks,
}: {
  current: number;
  max: number;
  onChange: (index: number) => void;
  label: string;
  nextUnlock: number | null;
  nextUnlockLabel: string | null;
  ticks: Tick[];
}) {
  return (
    <footer className="timeline">
      <button className="nav-button" onClick={() => onChange(current - 1)} disabled={current <= 0}>
        prev
      </button>
      <div className="track">
        <input
          type="range"
          min={0}
          max={max}
          value={current}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-label="Story timeline"
        />
        <div className="ticks" aria-hidden="true">
          {ticks.map((tick) => (
            <span
              key={`${tick.index}-${tick.label}`}
              className="tick"
              style={{ left: `${max > 0 ? (tick.index / max) * 100 : 0}%` }}
              title={tick.label}
            >
              <span className="tick-label">{tick.label}</span>
            </span>
          ))}
        </div>
        <div className="track-meta">
          <span className="track-label">{label}</span>
          {nextUnlock !== null && nextUnlockLabel && (
            <span className="next-unlock">
              next unlock at {nextUnlock + 1}: {nextUnlockLabel}
            </span>
          )}
        </div>
      </div>
      <div className="unit-counter">
        {current + 1} / {max + 1}
      </div>
      <button className="nav-button" onClick={() => onChange(current + 1)} disabled={current >= max}>
        next
      </button>
    </footer>
  );
}
