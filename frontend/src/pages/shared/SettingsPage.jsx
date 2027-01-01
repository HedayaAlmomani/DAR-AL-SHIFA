import { App, Button, Card, Col, ColorPicker, ConfigProvider, Flex, Row, Tag, Typography } from 'antd';
import {
  BgColorsOutlined, CheckCircleFilled, CheckOutlined, GlobalOutlined, MoonOutlined, SettingOutlined, SunOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import { COLOR_PRESETS } from '../../stores/themeStore';
import { useAppTheme } from '../../hooks/useAppTheme';
import { useLanguage } from '../../hooks/useLanguage';
import { COMPACT_THEME } from '../../theme/compactTheme';
import '../../components/common/settings.css';

function Section({ icon, title, hint, extra, children }) {
  return (
    <section className="settings__section">
      <div className="settings__section-head">
        <span className="settings__section-icon" aria-hidden="true">{icon}</span>
        <div style={{ minWidth: 0 }}>
          <Typography.Title level={5}>{title}</Typography.Title>
          <Typography.Text type="secondary" className="settings__section-hint">{hint}</Typography.Text>
        </div>
      </div>
      {extra}
      {children && <div className="settings__section-body">{children}</div>}
    </section>
  );
}

function Choice({ active, icon, label, sub, onClick }) {
  return (
    <button type="button" className={`settings__choice${active ? ' is-active' : ''}`} aria-pressed={active} onClick={onClick}>
      <span className="settings__choice-icon" aria-hidden="true">{icon}</span>
      <span className="settings__choice-text">
        <span className="settings__choice-label">{label}</span>
        {sub && <span className="settings__choice-sub">{sub}</span>}
      </span>
      {active && <CheckCircleFilled className="settings__choice-check" aria-hidden="true" />}
    </button>
  );
}

function ColorField({ label, hint, value, onChange }) {
  const { t } = useTranslation();
  return (
    <div>
      <div className="settings__color-head">
        <span className="settings__color-dot" style={{ background: value }} aria-hidden="true" />
        <Typography.Text className="settings__color-label">{label}</Typography.Text>
        <Typography.Text type="secondary" className="settings__color-hint">{hint}</Typography.Text>
      </div>
      <div className="settings__swatches">
        {COLOR_PRESETS.map((c) => {
          const active = value.toLowerCase() === c;
          return (
            <button
              key={c}
              type="button"
              aria-label={c}
              aria-pressed={active}
              className={`settings__swatch${active ? ' is-active' : ''}`}
              style={{ background: c }}
              onClick={() => onChange(c)}
            >
              {active && <CheckOutlined aria-hidden="true" />}
            </button>
          );
        })}
        <ColorPicker
          size="small"
          value={value}
          onChangeComplete={(c) => onChange(c.toHexString())}
          showText={() => t('settings.custom')}
          disabledAlpha
        />
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { isDark, setIsDark, primaryColor, secondaryColor, setPrimaryColor, setSecondaryColor, resetColors } = useAppTheme();
  const { language, setLanguage } = useLanguage();
  const saved = () => message.success(t('settings.saved'));

  const modes = [
    { key: false, icon: <SunOutlined />, label: t('settings.light') },
    { key: true, icon: <MoonOutlined />, label: t('settings.dark') },
  ];
  const languages = [
    { key: 'en', icon: 'A', label: 'English', sub: 'LTR' },
    { key: 'ar', icon: 'ع', label: 'العربية', sub: 'RTL' },
  ];

  return (
    <ConfigProvider theme={COMPACT_THEME}>
      <div className="settings">
        <PageHeader icon={<SettingOutlined />} title={t('settings.title')} subtitle={t('settings.subtitle')} />
        <Row gutter={[12, 12]}>
          <Col xs={24} lg={16}>
            <Card className="surface-card settings__list">
              <Section
                icon={<SunOutlined />}
                title={t('settings.appearance')}
                hint={t('settings.appearanceHint')}
                extra={
                  <div className="settings__choices">
                    {modes.map((m) => (
                      <Choice
                        key={String(m.key)}
                        active={isDark === m.key}
                        icon={m.icon}
                        label={m.label}
                        onClick={() => { setIsDark(m.key); saved(); }}
                      />
                    ))}
                  </div>
                }
              />

              <Section
                icon={<GlobalOutlined />}
                title={t('settings.language')}
                hint={t('settings.languageHint')}
                extra={
                  <div className="settings__choices">
                    {languages.map((l) => (
                      <Choice
                        key={l.key}
                        active={language === l.key}
                        icon={l.icon}
                        label={l.label}
                        sub={l.sub}
                        onClick={() => { setLanguage(l.key); saved(); }}
                      />
                    ))}
                  </div>
                }
              />

              <Section
                icon={<BgColorsOutlined />}
                title={t('settings.colors')}
                hint={t('settings.colorsHint')}
                extra={
                  <Button size="small" icon={<UndoOutlined />} onClick={() => { resetColors(); saved(); }}>
                    {t('settings.resetColors')}
                  </Button>
                }
              >
                <ColorField label={t('settings.primaryColor')} hint={t('settings.primaryHint')} value={primaryColor} onChange={setPrimaryColor} />
                <ColorField label={t('settings.secondaryColor')} hint={t('settings.secondaryHint')} value={secondaryColor} onChange={setSecondaryColor} />
              </Section>
            </Card>
          </Col>

          <Col xs={24} lg={8}>
            <Card className="surface-card settings__preview" title={t('settings.preview')}>
              <div className="gradient-banner settings__preview-banner">
                <Typography.Title level={5}>{t('settings.previewTitle')}</Typography.Title>
                <span className="settings__preview-text">{t('settings.previewText')}</span>
              </div>
              <Flex wrap gap={8} align="center">
                <Button type="primary" size="small">{t('settings.previewPrimary')}</Button>
                <Button size="small">{t('common.actions.cancel')}</Button>
                <Tag color={secondaryColor} variant="solid" style={{ margin: 0 }}>{t('settings.previewSecondary')}</Tag>
              </Flex>
              <Typography.Text type="secondary" className="settings__note">{t('settings.localNote')}</Typography.Text>
            </Card>
          </Col>
        </Row>
      </div>
    </ConfigProvider>
  );
}
