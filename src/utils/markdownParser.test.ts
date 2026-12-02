import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import createDOMPurify from 'dompurify';
import {
  isRTL,
  slugify,
  extractHeadings,
  calculateStats,
  markdownToPlainText,
  renderMarkdown,
} from './markdownParser.ts';

const domWindow = new JSDOM('').window;
const sanitizer = createDOMPurify(domWindow as unknown as Parameters<typeof createDOMPurify>[0]);

test('isRTL detects Persian, Arabic, and Hebrew while ignoring code blocks and URLs', () => {
  assert.equal(isRTL('سلام دنیا! این یک متن آزمایشی است.'), true);
  assert.equal(isRTL('Hello world! This is English.'), false);
  assert.equal(isRTL('שלום עולם'), true);
  assert.equal(isRTL(''), false);

  const persianWithBigCodeBlock = `# سلام دنیا\n\nاین یک متن فارسی است.\n\n\`\`\`javascript\n${'function calculateSomething(value) { return value * 2; }\n'.repeat(
    5
  )}\`\`\`\n`;
  assert.equal(isRTL(persianWithBigCodeBlock), true);
});

test('slugify generates clean URL anchors including Persian characters without trailing dashes', () => {
  assert.equal(slugify('Hello World'), 'hello-world');
  assert.equal(slugify('بخش اول: معرفی'), 'بخش-اول-معرفی');
  assert.equal(slugify('  Testing $#@ symbols!  '), 'testing-symbols');
  assert.equal(slugify('Title - '), 'title');
});

test('extractHeadings handles tilde/nested fences, Setext, closing hashes, links, and duplicates', () => {
  const md = `
# Main Title ###
Intro paragraph.

## Sub Section
Some info here.

~~~markdown
# Not a heading inside tilde fence
~~~

\`\`\`\`markdown
\`\`\`js
# Not a heading inside 4-backtick fence
\`\`\`
# Still inside 4-backtick fence
\`\`\`\`

# Main Title
Duplicate heading!

Setext Title
===

# Read [the docs](https://example.com) and \`code_1\` & <em>hi</em>
# 🚀✨
`;

  const headings = extractHeadings(md);
  assert.deepEqual(
    headings.map((h) => ({ id: h.id, text: h.text, level: h.level })),
    [
      { id: 'main-title', text: 'Main Title', level: 1 },
      { id: 'sub-section', text: 'Sub Section', level: 2 },
      { id: 'main-title-2', text: 'Main Title', level: 1 },
      { id: 'setext-title', text: 'Setext Title', level: 1 },
      {
        id: 'read-the-docs-and-code_1-hi',
        text: 'Read the docs and code_1 & hi',
        level: 1,
      },
      { id: 'heading-6', text: '🚀✨', level: 1 },
    ]
  );

  // Verify extractHeadings IDs match renderMarkdown IDs 1-to-1
  const html = renderMarkdown(md, sanitizer);
  const doc = new JSDOM(html).window.document;
  const domHeadingIds = Array.from(doc.querySelectorAll('h1, h2, h3, h4, h5, h6')).map(
    (el) => el.id
  );
  assert.deepEqual(
    domHeadingIds,
    headings.map((h) => h.id)
  );
});

test('calculateStats counts words, characters, and reading time correctly', () => {
  const empty = calculateStats('');
  assert.equal(empty.words, 0);
  assert.equal(empty.lines, 0);

  const sample = calculateStats('یک دو سه چهار پنج\nشش هفت هشت نه ده');
  assert.equal(sample.words, 10);
  assert.equal(sample.lines, 2);
  assert.equal(sample.readingTimeMinutes, 1);
});

test('markdownToPlainText cleanly strips Markdown without corrupting code, snake_case, or parens URLs', () => {
  const md = `# Title
This is **bold** and *italic* and \`inline_code\`.
Variable snake_case_identifier and math 2 * 3 * 4 = 24.
[Wikipedia](https://en.wikipedia.org/wiki/Foo_(bar))
> A great quote
>> Nested quote

* Item 1
* Item 2
- [x] Done task

| Col1 | Col2 |
| :--- | :--- |
| Val1 | Val2 |

\`\`\`python
# Python comment preserved
def add_numbers(a, b):
    return a + b
\`\`\`
`;

  const plain = markdownToPlainText(md);
  assert.ok(!plain.includes('# Title'));
  assert.ok(plain.includes('Title'));
  assert.ok(!plain.includes('**bold**'));
  assert.ok(plain.includes('bold'));
  assert.ok(plain.includes('snake_case_identifier'));
  assert.ok(plain.includes('2 * 3 * 4 = 24'));
  assert.ok(plain.includes('Wikipedia'));
  assert.ok(!plain.includes('Wikipedia)'));
  assert.ok(!plain.includes('>> Nested quote'));
  assert.ok(plain.includes('Nested quote'));
  assert.ok(plain.includes('# Python comment preserved'));
  assert.ok(plain.includes('Col1 | Col2'));
  assert.ok(!plain.includes(':---'));
});

test('renderMarkdown sanitizes XSS, secures external links, and sets dir="ltr" on code', () => {
  const malicious = `
# Safe Title

<img src="https://evil.example/a.png" onerror="window.__xss = true">

<script>alert(1)</script>

[Bad](javascript:alert(1))
[External](https://example.com)
[Anchor](#safe-title)

\`\`\`c++
int main() { return 0; }
\`\`\`
`;

  const html = renderMarkdown(malicious, sanitizer);
  const doc = new JSDOM(html).window.document;

  assert.equal(doc.querySelector('script'), null);
  const img = doc.querySelector('img');
  assert.ok(img);
  assert.equal(img.getAttribute('onerror'), null);

  const links = Array.from(doc.querySelectorAll('a'));
  assert.equal(links.some((a) => (a.getAttribute('href') || '').startsWith('javascript:')), false);

  const ext = links.find((a) => a.textContent === 'External');
  assert.equal(ext?.getAttribute('target'), '_blank');
  assert.equal(ext?.getAttribute('rel'), 'noopener noreferrer');

  const anchor = links.find((a) => a.textContent === 'Anchor');
  assert.equal(anchor?.getAttribute('target'), null);

  const pre = doc.querySelector('pre');
  assert.equal(pre?.getAttribute('dir'), 'ltr');
  const code = pre?.querySelector('code');
  assert.ok(code?.className.includes('language-c++'));
});
