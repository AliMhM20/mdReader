export type PaperSize = 'A4' | 'A5' | 'Letter';
export type PageOrientation = 'portrait' | 'landscape';
export type MarginPreset = 'narrow' | 'normal' | 'wide' | 'custom';

export interface PrintSettings {
  paperSize: PaperSize;
  orientation: PageOrientation;
  marginPreset: MarginPreset;
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  showPageNumbers: boolean;
  showDocumentHeader: boolean;
  customFooterText: string;
  fontSizePt: number;
  lineHeight: number;
  pageBreakBeforeH1: boolean;
  avoidBreakInsideBlocks: boolean;
  inkSaverMode: boolean;
}

export const MARGIN_PRESETS: Record<
  Exclude<MarginPreset, 'custom'>,
  { label: string; top: number; right: number; bottom: number; left: number }
> = {
  narrow: { label: 'کم (۱۰mm)', top: 10, right: 10, bottom: 10, left: 10 },
  normal: { label: 'استاندارد (۱۸mm)', top: 18, right: 16, bottom: 18, left: 16 },
  wide: { label: 'زیاد (۲۵mm)', top: 25, right: 24, bottom: 25, left: 24 },
};

export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
  paperSize: 'A4',
  orientation: 'portrait',
  marginPreset: 'normal',
  marginTopMm: 18,
  marginRightMm: 16,
  marginBottomMm: 18,
  marginLeftMm: 16,
  showPageNumbers: true,
  showDocumentHeader: false,
  customFooterText: '',
  fontSizePt: 11,
  lineHeight: 1.75,
  pageBreakBeforeH1: false,
  avoidBreakInsideBlocks: true,
  inkSaverMode: false,
};

const PRINT_STORAGE_KEY = 'md_viewer_print_settings_v1';
const DYNAMIC_STYLE_ID = 'dynamic-print-settings-style';

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}

export function loadPrintSettings(): PrintSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_PRINT_SETTINGS };
  }

  try {
    const raw = localStorage.getItem(PRINT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PRINT_SETTINGS };
    const parsed = JSON.parse(raw);

    const paperSize: PaperSize =
      parsed?.paperSize === 'A5' || parsed?.paperSize === 'Letter' ? parsed.paperSize : 'A4';
    const orientation: PageOrientation =
      parsed?.orientation === 'landscape' ? 'landscape' : 'portrait';
    const marginPreset: MarginPreset =
      parsed?.marginPreset === 'narrow' ||
      parsed?.marginPreset === 'wide' ||
      parsed?.marginPreset === 'custom'
        ? parsed.marginPreset
        : 'normal';

    return {
      paperSize,
      orientation,
      marginPreset,
      marginTopMm: clampNum(parsed?.marginTopMm, 0, 45, DEFAULT_PRINT_SETTINGS.marginTopMm),
      marginRightMm: clampNum(parsed?.marginRightMm, 0, 45, DEFAULT_PRINT_SETTINGS.marginRightMm),
      marginBottomMm: clampNum(parsed?.marginBottomMm, 0, 45, DEFAULT_PRINT_SETTINGS.marginBottomMm),
      marginLeftMm: clampNum(parsed?.marginLeftMm, 0, 45, DEFAULT_PRINT_SETTINGS.marginLeftMm),
      showPageNumbers:
        typeof parsed?.showPageNumbers === 'boolean'
          ? parsed.showPageNumbers
          : DEFAULT_PRINT_SETTINGS.showPageNumbers,
      showDocumentHeader:
        typeof parsed?.showDocumentHeader === 'boolean'
          ? parsed.showDocumentHeader
          : DEFAULT_PRINT_SETTINGS.showDocumentHeader,
      customFooterText:
        typeof parsed?.customFooterText === 'string' ? parsed.customFooterText.slice(0, 120) : '',
      fontSizePt: clampNum(parsed?.fontSizePt, 8.5, 15, DEFAULT_PRINT_SETTINGS.fontSizePt),
      lineHeight: clampNum(parsed?.lineHeight, 1.35, 2.3, DEFAULT_PRINT_SETTINGS.lineHeight),
      pageBreakBeforeH1: Boolean(parsed?.pageBreakBeforeH1),
      avoidBreakInsideBlocks:
        typeof parsed?.avoidBreakInsideBlocks === 'boolean'
          ? parsed.avoidBreakInsideBlocks
          : DEFAULT_PRINT_SETTINGS.avoidBreakInsideBlocks,
      inkSaverMode: Boolean(parsed?.inkSaverMode),
    };
  } catch {
    return { ...DEFAULT_PRINT_SETTINGS };
  }
}

export function savePrintSettings(settings: PrintSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(PRINT_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

function escapeCssContent(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
}

/**
 * Build `@page` and `@media print` CSS rules reflecting user's print customization.
 * Uses author-defined `@top-*` / `@bottom-*` margin boxes (`content: ""` when hidden)
 * so Chromium/Edge suppresses default URL/date browser headers cleanly.
 */
export function buildDynamicPrintCss(settings: PrintSettings, documentTitle: string = ''): string {
  const cleanTitle = documentTitle.replace(/\.[^/.]+$/, '').trim();
  const safeTitle = escapeCssContent(cleanTitle);
  const safeFooter = escapeCssContent(settings.customFooterText.trim());

  const topCenterContent = settings.showDocumentHeader && safeTitle ? `"${safeTitle}"` : '""';

  let bottomLeftContent = '""';
  let bottomCenterContent = '""';
  let bottomRightContent = '""';

  if (settings.showPageNumbers && safeFooter) {
    bottomLeftContent = '"صفحه " counter(page) " از " counter(pages)';
    bottomRightContent = `"${safeFooter}"`;
  } else if (settings.showPageNumbers) {
    bottomCenterContent = '"صفحه " counter(page) " از " counter(pages)';
  } else if (safeFooter) {
    bottomCenterContent = `"${safeFooter}"`;
  }

  const marginBoxCommon = 'font-size: 8.5pt; color: #555555; font-family: inherit; vertical-align: middle;';

  return `
@page {
  size: ${settings.paperSize} ${settings.orientation};
  margin: ${settings.marginTopMm}mm ${settings.marginRightMm}mm ${settings.marginBottomMm}mm ${settings.marginLeftMm}mm;
  @top-left { content: ""; }
  @top-center { content: ${topCenterContent}; ${marginBoxCommon} }
  @top-right { content: ""; }
  @bottom-left { content: ${bottomLeftContent}; ${marginBoxCommon} }
  @bottom-center { content: ${bottomCenterContent}; ${marginBoxCommon} }
  @bottom-right { content: ${bottomRightContent}; ${marginBoxCommon} }
}

@media print {
  .markdown-body {
    font-size: ${settings.fontSizePt}pt !important;
    line-height: ${settings.lineHeight} !important;
  }

  ${
    settings.pageBreakBeforeH1
      ? `.markdown-body h1:not(:first-child) {
    page-break-before: always !important;
    break-before: page !important;
  }`
      : ''
  }

  ${
    settings.avoidBreakInsideBlocks
      ? `.markdown-body pre,
  .markdown-body blockquote,
  .markdown-body table,
  .markdown-body .katex-display-wrap,
  .markdown-body tr,
  .markdown-body img {
    page-break-inside: avoid !important;
    break-inside: avoid !important;
  }`
      : `.markdown-body pre,
  .markdown-body blockquote,
  .markdown-body table,
  .markdown-body .katex-display-wrap,
  .markdown-body tr,
  .markdown-body img {
    page-break-inside: auto !important;
    break-inside: auto !important;
  }`
  }

  ${
    settings.inkSaverMode
      ? `.markdown-body,
  .markdown-body a,
  .markdown-body h1,
  .markdown-body h2,
  .markdown-body h3,
  .markdown-body pre,
  .markdown-body code,
  .markdown-body blockquote,
  .markdown-body .callout-title,
  .markdown-body [class*="hljs-"] {
    color: #000000 !important;
    background: #ffffff !important;
    border-color: #888888 !important;
  }`
      : ''
  }
}
`.trim();
}

export function applyDynamicPrintCss(settings: PrintSettings, documentTitle: string = ''): void {
  if (typeof document === 'undefined') return;
  let styleEl = document.getElementById(DYNAMIC_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = DYNAMIC_STYLE_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = buildDynamicPrintCss(settings, documentTitle);
}

/**
 * Apply print settings, temporarily set `document.title` for Windows Save-as-PDF default filename,
 * and open the native browser print dialog.
 */
export function executeCustomizedPrint(settings: PrintSettings, documentFileName: string): void {
  applyDynamicPrintCss(settings, documentFileName);

  const originalTitle = document.title;
  const cleanTitle = documentFileName.replace(/\.[^/.]+$/, '').trim();
  if (cleanTitle) {
    document.title = cleanTitle;
  }

  const restoreTitle = () => {
    document.title = originalTitle;
    window.removeEventListener('afterprint', restoreTitle);
  };

  window.addEventListener('afterprint', restoreTitle);
  window.print();
  // Safety fallback in case afterprint does not fire in certain environments
  setTimeout(restoreTitle, 1500);
}
