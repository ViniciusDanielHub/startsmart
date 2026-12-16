// Medição de cada troca do modo voz, do fim da fala do aluno até a Juju começar a falar.
//
// Marcas (cada uma só vale a primeira vez em cada troca):
//   fala-fim        última palavra que o microfone ouviu
//   envio           a frase foi mandada ao tutor (fala-fim → envio = a espera de silêncio)
//   ia-pedido       o pedido saiu para o modelo (fora da fila de conferência, etc.)
//   primeiro-token  o modelo começou a responder
//   primeira-frase  a primeira frase da resposta já está completa
//   resposta-pronta o modelo terminou
//   fala-pedida     o modo voz mandou falar
//   audio-inicio    o som começou a tocar de verdade
//
// Onde ver: no Chrome, aba Performance (as marcas "juju:…" aparecem em Timings); no console,
// uma linha por troca, a lista  jujuTempos  e a mediana  jujuResumo() . Sem cabo, abra a página com ?medir=1.
const ORDER = ["fala-fim", "envio", "ia-pedido", "primeiro-token", "primeira-frase", "resposta-pronta", "fala-pedida", "audio-inicio"];
const LABEL = {
  envio: "silêncio até enviar",
  "ia-pedido": "preparo do pedido",
  "primeiro-token": "IA: até o 1º token",
  "primeira-frase": "IA: até a 1ª frase",
  "resposta-pronta": "IA: resto da resposta",
  "fala-pedida": "até pedir a voz",
  "audio-inicio": "voz: gerar e começar a tocar",
};

let clock = () => globalThis.performance?.now?.() ?? Date.now();
let turn = null, count = 0, reporter = null;
const log = (globalThis.jujuTempos = []);

export const setClock = (fn) => { clock = fn; }; // só para testes
export const setReporter = (fn) => { reporter = fn; };
// A troca não vai chegar ao áudio (pausou, encerrou, o aluno falou de novo): descarta, para não misturar com a próxima.
export const cancel = () => { turn = null; };

function stamp(name, at) {
  try { performance.mark(`juju:${turn?.id}:${name}`, { startTime: at }); } catch { }
}

// Chamar quando a frase do aluno é enviada. "heardAt" = instante da última palavra ouvida.
export function begin(heardAt) {
  const now = clock();
  turn = { id: ++count, at: {} };
  turn.at["fala-fim"] = Math.min(heardAt ?? now, now);
  turn.at.envio = now;
  stamp("fala-fim", turn.at["fala-fim"]);
  stamp("envio", now);
}

export function mark(name, info) {
  if (!turn || name in turn.at) return;
  const at = (turn.at[name] = clock());
  stamp(name, at);
  if (name !== "audio-inicio") return;
  const done = turn;
  turn = null;
  finish(done, info);
}

function finish(t, info = {}) {
  const present = ORDER.filter((name) => name in t.at);
  const etapas = present.slice(1).map((name, i) => [LABEL[name], Math.round(t.at[name] - t.at[present[i]])]);
  const report = {
    troca: t.id, voz: info.voz ?? "?", cache: info.hit,
    total: Math.round(t.at["audio-inicio"] - t.at["fala-fim"]),
    aposEnvio: Math.round(t.at["audio-inicio"] - t.at.envio),
    etapas,
  };
  try {
    performance.measure(`juju:${t.id}:total`, { start: t.at["fala-fim"], end: t.at["audio-inicio"] });
    present.slice(1).forEach((name, i) => performance.measure(`juju:${t.id}:${name}`, { start: t.at[present[i]], end: t.at[name] }));
  } catch { }
  log.push(report);
  if (log.length > 50) log.shift();
  console.info(`[juju] ${line(report)}`);
  reporter?.(report);
}

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const line = (r) => `${seconds(r.total)} até ouvir a Juju (${r.etapas.map(([label, ms]) => `${label} ${ms}`).join(" · ")})`;

export function formatReport(r) {
  const cache = r.cache === undefined ? "" : r.cache ? ", áudio já adiantado" : ", áudio gerado na hora";
  return [`Troca ${r.troca}: ${seconds(r.total)} até ouvir a Juju (voz: ${r.voz}${cache})`,
    ...r.etapas.map(([label, ms]) => `  ${label}: ${ms} ms`)].join("\n");
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};

// Mediana de cada etapa nas últimas trocas (a média engana: um pico estraga).
export function resumo() {
  if (!log.length) return null;
  const byLabel = new Map();
  for (const r of log) for (const [label, ms] of r.etapas) byLabel.set(label, [...(byLabel.get(label) ?? []), ms]);
  return {
    trocas: log.length,
    total: median(log.map((r) => r.total)),
    etapas: Object.fromEntries([...byLabel].map(([label, values]) => [label, median(values)])),
  };
}
globalThis.jujuResumo = resumo;
