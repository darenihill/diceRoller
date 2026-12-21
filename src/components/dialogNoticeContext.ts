import { createContext } from 'react';

/** The Undo bar or message to show inside the open dialog, or null */
export const DialogNoticeContext = createContext<React.ReactNode>(null);
