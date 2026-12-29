import React, { useState, useRef, useEffect } from 'react';
import { UploadCloud, BookOpen, FileCode, Plus, FileText, ArrowRight } from 'lucide-react';
import { SAMPLE_FILES, SampleFile } from '../data/sampleFiles';
import { FontOption } from '../data/fonts';

interface WelcomeDropZoneProps {
  onOpenFiles: (files: File[]) => void;
  onOpenFilePicker?: () => void;
  onSelectSample: (sample: SampleFile) => void;
  onNewBlankFile: () => void;
  theme: 'dark' | 'light';
  selectedPersianFont: FontOption;
  selectedEnglishFont: FontOption;
}

export const WelcomeDropZone: React.FC<WelcomeDropZoneProps> = ({
  onOpenFiles,
  onOpenFilePicker,
  onSelectSample,
  onNewBlankFile,
  theme,
  selectedPersianFont,
}) => {
  const [isHovering, setIsHovering] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isDark = theme === 'dark';

  useEffect(() => {
    if (!showGuideModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGuideModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showGuideModal]);

  const handleDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    setIsHovering(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsHovering(false);
    }
  };

  const handleDrop = () => {
    // Allow the drop event to bubble to window's unified drop handler in App.tsx
    setIsHovering(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onOpenFiles(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  return (
    <div
      className={`w-full h-full flex flex-col items-center p-4 sm:p-10 overflow-y-auto transition-colors select-none ${
        isDark ? 'bg-[#121417] text-[#edece6]' : 'bg-[#f0eee6] text-[#1e2022]'
      }`}
      style={{ fontFamily: selectedPersianFont.family }}
      dir="rtl"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".md,.markdown,.txt,.text"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="w-full max-w-2xl my-auto flex flex-col items-center">
      {/* Main Drag & Drop Zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => (onOpenFilePicker ? onOpenFilePicker() : fileInputRef.current?.click())}
        className={`w-full border-2 border-dashed rounded-2xl p-6 sm:p-12 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 group ${
          isHovering
            ? isDark
              ? 'border-[#c67d58] bg-[#1e2229] shadow-2xl scale-[1.01]'
              : 'border-[#8f4b2d] bg-[#eae5d8] shadow-xl scale-[1.01]'
            : isDark
            ? 'border-[#2e3440] hover:border-[#c67d58]/60 bg-[#171a1f] hover:bg-[#1b1f25]'
            : 'border-[#d2cdbe] hover:border-[#8f4b2d]/60 bg-[#ffffff] hover:bg-[#fbf9f4]'
        }`}
      >
        <div
          className={`w-20 h-20 rounded-2xl flex items-center justify-center mb-6 transition-transform duration-200 group-hover:scale-110 ${
            isHovering
              ? isDark
                ? 'bg-[#c67d58] text-[#141619]'
                : 'bg-[#8f4b2d] text-white'
              : isDark
              ? 'bg-[#222730] text-[#c67d58]'
              : 'bg-[#efebe0] text-[#8f4b2d]'
          }`}
        >
          <UploadCloud className="w-10 h-10" />
        </div>

        <h2 className="text-xl sm:text-2xl font-bold tracking-tight mb-2">
          فایل .md خود را انتخاب کنید یا آن را در این کادر drag &amp; drop کنید
        </h2>

        <p className="text-sm opacity-65 max-w-md mb-6 leading-relaxed">
          می‌توانید یک یا چند فایل با پسوند <span className="font-mono font-semibold" dir="ltr">.md</span> یا <span className="font-mono font-semibold" dir="ltr">.txt</span> را به راحتی به درون این کادر بکشید و رها کنید.
        </p>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (onOpenFilePicker) {
              onOpenFilePicker();
            } else {
              fileInputRef.current?.click();
            }
          }}
          className={`px-6 py-2.5 rounded-lg font-medium text-sm transition-all shadow-sm flex items-center gap-2 ${
            isDark
              ? 'bg-[#c67d58] hover:bg-[#b56e4a] text-[#141619] font-bold'
              : 'bg-[#8f4b2d] hover:bg-[#7b3e24] text-white font-bold'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>انتخاب فایل از سیستم</span>
        </button>
      </div>

      {/* Secondary Actions: Guide Button & New Blank File */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl border font-medium text-sm transition-all shadow-sm ${
            isDark
              ? 'bg-[#1b1e24] hover:bg-[#252a32] border-[#2e3542] text-[#edece6]'
              : 'bg-white hover:bg-[#faf8f2] border-[#d8d3c5] text-[#1e2022]'
          }`}
        >
          <BookOpen className={`w-4 h-4 ${isDark ? 'text-[#c67d58]' : 'text-[#8f4b2d]'}`} />
          <span>مشاهده راهنما</span>
        </button>

        <button
          type="button"
          onClick={onNewBlankFile}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm opacity-80 hover:opacity-100 transition-all ${
            isDark
              ? 'border-[#262b35] hover:bg-[#1a1d23] text-[#c7c5bc]'
              : 'border-[#dbd7cb] hover:bg-[#ece8dc] text-[#4d4a43]'
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>ایجاد سند خالی</span>
        </button>
      </div>
      </div>

      {/* Guide Selection Modal */}
      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setShowGuideModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="guide-modal-title"
        >
          <div
            className={`w-full max-w-lg max-h-[90vh] rounded-2xl p-4 sm:p-6 border shadow-2xl transition-all flex flex-col overflow-hidden ${
              isDark
                ? 'bg-[#181a1f] border-[#2f3542] text-[#edece6]'
                : 'bg-white border-[#dedacf] text-[#1e2022]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-current/15 mb-3 shrink-0">
              <div className="flex items-center gap-2">
                <BookOpen className={`w-5 h-5 ${isDark ? 'text-[#c67d58]' : 'text-[#8f4b2d]'}`} />
                <h3 id="guide-modal-title" className="font-bold text-base">
                  انتخاب راهنمای مارک‌داون
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center opacity-60 hover:opacity-100 transition-opacity"
                aria-label="بستن"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-3">
              <p className="text-xs opacity-70 mb-2 leading-relaxed">
                برای آشنایی با نحوه نگارش مارک‌داون یا بررسی قابلیت‌های برنامه، یکی از فایل‌های نمونه زیر را انتخاب کنید:
              </p>

              {SAMPLE_FILES.map((sample) => (
                <button
                  key={sample.id}
                  onClick={() => {
                    onSelectSample(sample);
                    setShowGuideModal(false);
                  }}
                  className={`w-full p-3.5 sm:p-4 rounded-xl border text-right transition-all flex items-center justify-between group ${
                    isDark
                      ? 'bg-[#1e2229] hover:bg-[#252b34] border-[#2b313d] hover:border-[#c67d58]/60'
                      : 'bg-[#faf8f4] hover:bg-[#f3efe6] border-[#e2ded2] hover:border-[#8f4b2d]/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isDark ? 'bg-[#282f3c] text-[#c67d58]' : 'bg-[#e9e3d5] text-[#8f4b2d]'
                      }`}
                    >
                      <FileCode className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm mb-0.5 truncate" dir="auto">{sample.name}</div>
                      <div className="text-xs opacity-65 line-clamp-1" dir="auto">{sample.description}</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 opacity-40 group-hover:opacity-100 transform -scale-x-100 transition-all group-hover:-translate-x-1 shrink-0" />
                </button>
              ))}
            </div>

            <div className="mt-4 pt-3 border-t border-current/10 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className={`px-4 py-2 rounded-lg text-xs font-medium border ${
                  isDark
                    ? 'border-[#2d3340] hover:bg-[#20252e]'
                    : 'border-[#d4cfc2] hover:bg-[#eeeae0]'
                }`}
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
