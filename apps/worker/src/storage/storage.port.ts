/**
 * Porta de armazenamento de arquivos de proposta.
 * Mantém os arquivos privados: nunca expõe bucket público nem usa a chave do
 * objeto como mecanismo de autorização.
 */

export interface StoragePort {
  upload(key: string, buffer: Buffer, contentType: string): Promise<{ key: string; path: string }>;
  getSignedUrl(key: string, expiresInSeconds: number): Promise<string>;
}
