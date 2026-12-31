import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { App, Button, Card, Col, Divider, Flex, Result, Row, Skeleton, Tag, Typography } from 'antd';
import {
  BookOutlined, CalendarOutlined, CheckCircleFilled, ClockCircleOutlined, MedicineBoxOutlined, MessageOutlined,
  ReloadOutlined, TeamOutlined, TrophyOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../services/api';
import { doctorKeys, doctorsApi } from '../../services/doctors';
import { doctorName, formatCurrency } from '../../utils/format';
import { isPastSlot, slotsForDate } from '../../utils/booking';
import SlotPicker from '../../components/booking/SlotPicker';
import { useBookedSlots, useDoctorAvailability } from '../../components/booking/useDoctorSlots';
import PageHero from '../../components/public/PageHero';
import DoctorPhoto from '../../components/public/DoctorPhoto';
import RatingStars from '../../components/public/RatingStars';
import SpecialtyBadge from '../../components/public/SpecialtyBadge';
import DoctorReviews from '../../components/public/DoctorReviews';
import InfoChip from '../../components/public/InfoChip';
import { experienceYears } from '../../components/public/specialties';
import { clinicPath, useClinicText } from '../../components/public/clinicText';
import { useBookingGuard } from '../../components/public/useBookingGuard';
import '../../components/public/public.css';

export default function DoctorPublicProfilePage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = App.useApp();
  const ensurePatient = useBookingGuard();
  const clinicText = useClinicText();
  const [slot, setSlot] = useState({ date: null, time: null });

  const doctorQuery = useQuery({
    queryKey: doctorKeys.detail(id),
    queryFn: () => doctorsApi.get(id),
    select: (data) => data?.doctor ?? null,
  });
  const doctor = doctorQuery.data;

  // Same queries SlotPicker uses (shared cache): needed to disable booking on a fully booked day.
  const { data: avail } = useDoctorAvailability(id);
  const { data: bookedSlots = [] } = useBookedSlots(id, slot.date);
  const allBooked = useMemo(() => {
    if (!slot.date || !avail) return false;
    const slots = slotsForDate(avail.availability, dayjs(slot.date), avail.duration);
    return slots.length > 0 && slots.every((s) => bookedSlots.includes(s) || isPastSlot(slot.date, s));
  }, [avail, bookedSlots, slot.date]);

  const handleBook = () => {
    if (!ensurePatient(`/doctors/${id}`)) return;
    if (!slot.date) {
      message.warning(t('public.profile.selectDayFirst'));
      return;
    }
    if (!slot.time) {
      message.warning(t('public.profile.selectSlotFirst'));
      return;
    }
    navigate('/appointments/review', {
      state: { doctorId: Number(id), date: slot.date, time: slot.time, reason: '' },
    });
  };

  // Coming from a clinic page, the breadcrumb leads back to that clinic.
  const clinic = doctor?.clinic;
  const fromClinic = clinic && location.state?.fromClinic === clinic.slug;
  const crumbs = fromClinic
    ? [
        { title: t('common.nav.clinics'), to: '/clinics' },
        { title: clinicText(clinic), to: clinicPath(clinic) },
        { title: t('public.profile.title') },
      ]
    : [{ title: t('common.nav.doctors'), to: '/doctors' }, { title: t('public.profile.title') }];
  const hero = <PageHero title={t('public.profile.title')} crumbs={crumbs} />;

  if (doctorQuery.isLoading) {
    return (
      <div className="pub-page">
        {hero}
        <section className="pub-section pub-section--tight">
          <div className="site-container" role="status" aria-busy="true" aria-label={t('public.profile.loading')}>
            <Card className="surface-card" variant="borderless">
              <Flex gap={28} wrap>
                <Skeleton.Image active style={{ width: 190, height: 220 }} />
                <Skeleton active paragraph={{ rows: 5 }} style={{ flex: 1, minWidth: 220 }} />
              </Flex>
            </Card>
          </div>
        </section>
      </div>
    );
  }

  if (doctorQuery.isError || !doctor) {
    const status = doctorQuery.error?.response?.status;
    const notFound = !doctorQuery.isError || status === 404 || status === 400;
    return (
      <div className="pub-page">
        {hero}
        <section className="pub-section pub-section--tight">
          <div className="site-container">
            <Card className="surface-card" variant="borderless">
              <Result
                status={notFound ? '404' : 'warning'}
                title={t('public.profile.notFoundTitle')}
                subTitle={notFound ? t('public.profile.notFoundText') : getErrorMessage(doctorQuery.error, t('public.profile.loadFailed'))}
                extra={
                  <Flex gap={10} justify="center" wrap>
                    <Button type="primary" onClick={() => navigate('/doctors')}>{t('public.profile.backToDoctors')}</Button>
                    {!notFound && (
                      <Button icon={<ReloadOutlined />} onClick={() => doctorQuery.refetch()}>{t('common.actions.retry')}</Button>
                    )}
                  </Flex>
                }
              />
            </Card>
          </div>
        </section>
      </div>
    );
  }

  const years = experienceYears(doctor.experience);
  const hasFee = doctor.consultationFee !== null && doctor.consultationFee !== undefined && doctor.consultationFee !== '';
  const appName = t('common.appName');

  return (
    <div className="pub-page">
      {hero}

      <section className="pub-section pub-section--tight">
        <div className="site-container">
          <Row gutter={[24, 24]}>
            {/* Profile summary */}
            <Col span={24}>
              <Card className="surface-card" variant="borderless">
                <Flex gap={28} wrap>
                  <div className="pub-profile-photo">
                    <DoctorPhoto doctor={doctor} />
                  </div>
                  <Flex vertical gap={12} style={{ flex: 1, minWidth: 240 }}>
                    <span className="section-eyebrow">{t('public.profile.eyebrow')}</span>
                    <Typography.Title level={2} style={{ margin: 0 }}>{doctorName(doctor)}</Typography.Title>
                    <Flex gap={8} wrap align="center">
                      <SpecialtyBadge value={doctor.specialisation} />
                      {doctor.qualifications && <Tag style={{ marginInlineEnd: 0 }}>{doctor.qualifications}</Tag>}
                    </Flex>
                    <Flex gap={14} wrap align="center">
                      <RatingStars rating={doctor.averageRating} count={doctor.reviewCount} size={17} />
                      <Divider orientation="vertical" style={{ margin: 0 }} />
                      <span className="pub-verified"><CheckCircleFilled /> {t('public.profile.verified')}</span>
                    </Flex>
                    <Row gutter={[12, 12]} style={{ marginTop: 6 }}>
                      {clinic && (
                        <Col xs={24} sm={12} xl={8}>
                          <InfoChip
                            icon={<MedicineBoxOutlined />}
                            label={t('public.profile.clinic')}
                            value={<Link to={clinicPath(clinic)}>{clinicText(clinic)}</Link>}
                          />
                        </Col>
                      )}
                      {doctor.qualifications && (
                        <Col xs={24} sm={12} xl={8}>
                          <InfoChip icon={<BookOutlined />} label={t('public.profile.qualifications')} value={doctor.qualifications} />
                        </Col>
                      )}
                      {doctor.experience && (
                        <Col xs={24} sm={12} xl={8}>
                          <InfoChip
                            icon={<TrophyOutlined />}
                            label={t('public.profile.experience')}
                            value={years ? t('public.profile.yearsValue', { count: years }) : doctor.experience}
                          />
                        </Col>
                      )}
                      {hasFee && (
                        <Col xs={24} sm={12} xl={8}>
                          <InfoChip
                            icon={<span className="text-ltr" style={{ fontSize: 11 }}>{t('common.currency')}</span>}
                            label={t('public.profile.fee')}
                            value={<span className="text-ltr">{formatCurrency(doctor.consultationFee)}</span>}
                          />
                        </Col>
                      )}
                    </Row>
                  </Flex>
                </Flex>
              </Card>
            </Col>

            {/* Booking + CTA (first on phones, sticky on the side on desktop) */}
            <Col xs={{ span: 24, order: 1 }} lg={{ span: 9, order: 2 }}>
              <Flex vertical gap={24} className="pub-sticky">
                <Card className="surface-card" variant="borderless" id="book">
                  <span className="section-eyebrow"><CalendarOutlined /> {t('public.profile.appointmentEyebrow')}</span>
                  <Typography.Title level={4} style={{ margin: '6px 0 4px' }}>{t('public.profile.slotsTitle')}</Typography.Title>
                  <Typography.Paragraph type="secondary">{t('public.profile.slotsSubtitle')}</Typography.Paragraph>
                  <SlotPicker doctorId={id} value={slot} onChange={setSlot} />
                  <div className="pub-note" style={{ margin: '18px 0' }}>
                    <ClockCircleOutlined style={{ marginTop: 3 }} />
                    <span>{t('public.profile.note')}</span>
                  </div>
                  <Button type="primary" size="large" block icon={<CalendarOutlined />} disabled={allBooked} onClick={handleBook}>
                    {t('public.profile.book')}
                  </Button>
                </Card>

                <Card className="surface-card" variant="borderless">
                  <Typography.Title level={4} style={{ marginTop: 0 }}>
                    {t('public.profile.ctaTitleStart')} <span className="pub-gradient-text">{appName}</span> {t('public.profile.ctaTitleEnd')}
                  </Typography.Title>
                  <Typography.Paragraph type="secondary">{t('public.profile.ctaText')}</Typography.Paragraph>
                  <Flex vertical gap={10}>
                    <Button type="primary" block icon={<TeamOutlined />} onClick={() => navigate('/doctors')}>
                      {t('public.profile.meetDoctors')}
                    </Button>
                    <Button block icon={<MessageOutlined />} onClick={() => navigate('/contact')}>
                      {t('public.profile.contactUs')}
                    </Button>
                  </Flex>
                </Card>
              </Flex>
            </Col>

            {/* About, education and reviews */}
            <Col xs={{ span: 24, order: 2 }} lg={{ span: 15, order: 1 }}>
              <Flex vertical gap={24}>
                <Card className="surface-card" variant="borderless">
                  <Row gutter={[32, 24]}>
                    <Col xs={24} md={14}>
                      <Typography.Title level={4} style={{ marginTop: 0 }}>{t('public.profile.about')}</Typography.Title>
                      {doctor.bio ? (
                        <Typography.Paragraph style={{ lineHeight: 1.8, whiteSpace: 'pre-line', marginBottom: 0 }}>{doctor.bio}</Typography.Paragraph>
                      ) : (
                        <Typography.Text type="secondary">{t('public.profile.noBio')}</Typography.Text>
                      )}
                    </Col>
                    <Col xs={24} md={10}>
                      <Typography.Title level={5} style={{ marginTop: 0 }}>{t('public.profile.education')}</Typography.Title>
                      {doctor.qualifications ? (
                        <Flex gap={12} align="flex-start">
                          <span className="pub-icon-box pub-icon-box--sm"><TrophyOutlined /></span>
                          <div>
                            <Typography.Text strong style={{ display: 'block' }}>{t('public.profile.qualifications')}</Typography.Text>
                            <Typography.Text type="secondary">{doctor.qualifications}</Typography.Text>
                          </div>
                        </Flex>
                      ) : (
                        <Typography.Text type="secondary">{t('public.profile.noEducation')}</Typography.Text>
                      )}
                    </Col>
                  </Row>
                </Card>

                <DoctorReviews doctorId={id} />
              </Flex>
            </Col>
          </Row>
        </div>
      </section>
    </div>
  );
}
