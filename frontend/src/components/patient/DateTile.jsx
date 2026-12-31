import { usePatientFormat } from './usePatientFormat';
import './patient.css';

// Calendar-page tile (month / day / weekday) shown beside every appointment.
// Decorative: the full date is always written out next to it for screen readers.
export default function DateTile({ date, large = false, tone = 'primary' }) {
  const f = usePatientFormat();
  if (!date) return null;
  return (
    <span className={`date-tile date-tile--${tone}${large ? ' date-tile--lg' : ''}`} aria-hidden="true">
      <span className="date-tile__month">{f.day(date, 'MMM')}</span>
      <span className="date-tile__day">{f.day(date, 'D')}</span>
      <span className="date-tile__weekday">{f.day(date, 'ddd')}</span>
    </span>
  );
}
