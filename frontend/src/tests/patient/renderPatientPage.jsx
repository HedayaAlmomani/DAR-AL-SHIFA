import { configure } from '@testing-library/react';
import { ConfigProvider } from 'antd';
import { renderWithProviders } from '../renderWithProviders';
import { patientSession } from './fixtures';

// antd pages are heavy in jsdom; when the whole suite runs in parallel, role queries can
// take longer than the 1s default, so give async queries more room in these files.
configure({ asyncUtilTimeout: 5000 });

// jsdom never fires transitionend, so antd dialogs would stay mid-animation after closing.
// Turning motion off (test-only) lets closed dialogs unmount immediately.
export function renderPatientPage(ui, { session = patientSession, ...options } = {}) {
  return renderWithProviders(<ConfigProvider theme={{ token: { motion: false } }}>{ui}</ConfigProvider>, {
    session,
    ...options,
  });
}
