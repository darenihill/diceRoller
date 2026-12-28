import React, { useId, useState } from 'react';
import { Ban, Check, Plus } from 'lucide-react';
import { COLORS, COLOR_NAMES, getContrastColor } from '../utils/diceUtils';
import { afterPress } from '../utils/afterPress';
import styles from './ColorPicker.module.css';

/**
 * The one color picker, used for a die's color and for a face's color
 * (owner, 2026-11-03). Twelve equal dots in two rows of six: the eleven
 * colors plus Custom, which opens sliders in place. The sliders look the same
 * on every phone, unlike the phone's own color tool they replace.
 */
interface ColorPickerProps {
  /** A #RRGGBB color, or 'transparent' for "Same as the die" */
  value: string;
  onChange: (color: string) => void;
  /** Spoken name of the group, e.g. "Die color" */
  label: string;
  /** Shows a "Same as the die" chip in this color (face colors only) */
  sameAs?: string;
  /** What the color is for, when the same picker can move to another face:
   *  a code left half typed for one face never shows under the next */
  subject?: string;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const SHORT_HEX = /^#[0-9a-fA-F]{3}$/;

/** How many letters of the old code still stand before and after what was put in */
function keptOf(old: string, next: string): number {
  let start = 0, end = 0;
  while (start < old.length && old[start] === next[start]) start++;
  while (end < old.length - start && old[old.length - 1 - end] === next[next.length - 1 - end]) end++;
  return start + end;
}

function hexToHsl(hex: string): { h: number; l: number } {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  if (max !== min) {
    const d = max - min;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: Math.round((h * 60 + 360) % 360), l: Math.round(l * 100) };
}

/** Saturation is fixed at 85%: two sliders (color, light/dark) are enough for a die */
function hslToHex(h: number, l: number): string {
  const s = 0.85, ll = l / 100;
  const a = s * Math.min(ll, 1 - ll);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return ll - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export const ColorPicker: React.FC<ColorPickerProps> = ({ value, onChange, label, sameAs, subject = '' }) => {
  const id = useId();
  const isSame = value === 'transparent';
  const isPreset = COLORS.some(c => c.toUpperCase() === value.toUpperCase());
  const isCustom = !isSame && !isPreset && HEX.test(value);
  // Opens already showing the sliders when the color is a custom one.
  // Give the picker a key per die or face so this starts fresh for each.
  const [showSliders, setShowSliders] = useState(isCustom);
  // A custom color starts the sliders where it is; from a ready color they
  // start at its hue but mid light, so the first slide isn't near white or black
  const start = isCustom ? hexToHsl(value) : { h: HEX.test(value) ? hexToHsl(value).h : 210, l: 50 };
  const [hue, setHue] = useState(start.h);
  const [light, setLight] = useState(start.l);
  const [draft, setDraft] = useState<string | null>(null);
  /** What was typed on leaving the box, when it isn't a color code; it stays in the box */
  const [leftCode, setLeftCode] = useState<string | null>(null);
  const badCode = draft !== null && leftCode === draft;
  const preview = isSame && sameAs ? sameAs : HEX.test(value) ? value : hslToHex(hue, light);

  const clearCode = () => { setDraft(null); setLeftCode(null); };
  const takeCode = (code: string) => {
    const hsl = hexToHsl(code);
    setHue(hsl.h); setLight(hsl.l);
    onChange(code.toUpperCase());
  };
  // A color changed some other way (Undo, "Color every face differently", another
  // face in this place) clears what was typed; typing the code itself doesn't
  const [seen, setSeen] = useState({ value, subject });
  if (seen.value !== value || seen.subject !== subject) {
    setSeen({ value, subject });
    if (draft !== null && (seen.subject !== subject || draft.toUpperCase() !== value.toUpperCase())) clearCode();
  }
  const shownCode = draft ?? preview.toUpperCase();
  const typeCode = (raw: string) => {
    // A pasted code often brings a space along
    const code = `#${raw.replace(/[#\s]/g, '')}`;
    // A letter put into a full code would push its last one off and still read as
    // a color, so a full box takes no more. Text that replaced the code is let in
    if (shownCode.length === 7 && code.length > 7 && keptOf(shownCode, code) >= 4) return;
    const next = code.slice(0, 7);
    setDraft(next);
    setLeftCode(null);
    if (HEX.test(next)) takeCode(next);
  };
  const leaveCode = () => {
    if (draft === null) return;
    // The short form, #18E, is the same code with each letter doubled
    if (SHORT_HEX.test(draft)) takeCode(draft.replace(/[^#]/g, '$&$&'));
    else if (draft !== '#' && !HEX.test(draft)) { afterPress(() => setLeftCode(draft)); return; }
    clearCode();
  };
  const pickPreset = (c: string) => { clearCode(); setShowSliders(false); onChange(c); };
  const slide = (h: number, l: number) => { clearCode(); setHue(h); setLight(l); onChange(hslToHex(h, l)); };

  return (
    <div className={styles.picker} role="group" aria-label={label}>
      {sameAs !== undefined && (
        <button
          type="button"
          className={styles.same}
          aria-pressed={isSame}
          onClick={() => { clearCode(); setShowSliders(false); onChange('transparent'); }}
        >
          <span className={styles.sameDot} style={{ backgroundColor: sameAs, color: getContrastColor(sameAs) }}>
            {isSame ? <Check size={14} strokeWidth={3} /> : <Ban size={14} strokeWidth={2.5} />}
          </span>
          Same as the die
        </button>
      )}
      <div className={styles.grid}>
        {COLORS.map(c => {
          const on = c.toUpperCase() === value.toUpperCase();
          return (
            <button
              key={c}
              type="button"
              className={styles.dot}
              style={{ backgroundColor: c, color: getContrastColor(c) }}
              onClick={() => pickPreset(c)}
              aria-label={COLOR_NAMES[c] ?? c}
              aria-pressed={on}
            >
              {on && <Check size={18} strokeWidth={3} aria-hidden="true" />}
            </button>
          );
        })}
        <button
          type="button"
          className={`${styles.dot} ${styles.custom}`}
          onClick={() => { clearCode(); setShowSliders(o => !o); }}
          aria-label="Custom color"
          aria-pressed={isCustom}
          aria-expanded={showSliders}
          aria-controls={`${id}-custom`}
        >
          <span className={styles.customCentre}>
            {isCustom ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <Plus size={14} strokeWidth={3} aria-hidden="true" />}
          </span>
        </button>
      </div>
      {showSliders && (
        <div className={styles.sliders} id={`${id}-custom`}>
          <div className={styles.previewRow}>
            <span className={styles.preview} style={{ backgroundColor: preview }} aria-hidden="true" />
            <input
              className={`${styles.hex} ${badCode ? styles.hexInvalid : ''}`}
              aria-label="Color code"
              value={shownCode}
              onFocus={e => e.currentTarget.select()}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              autoCapitalize="characters"
              enterKeyHint="done"
              aria-invalid={badCode ? true : undefined}
              aria-describedby={badCode ? `${id}-code-note` : undefined}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              onChange={e => typeCode(e.target.value)}
              onBlur={leaveCode}
            />
          </div>
          {badCode && <p id={`${id}-code-note`} className={styles.codeNote} role="status">Type a color code like #1E88E5.</p>}
          <label className={styles.sliderLabel}>
            Color
            <input
              type="range" min={0} max={359} value={hue}
              className={`${styles.range} ${styles.hue}`}
              onChange={e => slide(Number(e.target.value), light)}
            />
          </label>
          <label className={styles.sliderLabel}>
            Light / dark
            <input
              type="range" min={8} max={92} value={light}
              className={styles.range}
              style={{ ['--track' as string]: `linear-gradient(90deg, #000, ${hslToHex(hue, 50)}, #fff)` }}
              onChange={e => slide(hue, Number(e.target.value))}
            />
          </label>
        </div>
      )}
    </div>
  );
};
