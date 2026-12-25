import { useState, useEffect, useCallback, useRef } from 'react';
import type { DiceConfig, DiceData } from '../types';
import { readItem, saveItem, saveQuietly, withRoom } from '../utils/safeStorage';
import { SAVED } from '../utils/savedValues';
import { nextFreeSaveName } from '../utils/setName';

/**
 * Saved games can come from a backup file, which anyone can hand-edit. Keep
 * only entries the Games screen can show: a text name and a list of dice.
 * A name that isn't text would crash that screen every time it opened.
 */
export function sanitizeSavedConfigs(input: unknown): Record<string, DiceConfig> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const entries: [string, DiceConfig][] = [];
  for (const [key, raw] of Object.entries(input as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    // The key is the game's name: the Games list deletes by the name it
    // shows, so a hand-edited backup whose name differed from its key left a
    // game nobody could delete (code review 2026-11-28)
    entries.push([key, {
      ...(entry as object),
      name: key,
      config: Array.isArray(entry.config) ? entry.config as DiceData[] : [],
    } as DiceConfig]);
  }
  // fromEntries, not out[key] = …: a game named __proto__ set the object's
  // prototype instead and vanished on reload (code review 2026-11-21)
  return Object.fromEntries(entries);
}

/** The saved games as storage holds them now, or null when it can't be read */
function readStoredGames(): Record<string, DiceConfig> | null {
  try {
    const stored = readItem(SAVED.games);
    return stored ? sanitizeSavedConfigs(JSON.parse(stored)) : {};
  } catch (e) {
    console.error("Failed to load configs", e);
    return null;
  }
}

// Set once a backup has been put back and the page is about to reload: the
// leaving page's autosave used to write its old games over the imported ones
// (review 2026-11-06), so nothing more is saved from this page.
let savesFrozen = false;
export function freezeSaves(): void { savesFrozen = true; }
/** For tests */
export function unfreezeSavesForTests(): void { savesFrozen = false; }

export function useStorage() {
  // Read when the hook first runs, so a save never starts from an empty list
  const [savedConfigs, setSavedConfigs] = useState<Record<string, DiceConfig>>(() => readStoredGames() ?? {});
  const latest = useRef(savedConfigs);

  const show = useCallback((games: Record<string, DiceConfig>) => {
    latest.current = games;
    setSavedConfigs(games);
  }, []);

  /** What storage holds now */
  const current = useCallback((): Record<string, DiceConfig> => readStoredGames() ?? latest.current, []);

  // Another tab saved or deleted a game: show the list as it is now
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SAVED.games || (e.storageArea && e.storageArea !== localStorage)) return;
      if (!savesFrozen) show(current());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [current, show]);

  /**
   * Each change starts from what storage holds now, not this tab's copy from
   * when it opened: a second open tab's autosave used to write its old list
   * over games saved in the other tab (code review 2026-11-21).
   * A change storage refuses isn't shown: the list says what will be there
   * after a reload, and a refused game kept in memory made every later
   * autosave fail too (code review 2026-11-28). Returns whether it saved.
   */
  const change = useCallback((edit: (games: Record<string, DiceConfig>) => Record<string, DiceConfig>): boolean => {
    if (savesFrozen) return false;
    const updated = edit(current());
    if (!saveItem(SAVED.games, JSON.stringify(updated))) return false;
    show(updated);
    return true;
  }, [current, show]);

  const saveConfig = useCallback((name: string, config: DiceData[]) => {
    return change(games => ({ ...games, [name]: { name, config } }));
  }, [change]);

  /** Keeps the dice on screen for the next visit. Nothing shows them, so the Games list isn't redrawn */
  const autosaveDice = useCallback((config: DiceData[]) => {
    if (savesFrozen) return;
    const games = JSON.stringify({ ...current(), systemAutosave: { name: 'systemAutosave', config } });
    // Quietly: with storage full the message would come back after every tap;
    // the save as the page is left still tells it
    withRoom(() => saveQuietly(SAVED.games, games));
  }, [current]);

  const deleteConfig = useCallback((name: string) => {
    return change(games => {
      const updated = { ...games };
      delete updated[name];
      return updated;
    });
  }, [change]);

  /**
   * Puts a deleted game back in the place it had in the list (used by Undo and
   * Recently deleted). A game saved under its name since keeps it, and this one
   * takes the next free name. Returns its name, or null when storage refused it.
   */
  const restoreConfig = useCallback((entry: DiceConfig, at: number): string | null => {
    let name = entry.name;
    const saved = change(games => {
      const entries = Object.entries(games);
      if (Object.hasOwn(games, name)) name = nextFreeSaveName(name, Object.keys(games));
      entries.splice(Math.min(Math.max(at, 0), entries.length), 0, [name, { ...entry, name }]);
      return Object.fromEntries(entries);
    });
    return saved ? name : null;
  }, [change]);

  const getSystemAutosave = useCallback((): DiceConfig | null => {
    try {
      const stored = readItem(SAVED.games);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed['systemAutosave']) {
          // Intentionally NOT deleted after reading: mobile browsers frequently
          // skip unload events, so a delete-on-read would lose the autosave if
          // the next session ends without a successful re-save.
          return parsed['systemAutosave'];
        }
      }
    } catch (e) {
      console.error("Failed to load system autosave", e);
    }
    return null;
  }, []);

  return {
    savedConfigs,
    saveConfig,
    autosaveDice,
    deleteConfig,
    restoreConfig,
    getSystemAutosave
  };
}
