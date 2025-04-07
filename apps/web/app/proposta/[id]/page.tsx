/**
 * Página de acompanhamento de proposta.
 * Consulta o status da proposta (pending, sent, downloaded, expired) e,
 * quando o token de download é válido, permite baixar o PDF privado.
 * Não expõe dados pessoais do lead nem coordenadas privadas.
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getProposalStatus,
  downloadProposalFile,
  type ProposalStatusDto,
} from "../../../lib/api";

interface ProposalPageProps {
  params: { id: string };
  searchParams: { token?: string };
}

export default function ProposalPage({
  params,
  searchParams,
}: ProposalPageProps) {
  const [status, setStatus] = useState<ProposalStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getProposalStatus(params.id, searchParams.token);
      setStatus(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Falha ao carregar a proposta.",
      );
    } finally {
      setLoading(false);
    }
  }, [params.id, searchParams.token]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const handleDownload = useCallback(async () => {
    if (!status?.downloadToken) {
      setError("Token de download não disponível.");
      return;
    }
    setDownloading(true);
    try {
      const blob = await downloadProposalFile(params.id, status.downloadToken);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `proposta-${params.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Falha ao baixar a proposta.",
      );
    } finally {
      setDownloading(false);
    }
  }, [params.id, status?.downloadToken]);

  if (loading) {
    return (
      <main className="max-w-4xl mx-auto p-4">
        <p className="text-slate-600">Carregando proposta...</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="max-w-4xl mx-auto p-4">
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      </main>
    );
  }

  if (!status) {
    return (
      <main className="max-w-4xl mx-auto p-4">
        <p className="text-sm text-slate-600">Proposta não encontrada.</p>
      </main>
    );
  }

  const isSent = status.status === "sent";
  const hasToken = Boolean(status.downloadToken);
  const expired =
    status.expiresAt && new Date(status.expiresAt) < new Date();

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-6">
      <h1 className="text-2xl font-bold">Acompanhamento da proposta</h1>

      <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
        <p className="text-sm text-slate-600">
          <span className="font-bold">ID da proposta:</span> {status.id}
        </p>
        <p className="text-sm text-slate-600">
          <span className="font-bold">Status:</span>{" "}
          <span
            className={`font-mono ${
              status.status === "sent"
                ? "text-green-700"
                : status.status === "expired"
                  ? "text-red-700"
                  : status.status === "downloaded"
                    ? "text-slate-700"
                    : "text-amber-700"
            }`}
          >
            {status.status}
          </span>
        </p>
        {status.expiresAt && (
          <p className="text-sm text-slate-600">
            <span className="font-bold">Link válido até:</span>{" "}
            {new Date(status.expiresAt).toLocaleString("pt-BR")}
          </p>
        )}
      </div>

      {status.status === "pending" && (
        <div className="p-4 rounded-lg bg-amber-50 border border-amber-200">
          <p className="text-sm text-amber-700">
            Sua proposta está sendo processada. Em instantes o PDF estará
            disponível para download.
          </p>
        </div>
      )}

      {status.status === "expired" && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200">
          <p className="text-sm text-red-700">
            O link de download expirou (válido por sete dias). Solicite uma nova
            proposta para gerar um link atualizado.
          </p>
        </div>
      )}

      {isSent && hasToken && !expired && (
        <div className="p-4 rounded-lg bg-green-50 border border-green-200">
          <p className="text-sm text-green-700 mb-3">
            Sua proposta está pronta. Baixe o PDF com o detalhamento da
            simulação.
          </p>
          <button
            onClick={() => {
              void handleDownload();
            }}
            disabled={downloading}
            className="px-4 py-2 text-sm rounded-md bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-green-500"
          >
            {downloading ? "Baixando..." : "Baixar proposta (PDF)"}
          </button>
        </div>
      )}

      {status.status === "downloaded" && (
        <div className="p-4 rounded-lg bg-slate-100 border border-slate-200">
          <p className="text-sm text-slate-600">
            Sua proposta já foi baixada.
          </p>
        </div>
      )}
    </main>
  );
}
