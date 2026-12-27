// "Dançar com a música": mede só o volume dos graves do som do computador. Nada é gravado nem sai daqui.
const bridge = window.pet;
let stream = null, timer = null, context = null;

window.__listen = async (on) => {
  clearInterval(timer);
  stream?.getTracks().forEach((t) => t.stop());
  context?.close();
  stream = context = null;
  bridge.send('music', false);
  if (!on) return;
  stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  stream.getVideoTracks().forEach((t) => { t.enabled = false; });
  context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(analyser);
  const bins = new Uint8Array(analyser.frequencyBinCount);
  let level = 0, playing = false;
  timer = setInterval(() => {
    analyser.getByteFrequencyData(bins);
    const bass = (bins[1] + bins[2] + bins[3] + bins[4]) / 4;
    level += ((bass > 95 ? 1 : 0) - level) * 0.045; // precisa de batida constante por alguns segundos
    const now = playing ? level > 0.12 : level > 0.5;
    if (now !== playing) { playing = now; bridge.send('music', playing); }
  }, 100);
};
