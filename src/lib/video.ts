// Parses YouTube / TikTok links (no network call). Shared by client and server.

export type ParsedVideo =
  | { provider: "youtube"; id: string }
  | { provider: "tiktok"; id: string };

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

export function parseVideoUrl(raw: string): ParsedVideo | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^(www\.|m\.)/, "");

  if (host === "youtu.be") {
    const id = url.pathname.slice(1).split("/")[0];
    return YT_ID.test(id) ? { provider: "youtube", id } : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "music.youtube.com") {
    const v = url.searchParams.get("v");
    if (v && YT_ID.test(v)) return { provider: "youtube", id: v };
    const m = url.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/);
    return m ? { provider: "youtube", id: m[1] } : null;
  }
  if (host === "tiktok.com") {
    const m = url.pathname.match(/\/video\/(\d{8,25})/);
    return m ? { provider: "tiktok", id: m[1] } : null;
  }
  return null;
}

/** French error for an unsupported link, or null if it parses. */
export function videoUrlError(raw: string): string | null {
  if (parseVideoUrl(raw)) return null;
  if (/vm\.tiktok\.com|vt\.tiktok\.com|tiktok\.com\/t\//i.test(raw)) {
    return "Utilise le lien complet de la vidéo (tiktok.com/@…/video/…).";
  }
  return "Colle un lien YouTube ou TikTok valide.";
}

export function videoThumbnail(v: ParsedVideo): string | null {
  return v.provider === "youtube" ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : null;
}

export function videoEmbedUrl(v: ParsedVideo): string {
  return v.provider === "youtube"
    ? `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0`
    : `https://www.tiktok.com/embed/v2/${v.id}`;
}
