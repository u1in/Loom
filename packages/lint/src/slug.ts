export const headingSlug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '')
    .replaceAll(' ', '-');

export const createSlugger = () => {
  const used = new Map<string, number>();
  return (text: string): string => {
    const base = headingSlug(text);
    let slug = base;
    let suffix = used.get(base) ?? 0;
    while (used.has(slug)) {
      suffix++;
      slug = base + '-' + suffix;
    }
    used.set(base, suffix);
    used.set(slug, 0);
    return slug;
  };
};
