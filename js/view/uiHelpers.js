/**
 * Shared accessible UI rendering helpers (formatting UTC to hospital local time UTC+07:00,
 * semantic status badges with text + symbol, and safe HTML escaping).
 */

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Formats UTC ISO-8601 string into Hospital Local Time (Asia/Ho_Chi_Minh, UTC+07:00).
 */
export function formatHospitalTime(utcIso) {
  if (!utcIso) return 'Unknown update time';
  const d = new Date(utcIso);
  if (Number.isNaN(d.getTime())) return 'Invalid timestamp';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d) + ' ICT (UTC+7)';
  } catch {
    return d.toISOString();
  }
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

export function renderStatusBadge(status) {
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
    'Cancelled': { cls: 'badge-neutral', icon: '—' },
    'Discharged': { cls: 'badge-neutral', icon: '✓' },
    'Unknown': { cls: 'badge-unknown', icon: '?' },
  };
  const cfg = map[status] || { cls: 'badge-neutral', icon: '•' };
  return `<span class="badge ${cfg.cls}"><span aria-hidden="true">${cfg.icon}</span> ${escapeHtml(status)}</span>`;
}

export function renderBanner(banner) {
  if (!banner) return '';
  const role = banner.type === 'error' ? 'alert' : 'status';
  return `<div class="alert alert-${escapeHtml(banner.type)}" role="${role}">${escapeHtml(banner.text)}</div>`;
}
