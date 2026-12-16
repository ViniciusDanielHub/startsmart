// Fonte única da lista de modelos e da escolha inicial.
// Usada pela Juju (tutor.js) e pela pré-carga em segundo plano (preload.js): os dois precisam
// concordar, senão o que foi baixado antes não serve para a conversa.

// Do melhor ao mais leve; o último é uma reserva de outra família. Os nomes não aparecem para o aluno.
export const MODELS = ["qwen3.5-4b", "qwen3.5-2b", "qwen3.5-0.8b", "llama-3.2-1b"];
export const LIGHT = 2; // posição do mais leve

// Celular: o modelo maior costuma fechar a aba. Computador: o 2B carrega bem mais rápido que o 4B.
export const indicePadrao = () => (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? LIGHT : 1);
