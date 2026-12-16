#!/usr/bin/env node
// Juju com animação ao passar o mouse, levando só para a página do Ecossistema.
// Uso (na pasta do projeto):  node aplicar-juju-hover.mjs
//   ou com caminhos:           node aplicar-juju-hover.mjs Publicar/index.html ecossistema.html
// Funciona tanto se você já rodou o aplicar-juju-chat.mjs (troca o mini-chat de login)
// quanto se ainda não rodou (troca o widget "morto" original).
// Faz cópia de segurança em index.html.antes-juju-hover e pode ser rodado mais de uma vez.
import fs from 'node:fs';
import path from 'node:path';

const arquivo = path.resolve(process.argv[2] ?? 'Publicar/index.html');
if (!fs.existsSync(arquivo)) {
  console.error(`Não achei ${arquivo}. Rode dentro da pasta do projeto ou passe o caminho do index.html.`);
  process.exit(1);
}

// Página do Ecossistema: 2º argumento, ou ecossistema.html ao lado do index.html, ou o único arquivo com "ecossistema" no nome.
let destino = process.argv[3];
if (!destino) {
  const pasta = path.dirname(arquivo);
  const candidatos = fs.readdirSync(pasta).filter((f) => /ecossistema/i.test(f) && /\.html?$/i.test(f));
  if (candidatos.includes('ecossistema.html')) destino = 'ecossistema.html';
  else if (candidatos.length === 1) destino = candidatos[0];
  else if (fs.existsSync(path.join(pasta, 'alunos.html'))) destino = 'alunos.html?recurso=ecossistema'; // no StartSmart, o Ecossistema é o alunos.html
  else {
    console.error(
      candidatos.length
        ? `Achei mais de uma página com "ecossistema": ${candidatos.join(', ')}. Diga qual: node aplicar-juju-hover.mjs Publicar/index.html NOME.html`
        : `Não achei a página do Ecossistema em ${pasta}. Diga o nome: node aplicar-juju-hover.mjs Publicar/index.html NOME.html`
    );
    process.exit(1);
  }
}
if (!/^[\w./?=&-]+$/.test(destino)) {
  console.error('Destino com caracteres estranhos. Use só letras, números, ponto, hífen, barra, ? = &.');
  process.exit(1);
}

const ANTIGO_ORIGINAL = '<a id="juju" role="img" style="cursor:default" onclick="event.preventDefault();event.stopPropagation();return false" aria-label=';
const ANTIGO_CHAT = '<a id="juju" role="button" href="alunos.html?recurso=juju" aria-haspopup="dialog" aria-expanded="false" aria-controls="juju-chat" style="cursor:pointer" aria-label=';
const NOVO = `<a id="juju" role="button" href="${destino}" aria-haspopup="dialog" aria-expanded="false" aria-controls="juju-chat" style="cursor:pointer" aria-label=`;

const BLOCO = String.raw`<!--juju-hover-->
<style>
#juju-chat{position:fixed;right:max(14px,env(safe-area-inset-right,0px));bottom:calc(max(14px,env(safe-area-inset-bottom,0px)) + 124px);z-index:81;width:min(330px,calc(100vw - 28px));box-sizing:border-box;padding:2px;border-radius:22px 22px 6px 22px;background:linear-gradient(135deg,#ff4d5e,#e11d2e 40%,#5b7cff 100%);background-size:200% 200%;box-shadow:0 18px 50px rgba(0,0,0,.55),0 0 40px rgba(225,29,46,.28);font-family:Montserrat,system-ui,sans-serif;transform-origin:92% 100%;animation:jhBorda 5s linear infinite}
#juju-chat[hidden]{display:none}
#juju-chat.jh-in{animation:jhEntra .55s cubic-bezier(.34,1.56,.64,1) both,jhBorda 5s linear infinite}
#juju-chat .jh-in-card{position:relative;overflow:hidden;border-radius:20px 20px 5px 20px;background:radial-gradient(120% 90% at 100% 0%,#1b2a6b 0%,#0b1233 55%,#070b20 100%);color:#fff;padding:16px 16px 14px}
#juju-chat .jh-in-card::before{content:"";position:absolute;top:-40%;left:-60%;width:40%;height:180%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.14),transparent);transform:rotate(12deg);animation:jhBrilho 3.6s ease-in-out .5s infinite;pointer-events:none}
#juju-chat .jh-top{display:flex;align-items:center;gap:10px;margin-bottom:12px;opacity:0;transform:translateY(8px)}
#juju-chat.jh-in .jh-top{animation:jhSobe .45s ease-out .12s forwards}
#juju-chat .jh-av{position:relative;flex:none;width:48px;height:48px;border-radius:50%;overflow:hidden;background:linear-gradient(135deg,#e11d2e,#ff7a45);display:grid;place-items:center;font-weight:800;font-size:18px;border:2px solid rgba(255,255,255,.85);box-shadow:0 0 0 0 rgba(255,77,94,.6);animation:jhPulso 2s ease-out infinite}
#juju-chat .jh-av img{display:block;width:100%;height:100%;object-fit:cover}
#juju-chat .jh-nome{display:flex;flex-direction:column;line-height:1.15}
#juju-chat .jh-nome b{font-size:15px}
#juju-chat .jh-nome span{font-size:11px;color:#aeb8e6;display:flex;align-items:center;gap:5px}
#juju-chat .jh-nome span i{width:7px;height:7px;border-radius:50%;background:#2ee59d;box-shadow:0 0 8px #2ee59d}
#juju-chat .jh-bolha{min-height:68px;margin:0;padding:11px 13px;border-radius:16px 16px 16px 4px;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.12);font-size:13.5px;line-height:1.5;opacity:0;transform:translateY(8px)}
#juju-chat.jh-in .jh-bolha{animation:jhSobe .45s ease-out .28s forwards}
#juju-chat .jh-dots{display:inline-flex;gap:4px;padding:5px 0}
#juju-chat .jh-dots i{width:7px;height:7px;border-radius:50%;background:#aeb8e6;animation:jhDot 1s ease-in-out infinite}
#juju-chat .jh-dots i:nth-child(2){animation-delay:.15s}
#juju-chat .jh-dots i:nth-child(3){animation-delay:.3s}
#juju-chat .jh-chips{display:flex;flex-wrap:wrap;gap:6px;margin:11px 0 13px}
#juju-chat .jh-chips span{font-size:11.5px;font-weight:600;padding:5px 10px;border-radius:999px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16);opacity:0;transform:scale(.8)}
#juju-chat.jh-in .jh-chips span{animation:jhPop .4s cubic-bezier(.34,1.56,.64,1) forwards}
#juju-chat.jh-in .jh-chips span:nth-child(1){animation-delay:.9s}
#juju-chat.jh-in .jh-chips span:nth-child(2){animation-delay:1.05s}
#juju-chat.jh-in .jh-chips span:nth-child(3){animation-delay:1.2s}
#juju-chat .jh-go{display:flex;align-items:center;justify-content:center;gap:8px;padding:12px 16px;border-radius:999px;background:linear-gradient(135deg,#ff3b4e,#e11d2e);color:#fff;font-weight:800;font-size:14px;text-decoration:none;box-shadow:0 8px 22px rgba(225,29,46,.45);opacity:0;transform:translateY(8px);transition:transform .2s,box-shadow .2s}
#juju-chat.jh-in .jh-go{animation:jhSobe .45s ease-out 1.3s forwards}
#juju-chat .jh-go:hover,#juju-chat .jh-go:focus-visible{transform:translateY(-2px) scale(1.02);box-shadow:0 12px 28px rgba(225,29,46,.6);outline:none}
#juju-chat .jh-go b{display:inline-block;animation:jhSeta 1.2s ease-in-out infinite}
#juju-chat .jh-x{position:absolute;top:8px;right:10px;border:0;background:none;color:#aeb8e6;font-size:22px;line-height:1;cursor:pointer;padding:2px 6px;z-index:2}
#juju.jc-aberto .jt{opacity:0!important}
#juju.jc-aberto{animation:jhGlow 1.8s ease-in-out infinite}
@keyframes jhEntra{0%{opacity:0;transform:translateY(24px) scale(.6) rotate(3deg)}100%{opacity:1;transform:none}}
@keyframes jhSobe{to{opacity:1;transform:none}}
@keyframes jhPop{to{opacity:1;transform:scale(1)}}
@keyframes jhBorda{0%{background-position:0% 50%}100%{background-position:200% 50%}}
@keyframes jhBrilho{0%,60%{left:-60%}100%{left:130%}}
@keyframes jhPulso{0%{box-shadow:0 0 0 0 rgba(255,77,94,.6)}100%{box-shadow:0 0 0 14px rgba(255,77,94,0)}}
@keyframes jhDot{0%,60%,100%{transform:translateY(0);opacity:.5}30%{transform:translateY(-4px);opacity:1}}
@keyframes jhSeta{0%,100%{transform:translateX(0)}50%{transform:translateX(5px)}}
@keyframes jhGlow{0%,100%{filter:drop-shadow(0 0 6px rgba(225,29,46,.55))}50%{filter:drop-shadow(0 0 20px rgba(255,77,94,.95))}}
@media(prefers-reduced-motion:reduce){#juju-chat,#juju-chat.jh-in,#juju-chat *,#juju.jc-aberto{animation:none!important}#juju-chat .jh-top,#juju-chat .jh-bolha,#juju-chat .jh-chips span,#juju-chat .jh-go{opacity:1;transform:none}}
@media(max-width:560px){#juju-chat{bottom:calc(max(14px,env(safe-area-inset-bottom,0px)) + 98px)}}
</style>
<div id="juju-chat" role="dialog" aria-label="Juju" hidden>
  <div class="jh-in-card">
    <button type="button" class="jh-x" aria-label="Fechar">×</button>
    <div class="jh-top"><div class="jh-av">J</div><div class="jh-nome"><b>Juju</b><span><i></i>Start Smart · A.I.</span></div></div>
    <p class="jh-bolha" id="jh-msg" aria-live="polite"></p>
    <div class="jh-chips"><span id="jh-c1"></span><span id="jh-c2"></span><span id="jh-c3"></span></div>
    <a id="jh-go" class="jh-go" href="DESTINO"><span id="jh-gt"></span><b>→</b></a>
  </div>
</div>
<script>(function(){
var T={
pt:{m:"Oi! Eu sou a Juju 👋 a inteligência artificial da Start Smart. Converso com você, tiro dúvidas e ajudo a praticar idiomas. Venha conhecer o ecossistema onde eu moro!",c:["💬 Conversa","🌎 Idiomas","🎯 Prática"],b:"Conhecer o ecossistema",x:"Fechar"},
en:{m:"Hi! I’m Juju 👋 Start Smart’s artificial intelligence. I chat with you, answer questions and help you practice languages. Come meet the ecosystem where I live!",c:["💬 Chat","🌎 Languages","🎯 Practice"],b:"Explore the ecosystem",x:"Close"},
es:{m:"¡Hola! Soy Juju 👋 la inteligencia artificial de Start Smart. Converso contigo, resuelvo dudas y te ayudo a practicar idiomas. ¡Ven a conocer el ecosistema donde vivo!",c:["💬 Charla","🌎 Idiomas","🎯 Práctica"],b:"Conocer el ecosistema",x:"Cerrar"},
fr:{m:"Salut ! Je suis Juju 👋 l’intelligence artificielle de Start Smart. Je discute avec toi, réponds à tes questions et t’aide à pratiquer les langues. Viens découvrir l’écosystème où je vis !",c:["💬 Discussion","🌎 Langues","🎯 Pratique"],b:"Découvrir l’écosystème",x:"Fermer"},
it:{m:"Ciao! Sono Juju 👋 l’intelligenza artificiale di Start Smart. Chiacchiero con te, rispondo ai dubbi e ti aiuto a praticare le lingue. Vieni a conoscere l’ecosistema dove vivo!",c:["💬 Chat","🌎 Lingue","🎯 Pratica"],b:"Scopri l’ecosistema",x:"Chiudi"}
};
function ready(f){if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",f);else f()}
ready(function(){
var w=document.getElementById("juju"),c=document.getElementById("juju-chat");
if(!w||!c)return;
var msg=document.getElementById("jh-msg"),xb=c.querySelector(".jh-x"),gt=document.getElementById("jh-gt");
var av=c.querySelector(".jh-av"),foto=w.querySelector("img");
if(av&&foto&&foto.getAttribute("src")){var im=document.createElement("img");im.src=foto.getAttribute("src");im.alt="";av.textContent="";av.appendChild(im)}
var temHover=window.matchMedia&&window.matchMedia("(hover:hover)").matches;
var reduz=window.matchMedia&&window.matchMedia("(prefers-reduced-motion:reduce)").matches;
var tFechar=null,tDigita=null,tInicio=null;
function lang(){var l="pt";try{l=(localStorage.getItem("ss-lang")||navigator.language||"pt").slice(0,2).toLowerCase()}catch(e){}return T[l]?l:"pt"}
function textos(){var t=T[lang()];gt.textContent=t.b;xb.setAttribute("aria-label",t.x);for(var i=0;i<3;i++)document.getElementById("jh-c"+(i+1)).textContent=t.c[i];return t}
function parar(){clearTimeout(tInicio);clearInterval(tDigita)}
function digitar(txt){
parar();
if(reduz){msg.textContent=txt;return}
msg.innerHTML='<span class="jh-dots"><i></i><i></i><i></i></span>';
tInicio=setTimeout(function(){
msg.textContent="";var i=0;
tDigita=setInterval(function(){i+=2;msg.textContent=txt.slice(0,i);if(i>=txt.length)clearInterval(tDigita)},22);
},650);
}
function abrir(){
clearTimeout(tFechar);
if(!c.hidden)return;
var t=textos();
c.hidden=false;
c.classList.remove("jh-in");void c.offsetWidth;c.classList.add("jh-in");
w.classList.add("jc-aberto");w.setAttribute("aria-expanded","true");
digitar(t.m);
}
function fechar(){parar();clearTimeout(tFechar);c.hidden=true;c.classList.remove("jh-in");w.classList.remove("jc-aberto");w.setAttribute("aria-expanded","false")}
function fecharLogo(){clearTimeout(tFechar);tFechar=setTimeout(fechar,350)}
if(temHover){
w.addEventListener("mouseenter",abrir);
w.addEventListener("mouseleave",fecharLogo);
c.addEventListener("mouseenter",function(){clearTimeout(tFechar)});
c.addEventListener("mouseleave",fecharLogo);
}
w.addEventListener("focus",abrir);
w.addEventListener("click",function(e){
if(!temHover&&c.hidden){e.preventDefault();abrir()}
});
xb.addEventListener("click",function(){fechar();w.blur()});
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&!c.hidden){fechar()}});
document.addEventListener("click",function(e){if(!c.hidden&&!c.contains(e.target)&&!w.contains(e.target))fechar()});
});
})();</script>
`.replace('href="DESTINO"', `href="${destino}"`);

let html = fs.readFileSync(arquivo, 'utf8');

// Se a animação já foi aplicada antes, tira o bloco antigo e põe a versão nova (atualização).
const reHoverAntigo = /<!--juju-hover-->\r?\n<style>[\s\S]*?\}\)\(\);<\/script>\r?\n?/;
const jaTinha = html.includes('<!--juju-hover-->');
if (jaTinha) {
  if (!reHoverAntigo.test(html)) {
    console.error('Achei a marca da animação mas não o bloco inteiro. Não alterei nada.');
    process.exit(1);
  }
  html = html.replace(reHoverAntigo, '');
}

// Remove o mini-chat de login do script anterior, se existir.
const reChatAntigo = /<style>\r?\n#juju-chat\{[\s\S]*?\}\)\(\);<\/script>\r?\n?/;
const tinhaChat = reChatAntigo.test(html);
if (tinhaChat) {
  if (html.split('id="juju-chat"').length - 1 !== 1) {
    console.error('Achei mais de um #juju-chat no arquivo. Não alterei nada.');
    process.exit(1);
  }
  html = html.replace(reChatAntigo, '');
}

const reAnchorHover = /<a id="juju" role="button" href="[^"]*" aria-haspopup="dialog" aria-expanded="false" aria-controls="juju-chat" style="cursor:pointer" aria-label=/g;
const achadosHover = html.match(reAnchorHover) || [];
const ocOriginal = html.split(ANTIGO_ORIGINAL).length - 1;
const ocChat = html.split(ANTIGO_CHAT).length - 1;
let antigo;
if (jaTinha && achadosHover.length === 1) antigo = achadosHover[0];
else if (ocChat === 1) antigo = ANTIGO_CHAT;
else if (ocOriginal === 1) antigo = ANTIGO_ORIGINAL;
else {
  console.error(`Não achei o widget da Juju em nenhuma das duas versões (original: ${ocOriginal}, com mini-chat: ${ocChat}). O arquivo mudou? Não alterei nada.`);
  process.exit(1);
}

const fim = html.includes('\r\n') ? '\r\n' : '\n';
const bloco = BLOCO.replace(/\r?\n/g, fim);
if (!fs.existsSync(`${arquivo}.antes-juju-hover`)) fs.copyFileSync(arquivo, `${arquivo}.antes-juju-hover`);
html = html.replace(antigo, () => bloco + NOVO);
fs.writeFileSync(arquivo, html);
console.log(`Pronto! Juju com animação de hover ${jaTinha ? 'atualizada' : 'aplicada'} em ${arquivo}`);
console.log(`Leva para: ${destino}`);
console.log(`Cópia de segurança: ${arquivo}.antes-juju-hover`);
