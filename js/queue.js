// The screens that can show when I open the app: one at a time, in one order, each after the one before is closed.
// app.js has the list (what is due, and how it shows and closes); the rules are here, without a screen, so they're
// easy to test.
//
// A step is { id, due, show, canShow, close, skip, after, quiet }:
//   due()        the keys of what there is to show, or [] when there is nothing. A key never shows twice in one opening
//   show(keys, { canSkip })
//   canShow()    whether nothing else is in the way now
//   isOpen()     whether it's on the screen
//   close()      closes it without counting as seen, for SKIP ALL
//   skip()       what else SKIP ALL does, for one that shouldn't come back at the next opening
//   after        not from opening the app: only once the others are done
//   quiet        doesn't count for SKIP ALL
import { html } from './html.js';

export const SKIP_FROM = 3; // this many due, and each has SKIP ALL
export const skipButton = html`<button type="button" class="skip-all" data-act="skip-all">Skip all</button>`;

export function createQueue(steps) {
  const seen = new Set(); // keys of this opening
  let shown = 0;          // screens of this run, until there is nothing left
  const left = (step) => step.due().filter((key) => !seen.has(key));
  const openers = steps.filter((step) => !step.after);
  const opened = () => steps.find((step) => step.isOpen());

  // Whether one is on the screen or waiting, so BOSS DEFEATED and MISSION COMPLETE have to wait
  const isWaiting = () => openers.some((step) => step.isOpen() || left(step).length > 0);

  return {
    isWaiting,
    // Call this whenever something closed, or something can be due
    next() {
      if (opened()) return;
      const due = openers.map((step) => ({ step, keys: left(step) })).filter(({ keys }) => keys.length);
      if (!due.length) {
        shown = 0;
        for (const step of steps.filter((s) => s.after)) {
          const keys = left(step);
          if (!keys.length || !step.canShow()) continue;
          keys.forEach((key) => seen.add(key));
          step.show(keys, { canSkip: false });
          return;
        }
        return;
      }
      const first = due.find(({ step }) => step.canShow());
      if (!first) return;
      const { step, keys } = first;
      const canSkip = shown + due.filter((d) => !d.step.quiet).length >= SKIP_FROM;
      if (!step.quiet) shown += 1;
      keys.forEach((key) => seen.add(key));
      step.show(keys, { canSkip });
    },
    // They come back the next time I open the app
    skipAll() {
      for (const step of openers) {
        const isOpen = step.isOpen();
        const keys = left(step);
        if (isOpen || keys.length) step.skip?.();
        keys.forEach((key) => seen.add(key));
        if (isOpen) step.close();
      }
      shown = 0;
    },
    // I opened the app, or came back to it
    begin() { seen.clear(); shown = 0; },
    // A new version reloads the app by itself. That isn't opening it.
    save: () => [...seen],
    restore(keys) { for (const key of Array.isArray(keys) ? keys : []) seen.add(key); },
  };
}
