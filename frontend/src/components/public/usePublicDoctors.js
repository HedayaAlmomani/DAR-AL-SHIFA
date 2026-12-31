import { useQuery } from '@tanstack/react-query';
import { doctorKeys, doctorsApi } from '../../services/doctors';

const toList = (data) => data?.doctors ?? [];

// Every approved doctor (GET /doctors), shared by the home, about and doctors pages.
export function useAllDoctors() {
  return useQuery({ queryKey: doctorKeys.list(), queryFn: () => doctorsApi.list(), select: toList });
}

// Approved doctors of one specialisation, filtered by the server (symptom checker results).
export function useDoctorsBySpecialty(specialisation) {
  return useQuery({
    queryKey: doctorKeys.list({ specialisation }),
    queryFn: () => doctorsApi.list({ specialisation }),
    enabled: !!specialisation,
    select: toList,
  });
}

// Highest rated first (real averages), then most reviewed; keeps API order for ties.
export function sortByRating(doctors) {
  return [...doctors].sort(
    (a, b) => (b.averageRating || 0) - (a.averageRating || 0) || (b.reviewCount || 0) - (a.reviewCount || 0)
  );
}
