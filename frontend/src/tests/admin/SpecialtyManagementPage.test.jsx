import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import SpecialtyManagementPage from '../../pages/admin/SpecialtyManagementPage';
import { renderWithProviders } from '../renderWithProviders';
import { specialtiesApi } from '../../services/specialties';
import i18n from '../../i18n/config';
import { clinicAdmin, setViewportWidth, superAdmin } from './adminTestUtils';

configure({ asyncUtilTimeout: 5000 });

const SPECIALTIES = [
  { id: 2, name: 'Cardiology', nameAr: 'أمراض القلب', doctorCount: 3 },
  { id: 16, name: 'Endocrinology', nameAr: null, doctorCount: 0 },
  { id: 8, name: 'Neurology', nameAr: 'طب الأعصاب', doctorCount: 1 },
];

const renderPage = (session = superAdmin) =>
  renderWithProviders(<SpecialtyManagementPage />, { route: '/admin/specialties', session });

// Closed dialogs linger mid-animation in jsdom: match the newest one by its title.
const dialogTitled = async (title) => {
  const titles = await screen.findAllByText(title);
  return titles[titles.length - 1].closest('[role="dialog"]');
};
const rowOf = (name) => screen.getByText(name).closest('tr');
const tableNames = () => [...document.querySelectorAll('.ant-table-tbody tr.ant-table-row')].map((r) => r.cells[0].textContent);

describe('SpecialtyManagementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setViewportWidth(1440);
    specialtiesApi.adminList.mockResolvedValue({ success: true, specialties: SPECIALTIES });
  });

  it('lists the specialities from the database with their Arabic names and doctor counts', async () => {
    renderPage();
    expect(await screen.findByText('Cardiology')).toBeInTheDocument();
    expect(screen.getByText('Specialities', { selector: 'h3' })).toBeInTheDocument();
    expect(tableNames()).toEqual(['Cardiology', 'Endocrinology', 'Neurology']);
    expect(within(rowOf('Cardiology')).getByText('أمراض القلب')).toBeInTheDocument();
    expect(within(rowOf('Cardiology')).getByText('3 doctors')).toBeInTheDocument();
    expect(within(rowOf('Neurology')).getByText('1 doctor')).toBeInTheDocument();
    expect(within(rowOf('Endocrinology')).getByText('Not set')).toBeInTheDocument();
    expect(specialtiesApi.adminList).toHaveBeenCalledTimes(1);
  });

  it('searches by English or Arabic name', async () => {
    renderPage();
    await screen.findByText('Cardiology');
    const search = screen.getByPlaceholderText('Search by English or Arabic name');
    fireEvent.change(search, { target: { value: 'neuro' } });
    await waitFor(() => expect(tableNames()).toEqual(['Neurology']));
    fireEvent.change(search, { target: { value: 'القلب' } });
    await waitFor(() => expect(tableNames()).toEqual(['Cardiology']));
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(await screen.findByText('No speciality matches your search.')).toBeInTheDocument();
  });

  it('adds a speciality, tidying the names, and refreshes the list', async () => {
    specialtiesApi.create.mockResolvedValue({ success: true, specialty: { id: 20, name: 'Rheumatology', nameAr: 'الروماتيزم', doctorCount: 0 } });
    renderPage();
    await screen.findByText('Cardiology');
    fireEvent.click(screen.getByRole('button', { name: /Add speciality/ }));
    const dialog = await dialogTitled('Add speciality');
    fireEvent.change(within(dialog).getByLabelText('English name'), { target: { value: '  Rheumatology  ' } });
    fireEvent.change(within(dialog).getByLabelText(/^Arabic name/), { target: { value: ' الروماتيزم ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(specialtiesApi.create).toHaveBeenCalledWith({ name: 'Rheumatology', nameAr: 'الروماتيزم' }));
    expect(await screen.findByText('Added Rheumatology')).toBeInTheDocument();
    await waitFor(() => expect(specialtiesApi.adminList).toHaveBeenCalledTimes(2));
  });

  it('checks the name before sending and shows the server’s duplicate error on the field', async () => {
    specialtiesApi.create.mockRejectedValue({
      response: { status: 409, data: { success: false, errors: [{ field: 'name', message: 'A speciality named "Cardiology" already exists' }] } },
    });
    renderPage();
    await screen.findByText('Cardiology');
    fireEvent.click(screen.getByRole('button', { name: /Add speciality/ }));
    const dialog = await dialogTitled('Add speciality');
    const name = within(dialog).getByLabelText('English name');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(await within(dialog).findByText('Enter the English name')).toBeInTheDocument();
    fireEvent.change(name, { target: { value: '123' } });
    expect(await within(dialog).findByText('The name must contain letters')).toBeInTheDocument();
    expect(specialtiesApi.create).not.toHaveBeenCalled();

    fireEvent.change(name, { target: { value: 'cardiology' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(await within(dialog).findByText('A speciality named "Cardiology" already exists')).toBeInTheDocument();
  });

  it('renames a speciality and says how many doctors now show the new name', async () => {
    specialtiesApi.update.mockResolvedValue({
      success: true, specialty: { id: 2, name: 'Cardiology & Vascular', nameAr: 'القلب والأوعية' }, doctorsUpdated: 3,
    });
    renderPage();
    await screen.findByText('Cardiology');
    fireEvent.click(within(rowOf('Cardiology')).getByRole('button', { name: 'Edit Cardiology' }));
    const dialog = await dialogTitled('Edit speciality');
    const name = within(dialog).getByLabelText('English name');
    await waitFor(() => expect(name).toHaveValue('Cardiology'));
    expect(within(dialog).getByLabelText(/^Arabic name/)).toHaveValue('أمراض القلب');
    fireEvent.change(name, { target: { value: 'Cardiology & Vascular' } });
    fireEvent.change(within(dialog).getByLabelText(/^Arabic name/), { target: { value: 'القلب والأوعية' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(specialtiesApi.update).toHaveBeenCalledWith(2, { name: 'Cardiology & Vascular', nameAr: 'القلب والأوعية' }));
    expect(await screen.findByText('Saved. 3 doctors now show Cardiology & Vascular.')).toBeInTheDocument();
  });

  it('sends an emptied Arabic name as none', async () => {
    specialtiesApi.update.mockResolvedValue({ success: true, specialty: { id: 8, name: 'Neurology', nameAr: null }, doctorsUpdated: 0 });
    renderPage();
    await screen.findByText('Neurology');
    fireEvent.click(within(rowOf('Neurology')).getByRole('button', { name: 'Edit Neurology' }));
    const dialog = await dialogTitled('Edit speciality');
    const arabic = within(dialog).getByLabelText(/^Arabic name/);
    await waitFor(() => expect(arabic).toHaveValue('طب الأعصاب'));
    fireEvent.change(arabic, { target: { value: '   ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(specialtiesApi.update).toHaveBeenCalledWith(8, { name: 'Neurology', nameAr: null }));
    expect(await screen.findByText('Saved Neurology')).toBeInTheDocument();
  });

  it('saves when Enter is pressed in a name field', async () => {
    specialtiesApi.create.mockResolvedValue({ success: true, specialty: { id: 21, name: 'Hepatology', nameAr: null, doctorCount: 0 } });
    renderPage();
    await screen.findByText('Cardiology');
    fireEvent.click(screen.getByRole('button', { name: /Add speciality/ }));
    const dialog = await dialogTitled('Add speciality');
    const name = within(dialog).getByLabelText('English name');
    fireEvent.change(name, { target: { value: 'Hepatology' } });
    fireEvent.keyDown(name, { key: 'Enter', code: 'Enter', keyCode: 13 });
    await waitFor(() => expect(specialtiesApi.create).toHaveBeenCalledWith({ name: 'Hepatology', nameAr: null }));
  });

  it('only lets an unused speciality be deleted, after confirmation', async () => {
    specialtiesApi.remove.mockResolvedValue({ success: true });
    renderPage();
    await screen.findByText('Cardiology');
    expect(within(rowOf('Cardiology')).getByRole('button', { name: 'Delete Cardiology' })).toBeDisabled();

    fireEvent.click(within(rowOf('Endocrinology')).getByRole('button', { name: 'Delete Endocrinology' }));
    const dialog = await dialogTitled('Delete Endocrinology?');
    expect(within(dialog).getByText('Doctors will no longer be able to choose it.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(specialtiesApi.remove).toHaveBeenCalledWith(16));
    expect(await screen.findByText('Deleted Endocrinology')).toBeInTheDocument();
  });

  it('shows the server’s reason when a delete is refused', async () => {
    specialtiesApi.remove.mockRejectedValue({
      response: { status: 409, data: { success: false, message: '"Endocrinology" is still used by 1 doctor account. Move them to another speciality first.' } },
    });
    renderPage();
    await screen.findByText('Endocrinology');
    fireEvent.click(within(rowOf('Endocrinology')).getByRole('button', { name: 'Delete Endocrinology' }));
    const dialog = await dialogTitled('Delete Endocrinology?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText(/is still used by 1 doctor account/)).toBeInTheDocument();
  });

  it('is read-only for clinic admins', async () => {
    renderPage(clinicAdmin);
    await screen.findByText('Cardiology');
    expect(screen.getByText(/Only platform administrators can add, rename or delete specialities/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add speciality/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit Cardiology' })).toBeNull();
    expect(screen.queryByText('Actions')).toBeNull();
  });

  it('shows an empty state and a load error with retry', async () => {
    specialtiesApi.adminList.mockResolvedValueOnce({ success: true, specialties: [] });
    const { unmount } = renderPage();
    expect(await screen.findByText('No specialities yet. Add one so doctors can choose it.')).toBeInTheDocument();
    unmount();

    specialtiesApi.adminList.mockRejectedValueOnce(new Error('down'));
    renderPage();
    expect(await screen.findByText('Failed to load specialities.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(await screen.findByText('Cardiology')).toBeInTheDocument();
  });

  it('uses stacked cards with labelled buttons on phones', async () => {
    setViewportWidth(390);
    renderPage();
    const card = (await screen.findByText('Endocrinology')).closest('.admin-record-card');
    expect(within(card).getByText('0 doctors')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /Edit/ })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /Delete/ })).toBeEnabled();
  });

  it('is translated into Arabic', async () => {
    await i18n.changeLanguage('ar');
    try {
      renderPage();
      await screen.findByText('Cardiology');
      expect(screen.getByText('التخصصات', { selector: 'h3' })).toBeInTheDocument();
      expect(within(rowOf('Cardiology')).getByText('3 أطباء')).toBeInTheDocument();
      expect(within(rowOf('Neurology')).getByText('طبيب واحد')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /إضافة تخصص/ })).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});
