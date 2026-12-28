import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { FacesHarness } from './facesHarness';
import { DiceSettingsModal } from '../components/DiceSettingsModal';
import { ColorPicker } from '../components/ColorPicker';
import { SaveDialog } from '../components/modals/SaveDialog';
import { TypeRollBox } from '../components/TypeRollBox';
import { useDiceState } from '../hooks/useDiceState';
import { checkTargets, targetNote } from '../utils/targets';
import { ROLL_DURATION_MS } from '../utils/constants';
import type { DiceData } from '../types';

const die = (over: Partial<DiceData> = {}): DiceData => ({
  id: 'a', numberValue: 1, faces: 6, currentFaceIndex: 0, name: '', customFaces: [], color: '#384050', held: false, ...over,
});
const openSettings = (over: Partial<DiceData> = {}) => {
  let now = die(over);
  render(<FacesHarness start={now} onChange={d => { now = d; }} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Die Settings' }));
  return { now: () => now, faces: () => screen.getByLabelText(/^Number of faces/) as HTMLInputElement };
};

beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
/** Leaves a box; its note waits for the tap to land */
const leave = (box: HTMLElement) => { fireEvent.blur(box); act(() => { vi.advanceTimersByTime(1); }); };
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Number of faces (forms review, 2026-12-28)', () => {
  it('stops at the 1000 faces a reload keeps, and says so on leaving the box', () => {
    const { now, faces } = openSettings();
    fireEvent.change(faces(), { target: { value: '5000' } });
    expect(now().faces).toBe(1000);
    expect(screen.queryByText(/1 to 1000 faces/)).toBeNull();
    leave(faces());
    expect(faces().value).toBe('1000');
    expect(screen.getByText(/1 to 1000 faces/)).toBeInTheDocument();
    expect(screen.getByTitle('Increase faces')).toHaveAttribute('aria-disabled', 'true');
  });

  it('names 0 as out of range, and says nothing for an empty box or a good number', () => {
    const { now, faces } = openSettings();
    for (const fine of ['', '20']) {
      fireEvent.change(faces(), { target: { value: fine } });
      leave(faces());
      expect(screen.queryByText(/1 to 1000 faces/)).toBeNull();
    }
    fireEvent.change(faces(), { target: { value: '0' } });
    leave(faces());
    expect(now().faces).toBe(20);
    expect(screen.getByText(/1 to 1000 faces/)).toBeInTheDocument();
  });

  it('reads 1e3 as the box does, and has no way below one face', () => {
    const { now, faces } = openSettings();
    fireEvent.change(faces(), { target: { value: '1e3' } });
    expect(now().faces).toBe(1000);
    fireEvent.change(faces(), { target: { value: '1' } });
    expect(screen.getByTitle('Decrease faces')).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps the keyboard on − at the end, where another press does nothing', () => {
    const { now } = openSettings({ faces: 2 });
    const minus = screen.getByTitle('Decrease faces');
    minus.focus();
    fireEvent.click(minus);
    fireEvent.click(minus);
    expect(now().faces).toBe(1);
    expect(minus).toHaveFocus();
  });

  it('+ at 1000 leaves the die\'s own faces alone', () => {
    const { now } = openSettings({ faces: 1000, customFaces: ['Sam', 'Ana'] });
    fireEvent.click(screen.getByTitle('Increase faces'));
    expect(now().customFaces).toEqual(['Sam', 'Ana']);
  });

  it('Undo tapped straight from the box is answered with the faces, not the range', () => {
    for (const undone of [true, false]) {
      const note = vi.fn();
      const at = (d: DiceData) => (
        <DiceSettingsModal dice={d} allDice={[d]} isOpen onClose={() => {}} onUpdate={() => {}} onRemove={() => {}} onClone={() => {}} onNote={note} />
      );
      const { rerender } = render(at(die({ faces: 1000 })));
      const box = screen.getByLabelText(/^Number of faces/);
      fireEvent.change(box, { target: { value: '5000' } });
      fireEvent.pointerDown(document.body);
      fireEvent.blur(box);
      // Undo sits outside this window: the tap puts the faces back
      if (undone) rerender(at(die({ customFaces: ['Sam', 'Ana'] })));
      fireEvent.pointerUp(document.body);
      act(() => { vi.advanceTimersByTime(1); });
      expect(note).toHaveBeenCalledTimes(undone ? 0 : 1);
      cleanup();
    }
  });

  it('lets go of a number box when the page is scrolled over it', () => {
    const { faces } = openSettings({ customFaces: ['Sam:val:5', 'Ana'] });
    faces().focus();
    fireEvent.wheel(faces());
    expect(faces()).not.toHaveFocus();
    fireEvent.click(screen.getByRole('tab', { name: 'Custom Faces' }));
    const counts = screen.getByLabelText('Face 1 counts as');
    counts.focus();
    fireEvent.wheel(counts);
    expect(counts).not.toHaveFocus();
  });
});

describe('Names', () => {
  const fitsNames = (box: HTMLElement) => {
    expect(box).toHaveAttribute('autocorrect', 'off');
    expect(box).toHaveAttribute('autocapitalize', 'words');
    expect(box).toHaveAttribute('spellcheck', 'false');
  };

  it('stop at the length that is kept, and are never autocorrected', () => {
    openSettings();
    const name = screen.getByLabelText('Name');
    fitsNames(name);
    expect(name).toHaveAttribute('maxlength', '40');
    cleanup();
    render(<SaveDialog isOpen onClose={() => {}} saveName="" onChangeSaveName={() => {}} existingNames={[]} onSave={() => {}} />);
    const game = screen.getByLabelText('Name for this game');
    fitsNames(game);
    expect(game).toHaveAttribute('maxlength', '40');
  });

  it('of saved rolls are never autocorrected either', () => {
    render(<TypeRollBox onRoll={() => {}} onSaveRoll={() => {}} />);
    fireEvent.change(screen.getByLabelText(/^Type a roll/, { selector: 'input' }), { target: { value: '8d6' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save this/ }));
    fitsNames(screen.getByLabelText(/^Name for/));
  });
});

describe('Type a roll', () => {
  it('+ with nothing typed says what to type and opens the box', () => {
    const putOut = vi.fn();
    render(<TypeRollBox onRoll={() => {}} onPutOut={putOut} />);
    fireEvent.click(screen.getByRole('button', { name: 'Load these dice' }));
    expect(screen.getByRole('status')).toHaveTextContent(/Type a roll first/);
    expect(screen.getByLabelText(/^Type a roll/, { selector: 'input' })).toHaveFocus();
    expect(putOut).not.toHaveBeenCalled();
  });

  it('a roll put back from History clears the note about the last one', () => {
    const { rerender } = render(<TypeRollBox onRoll={() => {}} onPutOut={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Load these dice' }));
    rerender(<TypeRollBox onRoll={() => {}} onPutOut={() => {}} prefill={{ text: '2d6', n: 1 }} />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});

describe('Target hit', () => {
  it('reads numbers set apart by spaces or semicolons', () => {
    for (const typed of ['7 11', '7;11', '7, 11', ' 7 ,11 ']) {
      expect(checkTargets(typed)).toEqual({ counts: [7, 11], skipped: [] });
      expect(targetNote(typed)).toBeNull();
    }
    expect(checkTargets('7 11 x').skipped).toEqual(['x']);
  });

  it('a roll of the second number hits', () => {
    localStorage.setItem('targetHighlight', '99 1');
    const { result } = renderHook(() => useDiceState());
    act(() => result.current.setDiceList([die({ faces: 1 })]));
    act(() => result.current.rollDice());
    act(() => { vi.advanceTimersByTime(ROLL_DURATION_MS + 50); });
    expect(result.current.rollHistory[0].isTargetHit).toBe(true);
  });
});

describe('Color code', () => {
  const setup = () => {
    const picked = vi.fn();
    render(<ColorPicker label="Die color" value="#384050" onChange={picked} />);
    return { picked, box: screen.getByLabelText('Color code') as HTMLInputElement };
  };

  it('takes a pasted code with a space or two hashes, and the short form on leaving', () => {
    const { picked, box } = setup();
    fireEvent.change(box, { target: { value: ' #1e88e5 ' } });
    expect(picked).toHaveBeenLastCalledWith('#1E88E5');
    fireEvent.change(box, { target: { value: '#18E' } });
    expect(picked).toHaveBeenCalledTimes(1);
    fireEvent.blur(box);
    expect(picked).toHaveBeenLastCalledWith('#1188EE');
  });

  it('keeps a half-typed code and says what is wrong only on leaving', () => {
    const { picked, box } = setup();
    fireEvent.change(box, { target: { value: '#12' } });
    expect(box).not.toHaveAttribute('aria-invalid');
    leave(box);
    expect(box.value).toBe('#12');
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription(/#1E88E5/);
    expect(picked).not.toHaveBeenCalled();
    // Picking another way clears it
    fireEvent.change(screen.getByLabelText('Color', { selector: 'input[type=range]' }), { target: { value: '100' } });
    expect(box).not.toHaveAttribute('aria-invalid');
  });

  it('waits for the tap that left the box, and a color picked by that tap wins', () => {
    const { picked, box } = setup();
    fireEvent.change(box, { target: { value: '#12' } });
    const red = screen.getByRole('button', { name: 'Red' });
    fireEvent.pointerDown(red);
    leave(box);
    expect(box).not.toHaveAttribute('aria-invalid');
    fireEvent.pointerUp(red);
    fireEvent.click(red);
    act(() => { vi.advanceTimersByTime(1); });
    expect(picked).toHaveBeenCalledWith('#E32227');
    expect(screen.queryByText(/#1E88E5/)).toBeNull();
  });

  it('a bad code goes when the color, or the face it is for, changes another way', () => {
    const at = (value: string, subject: string) => <ColorPicker label="Face" value={value} subject={subject} sameAs="#384050" onChange={() => {}} />;
    const { rerender } = render(at('#384050', 'Sam'));
    const box = () => screen.getByLabelText('Color code') as HTMLInputElement;
    const typeBad = () => { fireEvent.change(box(), { target: { value: '#12' } }); leave(box()); expect(box()).toHaveAttribute('aria-invalid', 'true'); };
    typeBad();
    rerender(at('#0A0B0C', 'Sam'));
    expect(box().value).toBe('#0A0B0C');
    typeBad();
    rerender(at('#0A0B0C', 'Ana'));
    expect(box().value).toBe('#0A0B0C');
    typeBad();
    fireEvent.click(screen.getByRole('button', { name: 'Custom color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Custom color' }));
    expect(box().value).toBe('#0A0B0C');
  });

  it('shows the die\'s own color for a face set to the same', () => {
    render(<ColorPicker label="Face" value="transparent" sameAs="#384050" onChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Custom color' }));
    expect((screen.getByLabelText('Color code') as HTMLInputElement).value).toBe('#384050');
  });

  it('a color picked from the dots clears a bad code', () => {
    const { box } = setup();
    fireEvent.change(box, { target: { value: '#12' } });
    leave(box);
    fireEvent.click(screen.getByRole('button', { name: 'Red' }));
    fireEvent.click(screen.getByRole('button', { name: 'Custom color' }));
    expect((screen.getByLabelText('Color code') as HTMLInputElement).value).toBe('#384050');
  });

  it('a full code takes no letter in its middle, and a pasted one replaces it', () => {
    const { picked, box } = setup();
    fireEvent.change(box, { target: { value: '#384F050' } });
    expect(picked).not.toHaveBeenCalled();
    expect(box.value).toBe('#384050');
    for (const into of ['#1E84050', '#38F04050']) fireEvent.change(box, { target: { value: into } });
    expect(picked).not.toHaveBeenCalled();
    // Pasted over the whole code: read, or named as not a code
    fireEvent.change(box, { target: { value: 'rgb(30, 136, 229)' } });
    leave(box);
    expect(box).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(box, { target: { value: '#1E88E5FF' } });
    expect(picked).toHaveBeenLastCalledWith('#1E88E5');
    fireEvent.change(box, { target: { value: ' #1E88E5' } });
    expect(picked).toHaveBeenLastCalledWith('#1E88E5');
  });

  it('Enter puts the keyboard away', () => {
    const { box } = setup();
    box.focus();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(box).not.toHaveFocus();
  });
});

// iPhone Safari zooms the whole page in on a focused box with text under 16px
it('every box you type in has text of at least 16px', () => {
  const sizes: [string, string][] = [
    ['src/components/DiceSettingsModal.module.css', '.inputField'],
    ['src/components/DiceSettingsModal.module.css', '.stepperInput'],
    ['src/components/DiceSettingsModal.module.css', '.faceValueInput'],
    ['src/components/ColorPicker.module.css', '.hex'],
    ['src/components/TypeRollBox.module.css', '.input'],
    ['src/components/modals/Modals.module.css', '.formInput'],
  ];
  for (const [file, name] of sizes) {
    const css = readFileSync(file, 'utf8');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => m[1].split('*/').pop()!.split(',').some(s => s.trim().endsWith(name)));
    const set = rules.map(m => m[2].match(/font(?:-size)?:\s*([^;]+);/)?.[1]).filter((v): v is string => !!v && v !== 'inherit');
    expect(set.length, `${file} ${name}`).toBeGreaterThan(0);
    for (const v of set) expect(v, `${file} ${name}`).toMatch(/16px|\b1rem/);
  }
});
