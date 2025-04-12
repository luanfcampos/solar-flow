import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacidade | SolarFlow" };

export default function PrivacyPage() {
  return (
    <main className="max-w-3xl mx-auto p-4 space-y-4 text-slate-700">
      <h1 className="text-2xl font-bold">Política de privacidade</h1>
      <p>
        Esta é uma demonstração para uso local com dados fictícios. A política deve ser
        revisada antes de qualquer uso real.
      </p>
      <h2 className="text-lg font-bold">Dados coletados</h2>
      <p>
        A simulação usa localização, consumo e dados do telhado. Nome, e-mail e telefone
        só são pedidos na solicitação de proposta, com o seu consentimento. O rascunho
        salvo no navegador não inclui dados de contato.
      </p>
      <h2 className="text-lg font-bold">Finalidade</h2>
      <p>Os dados de contato servem para gerar a proposta, enviá-la e acompanhar o pedido.</p>
      <h2 className="text-lg font-bold">Retenção</h2>
      <p>
        Pedidos com mais de doze meses são excluídos, junto com a proposta em PDF e os
        registros locais de envio. Esse prazo é uma regra desta demonstração.
      </p>
      <h2 className="text-lg font-bold">Compartilhamento</h2>
      <p>
        No modo demo nada é enviado para fora. Em uma instalação configurada com serviços
        externos, o armazenamento e o envio de e-mail passam pela AWS e a verificação
        contra abuso pela Cloudflare.
      </p>
      <h2 className="text-lg font-bold">Revogação e exclusão</h2>
      <p>
        Para revogar o consentimento ou pedir a exclusão dos seus dados, fale com a
        instaladora responsável pela instalação que recebeu o pedido.
      </p>
      <p>
        <Link href="/" className="text-blue-700 underline">
          Voltar ao início
        </Link>
      </p>
    </main>
  );
}
