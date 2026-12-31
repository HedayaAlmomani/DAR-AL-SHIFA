import { Col, Collapse, Row } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import SectionHeading from './SectionHeading';
import './public.css';

const FAQS = [
  { key: 'book', label: 'public.faq.items.book.q', answer: 'public.faq.items.book.a' },
  { key: 'specific', label: 'public.faq.items.specific.q', answer: 'public.faq.items.specific.a' },
  { key: 'cancel', label: 'public.faq.items.cancel.q', answer: 'public.faq.items.cancel.a' },
  { key: 'late', label: 'public.faq.items.late.q', answer: 'public.faq.items.late.a' },
  { key: 'family', label: 'public.faq.items.family.q', answer: 'public.faq.items.family.a' },
];

// Frequently asked questions (same five questions as the original home and about pages).
export default function FaqSection({ image, photo = false }) {
  const { t } = useTranslation();
  const items = FAQS.map((faq) => ({
    key: faq.key,
    className: 'pub-faq__item',
    label: t(faq.label),
    children: <p className="pub-muted" style={{ margin: 0, lineHeight: 1.75 }}>{t(faq.answer)}</p>,
  }));

  return (
    <Row gutter={[48, 32]} align="middle" className="pub-faq">
      <Col xs={24} md={11}>
        <img src={image} alt={t('public.faq.imageAlt')} className={`pub-faq__img${photo ? ' pub-faq__img--photo' : ''}`} loading="lazy" />
      </Col>
      <Col xs={24} md={13}>
        <SectionHeading align="start" eyebrow={t('public.faq.eyebrow')} title={t('public.faq.title')} subtitle={t('public.faq.subtitle')} />
        <Collapse
          accordion
          bordered={false}
          defaultActiveKey={['book']}
          expandIconPlacement="end"
          expandIcon={({ isActive }) => (
            <span className={`pub-faq__plus${isActive ? ' is-open' : ''}`}><PlusOutlined /></span>
          )}
          items={items}
        />
      </Col>
    </Row>
  );
}
