import React, { useEffect, useRef } from 'react';
import { copyContent } from '../utils/exportUtils';
import { FontOption } from '../data/fonts';

interface MarkdownPreviewProps {
  htmlContent: string;
  theme: 'dark' | 'light';
  isRtl: boolean;
  zoomLevel: number;
  previewRef?: React.RefObject<HTMLDivElement | null>;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  selectedPersianFont: FontOption;
  selectedEnglishFont: FontOption;
  isMultiPane?: boolean;
  syncScrollRatio?: number | null;
  onScrollRatioChange?: (ratio: number) => void;
  onActiveHeadingChange?: (id: string) => void;
}

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({
  htmlContent,
  theme,
  isRtl,
  zoomLevel,
  previewRef,
  scrollContainerRef,
  selectedPersianFont,
  selectedEnglishFont,
  isMultiPane = false,
  syncScrollRatio,
  onScrollRatioChange,
  onActiveHeadingChange,
}) => {
  const internalScrollRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isApplyingSyncScrollRef = useRef(false);
  const isDark = theme === 'dark';

  const setScrollNode = (node: HTMLDivElement | null) => {
    internalScrollRef.current = node;
    if (scrollContainerRef) {
      scrollContainerRef.current = node;
    }
  };

  // Apply incoming scroll sync from Editor
  useEffect(() => {
    if (syncScrollRatio === null || syncScrollRatio === undefined) return;
    const el = internalScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) return;

    isApplyingSyncScrollRef.current = true;
    el.scrollTop = syncScrollRatio * maxScroll;
    requestAnimationFrame(() => {
      isApplyingSyncScrollRef.current = false;
    });
  }, [syncScrollRatio]);

  // Attach clean copy buttons to code blocks (styled via CSS variables so theme updates instantly)
  useEffect(() => {
    if (!containerRef.current) return;

    const preElements = containerRef.current.querySelectorAll('pre');
    preElements.forEach((pre) => {
      if (pre.querySelector('.code-copy-btn')) return;

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'code-copy-btn no-print';
      button.innerText = 'کپی';
      button.title = 'کپی این قطعه کد';

      button.onclick = async (e) => {
        e.stopPropagation();
        const codeEl = pre.querySelector('code');
        const codeText = codeEl ? codeEl.textContent || '' : '';
        await copyContent(codeText);
        button.innerText = 'کپی شد';
        button.classList.add('copied');
        setTimeout(() => {
          button.innerText = 'کپی';
          button.classList.remove('copied');
        }, 2000);
      };

      pre.appendChild(button);
    });
  }, [htmlContent]);

  // Intercept internal #anchor link clicks and scroll within this pane
  const handleContentClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const anchor = target?.closest('a') as HTMLAnchorElement | null;
    if (!anchor) return;

    const rawHref = anchor.getAttribute('href') || '';
    if (rawHref.startsWith('#')) {
      e.preventDefault();
      const targetId = decodeURIComponent(rawHref.slice(1));
      if (!targetId || !containerRef.current) return;
      const headingEl = Array.from(
        containerRef.current.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')
      ).find((el) => el.id === targetId);
      if (headingEl) {
        headingEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        onActiveHeadingChange?.(targetId);
      }
      return;
    }

    // Prevent relative non-HTTP links (like "LICENSE") from navigating away and wiping open drafts
    if (!/^(https?:|mailto:|tel:)/i.test(rawHref)) {
      e.preventDefault();
    }
  };

  const handleScroll = () => {
    const scrollEl = internalScrollRef.current;
    if (!scrollEl) return;

    if (!isApplyingSyncScrollRef.current && onScrollRatioChange) {
      const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight;
      if (maxScroll > 0) {
        onScrollRatioChange(scrollEl.scrollTop / maxScroll);
      }
    }

    if (onActiveHeadingChange && containerRef.current) {
      const headings = Array.from(
        containerRef.current.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')
      );
      if (headings.length === 0) return;

      const containerTop = scrollEl.getBoundingClientRect().top;
      let currentId = headings[0].id;
      for (const h of headings) {
        const offset = h.getBoundingClientRect().top - containerTop;
        if (offset <= 96) {
          currentId = h.id;
        } else {
          break;
        }
      }
      if (currentId) {
        onActiveHeadingChange(currentId);
      }
    }
  };

  const activeFontFamily = isRtl
    ? `${selectedPersianFont.family}, ${selectedEnglishFont.family}`
    : `${selectedEnglishFont.family}, ${selectedPersianFont.family}`;

  return (
    <div
      ref={setScrollNode}
      onScroll={handleScroll}
      className={`print-scroll-container w-full h-full overflow-y-auto flex justify-center items-start transition-colors ${
        isMultiPane ? 'px-2 py-3 sm:px-3 sm:py-4' : 'px-3 py-5 sm:px-6 md:px-10 md:py-8'
      } ${
        isDark ? 'bg-[#121417]' : 'bg-[#f0eee6]'
      }`}
      data-testid="preview-scroll-container"
    >
      <div
        ref={previewRef}
        style={{
          fontSize: `${zoomLevel / 100}rem`,
          fontFamily: activeFontFamily,
        }}
        className={`print-area max-w-4xl w-full h-auto min-h-0 rounded-xl mb-12 transition-all border ${
          isMultiPane ? 'p-4 sm:p-6' : 'p-5 sm:p-10 md:p-14'
        } ${
          isDark
            ? 'bg-[#191c21] text-[#edece6] border-[#292e37] shadow-lg'
            : 'bg-[#ffffff] text-[#1e2022] border-[#dedacf] shadow-md'
        } ${isRtl ? 'text-right' : 'text-left'}`}
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        <div
          ref={containerRef}
          onClick={handleContentClick}
          className="markdown-body w-full break-words"
          style={
            {
              '--border-color': isDark ? '#2b303a' : '#e2ded4',
              '--link-color': isDark ? '#c67d58' : '#8f4b2d',
              '--code-bg': isDark ? '#12151a' : '#f7f5ee',
              '--quote-bg': isDark ? '#1e2229' : '#f8f6ef',
              '--table-header-bg': isDark ? '#20242c' : '#f3f0e6',
              '--copy-bg': isDark ? '#1f2329' : '#ece8dd',
              '--copy-border': isDark ? '#333944' : '#d2cdbe',
              '--copy-text': isDark ? '#cfcec6' : '#3c3e44',
              '--copy-accent': isDark ? '#c67d58' : '#8f4b2d',
            } as React.CSSProperties
          }
          dangerouslySetInnerHTML={{ __html: htmlContent }}
        />
      </div>
    </div>
  );
};
