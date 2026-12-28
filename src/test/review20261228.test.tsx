/** Stories, inversion and words review, 2026-12-28 */
import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor, within } from '@testing-library/react';
import App from '../App';
import { buildBackup, restoreBackup } from '../utils/backup';
import { groupLabel } from '../utils/rollGroups';
import { ROLL_DURATION_MS } from '../utils/constants';
import { DiceSettingsModal } from '../components/DiceSettingsModal';
import type { RollHistoryItem } from '../hooks/useDiceState';
import { SAVED } from '../utils/savedValues';
import { DieActionStrip } from '../components/DieActionStrip';
import { useBackToClose } from '../hooks/useBackToClose';
import { dicePresets } from '../utils/presets';
import { createShakeDetector } from '../utils/shake';
import type { DiceData } from '../types';

const die = (over: Partial<DiceData> = {}): DiceData => ({
  id: 'a', numberValue: 3, faces: 6, currentFaceIndex: 2, name: 'Red', customFaces: [], color: '#c00', held: false, ...over,
});

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
beforeEach(() => localStorage.clear());

describe('importing a backup', () => {
  const rolls = () => JSON.parse(localStorage.getItem(SAVED.usageStats) ?? '{}').totalRolls;

  it("never cuts this device's stats down", () => {
    localStorage.setItem(SAVED.usageStats, JSON.stringify({ totalRolls: 200 }));
    expect(restoreBackup({ version: '1.1', configs: {}, usageStats: { totalRolls: 42 } })).toBe('ok');
    expect(rolls()).toBe(200);
  });

  it('brings stats to a device with fewer rolls', () => {
    localStorage.setItem(SAVED.usageStats, JSON.stringify({ totalRolls: 2 }));
    expect(restoreBackup({ version: '1.1', configs: {}, usageStats: { totalRolls: 42 } })).toBe('ok');
    expect(rolls()).toBe(42);
  });
});

describe('a backup', () => {
  it('carries the RPG modifier and advantage', () => {
    localStorage.setItem('rollModifier', '4');
    localStorage.setItem('rollAdvantage', 'advantage');
    const backup = buildBackup([die()]);
    localStorage.clear();
    expect(restoreBackup(JSON.parse(JSON.stringify(backup)))).toBe('ok');
    expect(localStorage.getItem('rollModifier')).toBe('4');
    expect(localStorage.getItem('rollAdvantage')).toBe('advantage');
  });

  it("leaves both alone when it has none, or ones the app can't have made", () => {
    localStorage.setItem('rollModifier', '4');
    restoreBackup({ version: '1.1', configs: {} });
    restoreBackup({ version: '1.1', configs: {}, modifier: 5000, advantage: 'always' });
    expect(localStorage.getItem('rollModifier')).toBe('4');
    expect(localStorage.getItem('rollAdvantage')).toBeNull();
  });
});

describe('games with the same dice', () => {
  const roll = (id: string, game?: string): RollHistoryItem => ({
    id, total: 7, details: [], set: JSON.stringify([[[6, [], null], [6, [], null]], [0, 'normal']]), ...(game ? { game } : {}),
  } as RollHistoryItem);
  const key = JSON.stringify([JSON.stringify([6, []]), JSON.stringify([6, []])]);

  it('are both named, as Clear clears both', () => {
    expect(groupLabel([roll('1', 'Risk'), roll('2'), roll('3', 'Yatzee'), roll('4', 'Risk')], key)).toBe('Risk + Yatzee');
    expect(groupLabel([roll('1', 'A'), roll('2', 'B'), roll('3', 'C')], key)).toBe('A + 2 more');
    expect(groupLabel([roll('1', 'Risk')], key)).toBe('Risk');
  });
});

describe('the face a die shows', () => {
  const settings = (dice: DiceData, onUpdate = vi.fn()) => {
    render(<DiceSettingsModal isOpen dice={dice} onClose={vi.fn()} onUpdate={onUpdate} onRemove={vi.fn()} />);
    return onUpdate;
  };
  const names = (currentFaceIndex: number) => die({ customFaces: ['Ana', 'Ben', 'Cy'], currentFaceIndex, numberValue: 0 });
  const remove = (n: number) => {
    fireEvent.click(screen.getByRole('tab', { name: 'Custom Faces' }));
    fireEvent.click(screen.getByRole('button', { name: `Remove face ${n}` }));
  };

  it('stays when another face is removed', () => {
    const onUpdate = settings(names(2));
    remove(1);
    expect(onUpdate).toHaveBeenLastCalledWith('a', expect.objectContaining({ customFaces: ['Ben', 'Cy'], currentFaceIndex: 1 }));
  });

  it('is the first face, never blank, when the one it shows is removed', () => {
    const onUpdate = settings(names(2));
    remove(3);
    expect(onUpdate).toHaveBeenLastCalledWith('a', expect.objectContaining({ customFaces: ['Ana', 'Ben'], currentFaceIndex: 0 }));
  });

  it("is 1, not 0, on a word die given numbers again", () => {
    const onUpdate = settings(names(2));
    fireEvent.click(screen.getByRole('tab', { name: 'Die Settings' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: /faces/i }), { target: { value: '8' } });
    expect(onUpdate).toHaveBeenLastCalledWith('a', expect.objectContaining({ customFaces: [], numberValue: 1 }));
  });
});

describe('on the main screen', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());
  const history = (): RollHistoryItem[] => JSON.parse(localStorage.getItem(SAVED.rollHistory) ?? '[]');
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  const roll = () => {
    fireEvent.click(document.querySelector('[data-roll-button]')!);
    wait(ROLL_DURATION_MS + 600);
  };
  const menu = (tile: string) => {
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('button', { name: tile }));
  };

  it('a typed roll put back from History is what Roll rolls, though the box already held it', () => {
    localStorage.setItem(SAVED.rpgMode, 'true');
    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: /^Type a roll/ }), { target: { value: '2d8+3' } });
    roll();
    menu('Games');
    fireEvent.click(screen.getByRole('button', { name: 'Catan' }));
    wait(600);
    menu('History');
    fireEvent.click(screen.getByRole('button', { name: /2d8\+3/ }));
    wait(600);
    roll();
    expect(history()).toHaveLength(2);
    expect(history()[0].typed).toBe('2d8+3');
  });

  it("Table view's math stays the total's own after a face is edited", () => {
    localStorage.setItem(SAVED.tableView, 'true');
    localStorage.setItem(SAVED.games, JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: [die({ customFaces: ['Star:val:6'] }), die({ id: 'b', customFaces: ['Sun:val:1'] })] } }));
    render(<App />);
    roll();
    expect(screen.getByTestId('table-view')).toHaveTextContent('6 + 1');
    fireEvent.click(screen.getByRole('button', { name: 'Dice' }));
    fireEvent.click(screen.getAllByRole('button', { name: /^Settings/ })[0]);
    fireEvent.click(screen.getByRole('tab', { name: 'Custom Faces' }));
    fireEvent.change(screen.getAllByLabelText(/counts as/i)[0], { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    wait(600);
    fireEvent.click(screen.getByRole('button', { name: /^Table/ }));
    expect(screen.getByTestId('table-view')).toHaveTextContent('6 + 1');
  });

  it('word dice never hit a target of 0', () => {
    localStorage.setItem(SAVED.targetHighlight, '0');
    localStorage.setItem(SAVED.games, JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: [die({ customFaces: ['Yes', 'No'] })] } }));
    render(<App />);
    roll();
    expect(history()[0]).toMatchObject({ isTargetHit: false });
  });

  it('Set default keeps the dice released', () => {
    localStorage.setItem(SAVED.games, JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: [die({ held: true }), die({ id: 'b' })] } }));
    render(<App />);
    menu('Set default');
    expect(JSON.parse(localStorage.getItem(SAVED.defaultSet)!).map((d: DiceData) => d.held)).toEqual([false, false]);
  });
});

describe('no surprises', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());
  const out = (dice: DiceData[]) => localStorage.setItem(SAVED.games, JSON.stringify({ systemAutosave: { name: 'systemAutosave', config: dice } }));
  const faces = () => [...document.querySelectorAll('[data-dice-id]')].map(e => e.getAttribute('aria-label'));
  const big = () => fireEvent.click(document.querySelector('[data-roll-button]')!);

  it('default dice in the middle of a game keep their faces and holds after a reload', () => {
    const mine = [die({ numberValue: 5, held: true }), die({ id: 'b', numberValue: 2 })];
    localStorage.setItem(SAVED.defaultSet, JSON.stringify([die({ numberValue: 1 }), die({ id: 'c', numberValue: 1 })]));
    out(mine);
    render(<App />);
    expect(faces()).toEqual(['Red showing 5, held', 'Red showing 2']);
  });

  it('a touch alone presses nothing and shows no buttons; the finished tap does', () => {
    out([die()]);
    localStorage.setItem('dieButtonsShown', 'true');
    render(<App />);
    const el = document.querySelector('[data-dice-id]')!;
    const before = el.className;
    fireEvent.touchStart(el);
    expect(el.className).toBe(before);
  });

  it("a typed roll that can't be read says so while the dice roll", () => {
    localStorage.setItem(SAVED.rpgMode, 'true');
    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: /^Type a roll/ }), { target: { value: 'fireball' } });
    big();
    expect(screen.getByText(/Can't read "fireball"/)).toBeInTheDocument();
  });

  it('Roll with no dice says what to do', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    act(() => { vi.advanceTimersByTime(8000); });
    big();
    expect(screen.getByText('Add a die first')).toBeInTheDocument();
  });

  it('a die held as it tumbles shows the number it rolled', () => {
    out([die()]);
    render(<App />);
    big();
    fireEvent.click(screen.getByRole('button', { name: 'Hold Red' }));
    const [held] = faces();
    act(() => { vi.advanceTimersByTime(ROLL_DURATION_MS + 600); });
    expect(held).toMatch(/, held$/);
    expect(faces()).toEqual([held]);
  });
});

describe('a long shake', () => {
  it('rolls once, and the next one rolls again', () => {
    const isShake = createShakeDetector();
    const at = (t: number, x: number) => isShake({ x, y: 0, z: 0, includesGravity: false, t });
    let rolls = 0;
    for (let t = 0; t <= 3500; t += 50) if (at(t, t % 200 === 0 ? 25 : 4)) rolls++;
    expect(rolls).toBe(1);
    expect(at(4500, 25)).toBe(true);
  });
});

describe('two shakes close together', () => {
  it('both roll, the second once its wait is up', () => {
    const isShake = createShakeDetector();
    const jolt = (t: number) => isShake({ x: 25, y: 0, z: 0, includesGravity: false, t });
    const rolled: number[] = [];
    for (let t = 0; t <= 300; t += 50) if (jolt(t)) rolled.push(t);
    for (let t = 950; t <= 2500; t += 50) if (jolt(t)) rolled.push(t);
    expect(rolled).toEqual([0, 1200]);
  });
});

describe('typing a number of faces', () => {
  const Settings = ({ start }: { start: DiceData }) => {
    const [d, setD] = React.useState(start);
    return (
      <>
        <output data-testid="shown">{d.numberValue}</output>
        <DiceSettingsModal isOpen dice={d} onUpdate={(_, u) => setD(x => ({ ...x, ...u }))} onClose={vi.fn()} />
      </>
    );
  };
  const type = (...values: string[]) => values.forEach(value => fireEvent.change(screen.getByRole('spinbutton', { name: /faces/i }), { target: { value } }));

  it('keeps the number the die shows when the finished count has it', () => {
    render(<Settings start={die({ faces: 20, numberValue: 17 })} />);
    type('', '2', '20');
    expect(screen.getByTestId('shown')).toHaveTextContent('17');
    type('1', '12');
    expect(screen.getByTestId('shown')).toHaveTextContent(/^1$/);
  });
});

describe('a dialog opened by the tap that closes a die\'s sheet', () => {
  it('has a Back step of its own', async () => {
    const Two = () => {
      const [sheet, setSheet] = React.useState(true);
      const [dialog, setDialog] = React.useState(false);
      useBackToClose(sheet, () => setSheet(false));
      useBackToClose(dialog, () => setDialog(false));
      return <><button onClick={() => setSheet(false)}>shut</button><button onClick={() => setDialog(true)}>open</button>{dialog && <p>Dialog</p>}</>;
    };
    render(<Two />);
    // The sheet shuts, its step starts coming off, and only then the dialog opens
    const back = vi.spyOn(window.history, 'back');
    fireEvent.click(screen.getByText('shut'));
    while (back.mock.calls.length === 0) await new Promise(r => setTimeout(r, 0));
    fireEvent.click(screen.getByText('open'));
    await waitFor(() => expect(window.history.state?.diceOverlay).toBe(true));
    await new Promise(r => setTimeout(r, 40));
    expect(window.history.state?.diceOverlay).toBe(true);
    expect(screen.getByText('Dialog')).toBeInTheDocument();
    window.history.back();
    await waitFor(() => expect(screen.queryByText('Dialog')).toBeNull());
  });
});

describe("a die's Hold button", () => {
  it('says Release once held, without also saying pressed', () => {
    render(<DieActionStrip die={die({ held: true })} rpgMode={false} onToggleHold={vi.fn()} onClone={vi.fn()} onOpenSettings={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Release' })).not.toHaveAttribute('aria-pressed');
  });
});

describe('Table view while a roll with advantage is in the air', () => {
  afterEach(() => vi.useRealTimers());
  it('does not say which die is dropped until it lands', () => {
    vi.useFakeTimers();
    localStorage.setItem('rpgMode', 'true');
    localStorage.setItem('tableView', 'true');
    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: /Type a roll/ }), { target: { value: 'd20 adv' } });
    const roll = () => fireEvent.click(document.querySelector('[data-roll-button]')!);
    const land = () => act(() => { vi.advanceTimersByTime(ROLL_DURATION_MS + 200); });
    roll(); land();
    roll();
    act(() => { vi.advanceTimersByTime(100); });
    expect(screen.getByTestId('table-view').querySelector('[title*="ropped"]')).toBeNull();
    land();
    expect(screen.getByTestId('table-view').querySelector('[title*="ropped"]')).not.toBeNull();
  });
});

describe('loading a game while Advantage and +5 are on', () => {
  const chip = (name: RegExp) => screen.getByRole('button', { name });
  const loadCatan = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Games' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByText('Catan'));
  };
  beforeEach(() => {
    localStorage.setItem('rpgMode', 'true');
    localStorage.setItem('rollModifier', '5');
    localStorage.setItem('rollAdvantage', 'advantage');
  });
  afterEach(() => vi.useRealTimers());

  it('starts it with a plain roll, and Undo brings both back', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    render(<App />);
    loadCatan();
    expect(localStorage.getItem('rollModifier')).toBe('0');
    expect(localStorage.getItem('rollAdvantage')).toBe('normal');
    expect(document.querySelectorAll('[data-dice-id]')).toHaveLength(2);
    act(() => { vi.advanceTimersByTime(600); });
    fireEvent.click(chip(/^Undo/));
    expect(localStorage.getItem('rollModifier')).toBe('5');
    expect(localStorage.getItem('rollAdvantage')).toBe('advantage');
  });

  it('offers Undo even when that game was already out', () => {
    const catan = dicePresets.find(p => p.name === 'Catan')!.dice.map((d, i) => ({ ...die(), ...d, id: `c${i}` }));
    localStorage.setItem('defaultDiceSet', JSON.stringify(catan));
    render(<App />);
    loadCatan();
    expect(localStorage.getItem('rollModifier')).toBe('0');
    expect(chip(/^Undo/)).toBeInTheDocument();
  });

  it('leaves both alone when it is a past roll that is loaded', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    render(<App />);
    fireEvent.click(document.querySelector('[data-roll-button]')!);
    act(() => { vi.advanceTimersByTime(ROLL_DURATION_MS + 200); });
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    fireEvent.click(screen.getByRole('button', { description: /load its dice/ }));
    expect(screen.getByText('Loaded dice from History')).toBeInTheDocument();
    expect(localStorage.getItem('rollModifier')).toBe('5');
    expect(localStorage.getItem('rollAdvantage')).toBe('advantage');
  });
});
