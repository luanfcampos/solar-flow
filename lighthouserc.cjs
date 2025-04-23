/**
 * Lighthouse CI no perfil móvel padrão (CPU e rede simuladas), com orçamento
 * por rota. Exige a interface e a API já em execução. TBT é medida de
 * laboratório e não equivale ao INP de uso real.
 */

const web = process.env.WEB_URL ?? "http://localhost:3000";
const routes = ["/", "/simulacao", "/comparar", "/painel"];
if (process.env.LHCI_PUBLIC_ID) routes.push(`/resultado/${process.env.LHCI_PUBLIC_ID}`);

module.exports = {
  ci: {
    collect: { url: routes.map((route) => `${web}${route}`), numberOfRuns: 3 },
    // Tempos pela mediana das execuções. O JavaScript é o transferido
    // (comprimido), com folga de cerca de 10% sobre a base medida.
    assert: {
      assertMatrix: Object.entries({
        "/$": 145000,
        "/simulacao$": 155000,
        "/comparar$": 147000,
        "/painel$": 154000,
        "/resultado/.+": 149000,
      }).map(([pattern, scriptBytes]) => ({
        matchingUrlPattern: `^https?://[^/]+${pattern}`,
        assertions: {
          "largest-contentful-paint": ["error", { maxNumericValue: 2500, aggregationMethod: "median" }],
          "cumulative-layout-shift": ["error", { maxNumericValue: 0.1, aggregationMethod: "median" }],
          "total-blocking-time": ["error", { maxNumericValue: 200, aggregationMethod: "median" }],
          "resource-summary:script:size": ["error", { maxNumericValue: scriptBytes }],
        },
      })),
    },
    upload: { target: "filesystem", outputDir: ".lighthouseci/report" },
  },
};
