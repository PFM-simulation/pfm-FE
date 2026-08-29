// Minimal modal dialog helper.
import { clear } from './dom.js';

export function openModal(title, bodyChildren, opts = {}) {
  const root = document.getElementById('modal-root');
  clear(root);
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const dialog = document.createElement('div');
  dialog.className = 'modal-dialog';
  if (opts.wide) dialog.classList.add('modal-wide');

  const header = document.createElement('div');
  header.className = 'modal-header';
  header.textContent = title;
  const closeBtn = document.createElement('button');
  closeBtn.textContent = '×';
  closeBtn.className = 'modal-close';
  closeBtn.addEventListener('click', () => closeModal());
  header.appendChild(closeBtn);

  const body = document.createElement('div');
  body.className = 'modal-body';
  for (const child of [].concat(bodyChildren)) body.appendChild(child);

  dialog.appendChild(header);
  dialog.appendChild(body);
  overlay.appendChild(dialog);
  overlay.addEventListener('click', (e) => { if (e.target === overlay && !opts.persistent) closeModal(); });
  root.appendChild(overlay);
  return { overlay, dialog, body };
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  clear(root);
}
