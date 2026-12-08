// Service worker: keeps the app usable offline, and adds the two headers
// that make the page "cross-origin isolated" so the CPU path of ONNX
// Runtime can use several threads (static hosts such as GitHub Pages
// cannot send these headers themselves).
const CACHE = 'private-transcriber-v3';
// The library, pinned: kept for offline use like the app's own files.
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'worker.js', 'recorder-worklet.js',
	'manifest.webmanifest', 'icon.svg'];

self.addEventListener('install', (e) => {
	e.waitUntil(caches.open(CACHE).then((c) => c.addAll([...SHELL, LIB])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
	e.waitUntil((async () => {
		for (const k of await caches.keys()) if (k !== CACHE && k.startsWith('private-transcriber')) await caches.delete(k);
		await self.clients.claim();
	})());
});

function isolate(res) {
	if (!res || res.status === 0) return res;
	const headers = new Headers(res.headers);
	headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
	headers.set('Cross-Origin-Opener-Policy', 'same-origin');
	headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
	return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

self.addEventListener('fetch', (e) => {
	const req = e.request;
	if (req.method !== 'GET') return;
	const url = new URL(req.url);
	if (req.url === LIB) {
		// Pinned version: the cached copy never goes stale.
		e.respondWith(caches.match(LIB).then((hit) => isolate(hit) || fetch(req).then(isolate)));
		return;
	}
	if (url.origin !== location.origin) return; // models and runtime: the library caches them
	// Network first so updates show up; the cache when offline.
	e.respondWith((async () => {
		try {
			const res = await fetch(req);
			if (res.ok) {
				const c = await caches.open(CACHE);
				c.put(req, res.clone());
			}
			return isolate(res);
		} catch {
			const hit = await caches.match(req, { ignoreSearch: true });
			return isolate(hit) || Response.error();
		}
	})());
});
