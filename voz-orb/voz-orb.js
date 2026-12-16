// Bolinha de voz animada. Uso: <voz-orb></voz-orb>
// orb.estado = 'parado' | 'ouvindo' | 'falando'
// orb.ouvirMicrofone(stream)  -> reage ao volume de um MediaStream
// orb.parar()                 -> volta ao repouso (não encerra o stream)
class VozOrb extends HTMLElement {
  #estado = 'parado';
  #ctx = null;
  #raf = 0;
  #pedido = 0;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = `
      <style>
        :host { display: inline-block; width: var(--orb-tamanho, 220px); aspect-ratio: 1; }
        .orb {
          position: relative; width: 100%; height: 100%; border-radius: 50%;
          overflow: hidden; background: #ffc9c9; isolation: isolate;
          scale: calc(1 + var(--nivel, 0) * .18); transition: scale .08s linear;
          animation: respirar 4s ease-in-out infinite;
        }
        .nuvem { position: absolute; inset: -30%; filter: blur(14px); }
        .a {
          background:
            radial-gradient(ellipse 45% 30% at 50% 78%, #c4000f 60%, transparent 100%),
            radial-gradient(ellipse 30% 25% at 25% 62%, #e8121f 50%, transparent 100%),
            radial-gradient(ellipse 30% 28% at 75% 58%, #ff3b3b 50%, transparent 100%);
          animation: girar 9s linear infinite;
        }
        .b {
          background:
            radial-gradient(ellipse 28% 16% at 40% 34%, #fff 20%, transparent 100%),
            radial-gradient(ellipse 22% 26% at 66% 45%, #ff8a8a 30%, transparent 100%);
          animation: girar 6s linear infinite reverse;
        }
        :host([data-estado="ouvindo"]) .a { animation-duration: 5s; }
        :host([data-estado="falando"]) .a { animation-duration: 2.5s; }
        :host([data-estado="falando"]) .b { animation-duration: 2s; }
        :host([data-estado="falando"]) .orb { animation: falar .9s ease-in-out infinite; }
        @keyframes girar { to { transform: rotate(360deg); } }
        @keyframes respirar { 50% { transform: scale(1.04); } }
        @keyframes falar { 30% { transform: scale(1.1); } 60% { transform: scale(.97); } 80% { transform: scale(1.06); } }
        @media (prefers-reduced-motion: reduce) { .orb, .nuvem { animation: none !important; } }
      </style>
      <div class="orb" aria-hidden="true"><div class="nuvem a"></div><div class="nuvem b"></div></div>`;
  }

  connectedCallback() { this.dataset.estado = this.#estado; }
  disconnectedCallback() { this.#soltarAudio(); }

  get estado() { return this.#estado; }
  set estado(valor) {
    this.#estado = valor;
    this.dataset.estado = valor;
  }

  async ouvirMicrofone(stream) {
    this.#soltarAudio();
    const pedido = this.#pedido;
    const ctx = (this.#ctx = new AudioContext());
    await ctx.resume();
    if (pedido !== this.#pedido) return;
    const analisador = ctx.createAnalyser();
    analisador.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analisador);
    const dados = new Uint8Array(analisador.fftSize);
    let nivel = 0;
    this.estado = 'ouvindo';

    const quadro = () => {
      analisador.getByteTimeDomainData(dados);
      let soma = 0;
      for (const d of dados) soma += ((d - 128) / 128) ** 2;
      const alvo = Math.min(1, Math.sqrt(soma / dados.length) * 5);
      nivel += (alvo - nivel) * 0.3;
      this.style.setProperty('--nivel', nivel.toFixed(3));
      this.#raf = requestAnimationFrame(quadro);
    };
    quadro();
  }

  parar() {
    this.#soltarAudio();
    this.estado = 'parado';
  }

  #soltarAudio() {
    this.#pedido++;
    cancelAnimationFrame(this.#raf);
    this.#ctx?.close();
    this.#ctx = null;
    this.style.removeProperty('--nivel');
  }
}

customElements.define('voz-orb', VozOrb);
