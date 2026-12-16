const nomes = {
  ecossistema: 'Ecossistema',
  podcast: 'Podcast exclusivo',
  biblioteca: 'Biblioteca digital',
  juju: 'Juju',
  community: 'Start Community',
};
const solicitado = new URLSearchParams(location.search).get('recurso');
const recurso = Object.hasOwn(nomes, solicitado) ? solicitado : 'ecossistema';
const status = document.querySelector('#status');
const login = document.querySelector('#login');
const area = document.querySelector('#area');
const conteudo = document.querySelector('#conteudo');
const verificando = document.querySelector('#verificando');
const vfTitulo = document.querySelector('#vf-titulo');
const vfTexto = document.querySelector('#vf-texto');
const vfTentar = document.querySelector('#vf-tentar');
let demora;
// Tela de "verificando acesso": só aparece quando o formulário de login não está na tela.
function telaVerificando(mostrarTela, erro = false) {
  clearTimeout(demora);
  verificando.hidden = !mostrarTela;
  verificando.classList.toggle('erro', erro);
  vfTentar.hidden = !erro;
  vfTitulo.textContent = erro ? 'Não deu para verificar' : 'Verificando seu acesso';
  vfTexto.textContent = erro
    ? 'A área de alunos está temporariamente indisponível. Confira sua internet e tente de novo.'
    : 'Só um instante, estamos preparando a sua área.';
  if (mostrarTela && !erro) {
    demora = setTimeout(() => { vfTexto.textContent = 'Está demorando um pouco mais que o normal. Aguarde.'; }, 6000);
  }
}
document.querySelector('#titulo').textContent = nomes[recurso];
document.querySelector(`nav a[href="?recurso=${recurso}"]`)?.setAttribute('aria-current', 'page');
if (recurso !== 'ecossistema') {
  document.body.classList.add('dentro');
  if (recurso === 'juju') document.body.classList.add('juju'); // sem o título, e com o chat maior
  document.querySelector('.back').href = './alunos.html';
}

let versao = 0;
function limparAudio() {
  conteudo.querySelector('audio')?.remove();
  for (const ep of conteudo.querySelectorAll('.ep.tocando')) {
    ep.classList.remove('tocando');
    ep.querySelector('.ep-lb b').textContent = 'Ouvir episódio';
  }
}

const caminho = arquivo => `/api/podcasts/${arquivo.split('/').map(encodeURIComponent).join('/')}`;
const enviar = (rota, corpo) => fetch(`/api/${rota}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
});

const NIVEIS = [['basico', 'Básico'], ['intermediario', 'Intermediário'], ['avancado', 'Avançado']];
const SVG_PLAY = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5v14l11-7z" fill="#fff"></path></svg>';

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function equalizador() {
  const eq = el('span', 'lc-eq');
  eq.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 5; i++) eq.append(document.createElement('i'));
  return eq;
}

function catalogoPodcasts(catalogo) {
  const chip = el('span', 'lc-chip', 'Podcast');
  chip.prepend(equalizador());
  document.querySelector('.phero').prepend(chip);

  const ajuda = el('p', 'pod-intro', 'Diálogos em inglês com duas vozes sintetizadas e roteiro para acompanhar.');

  const barra = el('div', 'pod-bar');
  const campoArea = el('label', 'pod-f', 'Área profissional');
  const profissao = document.createElement('select');
  for (const c of catalogo) profissao.add(new Option(c.nome, c.id));
  campoArea.append(profissao);

  const campoNivel = el('div', 'pod-f');
  const rotuloNivel = el('span', 'pod-lb', 'Nível');
  rotuloNivel.id = 'rotulo-nivel';
  const seg = el('div', 'seg');
  seg.setAttribute('role', 'radiogroup');
  seg.setAttribute('aria-labelledby', 'rotulo-nivel');
  let nivel = NIVEIS[0][0];
  const botoesNivel = NIVEIS.map(([valor, texto]) => {
    const b = el('button', '', texto);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.dataset.valor = valor;
    b.addEventListener('click', () => { nivel = valor; listar(); });
    return b;
  });
  seg.append(...botoesNivel);
  campoNivel.append(rotuloNivel, seg);
  barra.append(campoArea, campoNivel);

  const contagem = el('p', 'pod-count');
  contagem.setAttribute('aria-live', 'polite');
  const episodios = el('div', 'eps');
  conteudo.append(ajuda, barra, contagem, episodios);

  function episodio(item, i, nomeNivel) {
    const ep = el('article', 'ep');
    ep.style.setProperty('--i', Math.min(i, 8));

    const topo = el('div', 'ep-hd');
    topo.append(el('span', 'ep-n', String(i + 1).padStart(2, '0')), el('span', 'ep-nv', nomeNivel));

    const titulo = el('h3', 'ep-t', item.titulo);

    const ouvir = el('button', 'ep-play');
    ouvir.type = 'button';
    ouvir.setAttribute('aria-label', `Carregar áudio: ${item.titulo}`);
    const icone = el('span', 'ep-ic');
    icone.innerHTML = SVG_PLAY;
    icone.append(equalizador());
    const rotulo = el('span', 'ep-lb');
    rotulo.append(el('b', '', 'Ouvir episódio'), el('small', '', 'Diálogo em inglês'));
    ouvir.append(icone, rotulo);

    const faixa = el('div', 'ep-au');
    ouvir.addEventListener('click', () => {
      limparAudio();
      const player = document.createElement('audio');
      player.controls = true;
      player.preload = 'auto';
      player.src = caminho(item.audio);
      player.addEventListener('error', () => {
        player.remove();
        ep.classList.remove('tocando');
        rotulo.querySelector('b').textContent = 'Ouvir episódio';
        status.textContent = 'Não foi possível carregar o áudio.';
      });
      faixa.append(player);
      ep.classList.add('tocando');
      rotulo.querySelector('b').textContent = 'Tocando agora';
      status.textContent = '';
      player.play().catch(() => {});
    });

    const roteiro = el('details', 'ep-rot');
    const resumo = el('summary', '', 'Roteiro em inglês');
    const dialogo = el('div', 'ep-dlg');
    const linhas = item.texto.split('\n\n');
    const temIntro = /^welcome to start smart/i.test(linhas[0]);
    let fala = 0;
    for (const [n, linha] of linhas.entries()) {
      if (n === 0 && temIntro) dialogo.append(el('p', 'intro', linha));
      else dialogo.append(el('p', fala++ % 2 ? 'b' : 'a', linha));
    }
    roteiro.append(resumo, dialogo);

    ep.append(topo, titulo, ouvir, faixa, roteiro);
    return ep;
  }

  function listar() {
    limparAudio();
    status.textContent = '';
    for (const b of botoesNivel) {
      const ativo = b.dataset.valor === nivel;
      b.setAttribute('aria-checked', String(ativo));
      b.tabIndex = ativo ? 0 : -1;
    }
    const nomeNivel = NIVEIS.find(([v]) => v === nivel)[1];
    const lista = catalogo.find(c => c.id === profissao.value).niveis[nivel];
    contagem.textContent = lista.length
      ? `${lista.length} ${lista.length === 1 ? 'episódio' : 'episódios'} · ${nomeNivel}`
      : 'Ainda não há episódios para esta combinação.';
    episodios.replaceChildren(...lista.map((item, i) => episodio(item, i, nomeNivel)));
  }

  seg.addEventListener('keydown', event => {
    const passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!passo) return;
    event.preventDefault();
    const atual = NIVEIS.findIndex(([v]) => v === nivel);
    nivel = NIVEIS[(atual + passo + NIVEIS.length) % NIVEIS.length][0];
    listar();
    botoesNivel.find(b => b.dataset.valor === nivel).focus();
  });
  profissao.addEventListener('change', listar);
  listar();
}

async function mostrar() {
  const pedido = ++versao;
  limparAudio();
  area.hidden = true;
  conteudo.replaceChildren();
  status.textContent = login.hidden ? '' : status.textContent;
  if (login.hidden) telaVerificando(true);
  const eu = await fetch('/api/eu');
  if (pedido !== versao) return;
  if (eu.status !== 401 && !eu.ok) throw new Error('indisponível');
  telaVerificando(false);
  login.hidden = eu.ok;
  document.body.classList.toggle('fora', !eu.ok);
  if (!eu.ok) {
    status.textContent = 'Entre com o e-mail e a senha cadastrados pela Start Smart.';
    return;
  }
  area.hidden = false;
  status.textContent = '';
  if (recurso === 'ecossistema') return;
  if (recurso === 'podcast') {
    status.textContent = 'Carregando o catálogo.';
    const resposta = await fetch('/api/podcasts/catalogo.json');
    if (pedido !== versao) return;
    if (!resposta.ok) {
      status.textContent = 'O catálogo ainda está indisponível.';
      return;
    }
    const catalogo = await resposta.json();
    if (pedido === versao) {
      status.textContent = '';
      catalogoPodcasts(catalogo);
    }
    return;
  }
  if (recurso === 'juju') {
    await import('./juju/tutor.js');
    if (pedido !== versao) return;
    conteudo.append(document.createElement('english-tutor'));
  }
  const resposta = await fetch(`/api/recursos/${recurso}`);
  if (pedido !== versao) return;
  if (!resposta.ok) {
    status.textContent = 'Falha ao carregar os recursos.';
    return;
  }
  const dados = await resposta.json();
  status.textContent = dados.length || recurso === 'juju' ? '' : 'O conteúdo desta seção será adicionado em breve.';
  const lista = document.createElement('ul');
  for (const item of dados) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = item.url;
    a.textContent = item.titulo;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    li.append(a);
    lista.append(li);
  }
  conteudo.append(lista);
}

function falha() {
  if (!verificando.hidden) {
    telaVerificando(true, true);
    return;
  }
  status.textContent = 'A área de alunos está temporariamente indisponível.';
}

vfTentar.addEventListener('click', () => mostrar().catch(falha));
addEventListener('pageshow', event => {
  if (event.persisted) mostrar().catch(falha);
});
login.addEventListener('submit', async event => {
  event.preventDefault();
  const botao = login.querySelector('button:not(.olho)');
  const senha = document.querySelector('#senha');
  botao.disabled = true;
  try {
    const resposta = await enviar('login', { email: document.querySelector('#email').value.trim(), senha: senha.value });
    if (resposta.ok) await mostrar();
    else status.textContent = (await resposta.json()).erro;
  } catch {
    falha();
  } finally {
    senha.value = '';
    botao.disabled = false;
  }
});

mostrar().catch(falha);
