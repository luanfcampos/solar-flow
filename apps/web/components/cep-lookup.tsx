/**
 * Campo de CEP com busca no ViaCEP.
 * Exibe o endereço encontrado e a UF para seleção da distribuidora.
 * É um componente de cliente porque usa estado e efeito de busca.
 */

"use client";

import { useCallback, useState } from "react";
import { isValidCep, lookupCep, type ViaCepAddress } from "../lib/viacep";

interface CepLookupProps {
  /** CEP preenchido (com ou sem máscara) */
  cep?: string;
  /** Disparado quando um endereço é encontrado com sucesso */
  onAddressFound?: (address: ViaCepAddress) => void;
  /** Disparado quando a busca falha ou o CEP é inválido */
  onError?: (message: string) => void;
}

export function CepLookup({
  cep: initialCep,
  onAddressFound,
  onError,
}: CepLookupProps) {
  const [cep, setCep] = useState(initialCep ?? "");
  const [address, setAddress] = useState<ViaCepAddress | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formatCep = useCallback((value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 8);
    if (digits.length <= 5) {
      return digits;
    }
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }, []);

  const handleCepChange = useCallback(
    (next: string) => {
      setCep(formatCep(next));
      setAddress(null);
      setError(null);
    },
    [formatCep]
  );

  const handleLookup = useCallback(async () => {
    const cleaned = cep.replace(/\D/g, "");
    if (!isValidCep(cep)) {
      const msg = "CEP inválido. Informe os 8 dígitos.";
      setError(msg);
      onError?.(msg);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const found = await lookupCep(cleaned);
      if (!found) {
        const msg = "CEP não encontrado no ViaCEP.";
        setError(msg);
        onError?.(msg);
        return;
      }
      setAddress(found);
      onAddressFound?.(found);
    } catch {
      const msg = "Falha ao consultar o ViaCEP. Tente novamente.";
      setError(msg);
      onError?.(msg);
    } finally {
      setLoading(false);
    }
  }, [cep, isValidCep, lookupCep, onAddressFound, onError]);

  return (
    <section className="mt-4 space-y-3">
      <label htmlFor="cep-input" className="text-sm font-medium">
        CEP
      </label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          id="cep-input"
          type="text"
          value={cep}
          onChange={(e) => handleCepChange(e.target.value)}
          placeholder="00000-000"
          maxLength={9}
          className="flex-1 border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          disabled={loading}
        />
        <button
          onClick={() => {
            void handleLookup();
          }}
          disabled={loading || !isValidCep(cep)}
          className="px-4 py-2 text-sm rounded-md bg-blue-600 text-white disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {loading ? "Buscando..." : "Buscar"}
        </button>
      </div>
      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
      {address && (
        <div className="p-3 rounded-md bg-green-50 border border-green-200">
          <p className="text-sm font-medium">{address.logradouro}</p>
          <p className="text-sm">
            {address.bairro}, {address.localidade} - {address.uf} ({address.cep})
          </p>
        </div>
      )}
    </section>
  );
}
