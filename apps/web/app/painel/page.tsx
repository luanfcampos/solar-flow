"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";

import { LeadsPanel } from "../../components/panel/leads-panel";
import { LoginForm } from "../../components/panel/login-form";
import { logout, refreshSession, staffJson, type StaffUser } from "../../lib/staff";

export default function PanelPage() {
  const client = useQueryClient();
  const [user, setUser] = useState<StaffUser | null | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      setUser((await refreshSession()) ? await staffJson<StaffUser>("/auth/me") : null);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function leave() {
    await logout();
    client.clear();
    setUser(null);
  }

  return (
    <main className="mx-auto max-w-4xl p-6">
      <h1 className="text-2xl font-bold">Painel da instaladora</h1>
      {user === undefined && <p className="mt-4">Carregando...</p>}
      {user === null && <LoginForm onSuccess={() => void load()} />}
      {user && (
        <>
          <div className="my-4 flex items-center justify-between text-sm">
            <span>Perfil: {user.role === "admin" ? "Administrador" : "Vendedor"}</span>
            <button type="button" onClick={() => void leave()} className="underline">
              Sair
            </button>
          </div>
          <LeadsPanel />
        </>
      )}
    </main>
  );
}
