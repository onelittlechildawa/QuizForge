export const QUIZ_CATEGORIES = [
  '全部',
  '二次元',
  '游戏电竞',
  '影视文学',
  '生活方式',
  '职场学习',
  '性格趣味'
];

export const CATEGORY_ICONS = {
  全部: 'layout-grid',
  二次元: 'sparkles',
  游戏电竞: 'gamepad-2',
  影视文学: 'clapperboard',
  生活方式: 'coffee',
  职场学习: 'briefcase',
  性格趣味: 'compass'
};

export const REACTION_META = [
  { key: 'accurate', emoji: '🎯', label: '太准了' },
  { key: 'funny', emoji: '😂', label: '笑死我了' },
  { key: 'share', emoji: '🔥', label: '必须安利' },
  { key: 'mindblown', emoji: '🤯', label: '直接破防' }
];

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function parseUtcDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const str = String(value).trim();
  if (!str) return null;
  const normalized = str.includes('T') ? str : `${str.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value) {
  const date = parseUtcDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

const rtf = typeof Intl !== 'undefined' && Intl.RelativeTimeFormat
  ? new Intl.RelativeTimeFormat('zh-CN', { numeric: 'auto' })
  : null;

export function formatRelativeTime(value) {
  const date = parseUtcDate(value);
  if (!date) return '';
  const diffSec = Math.round((date.getTime() - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 45) return '刚刚';
  if (absSec < 3600) {
    const mins = Math.round(diffSec / 60);
    return rtf ? rtf.format(mins, 'minute') : `${Math.abs(mins)} 分钟前`;
  }
  if (absSec < 86400) {
    const hours = Math.round(diffSec / 3600);
    return rtf ? rtf.format(hours, 'hour') : `${Math.abs(hours)} 小时前`;
  }
  if (absSec < 86400 * 30) {
    const days = Math.round(diffSec / 86400);
    return rtf ? rtf.format(days, 'day') : `${Math.abs(days)} 天前`;
  }
  return formatDate(value);
}

export function formatCount(value) {
  const num = Number(value || 0);
  if (num >= 10000) return `${(num / 10000).toFixed(1)}w`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return String(num);
}

export function renderError(message) {
  return `
    <div class="notice notice-error" role="alert">
      <i data-lucide="circle-alert"></i>
      <span>${escapeHtml(message)}</span>
    </div>
  `;
}

export function renderLoader(text = '加载中') {
  return `
    <div class="loader-block">
      <i data-lucide="loader-circle" class="spin"></i>
      <span>${escapeHtml(text)}</span>
    </div>
  `;
}
