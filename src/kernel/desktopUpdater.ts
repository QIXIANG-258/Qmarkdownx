import {
  desktopCheckUpdate,
  desktopInstallUpdate,
  isTauriDesktop,
  type DesktopUpdateInfo,
  type DesktopUpdateProgress
} from './desktopBridge';
import type { QmarkdownxKernel } from './kernelHost';
import { escapeHtml } from './mdLite';

const LS_DISMISSED_VER = 'qmarkdownx:updater:dismissed-ver:v1';

const UPDATER_CSS = `
.qmx-upd-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--qmx-accent) 45%, var(--qmx-border));
  background: var(--qmx-accent-soft);
  color: var(--qmx-accent);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 0.15s, transform 0.15s;
}
.qmx-upd-pill:hover {
  filter: brightness(1.06);
  transform: translateY(-0.5px);
}
.qmx-upd-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--qmx-accent);
  flex-shrink: 0;
}
.qmx-upd-backdrop {
  position: fixed;
  inset: 0;
  z-index: 98;
  background: rgba(15, 18, 16, 0.48);
  backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.qmx-upd-modal {
  width: min(520px, 100%);
  max-height: 86vh;
  overflow-y: auto;
  background: var(--qmx-bg-elevated);
  border: 1px solid var(--qmx-border-strong);
  border-radius: 13px;
  padding: 22px 24px 20px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.28);
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.qmx-upd-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.qmx-upd-kicker {
  font-family: var(--qmx-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.1em;
  color: var(--qmx-accent);
  font-weight: 600;
}
.qmx-upd-head h2 {
  margin: 4px 0 0;
  font-size: 18px;
  line-height: 1.3;
  color: var(--qmx-ink);
}
.qmx-upd-ver-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-family: var(--qmx-font-mono);
  font-size: 12px;
}
.qmx-upd-ver-chip {
  padding: 2px 8px;
  border-radius: 5px;
  border: 1px solid var(--qmx-border);
  background: var(--qmx-bg-surface);
  color: var(--qmx-ink-muted);
}
.qmx-upd-ver-chip.is-new {
  border-color: color-mix(in srgb, var(--qmx-accent) 45%, var(--qmx-border));
  background: var(--qmx-accent-soft);
  color: var(--qmx-accent);
  font-weight: 600;
}
.qmx-upd-notes {
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--qmx-bg);
  border: 1px solid var(--qmx-border);
  font-size: 12.8px;
  line-height: 1.68;
  color: var(--qmx-ink-muted);
  white-space: pre-wrap;
  max-height: 220px;
  overflow-y: auto;
}
.qmx-upd-safe {
  padding: 9px 12px;
  border-radius: 7px;
  background: var(--qmx-accent-soft);
  color: var(--qmx-ink-muted);
  font-size: 12px;
  line-height: 1.55;
}
.qmx-upd-warn {
  padding: 9px 12px;
  border-radius: 7px;
  background: rgba(180, 83, 9, 0.11);
  border: 1px solid rgba(180, 83, 9, 0.28);
  color: #b45309;
  font-size: 12px;
  line-height: 1.55;
}
[data-qmx-dark="1"] .qmx-upd-warn {
  color: #f5b971;
  background: rgba(245, 185, 113, 0.12);
  border-color: rgba(245, 185, 113, 0.28);
}
.qmx-upd-err {
  padding: 9px 12px;
  border-radius: 7px;
  background: rgba(180, 60, 44, 0.1);
  color: #b43c2c;
  font-size: 12px;
  line-height: 1.55;
}
.qmx-upd-prog {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.qmx-upd-track {
  height: 7px;
  border-radius: 999px;
  background: var(--qmx-bg-surface);
  border: 1px solid var(--qmx-border);
  overflow: hidden;
}
.qmx-upd-bar {
  height: 100%;
  background: var(--qmx-accent);
  width: 0%;
  transition: width 0.18s ease;
}
.qmx-upd-prog-txt {
  font-family: var(--qmx-font-mono);
  font-size: 11.5px;
  color: var(--qmx-ink-muted);
}
.qmx-upd-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 4px;
}
.qmx-upd-actions-right {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}
`;

export class DesktopUpdaterController {
  private kernel: QmarkdownxKernel;
  private onStateChange?: () => void;
  private latestInfo: DesktopUpdateInfo | null = null;
  private checking = false;
  private installing = false;
  private statusText = '尚未检查更新';
  private installError = '';
  private progress: DesktopUpdateProgress | null = null;
  private modalOpen = false;
  private modalHost: HTMLElement;
  private topPill: HTMLButtonElement | null = null;
  private styleEl: HTMLStyleElement;

  constructor(kernel: QmarkdownxKernel, onStateChange?: () => void) {
    this.kernel = kernel;
    this.onStateChange = onStateChange;

    this.styleEl = document.createElement('style');
    this.styleEl.setAttribute('data-qmx-updater-css', '1');
    this.styleEl.textContent = UPDATER_CSS;
    document.head.appendChild(this.styleEl);

    this.modalHost = document.createElement('div');
    document.body.appendChild(this.modalHost);

    window.addEventListener('qmx:update-progress', (ev) => {
      const detail = (ev as CustomEvent<DesktopUpdateProgress>).detail;
      if (!detail) return;
      this.progress = detail;
      if (this.modalOpen) this.renderModal();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.modalOpen && !this.installing) {
        this.closeModal();
      }
    });
  }

  getStatusSummary(): { checking: boolean; installing: boolean; statusText: string; info: DesktopUpdateInfo | null } {
    return {
      checking: this.checking,
      installing: this.installing,
      statusText: this.statusText,
      info: this.latestInfo
    };
  }

  /** Non-intrusive background update check 3.5s after desktop launch. */
  scheduleSilentCheck(): void {
    if (!isTauriDesktop()) return;
    window.setTimeout(() => {
      void this.checkNow({ silent: true });
    }, 3500);
  }

  async checkNow(opts?: { silent?: boolean }): Promise<DesktopUpdateInfo | null> {
    if (!isTauriDesktop()) return null;
    if (this.checking) return this.latestInfo;

    const silent = Boolean(opts?.silent);
    this.checking = true;
    this.installError = '';
    this.statusText = '正在连接检查更新…';
    this.onStateChange?.();

    try {
      const info = await desktopCheckUpdate();
      this.latestInfo = info;
      if (info.available && info.version) {
        this.statusText = `发现新版本 v${info.version}`;
        this.ensureTopPill(info.version);
        const dismissed = this.getDismissedVersion();
        if (!silent) {
          this.openModal();
        } else if (dismissed !== info.version) {
          this.kernel.toast(`发现桌面端新版本 v${info.version}，点击右上角更新胶囊即可一键升级`);
        }
      } else {
        this.statusText = `已是最新版本 (v${info.currentVersion})`;
        this.removeTopPill();
        if (!silent) {
          this.kernel.toast(`当前已是最新版本 v${info.currentVersion}`);
        }
      }
      return info;
    } catch (err) {
      const msg = (err as Error).message || String(err);
      this.statusText = silent ? '自动检查未连通（可稍后手动重试）' : `检查失败：${msg}`;
      if (!silent) {
        this.kernel.toast(`检查更新失败：${msg}`);
      }
      return null;
    } finally {
      this.checking = false;
      this.onStateChange?.();
    }
  }

  openModal(): void {
    if (!this.latestInfo?.available || !this.latestInfo.version) return;
    this.modalOpen = true;
    this.installError = '';
    this.renderModal();
  }

  closeModal(): void {
    if (this.installing) return;
    this.modalOpen = false;
    this.modalHost.innerHTML = '';
  }

  private getDismissedVersion(): string {
    try {
      return localStorage.getItem(LS_DISMISSED_VER) || '';
    } catch {
      return '';
    }
  }

  private setDismissedVersion(ver: string): void {
    try {
      localStorage.setItem(LS_DISMISSED_VER, ver);
    } catch {
      // ignore
    }
  }

  private ensureTopPill(version: string): void {
    const slot = document.getElementById('slot-topRight');
    if (!slot) return;
    if (!this.topPill) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'qmx-upd-pill';
      btn.id = 'qmx-update-pill';
      btn.addEventListener('click', () => this.openModal());
      slot.prepend(btn);
      this.topPill = btn;
    }
    this.topPill.innerHTML = `<span class="qmx-upd-dot" aria-hidden="true"></span><span>更新 v${escapeHtml(version)}</span>`;
    this.topPill.title = `发现 Qmarkdownx v${version}，点击查看更新日志并一键升级`;
  }

  private removeTopPill(): void {
    this.topPill?.remove();
    this.topPill = null;
  }

  private async runInstall(saveFirst: boolean): Promise<void> {
    if (this.installing) return;
    if (saveFirst && this.kernel.isDirty()) {
      await this.kernel.runSave();
      if (this.kernel.isDirty()) {
        this.kernel.toast('文档尚未保存，已取消升级');
        return;
      }
    }

    this.installing = true;
    this.installError = '';
    this.progress = {
      stage: 'downloading',
      percent: 0,
      downloadedMb: 0,
      totalMb: 0,
      detail: '正在准备下载更新包…'
    };
    this.renderModal();
    this.onStateChange?.();

    try {
      await desktopInstallUpdate();
    } catch (err) {
      this.installing = false;
      this.progress = null;
      this.installError = (err as Error).message || String(err);
      this.renderModal();
      this.onStateChange?.();
    }
  }

  private renderModal(): void {
    const info = this.latestInfo;
    if (!this.modalOpen || !info || !info.version) {
      this.modalHost.innerHTML = '';
      return;
    }
    const dirty = this.kernel.isDirty();
    const dateStr = info.date ? info.date.slice(0, 10) : '';
    const notes = (info.body || '包含功能更新与体验优化。').trim();

    this.modalHost.innerHTML = `
      <div class="qmx-upd-backdrop" role="dialog" aria-modal="true" aria-label="发现 Qmarkdownx 新版本" data-upd-bg>
        <div class="qmx-upd-modal">
          <div class="qmx-upd-head">
            <div>
              <div class="qmx-upd-kicker">QMARKDOWNX DESKTOP · SIGNED AUTO-UPDATE</div>
              <h2>发现新版本 v${escapeHtml(info.version)}</h2>
            </div>
            ${
              !this.installing
                ? `<button type="button" class="qmx-icon-btn" data-upd-close aria-label="关闭" title="关闭">✕</button>`
                : ''
            }
          </div>

          <div class="qmx-upd-ver-row">
            <span class="qmx-upd-ver-chip">当前 v${escapeHtml(info.currentVersion)}</span>
            <span style="color:var(--qmx-ink-faint);">→</span>
            <span class="qmx-upd-ver-chip is-new">最新 v${escapeHtml(info.version)}</span>
            ${dateStr ? `<span style="color:var(--qmx-ink-faint);margin-left:auto;">${escapeHtml(dateStr)}</span>` : ''}
          </div>

          <div class="qmx-upd-notes">${escapeHtml(notes)}</div>

          <div class="qmx-upd-safe">
            采用官方 <strong>Ed25519 加密签名</strong>校验后原地覆盖升级，并自动关闭本地 AI 释放显存。你的所有文档、模块配置、离线字体库与已下载的 GGUF 模型均会自动保留。
          </div>

          ${
            dirty && !this.installing
              ? `<div class="qmx-upd-warn">当前文档有未保存修改；升级安装将自动重启应用，建议先保存后再升级。</div>`
              : ''
          }

          ${
            this.installError
              ? `<div class="qmx-upd-err">升级失败：${escapeHtml(this.installError)}<br/><a href="https://github.com/QIXIANG-258/Qmarkdownx/releases/latest" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline;">前往 GitHub Release 手动下载覆盖安装</a></div>`
              : ''
          }

          ${
            this.installing && this.progress
              ? `<div class="qmx-upd-prog">
                  <div class="qmx-upd-track"><div class="qmx-upd-bar" style="width:${Math.max(4, this.progress.percent)}%;"></div></div>
                  <div class="qmx-upd-prog-txt">${escapeHtml(this.progress.detail)}</div>
                </div>`
              : ''
          }

          <div class="qmx-upd-actions">
            ${
              !this.installing
                ? `<button type="button" class="qmx-link-btn" style="font-size:12px;color:var(--qmx-ink-faint);" data-upd-ignore>忽略此版本</button>`
                : `<span style="font-size:12px;color:var(--qmx-ink-faint);">请勿关闭窗口，安装完成将自动重启…</span>`
            }
            <div class="qmx-upd-actions-right">
              ${
                !this.installing
                  ? `
                <button type="button" class="qmx-btn qmx-btn-outline" data-upd-later>稍后再说</button>
                ${
                  dirty
                    ? `<button type="button" class="qmx-btn qmx-btn-primary" data-upd-save-go>先保存并升级</button>`
                    : `<button type="button" class="qmx-btn qmx-btn-primary" data-upd-go>立即下载并升级</button>`
                }
              `
                  : ''
              }
            </div>
          </div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('[data-upd-bg]')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget && !this.installing) this.closeModal();
    });
    this.modalHost.querySelector('[data-upd-close]')?.addEventListener('click', () => this.closeModal());
    this.modalHost.querySelector('[data-upd-later]')?.addEventListener('click', () => this.closeModal());
    this.modalHost.querySelector('[data-upd-ignore]')?.addEventListener('click', () => {
      if (info.version) this.setDismissedVersion(info.version);
      this.closeModal();
      this.kernel.toast(`已忽略 v${info.version} 弹窗提醒（仍可随时在「模块 → 开发与安全」手动升级）`);
    });
    this.modalHost.querySelector('[data-upd-go]')?.addEventListener('click', () => void this.runInstall(false));
    this.modalHost.querySelector('[data-upd-save-go]')?.addEventListener('click', () => void this.runInstall(true));
  }
}
