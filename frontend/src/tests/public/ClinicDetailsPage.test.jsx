import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import ClinicDetailsPage from '../../pages/public/ClinicDetailsPage';
import { clinicsApi } from '../../services/clinics';
import i18n from '../../i18n/config';
import { renderWithProviders } from '../renderWithProviders';
import { mockClinicDoctors, mockClinics } from './fixtures';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({ ...(await importOriginal()), useNavigate: () => mockNavigate }));
vi.mock('../../services/clinics', async (importOriginal) => ({
  ...(await importOriginal()),
  clinicsApi: { list: vi.fn(), get: vi.fn() },
}));

const clinic = mockClinics[0];
const renderPage = (session) =>
  renderWithProviders(<ClinicDetailsPage />, { route: `/clinics/${clinic.slug}`, path: '/clinics/:slug', session });
const doctorNames = () => screen.getAllByRole('heading', { level: 5 }).map((h) => h.textContent);
const patient = { role: 'patient', user: { firstName: 'Pat' } };

describe('ClinicDetailsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clinicsApi.get.mockResolvedValue({ success: true, clinic, doctors: mockClinicDoctors });
  });

  it("shows the clinic's details and contact information", async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 2, name: clinic.name })).toBeInTheDocument();
    expect(clinicsApi.get).toHaveBeenCalledWith('amman-family-health');
    expect(screen.getByText('A family practice for every age.')).toBeInTheDocument();
    expect(screen.getByText('Main Street, Amman')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+962 79 000 1001' })).toHaveAttribute('href', 'tel:+962790001001');
    expect(screen.getByRole('link', { name: 'info@amman-family.test' })).toHaveAttribute('href', 'mailto:info@amman-family.test');
    expect(screen.getByText('4 doctors')).toBeInTheDocument();
    expect(screen.getByText('4.8 (4)')).toBeInTheDocument();
    // Breadcrumb leads back to the clinic list.
    expect(screen.getByRole('link', { name: 'Clinics' })).toHaveAttribute('href', '/clinics');
  });

  it("lists only this clinic's doctors, without repeating the clinic on each card", async () => {
    renderPage();
    await screen.findByText('Dr. John Smith');
    expect(doctorNames()).toEqual(['Dr. John Smith', 'Dr. Mark Lee', 'Dr. Dina Haddad']);
    expect(screen.getByRole('heading', { name: `Doctors at ${clinic.name}` })).toBeInTheDocument();
    expect(screen.queryAllByRole('link', { name: clinic.name })).toHaveLength(0);
  });

  it('filters the doctors by specialty', async () => {
    renderPage();
    await screen.findByText('Dr. John Smith');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pediatrics' }));
    await waitFor(() => expect(doctorNames()).toEqual(['Dr. Dina Haddad']));
    fireEvent.click(screen.getByRole('checkbox', { name: 'All specialities' }));
    await waitFor(() => expect(doctorNames()).toHaveLength(3));
  });

  it('sends a signed-out visitor to log in before booking, then back to the doctor', async () => {
    renderPage();
    await screen.findByText('Dr. Dina Haddad');
    const card = screen.getByText('Dr. Dina Haddad').closest('article');
    fireEvent.click(within(card).getByRole('button', { name: /Book Now/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/login', { state: { from: '/doctors/4' } });
  });

  it("takes a patient to the doctor's booking page, remembering the clinic", async () => {
    renderPage(patient);
    await screen.findByText('Dr. Dina Haddad');
    const card = screen.getByText('Dr. Dina Haddad').closest('article');
    fireEvent.click(within(card).getByRole('button', { name: /Book Now/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors/4', { state: { fromClinic: 'amman-family-health' } });
  });

  it('shows "not found" for an unknown or inactive clinic', async () => {
    clinicsApi.get.mockRejectedValue({ response: { status: 404 } });
    renderPage();
    expect(await screen.findByText('Clinic not found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to clinics' }));
    expect(mockNavigate).toHaveBeenCalledWith('/clinics');
  });

  it('says so when the clinic has no doctors taking bookings', async () => {
    clinicsApi.get.mockResolvedValue({ success: true, clinic: { ...clinic, doctorCount: 0, specialisations: [] }, doctors: [] });
    renderPage();
    expect(await screen.findByText('This clinic has no doctors taking bookings right now.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all doctors' })).toHaveAttribute('href', '/doctors');
  });

  it('renders in Arabic with the Arabic clinic text', async () => {
    await i18n.changeLanguage('ar');
    try {
      renderPage();
      expect(await screen.findByRole('heading', { level: 2, name: 'مركز عمّان لصحة العائلة' })).toBeInTheDocument();
      expect(screen.getByText('الشارع الرئيسي، عمّان')).toBeInTheDocument();
      expect(screen.getByText('عيادة عائلية لجميع الأعمار.')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'أطباء مركز عمّان لصحة العائلة' })).toBeInTheDocument();
      expect(screen.getByText('4 أطباء')).toBeInTheDocument();
      await waitFor(() => expect(document.documentElement.dir).toBe('rtl'));
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});
