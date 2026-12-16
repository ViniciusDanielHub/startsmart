#!/usr/bin/env node
// PATCH: Juju 100% adaptada ao celular e mais interativa.
//
// O que muda
//  - Celular/tablet em pé (até 820 px): ao entrar na conversa ou no Caderno, a Juju ocupa a tela inteira,
//    como um app de mensagens, acompanha o teclado (visualViewport) e trava a rolagem da página de trás.
//  - O teclado não abre sozinho ao entrar na conversa em telas de toque (ele cobria a Juju).
//  - Campo de texto com 16 px em telas de toque (o iPhone dava zoom na página ao tocar).
//  - Botões com área de toque de 44 px, sem "hover grudado" depois do toque, sem atraso de duplo toque.
//  - Cabeçalho do chat e do Caderno vira duas linhas com botões iguais, em telas estreitas.
//  - Balão da Juju na tela inicial não estoura em telas pequenas.
//  - Botão redondo "ir para a última mensagem" quando a pessoa rola a conversa para cima.
//  - Vibração leve ao enviar (Android) e respeito às áreas seguras (notch e barra do iPhone).
//
// Arquivos: Publicar/juju/tutor.js e Publicar/alunos.html (meta viewport com viewport-fit=cover).
// Uso (dentro da pasta StartSmart):  node aplicar-patch-mobile.mjs
// Faz backup (.antes-mobile) e desfaz tudo sozinho se a sintaxe do tutor.js quebrar.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const arquivos = {
  tutor: path.resolve("Publicar/juju/tutor.js"),
  alunos: path.resolve("Publicar/alunos.html"),
};
for (const f of Object.values(arquivos)) {
  if (!fs.existsSync(f)) {
    console.error(`Não achei ${path.relative(process.cwd(), f)}. Rode este arquivo de dentro da pasta StartSmart.`);
    process.exit(1);
  }
}

const originais = Object.fromEntries(Object.entries(arquivos).map(([k, f]) => [k, fs.readFileSync(f, "utf8")]));
const textos = { ...originais };
const relatorio = [];

function trocar(arq, nome, antes, depois) {
  if (textos[arq].includes(depois)) return relatorio.push(`  = ${nome}: já estava aplicado`);
  const vezes = textos[arq].split(antes).length - 1;
  if (vezes !== 1) throw new Error(`${nome}: o trecho esperado apareceu ${vezes} vez(es) em ${path.basename(arquivos[arq])} (precisa ser 1). Nada foi alterado.`);
  textos[arq] = textos[arq].replace(antes, () => depois);
  relatorio.push(`  + ${nome}: ok`);
}

// ---------------------------------------------------------------- CSS novo (entra depois do CSS atual)
const CSS_MOBILE = `
/* ---------- celular ---------- */
button,.jump{touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.chat{position:relative}
.jumpwrap{height:0;position:relative;z-index:2}
.jump{position:absolute;right:18px;bottom:10px;width:42px;height:42px;padding:0;font-size:0;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;background:var(--card);color:var(--ink);border:1px solid var(--line);box-shadow:0 10px 22px -8px #000c;--icon:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M11 4v12.2l-5.6-5.6L4 12l8 8 8-8-1.4-1.4L13 16.2V4Z'/%3E%3C/svg%3E")}
.jump::before{content:"";width:18px;height:18px;background:currentColor;mask:var(--icon) center/contain no-repeat;-webkit-mask:var(--icon) center/contain no-repeat}
@media (prefers-reduced-motion:no-preference){.jump:not([hidden]){animation:rise .25s ease-out}}
/* toque: sem "hover grudado" depois de tocar */
@media (hover:none){
  button:not(:disabled):hover{transform:none;box-shadow:none}
  button:not(:disabled):not(.primary):hover{border-color:var(--line)}
  fieldset button[aria-pressed=true]:hover{border-color:var(--brand)}
}
@media (pointer:coarse){
  textarea,.notes input{font-size:16px}
  header button,.chips button,.listen,.notes li button,.cancel{min-height:44px}
  fieldset button{min-height:52px}
  .mic,.send,.stop{width:48px;height:48px}
}
@container (max-width:520px){
  .msg{max-width:92%}
  header{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding-block:10px}
  header div{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:6px;width:100%}
  header button{width:100%;min-height:44px;padding:4px 6px;white-space:normal;line-height:1.15}
  .log{padding:14px 12px}
  .chips{gap:6px}
  .chips button{text-align:left;border-radius:12px}
}
@container (max-width:820px){
  .bubble{width:max-content;max-width:calc(100% - 28px);white-space:normal}
}
/* tela cheia no celular (a Juju vira a "camada de cima" da página) */
:host([immersive]){position:fixed!important;left:0!important;right:0!important;bottom:auto!important;top:var(--vv-top,0px)!important;width:100%!important;max-width:none!important;height:var(--vv-h,100dvh)!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;overflow:hidden!important;z-index:1000}
:host([immersive]) .chat,:host([immersive]) .notes{height:100%;flex:1}
:host([immersive]) header{padding-top:calc(10px + env(safe-area-inset-top,0px));padding-left:max(12px,env(safe-area-inset-left,0px));padding-right:max(12px,env(safe-area-inset-right,0px))}
:host([immersive]) .log{padding-left:max(12px,env(safe-area-inset-left,0px));padding-right:max(12px,env(safe-area-inset-right,0px))}
:host([immersive]) form{margin-bottom:calc(10px + env(safe-area-inset-bottom,0px))}
:host([immersive][kb]) form{margin-bottom:8px}
@media (max-height:520px){:host([immersive][kb]) header{display:none}}
`;

try {
  // 1. CSS novo entra depois do CSS atual
  trocar(
    "tutor", "CSS do celular",
    "const TEMPLATE = `\n<style>${CSS}</style>",
    "const MOBILE_CSS = `" + CSS_MOBILE + "`;\n\nconst TEMPLATE = `\n<style>${CSS}${MOBILE_CSS}</style>"
  );

  // 2. botão "ir para a última mensagem", logo acima do campo de texto
  trocar(
    "tutor", "botão ir para o fim (HTML)",
    '<p class="hint" role="alert" hidden></p>\n  <form>',
    '<p class="hint" role="alert" hidden></p>\n  <div class="jumpwrap"><button type="button" class="jump" aria-label="Ir para a última mensagem" hidden>Ir para o fim</button></div>\n  <form>'
  );

  // 3. métodos novos, antes de show()
  trocar(
    "tutor", "setupMobile()",
    '  show(screen) {\n    if (screen !== "chat") this.voice?.close();',
    `  // Celular: ao entrar na conversa ou no Caderno, a Juju ocupa a tela toda (como um app de mensagens),
  // acompanha o teclado e trava a rolagem da página de trás. Também liga o botão "ir para o fim".
  setupMobile() {
    const narrow = window.matchMedia("(max-width: 820px)");
    const vv = window.visualViewport;
    const root = document.documentElement;
    let saved = null;
    const lock = (on) => {
      if (on && !saved) { saved = [root.style.overflow, document.body.style.overflow]; root.style.overflow = document.body.style.overflow = "hidden"; }
      else if (!on && saved) { [root.style.overflow, document.body.style.overflow] = saved; saved = null; }
    };
    const fit = () => {
      if (!this.hasAttribute("immersive")) return;
      const log = this.$(".log");
      const stick = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
      const h = vv?.height ?? window.innerHeight;
      this.style.setProperty("--vv-h", \`\${Math.round(h)}px\`);
      this.style.setProperty("--vv-top", \`\${Math.round(vv?.offsetTop ?? 0)}px\`);
      this.toggleAttribute("kb", window.innerHeight - h > 120);
      if (stick && !this.$(".chat").hidden) this.scroll(); // o teclado abriu: a última mensagem continua à vista
    };
    this.sync = () => {
      const want = narrow.matches && !!this.screen && this.screen !== "setup";
      if (want !== this.hasAttribute("immersive")) {
        if (want) {
          this.setAttribute("immersive", "");
          // "popover" põe a Juju na camada de cima do navegador, sem depender dos elementos da página.
          if (this.showPopover) { this.setAttribute("popover", "manual"); try { this.showPopover(); } catch { } }
          lock(true);
        } else {
          this.removeAttribute("immersive");
          this.removeAttribute("kb");
          this.style.removeProperty("--vv-h");
          this.style.removeProperty("--vv-top");
          if (this.hasAttribute("popover")) { try { this.hidePopover(); } catch { } this.removeAttribute("popover"); }
          lock(false);
          this.scrollIntoView({ block: "nearest" });
        }
      }
      fit();
    };
    narrow.addEventListener("change", this.sync);
    vv?.addEventListener("resize", fit);
    vv?.addEventListener("scroll", fit);
    this.unmobile = () => {
      narrow.removeEventListener("change", this.sync);
      vv?.removeEventListener("resize", fit);
      vv?.removeEventListener("scroll", fit);
      if (this.hasAttribute("popover")) { try { this.hidePopover(); } catch { } this.removeAttribute("popover"); }
      this.removeAttribute("immersive");
      lock(false);
    };
    const log = this.$(".log");
    const jump = this.$(".jump");
    const check = () => { jump.hidden = log.scrollHeight - log.scrollTop - log.clientHeight < 140; };
    log.addEventListener("scroll", check, { passive: true });
    jump.onclick = () => log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
    this.sync();
  }

  show(screen) {
    if (screen !== "chat") this.voice?.close();`
  );

  // 4. show(): avisa a tela atual e não abre o teclado sozinho em telas de toque
  trocar(
    "tutor", "show(): tela cheia e teclado",
    'if (screen === "chat") { this.$("textarea").focus({ preventScroll: true }); this.scroll(); }',
    'this.screen = screen;\n    this.sync?.();\n    if (screen === "chat") { if (!window.matchMedia("(pointer: coarse)").matches) this.$("textarea").focus({ preventScroll: true }); this.scroll(); }'
  );

  // 5. liga tudo no fim da montagem do componente
  trocar(
    "tutor", "chamar setupMobile()",
    "    if (!navigator.gpu) {\n      this.fail(",
    "    this.setupMobile();\n    if (!navigator.gpu) {\n      this.fail("
  );

  // 6. limpeza quando o componente sai da página
  trocar(
    "tutor", "limpeza ao sair",
    "disconnectedCallback() { this.voice?.close();",
    "disconnectedCallback() { this.unmobile?.(); this.voice?.close();"
  );

  // 7. vibração leve ao enviar (Android)
  trocar(
    "tutor", "vibração ao enviar",
    'this.$("form").onsubmit = (e) => { e.preventDefault(); this.send(this.$("textarea").value); };',
    'this.$("form").onsubmit = (e) => { e.preventDefault(); navigator.vibrate?.(8); this.send(this.$("textarea").value); };'
  );

  // 8. áreas seguras do iPhone (notch e barra de baixo) precisam de viewport-fit=cover
  trocar(
    "alunos", "viewport-fit=cover (alunos.html)",
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
  );
} catch (erro) {
  console.error("\nERRO: " + erro.message);
  process.exit(1);
}

const mudou = Object.keys(textos).filter((k) => textos[k] !== originais[k]);
if (!mudou.length) {
  console.log("Nada a fazer:\n" + relatorio.join("\n"));
  process.exit(0);
}

for (const k of mudou) {
  const backup = arquivos[k] + ".antes-mobile";
  if (!fs.existsSync(backup)) fs.writeFileSync(backup, originais[k]);
  fs.writeFileSync(arquivos[k], textos[k]);
}
try {
  execFileSync(process.execPath, ["--check", arquivos.tutor], { stdio: "pipe" });
} catch (erro) {
  for (const k of mudou) fs.writeFileSync(arquivos[k], originais[k]);
  console.error("A sintaxe quebrou, então desfiz tudo.\n" + (erro.stderr?.toString() ?? ""));
  process.exit(1);
}

console.log("Patch aplicado:\n" + relatorio.join("\n"));
console.log("\nBackups: *.antes-mobile ao lado de cada arquivo alterado.");
console.log("Agora recarregue a página da Juju com Cmd+Shift+R (no celular, feche e abra a aba).");
