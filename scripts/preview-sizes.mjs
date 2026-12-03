// The local site at other screen sizes, one port each, full screen: phone on 5200, tablet on 5201.
// Each port passes everything through to the dev server on 5199 (pages, data, sign-in, live reload),
// except that opening a page shows it in a frame of that width filling the window's height, so the
// page's own phone or tablet layout is what you see. Local only; nothing here is part of the site.
//
//   npm run dev -- --port 5199          (already running)
//   node scripts/preview-sizes.mjs      (or: node scripts/preview-sizes.mjs phone)
import http from 'node:http';
import net from 'node:net';

const TARGET = 5199;
const SIZES = {
	phone: { port: 5200, width: 390, label: 'Phone, 390 wide' },
	tablet: { port: 5201, width: 820, label: 'Tablet, 820 wide' }
};
const wanted = process.argv.slice(2).filter(name => name in SIZES);

const page = (path, size) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${size.label}</title>
<style>
	html, body { margin: 0; height: 100%; background: #0a0712; overflow: hidden; }
	iframe { display: block; width: ${size.width}px; max-width: 100%; height: 100%; margin: 0 auto; border: 0; border-inline: 1px solid rgba(255,255,255,.12); background: #fff; }
	.size { position: fixed; left: 12px; bottom: 10px; font: 500 12px system-ui, sans-serif; color: rgba(255,255,255,.55); }
</style></head>
<body><iframe id="f" src="${path.replace(/"/g, '&quot;')}" title="${size.label}"></iframe><span class="size">${size.label}</span>
<script>
	// Keep this tab's address and title in step with the page inside, so reloading stays put.
	const f = document.getElementById('f');
	setInterval(() => {
		try {
			const at = f.contentWindow.location;
			const path = at.pathname + at.search + at.hash;
			if (path !== location.pathname + location.search + location.hash) history.replaceState(null, '', path);
			if (f.contentDocument.title && document.title !== f.contentDocument.title) document.title = f.contentDocument.title;
		} catch {}
	}, 400);
</script></body></html>`;

for (const [name, size] of Object.entries(SIZES)) {
	if (wanted.length && !wanted.includes(name)) continue;
	const server = http.createServer((req, res) => {
		// Opening a page in the tab gets the frame; everything else, the frame's own page included, goes through.
		if (req.method === 'GET' && req.headers['sec-fetch-dest'] === 'document') {
			res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
			return res.end(page(req.url ?? '/', size));
		}
		const upstream = http.request({ host: '127.0.0.1', port: TARGET, method: req.method, path: req.url, headers: req.headers }, answer => {
			res.writeHead(answer.statusCode ?? 502, answer.headers);
			answer.pipe(res);
		});
		upstream.on('error', () => {
			res.writeHead(502, { 'content-type': 'text/plain' });
			res.end(`The dev server on ${TARGET} is not answering. Start it with: npm run dev -- --port ${TARGET}`);
		});
		req.pipe(upstream);
	});
	// Live reload's websocket goes straight through.
	server.on('upgrade', (req, socket, head) => {
		const upstream = net.connect(TARGET, '127.0.0.1', () => {
			const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`, ...Object.entries(req.headers).flatMap(([key, value]) => (Array.isArray(value) ? value : [value]).map(v => `${key}: ${v}`))];
			upstream.write(lines.join('\r\n') + '\r\n\r\n');
			if (head.length) upstream.write(head);
			socket.pipe(upstream).pipe(socket);
		});
		upstream.on('error', () => socket.destroy());
		socket.on('error', () => upstream.destroy());
	});
	server.listen(size.port, '127.0.0.1', () => console.log(`${size.label}: http://localhost:${size.port}`));
}
