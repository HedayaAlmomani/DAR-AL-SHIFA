import { useThemeStore } from '../stores/themeStore';

export function useAppTheme() {
  const isDark = useThemeStore((s) => s.isDark);
  const primaryColor = useThemeStore((s) => s.primaryColor);
  const secondaryColor = useThemeStore((s) => s.secondaryColor);
  const setIsDark = useThemeStore((s) => s.setIsDark);
  const toggleDark = useThemeStore((s) => s.toggleDark);
  const setPrimaryColor = useThemeStore((s) => s.setPrimaryColor);
  const setSecondaryColor = useThemeStore((s) => s.setSecondaryColor);
  const resetColors = useThemeStore((s) => s.resetColors);
  return { isDark, primaryColor, secondaryColor, setIsDark, toggleDark, setPrimaryColor, setSecondaryColor, resetColors };
}
