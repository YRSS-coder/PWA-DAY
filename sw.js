const CACHE_NAME = 'days-glass-pwa-v43'; // 与 index.html 中 APP_CACHE_NAME 及 README 缓存版本保持同步
const CORE_SHELL = ['./index.html', './manifest.json'];
const OPTIONAL_SHELL = ['./icons/icon.svg', './icons/IMG_7041.png', './icons/IMG_7043.png', './icons/IMG_7044.png'];
const NAVIGATE_TIMEOUT_MS = 300;
const FORCE_REFRESH_TIMEOUT_MS = 6000;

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

function offlineResponse() {
  return new Response('Offline', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}

async function cacheCleanedUrl(cache, url, options) {
  const res = await fetch(new Request(url, options));
  if (!res || !res.ok) throw new Error(`Failed to cache ${url}: ${res ? res.status : 'no response'}`);
  const clean = await cleanResponse(res);
  await cache.put(url, clean);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // 核心资源绕过 HTTP 磁盘缓存并执行重定向清洗，防止 300ms 超时向 Safari 返回 redirected 响应
    await Promise.all(
      CORE_SHELL.map(url => cacheCleanedUrl(cache, url, { cache: 'reload' }))
    );
    // 可选静态资源（如图标）非阻塞容错预缓存，避免单一资源 404 废掉整个 SW 安装
    await Promise.all(
      OPTIONAL_SHELL.map(url => cacheCleanedUrl(cache, url, { cache: 'reload' }).catch(() => {}))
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

  const url = new URL(req.url);

  // 1. 页面导航：普通启动 300ms 竞速秒开；强制刷新(?_refresh=) 6000ms 网络优先；返回与入库均清洗重定向
  if (req.mode === 'navigate') {
    const isForceRefresh = url.searchParams.has('_refresh');
    const timeoutMs = isForceRefresh ? FORCE_REFRESH_TIMEOUT_MS : NAVIGATE_TIMEOUT_MS;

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
        try {
          const net = await networkUpdate;
          if (net) return net;
        } catch (e) {}
        return offlineResponse();
      }

      return new Promise(resolve => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve(cached);
          }
        }, timeoutMs);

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

  // 2. 放行 SW 自身与探活/禁缓存请求，避免污染离线 Cache Storage
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js') || url.searchParams.has('_probe') || req.cache === 'no-store') return;

  // 3. 同源静态资源：缓存优先 + waitUntil 后台静默更新，失败兜底返回 503 Response（绝不返回 undefined）
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req);
    const revalidate = fetch(req).then(async res => {
      if (res && res.ok) {
        const clean = await cleanResponse(res);
        await cache.put(req, clean.clone());
        return clean;
      }
      return res;
    }).catch(() => cached || offlineResponse());

    if (cached) {
      event.waitUntil(revalidate);
      return cached;
    }
    return (await revalidate) || offlineResponse();
  })());
});
