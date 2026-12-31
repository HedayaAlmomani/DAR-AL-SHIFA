import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { SPECIALISATIONS } from './doctorUtils';

// Select options for the doctor's specialisation. Values stay in English (the backend stores them);
// only the labels are translated. A stored value outside the list is kept as its own option.
export function useSpecialisationOptions(current) {
  const { t } = useTranslation();
  return useMemo(() => {
    const labels = {
      'General Surgery': t('doctor.specialisations.generalSurgery'),
      Cardiology: t('doctor.specialisations.cardiology'),
      Dermatology: t('doctor.specialisations.dermatology'),
      Neurology: t('doctor.specialisations.neurology'),
      Orthopedics: t('doctor.specialisations.orthopedics'),
      Pediatrics: t('doctor.specialisations.pediatrics'),
      Psychiatry: t('doctor.specialisations.psychiatry'),
      Ophthalmology: t('doctor.specialisations.ophthalmology'),
      ENT: t('doctor.specialisations.ent'),
      Gynecology: t('doctor.specialisations.gynecology'),
      Urology: t('doctor.specialisations.urology'),
      Oncology: t('doctor.specialisations.oncology'),
      Radiology: t('doctor.specialisations.radiology'),
      Anesthesiology: t('doctor.specialisations.anesthesiology'),
      'General Practice': t('doctor.specialisations.generalPractice'),
    };
    const values = current && !SPECIALISATIONS.includes(current) ? [current, ...SPECIALISATIONS] : SPECIALISATIONS;
    return values.map((value) => ({ value, label: labels[value] || value }));
  }, [t, current]);
}
