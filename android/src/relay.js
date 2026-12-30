// Como o celular fala com o PC. Ouvir é pela própria página; enviar passa pelo app, que confere o que sai.
const A = window.Android;
export const relay = {
  open: (topic, query, signal) => fetch(`${A.relay || 'https://ntfy.sh/'}${topic}/${query}`, { signal, cache: 'no-store', credentials: 'omit' }),
  post: async (topic, text, delay) => { const r = await fetch(`/send?t=${topic}&m=${encodeURIComponent(text)}&d=${delay}`); if (!r.ok) throw new Error('ntfy ' + r.status); },
};
