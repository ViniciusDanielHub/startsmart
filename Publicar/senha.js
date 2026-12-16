const form = document.querySelector('#trocar');
const aviso = form.querySelector('#aviso');
const botao = form.querySelector('button:not(.olho)');
const campos = [form.querySelector('#atual'), form.querySelector('#nova')];

function avisar(texto, tipo = '') {
  aviso.textContent = texto;
  aviso.className = tipo;
}

form.addEventListener('submit', async evento => {
  evento.preventDefault();
  const [atual, nova] = campos.map(campo => campo.value);
  botao.disabled = true;
  avisar('Salvando...');
  try {
    const resposta = await fetch('/api/senha', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ atual, nova }),
    });
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      avisar(dados.erro || `Não foi possível trocar (erro ${resposta.status}). Reinicie o site e tente de novo.`, 'erro');
      return;
    }
    for (const campo of campos) campo.value = '';
    avisar('Senha alterada. Use a nova no próximo login.', 'certo');
  } catch {
    avisar('Sem resposta do servidor. Confira se o site está rodando.', 'erro');
  } finally {
    botao.disabled = false;
  }
});
