// Runs Whisper off the main thread. Audio arrives as 16 kHz mono
// Float32Array and never leaves this machine: the only network traffic is
// the one-time download of the model files and the ONNX Runtime binary.
import { pipeline, env, Tensor } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

env.allowLocalModels = false;
env.useBrowserCache = true;

// Every download goes through here: it is logged with its URL and outcome
// (HTTP code, or the browser's error), retried a few times with growing
// waits, and redirected to our copy on GitHub when Hugging Face is blocked.
const plainFetch = fetch.bind(self);
const short = (u) => String(u).replace(/^https?:\/\//, '').replace(/\?.*$/, '');
const errText = (err) => `${err?.name || 'Error'}: ${err?.message || err}`;

async function logged(url, init) {
	const range = new Headers(init?.headers).get('Range');
	const t0 = performance.now();
	try {
		const res = await plainFetch(url, init);
		const ms = Math.round(performance.now() - t0);
		const size = res.headers.get('content-length');
		const level = res.ok ? 'info' : res.status === 404 ? 'info' : 'warn';
		say(`GET ${short(url)}${range ? ` [${range}]` : ''} → HTTP ${res.status}${res.statusText ? ' ' + res.statusText : ''}${size ? `, ${size} bytes` : ''}, ${ms} ms${res.redirected ? `, via ${short(res.url)}` : ''}${res.headers.get('x-amzn-waf-action') ? ', Hugging Face bot check' : ''}`, level);
		return res;
	} catch (err) {
		say(`GET ${short(url)}${range ? ` [${range}]` : ''} → failed after ${Math.round(performance.now() - t0)} ms: ${errText(err)}`, 'warn');
		throw err;
	}
}

async function withRetry(url, init) {
	const waits = [1000, 2500, 5000, 10000];
	for (let attempt = 0; ; attempt++) {
		let reason;
		try {
			const res = await logged(url, init);
			if (!((res.status >= 500 || res.status === 429) && attempt < waits.length)) return res;
			reason = `HTTP ${res.status}`;
		} catch (err) {
			if (attempt >= waits.length) throw err;
			reason = errText(err);
		}
		postMessage({ type: 'retry', file: String(url).split('/').pop().replace(/\?.*$/, ''), url: short(url), attempt: attempt + 1, reason });
		await new Promise((r) => setTimeout(r, waits[attempt]));
	}
}

// Fallback copies of the models on GitHub Pages (repositories
// private-transcriber-models, -small and -turbo; a Pages site is capped
// near 1 GB). Each has a manifest.json listing its files; files over 90 MB
// are stored in parts and joined back here.
let mirrors = []; // base URLs, given by the page
let useMirror = false; // Hugging Face found out of reach
let manifests = null; // [{ base, files }]
const BLOCKED = new Set([403, 405, 407, 451]);

async function loadManifests() {
	if (manifests) return manifests;
	manifests = [];
	for (const base of mirrors) {
		try {
			const res = await withRetry(base + 'manifest.json');
			if (res.ok) manifests.push({ base, files: (await res.json()).files || {} });
		} catch { /* logged */ }
	}
	say(`fallback copies available: ${manifests.map((m) => short(m.base)).join(', ') || 'none'}`);
	return manifests;
}

function hfParts(url) {
	const m = url.match(/^https:\/\/huggingface\.co\/([^/]+\/[^/]+)\/resolve\/[^/]+\/([^?]+)/);
	return m ? { model: m[1], file: m[2], key: `${m[1]}/${m[2]}` } : null;
}

async function inMirror(key) {
	for (const m of await loadManifests()) if (m.files[key]) return { base: m.base, entry: m.files[key] };
	return null;
}

async function hasModel(id) {
	for (const m of await loadManifests()) if (Object.keys(m.files).some((k) => k.startsWith(id + '/'))) return true;
	return false;
}

async function mirrorFetch(hf, init) {
	const found = await inMirror(hf.key);
	if (!found) {
		// Not in any copy (optional files such as processor_config.json).
		say(`not in the fallback copies: ${hf.key}`);
		return new Response('Not found', { status: 404 });
	}
	const url = found.base + hf.key;
	const { entry } = found;
	if (!entry.parts) return withRetry(url, init);
	// Size probe (a one-byte range): answer from the manifest.
	if (new Headers(init?.headers).get('Range') === 'bytes=0-0') {
		return new Response(new Uint8Array(1), {
			status: 206,
			headers: { 'content-range': `bytes 0-0/${entry.size}`, 'content-length': '1', 'content-type': 'application/octet-stream' },
		});
	}
	const dir = url.slice(0, url.lastIndexOf('/') + 1);
	let next = 0;
	let reader = null;
	const body = new ReadableStream({
		async pull(ctrl) {
			for (;;) {
				if (!reader) {
					if (next >= entry.parts.length) return ctrl.close();
					const part = dir + entry.parts[next++];
					const res = await withRetry(part);
					if (!res.ok) throw new Error(`HTTP ${res.status} on ${short(part)}`);
					reader = res.body.getReader();
				}
				const { done, value } = await reader.read();
				if (done) { reader = null; continue; }
				ctrl.enqueue(value);
				return;
			}
		},
	});
	return new Response(body, { status: 200, headers: { 'content-length': String(entry.size), 'content-type': 'application/octet-stream' } });
}

function switchToMirror(reason) {
	if (useMirror) return;
	useMirror = true;
	say(`Hugging Face out of reach (${reason}): switching to the copies on GitHub`, 'warn');
	postMessage({ type: 'mirror', reason });
}

env.fetch = async (input, init) => {
	const url = String(input);
	const hf = hfParts(url);
	if (!hf || !mirrors.length) return withRetry(url, init);
	if (useMirror) return mirrorFetch(hf, init);
	let reason;
	try {
		const res = await logged(url, init);
		if (!BLOCKED.has(res.status) && res.status < 500) return res;
		reason = `HTTP ${res.status} on ${short(url)}`;
	} catch (err) {
		reason = `${errText(err)} on ${short(url)}`;
	}
	switchToMirror(reason);
	return mirrorFetch(hf, init);
};

// Is Hugging Face reachable from here? Decides the source before the
// model's files (and their precision) are chosen.
async function probe(id) {
	if (!mirrors.length) return;
	if (!useMirror) {
		const url = `https://huggingface.co/${id}/resolve/main/config.json`;
		try {
			const res = await logged(url, { headers: { Range: 'bytes=0-0' }, cache: 'no-store' });
			if (BLOCKED.has(res.status) || res.status >= 500) switchToMirror(`HTTP ${res.status} on ${short(url)}`);
		} catch (err) {
			switchToMirror(`${errText(err)} on ${short(url)}`);
		}
	}
	if (useMirror && !(await hasModel(id))) throw Object.assign(new Error(`${id} is not in the fallback copies`), { notMirrored: true });
}

// Model presets. WebGPU prefers a full-precision encoder and a 4-bit
// decoder; the CPU (WASM) path is fastest with 8-bit weights.
const MODELS = {
	tiny: { id: 'onnx-community/whisper-tiny', gpu: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, cpu: 'q8' },
	base: { id: 'onnx-community/whisper-base', gpu: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, cpu: 'q8' },
	small: { id: 'onnx-community/whisper-small', gpu: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, cpu: 'q8' },
	turbo: { id: 'onnx-community/whisper-large-v3-turbo', gpu: { encoder_model: 'q4', decoder_model_merged: 'q4' }, cpu: 'q8' },
};

let asr = null;
let loaded = '';
let device = 'wasm';
let langIds = null; // Whisper language tokens of the loaded model: [[code, id]]

// Every language Whisper knows, by its token <|code|>.
const WHISPER_LANGS = 'en zh de es ru ko fr ja pt tr pl ca nl ar sv it id hi fi vi he uk el ms cs ro da hu ta no th ur hr bg lt la mi ml cy sk te fa lv bn sr az sl kn et mk br eu is hy ne mn bs kk sq sw gl mr pa si km sn yo so af oc ka be tg sd gu am yi lo uz fo ht ps tk nn mt sa lb my bo tl mg as tt haw ln ha ba jw su yue'.split(' ');

// Which language is spoken: one decoder step after <|startoftranscript|>,
// where Whisper puts the language token, compared over language tokens only.
async function detect(audio) {
	const tk = asr.tokenizer;
	const one = (text) => {
		const ids = tk.encode(text, { add_special_tokens: false });
		return ids.length === 1 ? ids[0] : null;
	};
	if (!langIds) {
		langIds = WHISPER_LANGS.map((c) => [c, one(`<|${c}|>`)]).filter(([, id]) => id !== null);
	}
	const sot = one('<|startoftranscript|>');
	const { input_features } = await asr.processor(audio.length > 16000 * 30 ? audio.slice(0, 16000 * 30) : audio);
	const out = await asr.model({ input_features, decoder_input_ids: new Tensor('int64', BigInt64Array.from([BigInt(sot)]), [1, 1]) });
	const logits = out.logits.data;
	const scores = langIds.map(([c, id]) => [c, logits[id]]);
	const top = Math.max(...scores.map((x) => x[1]));
	let sum = 0;
	for (const x of scores) sum += Math.exp(x[1] - top);
	scores.sort((a, b) => b[1] - a[1]);
	// The five likeliest, as probabilities.
	return scores.slice(0, 5).map(([c, l]) => [c, Math.exp(l - top) / sum]);
}

// Translation beyond English: Whisper turns any language into English, and
// an opus-mt model (Helsinki-NLP) carries English on to the language wanted.
let mt = null;
let mtTarget = '';
let mtLoading = null;
async function loadMt(target) {
	if (mt && mtTarget === target) return mt;
	if (mtLoading && mtTarget === target) return mtLoading;
	if (mt) {
		await mt.dispose?.();
		mt = null;
	}
	mtTarget = target;
	const id = `Xenova/opus-mt-en-${target}`;
	say(`translation model ${id}, device wasm, weights "q8"`);
	const t0 = performance.now();
	mtLoading = pipeline('translation', id, {
		device: 'wasm',
		dtype: 'q8',
		progress_callback: (p) => {
			if (p.status === 'progress_total') postMessage({ type: 'mtprogress', target, progress: p.progress, total: p.total });
		},
	}).then((pipe) => {
		mt = pipe;
		mtLoading = null;
		say(`translation model ready: en→${target} in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
		postMessage({ type: 'mtready', target });
		return pipe;
	}, (err) => {
		mtLoading = null;
		mtTarget = '';
		postMessage({ type: 'mterror', target, message: String(err?.message || err) });
		throw err;
	});
	return mtLoading;
}

function say(message, level = 'info') { postMessage({ type: 'log', message, level }); }

async function hasWebGPU() {
	try {
		const adapter = navigator.gpu && (await navigator.gpu.requestAdapter());
		if (!adapter) {
			say(navigator.gpu ? 'WebGPU: no adapter available' : 'WebGPU: not offered by this browser');
			return false;
		}
		const i = adapter.info || {};
		say(`WebGPU adapter: ${[i.vendor, i.architecture, i.description].filter(Boolean).join(' ') || 'unknown'}, f16 ${adapter.features.has('shader-f16')}`);
		return true;
	} catch (err) {
		say(`WebGPU check failed: ${err.message}`, 'warn');
		return false;
	}
}

async function load(name, wantGpu) {
	if (self.__local) {
		// Test hook: model files served next to the app.
		env.allowLocalModels = true;
		env.allowRemoteModels = false;
		env.localModelPath = './models/'; // a path, not a URL, or the library skips it
	}
	const key = `${name}:${wantGpu}`;
	if (asr && loaded === key) {
		postMessage({ type: 'ready', model: name, device });
		return;
	}
	if (asr) {
		await asr.dispose?.();
		asr = null;
	}
	langIds = null;
	const preset = MODELS[name] ?? MODELS.base;
	device = wantGpu && (await hasWebGPU()) ? 'webgpu' : 'wasm';
	await probe(preset.id);
	if (useMirror && device === 'wasm' && name === 'turbo') {
		// The copy holds turbo for the graphics card only.
		throw Object.assign(new Error('turbo on the processor is not in the fallback copies'), { notMirrored: true });
	}
	say(`model ${preset.id}, device ${device}, weights ${JSON.stringify(device === 'webgpu' ? preset.gpu : preset.cpu)}, multithread ${!!self.crossOriginIsolated}`);
	postMessage({ type: 'stage', stage: 'download', device });
	// Overall progress plus the file being fetched right now.
	const progress_callback = (p) => {
		if (p.status === 'progress_total') {
			postMessage({ type: 'progress', progress: p.progress, loaded: p.loaded, total: p.total });
		} else if (p.status === 'progress' && p.file) {
			postMessage({ type: 'file', file: p.file, loaded: p.loaded, total: p.total });
		} else if (p.status === 'done' && p.file) {
			postMessage({ type: 'file', file: p.file, done: true });
		}
	};
	try {
		asr = await pipeline('automatic-speech-recognition', preset.id, {
			device,
			dtype: device === 'webgpu' ? preset.gpu : preset.cpu,
			progress_callback,
		});
	} catch (err) {
		if (device !== 'webgpu') throw err;
		// Some GPUs lack a feature the model needs: fall back to the CPU.
		say(`GPU load failed (${err.message}); falling back to the CPU`, 'warn');
		device = 'wasm';
		asr = await pipeline('automatic-speech-recognition', preset.id, {
			device,
			dtype: preset.cpu,
			progress_callback,
		});
	}
	// Warm up once so the first real sentence is not slow. A graphics card
	// can also fail only here, on its first real work (Firefox's experimental
	// WebGPU on Linux loses the device: "Mapping WebGPU buffer failed:
	// Context lost"): then the processor does the work.
	postMessage({ type: 'stage', stage: 'warmup', device });
	try {
		await asr(new Float32Array(16000), { language: 'en' });
	} catch (err) {
		if (device !== 'webgpu') throw err;
		say(`GPU trial run failed (${err.message}); falling back to the CPU`, 'warn');
		try { await asr.dispose?.(); } catch { /* the device is gone */ }
		device = 'wasm';
		postMessage({ type: 'stage', stage: 'download', device });
		asr = await pipeline('automatic-speech-recognition', preset.id, {
			device,
			dtype: preset.cpu,
			progress_callback,
		});
		postMessage({ type: 'stage', stage: 'warmup', device });
		await asr(new Float32Array(16000), { language: 'en' });
	}
	loaded = key;
	postMessage({ type: 'ready', model: name, device });
}

async function whisper(audio, language, task) {
	const seconds = audio.length / 16000;
	const opts = {
		task,
		language,
		// Speech rarely goes past ~5 tokens a second; the cap stops runaway loops.
		max_new_tokens: Math.min(440, Math.ceil(seconds * 7) + 12),
	};
	// Long pieces (files) are cut by the page already; keep a guard anyway.
	if (audio.length > 16000 * 30) {
		opts.chunk_length_s = 30;
		opts.stride_length_s = 5;
	}
	return ((await asr(audio, opts)).text || '').trim();
}

// language: a code, or 'auto'. target: '' (as spoken), 'en', or another
// language reached through English. draft: grey preview, no translation.
// prefer: languages to favour when this piece alone is unsure (what the
// previous pieces suggested, then the browser's language).
async function run({ id, audio, language, target, draft, prefer = [] }) {
	const t0 = performance.now();
	let detected = null;
	if (language === 'auto') {
		detected = await detect(audio);
		const [top, p] = detected[0];
		const fav = p >= 0.5 ? null : prefer.find((c) => detected.some(([d, q]) => d === c && q >= 0.05));
		language = fav || top;
	}
	language = language || 'en';
	let text;
	let via = '';
	if (draft || !target || target === language) {
		text = await whisper(audio, language, 'transcribe');
	} else {
		text = await whisper(audio, language, language === 'en' ? 'transcribe' : 'translate');
		if (target !== 'en' && text) {
			via = text;
			const pipe = await loadMt(target);
			const out = await pipe(text, { max_new_tokens: Math.min(512, text.length * 2 + 16) });
			text = (out[0]?.translation_text || '').trim();
		}
	}
	postMessage({ type: 'result', id, text, via, ms: performance.now() - t0, detected });
}

// One job at a time, in the order the page sends them.
let chain = Promise.resolve();
self.onmessage = (e) => {
	const msg = e.data;
	chain = chain.then(async () => {
		try {
			if (msg.type === 'load') {
				self.__local = !!msg.local;
				mirrors = msg.mirrors || [];
				if (msg.useMirror && mirrors.length) useMirror = true;
				try {
					await load(msg.model, msg.gpu);
				} catch (err) {
					asr = null;
					loaded = '';
					const message = String(err?.message || err);
					const hint = err?.notMirrored ? 'notMirrored' : /fetch|network|load failed/i.test(message) ? 'netBlocked' : /405|bot/i.test(message) ? 'hfCheck' : '';
					postMessage({ type: 'loadfail', message, hint });
				}
			} else if (msg.type === 'run') await run(msg);
			else if (msg.type === 'loadmt') await loadMt(msg.target).catch(() => {});
		} catch (err) {
			postMessage({ type: 'error', id: msg.id, message: String(err?.message || err) });
		}
	});
};
