import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "SolarFlow - Simulador Fotovoltaico",
  description:
    "Simulador fotovoltaico brasileiro para residências e pequenos comércios do grupo B. Estimativa educacional.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
