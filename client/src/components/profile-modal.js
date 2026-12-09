import { refreshIcons } from '../icons.js';
import { escapeHtml } from '../utils/dom.js';
import { closeModalDialog, openModalDialog } from '../utils/dialog.js';
import { AVATAR_CHOICES, getProfile, saveProfile } from '../utils/profile.js';
import { showToast } from '../utils/toast.js';

const PROFILE_DIALOG_ID = 'qfProfileDialog';

function getDialog() {
  let dialog = document.querySelector(`#${PROFILE_DIALOG_ID}`);
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = PROFILE_DIALOG_ID;
    dialog.className = 'qf-dialog profile-dialog';
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('aria-labelledby', 'profileDialogTitle');
    document.body.appendChild(dialog);
  }
  return dialog;
}

export function openProfileModal(onSaved = null) {
  const dialog = getDialog();
  const profile = getProfile();
  let selectedAvatar = profile.avatar;

  dialog.innerHTML = `
    <form class="profile-dialog-form" id="profileEditForm">
      <header class="share-hub-header">
        <div>
          <span class="eyebrow"><i data-lucide="user-round"></i> 社区身份名片</span>
          <h2 id="profileDialogTitle">设置你的昵称与头像</h2>
        </div>
        <button class="icon-button" type="button" id="closeProfileDialog" aria-label="关闭">
          <i data-lucide="x"></i>
        </button>
      </header>

      <div class="avatar-picker-grid" role="radiogroup" aria-label="选择头像">
        ${AVATAR_CHOICES.map((emoji) => `
          <button
            type="button"
            class="avatar-choice ${emoji === selectedAvatar ? 'is-selected' : ''}"
            data-avatar="${escapeHtml(emoji)}"
            aria-pressed="${emoji === selectedAvatar}"
          >${escapeHtml(emoji)}</button>
        `).join('')}
      </div>

      <label for="profileNameInput">社区昵称</label>
      <input
        id="profileNameInput"
        type="text"
        maxlength="24"
        required
        value="${escapeHtml(profile.name)}"
        placeholder="起个好记的社区昵称"
      />

      <label for="profileBioInput" style="margin-top: 14px;">个性签名（选填）</label>
      <input
        id="profileBioInput"
        type="text"
        maxlength="60"
        value="${escapeHtml(profile.bio || '')}"
        placeholder="例如：ENFP · 专治无聊的测评发掘机"
      />

      <p class="muted" style="margin-top: 12px; font-size: 13px;">
        无需注册密码，身份保存在当前浏览器本地；你发布的测评、评论和默契度 PK 都会展示这张名片。
      </p>

      <div class="action-row" style="justify-content: flex-end;">
        <button type="button" class="button button-secondary" id="cancelProfileBtn">取消</button>
        <button type="submit" class="button button-primary">
          <i data-lucide="check"></i>
          <span>保存名片</span>
        </button>
      </div>
    </form>
  `;

  dialog.querySelector('#closeProfileDialog')?.addEventListener('click', () => closeModalDialog(dialog));
  dialog.querySelector('#cancelProfileBtn')?.addEventListener('click', () => closeModalDialog(dialog));

  dialog.querySelectorAll('[data-avatar]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedAvatar = btn.dataset.avatar;
      dialog.querySelectorAll('[data-avatar]').forEach((item) => {
        const active = item.dataset.avatar === selectedAvatar;
        item.classList.toggle('is-selected', active);
        item.setAttribute('aria-pressed', String(active));
      });
    });
  });

  dialog.querySelector('#profileEditForm')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = dialog.querySelector('#profileNameInput').value.trim();
    const bio = dialog.querySelector('#profileBioInput').value.trim();
    if (!name) return;
    const saved = saveProfile({
      name,
      avatar: selectedAvatar,
      bio,
      customized: true
    });
    await closeModalDialog(dialog);
    onSaved?.(saved);
    showToast(`社区名片已更新为 ${saved.avatar} ${saved.name}`, { tone: 'success' });
  });

  openModalDialog(dialog);
  refreshIcons();
}
