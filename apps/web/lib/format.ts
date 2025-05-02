/**
 * Formatação brasileira dos valores que a API devolve como texto. Os
 * formatadores são reaproveitados: criar um por célula pesa nas tabelas.
 */

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const decimals = new Map<number, Intl.NumberFormat>();

export function num(value: string | number, digits = 2): string {
  let format = decimals.get(digits);
  if (!format) {
    format = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: digits });
    decimals.set(digits, format);
  }
  return format.format(Number(value));
}

export const brl = (value: string | number): string => currency.format(Number(value));
