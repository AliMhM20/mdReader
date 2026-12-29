/**
 * Markdown parsing, KaTeX math typesetting, Callouts, heading extraction,
 * RTL detection, and plain-text utilities
 */
import { Marked, Renderer, type MarkedExtension, type Token, type Tokens } from 'marked';
import DOMPurify from 'dompurify';
import katex from 'katex';
import hljs from './hljsSetup.ts';

export interface HeadingItem {
  id: string;
  text: string;
  level: number;
}

export interface ReadingStats {
  words: number;
  characters: number;
  charactersWithoutSpaces: number;
  lines: number;
  readingTimeMinutes: number;
  headingsCount: number;
}

interface MathToken extends Tokens.Generic {
  type: 'mathBlock' | 'mathInline';
  raw: string;
  text: string;
  displayMode: boolean;
}

const CALLOUT_LABELS: Record<string, string> = {
  note: 'نکته',
  tip: 'پیشنهاد',
  important: 'مهم',
  warning: 'هشدار',
  caution: 'احتیاط',
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function isSafeHref(href: string | null | undefined): boolean {
  if (!href) return false;
  const trimmed = href.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#')) return true;
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return true;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return false;
  return true;
}

function renderKatexExpression(tex: string, displayMode: boolean): string {
  const rendered = katex.renderToString(tex, {
    displayMode,
    output: 'html',
    throwOnError: false,
    strict: false,
    trust: false,
  });

  if (displayMode) {
    return `<div class="katex-display-wrap" dir="ltr">${rendered}</div>\n`;
  }
  return `<span class="katex-inline-wrap" dir="ltr">${rendered}</span>`;
}

function findUnescapedMathStart(src: string): number | undefined {
  let idx = 0;
  while (idx < src.length) {
    const ch = src[idx];
    if (ch === '\\') {
      const next = src[idx + 1];
      if (next === '(' || next === '[') {
        return idx;
      }
      idx += 2;
      continue;
    }
    if (ch === '$') {
      return idx;
    }
    idx += 1;
  }
  return undefined;
}

function createMathMarkedExtension(): MarkedExtension {
  return {
    hooks: {
      emStrongMask(src: string) {
        return src
          .replace(/\$\$[\s\S]+?\$\$/g, (m) => 'a'.repeat(m.length))
          .replace(/\\\[[\s\S]+?\\\]/g, (m) => 'a'.repeat(m.length))
          .replace(/\\\([\s\S]+?\\\)/g, (m) => 'a'.repeat(m.length))
          .replace(/(^|[^\\])\$(?!\s)(?:\\.|[^$\\\n])+?(?<!\s)\$(?!\d)/g, (m, prefix: string) => {
            return prefix + 'a'.repeat(m.length - prefix.length);
          });
      },
    },
    extensions: [
      {
        name: 'mathBlock',
        level: 'block',
        start(src: string) {
          const match = src.match(/^[ ]{0,3}(?:\$\$|\\\[)/m);
          return match ? match.index : undefined;
        },
        tokenizer(src: string) {
          const multilineDollar = src.match(
            /^[ ]{0,3}\$\$[ \t]*\r?\n([\s\S]+?)\r?\n[ ]{0,3}\$\$[ \t]*(?:\r?\n|$)/
          );
          if (multilineDollar) {
            return {
              type: 'mathBlock',
              raw: multilineDollar[0],
              text: multilineDollar[1].trim(),
              displayMode: true,
            } satisfies MathToken;
          }

          const singlelineDollar = src.match(
            /^[ ]{0,3}\$\$([^\n]+?)\$\$[ \t]*(?:\r?\n|$)/
          );
          if (singlelineDollar && singlelineDollar[1].trim()) {
            return {
              type: 'mathBlock',
              raw: singlelineDollar[0],
              text: singlelineDollar[1].trim(),
              displayMode: true,
            } satisfies MathToken;
          }

          const bracketBlock = src.match(
            /^[ ]{0,3}\\\[([\s\S]+?)\\\][ \t]*(?:\r?\n|$)/
          );
          if (bracketBlock && bracketBlock[1].trim()) {
            return {
              type: 'mathBlock',
              raw: bracketBlock[0],
              text: bracketBlock[1].trim(),
              displayMode: true,
            } satisfies MathToken;
          }

          return undefined;
        },
        renderer(token: Tokens.Generic) {
          const mathToken = token as MathToken;
          return renderKatexExpression(mathToken.text, true);
        },
      },
      {
        name: 'mathInline',
        level: 'inline',
        start: findUnescapedMathStart,
        tokenizer(src: string) {
          // Display math inside tight list items or paragraphs (e.g. "1. item\n   $$...$$")
          const displayDollar = src.match(/^\$\$([\s\S]+?)\$\$/);
          if (displayDollar && displayDollar[1].trim()) {
            return {
              type: 'mathInline',
              raw: displayDollar[0],
              text: displayDollar[1].trim(),
              displayMode: true,
            } satisfies MathToken;
          }

          const displayBracket = src.match(/^\\\[([\s\S]+?)\\\]/);
          if (displayBracket && displayBracket[1].trim()) {
            return {
              type: 'mathInline',
              raw: displayBracket[0],
              text: displayBracket[1].trim(),
              displayMode: true,
            } satisfies MathToken;
          }

          const inlineParen = src.match(/^\\\(([\s\S]+?)\\\)/);
          if (inlineParen && inlineParen[1].trim()) {
            return {
              type: 'mathInline',
              raw: inlineParen[0],
              text: inlineParen[1].trim(),
              displayMode: false,
            } satisfies MathToken;
          }

          // Standard inline $...$ (guards against currency like "$100 and $200" or "$100-$200")
          const inlineDollar = src.match(
            /^\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)/
          );
          if (inlineDollar && inlineDollar[1].trim()) {
            return {
              type: 'mathInline',
              raw: inlineDollar[0],
              text: inlineDollar[1].trim(),
              displayMode: false,
            } satisfies MathToken;
          }

          return undefined;
        },
        renderer(token: Tokens.Generic) {
          const mathToken = token as MathToken;
          return renderKatexExpression(mathToken.text, mathToken.displayMode);
        },
      },
    ],
  };
}

function createBaseMarked(): Marked {
  const instance = new Marked({
    gfm: true,
    breaks: true,
  });
  instance.use(createMathMarkedExtension());
  return instance;
}

const baseMarked = createBaseMarked();

/**
 * Extract plain readable text from Marked inline tokens
 */
export function extractInlinePlainText(tokens?: Token[]): string {
  if (!tokens || tokens.length === 0) return '';

  return tokens
    .map((token) => {
      switch (token.type) {
        case 'mathInline':
        case 'mathBlock':
          return (token as MathToken).text || '';
        case 'text': {
          const textToken = token as Tokens.Text;
          if (textToken.tokens && textToken.tokens.length > 0) {
            return extractInlinePlainText(textToken.tokens);
          }
          return decodeBasicEntities(textToken.text || '');
        }
        case 'escape':
          return (token as Tokens.Escape).text || '';
        case 'codespan':
          return decodeBasicEntities((token as Tokens.Codespan).text || '');
        case 'br':
          return '\n';
        case 'image':
          return (token as Tokens.Image).text || '';
        case 'html':
          return ((token as Tokens.HTML).text || '').replace(/<[^>]+>/g, '');
        case 'link':
        case 'strong':
        case 'em':
        case 'del': {
          const containerToken = token as Tokens.Link | Tokens.Strong | Tokens.Em | Tokens.Del;
          return containerToken.tokens ? extractInlinePlainText(containerToken.tokens) : '';
        }
        default: {
          const anyToken = token as { tokens?: Token[]; text?: string };
          if (anyToken.tokens) return extractInlinePlainText(anyToken.tokens);
          return anyToken.text ? decodeBasicEntities(anyToken.text) : '';
        }
      }
    })
    .join('');
}

/**
 * Strip YAML frontmatter block (`---\n...\n---\n`) at the very start of a document.
 */
export function stripYamlFrontmatter(markdown: string): string {
  if (!markdown) return '';
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
}

/**
 * Strip fenced code blocks of arbitrary length (3+ backticks or tildes).
 */
function stripFencedCodeBlocks(text: string): string {
  const lines = text.split(/\r?\n/);
  const kept: string[] = [];
  let activeChar: string | null = null;
  let activeLen = 0;

  for (const line of lines) {
    const fenceMatch = line.match(/^[ ]{0,3}(`{3,}|~{3,})/);
    if (!activeChar) {
      if (fenceMatch) {
        activeChar = fenceMatch[1][0];
        activeLen = fenceMatch[1].length;
        continue;
      }
      kept.push(line);
    } else if (fenceMatch && fenceMatch[1][0] === activeChar && fenceMatch[1].length >= activeLen) {
      const rest = line.slice(fenceMatch[0].length).trim();
      if (!rest) {
        activeChar = null;
        activeLen = 0;
      }
    }
  }
  return kept.join('\n');
}

/**
 * Detect if text has strong RTL (Persian / Arabic / Hebrew) characteristics,
 * ignoring fenced/inline code blocks, LaTeX formulas, URLs, frontmatter, and HTML tags.
 */
export function isRTL(text: string): boolean {
  if (!text) return false;

  const stripped = stripFencedCodeBlocks(stripYamlFrontmatter(text))
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\\\[[\s\S]*?\\\]/g, ' ')
    .replace(/\\\([\s\S]*?\\\)/g, ' ')
    .replace(/(^|[^\\])\$(?!\s)(?:\\.|[^$\\\n])+?(?<!\s)\$(?!\d)/g, '$1 ')
    .replace(/`[^`]+`/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/<[^>]+>/g, ' ');

  const rtlRegex = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
  const rtlChars = (stripped.match(rtlRegex) || []).length;
  const ltrChars = (stripped.match(/[A-Za-z]/g) || []).length;

  return rtlChars > ltrChars;
}

/**
 * Slugify heading text for anchor IDs (preserves Persian ZWNJ \u200c)
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\u0590-\u05FF\u0600-\u06FF\u200c\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Create a deterministic, collision-free heading ID generator
 */
export function createHeadingSlugger(): (text: string, fallbackIndex: number) => string {
  const used = new Set<string>();
  return (text: string, fallbackIndex: number) => {
    const base = slugify(text) || `heading-${fallbackIndex}`;
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    used.add(candidate);
    return candidate;
  };
}

function collectHeadingTokens(tokens: Token[], out: Tokens.Heading[]): void {
  for (const token of tokens) {
    if (token.type === 'heading') {
      out.push(token as Tokens.Heading);
    } else if (token.type === 'blockquote') {
      const bq = token as Tokens.Blockquote;
      if (bq.tokens) collectHeadingTokens(bq.tokens, out);
    } else if (token.type === 'list') {
      const list = token as Tokens.List;
      for (const item of list.items) {
        if (item.tokens) collectHeadingTokens(item.tokens, out);
      }
    }
  }
}

/**
 * Extract Table of Contents from markdown string using Marked's lexer
 */
export function extractHeadings(markdown: string): HeadingItem[] {
  if (!markdown) return [];

  const tokens = baseMarked.lexer(stripYamlFrontmatter(markdown));
  const headingTokens: Tokens.Heading[] = [];
  collectHeadingTokens(tokens, headingTokens);

  const nextSlug = createHeadingSlugger();
  return headingTokens.map((token, idx) => {
    const text = extractInlinePlainText(token.tokens).replace(/\s+/g, ' ').trim();
    const id = nextSlug(text, idx + 1);
    return {
      id,
      text: text || `عنوان ${idx + 1}`,
      level: token.depth,
    };
  });
}

/**
 * Calculate reading statistics for text
 */
export function calculateStats(text: string, headingsCount: number = 0): ReadingStats {
  if (!text.trim()) {
    return {
      words: 0,
      characters: 0,
      charactersWithoutSpaces: 0,
      lines: 0,
      readingTimeMinutes: 0,
      headingsCount: 0,
    };
  }

  const plainText = markdownToPlainText(text);
  const wordsArray = plainText
    .trim()
    .split(/\s+/)
    .filter((w) => w && !/^-{3,}$/.test(w));
  const words = wordsArray.length;
  const characters = text.length;
  const charactersWithoutSpaces = text.replace(/\s/g, '').length;
  const lines = text.split(/\r?\n/).length;
  const readingTimeMinutes = words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0;

  return {
    words,
    characters,
    charactersWithoutSpaces,
    lines,
    readingTimeMinutes,
    headingsCount,
  };
}

function tokensToPlainText(tokens: Token[], listIndent: number = 0): string {
  const parts: string[] = [];

  for (const token of tokens) {
    switch (token.type) {
      case 'space':
        break;
      case 'mathBlock': {
        const math = token as MathToken;
        if (math.text) parts.push(math.text);
        break;
      }
      case 'heading': {
        const heading = token as Tokens.Heading;
        const text = extractInlinePlainText(heading.tokens).trim();
        if (text) parts.push(text);
        break;
      }
      case 'paragraph': {
        const para = token as Tokens.Paragraph;
        const text = extractInlinePlainText(para.tokens).trim();
        if (text) parts.push(text);
        break;
      }
      case 'text': {
        const textToken = token as Tokens.Text;
        const text = textToken.tokens
          ? extractInlinePlainText(textToken.tokens).trim()
          : decodeBasicEntities(textToken.text || '').trim();
        if (text) parts.push(text);
        break;
      }
      case 'code': {
        const code = token as Tokens.Code;
        if (code.text) parts.push(code.text);
        break;
      }
      case 'blockquote': {
        const bq = token as Tokens.Blockquote;
        if (bq.tokens) {
          const inner = tokensToPlainText(bq.tokens, listIndent)
            .replace(/^\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*/i, '')
            .trim();
          if (inner) parts.push(inner);
        }
        break;
      }
      case 'list': {
        const list = token as Tokens.List;
        const indentPrefix = '  '.repeat(listIndent);
        const itemLines: string[] = [];

        list.items.forEach((item, index) => {
          const bullet = list.ordered
            ? `${(typeof list.start === 'number' ? list.start : 1) + index}. `
            : item.task
            ? item.checked
              ? '[x] '
              : '[ ] '
            : '• ';

          const inlinePieces: string[] = [];
          const nestedPieces: string[] = [];

          for (const child of item.tokens) {
            if (child.type === 'list') {
              nestedPieces.push(tokensToPlainText([child], listIndent + 1));
            } else if (child.type === 'mathBlock') {
              const txt = (child as MathToken).text?.trim();
              if (txt) nestedPieces.push(`${indentPrefix}  ${txt}`);
            } else if (child.type === 'text') {
              const t = child as Tokens.Text;
              const txt = t.tokens
                ? extractInlinePlainText(t.tokens)
                : decodeBasicEntities(t.text || '');
              if (txt.trim()) inlinePieces.push(txt.trim());
            } else if (child.type === 'paragraph') {
              const p = child as Tokens.Paragraph;
              const txt = extractInlinePlainText(p.tokens);
              if (txt.trim()) inlinePieces.push(txt.trim());
            } else {
              const txt = tokensToPlainText([child], listIndent + 1).trim();
              if (txt) inlinePieces.push(txt);
            }
          }

          itemLines.push(`${indentPrefix}${bullet}${inlinePieces.join(' ')}`);
          if (nestedPieces.length > 0) {
            itemLines.push(nestedPieces.join('\n'));
          }
        });

        if (itemLines.length > 0) parts.push(itemLines.join('\n'));
        break;
      }
      case 'table': {
        const table = token as Tokens.Table;
        const rows: string[] = [];
        const headerLine = table.header
          .map((cell) => extractInlinePlainText(cell.tokens).trim())
          .join(' | ');
        if (headerLine.trim()) rows.push(headerLine);

        for (const row of table.rows) {
          const rowLine = row
            .map((cell) => extractInlinePlainText(cell.tokens).trim())
            .join(' | ');
          if (rowLine.trim()) rows.push(rowLine);
        }

        if (rows.length > 0) parts.push(rows.join('\n'));
        break;
      }
      case 'hr':
        parts.push('----------------------------------------');
        break;
      case 'html': {
        const htmlText = ((token as Tokens.HTML).text || '').replace(/<[^>]+>/g, '').trim();
        if (htmlText) parts.push(decodeBasicEntities(htmlText));
        break;
      }
      default: {
        const anyToken = token as { tokens?: Token[]; text?: string };
        if (anyToken.tokens) {
          const inner = tokensToPlainText(anyToken.tokens, listIndent).trim();
          if (inner) parts.push(inner);
        } else if (anyToken.text) {
          const txt = decodeBasicEntities(anyToken.text).trim();
          if (txt) parts.push(txt);
        }
      }
    }
  }

  return parts.join('\n\n');
}

/**
 * Convert Markdown to clean plain text using Marked's token tree
 */
export function markdownToPlainText(markdown: string): string {
  if (!markdown) return '';
  const tokens = baseMarked.lexer(stripYamlFrontmatter(markdown));
  return tokensToPlainText(tokens).replace(/\n{3,}/g, '\n\n').trim();
}

export interface SanitizerLike {
  sanitize: (dirty: string, config?: Record<string, unknown>) => string;
  isSupported?: boolean;
}

/**
 * Render Markdown to sanitized HTML with KaTeX math, Callouts, syntax highlighting,
 * safe links, and unique heading IDs. Never parses untrusted HTML into an un-sanitized DOM node.
 */
export function renderMarkdown(markdown: string, customSanitizer?: SanitizerLike): string {
  if (!markdown) return '';

  try {
    const nextSlug = createHeadingSlugger();
    let headingIndex = 0;

    const renderer = new Renderer();

    renderer.heading = function ({ tokens, depth }: Tokens.Heading) {
      const plainText = extractInlinePlainText(tokens).replace(/\s+/g, ' ').trim();
      const id = nextSlug(plainText, ++headingIndex);
      const innerHtml = this.parser.parseInline(tokens);
      return `<h${depth} id="${escapeHtml(id)}">${innerHtml}</h${depth}>\n`;
    };

    renderer.code = function ({ text, lang }: Tokens.Code) {
      const rawLang = (lang || '').trim().split(/\s+/)[0].toLowerCase();

      if (rawLang === 'math' || rawLang === 'katex') {
        return renderKatexExpression(text.trim(), true);
      }

      let highlighted = '';
      let langClass = '';

      if (rawLang && hljs.getLanguage(rawLang)) {
        try {
          highlighted = hljs.highlight(text, { language: rawLang }).value;
          langClass = ` language-${escapeHtml(rawLang)}`;
        } catch {
          highlighted = escapeHtml(text);
        }
      } else {
        try {
          highlighted = hljs.highlightAuto(text).value;
        } catch {
          highlighted = escapeHtml(text);
        }
      }

      return `<pre dir="ltr"><code class="hljs${langClass}">${highlighted}</code></pre>\n`;
    };

    renderer.codespan = function ({ text }: Tokens.Codespan) {
      return `<code dir="ltr">${escapeHtml(text)}</code>`;
    };

    renderer.blockquote = function ({ tokens }: Tokens.Blockquote) {
      const firstToken = tokens[0];
      if (firstToken && firstToken.type === 'paragraph') {
        const firstPara = firstToken as Tokens.Paragraph;
        const rawMatch = firstPara.raw.match(
          /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]+([^\r\n]*))?(?:\r?\n([\s\S]*))?$/i
        );
        if (rawMatch) {
          const calloutType = rawMatch[1].toLowerCase();
          const title = rawMatch[2]?.trim() || CALLOUT_LABELS[calloutType] || rawMatch[1];

          // Strip the entire first callout header line `[!TYPE] optional title` cleanly across all inline tokens
          const remainingTokens: Token[] = [...tokens];
          const newlineIdx = firstPara.raw.search(/\r?\n/);
          const bodyLineRaw =
            newlineIdx >= 0 ? firstPara.raw.slice(newlineIdx).replace(/^\r?\n/, '') : '';

          if (bodyLineRaw.trim()) {
            const bodyParaTokens = baseMarked.lexer(bodyLineRaw);
            remainingTokens.splice(0, 1, ...bodyParaTokens);
          } else {
            remainingTokens.shift();
          }

          const bodyHtml = this.parser.parse(remainingTokens);
          return `<blockquote class="markdown-callout callout-${calloutType}"><div class="callout-title">${escapeHtml(
            title
          )}</div>${bodyHtml}</blockquote>\n`;
        }
      }

      const body = this.parser.parse(tokens);
      return `<blockquote>\n${body}</blockquote>\n`;
    };

    renderer.link = function ({ href, title, tokens }: Tokens.Link) {
      const innerHtml = this.parser.parseInline(tokens);
      if (!isSafeHref(href)) {
        return innerHtml;
      }

      const safeHref = escapeHtml(href);
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
      const isHttpExternal = /^https?:/i.test(href.trim());
      const targetAttrs = isHttpExternal ? ' target="_blank" rel="noopener noreferrer"' : '';

      return `<a href="${safeHref}"${titleAttr}${targetAttrs}>${innerHtml}</a>`;
    };

    const instance = new Marked({
      gfm: true,
      breaks: true,
      renderer,
    });
    instance.use(createMathMarkedExtension());

    const rawHtml = instance.parse(stripYamlFrontmatter(markdown)) as string;
    const sanitizer = customSanitizer || (DOMPurify as unknown as SanitizerLike);

    if (sanitizer && typeof sanitizer.sanitize === 'function' && sanitizer.isSupported !== false) {
      const purifyWithHook = sanitizer as SanitizerLike & {
        addHook?: (entry: string, cb: (node: Element, data: { attrName: string; attrValue: string; keepAttr: boolean }) => void) => void;
        removeHook?: (entry: string) => void;
      };
      const hookFn = (
        node: Element,
        data: { attrName: string; attrValue: string; keepAttr: boolean }
      ) => {
        if (data.attrName !== 'style') return;
        const inKatex = Boolean(
          node.classList?.contains('katex') || node.closest?.('.katex, .katex-inline-wrap, .katex-display-wrap')
        );
        if (!inKatex) {
          // Strip dangerous layout/redressing CSS properties from untrusted raw HTML while keeping KaTeX styles intact
          const sanitizedStyle = data.attrValue
            .split(';')
            .map((decl) => decl.trim())
            .filter((decl) => {
              if (!decl) return false;
              const prop = decl.split(':')[0]?.trim().toLowerCase() || '';
              return !['position', 'z-index', 'inset', 'top', 'right', 'bottom', 'left', 'transform', 'clip-path', 'pointer-events'].includes(prop);
            })
            .join('; ');
          if (!sanitizedStyle) {
            data.keepAttr = false;
          } else {
            data.attrValue = sanitizedStyle;
          }
        }
      };

      if (typeof purifyWithHook.addHook === 'function') {
        purifyWithHook.addHook('uponSanitizeAttribute', hookFn);
      }
      try {
        return sanitizer.sanitize(rawHtml, {
          ADD_ATTR: ['target', 'rel', 'id', 'class', 'dir', 'style', 'aria-hidden'],
          FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
          FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur'],
          ALLOW_UNKNOWN_PROTOCOLS: false,
        });
      } finally {
        if (typeof purifyWithHook.removeHook === 'function') {
          purifyWithHook.removeHook('uponSanitizeAttribute');
        }
      }
    }

    return rawHtml;
  } catch (error) {
    console.error('Error rendering markdown:', error);
    return `<div class="p-4 bg-red-950/40 text-red-300 rounded border border-red-800">خطا در پردازش مارک‌داون</div>`;
  }
}
