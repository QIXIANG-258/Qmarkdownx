import type { QMarkdownxAPI, QmxCommand, QmxExportHook, QmxPlugin, SnippetItem, ThemePack, ViewMode } from './types';

declare global {
  interface Window {
    QMarkdownx?: QMarkdownxAPI;
  }
}

export interface PluginHostBindings {
  getMarkdown: () => string;
  setMarkdown: (md: string) => void;
  insertText: (text: string) => void;
  getMode: () => ViewMode;
  setMode: (mode: ViewMode) => void;
  onRegisterTheme: (theme: ThemePack) => void;
  onApplyTheme: (themeId: string) => void;
  onRegisterCommand: (cmd: QmxCommand) => void;
  onRegisterSnippet: (snippet: SnippetItem) => void;
  onRegisterExportHook: (hook: QmxExportHook) => void;
}

export function createPluginAPI(bindings: PluginHostBindings): QMarkdownxAPI {
  const installed = new Set<string>();

  const api: QMarkdownxAPI = {
    version: '0.1.0',
    getMarkdown: bindings.getMarkdown,
    setMarkdown: bindings.setMarkdown,
    insertText: bindings.insertText,
    getMode: bindings.getMode,
    setMode: bindings.setMode,
    registerTheme: bindings.onRegisterTheme,
    applyTheme: bindings.onApplyTheme,
    registerCommand: bindings.onRegisterCommand,
    registerSnippet: bindings.onRegisterSnippet,
    registerExportHook: bindings.onRegisterExportHook,
    use(plugin: QmxPlugin) {
      if (!plugin || !plugin.id || installed.has(plugin.id)) return;
      installed.add(plugin.id);
      plugin.setup(api);
    }
  };

  window.QMarkdownx = api;
  return api;
}
