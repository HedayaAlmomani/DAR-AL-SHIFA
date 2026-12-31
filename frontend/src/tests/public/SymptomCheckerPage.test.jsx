import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import SymptomCheckerPage from '../../pages/public/SymptomCheckerPage';
import { doctorsApi } from '../../services/doctors';
import { publicApi } from '../../services/public';
import { renderWithProviders } from '../renderWithProviders';
import { deferred } from './fixtures';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({ ...(await importOriginal()), useNavigate: () => mockNavigate }));
vi.mock('../../services/public', () => ({ publicApi: { analyseSymptoms: vi.fn() } }));
vi.mock('../../services/doctors', async (importOriginal) => ({
  ...(await importOriginal()),
  doctorsApi: { list: vi.fn(), get: vi.fn(), availability: vi.fn(), bookedSlots: vi.fn() },
}));

const mockAnalysis = {
  specialisation: 'Neurology',
  confidence: '87%',
  urgency: 'Medium',
  possibleConditions: ['Migraine', 'Tension Headache', 'Hypertension'],
  whatToExpect: 'The neurologist will perform a physical exam and may order imaging.',
  dos: ['Rest in a dark room', 'Stay hydrated'],
  donts: ['Avoid bright lights', 'Do not skip meals'],
};
const neurologist = {
  id: 5, firstName: 'Nina', lastName: 'Brain', specialisation: 'Neurology', profilePhoto: '',
  experience: '9 years', consultationFee: 1800, averageRating: 4, reviewCount: 3,
};

const patient = { role: 'patient', user: { firstName: 'Pat' } };
const renderPage = (session) => renderWithProviders(<SymptomCheckerPage />, { route: '/symptom-checker', session });
const input = () => screen.getByPlaceholderText(/persistent headache|Add more/i);
const submitButton = () => screen.getByRole('button', { name: /Submit Symptoms/ });

async function analyse(analysis = mockAnalysis) {
  publicApi.analyseSymptoms.mockResolvedValueOnce({ success: true, analysis });
  fireEvent.click(screen.getByText('+ Fever'));
  fireEvent.click(submitButton());
  await screen.findByText(/We recommend seeing a/i);
}

describe('SymptomCheckerPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doctorsApi.list.mockResolvedValue({ success: true, doctors: [] });
  });

  describe('describe symptoms', () => {
    it('renders the intro, the three steps, suggestions and the privacy note', () => {
      renderPage();
      expect(screen.getByText('How are you feeling today?')).toBeInTheDocument();
      expect(screen.getByText('Describe Symptoms')).toBeInTheDocument();
      expect(screen.getByText('AI Analysis')).toBeInTheDocument();
      expect(screen.getByText('Specialist Results')).toBeInTheDocument();
      expect(screen.getByText('+ Fever')).toBeInTheDocument();
      expect(screen.getByText('+ Headache')).toBeInTheDocument();
      expect(screen.getByText('Confidential & Secure')).toBeInTheDocument();
      expect(submitButton()).toBeDisabled();
      expect(document.querySelector('textarea')).not.toBeNull();
    });

    it('adds symptoms with Enter or comma, without duplicates in any letter case', () => {
      renderPage();
      fireEvent.change(input(), { target: { value: 'Fever' } });
      fireEvent.keyDown(input(), { key: 'Enter' });
      expect(screen.getByText('Fever')).toBeInTheDocument();

      fireEvent.change(input(), { target: { value: 'headache' } });
      fireEvent.keyDown(input(), { key: ',' });
      expect(screen.getByText('Headache')).toBeInTheDocument();

      fireEvent.change(input(), { target: { value: 'FEVER' } });
      fireEvent.keyDown(input(), { key: 'Enter' });
      expect(screen.getAllByText('Fever')).toHaveLength(1);
      expect(submitButton()).not.toBeDisabled();
    });

    it('splits pasted lists and removes the last symptom with Backspace', () => {
      renderPage();
      fireEvent.change(input(), { target: { value: 'cough, chills' } });
      fireEvent.click(screen.getByRole('button', { name: 'Add' }));
      expect(screen.getByText('Cough')).toBeInTheDocument();
      expect(screen.getByText('Chills')).toBeInTheDocument();
      fireEvent.keyDown(input(), { key: 'Backspace' });
      expect(screen.queryByText('Chills')).toBeNull();
      expect(screen.getByText('Cough')).toBeInTheDocument();
    });

    it('removes a symptom with its remove button', async () => {
      renderPage();
      fireEvent.change(input(), { target: { value: 'Fever' } });
      fireEvent.keyDown(input(), { key: 'Enter' });
      fireEvent.click(screen.getByRole('button', { name: /remove symptom fever/i }));
      await waitFor(() => expect(screen.queryByText('Fever')).toBeNull());
      expect(submitButton()).toBeDisabled();
    });

    it('adds a common suggestion and hides it from the list', () => {
      renderPage();
      fireEvent.click(screen.getByText('+ Fever'));
      expect(screen.getByText('Fever')).toBeInTheDocument();
      expect(screen.queryByText('+ Fever')).toBeNull();
    });
  });

  describe('analysis', () => {
    it('shows the waiting step while the AI works', async () => {
      const pending = deferred();
      publicApi.analyseSymptoms.mockReturnValueOnce(pending.promise);
      renderPage();
      fireEvent.click(screen.getByText('+ Fever'));
      fireEvent.click(submitButton());
      expect(await screen.findByText('Please Wait.....')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Adjust Symptoms/ })).toBeDisabled();
      expect(publicApi.analyseSymptoms).toHaveBeenCalledWith(['Fever']);
      pending.resolve({ success: true, analysis: mockAnalysis });
      expect(await screen.findByText(/We recommend seeing a/i)).toBeInTheDocument();
    });

    it('shows the recommendation, confidence, urgency, conditions, advice and disclaimer', async () => {
      renderPage();
      await analyse();
      expect(screen.getByText('87% Confidence Match')).toBeInTheDocument();
      expect(screen.getByText(/Medium Urgency/)).toBeInTheDocument();
      expect(screen.getByText('Migraine')).toBeInTheDocument();
      expect(screen.getByText(/perform a physical exam/)).toBeInTheDocument();
      expect(screen.getByText('Rest in a dark room')).toBeInTheDocument();
      expect(screen.getByText('Avoid bright lights')).toBeInTheDocument();
      expect(screen.getByText(/not a medical diagnosis/i)).toBeInTheDocument();
      expect(screen.getAllByText('Neurology').length).toBeGreaterThan(0);
    });

    it('loads specialists for the recommended specialisation from the server', async () => {
      doctorsApi.list.mockResolvedValue({ success: true, doctors: [neurologist] });
      renderPage();
      await analyse();
      expect(await screen.findByText('Dr. Nina Brain')).toBeInTheDocument();
      expect(doctorsApi.list).toHaveBeenCalledWith({ specialisation: 'Neurology' });
      expect(screen.getByText('1 found')).toBeInTheDocument();
      expect(screen.getByText('4.0 (3)')).toBeInTheDocument();
    });

    it('shows an empty state when no specialist is available', async () => {
      renderPage();
      await analyse();
      expect(await screen.findByText('No Specialists Found')).toBeInTheDocument();
      expect(screen.getByText('No Neurology specialists are currently available.')).toBeInTheDocument();
    });

    it('falls back to General Practice for an unknown specialisation', async () => {
      renderPage();
      await analyse({ ...mockAnalysis, specialisation: 'Astrology' });
      await waitFor(() => expect(doctorsApi.list).toHaveBeenCalledWith({ specialisation: 'General Practice' }));
    });

    it('warns about emergencies', async () => {
      renderPage();
      await analyse({ ...mockAnalysis, urgency: 'Emergency' });
      expect(screen.getByText('Your symptoms may need urgent care')).toBeInTheDocument();
    });

    it('returns to step 1 with the error when the API fails', async () => {
      publicApi.analyseSymptoms.mockRejectedValueOnce({ response: { data: { message: 'AI analysis failed. Please try again.' } } });
      renderPage();
      fireEvent.click(screen.getByText('+ Fever'));
      fireEvent.click(submitButton());
      expect(await screen.findByText('AI analysis failed. Please try again.')).toBeInTheDocument();
      expect(screen.getByText('How are you feeling today?')).toBeInTheDocument();
      expect(screen.getByText('Fever')).toBeInTheDocument();
    });

    it('treats success: false as a failure', async () => {
      publicApi.analyseSymptoms.mockResolvedValueOnce({ success: false, message: 'AI returned empty response' });
      renderPage();
      fireEvent.click(screen.getByText('+ Fever'));
      fireEvent.click(submitButton());
      expect(await screen.findByText('AI returned empty response')).toBeInTheDocument();
    });

    it('goes back to step 1 with Adjust Symptoms and Search Again', async () => {
      renderPage();
      await analyse();
      fireEvent.click(screen.getByRole('button', { name: /Adjust Symptoms/ }));
      expect(await screen.findByText('How are you feeling today?')).toBeInTheDocument();
      expect(screen.getByText('Fever')).toBeInTheDocument();

      publicApi.analyseSymptoms.mockResolvedValueOnce({ success: true, analysis: mockAnalysis });
      fireEvent.click(submitButton());
      await screen.findByText(/We recommend seeing a/i);
      fireEvent.click(screen.getByRole('button', { name: /Search Again/ }));
      expect(await screen.findByText('How are you feeling today?')).toBeInTheDocument();
    });

    it('browse buttons open the doctors list', async () => {
      renderPage();
      await analyse();
      fireEvent.click(screen.getAllByRole('button', { name: /Browse All Doctors/ })[0]);
      expect(mockNavigate).toHaveBeenCalledWith('/doctors');
    });
  });

  describe('booking a suggested doctor', () => {
    beforeEach(() => {
      doctorsApi.list.mockResolvedValue({ success: true, doctors: [neurologist] });
    });

    it('requires a sign-in first', async () => {
      renderPage();
      await analyse();
      fireEvent.click(await screen.findByRole('button', { name: /Book Appointment/ }));
      expect(mockNavigate).toHaveBeenCalledWith('/login', { state: { from: '/doctors/5' } });
    });

    it('opens the doctor profile for a patient', async () => {
      renderPage(patient);
      await analyse();
      fireEvent.click(await screen.findByRole('button', { name: /Book Appointment/ }));
      expect(mockNavigate).toHaveBeenCalledWith('/doctors/5');
    });
  });
});
