import type { QmarkdownxKernel } from './kernelHost';
import type { ModuleCategory, QmxModuleManifest, SettingField } from './types';
import { PRESET_PROFILES } from '../modules/registry';
import { COMMUNITY_DEMO_MODULES } from './thirdPartyLoader';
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

export class ModuleCenterController {
  private kernel: QmarkdownxKernel;
  private centerOpen = false;
  private centerTab: CenterTab = 'builtin';
  private draftCode = COMMUNITY_DEMO_MODULES[0].code;
  private rootWrap: HTMLElement;
  private onboardingWrap: HTMLElement;

  constructor(kernel: QmarkdownxKernel) {
    this.kernel = kernel;
    this.rootWrap = document.createElement('div');
    this.onboardingWrap = document.createElement('div');
    document.body.append(this.rootWrap, this.onboardingWrap);
    this.mountCenterShell();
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
            <div class="qmx-drawer-sub">本体为地基 · 按需懒加载 · 第三方开放扩展</div>
          </div>
          <button type="button" class="qmx-icon-btn" id="qmx-mc-close" aria-label="关闭">×</button>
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
    if (!manifest.settingsSchema?.length || !this.kernel.isModuleEnabled(manifest.id)) return null;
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

    if (f.type === 'boolean') {
      wrap.innerHTML = `
        <label class="qmx-field-row" style="cursor:pointer;font-weight:500;">
          <span>${escapeHtml(f.label)}</span>
          <input type="checkbox" ${curVal ? 'checked' : ''} />
        </label>
        ${f.description ? `<small>${escapeHtml(f.description)}</small>` : ''}
      `;
      wrap.querySelector('input')?.addEventListener('change', (e) => {
        this.kernel.setModuleSetting(manifest, f.key, (e.target as HTMLInputElement).checked);
      });
      return wrap;
    }

    const label = document.createElement('label');
    label.textContent = f.label;
    wrap.appendChild(label);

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
      ta.style.minHeight = '80px';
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

    if (f.description) {
      const sm = document.createElement('small');
      sm.textContent = f.description;
      wrap.appendChild(sm);
    }
    return wrap;
  }

  private renderCenter(): void {
    const body = this.rootWrap.querySelector('#qmx-mc-body') as HTMLElement;
    if (!body) return;

    this.rootWrap.querySelectorAll<HTMLButtonElement>('[data-mc-tab]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.mcTab === this.centerTab);
    });

    if (this.centerTab === 'builtin') {
      body.innerHTML = '';
      // Quick preset bar
      const topBar = document.createElement('div');
      topBar.className = 'qmx-mc-presets';
      topBar.innerHTML = `
        <span class="qmx-mc-preset-label">一键切换方案</span>
        <div class="qmx-row-gap">
          <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-qp="bare">极简裸核 (0)</button>
          <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-qp="writer">轻量写作 (4)</button>
          <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-qp="studio">全功能 (${PRESET_PROFILES[2].modules.length})</button>
        </div>
      `;
      topBar.querySelectorAll<HTMLButtonElement>('[data-qp]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const p = PRESET_PROFILES.find((x) => x.id === btn.dataset.qp);
          if (!p) return;
          await this.kernel.applyPreset(p.modules);
          this.kernel.toast(`已切换至「${p.name}」`);
          this.renderCenter();
        });
      });
      body.appendChild(topBar);

      const entries = this.kernel.getBuiltinEntries();
      const order: ModuleCategory[] = ['reading', 'writing', 'syntax', 'appearance', 'io'];
      for (const cat of order) {
        const group = entries.filter((e) => e.manifest.category === cat);
        if (!group.length) continue;
        const sec = document.createElement('div');
        sec.className = 'qmx-mc-group';
        const title = document.createElement('div');
        title.className = 'qmx-mc-group-title';
        title.textContent = CATEGORY_LABELS[cat];
        sec.appendChild(title);

        for (const item of group) {
          const m = this.kernel.getActiveManifest(item.manifest.id) || item.manifest;
          const on = this.kernel.isModuleEnabled(m.id);
          const err = this.kernel.getModuleError(m.id);

          const card = document.createElement('div');
          card.className = 'qmx-mod-card' + (on ? ' is-on' : '');
          card.innerHTML = `
            <div class="qmx-mod-head">
              <div>
                <div class="qmx-mod-name">${escapeHtml(m.name)} <span class="qmx-mod-weight">${escapeHtml(m.weightHint || '')}</span></div>
                <div class="qmx-mod-desc">${escapeHtml(m.description)}</div>
              </div>
              <label class="qmx-switch" aria-label="开关 ${escapeHtml(m.name)}">
                <input type="checkbox" ${on ? 'checked' : ''} />
                <span class="qmx-switch-track"></span>
              </label>
            </div>
            ${err ? `<div class="qmx-mod-error">加载异常：${escapeHtml(err.message)}</div>` : ''}
          `;
          card.querySelector<HTMLInputElement>('.qmx-switch input')?.addEventListener('change', async (ev) => {
            const checked = (ev.target as HTMLInputElement).checked;
            if (checked) await this.kernel.enableBuiltinModule(m.id);
            else await this.kernel.disableModule(m.id);
            this.renderCenter();
          });

          const settingsForm = this.renderSettingsForm(m);
          if (settingsForm) card.appendChild(settingsForm);
          sec.appendChild(card);
        }
        body.appendChild(sec);
      }
      return;
    }

    if (this.centerTab === 'thirdparty') {
      const records = this.kernel.getThirdPartyRecords();
      body.innerHTML = `
        <div class="qmx-mc-group">
          <div class="qmx-mc-group-title">已安装的第三方模块（${records.length}）</div>
          <div id="tp-installed-list" style="display:flex;flex-direction:column;gap:8px;"></div>
        </div>

        <div class="qmx-mc-group">
          <div class="qmx-mc-group-title">一键体验社区示范模块</div>
          <div class="qmx-row-gap" style="flex-wrap:wrap;" id="tp-demos"></div>
        </div>

        <div class="qmx-mc-group">
          <div class="qmx-mc-group-title">方式 1：导入本地 .js / .mjs 模块文件</div>
          <button type="button" class="qmx-btn qmx-btn-outline" id="tp-import-file">选择本地 ES Module 文件热加载…</button>
        </div>

        <div class="qmx-mc-group">
          <div class="qmx-mc-group-title">方式 2：从远程 ESM URL 安装</div>
          <div class="qmx-row-gap">
            <input type="url" class="qmx-input" id="tp-url-inp" placeholder="https://cdn.jsdelivr.net/.../my-module.mjs" />
            <button type="button" class="qmx-btn qmx-btn-outline" id="tp-url-btn">加载</button>
          </div>
          <small style="color:var(--qmx-ink-faint);font-size:11.5px;">安全提示：第三方模块拥有当前页面执行权限，仅安装来自你信任作者的模块。</small>
        </div>

        <div class="qmx-mc-group">
          <div class="qmx-mc-group-title">方式 3：直接粘贴 / 编写模块代码热安装</div>
          <textarea class="qmx-textarea" id="tp-code-inp" spellcheck="false" style="min-height:190px;">${escapeHtml(this.draftCode)}</textarea>
          <div class="qmx-field-row" style="margin-top:8px;">
            <small style="color:var(--qmx-ink-faint);">标准 ES Module，导出 { manifest, setup(ctx) }</small>
            <button type="button" class="qmx-btn qmx-btn-primary" id="tp-code-install">验证并热安装</button>
          </div>
        </div>
      `;

      const instList = body.querySelector('#tp-installed-list')!;
      if (!records.length) {
        instList.innerHTML = '<div class="qmx-empty-hint" style="padding:12px;">尚未安装第三方模块，可点下方示范模块一键体验热插拔。</div>';
      } else {
        for (const rec of records) {
          const m = this.kernel.getActiveManifest(rec.id);
          const on = this.kernel.isModuleEnabled(rec.id);
          const err = this.kernel.getModuleError(rec.id);
          const card = document.createElement('div');
          card.className = 'qmx-mod-card' + (on ? ' is-on' : '');
          card.innerHTML = `
            <div class="qmx-mod-head">
              <div>
                <div class="qmx-mod-name">${escapeHtml(m?.name || rec.name)} <span class="qmx-mod-weight">${rec.sourceType === 'url' ? '远程 URL' : '本地代码'}</span></div>
                <div class="qmx-mod-desc">${escapeHtml(m?.description || rec.url || rec.id)}</div>
              </div>
              <div class="qmx-row-gap">
                <label class="qmx-switch">
                  <input type="checkbox" ${on ? 'checked' : ''} />
                  <span class="qmx-switch-track"></span>
                </label>
                <button type="button" class="qmx-btn qmx-btn-sm" data-uninstall>卸载</button>
              </div>
            </div>
            ${err ? `<div class="qmx-mod-error">运行错误：${escapeHtml(err.message)}</div>` : ''}
          `;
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
        b.className = 'qmx-btn qmx-btn-outline';
        b.textContent = `+ 试用：${demo.title}`;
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
        try {
          const mf = await this.kernel.installThirdPartyFromCode(codeInp.value);
          this.kernel.toast(`模块「${mf.name}」已热挂载生效`);
          this.renderCenter();
        } catch (err) {
          this.kernel.toast(`脚本校验失败：${(err as Error).message}`);
        }
      });
      return;
    }

    // Dev & Safe Mode tab
    body.innerHTML = `
      <div class="qmx-mc-group">
        <div class="qmx-mc-group-title">微内核扩展契约（QmxModule SDK v${this.kernel.version}）</div>
        <p class="qmx-mod-desc" style="margin-bottom:8px;">
          任何模块只要导出 <code>manifest</code> 与 <code>setup(ctx)</code> 即可挂载到顶栏、侧栏、底栏、编辑器 CodeMirror 扩展、阅读器渲染管线、图片粘贴钩子与导出管线。模块卸载时，内核自动回收其全部注册资源。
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
        <div class="qmx-mc-group-title">安全模式与故障自救</div>
        <p class="qmx-mod-desc" style="margin-bottom:10px;">
          若某个第三方脚本异常影响使用，随时可用 <code>?safe=1</code> 参数进入纯裸核安全模式（跳过全部模块），或重开首次装配引导界面。
        </p>
        <div class="qmx-row-gap" style="flex-wrap:wrap;">
          <a class="qmx-btn qmx-btn-outline" href="?safe=1">以安全模式重启 (?safe=1)</a>
          <button type="button" class="qmx-btn qmx-btn-outline" id="btn-reopen-onboard">重新打开初始方案选择页</button>
        </div>
      </div>
    `;

    body.querySelector('#btn-reopen-onboard')?.addEventListener('click', () => {
      this.close();
      this.showOnboarding();
    });
  }
}
