import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import LZString from 'lz-string';
import App from '../App';
import { HistoryModal } from '../components/modals/HistoryModal';
import { unfreezeSavesForTests } from '../hooks/useStorage';
import { restoreBackup } from '../utils/backup';
import { readDeleted } from '../utils/recentlyDeleted';
import type { DiceData } from '../types';
import type { RollHistoryItem } from '../hooks/useDiceState';

/*
 * Fixes from the 2026-12-22 deep review (stories, STRIDE, fresh eyes):
 * reviews/2026-12-22-security.md and reviews/2026-12-22-fresh-eyes.md.
 */

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
beforeEach(() => { localStorage.clear(); unfreezeSavesForTests(); });
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

const die = (over: Partial<DiceData> = {}): DiceData => ({ id: 'd1', numberValue: 1, faces: 6, customFaces: [], color: '#E9EAEC', held: false, ...over });
const roll = (id: string, total: number): RollHistoryItem => ({ id, total, details: [String(total)] });
const history = () => JSON.parse(localStorage.getItem('rollHistory') ?? '[]') as RollHistoryItem[];

describe('A backup replaces nothing for good', () => {
  it('a game of yours with the same name as one in the backup waits in Recently deleted', () => {
    localStorage.setItem('diceConfigs', JSON.stringify({ Catan: { name: 'Catan', config: [die({ faces: 20 })] } }));
    expect(restoreBackup({ version: '1.1', configs: { Catan: { name: 'Catan', config: [die({ faces: 8 })] } } })).toBe('ok');
    const rows = readDeleted();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'game', name: 'Catan' });
    expect(rows[0].kind === 'game' && rows[0].config[0].faces).toBe(20);
  });

  it('the dice out last time, kept among the games, are not taken for a game of yours', () => {
    localStorage.setItem('diceConfigs', JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: [die({ faces: 20 })] } }));
    restoreBackup({ version: '1.1', configs: { systemAutosave: { name: 'systemAutosave', config: [die({ faces: 8 })] } } });
    expect(readDeleted()).toHaveLength(0);
  });

  it('the same game in the backup leaves nothing in Recently deleted', () => {
    const config = [die({ faces: 20 })];
    localStorage.setItem('diceConfigs', JSON.stringify({ Catan: { name: 'Catan', config } }));
    restoreBackup({ version: '1.1', configs: { Catan: { name: 'Catan', config } } });
    expect(readDeleted()).toHaveLength(0);
  });

  it('rolls the backup does not carry wait in Recently deleted', () => {
    localStorage.setItem('rollHistory', JSON.stringify([roll('mine', 7), roll('both', 3)]));
    restoreBackup({ version: '1.1', configs: {}, rollHistory: [roll('both', 3), roll('theirs', 9)] });
    expect(history().map(r => r.id)).toEqual(['both', 'theirs']);
    const rows = readDeleted();
    expect(rows).toHaveLength(1);
    expect(rows[0].kind === 'rolls' && rows[0].rolls.map(r => r.id)).toEqual(['mine']);
  });
});

describe('Two open tabs share one History', () => {
  it('a roll in another tab shows here, and this tab\'s next write keeps it', () => {
    render(<App />);
    const other = [roll('other-tab', 11)];
    act(() => {
      localStorage.setItem('rollHistory', JSON.stringify(other));
      window.dispatchEvent(new StorageEvent('storage', { key: 'rollHistory', newValue: JSON.stringify(other), storageArea: localStorage }));
    });
    expect(history().map(r => r.id)).toContain('other-tab');
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    expect(screen.getByText('Rolls (1)')).toBeInTheDocument();
  });
});

describe('A share link that replaces your dice', () => {
  const lunch = { id: 'l1', numberValue: 1, faces: 6, customFaces: [], color: '#E9EAEC', name: 'Lunch', held: false };
  const fire = [{ faces: 20, customFaces: [], color: '#E32227', name: 'Fire' }];
  const openLink = () => act(() => {
    window.history.replaceState(null, '', '/#share=' + LZString.compressToEncodedURIComponent(JSON.stringify(fire)));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  afterEach(() => { window.history.replaceState(null, '', '/'); });

  it('keeps them in Recently deleted, and Undo takes the row out again', () => {
    localStorage.setItem('diceConfigs', JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: [lunch] } }));
    render(<App />);
    openLink();
    expect(screen.getByText('Opened shared dice')).toBeInTheDocument();
    const rows = readDeleted();
    expect(rows).toHaveLength(1);
    expect(rows[0].kind === 'dice' && rows[0].dice.map(d => d.name)).toEqual(['Lunch']);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(readDeleted()).toHaveLength(0);
  });
});

describe('Default dice opening over your last dice', () => {
  it('keeps the last dice in Recently deleted, so an edit is not lost once the bar goes', () => {
    const lunch = die({ id: 'l1', name: 'Villain' });
    localStorage.setItem('defaultDiceSet', JSON.stringify([die({ id: 'h1', name: 'Hero' })]));
    localStorage.setItem('diceConfigs', JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: [lunch] } }));
    render(<App />);
    expect(screen.getByText('Opened your default dice')).toBeInTheDocument();
    const rows = readDeleted();
    expect(rows).toHaveLength(1);
    expect(rows[0].kind === 'dice' && rows[0].dice.map(d => d.name)).toEqual(['Villain']);
  });

  it('keeps one row when the app opens twice over, as development does', () => {
    localStorage.setItem('defaultDiceSet', JSON.stringify([die({ id: 'h1', name: 'Hero' })]));
    localStorage.setItem('diceConfigs', JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: [die({ id: 'l1', name: 'Villain' })] } }));
    render(<React.StrictMode><App /></React.StrictMode>);
    expect(readDeleted()).toHaveLength(1);
    act(() => { fireEvent.click(screen.getByRole('button', { name: /^Undo/ })); });
    expect(readDeleted()).toHaveLength(0);
  });
});

describe('Frequency', () => {
  const words = [die({ customFaces: ['Red', 'Blue', 'Green'], faces: 3 })];
  it('says word dice have no total to count, instead of a "Total 0" bar', () => {
    render(<HistoryModal isOpen onClose={() => {}} onClearHistory={() => {}} dice={words}
      rollHistory={[roll('a', 0), roll('b', 0), roll('c', 0)]} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Frequency' }));
    expect(screen.getByTestId('freq-no-numbers')).toBeInTheDocument();
    expect(screen.queryByText('Total 0:')).toBeNull();
  });

  it('says the same with an RPG modifier, which used to make every total 2', () => {
    render(<HistoryModal isOpen onClose={() => {}} onClearHistory={() => {}} dice={words} rpgMode modifier={2}
      rollHistory={[roll('a', 2), roll('b', 2), roll('c', 2)]} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Frequency' }));
    expect(screen.getByTestId('freq-no-numbers')).toBeInTheDocument();
  });

  it('names no "furthest from fair" when every count is within a roll of fair', () => {
    const coin = [die({ faces: 2 })];
    const { container } = render(<HistoryModal isOpen onClose={() => {}} onClearHistory={() => {}} dice={coin}
      rollHistory={[roll('a', 1), roll('b', 2), roll('c', 1), roll('d', 2)]} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Frequency' }));
    expect(container.ownerDocument.querySelector('[data-furthest]')).toBeNull();
  });
});
