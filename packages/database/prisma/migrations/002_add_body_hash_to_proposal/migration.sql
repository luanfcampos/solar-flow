-- Migration: 002_add_body_hash_to_proposal
-- Adiciona coluna bodyHash à Proposal para suportar idempotência de corpo:
-- mesma idempotencyKey + mesmo bodyHash reproduz o pedido; body diferente falha.

ALTER TABLE "Proposal" ADD COLUMN "bodyHash" TEXT;
