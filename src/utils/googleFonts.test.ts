import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFontFamilyForUrl,
  formatFontDisplayName,
  extractGoogleFontQueryName,
  buildGoogleFontUrl,
  validateFontName,
  detectFontLanguage,
} from './googleFonts.ts';

test('formatFontFamilyForUrl formats spaces as pluses and preserves uppercase acronyms', () => {
  assert.equal(formatFontFamilyForUrl('roboto'), 'Roboto');
  assert.equal(formatFontFamilyForUrl('roboto slab'), 'Roboto+Slab');
  assert.equal(formatFontFamilyForUrl('  open   sans  '), 'Open+Sans');
  assert.equal(formatFontFamilyForUrl('IBM Plex Sans'), 'IBM+Plex+Sans');
  assert.equal(formatFontFamilyForUrl('PT Sans'), 'PT+Sans');
});

test('formatFontDisplayName cleans up font names for UI display', () => {
  assert.equal(formatFontDisplayName('amiri'), 'Amiri');
  assert.equal(formatFontDisplayName('scheherazade new'), 'Scheherazade New');
  assert.equal(formatFontDisplayName('IBM Plex Mono'), 'IBM Plex Mono');
});

test('extractGoogleFontQueryName preserves multi-word font names', () => {
  assert.equal(
    extractGoogleFontQueryName({
      family: "'Open Sans', system-ui, sans-serif",
      googleFamily: 'Open Sans',
    }),
    'Open Sans'
  );
  assert.equal(
    extractGoogleFontQueryName({
      family: "'Scheherazade New', system-ui, sans-serif",
    }),
    'Scheherazade New'
  );
});

test('buildGoogleFontUrl generates proper Google Fonts CSS2 URL variants', () => {
  const full = buildGoogleFontUrl('Montserrat');
  assert.ok(full.startsWith('https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@'));
  assert.ok(full.includes('display=swap'));

  const minimal = buildGoogleFontUrl('Open Sans', 'minimal');
  assert.equal(minimal, 'https://fonts.googleapis.com/css2?family=Open+Sans&display=swap');
});

test('validateFontName checks input for emptiness and invalid characters', () => {
  assert.equal(validateFontName('').valid, false);
  assert.equal(validateFontName('a').valid, false);

  const persianLetters = validateFontName('فونت فارسی');
  assert.equal(persianLetters.valid, false);
  assert.ok(persianLetters.error?.includes('انگلیسی'));

  assert.equal(validateFontName('Open Sans').valid, true);
  assert.equal(validateFontName('IBM Plex Sans').valid, true);
});

test('detectFontLanguage accurately detects Arabic/Persian fonts from Google Fonts', () => {
  assert.equal(detectFontLanguage('Amiri'), 'fa');
  assert.equal(detectFontLanguage('Scheherazade New'), 'fa');
  assert.equal(detectFontLanguage('Cairo'), 'fa');
  assert.equal(detectFontLanguage('Vazir'), 'fa');
  assert.equal(detectFontLanguage('Noto Sans Persian'), 'fa');
  assert.equal(detectFontLanguage('Montserrat'), 'en');
  assert.equal(detectFontLanguage('Roboto'), 'en');
});
