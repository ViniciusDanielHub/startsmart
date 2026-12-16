// Detecta se o aluno escreveu em português, mesmo em frase mista (inglês com uma palavra em português).
// Combina a lista de palavras típicas do português com o tinyld (offline, ~70 KB), que compara
// português com o idioma estudado.
import { detectAll } from "./vendor/tinyld.light.js";

// Palavras que denunciam o português. As com mais de uma palavra contam como várias.
const MARKERS = /(?<![\p{L}’\x27])(não|nao|você|voce|então|entao|também|tambem|ainda|isso|estou|tenho|quero|gosto|sou|muito|hoje|ontem|dinheiro|obrigad[oa]|preciso de|meu|minha|uma|sim|trabalho|eu (?:vou|sei|preciso|posso|fui)|vou (?:para|pra|ao)|pra)(?![\p{L}])/giu;

const MIN_WORDS_TO_TRUST_DETECTOR = 3; // com menos palavras o detector erra muito
const MIXED_RATIO = 1 / 3;             // acima disso de palavras em português, a frase é em português

const wordCount = (text) => text.split(/\s+/).filter(Boolean).length;

// Precisão de cada idioma na comparação direta português x idioma estudado.
function scores(text, lang) {
  const found = detectAll(text, { only: ["pt", lang] });
  const pick = (code) => found.find((r) => r.lang === code)?.accuracy ?? 0;
  return { pt: pick("pt"), other: pick(lang) };
}

export function writtenInPortuguese(text, lang = "en") {
  if (!text || lang === "pt") return false;
  const total = wordCount(text);
  const hits = (text.match(MARKERS) ?? []).reduce((sum, m) => sum + wordCount(m), 0);

  if (hits === 0) {
    // Sem palavra típica: só o detector decide, e só com margem clara (português ao menos 2x o outro).
    if (total < MIN_WORDS_TO_TRUST_DETECTOR) return false;
    const { pt, other } = scores(text, lang);
    return pt >= 0.15 && pt >= other * 2;
  }

  // Frase curta com palavra típica, ou maioria das palavras em português: é português.
  if (total <= MIN_WORDS_TO_TRUST_DETECTOR || hits / total > MIXED_RATIO) return true;

  // Poucas palavras em português no meio de uma frase longa: se o idioma estudado vence, é frase mista.
  const { pt, other } = scores(text, lang);
  return !(other > 0 && other >= pt);
}
