// localStorage as JSON. In private mode, or when it's full, the app plays on without saving.
export function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
export function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not saved */ }
}
export function remove(key) {
  try { localStorage.removeItem(key); } catch { /* nothing to remove */ }
}
