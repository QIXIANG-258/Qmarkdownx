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

bootstrap();
