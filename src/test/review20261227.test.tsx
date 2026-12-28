import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import LZString from 'lz-string';
import App from '../App';
import { Dice } from '../components/Dice';
import { dieLabel, UNDO_WINDOW_MS } from '../hooks/useUndo';
import { hasMatchingDice } from '../hooks/useDiceState';
import { deletedName } from '../utils/recentlyDeleted';
import { parseRollNotation } from '../utils/rollNotation';
import { storageBlocked } from '../utils/safeStorage';
import { landingPages } from '../../landing/pages.mjs';
import type { DiceData } from '../types';

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear(); window.history.replaceState(null, '', '/'); });

const die = (id: string, faces: number, customFaces: string[] = [], more: Partial<DiceData> = {}): DiceData =>
  ({ id, numberValue: 1, faces, currentFaceIndex: 0, customFaces, color: '#ff0000', held: false, ...more });
const open = (dice: DiceData[]) => {
  localStorage.setItem('diceConfigs', JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: dice } }));
  const view = render(<App />);
  act(() => { vi.advanceTimersByTime(50); });
  return view;
};
const say = () => screen.getAllByRole('status').map(e => e.textContent).join(' ');

describe('review, December 27', () => {
  it('ADV with one d20 says it needs two, and says nothing once there are two', () => {
    localStorage.setItem('rpgMode', 'true');
    const { unmount } = open([die('a', 20)]);
    fireEvent.click(screen.getByTestId('roll-type-chip'));
    fireEvent.click(screen.getByRole('button', { name: 'ADV' }));
    expect(say()).toContain('Advantage needs two of the same die');
    unmount();
    localStorage.clear();
    localStorage.setItem('rpgMode', 'true');
    open([die('a', 20), die('b', 20)]);
    fireEvent.click(screen.getByTestId('roll-type-chip'));
    fireEvent.click(screen.getByRole('button', { name: 'DIS' }));
    expect(document.body.textContent).not.toContain('needs two of the same die');
  });

  it('ADV says so once the Undo bar has gone, and not with a roll waiting in the box', () => {
    localStorage.setItem('rpgMode', 'true');
    open([die('a', 20), die('b', 20)]);
    fireEvent.click(document.querySelector('[data-dice-id]')!);
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove/ })[0]);
    fireEvent.click(screen.getByTestId('roll-type-chip'));
    fireEvent.click(screen.getByRole('button', { name: 'ADV' }));
    expect(document.body.textContent).not.toContain('needs two of the same die');
    act(() => { vi.advanceTimersByTime(UNDO_WINDOW_MS + 100); });
    expect(say()).toContain('Advantage needs two of the same die');
    act(() => { vi.advanceTimersByTime(8000); });
    fireEvent.change(screen.getByLabelText(/^Type a roll, like/), { target: { value: 'd20 adv' } });
    fireEvent.click(screen.getByRole('button', { name: 'DIS' }));
    expect(document.body.textContent).not.toContain('needs two of the same die');
  });

  it('ADV still says so once the typed roll in the box has been rolled', () => {
    localStorage.setItem('rpgMode', 'true');
    open([die('a', 6)]);
    fireEvent.change(screen.getByLabelText(/^Type a roll, like/), { target: { value: 'd20+5' } });
    fireEvent.click(document.querySelector('[data-roll-button]')!);
    act(() => { vi.advanceTimersByTime(UNDO_WINDOW_MS + 5000); });
    fireEvent.click(screen.getByTestId('roll-type-chip'));
    fireEvent.click(screen.getByRole('button', { name: 'ADV' }));
    expect(say()).toContain('Advantage needs two of the same die');
  });

  it("Undo's own message shows before the one ADV has waiting", () => {
    localStorage.setItem('rpgMode', 'true');
    open([die('a', 20), die('b', 6)]);
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove/ })[0]);
    fireEvent.click(screen.getByTestId('roll-type-chip'));
    fireEvent.click(screen.getByRole('button', { name: 'ADV' }));
    fireEvent.click(screen.getByRole('button', { name: /^Undo/ }));
    expect(say()).toMatch(/is back/);
    act(() => { vi.advanceTimersByTime(4000); });
    expect(say()).toContain('Advantage needs two of the same die');
  });

  it('only plain dice of one kind count as a pair', () => {
    expect(hasMatchingDice([die('a', 20), die('b', 6)])).toBe(false);
    expect(hasMatchingDice([die('a', 10, ['00', '10']), die('b', 10)])).toBe(false);
    expect(hasMatchingDice([die('a', 6), die('b', 6)])).toBe(true);
  });

  it('the D&D and d20 pages say how to get the second d20', () => {
    for (const slug of ['dnd-dice-roller', 'd20-roller']) {
      expect(landingPages.find(p => p.slug === slug)!.body).toContain('Type <strong>d20+5 adv</strong>');
    }
  });

  it('a dropped 1 or 20 does not glow', () => {
    const noop = () => {};
    const show = (more: Partial<DiceData>) => render(
      <Dice dice={die('a', 20, [], more)} isRolling={false} isRevealed={false} onReveal={noop} onToggleHold={noop} onOpenSettings={noop} onRemove={noop} />,
    ).container.innerHTML;
    expect(show({ isCrit1: true })).toMatch(/crit1/);
    expect(show({ isCrit1: true, dropped: true })).not.toMatch(/crit1/);
    expect(show({ isCrit20: true, dropped: true })).not.toMatch(/crit20/);
  });

  it("names the word it can't read as it was typed", () => {
    const note = (t: string) => { const r = parseRollNotation(t); return r.ok ? '' : r.note; };
    expect(note('roll with advantage')).toContain('"roll"');
    expect(note('d20 damage')).toContain('"damage"');
    expect(note('2d6*3')).toContain('"*"');
  });

  it('a die or dice with words and no name go by the words', () => {
    const chores = die('a', 6, ['Dishes', 'Trash', 'Vacuum', 'Laundry']);
    expect(dieLabel(chores)).toBe('Dishes, Trash, Vacuum…');
    expect(dieLabel(die('a', 6, ['A very long face text indeed', 'B']))).toBe('A very long face…, B');
    expect(dieLabel(die('a', 6, ['1', '2', '3', '4', '5', '6']))).toBe('d6');
    expect(deletedName({ kind: 'dice', dice: [chores, die('b', 6, ['Leo', 'Ana'])] })).toBe('Dishes, Trash, Vacuum… + 1 more');
  });

  it('a first visit by a share link says so', () => {
    const data = LZString.compressToEncodedURIComponent(JSON.stringify([die('a', 6, ['Leo', 'Ana'])]));
    window.history.replaceState(null, '', `/#share=${data}`);
    render(<App />);
    act(() => { vi.advanceTimersByTime(50); });
    expect(say()).toContain('Opened shared dice');
  });

  it('says the browser keeps nothing when storage is off, not that it is full', () => {
    expect(storageBlocked()).toBe(false);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('off'); });
    expect(storageBlocked()).toBe(true);
    vi.restoreAllMocks();
    localStorage.setItem('x', '1');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    expect(storageBlocked()).toBe(false);
  });

  it('Tab goes round the open menu and its button', () => {
    open([die('a', 6)]);
    const toggle = screen.getByRole('button', { name: 'Open menu' });
    toggle.focus();
    fireEvent.click(toggle);
    const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey });
    tab();
    expect(document.activeElement).toHaveTextContent('Donate');
    tab(true);
    expect(document.activeElement).toBe(toggle);
    tab(true);
    expect(document.activeElement).toHaveTextContent('Clear all');
    tab();
    expect(document.activeElement).toBe(toggle);
  });

  it('More icons moves focus to the first new icon, and an empty Add says what it needs', () => {
    open([die('a', 6, ['Sam'])]);
    fireEvent.click(document.querySelector('[data-dice-id]')!);
    fireEvent.click(screen.getAllByRole('button', { name: /^Settings for/ })[0]);
    act(() => { vi.advanceTimersByTime(50); });
    const dialog = screen.getByRole('dialog');
    if (!within(dialog).queryByLabelText('Custom face text')) fireEvent.click(within(dialog).getByRole('button', { name: 'Text' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add face' }));
    expect(dialog).toHaveTextContent('Type a word for the face first');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Icons' }));
    const before = within(dialog).getAllByRole('button', { name: /^Add \w+ face$/ }).length;
    fireEvent.click(within(dialog).getByRole('button', { name: 'More icons' }));
    act(() => { vi.advanceTimersByTime(50); });
    const icons = within(dialog).getAllByRole('button', { name: /^Add \w+ face$/ });
    expect(icons.length).toBeGreaterThan(before);
    expect(icons.indexOf(document.activeElement as HTMLElement)).toBeGreaterThanOrEqual(before);
  });
});
