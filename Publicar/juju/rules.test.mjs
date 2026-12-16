// Rode com: npm test
// O mais importante aqui: frase CERTA não pode ser "corrigida".
// Ao criar uma regra, acrescente um caso em CASOS, na mesma posição da regra em RULES:
//   [frase errada, correção esperada, frase certa parecida, outra frase certa...]
import { test } from "node:test";
import assert from "node:assert/strict";
import { RULES, applyRules } from "./rules.js";

const CASOS = [
  // ---------- "ter" em português, "to be" em inglês ----------
  ["I have 25 years.", "I am 25 years old.", "I have 2 years of experience.", "I have 25 years to pay it."],
  ["He is 30 years.", "He is 30 years old.", "He is 2 years ahead.", "I am 5 years into this job."],
  ["I have hungry.", "I am hungry.", "I have cold feet.", "I have hot water and cold water."],
  ["I have a doubt.", "I have a question.", "I have no doubt.", "I have a doubt about that plan."],
  ["I am agree.", "I agree.", "I am agreeing with you."],
  ["I born in 1990.", "I was born in 1990.", "I was born in 1990.", "I am born again."],
  ["I am of Brazil.", "I am from Brazil.", "I am from Brazil.", "I am of the same opinion."],
  ["I am not agree.", "I don't agree.", "I don't agree."],
  ["Are you agree?", "Do you agree?", "Are you agreeing with me?"],
  ["How is your name?", "What is your name?", "How is your name pronounced?", "How is your family?"],
  ["Congratulations for your new job.", "Congratulations on your new job.", "Congratulations for winning."],
  ["I want to go to there.", "I want to go there.", "I want to go there."],

  // ---------- concordância ----------
  ["Everyone are here.", "Everyone is here.", "Are you sure everyone is here?"],
  ["Everyone have a phone.", "Everyone has a phone.", "Does everyone have a phone?"],
  ["He don't know.", "He doesn't know.", "They don't know."],
  ["It don't work.", "It doesn't work.", "Why don't we make it work?", "The things in it don't matter."],
  ["She have a car.", "She has a car.", "Does she have a car?", "I saw her have lunch.", "I watched him have a fit."],
  ["I has a dog.", "I have a dog.", "Neither you nor I has to go."],
  ["They is here.", "They are here.", "The man with you is my boss."],
  ["We was tired.", "We were tired.", "The man next to you was my boss."],
  ["He are late.", "He is late.", "Tom and he are late."],
  ["There has a problem.", "There is a problem.", "The man there has a problem."],
  ["There have many cars.", "There are many cars.", "The people there have many cars."],
  ["People is nice.", "People are nice.", "Helping people is rewarding.", "One of the people is late."],
  ["People was angry.", "People were angry.", "Meeting people was the best part."],
  ["People has rights.", "People have rights.", "Knowing people has helped me.", "The number of people has grown."],

  // ---------- auxiliares e verbos ----------
  ["I didn't went.", "I didn't go.", "I didn't go."],
  ["Did you saw it?", "Did you see it?", "What I did he saw.", "Did you see it?"],
  ["She doesn't likes it.", "She doesn't like it.", "She doesn't like it."],
  ["I can to swim.", "I can swim.", "I have a can to open."],
  ["She can speaks French.", "She can speak French.", "The will lives on.", "In a can goes the soup."],
  ["I want go home.", "I want to go home.", "I want go-karts.", "We need travel insurance."],
  ["I enjoy read.", "I enjoy reading.", "I enjoy work life.", "I enjoyed play time."],
  ["I look forward to see you.", "I look forward to seeing you.", "I look forward to seeing you."],
  ["I am working here since 2020.", "I have been working here since 2020.", "I am working since you asked me to.", "I'm leaving since nobody cares."],

  // ---------- passado com marcador de tempo ----------
  ["Yesterday I go out.", "Yesterday I went out.", "Yesterday I read that we work too much."],
  ["I visit my aunt last week.", "I visited my aunt last week.", "I visit my aunt every week."],

  // ---------- preposições ----------
  ["It depends of you.", "It depends on you.", "It depends on you."],
  ["She is married with a doctor.", "She is married to a doctor.", "He is married with a son.", "They married with my blessing.", "He married with a smile."],
  ["I listen music.", "I listen to music.", "Listen music lovers!"],
  ["I go to home.", "I go home.", "Go to home page.", "I go to home improvement stores."],
  ["I go to the work.", "I go to work.", "I am going to the work site."],
  ["I run at the morning.", "I run in the morning.", "Look at the morning sky."],
  ["See you in Monday.", "See you on Monday.", "She works in Monday Island."],
  ["It is different of mine.", "It is different from mine.", "This is different of course."],
  ["We discussed about money.", "We discussed money.", "We discussed about an hour.", "We had a discussion about money."],
  ["Explain me this.", "Explain this to me.", "Explain me this word."],
  ["Can you explain me how it works?", "Can you explain to me how it works?", "Let me explain.", "Can you explain to me how it works?"],
  ["He said me the truth.", "He told me the truth.", "He said me too.", "He said my name."],

  // ---------- expressões ----------
  ["Can I make a question?", "Can I ask a question?", "The teacher made a question bank.", "They make a question mark."],
  ["I did a mistake.", "I made a mistake.", "What mistakes did you make?"],
  ["I very like it.", "I really like it.", "I very much like it."],

  // ---------- substantivos, quantidade e comparação ----------
  ["I need informations.", "I need information.", "He informs me."],
  ["The childs are here.", "The children are here.", "The child's toy is here."],
  ["Much people came.", "Many people came.", "I like people very much."],
  ["It is more better.", "It is better.", "It is more or less better."],
  ["It is more easy.", "It is easier.", "We need more easy wins.", "We need more small cars."],
  ["It's the most best.", "It's the best.", "It is the most best-selling book."],
  ["I run all days.", "I run every day.", "All days are good.", "I work all days of the week."],
  ["I ate a apple.", "I ate an apple.", "I ate a banana."],
  ["It is an university.", "It is a university.", "It is an uninformed opinion."],
  ["She is teacher.", "She is a teacher.", "She is teacher of the year."],

  // ---------- duração ----------
  ["I live here for 5 years.", "I have lived here for 5 years.", "I work here for two years ago."],
  ["She works here since 2019.", "She has worked here since 2019.", "She works here on weekdays."],

  // ---------- ordem das palavras e falsos amigos ----------
  ["I like very much pizza.", "I like pizza very much.", "I like very much this song.", "I like a lot of pizza."],
  ["I pretend to travel.", "I intend to travel.", "Kids pretend to work."],
  ["I went to the college to study law.", "I went to college to study law.", "I went to the college library."],

  // ---------- mais preposições ----------
  ["She is good in math.", "She is good at math.", "It is good in soup."],
  ["I am interested on art.", "I am interested in art.", "I am interested for two reasons."],
  ["I arrived to home.", "I arrived home.", "I arrived in home office."],
  ["I arrived to the airport.", "I arrived at the airport.", "We arrived to find it closed."],
  ["I think in you.", "I think about you.", "I think in her voice."],
  ["I dream with you.", "I dream about you.", "I dream with my eyes open."],
  ["I am afraid with dogs.", "I am afraid of dogs.", "I am afraid with you here."],
  ["I rest in the weekend.", "I rest on the weekend.", "I read it in the weekend edition."],
  ["Please wait me.", "Please wait for me.", "Wait her turn to end."],
  ["Ask to him to come.", "Ask him to come.", "I asked to see it."],

  // ---------- verbos ----------
  ["Let's to eat.", "Let's eat.", "Let's get to work."],
  ["He made me to cry.", "He made me cry.", "He made it to work."],
  ["I finished to eat.", "I finished eating.", "I stopped to smoke.", "I finished to work on time."],
  ["I will went.", "I will go.", "I can saw this board.", "I will saw the wood."],
  ["I am want to go.", "I want to go.", "I am wanting nothing."],
  ["She has went home.", "She has gone home.", "She has gone home."],
  ["I have ate.", "I have eaten.", "All I have saw blades.", "What I have did not work."],

  // ---------- quantidade, plural e comparação ----------
  ["The peoples are here.", "The people are here.", "The peoples of Asia."],
  ["Two mans came.", "Two men came.", "He mans the desk.", "She foots the bill."],
  ["We bought equipments.", "We bought equipment.", "He furnishes the house."],
  ["I have two dog.", "I have two dogs.", "I have a two year old.", "We need two day passes."],
  ["I don't have many money.", "I don't have much money.", "There are many money changers.", "How many water bottles?"],
  ["It is more bigger than mine.", "It is bigger than mine.", "We need more water than that."],
  ["He is more tall than me.", "He is taller than me.", "He is more talented than me."],
  ["There is many cars.", "There are many cars.", "There is two-factor authentication.", "There is a lot of people skills involved."],

  // ---------- expressões ----------
  ["I stay with cold.", "I am cold.", "I stay with cold showers."],
  ["I have shame.", "I am embarrassed.", "I have shame on my list."],
  ["Let's make a party.", "Let's have a party.", "They make a party platform."],
  ["I need to take a decision.", "I need to make a decision.", "Take a deep breath."],
  ["I win money working.", "I earn money working.", "I win money betting."],
  ["How do you call this?", "What do you call this?", "How do you call your mom?"],
  ["I came for learn.", "I came to learn.", "Orders for buy and sell.", "Thank you for see-through bags."],
];

const semMudanca = (frase) => {
  const r = applyRules(frase);
  assert.equal(r.fixed, frase, `"corrigiu" uma frase certa: ${frase}`);
  assert.deepEqual(r.reasons, [], `motivos inesperados em: ${frase}`);
  assert.deepEqual(r.ids ?? [], [], `regra disparada sem mudar a frase: ${frase}`);
};

test("toda regra tem um caso de teste", () => {
  assert.equal(CASOS.length, RULES.length, "Regra nova ou removida? Atualize CASOS na mesma posição de RULES.");
  CASOS.forEach(([errada, , ...certas], i) => {
    assert.ok(certas.length, `caso ${i + 1} sem frase certa parecida`);
    assert.ok(errada.search(RULES[i][0]) >= 0, `regra ${i + 1} (${RULES[i][2]}) não pega: ${errada}`);
  });
});

test("frases erradas são corrigidas", async (t) => {
  for (const [errada, esperada] of CASOS) {
    await t.test(errada, () => {
      const { fixed, reasons } = applyRules(errada);
      assert.equal(fixed, esperada);
      assert.ok(reasons.length, "correção sem explicação");
    });
  }
});

test("frases certas parecidas ficam intactas", async (t) => {
  for (const [, , ...certas] of CASOS) for (const frase of certas) await t.test(frase, () => semMudanca(frase));
});

test("uma correção não é corrigida de novo", async (t) => {
  for (const [, esperada] of CASOS) await t.test(esperada, () => semMudanca(esperada));
});

// Textos corretos variados: pegam falso positivo de regra nova que ninguém pensou em testar.
// Sempre que um aluno relatar uma "correção" errada, acrescente a frase aqui.
const CERTAS = [
  "Hi, my name is Ana and I am 28 years old.",
  "I live in São Paulo, but I was born in Recife.",
  "She has worked at a bank for five years.",
  "Yesterday we went to the park and had a great time.",
  "Did you see the game last night?",
  "He doesn't like coffee, but he drinks tea every day.",
  "There are many people in the office today.",
  "I would like to speak with the manager, please.",
  "I'm looking forward to hearing from you.",
  "Could you give me some information about the course?",
  "My children are playing in the garden.",
  "I usually go to work by bus in the morning.",
  "It depends on the weather.",
  "She is married to an engineer.",
  "I have been studying English since 2024.",
  "This exercise is easier than the last one.",
  "What do you call this in English?",
  "I made a mistake, so I asked a question.",
  "Were you at home when they arrived?",
  "If I were you, I would take the job.",
  "I suggest that he have a rest.",
  "Its color is nice, and it's cheap.",
  "We were well aware of the risks.",
  "I'll be there in an hour.",
];

test("textos corretos do dia a dia ficam intactos", async (t) => {
  for (const frase of CERTAS) await t.test(frase, () => semMudanca(frase));
});

test("ortografia corrige o erro e respeita a caixa e o apóstrofo", () => {
  assert.equal(applyRules("Teh WICH freind").fixed, "The WHICH friend");
  assert.equal(applyRules("I don’t know").fixed, "I don't know"); // só normaliza o apóstrofo
  for (const frase of ["Wont you come?", "Its mine.", "I cant stand his cant.", "We were ill.", "The restaurant's family."]) semMudanca(frase);
});

test("a correção mantém a maiúscula do começo da frase", () => {
  assert.equal(applyRules("Much books are old.").fixed, "Many books are old.");
  assert.equal(applyRules("There is many cars.").fixed, "There are many cars.");
});
