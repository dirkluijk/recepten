export const apiCache = "recepten-api";
export const photoCache = "recepten-photos";

export const bookUrls = ["/api/chapters", "/api/labels", "/api/units", "/api/recipes"];

export function photoUrl(key: string): string {
  return `/api/photos/${encodeURIComponent(key)}`;
}
