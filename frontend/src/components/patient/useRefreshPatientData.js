import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { patientKeys } from '../../services/patient';

// After booking, cancelling or rescheduling: refresh the patient's dashboard and appointments,
// the billing pages (['payments']), notifications (the backend creates some) and the
// doctor's booked slots so the freed / taken slot shows correctly.
export function useRefreshPatientData() {
  const queryClient = useQueryClient();
  return useCallback(
    (doctorId) => {
      const keys = [patientKeys.all, ['payments'], ['notifications']];
      if (doctorId) keys.push(['doctors', 'booked-slots', String(doctorId)]);
      return Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    [queryClient]
  );
}
