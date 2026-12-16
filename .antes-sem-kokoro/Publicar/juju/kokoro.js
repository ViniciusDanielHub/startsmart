// Voz neural em inglês (Kokoro). Enquanto o modelo não estiver pronto, ou se falhar,
// speakKokoro devolve false e quem chamou usa a voz do navegador.
const LIMIT = 12000; // máximo para GERAR um trecho, contado a partir de quando o worker começa a gerá-lo
const QUEUE_LIMIT = 30000; // máximo na fila antes de começar (um worker travado nunca começa)
const MAX_STRIKES = 2; // estouros seguidos até desistir do Kokoro nesta visita

let worker = null, ready = false, broken = false, context = null, source = null;
let nextId = 0, current = null; // só existe uma fala por vez
let strikes = 0; // estouros de tempo seguidos, sem nenhum trecho falado com sucesso no meio

// Qual processador gera a voz: "wasm" (CPU, padrão) ou "webgpu" (teste). Abra a página com
// ?kokoro=webgpu (ou ?kokoro=wasm para voltar); a escolha fica guardada neste navegador.
const KEY = "tutor-kokoro-device";
export function kokoroDevice() {
  try {
    const asked = new URLSearchParams(globalThis.location?.search ?? "").get("kokoro");
    if (asked === "webgpu" || asked === "wasm") localStorage.setItem(KEY, asked);
    return localStorage.getItem(KEY) === "webgpu" ? "webgpu" : "wasm";
  } catch { return "wasm"; }
}

// Medições para comparar CPU e GPU: no console, rode  kokoroStats  ou  await kokoroBench().
// cache: warmed = frases adiantadas enquanto a IA escrevia; hits/misses = frases faladas que já estavam
// pedidas (ou não); warmHits = acertos que vieram do adiantamento; wasted = adiantadas que ninguém falou.
export const stats = {
  device: null, loadMs: 0, warmMs: 0, timeouts: 0, speech: [],
  cache: { warmed: 0, hits: 0, warmHits: 0, misses: 0, wasted: 0, wastedMs: 0 },
};
globalThis.kokoroStats = stats;
const made = new Map(); // texto -> { id, ready } : áudios já pedidos (inclusive a próxima frase, adiantada)
const waiting = new Map(); // id -> função que recebe o áudio pronto

// Um trecho passou do limite: este usa a voz do navegador e o Kokoro continua valendo.
// Só desiste de vez depois de MAX_STRIKES estouros seguidos (um pico passageiro não derruba a voz boa).
function slow(job, item, text) {
  if (current !== job) return;
  stats.timeouts++;
  console.info(`[kokoro] trecho passou do limite (${++strikes}/${MAX_STRIKES}): "${text.slice(0, 40)}"`);
  if (strikes >= MAX_STRIKES) return fail();
  if (!item.started && !item.finished) { // ainda na fila: tira de lá para não atrasar o próximo
    if (made.get(text) === item) made.delete(text);
    waiting.delete(item.id);
    worker?.postMessage({ type: "cancel", ids: [item.id] });
  }
  job.done(false);
}

function fail() {
  if (!broken) console.info("[kokoro] indisponível nesta visita: usando a voz do navegador.");
  broken = true;
  ready = false;
  worker?.terminate();
  worker = null;
  made.clear();
  waiting.clear();
  current?.done(false);
}

// Chamar a partir de um toque: o iPhone só libera o áudio assim.
export function prepareKokoro() {
  if (broken || !globalThis.Worker || !globalThis.AudioContext) return;
  try {
    context ??= new AudioContext();
    context.resume().catch(() => { });
  } catch { return fail(); } // sem áudio neste aparelho: segue só com a voz do navegador
  if (worker) return;
  try {
    const url = new URL("./kokoro-worker.js", import.meta.url);
    if (kokoroDevice() === "webgpu") url.searchParams.set("device", "webgpu");
    // Em outro domínio, o worker precisa vir de um "blob".
    const script = url.origin === location.origin ? url
      : URL.createObjectURL(new Blob([`import ${JSON.stringify(url.href)};`], { type: "text/javascript" }));
    worker = new Worker(script, { type: "module" });
  } catch { return fail(); }
  worker.onerror = fail;
  worker.onmessageerror = fail;
  worker.onmessage = ({ data }) => {
    if (data.type === "ready") {
      ready = true;
      Object.assign(stats, { device: data.device, loadMs: data.loadMs, warmMs: data.warmMs });
      if (data.device) console.info(`[kokoro] pronto em ${data.device}: carregou em ${data.loadMs} ms, primeira geração ${data.warmMs} ms`);
    }
    else if (data.type === "error") fail();
    else if (data.type === "started") {
      for (const item of made.values()) if (item.id === data.id) { item.started = true; item.onstart?.(); }
    } else waiting.get(data.id)?.(data);
  };
}

function play(job, { samples, rate, ms, device }) {
  if (current !== job) return; // foi interrompido enquanto gerava
  clearTimeout(job.timer);
  if (context.state !== "running") return job.done(false); // áudio bloqueado
  try {
    const buffer = context.createBuffer(1, samples.length, rate);
    buffer.copyToChannel(samples, 0);
    source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.onended = () => job.done(true);
    source.start();
  } catch (error) {
    // O áudio não tocou (trecho vazio, contexto fechado...). O relógio deste trecho já foi desligado acima:
    // sem este "catch" a Juju ficava muda para sempre. Cai na hora para a voz do navegador.
    console.info("[kokoro] não consegui tocar o áudio; voz do navegador neste trecho:", error);
    if (source) source.onended = null;
    source = null;
    if (++strikes >= MAX_STRIKES) return fail(); // falhou de novo: este aparelho não toca o áudio do Kokoro
    return job.done(false);
  }
  // "wait" é o quanto o aluno esperou pelo áudio depois que a voz.js pediu a fala.
  stats.speech.push({ device: device ?? stats.device, chars: job.chars, hit: job.hit, gen: ms, wait: Math.round(performance.now() - job.t0), secs: +(samples.length / rate).toFixed(2) });
  strikes = 0; // falou com a voz neural: o aparelho dá conta
  job.onstart?.({ hit: job.hit }); // o som começou a tocar
}

// Pede o áudio de um trecho ao worker (uma só vez por texto).
// "warm" = adiantado, ainda sem garantia de que será falado: fica atrás de quem já espera o áudio.
function request(text, warm = false) {
  let item = made.get(text);
  if (!item) {
    const id = ++nextId;
    item = { id, warm, fromWarm: warm, finished: false, ms: 0 };
    // "finished" muda na hora em que o áudio chega (não numa promessa), para promote/settle saberem se ainda há o que pedir.
    item.ready = new Promise((resolve) => waiting.set(id, (data) => { item.finished = true; item.ms = data.ms ?? 0; resolve(data); }));
    made.set(text, item);
    // Guarda poucos áudios: o mais antigo sai quando passa do limite.
    if (made.size > 8) {
      const [oldText, old] = made.entries().next().value;
      made.delete(oldText);
      waiting.delete(old.id);
      if (!old.finished) worker.postMessage({ type: "cancel", ids: [old.id] });
    }
    try { worker.postMessage({ id, text, warm }); } catch (error) {
      made.delete(text); // pedido que não saiu não pode ficar na lista esperando para sempre
      waiting.delete(id);
      throw error;
    }
  }
  return item;
}

// Um adiantado que vai mesmo ser falado deixa de ser adiantado: passa na frente da fila.
function promote(item) {
  if (!item.warm) return;
  item.warm = false;
  if (!item.finished) worker?.postMessage({ type: "promote", id: item.id });
}

// true = falou (ou foi interrompido); false = use a voz do navegador.
// "next" é a frase seguinte: começa a gerar agora, enquanto esta toca, para não haver pausa entre as duas.
export function speakKokoro(text, next, onstart) {
  halt(); // para a fala atual, mas guarda o que já foi adiantado
  if (!ready) return null;
  const found = made.get(text);
  const { cache } = stats;
  if (found) { cache.hits++; if (found.fromWarm) cache.warmHits++; promote(found); } else cache.misses++;
  return new Promise((resolve) => {
    const job = current = {
      t0: performance.now(), chars: text.length, hit: Boolean(found), onstart,
      done(ok) {
        if (current !== job) return;
        clearTimeout(job.timer);
        current = null;
        resolve(ok);
      },
    };
    try {
      const item = request(text);
      // O relógio só corre de verdade depois que o worker começa a gerar este trecho.
      const arm = (ms) => { clearTimeout(job.timer); job.timer = setTimeout(() => slow(job, item, text), ms); };
      item.onstart = () => { if (current === job) arm(LIMIT); };
      arm(item.started || item.finished ? LIMIT : QUEUE_LIMIT);
      item.ready.then((data) => {
        if (made.get(text) === item) made.delete(text);
        waiting.delete(item.id);
        play(job, data);
      });
      if (next) request(next);
    } catch (error) {
      console.info("[kokoro] não consegui pedir o áudio; voz do navegador neste trecho:", error);
      job.done(false);
    }
  });
}

// Teste de velocidade: gera 3 frases seguidas, sem tocar, e devolve os tempos (ms) deste processador.
export async function kokoroBench() {
  if (!ready || !worker) return null;
  const texts = ["Hi, how are you doing today?", "I went to the market and bought some fresh bread.",
    "Could you tell me a little more about your plans for the weekend?"];
  const runs = [];
  for (const text of texts) {
    const item = request(text);
    const data = await item.ready;
    made.delete(text);
    waiting.delete(item.id);
    runs.push({ chars: text.length, gen: data.ms, secs: +(data.samples.length / data.rate).toFixed(2) });
  }
  const rest = runs.slice(1);
  return {
    device: stats.device, loadMs: stats.loadMs, warmMs: stats.warmMs, runs,
    avgGen: Math.round(rest.reduce((a, r) => a + r.gen, 0) / rest.length),
    realtime: +(rest.reduce((a, r) => a + r.secs, 0) / (rest.reduce((a, r) => a + r.gen, 0) / 1000)).toFixed(2), // >1 = gera mais rápido que fala
  };
}
globalThis.kokoroBench = kokoroBench;

// Para o que está tocando, sem descartar os áudios já pedidos.
function halt() {
  const job = current;
  if (source) { source.onended = null; source.stop(); source = null; }
  job?.done(true);
}

// Começa a gerar o áudio de uma frase que ainda vai ser falada (se o Kokoro já estiver pronto).
export function warmKokoro(text) {
  if (!ready || !worker || !text) return;
  if (!made.has(text)) stats.cache.warmed++;
  request(text, true);
}

export const kokoroReady = () => ready && Boolean(worker);

// A resposta final saiu: "spoken" são as frases que serão mesmo faladas. Os adiantados que ficaram
// de fora (o texto final mudou) saem da fila do worker, para não atrasar os que valem.
export function settleKokoro(spoken) {
  if (!worker) return;
  const keep = new Set(spoken);
  const drop = [];
  for (const [text, item] of made) {
    if (!item.warm) continue;
    if (keep.has(text)) { promote(item); continue; }
    made.delete(text);
    waiting.delete(item.id);
    drop.push(item.id);
    stats.cache.wasted++;
    if (item.finished) stats.cache.wastedMs += item.ms; // já tinha sido gerado: tempo perdido
  }
  if (drop.length) worker.postMessage({ type: "cancel", ids: drop });
  const c = stats.cache;
  if (c.warmed || c.hits || c.misses) console.info(`[kokoro] cache: ${c.hits} acertos (${c.warmHits} adiantados), ${c.misses} erros, ${c.wasted} adiantados perdidos (${c.wastedMs} ms)`);
}

export function stopKokoro() {
  halt(); // os áudios já pedidos ficam guardados: a próxima fala pode aproveitá-los
}
