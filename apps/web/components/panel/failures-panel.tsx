"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { staffJson } from "../../lib/staff";

interface FailedJob {
  id: string;
  name: string;
  failedAt: string | null;
  attempts: number;
  errorMessage?: string;
}

export function FailuresPanel() {
  const client = useQueryClient();
  const jobs = useQuery({
    queryKey: ["failed-jobs"],
    queryFn: () => staffJson<FailedJob[]>("/admin/jobs/failed"),
  });
  const retry = useMutation({
    mutationFn: (id: string) => staffJson(`/admin/jobs/${encodeURIComponent(id)}/retry`, { method: "POST" }),
    onSettled: () => client.invalidateQueries({ queryKey: ["failed-jobs"] }),
  });

  if (jobs.isPending) return <p>Carregando falhas...</p>;
  if (jobs.isError) return <p role="alert" className="text-red-700">{jobs.error.message}</p>;

  return (
    <section aria-label="Falhas de entrega" className="space-y-3">
      <p role="status" className="text-sm">
        {retry.isSuccess && "Envio recolocado na fila."}
        {retry.isError && retry.error.message}
      </p>
      {jobs.data.length === 0 && <p>Nenhuma falha pendente.</p>}
      <ul className="space-y-3">
        {jobs.data.map((job) => (
          <li key={job.id} className="rounded-lg border p-4 text-sm">
            <p className="font-semibold">{job.name}</p>
            <p>
              {job.attempts} tentativa(s)
              {job.failedAt && ` · ${new Date(job.failedAt).toLocaleString("pt-BR")}`}
            </p>
            <p className="break-words">{job.errorMessage}</p>
            <button type="button" disabled={retry.isPending} onClick={() => retry.mutate(job.id)}
              className="mt-2 rounded-md border px-3 py-2">
              Reprocessar
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
