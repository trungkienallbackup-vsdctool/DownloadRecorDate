export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1. Cổng để Google Colab tự động báo link mới mỗi khi khởi động
    if (url.pathname === '/api/register') {
      const token = url.searchParams.get('token');
      const colabUrl = url.searchParams.get('url');

      if (token !== 'vsd2026_secret') {
        return new Response('Sai mật khẩu', { status: 403 });
      }
      if (colabUrl) {
        await env.VSD_KV.put('colab_url', colabUrl);
        return new Response('Đã cập nhật link Colab thành công!');
      }
    }

    // 2. Cổng để người dùng tải file Excel theo ngày
    if (url.pathname === '/api/vsd') {
      const date = url.searchParams.get('date');
      if (!date) {
        return new Response(JSON.stringify({ error: 'Thiếu tham số ngày' }), { status: 400 });
      }

      const colabUrl = await env.VSD_KV.get('colab_url');
      if (!colabUrl) {
        return new Response(JSON.stringify({ error: 'Server Colab chưa được bật.' }), { status: 503 });
      }

      try {
        const target = `${colabUrl}/download?date=${encodeURIComponent(date)}`;
        const colabRes = await fetch(target);

        if (!colabRes.ok) {
          const errText = await colabRes.text();
          return new Response(errText, { status: colabRes.status });
        }

        return new Response(colabRes.body, {
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': colabRes.headers.get('Content-Disposition') || `attachment; filename="Lich_THQ.xlsx"`
          }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: 'Colab đang tạm ngắt kết nối, hãy bật lại Colab.' }), { status: 502 });
      }
    }

    // 3. Trả về giao diện web (public/index.html)
    return env.ASSETS.fetch(request);
  }
};
