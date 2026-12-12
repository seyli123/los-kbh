// Tagged template that escapes every value. Titles and tips will come from
// emails, so nothing reaches innerHTML unescaped unless it is wrapped in raw().
class Raw { constructor(value) { this.value = value; } }

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function toHtml(value) {
  if (value instanceof Raw) return value.value;
  if (Array.isArray(value)) return value.map(toHtml).join('');
  if (value === null || value === undefined || value === false) return '';
  return String(value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

export const raw = (value) => new Raw(value);
export const html = (strings, ...values) =>
  new Raw(strings.reduce((out, part, i) => out + toHtml(values[i - 1]) + part));
export const render = (element, content) => { element.innerHTML = toHtml(content); };
