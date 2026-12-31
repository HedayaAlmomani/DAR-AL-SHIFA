import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup, configure } from '@testing-library/react';
import '../i18n/config';

// The machine runs many test files in parallel; give async queries room.
configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// jsdom lacks these browser APIs, which Ant Design relies on.
if (!window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
if (!window.scrollTo || window.scrollTo.toString().includes('not implemented')) window.scrollTo = vi.fn();
const { getComputedStyle } = window;
window.getComputedStyle = (elt, pseudo) => getComputedStyle(elt, pseudo ? undefined : pseudo);

// Fail any test that triggers an Ant Design deprecation warning or a missing React key.
const consoleProblems = [];
const originalConsoleError = console.error;
console.error = (...args) => {
  const text = args.map((a) => (a instanceof Error ? a.message : String(a))).join(' ');
  if (/\[antd:|is deprecated|unique "key" prop/.test(text)) consoleProblems.push(text.split('\n')[0]);
  originalConsoleError(...args);
};
const originalConsoleWarn = console.warn;
console.warn = (...args) => {
  const text = args.map(String).join(' ');
  if (/\[antd:|is deprecated/.test(text)) consoleProblems.push(text.split('\n')[0]);
  originalConsoleWarn(...args);
};
afterEach(() => {
  const problems = consoleProblems.splice(0);
  if (problems.length) throw new Error(`Console warnings during test:\n${[...new Set(problems)].join('\n')}`);
});
