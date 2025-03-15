/**
 * TanStack Query hooks para consultar a API do SolarFlow.
 * São hooks de cliente ('use client') e devem ser usados apenas em componentes
 * interativos ou rotas renderizadas no cliente.
 */

import { useQuery } from "@tanstack/react-query";
import { listDistributors, type DistributorDto } from "./api";

/** Consulta distribuidoras por UF. Desabilitado quando não há UF informada. */
export function useDistributors(uf?: string) {
  return useQuery<DistributorDto[], Error>({
    queryKey: ["distributors", uf ?? ""],
    queryFn: () => listDistributors(uf),
    enabled: !!uf,
    staleTime: 1000 * 60 * 10,
  });
}
