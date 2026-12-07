import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import App from '../App';
import { unfreezeSavesForTests } from '../hooks/useStorage';
import { restoreBackup } from '../utils/backup';
import type { DiceData } from '../types';

/*
 * Fixes from the 2026-12-05/06 code review, checked at master d8781fd:
 * reviews/2026-12-07-neon-fixes.md.
 */

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
beforeEach(() => { localStorage.clear(); unfreezeSavesForTests(); });
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

const die = (over: Partial<DiceData> = {}): DiceData => ({ id: 'd1', numberValue: 1, faces: 6, customFaces: [], color: '#E9EAEC', held: false, ...over });
const games = () => JSON.parse(localStorage.getItem('diceConfigs') ?? '{}');
const hide = () => {
  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
};

describe('Undo while a die\'s settings are open (high)', () => {
  it('Undo of a loaded game, with a die from it open, closes its settings and keeps the app on screen', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Games' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Catan' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: /^Settings for / })[0]);
    expect(screen.getByRole('tablist', { name: 'Die settings' })).toBeInTheDocument();
    act(() => { fireEvent.click(screen.getByRole('button', { name: /^Undo/ })); });
    expect(screen.getByRole('button', { name: /^Roll dice/ })).toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: 'Die settings' })).toBeNull();
  });
});

describe('Two tabs (medium): still fixed at master', () => {
  it('the app\'s own autosave on hide keeps a game another tab saved after this one opened', () => {
    render(<App />);
    localStorage.setItem('diceConfigs', JSON.stringify({ ...games(), 'Catan night': { name: 'Catan night', config: [die()] } }));
    act(() => { hide(); });
    expect(games()['Catan night']).toBeTruthy();
  });
});

describe('A backup with no default dice (low)', () => {
  it('leaves this device\'s default dice as they are', () => {
    const mine = JSON.stringify([die({ faces: 20 })]);
    localStorage.setItem('defaultDiceSet', mine);
    // What Export backup writes on a device with no default
    expect(restoreBackup({ version: '1.1', configs: {}, defaultSet: [] })).toBe('ok');
    expect(localStorage.getItem('defaultDiceSet')).toBe(mine);
  });

  it('a backup that has default dice still brings them', () => {
    localStorage.setItem('defaultDiceSet', JSON.stringify([die({ faces: 20 })]));
    restoreBackup({ version: '1.1', configs: {}, defaultSet: [die({ faces: 8 })] });
    expect(JSON.parse(localStorage.getItem('defaultDiceSet')!)[0].faces).toBe(8);
  });
});
