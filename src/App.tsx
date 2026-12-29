/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { TitleBar, SplitLayout } from './components/TitleBar';
import { Toolbar, ViewMode, ThemeMode, DirectionMode } from './components/Toolbar';
import { MarkdownPane, OpenDocument } from './components/MarkdownPane';
import { WelcomeDropZone } from './components/WelcomeDropZone';
import { TableOfContents } from './components/TableOfContents';
import { DocumentStatsBar } from './components/DocumentStatsBar';
import { DropZoneOverlay } from './components/DropZoneOverlay';
import { ExportModal } from './components/ExportModal';
import { PrintSettingsModal } from './components/PrintSettingsModal';
import { UpdateModal } from './components/UpdateModal';
import { SampleFile } from './data/sampleFiles';
import { PERSIAN_FONTS, ENGLISH_FONTS, FontOption } from './data/fonts';
import { getStoredCustomFonts } from './utils/googleFonts';
import {
  renderMarkdown,
  extractHeadings,
  calculateStats,
  isRTL,
  markdownToPlainText,
} from './utils/markdownParser';
import {
  exportAsText,
  exportAsMarkdown,
  buildExportHtmlDocument,
  downloadBlob,
  sanitizeExportFilename,
  copyContent,
} from './utils/exportUtils';
import {
  isTauriApp,
  normalizePathForCompare,
  extractFileName,
  getTauriOpenedFile,
  pickOpenFilesTauri,
  pickSavePathTauri,
  writeTauriFile,
  onTauriOpenFile,
  confirmDialog,
  registerTauriCloseGuard,
  checkDesktopUpdates,
  type DesktopFilePayload,
  type UpdateCheckResult,
} from './utils/desktopBridge';
import {
  PrintSettings,
  loadPrintSettings,
  savePrintSettings,
  applyDynamicPrintCss,
} from './utils/printSettings';

const SETTINGS_STORAGE_KEY = 'md_viewer_settings_v1';
const WORKSPACE_STORAGE_KEY = 'md_viewer_workspace_v1';
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['.md', '.markdown', '.txt', '.text', '.mdx', '.log', '.csv']);

interface ToastMessage {
  id: number;
  text: string;
  type: 'info' | 'error';
}

interface FileSystemWritable {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

interface FileSystemFileHandleLike {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FileSystemWritable>;
}

function isSupportedTextFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lower.slice(dotIdx) : '';
  if (ext && ALLOWED_EXTENSIONS.has(ext)) return true;
  if (file.type && file.type.startsWith('text/')) return true;
  return false;
}

function resolveFontById(
  id: string | undefined,
  builtIn: FontOption[],
  custom: FontOption[],
  fallbackId?: string
): FontOption {
  const all = [...custom, ...builtIn];
  if (id) {
    const found = all.find((f) => f.id === id);
    if (found) return found;
  }
  if (fallbackId) {
    const fallback = builtIn.find((f) => f.id === fallbackId);
    if (fallback) return fallback;
  }
  return builtIn[0];
}

function loadInitialSettings() {
  const customFonts = getStoredCustomFonts();
  const defaultPersian = resolveFontById('sahel', PERSIAN_FONTS, customFonts.persian);
  const defaultEnglish = ENGLISH_FONTS[0];

  if (typeof window === 'undefined' || !window.localStorage) {
    return {
      theme: 'dark' as ThemeMode,
      directionMode: 'auto' as DirectionMode,
      zoomLevel: 100,
      layoutMode: 'single' as SplitLayout,
      persianFont: defaultPersian,
      englishFont: defaultEnglish,
    };
  }

  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return {
        theme: 'dark' as ThemeMode,
        directionMode: 'auto' as DirectionMode,
        zoomLevel: 100,
        layoutMode: 'single' as SplitLayout,
        persianFont: defaultPersian,
        englishFont: defaultEnglish,
      };
    }
    const parsed = JSON.parse(raw);
    const theme: ThemeMode = parsed?.theme === 'light' ? 'light' : 'dark';
    const directionMode: DirectionMode =
      parsed?.directionMode === 'rtl' || parsed?.directionMode === 'ltr'
        ? parsed.directionMode
        : 'auto';
    const zoomLevel =
      typeof parsed?.zoomLevel === 'number'
        ? Math.min(180, Math.max(70, parsed.zoomLevel))
        : 100;
    const layoutMode: SplitLayout =
      parsed?.layoutMode === 'dual' || parsed?.layoutMode === 'triple'
        ? parsed.layoutMode
        : 'single';

    return {
      theme,
      directionMode,
      zoomLevel,
      layoutMode,
      persianFont: resolveFontById(
        parsed?.persianFontId,
        PERSIAN_FONTS,
        customFonts.persian,
        'sahel'
      ),
      englishFont: resolveFontById(parsed?.englishFontId, ENGLISH_FONTS, customFonts.english),
    };
  } catch {
    return {
      theme: 'dark' as ThemeMode,
      directionMode: 'auto' as DirectionMode,
      zoomLevel: 100,
      layoutMode: 'single' as SplitLayout,
      persianFont: defaultPersian,
      englishFont: defaultEnglish,
    };
  }
}

function loadInitialWorkspace(): {
  openFiles: OpenDocument[];
  activeFileId: string | null;
  paneFileIds: [string | null, string | null, string | null];
} {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { openFiles: [], activeFileId: null, paneFileIds: [null, null, null] };
  }
  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return { openFiles: [], activeFileId: null, paneFileIds: [null, null, null] };
    const parsed = JSON.parse(raw);
    const openFiles: OpenDocument[] = Array.isArray(parsed?.openFiles)
      ? parsed.openFiles.filter(
          (f: unknown): f is OpenDocument =>
            Boolean(f) &&
            typeof (f as OpenDocument).id === 'string' &&
            typeof (f as OpenDocument).name === 'string' &&
            typeof (f as OpenDocument).content === 'string'
        )
      : [];
    const activeFileId =
      typeof parsed?.activeFileId === 'string' && openFiles.some((f) => f.id === parsed.activeFileId)
        ? parsed.activeFileId
        : openFiles[0]?.id || null;
    const paneFileIds: [string | null, string | null, string | null] = Array.isArray(
      parsed?.paneFileIds
    )
      ? [
          typeof parsed.paneFileIds[0] === 'string' ? parsed.paneFileIds[0] : null,
          typeof parsed.paneFileIds[1] === 'string' ? parsed.paneFileIds[1] : null,
          typeof parsed.paneFileIds[2] === 'string' ? parsed.paneFileIds[2] : null,
        ]
      : [null, null, null];
    return { openFiles, activeFileId, paneFileIds };
  } catch {
    return { openFiles: [], activeFileId: null, paneFileIds: [null, null, null] };
  }
}

export default function App() {
  const initialSettings = useMemo(() => loadInitialSettings(), []);
  const initialWorkspace = useMemo(() => loadInitialWorkspace(), []);

  // Multi-document state
  const [openFiles, setOpenFiles] = useState<OpenDocument[]>(initialWorkspace.openFiles);
  const [activeFileId, setActiveFileId] = useState<string | null>(initialWorkspace.activeFileId);

  // Multi-pane layout state ('single' | 'dual' | 'triple')
  const [layoutMode, setLayoutMode] = useState<SplitLayout>(
    initialWorkspace.openFiles.length > 0 ? initialSettings.layoutMode : 'single'
  );
  const [paneFileIds, setPaneFileIds] = useState<[string | null, string | null, string | null]>(
    initialWorkspace.paneFileIds
  );
  const [focusedPaneIndex, setFocusedPaneIndex] = useState<number>(0);

  // UI States
  const [viewMode, setViewMode] = useState<ViewMode>('preview');
  const [theme, setTheme] = useState<ThemeMode>(initialSettings.theme);
  const [directionMode, setDirectionMode] = useState<DirectionMode>(initialSettings.directionMode);
  const [zoomLevel, setZoomLevel] = useState<number>(initialSettings.zoomLevel);
  const [isTocOpen, setIsTocOpen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState<boolean>(false);
  const [updateCheckResult, setUpdateCheckResult] = useState<UpdateCheckResult | null>(null);
  const [printSettings, setPrintSettings] = useState<PrintSettings>(() => loadPrintSettings());
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Selected Persian and English Fonts
  const [selectedPersianFont, setSelectedPersianFont] = useState<FontOption>(
    initialSettings.persianFont
  );
  const [selectedEnglishFont, setSelectedEnglishFont] = useState<FontOption>(
    initialSettings.englishFont
  );

  const globalFileInputRef = useRef<HTMLInputElement | null>(null);
  const paneScrollRef0 = useRef<HTMLDivElement | null>(null);
  const paneScrollRef1 = useRef<HTMLDivElement | null>(null);
  const paneScrollRef2 = useRef<HTMLDivElement | null>(null);
  const paneScrollRefs = useMemo(
    () => [paneScrollRef0, paneScrollRef1, paneScrollRef2],
    []
  );
  const fileHandlesRef = useRef<Map<string, FileSystemFileHandleLike>>(new Map());
  const openFilesRef = useRef<OpenDocument[]>(openFiles);
  openFilesRef.current = openFiles;
  const focusedPaneRef = useRef<number>(focusedPaneIndex);
  focusedPaneRef.current = focusedPaneIndex;
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, type: 'info' | 'error' = 'info') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text, type });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3500);
  }, []);

  // Persist user settings
  useEffect(() => {
    try {
      localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify({
          theme,
          directionMode,
          zoomLevel,
          layoutMode,
          persianFontId: selectedPersianFont.id,
          englishFontId: selectedEnglishFont.id,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [theme, directionMode, zoomLevel, layoutMode, selectedPersianFont.id, selectedEnglishFont.id]);

  // Persist open workspace drafts (skip individual docs > 500 KB to respect storage limits)
  useEffect(() => {
    try {
      const serializableFiles = openFiles.filter((f) => f.content.length <= 512 * 1024);
      localStorage.setItem(
        WORKSPACE_STORAGE_KEY,
        JSON.stringify({
          openFiles: serializableFiles,
          activeFileId,
          paneFileIds,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [openFiles, activeFileId, paneFileIds]);

  // Warn before closing/reloading browser tab or Tauri window if unsaved modifications exist
  useEffect(() => {
    if (isTauriApp()) {
      let unlisten: (() => void) | null = null;
      void registerTauriCloseGuard(() => openFilesRef.current.some((f) => f.isModified)).then(
        (fn) => {
          unlisten = fn;
        }
      );
      return () => {
        unlisten?.();
      };
    }

    const hasUnsaved = openFiles.some((f) => f.isModified);
    if (!hasUnsaved) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [openFiles]);

  // Active File reference
  const activeFile = useMemo(() => {
    if (openFiles.length === 0) return null;
    return openFiles.find((f) => f.id === activeFileId) || openFiles[0];
  }, [openFiles, activeFileId]);

  // Only compute activeRenderedHtml when ExportModal or PrintSettingsModal is open
  const activeRenderedHtml = useMemo(() => {
    if ((!isExportModalOpen && !isPrintModalOpen) || !activeFile) return '';
    return renderMarkdown(activeFile.content);
  }, [isExportModalOpen, isPrintModalOpen, activeFile]);

  // Persist print settings & keep dynamic @page CSS synced even for browser-menu print
  useEffect(() => {
    savePrintSettings(printSettings);
    applyDynamicPrintCss(printSettings, activeFile?.name || '');
  }, [printSettings, activeFile?.name]);

  const headings = useMemo(() => {
    return activeFile ? extractHeadings(activeFile.content) : [];
  }, [activeFile]);

  const activeStats = useMemo(() => {
    return activeFile ? calculateStats(activeFile.content, headings.length) : null;
  }, [activeFile, headings.length]);

  const isActiveRtlEffective = useMemo(() => {
    if (!activeFile) return true;
    if (directionMode === 'rtl') return true;
    if (directionMode === 'ltr') return false;
    return isRTL(activeFile.content);
  }, [directionMode, activeFile]);

  const openTextContentAsDoc = useCallback(
    async (
      name: string,
      content: string,
      options?: { handle?: FileSystemFileHandleLike; filePath?: string }
    ) => {
      const handle = options?.handle;
      const filePath = options?.filePath;
      const normalizedIncomingPath = normalizePathForCompare(filePath);
      const currentFiles = openFilesRef.current;

      // Match by canonical filePath first (desktop), fallback to name only when no filePath is present
      const existingIdx = normalizedIncomingPath
        ? currentFiles.findIndex(
            (f) => normalizePathForCompare(f.filePath) === normalizedIncomingPath
          )
        : currentFiles.findIndex((f) => !f.filePath && f.name === name);

      let targetDocId = '';
      if (existingIdx >= 0) {
        const existing = currentFiles[existingIdx];
        if (existing.isModified && existing.content !== content) {
          const shouldOverwrite = await confirmDialog(
            `فایل «${name}» از قبل باز است و تغییرات ذخیره نشده دارد. آیا با نسخه روی دیسک جایگزین شود؟`,
            'باز کردن فایل'
          );
          if (!shouldOverwrite) {
            setActiveFileId(existing.id);
            setPaneFileIds((prev) => {
              const next = [...prev] as [string | null, string | null, string | null];
              next[focusedPaneRef.current] = existing.id;
              return next;
            });
            return;
          }
        }
        targetDocId = existing.id;
        if (handle) fileHandlesRef.current.set(targetDocId, handle);
        setOpenFiles((prev) =>
          prev.map((f) =>
            f.id === targetDocId
              ? { ...f, name, content, filePath: filePath || f.filePath, isModified: false }
              : f
          )
        );
      } else {
        targetDocId = `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        if (handle) fileHandlesRef.current.set(targetDocId, handle);
        const newDoc: OpenDocument = {
          id: targetDocId,
          name,
          content,
          filePath,
          isModified: false,
        };
        setOpenFiles((prev) => [...prev, newDoc]);
      }

      setActiveFileId(targetDocId);
      setPaneFileIds((prev) => {
        const next = [...prev] as [string | null, string | null, string | null];
        next[focusedPaneRef.current] = targetDocId;
        return next;
      });
    },
    []
  );

  // Quiet background update check on desktop app launch (never runs on Web)
  useEffect(() => {
    if (!isTauriApp()) return;
    const timer = window.setTimeout(() => {
      void checkDesktopUpdates().then((res) => {
        if (res) setUpdateCheckResult(res);
      });
    }, 4500);
    return () => window.clearTimeout(timer);
  }, []);

  // Load startup file & listen for OS single-instance double-clicks in Tauri Windows app
  useEffect(() => {
    if (!isTauriApp()) return;
    let active = true;
    let unlisten: (() => void) | null = null;

    const handleDesktopFile = (file: DesktopFilePayload) => {
      if (!active || !file?.path) return;
      void openTextContentAsDoc(file.name, file.content, { filePath: file.path });
    };

    void getTauriOpenedFile().then((file) => {
      if (file) handleDesktopFile(file);
    });

    void onTauriOpenFile(handleDesktopFile).then((fn) => {
      unlisten = fn;
    });

    return () => {
      active = false;
      unlisten?.();
    };
  }, [openTextContentAsDoc]);

  // Handle opening one or more files with extension/size validation
  const handleOpenFiles = useCallback(
    (files: File[]) => {
      setIsDragging(false);
      Array.from(files).forEach((file) => {
        if (!isSupportedTextFile(file)) {
          showToast(
            `فرمت فایل «${file.name}» پشتیبانی نمی‌شود. فقط فایل‌های متنی و مارک‌داون (.md, .txt) مجاز هستند.`,
            'error'
          );
          return;
        }
        if (file.size > MAX_FILE_SIZE_BYTES) {
          showToast(
            `حجم فایل «${file.name}» بیش از حد مجاز (۱۰ مگابایت) است.`,
            'error'
          );
          return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
          const content = e.target?.result;
          if (typeof content === 'string') {
            void openTextContentAsDoc(file.name, content);
          }
        };
        reader.onerror = () => {
          showToast(`خطا در خواندن فایل «${file.name}».`, 'error');
        };
        reader.readAsText(file, 'UTF-8');
      });
    },
    [openTextContentAsDoc, showToast]
  );

  const handleOpenFile = useCallback(
    (file: File) => {
      handleOpenFiles([file]);
    },
    [handleOpenFiles]
  );

  const handleOpenFilePicker = useCallback(async () => {
    if (isTauriApp()) {
      try {
        const files = await pickOpenFilesTauri();
        for (const f of files) {
          await openTextContentAsDoc(f.name, f.content, { filePath: f.path });
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'خطا در باز کردن فایل از سیستم.',
          'error'
        );
      }
      return;
    }

    const picker = (
      window as unknown as {
        showOpenFilePicker?: (opts?: Record<string, unknown>) => Promise<FileSystemFileHandleLike[]>;
      }
    ).showOpenFilePicker;

    if (typeof picker === 'function') {
      try {
        const handles = await picker({
          multiple: true,
          types: [
            {
              description: 'Markdown & Text Files',
              accept: {
                'text/markdown': ['.md', '.markdown', '.mdx'],
                'text/plain': ['.txt', '.text', '.log', '.csv'],
              },
            },
          ],
        });
        for (const handle of handles) {
          const file = await handle.getFile();
          if (file.size > MAX_FILE_SIZE_BYTES) {
            showToast(`حجم فایل «${file.name}» بیش از حد مجاز است.`, 'error');
            continue;
          }
          const content = await file.text();
          await openTextContentAsDoc(file.name, content, { handle });
        }
        return;
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }

    globalFileInputRef.current?.click();
  }, [openTextContentAsDoc, showToast]);

  // Handle sample selection
  const handleSelectSample = useCallback(
    (sample: SampleFile) => {
      const docId = `sample-${sample.id}`;
      const newDoc: OpenDocument = {
        id: docId,
        name: sample.name,
        content: sample.content,
        isModified: false,
      };
      setOpenFiles((prev) => {
        const exists = prev.find((f) => f.id === docId);
        if (exists) return prev;
        return [...prev, newDoc];
      });
      setActiveFileId(docId);
      setPaneFileIds((prev) => {
        if (prev.includes(docId)) return prev;
        const next = [...prev] as [string | null, string | null, string | null];
        next[focusedPaneIndex] = docId;
        return next;
      });
    },
    [focusedPaneIndex]
  );

  // Handle new blank document with collision-free naming (StrictMode-safe)
  const handleNewBlankFile = useCallback(() => {
    const existing = openFilesRef.current;
    let nextNumber = 1;
    while (existing.some((f) => f.name === `سند_جدید_${nextNumber}.md`)) {
      nextNumber += 1;
    }
    const newDocId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newDoc: OpenDocument = {
      id: newDocId,
      name: `سند_جدید_${nextNumber}.md`,
      content: `# سند جدید ${nextNumber}\n\nمتن مارک‌داون خود را اینجا بنویسید...`,
      isModified: true,
    };
    setOpenFiles((prev) => [...prev, newDoc]);
    setActiveFileId(newDocId);
    setPaneFileIds((prev) => {
      const next = [...prev] as [string | null, string | null, string | null];
      next[focusedPaneRef.current] = newDocId;
      return next;
    });
  }, []);

  // Handle closing a document with dirty confirmation
  const handleCloseFile = useCallback(
    async (fileId: string) => {
      const target = openFilesRef.current.find((f) => f.id === fileId);
      if (target?.isModified) {
        const confirmed = await confirmDialog(
          `فایل «${target.name}» دارای تغییرات ذخیره نشده است. آیا از بستن آن مطمئن هستید؟`,
          'بستن سند'
        );
        if (!confirmed) return;
      }

      fileHandlesRef.current.delete(fileId);

      setOpenFiles((prev) => {
        const next = prev.filter((f) => f.id !== fileId);
        if (activeFileId === fileId) {
          const nextActive = next.length > 0 ? next[next.length - 1].id : null;
          setActiveFileId(nextActive);
        }
        if (next.length === 0) {
          setLayoutMode('single');
          setFocusedPaneIndex(0);
          setIsTocOpen(false);
        }
        return next;
      });

      setPaneFileIds((prev) => {
        return prev.map((id) => (id === fileId ? null : id)) as [
          string | null,
          string | null,
          string | null
        ];
      });
    },
    [activeFileId]
  );

  // Handle document content change
  const handleContentChange = useCallback((fileId: string, newContent: string) => {
    setOpenFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, content: newContent, isModified: true } : f))
    );
  }, []);

  const handleMarkSaved = useCallback(
    (fileId: string, updated?: { name?: string; filePath?: string }) => {
      setOpenFiles((prev) =>
        prev.map((f) =>
          f.id === fileId
            ? {
                ...f,
                name: updated?.name ?? f.name,
                filePath: updated?.filePath ?? f.filePath,
                isModified: false,
              }
            : f
        )
      );
    },
    []
  );

  // Word / VS Code-like Save (overwrite existing path) & Save As (always prompt location + name)
  const handleSaveCurrentFile = useCallback(
    async (forceSaveAs: boolean = false) => {
      if (!activeFile) return;

      // 1. Desktop Windows (Tauri): real filesystem overwrite & native Save As dialog
      if (isTauriApp()) {
        try {
          if (!forceSaveAs && activeFile.filePath) {
            const canonical = await writeTauriFile(activeFile.filePath, activeFile.content);
            handleMarkSaved(activeFile.id, { filePath: canonical });
            showToast(`فایل «${activeFile.name}» با موفقیت ذخیره شد.`);
            return;
          }

          const chosenPath = await pickSavePathTauri(
            activeFile.filePath || sanitizeExportFilename(activeFile.name, '.md'),
            [
              { name: 'Markdown Document', extensions: ['md', 'markdown', 'mdx'] },
              { name: 'Text File', extensions: ['txt'] },
              { name: 'All Files', extensions: ['*'] },
            ]
          );
          if (!chosenPath) return;

          const canonical = await writeTauriFile(chosenPath, activeFile.content);
          const savedName = extractFileName(canonical, activeFile.name);
          handleMarkSaved(activeFile.id, { name: savedName, filePath: canonical });
          showToast(`فایل «${savedName}» با موفقیت ذخیره شد.`);
          return;
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : `خطا در ذخیره فایل «${activeFile.name}».`,
            'error'
          );
          return;
        }
      }

      // 2. Web with existing File System Access handle
      if (!forceSaveAs) {
        const handle = fileHandlesRef.current.get(activeFile.id);
        if (handle && typeof handle.createWritable === 'function') {
          try {
            const writable = await handle.createWritable();
            await writable.write(activeFile.content);
            await writable.close();
            handleMarkSaved(activeFile.id);
            showToast(`فایل «${activeFile.name}» با موفقیت ذخیره شد.`);
            return;
          } catch (err) {
            console.warn('Direct web save failed, falling back to Save As picker:', err);
          }
        }
      }

      // 3. Web Save As picker (Chrome / Edge File System Access API)
      const savePicker = (
        window as unknown as {
          showSaveFilePicker?: (opts?: Record<string, unknown>) => Promise<FileSystemFileHandleLike>;
        }
      ).showSaveFilePicker;

      if (typeof savePicker === 'function') {
        try {
          const suggestedName = sanitizeExportFilename(activeFile.name, '.md');
          const newHandle = await savePicker({
            suggestedName,
            types: [
              {
                description: 'Markdown Document',
                accept: { 'text/markdown': ['.md', '.markdown'] },
              },
              {
                description: 'Text Document',
                accept: { 'text/plain': ['.txt'] },
              },
            ],
          });
          const writable = await newHandle.createWritable();
          await writable.write(activeFile.content);
          await writable.close();
          fileHandlesRef.current.set(activeFile.id, newHandle);
          handleMarkSaved(activeFile.id, { name: newHandle.name || suggestedName });
          showToast(`فایل «${newHandle.name || suggestedName}» با موفقیت ذخیره شد.`);
          return;
        } catch (err: unknown) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          showToast(`خطا در ذخیره فایل «${activeFile.name}».`, 'error');
          return;
        }
      }

      // 4. Fallback for browsers without File System Access API (explicit notice!)
      const cleanName = sanitizeExportFilename(activeFile.name, '.md');
      exportAsMarkdown(activeFile.content, cleanName);
      handleMarkSaved(activeFile.id);
      showToast(`فایل «${cleanName}» در پوشه Downloads ذخیره شد.`);
    },
    [activeFile, handleMarkSaved, showToast]
  );

  const handleExportFormatWithDialog = useCallback(
    async (
      content: string,
      ext: '.txt' | '.html',
      mime: string,
      filterName: string
    ) => {
      if (!activeFile) return;
      const suggestedName = sanitizeExportFilename(activeFile.name, ext);

      if (isTauriApp()) {
        try {
          const chosenPath = await pickSavePathTauri(suggestedName, [
            { name: filterName, extensions: [ext.slice(1)] },
            { name: 'All Files', extensions: ['*'] },
          ]);
          if (!chosenPath) return;
          const canonical = await writeTauriFile(chosenPath, content);
          showToast(`فایل «${extractFileName(canonical, suggestedName)}» با موفقیت ذخیره شد.`);
          return;
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'خطا در ذخیره فایل خروجی.',
            'error'
          );
          return;
        }
      }

      const savePicker = (
        window as unknown as {
          showSaveFilePicker?: (opts?: Record<string, unknown>) => Promise<FileSystemFileHandleLike>;
        }
      ).showSaveFilePicker;

      if (typeof savePicker === 'function') {
        try {
          const handle = await savePicker({
            suggestedName,
            types: [{ description: filterName, accept: { [mime]: [ext] } }],
          });
          const writable = await handle.createWritable();
          await writable.write(content);
          await writable.close();
          showToast(`فایل «${handle.name || suggestedName}» با موفقیت ذخیره شد.`);
          return;
        } catch (err: unknown) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
        }
      }

      if (ext === '.txt') {
        exportAsText(content, suggestedName);
      } else {
        downloadBlob(new Blob([content], { type: `${mime};charset=utf-8` }), suggestedName);
      }
      showToast(`فایل «${suggestedName}» در پوشه Downloads ذخیره شد.`);
    },
    [activeFile, showToast]
  );

  const handleSaveTextAs = useCallback(async () => {
    if (!activeFile) return;
    const plainText = markdownToPlainText(activeFile.content);
    await handleExportFormatWithDialog(plainText, '.txt', 'text/plain', 'Plain Text');
  }, [activeFile, handleExportFormatWithDialog]);

  const handleSaveHtmlAs = useCallback(async () => {
    if (!activeFile) return;
    const baseName = activeFile.name.replace(/\.[^/.]+$/, '') || 'document';
    const htmlDoc = buildExportHtmlDocument(
      renderMarkdown(activeFile.content),
      baseName,
      theme,
      isActiveRtlEffective,
      selectedPersianFont.family,
      selectedEnglishFont.family
    );
    await handleExportFormatWithDialog(htmlDoc, '.html', 'text/html', 'HTML Document');
  }, [
    activeFile,
    theme,
    isActiveRtlEffective,
    selectedPersianFont.family,
    selectedEnglishFont.family,
    handleExportFormatWithDialog,
  ]);

  // Global Drag & Drop on window (uses boundary detection instead of fragile counter)
  useEffect(() => {
    const resetDrag = () => {
      setIsDragging(false);
    };

    const hasFiles = (e: DragEvent) => Boolean(e.dataTransfer?.types?.includes('Files'));

    const handleDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setIsDragging(true);
    };

    const handleDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      const leftViewport =
        e.relatedTarget === null ||
        e.clientX <= 0 ||
        e.clientY <= 0 ||
        e.clientX >= window.innerWidth ||
        e.clientY >= window.innerHeight;
      if (leftViewport) {
        resetDrag();
      }
    };

    const handleDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setIsDragging(true);
    };

    const handleDrop = (e: DragEvent) => {
      resetDrag();
      if (!hasFiles(e)) return;
      e.preventDefault();

      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        handleOpenFiles(Array.from(e.dataTransfer.files));
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        resetDrag();
      }
    };

    const handleEscapeWhileDragging = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        resetDrag();
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('drop', handleDrop);
    window.addEventListener('dragend', resetDrag);
    window.addEventListener('blur', resetDrag);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('keydown', handleEscapeWhileDragging);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('drop', handleDrop);
      window.removeEventListener('dragend', resetDrag);
      window.removeEventListener('blur', resetDrag);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('keydown', handleEscapeWhileDragging);
    };
  }, [handleOpenFiles]);

  // Global Keyboard shortcuts (Ctrl+P, Ctrl+S, Ctrl+Shift+S, Ctrl+O, Ctrl+Shift+C, Ctrl+Alt+N)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 'p') {
        e.preventDefault();
        if (openFiles.length > 0) {
          setIsExportModalOpen(false);
          setIsPrintModalOpen(true);
        }
      } else if (key === 's' && e.shiftKey) {
        e.preventDefault();
        if (openFiles.length > 0) {
          setIsPrintModalOpen(false);
          void handleSaveCurrentFile(true);
        }
      } else if (key === 's') {
        e.preventDefault();
        if (openFiles.length > 0) {
          setIsPrintModalOpen(false);
          void handleSaveCurrentFile(false);
        }
      } else if (key === 'o') {
        e.preventDefault();
        void handleOpenFilePicker();
      } else if (key === 'c' && e.shiftKey) {
        if (activeFile) {
          e.preventDefault();
          const plainText = markdownToPlainText(activeFile.content);
          void copyContent(plainText).then((ok) => {
            if (ok) showToast('متن تمیز (Plain Text) در کلیپ‌بورد کپی شد.');
          });
        }
      } else if (key === 'n' && e.altKey) {
        e.preventDefault();
        handleNewBlankFile();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    openFiles.length,
    activeFile,
    handleSaveCurrentFile,
    handleOpenFilePicker,
    handleNewBlankFile,
    showToast,
  ]);

  // Determine which files appear in each pane
  const panesToShow = useMemo(() => {
    if (openFiles.length === 0) return [];

    const numPanes = layoutMode === 'single' ? 1 : layoutMode === 'dual' ? 2 : 3;
    const result: OpenDocument[] = [];

    for (let i = 0; i < numPanes; i++) {
      const explicitId = paneFileIds[i];
      let doc = openFiles.find((f) => f.id === explicitId);

      if (!doc) {
        if (i === 0) {
          doc = activeFile || openFiles[0];
        } else {
          const unused = openFiles.find((f) => !result.some((r) => r.id === f.id));
          doc = unused || openFiles[i % openFiles.length] || openFiles[0];
        }
      }
      result.push(doc);
    }
    return result;
  }, [openFiles, layoutMode, paneFileIds, activeFile]);

  // Scroll to heading scoped strictly inside the focused pane
  const handleSelectHeading = (id: string) => {
    setActiveHeadingId(id);
    const activeScrollContainer = paneScrollRefs[focusedPaneIndex]?.current;
    if (activeScrollContainer) {
      const target = Array.from(
        activeScrollContainer.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')
      ).find((el) => el.id === id);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    const fallbackEl = document.getElementById(id);
    if (fallbackEl) {
      fallbackEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleQuickPrintPdf = () => {
    if (!activeFile) return;
    setIsExportModalOpen(false);
    setIsPrintModalOpen(true);
  };

  const handleQuickSaveText = () => {
    void handleSaveTextAs();
  };

  const handleZoomChange = (delta: number) => {
    setZoomLevel((prev) => Math.min(180, Math.max(70, prev + delta)));
  };

  const handleResetZoom = () => {
    setZoomLevel(100);
  };

  const handleSelectPaneFile = (paneIndex: number, fileId: string) => {
    setFocusedPaneIndex(paneIndex);
    setActiveFileId(fileId);
    setPaneFileIds((prev) => {
      const next = [...prev] as [string | null, string | null, string | null];
      next[paneIndex] = fileId;
      return next;
    });
  };

  const handleSelectTab = (fileId: string) => {
    setActiveFileId(fileId);
    const existingPaneIdx = panesToShow.findIndex((p) => p.id === fileId);
    if (existingPaneIdx >= 0) {
      setFocusedPaneIndex(existingPaneIdx);
      return;
    }
    setPaneFileIds((prev) => {
      const next = [...prev] as [string | null, string | null, string | null];
      const targetPane =
        focusedPaneIndex < (layoutMode === 'single' ? 1 : layoutMode === 'dual' ? 2 : 3)
          ? focusedPaneIndex
          : 0;
      next[targetPane] = fileId;
      return next;
    });
  };

  const handleFocusPane = (paneIndex: number, docId: string) => {
    setFocusedPaneIndex(paneIndex);
    if (activeFileId !== docId) {
      setActiveFileId(docId);
    }
  };

  const isDark = theme === 'dark';

  return (
    <div
      className={`print-root min-h-screen h-screen flex flex-col overflow-hidden transition-colors ${
        isDark ? 'bg-[#141619] text-[#edece6]' : 'bg-[#f4f2ea] text-[#1e2022]'
      }`}
      dir="rtl"
    >
      {/* Hidden global input for fallback Ctrl+O and Add File buttons */}
      <input
        ref={globalFileInputRef}
        type="file"
        multiple
        accept=".md,.markdown,.txt,.text"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleOpenFiles(Array.from(e.target.files));
            e.target.value = '';
          }
        }}
      />

      {/* Title Bar */}
      <TitleBar
        files={openFiles}
        activeFileId={activeFile?.id || null}
        onSelectFile={handleSelectTab}
        onCloseFile={(id) => void handleCloseFile(id)}
        onOpenFilePicker={() => void handleOpenFilePicker()}
        onNewBlankFile={handleNewBlankFile}
        layout={layoutMode}
        onChangeLayout={(mode) => {
          setLayoutMode(mode);
          if (mode === 'single') setFocusedPaneIndex(0);
        }}
        theme={theme}
        availableUpdateVersion={
          updateCheckResult?.updateAvailable ? updateCheckResult.latestVersion : null
        }
        onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
      />

      {/* Main Action Toolbar */}
      <Toolbar
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        theme={theme}
        onThemeChange={setTheme}
        direction={directionMode}
        onDirectionChange={setDirectionMode}
        onOpenFile={handleOpenFile}
        onOpenFiles={handleOpenFiles}
        onOpenPicker={() => void handleOpenFilePicker()}
        onNewBlankFile={handleNewBlankFile}
        onSelectSample={handleSelectSample}
        onOpenExportModal={() => {
          setIsPrintModalOpen(false);
          setIsExportModalOpen(true);
        }}
        onSaveFile={() => void handleSaveCurrentFile(false)}
        hasUnsavedChanges={Boolean(activeFile?.isModified)}
        onQuickPrintPdf={handleQuickPrintPdf}
        onQuickSaveText={handleQuickSaveText}
        hasActiveFile={Boolean(activeFile)}
        isTocOpen={isTocOpen}
        onToggleToc={() => setIsTocOpen(!isTocOpen)}
        zoomLevel={zoomLevel}
        onZoomChange={handleZoomChange}
        onResetZoom={handleResetZoom}
        headingsCount={headings.length}
        selectedPersianFont={selectedPersianFont}
        selectedEnglishFont={selectedEnglishFont}
        onSelectPersianFont={setSelectedPersianFont}
        onSelectEnglishFont={setSelectedEnglishFont}
      />

      {/* Workspace Area */}
      <main className="print-main flex-1 flex overflow-hidden relative" data-testid="workspace">
        {openFiles.length === 0 ? (
          <WelcomeDropZone
            onOpenFiles={handleOpenFiles}
            onOpenFilePicker={() => void handleOpenFilePicker()}
            onSelectSample={handleSelectSample}
            onNewBlankFile={handleNewBlankFile}
            theme={theme}
            selectedPersianFont={selectedPersianFont}
            selectedEnglishFont={selectedEnglishFont}
          />
        ) : (
          <div className="print-pane-wrapper flex-1 flex w-full h-full overflow-hidden">
            {panesToShow.map((doc, index) => (
              <MarkdownPane
                key={`pane-${index}`}
                file={doc}
                allFiles={openFiles}
                onSelectFile={(fileId) => handleSelectPaneFile(index, fileId)}
                onFocusPane={() => handleFocusPane(index, doc.id)}
                isActivePane={index === focusedPaneIndex}
                viewMode={viewMode}
                theme={theme}
                directionMode={directionMode}
                zoomLevel={zoomLevel}
                selectedPersianFont={selectedPersianFont}
                selectedEnglishFont={selectedEnglishFont}
                isMultiPane={layoutMode !== 'single'}
                paneIndex={index}
                totalPanes={panesToShow.length}
                onChangeContent={handleContentChange}
                scrollContainerRef={paneScrollRefs[index]}
                onActiveHeadingChange={setActiveHeadingId}
              />
            ))}
          </div>
        )}

        {/* Outline / Table of Contents Drawer */}
        {openFiles.length > 0 && (
          <TableOfContents
            headings={headings}
            isOpen={isTocOpen}
            onClose={() => setIsTocOpen(false)}
            onSelectHeading={handleSelectHeading}
            activeId={activeHeadingId}
            theme={theme}
          />
        )}
      </main>

      {/* Status Bar */}
      {activeStats && activeFile && (
        <DocumentStatsBar
          stats={activeStats}
          fileName={activeFile.name}
          isRtlText={isActiveRtlEffective}
          theme={theme}
          selectedPersianFont={selectedPersianFont}
          selectedEnglishFont={selectedEnglishFont}
        />
      )}

      {/* Non-blocking Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          className={`no-print fixed bottom-10 left-4 z-50 px-3.5 py-2 rounded-lg shadow-lg border text-xs animate-in fade-in ${
            toast.type === 'error'
              ? isDark
                ? 'bg-[#2a1717] border-[#5e2727] text-[#fca5a5]'
                : 'bg-[#fee2e2] border-[#fca5a5] text-[#991b1b]'
              : isDark
              ? 'bg-[#1e242c] border-[#343c48] text-[#edece6]'
              : 'bg-white border-[#d8d3c5] text-[#1e2022]'
          }`}
          role="status"
        >
          {toast.text}
        </div>
      )}

      {/* Drag & Drop Overlay */}
      <DropZoneOverlay isDragging={isDragging} theme={theme} />

      {/* Export & Save Modal */}
      {activeFile && (
        <ExportModal
          isOpen={isExportModalOpen}
          onClose={() => setIsExportModalOpen(false)}
          markdown={activeFile.content}
          renderedHtml={activeRenderedHtml}
          fileName={activeFile.name}
          hasDiskPath={Boolean(activeFile.filePath || fileHandlesRef.current.has(activeFile.id))}
          isModified={Boolean(activeFile.isModified)}
          theme={theme}
          isRtl={isActiveRtlEffective}
          selectedPersianFont={selectedPersianFont}
          selectedEnglishFont={selectedEnglishFont}
          printSettings={printSettings}
          onOpenPrintSettings={() => {
            setIsExportModalOpen(false);
            setIsPrintModalOpen(true);
          }}
          onSaveMarkdown={() => void handleSaveCurrentFile(false)}
          onSaveMarkdownAs={() => void handleSaveCurrentFile(true)}
          onSaveTextAs={() => void handleSaveTextAs()}
          onSaveHtmlAs={() => void handleSaveHtmlAs()}
        />
      )}

      {/* Print & PDF Customization Modal */}
      {activeFile && (
        <PrintSettingsModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          settings={printSettings}
          onChangeSettings={setPrintSettings}
          renderedHtml={activeRenderedHtml}
          fileName={activeFile.name}
          theme={theme}
          isRtl={isActiveRtlEffective}
          selectedPersianFont={selectedPersianFont}
          selectedEnglishFont={selectedEnglishFont}
        />
      )}

      {/* Desktop Delta Updater Modal */}
      {isTauriApp() && (
        <UpdateModal
          isOpen={isUpdateModalOpen}
          onClose={() => setIsUpdateModalOpen(false)}
          initialResult={updateCheckResult}
          onResultChange={setUpdateCheckResult}
          theme={theme}
        />
      )}
    </div>
  );
}
