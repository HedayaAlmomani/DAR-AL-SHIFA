import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import axios from 'axios'
import DoctorReviews from '../components/DoctorReviews'

vi.mock('axios')

const summaryWithReviews = {
  success: true,
  averageRating: 4.5,
  reviewCount: 2,
  reviews: [
    { id: 1, rating: 5, comment: 'Excellent care', createdAt: '2026-06-01T00:00:00.000Z', patientName: 'Jane D.' },
    { id: 2, rating: 4, comment: '', createdAt: '2026-06-02T00:00:00.000Z', patientName: 'Omar K.' },
  ],
}

const emptySummary = { success: true, averageRating: 0, reviewCount: 0, reviews: [] }

// Route axios.get by URL: reviews summary vs eligibility.
const mockGet = ({ summary = emptySummary, eligibility = null }) => {
  axios.get.mockImplementation((url) => {
    if (url.includes('/eligibility')) {
      return eligibility
        ? Promise.resolve({ data: eligibility })
        : Promise.reject(new Error('no eligibility'))
    }
    return Promise.resolve({ data: summary })
  })
}

describe('DoctorReviews', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('shows the real average and lists reviews', async () => {
    mockGet({ summary: summaryWithReviews })
    render(<DoctorReviews doctorId={1} />)

    await waitFor(() => {
      expect(screen.getByText('Jane D.')).toBeInTheDocument()
    })
    expect(screen.getByText('Omar K.')).toBeInTheDocument()
    expect(screen.getByText('Excellent care')).toBeInTheDocument()
    expect(screen.getByText('4.5 (2)')).toBeInTheDocument()
  })

  it('shows an empty state when there are no reviews', async () => {
    mockGet({ summary: emptySummary })
    render(<DoctorReviews doctorId={1} />)

    await waitFor(() => {
      expect(screen.getByText(/Be the first to review/i)).toBeInTheDocument()
    })
  })

  it('lets an eligible patient submit a review', async () => {
    localStorage.setItem('token', 'tok')
    localStorage.setItem('role', 'patient')
    mockGet({
      summary: emptySummary,
      eligibility: { success: true, canReview: true, hasCompleted: true, alreadyReviewed: false },
    })
    axios.post.mockResolvedValue({ data: { success: true } })

    render(<DoctorReviews doctorId={1} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Submit Review/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByLabelText('4 stars'))
    fireEvent.click(screen.getByRole('button', { name: /Submit Review/i }))

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalled()
    })
    const [, body] = axios.post.mock.calls[0]
    expect(body).toMatchObject({ doctorId: 1, rating: 4 })
    await waitFor(() => {
      expect(screen.getByText(/Thank you/i)).toBeInTheDocument()
    })
  })

  it('tells an ineligible patient they cannot review yet', async () => {
    localStorage.setItem('token', 'tok')
    localStorage.setItem('role', 'patient')
    mockGet({
      summary: emptySummary,
      eligibility: { success: true, canReview: false, hasCompleted: false, alreadyReviewed: false },
    })

    render(<DoctorReviews doctorId={1} />)

    await waitFor(() => {
      expect(screen.getByText(/after completing an appointment/i)).toBeInTheDocument()
    })
    expect(screen.queryByRole('button', { name: /Submit Review/i })).not.toBeInTheDocument()
  })
})
