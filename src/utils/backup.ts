/**
 * The Export backup file and how it comes back in. It carries every saved
 * value in savedValues.ts, so a restore brings back your games and all your
 * settings, RPG Mode and shake to roll included. Older backups, which lack the
 * newer fields, still import: what they don't carry stays as it is.
 */
import type { DiceData } from '../types';
import { sanitizeDiceList, sanitizeDiceScale } from './diceUtils';
import { usedFaceImages, importFaceImages } from './faceImages';
import { MAX_HISTORY_LENGTH } from './constants';
import { readItem, saveItem, saveQuietly, removeItem } from './safeStorage';
import { RECENTLY_DELETED_KEY, addDeleted, type DeletedThing } from './recentlyDeleted';
import { sanitizeRollHistory, isModifier, readStoredModifier, readStoredAdvantage, MODIFIER_KEY, ADVANTAGE_KEY } from '../hooks/useDiceState';
import { diceSignature } from './setName';
import { SAVED } from './savedValues';
import { cleanStats } from './analytics';
import { BUZZ_KEY, BUZZ_SHOWN_KEY } from './buzz';
import { loadSavedRolls, sanitizeSavedRolls, withSavedRoll, SAVED_ROLLS_KEY } from './savedRolls';

export const BACKUP_VERSION = '1.1';

const readJson = <T>(key: string, fallback: T): T => {
  try {
    const raw = readItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

/** Everything saved on this device, as one backup object */
export function buildBackup(onScreen?: DiceData[]) {
  const { systemAutosave: lastOut, ...games } = readJson<Record<string, unknown>>(SAVED.games, {});
  const out = onScreen ? { name: 'systemAutosave', config: onScreen } : lastOut;
  return {
    version: BACKUP_VERSION,
    // The dice out now, not the ones out when the page was last hidden
    // (stories review 2026-12-24: a new phone never got them)
    configs: out ? { ...games, systemAutosave: out } : games,
    defaultSet: readJson<unknown[]>(SAVED.defaultSet, []),
    rollHistory: readJson<unknown[]>(SAVED.rollHistory, []),
    theme: readItem(SAVED.theme) || 'theme-dark',
    soundEnabled: readItem(SAVED.sound) === 'true',
    diceScale: sanitizeDiceScale(readItem(SAVED.diceScale)),
    rpgMode: readItem(SAVED.rpgMode) === 'true',
    modifier: readStoredModifier(),
    advantage: readStoredAdvantage(),
    shakeToRoll: readItem(SAVED.shakeToRoll) === 'true',
    targetHighlight: readItem(SAVED.targetHighlight) || '',
    tableView: readItem(SAVED.tableView) === 'true',
    brightRings: readItem(SAVED.brightRings) === 'true',
    sortDice: readItem(SAVED.sortDice) === 'true',
    telemetryEnabled: readItem(SAVED.telemetry) !== 'false',
    usageStats: readJson<Record<string, unknown> | null>(SAVED.usageStats, null),
    buzzOnLand: readItem(BUZZ_KEY) === 'true',
    buzzSwitchShown: readItem(BUZZ_SHOWN_KEY) === 'true',
    savedRolls: loadSavedRolls(),
    // Only pictures a face still names, on screen or in a saved set
    faceImages: usedFaceImages(onScreen),
  };
}

/** What happened to a restore: done, not a backup, too big, or done without some pictures */
export type RestoreResult = 'ok' | 'invalid' | 'full' | 'pictures';

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Puts a backup's values back on this device; nothing is saved from a file that
 * isn't a backup. `onScreen` stay out when the backup carries no dice of its own.
 */
export function restoreBackup(input: unknown, onScreen: DiceData[] = []): RestoreResult {
  if (!isObject(input)) return 'invalid';
  const data = input;
  // Any other JSON file (notes.json) is not a backup: it used to "import" and
  // reset the dice size (review 2026-11-06). Every backup carries its games or
  // a backup version ("1.0", "1.1"); a package.json's "1.0.0" is not one
  // (code review 2026-11-21).
  const isBackupVersion = typeof data.version === 'string' && /^1\.\d+$/.test(data.version);
  if (!isBackupVersion && !isObject(data.configs)) return 'invalid';

  // Every write is listed first, then made in order. A backup that doesn't
  // fit stops at the first refused write and puts back what it had written,
  // so nothing is half imported: no reload, no false "Imported" (code review 2026-11-21)
  const writes: [string, string][] = [];
  // What the backup replaces, for Recently deleted once every write is in
  const replaced: DeletedThing[] = [];
  const keep = (key: string, value: string) => { writes.push([key, value]); };

  if (isObject(data.configs)) {
    // Sanitize every dice list inside the backup before it reaches storage
    // fromEntries, not configs[name] = …, so a game named __proto__ is kept
    const configs = Object.fromEntries(Object.entries(data.configs)
      .filter((pair): pair is [string, Record<string, unknown>] => isObject(pair[1]))
      .map(([name, entry]): [string, Record<string, unknown> & { config: DiceData[] }] => [name, { ...entry, config: sanitizeDiceList(entry.config) }])
      // No dice were out when it was made: yours stay out (second read 2026-12-24)
      .filter(([name, entry]) => name !== 'systemAutosave' || entry.config.length > 0));
    const mine = readJson<Record<string, unknown>>(SAVED.games, {});
    const out = onScreen.length > 0 ? { systemAutosave: { name: 'systemAutosave', config: onScreen } } : {};
    keep(SAVED.games, JSON.stringify({ ...mine, ...out, ...configs }));
    // A game of yours with the same name as one in the backup is replaced:
    // it waits in Recently deleted, like a deleted game (security review 2026-12-22)
    Object.keys(mine).forEach((name, place) => {
      const old = mine[name];
      // The dice out last time are kept among the games, but they aren't one of yours
      if (name === 'systemAutosave' || !Object.hasOwn(configs, name) || !isObject(old)) return;
      const config = sanitizeDiceList(old.config);
      if (config.length > 0 && diceSignature(config) !== diceSignature(configs[name].config)) replaced.push({ kind: 'game', name, config, place });
    });
  }
  // A backup from a device with no default dice carries an empty list: it
  // leaves this device's default as it is (code review 2026-12-05)
  const oldDefault = sanitizeDiceList(readJson<unknown[]>(SAVED.defaultSet, []));
  const defaultSet = sanitizeDiceList(data.defaultSet);
  if (defaultSet.length > 0) keep(SAVED.defaultSet, JSON.stringify(defaultSet));
  if (Array.isArray(data.rollHistory)) {
    keep(SAVED.rollHistory, JSON.stringify(data.rollHistory.slice(0, MAX_HISTORY_LENGTH)));
    // The rolls the backup doesn't carry wait in Recently deleted
    const coming = new Set(sanitizeRollHistory(data.rollHistory).map(item => item.id));
    let old: unknown = [];
    try { old = JSON.parse(readItem(SAVED.rollHistory) ?? '[]'); } catch { /* unreadable: nothing to keep */ }
    const leaving = sanitizeRollHistory(old).filter(item => !coming.has(item.id));
    if (leaving.length > 0) replaced.push({ kind: 'rolls', rolls: leaving });
  }
  if (typeof data.theme === 'string' && data.theme) keep(SAVED.theme, data.theme);
  if (data.soundEnabled !== undefined) keep(SAVED.sound, String(data.soundEnabled === true));
  // Older backups have no dice size; they import at the default
  keep(SAVED.diceScale, String(sanitizeDiceScale(data.diceScale)));
  // Added in 1.1: older backups leave these settings as they are
  if (typeof data.rpgMode === 'boolean') keep(SAVED.rpgMode, String(data.rpgMode));
  if (typeof data.shakeToRoll === 'boolean') keep(SAVED.shakeToRoll, String(data.shakeToRoll));
  if (typeof data.targetHighlight === 'string') keep(SAVED.targetHighlight, data.targetHighlight.slice(0, 200));
  // Added after 1.1 without a version change: older backups leave these as they are
  if (isModifier(data.modifier)) keep(MODIFIER_KEY, String(data.modifier));
  if (data.advantage === 'normal' || data.advantage === 'advantage' || data.advantage === 'disadvantage') keep(ADVANTAGE_KEY, data.advantage);
  if (typeof data.tableView === 'boolean') keep(SAVED.tableView, String(data.tableView));
  if (typeof data.brightRings === 'boolean') keep(SAVED.brightRings, String(data.brightRings));
  if (typeof data.sortDice === 'boolean') keep(SAVED.sortDice, String(data.sortDice));
  // A backup can turn page metrics off, never back on: almost every backup says
  // "on" (the default), and the choice made on this device wins (privacy review, 2026-11-09)
  if (data.telemetryEnabled === false) keep(SAVED.telemetry, 'false');
  // Stats can't come back from Recently deleted, so the ones with more rolls stay:
  // an old backup never cuts this device's down (inversion review 2026-12-28)
  if (isObject(data.usageStats) && cleanStats(data.usageStats).totalRolls >= cleanStats(readJson<unknown>(SAVED.usageStats, null)).totalRolls) {
    keep(SAVED.usageStats, JSON.stringify(data.usageStats));
  }
  // Older backups have no buzz settings; they keep this phone's own
  if (typeof data.buzzOnLand === 'boolean') keep(BUZZ_KEY, String(data.buzzOnLand));
  if (data.buzzSwitchShown === true) keep(BUZZ_SHOWN_KEY, 'true');
  // Typed rolls saved as buttons join this device's own
  if (Array.isArray(data.savedRolls)) {
    const mine = loadSavedRolls();
    const next = sanitizeSavedRolls(data.savedRolls).reduce(withSavedRoll, mine);
    // One of yours that the backup's replaces, or pushes past the 20 kept, waits in Recently deleted
    mine.forEach((r, place) => {
      if (!next.some(n => n.name === r.name && n.text === r.text)) replaced.push({ kind: 'savedRoll', ...r, place });
    });
    keep(SAVED_ROLLS_KEY, JSON.stringify(next));
  }

  // Recently deleted gives way when storage is full; a backup that still
  // doesn't fit puts it back too
  const deleted = readItem(RECENTLY_DELETED_KEY);
  const before = writes.map(([key]) => [key, readItem(key)] as const);
  for (let i = 0; i < writes.length; i++) {
    if (saveItem(writes[i][0], writes[i][1])) continue;
    for (const [key, old] of before.slice(0, i).reverse()) {
      if (old === null) removeItem(key);
      else saveItem(key, old);
    }
    if (deleted !== null) saveQuietly(RECENTLY_DELETED_KEY, deleted);
    return 'full';
  }
  replaced.reverse().forEach(addDeleted);
  // Pictures on faces; older backups have none. The dice and default dice just
  // replaced go to Recently deleted after this (App.tsx), so theirs stay
  if (isObject(data.faceImages) && Object.keys(data.faceImages).length > 0 && !importFaceImages(data.faceImages, [...onScreen, ...oldDefault])) return 'pictures';
  return 'ok';
}
