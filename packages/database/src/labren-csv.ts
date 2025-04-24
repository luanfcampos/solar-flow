/**
 * Leitor do CSV "global horizontal" do Atlas Brasileiro de Energia Solar
 * (INPE/LABREN): campos separados por ponto e vírgula, coordenadas em graus e
 * irradiação em Wh/m²/dia, convertida aqui para kWh/m²/dia.
 *
 * O arquivo é baixado pelo usuário em https://labren.ccst.inpe.br/atlas_2017.html
 * e não é redistribuído com o projeto.
 */

import type { LabrenMonthlyRecord } from "./irradiance-importer";

export const LABREN_SOURCE =
  "INPE/LABREN, Atlas Brasileiro de Energia Solar, 2ª edição (global horizontal)";
export const LABREN_VERSION = "2017";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export function parseLabrenCsv(content: string): LabrenMonthlyRecord[] {
  const [header, ...lines] = content.split(/\r?\n/).filter((line) => line.trim());
  const columns = (header ?? "").split(";");
  const index = (name: string): number => {
    const position = columns.indexOf(name);
    if (position < 0) throw new Error(`Coluna ${name} ausente: não é o CSV do atlas`);
    return position;
  };
  const lat = index("LAT");
  const lon = index("LON");
  const months = MONTHS.map(index);

  return lines.map((line, row) => {
    const values = line.split(";");
    const read = (position: number, min: number, max: number): number => {
      const value = Number(values[position]);
      if (values[position]?.trim() === "" || !(value >= min && value <= max)) {
        throw new Error(`Linha ${row + 2}: valor inválido "${values[position] ?? ""}"`);
      }
      return value;
    };
    const [jan, feb, mar, apr, may, jun, jul, aug, sep, oct, nov, dec] = months.map(
      (position) => read(position, 500, 12000) / 1000,
    ) as [number, number, number, number, number, number, number, number, number, number, number, number];

    return {
      latitude: read(lat, -34, 6),
      longitude: read(lon, -75, -28),
      jan, feb, mar, apr, may, jun, jul, aug, sep, oct, nov, dec,
    };
  });
}
