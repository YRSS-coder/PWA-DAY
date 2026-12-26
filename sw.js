const CACHE_NAME = 'days-glass-pwa-v2';
const APP_SHELL = ['./index.html', './manifest.json', './tailwind-local.css', './icons/icon.svg'];
const NAVIGATE_TIMEOUT_MS = 800;

// 去除 Response 的 redirected 标记，防止 Safari 导航返回缓存响应时抛出重定向异常
async function cleanResponse(res) {
  if (!res || !res.redirected) return res;
  const body = await res.blob();
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers
  });
}

function isValidHtmlResponse(res) {
  if (!res || !res.ok) return false;
  try {
    if (res.url && new URL(res.url).origin !== self.location.origin) return false;
  } catch (e) {
    return false;
  }
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('text/html');
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // cache: 'reload' 绕过浏览器 HTTP 磁盘缓存，确保刷新应用缓存后拿到最新版本
    await Promise.all(
      APP_SHELL.map(url => cache.add(new Request(url, { cache: 'reload' })))
    );
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function getCachedIndex() {
  const cache = await caches.open(CACHE_NAME);
  return (await cache.match('./index.html', { ignoreSearch: true })) || (await cache.match('./', { ignoreSearch: true }));
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // 1. 页面导航：800ms 网络竞速；返回与入库均使用清洗后的非重定向 HTML 响应，防 Captive Portal 污染
  if (req.mode === 'navigate') {
    const networkUpdate = fetch(req, { cache: 'no-cache' }).then(async res => {
      if (isValidHtmlResponse(res)) {
        const clean = await cleanResponse(res);
        const cache = await caches.open(CACHE_NAME);
        await cache.put('./index.html', clean.clone());
        return clean;
      }
      return null;
    });

    event.waitUntil(networkUpdate.catch(() => {}));

    event.respondWith((async () => {
      const cached = await getCachedIndex();
      if (!cached) {
        const net = await networkUpdate;
        if (net) return net;
        return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }

      return new Promise(resolve => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve(cached);
          }
        }, NAVIGATE_TIMEOUT_MS);

        networkUpdate.then(cleanRes => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            resolve(cleanRes || cached);
          }
        }).catch(() => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            resolve(cached);
          }
        });
      });
    })());
    return;
  }

  const url = new URL(req.url);

  // 2. 仅处理同源静态资源：缓存优先 + waitUntil 后台静默更新
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req);
      const revalidate = fetch(req).then(res => {
        if (res && res.ok) return cache.put(req, res.clone()).then(() => res);
        return res;
      }).catch(() => cached);
      if (cached) {
        event.waitUntil(revalidate);
        return cached;
      }
      return revalidate;
    })());
  }
});
