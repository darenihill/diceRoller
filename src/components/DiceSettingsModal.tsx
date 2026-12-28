import React, { useState, useRef, useEffect, useId } from 'react';
import type { DiceData } from '../types';
import { Modal } from './Modal';
import { DialogNotice } from './DialogNotice';
import { FACE_ICON_PREFIX, parseFaceContent, buildFace, faceNumericValue, getContrastColor, colourEveryFace, faceParts, joinFace, colorName } from '../utils/diceUtils';
import { X, Plus, Minus, Star, Check, Copy, Trash2, ImagePlus, ImageOff, Rainbow, Palette, Smile, Type, ChevronDown, GripVertical } from 'lucide-react';
import { addFaceImage, useFaceImages, shrinkImage } from '../utils/faceImages';
import { ALL_ICONS, COMMON_ICONS } from '../utils/iconUtils';
import { MAX_CUSTOM_FACES, MAX_FACE_TEXT_LENGTH, MAX_FACES, MAX_NAME_LENGTH, MIN_FACES } from '../utils/constants';
import { splitFaceList, pastedListForBox, listFitsBox } from '../utils/faceList';
import { afterPress } from '../utils/afterPress';
import { ColorPicker } from './ColorPicker';
import styles from './DiceSettingsModal.module.css';

type FacePanel = 'color' | 'icons' | 'text';
// The order the owner named them in
const PANELS = [
  ['color', 'Color', Palette],
  ['icons', 'Icons', Smile],
  ['text', 'Text', Type],
] as const;

/** Scrolling with the pointer over a number box being typed in changed the number,
 *  and in Number of faces that replaced a die's own faces (forms review, 2026-12-28) */
const letGoOnWheel = (e: React.WheelEvent<HTMLInputElement>) => e.currentTarget.blur();

interface DiceSettingsModalProps {
  dice: DiceData;
  isOpen: boolean;
  onClose: () => void;
  onUpdate: (id: string, updates: Partial<DiceData>) => void;
  onRemove: (id: string) => void;
  onClone: (template: Partial<DiceData>) => void;
  /** Every die on screen, so pictures still in use are never let go */
  allDice: DiceData[];
  /** Says what just happened to the faces, in the app's one Undo bar when
   *  `revert` can put them back: given the die as it is then, what to change */
  onNote?: (text: string, revert?: (die: DiceData) => Partial<DiceData>) => void;
  /** That Undo is still on offer for this die, so another move joins it */
  noteUp?: boolean;
}

// Adding, removing or replacing a die's faces releases its hold: the tap that opened these
// settings also held it, and a held die with new faces would never roll.
// Recolouring a face, its number or its picture keeps a deliberate hold.
export const DiceSettingsModal: React.FC<DiceSettingsModalProps> = ({ dice, isOpen, onClose, onUpdate, onRemove, onClone, allDice, onNote, noteUp = false }) => {
  const [customInput, setCustomInput] = useState('');
  // What is typed in the faces box; null shows the die's count. Lets the box be cleared and retyped.
  const [facesDraft, setFacesDraft] = useState<string | null>(null);
  // The number on the die when the faces box was first typed in: the 2 of a 20
  // must not lose the 17 it shows (second read, 2026-12-28)
  const numberBeforeTyping = useRef<number | null>(null);
  const fieldId = useId();
  const [showAllIcons, setShowAllIcons] = useState(false);
  /** Which of Color, Icons and Text is open on Custom faces. A die with no
   *  faces yet opens on Text, the quickest way to add one. */
  const [openPanel, setOpenPanel] = useState<FacePanel | null>(() => dice.customFaces.length === 0 ? 'text' : null);
  /** The face the color row paints: tap a face, then tap a color */
  const [selectedFace, setSelectedFace] = useState(0);
  /** The face Icons and Text change, once one is tapped; none means they add new faces */
  const [editFace, setEditFace] = useState<{ die: string; index: number } | null>(null);
  // What's typed in a face's words box, while it differs from the saved words
  const [textDraft, setTextDraft] = useState<{ index: number; text: string } | null>(null);
  /** The color row pins to the bottom only after a face is tapped, so the faces show first on open */
  const [colourPinnedFor, setColourPinnedFor] = useState<string | null>(null);
  const colourPinned = colourPinnedFor === dice.id;
  /** The open tab, chosen once each time the dialog opens for a die: a die with its own
   *  faces opens on them (faces show first), others on Dice Settings. Removing the last
   *  face then keeps you on Custom faces. */
  const openKey = isOpen ? dice.id : '';
  const openingTab = dice.customFaces.length > 0 ? 'faces' : 'settings';
  const [tabFor, setTabFor] = useState<{ key: string; tab: 'settings' | 'faces' }>({ key: openKey, tab: openingTab });
  if (tabFor.key !== openKey) setTabFor({ key: openKey, tab: openingTab });
  const tab = tabFor.key === openKey ? tabFor.tab : openingTab;
  const setTab = (next: 'settings' | 'faces') => setTabFor({ key: openKey, tab: next });
  const activeFace = Math.min(selectedFace, Math.max(0, dice.customFaces.length - 1));
  const editing = editFace && editFace.die === dice.id && editFace.index < dice.customFaces.length ? editFace.index : null;
  const editingParts = editing !== null ? faceParts(parseFaceContent(dice.customFaces[editing]).content) : null;
  const activeFaceColour = parseFaceContent(dice.customFaces[activeFace] ?? '').bgColor;
  const containerRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const iconGridRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  /** Which face the next chosen picture goes on; 'new' adds a picture face */
  const pictureTarget = useRef<number | 'new'>('new');
  const [pictureError, setPictureError] = useState('');
  const images = useFaceImages();
  /** After faces are moved: the order Undo puts back. `from[k]` is where
   *  the face now in place k stood before the first move. */
  const [moved, setMoved] = useState<{ before: string[]; after: string[]; from: number[] } | null>(null);
  /** A face being dragged by its grip: where it started and where it would land */
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const faceCardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const gripRefs = useRef<(HTMLButtonElement | null)[]>([]);
  /** After an arrow-key move, focus follows the face to its new place */
  const focusGrip = useRef<number | null>(null);
  useEffect(() => {
    if (focusGrip.current === null) return;
    gripRefs.current[focusGrip.current]?.focus();
    focusGrip.current = null;
  });

  // The pinned Done row and color row lie over the end of the list, and the
  // browser counts what is under them as in view: with the keyboard, the picked
  // icon sat hidden behind Done (fresh eyes, 2026-12-27)
  const revealFocused = () => {
    const el = document.activeElement as HTMLElement | null;
    const footer = footerRef.current;
    if (!el || !footer || !containerRef.current?.contains(el) || footer.contains(el) || !el.matches(':focus-visible')) return;
    const row = containerRef.current.querySelector<HTMLElement>('[data-pinned="true"]');
    if (row?.contains(el)) return;
    // The color row only lies over what comes before it
    const before = row && (el.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING);
    const edge = Math.min(footer.getBoundingClientRect().top, before ? row.getBoundingClientRect().top : Infinity);
    const under = el.getBoundingClientRect().bottom + 8 - edge;
    const box = footer.closest('[data-dialog-content]');
    if (box && under > 0) box.scrollTop += under;
  };
  // An added face pushes the text box down, out of sight while still typing in it
  const faceCount = dice.customFaces.length;
  useEffect(() => { revealFocused(); }, [faceCount, noteUp]);

  // The faces as they are now, for edits that finish after a picture is shrunk
  const latestDice = useRef(dice);
  useEffect(() => { latestDice.current = dice; }, [dice]);

  /** Its number, or one no die can fit where it shows a word */
  const shownNumber = () => dice.customFaces.length === 0 ? dice.numberValue : Infinity;

  // More faces than the app keeps came back as 1000 after a reload (forms review, 2026-12-28)
  const setFaces = (num: number) => {
    if (num < MIN_FACES) return;
    const faces = Math.min(num, MAX_FACES);
    // A word die's 0, or a 17 on what is now a d6, isn't one of its numbers (stories review 2026-12-28)
    const shown = numberBeforeTyping.current ?? shownNumber();
    const numberValue = shown <= faces ? shown : 1;
    onUpdate(dice.id, { held: false, faces, customFaces: [], ...(numberValue === dice.numberValue ? {} : { numberValue, targetValue: undefined }) });
  };

  /** Leaving the faces box puts the die's own count back, so a number it couldn't take is named */
  const leaveFacesBox = () => {
    const typed = facesDraft?.trim() ? Number(facesDraft) : NaN;
    const own = dice.customFaces.length;
    if (typed < MIN_FACES || typed > MAX_FACES) afterPress(() => {
      // The tap that left the box was Undo: "Faces are back" is the news then
      if (latestDice.current.customFaces.length > own) return;
      onNote?.(`A die can have ${MIN_FACES} to ${MAX_FACES} faces.`);
    });
    setFacesDraft(null);
    numberBeforeTyping.current = null;
  };

  const addCustomFace = (text: string) => {
    // A face keeps its first 60 letters, as it would after a reload or a share link
    const faces = splitFaceList(text).map(f => f.slice(0, MAX_FACE_TEXT_LENGTH));
    if (faces.length === 0) {
      onNote?.('Type the text for the face first');
      return;
    }
    const before = dice.customFaces;
    const room = Math.max(0, MAX_CUSTOM_FACES - before.length);
    const added = faces.slice(0, room);
    const leftOut = faces.length - added.length;
    const after = added.length > 0 ? [...before, ...added] : before;
    if (added.length > 0) onUpdate(dice.id, { held: false, customFaces: after });
    setCustomInput('');
    if (faces.length > 1 || leftOut > 0) {
      const addedText = `Added ${added.length} face${added.length === 1 ? '' : 's'}`;
      onNote?.(
        // Short enough to read whole beside Undo on a phone (stories review, 2026-12-27)
        leftOut > 0 ? `Added ${added.length} of ${faces.length}. A die holds ${MAX_CUSTOM_FACES}` : addedText,
        added.length > 0 ? () => ({ customFaces: before }) : undefined,
      );
    }
  };

  // Words typed in Add custom text and not yet added count as a face when the
  // settings close, so Done never throws them away (app standard 1, review 2026-11-06)
  const finish = () => {
    if (customInput.trim()) addCustomFace(customInput);
    onClose();
  };

  /** Moves a face, with its color, picture and number, to a new place in the
   *  list (owner, 2026-11-05). Rolls don't change: the face showing on the die
   *  and the face being edited stay the same faces. */
  const reorder = (die: DiceData, newFaces: string[], from: number[]): Partial<DiceData> => {
    // where each old place went
    const to: number[] = [];
    from.forEach((old, k) => { to[old] = k; });
    const follow = (i: number) => to[i] ?? i;
    setSelectedFace(follow);
    setEditFace(e => e && { ...e, index: follow(e.index) });
    setTextDraft(null);
    return {
      customFaces: newFaces,
      currentFaceIndex: follow(die.currentFaceIndex ?? 0),
      ...(die.targetFaceIndex !== undefined ? { targetFaceIndex: follow(die.targetFaceIndex) } : {}),
    };
  };

  /** A face by its words, or its icon, so the note says which face moved */
  const faceName = (face: string, index: number) => {
    const parts = faceParts(parseFaceContent(face).content);
    const words = parts.text || parts.icon;
    return words ? `"${words}"` : `Face ${index + 1}`;
  };

  const moveFace = (fromIndex: number, toIndex: number) => {
    const count = dice.customFaces.length;
    if (toIndex < 0 || toIndex >= count || toIndex === fromIndex) return;
    const order = dice.customFaces.map((_, i) => i);
    order.splice(toIndex, 0, order.splice(fromIndex, 1)[0]);
    const newFaces = order.map(i => dice.customFaces[i]);
    onUpdate(dice.id, reorder(dice, newFaces, order));
    // A run of moves undoes in one tap, back to the order before the first
    const run = noteUp && moved?.after === dice.customFaces ? moved : null;
    const before = run ? run.before : dice.customFaces;
    const from = run ? order.map(i => run.from[i]) : order;
    setMoved({ before, after: newFaces, from });
    // The inverse order: the face now in place k goes back to place from[k]
    const back: number[] = [];
    from.forEach((old, k) => { back[old] = k; });
    onNote?.(
      `${faceName(dice.customFaces[fromIndex], fromIndex)} moved to place ${toIndex + 1} of ${count}`,
      die => reorder(die, before, back),
    );
  };

  /** The place nearest the pointer, among the face cards as laid out now */
  const placeUnder = (x: number, y: number) => {
    let best = -1;
    let bestDist = Infinity;
    faceCardRefs.current.slice(0, dice.customFaces.length).forEach((el, k) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = x - (r.left + r.width / 2);
      const dy = y - (r.top + r.height / 2);
      const d = dx * dx + dy * dy;
      if (d < bestDist) { bestDist = d; best = k; }
    });
    return best;
  };

  const gripKeys = (e: React.KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    const target = i + step;
    if (target < 0 || target >= dice.customFaces.length) return;
    moveFace(i, target);
    focusGrip.current = target;
  };

  // While dragging, the list shows where the face would land
  const shownOrder = (() => {
    const order = dice.customFaces.map((_, i) => i);
    if (!drag || drag.over < 0 || drag.over === drag.from) return order;
    const [moved] = order.splice(drag.from, 1);
    order.splice(drag.over, 0, moved);
    return order;
  })();

  // A pasted list keeps its lines: they show as commas, which + splits on.
  // Lines with commas or several words would not split back the same way, so
  // they become faces straight away, with the usual Undo bar; so does a
  // short list pasted next to a sentence already typed.
  const handleListPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!/[\r\n]/.test(pasted)) return;
    e.preventDefault();
    const input = e.currentTarget;
    const start = input.selectionStart ?? customInput.length;
    const end = input.selectionEnd ?? customInput.length;
    // One line copied with its line break goes in the box like any paste
    const pastedLines = pasted.split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);
    if (pastedLines.length <= 1) {
      setCustomInput(customInput.slice(0, start) + (pastedLines[0] ?? '') + customInput.slice(end));
      return;
    }
    const head = customInput.slice(0, start).replace(/[,\s]*$/, '');
    const tail = customInput.slice(end).replace(/^[,\s]*/, '');
    const typedFits = listFitsBox([head, tail].join(',').replace(/,/g, '\n'));
    if (!listFitsBox(pasted) || !typedFits) {
      const typed = customInput;
      addCustomFace(pasted);
      setCustomInput(typed);
      return;
    }
    setCustomInput([head, pastedListForBox(pasted), tail].filter(Boolean).join(', '));
  };

  /** The + goes as the rest come in, so focus moves on to the first new icon */
  const showMoreIcons = () => {
    setShowAllIcons(true);
    requestAnimationFrame(() => iconGridRef.current?.querySelectorAll('button')[COMMON_ICONS.length]?.focus());
  };

  /** Puts an icon on a face (or takes it off, tapping the same one), keeping its words */
  const setFaceIcon = (index: number, icon: string) => {
    const newFaces = [...dice.customFaces];
    const parsed = parseFaceContent(newFaces[index], '');
    const parts = faceParts(parsed.content);
    const nextIcon = parts.icon === icon ? undefined : icon;
    // A face keeps something to show: its icon stays when it has no words or picture
    if (!nextIcon && !parts.text && !parsed.image) return;
    newFaces[index] = buildFace(joinFace(nextIcon, parts.text), parsed.bgColor || undefined, parsed.value, parsed.image);
    onUpdate(dice.id, { customFaces: newFaces });
  };

  /** Changes a face's words, keeping its icon, color, picture and number */
  const setFaceText = (index: number, text: string) => {
    const newFaces = [...dice.customFaces];
    const parsed = parseFaceContent(newFaces[index], '');
    const parts = faceParts(parsed.content);
    // A words-only face is never saved blank: the box can be emptied while
    // typing, and the old words stay on the die until new ones go in
    setTextDraft({ index, text });
    if (!text.trim() && !parts.icon && !parsed.image) return;
    const room = MAX_FACE_TEXT_LENGTH - (parts.icon ? joinFace(parts.icon, 'x').length - 1 : 0);
    newFaces[index] = buildFace(joinFace(parts.icon, text.slice(0, room)), parsed.bgColor || undefined, parsed.value, parsed.image);
    onUpdate(dice.id, { customFaces: newFaces });
  };

  const removeCustomFace = (index: number) => {
    if (editing !== null) {
      if (editing === index) setEditFace(null);
      else if (editing > index) setEditFace({ die: dice.id, index: editing - 1 });
    }
    const newFaces = [...dice.customFaces];
    newFaces.splice(index, 1);
    // The die keeps showing the face it shows; when that one goes, its first
    // (it went blank, or moved to the next name: stories review 2026-12-28)
    const shown = dice.currentFaceIndex ?? 0;
    const currentFaceIndex = index === shown ? 0 : index < shown ? shown - 1 : shown;
    onUpdate(dice.id, { held: false, customFaces: newFaces, currentFaceIndex, targetFaceIndex: undefined, ...(newFaces.length === 0 ? { numberValue: 1, targetValue: undefined } : {}) });
  };

  const updateCustomFaceColor = (index: number, color: string) => {
    const newFaces = [...dice.customFaces];
    const faceStr = newFaces[index];
    const parsed = parseFaceContent(faceStr);
    newFaces[index] = buildFace(parsed.content, color, parsed.value, parsed.image);
    onUpdate(dice.id, { customFaces: newFaces });
  };

  /** Sets or clears the number a face counts as in totals; blank clears it */
  const updateCustomFaceValue = (index: number, raw: string) => {
    const newFaces = [...dice.customFaces];
    const parsed = parseFaceContent(newFaces[index], '');
    const n = parseInt(raw, 10);
    const value = raw.trim() === '' || isNaN(n) ? undefined : Math.max(-9999, Math.min(9999, n));
    newFaces[index] = buildFace(parsed.content, parsed.bgColor || undefined, value, parsed.image);
    onUpdate(dice.id, { customFaces: newFaces });
  };

  const choosePicture = (target: number | 'new') => {
    pictureTarget.current = target;
    setPictureError('');
    fileInputRef.current?.click();
  };

  /** Shrinks the chosen picture, keeps it on this device and puts it on the face */
  const handlePictureFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let id: string | null;
    try {
      id = addFaceImage(await shrinkImage(file), allDice);
    } catch {
      setPictureError("Couldn't open that picture. Try another file.");
      return;
    }
    if (!id) {
      setPictureError('No room for this picture. Remove others first.');
      return;
    }
    const target = pictureTarget.current;
    const current = latestDice.current;
    if (target === 'new') {
      // The face's number is what shows where the picture can't (a share link)
      const n = current.customFaces.length + 1;
      onUpdate(current.id, { held: false, customFaces: [...current.customFaces, buildFace(String(n), undefined, undefined, id)] });
    } else if (target < current.customFaces.length) {
      const newFaces = [...current.customFaces];
      const parsed = parseFaceContent(newFaces[target], '');
      newFaces[target] = buildFace(parsed.content, parsed.bgColor || undefined, parsed.value, id);
      onUpdate(current.id, { customFaces: newFaces });
    }
  };

  const removePicture = (index: number) => {
    const newFaces = [...dice.customFaces];
    const parsed = parseFaceContent(newFaces[index], '');
    newFaces[index] = buildFace(parsed.content, parsed.bgColor || undefined, parsed.value);
    onUpdate(dice.id, { customFaces: newFaces });
  };

  /** Every face its own color; a plain numbered die becomes faces 1..n first */
  const colourAllFaces = () => {
    const customFaces = colourEveryFace(dice.faces, dice.customFaces);
    // A second tap changes nothing, and its Undo would replace the one that
    // still brings the picked colors back (second read, 2026-12-25)
    if (customFaces.length === dice.customFaces.length && customFaces.every((f, i) => f === dice.customFaces[i])) return;
    // A plain die keeps showing the number it last rolled
    const keepShown = dice.customFaces.length === 0
      ? { currentFaceIndex: Math.min(Math.max(dice.numberValue, 1), customFaces.length) - 1 }
      : {};
    onUpdate(dice.id, { customFaces, ...keepShown });
    // It paints over colors picked one by one, and gives a plain die faces of
    // its own, so it has Undo (heuristics review 2026-12-25)
    const before = dice.customFaces;
    onNote?.('Colored every face', () => ({ customFaces: before }));
  };

  // Two tabs in the title bar: Dice Settings and Custom faces (owner, 2026-11-02)
  const tabsHeader = (
    <div className={styles.tabs} role="tablist" aria-label="Die settings">
      {([['settings', 'Die Settings'], ['faces', 'Custom Faces']] as const).map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          id={`${fieldId}-tab-${key}`}
          aria-selected={tab === key}
          aria-controls={`${fieldId}-panel-${key}`}
          className={`${styles.tab} ${tab === key ? styles.tabActive : ''}`}
          onClick={() => setTab(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <Modal isOpen={isOpen} onClose={finish} title="Die settings" header={tabsHeader} notice="inside">
      <div className={styles.container} ref={containerRef} onFocus={revealFocused}>

        {tab === 'settings' && (
        <div className={styles.sectionCard} role="tabpanel" id={`${fieldId}-panel-settings`} aria-labelledby={`${fieldId}-tab-settings`}>
          {/* Name and face count share the top row; the color picker takes the full
              width below (owner, 2026-11-05: "move standard faces up next to name") */}
          <div className={styles.topRow}>
            <div className={styles.nameField}>
              <label className={styles.label} htmlFor={`${fieldId}-name`}>Name</label>
              <input 
                id={`${fieldId}-name`}
                type="text" 
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="words"
                spellCheck={false}
                enterKeyHint="done"
                maxLength={MAX_NAME_LENGTH}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                value={dice.name || ''} 
                onChange={(e) => onUpdate(dice.id, { name: e.target.value })}
                placeholder="Like Player 1"
                className={styles.inputField}
              />
            </div>
            <div className={styles.facesField}>
              <label className={styles.label} htmlFor={`${fieldId}-faces`}>
                Number of faces
                {dice.customFaces.length > 0 && (
                  <span className={styles.labelNote}>
                    Replaces your {dice.customFaces.length} custom {dice.customFaces.length === 1 ? 'face' : 'faces'}
                  </span>
                )}
              </label>
              {/* aria-disabled, not disabled: the keyboard's place isn't lost at 1 or 1000 */}
              <div className={styles.stepperRow}>
                <button className={styles.stepperBtn} onClick={() => { if (dice.faces > MIN_FACES) setFaces(dice.faces - 1); }} aria-disabled={dice.faces <= MIN_FACES} title="Decrease faces">
                  <Minus size={18} strokeWidth={2.5} />
                </button>
                <input 
                  id={`${fieldId}-faces`}
                  type="number" 
                  inputMode="numeric"
                  enterKeyHint="done"
                  min={MIN_FACES}
                  max={MAX_FACES}
                  value={facesDraft ?? dice.faces} 
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => { numberBeforeTyping.current ??= shownNumber(); setFacesDraft(e.target.value); setFaces(Math.trunc(Number(e.target.value))); }}
                  onBlur={leaveFacesBox}
                  onWheel={letGoOnWheel}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                  className={styles.stepperInput}
                />
                <button className={styles.stepperBtn} onClick={() => { if (dice.faces < MAX_FACES) setFaces(dice.faces + 1); }} aria-disabled={dice.faces >= MAX_FACES} title="Increase faces">
                  <Plus size={18} strokeWidth={2.5} />
                </button>
              </div>
            </div>
          </div>

          <div className={styles.fieldBlock}>
            <span className={styles.label} aria-hidden="true">Die color · {colorName(dice.color)}</span>
            <ColorPicker key={dice.id} label="Die color" value={dice.color} onChange={(color) => onUpdate(dice.id, { color })} />
          </div>
        </div>

        )}

        {tab === 'faces' && (<div role="tabpanel" id={`${fieldId}-panel-faces`} aria-labelledby={`${fieldId}-tab-faces`} className={styles.container}>
        <div className={styles.sectionCard}>

          
          {dice.customFaces.length > 0 && (
            <p className={styles.sublabel} style={{ margin: '0 0 6px' }}>
              Number box: what the face counts as in totals
            </p>
          )}
          {dice.customFaces.some(f => parseFaceContent(f).image) && (
            <p className={styles.sublabel} style={{ margin: '0 0 6px' }}>
              Pictures stay on this device and go into backups. Share links show the face's text instead.
            </p>
          )}
          {dice.customFaces.length > 1 && (
            <p id={`${fieldId}-grip-help`} className={styles.sublabel} style={{ margin: '0 0 6px' }}>
              Drag the grip to change the order
            </p>
          )}
          <div className={styles.facesGrid}>
            {dice.customFaces.length === 0 && <span className={styles.emptyText}>No custom faces yet</span>}
            {shownOrder.map((i, place) => {
              const f = dice.customFaces[i];
              const parsed = parseFaceContent(f);
              const content = parsed.content;
              const bgColor = parsed.bgColor;
              const picture = parsed.image ? images[parsed.image] : undefined;
              const tileColor = bgColor !== 'transparent' ? bgColor : dice.color;
              const parts = faceParts(content);
              const TileIcon = parts.icon ? (ALL_ICONS.find(icon => icon.name === parts.icon)?.icon || Star) : null;
              
              return (
                <div
                  key={place}
                  ref={(el) => { faceCardRefs.current[place] = el; }}
                  className={`${styles.faceCard} ${i === activeFace ? styles.faceCardSelected : ''} ${drag && drag.from === i ? styles.faceCardDragging : ''}`}
                >
                  <div className={styles.faceCardRow}>
                    <button
                      type="button"
                      ref={(el) => { gripRefs.current[place] = el; }}
                      className={styles.faceGrip}
                      data-own-drag=""
                      aria-label={`Move face ${i + 1}, place ${i + 1} of ${dice.customFaces.length}`}
                      aria-describedby={dice.customFaces.length > 1 ? `${fieldId}-grip-help` : undefined}
                      title="Drag to move. Arrow keys move it too."
                      disabled={dice.customFaces.length < 2}
                      onKeyDown={(e) => gripKeys(e, i)}
                      onPointerDown={(e) => {
                        if (e.button !== 0 || dice.customFaces.length < 2) return;
                        e.preventDefault();
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                        setDrag({ from: i, over: i });
                      }}
                      onPointerMove={(e) => {
                        if (!drag) return;
                        const over = placeUnder(e.clientX, e.clientY);
                        if (over >= 0 && over !== drag.over) setDrag({ ...drag, over });
                      }}
                      onPointerUp={() => {
                        if (!drag) return;
                        setDrag(null);
                        if (drag.over >= 0 && drag.over !== drag.from) moveFace(drag.from, drag.over);
                      }}
                      onPointerCancel={() => setDrag(null)}
                    >
                      <GripVertical size={18} strokeWidth={2.5} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={styles.faceTile}
                      style={{ backgroundColor: tileColor, color: getContrastColor(tileColor) }}
                      onClick={() => {
                        setSelectedFace(i);
                        setEditFace({ die: dice.id, index: i });
                        setColourPinnedFor(dice.id);
                        // Icons or Text stay open, now changing this face; otherwise Color opens
                        setOpenPanel(p => (p === 'icons' || p === 'text' ? p : 'color'));
                        // Below a long list, Icons or Text changed out of sight, so the
                        // tap seemed to do nothing (fresh eyes, 2026-12-25)
                        if (openPanel === 'icons' || openPanel === 'text') {
                          requestAnimationFrame(() => document.getElementById(`${fieldId}-panel-${openPanel}`)?.scrollIntoView?.({ block: 'nearest' }));
                        }
                      }}
                      aria-pressed={i === activeFace}
                      aria-label={`Face ${i + 1}: ${[parts.icon, parts.text].filter(Boolean).join(' ')}${picture ? ', picture' : ''}`}
                    >
                      {picture && <img src={picture} alt="" className={styles.faceThumb} />}
                      {TileIcon && <TileIcon size={20} strokeWidth={2.5} style={{ flex: 'none' }} />}
                      {parts.text && <span className={styles.faceTileText} style={TileIcon ? { marginLeft: 6 } : undefined}>{parts.text}</span>}
                    </button>
                    <div className={styles.faceActions}>
                      <input
                        type="number"
                        inputMode="numeric"
                        enterKeyHint="done"
                        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                        onFocus={(e) => e.currentTarget.select()}
                        onWheel={letGoOnWheel}
                        value={parsed.value ?? ''}
                        placeholder={String(faceNumericValue(f))}
                        onChange={(e) => updateCustomFaceValue(i, e.target.value)}
                        className={styles.faceValueInput}
                        aria-label={`Face ${i + 1} counts as`}
                        title="Counts as this number in totals"
                      />
                      {parsed.image ? (
                        <button
                          onClick={() => removePicture(i)}
                          className={styles.facePictureBtn}
                          title="Remove picture"
                          aria-label={`Remove picture from face ${i + 1}`}
                        >
                          <ImageOff size={16} strokeWidth={2.5} />
                        </button>
                      ) : (
                        <button
                          onClick={() => choosePicture(i)}
                          className={styles.facePictureBtn}
                          title="Choose picture"
                          aria-label={`Choose picture for face ${i + 1}`}
                        >
                          <ImagePlus size={16} strokeWidth={2.5} />
                        </button>
                      )}
                      <button onClick={() => removeCustomFace(i)} className={styles.faceRemoveBtn} aria-label={`Remove face ${i + 1}`}>
                        <X size={18} strokeWidth={2.5} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Color, icons and text fold into three buttons, so a long list of faces
              keeps the room (owner, 2026-11-05). One opens at a time. */}
          <div className={styles.panelButtons}>
            {PANELS.map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                className={`${styles.panelBtn} ${openPanel === key ? styles.panelBtnOpen : ''}`}
                aria-expanded={openPanel === key}
                aria-controls={`${fieldId}-panel-${key}`}
                onClick={() => setOpenPanel(openPanel === key ? null : key)}
              >
                <Icon size={18} strokeWidth={2.5} aria-hidden="true" />
                {label}
                <ChevronDown size={16} strokeWidth={2.5} aria-hidden="true" className={styles.panelChevron} />
              </button>
            ))}
          </div>

          {openPanel === 'color' && (
            <div id={`${fieldId}-panel-color`} className={`${styles.panelBody} ${styles.panelBodyColour}`}>
              {dice.customFaces.length > 0 && (
                <div className={`${styles.faceColourRow} ${colourPinned ? '' : styles.faceColourRowLoose}`} data-pinned={colourPinned}>
                  <span className={styles.sublabel}>Color for face {activeFace + 1} · {colorName(activeFaceColour)}</span>
                  <ColorPicker
                    key={`${dice.id}-${activeFace}`}
                    label={`Color for face ${activeFace + 1}`}
                    value={activeFaceColour}
                    sameAs={dice.color}
                    subject={`${dice.customFaces.length} ${parseFaceContent(dice.customFaces[activeFace] ?? '').content}`}
                    onChange={(color) => updateCustomFaceColor(activeFace, color)}
                  />
                </div>
              )}
              <button
                type="button"
                className={`md-button md-button-surface md-button-compact ${styles.addPictureBtn}`}
                onClick={colourAllFaces}
                disabled={dice.customFaces.length === 0 && dice.faces > 100}
              >
                <Rainbow size={18} strokeWidth={2.5} /> Color every face differently
              </button>
            </div>
          )}

          {openPanel === 'icons' && (
            <div id={`${fieldId}-panel-icons`} className={styles.panelBody}>
              {/* Each panel names its mode first: adding a new face, or changing
                  the face tapped above (owner, 2026-11-10: "a clear add vs update") */}
              {editing !== null ? (
                <div className={styles.editNote}>
                  <span className={styles.modeTitle}>Edit face {editing + 1}</span>
                  <button type="button" className={styles.newFaceInstead} onClick={() => setEditFace(null)}>Add a new face instead</button>
                  <span className={styles.sublabel} style={{ margin: 0, flexBasis: '100%' }}>Pick an icon for this face</span>
                </div>
              ) : (
                <div className={styles.editNote}>
                  <span className={styles.modeTitle}>New face</span>
                  {dice.customFaces.length > 0 && (
                    <span className={styles.sublabel} style={{ margin: 0, flexBasis: '100%' }}>To change a face, tap it above</span>
                  )}
                </div>
              )}
              <div ref={iconGridRef} className={styles.iconGrid} style={{ maxHeight: showAllIcons ? '150px' : 'auto', overflowY: showAllIcons ? 'auto' : 'visible' }}>
                {(showAllIcons ? ALL_ICONS : COMMON_ICONS).map(icon => (
                  <button 
                    key={icon.name} 
                    onClick={() => editing !== null ? setFaceIcon(editing, icon.name) : addCustomFace(`${FACE_ICON_PREFIX}${icon.name}`)}
                    className={styles.iconBtn}
                    aria-label={editing !== null ? `${icon.name} on face ${editing + 1}` : `Add ${icon.name} face`}
                    aria-pressed={editing !== null ? editingParts?.icon === icon.name : undefined}
                    title={icon.name}
                  >
                    <icon.icon size={18} strokeWidth={2.5} />
                  </button>
                ))}
                {!showAllIcons && (
                  <button onClick={showMoreIcons} className={styles.iconBtnMore} aria-label="More icons" title="More icons">
                    <Plus size={18} strokeWidth={2.5} />
                  </button>
                )}
              </div>
              <button
                type="button"
                className={`md-button md-button-surface md-button-compact ${styles.addPictureBtn}`}
                onClick={() => choosePicture('new')}
              >
                <ImagePlus size={18} strokeWidth={2.5} /> Add a picture face
              </button>
            </div>
          )}

          {openPanel === 'text' && (
            <div id={`${fieldId}-panel-text`} className={styles.panelBody}>
              {editing !== null && editingParts ? (
                <>
                  <div className={styles.editNote}>
                    <span className={styles.modeTitle}>Edit face {editing + 1}</span>
                    <button type="button" className={styles.newFaceInstead} onClick={() => setEditFace(null)}>Add a new face instead</button>
                    <span className={styles.sublabel} style={{ margin: 0, flexBasis: '100%' }}>Text on this face{editingParts.icon ? `, under the ${editingParts.icon.toLowerCase()}` : ''}{textDraft?.index === editing && !textDraft.text.trim() && !editingParts.icon && editingParts.text ? `. Still "${editingParts.text}" until you type` : ''}</span>
                  </div>
                  <div className={styles.addFaceRow}>
                    <input
                      type="text"
                      value={textDraft?.index === editing ? textDraft.text : editingParts.text}
                      onChange={(e) => setFaceText(editing, e.target.value)}
                      onBlur={() => setTextDraft(null)}
                      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                      placeholder={editingParts.icon ? 'Text under the icon' : 'Face text'}
                      aria-label={`Text on face ${editing + 1}`}
                      autoComplete="off"
                      autoCorrect="off"
                      enterKeyHint="done"
                      className={styles.inputField}
                      style={{ flex: 1, minWidth: 0 }}
                    />
                  </div>
                </>
              ) : (
              <>
              <div className={styles.editNote}>
                <span className={styles.modeTitle}>New face</span>
                {dice.customFaces.length > 0 && (
                  <span className={styles.sublabel} style={{ margin: 0, flexBasis: '100%' }}>To change a face, tap it above</span>
                )}
              </div>
              <div className={styles.addFaceRow}>
                <input 
                  type="text" 
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  onKeyDown={(e) => { if(e.key === 'Enter') addCustomFace(customInput); }}
                  onPaste={handleListPaste}
                  placeholder="Like Sam, Ana, Max"
                  aria-label="Custom face text"
                  autoComplete="off"
                  autoCorrect="off"
                  className={styles.inputField}
                  style={{ flex: 1, minWidth: 0 }}
                />
                <button className={`md-button md-button-filled ${styles.addFaceBtn}`} onClick={() => addCustomFace(customInput)} aria-label="Add face" title="Add face">
                  <Plus size={20} strokeWidth={2.5} aria-hidden="true" /> Add
                </button>
              </div>
              </>
              )}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handlePictureFile}
            className={styles.hiddenInput}
            aria-hidden="true"
            tabIndex={-1}
          />
          {pictureError && <p className={styles.pictureError} role="alert">{pictureError}</p>}

        </div>

        </div>)}

        {/* Footer Actions */}
        <div className={styles.footer} ref={footerRef}>
        <DialogNotice />
        <div className={styles.footerActions}>
          <button 
            className={`md-button md-button-surface ${styles.footerBtnRemove}`}
            onClick={() => { onRemove(dice.id); onClose(); }}
          >
            <Trash2 size={18} strokeWidth={2.5} /> Remove
          </button>
          <button 
            className={`md-button md-button-surface ${styles.footerBtnClone}`}
            onClick={() => onClone(dice)}
          >
            <Copy size={18} strokeWidth={2.5} /> Copy
          </button>
          <button 
            className={`md-button md-button-filled ${styles.footerBtnDone}`}
            onClick={finish}
          >
            <Check size={20} strokeWidth={2.5} /> Done
          </button>
        </div>
        </div>

      </div>
    </Modal>
  );
};
