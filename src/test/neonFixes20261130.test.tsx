import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, renderHook, act, within } from '@testing-library/react';
import App from '../App';
import { useStorage, unfreezeSavesForTests } from '../hooks/useStorage';
import { restoreBackup } from '../utils/backup';
import type { DiceData } from '../types';

/*
 * Fixes from the 2026-11-28/29 code review, checked at the release branch
 * head: reviews/2026-11-30-neon-fixes.md.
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
const fillStorage = () => vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
  throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
});
const saveGameNamed = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  fireEvent.click(screen.getByRole('button', { name: /^Save/ }));
  fireEvent.change(screen.getByRole('textbox', { name: /name for this game/i }), { target: { value: name } });
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));
};

describe('Two tabs: switching away from the stale tab keeps the other tab\'s game (high)', () => {
  it('the app\'s own autosave on hide keeps a game another tab saved after this one opened', () => {
    render(<App />);
    // Tab A saves a game while this tab sits open with its old list
    localStorage.setItem('diceConfigs', JSON.stringify({ ...games(), 'Catan night': { name: 'Catan night', config: [die()] } }));
    act(() => { hide(); });
    expect(games()['Catan night']).toBeTruthy();
    expect(games().systemAutosave).toBeTruthy();
  });
});

describe('A game storage refuses (full storage)', () => {
  it('says storage is full, not "Saved", and the game is not listed', () => {
    render(<App />);
    fillStorage();
    saveGameNamed('Catan night');
    expect(screen.queryByText('Saved')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent(/storage is full/i);
    expect(screen.queryByText('Catan night', { selector: 'span' })).toBeNull();
  });

  it('is not kept in memory, so the next save, once there is room, works and doesn\'t carry it', () => {
    const { result } = renderHook(() => useStorage());
    const full = fillStorage();
    let saved = true;
    act(() => { saved = result.current.saveConfig('Huge game', [die()]); });
    expect(saved).toBe(false);
    expect(result.current.savedConfigs['Huge game']).toBeUndefined();
    full.mockRestore();
    act(() => { saved = result.current.saveConfig('systemAutosave', []); });
    expect(saved).toBe(true);
    expect(games()['Huge game']).toBeUndefined();
  });
});

describe('A restore too big for storage (medium)', () => {
  it('leaves the games as they were, and the next autosave keeps them', () => {
    localStorage.setItem('diceConfigs', JSON.stringify({ Mine: { name: 'Mine', config: [die()] } }));
    const { result } = renderHook(() => useStorage());
    const realSet = Storage.prototype.setItem;
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === 'appTheme') throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      realSet.call(this, key, value);
    });
    expect(restoreBackup({ version: '1.1', configs: { Theirs: { name: 'Theirs', config: [die()] } }, theme: 'theme-light' })).toBe('full');
    full.mockRestore();
    act(() => { result.current.saveConfig('systemAutosave', []); });
    expect(Object.keys(games()).sort()).toEqual(['Mine', 'systemAutosave']);
  });
});

describe('Any JSON with a "version" (low)', () => {
  it('is refused and leaves the dice size alone', () => {
    localStorage.setItem('diceScale', '1.3');
    expect(restoreBackup({ name: 'notes', version: '2.4.1' })).toBe('invalid');
    expect(localStorage.getItem('diceScale')).toBe('1.3');
  });
});

describe('A game from a hand-edited backup (low)', () => {
  it('whose name differs from its key can be deleted', () => {
    localStorage.setItem('diceConfigs', JSON.stringify({ Catan: { name: 'Catan night', config: [die()] } }));
    const { result } = renderHook(() => useStorage());
    // The Games list deletes by the name it shows
    const shown = Object.values(result.current.savedConfigs)[0].name;
    act(() => { result.current.deleteConfig(shown); });
    expect(Object.keys(games())).toEqual([]);
    expect(result.current.savedConfigs).toEqual({});
  });
});
