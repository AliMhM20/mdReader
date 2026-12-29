import React, { useState, useEffect } from 'react';
import {
  X,
  FileDown,
  Printer,
  FileText,
  Code2,
  Globe,
  Copy,
  Check,
  AlertCircle,
  BookOpen,
  SlidersHorizontal,
  Save,
} from 'lucide-react';
import { copyContent } from '../utils/exportUtils';
import { executeCustomizedPrint, PrintSettings, DEFAULT_PRINT_SETTINGS } from '../utils/printSettings';
import { markdownToPlainText } from '../utils/markdownParser';
import { FontOption } from '../data/fonts';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  markdown: string;
  renderedHtml: string;
  fileName: string;
  hasDiskPath?: boolean;
  isModified?: boolean;
  theme: 'dark' | 'light';
  isRtl: boolean;
  selectedPersianFont: FontOption;
  selectedEnglishFont: FontOption;
  printSettings?: PrintSettings;
  onOpenPrintSettings?: () => void;
  onSaveMarkdown?: () => void;
  onSaveMarkdownAs?: () => void;
  onSaveTextAs?: () => void;
  onSaveHtmlAs?: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  markdown,
  renderedHtml,
  fileName,
  hasDiskPath = false,
  isModified = false,
  theme,
  selectedPersianFont,
  selectedEnglishFont,
  printSettings = DEFAULT_PRINT_SETTINGS,
  onOpenPrintSettings,
  onSaveMarkdown,
  onSaveMarkdownAs,
  onSaveTextAs,
  onSaveHtmlAs,
}) => {
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isDark = theme === 'dark';

  const handleSaveText = () => {
    onClose();
    onSaveTextAs?.();
  };

  const handleSaveMarkdown = () => {
    onClose();
    if (onSaveMarkdownAs) {
      onSaveMarkdownAs();
    } else {
      onSaveMarkdown?.();
    }
  };

  const handleDirectSave = () => {
    onClose();
    onSaveMarkdown?.();
  };

  const handleSaveHtml = () => {
    onClose();
    onSaveHtmlAs?.();
  };

  const handlePrintToPdf = () => {
    onClose();
    if (onOpenPrintSettings) {
      onOpenPrintSettings();
      return;
    }
    setTimeout(() => {
      executeCustomizedPrint(printSettings, fileName);
    }, 50);
  };

  const handleCopyText = async () => {
    const plainText = markdownToPlainText(markdown);
    const success = await copyContent(plainText);
    if (success) {
      setCopyStatus('متن ساده با موفقیت در کلیپ‌بورد کپی شد!');
      setTimeout(() => setCopyStatus(null), 3000);
    }
  };

  const handleCopyRichHtml = async () => {
    const plainText = markdownToPlainText(markdown);
    const success = await copyContent(plainText, renderedHtml);
    if (success) {
      setCopyStatus('متن فرمت‌شده (Rich Text) کپی شد. آماده الصاق در Word یا پیام‌رسان‌ها.');
      setTimeout(() => setCopyStatus(null), 3000);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-100 ${
        isDark ? 'bg-black/75' : 'bg-black/35'
      }`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div
        className={`rounded-lg shadow-2xl max-w-lg w-full max-h-[92vh] overflow-hidden border flex flex-col ${
          isDark
            ? 'bg-[#181a1d] border-[#2e333b] text-[#edece6]'
            : 'bg-[#faf9f5] border-[#dbd8ce] text-[#1e2022]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between shrink-0 ${
            isDark ? 'bg-[#15171a] border-[#272b32]' : 'bg-[#f2efe6] border-[#e2ded4]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-7 h-7 rounded flex items-center justify-center border shrink-0 ${
                isDark
                  ? 'bg-[#22262d] border-[#313740] text-[#c67d58]'
                  : 'bg-[#eeece4] border-[#d4cfc1] text-[#8f4b2d]'
              }`}
            >
              <FileDown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="export-modal-title" className="font-bold text-sm">
                ذخیره و خروجی سند
              </h2>
              <p className="text-[11px] opacity-70 truncate">
                قلم‌های اعمال شده: {selectedPersianFont.name.split(' ')[0]} / {selectedEnglishFont.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded opacity-70 hover:opacity-100 transition-colors shrink-0 ${
              isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e4e0d4]'
            }`}
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 space-y-4 flex-1 min-h-0 overflow-y-auto text-xs">
          {copyStatus && (
            <div
              className={`p-2.5 border rounded flex items-center gap-2 ${
                isDark
                  ? 'bg-[#1f2923] border-[#2e523b] text-[#8ce2a6]'
                  : 'bg-[#eaf4ed] border-[#b4dcc0] text-[#226338]'
              }`}
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{copyStatus}</span>
            </div>
          )}

          {/* Section: PDF Export (Vector Print to PDF only) */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider opacity-60">
                خروجی PDF (چاپ برداری)
              </h3>
              {onOpenPrintSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPrintSettings();
                  }}
                  className={`flex items-center gap-1 text-[11px] font-medium hover:underline ${
                    isDark ? 'text-[#c67d58]' : 'text-[#8f4b2d]'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>تنظیم حاشیه و صفحه‌بندی...</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handlePrintToPdf}
              className={`w-full flex flex-col text-right p-3.5 rounded border transition-all text-current ${
                isDark
                  ? 'bg-[#1e2228] hover:bg-[#252a31] border-[#343b46]'
                  : 'bg-[#f2efe6] hover:bg-[#eae6db] border-[#d5d0c2]'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-xs">
                  چاپ / Print to PDF ویندوز
                </span>
                <Printer className={`w-4 h-4 ${isDark ? 'text-[#c67d58]' : 'text-[#8f4b2d]'}`} />
              </div>
              <p className="text-[10.5px] opacity-70 leading-relaxed">
                استفاده از موتور وکتور ویندوز با انتخاب Microsoft Print to PDF — بهترین کیفیت فونت و متن قابل انتخاب
              </p>
            </button>
          </div>

          {/* Section: Save & Text Exports */}
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider opacity-60 mb-2">
              ذخیره فایل روی سیستم
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {hasDiskPath && onSaveMarkdown && (
                <button
                  type="button"
                  onClick={handleDirectSave}
                  className={`sm:col-span-2 flex flex-col text-right p-3 rounded border transition-all text-current ${
                    isDark
                      ? 'bg-[#22262e] hover:bg-[#292f39] border-[#c67d58]/50'
                      : 'bg-[#efeae0] hover:bg-[#e7e0d2] border-[#8f4b2d]/45'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-xs flex items-center gap-1.5">
                      <span>ذخیره روی فایل اصلی (Ctrl+S)</span>
                      {isModified && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isDark ? 'bg-[#c67d58]' : 'bg-[#8f4b2d]'
                          }`}
                        />
                      )}
                    </span>
                    <Save className={`w-3.5 h-3.5 ${isDark ? 'text-[#c67d58]' : 'text-[#8f4b2d]'}`} />
                  </div>
                  <p className="text-[10px] opacity-70 leading-relaxed truncate" dir="auto">
                    بازنویسی مستقیم فایل: {fileName}
                  </p>
                </button>
              )}

              <button
                type="button"
                onClick={handleSaveMarkdown}
                className={`flex flex-col text-right p-3 rounded border transition-all text-current ${
                  isDark
                    ? 'bg-[#1e2228] hover:bg-[#252a31] border-[#343b46]'
                    : 'bg-[#f2efe6] hover:bg-[#eae6db] border-[#d5d0c2]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-xs">
                    ذخیره با نام جدید (.md)
                  </span>
                  <Code2 className="w-3.5 h-3.5 opacity-70" />
                </div>
                <p className="text-[10px] opacity-70 leading-relaxed">
                  انتخاب نام و مسیر ذخیره فایل مارک‌داون (Save As)
                </p>
              </button>

              <button
                type="button"
                onClick={handleSaveText}
                className={`flex flex-col text-right p-3 rounded border transition-all text-current ${
                  isDark
                    ? 'bg-[#1e2228] hover:bg-[#252a31] border-[#343b46]'
                    : 'bg-[#f2efe6] hover:bg-[#eae6db] border-[#d5d0c2]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-xs">
                    فایل متنی خالص (.txt)
                  </span>
                  <FileText className="w-3.5 h-3.5 opacity-70" />
                </div>
                <p className="text-[10px] opacity-70 leading-relaxed">
                  ذخیره متن تمیز بدون نشانه‌های مارک‌داون در مسیر دلخواه
                </p>
              </button>
            </div>
          </div>

          {/* Section: Web & Clipboard */}
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider opacity-60 mb-2">
              وب و کلیپ‌بورد
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleSaveHtml}
                className={`p-2.5 rounded border flex items-center justify-between text-[11px] transition-colors ${
                  isDark
                    ? 'bg-[#1a1c20] hover:bg-[#22262d] border-[#2c323b]'
                    : 'bg-[#f4f1e8] hover:bg-[#ece8dc] border-[#dedacf]'
                }`}
              >
                <span>خروجی وب (.html)</span>
                <Globe className="w-3.5 h-3.5 opacity-60" />
              </button>

              <button
                type="button"
                onClick={() => void handleCopyText()}
                className={`p-2.5 rounded border flex items-center justify-between text-[11px] transition-colors ${
                  isDark
                    ? 'bg-[#1a1c20] hover:bg-[#22262d] border-[#2c323b]'
                    : 'bg-[#f4f1e8] hover:bg-[#ece8dc] border-[#dedacf]'
                }`}
              >
                <span>کپی متن ساده</span>
                <Copy className="w-3.5 h-3.5 opacity-60" />
              </button>

              <button
                type="button"
                onClick={() => void handleCopyRichHtml()}
                className={`p-2.5 rounded border flex items-center justify-between text-[11px] transition-colors ${
                  isDark
                    ? 'bg-[#1a1c20] hover:bg-[#22262d] border-[#2c323b]'
                    : 'bg-[#f4f1e8] hover:bg-[#ece8dc] border-[#dedacf]'
                }`}
              >
                <span>کپی Rich Text</span>
                <BookOpen className="w-3.5 h-3.5 opacity-60" />
              </button>
            </div>
          </div>

          <div
            className={`p-3 rounded border text-[11px] flex items-start gap-2 ${
              isDark
                ? 'bg-[#15171a] border-[#262930] text-[#a5a49c]'
                : 'bg-[#eeece4] border-[#d8d5cb] text-[#55534d]'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5 opacity-70 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              راهنما: برای ذخیره فوری تغییرات روی فایل فعلی از <strong>Ctrl+S</strong> و برای ذخیره با نام یا مسیر جدید از <strong>Ctrl+Shift+S</strong> استفاده کنید.
            </p>
          </div>
        </div>

        {/* Modal Footer */}
        <div
          className={`px-5 py-3 border-t flex justify-end shrink-0 ${
            isDark ? 'bg-[#15171a] border-[#272b32]' : 'bg-[#f2efe6] border-[#e2ded4]'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-1.5 rounded text-xs font-medium border transition-colors ${
              isDark
                ? 'bg-[#22262d] hover:bg-[#2a3038] text-[#edece6] border-[#313740]'
                : 'bg-[#e4e1d6] hover:bg-[#dad5c7] text-[#1e2022] border-[#cdc8b9]'
            }`}
          >
            بستن
          </button>
        </div>
      </div>
    </div>
  );
};
