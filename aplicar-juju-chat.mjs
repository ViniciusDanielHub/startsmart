#!/usr/bin/env node
// Aplica o mini-chat da Juju no widget flutuante da home (Publicar/index.html).
// Uso (na pasta do projeto):  node aplicar-juju-chat.mjs
//   ou com outro caminho:      node aplicar-juju-chat.mjs caminho/do/index.html
// Faz uma cópia de segurança em index.html.antes-juju-chat e pode ser rodado mais de uma vez.
import fs from 'node:fs';
import path from 'node:path';

const arquivo = path.resolve(process.argv[2] ?? 'Publicar/index.html');
if (!fs.existsSync(arquivo)) {
  console.error(`Não achei ${arquivo}. Rode dentro da pasta do projeto ou passe o caminho do index.html.`);
  process.exit(1);
}

// Trecho atual do widget: link "morto" (sem clique).
const ANTIGO = '<a id="juju" role="img" style="cursor:default" onclick="event.preventDefault();event.stopPropagation();return false" aria-label=';
// Novo: link de verdade para a Juju (alunos.html?recurso=juju já pede login e depois abre a conversa).
const NOVO = '<a id="juju" role="button" href="alunos.html?recurso=juju" aria-haspopup="dialog" aria-expanded="false" aria-controls="juju-chat" style="cursor:pointer" aria-label=';

const BLOCO = String.raw`<style>
#juju-chat{position:fixed;right:max(14px,env(safe-area-inset-right,0px));bottom:calc(max(14px,env(safe-area-inset-bottom,0px)) + 118px);z-index:81;width:min(320px,calc(100vw - 28px));box-sizing:border-box;background:#fff;color:#0b1b4d;border-radius:18px 18px 4px 18px;box-shadow:0 12px 36px rgba(0,0,0,.4);font-family:Montserrat,system-ui,sans-serif;animation:jcIn .22s ease-out}
#juju-chat[hidden]{display:none}
#juju-chat .jc-h{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #e6e9f2}
#juju-chat .jc-h b{font-size:15px}
#juju-chat .jc-h span{font-size:11px;color:#5b6690;flex:1}
#juju-chat .jc-x{border:0;background:none;font-size:22px;line-height:1;color:#5b6690;cursor:pointer;padding:0 4px}
#juju-chat .jc-b{padding:14px}
#juju-chat .jc-b p{margin:0;padding:10px 12px;border-radius:14px 14px 14px 4px;background:#eef1fb;font-size:13.5px;line-height:1.45}
#juju-chat .jc-btn{display:block;margin:0 14px 12px;padding:11px 14px;border-radius:999px;background:#e11d2e;color:#fff;font-weight:700;font-size:14px;text-align:center;text-decoration:none}
#juju-chat .jc-btn:hover,#juju-chat .jc-btn:focus-visible{background:#c4101f}
#juju-chat .jc-wa{display:block;margin:0 14px 14px;font-size:12px;color:#5b6690;text-align:center}
#juju.jc-aberto .jt{opacity:0!important}
@keyframes jcIn{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){#juju-chat{animation:none}}
@media(max-width:560px){#juju-chat{bottom:calc(max(14px,env(safe-area-inset-bottom,0px)) + 94px)}}
</style>
<div id="juju-chat" role="dialog" aria-label="Juju" hidden>
  <div class="jc-h"><b>Juju</b><span>Start Smart · A.I.</span><button type="button" class="jc-x" aria-label="Fechar">×</button></div>
  <div class="jc-b"><p id="jc-msg"></p></div>
  <a id="jc-go" class="jc-btn" href="alunos.html?recurso=juju"></a>
  <a id="jc-wa" class="jc-wa" href="https://wa.me/5511988438295" target="_blank" rel="noopener"></a>
</div>
<script>(function(){
var T={
pt:{m:"Oi! Eu sou a Juju 👋 Posso conversar com você e ajudar a praticar idiomas. Para começar, entre com o e-mail e a senha de aluno.",b1:"Entrar e conversar com a Juju",b2:"Conversar com a Juju",w:"Ainda não é aluno? Fale com a gente no WhatsApp.",x:"Fechar"},
en:{m:"Hi! I’m Juju 👋 I can chat with you and help you practice languages. To start, sign in with your student email and password.",b1:"Sign in and talk to Juju",b2:"Talk to Juju",w:"Not a student yet? Message us on WhatsApp.",x:"Close"},
es:{m:"¡Hola! Soy Juju 👋 Puedo conversar contigo y ayudarte a practicar idiomas. Para empezar, entra con tu correo y contraseña de alumno.",b1:"Entrar y hablar con Juju",b2:"Hablar con Juju",w:"¿Aún no eres alumno? Escríbenos por WhatsApp.",x:"Cerrar"},
fr:{m:"Salut ! Je suis Juju 👋 Je peux discuter avec toi et t’aider à pratiquer les langues. Pour commencer, connecte-toi avec ton e-mail et ton mot de passe d’élève.",b1:"Se connecter et parler avec Juju",b2:"Parler avec Juju",w:"Pas encore élève ? Écris-nous sur WhatsApp.",x:"Fermer"},
it:{m:"Ciao! Sono Juju 👋 Posso conversare con te e aiutarti a praticare le lingue. Per iniziare, accedi con la tua e-mail e la password da studente.",b1:"Accedi e parla con Juju",b2:"Parla con Juju",w:"Non sei ancora studente? Scrivici su WhatsApp.",x:"Chiudi"}
};
function ready(f){if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",f);else f()}
ready(function(){
var w=document.getElementById("juju"),c=document.getElementById("juju-chat");
if(!w||!c)return;
var go=document.getElementById("jc-go"),wa=document.getElementById("jc-wa"),msg=document.getElementById("jc-msg"),xb=c.querySelector(".jc-x");
var logado=null,checou=false;
function lang(){var l="pt";try{l=(localStorage.getItem("ss-lang")||navigator.language||"pt").slice(0,2).toLowerCase()}catch(e){}return T[l]?l:"pt"}
function pintar(){var t=T[lang()];msg.textContent=t.m;go.textContent=logado?t.b2:t.b1;wa.textContent=t.w;wa.hidden=!!logado;xb.setAttribute("aria-label",t.x)}
function fechar(){c.hidden=true;w.classList.remove("jc-aberto");w.setAttribute("aria-expanded","false")}
function abrir(){
pintar();c.hidden=false;w.classList.add("jc-aberto");w.setAttribute("aria-expanded","true");
if(!checou){checou=true;fetch("/api/eu",{credentials:"same-origin"}).then(function(r){logado=r.ok;pintar()}).catch(function(){})}
}
w.addEventListener("click",function(e){e.preventDefault();if(c.hidden)abrir();else fechar()});
xb.addEventListener("click",fechar);
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&!c.hidden){fechar();w.focus()}});
document.addEventListener("click",function(e){if(!c.hidden&&!c.contains(e.target)&&!w.contains(e.target))fechar()});
});
})();</script>
`;

let html = fs.readFileSync(arquivo, 'utf8');

if (html.includes('id="juju-chat"')) {
  console.log('O mini-chat da Juju já está aplicado. Nada a fazer.');
  process.exit(0);
}
const ocorrencias = html.split(ANTIGO).length - 1;
if (ocorrencias !== 1) {
  console.error(`Esperava achar o widget da Juju 1 vez e achei ${ocorrencias}. O arquivo mudou? Não alterei nada.`);
  process.exit(1);
}

const fim = html.includes('\r\n') ? '\r\n' : '\n';
const bloco = BLOCO.replace(/\r?\n/g, fim);
fs.copyFileSync(arquivo, `${arquivo}.antes-juju-chat`);
html = html.replace(ANTIGO, () => bloco + NOVO);
fs.writeFileSync(arquivo, html);
console.log(`Pronto! Mini-chat da Juju aplicado em ${arquivo}`);
console.log(`Cópia de segurança: ${arquivo}.antes-juju-chat`);
