import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import axios from 'axios'
import NotificationBell from '../components/NotificationBell'

vi.mock('axios')

const feed = {
  success: true,
  unreadCount: 2,
  notifications: [
    { id: 1, type: 'APPOINTMENT_CONFIRMED', title: 'Appointment confirmed', message: 'Your visit is confirmed', link: '/patient/appointments', isRead: false, createdAt: '2026-06-01T10:00:00.000Z' },
    { id: 2, type: 'PAYMENT_REFUNDED', title: 'Refund issued', message: 'You were refunded', link: null, isRead: false, createdAt: '2026-06-02T10:00:00.000Z' },
  ],
}

const renderBell = () => render(<MemoryRouter><NotificationBell /></MemoryRouter>)

describe('NotificationBell', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    localStorage.setItem('token', 'tok')
    localStorage.setItem('role', 'patient')
  })

  it('shows the unread count from the API', async () => {
    axios.get.mockResolvedValue({ data: feed })
    renderBell()
    await waitFor(() => {
      expect(screen.getByText('2')).toBeInTheDocument()
    })
  })

  it('opens the dropdown and lists notifications', async () => {
    axios.get.mockResolvedValue({ data: feed })
    renderBell()
    await waitFor(() => expect(screen.getByText('2')).toBeInTheDocument())

    fireEvent.click(screen.getByLabelText('Notifications'))
    await waitFor(() => {
      expect(screen.getByText('Appointment confirmed')).toBeInTheDocument()
    })
    expect(screen.getByText('Refund issued')).toBeInTheDocument()
  })

  it('marks all as read', async () => {
    axios.get.mockResolvedValue({ data: feed })
    axios.patch.mockResolvedValue({ data: { success: true } })
    renderBell()
    await waitFor(() => expect(screen.getByText('2')).toBeInTheDocument())

    fireEvent.click(screen.getByLabelText('Notifications'))
    await waitFor(() => expect(screen.getByText(/Mark all read/i)).toBeInTheDocument())
    fireEvent.click(screen.getByText(/Mark all read/i))

    await waitFor(() => {
      expect(axios.patch).toHaveBeenCalledWith(
        expect.stringContaining('/api/notifications/read-all'),
        {},
        expect.any(Object),
      )
    })
    await waitFor(() => expect(screen.queryByText('2')).not.toBeInTheDocument())
  })

  it('shows an empty state when there are no notifications', async () => {
    axios.get.mockResolvedValue({ data: { success: true, unreadCount: 0, notifications: [] } })
    renderBell()
    fireEvent.click(await screen.findByLabelText('Notifications'))
    await waitFor(() => {
      expect(screen.getByText(/No notifications yet/i)).toBeInTheDocument()
    })
  })

  it('loads more when additional pages are available', async () => {
    const mk = (i) => ({ id: i, type: 'T', title: `Note ${i}`, message: 'm', link: null, isRead: true, createdAt: '2026-06-01T10:00:00.000Z' })
    const page1 = { success: true, unreadCount: 0, notifications: Array.from({ length: 10 }, (_, i) => mk(i + 1)), pagination: { page: 1, limit: 10, total: 12, hasMore: true } }
    const page2 = { success: true, unreadCount: 0, notifications: [mk(11), mk(12)], pagination: { page: 2, limit: 10, total: 12, hasMore: false } }
    axios.get.mockImplementation((url) =>
      Promise.resolve({ data: url.includes('page=2') ? page2 : page1 }),
    )

    renderBell()
    fireEvent.click(await screen.findByLabelText('Notifications'))
    await waitFor(() => expect(screen.getByText('Note 1')).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: /Load more/i }))
    await waitFor(() => expect(screen.getByText('Note 11')).toBeInTheDocument())
    expect(screen.getByText('Note 1')).toBeInTheDocument() // previous page still shown (appended)
  })
})
