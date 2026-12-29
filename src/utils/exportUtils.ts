/**
 * Utilities for exporting Markdown, Plain Text, HTML, and PDF
 */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const WINDOWS_RESERVED_NAME_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function sanitizeCssFontFamily(family: string): string {
  return family.replace(/[;{}<>]/g, '').trim() || 'system-ui, sans-serif';
}

export function sanitizeExportFilename(filename: string, extension: string): string {
  const ext = extension.startsWith('.') ? extension : `.${extension}`;
  const withoutInvalid = filename
    .replace(/[/\\?%*:|"<>]/g, '_')
    .trim();

  let base: string;
  if (/^\.[^.]+$/.test(withoutInvalid)) {
    // Preserve dotfiles like ".gitignore" while avoiding bare extension like ".md"
    base = withoutInvalid.toLowerCase() === ext.toLowerCase() ? 'document' : withoutInvalid;
  } else {
    base = withoutInvalid.replace(/\.[^/.]+$/, '').trim() || 'document';
  }

  if (WINDOWS_RESERVED_NAME_RE.test(base)) {
    base = `_${base}`;
  }
  return `${base}${ext}`;
}

/**
 * Triggers a file download in the browser
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Export content as Plain Text (.txt)
 */
export function exportAsText(content: string, filename: string = 'document.txt'): void {
  const cleanName = sanitizeExportFilename(filename, '.txt');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, cleanName);
}

/**
 * Export original or modified content as Markdown (.md)
 */
export function exportAsMarkdown(content: string, filename: string = 'document.md'): void {
  const cleanName = sanitizeExportFilename(filename, '.md');
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  downloadBlob(blob, cleanName);
}

/**
 * Build standalone HTML document string (exported for testing and reuse)
 */
export function buildExportHtmlDocument(
  htmlContent: string,
  title: string = 'Document',
  theme: 'light' | 'dark' = 'light',
  isRTL: boolean = false,
  persianFontFamily: string = "'Vazirmatn', system-ui, sans-serif",
  englishFontFamily: string = "'Inter', system-ui, sans-serif"
): string {
  const safeTitle = escapeHtml(title || 'Document');
  const safePersianFont = sanitizeCssFontFamily(persianFontFamily);
  const safeEnglishFont = sanitizeCssFontFamily(englishFontFamily);

  const themeStyles = {
    light: {
      bg: '#ffffff',
      text: '#1e2022',
      border: '#dedacf',
      codeBg: '#f8f7f2',
      quoteBg: '#f6f4ed',
      primary: '#8f4b2d',
    },
    dark: {
      bg: '#191c21',
      text: '#edece6',
      border: '#292e37',
      codeBg: '#121417',
      quoteBg: '#20242a',
      primary: '#c67d58',
    },
  }[theme];

  return `<!DOCTYPE html>
<html lang="${isRTL ? 'fa' : 'en'}" dir="${isRTL ? 'rtl' : 'ltr'}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;700&family=Fira+Code:wght@400;500;600&family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Lalezar&family=Lora:ital,wght@0,400;0,500;0,600;1,400&family=Merriweather:ital,wght@0,300;0,400;0,700;1,300;1,400&family=Noto+Naskh+Arabic:wght@400;500;600;700&family=Noto+Sans+Arabic:wght@300;400;500;600;700&family=Playfair+Display:ital,wght@0,400;0,600;0,700;1,400&family=Vazirmatn:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/rastikerdar/shabnam-font@v5.0.1/dist/font-face.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/rastikerdar/sahel-font@v3.4.0/dist/font-face.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/rastikerdar/samim-font@v4.0.5/dist/font-face.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/rastikerdar/parastoo-font@v1.0.0-alpha5/dist/font-face.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/rastikerdar/gandom-font@v0.5.1/dist/font-face.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/rastikerdar/tanha-font@latest/dist/font-face.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css" crossorigin="anonymous">
  <style>
    :root {
      color-scheme: ${theme === 'dark' ? 'dark' : 'light'};
    }
    body {
      font-family: ${isRTL ? `${safePersianFont}, ${safeEnglishFont}` : `${safeEnglishFont}, ${safePersianFont}`};
      background-color: ${themeStyles.bg};
      color: ${themeStyles.text};
      line-height: 1.85;
      padding: 3rem 1.5rem;
      margin: 0 auto;
      max-width: 860px;
    }
    h1, h2, h3, h4, h5, h6 {
      font-weight: 700;
      line-height: 1.3;
      margin-top: 2rem;
      margin-bottom: 0.75rem;
      color: inherit;
    }
    h1 { font-size: 2.25rem; border-bottom: 2px solid ${themeStyles.border}; padding-bottom: 0.5rem; }
    h2 { font-size: 1.75rem; border-bottom: 1px solid ${themeStyles.border}; padding-bottom: 0.4rem; }
    h3 { font-size: 1.35rem; }
    p, ul, ol, table, blockquote, pre { margin-bottom: 1.25rem; }
    ul, ol { padding-inline-start: 1.6em; }
    li:has(> input[type="checkbox"]) { list-style: none; }
    a { color: ${themeStyles.primary}; text-decoration: underline; text-underline-offset: 3px; }
    code {
      font-family: 'JetBrains Mono', 'Fira Code', monospace;
      font-size: 0.88em;
      background: ${themeStyles.codeBg};
      padding: 0.2em 0.4em;
      border-radius: 4px;
      border: 1px solid ${themeStyles.border};
      direction: ltr;
      unicode-bidi: isolate;
    }
    pre {
      background: ${themeStyles.codeBg};
      border: 1px solid ${themeStyles.border};
      padding: 1rem;
      border-radius: 8px;
      overflow-x: auto;
      direction: ltr;
      text-align: left;
    }
    pre code { background: none; border: none; padding: 0; font-size: 0.9em; unicode-bidi: normal; }
    blockquote {
      border-inline-start: 4px solid ${themeStyles.primary};
      background: ${themeStyles.quoteBg};
      padding: 0.75rem 1.25rem;
      border-start-end-radius: 6px;
      border-end-end-radius: 6px;
      margin: 1.5rem 0;
    }
    .katex-inline-wrap { direction: ltr; unicode-bidi: isolate; margin-inline: 0.12em; }
    .katex-display-wrap { direction: ltr; text-align: center; margin: 1.15rem 0; overflow-x: auto; }
    blockquote.markdown-callout .callout-title { font-weight: 700; margin-bottom: 0.35rem; }
    blockquote.callout-note { border-inline-start-color: #4f86c6; }
    blockquote.callout-tip { border-inline-start-color: #4c9a68; }
    blockquote.callout-important { border-inline-start-color: #9b6bc7; }
    blockquote.callout-warning { border-inline-start-color: #d1943b; }
    blockquote.callout-caution { border-inline-start-color: #c95252; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 1.5rem 0;
    }
    th, td {
      border: 1px solid ${themeStyles.border};
      padding: 0.6rem 0.9rem;
    }
    th {
      background: ${themeStyles.quoteBg};
      font-weight: 600;
    }
    hr {
      border: 0;
      border-top: 2px dashed ${themeStyles.border};
      margin: 2rem 0;
    }
    img { max-width: 100%; height: auto; border-radius: 6px; }
    .hljs-keyword, .hljs-selector-tag { color: #c46d52; font-weight: 500; }
    .hljs-string, .hljs-title, .hljs-section { color: #5b8266; }
    .hljs-comment, .hljs-quote { color: #868e96; font-style: italic; }
    .hljs-number, .hljs-literal { color: #9c6f44; }
    .hljs-variable, .hljs-attribute { color: #5a738e; }
    .hljs-function { color: #4a6fa5; }
    @media print {
      body { background: #fff !important; color: #000 !important; max-width: 100% !important; padding: 0 !important; }
      pre, blockquote, table { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  ${htmlContent}
</body>
</html>`;
}

/**
 * Export styled standalone HTML (.html)
 */
export function exportAsHtml(
  htmlContent: string,
  title: string = 'Document',
  theme: 'light' | 'dark' = 'light',
  isRTL: boolean = false,
  persianFontFamily: string = "'Vazirmatn', system-ui, sans-serif",
  englishFontFamily: string = "'Inter', system-ui, sans-serif"
): void {
  const cleanName = sanitizeExportFilename(title, '.html');
  const fullHtml = buildExportHtmlDocument(
    htmlContent,
    title,
    theme,
    isRTL,
    persianFontFamily,
    englishFontFamily
  );

  const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
  downloadBlob(blob, cleanName);
}

import { DEFAULT_PRINT_SETTINGS, type PrintSettings } from './printSettings.ts';

/**
 * Render crisp RTL/LTR header or footer text strip to PNG data URL for jsPDF
 * (avoids jsPDF's built-in font lack of Persian glyph shaping).
 */
function renderHeaderFooterStrip(
  text: string,
  fontFamily: string,
  widthMm: number,
  align: 'left' | 'center' | 'right',
  isRtl: boolean
): { dataUrl: string; heightMm: number } | null {
  if (!text.trim() || typeof document === 'undefined') return null;

  const pxPerMm = 7.5;
  const widthPx = Math.max(100, Math.round(widthMm * pxPerMm));
  const heightPx = Math.round(8 * pxPerMm);

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, widthPx, heightPx);
  ctx.fillStyle = '#555555';
  ctx.font = `500 ${Math.round(3.1 * pxPerMm)}px ${fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.direction = isRtl ? 'rtl' : 'ltr';

  let x = widthPx / 2;
  if (align === 'left') {
    ctx.textAlign = 'left';
    x = 2;
  } else if (align === 'right') {
    ctx.textAlign = 'right';
    x = widthPx - 2;
  } else {
    ctx.textAlign = 'center';
  }

  ctx.fillText(text, x, heightPx / 2, widthPx - 8);
  return { dataUrl: canvas.toDataURL('image/png'), heightMm: 8 };
}

export interface PdfExportOptions {
  htmlContent: string;
  filename?: string;
  isRtl: boolean;
  persianFontFamily: string;
  englishFontFamily: string;
  printSettings?: PrintSettings;
  onProgress?: (status: string) => void;
}

/**
 * Generate a clean, print-ready PDF using an isolated light-mode off-screen container
 * honoring user PrintSettings (margins, paper size, orientation, page numbers, header/footer,
 * font size, line height, page breaks, and ink saver) with lazy-loaded jsPDF + html2canvas.
 */
export async function exportAsPdfFromHtml(options: PdfExportOptions): Promise<void> {
  const {
    htmlContent,
    filename = 'document.pdf',
    isRtl,
    persianFontFamily,
    englishFontFamily,
    printSettings = DEFAULT_PRINT_SETTINGS,
    onProgress,
  } = options;

  const cleanName = sanitizeExportFilename(filename, '.pdf');
  const cleanTitle = filename.replace(/\.[^/.]+$/, '').trim() || 'document';

  if (onProgress) onProgress('بارگذاری موتور تولید PDF...');

  const [{ jsPDF }, html2canvasModule] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const html2canvas = html2canvasModule.default;

  if (onProgress) onProgress('آماده‌سازی سند برای ایجاد PDF...');

  const formatLower = printSettings.paperSize.toLowerCase() as 'a4' | 'a5' | 'letter';
  const orientationCode = printSettings.orientation === 'landscape' ? 'l' : 'p';
  const pdf = new jsPDF(orientationCode, 'mm', formatLower);

  const pageWidthMm = pdf.internal.pageSize.getWidth();
  const pageHeightMm = pdf.internal.pageSize.getHeight();

  const effectiveTopMm = printSettings.showDocumentHeader
    ? Math.max(printSettings.marginTopMm, 14)
    : printSettings.marginTopMm;
  const effectiveBottomMm =
    printSettings.showPageNumbers || printSettings.customFooterText.trim()
      ? Math.max(printSettings.marginBottomMm, 14)
      : printSettings.marginBottomMm;

  const contentWidthMm = Math.max(40, pageWidthMm - printSettings.marginLeftMm - printSettings.marginRightMm);
  const contentHeightMm = Math.max(40, pageHeightMm - effectiveTopMm - effectiveBottomMm);
  const containerWidthPx = Math.round(contentWidthMm * (96 / 25.4));

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.width = `${containerWidthPx}px`;
  host.style.background = '#ffffff';
  host.style.color = '#111111';
  host.style.zIndex = '-1';
  host.setAttribute('aria-hidden', 'true');

  const ink = printSettings.inkSaverMode;
  const styleEl = document.createElement('style');
  styleEl.textContent = `
    .pdf-render-root {
      box-sizing: border-box;
      width: ${containerWidthPx}px;
      padding: 0;
      background: #ffffff;
      color: ${ink ? '#000000' : '#111111'};
      font-family: ${isRtl ? `${persianFontFamily}, ${englishFontFamily}` : `${englishFontFamily}, ${persianFontFamily}`};
      font-size: ${printSettings.fontSizePt}pt;
      line-height: ${printSettings.lineHeight};
      word-break: normal;
      overflow-wrap: break-word;
    }
    .pdf-render-root h1, .pdf-render-root h2, .pdf-render-root h3,
    .pdf-render-root h4, .pdf-render-root h5, .pdf-render-root h6 {
      font-weight: 700;
      line-height: 1.35;
      margin-top: 1.35em;
      margin-bottom: 0.55em;
      color: ${ink ? '#000000' : '#111111'};
    }
    .pdf-render-root h1 { font-size: 1.85em; border-bottom: 1px solid ${ink ? '#888888' : '#d5d3cb'}; padding-bottom: 6px; margin-top: 0; }
    .pdf-render-root h2 { font-size: 1.4em; border-bottom: 1px solid ${ink ? '#aaaaaa' : '#e4e2da'}; padding-bottom: 5px; }
    .pdf-render-root h3 { font-size: 1.18em; }
    .pdf-render-root p { margin: 0.65em 0; }
    .pdf-render-root a { color: ${ink ? '#000000' : '#8f4b2d'}; text-decoration: underline; }
    .pdf-render-root ul { list-style-type: disc; padding-inline-start: 1.6em; margin: 0.55em 0; }
    .pdf-render-root ol { list-style-type: decimal; padding-inline-start: 1.6em; margin: 0.55em 0; }
    .pdf-render-root li { margin: 0.25em 0; }
    .pdf-render-root li:has(> input[type="checkbox"]) { list-style: none; }
    .pdf-render-root blockquote {
      background: ${ink ? '#ffffff' : '#f8f7f2'};
      color: ${ink ? '#000000' : '#2b2b2b'};
      border-inline-start: 3px solid ${ink ? '#666666' : '#8f4b2d'};
      padding: 9px 14px;
      margin: 12px 0;
      border-radius: 4px;
    }
    .pdf-render-root .katex-inline-wrap { direction: ltr; unicode-bidi: isolate; margin-inline: 0.12em; }
    .pdf-render-root .katex-display-wrap { direction: ltr; text-align: center; margin: 11px 0; }
    .pdf-render-root .katex { font-size: 1.02em; direction: ltr; }
    .pdf-render-root blockquote.markdown-callout .callout-title { font-weight: 700; margin-bottom: 4px; color: ${ink ? '#000000' : 'inherit'}; }
    .pdf-render-root code {
      font-family: 'JetBrains Mono', 'Fira Code', monospace;
      font-size: 0.86em;
      background: ${ink ? '#ffffff' : '#f4f2eb'};
      color: #000000;
      border: 1px solid ${ink ? '#888888' : '#dcd9cf'};
      padding: 2px 5px;
      border-radius: 3px;
      direction: ltr;
      unicode-bidi: isolate;
    }
    .pdf-render-root pre {
      background: ${ink ? '#ffffff' : '#f8f7f2'};
      color: #000000;
      border: 1px solid ${ink ? '#888888' : '#d5d3cb'};
      padding: 12px;
      border-radius: 6px;
      margin: 12px 0;
      direction: ltr;
      text-align: left;
      white-space: pre-wrap;
      word-break: break-word;
      font-family: 'JetBrains Mono', 'Fira Code', monospace;
      font-size: 0.85em;
      line-height: 1.55;
    }
    .pdf-render-root pre code { background: transparent; border: none; padding: 0; font-size: inherit; unicode-bidi: normal; }
    .pdf-render-root table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 0.92em; }
    .pdf-render-root th, .pdf-render-root td { border: 1px solid ${ink ? '#777777' : '#d5d3cb'}; padding: 7px 10px; }
    .pdf-render-root th { background: ${ink ? '#f0f0f0' : '#f4f3ec'}; font-weight: 600; }
    .pdf-render-root hr { border: 0; border-top: 1px solid ${ink ? '#888888' : '#d5d3cb'}; margin: 18px 0; }
    .pdf-render-root img { max-width: 100%; height: auto; border-radius: 4px; }
    ${
      ink
        ? `.pdf-render-root [class*="hljs-"] { color: #000000 !important; }`
        : `.pdf-render-root .hljs-keyword, .pdf-render-root .hljs-selector-tag { color: #b5543b; font-weight: 600; }
    .pdf-render-root .hljs-string, .pdf-render-root .hljs-title, .pdf-render-root .hljs-section { color: #3d6b4a; }
    .pdf-render-root .hljs-comment, .pdf-render-root .hljs-quote { color: #6c757d; font-style: italic; }
    .pdf-render-root .hljs-number, .pdf-render-root .hljs-literal { color: #8c5d2f; }
    .pdf-render-root .hljs-variable, .pdf-render-root .hljs-attribute { color: #425b76; }
    .pdf-render-root .hljs-function { color: #35588c; }`
    }
  `;

  const contentRoot = document.createElement('div');
  contentRoot.className = 'pdf-render-root';
  contentRoot.setAttribute('dir', isRtl ? 'rtl' : 'ltr');
  contentRoot.style.textAlign = isRtl ? 'right' : 'left';
  contentRoot.innerHTML = htmlContent;

  host.appendChild(styleEl);
  host.appendChild(contentRoot);
  document.body.appendChild(host);

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    const images = Array.from(contentRoot.querySelectorAll('img'));
    await Promise.allSettled(
      images.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 4000);
          img.onload = () => {
            clearTimeout(timer);
            resolve();
          };
          img.onerror = () => {
            clearTimeout(timer);
            resolve();
          };
        });
      })
    );

    const rootRect = contentRoot.getBoundingClientRect();
    const atomicBlocks = printSettings.avoidBreakInsideBlocks
      ? Array.from(
          contentRoot.querySelectorAll(
            'h1, h2, h3, h4, h5, h6, p, pre, blockquote, .katex-display-wrap, tr, li, hr, img'
          )
        ).map((el) => {
          const r = el.getBoundingClientRect();
          return {
            top: r.top - rootRect.top,
            bottom: r.bottom - rootRect.top,
          };
        })
      : [];

    const forcedH1BreaksCssY = printSettings.pageBreakBeforeH1
      ? Array.from(contentRoot.querySelectorAll('h1'))
          .slice(1)
          .map((el) => el.getBoundingClientRect().top - rootRect.top)
      : [];

    const scale = 2;
    const canvas = await html2canvas(contentRoot, {
      scale,
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
      width: containerWidthPx,
      windowWidth: containerWidthPx,
    });

    if (onProgress) onProgress('تولید صفحات PDF...');

    const pxPerMm = canvas.width / contentWidthMm;
    const pageCanvasHeight = Math.floor(contentHeightMm * pxPerMm);

    const slices: Array<{ y: number; height: number }> = [];
    let y = 0;

    while (y < canvas.height) {
      let cutY = Math.min(y + pageCanvasHeight, canvas.height);
      const startCssY = y / scale;
      const cutCssY = cutY / scale;

      const forcedBreak = forcedH1BreaksCssY.find(
        (top) => top > startCssY + 20 && top < cutCssY
      );
      if (forcedBreak !== undefined) {
        cutY = Math.max(y + 40, Math.floor(forcedBreak * scale) - 4);
      } else if (cutY < canvas.height && atomicBlocks.length > 0) {
        const straddling = atomicBlocks.filter(
          (b) =>
            b.top < cutCssY &&
            b.bottom > cutCssY &&
            b.bottom - b.top < (pageCanvasHeight / scale) * 0.85
        );

        if (straddling.length > 0) {
          const earliestTop = Math.min(...straddling.map((b) => b.top));
          if (earliestTop > startCssY + 32) {
            cutY = Math.max(y + 60, Math.floor(earliestTop * scale) - 4);
          }
        }
      }

      const sliceHeight = Math.max(1, cutY - y);
      slices.push({ y, height: sliceHeight });
      y = cutY;
    }

    const totalPages = slices.length;
    const activeFont = isRtl ? persianFontFamily : englishFontFamily;
    const headerImg = printSettings.showDocumentHeader
      ? renderHeaderFooterStrip(cleanTitle, activeFont, contentWidthMm, 'center', isRtl)
      : null;

    slices.forEach((slice, pageIndex) => {
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = slice.height;
      const ctx = sliceCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        ctx.drawImage(
          canvas,
          0,
          slice.y,
          canvas.width,
          slice.height,
          0,
          0,
          canvas.width,
          slice.height
        );
      }

      if (pageIndex > 0) {
        pdf.addPage(formatLower, orientationCode);
      }

      const sliceImgData = sliceCanvas.toDataURL('image/jpeg', 0.95);
      const sliceHeightMm = slice.height / pxPerMm;
      pdf.addImage(
        sliceImgData,
        'JPEG',
        printSettings.marginLeftMm,
        effectiveTopMm,
        contentWidthMm,
        sliceHeightMm
      );

      if (headerImg) {
        pdf.addImage(
          headerImg.dataUrl,
          'PNG',
          printSettings.marginLeftMm,
          Math.max(2, effectiveTopMm - headerImg.heightMm - 1),
          contentWidthMm,
          headerImg.heightMm
        );
      }

      const footerY = pageHeightMm - Math.max(10, effectiveBottomMm - 2);
      const customFooter = printSettings.customFooterText.trim();
      if (printSettings.showPageNumbers && customFooter) {
        const halfW = contentWidthMm / 2 - 2;
        const pageNumStrip = renderHeaderFooterStrip(
          `صفحه ${pageIndex + 1} از ${totalPages}`,
          persianFontFamily,
          halfW,
          'left',
          true
        );
        const footerStrip = renderHeaderFooterStrip(
          customFooter,
          activeFont,
          halfW,
          'right',
          isRtl
        );
        if (pageNumStrip) {
          pdf.addImage(
            pageNumStrip.dataUrl,
            'PNG',
            printSettings.marginLeftMm,
            footerY,
            halfW,
            pageNumStrip.heightMm
          );
        }
        if (footerStrip) {
          pdf.addImage(
            footerStrip.dataUrl,
            'PNG',
            printSettings.marginLeftMm + halfW + 4,
            footerY,
            halfW,
            footerStrip.heightMm
          );
        }
      } else if (printSettings.showPageNumbers) {
        const pageNumStrip = renderHeaderFooterStrip(
          `صفحه ${pageIndex + 1} از ${totalPages}`,
          persianFontFamily,
          contentWidthMm,
          'center',
          true
        );
        if (pageNumStrip) {
          pdf.addImage(
            pageNumStrip.dataUrl,
            'PNG',
            printSettings.marginLeftMm,
            footerY,
            contentWidthMm,
            pageNumStrip.heightMm
          );
        }
      } else if (customFooter) {
        const footerStrip = renderHeaderFooterStrip(
          customFooter,
          activeFont,
          contentWidthMm,
          'center',
          isRtl
        );
        if (footerStrip) {
          pdf.addImage(
            footerStrip.dataUrl,
            'PNG',
            printSettings.marginLeftMm,
            footerY,
            contentWidthMm,
            footerStrip.heightMm
          );
        }
      }
    });

    if (onProgress) onProgress('در حال دانلود فایل PDF...');
    const pdfBlob = pdf.output('blob');
    downloadBlob(pdfBlob, cleanName);
  } finally {
    document.body.removeChild(host);
  }
}

/**
 * Trigger native browser Print to PDF
 */
export function printDocument(): void {
  window.print();
}

/**
 * Copy plain text or rich HTML to clipboard
 */
export async function copyContent(text: string, html?: string): Promise<boolean> {
  try {
    if (html && navigator.clipboard && window.ClipboardItem) {
      const textBlob = new Blob([text], { type: 'text/plain' });
      const htmlBlob = new Blob([html], { type: 'text/html' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': textBlob,
          'text/html': htmlBlob,
        }),
      ]);
      return true;
    } else {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (error) {
    console.warn('Clipboard write failed, using fallback:', error);
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      return true;
    } catch {
      return false;
    }
  }
}
