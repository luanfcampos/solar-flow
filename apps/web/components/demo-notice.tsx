"use client";

import { useEffect, useState } from "react";
import { API_URL } from "../lib/api-url";

const SLOW_AFTER_MS = 3000;
const RETRY_MS = 5000;

/**
 * Aviso das páginas na demonstração hospedada. Ao abrir o site, acorda a API,
 * que hospedagens gratuitas desligam sem uso, e avisa enquanto ela inicia.
 */
export function DemoNotice() {
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const slow = setTimeout(() => setStarting(true), SLOW_AFTER_MS);

    async function wake(): Promise<void> {
      const ready = await fetch(`${API_URL}/v1/health`, { cache: "no-store" }).then(
        (res) => res.ok,
        () => false,
      );
      if (!active) return;
      if (ready) {
        clearTimeout(slow);
        setStarting(false);
      } else {
        retry = setTimeout(() => void wake(), RETRY_MS);
      }
    }
    void wake();

    return () => {
      active = false;
      clearTimeout(slow);
      clearTimeout(retry);
    };
  }, []);

  return (
    <aside
      aria-label="Aviso de demonstração"
      className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900"
    >
      <p>Site de demonstração. Não informe dados reais: use nome, e-mail e telefone fictícios.</p>
      <p role="status">
        {starting && "O servidor está iniciando. A primeira resposta pode levar até dois minutos."}
      </p>
    </aside>
  );
}
