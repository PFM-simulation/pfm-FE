// Tiny DOM-building helpers used throughout the tab renderers.

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null) node.setAttribute(k, v);
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

// Setting .value programmatically (not by the user typing) can leave a text
// input's internal scroll position/caret in a state where the new text isn't
// actually painted until something -- a hover, a focus -- forces the browser
// to recompute it. Resetting scrollLeft and the selection range immediately
// after the assignment forces that repaint up front instead.
export function setInputValue(inputEl, value) {
  inputEl.value = value;
  inputEl.scrollLeft = 0;
  try {
    inputEl.setSelectionRange(0, 0);
  } catch (e) {
    // Some input types (e.g. password) don't support setSelectionRange -- fine to skip.
  }
}

export function section(title, children) {
  const box = el('div', { class: 'section-box' });
  box.appendChild(el('div', { class: 'section-header', text: title }));
  const content = el('div', { class: 'section-content' }, children);
  box.appendChild(content);
  return box;
}

// A section whose body can be toggled open/closed by clicking the header.
// `expanded` is read once at build time (the caller owns the persisted
// boolean and re-renders on toggle, same pattern as the rest of the app).
export function collapsibleSection(title, children, expanded, onToggle) {
  const box = el('div', { class: 'section-box' });
  const header = el('div', { class: 'section-header collapsible', text: (expanded ? '▼ ' : '▶ ') + title });
  header.addEventListener('click', onToggle);
  box.appendChild(header);
  if (expanded) {
    box.appendChild(el('div', { class: 'section-content' }, children));
  }
  return box;
}

export function row(children) {
  return el('div', { class: 'field-row' }, children);
}

export function label(text) {
  return el('label', { text });
}

// Text input bound to a plain object[key] string value.
export function textInput(obj, key, opts = {}) {
  const input = el('input', {
    type: 'text',
    value: obj[key] !== undefined ? obj[key] : '',
    size: opts.size || 12,
  });
  input.addEventListener('input', () => {
    obj[key] = input.value;
    if (opts.onChange) opts.onChange(input.value);
  });
  return input;
}

// Text input bound to a dict-of-strings at obj[dictKey][entryKey].
export function dictTextInput(dict, entryKey, opts = {}) {
  const input = el('input', {
    type: 'text',
    value: dict[entryKey] !== undefined ? dict[entryKey] : (opts.defaultValue ?? ''),
    size: opts.size || 10,
  });
  input.addEventListener('input', () => {
    dict[entryKey] = input.value;
    if (opts.onChange) opts.onChange(input.value);
  });
  return input;
}

export function checkbox(obj, key, opts = {}) {
  const input = el('input', { type: 'checkbox' });
  input.checked = !!obj[key];
  input.addEventListener('change', () => {
    obj[key] = input.checked;
    if (opts.onChange) opts.onChange(input.checked);
  });
  return input;
}

export function select(obj, key, options, opts = {}) {
  const sel = el('select');
  for (const opt of options) {
    const value = typeof opt === 'string' ? opt : opt.value;
    const text = typeof opt === 'string' ? opt : opt.label;
    sel.appendChild(el('option', { value, text }));
  }
  sel.value = obj[key] !== undefined ? obj[key] : options[0];
  sel.addEventListener('change', () => {
    obj[key] = sel.value;
    if (opts.onChange) opts.onChange(sel.value);
  });
  return sel;
}

export function field(labelText, inputEl, hint) {
  const wrap = el('div', { class: 'field' });
  wrap.appendChild(el('label', { text: labelText }));
  wrap.appendChild(inputEl);
  if (hint) wrap.appendChild(el('span', { class: 'hint', text: hint }));
  return wrap;
}

export function button(text, onClick, opts = {}) {
  return el('button', { text, class: opts.class || '', onclick: onClick, type: 'button' });
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}
