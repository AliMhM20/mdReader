import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Printer,
  Download,
  RotateCcw,
  FileText,
  SlidersHorizontal,
  Loader2,
  AlertCircle,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  PrintSettings,
  DEFAULT_PRINT_SETTINGS,
  MARGIN_PRESETS,
  PaperSize,
  PageOrientation,
  MarginPreset,
  executeCustomizedPrint,
} from '../utils/printSettings';
import { exportAsPdfFromHtml } from '../utils/exportUtils';
import { getPaperDimensionsPx, paginateHtmlForPreview } from '../utils/printPagination';
import { FontOption } from '../data/fonts';

interface PrintSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: PrintSettings;
  onChangeSettings: (next: PrintSettings) => void;
  renderedHtml: string;
  fileName: string;
  theme: 'dark' | 'light';
  isRtl: boolean;
  selectedPersianFont: FontOption;
  selectedEnglishFont: FontOption;
}

export const PrintSettingsModal: React.FC<PrintSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onChangeSettings,
  renderedHtml,
  fileName,
  theme,
  isRtl,
  selectedPersianFont,
  selectedEnglishFont,
}) => {
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfProgress, setPdfProgress] = useState('');
  const [pdfError, setPdfError] = useState<string | null>(null);

  const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);
  const [fullscreenZoom, setFullscreenZoom] = useState<number>(1);
  const [pagesHtml, setPagesHtml] = useState<string[]>([]);
  const [previewWidthPx, setPreviewWidthPx] = useState<number>(520);
  const [fullscreenWidthPx, setFullscreenWidthPx] = useState<number>(1000);

  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const fullscreenScrollRef = useRef<HTMLDivElement | null>(null);

  const activeFontFamily = useMemo(
    () =>
      isRtl
        ? `${selectedPersianFont.family}, ${selectedEnglishFont.family}`
        : `${selectedEnglishFont.family}, ${selectedPersianFont.family}`,
    [isRtl, selectedPersianFont.family, selectedEnglishFont.family]
  );

  const dims = useMemo(() => getPaperDimensionsPx(settings), [settings]);

  // Escape handling: exit fullscreen first, otherwise close modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExportingPdf) {
        if (isFullscreenPreview) {
          setIsFullscreenPreview(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExportingPdf, isFullscreenPreview, onClose]);

  // Reset fullscreen when modal closes
  useEffect(() => {
    if (!isOpen) {
      setIsFullscreenPreview(false);
    }
  }, [isOpen]);

  // Observe preview viewport width to compute clean fit-to-width scale
  useEffect(() => {
    if (!isOpen) return;
    const target = isFullscreenPreview ? fullscreenScrollRef.current : previewScrollRef.current;
    if (!target) return;

    const updateWidth = () => {
      const w = target.clientWidth;
      if (w > 0) {
        if (isFullscreenPreview) {
          setFullscreenWidthPx(w);
        } else {
          setPreviewWidthPx(w);
        }
      }
    };

    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(target);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [isOpen, isFullscreenPreview]);

  // Paginate rendered HTML into real pages whenever content or layout settings change
  useEffect(() => {
    if (!isOpen || !renderedHtml) {
      setPagesHtml([]);
      return;
    }

    let cancelled = false;
    const runPagination = () => {
      if (cancelled) return;
      const pages = paginateHtmlForPreview(renderedHtml, settings, activeFontFamily, isRtl);
      if (!cancelled) {
        setPagesHtml(pages);
      }
    };

    const rafId = requestAnimationFrame(runPagination);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [isOpen, renderedHtml, settings, activeFontFamily, isRtl]);

  if (!isOpen) return null;

  const isDark = theme === 'dark';
  const cleanTitle = fileName.replace(/\.[^/.]+$/, '').trim() || 'document';
  const effectivePages = pagesHtml.length > 0 ? pagesHtml : [renderedHtml];
  const totalPages = effectivePages.length;

  const fitScaleModal = Math.max(0.28, Math.min(0.95, (previewWidthPx - 44) / dims.pageWidthPx));
  const fitScaleFullscreen = Math.max(
    0.4,
    Math.min(1.4, ((fullscreenWidthPx - 64) / dims.pageWidthPx) * fullscreenZoom)
  );

  const applyMarginPreset = (preset: Exclude<MarginPreset, 'custom'>) => {
    const p = MARGIN_PRESETS[preset];
    onChangeSettings({
      ...settings,
      marginPreset: preset,
      marginTopMm: p.top,
      marginRightMm: p.right,
      marginBottomMm: p.bottom,
      marginLeftMm: p.left,
    });
  };

  const updateMarginField = (
    field: 'marginTopMm' | 'marginRightMm' | 'marginBottomMm' | 'marginLeftMm',
    rawValue: number
  ) => {
    const clamped = Math.min(45, Math.max(0, Number.isNaN(rawValue) ? 0 : rawValue));
    onChangeSettings({
      ...settings,
      marginPreset: 'custom',
      [field]: clamped,
    });
  };

  const handlePrintNow = () => {
    onClose();
    setTimeout(() => {
      executeCustomizedPrint(settings, fileName);
    }, 60);
  };

  const handleDirectPdfNow = async () => {
    try {
      setPdfError(null);
      setIsExportingPdf(true);
      await exportAsPdfFromHtml({
        htmlContent: renderedHtml,
        filename: `${cleanTitle}.pdf`,
        isRtl,
        persianFontFamily: selectedPersianFont.family,
        englishFontFamily: selectedEnglishFont.family,
        printSettings: settings,
        onProgress: (status) => setPdfProgress(status),
      });
      setIsExportingPdf(false);
      setPdfProgress('');
      onClose();
    } catch (err) {
      console.error(err);
      setIsExportingPdf(false);
      setPdfProgress('');
      setPdfError('خطا در تولید فایل PDF. لطفاً از گزینه چاپ ویندوز استفاده کنید.');
    }
  };

  const renderPageSheets = (scale: number, isInteractiveFullscreen: boolean) => {
    const customFooter = settings.customFooterText.trim();
    const scaledW = Math.round(dims.pageWidthPx * scale);
    const scaledH = Math.round(dims.pageHeightPx * scale);

    return effectivePages.map((pageHtml, index) => (
      <div
        key={`preview-page-${index}`}
        className="flex flex-col items-center gap-1.5 shrink-0"
      >
        <div
          style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
          className={`relative bg-white text-[#111111] shadow-xl rounded-xs border border-black/20 overflow-hidden ${
            !isInteractiveFullscreen
              ? 'cursor-zoom-in hover:ring-2 hover:ring-[#c67d58]/70 transition-shadow'
              : ''
          }`}
          onClick={
            !isInteractiveFullscreen ? () => setIsFullscreenPreview(true) : undefined
          }
          title={!isInteractiveFullscreen ? 'کلیک برای پیش‌نمایش تمام‌صفحه' : undefined}
        >
          <div
            style={{
              width: `${dims.pageWidthPx}px`,
              height: `${dims.pageHeightPx}px`,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              position: 'absolute',
              top: 0,
              left: 0,
              paddingTop: `${dims.effectiveTopPx}px`,
              paddingRight: `${dims.marginRightPx}px`,
              paddingBottom: `${dims.effectiveBottomPx}px`,
              paddingLeft: `${dims.marginLeftPx}px`,
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
            }}
            dir="ltr"
          >
            {/* Top Running Header */}
            {settings.showDocumentHeader && (
              <div
                style={{
                  position: 'absolute',
                  top: `${Math.max(10, Math.round(dims.effectiveTopPx * 0.35))}px`,
                  left: `${dims.marginLeftPx}px`,
                  right: `${dims.marginRightPx}px`,
                  fontSize: '11px',
                  color: '#555555',
                  textAlign: 'center',
                  fontFamily: activeFontFamily,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
                dir="auto"
              >
                {cleanTitle}
              </div>
            )}

            {/* Printable Content Box */}
            <div
              className="flex-1 overflow-hidden border border-dashed border-[#dedad0]"
              dir={isRtl ? 'rtl' : 'ltr'}
            >
              <div
                className={`markdown-body print-paper-body ${isRtl ? 'text-right' : 'text-left'}`}
                dir={isRtl ? 'rtl' : 'ltr'}
                style={{
                  fontFamily: activeFontFamily,
                  fontSize: `${settings.fontSizePt}pt`,
                  lineHeight: settings.lineHeight,
                  color: settings.inkSaverMode ? '#000000' : '#111111',
                  filter: settings.inkSaverMode ? 'grayscale(1) contrast(1.2)' : 'none',
                }}
                dangerouslySetInnerHTML={{ __html: pageHtml }}
              />
            </div>

            {/* Bottom Running Footer & Page Number */}
            {(settings.showPageNumbers || customFooter) && (
              <div
                style={{
                  position: 'absolute',
                  bottom: `${Math.max(10, Math.round(dims.effectiveBottomPx * 0.32))}px`,
                  left: `${dims.marginLeftPx}px`,
                  right: `${dims.marginRightPx}px`,
                  fontSize: '11px',
                  color: '#555555',
                  fontFamily: activeFontFamily,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent:
                    settings.showPageNumbers && customFooter ? 'space-between' : 'center',
                }}
                dir="rtl"
              >
                {settings.showPageNumbers && customFooter ? (
                  <>
                    <span className="truncate max-w-[60%]">{customFooter}</span>
                    <span>
                      صفحه {index + 1} از {totalPages}
                    </span>
                  </>
                ) : settings.showPageNumbers ? (
                  <span>
                    صفحه {index + 1} از {totalPages}
                  </span>
                ) : (
                  <span className="truncate">{customFooter}</span>
                )}
              </div>
            )}
          </div>
        </div>

        <span className="text-[10.5px] opacity-65 font-medium">
          صفحه {index + 1} از {totalPages}
        </span>
      </div>
    ));
  };

  return (
    <>
      <div
        className={`no-print fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-100 ${
          isDark ? 'bg-black/75' : 'bg-black/40'
        }`}
        onClick={() => {
          if (!isExportingPdf && !isFullscreenPreview) onClose();
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="print-settings-modal-title"
        dir="rtl"
      >
        <div
          className={`rounded-xl shadow-2xl max-w-6xl w-[96vw] h-[92vh] overflow-hidden border flex flex-col ${
            isDark
              ? 'bg-[#181a1d] border-[#2e333b] text-[#edece6]'
              : 'bg-[#faf9f5] border-[#dbd8ce] text-[#1e2022]'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div
            className={`px-5 py-3 border-b flex items-center justify-between shrink-0 ${
              isDark ? 'bg-[#15171a] border-[#272b32]' : 'bg-[#f2efe6] border-[#e2ded4]'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-7 h-7 rounded flex items-center justify-center border ${
                  isDark
                    ? 'bg-[#22262d] border-[#313740] text-[#c67d58]'
                    : 'bg-[#eeece4] border-[#d4cfc1] text-[#8f4b2d]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div>
                <h2 id="print-settings-modal-title" className="font-bold text-sm">
                  تنظیمات چاپ و صفحه‌بندی PDF
                </h2>
                <p className="text-[11px] opacity-70 truncate max-w-[260px] sm:max-w-md" dir="ltr">
                  {fileName}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeSettings({ ...DEFAULT_PRINT_SETTINGS })}
                className={`px-2.5 py-1 rounded text-[11px] border flex items-center gap-1 transition-colors ${
                  isDark
                    ? 'border-[#2f353f] hover:bg-[#242830] text-[#c7c5bc]'
                    : 'border-[#d5d0c2] hover:bg-[#e7e3d6] text-[#44423c]'
                }`}
                title="بازگردانی تنظیمات به حالت پیش‌فرض"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden sm:inline">پیش‌فرض</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                disabled={isExportingPdf}
                className={`p-1.5 rounded opacity-70 hover:opacity-100 transition-colors disabled:opacity-40 ${
                  isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e4e0d4]'
                }`}
                aria-label="بستن"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body: Controls + Big Multi-Page Live Preview */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            {/* Controls Column */}
            <div className="lg:col-span-5 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs border-b lg:border-b-0 lg:border-e border-current/10">
              {pdfError && (
                <div
                  className={`p-2.5 border rounded flex items-center gap-2 ${
                    isDark
                      ? 'bg-[#2a1717] border-[#5e2727] text-[#fca5a5]'
                      : 'bg-[#fee2e2] border-[#fca5a5] text-[#991b1b]'
                  }`}
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{pdfError}</span>
                </div>
              )}

              {/* Paper Size & Orientation */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold opacity-75 mb-1.5">اندازه کاغذ</label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['A4', 'A5', 'Letter'] as PaperSize[]).map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => onChangeSettings({ ...settings, paperSize: size })}
                        className={`py-1.5 rounded border text-xs font-medium transition-all ${
                          settings.paperSize === size
                            ? isDark
                              ? 'bg-[#c67d58] text-[#141619] border-[#c67d58] font-bold'
                              : 'bg-[#8f4b2d] text-white border-[#8f4b2d] font-bold'
                            : isDark
                            ? 'bg-[#1e2228] border-[#2e343e] hover:bg-[#252a32]'
                            : 'bg-[#f2efe6] border-[#d6d1c4] hover:bg-[#eae5d8]'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold opacity-75 mb-1.5">جهت صفحه</label>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { id: 'portrait', label: 'عمودی (Portrait)' },
                        { id: 'landscape', label: 'افقی (Landscape)' },
                      ] as Array<{ id: PageOrientation; label: string }>
                    ).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => onChangeSettings({ ...settings, orientation: o.id })}
                        className={`py-1.5 px-2 rounded border text-[11px] font-medium transition-all ${
                          settings.orientation === o.id
                            ? isDark
                              ? 'bg-[#c67d58] text-[#141619] border-[#c67d58] font-bold'
                              : 'bg-[#8f4b2d] text-white border-[#8f4b2d] font-bold'
                            : isDark
                            ? 'bg-[#1e2228] border-[#2e343e] hover:bg-[#252a32]'
                            : 'bg-[#f2efe6] border-[#d6d1c4] hover:bg-[#eae5d8]'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Page Margins */}
              <div
                className={`p-3.5 rounded-lg border space-y-3 ${
                  isDark ? 'bg-[#15171a] border-[#272c35]' : 'bg-[#f3f0e7] border-[#ddd8ca]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[11px] opacity-85">
                    حاشیه اطراف متن (Margins به میلی‌متر)
                  </span>
                  <div className="flex items-center gap-1">
                    {(['narrow', 'normal', 'wide'] as const).map((presetKey) => (
                      <button
                        key={presetKey}
                        type="button"
                        onClick={() => applyMarginPreset(presetKey)}
                        className={`px-2 py-0.5 rounded text-[10.5px] border transition-colors ${
                          settings.marginPreset === presetKey
                            ? isDark
                              ? 'bg-[#2a303a] border-[#c67d58] text-white font-semibold'
                              : 'bg-white border-[#8f4b2d] text-[#1e2022] font-semibold'
                            : isDark
                            ? 'border-[#2d323c] opacity-70 hover:opacity-100'
                            : 'border-[#d2cdbe] opacity-75 hover:opacity-100'
                        }`}
                      >
                        {MARGIN_PRESETS[presetKey].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { field: 'marginTopMm', label: 'بالا (Top)' },
                      { field: 'marginRightMm', label: 'راست (Right)' },
                      { field: 'marginBottomMm', label: 'پایین (Bottom)' },
                      { field: 'marginLeftMm', label: 'چپ (Left)' },
                    ] as const
                  ).map((item) => (
                    <label key={item.field} className="flex flex-col gap-1">
                      <span className="text-[10.5px] opacity-75">{item.label}</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={45}
                          step={1}
                          value={settings[item.field]}
                          onChange={(e) => updateMarginField(item.field, Number(e.target.value))}
                          className={`w-full px-2 py-1 rounded border text-xs font-mono outline-none ${
                            isDark
                              ? 'bg-[#1c2026] border-[#313742] text-white focus:border-[#c67d58]'
                              : 'bg-white border-[#cdc8b8] text-[#1e2022] focus:border-[#8f4b2d]'
                          }`}
                          dir="ltr"
                        />
                        <span className="text-[10px] opacity-55">mm</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Header, Footer & Page Numbers */}
              <div
                className={`p-3.5 rounded-lg border space-y-3 ${
                  isDark ? 'bg-[#15171a] border-[#272c35]' : 'bg-[#f3f0e7] border-[#ddd8ca]'
                }`}
              >
                <div className="font-bold text-[11px] opacity-85">سربرگ، پاورقی و شماره صفحه</div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex items-center justify-between p-2 rounded border border-current/10 cursor-pointer">
                    <span>نمایش شماره صفحه پایین صفحات</span>
                    <input
                      type="checkbox"
                      checked={settings.showPageNumbers}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, showPageNumbers: e.target.checked })
                      }
                      className="accent-[#c67d58] w-4 h-4"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2 rounded border border-current/10 cursor-pointer">
                    <span>نمایش نام سند در بالای صفحه</span>
                    <input
                      type="checkbox"
                      checked={settings.showDocumentHeader}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, showDocumentHeader: e.target.checked })
                      }
                      className="accent-[#c67d58] w-4 h-4"
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-[10.5px] opacity-75 mb-1">
                    متن پاورقی دلخواه (اختیاری — مثلاً نام درس یا نویسنده)
                  </label>
                  <input
                    type="text"
                    value={settings.customFooterText}
                    onChange={(e) =>
                      onChangeSettings({ ...settings, customFooterText: e.target.value })
                    }
                    placeholder="مثال: جزوه هوش محاسباتی · پاییز ۱۴۰۵"
                    className={`w-full px-2.5 py-1.5 rounded border text-xs outline-none ${
                      isDark
                        ? 'bg-[#1c2026] border-[#313742] text-white focus:border-[#c67d58]'
                        : 'bg-white border-[#cdc8b8] text-[#1e2022] focus:border-[#8f4b2d]'
                    }`}
                  />
                </div>
              </div>

              {/* Typography & Page Breaks */}
              <div
                className={`p-3.5 rounded-lg border space-y-3 ${
                  isDark ? 'bg-[#15171a] border-[#272c35]' : 'bg-[#f3f0e7] border-[#ddd8ca]'
                }`}
              >
                <div className="font-bold text-[11px] opacity-85">تایپوگرافی و صفحه‌بندی</div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span>اندازه فونت چاپ</span>
                      <span className="font-mono font-bold" dir="ltr">
                        {settings.fontSizePt} pt
                      </span>
                    </div>
                    <input
                      type="range"
                      min={8.5}
                      max={14.5}
                      step={0.5}
                      value={settings.fontSizePt}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, fontSizePt: Number(e.target.value) })
                      }
                      className="w-full accent-[#c67d58]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span>فاصله خطوط (Line Height)</span>
                      <span className="font-mono font-bold" dir="ltr">
                        {settings.lineHeight.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1.4}
                      max={2.2}
                      step={0.05}
                      value={settings.lineHeight}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, lineHeight: Number(e.target.value) })
                      }
                      className="w-full accent-[#c67d58]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <label className="flex items-center gap-2 p-2 rounded border border-current/10 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={settings.avoidBreakInsideBlocks}
                      onChange={(e) =>
                        onChangeSettings({
                          ...settings,
                          avoidBreakInsideBlocks: e.target.checked,
                        })
                      }
                      className="accent-[#c67d58]"
                    />
                    <span>عدم برش جدول، کد و فرمول</span>
                  </label>

                  <label className="flex items-center gap-2 p-2 rounded border border-current/10 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={settings.pageBreakBeforeH1}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, pageBreakBeforeH1: e.target.checked })
                      }
                      className="accent-[#c67d58]"
                    />
                    <span>شروع هر H1 در صفحه جدید</span>
                  </label>

                  <label className="flex items-center gap-2 p-2 rounded border border-current/10 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={settings.inkSaverMode}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, inkSaverMode: e.target.checked })
                      }
                      className="accent-[#c67d58]"
                    />
                    <span>حالت سیاه‌وسفید (کم‌مصرف)</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Live Multi-Page Preview Column */}
            <div
              className={`lg:col-span-7 flex flex-col min-h-[320px] overflow-hidden ${
                isDark ? 'bg-[#121417]' : 'bg-[#ebe8df]'
              }`}
            >
              {/* Preview Sub-Header */}
              <div
                className={`px-4 py-2 border-b flex items-center justify-between text-[11px] shrink-0 ${
                  isDark
                    ? 'bg-[#15181c] border-[#242932] text-[#c7c5bc]'
                    : 'bg-[#e4e0d5] border-[#d3cebf] text-[#3c3e44]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 opacity-80" />
                  <span className="font-semibold">
                    پیش‌نمایش زنده ({totalPages} صفحه · {settings.paperSize})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] opacity-70 hidden sm:inline" dir="ltr">
                    {settings.marginTopMm}/{settings.marginRightMm}/{settings.marginBottomMm}/
                    {settings.marginLeftMm} mm
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsFullscreenPreview(true)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-medium transition-colors ${
                      isDark
                        ? 'bg-[#1f242c] hover:bg-[#2a303a] border-[#343b47] text-white'
                        : 'bg-white hover:bg-[#f6f3eb] border-[#c9c3b4] text-[#1e2022]'
                    }`}
                    title="مشاهده تمام‌صفحه تمام صفحات"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>تمام‌صفحه</span>
                  </button>
                </div>
              </div>

              {/* Scrollable Multi-Page Sheets */}
              <div
                ref={previewScrollRef}
                className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col items-center gap-5"
                data-testid="print-paper-preview"
              >
                {renderPageSheets(fitScaleModal, false)}
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div
            className={`px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2 shrink-0 ${
              isDark ? 'bg-[#15171a] border-[#272b32]' : 'bg-[#f2efe6] border-[#e2ded4]'
            }`}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={isExportingPdf}
              className={`px-4 py-2 rounded text-xs font-medium border transition-colors disabled:opacity-40 ${
                isDark
                  ? 'bg-[#22262d] hover:bg-[#2a3038] text-[#edece6] border-[#313740]'
                  : 'bg-[#e4e1d6] hover:bg-[#dad5c7] text-[#1e2022] border-[#cdc8b9]'
              }`}
            >
              انصراف
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDirectPdfNow()}
                disabled={isExportingPdf}
                className={`px-4 py-2 rounded text-xs font-semibold border flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                  isDark
                    ? 'bg-[#1f242c] hover:bg-[#272d37] text-[#edece6] border-[#363d48]'
                    : 'bg-white hover:bg-[#f0ede4] text-[#1e2022] border-[#cbc6b8]'
                }`}
              >
                {isExportingPdf ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{pdfProgress || 'در حال تولید PDF...'}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>دانلود مستقیم PDF</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handlePrintNow}
                disabled={isExportingPdf}
                className={`px-4 py-2 rounded text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50 ${
                  isDark
                    ? 'bg-[#c67d58] hover:bg-[#b56e4a] text-[#141619]'
                    : 'bg-[#8f4b2d] hover:bg-[#7b3e23] text-white'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>چاپ / Print to PDF ویندوز</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Multi-Page Print Preview Overlay */}
      {isFullscreenPreview && (
        <div
          className={`no-print fixed inset-0 z-[60] flex flex-col ${
            isDark ? 'bg-[#0e1013] text-[#edece6]' : 'bg-[#dcd8cc] text-[#1e2022]'
          }`}
          dir="rtl"
          data-testid="fullscreen-print-preview"
        >
          {/* Top Bar */}
          <div
            className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${
              isDark ? 'bg-[#15171a] border-[#272b32]' : 'bg-[#f2efe6] border-[#d3cebf]'
            }`}
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsFullscreenPreview(false)}
                className={`px-3 py-1.5 rounded border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  isDark
                    ? 'bg-[#22262d] hover:bg-[#2a3038] border-[#343b46] text-white'
                    : 'bg-white hover:bg-[#f4f1e8] border-[#c8c2b3]'
                }`}
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>بازگشت به تنظیمات (Esc)</span>
              </button>

              <span className="text-xs font-semibold">
                پیش‌نمایش تمام‌صفحه · {totalPages} صفحه ({settings.paperSize})
              </span>
            </div>

            <div className="flex items-center gap-2">
              {/* Zoom Controls */}
              <div
                className={`flex items-center rounded border p-0.5 ${
                  isDark ? 'bg-[#121417] border-[#292e37]' : 'bg-[#e6e2d6] border-[#ccc6b6]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setFullscreenZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(1)))}
                  className="p-1 opacity-75 hover:opacity-100"
                  title="کوچک‌تر"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreenZoom(1)}
                  className="px-2 text-[11px] font-mono"
                  title="تنظیم متناسب با عرض"
                >
                  {Math.round(fullscreenZoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreenZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(1)))}
                  className="p-1 opacity-75 hover:opacity-100"
                  title="بزرگ‌تر"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleDirectPdfNow()}
                disabled={isExportingPdf}
                className={`px-3 py-1.5 rounded text-xs font-semibold border flex items-center gap-1.5 ${
                  isDark
                    ? 'bg-[#1f242c] hover:bg-[#272d37] border-[#363d48]'
                    : 'bg-white hover:bg-[#f0ede4] border-[#cbc6b8]'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">دانلود PDF</span>
              </button>

              <button
                type="button"
                onClick={handlePrintNow}
                className={`px-3.5 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 ${
                  isDark
                    ? 'bg-[#c67d58] hover:bg-[#b56e4a] text-[#141619]'
                    : 'bg-[#8f4b2d] hover:bg-[#7b3e23] text-white'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>چاپ ویندوز</span>
              </button>
            </div>
          </div>

          {/* Fullscreen Multi-Page Canvas */}
          <div
            ref={fullscreenScrollRef}
            className="flex-1 overflow-y-auto p-6 sm:p-10 flex flex-col items-center gap-8"
          >
            {renderPageSheets(fitScaleFullscreen, true)}
          </div>
        </div>
      )}
    </>
  );
};
