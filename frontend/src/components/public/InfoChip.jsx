import './public.css';

// Icon + small label + value, used for doctor and clinic facts.
export default function InfoChip({ icon, label, value }) {
  return (
    <div className="pub-info-chip">
      <span className="pub-info-chip__icon" aria-hidden="true">{icon}</span>
      <span style={{ minWidth: 0 }}>
        <span className="pub-info-chip__label">{label}</span>
        <span className="pub-info-chip__value">{value}</span>
      </span>
    </div>
  );
}
