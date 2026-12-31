import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { paymentKeys, paymentsApi } from '../../services/payments';

const selectPayments = (data) => data?.payments ?? [];
const selectAppointments = (data) => data?.appointments ?? [];

export function useMyPayments(options = {}) {
  return useQuery({ queryKey: paymentKeys.mine(), queryFn: paymentsApi.listMine, select: selectPayments, ...options });
}

// The patient's appointments, used for appointment status (payable? refundable?) and fees.
export function useBillingAppointments(options = {}) {
  return useQuery({
    queryKey: paymentKeys.appointments(),
    queryFn: paymentsApi.myAppointments,
    select: selectAppointments,
    ...options,
  });
}

export function useOutstanding(options = {}) {
  return useQuery({ queryKey: paymentKeys.outstanding(), queryFn: paymentsApi.outstanding, ...options });
}

// After a payment or refund: refresh billing data plus the patient dashboard/appointments
// (other pages keep their queries under ['patient']) and notifications (the backend creates some).
export function useInvalidateBilling() {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      Promise.all(
        [paymentKeys.all, ['patient'], ['appointments'], ['notifications']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey })
        )
      ),
    [queryClient]
  );
}
