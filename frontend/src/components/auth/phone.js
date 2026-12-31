// Country dialling codes for the phone field. Names come from Intl.DisplayNames,
// so they follow the app language without translation keys.
export const DEFAULT_PHONE_COUNTRY = 'LK'; // the original sign-up form defaulted to Sri Lanka

export const PHONE_COUNTRIES = [
  ['LK', '94'], ['IN', '91'], ['PK', '92'], ['BD', '880'], ['NP', '977'], ['MV', '960'],
  ['AE', '971'], ['SA', '966'], ['QA', '974'], ['KW', '965'], ['BH', '973'], ['OM', '968'],
  ['JO', '962'], ['LB', '961'], ['SY', '963'], ['IQ', '964'], ['PS', '970'], ['EG', '20'],
  ['LY', '218'], ['TN', '216'], ['DZ', '213'], ['MA', '212'], ['SD', '249'], ['YE', '967'],
  ['TR', '90'], ['IR', '98'], ['US', '1'], ['CA', '1'], ['GB', '44'], ['IE', '353'],
  ['FR', '33'], ['DE', '49'], ['IT', '39'], ['ES', '34'], ['PT', '351'], ['NL', '31'],
  ['BE', '32'], ['CH', '41'], ['AT', '43'], ['SE', '46'], ['NO', '47'], ['DK', '45'],
  ['FI', '358'], ['PL', '48'], ['GR', '30'], ['RU', '7'], ['UA', '380'], ['AU', '61'],
  ['NZ', '64'], ['SG', '65'], ['MY', '60'], ['ID', '62'], ['TH', '66'], ['PH', '63'],
  ['VN', '84'], ['CN', '86'], ['HK', '852'], ['JP', '81'], ['KR', '82'], ['ZA', '27'],
  ['NG', '234'], ['KE', '254'], ['BR', '55'], ['MX', '52'], ['AR', '54'],
].map(([code, dial]) => ({ code, dial }));

export const dialCodeOf = (country) => PHONE_COUNTRIES.find((c) => c.code === country)?.dial ?? '';

// National digits only, without the trunk "0" people often type (0771234567 -> 771234567).
export const nationalDigits = (number = '') => String(number).replace(/\D/g, '').replace(/^0+/, '');

// { country: 'LK', number: '077 123 4567' } -> "+94771234567" (what the backend stores).
export function toInternationalPhone(phone) {
  const digits = nationalDigits(phone?.number);
  if (!digits) return '';
  return `+${dialCodeOf(phone?.country || DEFAULT_PHONE_COUNTRY)}${digits}`;
}

// Form rule: the backend only needs a non-empty phone; also keep it to a plausible length.
export const phoneValidator = (t) => ({
  validator(_, value) {
    const digits = nationalDigits(value?.number);
    if (!digits) return Promise.reject(new Error(t('auth.validation.phoneRequired')));
    const total = digits.length + dialCodeOf(value?.country || DEFAULT_PHONE_COUNTRY).length;
    if (digits.length < 6 || total > 15) return Promise.reject(new Error(t('auth.validation.phoneInvalid')));
    return Promise.resolve();
  },
});

export function countryName(code, language) {
  try {
    return new Intl.DisplayNames([language], { type: 'region' }).of(code) || code;
  } catch {
    return code;
  }
}
