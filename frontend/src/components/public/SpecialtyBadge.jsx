import { specialtyMeta } from './specialties';
import './public.css';
import { useSpecialtyLabel } from '../../hooks/useSpecialties';

// Coloured pill with the specialisation icon and its translated name.
export default function SpecialtyBadge({ value }) {
  const specialtyName = useSpecialtyLabel();
  if (!value) return null;
  const { icon: Icon, color } = specialtyMeta(value);
  return (
    <span className="pub-spec-badge" style={{ '--spec': color }}>
      <Icon aria-hidden="true" />
      {specialtyName(value)}
    </span>
  );
}
