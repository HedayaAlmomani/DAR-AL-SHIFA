import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Col, Empty, Flex, Result, Row, Skeleton, Tag, Typography } from 'antd';
import {
  EnvironmentOutlined, MailOutlined, MedicineBoxOutlined, PhoneOutlined, ReloadOutlined, TeamOutlined,
} from '@ant-design/icons';
import { Trans, useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../services/api';
import { clinicKeys, clinicsApi } from '../../services/clinics';
import PageHero from '../../components/public/PageHero';
import DoctorCard from '../../components/public/DoctorCard';
import InfoChip from '../../components/public/InfoChip';
import RatingStars from '../../components/public/RatingStars';
import SectionHeading from '../../components/public/SectionHeading';
import { useClinicText } from '../../components/public/clinicText';
import { cityLabel } from '../../components/public/cities';
import { useBookingGuard } from '../../components/public/useBookingGuard';
import '../../components/public/public.css';
import { useSpecialtyLabel } from '../../hooks/useSpecialties';

export default function ClinicDetailsPage() {
  const { slug } = useParams();
  const { t } = useTranslation();
  const specialtyName = useSpecialtyLabel();
  const navigate = useNavigate();
  const text = useClinicText();
  const ensurePatient = useBookingGuard();
  const [specialty, setSpecialty] = useState('');

  const query = useQuery({
    queryKey: clinicKeys.detail(slug),
    queryFn: () => clinicsApi.get(slug),
    retry: (count, error) => error?.response?.status !== 404 && count < 2,
  });
  const clinic = query.data?.clinic;
  const doctors = useMemo(() => query.data?.doctors ?? [], [query.data]);

  const shown = useMemo(
    () => (specialty ? doctors.filter((d) => d.specialisation === specialty) : doctors),
    [doctors, specialty]
  );

  // Booking goes through the doctor's page, where the patient picks a time. The
  // server books the visit into the doctor's own clinic.
  const handleBook = (doc) => {
    const path = `/doctors/${doc.id}`;
    if (ensurePatient(path)) navigate(path, { state: { fromClinic: clinic?.slug } });
  };

  const name = text(clinic, 'name');
  const crumbs = [{ title: t('common.nav.clinics'), to: '/clinics' }, { title: name || t('public.clinic.title') }];

  if (query.isLoading) {
    return (
      <div className="pub-page">
        <PageHero title={t('public.clinic.title')} crumbs={crumbs} />
        <section className="pub-section pub-section--tight">
          <div className="site-container" role="status" aria-busy="true" aria-label={t('public.clinic.loading')}>
            <Card className="surface-card" variant="borderless">
              <Skeleton avatar active paragraph={{ rows: 4 }} />
            </Card>
          </div>
        </section>
      </div>
    );
  }

  if (query.isError || !clinic) {
    const status = query.error?.response?.status;
    const notFound = !query.isError || status === 404;
    return (
      <div className="pub-page">
        <PageHero title={t('public.clinic.title')} crumbs={crumbs} />
        <section className="pub-section pub-section--tight">
          <div className="site-container">
            <Card className="surface-card" variant="borderless">
              <Result
                status={notFound ? '404' : 'warning'}
                title={t('public.clinic.notFoundTitle')}
                subTitle={notFound ? t('public.clinic.notFoundText') : getErrorMessage(query.error, t('public.clinic.loadFailed'))}
                extra={
                  <Flex gap={10} justify="center" wrap>
                    <Button type="primary" onClick={() => navigate('/clinics')}>{t('public.clinic.backToClinics')}</Button>
                    {!notFound && (
                      <Button icon={<ReloadOutlined />} onClick={() => query.refetch()}>{t('common.actions.retry')}</Button>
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

  const city = cityLabel(t, clinic.city);
  const address = text(clinic, 'address');
  const description = text(clinic, 'description');
  const specialties = clinic.specialisations ?? [];

  const facts = [
    address && { key: 'address', icon: <EnvironmentOutlined />, label: t('public.clinic.address'), value: address },
    clinic.phone && {
      key: 'phone',
      icon: <PhoneOutlined />,
      label: t('public.clinic.phone'),
      value: <a href={`tel:${clinic.phone.replace(/\s/g, '')}`} dir="ltr">{clinic.phone}</a>,
    },
    clinic.email && {
      key: 'email',
      icon: <MailOutlined />,
      label: t('public.clinic.email'),
      value: <a href={`mailto:${clinic.email}`} dir="ltr">{clinic.email}</a>,
    },
    {
      key: 'doctors',
      icon: <TeamOutlined />,
      label: t('public.clinic.doctorsLabel'),
      value: t('public.clinicCard.doctors', { count: clinic.doctorCount ?? doctors.length }),
    },
  ].filter(Boolean);

  return (
    <div className="pub-page">
      <PageHero title={t('public.clinic.title')} crumbs={crumbs} />

      <section className="pub-section pub-section--tight">
        <div className="site-container">
          <Card className="surface-card" variant="borderless">
            <Flex gap={24} wrap>
              <span className="pub-icon-box pub-icon-box--gradient pub-clinic-hero__icon" aria-hidden="true">
                <MedicineBoxOutlined />
              </span>
              <Flex vertical gap={12} style={{ flex: 1, minWidth: 240 }}>
                <span className="section-eyebrow">{t('public.clinic.eyebrow')}</span>
                <Typography.Title level={2} style={{ margin: 0 }}>{name}</Typography.Title>
                {city && (
                  <span className="pub-clinic-card__city" style={{ marginTop: -6 }}>
                    <EnvironmentOutlined aria-hidden="true" /> {city}
                  </span>
                )}
                <RatingStars rating={clinic.averageRating} count={clinic.reviewCount} size={17} />
                {description && <Typography.Paragraph style={{ margin: 0, maxWidth: 760 }}>{description}</Typography.Paragraph>}
                <Row gutter={[12, 12]} style={{ marginTop: 6 }}>
                  {facts.map((f) => (
                    <Col key={f.key} xs={24} sm={12} xl={6}>
                      <InfoChip icon={f.icon} label={f.label} value={f.value} />
                    </Col>
                  ))}
                </Row>
              </Flex>
            </Flex>
          </Card>
        </div>
      </section>

      <section className="pub-section pub-section--tight" aria-labelledby="clinic-doctors">
        <div className="site-container">
          <SectionHeading
            align="start"
            level={3}
            eyebrow={t('public.clinic.doctorsEyebrow')}
            title={<span id="clinic-doctors">{t('public.clinic.doctorsTitle', { name })}</span>}
            subtitle={t('public.clinic.doctorsSubtitle')}
          />

          {specialties.length > 1 && (
            <Flex gap={8} wrap style={{ marginBottom: 20 }} role="group" aria-label={t('public.clinic.specialities')}>
              <Tag.CheckableTag checked={!specialty} onChange={() => setSpecialty('')} className="pub-clinic-filter">
                {t('public.clinic.allSpecialities')}
              </Tag.CheckableTag>
              {specialties.map((s) => (
                <Tag.CheckableTag
                  key={s}
                  checked={specialty === s}
                  onChange={(checked) => setSpecialty(checked ? s : '')}
                  className="pub-clinic-filter"
                >
                  {specialtyName(s)}
                </Tag.CheckableTag>
              ))}
            </Flex>
          )}

          <Typography.Text className="pub-results-count" style={{ display: 'block', marginBottom: 16 }}>
            <Trans i18nKey="public.doctors.showing" count={shown.length} components={{ b: <b /> }} />
          </Typography.Text>

          {shown.length === 0 ? (
            <Card className="surface-card" variant="borderless">
              <Empty
                style={{ padding: '32px 0' }}
                description={specialty ? t('public.clinic.noDoctorsFiltered') : t('public.clinic.noDoctors')}
              >
                {specialty ? (
                  <Button type="primary" onClick={() => setSpecialty('')}>{t('public.clinic.allSpecialities')}</Button>
                ) : (
                  <Link to="/doctors">{t('public.clinic.browseAllDoctors')}</Link>
                )}
              </Empty>
            </Card>
          ) : (
            <Row gutter={[24, 24]}>
              {shown.map((doc) => (
                <Col key={doc.id} xs={24} sm={12} lg={8} xl={6}>
                  <DoctorCard doctor={doc} onBook={handleBook} showClinic={false} />
                </Col>
              ))}
            </Row>
          )}
        </div>
      </section>
    </div>
  );
}
