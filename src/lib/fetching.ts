/** Shared, polite access to outside sites: one attempt, a timeout, and a clear stop when blocked. */
export class FeedError extends Error {
  constructor(message: string, readonly blocked = false) {
    super(message);
  }
}

/** Gap between two requests to the same site. */
export const pause = () => new Promise((r) => setTimeout(r, process.env.NODE_ENV === "test" ? 0 : 2500));

export async function fetchText(url: string, fetcher: typeof fetch): Promise<string> {
  let res: Response;
  let body: string;
  try {
    res = await fetcher(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; personal-feasibility-test)" },
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    body = await res.text();
  } catch (e) {
    throw new FeedError(`Request failed: ${e instanceof Error ? e.message : "unknown error"}`);
  }
  if (res.status === 403 || res.status === 429 || res.headers.has("cf-mitigated")) {
    throw new FeedError(`The source blocked the request (HTTP ${res.status})`, true);
  }
  if (!res.ok) throw new FeedError(`The source returned HTTP ${res.status}`);
  return body;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", apos: "'" };

/** Strips HTML tags and entities. Returns null for blanks and dashes. */
export function clean(value: unknown): string | null {
  const text = String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, e: string) => {
      if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? all;
      const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/\s+/g, " ")
    .trim();
  return ["", "-", "--", "N/A"].includes(text) ? null : text;
}
