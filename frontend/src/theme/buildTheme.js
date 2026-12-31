import { theme } from 'antd';

const FONT_FAMILY =
  "'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, 'Noto Sans Arabic', Tahoma, 'Helvetica Neue', Arial, sans-serif";

export function buildTheme({ isDark, primaryColor }) {
  return {
    algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: primaryColor,
      colorInfo: primaryColor,
      colorSuccess: '#16a34a',
      colorWarning: '#d97706',
      colorError: '#dc2626',
      borderRadius: 10,
      borderRadiusLG: 14,
      fontFamily: FONT_FAMILY,
      fontSize: 14,
      controlHeight: 38,
      colorBgLayout: isDark ? '#0b1220' : '#f4f7fb',
      ...(isDark && {
        colorBgContainer: '#111a2e',
        colorBgElevated: '#16213a',
        colorBorderSecondary: '#1f2b45',
        colorBorder: '#2a3854',
      }),
    },
    components: {
      Layout: {
        headerBg: isDark ? '#111a2e' : '#ffffff',
        siderBg: isDark ? '#111a2e' : '#ffffff',
        bodyBg: isDark ? '#0b1220' : '#f4f7fb',
        headerPadding: '0 24px',
        headerHeight: 64,
      },
      Menu: {
        itemBorderRadius: 10,
        itemMarginInline: 10,
        itemHeight: 44,
        activeBarBorderWidth: 0,
        itemBg: 'transparent',
        subMenuItemBg: 'transparent',
      },
      Card: { paddingLG: 22 },
      Table: { headerBg: isDark ? '#16213a' : '#f8fafc' },
      Button: { fontWeight: 500 },
    },
  };
}
