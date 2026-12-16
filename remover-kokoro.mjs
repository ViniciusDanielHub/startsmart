#!/usr/bin/env node
// PATCH: remove o Kokoro do projeto. A Juju passa a falar só com a voz padrão do navegador
// (a do Google, no Chrome; a do sistema nos outros).
//
// Uso, na pasta do projeto startsmart:
//     node remover-kokoro.mjs
//     npm test
//
// O que ele faz:
//   - Publicar/juju/voz.js     : tira o Kokoro do modo de voz (fala só pelo navegador).
//   - Publicar/juju/tutor.js   : tira o Kokoro do botão "Ouvir".
//   - Publicar/juju/preload.js : para de baixar o modelo de voz em segundo plano.
//   - Apaga kokoro.js, kokoro-worker.js e os testes que só existiam por causa dele.
//
// Funciona no código original e também se você já aplicou o patch "aplicar-patch-voz-fallback".
// Seguro: só grava se TODOS os trechos forem encontrados, guarda tudo na pasta ".antes-sem-kokoro"
// (para desfazer, copie de volta), mantém CRLF/LF e pode ser rodado de novo sem estragar nada.

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const RAIZ = process.argv[2] ?? process.cwd();
const JUJU = join("Publicar", "juju");
const BACKUP = join(RAIZ, ".antes-sem-kokoro");

// de: texto atual (uma lista = aceita qualquer uma das versões, desde que só uma apareça 1x).
const EDITAR = [
  {
    arquivo: "voz.js",
    trocas: [
      {
        de: `import { kokoroReady, prepareKokoro, settleKokoro, speakKokoro, stopKokoro, warmKokoro } from "./kokoro.js";
`,
        para: ``,
      },
      {
        de: `    speechSynthesis.cancel();
    stopKokoro();
  };`,
        para: `    speechSynthesis.cancel();
  };`,
      },
      {
        de: `    settleKokoro([]); // nova vez do aluno: nada do que foi adiantado antes serve mais
    cancel();
    warmedTexts.clear();
    set("listening");`,
        para: `    cancel();
    set("listening");`,
      },
      {
        de: `      waiting = true;
      warmedTexts.clear();
      begin(`,
        para: `      waiting = true;
      begin(`,
      },
      {
        de: `    const parts = splitSpeech(text);
    if (lang.startsWith("en")) settleKokoro(parts); // o que foi adiantado e não está aqui sai da fila
    const next = () => {`,
        para: `    const parts = splitSpeech(text);
    const next = () => {`,
      },
      {
        de: [
          // código original
          `      const neural = lang.startsWith("en") ? speakKokoro(part, parts[0], (info) => mark("audio-inicio", { voz: "Kokoro", hit: info.hit })) : null;
      if (!neural) return browser(part);
      neural.then((ok) => {
        if (mine !== turn) return;
        if (ok) next(); else browser(part);
      });
    };`,
          // depois do patch "aplicar-patch-voz-fallback"
          `      let neural = null;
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
    };`,
        ],
        para: `      browser(part);
    };`,
      },
      {
        de: `  // Enquanto a IA ainda escreve, já gera o áudio das frases completas: quando ela terminar, a fala sai na hora.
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
  });`,
        para: `  // Marca quando a primeira frase completa da resposta aparece (só para a medição com ?medir=1).
  tutor.addEventListener("tutor-draft", () => {
    if (!active || state !== "thinking") return;
    const parts = splitSpeech((tutor.draftTalk || []).join(" "));
    if (parts.length > 1 || /[.!?…]$/.test(parts[0] ?? "")) mark("primeira-frase");
  });`,
      },
      {
        de: `      root.querySelector("textarea").value = "";
      settleKokoro([]);
      return pause(`,
        para: `      root.querySelector("textarea").value = "";
      return pause(`,
      },
      {
        de: `    tutor.fast = true; // a IA começa a pensar sem esperar a conferência gramatical
    if (tutor.choice.lang === "en") prepareKokoro();
`,
        para: `    tutor.fast = true; // a IA começa a pensar sem esperar a conferência gramatical
`,
      },
      {
        de: `    cancel();
    settleKokoro([]);
    lock?.release()`,
        para: `    cancel();
    lock?.release()`,
      },
    ],
  },
  {
    arquivo: "tutor.js",
    trocas: [
      {
        de: `import { prepareKokoro, speakKokoro, stopKokoro } from "./kokoro.js";
`,
        para: ``,
      },
      {
        de: `  speechSynthesis.cancel();
  stopKokoro();
  const english`,
        para: `  speechSynthesis.cancel();
  const english`,
      },
      {
        de: [
          // código original
          `  if (lang.startsWith("en")) {
    prepareKokoro(); // na primeira vez baixa o modelo e usa a voz do navegador
    if (await speakKokoro(english)) return;
  }
`,
          // depois do patch "aplicar-patch-voz-fallback"
          `  if (lang.startsWith("en")) {
    try {
      prepareKokoro(); // na primeira vez baixa o modelo e usa a voz do navegador
      if (await speakKokoro(english)) return;
    } catch (error) {
      console.info("[tutor] Kokoro falhou; usando a voz do navegador:", error); // cai para a voz do navegador abaixo
    }
  }
`,
        ],
        para: ``,
      },
      { todos: `window.speechSynthesis?.cancel(); stopKokoro();`, por: `window.speechSynthesis?.cancel();`, vezes: 6 },
    ],
  },
  {
    arquivo: "preload.js",
    trocas: [
      {
        de: `    guardar("modelo", modelo);
  }

  // 2) Voz (Kokoro): só depois do modelo, para uma coisa não disputar a internet com a outra.
  // Quem testa a voz na GPU (?kokoro=webgpu) baixa o modelo certo: o da GPU é outro arquivo.
  const gpu = (() => { try { return localStorage.getItem("tutor-kokoro-device") === "webgpu"; } catch { return false; } })();
  const marca = gpu ? "webgpu" : "1";
  if (!(lembrar("voz") === marca && await temCache("transformers"))) {
    if (await rodar(gpu ? "./kokoro-worker.js?device=webgpu" : "./kokoro-worker.js", null, "ready")) guardar("voz", marca);
  }
}`,
        para: `    guardar("modelo", modelo);
  }
}`,
      },
    ],
  },
];

const APAGAR = [
  "kokoro.js", "kokoro-worker.js", "kokoro-fallback.test.mjs", "kokoro.js.antes-fallback-voz",
  "kokoro.test.mjs", "kokoro-cache.test.mjs", "kokoro-device.test.mjs", "kokoro-limite.test.mjs", "voz-aquecer.test.mjs",
];

const sair = (mensagem) => { console.error(`\n✗ ${mensagem}\n`); process.exit(1); };
const contar = (texto, trecho) => texto.split(trecho).length - 1;
const caminho = (nome) => join(RAIZ, JUJU, nome);

if (!EDITAR.every((e) => existsSync(caminho(e.arquivo)))) {
  sair(`Não achei Publicar/juju/voz.js, tutor.js e preload.js em ${RAIZ}.\n  Rode este comando dentro da pasta do projeto startsmart.`);
}

// 1) Calcula tudo na memória. Se qualquer trecho não bater, não grava nada.
const planos = [];
const problemas = [];
for (const { arquivo, trocas } of EDITAR) {
  const original = readFileSync(caminho(arquivo), "utf8");
  const crlf = original.includes("\r\n");
  let texto = original.replace(/\r\n/g, "\n");
  if (!/kokoro/i.test(texto)) { planos.push({ arquivo, pular: true }); continue; }
  trocas.forEach((troca, i) => {
    const rotulo = `${arquivo}: trecho ${i + 1}`;
    if (troca.todos) {
      const vezes = contar(texto, troca.todos);
      if (vezes !== troca.vezes) problemas.push(`${rotulo} encontrado ${vezes}x (esperado ${troca.vezes}x)`);
      else texto = texto.split(troca.todos).join(troca.por);
      return;
    }
    const achados = [].concat(troca.de).filter((de) => contar(texto, de) === 1);
    if (achados.length !== 1) problemas.push(`${rotulo} não encontrado (ou ambíguo)`);
    else texto = texto.replace(achados[0], () => troca.para); // função: "$" do texto novo não vira padrão especial
  });
  if (!problemas.length && /kokoro/i.test(texto)) problemas.push(`${arquivo}: ainda sobrou menção ao Kokoro depois das trocas`);
  planos.push({ arquivo, crlf, texto });
}
if (problemas.length) {
  sair(`O código do seu projeto está diferente do esperado. Nada foi alterado.\n  - ${problemas.join("\n  - ")}\n  Atualize com "git pull" (ou me mande os arquivos) e rode de novo.`);
}

// 2) Guarda uma cópia de tudo que vai mudar ou sumir (sem sobrescrever cópia anterior).
const guardar = (relativo) => {
  const origem = join(RAIZ, relativo), destino = join(BACKUP, relativo);
  if (!existsSync(origem) || existsSync(destino)) return;
  mkdirSync(dirname(destino), { recursive: true });
  copyFileSync(origem, destino);
};

let feito = 0;
for (const plano of planos) {
  if (plano.pular) { console.log(`= ${plano.arquivo}: já sem Kokoro`); continue; }
  guardar(join(JUJU, plano.arquivo));
  writeFileSync(caminho(plano.arquivo), plano.crlf ? plano.texto.replace(/\n/g, "\r\n") : plano.texto);
  console.log(`✓ ${plano.arquivo}: atualizado`);
  feito++;
}
for (const nome of APAGAR) {
  if (!existsSync(caminho(nome))) continue;
  guardar(join(JUJU, nome));
  rmSync(caminho(nome));
  console.log(`✓ ${nome}: apagado`);
  feito++;
}

console.log(feito
  ? `\nPronto: só a voz do navegador. Agora rode:  npm test\nPara desfazer: copie de volta o conteúdo da pasta ".antes-sem-kokoro" (ou use "git checkout -- Publicar").\nDepois que confirmar que está tudo certo, pode apagar essa pasta.\n`
  : "\nNada a fazer: o Kokoro já tinha sido removido.\n");
