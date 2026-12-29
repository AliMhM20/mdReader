import React, { useState, useRef, useEffect } from 'react';
import {
  Heading1,
  Heading2,
  Bold,
  Italic,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Code,
  Table,
  Link2,
  Search,
  ChevronUp,
  ChevronDown,
  X,
  Replace,
} from 'lucide-react';
import { FontOption } from '../data/fonts';

interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  isRtl: boolean;
  theme: 'dark' | 'light';
  selectedPersianFont: FontOption;
  selectedEnglishFont: FontOption;
  syncScrollRatio?: number | null;
  onScrollRatioChange?: (ratio: number) => void;
}

interface InsertOptions {
  block?: boolean;
  isLink?: boolean;
}

export const MarkdownEditor: React.FC<MarkdownEditorProps> = ({
  value,
  onChange,
  isRtl,
  theme,
  selectedPersianFont,
  selectedEnglishFont,
  syncScrollRatio,
  onScrollRatioChange,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isApplyingSyncScrollRef = useRef(false);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);

  const isDark = theme === 'dark';

  // Apply incoming scroll sync from Preview
  useEffect(() => {
    if (syncScrollRatio === null || syncScrollRatio === undefined) return;
    const el = textareaRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) return;

    isApplyingSyncScrollRef.current = true;
    el.scrollTop = syncScrollRatio * maxScroll;
    requestAnimationFrame(() => {
      isApplyingSyncScrollRef.current = false;
    });
  }, [syncScrollRatio]);

  // Compute search matches
  const matches = React.useMemo(() => {
    if (!searchQuery) return [] as number[];
    const indices: number[] = [];
    const lowerValue = value.toLowerCase();
    const lowerQuery = searchQuery.toLowerCase();
    let idx = lowerValue.indexOf(lowerQuery);
    while (idx !== -1) {
      indices.push(idx);
      idx = lowerValue.indexOf(lowerQuery, idx + Math.max(1, lowerQuery.length));
    }
    return indices;
  }, [value, searchQuery]);

  useEffect(() => {
    if (activeMatchIndex >= matches.length) {
      setActiveMatchIndex(0);
    }
  }, [matches.length, activeMatchIndex]);

  const applyEditPreservingUndo = (
    start: number,
    end: number,
    replacement: string,
    selectStart: number,
    selectEnd: number
  ) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.focus();
    textarea.setSelectionRange(start, end);

    let appliedViaExecCommand = false;
    try {
      const beforeVal = textarea.value;
      if (typeof document.execCommand === 'function') {
        const result = document.execCommand('insertText', false, replacement);
        appliedViaExecCommand = result && textarea.value !== beforeVal;
      }
    } catch {
      appliedViaExecCommand = false;
    }

    if (!appliedViaExecCommand) {
      const newValue =
        textarea.value.substring(0, start) + replacement + textarea.value.substring(end);
      onChange(newValue);
    }

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(selectStart, selectEnd);
    }, 0);
  };

  const insertSyntax = (
    before: string,
    after: string = '',
    defaultText: string = '',
    options: InsertOptions = {}
  ) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const rawSelected = textarea.value.substring(start, end);

    let prefix = before;
    if (options.block && start > 0 && textarea.value[start - 1] !== '\n') {
      prefix = `\n${before}`;
    }

    if (options.isLink) {
      const linkText = rawSelected || 'عنوان لینک';
      const defaultUrl = 'https://example.com';
      const replacement = `[${linkText}](${defaultUrl})`;
      if (rawSelected) {
        const urlStart = start + linkText.length + 3;
        applyEditPreservingUndo(start, end, replacement, urlStart, urlStart + defaultUrl.length);
      } else {
        applyEditPreservingUndo(
          start,
          end,
          replacement,
          start + 1,
          start + 1 + linkText.length
        );
      }
      return;
    }

    const inner = rawSelected || defaultText;
    const replacement = `${prefix}${inner}${after}`;

    if (rawSelected) {
      // Keep selection after replacement only if user originally selected text
      applyEditPreservingUndo(
        start,
        end,
        replacement,
        start + prefix.length,
        start + prefix.length + inner.length
      );
    } else if (options.block || !defaultText) {
      // Place cursor at the end of newly inserted block so consecutive clicks never corrupt syntax
      const cursorEnd = start + replacement.length;
      applyEditPreservingUndo(start, end, replacement, cursorEnd, cursorEnd);
    } else {
      applyEditPreservingUndo(
        start,
        end,
        replacement,
        start + prefix.length,
        start + prefix.length + inner.length
      );
    }
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.ctrlKey || e.metaKey;

    // Ctrl+F -> open local search bar
    if (mod && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      setIsSearchOpen(true);
      setTimeout(() => searchInputRef.current?.focus(), 0);
      return;
    }

    // Standard Markdown Editor Shortcuts: Ctrl+B (Bold), Ctrl+I (Italic), Ctrl+K (Link)
    if (mod && !e.shiftKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        insertSyntax('**', '**', 'متن پررنگ');
        return;
      }
      if (k === 'i') {
        e.preventDefault();
        insertSyntax('*', '*', 'متن مورب');
        return;
      }
      if (k === 'k') {
        e.preventDefault();
        insertSyntax('', '', '', { isLink: true });
        return;
      }
    }

    if (e.key === 'Escape' && isSearchOpen) {
      e.preventDefault();
      setIsSearchOpen(false);
      textareaRef.current?.focus();
      return;
    }

    // Smart Enter list continuation (VS Code / Obsidian / Typora style)
    if (e.key === 'Enter' && !mod && !e.altKey && !e.shiftKey) {
      const textarea = textareaRef.current;
      if (textarea && textarea.selectionStart === textarea.selectionEnd) {
        const pos = textarea.selectionStart;
        const lineStart = textarea.value.lastIndexOf('\n', pos - 1) + 1;
        const currentLine = textarea.value.slice(lineStart, pos);

        // Task list: - [ ] or - [x]
        const taskMatch = currentLine.match(/^(\s*)([-*+]) \[([ xX])\] (.*)$/);
        if (taskMatch) {
          e.preventDefault();
          const [, indent, bullet, , content] = taskMatch;
          if (!content.trim()) {
            applyEditPreservingUndo(lineStart, pos, '', lineStart, lineStart);
          } else {
            const insert = `\n${indent}${bullet} [ ] `;
            applyEditPreservingUndo(pos, pos, insert, pos + insert.length, pos + insert.length);
          }
          return;
        }

        // Unordered list: - , * , +
        const ulMatch = currentLine.match(/^(\s*)([-*+]) (.*)$/);
        if (ulMatch) {
          e.preventDefault();
          const [, indent, bullet, content] = ulMatch;
          if (!content.trim()) {
            applyEditPreservingUndo(lineStart, pos, '', lineStart, lineStart);
          } else {
            const insert = `\n${indent}${bullet} `;
            applyEditPreservingUndo(pos, pos, insert, pos + insert.length, pos + insert.length);
          }
          return;
        }

        // Ordered list: 1. , 2. , ...
        const olMatch = currentLine.match(/^(\s*)(\d+)([.)]) (.*)$/);
        if (olMatch) {
          e.preventDefault();
          const [, indent, numStr, sep, content] = olMatch;
          if (!content.trim()) {
            applyEditPreservingUndo(lineStart, pos, '', lineStart, lineStart);
          } else {
            const nextNum = parseInt(numStr, 10) + 1;
            const insert = `\n${indent}${nextNum}${sep} `;
            applyEditPreservingUndo(pos, pos, insert, pos + insert.length, pos + insert.length);
          }
          return;
        }
      }
    }

    // Tab / Shift+Tab indentation
    if (e.key === 'Tab') {
      e.preventDefault();
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;

      if (start === end && !e.shiftKey) {
        applyEditPreservingUndo(start, end, '  ', start + 2, start + 2);
        return;
      }

      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const lineEndRaw = value.indexOf('\n', end);
      const lineEnd = lineEndRaw === -1 ? value.length : lineEndRaw;
      const selectedBlock = value.slice(lineStart, lineEnd);
      const lines = selectedBlock.split('\n');

      const transformed = e.shiftKey
        ? lines.map((line) => line.replace(/^ {1,2}|\t/, '')).join('\n')
        : lines.map((line) => `  ${line}`).join('\n');

      applyEditPreservingUndo(
        lineStart,
        lineEnd,
        transformed,
        lineStart,
        lineStart + transformed.length
      );
    }
  };

  const focusMatch = (index: number) => {
    if (matches.length === 0 || !textareaRef.current) return;
    const wrappedIndex = ((index % matches.length) + matches.length) % matches.length;
    setActiveMatchIndex(wrappedIndex);
    const matchStart = matches[wrappedIndex];
    const el = textareaRef.current;
    el.focus();
    el.setSelectionRange(matchStart, matchStart + searchQuery.length);
  };

  const handleReplaceCurrent = () => {
    if (matches.length === 0 || !searchQuery) return;
    const matchStart = matches[activeMatchIndex] ?? matches[0];
    applyEditPreservingUndo(
      matchStart,
      matchStart + searchQuery.length,
      replaceQuery,
      matchStart,
      matchStart + replaceQuery.length
    );
  };

  const handleReplaceAll = () => {
    if (!searchQuery || matches.length === 0) return;
    const escaped = searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const updated = value.replace(new RegExp(escaped, 'gi'), replaceQuery);
    applyEditPreservingUndo(0, value.length, updated, 0, 0);
  };

  const activeFont = isRtl
    ? `${selectedPersianFont.family}, monospace`
    : `${selectedEnglishFont.family}, monospace`;

  // Build highlighted mirror segments when Find & Replace is open
  const highlightedSegments = React.useMemo(() => {
    if (!isSearchOpen || !searchQuery || matches.length === 0) return null;
    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    matches.forEach((idx, i) => {
      if (idx > cursor) {
        nodes.push(value.slice(cursor, idx));
      }
      const isActive = i === activeMatchIndex;
      nodes.push(
        <mark
          key={`match-${idx}`}
          className={`rounded-[2px] text-transparent ${
            isActive
              ? isDark
                ? 'bg-yellow-400/80 ring-1 ring-amber-300'
                : 'bg-yellow-400/95 ring-1 ring-amber-500'
              : isDark
              ? 'bg-yellow-300/40'
              : 'bg-yellow-200/90'
          }`}
        >
          {value.slice(idx, idx + searchQuery.length)}
        </mark>
      );
      cursor = idx + searchQuery.length;
    });
    if (cursor < value.length) {
      nodes.push(value.slice(cursor));
    }
    // Preserve trailing newline height parity with textarea
    if (value.endsWith('\n')) {
      nodes.push(' ');
    }
    return nodes;
  }, [isSearchOpen, searchQuery, matches, activeMatchIndex, value, isDark]);

  // Keep backdrop scroll aligned with textarea whenever search state changes
  useEffect(() => {
    const ta = textareaRef.current;
    const bd = backdropRef.current;
    if (ta && bd) {
      bd.scrollTop = ta.scrollTop;
      bd.scrollLeft = ta.scrollLeft;
    }
  }, [isSearchOpen, searchQuery, activeMatchIndex, value]);

  const showHighlights = Boolean(highlightedSegments);

  return (
    <div
      className={`flex flex-col h-full border-e transition-colors ${
        isDark
          ? 'bg-[#15171a] border-[#25282f] text-[#edece6]'
          : 'bg-[#faf9f5] border-[#dedacf] text-[#1e2022]'
      }`}
    >
      {/* Editor mini-toolbar */}
      <div
        className={`px-2.5 py-1.5 border-b flex items-center justify-between gap-2 shrink-0 select-none ${
          isDark ? 'bg-[#181a1d] border-[#25282f]' : 'bg-[#f4f2ea] border-[#dedacf]'
        }`}
      >
        <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar min-w-0 flex-1">
          <button
            type="button"
            onClick={() => insertSyntax('# ', '', 'تیتر اصلی', { block: true })}
            className={`p-1 rounded opacity-70 hover:opacity-100 ${
              isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e6e2d6]'
            }`}
            title="افزودن تیتر ۱"
            aria-label="افزودن تیتر ۱"
          >
            <Heading1 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSyntax('## ', '', 'زیرتیتر', { block: true })}
            className={`p-1 rounded opacity-70 hover:opacity-100 ${
              isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e6e2d6]'
            }`}
            title="افزودن تیتر ۲"
            aria-label="افزودن تیتر ۲"
          >
            <Heading2 className="w-3.5 h-3.5" />
          </button>
          <div className={`w-[1px] h-4 mx-1 ${isDark ? 'bg-[#292e37]' : 'bg-[#d8d4c8]'}`} />
          <button
            type="button"
            onClick={() => insertSyntax('**', '**', 'متن پررنگ')}
            className={`p-1 rounded opacity-70 hover:opacity-100 ${
              isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e6e2d6]'
            }`}
            title="متن پررنگ (Bold)"
            aria-label="متن پررنگ"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSyntax('*', '*', 'متن مورب')}
            className={`p-1 rounded opacity-70 hover:opacity-100 ${
              isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e6e2d6]'
            }`}
            title="متن مورب (Italic)"
            aria-label="متن مورب"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <div className={`w-[1px] h-4 mx-1 ${isDark ? 'bg-[#292e37]' : 'bg-[#d8d4c8]'}`} />
          <button
            type="button"
            onClick={() => insertSyntax('- ', '', 'مورد', { block: true })}
            className={`p-1 rounded opacity-70 hover:opacity-100 ${
              isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e6e2d6]'
            }`}
            title="فهرست نشانه‌دار"
            aria-label="فهرست نشانه‌دار"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSyntax('1. ', '', 'مورد اول', { block: true })}
            className={`p-1 rounded opacity-70 hover:opacity-100 ${
              isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e6e2d6]'
            }`}
            title="فهرست شماره‌دار"
            aria-label="فهرست شماره‌دار"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSyntax('- [ ] ', '', 'وظیفه جدید', { block: true })}
            className={`p-1 rounded opacity-70 hover:opacity-100 ${
              isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e6e2d6]'
            }`}
            title="چک‌لیست وظایف"
            aria-label="چک‌لیست وظایف"
          >
            <CheckSquare className="w-3.5 h-3.5" />
          </button>
          <div className={`w-[1px] h-4 mx-1 ${isDark ? 'bg-[#292e37]' : 'bg-[#d8d4c8]'}`} />
          <button
            type="button"
            onClick={() => insertSyntax('> ', '', 'متن نقل قول', { block: true })}
            className={`p-1 rounded opacity-70 hover:opacity-100 ${
              isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e6e2d6]'
            }`}
            title="نقل‌قول"
            aria-label="نقل‌قول"
          >
            <Quote className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              insertSyntax('```javascript\n', '\n```', '// کد خود را بنویسید', { block: true })
            }
            className={`p-1 rounded opacity-70 hover:opacity-100 ${
              isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e6e2d6]'
            }`}
            title="بلاک کد"
            aria-label="بلاک کد"
          >
            <Code className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              insertSyntax(
                '| ستون ۱ | ستون ۲ |\n| --- | --- |\n| سطر ۱ | مقدار ۱ |\n',
                '',
                '',
                { block: true }
              )
            }
            className={`p-1 rounded opacity-70 hover:opacity-100 ${
              isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e6e2d6]'
            }`}
            title="جدول"
            aria-label="جدول"
          >
            <Table className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSyntax('', '', '', { isLink: true })}
            className={`p-1 rounded opacity-70 hover:opacity-100 ${
              isDark ? 'hover:bg-[#252a30]' : 'hover:bg-[#e6e2d6]'
            }`}
            title="پیوند"
            aria-label="پیوند"
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Search & Replace Toggle */}
        <button
          type="button"
          onClick={() => {
            setIsSearchOpen((prev) => !prev);
            setTimeout(() => searchInputRef.current?.focus(), 0);
          }}
          className={`p-1 rounded transition-colors flex items-center gap-1 text-[11px] shrink-0 ${
            isSearchOpen
              ? isDark
                ? 'bg-[#252a32] text-[#c67d58]'
                : 'bg-[#e3dfd2] text-[#8f4b2d]'
              : isDark
              ? 'opacity-70 hover:opacity-100 hover:bg-[#252a30]'
              : 'opacity-70 hover:opacity-100 hover:bg-[#e6e2d6]'
          }`}
          title="جستجو و جایگزینی (Ctrl+F)"
          aria-label="جستجو و جایگزینی"
        >
          <Search className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Find & Replace Bar */}
      {isSearchOpen && (
        <div
          className={`px-3 py-2 border-b flex flex-wrap items-center gap-2 text-xs ${
            isDark ? 'bg-[#1a1d22] border-[#25282f]' : 'bg-[#f0eee6] border-[#dedacf]'
          }`}
          dir="rtl"
        >
          <div className="flex items-center gap-1 flex-1 min-w-[140px]">
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setActiveMatchIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  focusMatch(e.shiftKey ? activeMatchIndex - 1 : activeMatchIndex + 1);
                } else if (e.key === 'Escape') {
                  setIsSearchOpen(false);
                  textareaRef.current?.focus();
                }
              }}
              placeholder="جستجو..."
              className={`w-full px-2 py-1 rounded text-xs border outline-none ${
                isDark
                  ? 'bg-[#141619] border-[#2e333d] text-white focus:border-[#c67d58]'
                  : 'bg-white border-[#d2cebf] text-black focus:border-[#8f4b2d]'
              }`}
            />
            <span className="text-[10px] opacity-70 whitespace-nowrap font-mono px-1">
              {matches.length > 0 ? `${activeMatchIndex + 1}/${matches.length}` : '0/0'}
            </span>
            <button
              type="button"
              onClick={() => focusMatch(activeMatchIndex - 1)}
              disabled={matches.length === 0}
              className="p-1 rounded opacity-75 hover:opacity-100 disabled:opacity-30"
              title="نتیجه قبلی"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => focusMatch(activeMatchIndex + 1)}
              disabled={matches.length === 0}
              className="p-1 rounded opacity-75 hover:opacity-100 disabled:opacity-30"
              title="نتیجه بعدی"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1 flex-1 min-w-[160px]">
            <input
              type="text"
              value={replaceQuery}
              onChange={(e) => setReplaceQuery(e.target.value)}
              placeholder="جایگزین با..."
              className={`w-full px-2 py-1 rounded text-xs border outline-none ${
                isDark
                  ? 'bg-[#141619] border-[#2e333d] text-white focus:border-[#c67d58]'
                  : 'bg-white border-[#d2cebf] text-black focus:border-[#8f4b2d]'
              }`}
            />
            <button
              type="button"
              onClick={handleReplaceCurrent}
              disabled={matches.length === 0}
              className={`px-2 py-1 rounded text-[11px] border whitespace-nowrap disabled:opacity-40 ${
                isDark
                  ? 'bg-[#22262d] hover:bg-[#2b303a] border-[#313740]'
                  : 'bg-[#e6e3d8] hover:bg-[#dad5c7] border-[#ccc7b8]'
              }`}
              title="جایگزینی مورد فعلی"
            >
              جایگزین
            </button>
            <button
              type="button"
              onClick={handleReplaceAll}
              disabled={matches.length === 0}
              className={`px-2 py-1 rounded text-[11px] border flex items-center gap-1 whitespace-nowrap disabled:opacity-40 ${
                isDark
                  ? 'bg-[#22262d] hover:bg-[#2b303a] border-[#313740]'
                  : 'bg-[#e6e3d8] hover:bg-[#dad5c7] border-[#ccc7b8]'
              }`}
              title="جایگزینی همه"
            >
              <Replace className="w-3 h-3" />
              <span>همه</span>
            </button>
            <button
              type="button"
              onClick={() => setIsSearchOpen(false)}
              className="p-1 rounded opacity-60 hover:opacity-100"
              title="بستن جستجو"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Textarea with synchronized yellow find-highlight backdrop */}
      <div
        className={`relative flex-1 w-full min-h-0 overflow-hidden transition-colors ${
          isDark ? 'bg-[#15171a]' : 'bg-[#faf9f5]'
        }`}
      >
        {showHighlights && (
          <div
            ref={backdropRef}
            aria-hidden="true"
            className="absolute inset-0 w-full h-full p-6 text-xs sm:text-sm leading-relaxed overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words pointer-events-none select-none text-transparent"
            style={{ fontFamily: activeFont }}
            dir={isRtl ? 'rtl' : 'ltr'}
            data-testid="find-highlight-backdrop"
          >
            {highlightedSegments}
          </div>
        )}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleTextareaKeyDown}
          onScroll={() => {
            const el = textareaRef.current;
            if (!el) return;
            if (backdropRef.current) {
              backdropRef.current.scrollTop = el.scrollTop;
              backdropRef.current.scrollLeft = el.scrollLeft;
            }
            if (isApplyingSyncScrollRef.current || !onScrollRatioChange) return;
            const maxScroll = el.scrollHeight - el.clientHeight;
            if (maxScroll > 0) {
              onScrollRatioChange(el.scrollTop / maxScroll);
            }
          }}
          placeholder="متن مارک‌داون را اینجا تایپ کنید یا فایلی را به درون پنجره بیندازید..."
          className={`relative z-10 w-full h-full p-6 text-xs sm:text-sm leading-relaxed resize-none focus:outline-none transition-colors bg-transparent ${
            isDark
              ? 'text-[#edece6] placeholder-[#555a64] selection:bg-yellow-400/50 selection:text-white'
              : 'text-[#1e2022] placeholder-[#a29e92] selection:bg-yellow-300/80 selection:text-black'
          }`}
          style={{ fontFamily: activeFont }}
          dir={isRtl ? 'rtl' : 'ltr'}
          data-testid="markdown-textarea"
          spellCheck={false}
        />
      </div>
    </div>
  );
};
