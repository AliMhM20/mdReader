import React, { useMemo, useState, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { MarkdownPreview } from './MarkdownPreview';
import { MarkdownEditor } from './MarkdownEditor';
import { ViewMode, ThemeMode, DirectionMode } from './Toolbar';
import { FontOption } from '../data/fonts';
import { renderMarkdown, isRTL, calculateStats } from '../utils/markdownParser';

export interface OpenDocument {
  id: string;
  name: string;
  content: string;
  filePath?: string;
  isModified?: boolean;
}

interface MarkdownPaneProps {
  file: OpenDocument;
  allFiles: OpenDocument[];
  onSelectFile: (fileId: string) => void;
  onFocusPane: () => void;
  isActivePane: boolean;
  viewMode: ViewMode;
  theme: ThemeMode;
  directionMode: DirectionMode;
  zoomLevel: number;
  selectedPersianFont: FontOption;
  selectedEnglishFont: FontOption;
  isMultiPane: boolean;
  paneIndex: number;
  totalPanes: number;
  onChangeContent: (fileId: string, content: string) => void;
  previewRef?: React.RefObject<HTMLDivElement | null>;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  onActiveHeadingChange?: (id: string) => void;
}

export const MarkdownPane: React.FC<MarkdownPaneProps> = ({
  file,
  allFiles,
  onSelectFile,
  onFocusPane,
  isActivePane,
  viewMode,
  theme,
  directionMode,
  zoomLevel,
  selectedPersianFont,
  selectedEnglishFont,
  isMultiPane,
  paneIndex,
  totalPanes,
  onChangeContent,
  previewRef,
  scrollContainerRef,
  onActiveHeadingChange,
}) => {
  const isDark = theme === 'dark';

  // Debounce markdown parsing while typing, render immediately on document switch
  const [debouncedContent, setDebouncedContent] = useState(file.content);

  useEffect(() => {
    setDebouncedContent(file.content);
  }, [file.id]);

  useEffect(() => {
    if (debouncedContent === file.content) return;
    const timer = setTimeout(() => {
      setDebouncedContent(file.content);
    }, 100);
    return () => clearTimeout(timer);
  }, [file.content, debouncedContent]);

  // Split-view bidirectional scroll sync state
  const [editorSyncRatio, setEditorSyncRatio] = useState<number | null>(null);
  const [previewSyncRatio, setPreviewSyncRatio] = useState<number | null>(null);

  const renderedHtml = useMemo(() => {
    return renderMarkdown(debouncedContent);
  }, [debouncedContent]);

  const isRtlEffective = useMemo(() => {
    if (directionMode === 'rtl') return true;
    if (directionMode === 'ltr') return false;
    return isRTL(file.content);
  }, [directionMode, file.content]);

  const wordCount = useMemo(() => {
    return calculateStats(file.content).words;
  }, [file.content]);

  const showEditor = viewMode === 'raw' || viewMode === 'split';
  const showPreview = viewMode === 'preview' || viewMode === 'split';

  return (
    <div
      onMouseDown={onFocusPane}
      onFocus={onFocusPane}
      className={`h-full flex flex-col overflow-hidden relative ${
        !isActivePane && isMultiPane ? 'no-print' : ''
      } ${
        paneIndex < totalPanes - 1
          ? isDark
            ? 'border-e border-[#262b35]'
            : 'border-e border-[#dedacf]'
          : ''
      }`}
      style={{ flex: 1, minWidth: 0 }}
      data-testid={`markdown-pane-${paneIndex}`}
    >
      {/* Pane Header for Multi-Pane side-by-side mode */}
      {isMultiPane && (
        <div
          className={`no-print h-8 px-3 border-b flex items-center justify-between text-xs select-none shrink-0 transition-colors ${
            isActivePane
              ? isDark
                ? 'bg-[#1c2026] border-[#c67d58]/50 text-[#edece6]'
                : 'bg-[#e7e2d4] border-[#8f4b2d]/50 text-[#1e2022]'
              : isDark
              ? 'bg-[#16181c] border-[#25282f] text-[#c7c5bc]'
              : 'bg-[#ece9df] border-[#dedacf] text-[#34373d]'
          }`}
          dir="rtl"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                isActivePane
                  ? isDark
                    ? 'bg-[#c67d58] text-[#141619]'
                    : 'bg-[#8f4b2d] text-white'
                  : isDark
                  ? 'bg-[#292f3b] text-[#c67d58]'
                  : 'bg-[#e0ddd1] text-[#8f4b2d]'
              }`}
            >
              {paneIndex + 1}
            </span>

            <div className="relative flex items-center min-w-0">
              <select
                value={file.id}
                onChange={(e) => onSelectFile(e.target.value)}
                className={`text-xs font-semibold bg-transparent border-0 focus:outline-none cursor-pointer pr-1 pl-4 truncate max-w-[170px] ${
                  isDark ? 'text-[#edece6]' : 'text-[#1e2022]'
                }`}
                title={file.filePath || 'تغییر فایل در این ستون'}
                dir="auto"
              >
                {allFiles.map((f) => (
                  <option
                    key={f.id}
                    value={f.id}
                    className={isDark ? 'bg-[#181a1f] text-[#edece6]' : 'bg-white text-[#1e2022]'}
                  >
                    {f.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3 h-3 opacity-40 pointer-events-none absolute left-0" />
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10.5px] opacity-70 shrink-0">
            <span>{wordCount} کلمه</span>
            <span className="opacity-40">•</span>
            <span className="font-mono text-[9.5px] uppercase">
              {isRtlEffective ? 'راست‌چین' : 'چپ‌چین'}
            </span>
          </div>
        </div>
      )}

      {/* Pane Content Area */}
      <div
        className={`flex-1 flex overflow-hidden relative print-pane-wrapper ${
          viewMode === 'split' && isMultiPane ? 'flex-col' : 'flex-col md:flex-row'
        }`}
      >
        {showEditor && (
          <div
            className={`no-print overflow-hidden ${
              viewMode === 'split'
                ? isMultiPane
                  ? 'w-full h-1/2 border-b border-current/15'
                  : 'w-full h-1/2 md:h-full md:w-1/2'
                : 'w-full h-full'
            }`}
          >
            <MarkdownEditor
              value={file.content}
              onChange={(newContent) => onChangeContent(file.id, newContent)}
              isRtl={isRtlEffective}
              theme={theme}
              selectedPersianFont={selectedPersianFont}
              selectedEnglishFont={selectedEnglishFont}
              syncScrollRatio={viewMode === 'split' ? editorSyncRatio : null}
              onScrollRatioChange={
                viewMode === 'split' ? (ratio) => setPreviewSyncRatio(ratio) : undefined
              }
            />
          </div>
        )}

        {showPreview && (
          <div
            className={`overflow-hidden print-pane-wrapper ${
              viewMode === 'split'
                ? isMultiPane
                  ? 'w-full h-1/2'
                  : 'w-full h-1/2 md:h-full md:w-1/2'
                : 'w-full h-full'
            }`}
          >
            <MarkdownPreview
              htmlContent={renderedHtml}
              theme={theme}
              isRtl={isRtlEffective}
              zoomLevel={zoomLevel}
              previewRef={previewRef}
              scrollContainerRef={scrollContainerRef}
              selectedPersianFont={selectedPersianFont}
              selectedEnglishFont={selectedEnglishFont}
              isMultiPane={isMultiPane}
              syncScrollRatio={viewMode === 'split' ? previewSyncRatio : null}
              onScrollRatioChange={
                viewMode === 'split' ? (ratio) => setEditorSyncRatio(ratio) : undefined
              }
              onActiveHeadingChange={isActivePane ? onActiveHeadingChange : undefined}
            />
          </div>
        )}
      </div>
    </div>
  );
};
