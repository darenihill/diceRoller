import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import App from '../App';
import { Dice } from '../components/Dice';
import { unfreezeSavesForTests } from '../hooks/useStorage';
import { readDeleted } from '../utils/recentlyDeleted';
import type { DiceData } from '../types';

/*
 * Fixes from the 2026-12-23 deep review (stories, slow spots, first five
 * minutes): reviews/2026-12-23-stories.md and -speed.md.
 */

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
beforeEach(() => { localStorage.clear(); unfreezeSavesForTests(); });
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); document.getElementById('root')?.remove(); });

const die = (over: Partial<DiceData> = {}): DiceData => ({ id: 'd1', numberValue: 1, faces: 6, customFaces: [], color: '#E9EAEC', held: false, ...over });
const chore = die({ id: 'c1', name: 'Chore', faces: 3, customFaces: ['Dishes', 'Trash', 'Laundry'] });
const outLast = (dice: DiceData[]) =>
  localStorage.setItem('diceConfigs', JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: dice } }));
const openGames = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  fireEvent.click(screen.getByRole('button', { name: /^Games/ }));
};

describe('Dice replaced by a game keep a copy in Recently deleted', () => {
  it('loading a Popular game keeps your hand-made die, and Undo takes the row out', () => {
    outLast([chore]);
    render(<App />);
    openGames();
    fireEvent.click(screen.getByRole('button', { name: /^Catan/ }));
    const rows = readDeleted();
    expect(rows).toHaveLength(1);
    expect(rows[0].kind === 'dice' && rows[0].dice.map(d => d.name)).toEqual(['Chore']);
    act(() => { fireEvent.click(screen.getByRole('button', { name: /^Undo/ })); });
    expect(readDeleted()).toHaveLength(0);
  });

  it('leaves no row when the dice replaced are a built-in game, which Games still has', () => {
    outLast([
      die({ id: 'r', faces: 6, color: '#E32227', name: 'Red' }),
      die({ id: 'y', faces: 6, color: '#FFD700', name: 'Yellow' }),
    ]);
    render(<App />);
    openGames();
    fireEvent.click(screen.getByRole('button', { name: /^Yatzee/ }));
    expect(readDeleted()).toHaveLength(0);
  });
});

describe('Dice replaced by a typed roll', () => {
  const putOut = (text: string) => {
    fireEvent.change(screen.getByLabelText('Type a roll, like 2d6+3 or d20 adv'), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: 'Put out these dice' }));
  };

  it('keep your own die in Recently deleted', () => {
    localStorage.setItem('rpgMode', 'true');
    outLast([chore]);
    render(<App />);
    putOut('d20');
    const rows = readDeleted();
    expect(rows).toHaveLength(1);
    expect(rows[0].kind === 'dice' && rows[0].dice.map(d => d.name)).toEqual(['Chore']);
  });

  it('but not the plain dice an earlier typed roll put out, which typing again brings back', () => {
    localStorage.setItem('rpgMode', 'true');
    outLast([chore]);
    render(<App />);
    putOut('d20');
    putOut('8d6');
    expect(readDeleted()).toHaveLength(1);
  });
});

describe('A landing page reloaded mid-game', () => {
  const landOn = (preset: string) => {
    const root = document.createElement('div');
    root.id = 'root';
    root.dataset.start = JSON.stringify({ preset });
    document.body.appendChild(root);
    return root;
  };

  it('keeps the faces its dice were showing', () => {
    outLast([
      die({ id: 'r', faces: 6, color: '#E32227', name: 'Red', numberValue: 4, currentFaceIndex: 3 }),
      die({ id: 'y', faces: 6, color: '#FFD700', name: 'Yellow', numberValue: 3, currentFaceIndex: 2 }),
    ]);
    const root = landOn('Catan');
    render(<App />, { container: root });
    expect(screen.getByRole('group', { name: /Red showing 4/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Yellow showing 3/ })).toBeInTheDocument();
    expect(readDeleted()).toHaveLength(0);
  });

  it('still opens with its own dice over different ones, which wait in Recently deleted', () => {
    outLast([chore]);
    const root = landOn('Catan');
    render(<App />, { container: root });
    expect(screen.getByRole('group', { name: /Red showing 1/ })).toBeInTheDocument();
    expect(readDeleted()).toHaveLength(1);
  });
});

describe('Hold from the keyboard', () => {
  it('keeps focus on the hold button as it turns into the HELD tag', () => {
    const props = { onToggleHold: () => {}, onOpenSettings: () => {}, onRemove: () => {}, onReveal: () => {} };
    const { rerender } = render(<Dice dice={die({ name: 'Boss' })} {...(props as never)} />);
    const button = screen.getByRole('button', { name: 'Hold Boss' });
    button.focus();
    fireEvent.click(button);
    rerender(<Dice dice={die({ name: 'Boss', held: true })} {...(props as never)} />);
    const held = screen.getByRole('button', { name: 'Hold Boss' });
    expect(held).toHaveAttribute('aria-pressed', 'true');
    expect(document.activeElement).toBe(held);
  });
});

void React; void within;
