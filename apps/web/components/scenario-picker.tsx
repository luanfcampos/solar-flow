"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { listRequests } from "../lib/last-request";

const MAX = 3;

function describe({ publicId, input }: ReturnType<typeof listRequests>[number]): string {
  const values = input.monthlyConsumptionValues;
  const consumption = values
    ? values.reduce((a, b) => a + b, 0) / values.length
    : (input.monthlyConsumption ?? 0);
  return `${Math.round(consumption)} kWh/mês, telhado ${input.roof.azimuth}°/${input.roof.tilt}°` +
    `${input.limitToArea ? ", limitado pela área" : ""} (…${publicId.slice(-6)})`;
}

/** Escolha de até três cenários, sem editar o endereço da página. */
export function ScenarioPicker({ selected }: { selected: ReadonlyArray<string> }) {
  const router = useRouter();
  const [saved, setSaved] = useState<ReturnType<typeof listRequests>>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setSaved(listRequests()), []);

  const show = (ids: ReadonlyArray<string>) =>
    router.replace(`/comparar?${ids.map((id) => `id=${encodeURIComponent(id)}`).join("&")}`);

  function toggle(id: string, checked: boolean) {
    setError(null);
    show(checked ? [...selected, id] : selected.filter((other) => other !== id));
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    // Aceita o link público completo ou só o identificador.
    const id = /pub_[A-Za-z0-9_-]+/.exec(String(new FormData(form).get("link")))?.[0];
    if (!id) return setError("Cole o link de um resultado.");
    if (selected.length >= MAX) return setError("Retire um cenário antes de adicionar outro.");
    setError(null);
    form.reset();
    if (!selected.includes(id)) show([...selected, id]);
  }

  return (
    <section aria-label="Escolher cenários" className="space-y-3 rounded-lg border p-4 text-sm">
      {saved.length > 0 && (
        <fieldset>
          <legend className="font-semibold">Simulações deste navegador (até três)</legend>
          {saved.map((item) => (
            <label key={item.publicId} className="mt-1 flex items-center gap-2">
              <input type="checkbox" checked={selected.includes(item.publicId)}
                disabled={!selected.includes(item.publicId) && selected.length >= MAX}
                onChange={(e) => toggle(item.publicId, e.target.checked)} />
              {describe(item)}
            </label>
          ))}
        </fieldset>
      )}
      <form onSubmit={add} className="flex flex-wrap items-end gap-2">
        <label className="font-medium">
          Adicionar pelo link
          <input name="link" className="mt-1 block rounded-md border px-3 py-2" />
        </label>
        <button type="submit" className="rounded-md border px-4 py-2">Adicionar</button>
      </form>
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </section>
  );
}
