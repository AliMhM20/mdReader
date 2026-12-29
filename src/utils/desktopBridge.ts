import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { open as tauriOpenDialog, save as tauriSaveDialog, confirm as tauriConfirmDialog } from '@tauri-apps/plugin-dialog';

export interface DesktopFilePayload {
  name: string;
  path: string;
  content: string;
}

export function isTauriApp(): boolean {
  return Boolean(
    typeof window !== 'undefined' &&
      (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
  );
}

export function normalizePathForCompare(filePath?: string | null): string {
  if (!filePath) return '';
  return filePath.replace(/\//g, '\\').replace(/^\\\\\?\\/, '').trim().toLowerCase();
}

export function extractFileName(filePath: string, fallback: string = 'document.md'): string {
  const parts = filePath.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] || fallback;
}

export async function getTauriOpenedFile(): Promise<DesktopFilePayload | null> {
  if (!isTauriApp()) return null;
  try {
    return await invoke<DesktopFilePayload | null>('get_opened_file');
  } catch (err) {
    console.error('Failed to read startup file from Tauri:', err);
    return null;
  }
}

export async function readTauriFile(path: string): Promise<DesktopFilePayload> {
  return await invoke<DesktopFilePayload>('read_file_path', { path });
}

export async function writeTauriFile(path: string, content: string): Promise<string> {
  return await invoke<string>('write_file_path', { path, content });
}

export async function pickOpenFilesTauri(): Promise<DesktopFilePayload[]> {
  const selected = await tauriOpenDialog({
    multiple: true,
    filters: [
      {
        name: 'Markdown & Text',
        extensions: ['md', 'markdown', 'mdx', 'txt', 'text', 'log', 'csv'],
      },
      {
        name: 'All Files',
        extensions: ['*'],
      },
    ],
  });
  if (!selected) return [];
  const paths = Array.isArray(selected) ? selected : [selected];
  const results: DesktopFilePayload[] = [];
  for (const p of paths) {
    if (typeof p === 'string' && p.trim()) {
      results.push(await readTauriFile(p));
    }
  }
  return results;
}

export interface SaveFilterSpec {
  name: string;
  extensions: string[];
}

export async function pickSavePathTauri(
  defaultPath: string,
  filters: SaveFilterSpec[]
): Promise<string | null> {
  const selected = await tauriSaveDialog({
    defaultPath,
    filters,
  });
  return typeof selected === 'string' && selected.trim() ? selected : null;
}

export async function onTauriOpenFile(
  handler: (file: DesktopFilePayload) => void
): Promise<UnlistenFn | null> {
  if (!isTauriApp()) return null;
  try {
    return await listen<DesktopFilePayload>('open-file-from-os', (event) => {
      if (event.payload && typeof event.payload.path === 'string') {
        handler(event.payload);
      }
    });
  } catch (err) {
    console.warn('Failed to listen for open-file-from-os event:', err);
    return null;
  }
}

export async function confirmDialog(message: string, title: string = 'mdReader'): Promise<boolean> {
  if (isTauriApp()) {
    try {
      return await tauriConfirmDialog(message, {
        title,
        kind: 'warning',
        okLabel: 'تأیید',
        cancelLabel: 'انصراف',
      });
    } catch {
      return window.confirm(message);
    }
  }
  return window.confirm(message);
}

export async function registerTauriCloseGuard(
  hasUnsaved: () => boolean
): Promise<UnlistenFn | null> {
  if (!isTauriApp()) return null;
  try {
    const win = getCurrentWindow();
    return await win.onCloseRequested(async (event) => {
      if (!hasUnsaved()) return;
      event.preventDefault();
      const shouldClose = await confirmDialog(
        'برخی از اسناد دارای تغییرات ذخیره نشده هستند. آیا بدون ذخیره می‌خواهید برنامه را ببندید؟',
        'تغییرات ذخیره نشده'
      );
      if (shouldClose) {
        await win.destroy();
      }
    });
  } catch (err) {
    console.warn('Failed to register Tauri close guard:', err);
    return null;
  }
}
