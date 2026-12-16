// Modo de voz contínuo: ouve, envia, lê a resposta em voz alta e volta a ouvir.
import { bestVoice } from "./voz-escolha.js";

const SILENCE = 1500; // pausa que encerra a fala do aluno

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
`;

const LABELS = {
  listening: "Ouvindo… pode falar",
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
    <div class="voice-actions"><button type="button" class="pause">Pausar</button><button type="button" class="primary end">Encerrar voz</button></div></div>`);
  chat.querySelector("header").after(tabs, panel);

  const [textTab, voiceTab] = tabs.children;
  const status = panel.querySelector(".voice-status");
  const caption = panel.querySelector(".caption");
  const pauseButton = panel.querySelector(".pause");

  let active = false, state = "paused", mic = null, timer = 0;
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
    speechSynthesis.cancel();
  };

  const pause = (message) => {
    halt();
    set("paused");
    if (message) status.textContent = message;
  };

  function listen() {
    halt();
    if (!active) return;
    if (tutor.busy) return set("thinking");
    set("listening");
    const mine = turn;
    let heard = "", before = ""; // "before" guarda o que veio antes de o navegador reiniciar o microfone

    const finish = () => {
      if (mine !== turn) return;
      const text = heard.trim().slice(0, 1000);
      if (!text) return;
      halt();
      set("thinking");
      caption.textContent = `Você: ${text}`;
      tutor.lastResult = null;
      tutor.send(text);
    };

    const start = () => {
      const rec = new Recognition();
      rec.lang = langs[tutor.choice.lang].speech;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (e) => {
        if (mine !== turn) return;
        heard = `${before} ${[...e.results].map((r) => r[0].transcript).join(" ")}`.trim();
        caption.textContent = `Você: ${heard}`;
        clearTimeout(timer);
        timer = setTimeout(finish, SILENCE);
      };
      rec.onerror = (e) => {
        if (mine !== turn || e.error === "aborted" || e.error === "no-speech") return;
        pause(e.error === "not-allowed" || e.error === "service-not-allowed"
          ? "Permita o uso do microfone e toque na Juju."
          : "Não consegui usar o microfone. Toque na Juju para tentar de novo.");
      };
      // O navegador encerra o reconhecimento sozinho: reabre enquanto for a vez do aluno.
      rec.onend = () => {
        if (mine !== turn) return;
        before = heard;
        setTimeout(() => mine === turn && start(), 250);
      };
      mic = rec;
      try { rec.start(); } catch { pause("Não consegui abrir o microfone. Toque na Juju."); }
    };
    start();
  }

  function say(text) {
    halt();
    set("speaking");
    const mine = turn;
    const lang = langs[tutor.choice.lang].speech;
    // Uma frase por vez: o Chrome corta falas longas.
    const parts = text.replace(/[✅💡🌐*]/gu, "").split(/(?<=[.!?])\s+/).filter((p) => p.trim());
    const next = () => {
      if (mine !== turn) return;
      clearTimeout(timer);
      const part = parts.shift();
      // Pequena espera para o microfone não captar o fim da própria fala.
      if (!part) return void (timer = setTimeout(listen, 400));
      const u = new SpeechSynthesisUtterance(part);
      u.lang = lang;
      u.voice = bestVoice(lang);
      u.rate = 0.95;
      let done = false;
      u.onend = u.onerror = () => { if (!done) { done = true; next(); } };
      timer = setTimeout(u.onend, 4000 + part.length * 150); // caso o navegador não avise o fim
      speechSynthesis.speak(u);
    };
    next();
  }

  // O tutor terminou de responder.
  tutor.addEventListener("tutor-idle", () => {
    if (!active || state !== "thinking") return;
    const result = tutor.lastResult;
    if (!result) {
      // Resposta falhou ou foi interrompida: não deixa a frase presa na caixa de texto.
      root.querySelector("textarea").value = "";
      return pause(`${tutor.reply.textContent} Toque na Juju para tentar de novo.`);
    }
    const talk = result.talk.join(" ");
    caption.textContent = result.right ? `Correção: ${result.right}\n${result.why || ""}\n\n${talk}` : talk;
    say(talk || result.spoken);
  });

  function open() {
    if (active) return;
    active = true;
    tutor.mic?.abort();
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
    halt();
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
    else if (state === "listening") pause();
  };
  pauseButton.onclick = () => (state === "paused" ? listen() : pause());
  document.addEventListener("visibilitychange", () => { if (document.hidden && active) pause(); });

  return { close };
}
