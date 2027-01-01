// Thin bar showing how one whole splits into parts. It carries no text: the list beside it
// gives each part's name, count and share.
export function SegmentedBar({ parts, label }) {
  const visible = parts.filter((p) => p.value > 0);
  return (
    <div className="dbar" role="img" aria-label={label}>
      {visible.map((p) => (
        <span key={p.key} style={{ flexGrow: p.value, background: p.color }} />
      ))}
    </div>
  );
}

// One ratio against its whole: the fill in the primary colour on a lighter step of the same colour.
export function Meter({ value, label }) {
  const percent = Math.round(Math.max(0, Math.min(1, value || 0)) * 100);
  return (
    <div
      className="dmeter"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}
