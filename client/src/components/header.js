import { getProfile } from '../utils/profile.js';
import { openProfileModal } from './profile-modal.js';
import { escapeHtml } from '../utils/dom.js';

export function renderHeader(currentPath = '/') {
  const profile = getProfile();
  const isCurrent = (target) => {
    if (target === '/') return currentPath === '/';
    return currentPath.startsWith(target);
  };

  return `
    <header class="topbar">
      <div class="topbar-inner">
        <a class="brand" href="#/">
          <span class="brand-mark"><i data-lucide="sparkles"></i></span>
          <span>
            <strong>QuizForge</strong>
            <small>测趣工坊 · 趣味人格社区</small>
          </span>
        </a>

        <nav class="topnav" aria-label="主导航">
          <a href="#/" ${isCurrent('/') ? 'aria-current="page"' : ''}>
            <i data-lucide="compass"></i>
            <span>首页</span>
          </a>
          <a href="#/discover" ${isCurrent('/discover') ? 'aria-current="page"' : ''}>
            <i data-lucide="flame"></i>
            <span>广场与榜单</span>
          </a>
          <a href="#/me" ${isCurrent('/me') ? 'aria-current="page"' : ''}>
            <i data-lucide="bookmark"></i>
            <span>我的档案</span>
          </a>
        </nav>

        <div class="header-actions">
          <button
            type="button"
            class="profile-chip-btn"
            id="headerProfileBtn"
            title="编辑你的社区身份名片"
          >
            <span class="profile-chip-avatar" aria-hidden="true">${escapeHtml(profile.avatar)}</span>
            <span class="profile-chip-name">${escapeHtml(profile.name)}</span>
          </button>
          <a class="button button-small button-primary" href="#/create" ${isCurrent('/create') ? 'aria-current="page"' : ''}>
            <i data-lucide="wand-sparkles"></i>
            <span>创建测评</span>
          </a>
        </div>
      </div>
    </header>
  `;
}

export function bindHeaderActions() {
  const btn = document.querySelector('#headerProfileBtn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    openProfileModal((saved) => {
      const avatarEl = document.querySelector('#headerProfileBtn .profile-chip-avatar');
      const nameEl = document.querySelector('#headerProfileBtn .profile-chip-name');
      if (avatarEl) avatarEl.textContent = saved.avatar;
      if (nameEl) nameEl.textContent = saved.name;
    });
  });
}
