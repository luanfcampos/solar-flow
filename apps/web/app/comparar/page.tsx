/**
 * Página de comparação pública de cenários.
 * Aceita até três IDs públicos (UUID opaco) via query param `id`
 * (ex: /comparar?id=aaa&id=bbb) e não é indexada.
 */

import type { Metadata } from "next";
import { CompareView } from "../../components/compare-view";

export const metadata: Metadata = {
  title: "Comparar simulações | SolarFlow",
  robots: { index: false, follow: false },
};

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[] }>;
}) {
  const { id } = await searchParams;
  const ids = Array.isArray(id) ? id : id ? [id] : [];

  return <CompareView ids={ids.slice(0, 3)} />;
}
