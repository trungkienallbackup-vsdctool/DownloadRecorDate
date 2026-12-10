export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const GITHUB_OWNER = "trungkienallbackup-vsdctool";
    const GITHUB_REPO = "DownloadRecorDate";
    const WORKFLOW_FILE = "scrape.yml";

    // 1. Kích hoạt GitHub Actions khi người dùng bấm nút Tải về
    if (url.pathname === '/api/start') {
      const dateStr = url.searchParams.get('date');
      if (!dateStr) {
        return new Response(JSON.stringify({ error: 'Thiếu tham số ngày' }), { status: 400 });
      }

      // Kiểm tra xem biến GITHUB_TOKEN có tồn tại và có bị dư khoảng trắng không
      const rawToken = env.GITHUB_TOKEN || "";
      const token = rawToken.trim();
      if (!token) {
        return new Response(JSON.stringify({ 
          error: 'Cloudflare chưa nhận được biến GITHUB_TOKEN (đang bị rỗng). Hãy kiểm tra mục Variables and Secrets -> Production và bấm Deploy!' 
        }), { status: 500 });
      }

      const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      await env.VSD_KV.put(`${requestId}_meta`, JSON.stringify({ status: 'pending' }), { expirationTtl: 3600 });

      const ghUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/actions/workflows/${WORKFLOW_FILE}/dispatches`;
      const ghRes = await fetch(ghUrl, {
        method: 'POST',
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json',
          'User-Agent': 'Cloudflare-Worker-VSD'
        },
        body: JSON.stringify({
          ref: 'main',
          inputs: {
            ngay_tai: dateStr,
            request_id: requestId
          }
        })
      });

      if (!ghRes.ok) {
        const errText = await ghRes.text();
        return new Response(JSON.stringify({ 
          error: `Lỗi GitHub (${ghRes.status}) [Token đang dùng bắt đầu bằng: "${token.slice(0, 7)}...", dài ${token.length} ký tự]: ${errText}` 
        }), { status: 500 });
      }

      return new Response(JSON.stringify({ request_id: requestId }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 2. Cổng nhận file Excel từ GitHub Actions gửi về
    if (url.pathname === '/api/upload' && request.method === 'POST') {
      const token = url.searchParams.get('token');
      const reqId = url.searchParams.get('id');
      const status = url.searchParams.get('status');
      const filename = url.searchParams.get('filename') || 'Lich_THQ.xlsx';

      if (token !== (env.UPLOAD_TOKEN || "").trim()) {
        return new Response('Sai token bảo mật', { status: 403 });
      }

      if (status === 'empty') {
        await env.VSD_KV.put(`${reqId}_meta`, JSON.stringify({ status: 'empty' }), { expirationTtl: 3600 });
        return new Response('Đã ghi nhận không có dữ liệu');
      }

      const fileBuffer = await request.arrayBuffer();
      await env.VSD_KV.put(`${reqId}_file`, fileBuffer, { expirationTtl: 3600 });
      await env.VSD_KV.put(`${reqId}_meta`, JSON.stringify({ status: 'ok', filename }), { expirationTtl: 3600 });

      return new Response('Đã nhận file Excel thành công!');
    }

    // 3. Cổng kiểm tra tiến độ của trình duyệt
    if (url.pathname === '/api/check') {
      const reqId = url.searchParams.get('id');
      const metaRaw = await env.VSD_KV.get(`${reqId}_meta`);
      if (!metaRaw) {
        return new Response(JSON.stringify({ status: 'pending' }), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
        });
      }
      return new Response(metaRaw, {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
      });
    }

    // 4. Cổng tải file Excel về máy người dùng
    if (url.pathname === '/api/file') {
      const reqId = url.searchParams.get('id');
      const metaRaw = await env.VSD_KV.get(`${reqId}_meta`);
      const fileData = await env.VSD_KV.get(`${reqId}_file`, { type: 'arrayBuffer' });

      if (!metaRaw || !fileData) {
        return new Response('File đã hết hạn hoặc không tồn tại', { status: 404 });
      }

      const meta = JSON.parse(metaRaw);
      return new Response(fileData, {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${meta.filename}"`
        }
      });
    }

    return env.ASSETS.fetch(request);
  }
};
