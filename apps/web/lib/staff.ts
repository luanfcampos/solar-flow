/**
 * Sessão da equipe da instaladora. O token de acesso fica só em memória; o de
 * renovação é um cookie httpOnly. A rotação revoga a sessão se o mesmo token
 * for usado duas vezes, por isso só há uma renovação em andamento por vez,
 * inclusive entre abas.
 */

const API_URL = (process.env["NEXT_PUBLIC_API_URL"] as string | undefined) ?? "http://localhost:3333";

let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;

export interface StaffUser {
  id: string;
  role: "admin" | "sales";
}

export class SessionExpiredError extends Error {}

async function renew(): Promise<boolean> {
  const run = async (): Promise<boolean> => {
    const res = await fetch(`${API_URL}/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    accessToken = res.ok ? ((await res.json()) as { accessToken: string }).accessToken : null;
    return res.ok;
  };
  return navigator.locks ? navigator.locks.request("staff-refresh", run) : run();
}

export function refreshSession(): Promise<boolean> {
  refreshing ??= renew().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Chamada autenticada, com uma renovação em caso de token vencido. */
export async function staffFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const send = () =>
    fetch(`${API_URL}/v1${path}`, {
      ...options,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...options.headers,
      },
    });

  if (!accessToken && !(await refreshSession())) throw new SessionExpiredError("Entre novamente.");
  let res = await send();
  if (res.status === 401) {
    if (!(await refreshSession())) throw new SessionExpiredError("Sua sessão expirou.");
    res = await send();
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string | string[] };
    throw new Error(body.message ? String(body.message) : `Erro ${res.status} na API.`);
  }
  return res;
}

export async function staffJson<T>(path: string, options?: RequestInit): Promise<T> {
  return (await (await staffFetch(path, options)).json()) as T;
}

export async function login(email: string, password: string): Promise<void> {
  const res = await fetch(`${API_URL}/v1/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    throw new Error(
      res.status === 429
        ? "Muitas tentativas. Aguarde um instante."
        : "E-mail ou senha inválidos.",
    );
  }
  accessToken = ((await res.json()) as { accessToken: string }).accessToken;
}

export async function logout(): Promise<void> {
  await fetch(`${API_URL}/v1/auth/logout`, { method: "POST", credentials: "include" });
  accessToken = null;
}

/** PDF de uma proposta: URL assinada (S3) ou arquivo servido pela API. */
export async function openProposal(id: string): Promise<void> {
  const { url } = await staffJson<{ url: string | null }>(`/admin/proposals/${id}/download`);
  if (url) {
    window.location.assign(url);
    return;
  }
  const blob = await (await staffFetch(`/admin/proposals/${id}/file`)).blob();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${id}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
