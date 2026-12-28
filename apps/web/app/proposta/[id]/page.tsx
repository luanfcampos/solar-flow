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
  getProposalDownloadUrl,
  type ProposalStatusDto,
} from "../../../lib/api";

const REFRESH_MS = 2000;

interface ProposalPageProps {
  params: { id: string };
  searchParams: { token?: string };
}

const STATUS_LABELS: Record<string, string> = {
  pending: "Em preparação",
  sent: "Pronta",
  downloaded: "Baixada",
  expired: "Link expirado",
  failed: "Falhou",
};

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

  // Enquanto o PDF é gerado, a página se atualiza; uma falha de rede só adia a próxima consulta.
  useEffect(() => {
    if (status?.status !== "pending") return;
    let active = true;
    const timer = setTimeout(() => {
      getProposalStatus(params.id, searchParams.token).then(
        (next) => active && setStatus(next),
        () => active && setStatus({ ...status }),
      );
    }, REFRESH_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [params.id, searchParams.token, status]);

  const handleDownload = useCallback(async () => {
    if (!status?.downloadToken) {
      setError("Token de download não disponível.");
      return;
    }
    setDownloading(true);
    try {
      window.location.assign(await getProposalDownloadUrl(params.id, status.downloadToken));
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

  const isSent = status.status === "sent" || status.status === "downloaded";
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
            {STATUS_LABELS[status.status] ?? status.status}
          </span>
        </p>
        {status.expiresAt && (
          <p className="text-sm text-slate-600">
            <span className="font-bold">Link válido até:</span>{" "}
            {new Date(status.expiresAt).toLocaleString("pt-BR")}
          </p>
        )}
      </div>

      {/* A região fica sempre na página para o leitor de tela anunciar a mudança. */}
      <div role="status">
        {status.status === "pending" && (
          <p className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-800">
            Gerando sua proposta. Costuma levar menos de um minuto, e esta página
            se atualiza sozinha.
          </p>
        )}
        {isSent && hasToken && !expired && (
          <p className="text-sm text-green-700">
            Sua proposta está pronta. Baixe o PDF com o detalhamento da simulação.
          </p>
        )}
        {status.status === "failed" && (
          <p className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            Não foi possível gerar o PDF. Volte ao resultado da simulação e peça
            uma nova proposta.
          </p>
        )}
      </div>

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
          <button
            onClick={() => {
              void handleDownload();
            }}
            disabled={downloading}
            className="px-4 py-2 text-sm rounded-md bg-green-700 text-white hover:bg-green-800 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-green-500"
          >
            {downloading ? "Baixando..." : "Baixar proposta (PDF)"}
          </button>
        </div>
      )}
    </main>
  );
}
