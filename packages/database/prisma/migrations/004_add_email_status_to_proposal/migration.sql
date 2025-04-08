-- Registra a entrega do e-mail separadamente da geração do PDF, para que um
-- reprocessamento não reenvie mensagens já confirmadas ou de resultado incerto.

ALTER TABLE "Proposal" ADD COLUMN "emailStatus" TEXT NOT NULL DEFAULT 'pending';
