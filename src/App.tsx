import { useCallback, useEffect, useState, useRef, useLayoutEffect } from 'react';
import LZString from 'lz-string';
import styles from './App.module.css';
import { hasMatchingDice, useDiceState } from './hooks/useDiceState';
import { useRollKeys } from './hooks/useRollKeys';
import { useStorage, freezeSaves } from './hooks/useStorage';
import { Dice, type GlideOrigin } from './components/Dice';
import { ActionBar } from './components/ActionBar';
import { TypeRollBox } from './components/TypeRollBox';
import { loadSavedRolls, withSavedRoll, insertSavedRoll, nextFreeRollName, SAVED_ROLLS_KEY, MAX_SAVED_ROLLS, type SavedRoll } from './utils/savedRolls';
import { TYPED_DIE_COLOR, parseRollNotation, type TypedRoll } from './utils/rollNotation';
import { SidebarMenu } from './components/SidebarMenu';
import { DiceSettingsModal } from './components/DiceSettingsModal';
import { generateId, calculateGridDimensions, scaleGridDimensions, sanitizeDiceScale, sanitizeDiceList, withoutFaceImages, released, parseFaceContent, faceScores } from './utils/diceUtils';
import { holdFaceImageForUndo, pruneFaceImages, releaseFaceImageHolds, showFaceImagesOf } from './utils/faceImages';
import { DieActionStrip } from './components/DieActionStrip';
import { playRollSequence, playLandNow, scheduleLandingBuzz } from './utils/soundEffects';
import { BUZZ_KEY, BUZZ_SHOWN_KEY, canBuzz, isBuzzLink } from './utils/buzz';
import { celebrateNatural20 } from './utils/confetti';
import { recordSessionStart, trackEvent, setTelemetryEnabled, setGoogleDisabled } from './utils/analytics';
import { COMPACT_DIE_SIZE, MAX_DICE_LIMIT } from './utils/constants';
import { dicePresets, sevenNoteFor } from './utils/presets';
import { isFirstVisit, markDieButtonsShown } from './utils/firstVisit';
import { eraseEverything, reloadAfterErase } from './utils/erase';
import { currentSetName, diceSignature, rollSignature, readShareLink, nextFreeSaveName, suggestSaveName, type LoadedSet } from './utils/setName';
import { readLandingStart, readLandingAbout } from './utils/landing';
import { Info, Plus, Dice6, Table2, Swords, X } from 'lucide-react';
import { Modal } from './components/Modal';
import type { DiceData } from './types';

// Decomposed Modals
import { HelpModal } from './components/modals/HelpModal';
import { HistoryModal } from './components/modals/HistoryModal';
import { SetsModal } from './components/modals/SetsModal';
import { CustomizeModal } from './components/modals/CustomizeModal';
import { createShakeDetector, requestMotionPermission, sampleFromEvent } from './utils/shake';
import { SaveDialog } from './components/modals/SaveDialog';
import { InstallModal } from './components/modals/InstallModal';
import { useInstallApp } from './hooks/useInstallApp';
import { useUndo, dieLabel, UNDO_WINDOW_MS } from './hooks/useUndo';
import { UndoBar } from './components/UndoBar';
import { Message } from './components/Message';
import { DialogNoticeContext } from './components/dialogNoticeContext';
import { RecentlyDeletedModal } from './components/modals/RecentlyDeletedModal';
import { readDeleted, addDeleted, removeDeleted, returnDeleted, keepLeftRolls, dropExpired, useDeleted, deletedName, rollsLabel, mergeRolls, type DeletedItem } from './utils/recentlyDeleted';
import { spokenTotal } from './utils/totalMath';
import { ShareModal } from './components/modals/ShareModal';
import { TableView } from './components/TableView';
import { tableTiles, tableMath, type TableTile } from './utils/tableView';
import { gameKeyOf } from './utils/rollGroups';
import { diceFromHistory } from './utils/historyReuse';
import type { RollAdvantageMode, RollHistoryItem } from './hooks/useDiceState';
import { saveItem, onSaveRefused, readItem, storageBlocked } from './utils/safeStorage';
import { useWakeLock } from './hooks/useWakeLock';
import { useNewVersion } from './hooks/useNewVersion';
import { SAVED } from './utils/savedValues';
import { arrangeDice, lowToHigh } from './utils/sortDice';
import { buildBackup, restoreBackup } from './utils/backup';

/** How long something just brought back stays lit (.just-back in index.css) */
const JUST_BACK_MS = 1600;
/** Larger than anything this device's storage could hold, pictures included */
const MAX_BACKUP_BYTES = 10 * 1024 * 1024;

/** The themes the app ships; anything else in storage falls back to dark. */
const THEMES = ['theme-dark', 'theme-light', 'theme-felt', 'theme-midnight'];

/** The Undo for a list of faces added to a die, or its faces moved */
const facesKind = (id: string) => `faces:${id}`;

/** The two plain dice a first visit starts with (see "Default to 2 basic dice" below) */
const STARTER_SIGNATURE = diceSignature([
  { faces: 6, customFaces: [], color: '#E9EAEC', name: '' },
  { faces: 6, customFaces: [], color: '#E9EAEC', name: '' },
]);

/** The saved default dice, or none when there are none or they can't be read */
const readDefaultDice = (raw = readItem(SAVED.defaultSet)): DiceData[] => {
  try { return raw ? sanitizeDiceList(JSON.parse(raw)) : []; } catch { return []; }
};

function App() {
  // A phone on the game table stays awake between turns
  useWakeLock();
  const newVersion = useNewVersion();
  const {
    diceList, setDiceList, rollHistory, isRolling, rollingId, modifier, setModifier,
    rpgMode, toggleRpgMode, rollAdvantage, setRollAdvantage,
    targetHighlight, setTargetHighlight,
    addDice, removeDice, updateDice, toggleHold, releaseAll,
    clearAllDice, rollDice, clearHistory, restoreHistory, toast, showToast, hideToast, insertDiceAt, restoreDice, gameNameRef
  } = useDiceState();
  const { offer: undoOffer, offerUndo, runUndo: takeBack, dismiss: dismissUndo, pause: pauseUndo, resume: resumeUndo, paused: undoPaused, elapsed: undoElapsed } = useUndo();
  // Undo says what came back ("d20 is back"), as the standard asks
  const runUndo = () => {
    const back = takeBack();
    if (back) showToast(back);
  };
  // A message shows above an Undo bar that is up, instead of running out of
  // time behind it (weekend review 2026-12-26). One from before the action
  // the bar is about goes, as it always has
  const undoKey = undoOffer?.key;
  useLayoutEffect(() => { if (undoKey !== undefined) hideToast(); }, [undoKey, hideToast]);

  // What Undo or Restore brought back lights up for a moment (standard 2):
  // dice by their id, games by their name
  const [justBack, setJustBack] = useState<string[]>([]);
  const justBackTimer = useRef<number | undefined>(undefined);
  const lightUp = useCallback((what: string[]) => {
    window.clearTimeout(justBackTimer.current);
    setJustBack(what);
    justBackTimer.current = window.setTimeout(() => setJustBack([]), JUST_BACK_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(justBackTimer.current), []);
  const bringBackDice = useCallback((list: DiceData[]) => {
    restoreDice(list);
    lightUp(list.map(d => d.id));
  }, [restoreDice, lightUp]);

  // Recently deleted: rows whose Undo is still up wait for the bar to go, so
  // only one way back shows at a time
  const deleted = useDeleted();
  const deletedShown = deleted.filter(item => !undoOffer?.deletedIds?.includes(item.id));
  useEffect(() => dropExpired(), []);

  // Storage full: a save was refused, so say so and offer a backup
  const [storageFull, setStorageFull] = useState(false);
  useEffect(() => onSaveRefused(() => setStorageFull(true)), []);

  const containerRef = useRef<HTMLDivElement>(null);
  /** The dice area's bottom padding, room for the chip row (.diceContainer) */
  const DICE_AREA_PADDING = 52;
  // A roll shakes the dice past the edge of their area, which flashed a scroll
  // bar on and off (owner, 2026-11-05). When the dice fit without scrolling,
  // the area hides overflow until they land; it shares the count the glide uses.
  useLayoutEffect(() => {
    const area = containerRef.current;
    if (!isRolling || !area) return;
    const inFlight = () => Number(area.dataset.gliding ?? 0);
    if (!(inFlight() > 0 || (area.scrollHeight <= area.clientHeight && area.scrollWidth <= area.clientWidth))) return;
    area.dataset.gliding = String(inFlight() + 1);
    area.style.overflow = 'hidden';
    return () => {
      const left = inFlight() - 1;
      if (left > 0) area.dataset.gliding = String(left);
      else { delete area.dataset.gliding; area.style.removeProperty('overflow'); }
    };
  }, [isRolling]);
  // A search landing page opens with its own dice; null on the home page
  const [landing] = useState(readLandingStart);
  const [landingAbout] = useState(readLandingAbout);
  
  // Roll history persists across reloads, but the roll button should read "Roll"
  // on every fresh load and only show a total once a roll happens this session.
  const [hasRolledThisSession, setHasRolledThisSession] = useState(false);

  const [savePromptOpen, setSavePromptOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [shareFallbackUrl, setShareFallbackUrl] = useState<string | null>(null);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]) {
        setContainerSize({
          width: entries[0].contentRect.width,
          height: entries[0].contentRect.height
        });
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const { savedConfigs, saveConfig, autosaveDice, deleteConfig, restoreConfig, getSystemAutosave } = useStorage();

  const [menuOpen, setMenuOpen] = useState(false);
  // The Add D&D Die menu; the Undo bar steps aside for it too (review 2026-11-06)
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  // The set last loaded by name (a save or a named share link); built-in games are also recognised by their dice
  const [loadedSet, setLoadedSet] = useState<LoadedSet | null>(() => {
    // A named share link opens with its name; read before the mount effect clears the hash
    if (window.location.hash.startsWith('#share=')) {
      const { dice, name } = readShareLink(window.location.hash);
      return name && dice.length > 0 ? { name, signature: diceSignature(dice) } : null;
    }
    return landing?.name ? { name: landing.name, signature: diceSignature(landing.dice) } : null;
  });
  const [editingDiceId, setEditingDiceId] = useState<string | null>(null);
  // The die whose settings are open. Undo can take it away (Undo of a loaded
  // game puts the old dice back), which blanked the whole app (code review
  // 2026-12-05): its settings close instead.
  const editingDie = editingDiceId === null ? undefined : diceList.find(d => d.id === editingDiceId);
  if (editingDiceId !== null && !editingDie) setEditingDiceId(null);
  // The very first visit opens the first die's buttons, exactly as a tap
  // does, once per phone (owner, 2026-11-10: "Show the buttons once"). Read
  // before anything is saved this visit; a share link or a search page opens
  // its own dice instead, so not then
  const [firstDieId] = useState(() => (!window.location.hash && !landing && isFirstVisit() ? generateId() : null));
  const [revealedDiceId, setRevealedDiceId] = useState<string | null>(firstDieId);
  // Only a known theme reaches the page's class list; a backup file could hold anything
  const [theme, setTheme] = useState(() => {
    const saved = readItem(SAVED.theme);
    return saved && THEMES.includes(saved) ? saved : 'theme-dark';
  });
  
  // The dice a finished roll used, so the Roll button can tell when they change
  const [rolledSignature, setRolledSignature] = useState<string | null>(null);
  const latestDiceRef = useRef<DiceData[]>([]);
  useEffect(() => { latestDiceRef.current = diceList; showFaceImagesOf(diceList); }, [diceList]);
  const latestHistoryRef = useRef<RollHistoryItem[]>([]);
  useEffect(() => { latestHistoryRef.current = rollHistory; }, [rollHistory]);
  // Pictures no face names any more are let go from the device: when the app
  // starts, and whenever an Undo bar or a die's settings close with neither
  // left up, so nothing an Undo could still put back is lost (owner, 2026-11-10)
  const pictureCheckDue = useRef(false);
  // A backup just imported is what's saved now; the reload checks its pictures
  const importedBackupRef = useRef(false);
  useEffect(() => {
    if (importedBackupRef.current) return;
    if (undoOffer !== null || editingDiceId !== null) {
      pictureCheckDue.current = true;
      return;
    }
    releaseFaceImageHolds();
    // At start the saved autosave counts too; once a bar or the settings have
    // come and gone, the dice on screen are the current ones
    pruneFaceImages(latestDiceRef.current, pictureCheckDue.current);
    pictureCheckDue.current = false;
  }, [undoOffer, editingDiceId]);
  const [soundEnabled, setSoundEnabled] = useState(() => readItem(SAVED.sound) === 'true');
  const [diceScale, setDiceScale] = useState(() => sanitizeDiceScale(readItem(SAVED.diceScale)));

  useEffect(() => {
    saveItem(SAVED.diceScale, String(diceScale));
  }, [diceScale]);

  useEffect(() => {
    saveItem(SAVED.sound, String(soundEnabled));
  }, [soundEnabled]);

  const [shakeEnabled, setShakeEnabled] = useState(() => readItem(SAVED.shakeToRoll) === 'true');
  useEffect(() => {
    saveItem(SAVED.shakeToRoll, String(shakeEnabled));
  }, [shakeEnabled]);

  // Table view: each roll shows its total big for everyone at the table
  const [tableView, setTableView] = useState(() => readItem(SAVED.tableView) === 'true');
  useEffect(() => {
    saveItem(SAVED.tableView, String(tableView));
  }, [tableView]);
  // With table view on, the header switch picks Table or Dice, and the pick
  // stays through new rolls until it's switched back (owner, 2026-11-05)
  const [onDice, setOnDice] = useState(false);
  // The dice a roll was made with; adding, removing or loading dice hides the big view
  const [tableRolledIds, setTableRolledIds] = useState('');
  // The faces the last whole roll landed on, for Table view's math: a die
  // rolled alone or edited since doesn't change them (stories review 2026-12-28)
  const [tableLanding, setTableLanding] = useState(false);
  const [tableRoll, setTableRoll] = useState<{ id: string; tiles: TableTile[] } | null>(null);
  // Buzz when dice land: hidden and off until the private link turns it on (trial, 2026-10-28)
  const [buzzLinkOpened] = useState(() => isBuzzLink(window.location.hash));
  const [buzzShown] = useState(() => buzzLinkOpened || readItem(BUZZ_SHOWN_KEY) === 'true');
  const [buzzEnabled, setBuzzEnabled] = useState(() => buzzLinkOpened || readItem(BUZZ_KEY) === 'true');
  useEffect(() => {
    saveItem(BUZZ_KEY, String(buzzEnabled));
  }, [buzzEnabled]);
  useEffect(() => {
    if (buzzShown) saveItem(BUZZ_SHOWN_KEY, 'true');
  }, [buzzShown]);

  // Typed rolls kept as buttons under the Type a roll box, on this device and in backups
  const [savedRolls, setSavedRolls] = useState<SavedRoll[]>(loadSavedRolls);
  // Another open tab saved or removed one: follow it, as games and History do,
  // so this tab's next save doesn't write its older list over it (review 2026-12-24)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SAVED_ROLLS_KEY || (e.storageArea && e.storageArea !== localStorage)) return;
      setSavedRolls(loadSavedRolls());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  useEffect(() => {
    saveItem(SAVED_ROLLS_KEY, JSON.stringify(savedRolls));
  }, [savedRolls]);

  const [telemetryState, setTelemetryState] = useState(() => readItem(SAVED.telemetry) !== 'false');

  const soundTimersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = soundTimersRef.current;
    return () => {
      timers.forEach(timerId => clearTimeout(timerId));
    };
  }, []);

  // Modals state
  const [modalOpen, setModalOpen] = useState<'help' | 'history' | 'sets' | 'customize' | 'about' | 'install' | 'deleted' | null>(null);
  const { installed, install } = useInstallApp();

  // Install app: the browser's own install box, or the how-to where there is none
  const handleInstall = async () => {
    trackEvent('install_clicked');
    setMenuOpen(false);
    if (!(await install())) setModalOpen('install');
  };

  useEffect(() => {
    document.body.classList.remove('theme-dark', 'theme-light', 'theme-felt', 'theme-midnight');
    document.body.classList.add(theme);
    saveItem(SAVED.theme, theme);
  }, [theme]);

  useEffect(() => {
    document.body.classList.toggle('menu-open', menuOpen);
  }, [menuOpen]);
  // The Undo bar sat over the open menu's tiles: it steps aside while the
  // menu is open, its countdown paused, and comes back when it closes
  // (fresh eyes, 2026-11-05)
  useEffect(() => {
    if (menuOpen || addMenuOpen) pauseUndo(); else resumeUndo();
  }, [menuOpen, addMenuOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bright ring round the bottom-bar buttons for glare: a Customize switch, off until turned on
  const [brightRings, setBrightRings] = useState(() => readItem(SAVED.brightRings) === 'true');
  useEffect(() => {
    document.body.classList.toggle('bright-rings', brightRings);
    saveItem(SAVED.brightRings, String(brightRings));
  }, [brightRings]);

  // Sort dice after each roll: a Customize switch, off until turned on
  // (owner, 2026-11-06). It changes only where the dice sit: each time a roll
  // lands they take low-to-high places; what they rolled and their saved
  // order stay as they are.
  const [sortDice, setSortDice] = useState(() => readItem(SAVED.sortDice) === 'true');
  const [sitOrder, setSitOrder] = useState<string[] | null>(null);
  useEffect(() => {
    saveItem(SAVED.sortDice, String(sortDice));
  }, [sortDice]);
  const wasRolling = useRef(isRolling);
  useEffect(() => {
    if (wasRolling.current && !isRolling && sortDice) setSitOrder(lowToHigh(diceList));
    wasRolling.current = isRolling;
  }, [isRolling]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownDice = sortDice ? arrangeDice(diceList, sitOrder ?? lowToHigh(diceList)) : diceList;

  const rpgModeRef = useRef(rpgMode);
  // Expose RPG mode to CSS so mobile layout can reserve room for the taller FAB stack
  useEffect(() => {
    document.body.classList.toggle('rpg-mode', rpgMode);
    rpgModeRef.current = rpgMode;
  }, [rpgMode]);

  // Each tap in the die's button strip restarts the timer below, so it doesn't close mid-use
  const [stripTouch, setStripTouch] = useState(0);

  // The dice that opening a link, a landing page or the default replaced wait
  // in Recently deleted once, even when this runs twice (development's
  // StrictMode; second read 2026-12-22)
  const openedOverRow = useRef<string | null>(null);
  const keepOpenedOver = (dice: DiceData[]) => (openedOverRow.current ??= addDeleted({ kind: 'dice', dice }));

  // Where dice can still be had back from: built-in and saved games, and rolls in History
  const diceElsewhere = (): Partial<DiceData>[][] => [
    ...dicePresets.map(p => p.dice),
    ...Object.entries(savedConfigs).filter(([key]) => key !== 'systemAutosave').map(([, c]) => sanitizeDiceList(c.config)),
    ...rollHistory.map(r => diceFromHistory(r) ?? []),
  ];

  // Dice that a game, a History row, a typed roll, a restore or a backup replaces also wait
  // in Recently deleted, as Clear all's do (stories review 2026-12-23). Not
  // when they can be had back anyway: the two plain dice a first visit starts
  // with, a built-in or saved game's dice, dice a roll still in History can put
  // back out, or the plain dice a typed roll put out, which typing again
  // brings back (second read 2026-12-23).
  const keepReplaced = (before: DiceData[], after: DiceData[]): string | undefined => {
    if (before.length === 0) return undefined;
    const sig = diceSignature(before);
    if (sig === diceSignature(after) || sig === STARTER_SIGNATURE) return undefined;
    if (before.every(d => d.customFaces.length === 0 && d.color === TYPED_DIE_COLOR && d.name === `d${d.faces}`)) return undefined;
    if (diceElsewhere().some(dice => diceSignature(dice) === sig)) return undefined;
    return addDeleted({ kind: 'dice', dice: before });
  };
  // A die taken off with its own faces waits there too, unless the same die is
  // still out, in a game or in a roll History holds. A plain die is one tap on
  // +, so it leaves no row (stories review 2026-12-24). It waits without its
  // photos, which leave the phone once Undo ends (owner, 2026-11-10), so a die
  // with nothing but photos leaves no row either.
  // Its faces, all replaced at once by a new number of faces, wait the same way
  // (stories review 2026-12-25)
  const keepRemovedDie = (die: DiceData, faces = false): string | undefined => {
    if (die.customFaces.length === 0) return undefined;
    const sig = diceSignature([die]);
    const same = (d: Partial<DiceData>) => diceSignature([d]) === sig;
    if (diceList.some(d => d.id !== die.id && same(d)) || diceElsewhere().some(dice => dice.some(same))) return undefined;
    const [kept] = withoutFaceImages([die]);
    if (kept.customFaces.every(f => !parseFaceContent(f).content.trim())) return undefined;
    return addDeleted({ kind: 'die', die: kept, ...(faces ? { faces } : {}) });
  };

  // Load shared config from URL, default set, or autosave on mount & record session telemetry
  useEffect(() => {
    recordSessionStart();

    // A saved game that is out when the app opens says its name again, as a
    // built-in one does: its label went after a reload with the same dice
    // still out (fresh eyes, 2026-12-25)
    const nameOpened = (dice: DiceData[]) => {
      const signature = diceSignature(dice);
      const name = Object.keys(savedConfigs).find(n => n !== 'systemAutosave'
        && diceSignature(sanitizeDiceList(savedConfigs[n].config)) === signature);
      if (name && !currentSetName(dice, null)) setLoadedSet({ name, signature });
    };

    if (buzzLinkOpened) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      showToast(canBuzz()
        ? 'Buzz when dice land is on. Turn it off in Customize.'
        : "Buzz when dice land isn't available in this browser");
    }

    const hash = window.location.hash;
    if (hash.startsWith('#share=')) {
      // A share link is a hand-craftable URL, so treat the payload as untrusted
      // and always tell the recipient when it cannot be read — previously a
      // malformed link silently fell through to the default dice.
      const shared = readShareLink(hash).dice;

      // On to the home page's address, which keeps them after a reload; a
      // search page would put its own dice out again (stories review 2026-12-28)
      window.history.replaceState(null, '', (landing && shared.length > 0 ? '/' : window.location.pathname) + window.location.search);

      if (shared.length > 0) {
        // A link replaces the dice that were out; Undo brings them back
        const autosaved = getSystemAutosave();
        const mine = autosaved ? sanitizeDiceList(autosaved.config) : [];
        setDiceList(shared);
        if (mine.length > 0 && diceSignature(mine) !== diceSignature(shared)) {
          // The dice it replaced also wait in Recently deleted, like Clear all's (security review 2026-12-22)
          const row = keepOpenedOver(mine);
          offerUndo('Opened shared dice', () => { removeDeleted(row); bringBackDice(mine); }, { big: true, deletedIds: [row] });
        } else if (mine.length === 0) {
          // A first visit by link said nothing about whose dice these are
          // (fresh eyes, 2026-12-27)
          showToast('Opened shared dice');
        }
        return;
      }
      showToast("Couldn't open that share link. Your dice are unchanged.");
    }

    // A landing page opens with its game, ahead of the visitor's usual dice
    if (landing) {
      const autosaved = getSystemAutosave();
      const mine = autosaved ? sanitizeDiceList(autosaved.config) : [];
      // The page's own dice, out when the app last closed (a reload mid-game,
      // or a visit back to the page), keep the faces and holds they had, as
      // on the home page (stories review 2026-12-23)
      const same = mine.length > 0 && diceSignature(mine) === diceSignature(landing.dice);
      setDiceList(same ? mine : landing.dice);
      // Match the page either way, so a D&D visit doesn't leave RPG mode on for Catan
      const before = rpgMode;
      if (landing.rpg !== before) toggleRpgMode();
      // Like a share link, the page's dice replace yours; Undo brings them, and
      // RPG Mode as it was, back (app standards 1 and 2, review 2026-11-06)
      if (mine.length > 0 && diceSignature(mine) !== diceSignature(landing.dice)) {
        // Your dice also wait in Recently deleted, as a share link's do (review 2026-12-22)
        const row = keepOpenedOver(mine);
        offerUndo(`Opened ${landing.name ?? 'these dice'}`, () => {
          removeDeleted(row);
          bringBackDice(mine);
          // Back to the mode from before the page, even if it was changed since
          if (rpgModeRef.current !== before) toggleRpgMode();
        }, { big: true, deletedIds: [row] });
      }
      return;
    }

    const defaultSet = readItem(SAVED.defaultSet);
    if (defaultSet) {
      try {
        const parsed = sanitizeDiceList(JSON.parse(defaultSet));
        if (parsed.length > 0) {
          // The default opens over the dice you had out last time, so say so
          // and let Undo bring those back
          const autosaved = getSystemAutosave();
          const last = autosaved ? sanitizeDiceList(autosaved.config) : [];
          // The default dice themselves, out when the app last closed, keep their
          // faces and holds: a reload mid-game reset them (inversion review 2026-12-28)
          const same = last.length > 0 && diceSignature(last) === diceSignature(parsed);
          setDiceList(same ? last : parsed);
          nameOpened(parsed);
          if (last.length > 0 && !same) {
            // The dice from last time also wait in Recently deleted: an edit
            // was gone for good once the bar went (review 2026-12-22)
            const row = keepOpenedOver(last);
            offerUndo('Opened your default dice', () => { removeDeleted(row); bringBackDice(last); }, { big: true, deletedIds: [row] });
          }
          return;
        }
      } catch (e) {
        console.error(e);
      }
    }

    const autosave = getSystemAutosave();
    if (autosave) {
      const restored = sanitizeDiceList(autosave.config);
      if (restored.length > 0) {
        setDiceList(restored);
        nameOpened(restored);
        return;
      }
    }

    // Default to 2 basic dice if the app has never been used
    const starting: DiceData[] = [
      {
        id: firstDieId ?? generateId(),
        numberValue: 1,
        faces: 6,
        currentFaceIndex: 0,
        name: '',
        customFaces: [],
        color: '#E9EAEC',
        held: false
      },
      {
        id: generateId(),
        numberValue: 1,
        faces: 6,
        currentFaceIndex: 0,
        name: '',
        customFaces: [],
        color: '#E9EAEC',
        held: false
      }
    ];
    setDiceList(starting);
    // Its buttons are open (firstDieId above): save the mark so they never
    // open by themselves again
    if (firstDieId) markDieButtonsShown();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A share link opened in the tab Dice Roller is already in changes only the
  // part after #, so the page doesn't reload and the mount effect above never
  // sees it (review 2026-11-08: a pasted link did nothing until a refresh).
  // Read it here the same way, with Undo for the dice that were out.
  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash;
      if (!hash.startsWith('#share=')) return;
      const { dice: shared, name } = readShareLink(hash);
      window.history.replaceState(null, '', (landing && shared.length > 0 ? '/' : window.location.pathname) + window.location.search);
      if (shared.length === 0) {
        showToast("Couldn't open that share link. Your dice are unchanged.");
        return;
      }
      const mine = latestDiceRef.current;
      setModalOpen(null);
      setMenuOpen(false);
      setDiceList(shared);
      setLoadedSet(name ? { name, signature: diceSignature(shared) } : null);
      if (mine.length > 0 && diceSignature(mine) !== diceSignature(shared)) {
        const row = addDeleted({ kind: 'dice', dice: mine });
        offerUndo('Opened shared dice', () => { removeDeleted(row); bringBackDice(mine); }, { big: true, deletedIds: [row] });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [offerUndo, bringBackDice, setDiceList, showToast, landing]);

  // Save autosave when the page is hidden or unloading. `pagehide` and
  // `visibilitychange` fire reliably on mobile where `beforeunload` often doesn't.
  useEffect(() => {
    const handleUnload = () => {
      saveConfig('systemAutosave', diceList);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') handleUnload();
    };
    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [diceList, saveConfig]);

  // A photo on dice or faces just taken away stays while an Undo can bring it
  // back. The saved dice named it until the page closed; now they are saved
  // again at once, and a picture added meanwhile let it go (second read, 2026-12-25)
  const diceBefore = useRef(diceList);
  useEffect(() => {
    const before = diceBefore.current;
    diceBefore.current = diceList;
    if (before === diceList || (undoOffer === null && editingDiceId === null)) return;
    const pictures = (dice: DiceData[]) => dice.flatMap(d => d.customFaces.map(f => parseFaceContent(f).image)).filter((id): id is string => !!id);
    const now = new Set(pictures(diceList));
    // Let go by releaseFaceImageHolds once the bar is gone, however long it was up
    pictures(before).filter(id => !now.has(id)).forEach(id => holdFaceImageForUndo(id, Infinity));
  }, [diceList, undoOffer, editingDiceId]);

  // And a moment after each change: a phone that dies or a tab that crashes
  // sends no such event, so a die just built was gone (stories review 2026-12-25)
  const openedWith = useRef(diceList);
  useEffect(() => {
    if (diceList === openedWith.current || isRolling) return;
    const timer = window.setTimeout(() => autosaveDice(diceList), 400);
    return () => window.clearTimeout(timer);
  }, [diceList, isRolling, autosaveDice]);

  // Derived state
  const heldCount = diceList.filter(d => d.held).length;
  // A row of chips sits above Roll: RPG Mode's, or Release when dice are held
  const chipRow = rpgMode || heldCount > 0;
  // Word-only dice (Yes/No, a compass) have no total, so the button keeps
  // saying Roll rather than showing a 0 nobody rolled
  const anyDieScores = diceList.some(d => d.customFaces.length === 0 || d.customFaces.some(faceScores));
  const totalVisible = hasRolledThisSession && rollHistory.length > 0 && anyDieScores;
  // A die rolled on its own never replaces the big total
  const lastMainRoll = rollHistory.find(r => !r.single);
  if (tableLanding) {
    setTableLanding(false);
    if (lastMainRoll) setTableRoll({ id: lastMainRoll.id, tiles: tableTiles(diceList) });
  }
  const lastTotal = totalVisible && lastMainRoll ? lastMainRoll.total : 0;
  const lastModifier = totalVisible && lastMainRoll ? lastMainRoll.modifier ?? 0 : 0;
  // The old total fades once a die is added, removed or edited after the roll;
  // holding dice or changing the modifier leaves it bright
  const diceNow = rollSignature(diceList);
  const totalStale = totalVisible && rolledSignature !== null && rolledSignature !== diceNow;
  const setName = currentSetName(diceList, loadedSet);
  // Each roll records the game it was made in, for History and Frequency by game
  useEffect(() => { gameNameRef.current = setName; }, [setName, gameNameRef]);
  // Catan's Robber note (owner, 2026-11-10: "With the game, shown above
  // Roll"): a 7 in a game that carries a 7 note says what to do, until the
  // next roll. It follows the name on the top line, so changing the dice or
  // loading another game stops it; a die rolled on its own is a new roll too
  const lastMainSeven = lastMainRoll && lastMainRoll.total - (lastMainRoll.modifier ?? 0) === 7
    ? sevenNoteFor(lastMainRoll.game) : null;
  const sevenNote = lastMainSeven && totalVisible && !totalStale && !isRolling
    && rollHistory[0] === lastMainRoll && lastMainRoll?.game === setName ? lastMainSeven : null;
  const tableReady = tableView && totalVisible && !isRolling && !!lastMainRoll && tableRoll?.id === lastMainRoll.id
    && diceList.length > 0 && diceList.map(d => d.id).join() === tableRolledIds;
  // A roll from the table stays on the table, the numbers dimmed until the
  // dice land, instead of flashing back to the dice (owner, 2026-11-05)
  const tableRolling = tableView && isRolling && rollingId === null && !!lastMainRoll
    && !onDice && diceList.length > 0
    && diceList.map(d => d.id).join() === tableRolledIds;
  const showTable = (tableReady && !onDice) || tableRolling;
  const toggleTableView = () => {
    const next = !tableView;
    setTableView(next);
    // Turning table view on switches to the table
    if (next) setOnDice(false);
    trackEvent('table_view_toggled', { enabled: next });
  };
  const heldNow = new Set(diceList.filter(d => d.held).map(d => d.id));
  // Which die gets dropped waits for the landing, as it does on the dice
  const tiles = tableRolling ? tableTiles(diceList).map(t => ({ ...t, dropped: false }))
    : showTable && tableRoll ? tableRoll.tiles.map(t => ({ ...t, held: heldNow.has(t.id) })) : [];

  // Dice Size & Grid layout calculations
  const { optimalSize, optimalColumns, dynamicGap } = scaleGridDimensions(
    calculateGridDimensions(diceList.length, containerSize.width, containerSize.height),
    diceList.length,
    containerSize.width,
    containerSize.height,
    diceScale
  );

  // Below this size the buttons round a tapped die get too small, so they move to one strip (owner, 2026-10-28)
  const compactDieActions = diceList.length > 0 && containerSize.width > 0 && optimalSize < COMPACT_DIE_SIZE;
  // The first visit's buttons open round the die only. Where small dice put
  // them in the sheet over Roll, they wait for a tap instead, so the very
  // first tap on Roll rolls rather than landing on the sheet (2026-11-11)
  const [firstOpenWaiting, setFirstOpenWaiting] = useState(firstDieId !== null);
  const shownRevealedId = firstOpenWaiting && compactDieActions && revealedDiceId === firstDieId ? null : revealedDiceId;
  const revealedDie = compactDieActions ? diceList.find(d => d.id === shownRevealedId) : undefined;

  // Auto-deselect active die on mobile after 5 seconds. With many small dice
  // the buttons come up in a sheet that stays until you tap away (owner,
  // 2026-11-10), so it has no timer.
  useEffect(() => {
    if (!revealedDiceId) return;

    const timer = compactDieActions ? undefined : setTimeout(() => {
      setRevealedDiceId(null);
    }, 5000);

    const handleOutsideClick = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-dice-id], [data-die-actions]')) {
        return;
      }
      setRevealedDiceId(null);
    };

    // Escape, or the keyboard moving on past the die and its buttons, closes
    // them too, since a keyboard never taps away (second read, 2026-11-10)
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setRevealedDiceId(null); };
    const handleFocus = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-dice-id], [data-die-actions]')) return;
      setRevealedDiceId(null);
    };

    document.addEventListener('pointerdown', handleOutsideClick);
    document.addEventListener('keydown', handleKey);
    document.addEventListener('focusin', handleFocus);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', handleOutsideClick);
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('focusin', handleFocus);
    };
  }, [revealedDiceId, stripTouch, compactDieActions]);


  const diceStyles = {
    '--dice-size': `${optimalSize}px`,
    '--dice-columns': optimalColumns,
    '--dice-gap': `${dynamicGap}px`
  } as React.CSSProperties;

  const userSaveNames = Object.keys(savedConfigs).filter(n => n !== 'systemAutosave');

  // Save fills in a name, selected so typing replaces it (owner, 2026-11-07).
  // A name the user typed stays until it is saved or cleared, so tapping away
  // loses nothing; an untouched suggestion follows the dice.
  const lastSuggestion = useRef('');
  const handleSave = () => {
    if (!saveName.trim() || saveName === lastSuggestion.current) {
      const suggestion = suggestSaveName(diceList, loadedSet, userSaveNames);
      lastSuggestion.current = suggestion;
      setSaveName(suggestion);
    }
    setSavePromptOpen(true);
    setMenuOpen(false);
  };

  const executeSave = (mode: 'new' | 'keepBoth' | 'replace') => {
    const typed = saveName.trim();
    if (!typed) return;
    // A taken name is never overwritten without "Replace it"
    const name = mode === 'keepBoth' || (mode === 'new' && userSaveNames.includes(typed))
      ? nextFreeSaveName(typed, userSaveNames)
      : typed;
    const old = mode === 'replace' ? savedConfigs[name] : undefined;
    const place = Object.keys(savedConfigs).indexOf(name);
    const loadedBefore = loadedSet;
    // Storage refused it: the storage-full message is up, so no "Saved"
    // (code review 2026-11-28)
    if (!saveConfig(name, diceList)) {
      setSavePromptOpen(false);
      return;
    }
    // The top line now names the save, not the game it was made from (review 2026-11-06)
    setLoadedSet({ name, signature: diceSignature(diceList) });
    // The save's name is the user's own text, so only the dice count goes to analytics
    trackEvent('preset_saved', { diceCount: diceList.length });
    const oldDice = old ? sanitizeDiceList(old.config) : [];
    if (oldDice.length > 0 && diceSignature(oldDice) !== diceSignature(diceList)) {
      // The game it replaced gets Undo, then waits in Recently deleted, as a
      // deleted one does: it was gone for good (stories review 2026-12-24)
      const row = addDeleted({ kind: 'game', name, config: oldDice, place });
      offerUndo(`Replaced ${name}`, () => {
        if (!saveConfig(name, oldDice)) return null;
        removeDeleted(row);
        setLoadedSet(loadedBefore);
        lightUp([name]);
      }, { back: `Old ${name} is back`, deletedIds: [row] });
    } else showToast(name === typed ? (mode === 'replace' ? `Replaced ${name}` : 'Saved') : `Saved as ${name}`);
    setSaveName('');
    setSavePromptOpen(false);
  };

  const handleLoadSet = (config: Partial<DiceData>[], setName?: string) => {
    const loaded = sanitizeDiceList(config);
    const before = diceList;
    const nameBefore = loadedSet;
    // A game starts with a plain roll: Advantage and +5 left over from D&D took
    // one of Catan's dice off its total (review 2026-12-28)
    const leftOver = rpgMode && (modifier !== 0 || rollAdvantage !== 'normal') ? { modifier, advantage: rollAdvantage } : null;
    if (leftOver) {
      setModifier(0);
      setRollAdvantage('normal');
    }
    setDiceList(loaded);
    setLoadedSet(setName ? { name: setName, signature: diceSignature(loaded) } : null);
    if (setName) {
      // Only built-in preset names go to analytics; a save's name is the user's own text
      if (dicePresets.some(p => p.name === setName)) {
        trackEvent('preset_loaded', { presetName: setName });
      }
    }
    // Say which set just loaded; Undo puts back the dice and roll type that were out
    const changed = before.length > 0 && diceSignature(before) !== diceSignature(loaded);
    const row = changed ? keepReplaced(before, loaded) : undefined;
    if (changed || leftOver) offerUndo(setName ? `Loaded ${setName}` : 'Loaded dice', () => {
      if (row) removeDeleted(row);
      bringBackDice(before);
      setLoadedSet(nameBefore);
      if (leftOver) {
        setModifier(leftOver.modifier);
        setRollAdvantage(leftOver.advantage);
      }
    }, { big: true, deletedIds: row ? [row] : [] });
    else if (setName) showToast(`Loaded ${setName}`);
    setModalOpen(null);
    setMenuOpen(false);
  };

  // A History row tapped (owner, 2026-11-07): its dice come back out unrolled,
  // as loading a game does, with Undo; a typed roll goes back in the roll box
  const [rollPrefill, setRollPrefill] = useState<{ text: string; n: number } | undefined>();
  // The roll box goes with RPG Mode; turning it on again later starts empty
  if (!rpgMode && rollPrefill) setRollPrefill(undefined);
  const handleReuseRoll = (roll: RollHistoryItem) => {
    setModalOpen(null);
    if (roll.typed) {
      if (!rpgMode) toggleRpgMode();
      setRollPrefill(p => ({ text: roll.typed!, n: (p?.n ?? 0) + 1 }));
      showToast(`${roll.typed} is in the roll box`);
      return;
    }
    const config = diceFromHistory(roll);
    if (!config) return;
    const loaded = sanitizeDiceList(config);
    const before = diceList;
    const nameBefore = loadedSet;
    setDiceList(loaded);
    setLoadedSet(roll.game ? { name: roll.game, signature: diceSignature(loaded) } : null);
    // As loading a game: Undo only when different dice were out
    if (before.length > 0 && diceSignature(before) !== diceSignature(loaded)) {
      const row = keepReplaced(before, loaded);
      offerUndo('Loaded dice from History', () => { if (row) removeDeleted(row); bringBackDice(before); setLoadedSet(nameBefore); }, { big: true, deletedIds: row ? [row] : [] });
    }
    else showToast('Loaded dice from History');
  };

  // A window picked from the menu closes the menu, as Save and Share do, so closing it lands on the dice
  const openFromMenu = (which: 'help' | 'history' | 'sets' | 'customize') => {
    setMenuOpen(false);
    setModalOpen(which);
  };

  // Set Default can be undone for seven seconds: Undo puts back the startup dice it replaced (or none)
  const handleSetDefault = () => {
    const previous = readItem(SAVED.defaultSet);
    setMenuOpen(false);
    // A refused save shows the storage-full message instead of offering Undo
    // Held dice would open held every time and sit out the first roll
    if (!saveItem(SAVED.defaultSet, JSON.stringify(released(diceList)))) return;
    const row = keepReplaced(readDefaultDice(previous), diceList);
    // A search page always opens its own dice
    offerUndo(landing ? 'Default set for the home page' : 'Default dice set', () => {
      if (row) removeDeleted(row);
      if (previous === null) { try { localStorage.removeItem(SAVED.defaultSet); } catch { /* storage blocked */ } }
      else saveItem(SAVED.defaultSet, previous);
    }, { back: previous === null ? 'No default dice' : 'Old default dice are back', deletedIds: row ? [row] : [] });
  };

  // Clear all needs no confirm: Undo brings every die back, then Recently deleted keeps them
  const handleDeleteAll = () => {
    setMenuOpen(false);
    if (diceList.length === 0) return;
    const removed = diceList;
    clearAllDice();
    try {
      const stored = readItem(SAVED.games);
      if (stored) {
        const parsed = JSON.parse(stored);
        delete parsed['systemAutosave'];
        saveItem(SAVED.games, JSON.stringify(parsed));
      }
    } catch (e) {
      console.error(e);
    }
    const row = addDeleted({ kind: 'dice', dice: removed });
    offerUndo(`Cleared ${removed.length} ${removed.length === 1 ? 'die' : 'dice'}`, () => { removeDeleted(row); bringBackDice(removed); }, { big: removed.length > 1, deletedIds: [row] });
  };

  const handleRemoveDie = (id: string) => {
    const index = diceList.findIndex(d => d.id === id);
    if (index < 0) return;
    const die = diceList[index];
    removeDice(id);
    // Its buttons go with it, and don't come back if it is undone
    if (revealedDiceId === id) setRevealedDiceId(null);
    const row = keepRemovedDie(die);
    // A second die removed while the bar is up joins the same Undo
    offerUndo(`Removed ${dieLabel(die)}`, () => { if (row) removeDeleted(row); insertDiceAt(die, index); lightUp([die.id]); }, {
      deletedIds: row ? [row] : [],
      kind: 'die', many: n => ({ message: `Removed ${n} dice`, back: `${n} dice are back` }),
    });
  };

  const handleDeleteSave = (name: string) => {
    const saved = savedConfigs[name];
    const at = Object.keys(savedConfigs).indexOf(name);
    // Storage refused it: the game is still there, so no "Deleted"
    if (!deleteConfig(name)) return;
    // Undo puts it back in its place; deleting another while the bar is up
    // (a double tap slides the next game's bin under the finger) joins the same Undo
    if (!saved) return;
    const row = addDeleted({ kind: 'game', name, config: saved.config, place: at });
    offerUndo(`Deleted ${name}`, () => {
      // Storage refused it: the row stays, so the game isn't lost, and the
      // storage message says why
      const back = restoreConfig(saved, at);
      if (back === null) return null;
      removeDeleted(row);
      lightUp([back]);
      // A new game took the name since, so this one came back under the next
      if (back !== name) return `Back as ${back}`;
    }, {
      deletedIds: [row],
      kind: 'game', many: n => ({ message: `Deleted ${n} games`, back: `${n} games are back` }),
    });
  };

  /** Restore in Recently deleted: puts the row's things back where they were */
  const handleRestoreDeleted = (item: DeletedItem) => {
    // The newest action has the bar, so its message isn't hidden behind an older Undo
    dismissUndo();
    if (item.kind === 'game') {
      const back = restoreConfig({ name: item.name, config: item.config }, item.place);
      // Storage refused it: the storage message is up and the row stays
      if (back === null) return;
      removeDeleted(item.id);
      lightUp([back]);
      showToast(back === item.name ? `${back} is back` : `Back as ${back}`);
    } else if (item.kind === 'rolls') {
      const { rolls, left } = mergeRolls(rollHistory, item.rolls);
      const count = rolls.length - rollHistory.length;
      restoreHistory(rolls);
      // What History has no room for stays here, so nothing is lost
      keepLeftRolls(item.id, left);
      const back = `${rollsLabel(count, item.game)} ${count === 1 ? 'is' : 'are'} back`;
      showToast(left.length === 0 ? back
        : count === 0 ? 'Not restored. History is full. Clear it first.'
        : `${back}. History is full: ${left.length} still here.`);
    } else if (item.kind === 'savedRoll') {
      if (savedRolls.length >= MAX_SAVED_ROLLS) {
        showToast(`Not restored. Remove a saved roll first (${MAX_SAVED_ROLLS} max).`);
        return;
      }
      // A roll saved under its name since keeps it, and this one takes the next free name
      const back = nextFreeRollName(item.name, savedRolls.map(r => r.name));
      setSavedRolls(list => insertSavedRoll(list, { name: back, text: item.text }, item.place));
      removeDeleted(item.id);
      showToast(`${back === item.name ? `${back} is back` : `Back as ${back}`}${rpgMode ? '' : ', in RPG mode'}`);
    } else if (item.kind === 'die') {
      // One die joins the ones out now, as its Undo would have put it back
      if (diceList.length >= MAX_DICE_LIMIT) {
        showToast(`Not restored. Remove a die first (${MAX_DICE_LIMIT} max).`);
        return;
      }
      const die = { ...item.die, id: generateId(), held: false };
      insertDiceAt(die, diceList.length);
      lightUp([die.id]);
      removeDeleted(item.id);
      setModalOpen(null);
      showToast(`${deletedName(item)} is back`);
    } else {
      // The dice go back out in place of the ones there now, with Undo, as loading a game does
      const before = diceList;
      const { dice } = item;
      bringBackDice(dice);
      removeDeleted(item.id);
      setModalOpen(null);
      // The ones they replace wait there in turn (stories review 2026-12-24)
      const row = keepReplaced(before, dice);
      if (before.length > 0) offerUndo(`Restored ${deletedName(item)}`, () => { if (row) removeDeleted(row); bringBackDice(before); returnDeleted(item); }, { back: 'Your dice are back', deletedIds: row ? [row] : [] });
      else showToast(`${dice.length} ${dice.length === 1 ? 'die is' : 'dice are'} back`);
    }
  };

  // The faces count, a template or a face's X can drop custom faces; Undo puts them back
  const handleUpdateDie = (id: string, updates: Partial<DiceData>) => {
    const die = diceList.find(d => d.id === id);
    // Faces changed again: the Undo for the last list or move would wipe this
    // change, so it goes
    if (updates.customFaces && undoOffer?.kind === facesKind(id)) dismissUndo();
    if (die && updates.customFaces) {
      // Same number of faces: a face was edited in place (its words or icon), not lost
      const sameCount = updates.customFaces.length === die.customFaces.length;
      // Counted, not only looked up: removing one of two "Pizza" faces is a
      // remove too, and it had no Undo (fresh eyes, 2026-12-25)
      const left = updates.customFaces.map(f => parseFaceContent(f).content);
      const lost = sameCount ? [] : die.customFaces.filter(f => {
        const at = left.indexOf(parseFaceContent(f).content);
        if (at === -1) return true;
        left.splice(at, 1);
        return false;
      });
      // A picture taken off a face is a remove too (standard 2): the photo stays
      // on this device until another picture is added, so Undo can put it back
      const picturesAfter = new Set(updates.customFaces.map(f => parseFaceContent(f).image).filter(Boolean));
      const lostPicture = sameCount ? die.customFaces.find(f => { const img = parseFaceContent(f).image; return img && !picturesAfter.has(img); }) : undefined;
      if (lostPicture !== undefined) {
        // Short, so it fits the bar on a phone; the face is in view just above
        const before = { customFaces: die.customFaces };
        const img = parseFaceContent(lostPicture).image;
        if (img) holdFaceImageForUndo(img);
        offerUndo('Removed picture', () => updateDice(id, before), { back: 'Picture is back' });
      } else if (lost.length > 0) {
        const before = { faces: die.faces, customFaces: die.customFaces, currentFaceIndex: die.currentFaceIndex, numberValue: die.numberValue };
        const row = lost.length > 1 || updates.faces !== undefined ? keepRemovedDie(die, true) : undefined;
        offerUndo(
          lost.length === 1 ? `Removed face ${parseFaceContent(lost[0]).content}` : `Replaced ${lost.length} faces`,
          () => { if (row) removeDeleted(row); updateDice(id, before); },
          { deletedIds: row ? [row] : [] },
        );
      }
    }
    updateDice(id, updates);
  };

  // A list of faces added, or faces moved: the same bar as every other Undo
  const handleFacesNote = (id: string, text: string, revert?: (die: DiceData) => Partial<DiceData>) => {
    if (!revert) { showToast(text); return; }
    offerUndo(text, () => {
      const die = latestDiceRef.current.find(d => d.id === id);
      if (!die) return;
      const next = revert(die);
      // A roll since may show a face that goes now: the die shows its first instead
      const count = next.customFaces?.length ?? 0;
      const shown = (i: number | undefined) => (i !== undefined && i >= count ? 0 : i);
      // Back to plain numbers: a face worth 0 or 50 isn't one of them
      const plain = (v: number) => (count > 0 ? v : Math.min(Math.max(v, 1), die.faces));
      updateDice(id, {
        ...next,
        currentFaceIndex: shown(next.currentFaceIndex ?? die.currentFaceIndex),
        targetFaceIndex: shown(next.targetFaceIndex ?? die.targetFaceIndex),
        numberValue: plain(die.numberValue),
        ...(die.targetValue !== undefined ? { targetValue: plain(die.targetValue) } : {}),
      });
    }, { kind: facesKind(id), back: 'Face change undone' });
  };

  /** Undo of a clear. Rolls made or restored since stay; cleared ones History
      has no room for wait on in Recently deleted */
  const undoClear = (row: string, before: RollHistoryItem[], after: RollHistoryItem[]) => {
    const now = latestHistoryRef.current;
    const untouched = now === after || now.length === 0;
    const { rolls, left } = untouched ? { rolls: before, left: [] } : mergeRolls(now, before);
    restoreHistory(rolls);
    keepLeftRolls(row, left);
  };

  const handleClearHistory = () => {
    const before = rollHistory;
    if (before.length === 0) return;
    clearHistory();
    const row = addDeleted({ kind: 'rolls', rolls: before });
    offerUndo(`Cleared ${rollsLabel(before.length)}`, () => {
      undoClear(row, before, []);
    }, { big: before.length > 1, deletedIds: [row] });
  };

  // Clears one game's rolls and keeps the rest (owner, 2026-11-05)
  const handleClearGame = (key: string, label: string) => {
    const before = rollHistory;
    const kept = before.filter(item => gameKeyOf(item) !== key);
    const removed = before.length - kept.length;
    if (removed === 0) return;
    restoreHistory(kept);
    const row = addDeleted({ kind: 'rolls', rolls: before.filter(item => gameKeyOf(item) === key), game: label });
    // A name in two parts ("Risk + Yatzee", "d20 + d8") doesn't fit beside Undo;
    // the button just tapped said it
    offerUndo(`Cleared ${rollsLabel(removed, label.includes(' + ') ? undefined : label)}`, () => {
      undoClear(row, before, kept);
    }, { big: removed > 1, deletedIds: [row] });
  };

  const handleShare = () => {
    // Pictures stay on this device; the link carries each picture face's text
    // Released, so nobody's first roll leaves dice out (stories review 2026-12-28)
    const json = JSON.stringify(withoutFaceImages(released(diceList)));
    const compressed = LZString.compressToEncodedURIComponent(json);
    // A named set travels with the link, so the person opening it sees the game's name
    const nameParam = setName ? `&name=${encodeURIComponent(setName)}` : '';
    // From a search page the link opens the home page: a reload there puts the
    // page's own dice out over the shared ones (stories review 2026-12-28)
    const url = `${window.location.origin}${landing ? '/' : window.location.pathname}#share=${compressed}${nameParam}`;
    
    trackEvent('share_link_copied', { diceCount: diceList.length });
    setMenuOpen(false);

    const copyLink = () => {
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(url).then(() => {
          showToast('Link copied');
        }).catch(err => {
          console.error("Failed to copy link: ", err);
          setShareFallbackUrl(url);
        });
      } else {
        setShareFallbackUrl(url);
      }
    };

    // The phone's own share sheet (Messages, WhatsApp...) when the browser has one
    const shareData = { title: setName || 'Custom Dice Roller', url };
    if (typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare(shareData))) {
      navigator.share(shareData).catch(err => {
        // Closing the sheet is a choice, not a failure
        if (err && (err as Error).name === 'AbortError') return;
        copyLink();
      });
      return;
    }
    copyLink();
  };

  const handleExportData = () => {
    try {
      const data = buildBackup(diceList);
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `diceroller_backup.json`;
      link.click();
      // Revoking in the same tick can cancel the download in Safari and Firefox
      setTimeout(() => URL.revokeObjectURL(url), 0);
      trackEvent('backup_exported');
      showToast('Backup exported');
    } catch (e) {
      console.error(e);
      showToast('Backup not exported. Try again.');
    }
  };

  // Erase everything (owner, 2026-11-10): asked first in History's Stats tab. From
  // here this page saves nothing more, not even the autosave as it unloads,
  // and an open Undo bar goes, so nothing comes back before the reload. No
  // Undo: the panel says it can't be undone
  const handleEraseEverything = () => {
    freezeSaves();
    importedBackupRef.current = true;
    dismissUndo();
    eraseEverything();
    reloadAfterErase();
  };

  // Erase all in another tab empties storage there (a storage event with no
  // key): this tab stops saving and reopens too, so its autosave as it goes
  // can't write games back (second read, 2026-11-11)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null || (e.storageArea && e.storageArea !== localStorage)) return;
      freezeSaves();
      importedBackupRef.current = true;
      setGoogleDisabled(true);
      reloadAfterErase();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Cleared, so choosing the same file again is heard
    e.target.value = '';
    if (!file) return;
    // Backups are a few hundred kilobytes; a huge file isn't one, and reading it could stall the page
    if (file.size > MAX_BACKUP_BYTES) {
      showToast('Not a Dice Roller backup. Choose another file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const onScreen = latestDiceRef.current;
        const oldDefault = readDefaultDice();
        const result = restoreBackup(JSON.parse(event.target?.result as string), onScreen);
        if (result === 'invalid') {
          showToast('Not a Dice Roller backup. Choose another file.');
          return;
        }
        // Storage full: the storage message is already up, so no reload
        if (result === 'full') return;
        // From here the backup is what's saved; this page must not save over it
        freezeSaves();
        importedBackupRef.current = true;
        // An Undo still up would write over the backup, or be lost in the reload
        // while its Recently deleted row goes (second read 2026-12-24)
        dismissUndo();
        // The dice out now and the default dice the backup replaced wait in
        // Recently deleted, as its games and rolls do (stories review 2026-12-24)
        if (diceSignature(oldDefault) !== diceSignature(onScreen)) keepReplaced(oldDefault, readDefaultDice());
        keepReplaced(onScreen, sanitizeDiceList(getSystemAutosave()?.config));
        if (result === 'pictures') {
          showToast("Backup imported. Some pictures didn't fit. Reloading…");
          setTimeout(() => window.location.reload(), 1500);
          return;
        }
        trackEvent('backup_imported');
        showToast('Backup imported. Reloading…');
        setTimeout(() => {
          window.location.reload();
        }, 1000);
      } catch (err) {
        console.error(err);
        showToast("Couldn't read that backup. Choose another file.");
      }
    };
    reader.readAsText(file);
  };

  // The roll box's text, and the dice it was typed over (see handleRoll)
  const typedTextRef = useRef('');
  const typedOverDiceRef = useRef<DiceData[] | null>(null);
  // A typed roll swaps in its own dice, modifier and advantage and rolls them;
  // Undo puts back the dice and settings that were out before
  const handleTypedRoll = (roll: TypedRoll) => {
    // A typed roll runs once per edit of the box: after Undo the big Roll
    // button rolls the dice that came back
    typedOverDiceRef.current = null;
    const before = { dice: diceList, modifier, advantage: rollAdvantage };
    const dice = roll.groups.flatMap(g => Array.from({ length: g.count }, () => ({
      id: generateId(),
      numberValue: 1,
      faces: g.faces,
      currentFaceIndex: 0,
      name: `d${g.faces}`,
      customFaces: [],
      color: TYPED_DIE_COLOR,
      held: false
    })));
    setModifier(roll.modifier);
    setRollAdvantage(roll.advantage);
    // A typed roll puts out new dice, so Table view shows big for these
    setTableRolledIds(dice.map(d => d.id).join());
    rollDice(({ total, diceCount, natural20Ids }) => {
      setHasRolledThisSession(true);
      setTableLanding(true);
      setRolledSignature(rollSignature(latestDiceRef.current));
      void celebrateNatural20(natural20Ids);
      trackEvent('roll_dice', { diceCount, rpgMode, rollAdvantage: roll.advantage, typed: true }, { sum: total });
    }, undefined, { text: roll.text, dice, modifier: roll.modifier, advantage: roll.advantage });
    rollFeedback();
    if (before.dice.length > 0) {
      const row = keepReplaced(before.dice, dice);
      offerUndo(`Rolled ${roll.text}`, () => {
        if (row) removeDeleted(row);
        bringBackDice(before.dice);
        setModifier(before.modifier);
        setRollAdvantage(before.advantage);
      }, { deletedIds: row ? [row] : [] });
    }
  };

  // The roll box's +: puts the typed dice, modifier and advantage out without
  // rolling, so the big Roll button rolls them (owner, 2026-11-10). Undo puts
  // back the dice and settings that were out before.
  const handlePutOutTyped = (roll: TypedRoll) => {
    typedOverDiceRef.current = null;
    const before = { dice: diceList, modifier, advantage: rollAdvantage };
    const dice = roll.groups.flatMap(g => Array.from({ length: g.count }, () => ({
      id: generateId(),
      numberValue: 1,
      faces: g.faces,
      currentFaceIndex: 0,
      name: `d${g.faces}`,
      customFaces: [],
      color: TYPED_DIE_COLOR,
      held: false
    })));
    restoreDice(dice);
    setModifier(roll.modifier);
    setRollAdvantage(roll.advantage);
    trackEvent('dice_added', { typed: true, diceCount: dice.length });
    if (before.dice.length > 0) {
      const row = keepReplaced(before.dice, dice);
      offerUndo(`Loaded ${roll.text}`, () => {
        if (row) removeDeleted(row);
        bringBackDice(before.dice);
        setModifier(before.modifier);
        setRollAdvantage(before.advantage);
      }, { deletedIds: row ? [row] : [] });
    }
  };

  // Undo puts a saved roll back in its place. The list can have filled up, or
  // the name been used again, while the bar was up: a 21st roll was lost on the
  // next visit, and a taken name lost this one (weekend review 2026-12-26)
  const latestSavedRollsRef = useRef(savedRolls);
  useEffect(() => { latestSavedRollsRef.current = savedRolls; }, [savedRolls]);
  const putBackSavedRoll = (roll: SavedRoll, place: number, row: string): string | null | void => {
    const now = latestSavedRollsRef.current;
    // Another tab brought it back already
    if (now.some(r => r.name === roll.name && r.text === roll.text)) { removeDeleted(row); return; }
    if (now.length >= MAX_SAVED_ROLLS) {
      // With storage full the row may not have been kept, so it isn't promised
      const waits = readDeleted().some(item => item.id === row);
      showToast(waits ? `Not restored (${MAX_SAVED_ROLLS} max). ${roll.name} is in Recently deleted.` : `Not restored. Remove a saved roll first (${MAX_SAVED_ROLLS} max).`);
      return null;
    }
    const name = nextFreeRollName(roll.name, now.map(r => r.name));
    setSavedRolls(list => insertSavedRoll(list, { name, text: roll.text }, place));
    removeDeleted(row);
    if (name !== roll.name) return `Back as ${name}`;
  };

  const handleSaveRoll = (roll: SavedRoll) => {
    // A full list never drops an older roll to make room
    if (savedRolls.length >= MAX_SAVED_ROLLS && !savedRolls.some(r => r.name === roll.name)) {
      showToast(`Not saved. Remove a saved roll first (${MAX_SAVED_ROLLS} max).`);
      return;
    }
    setSavedRolls(list => withSavedRoll(list, roll));
    // A name already in use takes the new roll: say so, with Undo, rather than
    // losing the old one silently (standard 2; review 2026-11-14)
    const replaced = savedRolls.find(r => r.name === roll.name);
    if (replaced && replaced.text !== roll.text) {
      // Then the old one waits in Recently deleted, as a replaced game does (stories review 2026-12-25)
      const place = savedRolls.indexOf(replaced);
      const row = addDeleted({ kind: 'savedRoll', ...replaced, place });
      offerUndo(`Replaced ${roll.name} (was ${replaced.text})`, () => {
        // Another tab can have removed it since
        if (!latestSavedRollsRef.current.some(r => r.name === roll.name)) return putBackSavedRoll(replaced, place, row);
        removeDeleted(row);
        setSavedRolls(list => withSavedRoll(list, replaced));
      }, { deletedIds: [row] });
      return;
    }
    showToast(`Saved ${roll.name}`);
  };

  // Removing a saved roll offers Undo, which puts it back in its place; then
  // it waits in Recently deleted (stories review 2026-12-25)
  const handleRemoveSavedRoll = (name: string) => {
    const index = savedRolls.findIndex(r => r.name === name);
    if (index < 0) return;
    const removed = savedRolls[index];
    setSavedRolls(list => list.filter(r => r.name !== name));
    const row = addDeleted({ kind: 'savedRoll', ...removed, place: index });
    offerUndo(`Removed ${name}`, () => putBackSavedRoll(removed, index, row), { deletedIds: [row] });
  };

  /** Sound plays the rattle, thud and buzz; with sound off, Buzz when dice land still buzzes */
  const rollFeedback = () => {
    if (soundEnabled) playRollSequence(soundTimersRef);
    else if (buzzEnabled) scheduleLandingBuzz(soundTimersRef);
  };

  // One d20 and ADV rolled one d20 and said nothing (fresh eyes, 2026-12-27)
  const [pairAsk, setPairAsk] = useState(0);
  const pairAnswered = useRef(0);
  const changeRollAdvantage = (mode: RollAdvantageMode) => {
    setRollAdvantage(mode);
    setPairAsk(n => n + 1);
  };
  // It waits for a message that is up, and isn't needed when
  // the box holds a roll: that brings its own dice
  useEffect(() => {
    if (pairAnswered.current === pairAsk || toast) return;
    pairAnswered.current = pairAsk;
    if (!rpgMode || rollAdvantage === 'normal' || hasMatchingDice(diceList)) return;
    // As Roll reads the box: text whose dice are already out is spent
    if (typedOverDiceRef.current === diceList && parseRollNotation(typedTextRef.current).ok) return;
    showToast(`${rollAdvantage === 'advantage' ? 'Advantage' : 'Disadvantage'} needs two of the same die. Add one with +.`);
  }, [pairAsk, toast, rpgMode, rollAdvantage, diceList, showToast]);

  const handleRollOne = (id: string) => {
    // A held die stays put until it is released (owner, 2026-11-05)
    if (diceList.find(d => d.id === id)?.held) return;
    rollDice(({ natural20Ids }) => {
      void celebrateNatural20(natural20Ids);
      trackEvent('roll_one_die');
    }, id);
    rollFeedback();
  };

  const handleAddDice = (template?: Partial<DiceData>) => {
    addDice(template);
    trackEvent('dice_added');
  };

  // A die added from the + button (or its RPG quick-add menu) glides out of it into its place
  const glideFrom = useRef<GlideOrigin | null>(null);
  const handleAddFromBar = (template?: Partial<DiceData>) => {
    const plus = document.querySelector('[data-add-button]')?.getBoundingClientRect();
    glideFrom.current = plus ? { x: plus.left + plus.width / 2, y: plus.top + plus.height / 2, at: Date.now() } : null;
    handleAddDice(template);
  };
  // The first new die to ask claims the glide; asking again (React's strict
  // mode calls twice) gets the same answer, and any other die gets none
  const takeGlide = useCallback((id: string) => {
    const origin = glideFrom.current;
    if (!origin || Date.now() - origin.at > 1000) return null;
    if (origin.claimedBy && origin.claimedBy !== id) return null;
    origin.claimedBy = id;
    return origin;
  }, []);

  const handleSelectTheme = (newTheme: string) => {
    setTheme(newTheme);
    trackEvent('theme_changed', { theme: newTheme });
  };

  const handleToggleTelemetry = () => {
    const nextState = !telemetryState;
    setTelemetryState(nextState);
    setTelemetryEnabled(nextState);
  };

  // What the roll box holds: with a roll that reads, the big Roll button rolls
  // it, exactly as the box's own button does (owner, 2026-11-10). Only while
  // the dice are as they were when it was typed: once it has been rolled, or
  // the dice changed (held, loaded, rolled), the big button rolls the dice
  const handleTypedText = useCallback((text: string) => {
    typedTextRef.current = text;
    typedOverDiceRef.current = latestDiceRef.current;
  }, []);

  const handleRoll = () => {
    // A tap during the tumble still only lands the dice
    if (rpgMode && !isRolling && typedTextRef.current.trim()
      && typedOverDiceRef.current === diceList) {
      const typed = parseRollNotation(typedTextRef.current);
      if (typed.ok) {
        handleTypedRoll(typed.roll);
        return;
      }
      // The dice on screen roll instead (owner, 2026-11-10), so say why (standard 4)
      showToast(typed.note);
    }
    if (diceList.length === 0) {
      showToast('Add a die first');
      return;
    }
    const hasUnheldDice = diceList.some(d => !d.held);
    // Every die held: nothing would change, so say why instead of logging a
    // repeat of the last roll
    if (diceList.length > 0 && !hasUnheldDice) {
      showToast('All dice are held. Tap HELD to release one.');
      return;
    }
    setTableRolledIds(diceList.map(d => d.id).join());
    const outcome = rollDice(({ total, diceCount, natural20Ids }) => {
      // Fires when the roll resolves, so the actual total reaches analytics
      setHasRolledThisSession(true);
      setTableLanding(true);
      setRolledSignature(rollSignature(latestDiceRef.current));
      void celebrateNatural20(natural20Ids);
      if (diceCount > 0) {
        trackEvent('roll_dice', { diceCount, rpgMode, rollAdvantage }, { sum: total });
      }
    });

    // A tap during the tumble only lands the dice: the thud plays now, the rattle doesn't start again
    if (outcome === 'landed') {
      if (soundEnabled) playLandNow(soundTimersRef);
    } else if (outcome === 'rolled' && hasUnheldDice && diceList.length > 0) {
      rollFeedback();
    }
  };

  // Space or R rolls on a computer, only from the main screen
  useRollKeys(handleRoll, menuOpen || modalOpen !== null);

  // Shake to roll: the latest roll handler, read by the motion listener
  // Every dialog, sheet or menu counts, not only the named modals: Dice
  // settings, Save and the share fallback have their own open state.
  const overlayOpen = modalOpen !== null || menuOpen || savePromptOpen || editingDiceId !== null || shareFallbackUrl !== null;
  // With a dialog open the bar sits inside it, else just above the buttons
  const dialogOpen = modalOpen !== null || savePromptOpen || editingDiceId !== null || shareFallbackUrl !== null;
  const toastPlace = dialogOpen ? styles.dialogToast : `${styles.toast} ${chipRow ? styles.toastAboveRpgBar : ''}`;
  const openDeleted = () => { dropExpired(); setModalOpen('deleted'); };
  // The Robber note shows only when nothing else wants the spot: the storage
  // warning, Undo, a message like "🎯 Target hit: 7" and the new-version bar
  // all come first, and it waits while a menu or dialog is open
  const sevenNoteShown = !!sevenNote && !dialogOpen && !menuOpen && !addMenuOpen
    && !storageFull && !undoOffer && !toast && !newVersion.ready;
  // At a big text size the note can reach down onto the lowest die, so the
  // dice area gives up just that much room while it shows (second read,
  // 2026-11-11: it hid a whole die at 320px and 200% text)
  const sevenNoteRef = useRef<HTMLDivElement>(null);
  const [noteRoom, setNoteRoom] = useState(0);
  useLayoutEffect(() => {
    const note = sevenNoteRef.current;
    const area = containerRef.current;
    if (!sevenNoteShown || !note || !area) { setNoteRoom(0); return; }
    // The note's top from layout (offsetTop), not its box on screen, which
    // its slide-up animation moves. The room only pads the inside of the
    // dice area, whose edges stay put, so measuring again can't loop
    const measure = () => {
      const overlap = area.getBoundingClientRect().bottom - DICE_AREA_PADDING - (note.offsetTop - 8);
      setNoteRoom(Math.max(0, Math.ceil(overlap)));
    };
    measure();
    // The note grows with a text size change; the area with the window
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(note);
    observer?.observe(area);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
    // toastPlace: the Release or RPG chip row lifts the note 54px (re-read, 2026-11-11)
  }, [sevenNoteShown, sevenNote, toastPlace]);
  const handleRollRef = useRef(handleRoll);
  const overlayOpenRef = useRef(overlayOpen);
  useEffect(() => {
    handleRollRef.current = handleRoll;
    overlayOpenRef.current = overlayOpen || addMenuOpen;
  });

  useEffect(() => {
    if (!shakeEnabled || typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;
    const isShake = createShakeDetector();
    const onMotion = (e: DeviceMotionEvent) => {
      const sample = sampleFromEvent(e);
      // A shake rolls only from the main screen, never under an open dialog or menu
      if (sample && isShake(sample) && !overlayOpenRef.current) {
        handleRollRef.current();
        trackEvent('shake_roll');
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [shakeEnabled]);

  const handleToggleShake = async () => {
    if (shakeEnabled) {
      setShakeEnabled(false);
      trackEvent('shake_toggled', { enabled: false });
      return;
    }
    const permission = await requestMotionPermission();
    if (permission === 'granted') {
      setShakeEnabled(true);
      trackEvent('shake_toggled', { enabled: true });
      showToast('Shake to roll is on');
    } else if (permission === 'denied') {
      showToast('Shake to roll is off. Allow motion access to use it.');
    } else {
      showToast("Shake to roll isn't available on this device");
    }
  };

  // The one bar for Undo and messages. With a dialog open it shows inside it,
  // above its buttons (Daren, 2026-12-21; DialogNotice). With the menu (or the
  // Add menu) open, no message sits on its tiles: "Saved" covered half of
  // Clear all. Each waits and shows when the menu closes, if it is still up
  // (fix, 2026-11-10)
  // The storage message or the Undo bar, with a message above it while one is up
  const bar = storageFull ? (
    <div className={`${styles.undoToast} ${styles.storageToast} ${toastPlace}`} role="alert">
      <span>{storageBlocked() ? "Nothing is saved. Saving is off in this browser." : "Last change not saved. Storage is full."}</span>
      <button className={styles.undoButton} onClick={() => { setStorageFull(false); handleExportData(); }}>Export backup</button>
      <button className={styles.undoButton} onClick={() => setStorageFull(false)} aria-label="Close storage message" style={{ minWidth: 44 }}>✕</button>
    </div>
  ) : undoOffer ? (
    <UndoBar
      offer={undoOffer}
      windowMs={UNDO_WINDOW_MS}
      paused={undoPaused}
      onUndo={runUndo}
      onDismiss={dismissUndo}
      onPause={pauseUndo}
      onResume={resumeUndo}
      elapsed={undoElapsed}
      className={toastPlace}
    />
  ) : null;
  const notice = menuOpen || addMenuOpen ? null : bar || toast ? (
    <>
      {toast && <Message key={toast} className={toastPlace} aboveBar={!!bar}>{toast}</Message>}
      {bar}
    </>
  ) : newVersion.ready && !dialogOpen ? (
    // An app left open hears about a new version; Refresh loads it (owner's pick,
    // 2026-11-03). It has no hurry, so it waits for an open dialog to close
    <div className={`${styles.undoToast} ${toastPlace}`} role="status" data-testid="new-version-bar">
      <span style={{ flexShrink: 0 }}>New version</span>
      <button className={styles.undoButton} onClick={() => window.location.reload()}>Refresh</button>
      <button className={styles.undoButton} onClick={newVersion.later} aria-label="Later" title="Later" style={{ minWidth: 44 }}>✕</button>
    </div>
  ) : sevenNoteShown && sevenNote && (
    // The Robber note waits behind everything above and shows once they
    // go, until the next roll. A screen reader hears it with the total,
    // below, so this copy has no role of its own
    <div ref={sevenNoteRef} className={`${styles.sevenNote} ${toastPlace}`} data-testid="seven-note">
      <span className={styles.sevenNoteTitle}>{sevenNote.title}</span>
      <span>{sevenNote.text}</span>
    </div>
  );

  return (
    <DialogNoticeContext.Provider value={dialogOpen ? notice : null}>
    <div className={styles.app} style={{ paddingBottom: '120px' }}>
      {/* The UI is all dice and icons, so the document had no heading at all —
          a screen reader landed on an unnamed page, and a crawler found nothing
          to index. Hidden rather than drawn, since the dice are the interface. */}
      <h1 className={styles.srOnly}>{landing?.heading ? `${landing.heading} — Custom Dice Roller` : 'Custom Dice Roller — build and roll any dice online'}</h1>

      {/* A slim top line, so a shared link says which app it opened and which game is loaded */}
      <header className={styles.topLine}>
        <span className={styles.appName} aria-hidden="true">Dice Roller</span>
        {setName && (
          <span className={styles.setChip} title={setName}>
            <span className={styles.srOnly}>Loaded game: </span>{setName}
          </span>
        )}
        {/* RPG mode's Type a roll box sits up here by the name, not as a row of its
            own over the dice (owner, 2026-11-05). On a phone too (owner, 2026-11-10). */}
        {rpgMode && (
          <div className={styles.topRoll}>
            <TypeRollBox
              onRoll={handleTypedRoll}
              onPutOut={handlePutOutTyped}
              disabled={isRolling}
              savedRolls={savedRolls}
              onSaveRoll={handleSaveRoll}
              onRemoveSavedRoll={handleRemoveSavedRoll}
              prefill={rollPrefill}
              onTextChange={handleTypedText}
            />
          </div>
        )}
        {/* One Table | Dice switch whenever table view is on; the pick lasts
            through new rolls (owner, 2026-11-05) */}
        {tableView && (
          <div className={styles.viewControls}>
          {/* Off right here, beside the switch (owner, 2026-11-05) */}
          <button
            type="button"
            className={styles.viewOff}
            onClick={toggleTableView}
            aria-label="Turn off table view"
            title="Turn off table view"
          >
            <X size={20} aria-hidden="true" />
          </button>
          <div className={styles.viewSwitch} role="group" aria-label="Show">
            <button
              type="button"
              className={styles.viewSwitchBtn}
              aria-pressed={!onDice}
              disabled={tableRolling}
              onClick={() => setOnDice(false)}
              aria-label={tableReady ? `Table, total ${lastTotal}` : 'Table'}
            >
              <Table2 size={18} aria-hidden="true" />
              <span>Table</span>
            </button>
            <button
              type="button"
              className={styles.viewSwitchBtn}
              aria-pressed={onDice}
              disabled={tableRolling}
              onClick={() => setOnDice(true)}
              aria-label="Dice"
            >
              <Dice6 size={18} aria-hidden="true" />
              <span>Dice</span>
            </button>
          </div>
          </div>
        )}
        {landingAbout && (
          <button className={styles.aboutButton} onClick={() => setModalOpen('about')} aria-label="About" title="About">
            <Info size={20} aria-hidden="true" />
            <span className={styles.aboutLabel}>About</span>
          </button>
        )}
      </header>

      {showTable && lastMainRoll && (
        <TableView
          total={lastTotal}
          math={tableMath(tiles, lastModifier)}
          tiles={tiles}
          rolling={tableRolling}
          onShowDice={() => setOnDice(true)}
        />
      )}

      <div ref={containerRef} className={`${styles.diceContainer} ${showTable ? styles.diceHidden : ''}`} style={noteRoom ? { ...diceStyles, '--note-room': `${noteRoom}px` } as React.CSSProperties : diceStyles}>
        {shownDice.map((dice) => (
          <Dice
            key={dice.id}
            dice={dice}
            isRolling={isRolling && (rollingId === null || rollingId === dice.id)}
            isRevealed={shownRevealedId === dice.id}
            onReveal={() => { setFirstOpenWaiting(false); setRevealedDiceId(dice.id); }}
            onToggleHold={toggleHold}
            onRemove={handleRemoveDie}
            onOpenSettings={setEditingDiceId}
            onClone={handleAddDice}
            onRollOne={isRolling ? undefined : handleRollOne}
            rollingAlone={rollingId === dice.id}
            rpgMode={rpgMode}
            compactActions={compactDieActions}
            takeGlide={takeGlide}
            justBack={justBack.includes(dice.id)}
          />
        ))}
      </div>

      {revealedDie && (
        <DieActionStrip
          key={revealedDie.id}
          die={revealedDie}
          rpgMode={chipRow}
          onRollOne={isRolling ? undefined : handleRollOne}
          onToggleHold={toggleHold}
          onClone={handleAddDice}
          onOpenSettings={setEditingDiceId}
          onRemove={handleRemoveDie}
          onInteract={() => setStripTouch(n => n + 1)}
          onClose={() => setRevealedDiceId(null)}
        />
      )}

      {/* With no dice, the middle of the screen says what to do next */}
      {diceList.length === 0 && (
        <div className={styles.emptyState}>
          <p className={styles.emptyTitle}>No dice yet</p>
          <div className={styles.emptyActions}>
            <button className="md-button md-button-filled" onClick={() => handleAddDice()}>
              <Plus size={18} aria-hidden="true" /> Add die
            </button>
            <button className="md-button md-button-surface" onClick={() => setModalOpen('sets')}>
              <Dice6 size={18} aria-hidden="true" /> Games
            </button>
            {/* Straight into RPG Mode with a d20 out (owner, 2026-11-05) */}
            {!rpgMode && (
              <button
                className="md-button md-button-surface"
                onClick={() => {
                  toggleRpgMode();
                  handleAddDice({ numberValue: 1, faces: 20, name: 'd20', customFaces: [], color: '#384050' });
                }}
              >
                <Swords size={18} aria-hidden="true" /> RPG mode
              </button>
            )}
          </div>
        </div>
      )}

      <SidebarMenu
        isOpen={menuOpen}
        dialogOpen={dialogOpen}
        onToggle={() => setMenuOpen(!menuOpen)}
        onDonate={() => window.open('https://www.buymeacoffee.com/darenihill', '_blank', 'noopener,noreferrer')}
        onIdeas={() => window.open('https://forms.gle/wqYaKsEZ5FQwizuMA', '_blank', 'noopener,noreferrer')}
        onHelp={() => openFromMenu('help')}
        onHistory={() => openFromMenu('history')}
        onSets={() => openFromMenu('sets')}
        onCustomize={() => openFromMenu('customize')}
        onDeleteAll={handleDeleteAll}
        onSave={handleSave}
        onShare={handleShare}
        onSetDefault={handleSetDefault}
        rpgMode={rpgMode}
        onToggleRpgMode={toggleRpgMode}
        tableView={tableView}
        onToggleTableView={toggleTableView}
        soundEnabled={soundEnabled}
        onToggleSound={() => {
          const next = !soundEnabled;
          setSoundEnabled(next);
          trackEvent('sound_toggled', { enabled: next });
        }}
        onInstall={installed ? undefined : handleInstall}
      />

      <ActionBar
        onAdd={handleAddFromBar}
        onAddMenuChange={setAddMenuOpen}
        onRoll={handleRoll}
        heldCount={heldCount}
        onReleaseAll={releaseAll}
        totalVisible={totalVisible}
        // While the dice tumble, the last total isn't theirs: it fades like a
        // total whose dice changed, as Table view dims its numbers until they
        // land (polish review 2026-11-14). A die rolled on its own keeps it
        totalStale={totalStale || (isRolling && rollingId === null)}
        lastTotal={lastTotal}
        totalKey={totalVisible && lastMainRoll ? lastMainRoll.id : undefined}
        rolling={isRolling}
        lastModifier={lastModifier}
        modifier={modifier}
        onChangeModifier={setModifier}
        rpgMode={rpgMode}
        rollAdvantage={rollAdvantage}
        onChangeRollAdvantage={changeRollAdvantage}
      />

      {/* Decomposed Modals & Dialogs */}
      <HelpModal 
        isOpen={modalOpen === 'help'} 
        onClose={() => setModalOpen(null)} 
      />

      <InstallModal isOpen={modalOpen === 'install'} onClose={() => setModalOpen(null)} />

      {landingAbout && (
        <Modal isOpen={modalOpen === 'about'} onClose={() => setModalOpen(null)} title={landing?.heading ?? 'About'}>
          {/* The landing page's own static writing, copied from its HTML */}
          <div className="landing-about" dangerouslySetInnerHTML={{ __html: landingAbout }} />
        </Modal>
      )}

      <HistoryModal 
        isOpen={modalOpen === 'history'} 
        onClose={() => setModalOpen(null)}
        onEraseEverything={handleEraseEverything}
        rollHistory={rollHistory}
        onClearHistory={handleClearHistory}
        onClearGame={handleClearGame}
        dice={diceList}
        rpgMode={rpgMode}
        modifier={modifier}
        rollAdvantage={rollAdvantage}
        onReuse={handleReuseRoll}
        onOpenDeleted={deletedShown.some(item => item.kind === 'rolls') ? openDeleted : undefined}
      />

      <SetsModal 
        isOpen={modalOpen === 'sets'} 
        onClose={() => setModalOpen(null)} 
        savedConfigs={savedConfigs}
        onLoadSet={handleLoadSet}
        onDeleteConfig={handleDeleteSave}
        onExportBackup={handleExportData}
        onImportBackup={handleImportData}
        onOpenDeleted={deletedShown.length > 0 ? openDeleted : undefined}
        lit={justBack}
      />

      <RecentlyDeletedModal
        isOpen={modalOpen === 'deleted'}
        onClose={() => setModalOpen(null)}
        items={deletedShown}
        onRestore={handleRestoreDeleted}
      />

      <CustomizeModal 
        isOpen={modalOpen === 'customize'} 
        onClose={() => setModalOpen(null)} 
        theme={theme}
        onSelectTheme={handleSelectTheme}
        targetHighlight={targetHighlight}
        onChangeTargetHighlight={setTargetHighlight}
        telemetryEnabled={telemetryState}
        onToggleTelemetry={handleToggleTelemetry}
        diceScale={diceScale}
        onChangeDiceScale={setDiceScale}
        shakeEnabled={shakeEnabled}
        onToggleShake={handleToggleShake}
        brightRings={brightRings}
        onToggleBrightRings={() => { setBrightRings(on => !on); trackEvent('bright_rings_toggled', { enabled: !brightRings }); }}
        buzzShown={buzzShown}
        buzzEnabled={buzzEnabled}
        onToggleBuzz={() => setBuzzEnabled(on => !on)}
        sortDice={sortDice}
        onToggleSortDice={() => {
          setSitOrder(sortDice ? null : lowToHigh(diceList));
          setSortDice(!sortDice);
          trackEvent('sort_dice_toggled', { enabled: !sortDice });
        }}
      />

      <SaveDialog 
        isOpen={savePromptOpen} 
        onClose={() => setSavePromptOpen(false)} 
        saveName={saveName}
        onChangeSaveName={setSaveName}
        existingNames={userSaveNames}
        onSave={executeSave}
      />

      <ShareModal
        url={shareFallbackUrl}
        onClose={() => setShareFallbackUrl(null)}
      />

      {!dialogOpen && notice}

      {/* Screen-reader announcement of roll results */}
      <div aria-live="polite" className={styles.srOnly}>
        {totalVisible && !isRolling
          ? spokenTotal(lastTotal, lastModifier) + (lastMainSeven ? `. Robber: ${lastMainSeven.text}` : '')
          : ''}
      </div>

      {/* Dice Settings Modal */}
      {editingDie && (
        <DiceSettingsModal 
          dice={editingDie}
          isOpen
          onClose={() => setEditingDiceId(null)}
          onUpdate={handleUpdateDie}
          onRemove={handleRemoveDie}
          onClone={handleAddDice}
          allDice={diceList}
          onNote={(text, revert) => handleFacesNote(editingDie.id, text, revert)}
          noteUp={undoOffer?.kind === facesKind(editingDie.id)}
        />
      )}
    </div>
    </DialogNoticeContext.Provider>
  );
}

export default App;
