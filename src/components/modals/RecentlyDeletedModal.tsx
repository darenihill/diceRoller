import React from 'react';
import { Modal } from '../Modal';
import { deletedName, timeAgo, DELETED_FROM, KEEP_DAYS, type DeletedItem } from '../../utils/recentlyDeleted';
import modalStyles from './Modals.module.css';

interface RecentlyDeletedModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: DeletedItem[];
  onRestore: (item: DeletedItem) => void;
}

const Rows: React.FC<Pick<RecentlyDeletedModalProps, 'items' | 'onRestore'>> = ({ items, onRestore }) => {
  // Drawn afresh each time the dialog opens, so the ages are as of then
  const [now] = React.useState(() => Date.now());
  return (
    <ul className={modalStyles.deletedList}>
      {items.map(item => (
        <li key={item.id} className={modalStyles.deletedRow}>
          <span className={modalStyles.deletedText}>
            <span className={modalStyles.deletedName}>{deletedName(item)}</span>
            <span className={modalStyles.toggleDesc}>{DELETED_FROM[item.kind]} · {timeAgo(item.at, now)}</span>
          </span>
          <button className="md-button md-button-surface" onClick={() => onRestore(item)} aria-label={`Restore ${deletedName(item)}`}>
            Restore
          </button>
        </li>
      ))}
    </ul>
  );
};

/** What was deleted in the last 30 days, each with Restore (app standard 2) */
export const RecentlyDeletedModal: React.FC<RecentlyDeletedModalProps> = ({ isOpen, onClose, items, onRestore }) => (
  <Modal isOpen={isOpen} onClose={onClose} title="Recently deleted">
    <p className={modalStyles.toggleDesc} style={{ margin: 0 }}>
      {items.length === 0
        ? `Nothing here. What you delete, clear or replace waits here for ${KEEP_DAYS} days.`
        : `Kept for ${KEEP_DAYS} days, then gone for good.`}
    </p>
    {items.length > 0 && <Rows items={items} onRestore={onRestore} />}
  </Modal>
);
