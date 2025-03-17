/**
 * Página do simulador - passo de localização.
 * Combina busca de CEP, mapa sob demanda e seleção de distribuidora.
 * Não guarda contato: apenas localização, distribuidora e geometria inicial.
 */

"use client";

import { useCallback, useState } from "react";
import type { ViaCepAddress } from "../../lib/viacep";
import { CepLookup } from "../../components/cep-lookup";
import { Map } from "../../components/map";
import { DistributorSelect } from "../../components/distributor-select";

/** Centro de Viçosa, MG, usado como aproximação quando não há coordenadas. */
const VICOSA_LAT = -20.7587;
const VICOSA_LON = -42.8666;

export default function SimulacaoPage() {
  const [uf, setUf] = useState<string>("");
  const [distributor, setDistributor] = useState<{ id: string; name: string; uf: string; codeANEEL: string } | null>(
    null,
  );
  const [latitude, setLatitude] = useState(VICOSA_LAT);
  const [longitude, setLongitude] = useState(VICOSA_LON);

  const handleAddressFound = useCallback((address: ViaCepAddress) => {
    setUf(address.uf);
  }, []);

  const handleDistributorChange = useCallback(
    (d: { id: string; name: string; uf: string; codeANEEL: string } | null) => {
      setDistributor(d);
    },
    [],
  );

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-6">
      <h1 className="text-2xl font-bold">Simular energia solar</h1>
      <p className="text-slate-600">
        Informe a localização e a distribuidora para dimensionar o sistema.
      </p>

      <section className="border rounded-lg p-4 bg-slate-50">
        <h2 className="text-sm font-bold mb-3">1. Localização</h2>
        <CepLookup onAddressFound={handleAddressFound} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
          <div>
            <label htmlFor="latitude" className="text-xs font-medium block mb-1">
              Latitude
            </label>
            <input
              id="latitude"
              type="number"
              step="any"
              value={latitude.toFixed(4)}
              onChange={(e) => setLatitude(parseFloat(e.target.value) || VICOSA_LAT)}
              className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor="longitude" className="text-xs font-medium block mb-1">
              Longitude
            </label>
            <input
              id="longitude"
              type="number"
              step="any"
              value={longitude.toFixed(4)}
              onChange={(e) => setLongitude(parseFloat(e.target.value) || VICOSA_LON)}
              className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <Map latitude={latitude} longitude={longitude} label="Local selecionado" />
      </section>

      <section className="border rounded-lg p-4 bg-slate-50">
        <h2 className="text-sm font-bold mb-3">2. Distribuidora</h2>
        <p className="text-sm text-slate-600 mb-2">
          UF identificada:{uf ? ` <strong>{uf}</strong>` : " aguardando CEP..."}
        </p>
        <DistributorSelect uf={uf || undefined} onChange={handleDistributorChange} />
        {distributor && (
          <p className="mt-2 text-sm text-green-700">
            Selecionada: {distributor.codeANEEL} - {distributor.name}
          </p>
        )}
      </section>

      <section className="border rounded-lg p-4 bg-blue-50">
        <h2 className="text-sm font-bold mb-3">3. Próximo passo</h2>
        <p className="text-sm text-blue-800 mb-3">
          Informe o consumo médio e a geometria do telhado para ver o
          dimensionamento (próxima etapa).
        </p>
        <button
          disabled={!uf || !distributor}
          className="px-4 py-2 text-sm rounded-md bg-blue-600 text-white disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Continuar para consumo e telhado
        </button>
      </section>
    </main>
  );
}
