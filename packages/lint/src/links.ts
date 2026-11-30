import path from 'node:path';

export const isReference = (file: string) => file.startsWith('references/') && /\.md$/i.test(file);

export const decode = (value: string): string | undefined => {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
};

export const resolveLink = (file: string, url: string) => {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(url)) return;

  const hash = url.indexOf('#');
  const pathname = (hash === -1 ? url : url.slice(0, hash)).split('?')[0]!;
  const fragment = hash === -1 ? '' : url.slice(hash + 1);
  const decoded = decode(pathname);
  if (
    decoded === undefined ||
    decoded.startsWith('/') ||
    decoded.includes('\\') ||
    /^[a-z]:/i.test(decoded)
  ) {
    return { invalid: true } as const;
  }
  const target = decoded ? path.posix.join(path.posix.dirname(file), decoded) : file;
  return { target: target.replace(/\/$/, ''), fragment };
};
