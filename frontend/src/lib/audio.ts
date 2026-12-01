let ctx: AudioContext | null = null;

export function audioContext(): AudioContext {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Deteksi siapa yang sedang bicara dari level suara. Mengembalikan fungsi untuk berhenti. */
export function watchSpeaking(stream: MediaStream, onChange: (speaking: boolean) => void): () => void {
  const ac = audioContext();
  const src = ac.createMediaStreamSource(stream);
  const analyser = ac.createAnalyser();
  analyser.fftSize = 512;
  src.connect(analyser);

  const buf = new Float32Array(analyser.fftSize);
  let speaking = false;
  let quietSince = 0;

  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    const loud = Math.sqrt(sum / buf.length) > 0.025;
    const now = performance.now();
    if (loud) {
      quietSince = 0;
      if (!speaking) onChange((speaking = true));
    } else if (speaking) {
      if (!quietSince) quietSince = now;
      else if (now - quietSince > 450) onChange((speaking = false));
    }
  }, 100);

  return () => {
    clearInterval(timer);
    src.disconnect();
  };
}
