import { App, Button, Card, Col, ColorPicker, Flex, Row, Space, Tag, Typography } from 'antd';
import { BgColorsOutlined, CheckOutlined, GlobalOutlined, MoonOutlined, SettingOutlined, SunOutlined, UndoOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import { COLOR_PRESETS } from '../../stores/themeStore';
import { useAppTheme } from '../../hooks/useAppTheme';
import { useLanguage } from '../../hooks/useLanguage';

function ColorField({ label, hint, value, onChange }) {
  const { t } = useTranslation();
  return (
    <div>
      <Typography.Text strong>{label}</Typography.Text>
      <Typography.Paragraph type="secondary" style={{ margin: '2px 0 10px', fontSize: 13 }}>{hint}</Typography.Paragraph>
      <Flex wrap gap={8} align="center">
        {COLOR_PRESETS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={c}
            aria-pressed={value.toLowerCase() === c}
            className={`swatch${value.toLowerCase() === c ? ' is-active' : ''}`}
            style={{ background: c }}
            onClick={() => onChange(c)}
          />
        ))}
        <ColorPicker value={value} onChangeComplete={(c) => onChange(c.toHexString())} showText={() => t('settings.custom')} disabledAlpha />
      </Flex>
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
    { key: 'en', label: 'English', sub: 'LTR' },
    { key: 'ar', label: 'العربية', sub: 'RTL' },
  ];

  return (
    <div>
      <PageHeader icon={<SettingOutlined />} title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <Row gutter={[20, 20]}>
        <Col xs={24} lg={15}>
          <Space orientation="vertical" size={20} style={{ width: '100%' }}>
            <Card className="surface-card" title={<Space><SunOutlined />{t('settings.appearance')}</Space>}>
              <Typography.Paragraph type="secondary">{t('settings.appearanceHint')}</Typography.Paragraph>
              <Row gutter={12}>
                {modes.map((m) => (
                  <Col span={12} key={String(m.key)}>
                    <button type="button" className={`choice-card${isDark === m.key ? ' is-active' : ''}`} onClick={() => { setIsDark(m.key); saved(); }}>
                      <span style={{ fontSize: 20 }}>{m.icon}</span>
                      <span style={{ flex: 1, fontWeight: 500 }}>{m.label}</span>
                      {isDark === m.key && <CheckOutlined style={{ color: 'var(--app-primary)' }} />}
                    </button>
                  </Col>
                ))}
              </Row>
            </Card>

            <Card className="surface-card" title={<Space><GlobalOutlined />{t('settings.language')}</Space>}>
              <Typography.Paragraph type="secondary">{t('settings.languageHint')}</Typography.Paragraph>
              <Row gutter={12}>
                {languages.map((l) => (
                  <Col span={12} key={l.key}>
                    <button type="button" className={`choice-card${language === l.key ? ' is-active' : ''}`} onClick={() => { setLanguage(l.key); saved(); }}>
                      <span style={{ flex: 1 }}>
                        <span style={{ display: 'block', fontWeight: 600 }}>{l.label}</span>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>{l.sub}</Typography.Text>
                      </span>
                      {language === l.key && <CheckOutlined style={{ color: 'var(--app-primary)' }} />}
                    </button>
                  </Col>
                ))}
              </Row>
            </Card>

            <Card
              className="surface-card"
              title={<Space><BgColorsOutlined />{t('settings.colors')}</Space>}
              extra={<Button icon={<UndoOutlined />} onClick={() => { resetColors(); saved(); }}>{t('settings.resetColors')}</Button>}
            >
              <Typography.Paragraph type="secondary">{t('settings.colorsHint')}</Typography.Paragraph>
              <Space orientation="vertical" size={22} style={{ width: '100%' }}>
                <ColorField label={t('settings.primaryColor')} hint={t('settings.primaryHint')} value={primaryColor} onChange={setPrimaryColor} />
                <ColorField label={t('settings.secondaryColor')} hint={t('settings.secondaryHint')} value={secondaryColor} onChange={setSecondaryColor} />
              </Space>
            </Card>
          </Space>
        </Col>

        <Col xs={24} lg={9}>
          <Card className="surface-card" title={t('settings.preview')} style={{ position: 'sticky', top: 88 }}>
            <div className="gradient-banner" style={{ padding: 20, marginBottom: 16 }}>
              <Typography.Title level={5} style={{ margin: 0 }}>{t('settings.previewTitle')}</Typography.Title>
              <Typography.Text style={{ color: 'rgba(255,255,255,0.9)' }}>{t('settings.previewText')}</Typography.Text>
            </div>
            <Flex wrap gap={8} style={{ marginBottom: 16 }}>
              <Button type="primary">{t('settings.previewPrimary')}</Button>
              <Button>{t('common.actions.cancel')}</Button>
              <Tag color={secondaryColor} variant="solid" style={{ alignSelf: 'center' }}>{t('settings.previewSecondary')}</Tag>
            </Flex>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('settings.localNote')}</Typography.Text>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
