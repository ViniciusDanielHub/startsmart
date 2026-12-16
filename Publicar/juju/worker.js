// Roda a IA fora da thread da página, para a tela não travar.
const WEBLLM = "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm";

// Para adicionar um modelo, inclua uma linha aqui e em MODELS no tutor.js.
const MODELS = {
  "qwen3.5-4b": "Qwen3.5-4B",
  "qwen3.5-2b": "Qwen3.5-2B",
  "qwen3.5-0.8b": "Qwen3.5-0.8B",
  "llama-3.2-1b": "Llama-3.2-1B-Instruct", // reserva de outra família
};

const MAX_TOKENS = 350;
let generate = null; // (messages, onText) => Promise
let stop = () => {};

const progress = (text, percent) => postMessage({ type: "progress", text, percent });

async function hasF16() {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) throw new Error("Este navegador ou aparelho não oferece WebGPU.");
  return adapter.features.has("shader-f16");
}

// Janela anônima ou disco cheio: guarda o download só na memória, sem gravar nada.
function cacheInMemory() {
  const stores = new Map();
  const urlOf = (request) => new Request(request).url;
  caches.open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const files = stores.get(name);
    const put = async (request, response) => void files.set(urlOf(request), await response.arrayBuffer());
    return {
      put,
      async add(request) {
        const response = await fetch(request);
        if (!response.ok) throw new TypeError(`HTTP ${response.status} em ${response.url}`);
        await put(request, response);
      },
      async match(request) {
        const body = files.get(urlOf(request));
        return body && new Response(body);
      },
      keys: async () => [...files.keys()].map((url) => new Request(url)),
      delete: async (request) => files.delete(urlOf(request)),
    };
  };
  return () => stores.clear(); // libera a memória depois de carregar
}

// prefetch: só baixa para o cache do navegador e para antes de carregar na placa de vídeo.
async function load(name, discard, memory, prefetch) {
  const { CreateMLCEngine, deleteModelAllInfoInCache } = await import(WEBLLM);
  const variant = (await hasF16()) ? "q4f16_1" : "q4f32_1";
  const fullId = (key) => `${MODELS[key]}-${variant}-MLC`;
  // Apaga o download incompleto de outro modelo para abrir espaço.
  if (discard) await deleteModelAllInfoInCache(fullId(discard)).catch(() => {});
  const modelId = fullId(name);
  const release = memory ? cacheInMemory() : null;
  // A biblioteca conta de 0 a 100% duas vezes (baixar e preparar). Aqui vira uma barra só, que não volta.
  let downloaded = false;
  let shown = 0;
  let signaled = false;
  const engine = await CreateMLCEngine(modelId, {
    initProgressCallback: (p) => {
      const loading = p.text.startsWith("Loading model");
      if (p.text.startsWith("Fetching")) downloaded = true;
      // Tudo já está no cache (baixado agora ou antes): quem pediu só o download pode encerrar o worker.
      if (prefetch && loading) {
        if (!signaled) { signaled = true; postMessage({ type: "cached" }); }
        return;
      }
      const percent = loading ? (downloaded ? 90 + p.progress * 10 : p.progress * 100) : p.progress * 90;
      shown = Math.max(shown, percent);
      progress(`${loading ? "Preparando" : "Baixando"} o professor: ${Math.round(shown)}%`, shown);
    },
  });
  release?.();
  stop = () => engine.interruptGenerate();
  return async (messages, onText, maxTokens) => {
    const stream = await engine.chat.completions.create({
      messages,
      stream: true,
      max_tokens: maxTokens || MAX_TOKENS,
      temperature: 0.2,
      // Só os Qwen têm o modo de "pensar".
      ...(name.startsWith("qwen") && { extra_body: { enable_thinking: false } }),
    });
    for await (const chunk of stream) onText(chunk.choices[0]?.delta?.content ?? "");
  };
}

addEventListener("message", async ({ data }) => {
  try {
    if (data.type === "stop") return stop();
    if (data.type === "prefetch") {
      if (!MODELS[data.model]) throw new Error(`Modelo desconhecido: ${data.model}`);
      await load(data.model, undefined, false, true);
      postMessage({ type: "cached" });
    }
    if (data.type === "load") {
      if (!MODELS[data.model]) throw new Error(`Modelo desconhecido: ${data.model}`);
      generate = await load(data.model, data.discard, data.memory);
      postMessage({ type: "ready" });
    }
    if (data.type === "chat") {
      await generate(data.messages, (text) => postMessage({ type: "token", text }), data.maxTokens);
      postMessage({ type: "done" });
    }
  } catch (error) {
    postMessage({ type: "error", text: `${error.name}: ${error.message || error}` });
  }
});
