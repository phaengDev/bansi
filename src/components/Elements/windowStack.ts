import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

/**
 * Stacking order shared by every floating layer on the desktop — each <AppWindow> and the AI assistant panel:
 * clicking one (or opening/restoring it) moves it in front of the others, so whichever was clicked last is on top.
 *
 * The band is deliberately bounded rather than an ever-climbing counter — anything the app layers
 * *above* its windows sits just overhead (on the Life desktop the Start menu is at 20 and the taskbar
 * at 30), so an unbounded counter would eventually push a window over the top of them.
 */
export const Z_BASE = 12;
const Z_CEILING = 19;

/** `shown` = on screen now (open and not minimized) — only those count when asking who is in front. */
export type StackEntry = { z: number; shown: boolean; apply: (z: number) => void };

const stack = new Set<StackEntry>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

/** Moves `entry` in front of every other layer, renumbering if the band would overflow. */
const raiseToFront = (entry: StackEntry) => {
  const others = [...stack].filter((item) => item !== entry);
  const highest = others.reduce((max, item) => Math.max(max, item.z), Z_BASE);
  if (entry.z > highest) return;

  if (highest < Z_CEILING) {
    entry.z = highest + 1;
  } else {
    // Squash everyone back down to the base, keeping the order they are already in.
    others
      .sort((a, b) => a.z - b.z)
      .forEach((item, index) => {
        item.z = Math.min(Z_BASE + index, Z_CEILING - 1);
        item.apply(item.z);
      });
    entry.z = Z_CEILING;
  }
  entry.apply(entry.z);
  changed();
};

/** True when `entry` is on screen and no other shown layer is above it. */
const isFront = (entry: StackEntry) =>
  entry.shown && [...stack].every((item) => item === entry || !item.shown || item.z < entry.z);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const noSubscribe = () => () => {};
const notFront = () => false;

/**
 * Joins the shared stack while mounted: the layer's z-index, a function that lifts it to the front, and
 * (with `watchFront`) whether it is the front-most shown layer — re-rendering when that changes.
 */
export const useStackLayer = (shown: boolean, watchFront = false) => {
  const [zIndex, setZIndex] = useState(Z_BASE);
  const entryRef = useRef<StackEntry>({ z: Z_BASE, shown, apply: setZIndex });

  useLayoutEffect(() => {
    const entry = entryRef.current;
    stack.add(entry);
    return () => {
      stack.delete(entry);
      changed();
    };
  }, []);

  // Before paint, so a layer that just opened never shows a frame of being "behind".
  useLayoutEffect(() => {
    entryRef.current.shown = shown;
    changed();
  }, [shown]);

  /** No-op when the layer is already the front-most. */
  const bringToFront = useCallback(() => raiseToFront(entryRef.current), []);
  /** Front-most right now — for event handlers (e.g. a key press) that should only act on the top layer. */
  const isFrontNow = useCallback(() => isFront(entryRef.current), []);
  const front = useSyncExternalStore(watchFront ? subscribe : noSubscribe, watchFront ? isFrontNow : notFront);

  return { zIndex, bringToFront, isFrontNow, front };
};
