// Roda fora da página para a tela não travar enquanto o áudio é gerado.
import { KokoroTTS } from "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js";

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
// "?device=webgpu" na URL do worker liga o teste na placa de vídeo. O padrão continua sendo o WASM (CPU).
let device = new URL(import.meta.url).searchParams.get("device") === "webgpu" ? "webgpu" : "wasm";

// Na GPU o q8 não é aceito (cai de volta para a CPU), então ela usa o modelo fp32, bem maior para baixar.
const load = (where) => KokoroTTS.from_pretrained(MODEL,
  where === "webgpu" ? { dtype: "fp32", device: "webgpu" } : { dtype: "q8", device: "wasm" });

const started = performance.now();
let loading = load(device).catch((error) => {
  if (device === "wasm") throw error;
  device = "wasm"; // sem WebGPU para a voz: volta para a CPU em vez de ficar sem voz
  return load("wasm");
});

// A primeira geração é a mais lenta: faz uma curta, sem tocar, antes de avisar que está pronto.
let loadMs = 0, warmMs = 0;
loading
  .then(async (tts) => {
    loadMs = Math.round(performance.now() - started);
    const t = performance.now();
    await tts.generate("Hello.", { voice: "af_heart" }).catch(() => { });
    warmMs = Math.round(performance.now() - t);
  })
  .then(() => postMessage({ type: "ready", device, loadMs, warmMs }), () => postMessage({ type: "error" }));

async function generate(text) {
  const tts = await loading;
  const t = performance.now();
  const { audio, sampling_rate: rate } = await tts.generate(text, { voice: "af_heart", speed: 0.95 });
  return { audio, rate, ms: Math.round(performance.now() - t) };
}

// Um pedido por vez. Quem já está esperando o áudio passa na frente dos adiantados (warm),
// e a página pode cancelar os adiantados que não serão mais falados.
const pending = [];
let busy = false;

async function pump() {
  if (busy) return;
  busy = true;
  while (pending.length) {
    const first = pending.findIndex((job) => !job.warm);
    const [job] = pending.splice(first < 0 ? 0 : first, 1);
    postMessage({ type: "started", id: job.id }); // a página só conta o limite de tempo a partir daqui, não da fila
    try {
      let out;
      try { out = await generate(job.text); } catch (error) {
        if (device !== "webgpu") throw error;
        // A GPU falhou no meio da conversa (ex.: o LLM tomou a memória): refaz na CPU.
        device = "wasm";
        loading = load("wasm");
        out = await generate(job.text);
      }
      postMessage({ id: job.id, samples: out.audio, rate: out.rate, ms: out.ms, device }, [out.audio.buffer]);
    } catch {
      postMessage({ type: "error" });
    }
  }
  busy = false;
}

onmessage = ({ data }) => {
  if (data.type === "cancel") {
    for (const id of data.ids) {
      const at = pending.findIndex((job) => job.id === id);
      if (at >= 0) pending.splice(at, 1);
    }
  } else if (data.type === "promote") {
    const job = pending.find((j) => j.id === data.id);
    if (job) job.warm = false;
  } else {
    pending.push(data);
    pump();
  }
};
