/** Linhas no formato do atlas, com valores fictícios. */

import { describe, expect, it } from "vitest";
import { parseLabrenCsv } from "../src/labren-csv";

const header = "ID;UF;LON;LAT;ANNUAL;JAN;FEB;MAR;APR;MAY;JUN;JUL;AUG;SEP;OCT;NOV;DEC";
const row = "1;Fictício;-42.8500;-20.7500;5000;5400;5300;5200;5100;5000;4900;4800;4700;4600;4500;4400;4300";

describe("parseLabrenCsv", () => {
  it("lê as coordenadas e converte Wh em kWh", () => {
    const [point] = parseLabrenCsv(`${header}\r\n${row}\r\n`);
    expect(point).toMatchObject({ latitude: -20.75, longitude: -42.85, jan: 5.4, dec: 4.3 });
  });

  it("recusa arquivo sem as colunas ou com valor fora da faixa", () => {
    expect(() => parseLabrenCsv("a;b\n1;2")).toThrow("Coluna");
    expect(() => parseLabrenCsv(`${header}\n${row.replace("5400", "5.4")}`)).toThrow("Linha 2");
  });
});
