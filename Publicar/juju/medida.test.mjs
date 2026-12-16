import assert from "node:assert";
import { test } from "node:test";
import { begin, mark, cancel, setClock, setReporter, formatReport, resumo } from "./medida.js";

globalThis.console.info = () => { };
let now = 0;
setClock(() => now);
const at = (t, name, info) => { now = t; mark(name, info); };

test("calcula cada etapa entre as marcas e o total desde o fim da fala", () => {
  let got;
  setReporter((r) => { got = r; });
  now = 1600; begin(1000); // a última palavra foi ouvida em 1000 ms; enviou em 1600
  at(1650, "ia-pedido");
  at(1950, "primeiro-token");
  at(2300, "primeira-frase");
  at(2500, "resposta-pronta");
  at(2510, "fala-pedida");
  at(3000, "audio-inicio", { voz: "Kokoro", hit: true });
  assert.equal(got.total, 2000);
  assert.equal(got.aposEnvio, 1400);
  assert.deepEqual(got.etapas, [
    ["silêncio até enviar", 600], ["preparo do pedido", 50], ["IA: até o 1º token", 300], ["IA: até a 1ª frase", 350],
    ["IA: resto da resposta", 200], ["até pedir a voz", 10], ["voz: gerar e começar a tocar", 490],
  ]);
  assert.equal(got.voz, "Kokoro");
  assert.match(formatReport(got), /2\.0 s até ouvir a Juju \(voz: Kokoro, áudio já adiantado\)/);
});

test("marca repetida, marca sem troca e marca depois do fim são ignoradas", () => {
  let reports = 0;
  setReporter(() => { reports++; });
  at(5000, "primeiro-token"); // sem troca aberta
  now = 5100; begin(5050);
  at(5200, "ia-pedido");
  at(9999, "ia-pedido"); // repetida: vale a primeira
  at(5300, "audio-inicio", { voz: "navegador" });
  at(5400, "audio-inicio", { voz: "navegador" }); // a troca já terminou
  assert.equal(reports, 1);
});

test("etapa que não aconteceu é somada à seguinte; troca cancelada não gera relatório", () => {
  let got, reports = 0;
  setReporter((r) => { got = r; reports++; });
  now = 6000; begin(5900); // 100 ms de silêncio contado desde a última palavra
  at(6400, "primeiro-token"); // sem ia-pedido nem primeira-frase
  at(6900, "audio-inicio", { voz: "navegador" });
  assert.deepEqual(got.etapas.map(([l]) => l), ["silêncio até enviar", "IA: até o 1º token", "voz: gerar e começar a tocar"]);
  assert.equal(got.etapas[1][1], 400);
  assert.equal(got.cache, undefined);

  now = 7000; begin(7000);
  cancel();
  at(7500, "audio-inicio");
  assert.equal(reports, 1);
});

test("resumo usa a mediana, que não se deixa enganar por um pico", () => {
  setReporter(null);
  for (const total of [900, 1000, 8000]) {
    now = 10000; begin(10000 - 100);
    at(10000 + total, "audio-inicio", { voz: "Kokoro" });
  }
  const r = resumo();
  assert.ok(r.trocas >= 3);
  assert.equal(globalThis.jujuTempos.at(-1).total, 8100);
  assert.equal(globalThis.jujuResumo, resumo);
});
