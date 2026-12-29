export const departments = [
  {
    ar: "مطاعم منوف",
    en: "Menouf restaurants",
    icon: "🍽️",
    color: "#ffe4d1",
    pattern: /^مطاعم منوف — /,
  },
  {
    ar: "مخابز وحلواني منوف",
    en: "Menouf bakeries & desserts",
    icon: "🥐",
    color: "#fff0d4",
    pattern: /^مخابز وحلواني منوف — /,
  },
  {
    ar: "خضار وفاكهة",
    en: "Fresh produce",
    icon: "🥬",
    color: "#dcf5dc",
    pattern: /خضروات|فواكه طازجة/,
  },
  {
    ar: "الألبان والبيض",
    en: "Dairy & eggs",
    icon: "🥛",
    color: "#dff2ff",
    pattern: /ألبان|أجبان|بيض/,
  },
  {
    ar: "المخبوزات",
    en: "Bakery",
    icon: "🥐",
    color: "#ffebcd",
    pattern: /مخبوزات|عيش|وجبات/,
  },
  {
    ar: "مشروبات",
    en: "Drinks",
    icon: "🧃",
    color: "#fff2ba",
    pattern: /عصائر|مشروبات|مياه|شاي|قهوة/,
  },
  {
    ar: "سناكس وحلو",
    en: "Snacks & sweets",
    icon: "🍿",
    color: "#ffe1df",
    pattern: /بسكويت|شوكولاتة|شيبسي|حلويات|مكسرات|آيس كريم/,
  },
  {
    ar: "البقالة",
    en: "Pantry",
    icon: "🥫",
    color: "#fce9d7",
    pattern: /توابل|معلبات|مربى|سكر|بقوليات|حبوب|زيوت|أرز|مخللات|صلصات/,
  },
  {
    ar: "لحوم ومجمدات",
    en: "Meat & frozen",
    icon: "🍗",
    color: "#ffe5ec",
    pattern: /لحوم|مجمدات/,
  },
  {
    ar: "تنظيف المنزل",
    en: "Cleaning",
    icon: "🧽",
    color: "#d3f4f3",
    pattern: /منظفات|التنظيف|مناديل|معطرات/,
  },
  {
    ar: "العناية الشخصية",
    en: "Personal care",
    icon: "🧴",
    color: "#eee5ff",
    pattern: /العناية|الحلاقة|صابون|التجميل|مزيلات/,
  },
  {
    ar: "الأطفال",
    en: "Baby & kids",
    icon: "🧸",
    color: "#ffeadd",
    pattern: /الأطفال|ألعاب/,
  },
  {
    ar: "الصحة",
    en: "Health",
    icon: "🩹",
    color: "#def3ee",
    pattern: /أدوية|طبية|الصحة|فيتامينات/,
  },
  {
    ar: "أقسام أخرى",
    en: "More essentials",
    icon: "🛍️",
    color: "#e4eafe",
    pattern: /.*/,
  },
];
export function groupOf(section: string) {
  return departments.find((d) => d.pattern.test(section))!;
}
const art: [RegExp, string][] = [
  [/آيس كريم/, "🍦"],
  [/أجبان/, "🧀"],
  [/بيض/, "🥚"],
  [/شاي/, "🍵"],
  [/قهوة/, "☕"],
  [/مياه/, "💧"],
  [/غازية/, "🥤"],
  [/بسكويت/, "🍪"],
  [/شوكولاتة/, "🍫"],
  [/حلويات/, "🍬"],
  [/مكسرات/, "🥜"],
  [/مربى/, "🍯"],
  [/أرز/, "🍚"],
  [/توابل/, "🌶️"],
  [/وجبات/, "🥪"],
  [/مناديل/, "🧻"],
  [/صابون/, "🧼"],
  [/الحيوانات/, "🐾"],
  [/مكتبية/, "✏️"],
  [/منزلية/, "🍳"],
  [/طبية/, "🩺"],
  [/أغذية وحليب/, "🍼"],
  [/الأسنان/, "🪥"],
  [/الحلاقة/, "🪒"],
  [/حفلات/, "🎈"],
  [/أجهزة/, "🔌"],
  [/ملابس/, "👕"],
  [/مجمدات/, "🧊"],
];
export function illustration(section: string) {
  return (
    art.find(([pattern]) => pattern.test(section))?.[1] ?? groupOf(section).icon
  );
}
export function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\u064b-\u065fـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .trim();
}
