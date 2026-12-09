import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRINT_SETTINGS,
  MARGIN_PRESETS,
  buildDynamicPrintCss,
} from './printSettings.ts';

test('buildDynamicPrintCss generates exact @page size, margins, and suppresses browser headers', () => {
  const css = buildDynamicPrintCss(
    {
      ...DEFAULT_PRINT_SETTINGS,
      paperSize: 'Letter',
      orientation: 'landscape',
      marginTopMm: 22,
      marginRightMm: 14,
      marginBottomMm: 20,
      marginLeftMm: 14,
      showPageNumbers: false,
      showDocumentHeader: false,
      customFooterText: '',
    },
    'MLP_Backpropagation_Steps.md'
  );

  assert.ok(css.includes('size: Letter landscape;'));
  assert.ok(css.includes('margin: 22mm 14mm 20mm 14mm;'));
  assert.ok(css.includes('@top-center { content: "";'));
  assert.ok(css.includes('@bottom-center { content: "";'));
  assert.ok(!css.includes('counter(page)'));
});

test('buildDynamicPrintCss renders page numbers, document header, custom footer, H1 breaks, and ink saver', () => {
  const css = buildDynamicPrintCss(
    {
      ...DEFAULT_PRINT_SETTINGS,
      marginTopMm: MARGIN_PRESETS.wide.top,
      showPageNumbers: true,
      showDocumentHeader: true,
      customFooterText: 'جزوه هوش محاسباتی',
      fontSizePt: 10.5,
      lineHeight: 1.9,
      pageBreakBeforeH1: true,
      avoidBreakInsideBlocks: true,
      inkSaverMode: true,
    },
    'MLP_Backpropagation_Steps.md'
  );

  assert.ok(css.includes('@top-center { content: "MLP_Backpropagation_Steps";'));
  assert.ok(css.includes('@bottom-left { content: "صفحه " counter(page) " از " counter(pages);'));
  assert.ok(css.includes('@bottom-right { content: "جزوه هوش محاسباتی";'));
  assert.ok(css.includes('font-size: 10.5pt !important;'));
  assert.ok(css.includes('line-height: 1.9 !important;'));
  assert.ok(css.includes('page-break-before: always !important;'));
  assert.ok(css.includes('color: #000000 !important;'));
});
