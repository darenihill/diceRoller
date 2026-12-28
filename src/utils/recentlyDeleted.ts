/**
 * Recently deleted (app standard 2, "get it back later"): a deleted game, a
 * cleared History, a removed saved roll and dice that were cleared, replaced
 * or removed (a die with its own faces) wait here for 30 days, so they can
 * still come back once the Undo bar has gone. Kept on this phone
 * only: it stays out of backups, and Erase everything takes it too.
 */
import { useSyncExternalStore } from 'react';
import type { DiceData } from '../types';
import { sanitizeRollHistory, type RollHistoryItem } from '../hooks/useDiceState';
import { readItem, removeItem, saveQuietly, whenFull } from './safeStorage';
import { MAX_HISTORY_LENGTH } from './constants';
import { firstFaces, generateId, sanitizeDiceList } from './diceUtils';
import { suggestSaveName } from './setName';
import { sanitizeSavedRolls } from './savedRolls';

export const RECENTLY_DELETED_KEY = 'recentlyDeleted';
export const KEEP_DAYS = 30;
/** Most rows kept at once; the oldest cleared dice go first, then the oldest row */
export const MAX_DELETED = 50;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export type DeletedThing =
  /** A saved game, and its place in Your games */
  | { kind: 'game'; name: string; config: DiceData[]; place: number }
  /** Rolls cleared from History; `game` when only one game's were cleared */
  | { kind: 'rolls'; rolls: RollHistoryItem[]; game?: string }
  /** Dice that were cleared, or replaced by other dice */
  | { kind: 'dice'; dice: DiceData[] }
  /** One die with its own faces: removed from the dice, or as it was before
      a new number of faces replaced them all (`faces`) */
  | { kind: 'die'; die: DiceData; faces?: true }
  /** A roll kept as a button in RPG mode, and its place in the row */
  | { kind: 'savedRoll'; name: string; text: string; place: number };
export type DeletedItem = DeletedThing & { id: string; at: number };

/** Well-formed rows only, with what is in them checked as a saved game or History is */
function sanitize(input: unknown): DeletedItem[] {
  if (!Array.isArray(input)) return [];
  return input.slice(0, MAX_DELETED).flatMap((raw): DeletedItem[] => {
    if (!raw || typeof raw !== 'object') return [];
    const { id, at, kind, name, config, place, rolls, game, dice, die, faces, text } = raw as Record<string, unknown>;
    if (typeof id !== 'string' || typeof at !== 'number' || !Number.isFinite(at)) return [];
    if (kind === 'game' && typeof name === 'string') {
      const kept = sanitizeDiceList(config);
      return kept.length > 0 ? [{ id, at, kind, name, config: kept, place: typeof place === 'number' ? place : 0 }] : [];
    }
    if (kind === 'rolls') {
      const kept = sanitizeRollHistory(rolls);
      return kept.length > 0 ? [{ id, at, kind, rolls: kept, ...(typeof game === 'string' ? { game } : {}) }] : [];
    }
    if (kind === 'dice') {
      const kept = sanitizeDiceList(dice);
      return kept.length > 0 ? [{ id, at, kind, dice: kept }] : [];
    }
    if (kind === 'die') {
      const [kept] = sanitizeDiceList([die]);
      return kept ? [{ id, at, kind, die: kept, ...(faces === true ? { faces } : {}) }] : [];
    }
    if (kind === 'savedRoll') {
      const [kept] = sanitizeSavedRolls([{ name, text }]);
      return kept ? [{ id, at, kind, ...kept, place: typeof place === 'number' ? place : 0 }] : [];
    }
    return [];
  });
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

/** The list one row shorter: the oldest cleared dice go before any game or rolls. The newest row stays */
function dropOne(items: DeletedItem[]): DeletedItem[] {
  const dice = items.map(item => item.kind === 'dice' || item.kind === 'die').lastIndexOf(true);
  const out = dice > 0 ? dice : items.length - 1;
  return items.filter((_, i) => i !== out);
}

/**
 * Saves the list. When it doesn't fit, older rows go until it does; when the
 * newest doesn't fit even on its own, that one goes and the others stay.
 */
function write(items: DeletedItem[]): void {
  let from = items;
  while (from.length > 0) {
    let kept = from;
    while (kept.length > MAX_DELETED) kept = dropOne(kept);
    while (kept.length > 0 && !saveQuietly(RECENTLY_DELETED_KEY, JSON.stringify(kept))) kept = dropOne(kept);
    if (kept.length > 0) break;
    from = from.slice(1);
  }
  if (from.length === 0) removeItem(RECENTLY_DELETED_KEY);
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

/** Leaves only the rolls that found no room in History waiting in the row */
export function keepLeftRolls(id: string, rolls: RollHistoryItem[]): void {
  write(readDeleted().flatMap(item => item.id !== id ? [item] : rolls.length > 0 && item.kind === 'rolls' ? [{ ...item, rolls }] : []));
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
  if (item.kind === 'savedRoll') return item.name;
  if (item.kind === 'dice') {
    const name = suggestSaveName(item.dice, null, []);
    if (name !== 'Custom dice') return name;
    // Two sets of dice with words were both "Custom dice", so they go by the
    // first die's faces, as a single die does (fresh eyes, 2026-12-27)
    const words = item.dice.map(d => firstFaces(d.customFaces)).find(Boolean);
    const more = item.dice.length - 1;
    return words ? `${words}${more > 0 ? ` + ${more} more` : ''}` : name;
  }
  // A die with no name goes by its first faces: "Dishes, Trash, Vacuum…"
  return item.die.name?.trim() || firstFaces(item.die.customFaces) || 'Custom die';
}

/** Where it was */
export function deletedFrom(item: DeletedThing): string {
  if (item.kind === 'die') return item.faces ? 'Replaced faces' : 'Removed die';
  if (item.kind === 'savedRoll') return item.name === item.text ? 'Saved roll' : `Saved roll ${item.text}`;
  return { game: 'Game', rolls: 'History', dice: 'Dice' }[item.kind];
}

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
 * already there isn't added twice. History holds MAX_HISTORY_LENGTH: the rolls
 * made since all stay, and `left` is the oldest restored ones, with no room.
 */
export function mergeRolls(now: RollHistoryItem[], restored: RollHistoryItem[]): { rolls: RollHistoryItem[]; left: RollHistoryItem[] } {
  const have = new Set(now.map(r => r.id));
  const missing = restored.filter(r => !have.has(r.id));
  const room = Math.max(0, MAX_HISTORY_LENGTH - now.length);
  const back = missing.slice(0, room);
  const out: RollHistoryItem[] = [];
  let i = 0;
  let j = 0;
  while (i < now.length || j < back.length) {
    const takeNow = j >= back.length || (i < now.length && (now[i].at ?? 0) >= (back[j].at ?? 0));
    out.push(takeNow ? now[i++] : back[j++]);
  }
  return { rolls: out, left: missing.slice(room) };
}
