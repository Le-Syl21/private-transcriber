// Runs Whisper off the main thread. Audio arrives as 16 kHz mono
// Float32Array and never leaves this machine: the only network traffic is
// the one-time download of the model files and the ONNX Runtime binary.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

env.allowLocalModels = false;
env.useBrowserCache = true;

// Networks hiccup (and a page can be busy elsewhere): retry each download
// a few times, waiting a little longer each time, before giving up.
const plainFetch = fetch.bind(self);
env.fetch = async (url, init) => {
	const waits = [1000, 2500, 5000, 10000];
	for (let attempt = 0; ; attempt++) {
		try {
			const res = await plainFetch(url, init);
			if ((res.status >= 500 || res.status === 429) && attempt < waits.length) throw new Error(`HTTP ${res.status}`);
			return res;
		} catch (err) {
			if (attempt >= waits.length) throw err;
			postMessage({ type: 'retry', file: String(url).split('/').pop(), attempt: attempt + 1 });
			await new Promise((r) => setTimeout(r, waits[attempt]));
		}
	}
};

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
	const preset = MODELS[name] ?? MODELS.base;
	device = wantGpu && (await hasWebGPU()) ? 'webgpu' : 'wasm';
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
	// Warm up once so the first real sentence is not slow.
	postMessage({ type: 'stage', stage: 'warmup', device });
	await asr(new Float32Array(16000), { language: 'en' });
	loaded = key;
	postMessage({ type: 'ready', model: name, device });
}

async function run({ id, audio, language, task }) {
	const t0 = performance.now();
	const seconds = audio.length / 16000;
	const opts = {
		task: task || 'transcribe',
		language: language || 'en',
		// Speech rarely goes past ~5 tokens a second; the cap stops runaway loops.
		max_new_tokens: Math.min(440, Math.ceil(seconds * 7) + 12),
	};
	// Long pieces (files) are cut by the page already; keep a guard anyway.
	if (audio.length > 16000 * 30) {
		opts.chunk_length_s = 30;
		opts.stride_length_s = 5;
	}
	const out = await asr(audio, opts);
	postMessage({ type: 'result', id, text: (out.text || '').trim(), ms: performance.now() - t0 });
}

// One job at a time, in the order the page sends them.
let chain = Promise.resolve();
self.onmessage = (e) => {
	const msg = e.data;
	chain = chain.then(async () => {
		try {
			if (msg.type === 'load') {
				self.__local = !!msg.local;
				try {
					await load(msg.model, msg.gpu);
				} catch (err) {
					asr = null;
					loaded = '';
					postMessage({ type: 'loadfail', message: String(err?.message || err) });
				}
			} else if (msg.type === 'run') await run(msg);
		} catch (err) {
			postMessage({ type: 'error', id: msg.id, message: String(err?.message || err) });
		}
	});
};
