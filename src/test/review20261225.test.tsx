import React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import App from '../App';
import { addDeleted, deletedFrom, deletedName, readDeleted } from '../utils/recentlyDeleted';
import { insertSavedRoll, loadSavedRolls, nextFreeRollName } from '../utils/savedRolls';
import { freezeSaves, unfreezeSavesForTests } from '../hooks/useStorage';
import { addFaceImage, getFaceImages, resetFaceImageCache } from '../utils/faceImages';
import { restoreBackup } from '../utils/backup';
import { hasNoTotal } from '../utils/rollGroups';
import { luckSet } from '../utils/fairOdds';
import { generateId } from '../utils/diceUtils';
import type { DiceData } from '../types';

/**
 * Deep review 2026-12-25 (reviews/2026-12-25-stories.md, -heuristics.md):
 * dice are kept as they change, and faces or saved rolls that are replaced or
 * removed can still be had back once Undo has gone.
 */
const die = (name: string, faces: string[] = []): DiceData => ({
  id: generateId(), numberValue: 1, faces: faces.length || 6, currentFaceIndex: 0, name, customFaces: faces, color: '#E9EAEC', held: false,
});
const chore = () => die('Chore', ['Dishes', 'Trash', 'Vacuum']);
const store = (games: Record<string, DiceData[]>) => localStorage.setItem('diceConfigs',
  JSON.stringify(Object.fromEntries(Object.entries(games).map(([name, config]) => [name, { name, config }]))));
const autosave = (): DiceData[] | undefined => JSON.parse(localStorage.getItem('diceConfigs') ?? '{}').systemAutosave?.config;
const rows = () => readDeleted().map(r => `${deletedFrom(r)}:${deletedName(r)}`);
const tap = (name: string | RegExp) => fireEvent.click(screen.getAllByRole('button', { name })[0]);
const menu = (name: string) => { tap('Open menu'); tap(name); };
const settings = () => {
  fireEvent.click(document.querySelector('[data-dice-id]')!);
  tap(/^Settings for/);
};
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); localStorage.clear(); unfreezeSavesForTests(); window.location.hash = ''; });
afterEach(() => { vi.useRealTimers(); localStorage.clear(); unfreezeSavesForTests(); });

describe('the dice are kept as they change, not only as the page goes', () => {
  it('a new die is saved a moment later, with no page event', () => {
    store({ systemAutosave: [chore()] });
    render(<App />);
    fireEvent.click(screen.getByTitle('Add a die'));
    wait(500);
    expect(autosave()).toHaveLength(2);
  });

  it('leaves saved games alone', () => {
    store({ Chores: [chore()], systemAutosave: [chore()] });
    render(<App />);
    fireEvent.click(screen.getByTitle('Add a die'));
    wait(500);
    expect(JSON.parse(localStorage.getItem('diceConfigs')!).Chores.config[0].name).toBe('Chore');
  });

  it('writes nothing once a backup or Erase everything has frozen saving', () => {
    store({ systemAutosave: [chore()] });
    render(<App />);
    wait(500);
    fireEvent.click(screen.getByTitle('Add a die'));
    freezeSaves();
    wait(500);
    expect(autosave()).toHaveLength(1);
  });
});

describe('a new number of faces, when the die had its own', () => {
  const plus = () => {
    store({ systemAutosave: [chore()] });
    render(<App />);
    settings();
    fireEvent.click(screen.getByRole('tab', { name: 'Die Settings' }));
    fireEvent.click(screen.getByTitle('Increase faces'));
  };

  it('keeps the old faces in Recently deleted', () => {
    plus();
    expect(rows()).toEqual(['Replaced faces:Chore']);
    const [row] = readDeleted();
    expect(row.kind === 'die' && row.die.customFaces).toEqual(['Dishes', 'Trash', 'Vacuum']);
  });

  it('Undo puts them back and leaves no row', () => {
    plus();
    tap(/^Undo/);
    expect(rows()).toEqual([]);
    wait(500);
    expect(autosave()![0].customFaces).toEqual(['Dishes', 'Trash', 'Vacuum']);
  });

  it('leaves no row when a saved game has the same die', () => {
    const list = [chore()];
    store({ Chores: list, systemAutosave: list });
    render(<App />);
    settings();
    fireEvent.click(screen.getByRole('tab', { name: 'Die Settings' }));
    fireEvent.click(screen.getByTitle('Increase faces'));
    expect(rows()).toEqual([]);
  });
});

describe('Color every face differently', () => {
  const colorAll = (list: DiceData[]) => {
    store({ systemAutosave: list });
    render(<App />);
    settings();
    fireEvent.click(screen.getByRole('tab', { name: 'Custom Faces' }));
    const open = screen.queryByRole('button', { name: /Color every face differently/ });
    if (!open) tap('Color');
    tap(/Color every face differently/);
  };

  it('Undo puts back the colors picked one by one', () => {
    const mine = { ...chore() };
    colorAll([mine]);
    expect(screen.getByText('Colored every face')).toBeTruthy();
    tap(/^Undo/);
    wait(500);
    expect(autosave()![0].customFaces).toEqual(['Dishes', 'Trash', 'Vacuum']);
  });
});

describe('saved rolls that are removed or replaced', () => {
  const sword = { name: 'Sword', text: '2d6+3' };
  const start = () => {
    localStorage.setItem('savedRolls', JSON.stringify([sword, { name: 'Fireball', text: '8d6' }]));
    localStorage.setItem('rpgMode', 'true');
    render(<App />);
  };

  it('a removed one waits in Recently deleted, and Restore puts it back in its place', () => {
    start();
    tap('Remove Sword');
    expect(rows()).toEqual(['Saved roll 2d6+3:Sword']);
    wait(8000);
    menu('Games');
    tap('Recently deleted');
    tap('Restore Sword');
    expect(loadSavedRolls().map(r => r.name)).toEqual(['Sword', 'Fireball']);
    expect(rows()).toEqual([]);
  });

  it('Undo leaves no row', () => {
    start();
    tap('Remove Sword');
    tap(/^Undo/);
    expect(loadSavedRolls().map(r => r.name)).toEqual(['Sword', 'Fireball']);
    expect(rows()).toEqual([]);
  });

  it('one replaced under its name waits there too, and comes back beside the new one', () => {
    start();
    fireEvent.change(screen.getByLabelText(/^Type a roll, like/), { target: { value: '1d8' } });
    tap('Save this roll');
    fireEvent.change(screen.getByLabelText(/^Name for/), { target: { value: 'Sword' } });
    tap('Save');
    expect(rows()).toEqual(['Saved roll 2d6+3:Sword']);
    wait(8000);
    menu('Games');
    tap('Recently deleted');
    tap('Restore Sword');
    expect(loadSavedRolls()).toContainEqual({ name: 'Sword (2)', text: '2d6+3' });
    expect(loadSavedRolls().find(r => r.name === 'Sword')?.text).not.toBe('2d6+3');
  });

  it('a row that can no longer be read as a roll is dropped', () => {
    addDeleted({ kind: 'savedRoll', name: 'Bad', text: 'nonsense', place: 0 });
    expect(readDeleted()).toEqual([]);
  });

  it('names stay within their limit, and a taken name is never doubled', () => {
    expect(nextFreeRollName('Sword', ['Sword', 'Sword (2)'])).toBe('Sword (3)');
    expect(nextFreeRollName('A very long roll nam', ['A very long roll nam'])).toHaveLength(20);
    expect(insertSavedRoll([sword], { name: 'Sword', text: '1d4' }, 0)).toEqual([sword]);
  });
});

describe('small gaps from the same review', () => {
  it('Save says why it is off without a name', () => {
    store({ systemAutosave: [chore()] });
    render(<App />);
    menu('Save');
    expect(screen.queryByText('Type a name to save it.')).toBeNull();
    fireEvent.change(screen.getByLabelText('Name for this game'), { target: { value: ' ' } });
    expect(screen.getByText('Type a name to save it.')).toBeTruthy();
    expect((within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('Help says what the padlock and the gear are, and what Clear all leaves', () => {
    render(<App />);
    menu('Help');
    const text = screen.getByRole('dialog').textContent;
    expect(text).toContain('Hold (the padlock)');
    expect(text).toContain('Settings (the gear)');
    expect(text).toContain('Your games and History stay.');
  });

  it('a saved game says its name again after a reload, until its dice change', () => {
    store({ systemAutosave: [chore()], 'Friday lunch': [chore()] });
    render(<App />);
    expect(screen.getByTitle('Friday lunch')).toBeTruthy();
  });

  it('other dice take no name from a saved game', () => {
    store({ systemAutosave: [{ ...chore(), name: 'Other' }], 'Friday lunch': [chore()] });
    render(<App />);
    expect(screen.queryByTitle('Friday lunch')).toBeNull();
  });
});

describe('word dice have no total in History', () => {
  const roll = (dice: DiceData[], extra = {}) => ({ id: 'r', total: 0, details: ['Chore: Dishes'], set: luckSet(dice), ...extra });
  const zero = () => ({ ...chore(), customFaces: ['0', '1'] });

  it('leaves the 0 out only where no face can score', () => {
    expect(hasNoTotal(roll([chore()]))).toBe(true);
    expect(hasNoTotal(roll([chore(), zero()]))).toBe(false);
    expect(hasNoTotal(roll([zero()]))).toBe(false);
    expect(hasNoTotal(roll([chore()], { modifier: 5, total: 5 }))).toBe(false);
    expect(hasNoTotal(roll([], { set: undefined }))).toBe(false);
    expect(hasNoTotal({ id: 's', total: 0, single: true, details: ['Chore: Dishes'] })).toBe(true);
    expect(hasNoTotal({ id: 's', total: 0, single: true, details: ['d2 #1: 0'] })).toBe(false);
  });
});

describe('removing one of two identical faces', () => {
  it('has Undo, like any other face', async () => {
    store({ systemAutosave: [{ ...chore(), customFaces: ['Pizza', 'Tacos', 'Pizza'] }] });
    render(<App />);
    tap(/^Settings for/);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove face 3' }));
    expect(screen.getByText(/Removed face Pizza/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /^Undo/ })[0]);
    expect(await screen.findByRole('button', { name: 'Remove face 3' })).toBeTruthy();
  });
});

describe('found by the second read', () => {
  it('a photo on a die just removed stays while its Undo is up, then goes', () => {
    resetFaceImageCache();
    const id = addFaceImage('data:image/png;base64,AAAA')!;
    const photo = { ...chore(), customFaces: ['Dishes', `Trash:img:${id}`] };
    store({ systemAutosave: [photo, { ...chore(), id: 'other', name: 'Other' }] });
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove Chore/ })[0]);
    wait(1000);
    const another = addFaceImage('data:image/png;base64,BBBB')!;
    expect(Object.keys(getFaceImages())).toEqual(expect.arrayContaining([id, another]));
    wait(8000);
    expect(Object.keys(getFaceImages())).not.toContain(id);
  });

  it('a second tap on Color every face differently keeps the Undo to the picked colors', () => {
    store({ systemAutosave: [chore()] });
    render(<App />);
    settings();
    fireEvent.click(screen.getByRole('tab', { name: 'Custom Faces' }));
    if (!screen.queryByRole('button', { name: /Color every face differently/ })) tap('Color');
    tap(/Color every face differently/);
    tap(/Color every face differently/);
    tap(/^Undo/);
    wait(500);
    expect(autosave()![0].customFaces).toEqual(['Dishes', 'Trash', 'Vacuum']);
  });

  it('a one-face die keeps its face when a new number replaces it', () => {
    store({ systemAutosave: [{ ...chore(), customFaces: ['Only'], faces: 1 }] });
    render(<App />);
    settings();
    fireEvent.click(screen.getByRole('tab', { name: 'Die Settings' }));
    fireEvent.click(screen.getByTitle('Increase faces'));
    expect(rows()).toEqual(['Replaced faces:Chore']);
  });

  it('a saved roll the backup replaces waits in Recently deleted', () => {
    localStorage.setItem('savedRolls', JSON.stringify([{ name: 'Sword', text: '2d6+3' }, { name: 'Bow', text: '1d8' }]));
    expect(restoreBackup({ version: '1.1', savedRolls: [{ name: 'Sword', text: '1d8' }, { name: 'Bow', text: '1d8' }] })).toBe('ok');
    expect(rows()).toEqual(['Saved roll 2d6+3:Sword']);
  });
});
