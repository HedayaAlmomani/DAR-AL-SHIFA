import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cwd } from 'node:process';
import { describe, expect, it } from 'vitest';
import { ROUTES } from '../../routes/routeTable';
import { Pages } from '../../routes/pages';
import { ROLE_MENUS, PUBLIC_LINKS } from '../../components/layouts/menus';

const newPaths = Object.values(ROUTES).flat().map((r) => r.path).concat('/settings');

describe('route table', () => {
  it('keeps every route of the original app', () => {
    const oldApp = readFileSync(join(cwd(), 'src-old/App.jsx'), 'utf8');
    const oldPaths = [...new Set([...oldApp.matchAll(/path="([^"]+)"/g)].map((m) => m[1]))];
    expect(oldPaths.length).toBeGreaterThanOrEqual(35);
    const missing = oldPaths.filter((p) => !newPaths.includes(p));
    expect(missing).toEqual([]);
  });

  it('points every route at a registered page', () => {
    for (const route of Object.values(ROUTES).flat()) expect(Pages[route.page], route.path).toBeTruthy();
  });

  it('only links menus to real routes', () => {
    const toPattern = (p) => new RegExp(`^${p.replace(/:[^/]+/g, '[^/]+')}$`);
    const links = [...Object.values(ROLE_MENUS).flat().filter((e) => e.path).map((e) => e.path), ...PUBLIC_LINKS.map((l) => l.to)];
    const dead = links.filter((l) => !newPaths.some((p) => toPattern(p).test(l)));
    expect(dead).toEqual([]);
  });
});
