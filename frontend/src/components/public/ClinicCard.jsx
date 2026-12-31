import { Link } from 'react-router-dom';
import { Typography } from 'antd';
import { ArrowLeftOutlined, ArrowRightOutlined, EnvironmentOutlined, MedicineBoxOutlined, TeamOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';
import RatingStars from './RatingStars';
import SpecialtyBadge from './SpecialtyBadge';
import { clinicPath, useClinicText } from './clinicText';
import { cityLabel } from './cities';
import './public.css';

const MAX_SPECIALTIES = 3;

/**
 * Clinic summary on /clinics: name, city, short description, its specialities,
 * how many doctors take bookings there, and the clinic's real rating.
 * The name and the "View clinic" link open /clinics/:slug.
 */
export default function ClinicCard({ clinic }) {
  const { t } = useTranslation();
  const { isRTL } = useLanguage();
  const text = useClinicText();
  const path = clinicPath(clinic);
  const name = text(clinic, 'name');
  const city = cityLabel(t, clinic.city);
  const description = text(clinic, 'description');
  const specialties = clinic.specialisations ?? [];
  const extra = specialties.length - MAX_SPECIALTIES;
  const Arrow = isRTL ? ArrowLeftOutlined : ArrowRightOutlined;

  return (
    <article className="pub-clinic-card">
      <div className="pub-clinic-card__head">
        <span className="pub-icon-box pub-icon-box--gradient" aria-hidden="true"><MedicineBoxOutlined /></span>
        <div style={{ minWidth: 0 }}>
          <Link to={path} className="pub-clinic-card__name">
            <Typography.Title level={4}>{name}</Typography.Title>
          </Link>
          {city && (
            <span className="pub-clinic-card__city"><EnvironmentOutlined aria-hidden="true" /> {city}</span>
          )}
        </div>
      </div>

      {description && <p className="pub-clinic-card__desc">{description}</p>}

      {specialties.length > 0 && (
        <div className="pub-clinic-card__specs" aria-label={t('public.clinic.specialities')}>
          {specialties.slice(0, MAX_SPECIALTIES).map((s) => <SpecialtyBadge key={s} value={s} />)}
          {extra > 0 && <span className="pub-exp-badge">{t('public.clinicCard.moreSpecialties', { count: extra })}</span>}
        </div>
      )}

      <div className="pub-clinic-card__footer">
        <div className="pub-clinic-card__stats">
          <span className="pub-clinic-card__count">
            <TeamOutlined aria-hidden="true" /> {t('public.clinicCard.doctors', { count: clinic.doctorCount ?? 0 })}
          </span>
          <RatingStars rating={clinic.averageRating} count={clinic.reviewCount} size={13} />
        </div>
        <Link to={path} className="pub-clinic-card__cta" aria-label={t('public.clinicCard.viewClinicOf', { name })}>
          {t('public.clinicCard.viewClinic')} <Arrow aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
