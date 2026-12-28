/**
 * Página de pedido de proposta.
 * Formulário com nome, e-mail, telefone, consentimento explícito (LGPD) e link
 * para a política de privacidade. Validação no servidor via POST /v1/leads.
 * Não guarda contato no rascunho.
 */

"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createLead, type CreateLeadInput } from "../../lib/api";
import { TurnstileWidget } from "../../components/turnstile-widget";

/** Chave pública do Cloudflare Turnstile; sem ela o desafio não é exibido. */
const SITE_KEY = process.env["NEXT_PUBLIC_TURNSTILE_SITE_KEY"];

export default function RequestProposalPage() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // undefined até o endereço ser lido no navegador; null quando não há simulação.
  const [simulationId, setSimulationId] = useState<string | null>();
  useEffect(() => {
    setSimulationId(new URLSearchParams(window.location.search).get("simulacao") || null);
  }, []);

  const [token, setToken] = useState("");
  const [resetSignal, setResetSignal] = useState(0);

  // Repetir o mesmo envio reaproveita a chave e não cria um segundo pedido.
  const attempt = useRef<{ body: string; key: string } | null>(null);

  const handleSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!simulationId) return;
      setSubmitting(true);
      setMessage(null);
      try {
        const form = e.currentTarget;
        const formDataObj = new FormData(form);
        const input: CreateLeadInput = {
          name: (formDataObj.get("name") as string) ?? "",
          email: (formDataObj.get("email") as string) ?? "",
          phone: (formDataObj.get("phone") as string) ?? "",
          consent: formDataObj.get("consent") === "on",
          consentVersion: "v1.0.0",
          simulationId,
        };

        const body = JSON.stringify(input);
        if (attempt.current?.body !== body) {
          attempt.current = { body, key: crypto.randomUUID() };
        }
        const { proposal } = await createLead({ ...input, turnstileToken: token || undefined }, attempt.current.key);
        attempt.current = null;

        if (proposal.accessToken) {
          router.push(`/proposta/${proposal.id}?token=${encodeURIComponent(proposal.accessToken)}`);
          return;
        }

        setMessage({
          type: "success",
          text:
            "Pedido de proposta registrado com sucesso. Em breve entraremos em contato por e-mail com o link para download da proposta (válido por sete dias).",
        });
        form.reset();
      } catch (err) {
        setMessage({
          type: "error",
          text:
            err instanceof Error
              ? err.message
              : "Falha ao registrar o pedido de proposta. Tente novamente.",
        });
      } finally {
        setSubmitting(false);
        setToken("");
        setResetSignal((n) => n + 1);
      }
    },
    [router, simulationId, token],
  );

  return (
    <main className="max-w-2xl mx-auto p-4 space-y-6">
      <h1 className="text-2xl font-bold">Solicitar proposta</h1>
      <p className="text-slate-600">
        Preencha os dados abaixo para solicitar uma proposta de simulação
        fotovoltaica. O consentimento é obrigatório para tratamento de seus
        dados conforme a LGPD.
      </p>

      {message && (
        <div
          className={`p-4 rounded-md ${
            message.type === "success"
              ? "bg-green-50 border border-green-200 text-green-700"
              : "bg-red-50 border border-red-200 text-red-700"
          }`}
          role="alert"
        >
          {message.text}
        </div>
      )}

      {simulationId === null && (
        <p className="p-4 rounded-md bg-amber-50 border border-amber-200 text-amber-900">
          A proposta é montada a partir de uma simulação.{" "}
          <a href="/simulacao" className="text-blue-700 underline">
            Faça a sua simulação
          </a>{" "}
          e peça a proposta na tela de resultado.
        </p>
      )}

      <form
        hidden={simulationId === null}
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-slate-700 mb-1">
              Nome completo
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              minLength={3}
              className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1">
              E-mail
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="phone" className="block text-sm font-medium text-slate-700 mb-1">
            Telefone
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex items-start gap-2">
          <input
            id="consent"
            name="consent"
            type="checkbox"
            required
            className="mt-1 text-blue-600 focus:ring-blue-500"
          />
          <label htmlFor="consent" className="text-sm text-slate-700">
            Concordo com o tratamento de meus dados para receber a proposta,{" "}
            de acordo com a{" "}
            <a
              href="/privacidade"
              className="text-blue-700 underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              política de privacidade
            </a>
            (versão v1.0.0).
          </label>
        </div>

        {SITE_KEY && (
          <TurnstileWidget siteKey={SITE_KEY} onToken={setToken} resetSignal={resetSignal} />
        )}

        <button
          type="submit"
          disabled={submitting || Boolean(SITE_KEY && !token)}
          className="w-full sm:w-auto px-6 py-3 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        >
          {submitting ? "Enviando..." : "Solicitar proposta"}
        </button>

        <p className="text-xs text-slate-500">
          Este é um formulário de demonstração. O pedido de proposta gera uma
          estimativa educacional; não promete economia, retorno garantido ou
          precisão de fatura.
        </p>
      </form>
    </main>
  );
}
