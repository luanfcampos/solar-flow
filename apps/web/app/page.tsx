import Link from "next/link";

export default function HomePage() {
  return (
    <main className="max-w-4xl mx-auto p-4">
      <h1 className="text-2xl font-bold">SolarFlow</h1>
      <p className="mt-2">
        Simulador fotovoltaico brasileiro para residências e pequenos comércios do grupo B.
      </p>
      <p className="mt-4">
        <Link
          href="/simulacao"
          className="inline-block px-4 py-2 text-sm rounded-md bg-blue-700 text-white hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          Simular energia solar
        </Link>
      </p>
      <p className="mt-4 text-xs text-slate-600">
        Irradiação solar: INPE/LABREN, Atlas Brasileiro de Energia Solar, 2ª edição.
        Tarifas: ANEEL, dados abertos.
      </p>
      <p className="mt-4 text-sm">
        <Link href="/privacidade" className="text-blue-700 underline">
          Política de privacidade
        </Link>
      </p>
    </main>
  );
}
