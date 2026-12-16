// Pré-carrega a Juju por debaixo dos panos enquanto a pessoa navega no site.
// Quando ela abrir a página da Juju, o modelo de IA e a voz já estão guardados no navegador
// e só falta "acordar" tudo, em vez de baixar mais de 1 GB na frente do aluno.
//
// Para usar: <script type="module" src="./juju/preload.js"></script> em qualquer página do site.
// Nada aparece na tela, e qualquer falha é silenciosa (a Juju baixa sozinha, como antes).
import { MODELS, indicePadrao } from "./modelo.js";

// true: só pré-carrega para quem já está logado como aluno (visitantes não gastam internet à toa).
const SO_ALUNOS_LOGADOS = false;
const ESPERA = 4000;               // ms depois da página terminar de carregar
const SEM_SINAL = 5 * 60_000;      // sem nenhum sinal do download: desiste desta visita
const PAUSA_APOS_FALHA = 24 * 3600_000;

const lembrar = (k) => { try { return localStorage.getItem(`juju-precarga-${k}`); } catch { return null; } };
const guardar = (k, v) => { try { localStorage.setItem(`juju-precarga-${k}`, v); } catch { } };
const temCache = async (prefixo) => { try { return (await caches.keys()).some((n) => n.startsWith(prefixo)); } catch { return false; } };

// O worker vem de um "blob" quando os arquivos estão em outro domínio.
function iniciarWorker(arquivo) {
  const url = new URL(arquivo, import.meta.url).href;
  const origem = new URL(url).origin === location.origin
    ? url
    : URL.createObjectURL(new Blob([`import ${JSON.stringify(url)};`], { type: "text/javascript" }));
  return new Worker(origem, { type: "module" });
}

// Roda um worker até ele avisar que terminou (true) ou falhar/ficar mudo (false). Sempre o encerra no fim.
function rodar(arquivo, mensagem, sucesso) {
  return new Promise((resolve) => {
    let worker, timer;
    const fim = (ok) => { clearTimeout(timer); worker?.terminate(); resolve(ok); };
    const vigiar = () => { clearTimeout(timer); timer = setTimeout(() => fim(false), SEM_SINAL); };
    try { worker = iniciarWorker(arquivo); } catch { return resolve(false); }
    worker.onerror = (e) => { e.preventDefault(); fim(false); };
    worker.onmessage = ({ data }) => {
      vigiar();
      if (data.type === sucesso) fim(true);
      else if (data.type === "error") fim(false);
    };
    vigiar();
    if (mensagem) worker.postMessage(mensagem);
  });
}

// Deixa o código da Juju no cache do navegador (sem executar nada).
function aquecerCodigo() {
  const link = document.createElement("link");
  link.rel = "modulepreload";
  link.href = new URL("./tutor.js", import.meta.url).href;
  document.head.append(link);
}

async function etapas() {
  aquecerCodigo();

  // 1) Modelo de IA: baixa tudo para o cache do navegador e para antes de carregar na placa de vídeo.
  const modelo = MODELS[indicePadrao()]; // o mesmo que a Juju vai escolher
  if (!(lembrar("modelo") === modelo && await temCache("webllm"))) {
    if (!await rodar("./worker.js", { type: "prefetch", model: modelo }, "cached")) return guardar("falha", Date.now());
    guardar("modelo", modelo);
  }

  // 2) Voz (Kokoro): só depois do modelo, para uma coisa não disputar a internet com a outra.
  // Quem testa a voz na GPU (?kokoro=webgpu) baixa o modelo certo: o da GPU é outro arquivo.
  const gpu = (() => { try { return localStorage.getItem("tutor-kokoro-device") === "webgpu"; } catch { return false; } })();
  const marca = gpu ? "webgpu" : "1";
  if (!(lembrar("voz") === marca && await temCache("transformers"))) {
    if (await rodar(gpu ? "./kokoro-worker.js?device=webgpu" : "./kokoro-worker.js", null, "ready")) guardar("voz", marca);
  }
}

// Só uma aba por vez baixa; as outras não repetem o trabalho.
const comTrava = (fn) => navigator.locks
  ? navigator.locks.request("juju-precarga", { ifAvailable: true }, (trava) => trava && fn())
  : fn();

async function precarregar() {
  // Sem WebGPU a Juju não roda, então não adianta baixar nada.
  if (!window.isSecureContext || !navigator.gpu || !globalThis.Worker) return;
  // Respeita economia de dados, internet lenta e dados móveis (quando o navegador informa).
  const rede = navigator.connection;
  if (rede?.saveData || rede?.type === "cellular" || /^(slow-2g|2g|3g)$/.test(rede?.effectiveType ?? "")) return;
  // Na página da própria Juju, quem carrega é ela.
  if (new URLSearchParams(location.search).get("recurso") === "juju") return;
  // Falhou há pouco (sem espaço, sem internet...): não insiste.
  if (Date.now() - Number(lembrar("falha") ?? 0) < PAUSA_APOS_FALHA) return;
  if (SO_ALUNOS_LOGADOS && !(await fetch("/api/eu").then((r) => r.ok, () => false))) return;
  await comTrava(etapas);
}

// Espera a página terminar de carregar (o index.html é pesado) e o navegador ficar ocioso.
const aposCarregar = () => new Promise((ok) => {
  const seguir = () => setTimeout(ok, ESPERA);
  if (document.readyState === "complete") seguir();
  else addEventListener("load", seguir, { once: true });
});
aposCarregar().then(() => (window.requestIdleCallback ?? setTimeout)(() => precarregar().catch(() => { }), { timeout: 10_000 }));
