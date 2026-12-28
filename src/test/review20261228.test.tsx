/** Stories, inversion and words review, 2026-12-28 */
import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { restoreBackup } from '../utils/backup';
import { SAVED } from '../utils/savedValues';
import { DieActionStrip } from '../components/DieActionStrip';
import type { DiceData } from '../types';

const die = (over: Partial<DiceData> = {}): DiceData => ({
  id: 'a', numberValue: 3, faces: 6, currentFaceIndex: 2, name: 'Red', customFaces: [], color: '#c00', held: false, ...over,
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

describe("a die's Hold button", () => {
  it('says Release once held, without also saying pressed', () => {
    render(<DieActionStrip die={die({ held: true })} rpgMode={false} onToggleHold={vi.fn()} onClone={vi.fn()} onOpenSettings={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Release' })).not.toHaveAttribute('aria-pressed');
  });
});
