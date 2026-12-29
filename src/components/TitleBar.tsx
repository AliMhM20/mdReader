import React from 'react';
import { FileText, X, Plus, FilePlus2, Columns, LayoutGrid, Square, ArrowUpCircle } from 'lucide-react';

export type SplitLayout = 'single' | 'dual' | 'triple';

export interface OpenFileItem {
  id: string;
  name: string;
  filePath?: string;
  isModified?: boolean;
}

interface TitleBarProps {
  files: OpenFileItem[];
  activeFileId: string | null;
  onSelectFile: (id: string) => void;
  onCloseFile: (id: string) => void;
  onOpenFilePicker: () => void;
  onNewBlankFile: () => void;
  layout: SplitLayout;
  onChangeLayout: (layout: SplitLayout) => void;
  theme: 'dark' | 'light';
  availableUpdateVersion?: string | null;
  onOpenUpdateModal?: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  files,
  activeFileId,
  onSelectFile,
  onCloseFile,
  onOpenFilePicker,
  onNewBlankFile,
  layout,
  onChangeLayout,
  theme,
  availableUpdateVersion,
  onOpenUpdateModal,
}) => {
  const isDark = theme === 'dark';

  return (
    <header
      className={`no-print h-10 border-b flex items-center justify-between px-3 select-none z-30 shrink-0 text-xs transition-colors ${
        isDark
          ? 'bg-[#15171a] border-[#25282f] text-[#c7c5bc]'
          : 'bg-[#ece9df] border-[#d8d5cb] text-[#3c3e44]'
      }`}
      dir="rtl"
      data-testid="windows-titlebar"
    >
      {/* Right / Start: App Brand, Scrollable Tabs, Fixed New/Open Buttons */}
      <div className="flex items-center gap-2 flex-1 min-w-0 py-1">
        {/* Brand Badge */}
        <div className="flex items-center gap-2 pl-2 border-l border-current/15 shrink-0">
          <div
            className={`w-5 h-5 rounded-md flex items-center justify-center font-serif text-[11px] font-bold shadow-xs ${
              isDark ? 'bg-[#c67d58] text-[#141619]' : 'bg-[#8f4b2d] text-white'
            }`}
            title="mdReader"
          >
            ¶
          </div>
          <span
            className={`font-semibold tracking-wide text-xs hidden md:inline ${
              isDark ? 'text-[#edece6]' : 'text-[#1e2022]'
            }`}
          >
            mdReader
          </span>
        </div>

        {/* Scrollable Open Files Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1">
          {files.map((file) => {
            const isActive = file.id === activeFileId;
            return (
              <div
                key={file.id}
                onClick={() => onSelectFile(file.id)}
                className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-all cursor-pointer shrink-0 max-w-[200px] border ${
                  isActive
                    ? isDark
                      ? 'bg-[#22262d] text-white border-[#3b4350] shadow-sm font-medium'
                      : 'bg-white text-[#1a1a1a] border-[#d0ccc0] shadow-sm font-medium'
                    : isDark
                    ? 'bg-[#1a1c20] hover:bg-[#20242b] text-[#9a9990] hover:text-[#edece6] border-transparent'
                    : 'bg-[#dfdcce]/60 hover:bg-[#d5d1c2] text-[#615f57] hover:text-[#1e2022] border-transparent'
                }`}
                title={file.filePath || file.name}
              >
                <FileText
                  className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                    isActive
                      ? isDark
                        ? 'text-[#c67d58]'
                        : 'text-[#8f4b2d]'
                      : 'opacity-60 group-hover:opacity-100'
                  }`}
                />

                <span className="truncate text-[11.5px] max-w-[120px]" dir="auto">
                  {file.name}
                </span>

                {file.isModified && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isDark ? 'bg-[#c67d58]' : 'bg-[#8f4b2d]'
                    }`}
                    title="تغییرات ذخیره نشده"
                  />
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseFile(file.id);
                  }}
                  className={`w-4 h-4 rounded flex items-center justify-center transition-colors shrink-0 ${
                    isDark
                      ? 'hover:bg-[#b93838] hover:text-white text-[#8e8d85]'
                      : 'hover:bg-[#b93838] hover:text-white text-[#716e64]'
                  }`}
                  title="بستن این فایل"
                  aria-label={`بستن ${file.name}`}
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Fixed Quick Tab Actions (never clipped when tabs overflow) */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onNewBlankFile}
            className={`flex items-center gap-1 px-2 py-1 rounded-md transition-all shrink-0 text-[11px] border ${
              isDark
                ? 'border-[#2d333e] text-[#c7c5bc] hover:text-white hover:bg-[#20242a]'
                : 'border-[#cfcbbe] text-[#4e4c45] hover:text-[#1e2022] hover:bg-[#dfdbcd]'
            }`}
            title="ایجاد سند خالی جدید (Ctrl+Alt+N)"
            aria-label="ایجاد سند خالی جدید"
          >
            <FilePlus2 className="w-3 h-3" />
            <span className="hidden lg:inline">جدید</span>
          </button>

          <button
            type="button"
            onClick={onOpenFilePicker}
            className={`flex items-center gap-1 px-2 py-1 rounded-md transition-all shrink-0 text-[11px] border border-dashed ${
              isDark
                ? 'border-[#2d333e] text-[#8e8d85] hover:text-[#edece6] hover:bg-[#20242a] hover:border-[#3e4655]'
                : 'border-[#cfcbbe] text-[#68665e] hover:text-[#1e2022] hover:bg-[#dfdbcd] hover:border-[#b8b3a4]'
            }`}
            title="باز کردن فایل از سیستم (Ctrl+O)"
            aria-label="افزودن فایل"
          >
            <Plus className="w-3 h-3" />
            <span className="hidden sm:inline">افزودن</span>
          </button>
        </div>
      </div>

      {/* Left / End: Update badge + Side-by-Side Layout Controls */}
      <div className="flex items-center gap-1.5 shrink-0 mr-2">
        {availableUpdateVersion && onOpenUpdateModal && (
          <button
            type="button"
            onClick={onOpenUpdateModal}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
              isDark
                ? 'bg-[#c67d58]/20 border-[#c67d58]/60 text-[#f0c3aa] hover:bg-[#c67d58]/30'
                : 'bg-[#8f4b2d]/15 border-[#8f4b2d]/50 text-[#70361e] hover:bg-[#8f4b2d]/25'
            }`}
            title={`نسخه جدید v${availableUpdateVersion} آماده دریافت است`}
          >
            <ArrowUpCircle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline" dir="ltr">v{availableUpdateVersion}</span>
          </button>
        )}
        <span className="text-[10.5px] opacity-60 hidden lg:inline ml-1 font-medium">
          نمایش همزمان:
        </span>
        <div
          className={`flex items-center rounded-md border p-0.5 ${
            isDark ? 'bg-[#121417] border-[#292e37]' : 'bg-[#e0ddd2] border-[#cdc8ba]'
          }`}
        >
          <button
            type="button"
            onClick={() => onChangeLayout('single')}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] transition-all ${
              layout === 'single'
                ? isDark
                  ? 'bg-[#252b34] text-white shadow-xs font-semibold'
                  : 'bg-white text-[#1a1a1a] shadow-xs font-semibold'
                : 'opacity-65 hover:opacity-100'
            }`}
            title="نمای تکی (یک سند)"
          >
            <Square className="w-3 h-3" />
            <span className="hidden xl:inline">تکی</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeLayout('dual')}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] transition-all ${
              layout === 'dual'
                ? isDark
                  ? 'bg-[#252b34] text-white shadow-xs font-semibold'
                  : 'bg-white text-[#1a1a1a] shadow-xs font-semibold'
                : 'opacity-65 hover:opacity-100'
            }`}
            title="نمای دوتایی (۲ سند در کنار هم)"
          >
            <Columns className="w-3 h-3" />
            <span className="hidden sm:inline">۲ تایی</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeLayout('triple')}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] transition-all ${
              layout === 'triple'
                ? isDark
                  ? 'bg-[#252b34] text-white shadow-xs font-semibold'
                  : 'bg-white text-[#1a1a1a] shadow-xs font-semibold'
                : 'opacity-65 hover:opacity-100'
            }`}
            title="نمای سه‌تایی (۳ سند در کنار هم)"
          >
            <LayoutGrid className="w-3 h-3" />
            <span className="hidden sm:inline">۳ تایی</span>
          </button>
        </div>
      </div>
    </header>
  );
};
