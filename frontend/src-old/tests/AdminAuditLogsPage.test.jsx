import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import axios from 'axios'
import AdminAuditLogsPage from '../pages/AdminAuditLogsPage'

vi.mock('axios')
vi.mock('../assets/Logo04.PNG', () => ({ default: 'test-file-stub' }))

const logs = [
  { id: 1, actorType: 'ADMIN',   actorName: 'admin@x.com', action: 'DOCTOR_APPROVED',  targetType: 'Doctor',  targetId: 5, details: 'Dr. A approved', createdAt: '2026-06-01T10:00:00.000Z' },
  { id: 2, actorType: 'PATIENT', actorName: null,          action: 'PAYMENT_REFUNDED', targetType: 'Payment', targetId: 9, details: 'refunded',       createdAt: '2026-06-02T10:00:00.000Z' },
]

const renderPage = () => render(<MemoryRouter><AdminAuditLogsPage /></MemoryRouter>)

describe('AdminAuditLogsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    localStorage.setItem('token', 'tok')
    localStorage.setItem('role', 'admin')
    axios.get.mockResolvedValue({ data: { success: true, logs } })
  })

  it('loads and renders audit log rows', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByText('DOCTOR_APPROVED')).toBeInTheDocument())
    expect(screen.getByText('PAYMENT_REFUNDED')).toBeInTheDocument()
    expect(screen.getByText('Doctor #5')).toBeInTheDocument()
    expect(axios.get).toHaveBeenCalledWith(expect.stringContaining('/api/admin/audit-logs'), expect.any(Object))
  })

  it('filters by actor type', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByText('DOCTOR_APPROVED')).toBeInTheDocument())

    fireEvent.change(screen.getByLabelText('Filter by actor'), { target: { value: 'ADMIN' } })

    await waitFor(() => {
      expect(axios.get).toHaveBeenCalledWith(expect.stringContaining('actorType=ADMIN'), expect.any(Object))
    })
  })

  it('filters by action text', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByText('DOCTOR_APPROVED')).toBeInTheDocument())

    fireEvent.change(screen.getByLabelText('Filter by action'), { target: { value: 'PAYMENT_REFUNDED' } })
    fireEvent.click(screen.getByRole('button', { name: /Filter/i }))

    await waitFor(() => {
      expect(axios.get).toHaveBeenCalledWith(expect.stringContaining('action=PAYMENT_REFUNDED'), expect.any(Object))
    })
  })
})
