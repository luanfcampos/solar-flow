/** Formatação brasileira dos valores que a API devolve como texto. */

export const num = (value: string | number, digits = 2): string =>
  Number(value).toLocaleString("pt-BR", { maximumFractionDigits: digits });

export const brl = (value: string | number): string =>
  Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
