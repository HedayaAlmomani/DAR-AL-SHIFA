import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Col, Flex, Input, Row, Typography } from 'antd';
import {
  AppstoreOutlined, ArrowLeftOutlined, ArrowRightOutlined, CalendarFilled, CalendarOutlined, RobotOutlined,
  SafetyCertificateFilled, SearchOutlined, StarFilled, UpOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';
import SectionHeading from '../../components/public/SectionHeading';
import DoctorRail from '../../components/public/DoctorRail';
import HowItWorks from '../../components/public/HowItWorks';
import FaqSection from '../../components/public/FaqSection';
import CtaBanner from '../../components/public/CtaBanner';
import { specialtyMeta } from '../../components/public/specialties';
import { useSpecialties } from '../../hooks/useSpecialties';
import { doctorsSearchLink, specialtyLink } from '../../components/public/links';
import { useAllDoctors } from '../../components/public/usePublicDoctors';
import heroImg from '../../assets/DoctorHero.png';
import faqImg from '../../assets/public/FAQ.png';
import urologyImg from '../../assets/public/Urology.png';
import orthopedicImg from '../../assets/public/Orthopedic.png';
import cardiologyImg from '../../assets/public/Cardiologist.png';
import generalImg from '../../assets/public/Dentist.jpg';
import neurologyImg from '../../assets/public/Neurology.png';
import pediatricsImg from '../../assets/public/Pediatrist.png';
import '../../components/public/public.css';

// The six photo tiles of the original page, each opening the doctors list filtered by its specialisation.
const FEATURED = [
  { value: 'Urology', img: urologyImg },
  { value: 'Orthopedics', img: orthopedicImg },
  { value: 'Cardiology', img: cardiologyImg },
  { value: 'General Practice', img: generalImg },
  { value: 'Neurology', img: neurologyImg },
  { value: 'Pediatrics', img: pediatricsImg },
];
const FEATURED_VALUES = FEATURED.map((f) => f.value);
const POPULAR = ['Cardiology', 'Dermatology', 'Pediatrics', 'Neurology'];

// Hides a built-in speciality once the list has loaded without it (an admin removed it).
const offered = (specialties, value) => !specialties.isSuccess || specialties.has(value);

function Hero() {
  const { t } = useTranslation();
  const specialties = useSpecialties();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const { data: doctors, isSuccess } = useAllDoctors();

  const submitSearch = (e) => {
    e.preventDefault();
    navigate(doctorsSearchLink(query));
  };

  return (
    <section className="pub-hero">
      <div className="site-container">
        <Row gutter={[48, 40]} align="middle">
          <Col xs={24} lg={13}>
            <span className="pub-pill">
              <span className="pub-pill__icon"><SafetyCertificateFilled /></span>
              {t('public.home.hero.badge', { app: t('common.appName') })}
            </span>
            <Typography.Title level={1} className="pub-hero__title">
              <span className="pub-gradient-text">{t('public.home.hero.titleLine1')}</span>
              <span>{t('public.home.hero.titleLine2')}</span>
            </Typography.Title>
            <p className="pub-hero__lead">{t('public.home.hero.lead')}</p>

            <form className="pub-search" role="search" onSubmit={submitSearch}>
              <Input
                variant="borderless"
                size="large"
                prefix={<SearchOutlined />}
                placeholder={t('public.home.hero.searchPlaceholder')}
                aria-label={t('public.home.hero.searchPlaceholder')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                allowClear
              />
              <Button type="primary" htmlType="submit" size="large" shape="round">
                {t('common.actions.search')}
              </Button>
            </form>

            <Flex gap={8} wrap align="center" className="pub-popular">
              <span>{t('public.home.hero.popular')}</span>
              {POPULAR.filter((value) => offered(specialties, value)).map((value) => (
                <Link key={value} to={specialtyLink(value)}>{specialties.label(value)}</Link>
              ))}
            </Flex>

            <Flex gap={12} wrap style={{ marginTop: 28 }}>
              <Button type="primary" size="large" shape="round" icon={<CalendarOutlined />} onClick={() => navigate('/doctors')}>
                {t('public.home.hero.book')}
              </Button>
              <Button size="large" shape="round" icon={<RobotOutlined />} onClick={() => navigate('/symptom-checker')}>
                {t('public.home.hero.checkSymptoms')}
              </Button>
            </Flex>

            <Flex className="pub-trust" gap={20} align="center" wrap>
              <div>
                <div className="pub-trust__value">{isSuccess ? doctors.length : '—'}</div>
                <div className="pub-trust__label">{t('public.home.hero.statDoctors')}</div>
              </div>
              <span className="pub-trust__divider" />
              <div>
                <div className="pub-trust__value">{specialties.isSuccess ? specialties.specialties.length : '—'}</div>
                <div className="pub-trust__label">{t('public.home.hero.statSpecialties')}</div>
              </div>
              <span className="pub-trust__divider" />
              <div>
                <div className="pub-trust__value text-ltr">24/7</div>
                <div className="pub-trust__label">{t('public.home.hero.statBooking')}</div>
              </div>
            </Flex>
          </Col>

          <Col xs={0} md={24} lg={11}>
            <div className="pub-hero__visual">
              <span className="pub-hero__ring" />
              <span className="pub-hero__blob" />
              <div className="pub-hero__media">
                <img src={heroImg} alt={t('public.home.hero.imageAlt')} className="pub-hero__img" fetchPriority="high" />
              </div>
              <div className="pub-float pub-float--a">
                <span className="pub-icon-box pub-icon-box--sm pub-icon-box--gradient"><SafetyCertificateFilled /></span>
                <div><strong>{t('public.home.hero.floatVerified')}</strong><span>{t('public.home.hero.floatVerifiedText')}</span></div>
              </div>
              <div className="pub-float pub-float--b">
                <span className="pub-icon-box pub-icon-box--sm"><CalendarFilled /></span>
                <div><strong>{t('public.home.hero.floatBooking')}</strong><span>{t('public.home.hero.floatBookingText')}</span></div>
              </div>
              <div className="pub-float pub-float--c">
                <StarFilled style={{ color: '#f59e0b' }} />
                <strong>{t('public.home.hero.floatReviews')}</strong>
              </div>
            </div>
          </Col>
        </Row>
      </div>
    </section>
  );
}

function Specialties() {
  const { t } = useTranslation();
  const { isRTL } = useLanguage();
  const specialties = useSpecialties();
  const specialtyName = specialties.label;
  const [showAll, setShowAll] = useState(false);
  const featured = FEATURED.filter(({ value }) => offered(specialties, value));
  // Every other speciality in the admins' list, including ones they added.
  const more = specialties.specialties
    .filter((s) => !FEATURED_VALUES.includes(s.name))
    .map((s) => ({ value: s.name, ...specialtyMeta(s.name) }));
  const Arrow = isRTL ? ArrowLeftOutlined : ArrowRightOutlined;

  return (
    <section className="pub-section pub-section--alt" aria-labelledby="home-specialties">
      <div className="site-container">
        <SectionHeading
          eyebrow={t('public.home.specialties.eyebrow')}
          title={<span id="home-specialties">{t('public.home.specialties.title')}</span>}
          subtitle={t('public.home.specialties.subtitle')}
        />
        <Row gutter={[16, 16]}>
          {featured.map(({ value, img }) => {
            const { icon: Icon, color } = specialtyMeta(value);
            return (
              <Col key={value} xs={12} sm={8} lg={4}>
                <Link
                  to={specialtyLink(value)}
                  className="pub-spec-tile"
                  style={{ '--spec': color }}
                  aria-label={t('public.home.specialties.tileLabel', { specialty: specialtyName(value) })}
                >
                  <img src={img} alt="" loading="lazy" />
                  <span className="pub-spec-tile__body">
                    <span className="pub-spec-tile__icon"><Icon aria-hidden="true" /></span>
                    <span className="pub-spec-tile__name">{specialtyName(value)}</span>
                    <span className="pub-spec-tile__cta">{t('public.home.specialties.findDoctors')} <Arrow aria-hidden="true" /></span>
                  </span>
                </Link>
              </Col>
            );
          })}
        </Row>

        {showAll && (
          <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
            {more.map((spec) => {
              const Icon = spec.icon;
              return (
                <Col key={spec.value} xs={12} sm={8}>
                  <Link to={specialtyLink(spec.value)} className="pub-spec-chip" style={{ '--spec': spec.color }}>
                    <span className="pub-spec-chip__icon"><Icon aria-hidden="true" /></span>
                    <span className="pub-spec-chip__name">{specialtyName(spec.value)}</span>
                  </Link>
                </Col>
              );
            })}
          </Row>
        )}

        <Flex justify="center" style={{ marginTop: 28 }}>
          <Button
            size="large"
            shape="round"
            icon={showAll ? <UpOutlined /> : <AppstoreOutlined />}
            aria-expanded={showAll}
            onClick={() => setShowAll((v) => !v)}
          >
            {showAll ? t('public.home.specialties.showLess') : t('public.home.specialties.showAll')}
          </Button>
        </Flex>
      </div>
    </section>
  );
}

export default function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="pub-page">
      <Hero />
      <Specialties />

      <section className="pub-section">
        <div className="site-container">
          <SectionHeading
            eyebrow={t('public.doctorsSection.eyebrow')}
            title={t('public.doctorsSection.title')}
            subtitle={t('public.doctorsSection.subtitle')}
          />
          <DoctorRail />
        </div>
      </section>

      <section className="pub-section pub-section--alt">
        <div className="site-container">
          <HowItWorks />
        </div>
      </section>

      <section className="pub-section">
        <div className="site-container">
          <FaqSection image={faqImg} />
        </div>
      </section>

      <section className="pub-section" style={{ paddingTop: 0 }}>
        <div className="site-container">
          <CtaBanner
            title={t('public.home.cta.title', { app: t('common.appName') })}
            text={t('public.home.cta.text')}
            actions={
              <>
                <Button size="large" shape="round" className="pub-btn-light" icon={<CalendarOutlined />} onClick={() => navigate('/doctors')}>
                  {t('public.home.cta.findDoctor')}
                </Button>
                <Button size="large" shape="round" className="pub-btn-ghost-light" icon={<RobotOutlined />} onClick={() => navigate('/symptom-checker')}>
                  {t('public.home.cta.checkSymptoms')}
                </Button>
              </>
            }
          />
        </div>
      </section>
    </div>
  );
}
