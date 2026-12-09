export async function onRequestGet(context) {
  const { searchParams } = new URL(context.request.url);
  const date = searchParams.get('date');
  const page = searchParams.get('page') || '1';

  if (!date) {
    return new Response(JSON.stringify({ error: 'Thiếu tham số ngày' }), { status: 400 });
  }

  const ksRaw = `|||${date}|${date}|VI`;
  const ksEncoded = encodeURIComponent(ksRaw);
  const targetUrl = `https://vsd.vn/vi/lich-giao-dich?tab=LICH_THQ&date=${date}&page=${page}&ks=${ksEncoded}`;

  try {
    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    const html = await response.text();
    return new Response(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
