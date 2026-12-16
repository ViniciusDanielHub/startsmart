// Componente <english-tutor>: funciona em HTML puro, WordPress, React, Vue etc.
import { applyRules } from "./rules.js";
import { applyLocal } from "./local.js";
import { writtenInPortuguese } from "./idioma.js";
import { setupVoice } from "./voz.js";
import { mark } from "./medida.js";
import { bestVoice } from "./voz-escolha.js";
import { MODELS, LIGHT, indicePadrao } from "./modelo.js";

const SYSTEM = `You are a warm, patient {lang} teacher for Brazilian students.
Student level: {level}.
Reply in exactly this order:
1. Only if the student's message has mistakes: one line starting with "✅ " containing the corrected sentence, then one line starting with "💡 " with a short explanation in Brazilian Portuguese. Never invent mistakes.
2. A short answer in simple {lang} that continues the conversation.
3. One short question in {lang}.
The answer and the question must always be in {lang}, never in Portuguese. Only the 💡 line is in Portuguese.
If the student writes only a greeting or writes in Portuguese, do not write ✅ or 💡.
Keep it under 90 words. Do not use headings or tables.`;

// Exemplos de conversa: um modelo pequeno segue exemplos melhor do que regras.
const EXAMPLES = [
  { role: "user", content: "hi how are you?" },
  { role: "assistant", content: "I'm good, thank you! It's nice to see you.\nHow are you feeling today?" },
  { role: "user", content: "ola" },
  { role: "assistant", content: "Hello! It's nice to meet you. Let's practice English together.\nHow are you today?" },
  { role: "user", content: "She go to school yesterday" },
  { role: "assistant", content: "✅ She went to school yesterday.\n💡 Com \"yesterday\", o verbo vai para o passado: go vira went.\nSchool days can be busy.\nWhat did she study?" },
];

// Remove o "rascunho" que alguns modelos escrevem entre <think> e </think>.
const clean = (text) => text
  .replace(/<think>[\s\S]*?(<\/think>|$)/g, "")
  .replace(/<\/?(t(h(i(n(k)?)?)?)?)?$/, "")
  .trimStart();

const HISTORY = 8;

// A lista de modelos e a escolha inicial ficam em modelo.js (a pré-carga usa a mesma).
const MAX_DOWNLOAD = 5 * 60; // segundos: acima disso, troca por um modelo menor
const LOAD_TIMEOUT = 3 * 60_000; // sem nenhum sinal durante o carregamento
const REPLY_TIMEOUT = 2 * 60_000; // sem nenhuma palavra durante a resposta
const GRAMMAR_TIMEOUT = 4000; // se o Harper demorar mais, a resposta segue sem ele

const inPortuguese = (text) => /[áàâãéêíóôõúç]|\b(oi|ola|voce|nao|tudo bem|obrigad[oa])\b/i.test(text);

// O worker vem de um "blob" quando o componente está em um site diferente dos arquivos.
function startWorker(file) {
  const url = new URL(file, import.meta.url).href;
  const source = new URL(url).origin === location.origin
    ? url
    : URL.createObjectURL(new Blob([`import ${JSON.stringify(url)};`], { type: "text/javascript" }));
  return new Worker(source, { type: "module" });
}

const isNetwork = (error) => /fetch|network|load failed|ERR_|HTTP|importing a module/i.test(error);
const isSpace = (error) => /quota|storage|UnknownError/i.test(error);

function explain(error) {
  if (/webgpu|adapter/i.test(error)) return "Este navegador ou aparelho não consegue rodar a IA. Use o Chrome ou Edge atualizado, de preferência em um computador.";
  if (isNetwork(error)) return "Não consegui baixar o professor. Confira a internet e tente de novo.";
  return "Não consegui preparar o professor. Feche outras abas, reinicie o navegador e tente de novo.";
}

const flag = (body) => `<svg viewBox="0 0 30 20" width="30" height="20" aria-hidden="true">${body}</svg>`;
const bands = (a, b, c) => flag(`<path fill="${a}" d="M0 0h10v20H0z"/><path fill="${b}" d="M10 0h10v20H10z"/><path fill="${c}" d="M20 0h10v20H20z"/>`);

// Tudo o que muda de um idioma para outro. As regras fixas e o Harper valem só para o inglês.
const LANGS = {
  en: {
    name: "inglês", english: "English", speech: "en-US",
    flag: flag(`<path fill="#fff" d="M0 0h30v20H0z"/><path stroke="#b22234" stroke-width="2.9" d="M0 1.5h30M0 7.3h30M0 13h30M0 18.6h30"/><path fill="#3c3b6e" d="M0 0h14v10H0z"/>`),
    sample: ["I", "have 25 years", "am 25 years old", 'Em inglês, idade se diz com o verbo "to be".'],
    hello: "Hi!", write: "Write in English…", more: ["Thanks for sharing!", "Can you tell me more?"],
    topics: ["Let's talk about my day. Ask me the first question.", "Let's practice a job interview. You are the interviewer.", "Let's role-play at an airport. You work at the check-in desk.", "Let's role-play at a restaurant. You are the waiter."],
    examples: EXAMPLES
  },
  es: {
    name: "espanhol", english: "Spanish", speech: "es-ES",
    flag: flag(`<path fill="#aa151b" d="M0 0h30v20H0z"/><path fill="#f1bf00" d="M0 5h30v10H0z"/>`),
    sample: ["Yo", "tiene", "tengo", "Com \"yo\", o verbo tener vira tengo."],
    hello: "¡Hola!", write: "Escribe en español…", more: ["¡Gracias por contarme!", "¿Puedes contarme más?"],
    topics: ["Hablemos de mi día. Hazme la primera pregunta.", "Practiquemos una entrevista de trabajo. Tú eres el entrevistador.", "Estamos en el aeropuerto. Tú trabajas en el mostrador.", "Estamos en un restaurante. Tú eres el camarero."],
    examples: [
      { role: "user", content: "hola" },
      { role: "assistant", content: "¡Hola! Me alegra verte.\n¿Cómo estás hoy?" },
      { role: "user", content: "Me gusta la música" },
      { role: "assistant", content: "¡Qué bien! La música alegra el día.\n¿Qué cantante te gusta?" },
    ]
  },
  fr: {
    name: "francês", english: "French", speech: "fr-FR",
    flag: bands("#002395", "#fff", "#ed2939"),
    sample: ["Je", "suis 25 ans", "ai 25 ans", 'Em francês, idade se diz com o verbo "avoir".'],
    hello: "Salut !", write: "Écris en français…", more: ["Merci de partager !", "Tu peux m'en dire plus ?"],
    topics: ["Parlons de ma journée. Pose-moi la première question.", "Faisons un entretien d'embauche. Tu es le recruteur.", "Nous sommes à l'aéroport. Tu travailles à l'enregistrement.", "Nous sommes au restaurant. Tu es le serveur."],
    examples: [
      { role: "user", content: "salut" },
      { role: "assistant", content: "Salut ! Je suis content de te voir.\nComment ça va aujourd'hui ?" },
      { role: "user", content: "J'aime la musique" },
      { role: "assistant", content: "Super ! La musique met de bonne humeur.\nQuel chanteur aimes-tu ?" },
    ]
  },
  it: {
    name: "italiano", english: "Italian", speech: "it-IT",
    flag: bands("#009246", "#fff", "#ce2b37"),
    sample: ["Io", "sono 25 anni", "ho 25 anni", 'Em italiano, idade se diz com o verbo "avere".'],
    hello: "Ciao!", write: "Scrivi in italiano…", more: ["Grazie per avermelo detto!", "Puoi dirmi di più?"],
    topics: ["Parliamo della mia giornata. Fammi la prima domanda.", "Facciamo un colloquio di lavoro. Tu sei il selezionatore.", "Siamo in aeroporto. Tu lavori al check-in.", "Siamo al ristorante. Tu sei il cameriere."],
    examples: [
      { role: "user", content: "ciao" },
      { role: "assistant", content: "Ciao! Che bello vederti.\nCome stai oggi?" },
      { role: "user", content: "Mi piace la musica" },
      { role: "assistant", content: "Che bello! La musica mette allegria.\nQuale cantante ti piace?" },
    ]
  },
};
// Primeira fala de cada assunto: pronta, sem depender do modelo.
const OPENERS = {
  "en": [
    "Great, let's talk about your day. What did you do this morning?",
    "Welcome to the interview. Can you tell me about yourself?",
    "Good morning, welcome to the check-in desk. Where are you flying today?",
    "Good evening, welcome to our restaurant. What would you like to drink?"
  ],
  "es": [
    "Hablemos de tu día. ¿Qué hiciste esta mañana?",
    "Bienvenido a la entrevista. ¿Puedes hablarme de ti?",
    "Buenos días, este es el mostrador. ¿A dónde viaja hoy?",
    "Buenas noches, bienvenido al restaurante. ¿Qué desea beber?"
  ],
  "fr": [
    "Parlons de ta journée. Qu'est-ce que tu as fait ce matin ?",
    "Bienvenue à l'entretien. Pouvez-vous vous présenter ?",
    "Bonjour, voici l'enregistrement. Où allez-vous aujourd'hui ?",
    "Bonsoir, bienvenue au restaurant. Que voulez-vous boire ?"
  ],
  "it": [
    "Parliamo della tua giornata. Cosa hai fatto stamattina?",
    "Benvenuto al colloquio. Puoi parlarmi di te?",
    "Buongiorno, questo è il check-in. Dove va oggi?",
    "Buonasera, benvenuto al ristorante. Cosa desidera da bere?"
  ]
};
// Entram quando a IA repete uma pergunta ou não entrega nada que sirva.
const FOLLOW = {
  "en": [
    "I see. Why is that important to you?",
    "Interesting. Can you give me an example?",
    "All right. What do you like most about it?",
    "Okay. What happened next?",
    "Good. How do you feel about that?"
  ],
  "es": [
    "Entiendo. ¿Por qué es importante para ti?",
    "Interesante. ¿Puedes darme un ejemplo?",
    "Muy bien. ¿Qué es lo que más te gusta de eso?",
    "Vale. ¿Qué pasó después?",
    "De acuerdo. ¿Cómo te sientes con eso?"
  ],
  "fr": [
    "Je comprends. Pourquoi est-ce important pour toi ?",
    "Intéressant. Peux-tu me donner un exemple ?",
    "Très bien. Qu'est-ce que tu préfères là-dedans ?",
    "D'accord. Que s'est-il passé ensuite ?",
    "Je vois. Qu'est-ce que tu en penses ?"
  ],
  "it": [
    "Capisco. Perché è importante per te?",
    "Interessante. Puoi farmi un esempio?",
    "Molto bene. Cosa ti piace di più?",
    "Va bene. Cosa è successo dopo?",
    "D'accordo. Come ti senti al riguardo?"
  ]
};
// Roteiro de cada assunto, na ordem de TOPICS. A conversa segue daqui, sem depender da IA.
const SCRIPT = {
  "en": [["Nice. What time did you wake up today?", "Okay. What did you have for breakfast?", "Sounds good. Do you work or study?", "I see. What was the best part of your day?", "Great. What are you going to do tonight?"],
  ["Thank you. Why do you want this job?", "I see. Do you have any experience in this kind of work?", "All right. What are your strengths?", "Good. What days and hours can you work?", "Great. Do you have any questions for me?"],
  ["Great. May I see your passport, please?", "Thank you. How many bags are you checking in?", "All right. Would you like a window or an aisle seat?", "Done. Is this a business trip or a vacation?", "Lovely. How long are you going to stay?"],
  ["Of course. Are you ready to order your food?", "Good choice. Would you like a salad or fries with that?", "Perfect. How is your meal?", "I'm glad. Would you like a dessert?", "Sure. Would you like to pay by card or cash?"]], "es": [["Muy bien. ¿A qué hora te despertaste hoy?", "Vale. ¿Qué desayunaste?", "Qué bien. ¿Trabajas o estudias?", "Entiendo. ¿Qué fue lo mejor de tu día?", "Genial. ¿Qué vas a hacer esta noche?"],
  ["Gracias. ¿Por qué quieres este trabajo?", "Entiendo. ¿Tienes experiencia en este tipo de trabajo?", "Muy bien. ¿Cuáles son tus puntos fuertes?", "Bien. ¿Qué días y horarios puedes trabajar?", "Perfecto. ¿Tienes alguna pregunta para mí?"],
  ["Muy bien. ¿Me permite su pasaporte, por favor?", "Gracias. ¿Cuántas maletas va a facturar?", "De acuerdo. ¿Prefiere ventanilla o pasillo?", "Listo. ¿Viaja por trabajo o de vacaciones?", "Qué bien. ¿Cuánto tiempo va a quedarse?"],
  ["Claro. ¿Ya sabe qué va a comer?", "Buena elección. ¿Lo quiere con ensalada o con patatas?", "Perfecto. ¿Qué tal está la comida?", "Me alegro. ¿Quiere algún postre?", "Muy bien. ¿Va a pagar con tarjeta o en efectivo?"]], "fr": [["Très bien. À quelle heure t'es-tu réveillé aujourd'hui ?", "D'accord. Qu'as-tu mangé au petit-déjeuner ?", "Super. Tu travailles ou tu étudies ?", "Je vois. Quel a été le meilleur moment de ta journée ?", "Génial. Que vas-tu faire ce soir ?"],
  ["Merci. Pourquoi voulez-vous ce travail ?", "Je comprends. Avez-vous de l'expérience dans ce domaine ?", "Très bien. Quelles sont vos qualités ?", "Bien. Quels jours et quels horaires pouvez-vous travailler ?", "Parfait. Avez-vous des questions ?"],
  ["Très bien. Puis-je voir votre passeport, s'il vous plaît ?", "Merci. Combien de valises enregistrez-vous ?", "D'accord. Préférez-vous le hublot ou le couloir ?", "C'est fait. Voyagez-vous pour le travail ou en vacances ?", "Super. Combien de temps allez-vous rester ?"],
  ["Bien sûr. Avez-vous choisi votre plat ?", "Bon choix. Avec une salade ou des frites ?", "Parfait. Comment trouvez-vous votre plat ?", "J'en suis ravi. Voulez-vous un dessert ?", "Très bien. Vous payez par carte ou en espèces ?"]], "it": [["Molto bene. A che ora ti sei svegliato oggi?", "Va bene. Cosa hai mangiato a colazione?", "Che bello. Lavori o studi?", "Capisco. Qual è stata la parte migliore della giornata?", "Ottimo. Cosa farai stasera?"],
  ["Grazie. Perché vuole questo lavoro?", "Capisco. Ha esperienza in questo tipo di lavoro?", "Molto bene. Quali sono i suoi punti di forza?", "Bene. In quali giorni e orari può lavorare?", "Perfetto. Ha qualche domanda per me?"],
  ["Molto bene. Posso vedere il passaporto, per favore?", "Grazie. Quante valigie imbarca?", "D'accordo. Preferisce finestrino o corridoio?", "Fatto. Viaggia per lavoro o in vacanza?", "Che bello. Quanto tempo si fermerà?"],
  ["Certo. È pronto per ordinare il cibo?", "Ottima scelta. Con insalata o patatine?", "Perfetto. Com'è il piatto?", "Mi fa piacere. Desidera un dolce?", "Benissimo. Paga con carta o in contanti?"]]
};
// Para o modelo leve, que só conversa: um pedido curto funciona melhor que o formato de correção.
const CHAT = "You are a friendly {lang} conversation partner. Answer only in {lang}. React to what the person said in one short sentence, then ask one new question about it.{level}{topic}";
const TOPICS = ["Meu dia", "Entrevista de emprego", "Viagem", "Restaurante"];
// Mesma ordem de TOPICS, em inglês, para o modelo leve entender o assunto.
const TOPIC_EN = ["the student's daily routine", "a job interview", "a trip and airport", "a restaurant"];
// Limite de vocabulário e de tamanho das frases por nível (o valor vem do botão de nível).
const LEVEL_RULES = {
  "beginner (A1-A2)": " Use words at CEFR A1-A2 level. Use sentences of at most 12 words.",
  "intermediate (B1-B2)": " Use words at CEFR B1-B2 level. Use sentences of at most 18 words.",
  "advanced (C1-C2)": " Use natural, varied vocabulary at CEFR C1-C2 level."
};
const historyKey = (lang) => (lang === "en" ? "history" : `history-${lang}`);

const CSS = `
:host{--ink:#172554;--bg:#f3f6ff;--card:#fff;--muted:#56628a;--line:#dbe2f5;--brand:#3346d3;--on-brand:#fff;--mark:#ffe45c;--ok:#0f7a4f;--ok-bg:#e3f7ee;--bad:#c2334d;
  display:flex;flex-direction:column;height:var(--tutor-height,min(760px,100dvh));color:var(--ink);background:var(--bg);
  font:16px/1.55 "Atkinson Hyperlegible",system-ui,sans-serif;border-radius:20px;overflow:hidden;container-type:inline-size}
@media (prefers-color-scheme:dark){:host{--ink:#e8ecff;--bg:#10162e;--card:#1a2245;--muted:#a5afd8;--line:#2c376a;--brand:#8c9bff;--on-brand:#10162e;--mark:#6b5a00;--ok:#6fe0ae;--ok-bg:#12382d;--bad:#ff8fa3}}
*{box-sizing:border-box;margin:0}
[hidden]{display:none!important}
button,textarea{font:inherit;color:inherit}
button{cursor:pointer;border:1px solid var(--line);background:var(--card);border-radius:999px;padding:9px 16px}
button:disabled{opacity:.45;cursor:default}
:focus-visible{outline:3px solid var(--brand);outline-offset:2px}
.primary{background:var(--brand);border-color:var(--brand);color:var(--on-brand);font-weight:700}
h1,h2{font-family:"Bricolage Grotesque",system-ui,sans-serif;letter-spacing:-.02em;line-height:1.08}
.setup{flex:1;overflow-y:auto;padding:28px 20px}
.inner{max-width:520px;margin:0 auto;display:flex;flex-direction:column;gap:22px}
h1{font-size:clamp(32px,9cqi,46px)}
.lead{color:var(--muted)}
.sample{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 18px;font-size:19px}
.sample del{color:var(--bad);text-decoration-thickness:2px}
.sample ins{text-decoration:none;background:var(--mark);padding:0 4px;border-radius:4px}
.sample p+p{font-size:14px;color:var(--muted);margin-top:6px}
fieldset{border:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
legend{font-weight:700;margin-bottom:8px}
fieldset button[aria-pressed=true]{border-color:var(--brand);box-shadow:inset 0 0 0 1px var(--brand);font-weight:700}
fieldset[data-key=lang] button{display:inline-flex;align-items:center;gap:8px}
fieldset svg{border-radius:3px;box-shadow:0 0 0 1px var(--line)}
.start{padding:15px;font-size:18px}
.note{font-size:14px;color:var(--muted)}
.note a{color:var(--brand)}
.error{color:var(--bad);font-weight:700}
progress{width:100%;height:12px;accent-color:var(--brand)}
.notes{flex:1;min-height:0;display:flex;flex-direction:column}
.notes ul{flex:1;overflow-y:auto;padding:16px;list-style:none;display:flex;flex-direction:column;gap:12px}
.notes li{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 15px;overflow-wrap:anywhere}
.notes del{color:var(--bad)}
.notes strong{display:block;color:var(--ok)}
.notes input{width:100%;margin:8px 0;padding:10px 14px;font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:14px}
.notes li button{margin-top:4px}
.notes small{display:block;color:var(--muted);font-size:14px}
header{flex-wrap:wrap}
.chat{flex:1;min-height:0;display:flex;flex-direction:column}
header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 16px;background:var(--card);border-bottom:1px solid var(--line)}
header h2{font-size:20px}
header button{font-size:14px;padding:6px 12px;white-space:nowrap}
header div{display:flex;gap:6px;flex-shrink:0}
@container (max-width:460px){header{padding:10px 12px}header h2{font-size:17px}header button{font-size:13px;padding:5px 9px}}
.log{flex:1;overflow-y:auto;padding:18px 16px;display:flex;flex-direction:column;gap:14px;overscroll-behavior:contain}
.msg{max-width:min(85%,60ch);white-space:pre-wrap;overflow-wrap:anywhere;padding:11px 15px;border-radius:18px}
.user{align-self:flex-end;background:var(--brand);color:var(--on-brand);border-bottom-right-radius:5px}
.assistant{align-self:flex-start;background:var(--card);border:1px solid var(--line);border-bottom-left-radius:5px}
.fix{display:block;background:var(--ok-bg);color:var(--ok);font-weight:700;border-radius:10px;padding:8px 11px;margin:2px 0 6px}
.dots{color:var(--muted)}
.assistant{white-space:normal}
.assistant p+p{margin-top:8px}
.card{background:var(--ok-bg);border-left:4px solid var(--ok);border-radius:12px;padding:11px 14px;margin-bottom:12px}
.card .title{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--ok)}
.sentence{font-size:19px;line-height:1.8}
.sentence del{color:var(--bad);opacity:.8}
.sentence ins{text-decoration:none;font-weight:700;background:var(--mark);border-radius:5px;padding:1px 5px}
.card .why{font-size:15px;border-top:1px solid var(--line);padding-top:8px}
.card .warn{font-size:12px;color:var(--muted)}
.question{font-weight:700;font-size:17px}
.listen{display:block;margin-top:8px;font-size:13px;padding:4px 11px}
.mic[aria-pressed=true]{background:var(--bad);border-color:var(--bad);color:var(--card);font-weight:700}
.hint{font-size:13px;color:var(--bad);padding:0 16px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
form{display:flex;gap:8px;align-items:flex-end;padding:12px 16px 16px}
textarea{flex:1;min-width:0;resize:none;max-height:130px;background:var(--card);border:1px solid var(--line);border-radius:22px;padding:10px 16px}
@media (prefers-reduced-motion:no-preference){.dots{animation:blink 1s ease-in-out infinite alternate}@keyframes blink{to{opacity:.3}}}

/* ---------- visual ---------- */
:host{--brand2:#8b3ff0;--glass:color-mix(in srgb,var(--card) 72%,transparent);position:relative;isolation:isolate;border-radius:28px;box-shadow:0 24px 60px -24px #17255455}
:host::before{content:"";position:absolute;inset:-30%;z-index:-1;pointer-events:none;
  background:radial-gradient(circle at 30% 30%,#6c7cff40,transparent 32%),radial-gradient(circle at 72% 38%,#b36bff33,transparent 30%),radial-gradient(circle at 50% 76%,#38d6c52e,transparent 32%)}
h1{background:linear-gradient(100deg,var(--ink) 20%,var(--brand),var(--brand2));-webkit-background-clip:text;background-clip:text;color:transparent;padding-bottom:4px}
.sample,.notes li{background:var(--glass);border-radius:20px;box-shadow:0 10px 30px -18px #17255466}
button{transition:transform .18s,box-shadow .18s,border-color .18s,background-color .18s}
button:not(:disabled):hover{transform:translateY(-2px);border-color:var(--brand);box-shadow:0 8px 18px -10px var(--brand)}
button:not(:disabled):active{transform:scale(.96)}
fieldset button[aria-pressed=true]{background:color-mix(in srgb,var(--brand) 12%,var(--card))}
.primary,.user{background:linear-gradient(135deg,var(--brand),var(--brand2));border-color:transparent;color:#fff}
.start{box-shadow:0 14px 30px -14px var(--brand)}
progress{appearance:none;border:0;height:10px;border-radius:99px;overflow:hidden;background:var(--line)}
progress::-webkit-progress-bar{background:var(--line)}
progress::-webkit-progress-value{background:linear-gradient(90deg,var(--brand),var(--brand2));border-radius:99px;transition:width .4s}
progress::-moz-progress-bar{background:var(--brand)}
header{background:var(--glass);backdrop-filter:blur(14px);padding-block:14px}
header h2::before{content:"";display:inline-block;width:10px;height:10px;margin-right:9px;border-radius:50%;background:#22c58b;box-shadow:0 0 0 4px #22c58b2e}
.msg{border-radius:22px;box-shadow:0 8px 22px -16px #17255480}
.assistant{border-bottom-left-radius:7px}
.user{border-bottom-right-radius:7px}
.chips button{background:var(--glass)}
.typing{display:flex;gap:5px;padding:7px 2px}
.typing i{width:8px;height:8px;border-radius:50%;background:var(--brand)}
form{margin:0 12px 12px;padding:7px;background:var(--glass);border:1px solid var(--line);border-radius:32px;box-shadow:0 14px 34px -22px #172554aa;transition:border-color .2s,box-shadow .2s}
form:focus-within{border-color:var(--brand);box-shadow:0 0 0 4px color-mix(in srgb,var(--brand) 18%,transparent)}
textarea{background:transparent;border:0;align-self:center}
textarea:focus-visible{outline:0}
/* botões redondos com ícone; o texto continua disponível para leitores de tela */
.mic,.send,.stop{flex:none;width:44px;height:44px;padding:0;font-size:0;display:inline-flex;align-items:center;justify-content:center}
.mic::before,.send::before,.stop::before{content:"";width:20px;height:20px;background:currentColor;mask:var(--icon) center/contain no-repeat;-webkit-mask:var(--icon) center/contain no-repeat}
.mic{--icon:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 15a4 4 0 0 0 4-4V6a4 4 0 1 0-8 0v5a4 4 0 0 0 4 4Zm7-4h-2a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1a7 7 0 0 0 6-6.9Z'/%3E%3C/svg%3E")}
.send{--icon:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M11 20V7.8l-5.6 5.6L4 12l8-8 8 8-1.4 1.4L13 7.8V20Z'/%3E%3C/svg%3E")}
.stop{--icon:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Crect x='5' y='5' width='14' height='14' rx='3'/%3E%3C/svg%3E")}
.mic[aria-pressed=true]{color:#fff}
@media (prefers-reduced-motion:no-preference){
  .setup .inner>*{animation:rise .5s cubic-bezier(.2,.8,.2,1) backwards}
  .inner>:nth-child(2){animation-delay:.05s}.inner>:nth-child(3){animation-delay:.1s}.inner>:nth-child(4){animation-delay:.15s}.inner>:nth-child(5){animation-delay:.2s}.inner>:nth-child(n+6){animation-delay:.25s}
  .chat,.notes{animation:screen .35s ease-out}
  .msg,.notes li,.chips button{animation:rise .35s cubic-bezier(.2,.8,.2,1) backwards}
  .dots{animation:none}
  .typing i{animation:hop .9s ease-in-out infinite}
  .typing i:nth-child(2){animation-delay:.12s}.typing i:nth-child(3){animation-delay:.24s}
  .mic[aria-pressed=true]{animation:pulse 1.3s ease-out infinite}
  .sample ins{background:linear-gradient(var(--mark),var(--mark)) left/100% 100% no-repeat;animation:mark .7s .6s ease-out backwards}
  /* o fundo só se mexe na tela inicial e para durante o carregamento, para poupar a placa de vídeo */
  :host(:not([busy]))::before{animation:drift 16s ease-in-out infinite alternate}
  @keyframes rise{from{opacity:0;transform:translateY(14px) scale(.98)}}
  @keyframes screen{from{opacity:0;transform:translateX(18px)}}
  @keyframes hop{40%{transform:translateY(-6px)}}
  @keyframes pulse{from{box-shadow:0 0 0 0 color-mix(in srgb,var(--bad) 60%,transparent)}to{box-shadow:0 0 0 12px transparent}}
  @keyframes mark{from{background-size:0 100%}}
  @keyframes drift{to{transform:translate3d(6%,-5%,0) rotate(12deg)}}
}
/* ---------- tema Start Smart ---------- */
:host{--ink:#f5f4f6;--bg:#0e0e12;--card:#15151b;--muted:#a09ea8;--line:#24242b;--brand:#e8112a;--brand2:#c40f23;--on-brand:#fff;--mark:#5a1a22;--ok:#8ee6a0;--ok-bg:#11251a;--bad:#ff6b78;--glass:#15151b;
  color-scheme:dark;font-family:Inter,system-ui,sans-serif;font-size:15px;border:1px solid var(--line);border-radius:20px;box-shadow:none}
:host::before{display:none}
h1,h2,legend{font-family:Montserrat,system-ui,sans-serif}
h1{font-weight:800;font-size:clamp(28px,5cqi,40px);background:none;color:var(--ink)}
button{border-radius:6px}
.primary{background:var(--brand);border-color:var(--brand)}
.user{background:var(--brand2)}
.note a{color:var(--bad)}
.sample,.notes li,.card{border-radius:14px;box-shadow:none}
header{background:var(--card)}
header h2::before{width:34px;height:34px;vertical-align:middle;background:url("img/315f4a1b.webp") 18% 30%/260% auto;border:2px solid var(--brand);box-shadow:none}
.log,form{width:100%;max-width:820px;margin-inline:auto}
form{width:calc(100% - 24px);border-radius:14px;box-shadow:none}
.setup{padding:0;overflow:visible;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr)}
.stage{position:relative;overflow:hidden;min-height:560px;border-right:1px solid var(--line);border-radius:19px 0 0 19px;
  background:radial-gradient(circle at 50% 46%,#e8112a40,transparent 46%),radial-gradient(circle at 85% 8%,#1c2f5e,transparent 55%),#0b0b10}
.stage::before{content:"";position:absolute;left:50%;top:50%;width:min(88%,440px);aspect-ratio:1;translate:-50% -50%;border-radius:50%;border:1px dashed #ffffff2e}
.juju{position:absolute;left:50%;bottom:36px;height:min(76%,640px);max-width:80%;object-fit:contain;translate:-50% 0;filter:drop-shadow(0 22px 24px #000a)}
.floor{position:absolute;left:50%;bottom:22px;width:46%;height:26px;translate:-50% 0;border-radius:50%;background:#e8112a66;filter:blur(14px)}
.bubble{position:absolute;top:22px;left:50%;translate:-50% 0;display:grid;padding:11px 20px;border-radius:18px 18px 18px 4px;background:#fff;color:#0b1b4d;font:800 17px Montserrat,sans-serif;white-space:nowrap;text-align:center;box-shadow:0 12px 30px -12px #000}
.bubble span{grid-area:1/1;opacity:0}.bubble span:first-child{opacity:1}
.flag{position:absolute;width:clamp(46px,8cqi,64px);aspect-ratio:1;border-radius:50%;overflow:hidden;border:3px solid #fff;box-shadow:0 12px 24px -8px #000}
.flag svg{width:100%;height:100%;display:block}
.f1{left:7%;top:18%}.f2{right:7%;top:25%}.f3{left:5%;bottom:26%}.f4{right:6%;bottom:13%}
.inner{max-width:600px;margin:0 auto;align-self:center;padding:clamp(20px,4cqi,44px);gap:22px}
h1{text-wrap:balance}
fieldset{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:10px}
fieldset button{min-height:48px;border-radius:12px;justify-content:center;padding-inline:10px}
fieldset[data-key=lang] button{justify-content:flex-start;padding-inline:14px}
.sample{padding:14px 18px}
.start{min-height:56px;border-radius:12px;font-family:Montserrat,sans-serif;font-weight:800}
.open-notes{align-self:center}
header h2::before{background:url("img/juju-avatar.webp") center/cover}
.chat,.notes{height:var(--tutor-height);flex:none}
@container (max-width:820px){
  .setup{display:block}
  .stage{min-height:0;height:clamp(340px,100cqi,460px);border-right:0;border-bottom:1px solid var(--line);border-radius:19px 19px 0 0}
  .juju{height:74%;bottom:24px}.floor{bottom:12px}.bubble{top:14px;font-size:15px}
  .inner{padding:22px 16px}
}
@container (max-width:380px){fieldset[data-key=lang]{grid-template-columns:1fr 1fr}fieldset[data-key=level]{grid-template-columns:1fr}}
@media (prefers-reduced-motion:no-preference){
  .juju{animation:bob 4.5s ease-in-out infinite alternate}
  .flag{animation:float 3.6s ease-in-out infinite alternate}
  .f2{animation-delay:-.9s}.f3{animation-delay:-1.8s}.f4{animation-delay:-2.7s}
  .stage::before{animation:spin 40s linear infinite}
  .bubble span,.bubble span:first-child{opacity:0;animation:say 10s infinite}
  .bubble span:nth-child(2){animation-delay:2.5s}.bubble span:nth-child(3){animation-delay:5s}.bubble span:nth-child(4){animation-delay:7.5s}
  @keyframes bob{to{transform:translateY(-10px)}}
  @keyframes float{to{transform:translateY(-16px) rotate(8deg)}}
  @keyframes spin{to{rotate:360deg}}
  @keyframes say{0%{opacity:0;transform:translateY(6px)}4%,23%{opacity:1;transform:none}26%,100%{opacity:0}}
}
.inner:has(.loading:not([hidden]))>:not(.loading,.error){display:none}
.loading:not([hidden]){display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;padding:26px 20px;border:1px solid var(--line);border-radius:20px;background:radial-gradient(circle at 50% 0,#e8112a33,transparent 60%),var(--card)}
.face{width:104px;height:104px;border-radius:50%;border:3px solid var(--brand);background:#fff url("img/juju-avatar.webp") center/cover}
.loading h3{font:800 21px/1.25 Montserrat,sans-serif;text-wrap:balance}
.bar{position:relative;width:100%;height:14px;border-radius:99px;overflow:hidden;background:var(--line)}
.bar progress{display:block;width:100%;height:100%;border-radius:99px}
.bar::after{content:"";position:absolute;inset:0;width:35%;background:linear-gradient(90deg,transparent,#ffffff55,transparent);translate:-100%}
.status{font-weight:600}
.tips{display:grid;width:100%;padding:12px 14px;border-radius:12px;background:var(--bg)}
.tips p{grid-area:1/1;opacity:0}.tips p:first-child{opacity:1}
.once{font-size:13px;color:var(--muted)}
.consent{display:flex;gap:8px;align-items:flex-start;cursor:pointer}
.loading .cancel{border:0;background:none;box-shadow:none;color:var(--muted);text-decoration:underline}
@media (prefers-reduced-motion:no-preference){
  .face{animation:bob 1.6s ease-in-out infinite alternate}
  .bar::after{animation:shine 1.5s ease-in-out infinite}
  .tips p,.tips p:first-child{opacity:0;animation:say 12s infinite}
  .tips p:nth-child(2){animation-delay:4s}.tips p:nth-child(3){animation-delay:8s}
  @keyframes shine{to{translate:300%}}
  @keyframes tip{0%{opacity:0}5%,30%{opacity:1}34%,100%{opacity:0}}
  .tips p,.tips p:first-child{animation-name:tip}
}
`;

const MOBILE_CSS = `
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

const TEMPLATE = `
<style>${CSS}${MOBILE_CSS}</style>
<section class="setup">
  <div class="stage">
    <div class="bubble" aria-hidden="true"><span>Hello! I’m Juju</span><span>¡Hola! Soy Juju</span><span>Salut ! Moi, c’est Juju</span><span>Ciao! Sono Juju</span></div>
    ${Object.values(LANGS).map((l, i) => `<span class="flag f${i + 1}" aria-hidden="true">${l.flag.replace("<svg", '<svg preserveAspectRatio="xMidYMid slice"')}</span>`).join("")}
    <div class="floor"></div>
    <img class="juju" src="img/juju-full.webp" alt="Juju, assistente de idiomas da Start Smart">
  </div>
  <div class="inner">
    <h1></h1>
    <p class="lead">Converse, receba a correção na hora e entenda o porquê, em português.</p>
    <fieldset data-key="lang">
      <legend>Qual idioma você quer falar?</legend>
      ${Object.entries(LANGS).map(([code, l]) => `<button type="button" data-value="${code}">${l.flag}${l.name[0].toUpperCase()}${l.name.slice(1)}</button>`).join("")}
    </fieldset>
    <div class="sample"></div>
    <fieldset data-key="level">
      <legend>Qual é o seu nível?</legend>
      <button type="button" data-value="beginner (A1-A2)">Iniciante</button>
      <button type="button" data-value="intermediate (B1-B2)">Intermediário</button>
      <button type="button" data-value="advanced (C1-C2)">Avançado</button>
    </fieldset>
    <p class="error" role="alert" hidden></p>
    <button type="button" class="primary start">Começar a conversar</button>
    <div class="loading" hidden>
      <span class="face" aria-hidden="true"></span>
      <h3>A Juju está se preparando para conversar</h3>
      <div class="bar"><progress max="100" aria-label="Preparação da Juju"></progress></div>
      <p class="status" aria-live="polite"></p>
      <div class="tips"><p>Errar faz parte: a Juju explica cada correção.</p><p>Você também pode falar pelo microfone.</p><p>Seus erros vão para o Caderno, para praticar depois.</p></div>
      <p class="once">A primeira vez é a mais demorada. Pode continuar em outra aba, mas não feche esta.</p>
      <button type="button" class="cancel">Cancelar</button>
    </div>
    <p class="note">Gratuito. Na primeira vez o download é grande, então use Wi-Fi e um computador. Em janela anônima ou com pouco espaço, ele se repete a cada visita.</p>
    <p class="note">Privacidade: a conversa e o caderno ficam neste navegador, mas cada frase que você escreve é enviada ao servidor do Start Smart para correção com o <a href="https://languagetool.org" target="_blank">LanguageTool</a>. Se você usar o microfone, o navegador pode enviar o áudio a um serviço externo, como o do Google no Chrome. Se você marcar a opção abaixo, o servidor também conta, de forma anônima, quais regras de correção foram acionadas: sem a frase, sem seu nome ou conta, agrupado por mês.</p>
    <label class="note consent"><input type="checkbox" class="stats"> Quero ajudar a melhorar a Juju enviando estatísticas anônimas das correções (opcional).</label>
    <button type="button" class="open-notes"></button>
  </div>
</section>
<section class="notes" hidden>
  <header>
    <h2>Caderno de erros</h2>
    <div><button type="button" class="primary practice">Praticar</button> <button type="button" class="clear">Apagar</button> <button type="button" class="close">Voltar</button></div>
  </header>
  <ul></ul>
</section>
<section class="chat" hidden>
  <header>
    <h2 class="teacher"></h2>
    <div><button type="button" class="open-notes"></button> <button type="button" class="reset">Nova conversa</button> <button type="button" class="back">Ajustes</button></div>
  </header>
  <div class="log" role="log">
    <div class="msg assistant intro"></div>
    <div class="chips"></div>
  </div>
  <p class="hint" role="alert" hidden></p>
  <div class="jumpwrap"><button type="button" class="jump" aria-label="Ir para a última mensagem" hidden>Ir para o fim</button></div>
  <form>
    <button type="button" class="mic" aria-pressed="false" title="Falar">Falar</button>
    <textarea rows="1" maxlength="1000"></textarea>
    <button class="primary send">Enviar</button>
    <button type="button" class="stop" hidden>Parar</button>
  </form>
</section>`;

// O navegador pode bloquear o armazenamento; nesse caso só não lembramos a escolha.
const recall = (k) => { try { return localStorage.getItem(`tutor-${k}`); } catch { return null; } };
const remember = (k, v) => { try { localStorage.setItem(`tutor-${k}`, v); } catch { } };

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

// Escolhe sempre o melhor modelo que cabe no espaço livre. Falhas e downloads demorados são tratados depois.
async function choose() {
  // Celular: modelo leve. Computador: o 2B, que carrega bem mais rápido que o 4B.
  // Se não rodar ou baixar devagar, a fila montada em pick() desce para o próximo.
  return indicePadrao();
}

// Espaço que cada modelo precisa, com folga, do melhor ao Llama 1B.
const NEEDED = [3e9, 1.6e9, 7e8];

// Grava blocos vazios até caber o melhor modelo ou o navegador recusar, e apaga tudo depois.
// Devolve a posição do melhor modelo que cabe; MODELS.length quer dizer "nenhum: use só a memória".
async function room(cached) {
  const goal = cached > 0 ? NEEDED[0] - NEEDED[cached] : NEEDED[0];
  const size = 1e8;
  let written = 0;
  try {
    await caches.delete("tutor-teste"); // sobra de um teste interrompido
    const cache = await caches.open("tutor-teste");
    const block = new Uint8Array(size);
    const start = Date.now();
    while (written < goal) {
      // Gravou por 8 segundos sem recusar: o disco aceita, não vale a pena fazer o aluno esperar mais.
      if (Date.now() - start > 8000) { written = goal; break; }
      await cache.put(`./teste-${written}`, new Response(block));
      written += size;
    }
  } catch { }
  await caches.delete("tutor-teste").catch(() => { });
  if (written >= goal) return 0;
  const fit = NEEDED.findIndex((bytes) => written >= bytes);
  return fit < 0 ? MODELS.length : fit;
}

// Compara frases ignorando maiúsculas, pontuação e espaços.
const bare = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

const words = (text) => text.split(/\s+/).filter(Boolean);
const portuguese = (text) => /[áàâãéêíóôõúç]|\b(você|voce|uma?|para|com|não|nao|que|verbo|frase|em)\b/i.test(text);

const NOT_ENGLISH = /(?<!\p{L})(você|voce|não|nao|então|também|está|parabéns|obrigad[oa]|ótimo|muito bem|vamos)(?!\p{L})/iu;

const PORTUGUESE_ONLY = /(?<!\p{L})(você|voce|não|então|também|parabéns|obrigad[oa]|muito bem)(?!\p{L})/iu;

const sentencesOf = (line) => line.split(/(?<=[.!?])\s+/);

// O modelo pequeno às vezes repete os exemplos do prompt como se fossem a resposta.
const COPIED = new Set(Object.values(LANGS).flatMap((l) => l.examples).filter((m) => m.role === "assistant")
  .flatMap((m) => m.content.split("\n"))
  .flatMap((line) => sentencesOf(line.replace(/^(✅|💡|🌐)\s*/u, "")))
  .filter((part) => words(part).length >= 4)
  .map(bare));

// "I'm" e "I am" são a mesma coisa: trocar um pelo outro não é correção.
const expand = (text) => text.replace(/’/g, "'").replace(/\bcan't\b/gi, "can not").replace(/\bwon't\b/gi, "will not")
  .replace(/n't\b/gi, " not").replace(/'m\b/gi, " am").replace(/'re\b/gi, " are").replace(/'ve\b/gi, " have").replace(/'ll\b/gi, " will");

// Controla a conversa: só inglês, sem repetir o aluno e sempre continuando o assunto.
function tidy(lines, written, streaming, lang) {
  const own = lines.map((line) => sentencesOf(line).filter((part) => !COPIED.has(bare(part))).join(" ")).filter(Boolean);
  const talk = [...new Set(own)].filter((line) => !(lang === "en" ? NOT_ENGLISH : PORTUGUESE_ONLY).test(line) && (!written || bare(line) !== bare(written)));
  if (streaming || talk.some((line) => line.includes("?"))) return talk;
  const [thanks, more] = LANGS[lang].more;
  return [...(talk.length ? talk : [thanks]), more];
}

// Cumprimentos e despedidas têm resposta fixa: o modelo pequeno costuma errar justamente neles.
const FIXED = [
  [/^((hi|hello|hey)( there)? )?how are you( today| doing)?$/, "I'm good, thank you!", "How are you today?"],
  [/^(hi|hello|hey)( there| teacher)?$/, "Hello! It's nice to see you.", "How are you today?"],
  [/^good morning( teacher)?$/, "Good morning! It's nice to see you.", "How are you today?"],
  [/^good afternoon( teacher)?$/, "Good afternoon! It's nice to see you.", "How is your day going?"],
  [/^good evening( teacher)?$/, "Good evening! It's nice to see you.", "How was your day?"],
  [/^good night( teacher)?$/, "Good night! Sleep well.", "Will you practice with me again tomorrow?"],
  [/^(bye|goodbye|bye bye|see you( later| tomorrow)?)$/, "Goodbye! You did a good job today.", "Will you come back tomorrow?"],
  [/^(thanks|thank you)( so much| very much)?$/, "You're welcome!", "What do you want to talk about now?"],
];
const fixedReply = (text) => {
  const plain = text.toLowerCase().replace(/[^a-z]+/g, " ").trim();
  return FIXED.find(([pattern]) => pattern.test(plain))?.slice(1);
};

// LanguageTool no servidor do Start Smart. Se falhar ou demorar, a frase segue como estava.
let languageToolPause = 0; // depois de uma recusa, espera antes de tentar de novo

async function languageTool(text, lang, stats) {
  const out = { fixed: text, reasons: [], unavailable: false };
  if (Date.now() < languageToolPause) return { ...out, unavailable: true };
  try {
    const response = await fetch("/api/corrigir", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang, ...stats }), // stats só existe com consentimento
      signal: AbortSignal.timeout(GRAMMAR_TIMEOUT),
    });
    if (response.status === 429 || response.status === 503) {
      languageToolPause = Date.now() + (Number(response.headers.get("retry-after")) || 30) * 1000;
      return { ...out, unavailable: true };
    }
    if (!response.ok) return out;
    let limit = text.length;
    // Do fim para o começo, para as posições continuarem valendo.
    for (const match of (await response.json()).matches.sort((a, b) => b.offset - a.offset)) {
      const end = match.offset + match.length;
      const word = text.slice(match.offset, end);
      const next = match.replacements[0]?.value;
      const kind = match.rule.issueType;
      // Estilo e pontuação opcional ficam de fora; nomes próprios não são erro de escrita.
      if (!next || end > limit || bare(next) === "" || ["style", "typographical", "whitespace", "register"].includes(kind)) continue;
      if (kind === "misspelling" && (word !== word.toLowerCase() || word.length < 4 || next.includes(" "))) continue;
      if (bare(next) === bare(word) && next.toLowerCase() === word.toLowerCase()) continue;
      out.fixed = out.fixed.slice(0, match.offset) + next + out.fixed.slice(end);
      out.reasons.unshift(`O corretor sugere "${next}" no lugar de "${word}".`);
      limit = match.offset;
    }
  } catch { }
  return out;
}

// Separa a resposta em correção (só se passar nas conferências) e conversa.
function analyze(answer, written, checked, streaming, lang) {
  const lines = answer.replaceAll("**", "").split("\n").map((l) => l.trim()).filter(Boolean);
  const pick = (mark) => lines.find((l) => l.startsWith(mark))?.slice(mark.length).trim() || "";
  let free = lines.filter((l) => !/^(✅|💡|🌐)/u.test(l));
  // O modelo às vezes põe a pergunta na linha da correção: aproveita como conversa.
  if (!free.length && !streaming && pick("✅").includes("?")) free = [pick("✅")];
  const talk = tidy(free, written, streaming, lang);
  if (!written) return { talk };
  const fixedTalk = lang === "en" && fixedReply(written);
  if (fixedTalk) return { talk: fixedTalk };

  const translated = pick("🌐");
  if (translated) return { right: translated, why: `Você escreveu em português. Em ${LANGS[lang].name} se diz assim.`, auto: true, talk };

  const { fixed, reasons } = lang === "en" ? applyRules(written) : applyLocal(written, lang);
  // O Harper confere o texto já corrigido pelas regras fixas.
  if (checked?.reasons.length) return { right: checked.fixed, why: [...reasons, ...checked.reasons].join(" "), auto: true, talk };
  if (reasons.length) return { right: fixed, why: reasons.join(" "), sure: true, talk };

  const right = pick("✅");
  const before = new Set(words(written).map(bare));
  const kept = words(right).filter((w) => before.has(bare(w))).length;
  // Descarta "correções" repetidas, em português ou que trocam quase a frase toda.
  if (!right || bare(expand(right)) === bare(expand(written)) || sentencesOf(pick("💡")).some((part) => part && COPIED.has(bare(part))) || (lang === "en" ? /[áàâãéêíóôõúç]/i : /[ãõ]/i).test(written + right) || kept < words(right).length * 0.4) return { talk };
  const why = pick("💡");
  return { right, why: portuguese(why) ? why : "", talk };
}

// Palavras que saíram e que entraram entre a frase do aluno e a correção.
function diff(before, after) {
  const a = words(before), b = words(after);
  const same = (i, j) => bare(a[i]) === bare(b[j]);
  const size = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      size[i][j] = same(i, j) ? size[i + 1][j + 1] + 1 : Math.max(size[i + 1][j], size[i][j + 1]);
  const parts = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(i, j)) { parts.push(["span", b[j]]); i++; j++; }
    else if (i < a.length && (j >= b.length || size[i + 1][j] >= size[i][j + 1])) parts.push(["del", a[i++]]);
    else parts.push(["ins", b[j++]]);
  }
  return parts;
}

const element = (tag, className, ...children) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.append(...children);
  return el;
};

// Recebe só o texto em inglês.
async function speak(text, lang) {
  speechSynthesis.cancel();
  const english = text.replace(/[✅💡*]/gu, "").trim();
  const utterance = new SpeechSynthesisUtterance(english);
  utterance.lang = lang;
  utterance.voice = bestVoice(lang);
  utterance.rate = 0.95;
  speechSynthesis.speak(utterance);
}

class EnglishTutor extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = TEMPLATE;
    this.$ = (s) => root.querySelector(s);
    this.choice = {
      level: recall("level") || "beginner (A1-A2)",
      lang: LANGS[recall("lang")] ? recall("lang") : "en",
    };
    this.busy = false;
    this.checks = new Map();
    this.notes = this.restore("notes").filter((n) => bare(n.wrong ?? "") !== bare(n.right ?? ""));

    for (const group of root.querySelectorAll("fieldset")) {
      const key = group.dataset.key;
      const paint = () => group.querySelectorAll("button").forEach((b) =>
        b.setAttribute("aria-pressed", b.dataset.value === this.choice[key]));
      group.onclick = (e) => {
        const value = e.target.closest("button")?.dataset.value;
        if (!value) return;
        this.choice[key] = value;
        remember(key, value);
        paint();
        if (key === "lang") this.open();
      };
      paint();
    }
    this.open();
    this.setupMic();
    this.voice = setupVoice(this, Recognition, LANGS);
    this.countNotes();
    root.querySelectorAll(".open-notes").forEach((b) => (b.onclick = () => this.openNotes()));
    this.$(".close").onclick = () => this.show(this.back);
    this.$(".clear").onclick = () => {
      if (!confirm(`Apagar as correções de ${LANGS[this.choice.lang].name}?`)) return;
      const mine = this.myNotes();
      this.notes = this.notes.filter((n) => !mine.includes(n));
      remember("notes", JSON.stringify(this.notes));
      this.countNotes();
      this.show(this.back);
    };

    this.$(".start").onclick = () => this.start();
    const stats = this.$(".stats"); // desmarcado por padrão; desmarcar para o envio na hora
    stats.checked = recall("stats") === "sim";
    stats.onchange = () => remember("stats", stats.checked ? "sim" : "nao");
    this.$(".cancel").onclick = () => this.fail("");
    this.$(".back").onclick = () => this.show("setup");
    this.$(".reset").onclick = () => this.reset();
    this.$(".stop").onclick = () => (this.loaded ? this.worker.postMessage({ type: "stop" }) : this.abort("Resposta interrompida."));
    this.$("form").onsubmit = (e) => { e.preventDefault(); navigator.vibrate?.(8); this.send(this.$("textarea").value); };
    const input = this.$("textarea");
    input.oninput = () => { input.style.height = "auto"; input.style.height = `${input.scrollHeight + 2}px`; };
    input.onkeydown = (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.$("form").requestSubmit(); }
    };
    this.setupMobile();
    if (!navigator.gpu) {
      this.fail("Este navegador não consegue rodar a IA. Abra no Chrome ou Edge atualizado, de preferência em um computador.");
      this.$(".start").disabled = true;
    } else this.warm();
  }

  disconnectedCallback() { this.unmobile?.(); this.voice?.close(); this.mic?.abort(); window.speechSynthesis?.cancel(); this.kill(); this.grammar?.terminate(); this.grammar = null; this.pending = null; this.setBusy?.(false); }

  // Título e ícone da aba no idioma escolhido. Dentro de outro site, não mexe em nada.
  brandTab(code) {
    if (!/^Professor de /.test(document.title)) return;
    document.title = `Professor de ${LANGS[code].name}`;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const draw = canvas.getContext("2d");
    draw.fillStyle = "#3346d3";
    draw.fillRect(0, 0, 64, 64);
    draw.fillStyle = "#fff";
    draw.font = "bold 34px sans-serif";
    draw.textAlign = "center";
    draw.textBaseline = "middle";
    draw.fillText(code.toUpperCase(), 32, 34);
    const icon = document.querySelector('link[rel="icon"]');
    if (icon) icon.href = canvas.toDataURL();
  }

  // Troca os textos, os assuntos e a conversa para o idioma escolhido.
  open() {
    const lang = LANGS[this.choice.lang];
    const [start, wrong, right, why] = lang.sample;
    this.$("h1").textContent = `Fale ${lang.name} sem medo de errar`;
    this.$(".sample").replaceChildren(
      element("p", "", `${start} `, element("del", "", wrong), " ", element("ins", "", right), "."),
      element("p", "", why));
    this.$(".teacher").textContent = `Juju · ${lang.name}`;
    this.brandTab(this.choice.lang);
    this.$(".intro").textContent = `${lang.hello} Escreva em ${lang.name} do jeito que conseguir, ou escolha um assunto:`
      + (this.choice.lang === "en" ? "" : ` A correção em ${lang.name} é mais limitada que em inglês e pode deixar erros passarem.`);
    this.$("textarea").placeholder = lang.write;
    this.$("textarea").setAttribute("aria-label", `Sua mensagem em ${lang.name}`);
    this.$("textarea").value = "";
    this.$(".chips").replaceChildren(...TOPICS.map((label, i) => {
      const chip = element("button", "", label);
      chip.type = "button";
      chip.onclick = () => this.topic(label, lang.topics[i], OPENERS[this.choice.lang][i]);
      return chip;
    }));
    this.shadowRoot.querySelectorAll(".log .msg:not(.intro)").forEach((el) => el.remove());
    this.history = this.restore(historyKey(this.choice.lang));
    for (const m of this.history) {
      if (m.checked) this.checks.set(m.content, m.checked);
      if (m.role === "user") this.bubble("user", m.label || m.content);
      else {
        this.reply = this.bubble("assistant", "");
        const asked = this.history[this.history.indexOf(m) - 1];
        this.answer = clean(m.content);
        this.addListen(this.reply, this.render(asked?.label ? "" : asked?.content));
      }
    }
    this.$(".chips").hidden = this.history.length > 0;
    this.countNotes();
  }

  // Celular: ao entrar na conversa ou no Caderno, a Juju ocupa a tela toda (como um app de mensagens),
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
      this.style.setProperty("--vv-h", `${Math.round(h)}px`);
      this.style.setProperty("--vv-top", `${Math.round(vv?.offsetTop ?? 0)}px`);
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
    if (screen !== "chat") this.voice?.close();
    this.toggleAttribute("busy", screen !== "setup");
    this.$(".setup").hidden = screen !== "setup";
    this.$(".chat").hidden = screen !== "chat";
    this.$(".notes").hidden = screen !== "notes";
    this.screen = screen;
    this.sync?.();
    if (screen === "chat") { if (!window.matchMedia("(pointer: coarse)").matches) this.$("textarea").focus({ preventScroll: true }); this.scroll(); }
    else { this.mic?.abort(); window.speechSynthesis?.cancel(); }
  }

  loading(on) {
    this.toggleAttribute("busy", on);
    this.$(".loading").hidden = !on;
    this.$(".start").hidden = on;
    this.shadowRoot.querySelectorAll("fieldset").forEach((f) => (f.disabled = on));
  }

  async start() {
    this.$(".error").hidden = true;
    if (this.loaded) return this.show("chat");
    this.loading(true);
    if (this.choice.lang === "en") this.startGrammar(); // o Harper só confere inglês
    // Já está carregando em segundo plano: só acompanha, sem recomeçar. Ao ficar pronta, abre o chat.
    if (this.warming) { this.warming = false; return; }
    this.$("progress").removeAttribute("value");
    this.$(".status").textContent = "Preparando o professor…";
    navigator.storage?.persist?.(); // ajuda o modelo baixado a ficar no cache
    if (await this.pick()) this.spawn();
  }

  // Começa a carregar o modelo assim que a página da Juju abre, enquanto o aluno escolhe idioma e nível.
  // Se der qualquer problema, fica quieta: o botão de começar faz o carregamento normal.
  warm() {
    if (this.loaded || this.worker) return;
    this.warming = true;
    navigator.storage?.persist?.();
    if (this.choice.lang === "en") this.startGrammar();
    this.pick().then((ok) => { if (ok) this.spawn(); });
  }

  // Monta a fila: o escolhido, os mais leves e, por último, os melhores.
  async pick() {
    const run = (this.run = (this.run || 0) + 1);
    const first = await choose();
    if (run !== this.run) return false; // o aluno cancelou enquanto escolhíamos
    const order = MODELS.map((_, i) => i);
    this.queue = [...order.slice(first), ...order.slice(0, first).reverse()];
    this.step = this.queue.shift();
    this.retried = false;
    this.memory = false; // true: não grava o modelo no navegador
    this.replyTries = 0;
    this.started = 0;
    this.sped = false;
    // Nada cabe no disco: vai direto ao leve na memória, sem tentar e recomeçar.
    if (first === MODELS.length) {
      this.memory = true;
      this.step = LIGHT;
      this.queue = MODELS.map((_, i) => i).slice(LIGHT + 1);
    }
    return run === this.run;
  }

  spawn(discard) {
    this.kill();
    this.worker = startWorker("./worker.js");
    this.worker.onmessage = ({ data }) => this.receive(data);
    this.worker.onerror = (e) => { e.preventDefault(); this.recover(e.message || "network"); };
    this.worker.postMessage({ type: "load", model: MODELS[this.step], discard, memory: this.memory });
    this.watch(LOAD_TIMEOUT);
  }

  kill() {
    this.started = 0;
    clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.worker?.terminate();
    this.worker = null;
    this.loaded = false;
  }

  watch(limit) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.recover("timeout"), limit);
  }

  // Qualquer falha passa por aqui: tenta de novo, depois o modelo reserva, e só então avisa.
  recover(error) {
    console.warn("english-tutor:", error);
    const replying = this.pending && this.loaded;
    const loadingModel = !this.loaded;
    this.kill();
    let discard;
    if (replying) {
      this.replyTries += 1;
      if (this.replyTries === 2 && this.step < MODELS.length - 1) {
        this.step += 1;
      } else if (this.replyTries > 1) return this.abort("Não consegui responder agora. Sua mensagem voltou para a caixa: tente enviar de novo.");
    } else if (loadingModel) {
      if (/webgpu|adapter/i.test(error)) return this.giveUp(error);
      if (isSpace(error) && !this.memory) {
        // Sem espaço: apaga o download incompleto e passa a usar só a memória, com os leves.
        discard = MODELS[this.step];
        this.memory = true;
        this.queue = MODELS.map((_, i) => i).slice(LIGHT);
        this.step = this.queue.shift();
        this.retried = false;
      } else if (isNetwork(error) && !this.retried) this.retried = true;
      else if (this.queue.length) {
        // Erro que não é rede, espaço nem demora: o aparelho não roda esse modelo. Apaga e não tenta mais.
        if (!isNetwork(error) && error !== "timeout" && this.step < LIGHT) {
          discard = MODELS[this.step];
          remember("failed", this.step);
        }
        this.step = this.queue.shift();
        this.retried = false;
      } else if (!this.memory) {
        this.memory = true; // última tentativa, sem depender do armazenamento
        this.retried = false;
      } else return this.giveUp(error);
    } else return; // parado e sem pedido: recarrega no próximo envio
    if (this.pending) this.wait("Reiniciando o professor…");
    else this.$(".status").textContent = "Tentando de outro jeito…";
    this.spawn(discard);
  }

  giveUp(error) {
    if (this.warming) { this.warming = false; this.run = (this.run || 0) + 1; return; } // aquecimento falhou: sem aviso, o botão tenta de novo
    if (this.pending) this.abort(explain(error));
    else this.fail(explain(error));
  }

  // Desiste da resposta atual sem perder o que o aluno escreveu.
  abort(message) {
    this.run = (this.run || 0) + 1;
    this.kill();
    const sent = this.pending && this.history.pop();
    if (sent && !sent.label) this.$("textarea").value = sent.content;
    this.pending = null;
    this.reply.classList.remove("dots");
    this.reply.removeAttribute("aria-label");
    this.reply.textContent = message;
    this.setBusy(false);
  }

  fail(message) {
    this.warming = false;
    this.run = (this.run || 0) + 1;
    this.kill();
    this.pending = null;
    this.setBusy(false);
    this.loading(false);
    this.$(".error").textContent = message;
    this.$(".error").hidden = !message;
    this.show("setup");
  }

  setBusy(busy) {
    this.busy = busy;
    this.$(".send").hidden = busy;
    this.$(".stop").hidden = !busy;
    this.$(".reset").disabled = this.$(".back").disabled = this.$(".chat .open-notes").disabled = busy;
    if (!busy) this.dispatchEvent(new Event("tutor-idle"));
  }

  restore(key) {
    try {
      const saved = JSON.parse(recall(key));
      return Array.isArray(saved) ? saved.filter((m) => typeof (m?.content ?? m?.right) === "string") : [];
    } catch { return []; }
  }

  save() { remember(historyKey(this.choice.lang), JSON.stringify(this.history.slice(-60))); }

  // Guarda no caderno só as correções que foram mostradas.
  note(wrong, { right, why }) {
    if (!right || this.myNotes().some((n) => n.wrong === wrong)) return;
    this.notes = [{ wrong, right, why, lang: this.choice.lang }, ...this.notes].slice(0, 200);
    remember("notes", JSON.stringify(this.notes));
    this.countNotes();
  }

  // Só os erros do idioma escolhido. Anotações antigas, sem idioma, contam como inglês.
  myNotes() { return this.notes.filter((n) => (n.lang || "en") === this.choice.lang); }

  // Exercício sem IA: reescrever cada frase errada e comparar com a correção guardada.
  practice(list, i = 0, hits = 0) {
    const li = element("li", "");
    this.$(".notes ul").replaceChildren(li);
    this.$(".practice").disabled = this.$(".clear").disabled = true;
    const button = element("button", "primary", "Conferir");
    button.type = "button";
    if (i >= list.length) {
      button.textContent = "Voltar ao caderno";
      button.onclick = () => this.openNotes();
      li.append(element("strong", "", `Você acertou ${hits} de ${list.length}.`), button);
      return;
    }
    const note = list[i];
    const input = element("input", "");
    input.setAttribute("aria-label", "Sua resposta");
    input.autocomplete = "off";
    input.spellcheck = false;
    const result = element("p", "");
    result.setAttribute("aria-live", "polite");
    const same = (text) => bare(expand(text));
    let right;
    button.onclick = () => {
      if (right !== undefined) return this.practice(list, i + 1, hits + right);
      if (!input.value.trim()) return input.focus();
      right = same(input.value) === same(note.right) ? 1 : 0;
      input.readOnly = true;
      result.replaceChildren(element("strong", "", right ? "Certo!" : `O certo é: ${note.right}`), element("small", "", note.why || ""));
      button.textContent = "Próxima";
      button.focus();
    };
    input.onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); button.click(); } };
    li.append(element("small", "", `Frase ${i + 1} de ${list.length}. Escreva do jeito certo, em ${LANGS[this.choice.lang].name}:`), element("del", "", note.wrong), input, button, result);
    input.focus();
  }

  countNotes() {
    this.shadowRoot.querySelectorAll(".open-notes").forEach((b) => (b.textContent = `Caderno (${this.myNotes().length})`));
  }

  openNotes() {
    this.back = this.$(".chat").hidden ? "setup" : "chat";
    const mine = this.myNotes();
    this.$(".notes h2").textContent = `Caderno de ${LANGS[this.choice.lang].name}`;
    this.$(".practice").disabled = this.$(".clear").disabled = !mine.length;
    this.$(".practice").onclick = () => this.practice(mine);
    const items = mine.map((n) => {
      const li = document.createElement("li");
      for (const [tag, text] of [["del", n.wrong], ["strong", n.right], ["small", n.why]]) {
        const el = document.createElement(tag);
        el.textContent = text;
        li.append(el);
      }
      return li;
    });
    if (!items.length) {
      const li = document.createElement("li");
      li.textContent = "Suas correções aparecem aqui. Converse em inglês para começar.";
      items.push(li);
    }
    this.$(".notes ul").replaceChildren(...items);
    this.show("notes");
  }

  addListen(bubble, result) {
    this.lastResult = result; // o modo de voz lê daqui
    if (!window.speechSynthesis || !result.spoken) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "listen";
    button.textContent = "Ouvir";
    button.onclick = () => speak(result.spoken, LANGS[this.choice.lang].speech);
    bubble.append(button);
  }

  setupMic() {
    const button = this.$(".mic");
    if (!Recognition) { button.hidden = true; return; }
    const input = this.$("textarea");
    const hint = this.$(".hint");
    const idle = () => { this.mic = null; button.setAttribute("aria-pressed", "false"); button.textContent = "Falar"; };
    button.onclick = () => {
      if (this.mic) return this.mic.stop();
      window.speechSynthesis?.cancel();
      hint.hidden = true;
      const mic = new Recognition();
      mic.lang = LANGS[this.choice.lang].speech;
      mic.interimResults = true;
      const typed = input.value.trim();
      mic.onresult = (e) => {
        const heard = [...e.results].map((r) => r[0].transcript).join("");
        input.value = `${typed} ${heard}`.trim();
        input.oninput();
      };
      mic.onerror = (e) => {
        if (e.error === "aborted") return;
        hint.textContent = e.error === "not-allowed"
          ? "Permita o uso do microfone no navegador para falar."
          : "Não consegui ouvir. Tente de novo ou digite.";
        hint.hidden = false;
      };
      mic.onend = idle;
      try { mic.start(); } catch { return; }
      this.mic = mic;
      button.setAttribute("aria-pressed", "true");
      button.textContent = "Ouvindo…";
    };
  }

  reset() {
    this.voice?.close();
    this.history = [];
    this.save();
    window.speechSynthesis?.cancel();
    this.shadowRoot.querySelectorAll(".log .msg:not(.intro)").forEach((el) => el.remove());
    this.$(".chips").hidden = false;
  }

  bubble(role, text) {
    const el = document.createElement("div");
    el.className = `msg ${role}`;
    el.textContent = text;
    this.$(".log").append(el);
    this.scroll();
    return el;
  }

  scroll() { this.$(".log").scrollTop = this.$(".log").scrollHeight; }

  // Monta a resposta só com texto, para nunca interpretar HTML vindo do modelo.
  render(written, streaming) {
    this.frame = 0;
    const log = this.$(".log");
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    // Enquanto chega, ignora a linha de correção ainda pela metade.
    const answer = streaming ? this.answer.replace(/(^|\n)\s*(✅|💡|🌐)[^\n]*$/u, "") : this.answer;
    let { right, why, sure, auto, talk } = analyze(answer, written, this.checks.get(written), streaming, this.choice.lang);
    // Sugestão só da IA é a menos confiável: aparece como tal e não vai para o caderno.
    const ai = !sure && !auto;
    if (ai && this.step >= LIGHT) right = "";
    const result = { right: ai ? "" : right, why, talk, spoken: [right, ...talk].filter(Boolean).join(" ") };
    // O modo voz adianta o áudio das frases prontas, mas só do texto que já passou pelo tidy(): o que ele cortaria nunca é adiantado.
    if (streaming && this.fast) { this.draftTalk = talk; this.dispatchEvent(new Event("tutor-draft")); }
    const nodes = [];
    if (right) {
      const sentence = element("p", "sentence");
      for (const [tag, word] of diff(written, right)) sentence.append(element(tag, "", word), " ");
      const card = element("div", "card", element("p", "title", ai ? "Sugestão da IA" : "Quase lá! Veja a correção"), sentence);
      if (why) card.append(element("p", "why", `💡 ${why}`));
      if (!sure) card.append(element("p", "warn", ai ? "Pode estar errada. Confira antes de decorar." : "Correção automática: pode ter erros."));
      nodes.push(card);
    }
    // Respondeu em português e não saiu tradução: avisa mesmo assim.
    if (!right && written && writtenInPortuguese(written, this.choice.lang)) {
      const name = LANGS[this.choice.lang].name;
      nodes.push(element("div", "card", element("p", "title", "Você escreveu em português"), element("p", "why", `💡 Tente dizer em ${name}. Se faltar uma palavra, escreva o que conseguir.`)));
    }
    talk.forEach((line, i) => nodes.push(element("p", i === talk.length - 1 && line.endsWith("?") ? "question" : "", line)));
    if (nodes.length) {
      this.reply.classList.remove("dots");
      this.reply.removeAttribute("aria-label");
      this.reply.replaceChildren(...nodes);
    }
    if (atEnd) this.scroll();
    return result;
  }

  // Mostra os três pontinhos (e, se houver, um aviso) no balão da resposta.
  wait(status = "") {
    const typing = document.createElement("span");
    typing.className = "typing";
    typing.append(...[1, 2, 3].map(() => document.createElement("i")));
    this.reply.classList.add("dots");
    this.reply.setAttribute("aria-label", status || "Pensando");
    this.reply.replaceChildren(status, typing);
    this.raw = this.answer = "";
  }

  topic(label, prompt, opener) {
    if (this.busy) return;
    this.mic?.abort();
    window.speechSynthesis?.cancel();
    this.$(".chips").hidden = true;
    this.bubble("user", label);
    this.history.push({ role: "user", content: prompt, label }, { role: "assistant", content: opener });
    this.reply = this.bubble("assistant", "");
    this.answer = opener;
    this.addListen(this.reply, this.render(""));
    this.save();
  }

  // Próxima fala do roteiro, se a conversa começou por um assunto e ele ainda não acabou.
  scripted() {
    const start = this.history.findLastIndex((m) => m.label);
    if (start < 0) return;
    const said = this.history.slice(start).filter((m) => m.role === "assistant").map((m) => bare(m.content));
    const list = SCRIPT[this.choice.lang][TOPICS.indexOf(this.history[start].label)] ?? [];
    return list.find((q) => !said.some((old) => old.includes(bare(sentencesOf(q).at(-1)))));
  }

  // O modelo pequeno costuma repetir a própria pergunta: troca por uma que ainda não apareceu.
  blend(line, written) {
    const lines = (this.answer || "").replaceAll("**", "").split("\n").map((l) => l.trim()).filter(Boolean);
    const marked = lines.filter((l) => /^(✅|💡|🌐)/u.test(l));
    const said = this.history.filter((m) => m.role === "assistant").map((m) => bare(m.content));
    // Só entra um comentário curto, novo, sem pergunta e que não repita o aluno.
    const comment = lines.filter((l) => !/^(✅|💡|🌐)/u.test(l)).flatMap(sentencesOf).find((part) =>
      bare(part) && !part.includes("?") && words(part).length <= 20 && bare(part) !== bare(written) && !COPIED.has(bare(part)) &&
      !PORTUGUESE_ONLY.test(part) && !said.some((old) => old.includes(bare(part))));
    // Com comentário da IA, sai o "Entendo." do roteiro, para não sobrar.
    // A pergunta da IA vence só se for nova, curta, falar do que o aluno disse
    // e a anterior tiver sido do roteiro (ou a abertura). Senão, vai a do roteiro.
    const keys = words(written).map(bare).filter((w) => w.length >= 5 && !["porque", "estoy", "quiero", "tengo", "because", "really"].includes(w));
    const start = this.history.findLastIndex((m) => m.label);
    const last = this.history.slice(start).filter((m) => m.role === "assistant");
    const script = SCRIPT[this.choice.lang].flat().map((q) => bare(sentencesOf(q).at(-1)));
    const turn = last.length < 2 || script.some((q) => bare(last.at(-1).content).includes(q));
    const own = turn && lines.filter((l) => !/^(✅|💡|🌐)/u.test(l)).flatMap(sentencesOf).find((part) =>
      part.includes("?") && words(part).length <= 18 && !PORTUGUESE_ONLY.test(part) && !COPIED.has(bare(part)) &&
      !said.some((old) => old.includes(bare(part))) && keys.some((k) => bare(part).includes(k.slice(0, 5))));
    if (own) return [...marked, comment, own].filter(Boolean).join("\n");
    const parts = sentencesOf(line);
    const question = comment && parts.length > 1 ? parts.slice(1).join(" ") : line;
    return [...marked, comment, question].filter(Boolean).join("\n");
  }

  unrepeat(result) {
    if (this.scripted()) return result;
    const lang = this.choice.lang;
    const said = this.history.filter((m) => m.role === "assistant").map((m) => bare(m.content));
    const questions = result.talk.flatMap(sentencesOf).filter((part) => part.includes("?"));
    const generic = result.talk.includes(LANGS[lang].more[1]);
    if (!generic && !questions.some((q) => said.some((old) => old.includes(bare(q))))) return result;
    const pool = FOLLOW[lang];
    const next = pool.find((q) => !said.some((old) => old.includes(bare(q)))) ?? pool[said.length % pool.length];
    const marked = this.answer.split("\n").filter((l) => /^\s*(✅|💡|🌐)/u.test(l));
    this.answer = [...marked, next].join("\n");
    const asked = this.history.at(-1);
    return this.render(asked.label ? "" : asked.content);
  }

  // Prompt do modelo leve: inclui o nível do aluno e o assunto escolhido, se houver.
  chatPrompt(lang) {
    const level = LEVEL_RULES[this.choice.level] ?? "";
    const start = this.history.findLastIndex((m) => m.label);
    const index = start < 0 ? -1 : TOPICS.indexOf(this.history[start].label);
    const topic = index < 0 ? "" : ` The conversation topic is ${TOPIC_EN[index]}. Stay on this topic.`;
    return CHAT.replaceAll("{lang}", lang.english).replace("{level}", level).replace("{topic}", topic);
  }

  send(text, label) {
    text = text.trim();
    if (!text || this.busy) return;
    this.mic?.abort();
    window.speechSynthesis?.cancel();
    this.$("textarea").value = "";
    this.$("textarea").style.height = "auto";
    this.$(".chips").hidden = true;
    this.bubble("user", label || text);
    this.history.push({ role: "user", content: text, label });
    this.checking = this.check(this.history.at(-1));
    this.reply = this.bubble("assistant", "");
    this.setBusy(true);
    let recent = this.history.slice(-(this.fast ? 6 : HISTORY)).map(({ role, content }) => ({ role, content }));
    if (recent[0].role !== "user") recent = recent.slice(1);
    const lang = LANGS[this.choice.lang];
    const system = SYSTEM.replaceAll("{lang}", lang.english).replace("{level}", this.choice.level);
    // No modo voz a IA só conversa (o corretor cuida dos erros): tira as linhas de correção do histórico.
    const talkOnly = (text) => text.split("\n").filter((l) => !/^\s*(✅|💡|🌐)/u.test(l)).join("\n").trim();
    const turns = recent.map((m) => ({ ...m, content: this.fast && m.role === "assistant" ? talkOnly(clean(m.content)) || clean(m.content) : clean(m.content) }));
    this.pending = this.step >= LIGHT || this.fast // modo voz: pedido curto, sem exemplos, para responder mais rápido
      ? [{ role: "system", content: this.chatPrompt(lang) }, ...turns]
      : [{ role: "system", content: system }, ...lang.examples, ...turns];
    // Frase em português: em vez de conversar, a IA só traduz.
    this.translating = !label && writtenInPortuguese(text, this.choice.lang);
    if (this.translating) this.pending = [{ role: "system", content: `Translate the Portuguese text into ${lang.english}. Reply with the translation only.` }, { role: "user", content: text }];
    this.replyTries = 0;
    if (this.loaded) { this.wait(); return this.ask(); }
    this.wait("Reiniciando o professor…");
    this.pick().then((ok) => ok && this.spawn());
  }

  async ask() {
    const turn = (this.turn = (this.turn || 0) + 1);
    const pending = this.pending;
    this.watch(REPLY_TIMEOUT);
    if (!this.fast) await this.checking; // no modo voz, a conferência roda junto com a IA (e é esperada no fim)
    // Se a resposta foi cancelada ou o professor reiniciou enquanto conferia, não envia.
    if (turn !== this.turn || pending !== this.pending || !this.loaded) return;
    mark("ia-pedido"); // medição do modo voz (sem efeito fora dele)
    this.worker.postMessage({ type: "chat", messages: pending, maxTokens: this.fast ? 100 : undefined });
  }

  startGrammar() {
    if (this.grammar) return;
    this.waiting = new Map();
    try {
      this.grammar = startWorker("./grammar.js");
    } catch { return; } // sem o Harper, o app continua com as regras e o modelo
    this.grammar.onmessage = ({ data }) => this.waiting.get(data.id)?.(data);
    this.grammar.onerror = (e) => e.preventDefault();
  }

  // Confere a frase do aluno: regras fixas, Harper (só inglês) e LanguageTool.
  check(message) {
    const lang = this.choice.lang;
    if (message.label || writtenInPortuguese(message.content, lang)) return;
    return this.harper(message.content, lang).then(async (local) => {
      // Só com consentimento: vão os identificadores das regras, nunca a frase em si.
      const stats = recall("stats") === "sim"
        ? { contar: true, regras: (lang === "en" ? applyRules : applyLocal)(message.content, lang).ids }
        : undefined;
      const remote = await languageTool(local.fixed, lang, stats);
      this.correctorNotice(remote.unavailable);
      const reasons = [...local.reasons, ...remote.reasons];
      if (!reasons.length) return;
      message.checked = { fixed: remote.fixed, reasons };
      this.checks.set(message.content, message.checked);
    });
  }

  // Avisa o aluno quando a frase passou sem o LanguageTool.
  correctorNotice(unavailable) {
    const hint = this.$(".hint");
    const text = "Um dos corretores está indisponível agora. Algumas correções podem faltar.";
    if (unavailable) { hint.textContent = text; hint.hidden = false; }
    else if (hint.textContent === text) hint.hidden = true;
  }

  harper(content, lang) {
    const text = (lang === "en" ? applyRules(content) : applyLocal(content, lang)).fixed;
    const same = { fixed: text, reasons: [] };
    if (lang === "en") this.startGrammar();
    if (lang !== "en" || !this.grammar) return Promise.resolve(same);
    const id = (this.checkId = (this.checkId || 0) + 1);
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(same), GRAMMAR_TIMEOUT);
      this.waiting.set(id, (result) => { clearTimeout(timer); resolve(result); });
      this.grammar.postMessage({ id, text });
    }).finally(() => this.waiting.delete(id));
  }

  async receive({ type, text, percent }) {
    if (type === "progress") {
      this.watch(LOAD_TIMEOUT);
      // texto mais acolhedor durante o download, mantendo o percentual real
      const stage = percent < 25 ? "Começando" : percent < 60 ? "Indo bem" : percent < 90 ? "Já passou da metade" : "Quase pronta";
      this.$(".status").textContent = /^Baixando/.test(text) && percent != null ? (percent >= 1 ? `${stage} · ${Math.round(percent)}%` : "Começando…") : text;
      if (percent != null) this.$("progress").value = percent;
      // Mede a velocidade real do download e, se for demorar demais, troca por um menor.
      this.started ||= Date.now();
      const seconds = (Date.now() - this.started) / 1000;
      const devagar = percent > 0 ? (seconds * (100 - percent)) / percent > MAX_DOWNLOAD : seconds > 90; // 0% depois de 90 s: parado
      if (!this.sped && !this.memory && this.step < LIGHT && seconds > 60 && devagar) {
        this.step += 1; // sem travar em um só salto: se o próximo também for lento, desce de novo (para no mais leve)
        this.queue = this.queue.filter((i) => i !== this.step);
        this.$("progress").removeAttribute("value");
        this.$(".status").textContent = "Internet lenta: trocando por uma versão mais leve…";
        this.spawn();
      }
    }
    if (type === "ready") {
      clearTimeout(this.timer);
      this.loaded = true;
      if (!this.memory) remember("cached", MODELS[this.step]);
      if (this.warming) { this.warming = false; return; } // pronta antes do aluno começar: ele abre o chat na hora
      if (this.pending) { this.wait(); return this.ask(); }
      this.loading(false);
      this.show("chat");
    }
    if (type === "token") {
      this.watch(REPLY_TIMEOUT);
      if (!this.raw) { this.firstToken = Date.now(); this.tokens = 0; mark("primeiro-token"); }
      this.tokens += 1;
      this.raw += text;
      this.answer = clean(this.raw);
      if (!this.answer.trim() || this.translating || this.scripted()) return;
      const asked = this.history.at(-1);
      this.frame ||= requestAnimationFrame(() => this.render(asked.label ? "" : asked.content, true)); // no máximo uma atualização por quadro
    }
    if (type === "done") {
      if (this.fast) { // a conferência da frase do aluno precisa estar pronta antes de montar a resposta
        const pending = this.pending;
        await this.checking;
        if (this.pending !== pending) return;
      }
      clearTimeout(this.timer);
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.pending = null;
      this.reply.classList.remove("dots");
      this.reply.removeAttribute("aria-label");
      const asked = this.history.at(-1);
      console.info("english-tutor: resposta do modelo:", this.answer);
      if (this.translating) {
        const out = (this.answer || "").trim().split("\n")[0].replace(/^["“«\s]+|["”»\s]+$/g, "");
        this.answer = out && !writtenInPortuguese(out, this.choice.lang) && bare(out) !== bare(asked.content) ? `🌐 ${out}` : "";
      }
      const line = this.scripted();
      // No roteiro, a IA corrige e comenta a resposta; a pergunta vem do roteiro.
      if (line) this.answer = this.blend(line, asked.content);
      let result = this.answer && this.render(asked.label ? "" : asked.content);
      if (result) result = this.unrepeat(result); // atalhos de assunto não são erros
      if (result?.spoken) {
        this.history.push({ role: "assistant", content: this.answer });
        this.addListen(this.reply, result);
        this.save();
        this.note(asked.content, result);
      } else { this.reply.textContent = "Não consegui responder. Tente escrever de outro jeito."; this.history.pop(); }
      this.setBusy(false);
    }
    if (type === "error") this.recover(text);
  }
}

customElements.define("english-tutor", EnglishTutor);