import React, { useContext } from 'react';
import { useIsPresent } from 'framer-motion';
import { DialogNoticeContext } from './dialogNoticeContext';
import styles from './Modal.module.css';

/**
 * Where the Undo bar and messages show while a dialog is open: inside it,
 * just above its buttons (app standard 2, Daren 2026-12-21). Modal puts one at
 * its bottom edge; a dialog with buttons there places its own above them. A
 * dialog on its way out shows none, so the bar is never in two places.
 */
export const DialogNotice: React.FC = () => {
  const notice = useContext(DialogNoticeContext);
  const present = useIsPresent();
  return notice && present ? <div className={styles.notice} data-dialog-notice="">{notice}</div> : null;
};
