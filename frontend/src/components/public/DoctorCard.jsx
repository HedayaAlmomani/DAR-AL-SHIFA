import { Link } from 'react-router-dom';
import { Button, Flex, Typography } from 'antd';
import { CalendarOutlined, MedicineBoxOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { doctorName, formatCurrency } from '../../utils/format';
import DoctorPhoto from './DoctorPhoto';
import RatingStars from './RatingStars';
import SpecialtyBadge from './SpecialtyBadge';
import { experienceYears } from './specialties';
import { clinicPath, useClinicText } from './clinicText';
import { cityLabel } from './cities';
import './public.css';

/**
 * Doctor summary card used on the home page, doctors list and symptom-checker results.
 * The photo and the name open /doctors/:id. `onBook` adds the booking button.
 * The doctor's clinic links to /clinics/:slug (hidden with showClinic={false},
 * e.g. on the clinic's own page).
 */
export default function DoctorCard({ doctor, onBook, bookLabel, compact = false, showClinic = true }) {
  const { t } = useTranslation();
  const clinicText = useClinicText();
  const profilePath = `/doctors/${doctor.id}`;
  const years = experienceYears(doctor.experience);
  const hasFee = doctor.consultationFee !== null && doctor.consultationFee !== undefined && doctor.consultationFee !== '';

  return (
    <article className={`pub-doc-card${compact ? ' pub-doc-card--compact' : ''}`}>
      <Link to={profilePath} className="pub-doc-card__media" aria-label={t('public.doctorCard.viewProfileOf', { name: doctorName(doctor) })}>
        <DoctorPhoto doctor={doctor} />
        <span className="pub-doc-card__avail"><i aria-hidden="true" />{t('public.doctorCard.available')}</span>
      </Link>

      <div className="pub-doc-card__body">
        <Flex justify="space-between" align="center" gap={8} wrap>
          <SpecialtyBadge value={doctor.specialisation} />
          {years !== null && <span className="pub-exp-badge">{t('public.doctorCard.years', { count: years })}</span>}
        </Flex>

        <Link to={profilePath} className="pub-doc-card__name">
          <Typography.Title level={5}>{doctorName(doctor)}</Typography.Title>
        </Link>

        {showClinic && doctor.clinic?.slug && (
          <Link to={clinicPath(doctor.clinic)} className="pub-doc-card__clinic">
            <MedicineBoxOutlined aria-hidden="true" />
            <span>
              {clinicText(doctor.clinic)}
              {doctor.clinic.city && <span className="pub-doc-card__city"> · {cityLabel(t, doctor.clinic.city)}</span>}
            </span>
          </Link>
        )}

        <RatingStars rating={doctor.averageRating} count={doctor.reviewCount} size={compact ? 13 : 15} />

        <Flex justify="space-between" align="center" gap={10} wrap className="pub-doc-card__footer">
          {hasFee ? (
            <span>
              <span className="pub-doc-card__fee-label">{t('public.doctorCard.fee')}</span>
              <span className="pub-doc-card__fee text-ltr">{formatCurrency(doctor.consultationFee)}</span>
            </span>
          ) : (
            <Link to={profilePath}>{t('public.doctorCard.viewProfile')}</Link>
          )}
          {onBook && (
            <Button type="primary" shape="round" icon={<CalendarOutlined />} onClick={() => onBook(doctor)}>
              {bookLabel || t('public.doctorCard.bookNow')}
            </Button>
          )}
        </Flex>
      </div>
    </article>
  );
}
