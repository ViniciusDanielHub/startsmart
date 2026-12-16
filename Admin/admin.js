const $ = s => document.querySelector(s);
let alunos = [];

async function api(rota, corpo) {
  const resposta = await fetch(`/api/${rota}`, corpo && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
  });
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error(dados.erro || 'Falha na operação.');
  return dados;
}

function el(tag, classe, texto) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

let relogio;
function toast(texto) {
  $('#toast').textContent = texto;
  clearTimeout(relogio);
  relogio = setTimeout(() => { $('#toast').textContent = ''; }, 5000);
}

async function executar(acao, botao, erroEm) {
  if (botao) botao.disabled = true;
  if (erroEm) erroEm.textContent = '';
  try {
    await acao();
  } catch (erro) {
    if (erroEm) erroEm.textContent = erro.message;
    else toast(erro.message);
  } finally {
    if (botao) botao.disabled = false;
  }
}

function botao(rotulo, acao, classe) {
  const b = el('button', classe, rotulo);
  b.type = 'button';
  b.addEventListener('click', () => executar(acao, b));
  return b;
}

function confirmar(titulo, texto) {
  const dialogo = $('#d-confirma');
  $('#confirma-titulo').textContent = titulo;
  $('#confirma-texto').textContent = texto;
  dialogo.returnValue = '';
  dialogo.showModal();
  return new Promise(resolve => dialogo.addEventListener('close', () => resolve(dialogo.returnValue === 'sim'), { once: true }));
}

function linha(inicio, titulo, detalhe, selo, acoes) {
  const li = el('li');
  const info = el('div', 'info');
  info.append(el('b', '', titulo), detalhe);
  const grupo = el('div', 'acoes');
  grupo.append(...acoes);
  li.append(...(inicio ? [inicio] : []), info, selo, grupo);
  return li;
}

let mensagem = '';
function mostrarAcesso(nome, { email, senha, enviado }) {
  if (enviado) return toast(`Acesso enviado por e-mail para ${email}.`);
  const link = `${location.origin}/alunos.html`;
  mensagem = `Olá, ${nome}!\n\nSeu acesso à Start Smart:\n${link}\nLogin: ${email}\nSenha: ${senha}`;
  $('#acesso-info').textContent = `O e-mail não foi enviado. Mande os dados para ${nome}.`;
  $('#acesso-login').textContent = email;
  $('#acesso-senha').textContent = senha;
  $('#acesso-link').textContent = link;
  for (const b of document.querySelectorAll('#d-acesso [data-copiar], #copiar')) b.dataset.rotulo ??= b.textContent;
  for (const b of document.querySelectorAll('#d-acesso [data-rotulo]')) b.textContent = b.dataset.rotulo;
  $('#whats').href = `https://wa.me/?text=${encodeURIComponent(mensagem)}`;
  $('#d-acesso').showModal();
}

// O aviso aparece no próprio botão: o toast ficaria escondido atrás da janela.
async function copiar(botaoCopiar, texto) {
  try {
    await navigator.clipboard.writeText(texto);
    botaoCopiar.textContent = 'Copiado ✓';
  } catch {
    botaoCopiar.textContent = 'Selecione e copie';
  }
  setTimeout(() => { botaoCopiar.textContent = botaoCopiar.dataset.rotulo; }, 2000);
}

function desenharAlunos() {
  const termo = $('#busca').value.trim().toLowerCase();
  const filtro = $('#filtro').value;
  const visiveis = alunos.filter(a => `${a.nome} ${a.email}`.toLowerCase().includes(termo)
    && (!filtro || a.ativo === (filtro === 'ativos')));
  $('#total').textContent = alunos.length;
  $('#ativos').textContent = alunos.filter(a => a.ativo).length;
  $('#bloqueados').textContent = alunos.filter(a => !a.ativo).length;

  const itens = visiveis.map(a => linha(
    el('span', 'avatar', a.nome.split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase()),
    a.nome,
    el('span', 'suave', a.email),
    el('span', a.ativo ? 'selo' : 'selo off', a.ativo ? 'Ativo' : 'Bloqueado'),
    [
      botao('Editar', async () => {
        const form = $('#editar');
        form.dataset.id = a.id;
        form.elements.nome.value = a.nome;
        form.elements.email.value = a.email;
        form.querySelector('.erro').textContent = '';
        $('#d-editar').showModal();
      }),
      botao('Nova senha', async () => {
        if (await confirmar('Gerar nova senha?', `A senha atual de ${a.nome} deixará de funcionar.`)) {
          mostrarAcesso(a.nome, await api(`admin/alunos/${a.id}/senha`, {}));
        }
      }),
      botao(a.ativo ? 'Bloquear' : 'Liberar', async () => {
        if (a.ativo && !(await confirmar('Bloquear aluno?', `${a.nome} perde o acesso até você liberar.`))) return;
        await api(`admin/alunos/${a.id}/ativo`, { ativo: !a.ativo });
        await carregarAlunos();
        toast(a.ativo ? 'Aluno bloqueado.' : 'Aluno liberado.');
      }, a.ativo ? 'perigo' : ''),
      botao('Excluir', async () => {
        if (!(await confirmar('Excluir aluno?', `${a.nome} (${a.email}) será apagado. Não dá para desfazer.`))) return;
        await api(`admin/alunos/${a.id}/excluir`, {});
        await carregarAlunos();
        toast('Aluno excluído.');
      }, 'perigo'),
    ],
  ));
  $('#alunos').replaceChildren(...(itens.length ? itens
    : [el('li', 'vazio', alunos.length ? 'Nenhum aluno encontrado.' : 'Nenhum aluno ainda. Clique em "+ Novo aluno".')]));
}

async function carregarAlunos() {
  alunos = await api('admin/alunos');
  desenharAlunos();
}

async function carregarLinks() {
  const links = await api('admin/recursos');
  const itens = links.map(l => {
    const endereco = el('a', 'suave', l.url);
    endereco.href = l.url;
    endereco.target = '_blank';
    endereco.rel = 'noopener noreferrer';
    return linha(null, l.titulo, endereco, el('span', 'selo secao', l.secao), [
      botao('Excluir', async () => {
        if (!(await confirmar('Excluir link?', l.titulo))) return;
        await api(`admin/recursos/${l.id}/excluir`, {});
        await carregarLinks();
        toast('Link excluído.');
      }, 'perigo'),
    ]);
  });
  $('#links').replaceChildren(...(itens.length ? itens : [el('li', 'vazio', 'Nenhum link cadastrado.')]));
}

async function carregarRegras() {
  const dados = await api('admin/estatisticas');
  const frases = dados.filter(d => d.origem === 'frases').reduce((soma, d) => soma + d.total, 0);
  $('#regras-total').textContent = `${frases} frases de alunos que aceitaram enviar estatísticas anônimas.`;
  for (const [seletor, origem] of [['#regras-fixas', 'fixa'], ['#regras-faltando', 'languagetool']]) {
    const itens = dados.filter(d => d.origem === origem).slice(0, 30).map(d =>
      linha(null, d.nome, el('span', 'suave', `${d.total} vez(es)`), el('span', 'selo secao', d.lang), []));
    $(seletor).replaceChildren(...(itens.length ? itens : [el('li', 'vazio', 'Ainda sem dados.')]));
  }
}

async function iniciar() {
  let eu;
  try { eu = await api('eu'); } catch { eu = null; }
  const admin = eu?.papel === 'admin';
  $('#entrada').hidden = admin;
  $('#painel').hidden = !admin;
  if (!admin) { location.reload(); return; }
  $('#eu').textContent = `${eu.nome} · ${eu.email}`;
  await Promise.all([carregarAlunos(), carregarLinks(), carregarRegras()]);
}

function enviar(seletor, acao) {
  $(seletor).addEventListener('submit', evento => {
    evento.preventDefault();
    const form = evento.target;
    executar(() => acao(Object.fromEntries(new FormData(form)), form),
      form.querySelector('.primario'), form.querySelector('.erro'));
  });
}

enviar('#novo', async (dados, form) => {
  const resultado = await api('admin/alunos', dados);
  form.reset();
  $('#d-novo').close();
  mostrarAcesso(dados.nome.trim(), resultado);
  await carregarAlunos();
});
enviar('#editar', async (dados, form) => {
  await api(`admin/alunos/${form.dataset.id}/editar`, dados);
  $('#d-editar').close();
  await carregarAlunos();
  toast('Aluno atualizado.');
});
enviar('#link', async (dados, form) => {
  await api('admin/recursos', dados);
  form.reset();
  await carregarLinks();
  toast('Link adicionado.');
});

for (const aba of document.querySelectorAll('nav button')) {
  aba.addEventListener('click', () => {
    for (const outra of document.querySelectorAll('nav button')) {
      outra.removeAttribute('aria-current');
      $(`#tela-${outra.dataset.tela}`).hidden = outra !== aba;
    }
    aba.setAttribute('aria-current', 'page');
  });
}
for (const fechar of document.querySelectorAll('[data-fechar]')) {
  fechar.addEventListener('click', () => fechar.closest('dialog').close());
}
$('#abrir-novo').addEventListener('click', () => { $('#novo .erro').textContent = ''; $('#d-novo').showModal(); });
$('#busca').addEventListener('input', desenharAlunos);
$('#filtro').addEventListener('change', desenharAlunos);
$('#copiar').addEventListener('click', e => copiar(e.currentTarget, mensagem));
for (const b of document.querySelectorAll('[data-copiar]')) {
  b.addEventListener('click', () => copiar(b, $(`#${b.dataset.copiar}`).textContent));
}
$('#sair').addEventListener('click', () => executar(async () => { await api('sair', {}); location.reload(); }));
executar(iniciar);
