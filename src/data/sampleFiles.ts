export interface SampleFile {
  id: string;
  name: string;
  description: string;
  language: 'fa' | 'en';
  content: string;
}

export const SAMPLE_FILES: SampleFile[] = [
  {
    id: 'persian-guide',
    name: 'راهنمای فرمت‌های مارک‌داون.md',
    description: 'راهنمای سریع و کاربردی نحوه نوشتن ساختارهای مارک‌داون به فارسی',
    language: 'fa',
    content: `# راهنمای سریع نشانه‌گذاری مارک‌داون (Markdown)

مارک‌داون روشی ساده، سریع و استاندارد برای فرمت‌بندی متن است. در زیر مهم‌ترین ساختارهای آن را به صورت خلاصه مشاهده می‌کنید:

---

## ۱. تیترها (Headings)
برای ایجاد تیتر در سطوح مختلف، علامت \`#\` را در ابتدای خط بگذارید:
\`\`\`markdown
# تیتر اصلی (سطح ۱)
## تیتر بخش (سطح ۲)
### زیرتیتر (سطح ۳)
#### تیتر جزئیات (سطح ۴)
\`\`\`

---

## ۲. استایل و تأکید روی کلمات
- **متن پررنگ (Bold):** دو ستاره در طرفین \`**متن پررنگ**\`
- *متن مورب (Italic):* یک ستاره در طرفین \`*متن مورب*\`
- ~~متن خط‌خورده (Strikethrough):~~ دو علامت مد \`~~متن خط خورده~~\`
- \`کد درون‌خطی (Inline Code):\` داخل دو بک‌تیک \`\`\`کد نمونه\`\`\`

---

## ۳. لیست‌ها و چک‌لیست‌ها
### لیست بدون شماره:
- مورد اول
- مورد دوم
  - زیرمجموعه مورد دوم
- مورد سوم

### لیست شماره‌دار ترتیبی:
1. گام نخست: فایل خود را وارد کنید
2. گام دوم: متن را مشاهده یا ویرایش نمایید
3. گام سوم: در صورت نیاز خروجی PDF یا Text بگیرید

### چک‌لیست وظایف:
- [x] مطالعه راهنما
- [x] تست باز کردن فایل
- [ ] ذخیره و خروجی گرفتن

---

## ۴. نقل‌قول‌ها (Blockquotes)
برای برجسته‌سازی نقل‌قول‌ها از \`>\` در ابتدای خط استفاده کنید:

> «سادگی بالاترین درجه زیبایی و کمال در طراحی است.»
> — لئوناردو داوینچی

---

## ۵. قطعه‌کدهای برنامه‌نویسی (Code Blocks)
برای قرار دادن بلوک‌های کد با هایلایت سینتکس:

\`\`\`javascript
function calculateReadingTime(text) {
  const words = text.trim().split(/\\s+/).length;
  return Math.ceil(words / 200);
}
console.log(calculateReadingTime("نمونه متن"));
\`\`\`

\`\`\`python
# تابعی برای محاسبه مجموع
def add_numbers(a, b):
    return a + b
\`\`\`

---

## ۶. جدول‌ها (Tables)
| عنوان ستون ۱ | عنوان ستون ۲ | وضعیت |
| :--- | :---: | ---: |
| داده نمونه الف | مقدار وسط‌چین | تایید شده |
| داده نمونه ب | ۱۰۰٪ | در حال پردازش |

---

## ۷. پیوندها و تصاویر
- پیوند (Link): \`[نام پیوند](https://example.com)\`
- تصویر (Image): \`![متن جایگزین](https://picsum.photos/600/240)\`
`
  },
  {
    id: 'project-readme',
    name: 'README_Project.md',
    description: 'A standard software documentation with badges, installation, and architecture',
    language: 'en',
    content: `# Modern Windows Markdown Suite 🚀

A lightning-fast, sleek desktop Markdown viewer, live editor, and document exporter tailored for Windows users.

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![Status: Stable](https://img.shields.io/badge/Status-Production%20Ready-green.svg)]()
[![Platform: Windows / Web](https://img.shields.io/badge/Platform-Windows%20%7C%20Web-blue)]()

---

## ✨ Key Features

- **Drag & Drop**: Seamlessly drop any \`.md\`, \`.markdown\`, or \`.txt\` file anywhere on the application window.
- **Multi-Document View**: Open multiple files simultaneously and view 2 or 3 documents side-by-side.
- **Flawless Formatting**: Full GitHub Flavored Markdown (GFM) support, including tables, task lists, code blocks with syntax highlighting, and blockquotes.
- **Export to PDF**: Generate high-fidelity vector PDF files directly or utilize the native Windows Print to PDF engine.
- **Export to Plain Text**: Strip markdown tokens and download clean, structured plain text ready for copy-pasting.
- **Table of Contents**: Auto-generated interactive outline navigation.
- **Bilingual & RTL**: Automatic detection of Persian, Arabic, and English content with proper alignment and typography.

---

## 🛠️ Quick Installation & Usage

You can launch this application directly or install it as a PWA / desktop app.

\`\`\`bash
# Clone the repository
git clone https://github.com/example/windows-markdown-exporter.git

# Install dependencies
npm install

# Start local server
npm run dev
\`\`\`

---

## 📊 Feature Matrix

| Feature | Supported | Export Formats |
| :--- | :---: | ---: |
| Live Preview | ✅ | Instant HTML |
| PDF Export | ✅ | Vector & Print |
| TXT Export | ✅ | Clean stripped text |
| Code Highlighting | ✅ | 50+ languages |
| Multi-Pane View | ✅ | Side-by-side (2 or 3 files) |
| Persian Fonts | ✅ | Sahel, Vazirmatn, Shabnam |

---

## 💡 Keyboard Shortcuts

- \`Ctrl + O\` : Open Markdown file
- \`Ctrl + P\` : Quick Print / Save as PDF
- \`Ctrl + S\` : Save / Export dialog
- \`Ctrl + Shift + C\` : Copy clean plain text

---

> Built with care for smooth documentation, note-taking, and rapid reporting.
`
  },
  {
    id: 'cheatsheet',
    name: 'Markdown_Cheatsheet.md',
    description: 'سریع‌ترین راهنمای سینتکس مارک‌داون همراه با جدول‌ها و علائم',
    language: 'fa',
    content: `# برگه تقلب سریع مارک‌داون (Markdown Cheatsheet)

خلاصه‌ای از تمام نشانه‌گذاری‌های مهم مارک‌داون:

## تیترها
\`\`\`markdown
# تیتر ۱
## تیتر ۲
### تیتر ۳
#### تیتر ۴
\`\`\`

## استایل متنی
- **پررنگ (Bold)**: \`**متن**\`
- *مورب (Italic)*: \`*متن*\`
- ~~خط‌خورده (Strikethrough)~~: \`~~متن~~\`
- کدهای درون خطی: \`\`\`کد\`\`\`

## پیوندها و تصاویر
- پیوند: \`[عنوان](https://example.com)\`
- تصویر: \`![توضیح عکس](image.png)\`

## جداول
\`\`\`markdown
| نام ستون ۱ | نام ستون ۲ |
| :--- | :---: |
| داده ۱ | داده ۲ |
\`\`\`
`
  }
];
