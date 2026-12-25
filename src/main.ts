import './styles/fonts.css';
import './styles/tokens.css';

import { isTauriDesktop } from './kernel/desktopBridge';

type AppRoute = 'home' | 'guide' | 'editor';

let editorMounted = false;
let editorMounting: Promise<void> | null = null;
let portalModulePromise: Promise<typeof import('./portal/portal')> | null = null;

function resolveRoute(pathname: string, search: string): AppRoute {
  // Desktop app ALWAYS boots straight into the editor — zero landing splash
  if (isTauriDesktop()) return 'editor';
  if (new URLSearchParams(search).get('safe') === '1') return 'editor';
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/editor' || clean === '/app') return 'editor';
  if (clean === '/guide' || clean === '/docs') return 'guide';
  return 'home';
}

function updateDocumentTitle(route: AppRoute): void {
  if (route === 'guide') {
    document.title = '使用指南 — Qmarkdownx';
  } else if (route === 'home') {
    document.title = 'Qmarkdownx — 微内核、模块化、开源的 Markdown 写作机器';
  }
}

function resolveInitialEditorDark(cameFromDarkPortal: boolean): boolean {
  try {
    const raw = localStorage.getItem('qmarkdownx:mod:themes:state');
    if (raw) {
      const saved = JSON.parse(raw) as {
        themeId?: string;
        pack?: { activePackId?: string | null; variant?: string };
      };
      if (saved.pack?.activePackId) {
        return saved.pack.variant !== 'light';
      }
      if (saved.themeId) {
        return saved.themeId === 'ink-night';
      }
    }
  } catch {
    // ignore storage errors
  }
  const prefersDark =
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const intent = cameFromDarkPortal || prefersDark;
  try {
    sessionStorage.setItem('qmx:initial-dark-intent', intent ? '1' : '0');
  } catch {
    // ignore
  }
  return intent;
}

async function applyRoute(route: AppRoute): Promise<void> {
  const portalEl = document.getElementById('portal-root');
  const appEl = document.getElementById('app');
  if (!portalEl || !appEl) return;

  if (route === 'editor') {
    const cameFromDarkPortal = document.documentElement.hasAttribute('data-portal-dark');
    const wantDark = resolveInitialEditorDark(cameFromDarkPortal);
    document.documentElement.classList.remove('qmx-is-portal');
    document.body.classList.remove('qmx-is-portal');
    document.documentElement.removeAttribute('data-portal-dark');
    document.documentElement.setAttribute('data-theme', wantDark ? 'dark' : 'light');
    portalEl.hidden = true;
    appEl.hidden = false;

    if (!editorMounted && !editorMounting) {
      editorMounting = (async () => {
        const { mountEditorApp } = await import('./editorEntry');
        await mountEditorApp(appEl, (path) => navigate(path));
        editorMounted = true;
      })();
    }
    if (editorMounting) await editorMounting;
    return;
  }

  // Web Portal (/ or /guide): lazy-load portal without touching CodeMirror!
  appEl.hidden = true;
  portalEl.hidden = false;
  document.documentElement.classList.add('qmx-is-portal');
  document.body.classList.add('qmx-is-portal');
  updateDocumentTitle(route);

  if (!portalModulePromise) {
    portalModulePromise = import('./portal/portal');
  }
  const { renderPortal } = await portalModulePromise;
  renderPortal(portalEl, route, (path) => navigate(path), editorMounted);
  if (!window.location.hash) {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

function navigate(path: string): void {
  if (isTauriDesktop()) return;
  const targetUrl = new URL(path, window.location.origin);
  if (
    targetUrl.pathname !== window.location.pathname ||
    targetUrl.search !== window.location.search ||
    targetUrl.hash !== window.location.hash
  ) {
    window.history.pushState({}, '', targetUrl.pathname + targetUrl.search + targetUrl.hash);
  }
  const route = resolveRoute(targetUrl.pathname, targetUrl.search);
  void applyRoute(route).then(() => {
    if (targetUrl.hash) {
      const targetEl = document.getElementById(targetUrl.hash.slice(1));
      targetEl?.scrollIntoView({ behavior: 'smooth' });
    }
  });
}

function reportHostedVisit(): void {
  if (location.hostname !== 'qmarkdownx.qxtime.dev') return;
  const k = 'qx_v_qmd_' + new Date(Date.now() + 288e5).toISOString().slice(0, 10);
  try {
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, '1');
  } catch {
    return;
  }
  fetch('https://universe.qxtime.dev/api/visits?site=qmarkdownx', {
    method: 'POST',
    mode: 'cors',
    keepalive: true
  }).catch(() => {
    try {
      sessionStorage.removeItem(k);
    } catch {
      // ignore
    }
  });
}

window.addEventListener('popstate', () => {
  void applyRoute(resolveRoute(window.location.pathname, window.location.search));
});

void applyRoute(resolveRoute(window.location.pathname, window.location.search));
reportHostedVisit();
