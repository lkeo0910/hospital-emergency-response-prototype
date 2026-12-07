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

export function renderStatusBadge(status, extraClass = '') {
  const map = {
    'Ready': { cls: 'badge-ready', icon: '●' },
    'Available': { cls: 'badge-ready', icon: '●' },
    'Operational': { cls: 'badge-ready', icon: '✓' },
    'Occupied': { cls: 'badge-occupied', icon: '■' },
    'In use': { cls: 'badge-occupied', icon: '■' },
    'In progress': { cls: 'badge-progress', icon: '▶' },
    'Cleaning': { cls: 'badge-cleaning', icon: '◆' },
    'Planned': { cls: 'badge-cleaning', icon: '◔' },
    'Fault reported': { cls: 'badge-warning', icon: '▲' },
    'Under maintenance': { cls: 'badge-warning', icon: '⚙' },
    'Out of service': { cls: 'badge-danger', icon: '✕' },
    'Unavailable': { cls: 'badge-danger', icon: '✕' },
    'Cancelled': { cls: 'badge-neutral', icon: '-' },
    'Discharged': { cls: 'badge-neutral', icon: '✓' },
    'Unknown': { cls: 'badge-unknown', icon: '?' },
    'Not recorded': { cls: 'badge-unknown', icon: '?' },
  };
  const cfg = map[status] || { cls: 'badge-neutral', icon: '•' };
  const clsAttr = extraClass ? `${cfg.cls} ${extraClass}` : cfg.cls;
  return `<span class="badge ${clsAttr}"><span class="badge-icon" aria-hidden="true">${cfg.icon}</span><span>${escapeHtml(status)}</span></span>`;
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
