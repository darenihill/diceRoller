import React, { useRef, useState, useEffect, useLayoutEffect } from 'react';
import type { DiceData } from '../types';
import styles from './Dice.module.css';
import { Lock, Unlock, Settings, Trash2, Copy, Dices } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { ALL_ICONS } from '../utils/iconUtils';
import { parseFaceContent, FACE_ICON_PREFIX, getContrastColor, faceParts, faceLabel } from '../utils/diceUtils';
import { useFaceImage } from '../utils/faceImages';
import { MAX_SHAPED_FACE_LENGTH } from '../utils/constants';
import { PolyhedralWireframe } from './PolyhedralWireframe';
import { DICE_SHAPES } from '../utils/diceShapes';
import { randomBelow } from '../utils/fairRandom';

/** Material 3 emphasized easing, as on the menu icon */
const EMPHASIZED = [0.2, 0, 0, 1] as const;
/** How far a dropped die sinks back */
const DROPPED_SCALE = 0.88;
/** How far a held die lifts, as a share of its size */
const HELD_LIFT = '-5%';
/** How the lock flies up into the HELD tag (owner, 2026-11-06) */
const HOLD_FLIGHT = { type: 'spring', stiffness: 320, damping: 26 } as const;

interface DiceProps {
  dice: DiceData;
  isRolling: boolean;
  isRevealed: boolean;
  onReveal: () => void;
  onToggleHold: (id: string) => void;
  onRemove: (id: string) => void;
  onOpenSettings: (id: string) => void;
  onClone?: (template: Partial<DiceData>) => void;
  onRollOne?: (id: string) => void;
  /** This die is rolling on its own, so it animates even when held */
  rollingAlone?: boolean;
  rpgMode?: boolean;
  /** Many small dice: the buttons move to the strip above the bottom bar, and the tapped die gets an outline */
  compactActions?: boolean;
  /** Asked once when the die appears: where the + button was, if it was just tapped */
  takeGlide?: (id: string) => GlideOrigin | null;
  /** Undo or Restore just brought this die back: it lights up for a moment */
  justBack?: boolean;
}

/** The centre of the + button a new die glides out of, and when it was tapped */
export interface GlideOrigin { x: number; y: number; at: number; claimedBy?: string }

const DiceComponent: React.FC<DiceProps> = ({ 
  dice, isRolling, isRevealed, onReveal, onToggleHold, onRemove, onOpenSettings, onClone, onRollOne, rollingAlone, rpgMode, compactActions, takeGlide, justBack
}) => {
  const diceRef = useRef<HTMLDivElement>(null);

  const [tempValue, setTempValue] = useState<number | null>(null);
  const [tempFaceIndex, setTempFaceIndex] = useState<number | null>(null);

  const rollingNow = isRolling && (!dice.held || !!rollingAlone);
  // A dropped die sinks back, dims and gets its stamp once it lands, not mid-tumble
  const sunk = !!dice.dropped && !rollingNow;
  // With the phone's Reduce motion on, a rolling die stays still and its
  // number fades in, instead of shaking through random faces
  const calm = !!useReducedMotion();
  // Set when the hold button had focus as it was pressed, for the button that replaces it
  const holdFocus = useRef(false);

  // Added from the + button: rise out of it into this slot (Material 3 emphasized easing)
  const [glided] = useState(() => takeGlide?.(dice.id) ?? null);
  useLayoutEffect(() => {
    const el = diceRef.current;
    if (!glided || calm || !el || typeof el.animate !== 'function') return;
    const box = el.getBoundingClientRect();
    const dx = glided.x - (box.left + box.width / 2);
    const dy = glided.y - (box.top + box.height / 2);
    // While it flies in from outside the dice area, the area would count it as
    // overflow and flash a scroll bar it doesn't need (owner, 2026-11-05). If the
    // dice fit without scrolling, the area hides overflow until the die lands.
    // Several dice can be in flight at once, so the area counts them and gives
    // its scroll bar back only when the last one lands.
    const area = el.parentElement;
    const inFlight = () => Number(area?.dataset.gliding ?? 0);
    const hideBar = !!area && (inFlight() > 0 || (area.scrollHeight <= area.clientHeight && area.scrollWidth <= area.clientWidth));
    if (hideBar && area) {
      area.dataset.gliding = String(inFlight() + 1);
      area.style.overflow = 'hidden';
    }
    let restored = false;
    const restore = () => {
      if (!hideBar || !area || restored) return;
      restored = true;
      const left = inFlight() - 1;
      if (left > 0) {
        area.dataset.gliding = String(left);
      } else {
        delete area.dataset.gliding;
        area.style.removeProperty('overflow');
      }
    };
    const glide = el.animate(
      [{ transform: `translate(${dx}px, ${dy}px) scale(0.3)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }],
      { duration: 450, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
    );
    glide.addEventListener?.('finish', restore);
    // Strict mode runs this twice: stop the first so the second measures the settled slot
    return () => { glide.cancel(); restore(); };
  }, [glided, calm]);

  useEffect(() => {
    if (!rollingNow || calm) return;

    let tickCount = 0;

    const intervalId = setInterval(() => {
      tickCount++;
      
      // Clamp all ticks from the 3rd onward to the final value so a late tick
      // firing near the roll-finalize timeout can't flash a random face.
      if (tickCount >= 3) {
        if (dice.targetValue !== undefined) {
          if (dice.customFaces.length > 0 && dice.targetFaceIndex !== undefined) {
            setTempFaceIndex(dice.targetFaceIndex);
          } else {
            setTempValue(dice.targetValue);
          }
        }
      } else {
        if (dice.customFaces.length > 0) {
          const idx = randomBelow(dice.customFaces.length);
          setTempFaceIndex(idx);
        } else {
          const val = randomBelow(dice.faces) + 1;
          setTempValue(val);
        }
      }
    }, 200);

    return () => {
      clearInterval(intervalId);
      setTempValue(null);
      setTempFaceIndex(null);
    };
  }, [rollingNow, calm, dice.faces, dice.customFaces, dice.targetValue, dice.targetFaceIndex]);

  const getDisplayText = () => {
    if (rollingNow) {
      if (dice.customFaces.length > 0 && tempFaceIndex !== null) {
        return dice.customFaces[tempFaceIndex];
      } else if (tempValue !== null) {
        return tempValue.toString();
      }
    }
    // Held while it tumbles: it stops on the number it rolled, not the last
    // one, which changed under its HELD tag as the others landed (inversion review 2026-12-28)
    const stopped = isRolling && dice.held;
    if (dice.customFaces.length > 0) {
      return dice.customFaces[(stopped ? dice.targetFaceIndex : undefined) ?? dice.currentFaceIndex ?? 0];
    }
    return ((stopped ? dice.targetValue : undefined) ?? dice.numberValue).toString();
  };
  const displayText = getDisplayText();

  const parsed = parseFaceContent(displayText, dice.color);
  const backgroundColor = parsed.bgColor;
  const faceContent = parsed.content;
  // A picture kept on this device; where it's missing (a shared link) the face's text shows
  const faceImage = useFaceImage(parsed.image);

  const textColor = getContrastColor(backgroundColor);
  // Names the die in every button around it, so a screen reader hears "Remove Red", not five "Remove Die"
  const dieName = dice.name || `d${dice.faces}`;
  const spokenFace = faceLabel(faceContent);

  let longestFace = 1;
  // Letters run wider than digits, so word faces ("YES", "MAYBE") get a little
  // more room per character and stay on one line
  let wordFaces = false;
  if (dice.customFaces.length > 0) {
    const textFaces = dice.customFaces.map(f => parseFaceContent(f).content).filter(f => !f.startsWith(FACE_ICON_PREFIX));
    if (textFaces.length > 0) {
      longestFace = Math.max(...textFaces.map(f => f.length));
      wordFaces = textFaces.some(f => /[^\d\s.+-]/.test(f));
    }
  } else {
    longestFace = dice.numberValue.toString().length;
  }
  
  // A sentence face wraps onto up to four lines instead of shrinking to fit
  // one, so "Go back two spaces" stays readable (player feedback 2026-11-06)
  const faceLines = wordFaces && longestFace > 12 ? Math.min(4, Math.ceil(Math.sqrt(longestFace / 6))) : 1;
  // ...but never so big that its longest word has to break
  const longestWord = faceLines > 1 && dice.customFaces.length > 0
    ? Math.max(1, ...dice.customFaces.map(f => parseFaceContent(f).content).filter(f => !f.startsWith(FACE_ICON_PREFIX)).flatMap(f => f.split(/\s+/)).map(w => w.length))
    : 0;
  const wordCap = longestWord > 0 ? `, calc(var(--dice-size) * 1.3 / ${longestWord})` : '';
  const fontScale = `min(calc(var(--dice-size) * 0.7), calc(var(--dice-size) * ${wordFaces ? 1.3 : 1.66} * ${faceLines} / ${longestFace || 1})${wordCap})`;

  const renderFace = (faceStr: string) => {
    if (!faceStr) return null;
    const { icon, text } = faceParts(faceStr);
    if (icon) {
      const IconComp = ALL_ICONS.find(i => i.name === icon)?.icon;
      if (IconComp && !text) return <IconComp size="calc(var(--dice-size) * 0.58)" strokeWidth={2.5} color={textColor} />;
      // An icon with words: the icon above, the words small under it (owner, 2026-11-05)
      if (IconComp) {
        const wordSize = Math.min(0.22, 1.25 / Math.max(1, text.length));
        return (
          <span className={styles.iconWithText}>
            <IconComp size="calc(var(--dice-size) * 0.42)" strokeWidth={2.5} color={textColor} />
            <span className={styles.iconWords} style={{ fontSize: `calc(var(--dice-size) * ${wordSize})` }}>{text}</span>
          </span>
        );
      }
      return text || icon;
    }
    return faceStr;
  };

  // Custom-faced dice normally stay plain tiles, because a long label like
  // "Barbarian" would clip inside a pointed silhouette. Short numeric faces are
  // safe though, which is what lets a percentile pair (00-90 plus 0-9) render
  // as the two d10s it actually is.
  const customFacesFitShape =
    dice.customFaces.length > 0 &&
    dice.customFaces.every(f => {
      const content = parseFaceContent(f).content;
      return !content.startsWith(FACE_ICON_PREFIX) && !parseFaceContent(f).image && content.trim().length <= MAX_SHAPED_FACE_LENGTH;
    });

  // Determine polyhedral RPG shape when rpgMode is active and faces match d4, d6, d8, d10, d12, d20
  const shapeEligible = rpgMode && (dice.customFaces.length === 0 || customFacesFitShape);

  let shapeClass = '';
  if (shapeEligible) {
    if (dice.faces === 4) shapeClass = styles.shapeD4;
    else if (dice.faces === 6) shapeClass = styles.shapeD6;
    else if (dice.faces === 8) shapeClass = styles.shapeD8;
    else if (dice.faces === 10) shapeClass = styles.shapeD10;
    else if (dice.faces === 12) shapeClass = styles.shapeD12;
    else if (dice.faces === 20) shapeClass = styles.shapeD20;
  }

  // Gem look: the number sits on the front face, sized to fit it, so no facet
  // line runs through it; the shape already says which die it is, so a plain
  // "d20" name isn't shown on it (owner's pick, 2026-11-05)
  const spot = shapeEligible ? DICE_SHAPES[dice.faces]?.number : undefined;
  const numberStyle: React.CSSProperties = spot
    ? { fontSize: `calc(${fontScale} * ${spot.scale * (String(faceContent).length > 1 ? 0.78 : 1)})`, color: textColor, zIndex: 2, top: `${spot.y}%`, left: `${spot.x}%`, fontWeight: 700 }
    : { fontSize: fontScale, color: textColor, zIndex: 2 };
  const nameIsShape = !!spot && dice.name === `d${dice.faces}`;

  const extraClass = [
    sunk ? styles.dropped : '',
    // A die that Advantage or Disadvantage dropped has no glow: a dropped 1 lit
    // up red beside a total of 22 (fresh eyes, 2026-12-27).
    // The natural 20 / natural 1 glow waits for the die to land: the result is
    // known when the roll starts, but showing it then gave it away (owner, 2026-11-05)
    dice.isCrit20 && !dice.dropped && !rollingNow ? styles.crit20 : '',
    dice.isCrit1 && !dice.dropped && !rollingNow ? styles.crit1 : ''
  ].filter(Boolean).join(' ');

  return (
    <motion.div
      ref={diceRef}
      className={`${styles.dice} ${shapeClass ? styles.shaped : ''} ${rollingNow && !calm ? 'dice-shake' : ''} ${justBack ? 'just-back' : ''} ${isRevealed ? styles.revealed : ''} ${compactActions && isRevealed ? styles.outlined : ''} ${dice.held ? styles.held : ''} ${extraClass}`}
      data-dice-id={dice.id}
      // A group, not a button: a button's inner buttons are hidden from screen
      // readers, so settings, copy, roll-one and remove couldn't be reached.
      // Holding moves to its own (visually hidden) button below.
      role="group"
      aria-label={`${dieName} showing ${spokenFace}${dice.held ? ', held' : ''}`}
      // A tap shows the die's buttons; only the lock button holds it, so
      // Settings and Roll this die are easy to reach on a phone (owner, 2026-11-06).
      // On the finished tap, not as the finger lands: that woke the unseen button
      // under it, so a first tap near a corner removed the die (inversion review 2026-12-28)
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        onReveal();
      }}
      layout
      initial={glided && !calm ? false : { scale: 0 }}
      // A die dropped by Advantage or Disadvantage sinks back a little (Material 3 emphasized easing)
      // A held die lifts off the table (owner's pick, 2026-11-03: "Lift and tag")
      animate={{ scale: sunk && !calm ? DROPPED_SCALE : 1, y: dice.held && !calm ? HELD_LIFT : 0 }}
      transition={sunk ? { duration: 0.4, ease: EMPHASIZED } : undefined}
      exit={{ scale: 0 }}
    >
      {/* Background shape container so clip-path does NOT clip action buttons */}
      <div className={`${styles.diceShapeBg} ${shapeClass}`} style={{ backgroundColor }}>
        {/* 3D Wireframe Facet Lines Overlay - placed INSIDE diceShapeBg to match silhouette bounds perfectly */}
        {shapeEligible && (
          <PolyhedralWireframe faces={dice.faces} textColor={textColor} />
        )}
      </div>

      {faceImage ? (
        <img src={faceImage} alt="" className={`${styles.faceImage} ${calm ? styles.calmFace : ''} ${calm && rollingNow ? styles.calmRolling : ''}`} draggable={false} />
      ) : (
        <div className={`${styles.number} ${calm ? styles.calmFace : ''} ${calm && rollingNow ? styles.calmRolling : ''}`} data-calm={calm ? (rollingNow ? 'rolling' : 'still') : undefined} style={numberStyle}>
          {renderFace(faceContent)}
        </div>
      )}

      {sunk && (
        <div className={styles.droppedBadge} data-testid="dropped-stamp">
          DROPPED
        </div>
      )}

      {dice.name && !nameIsShape && (
        <div style={{
          position: 'absolute',
          bottom: '8%',
          left: '4%',
          right: '4%',
          textAlign: 'center',
          color: textColor,
          fontSize: 'calc(var(--dice-size) * 0.1)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          fontWeight: 500,
          pointerEvents: 'none',
          opacity: 0.8,
          zIndex: 3
        }}>
          {dice.name}
        </div>
      )}

      {/* One hold button: the lock in the corner, which flies up to the top
          edge and becomes the gold HELD tag as the die lifts; tapping the tag
          releases it (owner, 2026-11-06) */}
      <motion.button
        key={dice.held ? 'held' : 'free'}
        type="button"
        layoutId={calm ? undefined : `hold-${dice.id}`}
        // No fade between the two: the lock's own show-on-hover rule decides when it shows
        layoutCrossfade={false}
        className={dice.held ? `${styles.heldTag} ${styles.holdBtn}` : `${styles.actionBtn} ${styles.unlockIcon} ${styles.holdBtn}`}
        data-testid={dice.held ? 'held-tag' : undefined}
        aria-pressed={!!dice.held}
        aria-label={`Hold ${dieName}`}
        title={dice.held ? 'Release this die' : 'Hold this die'}
        // The new key builds a new button: focus moves to it, so a keyboard
        // user isn't sent back to the top of the page (stories review
        // 2026-12-23). Keyboard only (a click from Enter or Space has detail
        // 0): a mouse user's focus would keep the die's buttons showing.
        ref={(el: HTMLButtonElement | null) => { if (el && holdFocus.current) { holdFocus.current = false; el.focus({ preventScroll: true }); } }}
        onClick={(e) => { e.stopPropagation(); holdFocus.current = e.detail === 0 && document.activeElement === e.currentTarget; onReveal(); onToggleHold(dice.id); }}
        transition={{ layout: HOLD_FLIGHT }}
      >
        {/* Its own layout, so the lock and HELD don't stretch as the button grows */}
        <motion.span layout={calm ? false : 'position'} transition={{ layout: HOLD_FLIGHT }} className={styles.holdFace}>
          {dice.held ? (
            <><Lock size="1em" strokeWidth={3} aria-hidden="true" />HELD</>
          ) : (
            <Unlock size={20} strokeWidth={2.5} color="currentColor" aria-hidden="true" />
          )}
        </motion.span>
      </motion.button>

      {!compactActions && (<>
      {/* Settings Button (Bottom-Right) */}
      <button className={`${styles.actionBtn} ${styles.settingsBtn}`} onClick={(e) => {
        e.stopPropagation();
        onOpenSettings(dice.id);
      }} title="Die settings" aria-label={`Settings for ${dieName}`}>
        <Settings size={20} strokeWidth={2.5} color="currentColor" />
      </button>

      {/* Copy button (bottom left), one word for it everywhere (fresh eyes, 2026-11-05) */}
      {onClone && (
        <button 
          className={`${styles.actionBtn} ${styles.cloneBtn}`} 
          onClick={(e) => { e.stopPropagation(); onClone(dice); }}
          title="Copy this die"
          aria-label={`Copy ${dieName}`}
        >
          <Copy size={20} strokeWidth={2.5} color="currentColor" />
        </button>
      )}

      {/* Roll This Die (Bottom-Centre); a held die stays put until it is released (owner, 2026-11-05) */}
      {onRollOne && !dice.held && (
        <button 
          className={`${styles.actionBtn} ${styles.rollOneBtn}`} 
          onClick={(e) => { e.stopPropagation(); onRollOne(dice.id); }}
          title="Roll this die"
          aria-label={`Roll only ${dieName}`}
        >
          <Dices size={20} strokeWidth={2.5} color="currentColor" />
        </button>
      )}

      {/* Remove Button (Top-Left) */}
      <button 
        className={`${styles.actionBtn} ${styles.removeBtn}`} 
        onClick={(e) => { e.stopPropagation(); onRemove(dice.id); }}
        title="Remove this die"
        aria-label={`Remove ${dieName}`}
      >
        <Trash2 size={18} strokeWidth={2.5} color="currentColor" />
      </button>
      </>)}
    </motion.div>
  );
};

export const Dice = React.memo(DiceComponent);
Dice.displayName = 'Dice';
