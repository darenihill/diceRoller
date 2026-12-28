import React from 'react';
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import App from '../App';
import { SidebarMenu } from '../components/SidebarMenu';

// Owner, 2026-11-07 (way A): on a phone each menu group shows a word and a tint.
// Owner, 2026-11-10: the circle, square and triangle beside the headings came out.
const a = vi.fn();
const menu = () => render(<SidebarMenu isOpen onToggle={a} onDonate={a} onIdeas={a} onHelp={a} onHistory={a} onSets={a} onCustomize={a} onDeleteAll={a} onSave={a} onShare={a} onSetDefault={a} rpgMode={false} onToggleRpgMode={a} tableView={false} onToggleTableView={a} soundEnabled={false} onToggleSound={a} />);

describe('menu groups on a phone', () => {
  it('each group has its heading word and no shape mark', () => {
    menu();
    for (const name of ['App', 'Settings', 'Saves']) {
      const heading = screen.getByText(name);
      expect(heading.querySelector('[aria-hidden="true"]')).toBeNull();
    }
  });

  it('phones show the headings instead of hiding them, and tint each row', () => {
    const css = readFileSync('src/components/SidebarMenu.module.css', 'utf8');
    const phone = css.slice(css.indexOf('@media (max-width: 468px)'));
    expect(phone).not.toMatch(/\.menuColumnHeader\s*\{[^}]*display:\s*none/);
    expect(phone).toMatch(/\.menuColumnHeader\s*\{[^}]*grid-column:\s*1 \/ -1/);
    expect(phone).toMatch(/\.menuColumn \.menuItem\s*\{[^}]*var\(--group\)/);
  });

  it('the three colors are the colorblind-safe set, with no shapes', () => {
    const css = readFileSync('src/components/SidebarMenu.module.css', 'utf8');
    expect(css).toMatch(/--group-settings:\s*#E69F00/);
    expect(css).toMatch(/--group-saves:\s*#CC79A7/);
    expect(css).not.toMatch(/groupMark/);
  });
});

// On a phone held sideways the top row was off the screen (review 2026-12-27)
it('the menu never grows past the top of the screen, and opens beside its button on a short one', () => {
  const css = readFileSync('src/components/SidebarMenu.module.css', 'utf8');
  expect(css).toMatch(/\.menu \{[^}]*max-height: calc\(100dvh - 112px\);\s*overflow-y: auto;/);
  expect(css).toMatch(/\(min-width: 469px\) and \(max-height: 500px\) \{\s*\.menu \{\s*bottom: 8px;\s*left: calc\(104px/);
});

// Owner, 2026-12-21: three tiles beside two groups of four looked wrong
describe('the menu holds four tiles in each group', () => {
  it('App, Settings and Saves have four each', () => {
    menu();
    for (const name of ['App', 'Settings', 'Saves']) {
      const group = screen.getByText(name).parentElement as HTMLElement;
      expect(within(group).getAllByRole('button'), name).toHaveLength(4);
    }
  });

  it('Sound is in the menu only, flips there and is kept', () => {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    localStorage.clear();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const sound = screen.getByRole('button', { name: 'Sound' });
    expect(sound).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(sound);
    expect(screen.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('soundEnabled')).toBe('true');
    fireEvent.click(screen.getByText('Customize'));
    const dialog = screen.getByRole('dialog', { name: 'Customize' });
    expect(within(dialog).getByRole('button', { name: 'Shake to roll' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /sound/i })).toBeNull();
  });
});
