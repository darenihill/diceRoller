/**
 * Recently deleted (app standard 2, "get it back later"): a deleted game, a
 * cleared History and dice cleared with Clear all wait here for 30 days, so
 * they can still come back once the Undo bar has gone. Kept on this phone
 * only: it stays out of backups, and Erase everything takes it too.
 */
import { useSyncExternalStore } from 'react';
import type { DiceData } from '../types';
import type { RollHistoryItem } from '../hooks/useDiceState';
import { readItem, removeItem, saveQuietly, whenFull } from './safeStorage';
import { MAX_HISTORY_LENGTH } from './constants';
import { generateId } from './diceUtils';
import { suggestSaveName } from './setName';

export const RECENTLY_DELETED_KEY = 'recentlyDeleted';
export const KEEP_DAYS = 30;
/** Most rows kept at once; the oldest goes first */
export const MAX_DELETED = 50;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export type DeletedThing =
  /** A saved game, and its place in Your games */
  | { kind: 'game'; name: string; config: DiceData[]; place: number }
  /** Rolls cleared from History; `game` when only one game's were cleared */
  | { kind: 'rolls'; rolls: RollHistoryItem[]; game?: string }
  /** The dice Clear all took */
  | { kind: 'dice'; dice: DiceData[] };
export type DeletedItem = DeletedThing & { id: string; at: number };

/** Well-formed rows only. What is in them is checked again as it is restored */
function sanitize(input: unknown): DeletedItem[] {
  if (!Array.isArray(input)) return [];
  return input.filter((raw): raw is DeletedItem => {
    if (!raw || typeof raw !== 'object') return false;
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== 'string' || typeof r.at !== 'number' || !Number.isFinite(r.at)) return false;
    if (r.kind === 'game') return typeof r.name === 'string' && Array.isArray(r.config);
    if (r.kind === 'rolls') return Array.isArray(r.rolls) && (r.game === undefined || typeof r.game === 'string');
    return r.kind === 'dice' && Array.isArray(r.dice);
  }).slice(0, MAX_DELETED);
}

// The list as last read, handed out again until what is stored changes
let last: { raw: string | null; items: DeletedItem[] } = { raw: null, items: [] };
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(l => l());

/** The list as storage holds it now, newest first */
export function readDeleted(): DeletedItem[] {
  const raw = readItem(RECENTLY_DELETED_KEY);
  if (raw === last.raw) return last.items;
  let items: DeletedItem[] = [];
  try { items = raw ? sanitize(JSON.parse(raw)) : []; } catch { /* damaged: nothing to show */ }
  last = { raw, items };
  return items;
}

/** Saves the list; when it doesn't fit, the oldest rows go until it does */
function write(items: DeletedItem[]): void {
  let kept = items.slice(0, MAX_DELETED);
  while (kept.length > 0 && !saveQuietly(RECENTLY_DELETED_KEY, JSON.stringify(kept))) kept = kept.slice(0, -1);
  if (kept.length === 0) removeItem(RECENTLY_DELETED_KEY);
  changed();
}

/** Puts something just deleted in the list and returns its row's id, for Undo to take it out again */
export function addDeleted(thing: DeletedThing): string {
  const id = generateId();
  write([{ ...thing, id, at: Date.now() }, ...readDeleted()]);
  return id;
}

/** Takes a row out: it was restored, or its delete was undone */
export function removeDeleted(id: string): void {
  write(readDeleted().filter(item => item.id !== id));
}

/** Puts a row back where it was, when its Restore is undone */
export function returnDeleted(item: DeletedItem): void {
  write([...readDeleted().filter(i => i.id !== item.id), item].sort((a, b) => b.at - a.at));
}

/** Lets go of rows older than 30 days. Runs as the app starts and as the list opens */
export function dropExpired(now = Date.now()): void {
  const items = readDeleted();
  const kept = items.filter(item => now - item.at < KEEP_DAYS * DAY);
  if (kept.length < items.length) write(kept);
}

// Storage full: these rows give way, so deleting a game still makes room for
// a new one. They are set aside while the save is tried again, then as many
// as fit go back, newest first; all of them when the save failed anyway.
whenFull(save => {
  const items = readDeleted();
  if (items.length === 0) return false;
  removeItem(RECENTLY_DELETED_KEY);
  const saved = save();
  write(items);
  return saved;
});

function subscribe(listener: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === RECENTLY_DELETED_KEY || e.key === null) listener(); };
  listeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** The list, kept current as rows come and go, in another tab too */
export const useDeleted = (): DeletedItem[] => useSyncExternalStore(subscribe, readDeleted);

export const rollsLabel = (n: number, game?: string) => `${n} ${game ? `${game} ` : ''}${n === 1 ? 'roll' : 'rolls'}`;

/** What a row is called: "Catan", "40 rolls", "2 d6 + 1 d20" */
export function deletedName(item: DeletedThing): string {
  if (item.kind === 'game') return item.name;
  if (item.kind === 'rolls') return rollsLabel(item.rolls.length, item.game);
  return suggestSaveName(item.dice, null, []);
}

/** Where it was */
export const DELETED_FROM = { game: 'Game', rolls: 'History', dice: 'Cleared dice' } as const;

/** "Just now", "5 minutes ago", "12 days ago" */
export function timeAgo(at: number, now: number): string {
  const ms = Math.max(0, now - at);
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  if (ms < MINUTE) return 'Just now';
  if (ms < 60 * MINUTE) return say(Math.floor(ms / MINUTE), 'minute');
  if (ms < DAY) return say(Math.floor(ms / (60 * MINUTE)), 'hour');
  return say(Math.floor(ms / DAY), 'day');
}

/**
 * Restored rolls go back among the ones made since, newest first. Each list
 * keeps its own order; a roll with no time counts as the older one. A roll
 * already there isn't added twice.
 */
export function mergeRolls(now: RollHistoryItem[], restored: RollHistoryItem[]): RollHistoryItem[] {
  const have = new Set(now.map(r => r.id));
  const back = restored.filter(r => !have.has(r.id));
  const out: RollHistoryItem[] = [];
  let i = 0;
  let j = 0;
  while (i < now.length || j < back.length) {
    const takeNow = j >= back.length || (i < now.length && (now[i].at ?? 0) >= (back[j].at ?? 0));
    out.push(takeNow ? now[i++] : back[j++]);
  }
  return out.slice(0, MAX_HISTORY_LENGTH);
}
