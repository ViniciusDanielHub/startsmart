// Coloca o botão de "olho" em todos os campos de senha da página.
const estilo = document.createElement('style');
estilo.textContent = `
.campo-senha{position:relative;display:block}
.campo-senha input{width:100%;padding-right:3rem!important}
.campo-senha input::-webkit-credentials-auto-fill-button{margin-right:2.4rem}
.campo-senha .olho{position:absolute;right:.35rem;top:50%;transform:translateY(-50%);width:2.4rem;height:2.4rem;padding:0;display:grid;place-items:center;background:none;border:0;color:#8b8996;cursor:pointer}
`;
document.head.append(estilo);

const desenho = riscado => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>${riscado ? '<path d="M4 4l16 16"/>' : ''}</svg>`;

for (const campo of document.querySelectorAll('input[type=password]')) {
  const caixa = document.createElement('span');
  caixa.className = 'campo-senha';
  campo.replaceWith(caixa);
  const olho = document.createElement('button');
  olho.type = 'button';
  olho.className = 'olho';

  const mostrar = visivel => {
    campo.type = visivel ? 'text' : 'password';
    olho.innerHTML = desenho(visivel);
    olho.setAttribute('aria-label', visivel ? 'Esconder senha' : 'Mostrar senha');
  };
  olho.addEventListener('click', () => mostrar(campo.type === 'password'));
  campo.form?.addEventListener('submit', () => mostrar(false));
  mostrar(false);
  caixa.append(campo, olho);
}
