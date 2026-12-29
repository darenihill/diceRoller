import React from 'react';
import { Modal } from '../Modal';
import type { RollHistoryItem, RollAdvantageMode } from '../../hooks/useDiceState';
import type { DiceData } from '../../types';
import { fairOdds, luckRows, furthestFromFair, luckSet } from '../../utils/fairOdds';
import { gameKeyFor, gameKeyOf, recentGroups, groupLabel, diceSummary, hasNoTotal } from '../../utils/rollGroups';
import { canReuse } from '../../utils/historyReuse';
import { historyTiles, historySubtitle } from '../../utils/historyTiles';
import { getContrastColor, faceNumericValue } from '../../utils/diceUtils';
import { StatsPanel, EraseAsk } from './StatsPanel';
import styles from '../../App.module.css';
import modalStyles from './Modals.module.css';
// The same tabs as Dice Settings / Custom faces, so the two dialogs match
import tabStyles from '../DiceSettingsModal.module.css';

/** When a run of rolls began: the time, with the day too once it isn't today's */
const startedAt = (at: number): string => {
  const time: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
  const today = new Date(at).toDateString() === new Date().toDateString();
  return new Date(at).toLocaleString([], today ? time : { month: 'short', day: 'numeric', ...time });
};

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  rollHistory: RollHistoryItem[];
  onClearHistory: () => void;
  /** Clears one game's rolls (its key and name), keeping the others */
  onClearGame?: (key: string, label: string) => void;
  /** The dice on the table now, for the fair-dice marks */
  dice?: DiceData[];
  rpgMode?: boolean;
  modifier?: number;
  rollAdvantage?: RollAdvantageMode;
  /** A tapped row: put that roll's dice back out, or a typed roll back in the box */
  onReuse?: (roll: RollHistoryItem) => void;
  /** Erase all, once asked in the Stats tab: takes everything off this phone and reloads */
  onEraseEverything?: () => void;
  /** Opens Recently deleted; left out while no cleared rolls wait there */
  onOpenDeleted?: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen,
  onClose,
  rollHistory,
  onClearHistory,
  onClearGame,
  dice = [],
  rpgMode = false,
  modifier = 0,
  rollAdvantage = 'normal',
  onReuse,
  onEraseEverything,
  onOpenDeleted,
}) => {
  // History by game (owner, 2026-11-05): Frequency counts the game on the table
  // now, with chips for the last few games before it and All
  const currentKey = gameKeyFor(dice);
  const groups = React.useMemo(() => (isOpen ? recentGroups(rollHistory, currentKey) : []), [isOpen, rollHistory, currentKey]);
  const [picked, setPicked] = React.useState<string | null>(null);
  const shownKey = picked === 'all' || groups.length === 0
    ? null
    : groups.some(g => g.key === picked) ? picked : groups[0].key;
  const onCurrent = groups.length === 0 || shownKey === currentKey;

  // The chart counts whole-set rolls only; a die rolled on its own stays in the log
  const counted = rollHistory.filter(item => !item.single && (shownKey === null || gameKeyOf(item) === shownKey));
  const counts = new Map<number, number>();
  counted.forEach(item => counts.set(item.total, (counts.get(item.total) ?? 0) + 1));

  // Fair-dice marks: the count each total would get, on average, from fair
  // dice like the ones on the table now. Worked out only while History is
  // open, and only again when the dice or settings change. Another game's
  // rolls get no marks, since its dice are not on the table to work them out.
  const odds = React.useMemo(
    () => (isOpen ? fairOdds(dice, rpgMode, modifier, rollAdvantage) : new Map<number, number>()),
    [isOpen, dice, rpgMode, modifier, rollAdvantage],
  );
  const rows = luckRows(counts, onCurrent ? odds : new Map<number, number>(), counted.length);
  const scale = Math.max(1, ...rows.map(r => Math.max(r.count, r.fair)));
  const showFair = odds.size > 0 && onCurrent;
  // Only worth a line when a total is at least one roll away from fair: it
  // used to say "furthest from fair" of a count that matched (fresh-eyes review 2026-12-22)
  const furthest = showFair && counted.length >= 3 ? furthestFromFair(rows) : null;
  const odd = furthest && Math.abs(furthest.count - furthest.fair) >= 1 ? furthest : null;
  // Dice with words and no numbers on them have no total to count: every
  // roll was "Total 0" (fresh-eyes review 2026-12-22)
  // (whatever the RPG modifier adds)
  const noNumbers = onCurrent && dice.length > 0
    && dice.every(d => d.customFaces.length > 0 && d.customFaces.every(f => faceNumericValue(f) === 0));
  const nowSet = luckSet(dice, rpgMode, modifier, rollAdvantage);
  const diceChanged = showFair && counted.some(item => item.set !== undefined && item.set !== nowSet);
  const times = (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`;

  // History and Frequency as tabs by the close button (owner, 2026-11-05)
  // Stats is the third tab (owner's trim pass, 2026-11-24), once Usage stats in the menu
  const [tab, setTab] = React.useState<'history' | 'frequency' | 'stats'>('history');
  // Erase everything's question while asking; its panel takes the dialog's place
  const [asking, setAsking] = React.useState<string | null>(null);
  const eraseButton = React.useRef<HTMLButtonElement>(null);
  const backToErase = React.useRef(false);
  React.useEffect(() => {
    if (asking === null && backToErase.current) { backToErase.current = false; eraseButton.current?.focus(); }
  }, [asking]);
  // Each opening starts on History, wherever it was left
  const [wasOpen, setWasOpen] = React.useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) { setTab('history'); setPicked(null); }
    setAsking(null);
  }
  const currentLabel = currentKey ? groupLabel(rollHistory, currentKey) : '';
  const currentHasRolls = groups.some(g => g.key === currentKey);
  // A line at the top of each run of rolls from one game, once more than one
  // game is in the log: "Catan · from 3:42 PM"
  // Worked out once per change to the log, and only while History is open
  const runStarts = React.useMemo(() => {
    const starts = new Map<string, string>();
    if (!isOpen) return starts;
    const keys = rollHistory.map(gameKeyOf);
    if (new Set(keys.filter(Boolean)).size < 2) return starts;
    // Each game's name, from its newest roll that recorded one
    const names = new Map<string, string>();
    rollHistory.forEach((item, k) => { const key = keys[k]; if (key && item.game && !names.has(key)) names.set(key, item.game); });
    let i = 0;
    while (i < rollHistory.length) {
      const key = keys[i];
      if (!key) { i++; continue; }
      // The run: this roll and the older ones of the same game, singles in between included
      let j = i;
      let oldest = i;
      // Two games with the same dice are two runs
      let name = rollHistory[i].game;
      while (j < rollHistory.length && (keys[j] === key || keys[j] === null)) {
        const game = keys[j] === key ? rollHistory[j].game : undefined;
        if (game && name && game !== name) break;
        name ??= game;
        if (keys[j] === key) oldest = j;
        j++;
      }
      const from = rollHistory[oldest].at;
      starts.set(rollHistory[i].id, `${name ?? names.get(key) ?? diceSummary(key)}${from ? ` · from ${startedAt(from)}` : ''}`);
      i = oldest + 1;
    }
    return starts;
  }, [isOpen, rollHistory]);
  const tabsId = React.useId();
  // Which rows can be tapped, worked out once per change to the log
  const reusable = React.useMemo(
    () => new Set(isOpen && onReuse ? rollHistory.filter(canReuse).map(r => r.id) : []),
    [isOpen, onReuse, rollHistory],
  );
  const tabsHeader = (
    <div className={tabStyles.tabs} role="tablist" aria-label="History">
      {([['history', 'History'], ['frequency', 'Frequency'], ['stats', 'Stats']] as const).map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          id={`${tabsId}-tab-${key}`}
          aria-selected={tab === key}
          aria-controls={`${tabsId}-panel-${key}`}
          className={`${tabStyles.tab} ${tab === key ? tabStyles.tabActive : ''}`}
          onClick={() => setTab(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );

  const deletedButton = onOpenDeleted && (
    <button className={`md-button md-button-surface ${modalStyles.deletedLink}`} onClick={onOpenDeleted}>
      Recently deleted
    </button>
  );

  if (asking !== null) {
    // Only Not now, Erase all and the dialog's × can be reached while it asks
    return (
      <Modal isOpen={isOpen} onClose={onClose} title="History" notice="none">
        <EraseAsk
          question={asking}
          onErase={() => onEraseEverything?.()}
          onCancel={() => { backToErase.current = true; setAsking(null); }}
        />
      </Modal>
    );
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="History" header={tabsHeader} steady>
      {tab !== 'stats' && rollHistory.length === 0 ? (
        <div className={modalStyles.emptyHistory}>
          <p>No rolls yet. Tap Roll to start.</p>
          {deletedButton}
        </div>
      ) : (
        <div
          role="tabpanel"
          id={`${tabsId}-panel-${tab}`}
          aria-labelledby={`${tabsId}-tab-${tab}`}
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          {tab === 'history' && (<>
            {/* Clear History sits at the top, where it is seen without scrolling (owner, 2026-11-02) */}
            <div className={modalStyles.sectionHeaderRow} style={{ borderTop: 'none', paddingTop: 0, justifyContent: 'flex-end' }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {/* One game's rolls go, the others stay (owner, 2026-11-05) */}
                {onClearGame && currentKey && currentHasRolls && groups.length > 1 && (
                  <button className="md-button md-button-surface md-button-compact" onClick={() => onClearGame(currentKey, currentLabel)}>
                    Clear {currentLabel}
                  </button>
                )}
                <button className="md-button md-button-surface md-button-compact" onClick={onClearHistory}>
                  Clear History
                </button>
              </div>
            </div>
            <div className={styles.historyList}>
              <h3 className={modalStyles.sectionHeader}>Rolls ({rollHistory.length})</h3>
              {reusable.size > 0 && (<>
                <p id={`${tabsId}-reuse`} className={modalStyles.toggleDesc} style={{ margin: '0 0 4px' }}>Tap a roll to load its dice</p>
                <span id={`${tabsId}-retype`} className={styles.srOnly}>Puts this typed roll back in the roll box.</span>
              </>)}
              {rollHistory.map((roll, i) => (
                <React.Fragment key={roll.id}>
                {runStarts.get(roll.id) && (
                  <div className={modalStyles.gameDivider} data-testid="game-divider">
                    {runStarts.get(roll.id)}
                  </div>
                )}
                {(() => {
                  const rowStyle = { borderLeft: roll.isTargetHit ? '4px solid var(--color-gold)' : 'none' };
                  // Spans, so the row is valid inside a button; the grid lays them out
                  const body = (<>
                    <span className={styles.historyIndex}>
                      Roll {rollHistory.length - i}
                      {historySubtitle(roll) && <span className={styles.historySub}>{historySubtitle(roll)}</span>}
                    </span>
                    {/* Small dice in each die's color (owner, 2026-11-07); a
                        screen reader hears the full lines instead */}
                    <span className={styles.historyDetails}>
                      <span className={styles.historyTiles} aria-hidden="true">
                        {historyTiles(roll).map((t, k) => (
                          <span
                            key={k}
                            className={`${styles.historyTile} ${t.dropped ? styles.historyTileDropped : ''}`}
                            style={{ background: t.color, color: getContrastColor(t.color) }}
                          >
                            {t.face}
                          </span>
                        ))}
                      </span>
                      <span className={styles.srOnly}>{roll.details.join(', ')}</span>
                    </span>
                    <span className={styles.historyTotal}>
                      {!hasNoTotal(roll) && <><span className={styles.srOnly}>Total </span>{roll.total}</>}
                      {roll.modifier !== undefined && roll.modifier !== 0 && (
                        <span className={styles.historyMath}>{roll.total - roll.modifier} {roll.modifier > 0 ? '+' : '−'} {Math.abs(roll.modifier)}</span>
                      )}
                      {roll.isTargetHit && <span className={styles.historyMath} style={{ color: 'var(--color-gold-ink)' }}>🎯 Target hit</span>}
                    </span>
                  </>);
                  // Each row is a button that puts its dice back out (owner, 2026-11-07)
                  return reusable.has(roll.id) ? (
                    <button
                      type="button"
                      className={`${styles.historyItem} ${styles.historyReuse}`}
                      style={rowStyle}
                      onClick={() => onReuse?.(roll)}
                      aria-describedby={`${tabsId}-${roll.typed ? 'retype' : 'reuse'}`}
                    >
                      {body}
                    </button>
                  ) : (
                    <div className={styles.historyItem} style={rowStyle}>{body}</div>
                  );
                })()}
                </React.Fragment>
              ))}
            </div>
            {deletedButton}
          </>)}
          {tab === 'frequency' && (<>
            {/* Session Frequency Histogram */}
            <div>
              <h3 className={modalStyles.sectionHeaderFirst}>How often each total came up</h3>
              {groups.length > 1 && (
                <div className={modalStyles.gameChips} role="group" aria-label="Which game">
                  {groups.map(g => (
                    <button
                      key={g.key}
                      type="button"
                      className={modalStyles.gameChip}
                      aria-pressed={shownKey === g.key}
                      onClick={() => setPicked(g.key)}
                    >
                      {g.label}{g.key === currentKey ? ' (now)' : ''}
                    </button>
                  ))}
                  <button type="button" className={modalStyles.gameChip} aria-pressed={shownKey === null} onClick={() => setPicked('all')}>
                    All
                  </button>
                </div>
              )}
              {noNumbers ? (
                <p className={modalStyles.freqNote} data-testid="freq-no-numbers">
                  Dice with words have no total. See each roll in History.
                </p>
              ) : (
              <div className={modalStyles.freqCard}>
                {showFair && (
                  <p className={modalStyles.freqNote}>
                    <span className={modalStyles.freqFairKey} aria-hidden="true" /> marks what fair dice would give
                    {diceChanged ? ' with your dice now. They changed since some of these rolls' : ''}.
                  </p>
                )}
                {odd && (
                  <p className={modalStyles.freqNote} data-furthest={odd.total}>
                    Furthest from fair: {odd.total} came up {times(odd.count)}. Fair dice would give about {Math.round(odd.fair * 10) / 10}.
                  </p>
                )}
                {rows.map(row => (
                  <div key={row.total} className={modalStyles.freqRow}>
                    <span className={modalStyles.freqLabel}>
                      Total {row.total}:
                    </span>
                    <div className={modalStyles.freqBarContainer}>
                      <div
                        className={modalStyles.freqBarFill}
                        style={{ width: `${(row.count / scale) * 100}%` }}
                      />
                      {showFair && row.fair > 0 && (
                        <div
                          className={modalStyles.freqFairMark}
                          style={{ left: `${(row.fair / scale) * 100}%` }}
                          data-fair={row.fair.toFixed(2)}
                          title={`Fair dice: about ${Math.round(row.fair * 10) / 10}`}
                        />
                      )}
                    </div>
                    <span className={modalStyles.freqCount}>
                      {row.count}x
                    </span>
                  </div>
                ))}
              </div>
              )}
            </div>

          </>)}
          {tab === 'stats' && (
            <StatsPanel onAskErase={onEraseEverything ? setAsking : undefined} eraseRef={eraseButton} />
          )}
        </div>
      )}
    </Modal>
  );
};
