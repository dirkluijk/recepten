/** "recepten.example.test" for a source link, without "www."; the link itself if it is no URL. */
export function sourceHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
