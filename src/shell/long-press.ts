import { useEffect } from 'react';

const HOLD = 520;
/** iPhones and iPads never tell a page that a finger rests on something. An iPad says it is a Mac. */
const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);

/** Opens the same menus as a right click when a finger is held, where the browser does not do it. */
export function useLongPress(): void {
  useEffect(() => {
    if (!isIos()) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let from = { x: 0, y: 0 };
    let opened = false;
    const stop = () => clearTimeout(timer);
    const down = (e: PointerEvent) => {
      stop();
      opened = false;
      const el = e.target as HTMLElement;
      // Text fields keep the menu of the phone for copy and paste.
      if (
        e.pointerType !== 'touch' ||
        !e.isPrimary ||
        el.closest('input, textarea, select, [contenteditable]')
      )
        return;
      from = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => {
        const menu = new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: from.x,
          clientY: from.y,
          button: 2,
        });
        // Something answered when it stopped the event.
        opened = !el.dispatchEvent(menu);
      }, HOLD);
    };
    const move = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 9) stop();
    };
    // Lifting the finger is not a tap on what is below the menu.
    const click = (e: MouseEvent) => {
      if (!opened || !e.isTrusted) return;
      opened = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const o = { capture: true };
    addEventListener('pointerdown', down, o);
    addEventListener('pointermove', move, o);
    addEventListener('pointerup', stop, o);
    addEventListener('pointercancel', stop, o);
    addEventListener('scroll', stop, o);
    addEventListener('click', click, o);
    return () => {
      stop();
      removeEventListener('pointerdown', down, o);
      removeEventListener('pointermove', move, o);
      removeEventListener('pointerup', stop, o);
      removeEventListener('pointercancel', stop, o);
      removeEventListener('scroll', stop, o);
      removeEventListener('click', click, o);
    };
  }, []);
}
