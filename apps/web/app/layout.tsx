import type { Metadata } from "next";

import { DemoNotice } from "../components/demo-notice";
import { SentryInit } from "../components/sentry-init";
import { QueryProvider } from "../lib/query-provider";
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
      <body>
        <SentryInit />
        {process.env["NEXT_PUBLIC_DEMO"] === "1" && <DemoNotice />}
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
