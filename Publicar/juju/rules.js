// Regras fixas para os erros mais comuns de brasileiros. Elas não dependem do modelo.
// Só entra aqui o que é erro em praticamente qualquer contexto: na dúvida, é melhor não corrigir.
// Cada regra: [o que procurar, como trocar, explicação].

// presente: passado
const PAST = { go: "went", goes: "went", have: "had", has: "had", eat: "ate", eats: "ate", see: "saw", sees: "saw",
  buy: "bought", buys: "bought", make: "made", makes: "made", take: "took", takes: "took", come: "came", comes: "came",
  get: "got", gets: "got", meet: "met", meets: "met", drink: "drank", drinks: "drank", sleep: "slept", sleeps: "slept",
  work: "worked", works: "worked", study: "studied", studies: "studied", play: "played", plays: "played",
  watch: "watched", watches: "watched", visit: "visited", visits: "visited" };

// passado: forma base
const BASE = { went: "go", saw: "see", ate: "eat", had: "have", made: "make", took: "take", came: "come", got: "get",
  bought: "buy", knew: "know", found: "find", gave: "give", told: "tell", said: "say", wrote: "write", drank: "drink",
  slept: "sleep", left: "leave", met: "meet", worked: "work", liked: "like", studied: "study", played: "play",
  watched: "watch", wanted: "want", visited: "visit" };

// terceira pessoa: forma base
const SINGULAR = { likes: "like", wants: "want", works: "work", knows: "know", goes: "go", has: "have", does: "do",
  lives: "live", speaks: "speak", eats: "eat", plays: "play", studies: "study", needs: "need" };

const ING = { go: "going", play: "playing", read: "reading", watch: "watching", travel: "traveling", study: "studying",
  work: "working", cook: "cooking", swim: "swimming", run: "running", learn: "learning", see: "seeing",
  meet: "meeting", hear: "hearing", visit: "visiting", talk: "talking", eat: "eating", smoke: "smoking" };

const JOBS = "teacher|student|doctor|nurse|engineer|lawyer|driver|developer|programmer|designer|dentist|actor|actress|singer|waiter|chef|manager";

const any = (table) => Object.keys(table).join("|");
const rule = (source, replacement, reason) => [new RegExp(source, "gi"), replacement, reason];
const END = "(?=\\s*(?:[.!?,;]|$|and\\b|but\\b))"; // fim da ideia
const FECHA = "(?=\\s*(?:[.!?,;]|$)|\\s+(?:and|but|now|today|tonight|after|early|late|by|at)\\b)"; // nada que forme um composto depois
const WHEN = "yesterday|last (?:night|week|weekend|month|year)";
const SUBJECT = "I|you|he|she|we|they";
const START = "(^|[.!?]\\s+)"; // começo de frase

const PASSADO = "Ação no passado pede o verbo no passado.";

// ---------- ortografia: erros de escrita mais comuns ----------
// O Harper só aceita correção de palavra com 5+ letras e distância 1 (veja grammar.js).
// Esta tabela cobre o que ele descarta: palavras curtas, trocas de letras e cognatos em português.
// Só entram formas que NÃO são palavras do inglês, para nunca corrigir algo certo.
export const SPELLING = {
  // trocas de letras e erros de digitação em palavras curtas
  teh: "the", hte: "the", adn: "and", taht: "that", waht: "what", jsut: "just", wich: "which", whihc: "which",
  thier: "their", theyre: "they're", thats: "that's", whats: "what's",
  // contrações sem apóstrofo (só as que não são palavras do inglês)
  dont: "don't", doesnt: "doesn't", didnt: "didn't", isnt: "isn't", wasnt: "wasn't", arent: "aren't",
  couldnt: "couldn't", wouldnt: "wouldn't", shouldnt: "shouldn't", havent: "haven't", hasnt: "hasn't",
  // erros comuns de brasileiros
  becouse: "because", becuase: "because", becose: "because",
  freind: "friend", frend: "friend", freinds: "friends", frends: "friends",
  realy: "really", relly: "really", diferent: "different", diferrent: "different", diffrent: "different",
  importent: "important", importan: "important", intresting: "interesting", interesing: "interesting", intersting: "interesting",
  alot: "a lot", definately: "definitely", definitly: "definitely", recieve: "receive", beleive: "believe",
  tomorow: "tomorrow", tommorow: "tomorrow", tommorrow: "tomorrow", togheter: "together", togather: "together",
  writting: "writing", begining: "beginning", comming: "coming", runing: "running", geting: "getting", swiming: "swimming",
  enviroment: "environment", goverment: "government", adress: "address", excelent: "excellent", necesary: "necessary",
  occured: "occurred", untill: "until", peaple: "people", poeple: "people", famly: "family", beautifull: "beautiful",
  sucess: "success", sucessful: "successful", probaly: "probably", prefered: "preferred", seperate: "separate",
  accomodate: "accommodate", recomend: "recommend", nowdays: "nowadays", unfortunatly: "unfortunately",
  finaly: "finally", usualy: "usually", actualy: "actually", especialy: "especially", wensday: "Wednesday", wendsday: "Wednesday",
  // palavras em português escritas no meio da frase em inglês
  importante: "important", diferente: "different", interessante: "interesting", inteligente: "intelligent",
  restaurante: "restaurant", exemplo: "example", familia: "family", "família": "family",
  possivel: "possible", "possível": "possible", necessario: "necessary", "necessário": "necessary", "difícil": "difficult", dificil: "difficult",
};

const SPELLING_WORDS = new RegExp(`(?<![\\p{L}'])(${Object.keys(SPELLING).join("|")})(?![\\p{L}'])`, "giu");

// Mantém a caixa da palavra original: Teh -> The, WICH -> WHICH.
function keepCase(original, fixed) {
  if (original.length > 1 && original === original.toUpperCase()) return fixed.toUpperCase();
  if (original[0] === original[0].toUpperCase()) return fixed[0].toUpperCase() + fixed.slice(1);
  return fixed;
}

export const RULES = [
  // ---------- "ter" em português, "to be" em inglês ----------
  rule(`\\bI have (\\d+) years(?: old)?${END}`, "I am $1 years old", 'Em inglês, a idade usa o verbo "to be": I am 25 years old.'),
  rule(`\\b(I am|I'm|he is|she is) (\\d+) years${END}`, "$1 $2 years old", 'Para idade, diga "years old".'),
  rule(`\\bI (?:have|am with) (hungry|thirsty|sleepy|afraid|cold|hot)${END}`, "I am $1", 'Fome, sede, sono, medo, frio e calor usam "to be": I am hungry.'),
  rule(`\\bI have (?:a )?doubt${END}`, "I have a question", 'Para "tenho uma dúvida", diga "I have a question". "Doubt" é desconfiança.'),
  rule("\\bI(?: am|'m) agree\\b", "I agree", '"Agree" já é um verbo: diga "I agree", sem "am".'),
  rule("\\bI(?: am)? born\\b(?! again\\b)", "I was born", 'Nascimento fica no passado: "I was born".'),
  rule("\\bI(?: am|'m) of (Brazil)\\b", "I am from $1", 'Origem usa "from": I am from Brazil.'),

  rule("\\bI(?: am|'m) not agree\\b", "I don't agree", '\"Agree\" é verbo: a negativa é \"I don\'t agree\".'),
  rule(`${START}are you agree\\b`, "$1Do you agree", 'Com \"agree\", a pergunta usa \"do\": Do you agree?'),
  rule("\\bhow is your name\\b(?=\\s*(?:[?.!,]|$))", (m) => `${m[0] === "H" ? "What" : "what"} is your name`, 'Para perguntar o nome, use \"What is your name?\".'),
  rule("\\b(congratulations) for (?=(?:your|the|this|my|his|her)\\b)", "$1 on ", 'O certo é \"congratulations on\".'),
  rule("\\b(go|goes|went|going) to there\\b", "$1 there", 'Antes de \"there\" não vai \"to\".'),

  // ---------- concordância ----------
  rule(`${START}(everyone|everybody) are\\b`, "$1$2 is", '\"Everyone\" é singular: use \"is\".'),
  rule(`${START}(everyone|everybody) have\\b`, "$1$2 has", '\"Everyone\" é singular: use \"has\".'),
  rule("\\b(he|she) don't\\b", "$1 doesn't", "Com he e she, a negativa é doesn't."),
  rule(`${START}it don't\\b`, "$1It doesn't", "Com it, a negativa é doesn't."),
  rule("(?<!\\b(?:does|did|doesn't|didn't|will|won't|can|can't|could|would|should|may|might|must|make|makes|made|let|lets|help|see|saw|hear|heard|and|suggest that|suggests that|suggested that|recommend that|recommends that|insist that|insists that|demand that|demands that)\\s)\\b(he|she) have\\b", "$1 has", 'Com he e she, "have" vira "has".'),
  rule("(?<!\\bnor )\\bI has\\b", "I have", 'Com I, use "have".'),
  rule(`${START}(you|we|they) is\\b`, "$1$2 are", 'Com you, we e they, use "are".'),
  rule(`${START}(you|we|they) was\\b`, "$1$2 were", 'No passado, you, we e they usam "were".'),
  rule(`${START}(he|she|it) are\\b`, "$1$2 is", 'Com he, she e it, use "is".'),
  rule(`${START}there has (a|an|one)\\b`, "$1There is $2", 'Para "tem" no sentido de "existe", use "there is" ou "there are".'),
  rule(`${START}there (?:have|has) (many|a lot of people)\\b`, "$1There are $2", 'Para "tem" no sentido de "existe", use "there are".'),
  rule("(?<!\\bof (?:the |these |those |my )?)(?<!ing )\\bpeople is\\b", "people are", '"People" é plural, por isso usa "are".'),
  rule("(?<!\\bof (?:the |these |those |my )?)(?<!ing )\\bpeople was\\b", "people were", '"People" é plural, por isso usa "were".'),
  rule("(?<!\\bof (?:the |these |those |my )?)(?<!ing )\\bpeople has\\b", "people have", '"People" é plural, por isso usa "have".'),

  // ---------- auxiliares e verbos ----------
  rule(`\\b(didn't|did not) (${any(BASE)})\\b`, (m, aux, verb) => `${aux} ${BASE[verb.toLowerCase()]}`, "Depois de didn't, o verbo fica na forma base."),
  rule(`(^|[.!?]\\s+|\\b(?:what|where|when|why|how) )did (${SUBJECT}) (${any(BASE)})\\b`, (m, before, who, verb) => `${before}did ${who} ${BASE[verb.toLowerCase()]}`, 'Em perguntas com "did", o verbo fica na forma base.'),
  rule(`\\b(doesn't|does not) (${any(SINGULAR)})\\b`, (m, aux, verb) => `${aux} ${SINGULAR[verb.toLowerCase()]}`, "Depois de doesn't, o verbo fica sem o s."),
  rule(`\\b(${SUBJECT}|it) (can|could|should|must) to\\b`, "$1 $2", 'Depois de can, could, should e must não vai "to".'),
  rule(`(?<!\\b(?:the|a|my|his|her) )\\b(can|could|should|must|will|would) (${any(SINGULAR).replace("|does", "").replace("|needs", "")})\\b`, (m, modal, verb) => `${modal} ${SINGULAR[verb.toLowerCase()]}`, "Depois de um verbo modal (can, will...), o verbo fica sem o s."),
  rule(`\\b(${SUBJECT}) (want|wants|need|needs|would like) (go|eat|learn|buy|see|speak|travel|visit|be)\\b(?!-| (?:further|insurance|documents?|agents?|plans?|tips|information|permits?)\\b)`, "$1 $2 to $3", 'Depois de want, need e would like, use "to" antes do verbo.'),
  rule(`\\b(enjoy|enjoys|enjoyed) (?:to )?(${any(ING)})\\b(?!-| (?:life|time|day|hours|group|area)\\b)`, (m, verb, next) => `${verb} ${ING[next.toLowerCase()]}`, 'Depois de "enjoy", o verbo termina em -ing.'),
  rule("\\b(look(?:ing)? forward to) (see|meet|hear|visit)\\b", (m, start, verb) => `${start} ${ING[verb.toLowerCase()]}`, 'Depois de "look forward to", o verbo termina em -ing.'),
  rule("\\bI(?: am|'m) (\\w+ing)\\b(?=[^.!?]*\\bsince (?:\\d|yesterday\\b|last\\b|then\\b|childhood\\b|monday\\b|tuesday\\b|wednesday\\b|thursday\\b|friday\\b|saturday\\b|sunday\\b|january\\b|february\\b|march\\b|april\\b|may\\b|june\\b|july\\b|august\\b|september\\b|october\\b|november\\b|december\\b|this (?:morning|week|month|year)\\b|I was\\b))", "I have been $1", 'Algo que começou no passado e continua usa "have been": I have been working since 2020.'),

  // ---------- passado com marcador de tempo ----------
  rule(`\\b((?:${WHEN}),? (?:${SUBJECT})) (${any(PAST)})\\b`, (m, start, verb) => `${start} ${PAST[verb.toLowerCase()]}`, PASSADO),
  rule(`(?<!\\b(?:did|didn't|do|don't|does|doesn't|will|won't|can|can't|could|would|should|may|might|must) )\\b(${SUBJECT}) (${any(PAST)})((?: to)?(?: (?:the|a|my))? \\w+ (?:${WHEN}))${END}`, (m, who, verb, rest) => `${who} ${PAST[verb.toLowerCase()]}${rest}`, PASSADO),

  // ---------- preposições ----------
  rule("\\b(depend|depends|depended|depending) of\\b", "$1 on", 'O certo é "depend on".'),
  rule("\\bmarried with (?=(?:a|an|my|him|her)\\b)(?!(?:a|an|my|her) (?:\\w+ )?(?:child|children|kids?|son|daughter|baby|smile|blessing|consent|permission|family|ring)\\b)", "married to ", 'Casado com alguém é "married to".'),
  rule("\\b(listen|listens|listened|listening) (music|the radio)\\b(?! (?:lovers|fans)\\b)", "$1 to $2", '"Listen" pede "to": listen to music.'),
  rule(`\\b(go|goes|went|going) to home\\b${FECHA}`, "$1 home", 'Antes de "home" não vai "to": go home.'),
  rule(`\\b(go|goes|went|going) to the work\\b${FECHA}`, "$1 to work", 'Quando é o seu trabalho, não se usa "the": go to work.'),
  rule("\\bat the (morning|afternoon|evening)\\b(?=\\s*(?:[.!?,;]|$))", "in the $1", 'Partes do dia usam "in": in the morning.'),
  rule("\\bin (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)(?=\\s*(?:[.!?,]|$|morning\\b|night\\b))", "on $1", 'Dias da semana usam "on": on Monday.'),
  rule("\\bdifferent of\\b(?! course\\b)", "different from", 'O certo é "different from".'),
  rule("\\b(discuss|discussed|discussing) about\\b(?! (?:an?|half|one|two|three|\\d+)\\b[^.!?]*\\b(?:hours?|minutes?)\\b)", "$1", '"Discuss" não leva "about".'),
  // "explain me this" pede outra ordem; antes de outros complementos, é melhor não mexer.
  rule("\\b(explain|explains|explained) me (this|that|it)\\b(?=\\s*(?:[.!?,;]|$))", "$1 $2 to me", 'A coisa explicada vem antes da pessoa: explain this to me.'),
  rule("\\b(explain|explains|explained) me\\b(?=\\s*(?:[.!?,;]|$)|\\s+(?:how|why|what|if)\\b)", "$1 to me", 'O certo é \"explain to me\".'),
  rule("\\b(he|she|they) said me\\b(?! too\\b)", "$1 told me", 'Para "me disse", use "told me".'),

  // ---------- expressões ----------
  rule("\\b(make|makes|made|making) a question\\b(?![- ](?:bank|mark|paper)s?\\b)", (m, verb) => `${{ make: "ask", makes: "asks", made: "asked", making: "asking" }[verb.toLowerCase()]} a question`, 'Fazer uma pergunta é "ask a question".'),
  rule("(?<=\\b(?:I|you|he|she|we|they|to|don't|didn't) )(do|does|did) (a mistake|mistakes)\\b", (m, verb, rest) => `${{ do: "make", does: "makes", did: "made", }[verb.toLowerCase()]} ${rest}`, 'Cometer um erro é "make a mistake".'),
  rule("\\bI very (like|love|enjoy)\\b", "I really $1", '"Very" não vai antes de verbo. Use "really".'),

  // ---------- substantivos, quantidade e comparação ----------
  rule("\\b(informations|advices|homeworks)\\b", (m) => m.slice(0, -1), "Information, advice e homework não têm plural."),
  rule("\\b(childs|childrens)\\b", "children", 'O plural de "child" é "children".'),
  rule("\\bmuch (people|friends|things|books|cars|words|days|years)\\b", "many $1", 'Com coisas que se contam, use "many".'),
  rule("\\bmore (better|worse|easier|bigger)\\b", "$1", 'Esses adjetivos já são comparativos, sem "more".'),
  rule("\\bmore (easy|big|small|old|fast|cheap)\\b(?! \\w+ing)(?=\\s*(?:[.!?,]|$|than\\b))", (m, word) => ({ easy: "easier", big: "bigger", small: "smaller", old: "older", fast: "faster", cheap: "cheaper" })[word.toLowerCase()], "Adjetivos curtos formam o comparativo com -er."),
  rule("\\bthe most (best|worst)\\b(?!-)", "the $1", '"Best" e "worst" já são superlativos.'),
  rule(`\\b(every|all) days\\b(?! (?:of|are|were)\\b)`, "every day", '"Todos os dias" é "every day".'),
  rule("\\ba (apple|orange|egg|hour|idea|umbrella|engineer|English)\\b", "an $1", 'Antes de som de vogal, use "an".'),
  rule("\\ban (university|uniform|car|book|house|dog)\\b", "a $1", 'Antes de som de consoante, use "a".'),

  // ---------- artigo com profissão ----------
  rule(`\\b(I am|I'm|he is|he's|she is|she's) (${JOBS})${END}`, (m, who, job) => `${who} ${/^[aeiou]/i.test(job) ? "an" : "a"} ${job}`, 'Profissão pede "a" ou "an": She is a teacher.'),

  // ---------- duração: "há 5 anos" ----------
  rule(`\\b(I|you|we|they) (live|work|study) ((?:here|there|in \\w+|at \\w+|English) )?(for (?:\\d+|two|three|four|five|many) (?:years|months)|since \\d{4})${END}`, (m, who, verb, place, time) => `${who} have ${{ live: "lived", work: "worked", study: "studied" }[verb.toLowerCase()]} ${place || ""}${time}`, 'Algo que começou no passado e continua usa "have": I have lived here for 5 years.'),
  rule(`\\b(he|she) (lives|works|studies) ((?:here|there|in \\w+|at \\w+|English) )?(for (?:\\d+|two|three|four|five|many) (?:years|months)|since \\d{4})${END}`, (m, who, verb, place, time) => `${who} has ${{ lives: "lived", works: "worked", studies: "studied" }[verb.toLowerCase()]} ${place || ""}${time}`, 'Algo que começou no passado e continua usa "has": She has worked here for 5 years.'),

  // ---------- ordem das palavras ----------
  rule("\\b(like|likes|liked|love|loves|loved|enjoy|enjoys) (very much|a lot) (pizza|music|coffee|soccer|football|movies|chocolate|English|animals|books|this|that|it)\\b(?=\\s*(?:[.!?,;]|$))", "$1 $3 $2", '"Very much" e "a lot" vão depois do que você gosta: I like pizza very much.'),

  // ---------- falsos amigos ----------
  rule("\\bI pretend to (travel|study|work|buy|move|visit|learn|go)\\b", "I intend to $1", '"Pretend" é fingir. Para "pretendo", use "intend to" ou "plan to".'),
  rule("\\b(go|going|went) to (?:the|a) college\\b(?= to (?:study|learn))", "$1 to college", 'Para ir estudar, diga "go to college", sem artigo.'),

  // ---------- mais preposições ----------
  rule("\\b(good|bad|great|terrible) in (English|math|soccer|football|cooking|sports)\\b", "$1 at $2", 'Ser bom ou ruim em algo é "good at" ou "bad at".'),
  rule("\\binterested (?:on|for|about) (?!the other hand|(?:\\w+ )?reasons?\\b)", "interested in ", 'O certo é "interested in".'),
  rule(`\\b(arrive|arrives|arrived|arriving) (?:to|in) (home)\\b${FECHA}`, "$1 $2", 'Antes de "home" não vai preposição: arrive home.'),
  rule("\\b(arrive|arrives|arrived|arriving) to\\b(?= (?:the|an?|my|his|her|our|their|this|that|school|work)\\b)", "$1 at", 'Depois de "arrive" use "at" ou "in", não "to".'),
  rule(`\\b(think|thinking|thought) in (you|him|her|me)\\b${FECHA}`, "$1 about $2", 'Pensar em alguém é "think about".'),
  rule("\\b(dream|dreams|dreamed|dreaming) with\\b(?! (?:(?:my|your|his|her) )?eyes\\b)", "$1 about", 'Sonhar com é "dream about".'),
  rule("\\b(afraid|scared) (?:with|from) (?=(?:dogs|cats|spiders|snakes|the dark)\\b)", "$1 of ", 'Ter medo de é "afraid of".'),
  rule(`\\bin the (weekend)\\b${FECHA}`, "on the $1", 'O certo é "on the weekend".'),
  rule("\\b(wait|waits|waited|waiting) (me|him|her|us|them)\\b(?=\\s*(?:[.!?,]|$))", "$1 for $2", '"Wait" pede "for": wait for me.'),
  rule("\\b(ask|asks|asked) to (me|him|her|us|them) (?=(?:to|if|about|for)\\b)", "$1 $2 ", '"Ask" não leva "to" antes da pessoa.'),

  // ---------- verbos ----------
  rule("\\b(let's|lets us) to\\b", "$1", 'Depois de "let\'s" não vai "to".'),
  rule("\\b(made|make|makes|let|lets) (me|him|her|us|them) to (?=(?:go|do|cry|laugh|feel|study|work|know)\\b)", "$1 $2 ", 'Depois de make e let, o verbo vai sem "to".'),
  rule("\\b(stop|finish|finished|finishes) to (work|study|talk|read|eat|smoke)\\b(?=\\s*(?:[.!?]|$))", (m, v, next) => v.toLowerCase() === "stop" ? m : `${v} ${ING[next.toLowerCase()] || next}`, 'Depois de "finish", o verbo termina em -ing.'),
  rule("\\b(will|would|can|could|should|must) (went|ate|bought|made|took|came|got)\\b", (m, modal, verb) => `${modal} ${BASE[verb.toLowerCase()]}`, "Depois de um verbo modal, o verbo fica na forma base."),
  rule(`\\bI(?: am|'m) (?:(want|need|know|understand|have) (?=(?:to|a|an|the|my|this|that|it)\\b)|(like|love) (?=(?:to|pizza|coffee|music)\\b))`, "I $1$2 ", 'Aqui não vai "am" antes do verbo.'),
  rule("\\b(have|has) (went)\\b", "$1 gone", 'Depois de have/has, use o particípio: gone.'),
  rule("\\b(have|has) (saw|ate|took|did)\\b(?! (?:not|blades?)\\b)", (m, aux, v) => `${aux} ${{ saw: "seen", ate: "eaten", took: "taken", did: "done" }[v.toLowerCase()]}`, "Depois de have/has, use o particípio."),

  // ---------- quantidade, plural e comparação ----------
  rule("\\b(peoples)\\b(?= (?:are|were|in|who|like)\\b)", "people", '"People" já é plural.'),
  rule("\\b(mans|womans|foots|tooths|mouses)\\b(?! (?:the|an?)\\b)", (m) => ({ mans: "men", womans: "women", foots: "feet", tooths: "teeth", mouses: "mice" })[m.toLowerCase()], "Esse plural é irregular."),
  rule("\\b(equipments|furnitures|knowledges)\\b", (m) => m.slice(0, -1), "Essa palavra não tem plural."),
  rule("\\b(two|three|four|five|six|seven|eight|nine|ten|many) (year|month|day|book|friend|brother|sister|car|dog|cat)\\b(?![- ](?:old\\b|\\w+))", "$1 $2s", "Depois de um número maior que um, use o plural."),
  rule("\\bmany (money|water|time|information)\\b(?=\\s*(?:[.!?,;]|$)|\\s+(?:to|in|on|for|and|but|left)\\b)", "much $1", 'Com coisas que não se contam, use "much".'),
  rule("\\b(more|less) (\\w+er) than\\b(?<!\\b(?:more|less) (?:water|beer|paper|butter|sugar|money|soccer|summer|winter|dinner|other|computer|teacher|number|power) than)", (m, more, adj) => /^(bigger|smaller|older|younger|faster|slower|taller|cheaper|easier|happier)$/i.test(adj) ? `${adj} than` : m, "O comparativo com -er não leva more."),
  rule("\\bmore (tall|short|young|slow|happy) than\\b", (m, w) => `${{ tall: "taller", short: "shorter", young: "younger", slow: "slower", happy: "happier" }[w.toLowerCase()]} than`, "Adjetivos curtos formam o comparativo com -er."),
  rule("\\bthere is (many|two|three|four|five|a lot of people)\\b(?!-| skills\\b)", "there are $1", 'Com plural, use "there are".'),

  // ---------- expressões ----------
  rule("\\bI (?:stay|am staying) with (hungry|thirsty|sleepy|cold|hot)\\b(?! \\w+s\\b)", "I am $1", 'Fome, sede, sono, frio e calor usam "to be".'),
  rule("\\bI have (?:shame|ashamed)\\b(?! on\\b)", "I am embarrassed", 'Para "tenho vergonha", diga "I am embarrassed".'),
  rule("\\b(make|makes|made) a (party)\\b(?! (?:platform|game|line|leader)\\b)", (m, v, n) => `${{ make: "have", makes: "has", made: "had" }[v.toLowerCase()]} a ${n}`, 'Fazer uma festa é "have a party" ou "throw a party".'),
  rule("\\b(take|takes|took) a decision\\b", (m, v) => `${{ take: "make", takes: "makes", took: "made" }[v.toLowerCase()]} a decision`, 'Tomar uma decisão é "make a decision".'),
  rule("\\bwin money (?=working\\b|at work\\b)", "earn money ", 'Ganhar dinheiro trabalhando é "earn money".'),
  rule("\\bhow do you call\\b(?= (?:this|that|it|an?|the)\\b)", "what do you call", 'Para "como se chama", use "What do you call...?".'),
  rule("\\bfor (learn|buy|see|improve)\\b(?!-| (?:and|or|more)\\b)", "to $1", 'Para indicar objetivo, use "to" antes do verbo.'),
];

export function applyRules(text) {
  let fixed = text.replace(/’/g, "'");
  const reasons = [];
  const ids = new Set(); // identifica as regras acionadas, sem nada da frase
  // Ortografia primeiro, para as regras de gramática já verem as palavras certas.
  fixed = fixed.replace(SPELLING_WORDS, (word) => {
    const right = keepCase(word, SPELLING[word.toLowerCase()]);
    const reason = `Escreva "${right}", não "${word}".`;
    if (!reasons.includes(reason)) reasons.push(reason);
    ids.add(`orto:${word.toLowerCase()}`);
    return right;
  });
  for (const [pattern, replacement, reason] of RULES) {
    // Se o trecho começava com maiúscula, a correção também começa: "There is many" -> "There are many".
    const next = fixed.replace(pattern, (match, ...groups) => {
      const out = typeof replacement === "function"
        ? replacement(match, ...groups)
        : replacement.replace(/\$(\d)/g, (_, n) => groups[n - 1] ?? "");
      return /^\p{Lu}/u.test(match) ? out.charAt(0).toUpperCase() + out.slice(1) : out;
    });
    if (next !== fixed) {
      ids.add(pattern.source);
      if (!reasons.includes(reason)) reasons.push(reason);
    }
    fixed = next;
  }
  return { fixed, reasons, ids: [...ids] };
}
