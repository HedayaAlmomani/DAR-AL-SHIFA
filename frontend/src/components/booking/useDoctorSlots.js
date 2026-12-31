import { useQuery } from '@tanstack/react-query';
import { doctorKeys, doctorsApi } from '../../services/doctors';

export function useDoctorAvailability(doctorId) {
  return useQuery({
    queryKey: doctorKeys.availability(doctorId),
    queryFn: () => doctorsApi.availability(doctorId),
    enabled: !!doctorId,
    select: (data) => ({
      availability: data?.availability ?? [],
      duration: data?.appointmentDuration ?? 30,
    }),
  });
}

export function useBookedSlots(doctorId, dateStr) {
  return useQuery({
    queryKey: doctorKeys.bookedSlots(doctorId, dateStr),
    queryFn: () => doctorsApi.bookedSlots(doctorId, dateStr),
    enabled: !!doctorId && !!dateStr,
    select: (data) => data?.bookedSlots ?? [],
    staleTime: 10 * 1000,
  });
}
