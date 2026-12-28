import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import App from '../App';
import { addFaceImage, getFaceImages, importFaceImages, MAX_FACE_IMAGES, resetFaceImageCache } from '../utils/faceImages';
import { loadSavedRolls, MAX_SAVED_ROLLS } from '../utils/savedRolls';
import type { DiceData } from '../types';

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); resetFaceImageCache(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear(); resetFaceImageCache(); });

const PIC = 'data:image/jpeg;base64,AAAA';
const PICTURES = 'diceFaceImages';
const die = (id: string, faces: number, customFaces: string[] = []): DiceData =>
  ({ id, numberValue: 1, faces, currentFaceIndex: 0, customFaces, color: '#ff0000', held: false });
const open = (dice: DiceData[]) => {
  localStorage.setItem('diceConfigs', JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: dice } }));
  const view = render(<App />);
  act(() => { vi.advanceTimersByTime(50); });
  return view;
};
const rolls = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `Roll ${i + 1}`, text: `d20+${i + 1}` }));
const saveRoll = (text: string, name: string) => {
  fireEvent.change(screen.getByLabelText(/^Type a roll, like/), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: /^Save (this )?roll/i }));
  fireEvent.change(screen.getByLabelText(/^Name for/), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
};
const undo = () => {
  act(() => { vi.advanceTimersByTime(600); });
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
};

describe('saved rolls and Undo', () => {
  it('Undo on a full list adds no 21st roll, and the removed one waits in Recently deleted', () => {
    localStorage.setItem('rpgMode', 'true');
    localStorage.setItem('savedRolls', JSON.stringify(rolls(MAX_SAVED_ROLLS)));
    open([die('a', 20)]);
    fireEvent.click(screen.getByRole('button', { name: /^Remove Roll 3$/ }));
    saveRoll('3d6', 'Newest');
    undo();
    expect(JSON.parse(localStorage.getItem('savedRolls')!)).toHaveLength(MAX_SAVED_ROLLS);
    expect(loadSavedRolls().map(r => r.name)).toContain('Newest');
    expect(localStorage.getItem('recentlyDeleted')).toContain('Roll 3');
    expect(document.body.textContent).toContain('Roll 3 is in Recently deleted');
  });

  it('Undo after its name was taken again brings the roll back under the next free name', () => {
    localStorage.setItem('rpgMode', 'true');
    localStorage.setItem('savedRolls', JSON.stringify([{ name: 'Sword', text: '2d6+3' }]));
    open([die('a', 20)]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Sword' }));
    saveRoll('d8', 'Sword');
    undo();
    expect(loadSavedRolls().map(r => `${r.name} ${r.text}`)).toEqual(['Sword (2) 2d6+3', 'Sword 1d8']);
    expect(document.body.textContent).toContain('Back as Sword (2)');
  });
});

describe('Undo of a saved roll, second read', () => {
  const removeSwordFrom = (list: { name: string; text: string }[]) => {
    localStorage.setItem('rpgMode', 'true');
    localStorage.setItem('savedRolls', JSON.stringify(list));
    open([die('a', 20)]);
    fireEvent.click(screen.getByRole('button', { name: `Remove ${list[0].name}` }));
  };

  it('adds no copy when another tab brought it back already', () => {
    const sword = JSON.stringify([{ name: 'Sword', text: '2d6+3' }]);
    removeSwordFrom(JSON.parse(sword));
    localStorage.setItem('savedRolls', sword);
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'savedRolls', newValue: sword, storageArea: localStorage })); });
    undo();
    expect(loadSavedRolls().map(r => r.name)).toEqual(['Sword']);
  });

  it('does not say it is in Recently deleted when it is not', () => {
    removeSwordFrom(rolls(MAX_SAVED_ROLLS));
    saveRoll('3d6', 'Newest');
    localStorage.removeItem('recentlyDeleted');
    undo();
    expect(document.body.textContent).toContain('You can keep 20 saved rolls. Remove one to add another.');
  });
});

describe('messages while an Undo bar is up', () => {
  it('stay clear of the storage message when it takes the place of the Undo bar', () => {
    localStorage.setItem('rpgMode', 'true');
    localStorage.setItem('savedRolls', JSON.stringify([{ name: 'Sword', text: '2d6+3' }]));
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return !this.isConnected ? 0 : this.getAttribute('role') === 'alert' ? 90 : 56;
    });
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const css = real(el, pseudo);
      return el.textContent === 'Saved Bow' ? new Proxy(css, { get: (t, k) => k === 'position' ? 'fixed' : Reflect.get(t, k) }) : css;
    });
    open([die('a', 20)]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Sword' }));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    saveRoll('d8', 'Bow');
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('Saved Bow').style.marginBottom).toBe('98px');
  });

  it('stay the same element when the bar goes, so they are not read twice', () => {
    localStorage.setItem('rpgMode', 'true');
    localStorage.setItem('savedRolls', JSON.stringify([{ name: 'Sword', text: '2d6+3' }]));
    open([die('a', 20)]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Sword' }));
    saveRoll('d8', 'Bow');
    const message = screen.getByText('Saved Bow');
    act(() => { vi.advanceTimersByTime(600); });
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByTestId('undo-bar')).toBeNull();
    expect(screen.getByText('Saved Bow')).toBe(message);
    expect(message.style.marginBottom).toBe('');
  });

  it('show above the bar, which stays', () => {
    localStorage.setItem('rpgMode', 'true');
    localStorage.setItem('savedRolls', JSON.stringify([{ name: 'Sword', text: '2d6+3' }]));
    open([die('a', 20)]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Sword' }));
    const bar = screen.getByTestId('undo-bar');
    saveRoll('d8', 'Bow');
    expect(screen.getByText('Saved Bow')).toBeTruthy();
    // The same bar, so its countdown and focus carry on
    expect(screen.getByTestId('undo-bar')).toBe(bar);
  });

  it('that were up before the action leave when its Undo bar comes', () => {
    localStorage.setItem('rpgMode', 'true');
    open([die('a', 20)]);
    saveRoll('d8', 'Bow');
    expect(screen.getByText('Saved Bow')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Bow' }));
    expect(screen.getByTestId('undo-bar').textContent).toContain('Removed Bow');
    expect(screen.queryByText('Saved Bow')).toBeNull();
  });
});

describe('face pictures and other tabs', () => {
  // Another tab writes the shared store, and this one is told
  const otherTab = (value: string | null) => {
    if (value === null) localStorage.removeItem(PICTURES);
    else localStorage.setItem(PICTURES, value);
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: PICTURES, newValue: value, storageArea: localStorage })); });
  };
  const stored = () => Object.keys(JSON.parse(localStorage.getItem(PICTURES) ?? '{}')).sort();
  const withPhoto = () => {
    localStorage.setItem(PICTURES, JSON.stringify({ mine: PIC }));
    resetFaceImageCache();
    open([die('a', 2, ['1:img:mine', '2'])]);
  };

  it('puts back a picture on the dice here that another tab let go', () => {
    withPhoto();
    otherTab('{}');
    expect(stored()).toEqual(['mine']);
    expect(getFaceImages().mine).toBe(PIC);
  });

  it('keeps what the other tab added as well', () => {
    withPhoto();
    otherTab(JSON.stringify({ theirs: PIC }));
    expect(stored()).toEqual(['mine', 'theirs']);
    expect(getFaceImages().theirs).toBe(PIC);
  });

  it('a picture no die here shows stays gone', () => {
    withPhoto();
    otherTab(JSON.stringify({ mine: PIC, old: PIC }));
    otherTab(JSON.stringify({ mine: PIC }));
    expect(stored()).toEqual(['mine']);
  });

  it('goes back when storage is full too, and Recently deleted makes room', () => {
    withPhoto();
    localStorage.setItem('recentlyDeleted', JSON.stringify([{ id: 'r', at: Date.now(), kind: 'savedRoll', name: 'Bow', text: 'd8', place: 0 }]));
    localStorage.setItem(PICTURES, '{}');
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === PICTURES && this.getItem('recentlyDeleted')) throw new Error('full');
      real.call(this, key, value);
    });
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: PICTURES, newValue: '{}', storageArea: localStorage })); });
    expect(stored()).toEqual(['mine']);
  });

  it('Erase everything in another tab is not undone, then or later', () => {
    withPhoto();
    otherTab(null);
    expect(localStorage.getItem(PICTURES)).toBeNull();
    otherTab(JSON.stringify({ later: PIC }));
    expect(stored()).toEqual(['later']);
  });

  it('is put back too when this tab writes before it hears of the other', () => {
    withPhoto();
    localStorage.setItem(PICTURES, '{}');
    const id = addFaceImage(PIC, [die('a', 2, ['1:img:mine', '2'])])!;
    expect(stored()).toEqual([id, 'mine'].sort());
  });
});

describe('a backup\'s pictures', () => {
  const many = (n: number, letter: string) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${letter}${i}`, PIC]));

  it('take the room of pictures nothing uses any more', () => {
    localStorage.setItem(PICTURES, JSON.stringify(many(MAX_FACE_IMAGES, 'old')));
    localStorage.setItem('defaultDiceSet', JSON.stringify([die('d', 2, ['1:img:old7', '2'])]));
    resetFaceImageCache();
    expect(importFaceImages({ new1: PIC, new2: PIC })).toBe(true);
    expect(Object.keys(getFaceImages()).sort()).toEqual(['new1', 'new2', 'old7']);
  });

  it('take it from Recently deleted when that is all that is left', () => {
    localStorage.setItem(PICTURES, JSON.stringify(many(MAX_FACE_IMAGES, 'old')));
    const dice = [die('d', 200, Object.keys(many(MAX_FACE_IMAGES, 'old')).map((id, i) => `${i}:img:${id}`))];
    localStorage.setItem('recentlyDeleted', JSON.stringify([{ id: 'r', at: Date.now(), kind: 'dice', dice }]));
    resetFaceImageCache();
    expect(importFaceImages({ new1: PIC })).toBe(true);
    expect(getFaceImages().new1).toBe(PIC);
  });

  it('leave yours alone when there is room, and say so when there is not', () => {
    localStorage.setItem(PICTURES, JSON.stringify({ spare: PIC }));
    resetFaceImageCache();
    expect(importFaceImages({ new1: PIC })).toBe(true);
    expect(Object.keys(getFaceImages()).sort()).toEqual(['new1', 'spare']);
    const all = many(MAX_FACE_IMAGES, 'k');
    localStorage.setItem(PICTURES, JSON.stringify(all));
    localStorage.setItem('defaultDiceSet', JSON.stringify([die('d', 200, Object.keys(all).map((id, i) => `${i}:img:${id}`))]));
    resetFaceImageCache();
    expect(importFaceImages({ new1: PIC })).toBe(false);
    expect(getFaceImages().new1).toBe(PIC);
  });
});
