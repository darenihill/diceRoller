import React, { useEffect, useRef, useState } from 'react';
import { DiceSettingsModal } from '../components/DiceSettingsModal';
import { DialogNoticeContext } from '../components/dialogNoticeContext';
import { UndoBar } from '../components/UndoBar';
import { useUndo } from '../hooks/useUndo';
import type { DiceData } from '../types';

/** Die settings with the app's Undo bar and messages, wired as App wires them */
export const FacesHarness: React.FC<{ start: DiceData; onChange: (die: DiceData) => void }> = ({ start, onChange }) => {
  const [die, setDie] = useState(start);
  const latest = useRef(die);
  useEffect(() => { latest.current = die; onChange(die); }, [die, onChange]);
  const [said, setSaid] = useState('');
  const { offer, offerUndo, runUndo, dismiss, pause, resume, paused } = useUndo();
  const notice = offer
    ? <UndoBar offer={offer} windowMs={7000} paused={paused} onUndo={runUndo} onDismiss={dismiss} onPause={pause} onResume={resume} />
    : said ? <div role="status">{said}</div> : null;
  return (
    <DialogNoticeContext.Provider value={notice}>
      <DiceSettingsModal
        dice={die}
        allDice={[die]}
        isOpen
        onClose={() => {}}
        onUpdate={(_id, u) => { if (u.customFaces) dismiss(); setDie(d => ({ ...d, ...u })); }}
        onRemove={() => {}}
        onClone={() => {}}
        onNote={(text, revert) => (revert
          ? offerUndo(text, () => setDie({ ...latest.current, ...revert(latest.current) }), { kind: 'faces' })
          : setSaid(text))}
        noteUp={offer?.kind === 'faces'}
      />
    </DialogNoticeContext.Provider>
  );
};
