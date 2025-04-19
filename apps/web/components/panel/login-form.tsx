"use client";

import { useState, type FormEvent } from "react";

import { login } from "../../lib/staff";

export function LoginForm({ onSuccess }: { onSuccess: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await login(String(data.get("email")), String(data.get("password")));
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 max-w-sm space-y-4">
      <label className="block text-sm font-medium">
        E-mail
        <input name="email" type="email" required autoComplete="username"
          className="mt-1 w-full rounded-md border px-3 py-2" />
      </label>
      <label className="block text-sm font-medium">
        Senha
        <input name="password" type="password" required autoComplete="current-password"
          className="mt-1 w-full rounded-md border px-3 py-2" />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy}
        className="rounded-md bg-blue-700 px-4 py-2 text-white disabled:opacity-60">
        {busy ? "Entrando..." : "Entrar"}
      </button>
    </form>
  );
}
