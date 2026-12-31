import { expect, vi } from 'vitest';
import { configure, waitFor } from '@testing-library/react';

// Ant Design pages take a while to render when all test files run in parallel;
// give findBy*/waitFor more than the 1 s default.
configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 60000 });

// jsdom never fires transitionend, so a closed antd Modal stays in the DOM in its "leave" state.
// Treat a modal as closed once it is gone or leaving.
export const expectModalClosed = (title) =>
  waitFor(() => {
    const open = [...document.querySelectorAll('.ant-modal')].filter(
      (m) => !/leave/.test(m.className) && (!title || m.textContent.includes(title))
    );
    expect(open).toHaveLength(0);
  });
