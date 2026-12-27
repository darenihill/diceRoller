import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
// Closing things unmount at once, as they do once a phone's exit animation ends
vi.mock('framer-motion', async () => ({
  ...(await vi.importActual<object>('framer-motion')),
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
import App from '../App';
import { UndoBar } from '../components/UndoBar';
import { addDeleted, readDeleted, dropExpired, mergeRolls, timeAgo, RECENTLY_DELETED_KEY, MAX_DELETED } from '../utils/recentlyDeleted';
import { saveItem, onSaveRefused } from '../utils/safeStorage';
import { addFaceImage, getFaceImages, resetFaceImageCache } from '../utils/faceImages';
import { buildBackup } from '../utils/backup';
import type { DiceData } from '../types';
import type { RollHistoryItem } from '../hooks/useDiceState';

// App standard 2: the Undo bar inside an open dialog, then "get it back later"
// (Daren, 2026-12-21: "Improve the design, then apps").
beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});

const DAY = 24 * 60 * 60 * 1000;
const die = (id: string, faces = 6): DiceData => ({ id, numberValue: 1, faces, customFaces: [], color: '#E9EAEC', name: '', held: false });
const roll = (id: string, at?: number): RollHistoryItem => ({ id, total: 7, details: ['7'], ...(at ? { at } : {}) });
const games = (...names: string[]) => Object.fromEntries(names.map(name => [name, { name, config: [die(name)] }]));
const saved = () => Object.keys(JSON.parse(localStorage.getItem('diceConfigs')!)).filter(n => n !== 'systemAutosave');

const openGames = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  fireEvent.click(screen.getByRole('button', { name: 'Games' }));
};
const openHistory = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  fireEvent.click(screen.getByRole('button', { name: 'History' }));
};
const openDeleted = () => fireEvent.click(screen.getByRole('button', { name: 'Recently deleted' }));
const waitOut = () => act(() => { vi.advanceTimersByTime(7100); });

beforeEach(() => {
  localStorage.clear();
  resetFaceImageCache();
  window.history.replaceState(null, '', '/');
  vi.useFakeTimers();
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('the bar inside an open dialog', () => {
  it('deleting a game shows it in Games, and it moves back out as Games closes', () => {
    localStorage.setItem('diceConfigs', JSON.stringify(games('Friday')));
    render(<App />);
    openGames();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Friday' }));
    expect(screen.getByRole('dialog')).toContainElement(screen.getByTestId('undo-bar'));
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(screen.getAllByTestId('undo-bar')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(saved()).toEqual(['Friday']);
  });

  it('the countdown carries on when the bar moves, rather than starting again', () => {
    localStorage.setItem('diceConfigs', JSON.stringify(games('Friday')));
    render(<App />);
    openGames();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Friday' }));
    act(() => { vi.advanceTimersByTime(3000); });
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    const line = screen.getByTestId('undo-bar').querySelector('path')!;
    expect(line.style.animationDelay).toBe('-3000ms');
    act(() => { vi.advanceTimersByTime(4100); });
    expect(screen.queryByTestId('undo-bar')).toBeNull();
  });

  it('a bar that goes while held lets its clock run again', () => {
    const onResume = vi.fn();
    const { unmount } = render(<UndoBar offer={{ message: 'Removed d6', undo: () => {}, back: '', big: false, key: 1 }} windowMs={7000} paused onUndo={() => {}} onDismiss={() => {}} onPause={() => {}} onResume={onResume} />);
    unmount();
    expect(onResume).toHaveBeenCalled();
  });

  it('never sits beside the question Erase everything asks', () => {
    localStorage.setItem('rollHistory', JSON.stringify([roll('a')]));
    render(<App />);
    openHistory();
    fireEvent.click(screen.getByRole('button', { name: 'Clear History' }));
    expect(screen.getByTestId('undo-bar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Stats' }));
    fireEvent.click(screen.getByRole('button', { name: 'Erase everything' }));
    expect(screen.queryByTestId('undo-bar')).toBeNull();
  });

  it('a list of faces uses the same bar, and goes when the faces change again', () => {
    localStorage.setItem('diceConfigs', JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: [{ ...die('a', 3), customFaces: ['Mia', 'Leo', 'Ava'] }] } }));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^Settings for/ }));
    fireEvent.keyDown(screen.getByRole('button', { name: /^Move face 1,/ }), { key: 'ArrowDown' });
    expect(screen.getByTestId('undo-bar')).toHaveTextContent('"Mia" moved to place 2 of 3');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: /^Face 1:.*Mia/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Faces are as they were');
    fireEvent.keyDown(screen.getByRole('button', { name: /^Move face 1,/ }), { key: 'ArrowDown' });
    fireEvent.click(screen.getByRole('button', { name: 'Remove face 3' }));
    expect(screen.getByTestId('undo-bar')).toHaveTextContent('Removed face Ava');
  });
});

describe('Recently deleted', () => {
  it('a deleted game shows there once the bar has gone, and Restore puts it back in its place, lit up', () => {
    localStorage.setItem('diceConfigs', JSON.stringify(games('Friday', 'Saturday')));
    render(<App />);
    openGames();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Friday' }));
    expect(screen.queryByRole('button', { name: 'Recently deleted' })).toBeNull();
    waitOut();
    openDeleted();
    const row = screen.getByRole('listitem');
    expect(row).toHaveTextContent('Friday');
    expect(row).toHaveTextContent('Game · Just now');
    fireEvent.click(screen.getByRole('button', { name: 'Restore Friday' }));
    expect(screen.getByRole('status')).toHaveTextContent('Friday is back');
    expect(saved()).toEqual(['Friday', 'Saturday']);
    expect(readDeleted()).toEqual([]);
    expect(screen.getByRole('dialog')).toHaveTextContent('Nothing here.');
  });

  it('Undo leaves nothing behind there', () => {
    localStorage.setItem('diceConfigs', JSON.stringify(games('Friday')));
    render(<App />);
    openGames();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Friday' }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(readDeleted()).toEqual([]);
    expect(screen.getByText('Friday').closest('.just-back')).not.toBeNull();
  });

  it('a game whose name was used again comes back beside it', () => {
    localStorage.setItem('diceConfigs', JSON.stringify(games('Friday')));
    addDeleted({ kind: 'game', name: 'Friday', config: [die('x', 20)], place: 0 });
    render(<App />);
    openGames();
    openDeleted();
    fireEvent.click(screen.getByRole('button', { name: 'Restore Friday' }));
    expect(screen.getByRole('status')).toHaveTextContent('Back as Friday (2)');
    expect(saved().sort()).toEqual(['Friday', 'Friday (2)']);
  });

  it('a cleared History comes back from History, among the rolls made since', () => {
    localStorage.setItem('rollHistory', JSON.stringify([roll('b', 2), roll('a', 1)]));
    render(<App />);
    openHistory();
    fireEvent.click(screen.getByRole('button', { name: 'Clear History' }));
    waitOut();
    openDeleted();
    expect(screen.getByRole('listitem')).toHaveTextContent('2 rolls');
    fireEvent.click(screen.getByRole('button', { name: 'Restore 2 rolls' }));
    expect(screen.getByRole('status')).toHaveTextContent('2 rolls are back');
    expect(JSON.parse(localStorage.getItem('rollHistory')!).map((r: RollHistoryItem) => r.id)).toEqual(['b', 'a']);
  });

  it('dice cleared with Clear all go back out, and Undo puts the row back', () => {
    localStorage.setItem('diceConfigs', JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: [die('a', 20)] } }));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    waitOut();
    fireEvent.click(screen.getByRole('button', { name: 'Add die' }));
    openGames();
    openDeleted();
    fireEvent.click(screen.getByRole('button', { name: 'Restore 1 d20' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('group', { name: /^d20 showing/ })).toHaveClass('just-back');
    fireEvent.click(within(screen.getByTestId('undo-bar')).getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('group', { name: /^d6 showing/ })).toBeInTheDocument();
    expect(readDeleted()).toHaveLength(1);
  });

  it('keeps rows for 30 days and no more than its cap', () => {
    vi.setSystemTime(100 * DAY);
    addDeleted({ kind: 'dice', dice: [die('old')] });
    dropExpired(100 * DAY + 30 * DAY - 1);
    expect(readDeleted()).toHaveLength(1);
    dropExpired(100 * DAY + 30 * DAY);
    expect(localStorage.getItem(RECENTLY_DELETED_KEY)).toBeNull();
    for (let i = 0; i < MAX_DELETED + 5; i++) addDeleted({ kind: 'dice', dice: [die(`d${i}`)] });
    expect(readDeleted()).toHaveLength(MAX_DELETED);
  });

  it('a damaged list shows nothing rather than breaking', () => {
    localStorage.setItem(RECENTLY_DELETED_KEY, '{oops');
    expect(readDeleted()).toEqual([]);
    localStorage.setItem(RECENTLY_DELETED_KEY, JSON.stringify([null, { id: 'a', at: 1, kind: 'game' }, { id: 'b', at: 1, kind: 'rolls', rolls: [roll('r')] }]));
    expect(readDeleted().map(i => i.id)).toEqual(['b']);
  });

  it('stays out of the backup file', () => {
    addDeleted({ kind: 'game', name: 'Secret', config: [die('a')], place: 0 });
    expect(JSON.stringify(buildBackup())).not.toContain('Secret');
  });

  it('merges rolls by time, each once, and says how long ago', () => {
    expect(mergeRolls([roll('d', 4), roll('b', 2)], [roll('c', 3), roll('b', 2), roll('a')]).rolls.map(r => r.id)).toEqual(['d', 'c', 'b', 'a']);
    expect(timeAgo(0, 59_000)).toBe('Just now');
    expect(timeAgo(0, 60_000)).toBe('1 minute ago');
    expect(timeAgo(0, 2 * 60 * 60_000)).toBe('2 hours ago');
    expect(timeAgo(0, 12 * DAY)).toBe('12 days ago');
  });
});

describe('nothing is lost on the way back', () => {
  const rolls = (n: number, prefix: string, at: number) => Array.from({ length: n }, (_, i) => roll(`${prefix}${i}`, at - i));
  const seed = (cleared: number, since: number) => {
    localStorage.setItem('rollHistory', JSON.stringify(rolls(since, 'new', 20_000)));
    addDeleted({ kind: 'rolls', rolls: rolls(cleared, 'old', 10_000) });
    render(<App />);
    openHistory();
    openDeleted();
  };
  const history = () => JSON.parse(localStorage.getItem('rollHistory')!) as RollHistoryItem[];

  it('rolls History has no room for stay in the list, and it says so', () => {
    seed(150, 120);
    fireEvent.click(screen.getByRole('button', { name: 'Restore 150 rolls' }));
    expect(history()).toHaveLength(200);
    expect(screen.getByText('80 rolls are back. History is full, so 70 stay here')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore 70 rolls' })).toBeInTheDocument();
    const all = new Set([...history(), ...(readDeleted()[0] as { rolls: RollHistoryItem[] }).rolls].map(r => r.id));
    expect(all.size).toBe(270);
  });

  it('a full History keeps the row whole', () => {
    seed(150, 200);
    fireEvent.click(screen.getByRole('button', { name: 'Restore 150 rolls' }));
    expect(screen.getByText('History is full. Clear it first, then restore these')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore 150 rolls' })).toBeInTheDocument();
  });

  it('Undo after a new game took the name says what it came back as', () => {
    localStorage.setItem('diceConfigs', JSON.stringify(games('Friday')));
    render(<App />);
    openGames();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Friday' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    const box = screen.getByRole('textbox', { name: 'Name for this game' });
    fireEvent.change(box, { target: { value: 'Friday' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(saved()).toContain('Friday (2)');
    expect(screen.queryByText('Friday is back')).toBeNull();
  });

  it('the Undo bar steps aside while Save asks Keep both or Replace it', () => {
    localStorage.setItem('diceConfigs', JSON.stringify(games('Friday', 'Beta')));
    render(<App />);
    openGames();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Beta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByTestId('undo-bar')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name for this game' }), { target: { value: 'Friday' } });
    expect(screen.queryByTestId('undo-bar')).toBeNull();
  });

  it('damaged rows are left out instead of blanking the app', () => {
    const at = Date.now();
    localStorage.setItem(RECENTLY_DELETED_KEY, JSON.stringify([
      null, { id: 'a', at, kind: 'dice', dice: [] }, { id: 'b', at, kind: 'dice', dice: [null] },
      { id: 'c', at, kind: 'rolls', rolls: [null, 3] }, { id: 'd', at, kind: 'game', name: 'Friday', config: [{ faces: 'x', customFaces: 4 }] },
    ]));
    render(<App />);
    openGames();
    openDeleted();
    expect(screen.getByRole('button', { name: 'Restore Friday' })).toBeInTheDocument();
    expect(readDeleted().map(r => r.id)).toEqual(['b', 'd']);
  });

  it('cleared dice go before a deleted game when the list is long', () => {
    addDeleted({ kind: 'game', name: 'Friday', config: [die('x')], place: 0 });
    for (let i = 0; i < MAX_DELETED + 5; i++) addDeleted({ kind: 'dice', dice: [die(`d${i}`)] });
    expect(readDeleted()).toHaveLength(MAX_DELETED);
    expect(readDeleted().at(-1)).toMatchObject({ kind: 'game', name: 'Friday' });
  });

  it('Undo keeps a die showing a face when the faces it showed go', () => {
    localStorage.setItem('defaultDiceSet', JSON.stringify([{ ...die('one'), customFaces: ['YES'] }]));
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(a => { (a as Uint32Array).fill(0xf0000000); return a; });
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Settings for/ })[0]);
    fireEvent.click(screen.getByRole('tab', { name: 'Custom Faces' }));
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    fireEvent.change(screen.getByPlaceholderText('Like Sam, Ana, Max'), { target: { value: 'NO, MAYBE, LATER' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add face' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll dice' }));
    act(() => { vi.advanceTimersByTime(3000); });
    expect(screen.queryByText('YES')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getAllByText('YES').length).toBeGreaterThan(0);
  });

  it('Undo of a full History after a roll: every roll is in History or the list', () => {
    localStorage.setItem('rollHistory', JSON.stringify(rolls(200, 'new', 20_000)));
    render(<App />);
    openHistory();
    fireEvent.click(screen.getByRole('button', { name: 'Clear History' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll dice' }));
    act(() => { vi.advanceTimersByTime(3000); });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(history()).toHaveLength(200);
    expect(readDeleted()).toMatchObject([{ kind: 'rolls', rolls: [{ id: 'new199' }] }]);
  });

  it('Restore takes over from an Undo bar still up, whose row then shows too', () => {
    localStorage.setItem('rollHistory', JSON.stringify(rolls(150, 'new', 20_000)));
    addDeleted({ kind: 'rolls', rolls: rolls(150, 'old', 10_000) });
    render(<App />);
    openHistory();
    fireEvent.click(screen.getByRole('button', { name: 'Clear History' }));
    openDeleted();
    fireEvent.click(screen.getByRole('button', { name: 'Restore 150 rolls' }));
    expect(screen.queryByTestId('undo-bar')).toBeNull();
    expect(screen.getByText('150 rolls are back')).toBeInTheDocument();
    expect(readDeleted()).toMatchObject([{ kind: 'rolls', rolls: { length: 150 } }]);
  });

  it('Undo of a cleared History keeps a roll made since', () => {
    localStorage.setItem('rollHistory', JSON.stringify([roll('a', 5), roll('b', 4)]));
    render(<App />);
    openHistory();
    fireEvent.click(screen.getByRole('button', { name: 'Clear History' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll dice' }));
    act(() => { vi.advanceTimersByTime(3000); });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(history()).toHaveLength(3);
  });
});

describe('storage is full', () => {
  it('a row too big to keep leaves the others in place', () => {
    limit(3000);
    addDeleted({ kind: 'game', name: 'Friday', config: [die('x')], place: 0 });
    addDeleted({ kind: 'rolls', rolls: Array.from({ length: 200 }, (_, i) => roll(`r${i}`)) });
    expect(readDeleted()).toMatchObject([{ name: 'Friday' }]);
  });


  /** A browser that holds only `room` characters in all */
  const limit = (room: number) => {
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      let used = 0;
      for (let i = 0; i < this.length; i++) { const k = this.key(i)!; if (k !== key) used += k.length + this.getItem(k)!.length; }
      if (used + key.length + value.length > room) throw new DOMException('full', 'QuotaExceededError');
      real.call(this, key, value);
    });
  };

  it('the oldest rows give way to a new save', () => {
    const refused = vi.fn();
    const stop = onSaveRefused(refused);
    addDeleted({ kind: 'dice', dice: [die('a', 4)] });
    addDeleted({ kind: 'dice', dice: [die('b', 8)] });
    const now = localStorage.getItem(RECENTLY_DELETED_KEY)!.length + RECENTLY_DELETED_KEY.length;
    limit(now + 20);
    expect(saveItem('game', 'x'.repeat(60))).toBe(true);
    expect(refused).not.toHaveBeenCalled();
    expect(readDeleted().map(i => i.kind === 'dice' && i.dice[0].faces)).toEqual([8]);
    stop();
  });

  it('a save that can never fit takes nothing', () => {
    addDeleted({ kind: 'dice', dice: [die('old')] });
    limit(500);
    expect(saveItem('game', 'x'.repeat(600))).toBe(false);
    expect(readDeleted()).toHaveLength(1);
  });

  it('pictures only a deleted game names give way to a new picture', () => {
    const pic = (c: string) => `data:image/png;base64,${c.repeat(400)}`;
    const id = addFaceImage(pic('A'))!;
    addDeleted({ kind: 'dice', dice: [{ ...die('a', 1), customFaces: [`1:img:${id}`] }] });
    limit(900);
    const next = addFaceImage(pic('B'));
    expect(next).not.toBeNull();
    expect(Object.keys(getFaceImages())).toEqual([next]);
    expect(readDeleted()).toHaveLength(1);
  });
});
