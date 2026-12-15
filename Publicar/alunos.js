import { supabaseUrl, supabasePublicKey } from './config.js';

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
document.querySelector('#titulo').textContent = nomes[recurso];
document.querySelector(`nav a[href="?recurso=${recurso}"]`)?.setAttribute('aria-current', 'page');

let versao = 0;
let audioUrl;
function limparAudio() {
  conteudo.querySelector('audio')?.remove();
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = undefined;
}

function filtro(label, opcoes) {
  const campo = document.createElement('label');
  campo.textContent = label;
  const select = document.createElement('select');
  for (const [value, text] of opcoes) select.add(new Option(text, value));
  campo.append(select);
  return [campo, select];
}

function catalogoPodcasts(catalogo, storage) {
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
  let selecao = 0;

  function listar() {
    limparAudio();
    selecao++;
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
      ouvir.addEventListener('click', async () => {
        const pedido = ++selecao;
        const sessao = versao;
        ouvir.disabled = true;
        status.textContent = 'Carregando o episódio.';
        try {
          const { data, error } = await storage.download(item.audio);
          if (pedido !== selecao || sessao !== versao || !area.contains(artigo)) return;
          if (error || !data) throw new Error('Áudio indisponível');
          limparAudio();
          audioUrl = URL.createObjectURL(data);
          const player = document.createElement('audio');
          player.controls = true;
          player.src = audioUrl;
          ouvir.after(player);
          status.textContent = 'Áudio pronto para ouvir.';
          player.focus();
        } catch {
          if (pedido === selecao && sessao === versao) status.textContent = 'Não foi possível carregar o áudio.';
        } finally {
          ouvir.disabled = false;
        }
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

async function iniciar() {
  if (!supabaseUrl || !supabasePublicKey) {
    status.textContent = 'A área de alunos ainda está em configuração.';
    return;
  }
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  const api = createClient(supabaseUrl, supabasePublicKey);
  const storage = api.storage.from('startsmart-podcasts');

  async function mostrar() {
    const pedido = ++versao;
    limparAudio();
    area.hidden = true;
    conteudo.replaceChildren();
    const { data: { session } } = await api.auth.getSession();
    if (pedido !== versao) return;
    login.hidden = Boolean(session);
    sair.hidden = !session;
    if (!session) {
      status.textContent = 'Entre com o e-mail e a senha cadastrados pela Start Smart.';
      return;
    }
    const { data: aluno, error: erroAluno } = await api.from('alunos').select('id').maybeSingle();
    if (pedido !== versao) return;
    if (!aluno || erroAluno) {
      status.textContent = erroAluno ? 'Falha ao verificar o acesso.' : 'Este e-mail ainda não tem acesso de aluno.';
      return;
    }
    area.hidden = false;
    status.textContent = '';
    if (recurso === 'ecossistema') return;
    if (recurso === 'podcast') {
      status.textContent = 'Carregando o catálogo.';
      const { data, error } = await storage.download('catalogo.json');
      if (pedido !== versao) return;
      if (error || !data) {
        status.textContent = 'O catálogo ainda está indisponível.';
        return;
      }
      const catalogo = JSON.parse(await data.text());
      if (pedido === versao) catalogoPodcasts(catalogo, storage);
      return;
    }
    const { data, error } = await api.from('recursos').select('titulo,url').eq('secao', recurso).order('titulo');
    if (pedido !== versao) return;
    status.textContent = error ? 'Falha ao carregar os recursos.' : data?.length ? '' : 'O conteúdo desta seção será adicionado em breve.';
    const lista = document.createElement('ul');
    for (const item of data ?? []) {
      let link;
      try { link = new URL(item.url); } catch { continue; }
      if (link.protocol !== 'https:') continue;
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = link.href;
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

  api.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') setTimeout(() => mostrar().catch(falha), 0);
  });
  addEventListener('pageshow', event => {
    if (event.persisted) mostrar().catch(falha);
  });
  login.addEventListener('submit', async event => {
    event.preventDefault();
    const botao = login.querySelector('button');
    const senha = document.querySelector('#senha');
    botao.disabled = true;
    try {
      const { error } = await api.auth.signInWithPassword({
        email: document.querySelector('#email').value.trim(), password: senha.value,
      });
      if (error) status.textContent = 'Não foi possível entrar. Confira o e-mail e a senha.';
      else await mostrar();
    } catch {
      falha();
    } finally {
      senha.value = '';
      botao.disabled = false;
    }
  });
  sair.addEventListener('click', async () => {
    try {
      const { error } = await api.auth.signOut();
      if (error) status.textContent = 'Não foi possível sair. Tente novamente.';
      else await mostrar();
    } catch {
      falha();
    }
  });
  await mostrar();
}

iniciar().catch(() => { status.textContent = 'A área de alunos está temporariamente indisponível.'; });
