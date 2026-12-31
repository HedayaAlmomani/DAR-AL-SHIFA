import { Flex, Typography, theme } from 'antd';
import { useTranslation } from 'react-i18next';
import { passwordStrength } from './authUtils';

// Five-segment meter under a password field (advisory only; the rules live in the form).
export default function PasswordStrength({ value }) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const level = passwordStrength(value);
  const levels = [
    { label: t('auth.strength.weak'), color: token.colorError, filled: 1 },
    { label: t('auth.strength.medium'), color: token.colorWarning, filled: 3 },
    { label: t('auth.strength.strong'), color: token.colorSuccess, filled: 5 },
  ];
  const current = levels[level];

  return (
    <Flex align="center" gap={10} style={{ marginTop: -8, marginBottom: 16 }} aria-live="polite">
      <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
        {t('auth.strength.label')}
      </Typography.Text>
      <Flex flex={1} gap={4} aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            style={{
              flex: 1,
              height: 6,
              borderRadius: 4,
              transition: 'background 0.2s',
              background: current && i < current.filled ? current.color : token.colorFillSecondary,
            }}
          />
        ))}
      </Flex>
      <Typography.Text strong style={{ fontSize: 12, minWidth: 52, textAlign: 'end', color: current?.color ?? token.colorTextTertiary }}>
        {current?.label ?? '—'}
      </Typography.Text>
    </Flex>
  );
}
