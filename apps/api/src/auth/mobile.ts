export function mobile(value: unknown) {
  if (typeof value !== 'string') return '';
  const digits = value
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace(/[\s()-]/g, '');
  return digits.replace(/^(?:\+20|0020|20|0)?(1[0125]\d{8})$/, '0$1');
}
export const egyptMobile = /^01[0125]\d{8}$/;
