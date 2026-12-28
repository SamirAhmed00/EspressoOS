// Real backend API client. Base URL overridable via VITE_API_BASE_URL.
export const API_BASE =
  (typeof import.meta !== "undefined" && (import.meta as { env?: Record<string, string> }).env?.VITE_API_BASE_URL) ||
  // In dev, empty base = same-origin requests through the Vite proxy (no CORS).
  ((import.meta as { env?: Record<string, unknown> }).env?.DEV ? "" : "https://cafehub-backend.runasp.net");

export interface TokenResponse {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}
export interface TenantMe {
  userId: string; email: string; fullName: string; userKind: string;
  roles: string[]; tenantSlug: string; branchId?: string | null; effectivePermissions?: string[];
}
export interface AuthSession {
  kind: "tenant" | "admin";
  slug?: string;
  tokens: TokenResponse;
  me?: TenantMe | Record<string, unknown>;
}
const KEY = "cafehub-auth";
export function getSession(): AuthSession | null {
  try { const raw = localStorage.getItem(KEY); return raw ? (JSON.parse(raw) as AuthSession) : null; } catch { return null; }
}
export function setSession(s: AuthSession | null) {
  try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* ignore */ }
}
export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) { super(message); }
}
async function parse(res: Response) {
  const text = await res.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}
function errMessage(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    // Live shape {title, detail, errors, code}: title is generic ("Bad
    // Request"), so the validation detail in errors/detail must win.
    if (b.errors && typeof b.errors === "object") {
      for (const v of Object.values(b.errors as Record<string, unknown>)) {
        if (Array.isArray(v) && v[0]) return String(v[0]);
        if (typeof v === "string" && v) return v;
      }
    }
    for (const k of ["detail", "message", "title", "error"]) if (typeof b[k] === "string" && b[k]) return b[k] as string;
  }
  // An HTML error page can be returned by the dev server or an upstream host.
  // Keep document markup out of form alerts and other text-only UI.
  if (typeof body === "string" && body && !/<(?:!doctype|html|head|body|script|div)\b/i.test(body)) return body;
  return `Request failed (${status})`;
}
let refreshing: Promise<boolean> | null = null;
async function tryRefresh(): Promise<boolean> {
  const s = getSession(); if (!s?.tokens?.refreshToken) return false;
  const path = s.kind === "admin" ? "/api/v1/admin/auth/refresh" : `/t/${encodeURIComponent(s.slug ?? "")}/api/v1/auth/refresh`;
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: s.tokens.refreshToken }),
  });
  if (!res.ok) { setSession(null); return false; }
  const tokens = (await parse(res)) as TokenResponse;
  setSession({ ...s, tokens });
  return true;
}
export interface ApiOptions { method?: string; body?: unknown; auth?: boolean; headers?: Record<string, string>; }
export async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
  const doFetch = async (): Promise<Response> => {
    const s = getSession();
    const headers: Record<string, string> = { ...(opts.headers ?? {}) };
    let body: BodyInit | undefined;
    if (opts.body instanceof FormData) body = opts.body;
    else if (opts.body !== undefined) { headers["Content-Type"] = "application/json"; body = JSON.stringify(opts.body); }
    // Bodyless POST/PUT/PATCH (accept, QR generate, requeue) get 411 Length
    // Required from the IIS-hosted backend; send an empty JSON object instead.
    else if (opts.method && opts.method !== "GET") { headers["Content-Type"] = "application/json"; body = "{}"; }
    if (opts.auth !== false && s?.tokens?.accessToken) headers.Authorization = `Bearer ${s.tokens.accessToken}`;
    return fetch(`${API_BASE}${path}`, { method: opts.method ?? "GET", headers, body });
  };
  let res = await doFetch();
  if (res.status === 401 && opts.auth !== false && getSession()) {
    refreshing ??= tryRefresh().finally(() => { refreshing = null; });
    if (await refreshing) res = await doFetch();
  }
  const data = await parse(res);
  if (!res.ok) throw new ApiError(res.status, errMessage(data, res.status), data);
  return data as T;
}
/** Authenticated binary download (payment proofs, refund attachments). */
export async function apiBlob(path: string): Promise<Blob> {
  const s = getSession();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: s?.tokens?.accessToken ? { Authorization: `Bearer ${s.tokens.accessToken}` } : {},
  });
  if (!res.ok) throw new ApiError(res.status, `Request failed (${res.status})`);
  return res.blob();
}
export const tapiBlob = (rest: string) => apiBlob(tpath(rest));

/** Tenant-scoped path using the signed-in slug (or explicit slug). */
export function tpath(rest: string, slug?: string): string {
  const s = slug ?? getSession()?.slug ?? "";
  return `/t/${encodeURIComponent(s)}/api/v1${rest.startsWith("/") ? rest : `/${rest}`}`;
}
export const tapi = <T = unknown>(rest: string, opts?: ApiOptions) => api<T>(tpath(rest), opts);

export async function loginTenant(slug: string, email: string, password: string): Promise<AuthSession> {
  const tokens = await api<TokenResponse>(`/t/${encodeURIComponent(slug)}/api/v1/auth/login`, {
    method: "POST", auth: false, body: { email, password },
  });
  const session: AuthSession = { kind: "tenant", slug, tokens };
  setSession(session);
  session.me = await tapi<TenantMe>("/me");
  setSession(session);
  return session;
}
export async function loginAdmin(email: string, password: string): Promise<AuthSession> {
  const tokens = await api<TokenResponse>("/api/v1/admin/auth/login", { method: "POST", auth: false, body: { email, password } });
  const session: AuthSession = { kind: "admin", tokens };
  setSession(session);
  try { session.me = await api("/api/v1/admin/me"); setSession(session); } catch { /* me shape TBD */ }
  return session;
}
export async function logout() {
  const s = getSession();
  try {
    if (s) await api(s.kind === "admin" ? "/api/v1/admin/auth/logout" : tpath("/auth/logout"), { method: "POST", body: { refreshToken: s.tokens.refreshToken } });
  } catch { /* clear locally regardless */ }
  setSession(null);
}
/** Home route for a session, based on /me userKind + roles (exact role names: open question). */
export function sessionHome(s: AuthSession | null): string {
  if (!s) return "/login";
  if (s.kind === "admin") return "/admin";
  const me = s.me as TenantMe | undefined;
  const kind = (me?.userKind ?? "").toLowerCase();
  const roles = (me?.roles ?? []).map((r) => r.toLowerCase());
  if (kind.includes("owner") || roles.some((r) => r.includes("owner"))) return "/owner";
  if (roles.some((r) => r.includes("kitchen") || r.includes("barista"))) return "/staff/kitchen";
  return "/staff";
}
export function isOwner(s: AuthSession | null): boolean { return sessionHome(s) === "/owner"; }
