/**
 * Erase everything (owner, 2026-11-10, way "Bottom of Usage stats"): every
 * value Dice Roller keeps on this phone goes, with Google's ID cookie, and
 * the app opens again like a first visit. The metrics switch stays as it was
 * set. The offline copy of the site's own files (the service worker's cache)
 * holds nothing of yours, so it stays and the app still opens offline.
 */
import { readItem } from './safeStorage';
import { SAVED } from './savedValues';
import { SAVED_ROLLS_KEY, loadSavedRolls } from './savedRolls';
import { RECENTLY_DELETED_KEY, readDeleted } from './recentlyDeleted';
import { clearGoogleCookies, setGoogleDisabled } from './analytics';
import { getFaceImages, releaseFaceImageHolds, resetFaceImageCache } from './faceImages';

export interface SavedCounts {
  games: number;
  /** Dice on screen now, kept for the next visit */
  diceOut: boolean;
  /** Dice kept with Set default */
  defaultDice: boolean;
  savedRolls: number;
  /** Rolls in History */
  rolls: number;
  pictures: number;
  stats: boolean;
  settings: boolean;
  /** Rows still waiting in Recently deleted */
  deleted: number;
}

const countOf = (key: string, read: (v: unknown) => number): number => {
  try {
    const raw = readItem(key);
    return raw ? read(JSON.parse(raw)) : 0;
  } catch {
    return 0;
  }
};

/** Values the question names in words of their own */
const NAMED: string[] = [SAVED.games, SAVED.defaultSet, SAVED_ROLLS_KEY, SAVED.rollHistory, SAVED.faceImages, SAVED.usageStats, RECENTLY_DELETED_KEY];

/** Any other value counts as a setting, so a new one is never left out. The metrics switch is kept, so it doesn't count */
const hasSettings = (): boolean => {
  try {
    return Object.keys(localStorage).some(key => key !== SAVED.telemetry && !NAMED.includes(key));
  } catch {
    return false;
  }
};

const listLength = (v: unknown) => (Array.isArray(v) ? v.length : 0);

/** What Erase all would take, for the ask-first panel */
export function countSaved(): SavedCounts {
  return {
    games: countOf(SAVED.games, v => (v && typeof v === 'object' ? Object.keys(v).filter(k => k !== 'systemAutosave').length : 0)),
    diceOut: countOf(SAVED.games, v => listLength((v as { systemAutosave?: { config?: unknown } } | null)?.systemAutosave?.config)) > 0,
    defaultDice: countOf(SAVED.defaultSet, listLength) > 0,
    savedRolls: loadSavedRolls().length,
    rolls: countOf(SAVED.rollHistory, listLength),
    pictures: Object.keys(getFaceImages()).length,
    stats: readItem(SAVED.usageStats) !== null,
    settings: hasSettings(),
    deleted: readDeleted().length,
  };
}

const counted = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/**
 * "Erase 3 games, 120 rolls, 4 pictures, your stats and your settings? This
 * can't be undone." Names everything that goes; parts that are zero are left out.
 */
export function eraseQuestion(c: SavedCounts): string {
  const parts = [
    c.games > 0 ? counted(c.games, 'game', 'games') : null,
    c.diceOut ? 'the dice on screen' : null,
    c.defaultDice ? 'your default dice' : null,
    c.savedRolls > 0 ? counted(c.savedRolls, 'saved roll', 'saved rolls') : null,
    c.rolls > 0 ? counted(c.rolls, 'roll', 'rolls') : null,
    c.pictures > 0 ? counted(c.pictures, 'picture', 'pictures') : null,
    c.deleted > 0 ? counted(c.deleted, 'recently deleted item', 'recently deleted items') : null,
    c.stats ? 'your stats' : null,
    c.settings ? 'your settings' : null,
  ].filter((p): p is string => p !== null);
  const what = parts.length === 0 ? 'everything saved on this device'
    : parts.length === 1 ? parts[0]
    : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `Erase ${what}? This can't be undone.`;
}

/**
 * Takes every saved value off this phone, keeps the metrics switch as it was
 * and deletes Google's ID cookie. The caller has already stopped the page from
 * saving (freezeSaves) and then reloads. Returns whether storage could be emptied.
 */
export function eraseEverything(): boolean {
  // First silence Google's tag on this page: it still holds the old ID, and a
  // hit as the page goes would write the old cookie back. With metrics on,
  // the reloaded page starts Google afresh with a new ID (second read, 2026-11-11)
  setGoogleDisabled(true);
  const metrics = readItem(SAVED.telemetry);
  releaseFaceImageHolds();
  let erased = true;
  try {
    localStorage.clear();
    if (metrics !== null) localStorage.setItem(SAVED.telemetry, metrics);
  } catch (e) {
    console.error('Could not erase', e);
    erased = false;
  }
  resetFaceImageCache();
  clearGoogleCookies();
  return erased;
}

/** Opens the home page afresh, without a share link or a search page's game, so it starts like a first visit */
export function reloadAfterErase(): void {
  window.location.replace(import.meta.env.BASE_URL);
}
