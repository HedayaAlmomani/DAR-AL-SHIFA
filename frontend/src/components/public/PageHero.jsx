import { Link } from 'react-router-dom';
import { Breadcrumb, Typography } from 'antd';
import { HomeOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import './public.css';

/**
 * Title band for inner public pages: breadcrumb (Home › ... › current), title, subtitle
 * and optional extra content such as a search box.
 * crumbs: [{ title, to? }] after "Home"; the last one is the current page.
 */
export default function PageHero({ title, subtitle, crumbs = [], children }) {
  const { t } = useTranslation();
  const items = [
    { title: <Link to="/"><HomeOutlined /> {t('common.nav.home')}</Link> },
    ...crumbs.map((c) => ({ title: c.to ? <Link to={c.to}>{c.title}</Link> : c.title })),
  ];

  return (
    <section className="pub-page-hero">
      <div className="site-container">
        <Breadcrumb items={items} />
        <Typography.Title level={1} className="pub-page-hero__title">{title}</Typography.Title>
        {subtitle && <p className="pub-page-hero__subtitle">{subtitle}</p>}
        {children}
      </div>
    </section>
  );
}
