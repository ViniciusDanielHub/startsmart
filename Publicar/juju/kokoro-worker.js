// Roda fora da página para a tela não travar enquanto o áudio é gerado.
import { KokoroTTS } from "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js";

const loading = KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "wasm" });
loading.then(() => postMessage({ type: "ready" }), () => postMessage({ type: "error" }));

onmessage = async ({ data: { id, text } }) => {
  try {
    const tts = await loading;
    const { audio, sampling_rate: rate } = await tts.generate(text, { voice: "af_heart", speed: 0.95 });
    postMessage({ id, samples: audio, rate }, [audio.buffer]);
  } catch {
    postMessage({ type: "error" });
  }
};
