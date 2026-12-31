import { useMemo } from 'react';
import { useSpecialties } from '../../hooks/useSpecialties';

// Select options for the doctor's speciality, from the list admins manage (values stay in
// English, as the backend stores them). The doctor's current speciality stays selectable
// even if it is not in the list (yet), so the form never shows a bare value.
export function useSpecialisationOptions(current) {
  const { options, label, has } = useSpecialties();
  return useMemo(
    () => (current && !has(current) ? [{ value: current, label: label(current) }, ...options] : options),
    [current, options, label, has]
  );
}
