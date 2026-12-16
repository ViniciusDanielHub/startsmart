// Segunda camada de correção: o Harper, um corretor de inglês gratuito que roda no navegador.
// O texto do aluno não sai do aparelho.
const CDNS = ["https://cdn.jsdelivr.net/npm/harper.js@3.2.0/dist/", "https://unpkg.com/harper.js@3.2.0/dist/"];

// Só os tipos de aviso que indicam erro. Estilo, pontuação opcional e maiúsculas ficam de fora.
const REASONS = {
  Agreement: "O verbo precisa concordar com o sujeito",
  Grammar: "Erro de gramática",
  Usage: "O inglês usa outra palavra aqui",
  WordChoice: "O inglês usa outra construção aqui",
  Miscellaneous: "Ajuste de gramática",
  Punctuation: "Falta o apóstrofo",
  Spelling: "Erro de escrita",
  Typo: "Erro de escrita",
};

async function load() {
  let failure;
  for (const base of CDNS) {
    try {
      const { LocalLinter } = await import(`${base}index.js`);
      const { slimBinary } = await import(`${base}slimBinary.js`);
      const linter = new LocalLinter({ binary: slimBinary });
      await linter.setup();
      return linter;
    } catch (error) { failure = error; }
  }
  throw failure;
}

// Quantas letras mudam (inversão de duas letras vizinhas conta como uma).
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => i || j));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

// Devolve o novo trecho, ou null se a sugestão não for segura.
function replacement(kind, word, suggestion) {
  const text = suggestion.get_replacement_text();
  const type = suggestion.kind(); // 0: trocar, 1: remover, 2: inserir depois
  if (type === 1 || !text) return null;
  if (type === 2) return word + text;
  const apostrophe = text.replace(/['’]/g, "").toLowerCase() === word.toLowerCase();
  if (kind === "Punctuation") return apostrophe ? text : null;
  if (kind === "Spelling" || kind === "Typo") {
    if (apostrophe) return text;
    // Nomes, gírias e palavras em português não são erros: só mexe em deslizes claros.
    const safe = word.length >= 5 && word === word.toLowerCase() && !text.includes(" ") && distance(word, text.toLowerCase()) === 1;
    return safe ? text : null;
  }
  return text;
}

async function check(linter, text) {
  const chars = [...text]; // o Harper conta caracteres, não unidades UTF-16
  const reasons = [];
  let limit = chars.length;
  const lints = await linter.lint(text, { language: "plaintext" });
  // Do fim para o começo, para as posições continuarem valendo.
  for (const lint of lints.sort((a, b) => b.span().start - a.span().start)) {
    const kind = lint.lint_kind();
    const { start, end } = lint.span();
    const suggestion = lint.suggestions()[0];
    if (!REASONS[kind] || !suggestion || end > limit) continue;
    const word = chars.slice(start, end).join("");
    const next = replacement(kind, word, suggestion);
    if (next === null || next === word) continue;
    chars.splice(start, end - start, ...next);
    limit = start;
    reasons.unshift(`${REASONS[kind]}: "${word}" → "${next}".`);
  }
  return { fixed: chars.join(""), reasons };
}

const ready = load();
ready.catch((error) => console.warn("english-tutor: Harper não carregou.", error));

addEventListener("message", async ({ data }) => {
  try {
    postMessage({ id: data.id, ...(await check(await ready, data.text)) });
  } catch {
    postMessage({ id: data.id, fixed: data.text, reasons: [] });
  }
});
