import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import AboutPage from '../../pages/public/AboutPage';
import ContactPage from '../../pages/public/ContactPage';
import { doctorsApi } from '../../services/doctors';
import { openMailClient } from '../../components/public/contact';
import { renderWithProviders } from '../renderWithProviders';
import { mockDoctors } from './fixtures';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({ ...(await importOriginal()), useNavigate: () => mockNavigate }));
vi.mock('../../services/doctors', async (importOriginal) => ({
  ...(await importOriginal()),
  doctorsApi: { list: vi.fn(), get: vi.fn(), availability: vi.fn(), bookedSlots: vi.fn() },
}));
vi.mock('../../components/public/contact', async (importOriginal) => ({
  ...(await importOriginal()),
  openMailClient: vi.fn(),
}));

describe('AboutPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doctorsApi.list.mockResolvedValue({ success: true, doctors: mockDoctors });
  });

  it('shows the company story, features, emergency number and doctors', async () => {
    renderWithProviders(<AboutPage />, { route: '/about' });
    expect(screen.getByRole('heading', { level: 1, name: 'About Us' })).toBeInTheDocument();
    expect(screen.getByText('About Our Company')).toBeInTheDocument();
    expect(screen.getByText('Verified Doctors')).toBeInTheDocument();
    expect(screen.getByText(/At Dar Al Shifa, we understand/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+11 23456789' })).toHaveAttribute('href', 'tel:+1123456789');
    expect(screen.getByText(/Why Choose Us/)).toBeInTheDocument();
    ['Qualified Staff of Doctors', '24 Hours Service', 'Quality Lab Services', 'Free Consultations'].forEach((title) =>
      expect(screen.getByText(title)).toBeInTheDocument()
    );
    expect(await screen.findByText('Dr. Mark Lee')).toBeInTheDocument();
    expect(screen.getByText('Our Specialist Doctors')).toBeInTheDocument();
  });

  it('Contact With Us opens the contact page and the FAQ answers open', async () => {
    renderWithProviders(<AboutPage />, { route: '/about' });
    fireEvent.click(screen.getByRole('button', { name: /Contact With Us/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/contact');
    fireEvent.click(screen.getByText('What should I do if I need to cancel or reschedule?'));
    expect(await screen.findByText(/cancel or reschedule your appointment from your dashboard/)).toBeInTheDocument();
  });

  it('shows the empty doctors message', async () => {
    doctorsApi.list.mockResolvedValue({ success: true, doctors: [] });
    renderWithProviders(<AboutPage />, { route: '/about' });
    expect(await screen.findByText('No doctors available at the moment.')).toBeInTheDocument();
  });
});

describe('ContactPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the clinic address, phone and email', () => {
    renderWithProviders(<ContactPage />, { route: '/contact' });
    expect(screen.getByRole('heading', { level: 1, name: 'Contact Us' })).toBeInTheDocument();
    expect(screen.getByText('Have Any Question?')).toBeInTheDocument();
    expect(screen.getByText('Kings Street, Colombo')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+11 23456789' })).toHaveAttribute('href', 'tel:+1123456789');
    expect(screen.getByRole('link', { name: 'daralshifa@example.com' })).toHaveAttribute('href', 'mailto:daralshifa@example.com');
  });

  it('validates the form before sending', async () => {
    renderWithProviders(<ContactPage />, { route: '/contact' });
    fireEvent.click(screen.getByRole('button', { name: /Send Message/ }));
    expect(await screen.findByText('Please enter your name.')).toBeInTheDocument();
    expect(screen.getByText('Please enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Please enter your message.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'not-an-email' } });
    fireEvent.change(screen.getByLabelText(/Phone Number/), { target: { value: 'abc' } });
    expect(await screen.findByText('Please enter a valid email address.')).toBeInTheDocument();
    expect(await screen.findByText('Please enter a valid phone number.')).toBeInTheDocument();
    expect(openMailClient).not.toHaveBeenCalled();
  });

  it('opens the email app with the message and confirms', async () => {
    renderWithProviders(<ContactPage />, { route: '/contact' });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ann Perera' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ann@example.com' } });
    fireEvent.change(screen.getByLabelText(/Phone Number/), { target: { value: '+94 77 123 4567' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'I would like to know your opening hours.' } });
    fireEvent.click(screen.getByRole('button', { name: /Send Message/ }));

    await waitFor(() => expect(openMailClient).toHaveBeenCalledTimes(1));
    const url = openMailClient.mock.calls[0][0];
    expect(url.startsWith('mailto:daralshifa@example.com?subject=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('Website enquiry from Ann Perera');
    expect(decodeURIComponent(url)).toContain('ann@example.com');
    expect(decodeURIComponent(url)).toContain('I would like to know your opening hours.');
    expect(await screen.findByText('Your email app has been opened with your message.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue(''));
  });
});
