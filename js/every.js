// Runs `work` every `ms` while the app is in front, and not at all behind it. Returns what stops it.
export function every(ms, work) {
  let timer = 0;
  const go = () => {
    clearInterval(timer);
    timer = document.hidden ? 0 : setInterval(work, ms);
  };
  document.addEventListener('visibilitychange', go);
  go();
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', go);
  };
}
