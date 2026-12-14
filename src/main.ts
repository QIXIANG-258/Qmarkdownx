import './styles/tokens.css';
import './styles/core.css';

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

  // 2. First launch: let the user pick their preset with transparent pros/trade-offs
  if (!kernel.isOnboarded()) {
    center.showOnboarding();
    return;
  }

  // 3. Returning visit: lazily load ONLY the user's enabled modules
  await kernel.bootEnabledModules();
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
