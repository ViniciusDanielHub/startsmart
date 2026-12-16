// Voz neural em inglês (Kokoro). Enquanto o modelo não estiver pronto, ou se falhar,
// speakKokoro devolve false e quem chamou usa a voz do navegador.
const LIMIT = 12000; // espera máxima pela geração de um trecho

let worker = null, ready = false, broken = false, context = null, source = null;
let nextId = 0, current = null; // só existe uma fala por vez
const made = new Map(); // texto -> { id, ready } : áudios já pedidos (inclusive a próxima frase, adiantada)
const waiting = new Map(); // id -> função que recebe o áudio pronto

function fail() {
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
  context ??= new AudioContext();
  context.resume().catch(() => { });
  if (worker) return;
  try {
    const url = new URL("./kokoro-worker.js", import.meta.url);
    // Em outro domínio, o worker precisa vir de um "blob".
    const script = url.origin === location.origin ? url
      : URL.createObjectURL(new Blob([`import ${JSON.stringify(url.href)};`], { type: "text/javascript" }));
    worker = new Worker(script, { type: "module" });
  } catch { return fail(); }
  worker.onerror = fail;
  worker.onmessage = ({ data }) => {
    if (data.type === "ready") ready = true;
    else if (data.type === "error") fail();
    else waiting.get(data.id)?.(data);
  };
}

function play(job, { samples, rate }) {
  if (current !== job) return; // foi interrompido enquanto gerava
  clearTimeout(job.timer);
  if (context.state !== "running") return job.done(false); // áudio bloqueado
  const buffer = context.createBuffer(1, samples.length, rate);
  buffer.copyToChannel(samples, 0);
  source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.onended = () => job.done(true);
  source.start();
}

// Pede o áudio de um trecho ao worker (uma só vez por texto).
function request(text) {
  let item = made.get(text);
  if (!item) {
    const id = ++nextId;
    item = { id, ready: new Promise((resolve) => waiting.set(id, resolve)) };
    made.set(text, item);
    // Guarda poucos áudios: o mais antigo sai quando passa do limite.
    if (made.size > 8) {
      const [oldText, old] = made.entries().next().value;
      made.delete(oldText);
      waiting.delete(old.id);
    }
    worker.postMessage({ id, text });
  }
  return item;
}

// true = falou (ou foi interrompido); false = use a voz do navegador.
// "next" é a frase seguinte: começa a gerar agora, enquanto esta toca, para não haver pausa entre as duas.
export function speakKokoro(text, next) {
  halt(); // para a fala atual, mas guarda o que já foi adiantado
  if (!ready) return null;
  return new Promise((resolve) => {
    const job = current = {
      done(ok) {
        if (current !== job) return;
        clearTimeout(job.timer);
        current = null;
        resolve(ok);
      },
    };
    // Aparelho lento demais: desiste do Kokoro nesta visita.
    job.timer = setTimeout(fail, LIMIT);
    const item = request(text);
    item.ready.then((data) => {
      made.delete(text);
      waiting.delete(item.id);
      play(job, data);
    });
    if (next) request(next);
  });
}

// Para o que está tocando, sem descartar os áudios já pedidos.
function halt() {
  const job = current;
  if (source) { source.onended = null; source.stop(); source = null; }
  job?.done(true);
}

// Começa a gerar o áudio de uma frase que ainda vai ser falada (se o Kokoro já estiver pronto).
export function warmKokoro(text) {
  if (ready && worker && text) request(text);
}

export function stopKokoro() {
  halt(); // os áudios já pedidos ficam guardados: a próxima fala pode aproveitá-los
}
