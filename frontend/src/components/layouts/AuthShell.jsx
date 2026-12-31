import { Link } from 'react-router-dom';
import { Card, Divider, Typography } from 'antd';
import {
  CalendarOutlined, GiftOutlined, HeartOutlined, SafetyCertificateOutlined, SearchOutlined, TeamOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import Logo from '../common/Logo';
import LanguageSwitcher from '../common/LanguageSwitcher';
import ThemeToggle from '../common/ThemeToggle';
import heroImg from '../../assets/LoginDoctor.png';
import '../auth/loginPage.css';

// What the brand panel says: patients and doctors see the care message, clinic
// admins and clinics signing up see what the platform does for a clinic.
const BRAND = {
  care: {
    copy: 'auth.login',
    features: [
      { key: 'booking', icon: <CalendarOutlined /> },
      { key: 'trusted', icon: <SafetyCertificateOutlined /> },
      { key: 'tracking', icon: <HeartOutlined /> },
    ],
  },
  clinic: {
    copy: 'auth.shell.clinic',
    features: [
      { key: 'listing', icon: <SearchOutlined /> },
      { key: 'team', icon: <TeamOutlined /> },
      { key: 'trial', icon: <GiftOutlined /> },
    ],
  },
};

// Bottom-left brand wave with a heartbeat outline (decorative).
function BrandWave() {
  return (
    <svg className="login-split__wave" viewBox="0 0 900 360" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="login-wave" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--app-secondary)', stopOpacity: 0.9 }} />
          <stop offset="1" style={{ stopColor: 'var(--app-primary)', stopOpacity: 0.75 }} />
        </linearGradient>
      </defs>
      <path d="M0 120 C 180 40, 360 60, 520 170 S 800 330, 900 360 L 0 360 Z" fill="url(#login-wave)" />
      <path d="M0 175 C 160 110, 330 130, 470 220 S 720 350, 820 360 L 0 360 Z" fill="url(#login-wave)" opacity="0.55" />
      <g className="login-split__wave-heart" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M150 330 C 90 290, 60 255, 60 220 a 40 40 0 0 1 90 -20 a 40 40 0 0 1 90 20 c 0 35 -30 70 -90 110 Z" />
        <path d="M40 260 h 55 l 18 -30 l 22 55 l 18 -40 l 12 15 h 70" />
      </g>
    </svg>
  );
}

/**
 * Split-screen frame shared by every sign-in, sign-up and password page: brand
 * panel on one side (hidden on small screens), the form card centred on the other.
 *
 * title, subtitle, eyebrow - card heading (eyebrow is the small label above the title)
 * icon     - optional status icon under the logo (e.g. a tick on "done" screens)
 * prompt   - line under the form, e.g. "Already have an account? Log in"
 * more     - line after a divider at the bottom of the card, for the other account types
 * footer   - line under the card, before "Back to home"
 * width    - card width
 * wide     - give the form more of the screen (default: cards wider than 600px); keep it
 *            set across the steps of one form so the layout does not jump between them
 * audience - 'care' (patients and doctors) or 'clinic' (clinic admins and new clinics)
 */
export default function AuthShell({
  title, subtitle, eyebrow, icon, children, prompt, more, footer, width = 440, wide = width > 600, audience = 'care',
}) {
  const { t } = useTranslation();
  const brand = BRAND[audience] ?? BRAND.care;

  return (
    <div className={`login-split${wide ? ' login-split--wide' : ''}`}>
      <span className="login-split__blob" aria-hidden="true" />
      <BrandWave />

      <aside className="login-split__brand">
        <div className="login-split__brand-logo">
          <Logo size={40} />
          <span className="login-split__tagline">{t('common.tagline')}</span>
        </div>

        <div className="login-split__copy">
          <Typography.Title level={1} className="login-split__headline">{t(`${brand.copy}.heroTitle`)}</Typography.Title>
          <p className="login-split__lead">{t(`${brand.copy}.heroText`)}</p>
          <ul className="login-split__features">
            {brand.features.map((f) => (
              <li key={f.key} className="login-split__feature">
                <span className="login-split__feature-icon" aria-hidden="true">{f.icon}</span>
                <span>
                  <span className="login-split__feature-title">{t(`${brand.copy}.features.${f.key}.title`)}</span>
                  <span className="login-split__feature-text">{t(`${brand.copy}.features.${f.key}.text`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <img src={heroImg} alt="" className="login-split__img" />
      </aside>

      <main className="login-split__main">
        <div className="login-split__topbar">
          <div className="login-split__controls">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>

        <div className="login-split__center">
          <div className="login-split__card-wrap" style={{ maxWidth: width }}>
            <Card className="login-card" variant="borderless">
              <div className="login-card__brand"><Logo size={34} /></div>
              {icon && <div className="login-card__icon">{icon}</div>}
              {eyebrow && <span className="login-card__eyebrow">{eyebrow}</span>}
              <Typography.Title level={2} className="login-card__title">{title}</Typography.Title>
              {subtitle && <div className="login-card__subtitle">{subtitle}</div>}

              {children}

              {prompt && <p className="login-card__signup">{prompt}</p>}
              {more && (
                <>
                  <Divider className="login-card__divider" />
                  <p className="login-card__doctor">{more}</p>
                </>
              )}
            </Card>

            <div className="login-split__footer">
              {footer && (
                <>
                  {footer}
                  <span className="login-split__footer-sep" aria-hidden="true">·</span>
                </>
              )}
              <Link to="/">{t('common.actions.goHome')}</Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
