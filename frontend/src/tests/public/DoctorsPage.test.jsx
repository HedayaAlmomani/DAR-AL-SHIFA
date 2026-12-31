import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import DoctorsPage from '../../pages/public/DoctorsPage';
import { doctorsApi } from '../../services/doctors';
import { clinicsApi } from '../../services/clinics';
import { specialtiesApi } from '../../services/specialties';
import { TEST_SPECIALTIES } from '../specialtiesFixture';
import i18n from '../../i18n/config';
import { renderWithProviders } from '../renderWithProviders';
import { mockDesktopScreen, mockDoctors } from './fixtures';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({ ...(await importOriginal()), useNavigate: () => mockNavigate }));
vi.mock('../../services/doctors', async (importOriginal) => ({
  ...(await importOriginal()),
  doctorsApi: { list: vi.fn(), get: vi.fn(), availability: vi.fn(), bookedSlots: vi.fn() },
}));
vi.mock('../../services/clinics', async (importOriginal) => ({
  ...(await importOriginal()),
  clinicsApi: { list: vi.fn(), get: vi.fn() },
}));

// Two clinics in Amman and one in Irbid, so picking a city really narrows the clinic list.
const AMMAN = { id: 6, slug: 'amman-family-health', name: 'Amman Family Health Center', nameAr: 'مركز عمّان لصحة العائلة', city: 'Amman' };
const AMMAN_HEART = { id: 8, slug: 'amman-heart', name: 'Amman Heart Clinic', nameAr: null, city: 'Amman' };
const IRBID = { id: 7, slug: 'irbid-specialty', name: 'Irbid Specialty Clinics', nameAr: 'عيادات إربد التخصصية', city: 'Irbid' };
const CLINICS = [AMMAN, AMMAN_HEART, IRBID];

const DIRECTORY = [
  { ...mockDoctors[0], clinic: AMMAN }, // John Smith, Cardiology
  { ...mockDoctors[1], clinic: IRBID }, // Jane Doe, Neurology
  { ...mockDoctors[2], clinic: AMMAN_HEART }, // Mark Lee, Cardiology
];

// Stands in for GET /doctors?city=&clinic=&specialisation=, which filters on the server.
const serverList = async (filters = {}) => ({
  success: true,
  doctors: DIRECTORY.filter((d) =>
    (!filters.city || d.clinic.city === filters.city) &&
    (!filters.clinic || d.clinic.slug === filters.clinic) &&
    (!filters.specialisation || d.specialisation === filters.specialisation)
  ),
});

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.search}</div>;
}

const renderPage = (route = '/doctors', session) =>
  renderWithProviders(<><DoctorsPage /><LocationProbe /></>, { route, path: '/doctors', session });

const doctorNames = () => screen.getAllByRole('heading', { level: 5 }).map((h) => h.textContent).filter((n) => n.startsWith('Dr. '));
const urlParams = () => new URLSearchParams(screen.getByTestId('location').textContent);
const lastApiFilters = () => doctorsApi.list.mock.calls.at(-1)[0];

// Opens one of the filter dropdowns by its label, types to narrow it (the lists are long)
// and picks an option.
const pick = async (label, option, container = document.body) => {
  const box = within(container).getByRole('combobox', { name: label });
  fireEvent.mouseDown(box);
  fireEvent.change(box, { target: { value: option } });
  const choice = (await screen.findAllByTitle(option)).find((el) => el.classList.contains('ant-select-item-option'));
  fireEvent.click(choice);
};
const optionTitles = () =>
  [...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].map((o) => o.title);

describe('DoctorsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doctorsApi.list.mockResolvedValue({ success: true, doctors: mockDoctors });
    clinicsApi.list.mockResolvedValue({ success: true, clinics: CLINICS });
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
    doctorsApi.list.mockImplementation(serverList);
    const { unmount } = renderPage('/doctors?search=Mark');
    expect(await screen.findByText('Dr. Mark Lee')).toBeInTheDocument();
    expect(screen.queryByText('Dr. John Smith')).toBeNull();
    expect(screen.getByPlaceholderText(/Search for doctors by name/i)).toHaveValue('Mark');
    unmount();

    renderPage('/doctors?specialisation=Neurology');
    expect(await screen.findByText('Dr. Jane Doe')).toBeInTheDocument();
    // The speciality is filtered by the API, not in the browser.
    expect(lastApiFilters()).toEqual({ specialisation: 'Neurology' });
    expect(doctorNames()).toEqual(['Dr. Jane Doe']);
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
    beforeEach(() => {
      restore = mockDesktopScreen();
      doctorsApi.list.mockImplementation(serverList);
    });
    afterEach(() => restore());

    it('shows city, clinic and speciality as dropdowns, not radio buttons', async () => {
      renderPage();
      await screen.findByText('Dr. Jane Doe');
      expect(screen.getByText('Filter')).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'City' })).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Clinic' })).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Speciality' })).toBeInTheDocument();
      expect(screen.queryAllByRole('radio')).toHaveLength(0);
    });

    it('offers the specialities from the database, including ones admins added', async () => {
      specialtiesApi.list.mockResolvedValueOnce({ success: true, specialties: [...TEST_SPECIALTIES, { id: 16, name: 'Endocrinology', nameAr: 'الغدد الصماء', doctorCount: 0 }] });
      renderPage();
      await screen.findByText('Dr. Jane Doe');
      const box = screen.getByRole('combobox', { name: 'Speciality' });
      fireEvent.mouseDown(box);
      expect((await screen.findAllByTitle('Anesthesiology')).length).toBeGreaterThan(0);
      fireEvent.change(box, { target: { value: 'Endo' } });
      fireEvent.click(await screen.findByTitle('Endocrinology'));
      await waitFor(() => expect(lastApiFilters()).toEqual({ specialisation: 'Endocrinology' }));
    });

    it('filters by specialisation from the dropdown, asks the API and writes it to the URL', async () => {
      renderPage();
      await screen.findByText('Dr. Jane Doe');
      await pick('Speciality', 'Cardiology');
      await waitFor(() => expect(screen.queryByText('Dr. Jane Doe')).toBeNull());
      expect(doctorNames()).toEqual(['Dr. John Smith', 'Dr. Mark Lee']);
      expect(lastApiFilters()).toEqual({ specialisation: 'Cardiology' });
      expect(urlParams().get('specialisation')).toBe('Cardiology');
    });

    it('lists the cities of Jordan and filters doctors by the city of their clinic', async () => {
      renderPage();
      await screen.findByText('Dr. Jane Doe');
      fireEvent.mouseDown(screen.getByRole('combobox', { name: 'City' }));
      await screen.findByTitle('Zarqa');
      expect(optionTitles().slice(0, 4)).toEqual(['All cities', 'Amman', 'Zarqa', 'Irbid']);

      fireEvent.click(screen.getByTitle('Irbid'));
      await waitFor(() => expect(doctorNames()).toEqual(['Dr. Jane Doe']));
      expect(lastApiFilters()).toEqual({ city: 'Irbid' });
      expect(urlParams().get('city')).toBe('Irbid');
      // The chosen city shows as a removable tag.
      const tag = screen.getAllByText('Irbid').map((el) => el.closest('.ant-tag')).find(Boolean);
      fireEvent.click(within(tag).getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(doctorNames()).toHaveLength(3));
      expect(urlParams().has('city')).toBe(false);
    });

    it('only offers clinics in the chosen city, and names the city of each clinic otherwise', async () => {
      renderPage();
      await screen.findByText('Dr. Jane Doe');
      fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Clinic' }));
      await screen.findByTitle('Irbid Specialty Clinics (Irbid)');
      expect(optionTitles()).toEqual([
        'All clinics', 'Amman Family Health Center (Amman)', 'Amman Heart Clinic (Amman)', 'Irbid Specialty Clinics (Irbid)',
      ]);
    });

    it('combines city, clinic and speciality in one request', async () => {
      renderPage('/doctors?city=Amman');
      await screen.findByText('Dr. Mark Lee');
      expect(doctorNames()).toEqual(['Dr. John Smith', 'Dr. Mark Lee']);
      expect(screen.getByTitle('All clinics in Amman')).toBeInTheDocument();

      fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Clinic' }));
      await screen.findByTitle('Amman Heart Clinic');
      expect(optionTitles()).toEqual(['All clinics in Amman', 'Amman Family Health Center', 'Amman Heart Clinic']);
      fireEvent.click(screen.getByTitle('Amman Heart Clinic'));
      await waitFor(() => expect(doctorNames()).toEqual(['Dr. Mark Lee']));

      await pick('Speciality', 'Cardiology');
      await waitFor(() => expect(lastApiFilters()).toEqual({ city: 'Amman', clinic: 'amman-heart', specialisation: 'Cardiology' }));
      expect(doctorNames()).toEqual(['Dr. Mark Lee']);
      expect(Object.fromEntries(urlParams())).toEqual({ city: 'Amman', clinic: 'amman-heart', specialisation: 'Cardiology' });

      await pick('Speciality', 'Neurology');
      expect(await screen.findByText('No Doctors Available')).toBeInTheDocument();
      expect(screen.getByText('No doctors match these filters. Try another city, clinic, specialty or name.')).toBeInTheDocument();
    });

    it('drops a clinic from another city when the city changes, and keeps the speciality', async () => {
      renderPage('/doctors?city=Amman&clinic=amman-heart&specialisation=Cardiology');
      await screen.findByText('Dr. Mark Lee');
      await screen.findByTitle('Amman Heart Clinic');

      await pick('City', 'Irbid');
      await waitFor(() => expect(urlParams().get('city')).toBe('Irbid'));
      expect(urlParams().has('clinic')).toBe(false);
      expect(urlParams().get('specialisation')).toBe('Cardiology');
      await waitFor(() => expect(lastApiFilters()).toEqual({ city: 'Irbid', specialisation: 'Cardiology' }));
    });

    it('disables the clinic dropdown for a city with no clinics yet', async () => {
      renderPage('/doctors?city=Aqaba');
      expect(await screen.findByText('No Doctors Available')).toBeInTheDocument();
      expect(lastApiFilters()).toEqual({ city: 'Aqaba' });
      await waitFor(() => expect(screen.getByRole('combobox', { name: 'Clinic' })).toBeDisabled());
      expect(screen.getByTitle('No clinics here yet')).toBeInTheDocument();
    });

    it('ignores a city in the URL that is not in Jordan', async () => {
      renderPage('/doctors?city=Atlantis');
      await screen.findByText('Dr. Jane Doe');
      expect(doctorsApi.list).toHaveBeenCalledWith();
      expect(doctorNames()).toHaveLength(3);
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
      renderPage('/doctors?search=Jane&city=Irbid&clinic=irbid-specialty&specialisation=Neurology&sort=low');
      await screen.findByText('Dr. Jane Doe');
      expect(screen.queryByText('Dr. John Smith')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Clear All' }));
      expect(await screen.findByText('Dr. John Smith')).toBeInTheDocument();
      expect(screen.getByTestId('location').textContent).toBe('');
      expect(doctorsApi.list).toHaveBeenLastCalledWith();
    });

    it('shows the filters and cities in Arabic', async () => {
      await i18n.changeLanguage('ar');
      try {
        renderPage('/doctors?city=Irbid');
        expect(await screen.findByText(/Jane Doe/)).toBeInTheDocument();
        expect(screen.getByRole('combobox', { name: 'المدينة' })).toBeInTheDocument();
        expect(screen.getByRole('combobox', { name: 'التخصص' })).toBeInTheDocument();
        expect(screen.getAllByText('إربد').length).toBeGreaterThan(0);
        expect(await screen.findByTitle('جميع العيادات في إربد')).toBeInTheDocument();
      } finally {
        await i18n.changeLanguage('en');
      }
    });
  });

  it('narrows the list to one clinic from ?clinic= and links each doctor to their clinic', async () => {
    doctorsApi.list.mockImplementation(serverList);
    renderPage('/doctors?clinic=irbid-specialty');
    await screen.findByText('Dr. Jane Doe');
    expect(lastApiFilters()).toEqual({ clinic: 'irbid-specialty' });
    expect(doctorNames()).toEqual(['Dr. Jane Doe']);
    // The card links to the clinic and names its city.
    expect(screen.getByRole('link', { name: /^Irbid Specialty Clinics\s*· Irbid$/ })).toHaveAttribute('href', '/clinics/irbid-specialty');
    // The active clinic shows as a removable tag.
    const tag = screen.getAllByText('Irbid Specialty Clinics').map((el) => el.closest('.ant-tag')).find(Boolean);
    fireEvent.click(within(tag).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(doctorNames()).toHaveLength(3));
    expect(screen.getByRole('link', { name: /^Amman Family Health Center\s*· Amman$/ })).toHaveAttribute('href', '/clinics/amman-family-health');
  });

  it('on phones the filters open in a drawer', async () => {
    doctorsApi.list.mockImplementation(serverList);
    renderPage();
    await screen.findByText('Dr. Jane Doe');
    expect(screen.queryByRole('combobox', { name: 'Speciality' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Filters/ }));
    const drawer = await screen.findByRole('dialog');
    await pick('Speciality', 'Neurology', drawer);
    await waitFor(() => expect(screen.queryByText('Dr. John Smith')).toBeNull());
    expect(screen.getByText('Dr. Jane Doe')).toBeInTheDocument();
    expect(lastApiFilters()).toEqual({ specialisation: 'Neurology' });
  });
});
