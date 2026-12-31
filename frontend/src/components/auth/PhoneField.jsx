import { useMemo } from 'react';
import { Flex, Input, Select, Space, theme } from 'antd';
import { PhoneOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';
import { DEFAULT_PHONE_COUNTRY, PHONE_COUNTRIES, countryName, dialCodeOf } from './phone';

// Country code + national number, used as a Form.Item control.
// value: { country: 'LK', number: '771234567' }; turn it into "+94771234567" with toInternationalPhone().
export default function PhoneField({ id, value, onChange, status, disabled, placeholder }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { token } = theme.useToken();
  const country = value?.country || DEFAULT_PHONE_COUNTRY;
  const number = value?.number ?? '';

  const options = useMemo(
    () =>
      PHONE_COUNTRIES.map((c) => {
        const name = countryName(c.code, language);
        return { value: c.code, dial: c.dial, name, label: `${name} +${c.dial}` };
      }).sort((a, b) => a.name.localeCompare(b.name, language)),
    [language]
  );

  const emit = (next) => onChange?.({ country, number, ...next });

  const filterOption = (input, option) => {
    const query = input.trim().toLowerCase();
    const digits = query.replace(/\D/g, '');
    return option.name.toLowerCase().includes(query) || (!!digits && option.dial.startsWith(digits));
  };

  return (
    <Space.Compact block>
      <Select
        aria-label={t('auth.fields.countryCode')}
        value={country}
        onChange={(code) => emit({ country: code })}
        options={options}
        showSearch={{ filterOption }}
        labelRender={() => <span className="text-ltr">+{dialCodeOf(country)}</span>}
        optionRender={(option) => (
          <Flex justify="space-between" gap={12}>
            <span>{option.data.name}</span>
            <span className="text-ltr" style={{ color: token.colorTextSecondary }}>+{option.data.dial}</span>
          </Flex>
        )}
        popupMatchSelectWidth={280}
        style={{ width: 108, flexShrink: 0 }}
        status={status}
        disabled={disabled}
      />
      <Input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        dir="ltr"
        value={number}
        onChange={(e) => emit({ number: e.target.value })}
        placeholder={placeholder}
        prefix={<PhoneOutlined style={{ color: token.colorTextTertiary }} />}
        status={status}
        disabled={disabled}
      />
    </Space.Compact>
  );
}
