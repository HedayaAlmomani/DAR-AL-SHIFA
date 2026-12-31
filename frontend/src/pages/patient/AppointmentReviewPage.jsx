import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Flex, Input, Result, Skeleton, Typography } from 'antd';
import {
  ArrowLeftOutlined, ArrowRightOutlined, CalendarOutlined, CheckOutlined, EditOutlined, FileSearchOutlined,
  FileTextOutlined, MedicineBoxOutlined,
} from '@ant-design/icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import DoctorAvatar from '../../components/common/DoctorAvatar';
import PageHeader from '../../components/common/PageHeader';
import PayAtClinicNotice from '../../components/billing/PayAtClinic';
import BookingSteps from '../../components/patient/BookingSteps';
import { clinicPath, useClinicText } from '../../components/public/clinicText';
import { appointmentDay } from '../../components/patient/appointmentRules';
import { usePatientFormat } from '../../components/patient/usePatientFormat';
import { useRefreshPatientData } from '../../components/patient/useRefreshPatientData';
import { useLanguage } from '../../hooks/useLanguage';
import { getErrorMessage } from '../../services/api';
import { doctorKeys, doctorsApi } from '../../services/doctors';
import { patientApi } from '../../services/patient';
import { doctorName, formatCurrency, formatTime } from '../../utils/format';
import '../../components/patient/patient.css';
import { useSpecialtyLabel } from '../../hooks/useSpecialties';

// Receives location.state = { doctorId, date: 'YYYY-MM-DD', time: '09:00 AM', reason }
// from the doctor's public profile or the booking page, and books with POST /appointments.
export default function AppointmentReviewPage() {
  const { t } = useTranslation();
  const specialtyName = useSpecialtyLabel();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { isRTL } = useLanguage();
  const clinicText = useClinicText();
  const f = usePatientFormat();
  const refresh = useRefreshPatientData();

  const doctorId = Number(state?.doctorId);
  const date = state?.date ? appointmentDay(state.date) : '';
  const time = state?.time || '';
  const valid = Number.isInteger(doctorId) && doctorId > 0 && !!date && !!time;

  const [reason, setReason] = useState(state?.reason || '');

  const doctorQuery = useQuery({
    queryKey: doctorKeys.detail(doctorId),
    queryFn: () => doctorsApi.get(doctorId),
    enabled: valid,
    select: (data) => data?.doctor ?? null,
  });
  const doctor = doctorQuery.data;

  const booking = useMutation({
    mutationFn: () => patientApi.bookAppointment({ doctorId, date, time, reason: reason.trim() }),
    onSuccess: async (res) => {
      const booked = res?.appointment;
      navigate('/appointments/confirmation', {
        replace: true,
        state: {
          reason: reason.trim(),
          date,
          time: booked?.time || time,
          provider: doctorName(booked?.doctor) || doctorName(doctor),
          specialisation: booked?.doctor?.specialisation || doctor?.specialisation || '',
          // The server books into the doctor's clinic; show it on the confirmation.
          clinic: doctor?.clinic ?? null,
          appointmentId: booked?.id ?? null,
          doctorId,
          status: booked?.status || 'PENDING',
          // Shown on the confirmation as the amount to pay at the clinic.
          consultationFee: Number(booked?.doctor?.consultationFee ?? doctor?.consultationFee) || null,
        },
      });
      await refresh(doctorId);
    },
  });

  const BackIcon = isRTL ? ArrowRightOutlined : ArrowLeftOutlined;

  if (!valid) {
    return (
      <Card className="surface-card">
        <Result
          icon={<FileSearchOutlined style={{ color: 'var(--app-primary)' }} />}
          title={t('patient.review.noData')}
          subTitle={t('patient.review.noDataHint')}
          extra={
            <Flex gap={8} wrap justify="center">
              <Button type="primary" onClick={() => navigate('/doctors')}>{t('patient.common.browseDoctors')}</Button>
              <Button onClick={() => navigate('/my-appointments')}>{t('patient.confirmation.viewAppointments')}</Button>
            </Flex>
          }
        />
      </Card>
    );
  }

  const slotTaken = booking.error?.response?.status === 409;
  const changeSlot = () => navigate('/appointments/book', { state: { doctorId, date, time, reason } });

  return (
    <>
      <PageHeader icon={<FileSearchOutlined />} title={t('patient.review.title')} subtitle={t('patient.review.subtitle')} />
      <BookingSteps current={1} />

      <Flex vertical gap={24} style={{ maxWidth: 820, margin: '0 auto' }}>
        <Card className="surface-card">
          <Flex vertical gap={20}>
            {doctorQuery.isPending ? (
              <Skeleton avatar active paragraph={{ rows: 1 }} />
            ) : doctor ? (
              <Flex align="center" gap={16} wrap>
                <DoctorAvatar person={doctor} size={64} />
                <Flex vertical style={{ minWidth: 0 }}>
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>{t('patient.review.selectedSpecialist')}</Typography.Text>
                  <Typography.Title level={4} style={{ margin: 0 }}>{doctorName(doctor)}</Typography.Title>
                  <Typography.Text type="secondary">{specialtyName(doctor.specialisation)}</Typography.Text>
                  {doctor.clinic?.slug && (
                    <Link to={clinicPath(doctor.clinic)} className="booking-clinic">
                      <MedicineBoxOutlined aria-hidden="true" /> {clinicText(doctor.clinic)}
                    </Link>
                  )}
                </Flex>
                {doctor.consultationFee ? (
                  <Flex vertical align="flex-end" style={{ marginInlineStart: 'auto' }}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('patient.booking.consultationFee')}</Typography.Text>
                    <Typography.Text strong className="text-ltr">{formatCurrency(doctor.consultationFee)}</Typography.Text>
                  </Flex>
                ) : null}
              </Flex>
            ) : (
              <Alert type="warning" showIcon title={t('patient.review.doctorLoadError')} />
            )}

            <div className="review-grid">
              <div className="info-box">
                <Flex justify="space-between" align="center" gap={8}>
                  <span className="icon-text" style={{ color: 'var(--app-primary)', fontWeight: 600 }}>
                    <CalendarOutlined />{t('patient.review.dateTime')}
                  </span>
                  <Button type="link" size="small" icon={<EditOutlined />} onClick={changeSlot}>
                    {t('patient.review.change')}
                  </Button>
                </Flex>
                <Typography.Text strong style={{ display: 'block', marginTop: 4 }}>
                  {f.day(date, 'dddd, D MMMM YYYY')}
                </Typography.Text>
                <Typography.Text type="secondary" dir="ltr">{formatTime(time)}</Typography.Text>
              </div>
              <div className="info-box">
                <span className="icon-text" style={{ color: 'var(--app-primary)', fontWeight: 600 }}>
                  <FileTextOutlined />{t('patient.review.reason')}
                </span>
                <Typography.Paragraph style={{ margin: '4px 0 0' }} ellipsis={{ rows: 3 }}>
                  {reason.trim() || <Typography.Text type="secondary" italic>{t('patient.common.notProvided')}</Typography.Text>}
                </Typography.Paragraph>
              </div>
            </div>

            <div>
              <label htmlFor="review-reason" style={{ display: 'block', fontWeight: 600, marginBottom: 8 }}>
                {t('patient.review.editReason')}
              </label>
              <Input.TextArea
                id="review-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t('patient.booking.reasonPlaceholder')}
                autoSize={{ minRows: 3, maxRows: 8 }}
                disabled={booking.isPending}
              />
            </div>

            <PayAtClinicNotice />

            {booking.isError && (
              <Alert
                type="error"
                showIcon
                title={slotTaken ? t('patient.review.slotTaken') : t('patient.review.bookingFailed')}
                description={getErrorMessage(booking.error, t('patient.review.error'))}
                action={
                  slotTaken && (
                    <Button size="small" onClick={changeSlot}>{t('patient.review.chooseAnother')}</Button>
                  )
                }
              />
            )}
          </Flex>
        </Card>

        <Flex gap={12} wrap>
          <Button size="large" icon={<BackIcon />} style={{ flex: '1 1 160px' }} disabled={booking.isPending} onClick={() => navigate(-1)}>
            {t('common.actions.back')}
          </Button>
          <Button
            type="primary"
            size="large"
            icon={<CheckOutlined />}
            style={{ flex: '1 1 160px' }}
            loading={booking.isPending}
            onClick={() => booking.mutate()}
          >
            {t('patient.review.confirm')}
          </Button>
        </Flex>
      </Flex>
    </>
  );
}
