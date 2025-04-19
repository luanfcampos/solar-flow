"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";

import { AssumptionsPanel } from "../../components/panel/assumptions-panel";
import { FailuresPanel } from "../../components/panel/failures-panel";
import { LeadsPanel } from "../../components/panel/leads-panel";
import { LoginForm } from "../../components/panel/login-form";
import { logout, refreshSession, staffJson, type StaffUser } from "../../lib/staff";

export default function PanelPage() {
  const client = useQueryClient();
  const [user, setUser] = useState<StaffUser | null | undefined>(undefined);

  const [section, setSection] = useState<"leads" | "premissas" | "falhas">("leads");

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
    setSection("leads");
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
          <nav aria-label="Seções do painel" className="mb-4 flex gap-2">
            {(
              [
                ["leads", "Leads"],
                ["premissas", "Premissas"],
                // A fila de falhas é restrita ao administrador, também na API.
                ...(user.role === "admin" ? ([["falhas", "Falhas"]] as const) : []),
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" onClick={() => setSection(id)}
                aria-current={section === id ? "page" : undefined}
                className={`rounded-md border px-4 py-2 text-sm ${section === id ? "bg-blue-700 text-white" : ""}`}>
                {label}
              </button>
            ))}
          </nav>
          {section === "leads" && <LeadsPanel />}
          {section === "premissas" && <AssumptionsPanel canPublish={user.role === "admin"} />}
          {section === "falhas" && <FailuresPanel />}
        </>
      )}
    </main>
  );
}
