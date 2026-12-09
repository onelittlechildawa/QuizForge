import { escapeHtml } from './dom.js';

let popoverReadyPromise = null;

function ensurePopoverSupport() {
  if (popoverReadyPromise) return popoverReadyPromise;
  if (typeof HTMLElement !== 'undefined' && !Object.hasOwn(HTMLElement.prototype, 'popover')) {
    popoverReadyPromise = import('@oddbird/popover-polyfill').catch(() => {});
  } else {
    popoverReadyPromise = Promise.resolve();
  }
  return popoverReadyPromise;
}

function ensureToastRegion() {
  let region = document.querySelector('#qfToastRegion');
  if (!region) {
    region = document.createElement('div');
    region.id = 'qfToastRegion';
    region.className = 'toast-region';
    region.setAttribute('role', 'region');
    region.setAttribute('aria-label', '系统通知');
    document.body.appendChild(region);
  }

  let live = document.querySelector('#qfAriaLive');
  if (!live) {
    const label = document.createElement('p');
    label.className = 'sr-only';
    label.textContent = '系统通知播报';
    live = document.createElement('div');
    live.id = 'qfAriaLive';
    live.className = 'sr-only';
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    document.body.append(label, live);
  }

  return { region, live };
}

function announce(message) {
  if (typeof document.ariaNotify === 'function') {
    document.ariaNotify(message);
    return;
  }
  const { live } = ensureToastRegion();
  live.textContent = '';
  requestAnimationFrame(() => {
    live.textContent = message;
  });
}

let toastSeq = 0;

export async function showToast(message, { tone = 'info', duration = 3200 } = {}) {
  // Per Modern Web Guidance: do not surface background toasts while a modal dialog is open
  if (document.querySelector('dialog[open]')) {
    announce(message);
    return null;
  }

  await ensurePopoverSupport();
  const { region } = ensureToastRegion();

  const id = `qf-toast-${++toastSeq}`;
  const toast = document.createElement('div');
  toast.id = id;
  toast.className = `toast-item toast-${tone}`;
  toast.setAttribute('popover', 'manual');

  const toneIcon = tone === 'success' ? '✓' : tone === 'error' ? '!' : '✦';
  toast.innerHTML = `
    <span class="toast-badge" aria-hidden="true">${toneIcon}</span>
    <span class="toast-text">${escapeHtml(message)}</span>
    <button
      type="button"
      class="toast-close"
      popovertarget="${id}"
      popovertargetaction="hide"
      aria-label="关闭通知"
    >×</button>
  `;

  region.appendChild(toast);

  const reposition = () => {
    const active = [...region.querySelectorAll('.toast-item')];
    let offset = 20;
    for (let i = active.length - 1; i >= 0; i -= 1) {
      const el = active[i];
      el.style.setProperty('--toast-offset', `${offset}px`);
      offset += (el.offsetHeight || 48) + 10;
    }
  };

  const cleanup = () => {
    toast.remove();
    reposition();
  };

  let timer = null;
  const scheduleDismiss = () => {
    clearTimeout(timer);
    if (duration <= 0) return;
    timer = setTimeout(() => {
      if (toast.contains(document.activeElement)) {
        toast.addEventListener('focusout', () => scheduleDismiss(), { once: true });
        return;
      }
      try {
        toast.hidePopover?.();
      } catch {
        // Fallback cleanup below
      }
      setTimeout(cleanup, 240);
    }, duration);
  };

  toast.addEventListener('toggle', (event) => {
    if (event.newState === 'closed') {
      clearTimeout(timer);
      setTimeout(cleanup, 240);
    }
  });

  toast.querySelector('.toast-close')?.addEventListener('click', () => {
    clearTimeout(timer);
    const nextFocus = toast.previousElementSibling?.querySelector?.('.toast-close');
    try {
      toast.hidePopover?.();
    } catch {
      cleanup();
    }
    nextFocus?.focus();
  });

  try {
    toast.showPopover?.();
  } catch {
    toast.classList.add('is-fallback-open');
  }

  reposition();
  announce(message);
  scheduleDismiss();
  return toast;
}
