import { Link } from 'react-router-dom';
import { Card, Flex, Rate, Skeleton, Typography } from 'antd';
import { MedicineBoxOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import DoctorAvatar from '../common/DoctorAvatar';
import { doctorName, formatCurrency } from '../../utils/format';
import { clinicPath, useClinicText } from '../public/clinicText';
import './patient.css';
import { useSpecialtyLabel } from '../../hooks/useSpecialties';

// The doctor being booked (the original DoctorCard): photo, name, speciality, clinic and fee.
export default function BookingDoctorCard({ doctor, loading = false, label }) {
  const { t } = useTranslation();
  const specialtyName = useSpecialtyLabel();
  const clinicText = useClinicText();

  return (
    <Card className="surface-card">
      {loading ? (
        <Skeleton avatar active paragraph={{ rows: 2 }} title={{ width: 180 }} />
      ) : (
        <Flex align="center" gap={18} wrap>
          <DoctorAvatar person={doctor} size={72} />
          <Flex vertical gap={2} style={{ minWidth: 0, flex: 1 }}>
            {label && <Typography.Text type="secondary" style={{ fontSize: 13 }}>{label}</Typography.Text>}
            <Typography.Title level={4} style={{ margin: 0 }}>{doctorName(doctor)}</Typography.Title>
            <Typography.Text style={{ color: 'var(--app-primary)', fontWeight: 500 }}>{doctor?.specialisation ? specialtyName(doctor.specialisation) : null}</Typography.Text>
            {doctor?.clinic?.slug && (
              <Link to={clinicPath(doctor.clinic)} className="booking-clinic">
                <MedicineBoxOutlined aria-hidden="true" /> {clinicText(doctor.clinic)}
              </Link>
            )}
            <Flex gap="4px 16px" wrap align="center" style={{ marginTop: 4 }}>
              {doctor?.consultationFee ? (
                <Typography.Text type="secondary">
                  {t('patient.booking.perVisit', { fee: formatCurrency(doctor.consultationFee) })}
                </Typography.Text>
              ) : null}
              {doctor?.experience && <Typography.Text type="secondary">{doctor.experience}</Typography.Text>}
              {doctor?.reviewCount > 0 && (
                <Flex align="center" gap={6}>
                  <Rate disabled allowHalf value={Number(doctor.averageRating) || 0} style={{ fontSize: 13 }} />
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {t('patient.booking.reviews', { count: doctor.reviewCount })}
                  </Typography.Text>
                </Flex>
              )}
            </Flex>
          </Flex>
          {doctor?.id && (
            <Link to={`/doctors/${doctor.id}`} className="booking-link">{t('patient.booking.viewProfile')}</Link>
          )}
        </Flex>
      )}
    </Card>
  );
}
