/** Backend QR link for a table: GET /branches/{id}/tables/{id}/qr -> { path, url }. */
export interface TableQrLink {
  tableId: string;
  number: number | string;
  label?: string | null;
  path: string;
  url: string;
  concurrencyToken: string;
}

/**
 * Guest menu link on the FRONTEND origin. The backend returns its own domain in
 * `url`, so only its path is kept and re-based on wherever the app is served.
 */
export function tableUrl(link: Pick<TableQrLink, "path" | "url">): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  let path = link.path || "";
  if (!path && link.url) {
    try {
      const u = new URL(link.url);
      path = `${u.pathname}${u.search}`;
    } catch {
      path = link.url;
    }
  }
  return `${origin}${path.startsWith("/") ? "" : "/"}${path}`;
}
