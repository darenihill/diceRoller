import React from 'react';

const GAP = 8;

/**
 * A short message such as "Saved Sword". With the Undo bar or the storage
 * message up (`aboveBar`), it sits above it: on the main screen both hang from
 * the bottom of the window, so this one is lifted by the height of the bar,
 * which comes right after it. In a dialog they sit one under the other
 * already, and only need the gap.
 */
export const Message: React.FC<{ className: string; aboveBar: boolean; children: React.ReactNode }> = ({ className, aboveBar, children }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const [lift, setLift] = React.useState(0);
  // After every render: one bar can take the place of another while this is up
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setLift with the same number renders nothing more, so it can't loop
  React.useLayoutEffect(() => {
    const el = ref.current;
    const bar = aboveBar ? el?.nextElementSibling : null;
    if (!el || !(bar instanceof HTMLElement)) { setLift(0); return; }
    const measure = () => setLift(getComputedStyle(el).position === 'fixed' ? bar.offsetHeight + GAP : GAP);
    measure();
    // Turning the phone or a new text size changes the bar's height
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(bar);
    return () => ro.disconnect();
  });
  // role="status" so a screen reader hears "Saved" and the rest, as it does the Undo offer
  return <div ref={ref} className={className} style={lift ? { marginBottom: lift } : undefined} role="status">{children}</div>;
};
