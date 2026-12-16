// Voz neural em inglês (Kokoro). Enquanto o modelo não estiver pronto, ou se falhar,
// speakKokoro devolve false e quem chamou usa a voz do navegador.
const LIMIT = 12000; // espera máxima pela geração de um trecho

let worker = null, ready = false, broken = false, context = null, source = null;
let nextId = 0, current = null; // só existe uma fala por vez

function fail() {
  broken = true;
  ready = false;
  worker?.terminate();
  worker = null;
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
    else if (current?.id === data.id) play(data);
  };
}

function play({ samples, rate }) {
  const job = current;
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

// true = falou (ou foi interrompido); false = use a voz do navegador.
export function speakKokoro(text) {
  stopKokoro();
  if (!ready) return null;
  return new Promise((resolve) => {
    const job = current = {
      id: ++nextId,
      done(ok) {
        if (current !== job) return;
        clearTimeout(job.timer);
        current = null;
        resolve(ok);
      },
    };
    // Aparelho lento demais: desiste do Kokoro nesta visita.
    job.timer = setTimeout(fail, LIMIT);
    worker.postMessage({ id: job.id, text });
  });
}

export function stopKokoro() {
  const job = current;
  if (source) { source.onended = null; source.stop(); source = null; }
  job?.done(true);
}
