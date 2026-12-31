import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { useSpecialties } from '../../hooks/useSpecialties';
import { specialtiesApi } from '../../services/specialties';
import i18n from '../../i18n/config';
import { renderWithProviders } from '../renderWithProviders';

// Shows what the hook gives for some names once the list has loaded.
function Probe({ names }) {
  const { label, options, isSuccess } = useSpecialties();
  if (!isSuccess) return null;
  return (
    <div>
      <ul>{names.map((n) => <li key={n} data-testid={n}>{label(n)}</li>)}</ul>
      <span data-testid="options">{options.map((o) => `${o.value}=${o.label}`).join('|')}</span>
    </div>
  );
}

const LIST = [
  { id: 2, name: 'Cardiology', nameAr: 'القلب والأوعية', doctorCount: 2 },
  { id: 16, name: 'Endocrinology', nameAr: null, doctorCount: 0 },
];

const renderProbe = async (names) => {
  renderWithProviders(<Probe names={names} />);
  await screen.findByTestId('options');
};

describe('useSpecialties', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    specialtiesApi.list.mockResolvedValueOnce({ success: true, specialties: LIST });
  });

  it('builds the dropdown options from the API, English values with English labels', async () => {
    await renderProbe([]);
    expect(screen.getByTestId('options')).toHaveTextContent('Cardiology=Cardiology|Endocrinology=Endocrinology');
    expect(specialtiesApi.list).toHaveBeenCalledTimes(1);
  });

  it('uses the Arabic name admins set, the English name when there is none, and built-in names otherwise', async () => {
    await i18n.changeLanguage('ar');
    try {
      await renderProbe(['Cardiology', 'Endocrinology', 'Neurology', 'Sports Medicine']);
      // The admins' Arabic name wins over the built-in translation (أمراض القلب).
      expect(screen.getByTestId('Cardiology')).toHaveTextContent('القلب والأوعية');
      expect(screen.getByTestId('Endocrinology')).toHaveTextContent('Endocrinology');
      // Not in the list: a default speciality keeps its built-in translation, anything else shows as it is.
      expect(screen.getByTestId('Neurology')).toHaveTextContent('طب الأعصاب');
      expect(screen.getByTestId('Sports Medicine')).toHaveTextContent('Sports Medicine');
      // Options are sorted by the name shown, in Arabic order.
      const shown = screen.getByTestId('options').textContent.split('|');
      expect(shown).toHaveLength(2);
      expect(shown).toContain('Cardiology=القلب والأوعية');
      const labels = shown.map((o) => o.split('=')[1]);
      expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'ar')));
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});
