function allowed(url: URL): boolean {
  if (url.protocol === 'https:') return true;
  return url.protocol === 'data:' && /^data:image\//i.test(url.href);
}

export function parseBackgroundImageURLs(text: string): string[] {
  const urls: string[] = [];
  for (const raw of (text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    let url: URL;
    try {
      url = new URL(line);
    } catch {
      continue;
    }
    if (!allowed(url)) continue;
    urls.push(url.href);
  }
  return urls;
}

export function pickRandom<T>(items: T[], random = Math.random): T | undefined {
  if (!items.length) return undefined;
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

export function chooseBackgroundImage(urls: string[], current: string | null, random = Math.random): string | undefined {
  if (current && urls.includes(current)) return current;
  return pickRandom(urls, random);
}

export function cssURL(url: string): string {
  return `url("${url.replace(/["\\]/g, '\\$&')}")`;
}
