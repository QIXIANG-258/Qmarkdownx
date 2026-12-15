import './styles/tokens.css';
import './styles/core.css';

import { desktopGetStartupFile, isTauriDesktop } from './kernel/desktopBridge';
import { QmarkdownxKernel } from './kernel/kernelHost';
import { ModuleCenterController } from './kernel/onboardingAndCenter';
import { BUILTIN_MODULES } from './modules/registry';

async function bootstrap(): Promise<void> {
  const appEl = document.getElementById('app');
  if (!appEl) return;

  // 1. Mount ONLY the ultra-lightweight microkernel foundation
  const kernel = new QmarkdownxKernel(appEl, BUILTIN_MODULES);
  const center = new ModuleCenterController(kernel);

  kernel.setUICallbacks({
    onOpenModuleCenter: () => center.open(),
    onModulesUpdated: () => center.refresh()
  });

  kernel.mountCore();

  // Desktop native file drop & startup file / last-file restoration
  if (isTauriDesktop()) {
    window.addEventListener('qmx:native-drop', (ev) => {
      const paths = (ev as CustomEvent<{ paths?: string[] }>).detail?.paths || [];
      if (paths.length) void kernel.openDesktopPath(paths[0], false);
    });
  }

  const restoreDesktopFile = async () => {
    if (!isTauriDesktop()) return;
    const startup = await desktopGetStartupFile();
    if (startup) {
      await kernel.openDesktopPath(startup, false);
      return;
    }
    const lastPath = kernel.getLastDesktopFilePath();
    if (lastPath) {
      await kernel.openDesktopPath(lastPath, true);
    }
  };

  // 2. First launch: let the user pick their preset with transparent pros/trade-offs
  if (!kernel.isOnboarded()) {
    center.showOnboarding();
    const startup = await desktopGetStartupFile();
    if (startup) void kernel.openDesktopPath(startup, false);
    return;
  }

  // 3. Returning visit: lazily load ONLY the user's enabled modules
  await kernel.bootEnabledModules();
  await restoreDesktopFile();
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

bootstrap();
reportHostedVisit();
