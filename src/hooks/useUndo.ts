import { useCallback, useEffect, useRef, useState } from 'react';
import { firstFaces } from '../utils/diceUtils';

/** Seven seconds, the same in every app (app standards, standard 2) */
export const UNDO_WINDOW_MS = 7000;

export type UndoAction = () => string | null | void;

export interface UndoOffer {
  message: string;
  /** Puts it back. May return what to say in place of `back`, or null to say
   *  nothing, when it couldn't be put back and another message says why */
  undo: UndoAction;
  /** What to say once it is back, e.g. "d20 is back" */
  back: string;
  /** A big change (clearing many, loading a set) */
  big: boolean;
  /** Changes with each new offer, so the countdown restarts */
  key: number;
  /** What kind of thing went, so a second one while the bar is up joins it */
  kind?: string;
  /** How many things this Undo brings back (1 when left out) */
  count?: number;
  /** Rows in Recently deleted this Undo can still take back; they show once the bar has gone */
  deletedIds?: string[];
}

export interface UndoOptions {
  back?: string;
  big?: boolean;
  /**
   * Another removal of the same kind while the bar is up joins this one, so
   * one Undo brings both back: a double tap on a bin that slides the next
   * game under the finger no longer loses the first (review 2026-11-09).
   */
  kind?: string;
  /** The message and the "is back" line for several of this kind */
  many?: (n: number) => { message: string; back: string };
  deletedIds?: string[];
}

/** "Removed d20" → "d20 is back", "Cleared 4 rolls" → "4 rolls are back" */
export function backMessage(message: string): string {
  const cleared = message.match(/^Cleared (.+)$/);
  if (cleared) return `${cleared[1]} ${/^1 /.test(cleared[1]) ? 'is' : 'are'} back`;
  const gone = message.match(/^(?:Removed|Deleted) (.+)$/);
  // Names keep their own case (d20 stays d20); only "face" starts the sentence
  if (gone) return `${gone[1].replace(/^face /, 'Face ')} is back`;
  if (/^Replaced \d+ faces$/.test(message)) return 'Faces are back';
  if (/^(Loaded|Opened|Rolled) /.test(message) || message === 'Loaded dice') return 'Your dice are back';
  return 'Undone';
}

/**
 * One Undo offer at a time, open for seven seconds. The time pauses while the
 * bar is touched and a newer action replaces it (app standards, standard 2).
 */
export function useUndo(windowMs = UNDO_WINDOW_MS) {
  const [offer, setOfferState] = useState<UndoOffer | null>(null);
  // The offer that is up right now, for joining a second removal to it
  const current = useRef<UndoOffer | null>(null);
  const setOffer = useCallback((next: UndoOffer | null) => {
    current.current = next;
    setOfferState(next);
  }, []);
  // Kept in a ref too, so a pause and a resume in the same moment (the bar
  // leaves a closing dialog while the menu opens) each see the other
  const pausedNow = useRef(false);
  const [paused, setPaused] = useState(false);
  const hold = useCallback((on: boolean) => { pausedNow.current = on; setPaused(on); }, []);
  const timer = useRef<number | undefined>(undefined);
  const endsAt = useRef(0);
  const left = useRef(windowMs);
  const seq = useRef(0);

  const dismiss = useCallback(() => {
    window.clearTimeout(timer.current);
    setOffer(null);
    hold(false);
  }, [setOffer, hold]);

  const offerUndo = useCallback((message: string, undo: UndoAction, options: UndoOptions = {}) => {
    window.clearTimeout(timer.current);
    seq.current += 1;
    const prev = current.current;
    if (options.kind && options.many && prev?.kind === options.kind) {
      // Newest first, so each thing goes back into the place it left
      const count = (prev.count ?? 1) + 1;
      const earlier = prev.undo;
      const { message: joined, back } = options.many(count);
      setOffer({ message: joined, undo: () => { const said = [undo(), earlier()]; return said.includes(null) ? null : undefined; }, back, big: true, key: seq.current, kind: options.kind, count, deletedIds: [...(prev.deletedIds ?? []), ...(options.deletedIds ?? [])] });
    } else {
      setOffer({ message, undo, back: options.back ?? backMessage(message), big: !!options.big, key: seq.current, kind: options.kind, count: 1, deletedIds: options.deletedIds });
    }
    hold(false);
    left.current = windowMs;
    endsAt.current = Date.now() + windowMs;
    timer.current = window.setTimeout(() => setOffer(null), windowMs);
  }, [windowMs, setOffer, hold]);

  /** Touching the bar stops the clock; letting go starts it again */
  const pause = useCallback(() => {
    if (!current.current || pausedNow.current) return;
    window.clearTimeout(timer.current);
    left.current = Math.max(0, endsAt.current - Date.now());
    hold(true);
  }, [hold]);

  const resume = useCallback(() => {
    if (!current.current || !pausedNow.current) return;
    endsAt.current = Date.now() + left.current;
    timer.current = window.setTimeout(() => setOffer(null), left.current);
    hold(false);
  }, [setOffer, hold]);

  /** How much of the time has gone, so a bar that moves into or out of a dialog carries on */
  const elapsed = useCallback(
    () => windowMs - (pausedNow.current ? left.current : Math.max(0, endsAt.current - Date.now())),
    [windowMs],
  );

  /** Runs the undo and returns what to say ("d20 is back"), or null */
  const runUndo = useCallback((): string | null => {
    if (!offer) return null;
    const said = offer.undo();
    dismiss();
    return said === undefined ? offer.back : said as string | null;
  }, [offer, dismiss]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return { offer, offerUndo, runUndo, dismiss, pause, resume, paused, elapsed };
}

/** Short name for a die in messages: its own name, else its first words, else d6, d20 and so on. */
export function dieLabel(die: { name?: string; faces: number; customFaces?: string[] }): string {
  return die.name?.trim() || firstFaces(die.customFaces ?? []) || `d${die.faces}`;
}
