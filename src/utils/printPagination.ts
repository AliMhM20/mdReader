import { PrintSettings } from './printSettings';

const MM_TO_PX = 96 / 25.4;

export interface PaperDimensionsPx {
  pageWidthPx: number;
  pageHeightPx: number;
  effectiveTopPx: number;
  effectiveBottomPx: number;
  marginRightPx: number;
  marginLeftPx: number;
  contentWidthPx: number;
  contentHeightPx: number;
}

export function getPaperDimensionsPx(settings: PrintSettings): PaperDimensionsPx {
  const base =
    settings.paperSize === 'A5'
      ? { w: 148, h: 210 }
      : settings.paperSize === 'Letter'
      ? { w: 215.9, h: 279.4 }
      : { w: 210, h: 297 };

  const widthMm = settings.orientation === 'landscape' ? base.h : base.w;
  const heightMm = settings.orientation === 'landscape' ? base.w : base.h;

  const effectiveTopMm = settings.showDocumentHeader
    ? Math.max(settings.marginTopMm, 14)
    : settings.marginTopMm;
  const effectiveBottomMm =
    settings.showPageNumbers || settings.customFooterText.trim()
      ? Math.max(settings.marginBottomMm, 14)
      : settings.marginBottomMm;

  const pageWidthPx = Math.round(widthMm * MM_TO_PX);
  const pageHeightPx = Math.round(heightMm * MM_TO_PX);
  const effectiveTopPx = Math.round(effectiveTopMm * MM_TO_PX);
  const effectiveBottomPx = Math.round(effectiveBottomMm * MM_TO_PX);
  const marginRightPx = Math.round(settings.marginRightMm * MM_TO_PX);
  const marginLeftPx = Math.round(settings.marginLeftMm * MM_TO_PX);

  return {
    pageWidthPx,
    pageHeightPx,
    effectiveTopPx,
    effectiveBottomPx,
    marginRightPx,
    marginLeftPx,
    contentWidthPx: Math.max(120, pageWidthPx - marginLeftPx - marginRightPx),
    contentHeightPx: Math.max(120, pageHeightPx - effectiveTopPx - effectiveBottomPx),
  };
}

interface MeasuredUnit {
  html: string;
  height: number;
  isH1: boolean;
  isHeading: boolean;
}

function measureUnit(el: HTMLElement, measureHost: HTMLElement): number {
  measureHost.innerHTML = '';
  measureHost.appendChild(el.cloneNode(true));
  const child = measureHost.firstElementChild as HTMLElement | null;
  if (!child) return 0;
  const style = window.getComputedStyle(child);
  const mt = parseFloat(style.marginTop) || 0;
  const mb = parseFloat(style.marginBottom) || 0;
  return child.getBoundingClientRect().height + mt + mb;
}

function splitListIntoUnits(
  listEl: HTMLOListElement | HTMLUListElement,
  measureHost: HTMLElement
): MeasuredUnit[] {
  const isOrdered = listEl.tagName.toLowerCase() === 'ol';
  const startAttr = isOrdered ? Number(listEl.getAttribute('start') || '1') : 1;
  const items = Array.from(listEl.children).filter(
    (c): c is HTMLLIElement => c.tagName.toLowerCase() === 'li'
  );
  if (items.length <= 1) {
    return [
      {
        html: listEl.outerHTML,
        height: measureUnit(listEl, measureHost),
        isH1: false,
        isHeading: false,
      },
    ];
  }

  return items.map((li, idx) => {
    const wrapper = document.createElement(isOrdered ? 'ol' : 'ul');
    if (listEl.className) wrapper.className = listEl.className;
    if (isOrdered) {
      wrapper.setAttribute('start', String(startAttr + idx));
    }
    wrapper.style.marginTop = idx === 0 ? '' : '0.15em';
    wrapper.style.marginBottom = idx === items.length - 1 ? '' : '0.15em';
    wrapper.appendChild(li.cloneNode(true));
    return {
      html: wrapper.outerHTML,
      height: measureUnit(wrapper, measureHost),
      isH1: false,
      isHeading: false,
    };
  });
}

function splitTableIntoUnits(
  tableEl: HTMLTableElement,
  measureHost: HTMLElement
): MeasuredUnit[] {
  const thead = tableEl.querySelector('thead');
  const tbody = tableEl.querySelector('tbody');
  const rows = tbody
    ? Array.from(tbody.querySelectorAll('tr'))
    : Array.from(tableEl.querySelectorAll('tr')).slice(thead ? 0 : 1);

  if (rows.length <= 1) {
    return [
      {
        html: tableEl.outerHTML,
        height: measureUnit(tableEl, measureHost),
        isH1: false,
        isHeading: false,
      },
    ];
  }

  return rows.map((row, idx) => {
    const subTable = document.createElement('table');
    if (tableEl.className) subTable.className = tableEl.className;
    subTable.style.marginTop = idx === 0 ? '' : '0';
    subTable.style.marginBottom = idx === rows.length - 1 ? '' : '0';
    if (thead && idx === 0) {
      subTable.appendChild(thead.cloneNode(true));
    }
    const subBody = document.createElement('tbody');
    subBody.appendChild(row.cloneNode(true));
    subTable.appendChild(subBody);
    return {
      html: subTable.outerHTML,
      height: measureUnit(subTable, measureHost),
      isH1: false,
      isHeading: false,
    };
  });
}

/**
 * Paginate rendered HTML into true physical paper-sized pages matching `PrintSettings`.
 */
export function paginateHtmlForPreview(
  htmlContent: string,
  settings: PrintSettings,
  fontFamily: string,
  isRtl: boolean
): string[] {
  if (!htmlContent.trim() || typeof document === 'undefined') {
    return [htmlContent];
  }

  const dims = getPaperDimensionsPx(settings);

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.width = `${dims.contentWidthPx}px`;
  host.style.visibility = 'hidden';
  host.style.pointerEvents = 'none';

  const measureRoot = document.createElement('div');
  measureRoot.className = `markdown-body print-paper-body ${isRtl ? 'text-right' : 'text-left'}`;
  measureRoot.setAttribute('dir', isRtl ? 'rtl' : 'ltr');
  measureRoot.style.width = `${dims.contentWidthPx}px`;
  measureRoot.style.fontFamily = fontFamily;
  measureRoot.style.fontSize = `${settings.fontSizePt}pt`;
  measureRoot.style.lineHeight = String(settings.lineHeight);
  measureRoot.innerHTML = htmlContent;

  const singleMeasureHost = document.createElement('div');
  singleMeasureHost.className = measureRoot.className;
  singleMeasureHost.setAttribute('dir', isRtl ? 'rtl' : 'ltr');
  singleMeasureHost.style.width = `${dims.contentWidthPx}px`;
  singleMeasureHost.style.fontFamily = fontFamily;
  singleMeasureHost.style.fontSize = `${settings.fontSizePt}pt`;
  singleMeasureHost.style.lineHeight = String(settings.lineHeight);

  host.appendChild(measureRoot);
  host.appendChild(singleMeasureHost);
  document.body.appendChild(host);

  try {
    const units: MeasuredUnit[] = [];
    const children = Array.from(measureRoot.children).filter(
      (n): n is HTMLElement => n instanceof HTMLElement
    );

    for (const child of children) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'ul' || tag === 'ol') {
        units.push(...splitListIntoUnits(child as HTMLOListElement | HTMLUListElement, singleMeasureHost));
      } else if (tag === 'table') {
        const totalH = measureUnit(child, singleMeasureHost);
        if (settings.avoidBreakInsideBlocks && totalH <= dims.contentHeightPx * 0.92) {
          units.push({ html: child.outerHTML, height: totalH, isH1: false, isHeading: false });
        } else {
          units.push(...splitTableIntoUnits(child as HTMLTableElement, singleMeasureHost));
        }
      } else {
        units.push({
          html: child.outerHTML,
          height: measureUnit(child, singleMeasureHost),
          isH1: tag === 'h1',
          isHeading: /^h[1-4]$/.test(tag),
        });
      }
    }

    if (units.length === 0) {
      return [htmlContent];
    }

    const pages: string[] = [];
    let currentChunks: string[] = [];
    let currentHeight = 0;

    for (let i = 0; i < units.length; i += 1) {
      const unit = units[i];
      const nextUnit = units[i + 1];

      // Force new page before H1 (except the very first block)
      if (settings.pageBreakBeforeH1 && unit.isH1 && currentChunks.length > 0) {
        pages.push(currentChunks.join('\n'));
        currentChunks = [];
        currentHeight = 0;
      }

      // Avoid orphaned heading at the bottom of a page
      const neededWithNext =
        unit.isHeading && nextUnit ? unit.height + Math.min(nextUnit.height, 90) : unit.height;

      if (currentChunks.length > 0 && currentHeight + neededWithNext > dims.contentHeightPx) {
        pages.push(currentChunks.join('\n'));
        currentChunks = [];
        currentHeight = 0;
      }

      currentChunks.push(unit.html);
      currentHeight += unit.height;
    }

    if (currentChunks.length > 0) {
      pages.push(currentChunks.join('\n'));
    }

    return pages.length > 0 ? pages : [htmlContent];
  } finally {
    document.body.removeChild(host);
  }
}
