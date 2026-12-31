import { useEffect, useMemo } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { App as AntApp, ConfigProvider, theme as antTheme } from 'antd';
import arEG from 'antd/locale/ar_EG';
import enUS from 'antd/locale/en_US';
import AuthProvider from './contexts/AuthProvider';
import { queryClient as defaultQueryClient } from './services/queryClient';
import { buildTheme } from './theme/buildTheme';
import { useAppTheme } from './hooks/useAppTheme';
import { useLanguage } from './hooks/useLanguage';
import AppRoutes from './routes/AppRoutes';
import { markFaviconSvg } from './components/common/brandMark';

// Mirrors the active theme onto <html> so plain CSS can use var(--app-*) colours.
function ThemeSync() {
  const { token } = antTheme.useToken();
  const { primaryColor, secondaryColor, isDark } = useAppTheme();

  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--app-primary', token.colorPrimary);
    root.setProperty('--app-primary-bg', token.colorPrimaryBg);
    root.setProperty('--app-secondary', secondaryColor);
    root.setProperty('--app-text', token.colorText);
    root.setProperty('--app-text-secondary', token.colorTextSecondary);
    root.setProperty('--app-bg-layout', token.colorBgLayout);
    root.setProperty('--app-bg-container', token.colorBgContainer);
    root.setProperty('--app-border', token.colorBorderSecondary);
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  }, [token, secondaryColor, isDark]);

  // The tab icon is the logo mark, so it takes the same colours as the logo.
  useEffect(() => {
    let icon = document.querySelector('link[rel~="icon"]');
    if (!icon) {
      icon = document.createElement('link');
      icon.rel = 'icon';
      document.head.appendChild(icon);
    }
    icon.type = 'image/svg+xml';
    icon.href = `data:image/svg+xml,${encodeURIComponent(markFaviconSvg(primaryColor, secondaryColor))}`;
  }, [primaryColor, secondaryColor]);

  return null;
}

export function ThemedApp({ children }) {
  const { isDark, primaryColor } = useAppTheme();
  const { language, isRTL } = useLanguage();
  const { t } = useTranslation();
  const themeConfig = useMemo(() => buildTheme({ isDark, primaryColor }), [isDark, primaryColor]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
    document.title = t('common.appName');
  }, [language, isRTL, t]);

  return (
    <ConfigProvider theme={themeConfig} direction={isRTL ? 'rtl' : 'ltr'} locale={isRTL ? arEG : enUS}>
      <AntApp className="app-root">
        <ThemeSync />
        {children}
      </AntApp>
    </ConfigProvider>
  );
}

export function AppProviders({ children, queryClient = defaultQueryClient }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemedApp>{children}</ThemedApp>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default function App() {
  return (
    <AppProviders>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProviders>
  );
}
