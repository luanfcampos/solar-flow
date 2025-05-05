"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { openProposal, staffJson } from "../../lib/staff";

const STATUS = {
  new: "Novo",
  contacted: "Contatado",
  proposal_sent: "Proposta enviada",
  closed: "Fechado",
} as const;

interface Lead {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: keyof typeof STATUS;
  createdAt: string;
  proposals: Array<{ id: string; status: string; emailStatus: string }>;
}

interface LeadsPage {
  items: Lead[];
  total: number;
  page: number;
  pageSize: number;
}

const PAGE_SIZE = 20;
const field = "rounded-md border px-3 py-2 text-sm";

export function LeadsPanel() {
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState<string | null>(null);

  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(PAGE_SIZE),
    ...(search ? { search } : {}),
    ...(status ? { status } : {}),
  }).toString();

  const leads = useQuery({
    queryKey: ["leads", query],
    queryFn: () => staffJson<LeadsPage>(`/admin/leads?${query}`),
    placeholderData: keepPreviousData,
  });

  const update = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) =>
      staffJson(`/admin/leads/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      }),
    onSuccess: () => {
      setMessage("Status atualizado.");
      return client.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (err) => setMessage(err.message),
  });

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(String(new FormData(event.currentTarget).get("search")).trim());
    setPage(1);
  }

  const pages = Math.max(1, Math.ceil((leads.data?.total ?? 0) / PAGE_SIZE));

  return (
    <section aria-label="Leads" className="space-y-4">
      <form onSubmit={filter} className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium">
          Buscar por nome, e-mail ou telefone
          <input name="search" type="search" className={`mt-1 block ${field}`} />
        </label>
        <label className="text-sm font-medium">
          Status
          <select value={status} className={`mt-1 block ${field}`}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">Todos</option>
            {Object.entries(STATUS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-md border px-4 py-2 text-sm">Buscar</button>
      </form>

      <p role="status" className="text-sm text-slate-700">{message}</p>
      {leads.isPending && <p>Carregando leads...</p>}
      {leads.isError && (
        <p role="alert" className="text-red-700">
          {leads.error.message}{" "}
          <button type="button" className="underline" onClick={() => void leads.refetch()}>
            Tentar novamente
          </button>
        </p>
      )}
      {leads.data && leads.data.items.length === 0 && <p>Nenhum lead encontrado.</p>}

      {leads.data && leads.data.items.length > 0 && (
        <ul className="space-y-3">
          {leads.data.items.map((lead) => (
            <li key={lead.id} className="rounded-lg border p-4">
              <p className="font-semibold">{lead.name}</p>
              <p className="break-all text-sm">{lead.email} · {lead.phone}</p>
              <p className="text-sm text-slate-700">
                Pedido em {new Date(lead.createdAt).toLocaleDateString("pt-BR")}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <label className="text-sm">
                  Status de {lead.name}
                  <select value={lead.status} className={`ml-2 ${field}`} disabled={update.isPending}
                    onChange={(e) => update.mutate({ id: lead.id, next: e.target.value })}>
                    {Object.entries(STATUS).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                {lead.proposals
                  .filter((p) => p.status === "sent" || p.status === "downloaded")
                  .map((p) => (
                    <button key={p.id} type="button" className="rounded-md border px-3 py-2 text-sm"
                      onClick={() => openProposal(p.id).catch((e: Error) => setMessage(e.message))}>
                      Baixar PDF
                    </button>
                  ))}
                {lead.proposals.some((p) => p.status === "failed") && (
                  <p className="text-sm text-red-700">Falha ao gerar a proposta.</p>
                )}
                {lead.proposals.some((p) => p.emailStatus === "failed") && (
                  <p className="text-sm text-red-700">O e-mail com a proposta não foi enviado.</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <nav aria-label="Paginação" className="flex items-center gap-3 text-sm">
        <button type="button" className="rounded-md border px-3 py-2 disabled:opacity-50"
          disabled={page <= 1} onClick={() => setPage(page - 1)}>
          Anterior
        </button>
        <span>Página {page} de {pages}</span>
        <button type="button" className="rounded-md border px-3 py-2 disabled:opacity-50"
          disabled={page >= pages} onClick={() => setPage(page + 1)}>
          Próxima
        </button>
      </nav>
    </section>
  );
}
