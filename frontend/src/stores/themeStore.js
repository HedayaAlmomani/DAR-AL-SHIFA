import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const DEFAULT_PRIMARY = '#2563eb';
export const DEFAULT_SECONDARY = '#0d9488';

export const COLOR_PRESETS = [
  '#2563eb', '#0d9488', '#0891b2', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#16a34a', '#475569',
];

const LEGACY_DEFAULTS = ['#1890ff', '#722ed1'];

export const useThemeStore = create(
  persist(
    (set) => ({
      isDark: false,
      primaryColor: DEFAULT_PRIMARY,
      secondaryColor: DEFAULT_SECONDARY,
      setIsDark: (isDark) => set({ isDark }),
      toggleDark: () => set((s) => ({ isDark: !s.isDark })),
      setPrimaryColor: (primaryColor) => set({ primaryColor }),
      setSecondaryColor: (secondaryColor) => set({ secondaryColor }),
      resetColors: () => set({ primaryColor: DEFAULT_PRIMARY, secondaryColor: DEFAULT_SECONDARY }),
    }),
    {
      name: 'theme-storage',
      version: 2,
      partialize: ({ isDark, primaryColor, secondaryColor }) => ({ isDark, primaryColor, secondaryColor }),
      // Version 1 stored the old Ant blue/purple defaults; move those users onto the new palette.
      migrate: (state) => ({
        isDark: !!state?.isDark,
        primaryColor: LEGACY_DEFAULTS.includes(state?.primaryColor) ? DEFAULT_PRIMARY : state?.primaryColor || DEFAULT_PRIMARY,
        secondaryColor: LEGACY_DEFAULTS.includes(state?.secondaryColor) ? DEFAULT_SECONDARY : state?.secondaryColor || DEFAULT_SECONDARY,
      }),
    }
  )
);
