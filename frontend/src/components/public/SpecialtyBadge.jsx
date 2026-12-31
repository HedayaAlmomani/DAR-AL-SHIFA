import { useTranslation } from 'react-i18next';
import { specialtyLabel, specialtyMeta } from './specialties';
import './public.css';

// Coloured pill with the specialisation icon and its translated name.
export default function SpecialtyBadge({ value }) {
  const { t } = useTranslation();
  if (!value) return null;
  const { icon: Icon, color } = specialtyMeta(value);
  return (
    <span className="pub-spec-badge" style={{ '--spec': color }}>
      <Icon aria-hidden="true" />
      {specialtyLabel(t, value)}
    </span>
  );
}
