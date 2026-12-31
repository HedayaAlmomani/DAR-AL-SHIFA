import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { App, Button, Card, Col, Flex, Input, Result, Row, Typography } from 'antd';
import { ArrowLeftOutlined, ArrowRightOutlined, CalendarOutlined, MedicineBoxOutlined, ShopOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import ErrorState from '../../components/common/ErrorState';
import PageHeader from '../../components/common/PageHeader';
import SlotPicker from '../../components/booking/SlotPicker';
import BookingDoctorCard from '../../components/patient/BookingDoctorCard';
import BookingSteps from '../../components/patient/BookingSteps';
import { appointmentDay } from '../../components/patient/appointmentRules';
import { usePatientFormat } from '../../components/patient/usePatientFormat';
import { useLanguage } from '../../hooks/useLanguage';
import { doctorKeys, doctorsApi } from '../../services/doctors';
import { toLocalDateStr } from '../../utils/booking';
import { formatCurrency } from '../../utils/format';
import '../../components/patient/patient.css';

// Accepts the new state ({ date: 'YYYY-MM-DD', time }) and the original page's
// ({ selectedDay: { dateObj }, selectedSlot }).
function initialSlot(state) {
  const date = state?.date
    ? appointmentDay(state.date)
    : state?.selectedDay?.dateObj
      ? toLocalDateStr(state.selectedDay.dateObj)
      : null;
  return { date: date || null, time: date ? state?.time || state?.selectedSlot || null : null };
}

export default function AppointmentBookingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const { message } = App.useApp();
  const { isRTL } = useLanguage();
  const f = usePatientFormat();

  const state = location.state || {};
  const rawId = Number(params.get('doctorId') ?? state.doctorId);
  const doctorId = Number.isInteger(rawId) && rawId > 0 ? rawId : null;

  const [slot, setSlot] = useState(() => initialSlot(state));
  const [reason, setReason] = useState(state.reason || '');

  const doctorQuery = useQuery({
    queryKey: doctorKeys.detail(doctorId),
    queryFn: () => doctorsApi.get(doctorId),
    enabled: !!doctorId,
    select: (data) => data?.doctor ?? null,
  });

  const BackIcon = isRTL ? ArrowRightOutlined : ArrowLeftOutlined;
  const NextIcon = isRTL ? ArrowLeftOutlined : ArrowRightOutlined;

  if (!doctorId || doctorQuery.error?.response?.status === 404 || (doctorQuery.isSuccess && !doctorQuery.data)) {
    return (
      <Card className="surface-card">
        <Result
          icon={<MedicineBoxOutlined style={{ color: 'var(--app-primary)' }} />}
          title={doctorId ? t('patient.booking.doctorNotFound') : t('patient.booking.noDoctorTitle')}
          subTitle={t('patient.booking.noDoctorText')}
          extra={
            <Button type="primary" onClick={() => navigate('/doctors')}>{t('patient.common.browseDoctors')}</Button>
          }
        />
      </Card>
    );
  }

  if (doctorQuery.isError) {
    return (
      <Card className="surface-card">
        <ErrorState error={doctorQuery.error} onRetry={() => doctorQuery.refetch()} />
      </Card>
    );
  }

  const doctor = doctorQuery.data;

  const handleContinue = () => {
    if (!slot.date) {
      message.warning(t('patient.booking.selectDate'));
      return;
    }
    if (!slot.time) {
      message.warning(t('patient.booking.selectTime'));
      return;
    }
    navigate('/appointments/review', {
      state: { doctorId, date: slot.date, time: slot.time, reason },
    });
  };

  return (
    <>
      <PageHeader icon={<CalendarOutlined />} title={t('patient.booking.title')} subtitle={t('patient.booking.subtitle')} />
      <BookingSteps current={0} />

      <Row gutter={[24, 24]}>
        <Col xs={24} lg={16}>
          <Flex vertical gap={24}>
            <BookingDoctorCard doctor={doctor} loading={doctorQuery.isPending} />

            <Card className="surface-card" title={t('patient.booking.chooseSlot')}>
              {doctorQuery.isPending ? null : <SlotPicker doctorId={doctorId} value={slot} onChange={setSlot} />}
            </Card>

            <Card className="surface-card" title={t('patient.booking.reasonTitle')}>
              <Input.TextArea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t('patient.booking.reasonPlaceholder')}
                aria-label={t('patient.booking.reasonTitle')}
                autoSize={{ minRows: 4, maxRows: 8 }}
              />
              <Typography.Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                {t('patient.booking.reasonHint')}
              </Typography.Text>
            </Card>
          </Flex>
        </Col>

        <Col xs={24} lg={8}>
          <Card className="surface-card booking-summary" title={t('patient.booking.summary')}>
            <div className="booking-summary__row">
              <Typography.Text type="secondary">{t('patient.common.date')}</Typography.Text>
              <Typography.Text strong>{slot.date ? f.day(slot.date, 'ddd, D MMM YYYY') : '—'}</Typography.Text>
            </div>
            <div className="booking-summary__row">
              <Typography.Text type="secondary">{t('patient.common.time')}</Typography.Text>
              <Typography.Text strong dir="ltr">{slot.time || '—'}</Typography.Text>
            </div>
            {doctor?.consultationFee ? (
              <div className="booking-summary__row">
                <Typography.Text type="secondary">{t('patient.booking.consultationFee')}</Typography.Text>
                <Flex vertical align="flex-end">
                  <Typography.Text strong className="text-ltr">{formatCurrency(doctor.consultationFee)}</Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('patient.booking.dueAtVisit')}</Typography.Text>
                </Flex>
              </div>
            ) : null}
            <div className="booking-summary__row" data-testid="booking-payment-row">
              <Typography.Text type="secondary">{t('patient.booking.payment')}</Typography.Text>
              <Typography.Text strong>
                <ShopOutlined style={{ color: 'var(--app-secondary)', marginInlineEnd: 6 }} />
                {t('patient.booking.payAtClinic')}
              </Typography.Text>
            </div>
            {!slot.time && (
              <Typography.Text type="secondary" style={{ display: 'block', margin: '8px 0 0', fontSize: 12 }}>
                {t('patient.booking.noSlotSelected')}
              </Typography.Text>
            )}
            <Flex vertical gap={10} style={{ marginTop: 18 }}>
              <Button type="primary" size="large" block icon={<NextIcon />} iconPlacement="end" onClick={handleContinue}>
                {t('patient.booking.continue')}
              </Button>
              <Button size="large" block icon={<BackIcon />} onClick={() => navigate(-1)}>
                {t('common.actions.back')}
              </Button>
            </Flex>
          </Card>
        </Col>
      </Row>
    </>
  );
}
