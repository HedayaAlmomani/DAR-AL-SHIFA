import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { specialtiesApi, specialtyKeys } from '../services/specialties';
import { specialtyLabel as builtInLabel } from '../components/public/specialties';

const FIVE_MINUTES = 5 * 60 * 1000;

/**
 * The specialities admins manage, loaded from GET /specialties and shared by every page.
 *
 * - specialties: [{ id, name, nameAr, doctorCount }]
 * - options:     Select options ({ value: English name, label: name in the current language }),
 *                sorted by the label so Arabic lists read alphabetically too
 * - label(name): a speciality's name in the current language. Arabic uses nameAr when set;
 *                a name not in the list (or before it loads) falls back to the built-in
 *                translations, then to the name itself.
 * - has(name):   whether the name is in the list
 */
export function useSpecialties() {
  const { t, i18n } = useTranslation();
  const isArabic = (i18n.resolvedLanguage || i18n.language) === 'ar';
  const query = useQuery({
    queryKey: specialtyKeys.list(),
    queryFn: specialtiesApi.list,
    staleTime: FIVE_MINUTES,
    select: (res) => res?.specialties ?? [],
  });
  const { data, isLoading, isError, isSuccess, refetch } = query;

  const derived = useMemo(() => {
    const specialties = data ?? [];
    const byName = new Map(specialties.map((s) => [s.name, s]));
    const label = (name) => {
      const found = byName.get(name);
      if (found) return (isArabic && found.nameAr) || found.name;
      return builtInLabel(t, name);
    };
    return {
      specialties,
      options: specialties
        .map((s) => ({ value: s.name, label: label(s.name) }))
        .sort((a, b) => a.label.localeCompare(b.label, isArabic ? 'ar' : 'en')),
      label,
      has: (name) => byName.has(name),
    };
  }, [data, isArabic, t]);

  return { ...derived, isLoading, isError, isSuccess, refetch };
}

// Just the translated name, for components that only display a speciality.
export function useSpecialtyLabel() {
  return useSpecialties().label;
}
