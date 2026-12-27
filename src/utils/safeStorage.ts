type Listener = () => void;
const listeners = new Set<Listener>();

// What can give way when storage is full (recentlyDeleted.ts): tries the save
// again with its own rows set aside, and says whether it then fitted
type RoomMaker = (save: () => boolean) => boolean;
let makeRoom: RoomMaker | null = null;
export function whenFull(maker: RoomMaker): void { makeRoom = maker; }

/** Tries a save, then again with what can give way set aside when it doesn't fit */
export function withRoom(save: () => boolean): boolean {
  return save() || !!makeRoom?.(save);
}

/**
 * Saves one value on this device. When the browser refuses (storage full,
 * or storage turned off), the app keeps running and the storage-full message
 * is told, instead of the save failing silently or blanking the screen.
 * Returns whether the value was saved.
 */
export function saveItem(key: string, value: string): boolean {
  if (withRoom(() => saveQuietly(key, value))) return true;
  console.error(`Could not save ${key}`);
  listeners.forEach(l => l());
  return false;
}

/**
 * Saves a value that matters to nobody if it is lost (a hint shown once), so
 * a refused save doesn't raise the storage-full message. Returns whether it saved.
 */
export function saveQuietly(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Calls back whenever a save is refused; returns the way to stop listening. */
export function onSaveRefused(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/**
 * Reads one saved value. A browser that blocks storage throws on any access;
 * this returns null instead, so the app opens with its defaults rather than a
 * blank screen.
 */
export function readItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    console.error(`Could not read ${key}`, e);
    return null;
  }
}

/** Removes one saved value; a blocked browser is ignored. */
export function removeItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch (e) {
    console.error(`Could not remove ${key}`, e);
  }
}

/** The browser keeps nothing at all (site data turned off), rather than being full */
export function storageBlocked(): boolean {
  try {
    if (localStorage.length > 0) return false;
    localStorage.setItem('storageCheck', '1');
    localStorage.removeItem('storageCheck');
    return false;
  } catch {
    return true;
  }
}
