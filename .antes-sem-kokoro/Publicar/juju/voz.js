// Modo de voz contínuo: ouve, envia, lê a resposta em voz alta e volta a ouvir.
import { bestVoice } from "./voz-escolha.js";
import { begin, cancel, formatReport, mark, setReporter } from "./medida.js";
import { kokoroReady, prepareKokoro, settleKokoro, speakKokoro, stopKokoro, warmKokoro } from "./kokoro.js";

// Quanto esperar em silêncio antes de enviar (ms). Ajuste aqui depois de testar com alunos reais.
const SILENCE = 1000; // frase fechada pelo navegador, sem sinal claro de que acabou
const HESITATION = 2000; // frase ainda aberta: dá mais tempo para o aluno pensar
const QUICK = 600; // frase fechada e terminada em . ! ?
const LIKELY_DONE = 800; // frase fechada, sem pontuação, com 3+ palavras e sem cara de interrompida
const HANGING = 1800; // frase fechada, mas termina em "and", "because", "I", vírgula...
const HANGING_OPEN = 2600; // frase aberta e interrompida no meio

// Palavras que, no fim da fala, indicam que o aluno ainda vai continuar.
const OPEN_WORDS = {
  en: "and but or so because if when while that which who what where how to of in on at for with from by about the a an my your his her our their this these i i'm i'd i'll i've me we you he she they it is am are was were be have has had do does did will would can could should want like need going not also then than um uh er hmm well maybe".split(" "),
  es: "y e o u pero porque que si cuando mientras como donde con de del en a al por para el la los las un una mi tu su yo me no es soy estoy tengo quiero eh pues este".split(" "),
  fr: "et ou mais parce que qu si quand pendant comme où avec de du des en à au aux pour dans le la les l un une mon ma mes ton ta son je j j'ai j'aime c'est tu il elle on nous vous suis ai veux ne euh ben".split(" "),
  it: "e o ma perché che se quando mentre come dove con di del della in a al per il lo la i gli le un una mio mia io mi non è sono ho voglio ehm allora".split(" "),
};

// Decide quanto esperar antes de enviar, olhando o fim da frase ouvida.
export function waitBefore(text, isFinal, lang = "en") {
  const clean = text.trim().replace(/’/g, "'");
  const words = clean.toLowerCase().split(/\s+/).filter(Boolean);
  const last = (words.at(-1) ?? "").replace(/^[("“]+|[.!?…,;:)"”]+$/g, "");
  const open = OPEN_WORDS[lang] ?? OPEN_WORDS.en;
  const hanging = /[,;:]$|\.\.\.$|…$/.test(clean) || open.includes(last);
  if (hanging) return isFinal ? HANGING : HANGING_OPEN;
  if (!isFinal) return HESITATION;
  if (/[.!?]$/.test(clean)) return QUICK;
  return words.length >= 3 ? LIKELY_DONE : SILENCE;
}

// No Android, cada resultado pode repetir o anterior ("I", "I am", "I am fine").
export function joinResults(transcripts, cumulative) {
  return transcripts.reduce((all, raw) => {
    const part = raw.trim();
    if (cumulative && all && part.toLowerCase().startsWith(all.toLowerCase())) return part;
    return `${all} ${part}`.trim();
  }, "");
}

// Uma frase por vez, e frases longas em pedaços: o Chrome corta falas compridas.
export function splitSpeech(text, max = 180) {
  const clean = text.replace(/[✅💡🌐*]/gu, "").replace(/\s+/g, " ").trim();
  return clean.split(/(?<=[.!?…])\s+/).flatMap((sentence) => {
    const parts = [];
    let rest = sentence;
    while (rest.length > max) {
      const head = rest.slice(0, max);
      let cut = Math.max(head.lastIndexOf(", "), head.lastIndexOf("; "), head.lastIndexOf(": ")) + 1;
      if (cut < max / 3) cut = head.lastIndexOf(" ");
      if (cut <= 0) cut = max;
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    return [...parts, rest];
  }).filter(Boolean);
}

const CSS = `
.modes{display:flex;gap:4px;justify-content:center;padding:8px}
.modes button{min-width:96px}
.modes button[aria-selected=true]{background:var(--brand);border-color:var(--brand);color:var(--on-brand);font-weight:700}
.chat.voicing>.log,.chat.voicing>.hint,.chat.voicing>form{display:none!important}
.voice{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;gap:14px;padding:12px 20px 20px;text-align:center}
.orb{flex:none;width:min(180px,45cqi);aspect-ratio:1;margin-top:auto;padding:6px;border-radius:50%;border:4px solid var(--line);background:var(--card);transition:border-color .2s,box-shadow .2s}
.orb img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}
.voice[data-state=listening] .orb{border-color:var(--brand);animation:breathe 2s ease-in-out infinite}
.voice[data-state=thinking] .orb{border-style:dashed;border-color:var(--muted)}
.voice[data-state=speaking] .orb{border-color:var(--brand);animation:breathe .7s ease-in-out infinite}
@keyframes breathe{50%{transform:scale(1.05);box-shadow:0 0 0 16px color-mix(in srgb,var(--brand) 22%,transparent)}}
@media (prefers-reduced-motion:reduce){.voice .orb{animation:none!important}}
.voice-status{font-weight:700}
.caption{width:100%;max-width:520px;max-height:35%;overflow-y:auto;color:var(--muted);white-space:pre-line}
.voice-actions{margin-top:auto;display:flex;gap:10px}
.medida{margin:0;max-width:520px;font:12px/1.5 ui-monospace,monospace;color:var(--muted);text-align:left;white-space:pre-wrap}
`;

const LABELS = {
  listening: "Ouvindo… pode falar. Toque na Juju para enviar",
  thinking: "Pensando…",
  speaking: "Juju está falando. Toque nela para interromper",
  paused: "Microfone pausado. Toque na Juju para continuar",
};

export function setupVoice(tutor, Recognition, langs) {
  const root = tutor.shadowRoot;
  const chat = root.querySelector(".chat");
  if (!Recognition || !window.speechSynthesis) return null; // sem suporte: fica só o texto

  const make = (html) => {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstChild;
  };
  const style = make(`<style></style>`);
  style.textContent = CSS;
  root.append(style);
  const tabs = make(`<div class="modes" role="tablist" aria-label="Modo de conversa">
    <button type="button" role="tab" aria-selected="true">Texto</button>
    <button type="button" role="tab" aria-selected="false">Voz</button></div>`);
  const panel = make(`<div class="voice" role="tabpanel" hidden>
    <button type="button" class="orb" aria-label="Pausar, continuar ou interromper"><img src="img/juju-avatar.webp" alt=""></button>
    <p class="voice-status" aria-live="polite"></p>
    <p class="caption"></p>
    <pre class="medida" hidden></pre>
    <div class="voice-actions"><button type="button" class="pause">Pausar</button><button type="button" class="primary end">Encerrar voz</button></div></div>`);
  chat.querySelector("header").after(tabs, panel);

  const [textTab, voiceTab] = tabs.children;
  const status = panel.querySelector(".voice-status");
  const caption = panel.querySelector(".caption");
  const pauseButton = panel.querySelector(".pause");
  // Com ?medir=1 os tempos de cada troca aparecem na própria tela (para testar num celular, sem cabo).
  const meter = panel.querySelector(".medida");
  if (new URLSearchParams(globalThis.location?.search ?? "").get("medir") === "1") {
    meter.hidden = false;
    setReporter((report) => { meter.textContent = formatReport(report); });
  }

  let active = false, state = "paused", mic = null, timer = 0;
  let utterance = null; // guarda a referência: o Chrome pode descartar a fala e nunca avisar o fim
  let send = null; // envia já o que foi ouvido, sem esperar o silêncio
  let waiting = false; // há uma resposta a caminho
  let lock = null; // mantém a tela do celular acesa durante a conversa
  const cumulative = /Android/i.test(globalThis.navigator?.userAgent ?? "");

  const awake = async () => {
    try {
      const next = await navigator.wakeLock?.request("screen");
      if (!active) return void next?.release();
      lock = next;
    } catch { } // sem suporte ou bateria fraca: segue sem
  };
  let turn = 0; // muda a cada troca de estado e invalida os eventos antigos

  const set = (next) => {
    state = next;
    panel.dataset.state = next;
    status.textContent = LABELS[next];
    pauseButton.textContent = next === "paused" ? "Continuar" : "Pausar";
  };

  // Desliga o que estiver em andamento: microfone, temporizadores e fala.
  const halt = () => {
    turn += 1;
    clearTimeout(timer);
    mic?.abort();
    mic = null;
    send = null;
    utterance = null;
    speechSynthesis.cancel();
    stopKokoro();
  };

  const pause = (message) => {
    halt();
    cancel();
    set("paused");
    if (message) status.textContent = message;
  };

  function listen() {
    halt();
    if (!active) return;
    if (tutor.busy) return set("thinking");
    settleKokoro([]); // nova vez do aluno: nada do que foi adiantado antes serve mais
    cancel();
    warmedTexts.clear();
    set("listening");
    const mine = turn;
    let heardAt = 0; // quando o microfone ouviu a última palavra nova
    let heard = "", before = ""; // "before" guarda o que veio antes de o navegador reiniciar o microfone
    let failures = 0;

    const finish = () => {
      if (mine !== turn) return;
      const text = heard.trim().slice(0, 1000);
      if (!text) return;
      halt();
      set("thinking");
      caption.textContent = `Você: ${text}`;
      tutor.lastResult = null;
      waiting = true;
      warmedTexts.clear();
      begin(heardAt || undefined);
      tutor.send(text);
    };
    send = finish;

    const start = () => {
      const rec = new Recognition();
      rec.lang = langs[tutor.choice.lang].speech;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (e) => {
        if (mine !== turn) return;
        const results = [...e.results];
        failures = 0;
        const now = `${before} ${joinResults(results.map((r) => r[0].transcript), cumulative)}`.trim();
        if (now !== heard) heardAt = performance.now(); // o microfone repete resultados: só conta palavra nova
        heard = now;
        caption.textContent = `Você: ${heard}`;
        clearTimeout(timer);
        timer = setTimeout(finish, waitBefore(heard, results.at(-1)?.isFinal, tutor.choice.lang));
      };
      rec.onerror = (e) => {
        if (mine !== turn || e.error === "aborted" || e.error === "no-speech") return;
        // Oscilação de rede: o "onend" reabre o microfone. Só desiste se insistir.
        if (e.error === "network" && ++failures < 3) return;
        pause(e.error === "not-allowed" || e.error === "service-not-allowed"
          ? "Permita o uso do microfone e toque na Juju."
          : "Não consegui usar o microfone. Toque na Juju para tentar de novo.");
      };
      // O navegador encerra o reconhecimento sozinho: reabre enquanto for a vez do aluno.
      rec.onend = () => {
        if (mine !== turn) return;
        before = heard;
        setTimeout(() => mine === turn && start(), 100);
      };
      mic = rec;
      try { rec.start(); } catch {
        // O microfone anterior pode ainda estar fechando: tenta de novo antes de avisar.
        if (++failures < 3) setTimeout(() => mine === turn && start(), 300);
        else pause("Não consegui abrir o microfone. Toque na Juju.");
      }
    };
    start();
  }

  function say(text) {
    halt();
    set("speaking");
    mark("fala-pedida");
    const mine = turn;
    const lang = langs[tutor.choice.lang].speech;
    const parts = splitSpeech(text);
    if (lang.startsWith("en")) settleKokoro(parts); // o que foi adiantado e não está aqui sai da fila
    const next = () => {
      if (mine !== turn) return;
      clearTimeout(timer);
      const part = parts.shift();
      // Pequena espera para o microfone não captar o fim da própria fala.
      if (!part) return void (timer = setTimeout(listen, 400));
      let neural = null;
      try {
        neural = lang.startsWith("en") ? speakKokoro(part, parts[0], (info) => mark("audio-inicio", { voz: "Kokoro", hit: info.hit })) : null;
      } catch (error) {
        console.info("[voz] Kokoro falhou; usando a voz do navegador:", error); // a Juju nunca fica muda
      }
      if (!neural) return browser(part);
      neural.then((ok) => {
        if (mine !== turn) return;
        if (ok) next(); else browser(part);
      }, () => { if (mine === turn) browser(part); });
    };
    const browser = (part) => {
      const u = (utterance = new SpeechSynthesisUtterance(part));
      u.lang = lang;
      u.voice = bestVoice(lang);
      u.rate = 0.95;
      let done = false;
      const end = () => { if (!done) { done = true; next(); } };
      u.onstart = () => mark("audio-inicio", { voz: "navegador" });
      u.onend = u.onerror = end;
      // Caso o navegador não avise o fim: limpa a fila e segue.
      timer = setTimeout(() => {
        done = true;
        speechSynthesis.cancel();
        timer = setTimeout(next, 100);
      }, 4000 + part.length * 150);
      speechSynthesis.resume?.();
      speechSynthesis.speak(u);
    };
    // O Chrome pode engolir uma fala pedida logo depois de cancel().
    timer = setTimeout(next, 100);
  }

  // Enquanto a IA ainda escreve, já gera o áudio das frases completas: quando ela terminar, a fala sai na hora.
  // Só adianta depois que o Kokoro está pronto, e a partir do texto que já passou pelo tidy() do tutor.
  const warmedTexts = new Set(); // frases já adiantadas neste turno
  tutor.addEventListener("tutor-draft", () => {
    if (!active || state !== "thinking") return;
    const parts = splitSpeech((tutor.draftTalk || []).join(" "));
    if (parts.length > 1 || /[.!?…]$/.test(parts[0] ?? "")) mark("primeira-frase");
    if (tutor.choice.lang !== "en" || !kokoroReady()) return;
    // A última parte pode estar incompleta: só as anteriores são seguras.
    for (const part of parts.slice(0, -1)) {
      if (warmedTexts.has(part)) continue;
      warmedTexts.add(part);
      warmKokoro(part);
    }
  });

  // O tutor terminou de responder.
  tutor.addEventListener("tutor-idle", () => {
    if (active && state === "thinking") mark("resposta-pronta");
    const expected = waiting;
    waiting = false;
    if (!active) return;
    const result = tutor.lastResult;
    const show = () => {
      const talk = result.talk.join(" ");
      caption.textContent = result.right ? `Correção: ${result.right}\n${result.why || ""}\n\n${talk}` : talk;
      return talk || result.spoken;
    };
    // Pausado enquanto pensava: mostra a resposta, sem falar.
    if (state !== "thinking") return void (state === "paused" && expected && result && show());
    if (!result) {
      // Resposta falhou ou foi interrompida: não deixa a frase presa na caixa de texto.
      root.querySelector("textarea").value = "";
      settleKokoro([]);
      return pause(`${tutor.reply.textContent} Toque na Juju para tentar de novo.`);
    }
    say(show());
  });

  function open() {
    if (active) return;
    active = true;
    tutor.fast = true; // a IA começa a pensar sem esperar a conferência gramatical
    if (tutor.choice.lang === "en") prepareKokoro();
    tutor.mic?.abort();
    awake();
    if (tutor.busy) { tutor.lastResult = null; waiting = true; }
    speechSynthesis.speak(new SpeechSynthesisUtterance("")); // no iPhone, a fala precisa começar num toque
    chat.classList.add("voicing");
    panel.hidden = false;
    textTab.setAttribute("aria-selected", "false");
    voiceTab.setAttribute("aria-selected", "true");
    caption.textContent = `Fale em ${langs[tutor.choice.lang].name}. Quando você fizer uma pausa, a Juju responde.`;
    listen();
  }

  function close() {
    if (!active) return;
    active = false;
    tutor.fast = false;
    waiting = false;
    halt();
    cancel();
    settleKokoro([]);
    lock?.release().catch(() => { });
    lock = null;
    chat.classList.remove("voicing");
    panel.hidden = true;
    textTab.setAttribute("aria-selected", "true");
    voiceTab.setAttribute("aria-selected", "false");
    tutor.scroll();
  }

  voiceTab.onclick = open;
  textTab.onclick = panel.querySelector(".end").onclick = close;
  panel.querySelector(".orb").onclick = () => {
    if (state === "speaking" || state === "paused") listen();
    else if (state === "listening") send?.(); // sem nada ouvido, continua ouvindo
  };
  pauseButton.onclick = () => (state === "paused" ? listen() : pause());
  document.addEventListener("visibilitychange", () => { if (!active) return;
    if (document.hidden) pause();
    else awake();
  });

  return { close };
}
