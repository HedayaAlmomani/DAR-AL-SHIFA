import { Col, Row, Typography } from 'antd';
import { CalendarOutlined, IdcardOutlined, MedicineBoxOutlined, SearchOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import SectionHeading from './SectionHeading';
import './public.css';

// The "How it works - 4 easy steps" banner of the original home page, rebuilt as
// real (translatable) content instead of a picture with English text in it.
const STEPS = [
  { key: 'search', icon: <SearchOutlined />, title: 'public.howItWorks.search.title', text: 'public.howItWorks.search.text' },
  { key: 'profile', icon: <IdcardOutlined />, title: 'public.howItWorks.profile.title', text: 'public.howItWorks.profile.text' },
  { key: 'schedule', icon: <CalendarOutlined />, title: 'public.howItWorks.schedule.title', text: 'public.howItWorks.schedule.text' },
  { key: 'solution', icon: <MedicineBoxOutlined />, title: 'public.howItWorks.solution.title', text: 'public.howItWorks.solution.text' },
];

export default function HowItWorks() {
  const { t } = useTranslation();
  return (
    <Row gutter={[40, 32]} align="middle">
      <Col xs={24} lg={8}>
        <SectionHeading
          align="start"
          eyebrow={t('public.howItWorks.eyebrow')}
          title={t('public.howItWorks.title')}
          subtitle={t('public.howItWorks.subtitle')}
        />
      </Col>
      <Col xs={24} lg={16}>
        <Row gutter={[20, 20]}>
          {STEPS.map((step, i) => (
            <Col key={step.key} xs={24} sm={12}>
              <div className="pub-step">
                <span className="pub-step__num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <span className="pub-icon-box">{step.icon}</span>
                <Typography.Title level={5}>{t(step.title)}</Typography.Title>
                <Typography.Paragraph type="secondary" style={{ margin: 0 }}>{t(step.text)}</Typography.Paragraph>
              </div>
            </Col>
          ))}
        </Row>
      </Col>
    </Row>
  );
}
