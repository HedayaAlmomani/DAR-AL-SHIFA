import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import axios from 'axios'
import DoctorRatingPanel from '../components/DoctorRatingPanel'

vi.mock('axios')

describe('DoctorRatingPanel', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows the doctor\'s average, total and reviews from the API', async () => {
    axios.get.mockResolvedValue({ data: { success: true, averageRating: 4.5, reviewCount: 2, reviews: [
      { id: 1, rating: 5, comment: 'Great doctor', createdAt: '2026-06-01T00:00:00.000Z', patientName: 'Jane D.' },
      { id: 2, rating: 4, comment: '', createdAt: '2026-06-02T00:00:00.000Z', patientName: 'Omar K.' },
    ] } })

    render(<DoctorRatingPanel doctorId={7} />)

    await waitFor(() => expect(screen.getByText('Jane D.')).toBeInTheDocument())
    expect(screen.getByText('Great doctor')).toBeInTheDocument()
    expect(screen.getByText('4.5')).toBeInTheDocument() // big average number
    expect(axios.get).toHaveBeenCalledWith(expect.stringContaining('/api/reviews/doctor/7'))
  })

  it('shows an empty state when the doctor has no reviews', async () => {
    axios.get.mockResolvedValue({ data: { success: true, averageRating: 0, reviewCount: 0, reviews: [] } })
    render(<DoctorRatingPanel doctorId={7} />)
    await waitFor(() => expect(screen.getByText('No reviews yet.')).toBeInTheDocument())
    expect(screen.getByText('—')).toBeInTheDocument() // no average to show
  })

  it('does not fetch without a doctor id', async () => {
    render(<DoctorRatingPanel doctorId={undefined} />)
    expect(axios.get).not.toHaveBeenCalled()
  })
})
