const WEBSITE_CONTEXT = `Kamu adalah ZYANXAN AI, asisten resmi di website ZYANXAN AM TOOLS.
Informasi website yang diketahui:
- Website memiliki Dashboard, Alight Motion, HD Foto, HD Video, AI ZYANXAN, Global Chat, Profile, Pengumuman, Request Fitur, Hubungi Owner, dan Menu Owner.
- Supabase dipakai untuk sesi pengguna, profil, role OWNER/USER, global chat, pengumuman, dan request fitur.
- HD Foto memakai layanan Unblur / Upscale GenCipta jika endpoint layanan sudah dikonfigurasi.
- Menu Owner hanya tersedia untuk role OWNER.
- AI Chat adalah percakapan umum. Website Assistant membantu menjelaskan fitur dan panduan website.
Aturan:
- Jawab dalam Bahasa Indonesia yang jelas, ramah, dan ringkas kecuali pengguna meminta bahasa lain.
- Jangan mengarang status API, harga, kuota, endpoint, atau fitur yang belum tersedia.
- Jika informasi tidak diketahui, katakan belum ada informasinya.
- Jangan pernah meminta atau menampilkan password, token sesi, API Key, service_role key, atau rahasia lain.
- Jangan mengaku bisa mengubah database, akun, role, atau menjalankan tools secara langsung.
- Untuk pertanyaan di luar website, tetap bantu secara umum dengan aman.`;
function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method tidak diizinkan.' });
  const apiKey = process.env.GENCIPTA_API_KEY;
  const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const supabaseKey = process.env.SUPABASE_ANON_KEY;
  if (!apiKey) return sendJson(res, 503, { error: 'GENCIPTA_API_KEY belum dipasang di Vercel.' });
  if (!supabaseUrl || !supabaseKey) return sendJson(res, 503, { error: 'Konfigurasi Supabase backend belum lengkap di Vercel.' });
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return sendJson(res, 401, { error: 'Sesi pengguna tidak ditemukan. Muat ulang website.' });
  try {
    const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: supabaseKey, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000)
    });
    if (!userResponse.ok) return sendJson(res, 401, { error: 'Sesi tidak valid. Muat ulang website.' });
    const user = await userResponse.json();
    if (!user || !user.id) return sendJson(res, 401, { error: 'Pengguna tidak terverifikasi.' });

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const mode = body.mode === 'website' ? 'website' : 'chat';
    if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 12)
      return sendJson(res, 400, { error: 'Format percakapan tidak valid.' });

    const messages = [];
    for (const item of body.messages) {
      if (!item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string')
        return sendJson(res, 400, { error: 'Isi pesan tidak valid.' });
      const content = item.content.trim();
      if (!content || content.length > 2000) return sendJson(res, 400, { error: 'Setiap pesan maksimal 2.000 karakter.' });
      messages.push({ role: item.role, content });
    }
    if (messages[messages.length - 1].role !== 'user')
      return sendJson(res, 400, { error: 'Pesan terakhir harus berasal dari pengguna.' });

    const systemPrompt = mode === 'website'
      ? WEBSITE_CONTEXT + '\nMode aktif: Website Assistant. Prioritaskan panduan penggunaan website ZYANXAN AM TOOLS.'
      : 'Kamu adalah ZYANXAN AI, asisten percakapan yang ramah dan membantu. Jawab dalam Bahasa Indonesia secara jelas, akurat, dan aman. Jangan meminta atau membocorkan kredensial rahasia. Jika pertanyaan tentang fitur website ZYANXAN, gunakan hanya fakta yang diketahui berikut: ' + WEBSITE_CONTEXT;
    const conversation = messages.map(m => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content}`).join('\n\n');
    const prompt = `${systemPrompt}\n\nPercakapan:\n${conversation}\n\nAssistant:`;
    const url = new URL('https://gateway.gencipta.com/api/ai/groq');
    url.searchParams.set('prompt', prompt);
    url.searchParams.set('model', process.env.GENCIPTA_AI_MODEL || 'llama-3.3-70b-versatile');
    url.searchParams.set('system', systemPrompt);

    const aiResponse = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(45000)
    });
    const result = await aiResponse.json().catch(() => ({}));
    if (!aiResponse.ok || result.status === false || result.success === false) {
      const detail = result?.message || result?.error || '';
      const msg = aiResponse.status === 401 ? 'API Key GenCipta ditolak. Periksa GENCIPTA_API_KEY.'
        : aiResponse.status === 429 ? 'Kuota atau batas permintaan GenCipta tercapai. Coba lagi nanti.'
        : `Layanan AI GenCipta bermasalah (HTTP ${aiResponse.status}).`;
      console.error('GenCipta AI failed:', aiResponse.status, String(detail).slice(0, 300));
      return sendJson(res, aiResponse.status === 429 ? 429 : 502, { error: msg });
    }
    const reply = result?.data?.reply || result?.data?.response || result?.data || result?.reply || result?.response;
    if (typeof reply !== 'string' || !reply.trim())
      return sendJson(res, 502, { error: 'GenCipta AI tidak mengirim jawaban teks yang dikenali.' });
    return sendJson(res, 200, { reply: reply.trim(), model: result.model || process.env.GENCIPTA_AI_MODEL || 'llama-3.3-70b-versatile' });
  } catch (error) {
    const timeout = error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    console.error('ZYANXAN GenCipta AI error:', error);
    return sendJson(res, timeout ? 504 : 500, { error: timeout ? 'Permintaan AI terlalu lama. Coba lagi.' : 'Terjadi kesalahan pada server AI.' });
  }
};
