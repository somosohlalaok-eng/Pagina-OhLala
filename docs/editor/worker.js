// Pasa la voz a texto dentro del navegador. El modelo se baja una vez y queda guardado.
// Worker clásico con import dinámico: Chrome bloquea los de tipo módulo cuando el editor se abre como archivo.
let asr;
onmessage = async ({ data }) => {
  try {
    if (!asr) {
      const { pipeline } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0');
      const gpu = !!(await navigator.gpu?.requestAdapter().catch(() => null)), files = {};
      // sin placa gráfica va el modelo más liviano, para que no tarde una eternidad
      asr = await pipeline('automatic-speech-recognition', gpu ? 'onnx-community/whisper-small_timestamped' : 'onnx-community/whisper-base_timestamped', {
        device: gpu ? 'webgpu' : 'wasm', dtype: gpu ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
        progress_callback: e => {
          if (e.status !== 'progress' || !e.total) return;
          files[e.file] = [e.loaded, e.total]; const v = Object.values(files);
          postMessage({ load: v.reduce((a, x) => a + x[0], 0), of: v.reduce((a, x) => a + x[1], 0) });
        },
      });
    }
    postMessage({ listening: true });
    const r = await asr(data.audio, { language: 'spanish', task: 'transcribe', return_timestamps: 'word', chunk_length_s: 30, stride_length_s: 5 });
    postMessage({ done: r.chunks });
  } catch (e) { postMessage({ error: String(e?.message || e) }); }
};
