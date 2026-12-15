import './styles/core.css';

import { desktopGetStartupFile, isTauriDesktop } from './kernel/desktopBridge';
import { QmarkdownxKernel } from './kernel/kernelHost';
import { ModuleCenterController } from './kernel/onboardingAndCenter';
import { BUILTIN_MODULES } from './modules/registry';

export interface EditorMountHandle {
  kernel: QmarkdownxKernel;
  center: ModuleCenterController;
}

export async function mountEditorApp(
  appEl: HTMLElement,
  onNavigatePortal?: (path: string) => void
): Promise<EditorMountHandle> {
  const kernel = new QmarkdownxKernel(appEl, BUILTIN_MODULES);
  const center = new ModuleCenterController(kernel);

  kernel.setUICallbacks({
    onOpenModuleCenter: () => center.open(),
    onModulesUpdated: () => center.refresh(),
    onNavigatePortal
  });

  kernel.mountCore();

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

  if (!kernel.isOnboarded()) {
    center.showOnboarding();
    if (isTauriDesktop()) {
      const startup = await desktopGetStartupFile();
      if (startup) void kernel.openDesktopPath(startup, false);
    }
    return { kernel, center };
  }

  await kernel.bootEnabledModules();
  await restoreDesktopFile();
  return { kernel, center };
}
