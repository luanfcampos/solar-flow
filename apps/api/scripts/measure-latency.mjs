/**
 * Mede a latência de POST /v1/simulations contra uma API em execução.
 * Uso: node scripts/measure-latency.mjs [total] [simultâneas]
 * Cada requisição grava uma simulação: use apenas em banco de desenvolvimento.
 * A API limita simulações por IP: inicie-a com SIMULATION_RATE_LIMIT_MAX_REQUESTS
 * maior que o total a enviar.
 */

const url = `${process.env.API_URL ?? "http://localhost:3333"}/v1/simulations`;
const total = Number(process.argv[2] ?? 500);
const concurrency = Number(process.argv[3] ?? 10);
const body = JSON.stringify({
  latitude: -20.7587,
  longitude: -42.8666,
  connectionType: "monofasico",
  monthlyConsumption: 350,
  roof: { azimuth: 0, tilt: 20 },
});

const times = { success: [], failure: [] };
let started = 0;

async function worker() {
  while (started++ < total) {
    const begin = performance.now();
    let ok = false;
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body });
      await res.arrayBuffer();
      ok = res.status === 201;
    } catch {
      // contado como falha
    }
    times[ok ? "success" : "failure"].push(performance.now() - begin);
  }
}

const percentile = (sorted, p) => sorted[Math.ceil((p / 100) * sorted.length) - 1];

const begin = performance.now();
await Promise.all(Array.from({ length: concurrency }, worker));
const seconds = (performance.now() - begin) / 1000;

console.log(`${total} requisições, ${concurrency} simultâneas, ${seconds.toFixed(1)} s`);
for (const [name, values] of Object.entries(times)) {
  values.sort((a, b) => a - b);
  console.log(
    name === "success" ? "acertos:" : "falhas:",
    values.length,
    ...(values.length
      ? [50, 95, 99].map((p) => `p${p}=${percentile(values, p).toFixed(0)}ms`)
      : []),
  );
}
if (times.failure.length > 0) process.exitCode = 1;
