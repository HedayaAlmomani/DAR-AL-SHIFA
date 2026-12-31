import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import HomePage from '../../pages/public/HomePage';
import { doctorsApi } from '../../services/doctors';
import { renderWithProviders } from '../renderWithProviders';
import { mockDoctors } from './fixtures';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({ ...(await importOriginal()), useNavigate: () => mockNavigate }));
vi.mock('../../services/doctors', async (importOriginal) => ({
  ...(await importOriginal()),
  doctorsApi: { list: vi.fn(), get: vi.fn(), availability: vi.fn(), bookedSlots: vi.fn() },
}));

const renderPage = () => renderWithProviders(<HomePage />, { route: '/' });

describe('HomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doctorsApi.list.mockResolvedValue({ success: true, doctors: mockDoctors });
  });

  it('shows the hero with the brand, search and main actions', async () => {
    renderPage();
    expect(screen.getByText('Trusted online healthcare with Dar Al Shifa')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Search Doctor/ })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search doctors by name or specialty')).toBeInTheDocument();
    // Real number of approved doctors once the list arrives.
    expect(await screen.findByText('Verified doctors', { selector: '.pub-trust__label' })).toBeInTheDocument();
    expect(await screen.findByText('3', { selector: '.pub-trust__value' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Book Appointment/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors');
    fireEvent.click(screen.getAllByRole('button', { name: /Check your symptoms/ })[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/symptom-checker');
  });

  it('searches the doctors list with ?search=', () => {
    renderPage();
    fireEvent.change(screen.getByPlaceholderText('Search doctors by name or specialty'), { target: { value: 'smith' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors?search=smith');
  });

  it('an empty search opens the full list', () => {
    renderPage();
    fireEvent.submit(screen.getByRole('search'));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors');
  });

  it('specialty tiles link to the doctors list filtered with ?specialisation=', () => {
    renderPage();
    expect(screen.getByLabelText('Find Cardiology doctors')).toHaveAttribute('href', '/doctors?specialisation=Cardiology');
    expect(screen.getByLabelText('Find Orthopedics doctors')).toHaveAttribute('href', '/doctors?specialisation=Orthopedics');
    expect(screen.getByLabelText('Find General Practice doctors')).toHaveAttribute('href', '/doctors?specialisation=General+Practice');
  });

  it('See All Specialities reveals the other specialities and Show Less hides them', async () => {
    renderPage();
    expect(screen.queryByText('Oncology')).toBeNull();
    fireEvent.click(screen.getByText('See All Specialities'));
    // The list comes from the API (GET /specialties).
    expect((await screen.findByText('Oncology')).closest('a')).toHaveAttribute('href', '/doctors?specialisation=Oncology');
    fireEvent.click(screen.getByText('Show Less'));
    expect(screen.queryByText('Oncology')).toBeNull();
  });

  it('lists real doctors, best rated first, each opening its profile', async () => {
    renderPage();
    expect(await screen.findByText('Dr. Mark Lee')).toBeInTheDocument();
    const names = screen.getAllByRole('heading', { level: 5 }).map((h) => h.textContent).filter((n) => n.startsWith('Dr. '));
    expect(names).toEqual(['Dr. Mark Lee', 'Dr. Jane Doe', 'Dr. John Smith']);
    expect(screen.getByText('5.0 (1)')).toBeInTheDocument();
    expect(screen.getAllByText('No reviews yet').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Dr\. Jane Doe/ })[0]).toHaveAttribute('href', '/doctors/2');
    fireEvent.click(screen.getByRole('button', { name: /View All Doctors/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors');
  });

  it('shows an empty message when there are no doctors', async () => {
    doctorsApi.list.mockResolvedValue({ success: true, doctors: [] });
    renderPage();
    expect(await screen.findByText('No doctors available at the moment.')).toBeInTheDocument();
  });

  it('offers a retry when the doctors cannot be loaded', async () => {
    doctorsApi.list.mockRejectedValueOnce(new Error('Network Error'));
    renderPage();
    expect(await screen.findByText("We couldn't load the doctors right now.")).toBeInTheDocument();
    doctorsApi.list.mockResolvedValueOnce({ success: true, doctors: mockDoctors });
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(await screen.findByText('Dr. Mark Lee')).toBeInTheDocument();
  });

  it('has the how-it-works steps and a working FAQ', async () => {
    renderPage();
    expect(screen.getByText('4 easy steps to get your solution')).toBeInTheDocument();
    expect(screen.getByText('Schedule Appointment')).toBeInTheDocument();
    expect(screen.getByText('Frequently Asked Questions')).toBeInTheDocument();
    // First answer open by default, the others open on click.
    expect(screen.getByText(/Simply visit our website/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Can I book for family members?'));
    expect(await screen.findByText(/book appointments for dependents/)).toBeInTheDocument();
  });
});
