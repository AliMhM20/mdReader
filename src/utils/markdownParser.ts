/**
 * Markdown parsing, heading extraction, RTL detection, and plain-text utilities
 */
import { Marked, Renderer, type Token, type Tokens } from 'marked';
import DOMPurify from 'dompurify';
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

const baseMarked = new Marked({
  gfm: true,
  breaks: true,
});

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
  // Disallow dangerous protocols like javascript:, vbscript:, data:
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return false;
  return true;
}

/**
 * Extract plain readable text from Marked inline tokens
 */
export function extractInlinePlainText(tokens?: Token[]): string {
  if (!tokens || tokens.length === 0) return '';

  return tokens
    .map((token) => {
      switch (token.type) {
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
 * Detect if text has strong RTL (Persian / Arabic / Hebrew) characteristics,
 * ignoring fenced/inline code blocks, URLs, frontmatter, and HTML tags.
 */
export function isRTL(text: string): boolean {
  if (!text) return false;

  const stripped = text
    .replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/`[^`]+`/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/<[^>]+>/g, ' ');

  const rtlRegex = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
  const rtlChars = (stripped.match(rtlRegex) || []).length;
  const ltrChars = (stripped.match(/[A-Za-z]/g) || []).length;

  return rtlChars > ltrChars;
}

/**
 * Slugify heading text for anchor IDs
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\u0590-\u05FF\u0600-\u06FF\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Create a deterministic, deduplicating heading ID generator
 */
export function createHeadingSlugger(): (text: string, fallbackIndex: number) => string {
  const counts = new Map<string, number>();
  return (text: string, fallbackIndex: number) => {
    const base = slugify(text) || `heading-${fallbackIndex}`;
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    return seen === 0 ? base : `${base}-${seen + 1}`;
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

  const tokens = baseMarked.lexer(markdown);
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
  const wordsArray = plainText.trim().split(/\s+/).filter(Boolean);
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
          const inner = tokensToPlainText(bq.tokens, listIndent).trim();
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
            } else if (child.type === 'text') {
              const t = child as Tokens.Text;
              const txt = t.tokens ? extractInlinePlainText(t.tokens) : decodeBasicEntities(t.text || '');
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
  const tokens = baseMarked.lexer(markdown);
  return tokensToPlainText(tokens).replace(/\n{3,}/g, '\n\n').trim();
}

export interface SanitizerLike {
  sanitize: (
    dirty: string,
    config?: Record<string, unknown>
  ) => string;
  isSupported?: boolean;
}

/**
 * Render Markdown to sanitized HTML with syntax highlighting, safe links, and unique heading IDs.
 * Never parses untrusted HTML into an un-sanitized DOM node.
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

    renderer.link = function ({ href, title, tokens }: Tokens.Link) {
      const innerHtml = this.parser.parseInline(tokens);
      if (!isSafeHref(href)) {
        return innerHtml;
      }

      const safeHref = escapeHtml(href);
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
      const isExternal = /^(https?:|mailto:|tel:)/i.test(href.trim());
      const targetAttrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';

      return `<a href="${safeHref}"${titleAttr}${targetAttrs}>${innerHtml}</a>`;
    };

    const instance = new Marked({
      gfm: true,
      breaks: true,
      renderer,
    });

    const rawHtml = instance.parse(markdown) as string;
    const sanitizer = customSanitizer || (DOMPurify as unknown as SanitizerLike);

    if (sanitizer && typeof sanitizer.sanitize === 'function' && sanitizer.isSupported !== false) {
      return sanitizer.sanitize(rawHtml, {
        ADD_ATTR: ['target', 'rel', 'id', 'class', 'dir'],
        FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
        FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur'],
        ALLOW_UNKNOWN_PROTOCOLS: false,
      });
    }

    return rawHtml;
  } catch (error) {
    console.error('Error rendering markdown:', error);
    return `<div class="p-4 bg-red-950/40 text-red-300 rounded border border-red-800">خطا در پردازش مارک‌داون</div>`;
  }
}
