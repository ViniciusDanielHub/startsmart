// Roda fora da página para a tela não travar enquanto o áudio é gerado.
import { KokoroTTS } from "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js";

const loading = KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "wasm" });
// A primeira geração é a mais lenta: faz uma curta, sem tocar, antes de avisar que está pronto.
loading
  .then((tts) => tts.generate("Hello.", { voice: "af_heart" }).catch(() => { }))
  .then(() => postMessage({ type: "ready" }), () => postMessage({ type: "error" }));

// Um pedido por vez: a página já manda a próxima frase enquanto a atual toca.
let queue = Promise.resolve();
onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      const tts = await loading;
      const { audio, sampling_rate: rate } = await tts.generate(data.text, { voice: "af_heart", speed: 0.95 });
      postMessage({ id: data.id, samples: audio, rate }, [audio.buffer]);
    } catch {
      postMessage({ type: "error" });
    }
  });
};
