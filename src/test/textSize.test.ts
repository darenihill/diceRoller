import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// Words in the menu, the dice settings, Help and the other windows follow the browser's text size
const files = [
  'src/components/SidebarMenu.module.css',
  'src/components/Modal.module.css',
  'src/components/modals/Modals.module.css',
  'src/components/DiceSettingsModal.module.css',
  'src/components/modals/HelpModal.tsx',
  'src/components/modals/HistoryModal.tsx',
];

describe('Text that follows the browser text size', () => {
  it.each(files)('%s has no fixed text sizes', (file) => {
    const text = readFileSync(file, 'utf8');
    expect(text).not.toMatch(/font-size:\s*\d+(\.\d+)?px/);
    expect(text).not.toMatch(/fontSize:\s*\d/);
  });

  // The shared button and a game's button stayed small in a window whose other
  // words had grown (review 2026-12-25)
  it.each([
    ['src/index.css', '.md-button {'],
    ['src/index.css', '.md-button-compact {'],
    ['src/App.module.css', '.setsGrid .setCard {'],
    ['src/App.module.css', '.historyTile {'],
    ['src/App.module.css', '.dialogToast {'],
  ])('%s %s follows it too', (file, rule) => {
    const css = readFileSync(file, 'utf8');
    const at = css.indexOf(rule);
    expect(at).toBeGreaterThan(-1);
    expect(css.slice(at, css.indexOf('}', at))).toMatch(/font-size:\s*(min\()?[\d.]+rem/);
  });

  // Two to a row cut "Warhammer 40k" at double text size on a phone
  it.each(['src/App.module.css', 'src/components/modals/CustomizeModal.tsx'])('%s drops to one card a row when words need it', (file) => {
    expect(readFileSync(file, 'utf8')).toMatch(/repeat\(auto-fill, minmax\(min\(100%, max\(5\.5rem, calc\(50% - \dpx\)\)\), 1fr\)\)/);
  });
});

describe('Windows on every theme (review 2026-12-25)', () => {
  it('typed text uses the app font', () => {
    expect(readFileSync('src/index.css', 'utf8')).toMatch(/input,\ntextarea,\nselect \{\n\s*font-family: inherit;/);
  });

  // White at a few percent shows on dark themes only
  it.each([
    'src/components/DiceSettingsModal.module.css',
    'src/components/ActionBar.module.css',
    'src/components/modals/Modals.module.css',
  ])('%s draws no edge or track in see-through white', (file) => {
    const css = readFileSync(file, 'utf8').replace(/var\([^()]*(\([^()]*\))?[^()]*\)/g, '');
    expect(css).not.toMatch(/rgba\(255, 255, 255/);
  });
});
