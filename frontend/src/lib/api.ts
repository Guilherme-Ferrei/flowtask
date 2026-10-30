const BASE = import.meta.env.VITE_API_URL || "/api";
let access: string | null = null;
let refreshPromise: Promise<boolean> | null = null;
export function setTokens(tokens: { access: string; refresh: string }) {
  access = tokens.access;
  sessionStorage.setItem("flowtask.refresh", tokens.refresh);
}
export function clearTokens() {
  access = null;
  sessionStorage.removeItem("flowtask.refresh");
}
export async function refreshSession() {
  if (!refreshPromise)
    refreshPromise = (async () => {
      const refresh = sessionStorage.getItem("flowtask.refresh");
      if (!refresh) return false;
      const response = await fetch(`${BASE}/auth/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      if (!response.ok) {
        clearTokens();
        return false;
      }
      setTokens(await response.json());
      return true;
    })().finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export async function api<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  if (access) headers.set("Authorization", `Bearer ${access}`);
  const response = await fetch(`${BASE}${path}`, { ...options, headers });
  if (response.status === 401 && retry && !path.startsWith("/auth/")) {
    if (await refreshSession()) return api(path, options, false);
    window.dispatchEvent(new Event("flowtask:logout"));
  }
  if (!response.ok) {
    const data = await response
      .json()
      .catch(() => ({ detail: "Falha de conexão com o servidor." }));
    throw new ApiError(
      response.status,
      typeof data.detail === "string"
        ? data.detail
        : Object.entries(data)
            .map(
              ([key, value]) =>
                `${key}: ${Array.isArray(value) ? value.join(" ") : value}`,
            )
            .join("\n"),
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
export const post = <T>(path: string, data: unknown = {}) =>
  api<T>(path, { method: "POST", body: JSON.stringify(data) });
export const patch = <T>(path: string, data: unknown) =>
  api<T>(path, { method: "PATCH", body: JSON.stringify(data) });
export async function allPages<T>(path: string): Promise<T[]> {
  const values: T[] = [];
  let next: string | null = path;
  while (next) {
    const data: import("./types").Page<T> = await api(next);
    values.push(...data.results);
    next = data.next
      ? new URL(data.next, location.origin).pathname.replace(BASE, "") +
        new URL(data.next, location.origin).search
      : null;
  }
  return values;
}
export async function download(path: string, name: string) {
  if (!access) await refreshSession();
  const response = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${access}` },
  });
  if (!response.ok) throw new Error("Não foi possível baixar o anexo.");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
