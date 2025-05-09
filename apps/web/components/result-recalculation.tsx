/**
 * Partes interativas do resultado: recalcular só com o que cabe no telhado e
 * editar premissas. O restante da página é renderizado no servidor.
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { type Assumptions, createSimulation, type CreateSimulationInput } from "../lib/api";
import { loadRequest, saveRequest } from "../lib/last-request";
import { AssumptionsEditor } from "./assumptions-editor";

/** Recalcula a partir dos dados guardados neste navegador e abre o novo resultado. */
function useRecalculate(publicId: string) {
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function recalculate(changes: Partial<CreateSimulationInput>): Promise<void> {
    setError(null);
    const request = loadRequest(publicId);
    if (!request) {
      setError("Só é possível recalcular no navegador em que a simulação foi criada.");
      return;
    }
    try {
      const input = { ...request, ...changes };
      const next = await createSimulation(input);
      saveRequest(next.publicId, input);
      router.push(`/resultado/${next.publicId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao recalcular.");
    }
  }

  return { error, recalculate };
}

export function AreaShortfallNotice({ publicId }: { publicId: string }) {
  const { error, recalculate } = useRecalculate(publicId);
  return (
    <>
      <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">
        <p>
          Este sistema não cabe na área informada. Os números acima servem apenas
          de referência.
        </p>
        <button
          type="button"
          onClick={() => void recalculate({ limitToArea: true })}
          className="mt-2 rounded-md border border-red-700 px-4 py-2"
        >
          Simular só o que cabe no telhado
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </>
  );
}

export function AssumptionsSection({
  publicId,
  assumptions,
}: {
  publicId: string;
  assumptions?: Assumptions;
}) {
  const [open, setOpen] = useState(false);
  const { error, recalculate } = useRecalculate(publicId);
  return (
    <section className="mt-4 border rounded-lg p-4 bg-blue-50">
      <h2 className="text-sm font-bold mb-2">Editar premissas</h2>
      <p className="text-sm text-blue-800 mb-3">
        Altere as premissas financeiras e recalcule com uma nova versão.
      </p>
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="px-4 py-2 text-sm rounded-md bg-blue-600 text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {open ? "Ocultar editor de premissas" : "Abrir editor de premissas"}
      </button>
      {open && assumptions && (
        <AssumptionsEditor
          defaultValues={assumptions}
          onSubmit={(changed) => void recalculate({ assumptions: changed })}
        />
      )}
      {error && <p className="text-sm text-red-700 mt-2" role="alert">{error}</p>}
    </section>
  );
}
