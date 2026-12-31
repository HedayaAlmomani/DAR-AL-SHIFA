import { CONTACT_PHONE } from '../../components/public/contact';
import { useNavigate } from 'react-router-dom';
import { Button, Col, Row, Typography } from 'antd';
import {
  ClockCircleOutlined, ExperimentOutlined, MessageOutlined, PhoneOutlined, PlusOutlined, SafetyCertificateFilled,
  TeamOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHero from '../../components/public/PageHero';
import SectionHeading from '../../components/public/SectionHeading';
import DoctorRail from '../../components/public/DoctorRail';
import FaqSection from '../../components/public/FaqSection';
import CtaBanner from '../../components/public/CtaBanner';
import aboutImg1 from '../../assets/public/about-1.jpg';
import aboutImg2 from '../../assets/public/about-2.jpg';
import aboutImg3 from '../../assets/public/about-3.jpg';
import faqImg from '../../assets/public/faq-consult.jpg';
import '../../components/public/public.css';

const EMERGENCY_PHONE = CONTACT_PHONE;

const FEATURES = [
  { key: 'staff', icon: <TeamOutlined />, title: 'public.about.features.staff.title', text: 'public.about.features.staff.text' },
  { key: 'service', icon: <ClockCircleOutlined />, title: 'public.about.features.service.title', text: 'public.about.features.service.text' },
  { key: 'lab', icon: <ExperimentOutlined />, title: 'public.about.features.lab.title', text: 'public.about.features.lab.text' },
  { key: 'consult', icon: <MessageOutlined />, title: 'public.about.features.consult.title', text: 'public.about.features.consult.text' },
];

export default function AboutPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const appName = t('common.appName');

  return (
    <div className="pub-page">
      <PageHero title={t('public.about.title')} subtitle={t('public.about.subtitle')} crumbs={[{ title: t('public.about.title') }]} />

      {/* About the company */}
      <section className="pub-section pub-section--alt">
        <div className="site-container">
          <Row gutter={[56, 40]} align="middle">
            <Col xs={24} lg={11}>
              <div className="pub-collage">
                <div className="pub-collage__col">
                  <img src={aboutImg1} alt={t('public.about.images.team')} className="pub-collage__a" loading="lazy" />
                  <img src={aboutImg2} alt={t('public.about.images.doctor')} className="pub-collage__b" loading="lazy" />
                </div>
                <div className="pub-collage__col">
                  <div className="pub-collage__badge">
                    <SafetyCertificateFilled style={{ fontSize: 28 }} />
                    <span>{t('public.about.verifiedDoctors')}</span>
                  </div>
                  <img src={aboutImg3} alt={t('public.about.images.consultation')} className="pub-collage__c" loading="lazy" />
                </div>
              </div>
            </Col>
            <Col xs={24} lg={13}>
              <span className="section-eyebrow">{t('public.about.company.eyebrow')}</span>
              <Typography.Title level={2} className="pub-heading__title">
                {t('public.about.company.title')} <PlusOutlined style={{ color: 'var(--app-primary)', fontSize: '0.7em' }} />
              </Typography.Title>
              <Typography.Paragraph className="pub-muted" style={{ fontSize: 16, lineHeight: 1.85 }}>
                {t('public.about.company.p1', { app: appName })}
              </Typography.Paragraph>
              <Typography.Paragraph className="pub-muted" style={{ fontSize: 16, lineHeight: 1.85, marginBottom: 28 }}>
                {t('public.about.company.p2', { app: appName })}
              </Typography.Paragraph>
              <div className="pub-emergency">
                <span className="pub-emergency__icon"><PhoneOutlined /></span>
                <div>
                  <Typography.Text type="secondary" style={{ display: 'block' }}>{t('public.about.emergency')}</Typography.Text>
                  <a href={`tel:${EMERGENCY_PHONE.replace(/\s/g, '')}`} dir="ltr">{EMERGENCY_PHONE}</a>
                </div>
              </div>
            </Col>
          </Row>
        </div>
      </section>

      {/* Why choose us */}
      <section className="pub-section">
        <div className="site-container">
          <SectionHeading
            eyebrow={t('public.about.features.eyebrow')}
            title={<>{t('public.about.features.title')} <PlusOutlined style={{ color: 'var(--app-primary)', fontSize: '0.7em' }} /></>}
            subtitle={t('public.about.features.subtitle', { app: appName })}
          />
          <Row gutter={[24, 24]}>
            {FEATURES.map((f) => (
              <Col key={f.key} xs={24} sm={12} lg={6}>
                <div className="pub-feature">
                  <span className="pub-icon-box">{f.icon}</span>
                  <Typography.Title level={5}>{t(f.title)}</Typography.Title>
                  <Typography.Paragraph type="secondary" style={{ margin: 0 }}>{t(f.text)}</Typography.Paragraph>
                </div>
              </Col>
            ))}
          </Row>
        </div>
      </section>

      {/* Call to action */}
      <section className="pub-section" style={{ paddingTop: 0 }}>
        <div className="site-container">
          <CtaBanner
            title={t('public.about.cta.title', { app: appName })}
            text={t('public.about.cta.text')}
            actions={
              <Button size="large" shape="round" className="pub-btn-light" icon={<MessageOutlined />} onClick={() => navigate('/contact')}>
                {t('public.about.cta.contact')}
              </Button>
            }
          />
        </div>
      </section>

      {/* Doctors */}
      <section className="pub-section pub-section--alt">
        <div className="site-container">
          <SectionHeading
            eyebrow={t('public.doctorsSection.eyebrow')}
            title={t('public.doctorsSection.title')}
            subtitle={t('public.doctorsSection.subtitle')}
          />
          <DoctorRail />
        </div>
      </section>

      {/* FAQ */}
      <section className="pub-section">
        <div className="site-container">
          <FaqSection image={faqImg} photo />
        </div>
      </section>
    </div>
  );
}
