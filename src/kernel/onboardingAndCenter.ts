import type { DesktopUpdaterController } from './desktopUpdater';
import { isTauriDesktop } from './desktopBridge';
import type { QmarkdownxKernel } from './kernelHost';
import type { ModuleCategory, QmxModuleManifest, SettingField } from './types';
import { PRESET_PROFILES } from '../modules/registry';
import { COMMUNITY_DEMO_MODULES } from './thirdPartyLoader';
import { downloadBlob } from './fsCore';
import { escapeHtml } from './mdLite';

const CATEGORY_LABELS: Record<ModuleCategory, string> = {
  reading: '阅读与导航',
  writing: '写作增强',
  syntax: '扩展语法',
  appearance: '外观定制',
  io: '文件、图片与导出',
  community: '社区第三方模块'
};

type CenterTab = 'builtin' | 'thirdparty' | 'dev';

const ICON_CLOSE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

export class ModuleCenterController {
  private kernel: QmarkdownxKernel;
  private centerOpen = false;
  private centerTab: CenterTab = 'builtin';
  private draftCode = COMMUNITY_DEMO_MODULES[0].code;
  private searchQuery = '';
  private openInfoIds: Set<string> = new Set();
  private openSettingsIds: Set<string> = new Set();
  private openFieldHints: Set<string> = new Set();
  private rootWrap: HTMLElement;
  private onboardingWrap: HTMLElement;
  private desktopUpdater?: DesktopUpdaterController;

  constructor(kernel: QmarkdownxKernel) {
    this.kernel = kernel;
    this.rootWrap = document.createElement('div');
    this.onboardingWrap = document.createElement('div');
    document.body.append(this.rootWrap, this.onboardingWrap);
    this.mountCenterShell();
  }

  setDesktopUpdater(updater: DesktopUpdaterController): void {
    this.desktopUpdater = updater;
  }

  /* ── First-Launch Onboarding Preset Picker (Honest Pros & Trade-offs) ── */
  showOnboarding(): void {
    const selectedCustom = new Set<string>(['outline', 'reader', 'themes', 'stats']);
    let customExpanded = false;

    const render = () => {
      this.onboardingWrap.innerHTML = `
        <div class="qmx-onboard-backdrop" role="dialog" aria-modal="true" aria-label="选择你的 Qmarkdownx 初始配置">
          <div class="qmx-onboard-modal">
            <header class="qmx-onboard-head">
              <div class="qmx-onboard-kicker">QMARKDOWNX · MICROKERNEL ARCHITECTURE</div>
              <h1>选择你的初始装配方案</h1>
              <p>Qmarkdownx 以「极简写作本体」为地基，其余能力全部采用<strong>懒加载模块</strong>。未开启的模块不会下载也不会占用内存，之后随时可在右上角「模块」中自由增删。</p>
            </header>

            <div class="qmx-preset-grid">
              ${PRESET_PROFILES.map(
                (p) => `
                <article class="qmx-preset-card${p.id === 'writer' ? ' is-featured' : ''}">
                  <div class="qmx-preset-top">
                    <h2>${escapeHtml(p.name)}</h2>
                    ${p.badge ? `<span class="qmx-badge">${escapeHtml(p.badge)}</span>` : ''}
                  </div>
                  <p class="qmx-preset-tag">${escapeHtml(p.tagline)}</p>

                  <div class="qmx-pros-box">
                    <div class="qmx-pt-label is-pro">优势</div>
                    <ul>${p.pros.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
                  </div>

                  <div class="qmx-pros-box">
                    <div class="qmx-pt-label is-con">取舍</div>
                    <ul>${p.tradeoffs.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
                  </div>

                  <button type="button" class="qmx-btn ${p.id === 'writer' ? 'qmx-btn-primary' : 'qmx-btn-outline'} qmx-preset-cta" data-pick-preset="${p.id}">
                    以「${escapeHtml(p.name)}」进入（${p.modules.length} 个模块）
                  </button>
                </article>
              `
              ).join('')}
            </div>

            <div class="qmx-onboard-custom">
              <button type="button" class="qmx-link-btn" data-toggle-custom>
                ${customExpanded ? '收起自由勾选' : '或者：自己逐个勾选初始模块 ▾'}
              </button>
              <div class="qmx-custom-pick-panel" ${customExpanded ? '' : 'hidden'}>
                <div class="qmx-custom-pick-grid">
                  ${this.kernel
                    .getBuiltinEntries()
                    .map(
                      (b) => `
                    <label class="qmx-pick-chip">
                      <input type="checkbox" data-custom-mod="${b.manifest.id}" ${selectedCustom.has(b.manifest.id) ? 'checked' : ''} />
                      <span>
                        <strong>${escapeHtml(b.manifest.name)}</strong>
                        <small>${escapeHtml(b.manifest.weightHint || '')}</small>
                      </span>
                    </label>
                  `
                    )
                    .join('')}
                </div>
                <div style="display:flex;justify-content:flex-end;margin-top:12px;">
                  <button type="button" class="qmx-btn qmx-btn-primary" data-apply-custom>按所选模块进入</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      this.onboardingWrap.querySelectorAll<HTMLButtonElement>('[data-pick-preset]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const preset = PRESET_PROFILES.find((p) => p.id === btn.dataset.pickPreset);
          if (!preset) return;
          btn.disabled = true;
          btn.textContent = '正在装配模块…';
          await this.kernel.applyPreset(preset.modules);
          this.onboardingWrap.innerHTML = '';
          this.kernel.toast(`已启用「${preset.name}」（${preset.modules.length} 个模块）`);
        });
      });

      this.onboardingWrap.querySelector('[data-toggle-custom]')?.addEventListener('click', () => {
        customExpanded = !customExpanded;
        render();
      });

      this.onboardingWrap.querySelectorAll<HTMLInputElement>('[data-custom-mod]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const id = chk.dataset.customMod!;
          if (chk.checked) selectedCustom.add(id);
          else selectedCustom.delete(id);
        });
      });

      this.onboardingWrap.querySelector('[data-apply-custom]')?.addEventListener('click', async () => {
        const list = Array.from(selectedCustom);
        await this.kernel.applyPreset(list);
        this.onboardingWrap.innerHTML = '';
        this.kernel.toast(`已按自定义方案装配 ${list.length} 个模块`);
      });
    };

    render();
  }

  /* ── Module Center Drawer ── */
  private mountCenterShell(): void {
    this.rootWrap.innerHTML = `
      <div class="qmx-drawer-backdrop" id="qmx-mc-backdrop"></div>
      <aside class="qmx-drawer qmx-drawer-wide" id="qmx-mc-drawer" aria-label="模块中心">
        <div class="qmx-drawer-head">
          <div>
            <h2>模块中心</h2>
            <div class="qmx-drawer-sub">点 ? 查看详细说明 · 点「设置」展开参数</div>
          </div>
          <button type="button" class="qmx-icon-btn qmx-drawer-close" id="qmx-mc-close" aria-label="关闭" title="关闭 (Esc)">${ICON_CLOSE}</button>
        </div>
        <div class="qmx-drawer-tabs" role="tablist">
          <button type="button" class="qmx-drawer-tab is-active" data-mc-tab="builtin">官方模块</button>
          <button type="button" class="qmx-drawer-tab" data-mc-tab="thirdparty">第三方扩展</button>
          <button type="button" class="qmx-drawer-tab" data-mc-tab="dev">开发与安全</button>
        </div>
        <div class="qmx-drawer-body" id="qmx-mc-body"></div>
      </aside>
    `;

    this.rootWrap.querySelector('#qmx-mc-backdrop')?.addEventListener('click', () => this.close());
    this.rootWrap.querySelector('#qmx-mc-close')?.addEventListener('click', () => this.close());
    this.rootWrap.querySelectorAll<HTMLButtonElement>('[data-mc-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.centerTab = btn.dataset.mcTab as CenterTab;
        this.renderCenter();
      });
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.centerOpen) this.close();
    });
  }

  open(tab?: CenterTab): void {
    if (tab) this.centerTab = tab;
    this.centerOpen = true;
    this.rootWrap.querySelector('#qmx-mc-backdrop')?.classList.add('is-open');
    this.rootWrap.querySelector('#qmx-mc-drawer')?.classList.add('is-open');
    this.renderCenter();
  }

  close(): void {
    this.centerOpen = false;
    this.rootWrap.querySelector('#qmx-mc-backdrop')?.classList.remove('is-open');
    this.rootWrap.querySelector('#qmx-mc-drawer')?.classList.remove('is-open');
  }

  refresh(): void {
    if (this.centerOpen) this.renderCenter();
  }

  private renderSettingsForm(manifest: QmxModuleManifest): HTMLElement | null {
    if (
      !manifest.settingsSchema?.length ||
      !this.kernel.isModuleEnabled(manifest.id) ||
      !this.openSettingsIds.has(manifest.id)
    ) {
      return null;
    }
    const box = document.createElement('div');
    box.className = 'qmx-mod-settings';
    for (const field of manifest.settingsSchema) {
      box.appendChild(this.buildSettingControl(manifest, field));
    }
    return box;
  }

  private buildSettingControl(manifest: QmxModuleManifest, f: SettingField): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'qmx-set-row';
    const curVal = this.kernel.getModuleSetting(manifest, f.key);
    const hintKey = `${manifest.id}:${f.key}`;
    const hintOpen = this.openFieldHints.has(hintKey);

    const makeHintButton = () => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'qmx-info-dot' + (hintOpen ? ' is-open' : '');
      btn.textContent = '?';
      btn.title = '查看字段说明';
      btn.setAttribute('aria-label', `${f.label} 说明`);
      btn.setAttribute('aria-expanded', String(hintOpen));
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.openFieldHints.has(hintKey)) this.openFieldHints.delete(hintKey);
        else this.openFieldHints.add(hintKey);
        this.renderCenter();
      });
      return btn;
    };

    const appendHintBoxIfOpen = () => {
      if (f.description && hintOpen) {
        const pop = document.createElement('div');
        pop.className = 'qmx-set-hint-pop';
        pop.textContent = f.description;
        wrap.appendChild(pop);
      }
    };

    if (f.type === 'boolean') {
      const row = document.createElement('div');
      row.className = 'qmx-field-row';
      const left = document.createElement('div');
      left.className = 'qmx-set-label-bar';
      const lbl = document.createElement('label');
      lbl.textContent = f.label;
      lbl.style.cursor = 'pointer';
      left.appendChild(lbl);
      if (f.description) left.appendChild(makeHintButton());

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = Boolean(curVal);
      chk.addEventListener('change', () => {
        this.kernel.setModuleSetting(manifest, f.key, chk.checked);
      });
      lbl.addEventListener('click', () => {
        chk.checked = !chk.checked;
        this.kernel.setModuleSetting(manifest, f.key, chk.checked);
      });

      row.append(left, chk);
      wrap.appendChild(row);
      appendHintBoxIfOpen();
      return wrap;
    }

    const labelBar = document.createElement('div');
    labelBar.className = 'qmx-set-label-bar';
    const label = document.createElement('label');
    label.textContent = f.label;
    labelBar.appendChild(label);
    if (f.description) labelBar.appendChild(makeHintButton());
    wrap.appendChild(labelBar);
    appendHintBoxIfOpen();

    if (f.type === 'select' && f.options) {
      const sel = document.createElement('select');
      sel.className = 'qmx-select';
      for (const opt of f.options) {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        o.selected = String(curVal) === opt.value;
        sel.appendChild(o);
      }
      sel.addEventListener('change', () => this.kernel.setModuleSetting(manifest, f.key, sel.value));
      wrap.appendChild(sel);
    } else if (f.type === 'textarea') {
      const ta = document.createElement('textarea');
      ta.className = 'qmx-textarea';
      ta.style.minHeight = '76px';
      ta.value = String(curVal ?? '');
      ta.placeholder = f.placeholder || '';
      ta.addEventListener('input', () => this.kernel.setModuleSetting(manifest, f.key, ta.value));
      wrap.appendChild(ta);
    } else {
      const inp = document.createElement('input');
      inp.className = 'qmx-input';
      inp.type = f.type === 'number' ? 'number' : f.type === 'color' ? 'color' : 'text';
      if (f.min !== undefined) inp.min = String(f.min);
      if (f.max !== undefined) inp.max = String(f.max);
      if (f.step !== undefined) inp.step = String(f.step);
      inp.placeholder = f.placeholder || '';
      inp.value = String(curVal ?? '');
      inp.addEventListener('input', () => {
        const v = f.type === 'number' ? Number(inp.value) : inp.value;
        this.kernel.setModuleSetting(manifest, f.key, v);
      });
      wrap.appendChild(inp);
    }

    return wrap;
  }

  private renderCenter(): void {
    const body = this.rootWrap.querySelector('#qmx-mc-body') as HTMLElement;
    if (!body) return;
    const prevScroll = body.scrollTop;

    this.rootWrap.querySelectorAll<HTMLButtonElement>('[data-mc-tab]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.mcTab === this.centerTab);
    });

    if (this.centerTab === 'builtin') {
      body.innerHTML = '';
      const allBuiltins = this.kernel.getBuiltinEntries();
      const enabledBuiltins = allBuiltins.filter((b) => this.kernel.isModuleEnabled(b.manifest.id));
      const heavyIds = new Set(['math', 'code-highlight', 'reader', 'table']);
      const heavyOn = enabledBuiltins.filter((b) => heavyIds.has(b.manifest.id)).length;
      const weightSummary =
        enabledBuiltins.length === 0
          ? '纯裸核 · 0 扩展脚本'
          : heavyOn === 0
            ? '零重依赖 · 极速轻载'
            : `含 ${heavyOn} 项按需语法/渲染包`;

      // Top quick controls: light summary bar + search + preset bar
      const topWrap = document.createElement('div');
      topWrap.className = 'qmx-mc-top';
      topWrap.innerHTML = `
        <div class="qmx-mc-summary">
          <span>已启用 <strong>${enabledBuiltins.length} / ${allBuiltins.length}</strong> 官方模块</span>
          <span class="qmx-mc-summary-tag">${escapeHtml(weightSummary)}</span>
        </div>
        <input type="search" class="qmx-mc-search" id="qmx-mc-search" placeholder="筛选模块名称或用途…" value="${escapeHtml(this.searchQuery)}" />
        <div class="qmx-mc-presets">
          <span class="qmx-mc-preset-label">方案预设</span>
          <div class="qmx-row-gap">
            <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-qp="bare">裸核 (0)</button>
            <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-qp="writer">轻量 (4)</button>
            <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-qp="studio">全开 (${PRESET_PROFILES[2].modules.length})</button>
          </div>
        </div>
      `;

      const searchInp = topWrap.querySelector('#qmx-mc-search') as HTMLInputElement;
      searchInp.addEventListener('input', () => {
        this.searchQuery = searchInp.value;
        this.renderBuiltinGroups(groupsHost);
      });

      topWrap.querySelectorAll<HTMLButtonElement>('[data-qp]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const p = PRESET_PROFILES.find((x) => x.id === btn.dataset.qp);
          if (!p) return;
          await this.kernel.applyPreset(p.modules);
          this.kernel.toast(`已切换至「${p.name}」`);
          this.renderCenter();
        });
      });

      const groupsHost = document.createElement('div');
      groupsHost.style.display = 'flex';
      groupsHost.style.flexDirection = 'column';
      groupsHost.style.gap = '18px';
      this.renderBuiltinGroups(groupsHost);

      body.append(topWrap, groupsHost);
      body.scrollTop = prevScroll;
      return;
    }

    if (this.centerTab === 'thirdparty') {
      const records = this.kernel.getThirdPartyRecords();
      body.innerHTML = `
        <div class="qmx-mc-group">
          <div class="qmx-mc-group-title"><span>已安装的第三方模块</span><span>${records.length}</span></div>
          <div id="tp-installed-list" style="display:flex;flex-direction:column;gap:8px;"></div>
        </div>

        <div class="qmx-mc-group">
          <div class="qmx-mc-group-title"><span>社区示范模块</span></div>
          <div class="qmx-row-gap" style="flex-wrap:wrap;" id="tp-demos"></div>
        </div>

        <div class="qmx-mc-group">
          <div class="qmx-mc-group-title"><span>导入本地 .js / .mjs</span></div>
          <button type="button" class="qmx-btn qmx-btn-outline" id="tp-import-file">选择本地 ES Module 文件热加载…</button>
        </div>

        <div class="qmx-mc-group">
          <div class="qmx-mc-group-title"><span>远程 ESM URL 安装</span></div>
          <div class="qmx-row-gap">
            <input type="url" class="qmx-input" id="tp-url-inp" placeholder="https://cdn.jsdelivr.net/.../my-module.mjs" />
            <button type="button" class="qmx-btn qmx-btn-outline" id="tp-url-btn">加载</button>
          </div>
          <small style="color:var(--qmx-ink-faint);font-size:11.5px;">仅安装可信来源的脚本（第三方模块与页面同权运行）。</small>
        </div>

        <details class="qmx-css-fold">
          <summary>直接粘贴 / 编写 ES Module 代码热安装</summary>
          <div style="margin-top:10px;">
            <textarea class="qmx-textarea" id="tp-code-inp" spellcheck="false" style="min-height:170px;">${escapeHtml(this.draftCode)}</textarea>
            <div class="qmx-field-row" style="margin-top:8px;">
              <small style="color:var(--qmx-ink-faint);">导出 { manifest, setup(ctx) }</small>
              <button type="button" class="qmx-btn qmx-btn-primary qmx-btn-sm" id="tp-code-install">验证并热安装</button>
            </div>
          </div>
        </details>
      `;

      const instList = body.querySelector('#tp-installed-list')!;
      if (!records.length) {
        instList.innerHTML = '<div class="qmx-empty-hint" style="padding:12px;">尚未安装第三方模块，可点下方示范模块一键体验。</div>';
      } else {
        for (const rec of records) {
          const m = this.kernel.getActiveManifest(rec.id);
          const on = this.kernel.isModuleEnabled(rec.id);
          const err = this.kernel.getModuleError(rec.id);
          const infoOpen = this.openInfoIds.has(rec.id);
          const hasSettings = Boolean(on && m?.settingsSchema?.length);
          const settingsOpen = this.openSettingsIds.has(rec.id);

          const card = document.createElement('div');
          card.className = 'qmx-mod-card' + (on ? ' is-on' : '');
          card.innerHTML = `
            <div class="qmx-mod-head">
              <div class="qmx-mod-title-row">
                <span class="qmx-mod-name">${escapeHtml(m?.name || rec.name)}</span>
                <button type="button" class="qmx-info-dot${infoOpen ? ' is-open' : ''}" data-tp-info aria-expanded="${infoOpen}" title="查看说明">?</button>
              </div>
              <div class="qmx-mod-actions">
                ${hasSettings ? `<button type="button" class="qmx-mod-gear-btn${settingsOpen ? ' is-open' : ''}" data-tp-gear>设置</button>` : ''}
                <label class="qmx-switch">
                  <input type="checkbox" ${on ? 'checked' : ''} />
                  <span class="qmx-switch-track"></span>
                </label>
                <button type="button" class="qmx-btn qmx-btn-sm" data-uninstall>卸载</button>
              </div>
            </div>
            ${
              infoOpen
                ? `<div class="qmx-mod-info-pop">
                    <div>${escapeHtml(m?.description || rec.url || rec.id)}</div>
                    <div class="qmx-mod-info-meta">
                      <span class="qmx-mod-weight">${rec.sourceType === 'url' ? '远程 URL' : '本地代码'}</span>
                      <span class="qmx-mod-weight">id: ${escapeHtml(rec.id)}</span>
                    </div>
                  </div>`
                : ''
            }
            ${err ? `<div class="qmx-mod-error">运行错误：${escapeHtml(err.message)}</div>` : ''}
          `;
          card.querySelector('[data-tp-info]')?.addEventListener('click', () => {
            if (this.openInfoIds.has(rec.id)) this.openInfoIds.delete(rec.id);
            else this.openInfoIds.add(rec.id);
            this.renderCenter();
          });
          card.querySelector('[data-tp-gear]')?.addEventListener('click', () => {
            if (this.openSettingsIds.has(rec.id)) this.openSettingsIds.delete(rec.id);
            else this.openSettingsIds.add(rec.id);
            this.renderCenter();
          });
          card.querySelector<HTMLInputElement>('.qmx-switch input')?.addEventListener('change', async (e) => {
            await this.kernel.toggleThirdParty(rec.id, (e.target as HTMLInputElement).checked);
            this.renderCenter();
          });
          card.querySelector('[data-uninstall]')?.addEventListener('click', async () => {
            await this.kernel.uninstallThirdParty(rec.id);
            this.kernel.toast(`已卸载第三方模块：${rec.name}`);
            this.renderCenter();
          });
          if (m) {
            const form = this.renderSettingsForm(m);
            if (form) card.appendChild(form);
          }
          instList.appendChild(card);
        }
      }

      const demosBox = body.querySelector('#tp-demos')!;
      for (const demo of COMMUNITY_DEMO_MODULES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'qmx-btn qmx-btn-outline qmx-btn-sm';
        b.textContent = `+ ${demo.title}`;
        b.title = demo.subtitle;
        b.addEventListener('click', async () => {
          this.draftCode = demo.code;
          try {
            const mf = await this.kernel.installThirdPartyFromCode(demo.code);
            this.kernel.toast(`已热安装示范模块：${mf.name}`);
            this.renderCenter();
          } catch (err) {
            this.kernel.toast(`安装失败：${(err as Error).message}`);
          }
        });
        demosBox.appendChild(b);
      }

      body.querySelector('#tp-import-file')?.addEventListener('click', () => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.js,.mjs,text/javascript';
        inp.onchange = async () => {
          const f = inp.files?.[0];
          if (!f) return;
          try {
            const code = await f.text();
            this.draftCode = code;
            const mf = await this.kernel.installThirdPartyFromCode(code);
            this.kernel.toast(`已导入并启用模块：${mf.name}`);
            this.renderCenter();
          } catch (err) {
            this.kernel.toast(`导入失败：${(err as Error).message}`);
          }
        };
        inp.click();
      });

      body.querySelector('#tp-url-btn')?.addEventListener('click', async () => {
        const url = (body.querySelector('#tp-url-inp') as HTMLInputElement).value.trim();
        if (!url) return;
        const ok = window.confirm(
          `安全确认：即将从远程加载第三方脚本：\n${url}\n\n第三方模块与当前页面同权运行（可读取当前文档与本地配置），确认来源可信并继续？`
        );
        if (!ok) return;
        try {
          const mf = await this.kernel.installThirdPartyFromUrl(url);
          this.kernel.toast(`已从远程加载模块：${mf.name}`);
          this.renderCenter();
        } catch (err) {
          this.kernel.toast(`远程加载失败：${(err as Error).message}`);
        }
      });

      const codeInp = body.querySelector('#tp-code-inp') as HTMLTextAreaElement;
      codeInp.addEventListener('input', () => (this.draftCode = codeInp.value));
      body.querySelector('#tp-code-install')?.addEventListener('click', async () => {
        const ok = window.confirm(
          '安全确认：即将热执行粘贴的 ES Module 代码。\n第三方模块拥有当前页面完整执行权限，确认已核对代码内容？'
        );
        if (!ok) return;
        try {
          const mf = await this.kernel.installThirdPartyFromCode(codeInp.value);
          this.kernel.toast(`模块「${mf.name}」已热挂载生效`);
          this.renderCenter();
        } catch (err) {
          this.kernel.toast(`脚本校验失败：${(err as Error).message}`);
        }
      });
      body.scrollTop = prevScroll;
      return;
    }

    // Dev & Safe Mode tab
    const updSummary = isTauriDesktop() && this.desktopUpdater ? this.desktopUpdater.getStatusSummary() : null;
    const desktopUpdaterCard = updSummary
      ? `
      <div class="qmx-mc-group">
        <div class="qmx-mc-group-title"><span>桌面端版本与自动更新</span><span>v${escapeHtml(this.kernel.version)}</span></div>
        <p class="qmx-mod-desc" style="margin:0 0 8px;">
          内置 Tauri 2 官方 <strong>Ed25519 签名热更新</strong>，自动适配系统代理；原地覆盖升级，本地文档、离线字体库、模块配置与已下载 AI 模型全部保留。
        </p>
        <div class="qmx-mc-summary" style="margin-bottom:8px;">
          <span>状态：<strong>${escapeHtml(updSummary.statusText)}</strong></span>
        </div>
        <div class="qmx-row-gap" style="flex-wrap:wrap;">
          <button type="button" class="qmx-btn qmx-btn-outline" id="btn-check-desktop-update" ${updSummary.checking || updSummary.installing ? 'disabled' : ''}>
            ${updSummary.checking ? '正在检查…' : '检查新版本'}
          </button>
          ${
            updSummary.info?.available && updSummary.info.version
              ? `<button type="button" class="qmx-btn qmx-btn-primary" id="btn-open-desktop-update">查看并升级 v${escapeHtml(updSummary.info.version)}</button>`
              : ''
          }
        </div>
      </div>
      `
      : '';

    body.innerHTML = `
      ${desktopUpdaterCard}
      <div class="qmx-mc-group">
        <div class="qmx-mc-group-title"><span>微内核扩展契约</span><span>SDK v${this.kernel.version}</span></div>
        <p class="qmx-mod-desc" style="margin:0 0 8px;">
          导出 <code>manifest</code> 与 <code>setup(ctx)</code> 即可挂载到顶栏、侧栏、底栏、编辑器扩展、阅读管线与导出钩子；卸载时内核自动回收资源。
        </p>
        <textarea class="qmx-textarea" readonly style="min-height:175px;">export default {
  manifest: {
    id: 'my-awesome-module',
    name: '我的扩展',
    version: '1.0.0',
    description: '示例：向顶栏加一个插入日期按钮',
    category: 'community'
  },
  setup(ctx) {
    const btn = document.createElement('button');
    btn.className = 'qmx-btn';
    btn.textContent = '插入日期';
    btn.onclick = () => ctx.insertText(new Date().toISOString().slice(0, 10));
    ctx.registerSlot('topRight', btn);
  }
};</textarea>
      </div>

      <div class="qmx-mc-group">
        <div class="qmx-mc-group-title"><span>配置快照（一键迁移 / 分享）</span></div>
        <p class="qmx-mod-desc" style="margin:0 0 10px;">
          将「已启用模块 + 主题/背景/字体 + 自定义 CSS + 模块参数」打包为单份 JSON（自动脱敏远程 API Key），跨设备或切换工作流一键还原。
        </p>
        <div class="qmx-row-gap" style="flex-wrap:wrap;">
          <button type="button" class="qmx-btn qmx-btn-outline" id="btn-export-snapshot">导出配置快照 (.json)</button>
          <button type="button" class="qmx-btn qmx-btn-outline" id="btn-import-snapshot">导入配置快照…</button>
        </div>
      </div>

      <div class="qmx-mc-group">
        <div class="qmx-mc-group-title"><span>安全模式与重置引导</span></div>
        <p class="qmx-mod-desc" style="margin:0 0 10px;">
          若第三方脚本异常，随时通过 <code>?safe=1</code> 启动纯裸核安全模式（跳过全部模块），或重开首次方案选择向导。
        </p>
        <div class="qmx-row-gap" style="flex-wrap:wrap;">
          <a class="qmx-btn qmx-btn-outline" href="/editor?safe=1">安全模式重启 (?safe=1)</a>
          <button type="button" class="qmx-btn qmx-btn-outline" id="btn-reopen-onboard">重开初始方案向导</button>
        </div>
      </div>
    `;

    body.querySelector('#btn-check-desktop-update')?.addEventListener('click', () => {
      void this.desktopUpdater?.checkNow({ silent: false });
    });
    body.querySelector('#btn-open-desktop-update')?.addEventListener('click', () => {
      this.close();
      this.desktopUpdater?.openModal();
    });

    body.querySelector('#btn-export-snapshot')?.addEventListener('click', () => {
      const json = this.kernel.exportConfigSnapshot();
      const stamp = new Date().toISOString().slice(0, 10);
      downloadBlob(json, `qmarkdownx-snapshot-${stamp}.json`, 'application/json');
      this.kernel.toast('已导出 Qmarkdownx 配置快照（API Key 已自动脱敏）');
    });
    body.querySelector('#btn-import-snapshot')?.addEventListener('click', () => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.json,application/json';
      inp.onchange = async () => {
        const f = inp.files?.[0];
        if (!f) return;
        try {
          const res = await this.kernel.importConfigSnapshot(await f.text());
          this.kernel.toast(`快照已还原：${res.enabledCount} 个模块 · ${res.keysCount} 项配置`);
          this.renderCenter();
        } catch (err) {
          this.kernel.toast(`导入快照失败：${(err as Error).message}`);
        }
      };
      inp.click();
    });

    body.querySelector('#btn-reopen-onboard')?.addEventListener('click', () => {
      this.close();
      this.showOnboarding();
    });
    body.scrollTop = prevScroll;
  }

  private renderBuiltinGroups(container: HTMLElement): void {
    container.innerHTML = '';
    const q = this.searchQuery.trim().toLowerCase();
    const entries = this.kernel.getBuiltinEntries();
    const order: ModuleCategory[] = ['reading', 'writing', 'syntax', 'appearance', 'io'];
    let shown = 0;

    for (const cat of order) {
      const group = entries.filter((e) => {
        if (e.manifest.category !== cat) return false;
        if (!q) return true;
        const m = this.kernel.getActiveManifest(e.manifest.id) || e.manifest;
        return (
          m.name.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.id.toLowerCase().includes(q)
        );
      });
      if (!group.length) continue;

      const enabledCount = group.filter((g) => this.kernel.isModuleEnabled(g.manifest.id)).length;
      const sec = document.createElement('div');
      sec.className = 'qmx-mc-group';

      const title = document.createElement('div');
      title.className = 'qmx-mc-group-title';
      title.innerHTML = `<span>${escapeHtml(CATEGORY_LABELS[cat])}</span><span>${enabledCount}/${group.length}</span>`;
      sec.appendChild(title);

      for (const item of group) {
        shown++;
        const m = this.kernel.getActiveManifest(item.manifest.id) || item.manifest;
        const on = this.kernel.isModuleEnabled(m.id);
        const err = this.kernel.getModuleError(m.id);
        const infoOpen = this.openInfoIds.has(m.id);
        const hasSettings = Boolean(on && m.settingsSchema?.length);
        const settingsOpen = this.openSettingsIds.has(m.id);

        const card = document.createElement('div');
        card.className = 'qmx-mod-card' + (on ? ' is-on' : '');
        card.innerHTML = `
          <div class="qmx-mod-head">
            <div class="qmx-mod-title-row">
              <span class="qmx-mod-name">${escapeHtml(m.name)}</span>
              <button type="button" class="qmx-info-dot${infoOpen ? ' is-open' : ''}" data-mod-info aria-expanded="${infoOpen}" aria-label="查看 ${escapeHtml(m.name)} 详情" title="查看详细说明">?</button>
            </div>
            <div class="qmx-mod-actions">
              ${
                hasSettings
                  ? `<button type="button" class="qmx-mod-gear-btn${settingsOpen ? ' is-open' : ''}" data-mod-gear aria-expanded="${settingsOpen}">设置</button>`
                  : ''
              }
              <label class="qmx-switch" aria-label="开关 ${escapeHtml(m.name)}">
                <input type="checkbox" ${on ? 'checked' : ''} />
                <span class="qmx-switch-track"></span>
              </label>
            </div>
          </div>
          ${
            infoOpen
              ? `<div class="qmx-mod-info-pop">
                  <div>${escapeHtml(m.description)}</div>
                  <div class="qmx-mod-info-meta">
                    ${m.weightHint ? `<span class="qmx-mod-weight">${escapeHtml(m.weightHint)}</span>` : ''}
                    <span class="qmx-mod-weight">v${escapeHtml(m.version)}</span>
                    ${on && this.kernel.getModuleSetupMs(m.id) !== undefined ? `<span class="qmx-mod-weight">启动 ${this.kernel.getModuleSetupMs(m.id)} ms</span>` : ''}
                  </div>
                </div>`
              : ''
          }
          ${err ? `<div class="qmx-mod-error">加载异常：${escapeHtml(err.message)}</div>` : ''}
        `;

        card.querySelector('[data-mod-info]')?.addEventListener('click', () => {
          if (this.openInfoIds.has(m.id)) this.openInfoIds.delete(m.id);
          else this.openInfoIds.add(m.id);
          this.renderBuiltinGroups(container);
        });

        card.querySelector('[data-mod-gear]')?.addEventListener('click', () => {
          if (this.openSettingsIds.has(m.id)) this.openSettingsIds.delete(m.id);
          else this.openSettingsIds.add(m.id);
          this.renderBuiltinGroups(container);
        });

        card.querySelector<HTMLInputElement>('.qmx-switch input')?.addEventListener('change', async (ev) => {
          const checked = (ev.target as HTMLInputElement).checked;
          if (checked) await this.kernel.enableBuiltinModule(m.id);
          else {
            this.openSettingsIds.delete(m.id);
            await this.kernel.disableModule(m.id);
          }
          this.renderCenter();
        });

        const settingsForm = this.renderSettingsForm(m);
        if (settingsForm) card.appendChild(settingsForm);
        sec.appendChild(card);
      }
      container.appendChild(sec);
    }

    if (!shown) {
      container.innerHTML = '<div class="qmx-empty-hint">未找到匹配的模块，请更换关键词。</div>';
    }
  }
}
