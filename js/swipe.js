// Pull the card down to close it, and swipe a page away from the left edge to go back.
const SLOP = 8;          // px before it counts as a swipe and not as a tap
const FAR_ENOUGH = 90;   // px
const FAST_ENOUGH = 0.5; // px per ms

export function swipeDown(element, onClose) {
  let from = null; // { x, y, at, pulling }

  element.addEventListener('touchstart', (event) => {
    const list = event.target.closest('.card-list');
    const { clientX: x, clientY: y } = event.touches[0];
    from = event.touches.length > 1 || list?.scrollTop > 0 || element.scrollTop > 0 ? null : { x, y, at: event.timeStamp, pulling: false };
  }, { passive: true });

  element.addEventListener('touchmove', (event) => {
    if (!from) return;
    const { clientX, clientY } = event.touches[0];
    const down = clientY - from.y;
    if (!from.pulling) {
      const sideways = Math.abs(clientX - from.x) > Math.max(SLOP, Math.abs(down));
      if (down < -SLOP || sideways || !event.cancelable) { from = null; return; } // scrolling
      if (down < SLOP) return;
      from.pulling = true;
      element.classList.add('pulling');
    }
    if (event.cancelable) event.preventDefault(); // also means: no tap on the button under my finger
    element.style.transform = `translateY(${Math.max(0, down - SLOP)}px)`;
  }, { passive: false });

  const release = (event) => {
    if (from?.pulling) {
      const down = event.changedTouches[0].clientY - from.y;
      const speed = down / Math.max(1, event.timeStamp - from.at);
      element.classList.remove('pulling');
      element.style.transform = '';
      if (event.type === 'touchend' && (down > FAR_ENOUGH || (down > 30 && speed > FAST_ENOUGH))) onClose();
    }
    from = null;
  };
  element.addEventListener('touchend', release);
  element.addEventListener('touchcancel', release);
}

// `onBack(from)` when it was far or fast enough, with how many px the page has moved already. It stays there until onBack moves
// it, or puts it back.
const EDGE = 28; // px from the left where it can begin
export function swipeBack(element, onBack) {
  let from = null;
  element.addEventListener('touchstart', (event) => {
    const { clientX: x, clientY: y } = event.touches[0];
    from = event.touches.length > 1 || x - element.getBoundingClientRect().left > EDGE ? null : { x, y, at: event.timeStamp, pulling: false };
  }, { passive: true });
  element.addEventListener('touchmove', (event) => {
    if (!from) return;
    const { clientX, clientY } = event.touches[0];
    const right = clientX - from.x;
    if (!from.pulling) {
      if (right < -SLOP || Math.abs(clientY - from.y) > Math.max(SLOP, right) || !event.cancelable) { from = null; return; } // scrolling
      if (right < SLOP) return;
      from.pulling = true;
    }
    if (event.cancelable) event.preventDefault();
    element.style.transform = `translateX(${Math.max(0, right - SLOP)}px)`;
  }, { passive: false });
  const release = (event) => {
    if (from?.pulling) {
      const right = event.changedTouches[0].clientX - from.x;
      const speed = right / Math.max(1, event.timeStamp - from.at);
      element.style.transform = '';
      if (event.type === 'touchend' && (right > FAR_ENOUGH || (right > 30 && speed > FAST_ENOUGH))) onBack(Math.max(0, right - SLOP));
    }
    from = null;
  };
  element.addEventListener('touchend', release);
  element.addEventListener('touchcancel', release);
}
