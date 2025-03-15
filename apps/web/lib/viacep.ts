/**
 * Consulta o ViaCEP (viacep.com.br) por um CEP brasileiro.
 * Retorna os dados do endereço ou null quando o CEP é inválido ou não encontrado.
 */

export interface ViaCepAddress {
  cep: string;
  logradouro: string;
  complemento: string;
  bairro: string;
  localidade: string;
  uf: string;
  ibge: string;
  erro?: boolean;
}

const VIACEP_BASE = "https://viacep.com.br/ws";

/** Remove máscara do CEP, deixando apenas dígitos. */
function normalizeCep(cep: string): string {
  return cep.replace(/\D/g, "");
}

/** Valida se o CEP tem 8 dígitos. */
export function isValidCep(cep: string): boolean {
  return normalizeCep(cep).length === 8;
}

/** Busca o endereço pelo CEP no ViaCEP. */
export async function lookupCep(cep: string): Promise<ViaCepAddress | null> {
  const cleaned = normalizeCep(cep);
  if (cleaned.length !== 8) {
    return null;
  }
  const res = await fetch(`${VIACEP_BASE}/${cleaned}/json/`, {
    cache: "no-store",
  });
  if (!res.ok) {
    return null;
  }
  const data = (await res.json()) as ViaCepAddress;
  if (data.erro) {
    return null;
  }
  return data;
}
