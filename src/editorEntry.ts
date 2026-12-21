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

    // Lazy-load manual signed desktop updater ONLY inside Tauri desktop shell (0 KB on Web, 0 background checks)
    void import('./kernel/desktopUpdater').then(({ DesktopUpdaterController }) => {
      const updater = new DesktopUpdaterController(kernel, () => center.refresh());
      center.setDesktopUpdater(updater);
      kernel.registerCoreCommand({
        id: 'core:check-update',
        title: '检查桌面端更新（手动 · Ed25519 签名升级）',
        subtitle: '仅在手动触发时检查 GitHub Release 新版本并原地覆盖升级',
        run: () => {
          void updater.checkNow();
        }
      });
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
