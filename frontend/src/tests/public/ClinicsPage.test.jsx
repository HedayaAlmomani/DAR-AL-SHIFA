import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import ClinicsPage from '../../pages/public/ClinicsPage';
import { clinicsApi } from '../../services/clinics';
import i18n from '../../i18n/config';
import { renderWithProviders } from '../renderWithProviders';
import { mockClinics } from './fixtures';

vi.mock('../../services/clinics', async (importOriginal) => ({
  ...(await importOriginal()),
  clinicsApi: { list: vi.fn(), get: vi.fn() },
}));

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.search}</div>;
}

const renderPage = (route = '/clinics') => renderWithProviders(<><ClinicsPage /><LocationProbe /></>, { route, path: '/clinics' });
const clinicNames = () => screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent);

describe('ClinicsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clinicsApi.list.mockResolvedValue({ success: true, clinics: mockClinics });
  });

  it('lists every clinic with its city, specialities, doctors and rating, without a login', async () => {
    renderPage();
    expect(await screen.findByText('Amman Family Health Center')).toBeInTheDocument();
    expect(screen.getByText('Irbid Specialty Clinics')).toBeInTheDocument();
    expect(clinicsApi.list).toHaveBeenCalledTimes(1);

    const amman = screen.getByText('Amman Family Health Center').closest('article');
    expect(within(amman).getByText('Amman')).toBeInTheDocument();
    expect(within(amman).getByText('A family practice for every age.')).toBeInTheDocument();
    expect(within(amman).getByText('4 doctors')).toBeInTheDocument();
    expect(within(amman).getByText('4.8 (4)')).toBeInTheDocument();
    // Three specialities are shown, the rest are counted.
    expect(within(amman).getByText('Cardiology')).toBeInTheDocument();
    expect(within(amman).getByText('+1 more')).toBeInTheDocument();
    expect(within(amman).getByRole('link', { name: 'View Amman Family Health Center' })).toHaveAttribute('href', '/clinics/amman-family-health');

    const irbid = screen.getByText('Irbid Specialty Clinics').closest('article');
    expect(within(irbid).getByText('1 doctor')).toBeInTheDocument();
    expect(within(irbid).getByText('No reviews yet')).toBeInTheDocument();
    expect(screen.getByText(/clinics$/)).toBeInTheDocument();
  });

  it('searches by clinic name, city or specialty and keeps the search in the URL', async () => {
    renderPage();
    await screen.findByText('Amman Family Health Center');
    const search = screen.getByPlaceholderText(/Search clinics/);

    fireEvent.change(search, { target: { value: 'neuro' } });
    await waitFor(() => expect(clinicNames()).toEqual(['Irbid Specialty Clinics']));
    expect(screen.getByTestId('location')).toHaveTextContent('?search=neuro');

    fireEvent.change(search, { target: { value: 'amman' } });
    await waitFor(() => expect(clinicNames()).toEqual(['Amman Family Health Center']));
  });

  it('filters by city from the URL and can clear it', async () => {
    renderPage('/clinics?city=Irbid');
    await waitFor(() => expect(clinicNames()).toEqual(['Irbid Specialty Clinics']));
    const tag = screen.getAllByText('Irbid').find((el) => el.closest('.ant-tag'));
    fireEvent.click(within(tag.closest('.ant-tag')).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(clinicNames()).toHaveLength(2));
    expect(screen.getByTestId('location')).toHaveTextContent('');
  });

  it('explains when nothing matches and offers to clear the filters', async () => {
    renderPage('/clinics?search=zzz');
    expect(await screen.findByText('No clinics match your search. Try another name, city or specialty.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear all filters' }));
    expect(await screen.findByText('Amman Family Health Center')).toBeInTheDocument();
  });

  it('shows an empty state when no clinic takes bookings', async () => {
    clinicsApi.list.mockResolvedValue({ success: true, clinics: [] });
    renderPage();
    expect(await screen.findByText('No Clinics Available')).toBeInTheDocument();
  });

  it('offers a retry when the clinics cannot be loaded', async () => {
    clinicsApi.list.mockRejectedValueOnce(new Error('down'));
    renderPage();
    expect(await screen.findByText('Failed to load clinics. Please try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    expect(await screen.findByText('Amman Family Health Center')).toBeInTheDocument();
  });

  it('shows Arabic clinic names in Arabic, falling back to English where none is set', async () => {
    await i18n.changeLanguage('ar');
    try {
      renderPage();
      expect(await screen.findByText('مركز عمّان لصحة العائلة')).toBeInTheDocument();
      expect(screen.getByText('عيادة عائلية لجميع الأعمار.')).toBeInTheDocument();
      expect(screen.getByText('عمّان')).toBeInTheDocument();
      // Irbid has no Arabic description: the English one is shown.
      expect(screen.getByText('Specialist care near the university.')).toBeInTheDocument();
      expect(screen.getByText('طبيب واحد')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'عياداتنا' })).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});
