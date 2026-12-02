import type { FontOption } from '../data/fonts.ts';

export type { FontOption };

const STORAGE_KEY = 'md_viewer_custom_fonts';

function formatWordPreservingAcronym(word: string): string {
  if (!word) return '';
  if (word === word.toUpperCase() && /^[A-Z0-9-]+$/.test(word) && word.length <= 5) {
    return word;
  }
  if (word.charAt(0) === word.charAt(0).toUpperCase() && /[a-z]/.test(word)) {
    return word;
  }
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * Format user-entered font name for Google Fonts API
 * Example: "roboto slab" -> "Roboto+Slab", "IBM Plex Sans" -> "IBM+Plex+Sans"
 */
export function formatFontFamilyForUrl(name: string): string {
  if (!name) return '';
  return name
    .trim()
    .split(/\s+/)
    .map(formatWordPreservingAcronym)
    .join('+');
}

/**
 * Clean display name for font
 */
export function formatFontDisplayName(name: string): string {
  if (!name) return '';
  return name
    .trim()
    .split(/\s+/)
    .map(formatWordPreservingAcronym)
    .join(' ');
}

/**
 * Extract primary font name from FontOption for CSS2 API hydration
 */
export function extractGoogleFontQueryName(font: Pick<FontOption, 'family' | 'googleFamily'>): string {
  if (font.googleFamily) return font.googleFamily;
  const firstSegment = font.family.split(',')[0]?.trim() || '';
  return firstSegment.replace(/^['"]|['"]$/g, '').trim();
}

/**
 * Build Google Fonts CSS URL
 */
export function buildGoogleFontUrl(
  fontName: string,
  variant: 'full' | 'basic' | 'minimal' = 'full'
): string {
  const formatted = formatFontFamilyForUrl(fontName);
  if (variant === 'minimal') {
    return `https://fonts.googleapis.com/css2?family=${formatted}&display=swap`;
  }
  if (variant === 'basic') {
    return `https://fonts.googleapis.com/css2?family=${formatted}:wght@400;700&display=swap`;
  }
  return `https://fonts.googleapis.com/css2?family=${formatted}:ital,wght@0,300;0,400;0,600;0,700;1,400&display=swap`;
}

/**
 * Validate font name input before querying API
 */
export function validateFontName(name: string): { valid: boolean; error?: string } {
  const trimmed = name.trim();
  if (!trimmed) {
    return { valid: false, error: 'لطفاً نام فونت را به انگلیسی وارد کنید.' };
  }
  if (trimmed.length < 2) {
    return { valid: false, error: 'نام فونت بیش از حد کوتاه است.' };
  }
  if (!/^[a-zA-Z0-9\s-]+$/.test(trimmed)) {
    return {
      valid: false,
      error: 'نام فونت در گوگل فونتز باید با حروف انگلیسی نوشته شود (مثال: Montserrat یا Amiri).',
    };
  }
  return { valid: true };
}

/**
 * Known Persian/Arabic script fonts on Google Fonts
 */
export const KNOWN_ARABIC_GOOGLE_FONTS = new Set([
  'amiri',
  'scheherazade new',
  'scheherazade',
  'noto kufi arabic',
  'noto naskh arabic',
  'noto sans arabic',
  'lateef',
  'rakkas',
  'changa',
  'cairo',
  'almarai',
  'aref ruqaa',
  'tajawal',
  'el messiri',
  'marhey',
  'harmattan',
  'katibeh',
  'mirza',
  'reem kufi',
  'vazirmatn',
  'lalezar',
  'readex pro',
  'ibm plex sans arabic',
  'baloo bhaijaan 2',
  'alexandria',
  'rubik',
]);

/**
 * Detect language category of Google font
 */
export function detectFontLanguage(fontName: string): 'fa' | 'en' {
  const lower = fontName.trim().toLowerCase();
  if (
    KNOWN_ARABIC_GOOGLE_FONTS.has(lower) ||
    /(arabic|persian|farsi|vazir|iran|naskh|kufi|nastaliq)/i.test(lower)
  ) {
    return 'fa';
  }
  return 'en';
}

/**
 * Load font CSS stylesheet dynamically into DOM
 */
export function injectFontStylesheet(url: string, id: string): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(id) as HTMLLinkElement | null;
  if (existing) {
    if (existing.href !== url) {
      existing.href = url;
    }
    return;
  }

  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = url;
  document.head.appendChild(link);
}

/**
 * Fetch and validate Google Font with automatic weight-axis fallback
 */
export async function fetchAndLoadGoogleFont(
  fontName: string,
  userSelectedCategory?: 'fa' | 'en'
): Promise<{ success: boolean; font?: FontOption; error?: string }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      success: false,
      error: 'ارتباط کامپیوتر شما با اینترنت برقرار نیست. لطفاً وصل بودن اینترنت یا مودم خود را چک کنید.',
    };
  }

  const validation = validateFontName(fontName);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  const displayName = formatFontDisplayName(fontName);
  const linkId = `gfont-${displayName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
  const variants: Array<'full' | 'basic' | 'minimal'> = ['full', 'basic', 'minimal'];

  try {
    let resolvedUrl = '';
    let lastStatus = 0;

    for (const variant of variants) {
      const candidateUrl = buildGoogleFontUrl(displayName, variant);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      const response = await fetch(candidateUrl, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      lastStatus = response.status;

      if (response.ok) {
        resolvedUrl = candidateUrl;
        break;
      }

      if (response.status !== 400) {
        break;
      }
    }

    if (!resolvedUrl) {
      if (lastStatus === 400 || lastStatus === 404) {
        return {
          success: false,
          error: `فونتی با نام «${displayName}» در گوگل فونتز پیدا نشد. لطفاً املای انگلیسی نام فونت را چک کنید (مثال: Roboto یا Amiri).`,
        };
      }

      return {
        success: false,
        error: 'سرور گوگل فونتز در حال حاضر با کندی مواجه است. لطفاً چند لحظه دیگر دوباره تلاش کنید.',
      };
    }

    injectFontStylesheet(resolvedUrl, linkId);

    const detectedLang = userSelectedCategory || detectFontLanguage(displayName);

    const fontOption: FontOption = {
      id: `google-${displayName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
      name: `${displayName} (گوگل فونت)`,
      family: `'${displayName}', system-ui, sans-serif`,
      googleFamily: displayName,
      category: 'sans',
      description: 'فونت اضافه شده از Google Fonts API',
      previewText:
        detectedLang === 'fa'
          ? `${displayName}: پیش‌نمایش متنی فارسی`
          : `${displayName}: The quick brown fox jumps`,
    };

    saveCustomFont(fontOption, detectedLang);

    return {
      success: true,
      font: fontOption,
    };
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        success: false,
        error: 'پاسخی از سرور گوگل دریافت نشد (زمان اتصال به پایان رسید). لطفاً سرعت اینترنت خود را بررسی کنید.',
      };
    }

    return {
      success: false,
      error: 'امکان اتصال به مخزن فونت‌های گوگل وجود ندارد. این مشکل معمولاً به دلیل محدودیت‌های اینترنتی یا نیاز به تغییر شبکه/فیلترشکن است. می‌توانید از فونت‌های آفلاین برنامه استفاده کنید.',
    };
  }
}

/**
 * Retrieve saved custom fonts from localStorage
 */
export function getStoredCustomFonts(): { persian: FontOption[]; english: FontOption[] } {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { persian: [], english: [] };
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { persian: [], english: [] };
    const parsed = JSON.parse(raw);
    return {
      persian: Array.isArray(parsed?.persian) ? parsed.persian : [],
      english: Array.isArray(parsed?.english) ? parsed.english : [],
    };
  } catch {
    return { persian: [], english: [] };
  }
}

/**
 * Save a custom font into localStorage
 */
export function saveCustomFont(font: FontOption, language: 'fa' | 'en'): void {
  if (typeof window === 'undefined' || !window.localStorage) return;

  try {
    const current = getStoredCustomFonts();
    const list = language === 'fa' ? current.persian : current.english;

    const filtered = list.filter((f) => f.id !== font.id && f.name !== font.name);
    filtered.unshift(font);

    if (language === 'fa') {
      current.persian = filtered;
    } else {
      current.english = filtered;
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch (e) {
    console.warn('Failed to save custom font to localStorage:', e);
  }
}

/**
 * Remove a custom font from localStorage
 */
export function removeCustomFont(
  fontId: string,
  language: 'fa' | 'en'
): { persian: FontOption[]; english: FontOption[] } {
  const current = getStoredCustomFonts();
  if (language === 'fa') {
    current.persian = current.persian.filter((f) => f.id !== fontId);
  } else {
    current.english = current.english.filter((f) => f.id !== fontId);
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch (e) {
      console.warn('Failed to remove custom font from localStorage:', e);
    }
  }

  return current;
}
