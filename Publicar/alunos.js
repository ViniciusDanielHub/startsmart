const nomes = {
  ecossistema: 'Ecossistema Start Smart',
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
const sair = document.querySelector('#sair');
const conta = document.querySelector('#conta');
document.querySelector('#titulo').textContent = nomes[recurso];
document.querySelector(`nav a[href="?recurso=${recurso}"]`)?.setAttribute('aria-current', 'page');

let versao = 0;
function limparAudio() {
  conteudo.querySelector('audio')?.remove();
}

const caminho = arquivo => `/api/podcasts/${arquivo.split('/').map(encodeURIComponent).join('/')}`;
const enviar = (rota, corpo) => fetch(`/api/${rota}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
});

function filtro(label, opcoes) {
  const campo = document.createElement('label');
  campo.textContent = label;
  const select = document.createElement('select');
  for (const [value, text] of opcoes) select.add(new Option(text, value));
  campo.append(select);
  return [campo, select];
}

function catalogoPodcasts(catalogo) {
  const [profLabel, profissao] = filtro('Área profissional', catalogo.map(c => [c.id, c.nome]));
  const [nivelLabel, nivel] = filtro('Nível', [
    ['basico', 'Básico'], ['intermediario', 'Intermediário'], ['avancado', 'Avançado'],
  ]);
  const filtros = document.createElement('div');
  filtros.className = 'filtros';
  filtros.append(profLabel, nivelLabel);
  const ajuda = document.createElement('p');
  ajuda.textContent = 'Diálogos em inglês com duas vozes sintetizadas e roteiro para acompanhar.';
  const episodios = document.createElement('div');
  conteudo.append(ajuda, filtros, episodios);

  function listar() {
    limparAudio();
    status.textContent = '';
    episodios.replaceChildren();
    const lista = catalogo.find(c => c.id === profissao.value).niveis[nivel.value];
    for (const [i, item] of lista.entries()) {
      const artigo = document.createElement('article');
      const titulo = document.createElement('h3');
      titulo.textContent = `${i + 1}. ${item.titulo}`;
      const ouvir = document.createElement('button');
      ouvir.textContent = 'Carregar áudio';
      ouvir.setAttribute('aria-label', `Carregar áudio: ${item.titulo}`);
      ouvir.addEventListener('click', () => {
        limparAudio();
        const player = document.createElement('audio');
        player.controls = true;
        player.src = caminho(item.audio);
        player.addEventListener('error', () => { status.textContent = 'Não foi possível carregar o áudio.'; });
        ouvir.after(player);
        status.textContent = '';
        player.focus();
      });
      const roteiro = document.createElement('details');
      const resumo = document.createElement('summary');
      resumo.textContent = 'Roteiro em inglês';
      roteiro.append(resumo);
      for (const linha of item.texto.split('\n\n')) {
        const paragrafo = document.createElement('p');
        paragrafo.textContent = linha;
        roteiro.append(paragrafo);
      }
      artigo.append(titulo, ouvir, roteiro);
      episodios.append(artigo);
    }
  }

  profissao.addEventListener('change', listar);
  nivel.addEventListener('change', listar);
  listar();
}

async function mostrar() {
  const pedido = ++versao;
  limparAudio();
  area.hidden = true;
  conteudo.replaceChildren();
  const eu = await fetch('/api/eu');
  if (pedido !== versao) return;
  if (eu.status !== 401 && !eu.ok) throw new Error('indisponível');
  login.hidden = eu.ok;
  sair.hidden = !eu.ok;
  conta.hidden = !eu.ok;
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
  const resposta = await fetch(`/api/recursos/${recurso}`);
  if (pedido !== versao) return;
  if (!resposta.ok) {
    status.textContent = 'Falha ao carregar os recursos.';
    return;
  }
  const dados = await resposta.json();
  status.textContent = dados.length ? '' : 'O conteúdo desta seção será adicionado em breve.';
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
  status.textContent = 'A área de alunos está temporariamente indisponível.';
}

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
sair.addEventListener('click', async () => {
  try {
    await enviar('sair', {});
    await mostrar();
  } catch {
    falha();
  }
});

mostrar().catch(falha);
