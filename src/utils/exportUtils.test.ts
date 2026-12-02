import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeExportFilename, buildExportHtmlDocument } from './exportUtils.ts';

test('sanitizeExportFilename preserves Persian names and replaces invalid OS characters', () => {
  assert.equal(sanitizeExportFilename('راهنمای فرمت‌های مارک‌داون.md', '.pdf'), 'راهنمای فرمت‌های مارک‌داون.pdf');
  assert.equal(sanitizeExportFilename('doc:test*file?.md', '.txt'), 'doc_test_file_.txt');
  assert.equal(sanitizeExportFilename('   ', '.html'), 'document.html');
});

test('buildExportHtmlDocument escapes title against HTML injection and includes hljs + tanha@latest', () => {
  const html = buildExportHtmlDocument(
    '<p>Hello</p>',
    'test</title><script>alert(1)</script>',
    'light',
    true
  );

  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('<title>test&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;</title>'));
  assert.ok(html.includes('tanha-font@latest/dist/font-face.css'));
  assert.ok(html.includes('.hljs-keyword'));
  assert.ok(html.includes('direction: ltr;'));
});
