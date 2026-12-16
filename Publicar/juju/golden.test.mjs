// Rode com: npm test (ou npm run golden para ver o relatório completo).
// Mede o pipeline com frases reais de alunos (golden.json) e falha se algo que funcionava piorar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CASOS, avaliar, relatorio } from "./golden.mjs";

const resultados = avaliar();

test("golden: o conjunto está bem formado", () => {
  assert.ok(CASOS.length >= 50, "o conjunto de referência deve ter pelo menos 50 frases");
  const ids = new Set(CASOS.map((c) => c.id));
  assert.equal(ids.size, CASOS.length, "há ids repetidos em golden.json");
  for (const c of CASOS) {
    assert.ok(["erro", "certa", "idioma"].includes(c.tipo), `${c.id}: tipo inválido`);
    assert.ok(["ok", "lacuna"].includes(c.status), `${c.id}: status inválido`);
    assert.ok(typeof c.aluno === "string" && c.aluno, `${c.id}: falta a frase do aluno`);
    if (c.tipo === "idioma") assert.equal(typeof c.esperado, "boolean", `${c.id}: esperado deve ser true/false`);
    else assert.equal(typeof c.esperado, "string", `${c.id}: esperado deve ser texto`);
    if (c.tipo === "certa") {
      assert.equal(c.esperado, c.aluno, `${c.id}: frase certa não pode ter correção`);
      assert.equal(c.status, "ok", `${c.id}: frase certa alterada é bug, não lacuna: corrija a regra`);
    }
    if (c.tipo === "erro") assert.notEqual(c.esperado, c.aluno, `${c.id}: frase com erro igual à esperada`);
    if (c.status === "lacuna") assert.ok(c.nota, `${c.id}: lacuna precisa de uma nota explicando o motivo`);
  }
});

test("golden: o que já funcionava continua funcionando", async (t) => {
  for (const r of resultados.filter((x) => x.status === "ok")) {
    await t.test(`${r.id} ${r.aluno}`, () => {
      assert.equal(r.obtido, r.esperado, `${r.tipo} (${r.cat}): ${JSON.stringify(r.aluno)}`);
    });
  }
});

test("golden: correção sempre vem com explicação", () => {
  for (const r of resultados.filter((x) => x.tipo === "erro" && x.status === "ok")) {
    assert.ok(r.motivos.length, `${r.id}: corrigiu sem explicar: ${JSON.stringify(r.aluno)}`);
  }
});

test("golden: uma correção não é corrigida de novo", () => {
  const segunda = avaliar(
    resultados.filter((x) => x.tipo === "erro" && x.status === "ok").map((x) => ({ ...x, aluno: x.obtido })),
  );
  for (const r of segunda) assert.equal(r.obtido, r.aluno, `${r.id}: a correção foi alterada numa segunda passada`);
});

test("golden: lacunas conhecidas", async (t) => {
  for (const r of resultados.filter((x) => x.status === "lacuna")) {
    if (r.passou) {
      // Melhorou: troque "lacuna" por "ok" em golden.json para a melhora ficar protegida.
      await t.test(`${r.id} já passa`, () => assert.fail(`${r.id} agora acerta: troque status para "ok" em golden.json.`));
    } else {
      await t.test(`${r.id} ${r.aluno}`, { todo: r.nota }, () => assert.equal(r.obtido, r.esperado));
    }
  }
});

test("golden: relatório", (t) => {
  t.diagnostic(`\n${relatorio(resultados)}`);
});
