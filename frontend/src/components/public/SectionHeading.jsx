import { Typography } from 'antd';
import './public.css';

// Eyebrow + title + subtitle used at the top of every public section.
export default function SectionHeading({ eyebrow, title, subtitle, align = 'center', level = 2, extra }) {
  const centered = align === 'center';
  return (
    <div className={`pub-heading${centered ? ' pub-heading--center' : ''}`}>
      {eyebrow && <span className="section-eyebrow">{eyebrow}</span>}
      <Typography.Title level={level} className="pub-heading__title">{title}</Typography.Title>
      {subtitle && <p className="pub-heading__subtitle">{subtitle}</p>}
      {extra}
    </div>
  );
}
