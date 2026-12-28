import React from 'react';
import { Modal } from '../Modal';
import { dicePresets } from '../../utils/presets';
import type { DiceData, DiceConfig } from '../../types';
import { Trash2, FileDown, FileUp, ArchiveRestore } from 'lucide-react';
import styles from '../../App.module.css';
import modalStyles from './Modals.module.css';

interface SetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedConfigs: Record<string, DiceConfig>;
  onLoadSet: (config: Partial<DiceData>[], name: string) => void;
  onDeleteConfig: (name: string) => void;
  onExportBackup: () => void;
  onImportBackup: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Opens Recently deleted; left out while nothing waits there */
  onOpenDeleted?: () => void;
  /** The names of games that just came back, lit up for a moment */
  lit?: string[];
}

export const SetsModal: React.FC<SetsModalProps> = ({
  isOpen,
  onClose,
  savedConfigs,
  onLoadSet,
  onDeleteConfig,
  onExportBackup,
  onImportBackup,
  onOpenDeleted,
  lit = [],
}) => {
  const userSaves = Object.values(savedConfigs).filter(c => c.name !== 'systemAutosave');

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Games">
      <div className={styles.setsContainer}>
        {/* A returning player usually wants their own set, so saves come first. */}
        {userSaves.length > 0 && (
          <>
            <h3 className={modalStyles.sectionHeaderFirst}>Your games</h3>
            <div className={`${styles.setsGrid} ${styles.savesGrid}`}>
              {userSaves.map((config) => (
                <div key={config.name} className={`md-card ${styles.setCard} ${styles.saveCard} ${lit.includes(config.name) ? 'just-back' : ''}`}>
                  <button className={styles.saveCardBtn} onClick={() => onLoadSet(config.config, config.name)}>
                    {config.name}
                  </button>
                  <button className={`md-icon-button ${styles.saveCardBin}`} onClick={(e) => { e.stopPropagation(); onDeleteConfig(config.name); }} aria-label={`Delete ${config.name}`} title={`Delete ${config.name}`}>
                    <Trash2 size={16} color="var(--md-sys-color-error)" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        <h3 className={userSaves.length > 0 ? modalStyles.sectionHeader : modalStyles.sectionHeaderFirst}>Popular games</h3>
        <div className={styles.setsGrid}>
          {dicePresets.map((preset) => (
            <button key={preset.name} className={`md-card ${styles.setCard}`} onClick={() => onLoadSet(preset.dice, preset.name)}>
              {preset.name}
            </button>
          ))}
        </div>

        <h3 className={modalStyles.sectionHeader}>Backup</h3>
        <div className={styles.setsGrid}>
          <button className={`md-card ${styles.setCard} ${modalStyles.iconCard}`} onClick={onExportBackup} title="Export games & settings to a backup file">
            <FileDown size={20} />
            <span>Export backup</span>
          </button>
          <button className={`md-card ${styles.setCard} ${modalStyles.iconCard}`} onClick={() => document.getElementById('import-backup-input-modal')?.click()} title="Import games & settings from a backup file">
            <FileUp size={20} />
            <span>Import backup</span>
          </button>
          <input 
            type="file" 
            id="import-backup-input-modal" 
            accept=".json" 
            onChange={onImportBackup} 
            style={{ display: 'none' }} 
          />
        </div>
        {onOpenDeleted && (
          <button className={`md-card ${styles.setCard} ${styles.deletedCard} ${modalStyles.iconCard}`} onClick={onOpenDeleted}>
            <ArchiveRestore size={20} aria-hidden="true" />
            <span>Recently deleted</span>
          </button>
        )}
      </div>
    </Modal>
  );
};
