import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import DoctorsPage from '../../pages/public/DoctorsPage';
import { doctorsApi } from '../../services/doctors';
import { renderWithProviders } from '../renderWithProviders';
import { mockDesktopScreen, mockDoctors } from './fixtures';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({ ...(await importOriginal()), useNavigate: () => mockNavigate }));
vi.mock('../../services/doctors', async (importOriginal) => ({
  ...(await importOriginal()),
  doctorsApi: { list: vi.fn(), get: vi.fn(), availability: vi.fn(), bookedSlots: vi.fn() },
}));

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.search}</div>;
}

const renderPage = (route = '/doctors', session) =>
  renderWithProviders(<><DoctorsPage /><LocationProbe /></>, { route, path: '/doctors', session });

const doctorNames = () => screen.getAllByRole('heading', { level: 5 }).map((h) => h.textContent).filter((n) => n.startsWith('Dr. '));

describe('DoctorsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doctorsApi.list.mockResolvedValue({ success: true, doctors: mockDoctors });
  });

  it('loads every doctor from the public API without a login and shows the cards', async () => {
    renderPage();
    expect(await screen.findByText('Dr. John Smith')).toBeInTheDocument();
    expect(screen.getByText('Dr. Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('Dr. Mark Lee')).toBeInTheDocument();
    expect(doctorsApi.list).toHaveBeenCalledTimes(1);
    expect(doctorsApi.list).toHaveBeenCalledWith();
    expect(screen.getAllByText('Cardiology').length).toBeGreaterThan(0);
    expect(screen.getByText('+10 years')).toBeInTheDocument();
    expect(screen.getByText('+8 years')).toBeInTheDocument();
    expect(screen.getAllByText('Available')).toHaveLength(3);
    expect(screen.getAllByRole('button', { name: /Book Now/i })).toHaveLength(3);
    expect(screen.getByText('4.5 (2)')).toBeInTheDocument();
    expect(screen.getByText('Rs. 2,500.00')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Dr\. John Smith/ })[0]).toHaveAttribute('href', '/doctors/1');
  });

  it('shows the number of doctors found', async () => {
    renderPage();
    await screen.findByText('Dr. John Smith');
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText(/doctors for you/)).toBeInTheDocument();
  });

  it('filters by name as you type, keeps the search in the URL and offers to clear it', async () => {
    renderPage();
    await screen.findByText('Dr. John Smith');
    fireEvent.change(screen.getByPlaceholderText(/Search for doctors by name/i), { target: { value: 'Jane' } });
    await waitFor(() => expect(screen.queryByText('Dr. John Smith')).toBeNull());
    expect(screen.getByText('Dr. Jane Doe')).toBeInTheDocument();
    expect(screen.getByTestId('location').textContent).toContain('search=Jane');

    fireEvent.change(screen.getByPlaceholderText(/Search for doctors by name/i), { target: { value: 'zzznomatch' } });
    expect(await screen.findByText('No Doctors Available')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear all filters' }));
    expect(await screen.findByText('Dr. John Smith')).toBeInTheDocument();
    expect(screen.getByTestId('location').textContent).toBe('');
  });

  it('reads ?search= and ?specialisation= from the URL (links from the home page)', async () => {
    const { unmount } = renderPage('/doctors?search=Mark');
    expect(await screen.findByText('Dr. Mark Lee')).toBeInTheDocument();
    expect(screen.queryByText('Dr. John Smith')).toBeNull();
    expect(screen.getByPlaceholderText(/Search for doctors by name/i)).toHaveValue('Mark');
    unmount();

    renderPage('/doctors?specialisation=Neurology');
    expect(await screen.findByText('Dr. Jane Doe')).toBeInTheDocument();
    expect(screen.queryByText('Dr. John Smith')).toBeNull();
    expect(screen.queryByText('Dr. Mark Lee')).toBeNull();
  });

  it('shows the empty state when the API returns no doctors', async () => {
    doctorsApi.list.mockResolvedValue({ success: true, doctors: [] });
    renderPage();
    expect(await screen.findByText('No Doctors Available')).toBeInTheDocument();
    expect(screen.getByText(/no active doctors available/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear all filters' })).toBeNull();
  });

  it('shows an error with a retry button when loading fails', async () => {
    doctorsApi.list.mockRejectedValueOnce(new Error('Network Error'));
    renderPage();
    expect(await screen.findByText('Failed to load doctors. Please try again.')).toBeInTheDocument();
    doctorsApi.list.mockResolvedValueOnce({ success: true, doctors: mockDoctors });
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));
    expect(await screen.findByText('Dr. John Smith')).toBeInTheDocument();
  });

  it('paginates 10 doctors per page', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      id: i + 1, firstName: `Doctor${i + 1}`, lastName: 'Test', specialisation: 'Cardiology', profilePhoto: '',
      experience: '5 years', consultationFee: 1000,
    }));
    doctorsApi.list.mockResolvedValue({ success: true, doctors: many });
    renderPage();
    await screen.findByText('Dr. Doctor1 Test');
    expect(doctorNames()).toHaveLength(10);
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    await waitFor(() => expect(doctorNames()).toHaveLength(2));
    expect(screen.getByText('Dr. Doctor11 Test')).toBeInTheDocument();
    expect(screen.getByTestId('location').textContent).toContain('page=2');
  });

  it('does not paginate 10 doctors or fewer', async () => {
    renderPage();
    await screen.findByText('Dr. John Smith');
    expect(screen.queryByRole('button', { name: 'Page 2' })).toBeNull();
  });

  describe('Book Now', () => {
    it('sends a signed-out visitor to login and back to the doctor afterwards', async () => {
      renderPage();
      await screen.findByText('Dr. John Smith');
      fireEvent.click(screen.getAllByRole('button', { name: /Book Now/i })[0]);
      expect(mockNavigate).toHaveBeenCalledWith('/login', { state: { from: '/doctors/1' } });
    });

    it('opens the doctor profile for a patient', async () => {
      renderPage('/doctors', { role: 'patient', user: { firstName: 'Pat' } });
      await screen.findByText('Dr. John Smith');
      fireEvent.click(screen.getAllByRole('button', { name: /Book Now/i })[0]);
      expect(mockNavigate).toHaveBeenCalledWith('/doctors/1');
    });

    it('warns a doctor to use a patient account', async () => {
      renderPage('/doctors', { role: 'doctor', user: { firstName: 'Doc' } });
      await screen.findByText('Dr. John Smith');
      fireEvent.click(screen.getAllByRole('button', { name: /Book Now/i })[0]);
      expect(await screen.findByText('Please use a patient account to book appointments.')).toBeInTheDocument();
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    it('tells an admin they cannot book', async () => {
      renderPage('/doctors', { role: 'admin', user: { firstName: 'Ad' } });
      await screen.findByText('Dr. John Smith');
      fireEvent.click(screen.getAllByRole('button', { name: /Book Now/i })[0]);
      expect(await screen.findByText('Admins cannot book appointments.')).toBeInTheDocument();
      expect(mockNavigate).not.toHaveBeenCalled();
    });
  });

  describe('on desktop (filter sidebar)', () => {
    let restore;
    beforeEach(() => { restore = mockDesktopScreen(); });
    afterEach(() => restore());

    it('filters by specialisation and writes it to the URL', async () => {
      renderPage();
      await screen.findByText('Dr. Jane Doe');
      expect(screen.getByText('Filter')).toBeInTheDocument();
      fireEvent.click(screen.getByDisplayValue('Cardiology'));
      await waitFor(() => expect(screen.queryByText('Dr. Jane Doe')).toBeNull());
      expect(screen.getByText('Dr. John Smith')).toBeInTheDocument();
      expect(screen.getByText('Dr. Mark Lee')).toBeInTheDocument();
      expect(screen.getByTestId('location').textContent).toContain('specialisation=Cardiology');
    });

    it('sorts by price low to high and high to low', async () => {
      renderPage();
      await screen.findByText('Dr. John Smith');
      const openSort = () => fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Sort By Price' }));

      openSort();
      fireEvent.click(await screen.findByTitle('Price (Low to High)'));
      await waitFor(() => expect(doctorNames()).toEqual(['Dr. Jane Doe', 'Dr. John Smith', 'Dr. Mark Lee']));

      openSort();
      fireEvent.click(screen.getByTitle('Price (High to Low)'));
      await waitFor(() => expect(doctorNames()).toEqual(['Dr. Mark Lee', 'Dr. John Smith', 'Dr. Jane Doe']));
      expect(screen.getByTestId('location').textContent).toContain('sort=high');
    });

    it('Clear All resets every filter', async () => {
      renderPage('/doctors?search=Jane&specialisation=Neurology&sort=low');
      await screen.findByText('Dr. Jane Doe');
      expect(screen.queryByText('Dr. John Smith')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Clear All' }));
      expect(await screen.findByText('Dr. John Smith')).toBeInTheDocument();
      expect(screen.getByTestId('location').textContent).toBe('');
    });
  });

  it('narrows the list to one clinic from ?clinic= and links each doctor to their clinic', async () => {
    const irbid = { id: 7, slug: 'irbid-specialty', name: 'Irbid Specialty Clinics', nameAr: 'عيادات إربد التخصصية' };
    const amman = { id: 6, slug: 'amman-family-health', name: 'Amman Family Health Center', nameAr: null };
    doctorsApi.list.mockResolvedValue({
      success: true,
      doctors: [{ ...mockDoctors[0], clinic: amman }, { ...mockDoctors[1], clinic: irbid }, { ...mockDoctors[2], clinic: amman }],
    });
    renderPage('/doctors?clinic=irbid-specialty');
    await screen.findByText('Dr. Jane Doe');
    expect(doctorNames()).toEqual(['Dr. Jane Doe']);
    expect(screen.getByRole('link', { name: 'Irbid Specialty Clinics' })).toHaveAttribute('href', '/clinics/irbid-specialty');
    // The active clinic shows as a removable tag.
    const tag = screen.getAllByText('Irbid Specialty Clinics').find((el) => el.closest('.ant-tag'));
    fireEvent.click(within(tag.closest('.ant-tag')).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(doctorNames()).toHaveLength(3));
    expect(screen.getAllByRole('link', { name: 'Amman Family Health Center' })).toHaveLength(2);
  });

  it('on phones the filters open in a drawer', async () => {
    renderPage();
    await screen.findByText('Dr. Jane Doe');
    expect(screen.queryByDisplayValue('Neurology')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Filters/ }));
    const drawer = await screen.findByRole('dialog');
    fireEvent.click(within(drawer).getByDisplayValue('Neurology'));
    await waitFor(() => expect(screen.queryByText('Dr. John Smith')).toBeNull());
    expect(screen.getByText('Dr. Jane Doe')).toBeInTheDocument();
  });
});
