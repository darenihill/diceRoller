import React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import App from '../App';
import { RecentlyDeletedModal } from '../components/modals/RecentlyDeletedModal';
import { buildBackup, restoreBackup } from '../utils/backup';
import { addFaceImage, getFaceImages, importFaceImages, resetFaceImageCache } from '../utils/faceImages';
import { addDeleted, deletedName, readDeleted } from '../utils/recentlyDeleted';
import { unfreezeSavesForTests } from '../hooks/useStorage';
import { generateId } from '../utils/diceUtils';
import type { DiceData } from '../types';

/**
 * Deep review 2026-12-24 (reviews/2026-12-24-stories.md, -security.md): what
 * is replaced, removed or imported over can still be had back, and a second
 * open tab doesn't write over saved rolls or pictures.
 */
const die = (name: string, faces: string[] = [], extra: Partial<DiceData> = {}): DiceData => ({
  id: generateId(), numberValue: 1, faces: faces.length || 6, currentFaceIndex: 0, name, customFaces: faces, color: '#E9EAEC', held: false, ...extra,
});
const chore = () => die('Chore', ['Dishes', 'Trash']);
const dinner = () => die('Dinner', ['Pizza', 'Tacos']);
const store = (games: Record<string, DiceData[]>) => localStorage.setItem('diceConfigs',
  JSON.stringify(Object.fromEntries(Object.entries(games).map(([name, config]) => [name, { name, config }]))));
const games = () => JSON.parse(localStorage.getItem('diceConfigs')!);
const names = (list: DiceData[]) => list.map(d => d.name);
const rows = () => readDeleted().map(r => `${r.kind}:${deletedName(r)}`);
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const menu = (name: string) => { tap('Open menu'); tap(name); };
const PNG = (n: string) => `data:image/png;base64,${n}`;

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });
beforeEach(() => { localStorage.clear(); resetFaceImageCache(); unfreezeSavesForTests(); window.location.hash = ''; });

describe('Replace it, when saving over a game', () => {
  const replace = () => {
    store({ Chores: [chore()], systemAutosave: [dinner()] });
    render(<App />);
    menu('Save');
    fireEvent.change(screen.getByLabelText('Name for this game'), { target: { value: 'Chores' } });
    tap('Replace it');
  };

  it('keeps the old game in Recently deleted', () => {
    replace();
    expect(names(games().Chores.config)).toEqual(['Dinner']);
    expect(rows()).toEqual(['game:Chores']);
  });

  it('Undo puts the old game back and leaves no row', () => {
    replace();
    tap(/^Undo/);
    expect(names(games().Chores.config)).toEqual(['Chore']);
    expect(rows()).toEqual([]);
    expect(screen.getByText('Old Chores is back')).toBeTruthy();
    // The dice out aren't that game, so its name leaves the header
    expect(document.querySelector('header')?.textContent ?? '').not.toContain('Chores');
  });

  it('the same dice saved again leave no row', () => {
    const same = [chore()];
    store({ Chores: same, systemAutosave: same });
    render(<App />);
    menu('Save');
    fireEvent.change(screen.getByLabelText('Name for this game'), { target: { value: 'Chores' } });
    tap('Replace it');
    expect(rows()).toEqual([]);
  });
});

describe('Restore in Recently deleted', () => {
  const restore = () => {
    store({ systemAutosave: [dinner()] });
    addDeleted({ kind: 'dice', dice: [chore()] });
    render(<App />);
    menu('Games');
    tap('Recently deleted');
    tap('Restore Chore');
  };

  it('keeps the dice it replaces', () => {
    restore();
    expect(rows()).toEqual(['dice:Dinner']);
  });

  it('Undo swaps them back', () => {
    restore();
    tap(/^Undo/);
    expect(rows()).toEqual(['dice:Chore']);
  });
});

describe('Removing one die', () => {
  it('with its own faces waits in Recently deleted, and Restore adds it to the dice out', () => {
    store({ systemAutosave: [chore(), dinner()] });
    render(<App />);
    tap('Remove Chore');
    expect(rows()).toEqual(['die:Chore']);
    tap('Dismiss');
    menu('Games');
    tap('Recently deleted');
    tap('Restore Chore');
    expect(rows()).toEqual([]);
    expect(screen.getByRole('button', { name: 'Remove Chore' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove Dinner' })).toBeTruthy();
  });

  it('waits without its photos, which the owner wants gone from the phone; photos alone leave no row', () => {
    store({ systemAutosave: [die('Kids', ['Mia:img:pic1', 'Leo']), die('Pets', [':img:pic2', ':img:pic3']), dinner()] });
    render(<App />);
    tap('Remove Kids');
    tap('Remove Pets');
    expect(readDeleted().map(r => r.kind === 'die' && r.die.customFaces)).toEqual([['Mia', 'Leo']]);
  });

  it('Undo leaves no row', () => {
    store({ systemAutosave: [chore(), dinner()] });
    render(<App />);
    tap('Remove Chore');
    tap(/^Undo/);
    expect(rows()).toEqual([]);
  });

  it('two in a row come back with one Undo, and leave no rows', () => {
    store({ systemAutosave: [chore(), dinner(), die('Plain')] });
    render(<App />);
    tap('Remove Chore');
    tap('Remove Dinner');
    expect(rows()).toEqual(['die:Dinner', 'die:Chore']);
    tap(/^Undo/);
    expect(rows()).toEqual([]);
    expect(screen.getByRole('button', { name: 'Remove Chore' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove Dinner' })).toBeTruthy();
  });

  it('a plain die, a copy of one still out, and one in a saved game leave no row', () => {
    store({ Dinners: [dinner()], systemAutosave: [die('Plain'), chore(), chore(), dinner()] });
    render(<App />);
    tap('Remove Plain');
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove Chore' })[0]);
    tap('Remove Dinner');
    expect(rows()).toEqual([]);
  });

  it('stays in the list when 50 dice are out', () => {
    store({ systemAutosave: Array.from({ length: 50 }, () => die('')) });
    addDeleted({ kind: 'die', die: chore() });
    render(<App />);
    menu('Games');
    tap('Recently deleted');
    tap('Restore Chore');
    expect(rows()).toEqual(['die:Chore']);
    expect(screen.getByText('Not restored. Remove a die first (50 max).')).toBeTruthy();
  });

  it('with no name goes by its faces', () => {
    expect(deletedName({ kind: 'die', die: die('', ['Dishes', 'Trash', 'Vacuum', 'Dust']) })).toBe('Dishes, Trash, Vacuum…');
  });
});

describe('Backups', () => {
  it('carry the dice out now, not the ones from when the page was last hidden', () => {
    store({ systemAutosave: [chore()] });
    expect(names((buildBackup([dinner()]).configs.systemAutosave as { config: DiceData[] }).config)).toEqual(['Dinner']);
  });

  it('with no dice of their own leave yours out', () => {
    expect(restoreBackup({ version: '1.1', configs: {} }, [dinner()])).toBe('ok');
    expect(names(games().systemAutosave.config)).toEqual(['Dinner']);
  });

  it('keep the dice and default dice they replace in Recently deleted', async () => {
    store({ systemAutosave: [dinner()] });
    render(<App />);
    localStorage.setItem('defaultDiceSet', JSON.stringify([die('Mine', ['A', 'B'])]));
    menu('Games');
    const backup = { version: '1.1', configs: { systemAutosave: { name: 'systemAutosave', config: [chore()] } }, defaultSet: [chore()] };
    const input = document.querySelector('input[type=file]')!;
    fireEvent.change(input, { target: { files: [new File([JSON.stringify(backup)], 'b.json')] } });
    await waitFor(() => expect(rows()).toEqual(['dice:Dinner', 'dice:Mine']));
  });

  const importNow = (backup: object) => {
    const input = document.querySelector('input[type=file]')!;
    fireEvent.change(input, { target: { files: [new File([JSON.stringify(backup)], 'b.json')] } });
    return waitFor(() => expect(screen.getByText(/Backup imported/)).toBeTruthy());
  };

  it('made or imported with no dice out leave your dice out', () => {
    store({ systemAutosave: [chore()] });
    const empty = buildBackup([]);
    expect((empty.configs.systemAutosave as { config: DiceData[] }).config).toEqual([]);
    expect(restoreBackup(empty, [dinner()])).toBe('ok');
    expect(names(games().systemAutosave.config)).toEqual(['Dinner']);
  });

  it('close an Undo still up, so it can\'t write over the backup, and keep the pictures of the dice they bring', async () => {
    store({ systemAutosave: [chore(), dinner()] });
    render(<App />);
    tap('Remove Chore');
    menu('Games');
    await importNow({ version: '1.1', configs: { systemAutosave: { name: 'systemAutosave', config: [die('Kids', ['Mia:img:theirs', 'Leo'])] } },
      faceImages: { theirs: PNG('AAAA') } });
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull();
    expect(rows()).toEqual(['dice:Dinner', 'die:Chore']);
    expect(Object.keys(getFaceImages())).toEqual(['theirs']);
  });

  it('with the default dice out on screen keep them once', async () => {
    store({ systemAutosave: [dinner()] });
    localStorage.setItem('defaultDiceSet', JSON.stringify([dinner()]));
    render(<App />);
    menu('Games');
    await importNow({ version: '1.1', configs: { systemAutosave: { name: 'systemAutosave', config: [chore()] } }, defaultSet: [chore()] });
    expect(rows()).toEqual(['dice:Dinner']);
  });
});

it('Set default keeps the default dice it replaces', () => {
  store({ systemAutosave: [dinner()] });
  render(<App />);
  localStorage.setItem('defaultDiceSet', JSON.stringify([chore()]));
  menu('Set default');
  expect(rows()).toEqual(['dice:Chore']);
  tap(/^Undo/);
  expect(rows()).toEqual([]);
  expect(names(JSON.parse(localStorage.getItem('defaultDiceSet')!))).toEqual(['Chore']);
});

describe('A second open tab', () => {
  it('a picture added there stays when this tab imports a backup', () => {
    getFaceImages();
    localStorage.setItem('diceFaceImages', JSON.stringify({ theirs: PNG('AAAA') }));
    expect(importFaceImages({ mine: PNG('BBBB') })).toBe(true);
    expect(Object.keys(JSON.parse(localStorage.getItem('diceFaceImages')!)).sort()).toEqual(['mine', 'theirs']);
  });

  it('saved rolls follow it, so the next save keeps both', () => {
    localStorage.setItem('rpgMode', 'true');
    render(<App />);
    const sword = JSON.stringify([{ name: 'Sword', text: '2d6+3' }]);
    localStorage.setItem('savedRolls', sword);
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'savedRolls', newValue: sword, storageArea: localStorage })); });
    fireEvent.change(screen.getByLabelText(/Type a roll, like/), { target: { value: '8d6' } });
    tap('Save this roll');
    fireEvent.change(screen.getByLabelText('Name for 8d6'), { target: { value: 'Fireball' } });
    tap('Save');
    expect(JSON.parse(localStorage.getItem('savedRolls')!).map((r: { name: string }) => r.name)).toEqual(['Sword', 'Fireball']);
  });

  it('a picture added there stays when this tab adds one', () => {
    getFaceImages();
    localStorage.setItem('diceFaceImages', JSON.stringify({ theirs: PNG('AAAA') }));
    store({ Kids: [die('Kids', ['Mia:img:theirs'])] });
    const id = addFaceImage(PNG('BBBB'))!;
    expect(Object.keys(JSON.parse(localStorage.getItem('diceFaceImages')!)).sort()).toEqual([id, 'theirs'].sort());
  });
});

it('an empty Recently deleted says replaced things wait there too', () => {
  render(<RecentlyDeletedModal isOpen onClose={() => {}} items={[]} onRestore={() => {}} />);
  expect(screen.getByText('Nothing here. Deleted and replaced items stay up to 30 days.')).toBeTruthy();
});

vi.setConfig({ testTimeout: 15000 });
