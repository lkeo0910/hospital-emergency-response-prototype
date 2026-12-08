/**
 * Shared accessible UI rendering helpers (formatting UTC to hospital local time UTC+07:00,
 * semantic status badges with text + symbol, focus management, and safe HTML escaping).
 */

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatIctParts(utcIso) {
  const d = new Date(utcIso);
  if (Number.isNaN(d.getTime())) return null;
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return d.toISOString();
  }
}

/**
 * Formats UTC ISO-8601 string into Hospital Local Time (Asia/Ho_Chi_Minh, UTC+07:00).
 */
export function formatHospitalTime(utcIso) {
  if (!utcIso) return 'Unknown update time';
  const formatted = formatIctParts(utcIso);
  if (!formatted) return 'Invalid timestamp';
  return `${formatted} ICT (UTC+7)`;
}

/**
 * Formats UTC ISO-8601 string into short Hospital Local Time (DD MMM YYYY, HH:MM)
 * without repeating the ICT (UTC+7) suffix on every row.
 */
export function formatShortHospitalTime(utcIso) {
  if (!utcIso) return 'Unknown update time';
  const formatted = formatIctParts(utcIso);
  if (!formatted) return 'Invalid timestamp';
  return formatted;
}

export function toLocalDateTimeInputValue(utcIso) {
  if (!utcIso) return '';
  const d = new Date(utcIso);
  if (Number.isNaN(d.getTime())) return '';
  // Convert UTC to UTC+7 for datetime-local control
  const ictMs = d.getTime() + 7 * 3600000;
  const ict = new Date(ictMs);
  return ict.toISOString().slice(0, 16);
}

export function localInputToUtcIso(localVal) {
  if (!localVal) return null;
  // Interpret input as ICT (UTC+07:00)
  const d = new Date(`${localVal}:00+07:00`);
  if (Number.isNaN(d.getTime())) return localVal;
  return d.toISOString();
}

const ICONS = Object.freeze({
  'dot': '<circle cx="12" cy="12" r="5" fill="currentColor" stroke="none"></circle>',
  'check': '<path d="M20 6 9 17l-5-5"></path>',
  'check-circle': '<circle cx="12" cy="12" r="9"></circle><path d="m9 12 2 2 4-4"></path>',
  'square': '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"></rect>',
  'play': '<polygon points="7 5 19 12 7 19 7 5" fill="currentColor" stroke="none"></polygon>',
  'diamond': '<rect x="7" y="7" width="10" height="10" rx="1" transform="rotate(45 12 12)"></rect>',
  'clock': '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
  'alert': '<path d="M10.3 3.9 1.8 18.1A2 2 0 0 0 3.5 21h17a2 2 0 0 0 1.7-2.9L13.7 3.9a2 2 0 0 0-3.4 0z"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path>',
  'wrench': '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 1 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"></path>',
  'x-circle': '<circle cx="12" cy="12" r="9"></circle><path d="m15 9-6 6M9 9l6 6"></path>',
  'minus-circle': '<circle cx="12" cy="12" r="9"></circle><path d="M8 12h8"></path>',
  'help-circle': '<circle cx="12" cy="12" r="9"></circle><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"></path><path d="M12 17h.01"></path>',
});

export function renderIconSvg(name, cls = 'badge-svg') {
  const body = ICONS[name] || ICONS.dot;
  return `<svg class="${escapeHtml(cls)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export function renderStatusBadge(status, extraClass = '') {
  const map = {
    'Ready': { cls: 'badge-ready', icon: 'check-circle' },
    'Available': { cls: 'badge-ready', icon: 'check-circle' },
    'Operational': { cls: 'badge-ready', icon: 'check' },
    'Occupied': { cls: 'badge-occupied', icon: 'square' },
    'In use': { cls: 'badge-occupied', icon: 'square' },
    'In progress': { cls: 'badge-progress', icon: 'play' },
    'Cleaning': { cls: 'badge-cleaning', icon: 'diamond' },
    'Planned': { cls: 'badge-cleaning', icon: 'clock' },
    'Fault reported': { cls: 'badge-warning', icon: 'alert' },
    'Under maintenance': { cls: 'badge-warning', icon: 'wrench' },
    'Out of service': { cls: 'badge-danger', icon: 'x-circle' },
    'Unavailable': { cls: 'badge-danger', icon: 'x-circle' },
    'Cancelled': { cls: 'badge-neutral', icon: 'minus-circle' },
    'Discharged': { cls: 'badge-neutral', icon: 'check' },
    'Unknown': { cls: 'badge-unknown', icon: 'help-circle' },
    'Not recorded': { cls: 'badge-unknown', icon: 'help-circle' },
  };
  const cfg = map[status] || { cls: 'badge-neutral', icon: 'dot' };
  const clsAttr = extraClass ? `${cfg.cls} ${extraClass}` : cfg.cls;
  return `<span class="badge ${clsAttr}"><span class="badge-icon" aria-hidden="true">${renderIconSvg(cfg.icon)}</span><span>${escapeHtml(status)}</span></span>`;
}

export function renderBanner(banner) {
  if (!banner) return '';
  const role = banner.type === 'error' ? 'alert' : 'status';
  return `<div class="alert alert-${escapeHtml(banner.type)}" role="${role}">${escapeHtml(banner.text)}</div>`;
}

export function focusAndReveal(el) {
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView?.({ block: 'nearest' });
}
