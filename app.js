// Private Transcriber: live microphone transcription with Whisper, entirely
// in the browser. The page captures and segments the audio; worker.js runs
// the model.

const SR = 16000; // Whisper's sample rate
const FRAME = 480; // 30 ms analysis frames
const $ = (id) => document.getElementById(id);
const VERSION = '0.2.0';

// ---------------------------------------------------------------------------
// Log: everything the app does, readable from the footer and the loading
// screen, to understand a problem on someone else's machine. It stays in
// memory only; nothing is sent.
// ---------------------------------------------------------------------------

const logLines = [];
function log(msg, level = 'info') {
	const line = { t: new Date().toISOString().slice(11, 23), msg: String(msg), level };
	logLines.push(line);
	if (logLines.length > 2000) logLines.shift();
	if (level === 'error') console.error(msg);
	const box = document.getElementById('log');
	if (box && !document.getElementById('logpanel').hidden) {
		const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 30;
		box.append(logEl(line));
		if (atEnd) box.scrollTop = box.scrollHeight;
	}
}
function logEl(line) {
	const div = document.createElement('div');
	div.textContent = `${line.t}  ${line.msg}`;
	if (line.level !== 'info') div.className = line.level === 'error' ? 'err' : 'warn';
	return div;
}
function logText() {
	return [`Private Transcriber ${VERSION} · ${navigator.userAgent}`, ...logLines.map((l) => `${l.t} ${l.level === 'info' ? ' ' : l.level === 'error' ? 'E' : 'W'} ${l.msg}`)].join('\n');
}
function openLog() {
	$('log').replaceChildren(...logLines.map(logEl));
	$('logpanel').hidden = false;
	$('log').scrollTop = $('log').scrollHeight;
}
addEventListener('error', (e) => log(`page error: ${e.message} (${e.filename?.split('/').pop()}:${e.lineno})`, 'error'));
addEventListener('unhandledrejection', (e) => log(`unhandled: ${e.reason?.message || e.reason}`, 'error'));

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

const TEXT = {
	en: {
		local: '100 % on your device', start: 'Start', stop: 'Stop', copy: 'Copy', clear: 'Clear',
		empty: 'Press the button and speak. The text shows up here, and you can fix any word by clicking on it.',
		settings: 'Settings and files', language: 'Spoken language', auto: 'Detect automatically', model: 'Model',
		m_tiny: 'Tiny: 40 MB, fastest, rough', m_base: 'Base: 80 MB, fast', m_small: 'Small: 250 to 590 MB, accurate',
		m_turbo: 'Turbo: 760 MB, best, needs a good GPU', task: 'Output', t_same: 'Same language as spoken',
		t_en: 'Translate into English', gpu: 'Use the graphics card (WebGPU)',
		file: 'Or drop an audio or video file here (or click to pick one)',
		privacy: 'The first time, the model is downloaded from Hugging Face and kept by your browser; after that the app works offline. Your audio is never sent anywhere.',
		downloading: 'Downloading the model, once only: {p} % of {mb} MB', warming: 'Getting the model ready…',
		ready: 'Ready: Whisper {m} on the {d}', gpuName: 'graphics card', cpuName: 'processor',
		listening: 'Listening… speak whenever you like', working: 'Writing… {n} piece(s) waiting',
		noMic: 'The microphone is not available: allow it in the browser, then try again.',
		failed: 'Something went wrong: {e}', copied: 'Copied to the clipboard', confirmClear: 'Delete the whole transcript?',
		reading: 'Reading the file…', fileDone: 'File done', fileBad: 'This file could not be read as audio.',
		filePart: 'File: {d} of {t} pieces',
		ldTitle: 'Getting Whisper {m} ready', ldDownload: 'Downloading the model (only the first time)',
		ldCompile: 'Preparing the model on the {d}', ldWarmup: 'First trial run of the model',
		ldRetry: 'Connection lost on {f}: trying again ({n}/4)…', ldFailed: 'The model could not be loaded: {e}',
		ldAgainIn: 'Trying again in a few seconds…', ldAgain: 'Try again', ldHide: 'Continue in the background',
		ldNote: 'Only the model is downloaded; your audio is never sent anywhere.',
		ldMic: 'The microphone starts as soon as the model is ready.', ldWaiting: '{n} piece(s) waiting, written once the model is ready.',
		ldFrom: 'from the cache', ldCancel: 'Cancel', log: 'Log', logTitle: 'Log (stays on this device)', close: 'Close',
	},
	fr: {
		local: '100 % sur ton appareil', start: 'Démarrer', stop: 'Arrêter', copy: 'Copier', clear: 'Effacer',
		empty: 'Appuie sur le bouton et parle. Le texte s’affiche ici, et tu peux corriger n’importe quel mot en cliquant dessus.',
		settings: 'Réglages et fichiers', language: 'Langue parlée', auto: 'Détection automatique', model: 'Modèle',
		m_tiny: 'Tiny : 40 Mo, le plus rapide, approximatif', m_base: 'Base : 80 Mo, rapide',
		m_small: 'Small : 250 à 590 Mo, précis', m_turbo: 'Turbo : 760 Mo, le meilleur, carte graphique puissante',
		task: 'Résultat', t_same: 'Dans la langue parlée', t_en: 'Traduit en anglais',
		gpu: 'Utiliser la carte graphique (WebGPU)',
		file: 'Ou dépose un fichier audio ou vidéo ici (ou clique pour en choisir un)',
		privacy: 'La première fois, le modèle est téléchargé depuis Hugging Face puis gardé par ton navigateur ; ensuite l’appli marche hors ligne. Ton audio n’est jamais envoyé nulle part.',
		downloading: 'Téléchargement du modèle, une seule fois : {p} % de {mb} Mo', warming: 'Préparation du modèle…',
		ready: 'Prêt : Whisper {m} sur {d}', gpuName: 'la carte graphique', cpuName: 'le processeur',
		listening: 'J’écoute… parle quand tu veux', working: 'Écriture… {n} morceau(x) en attente',
		noMic: 'Le micro n’est pas disponible : autorise-le dans le navigateur, puis réessaie.',
		failed: 'Il y a eu un problème : {e}', copied: 'Copié dans le presse-papiers', confirmClear: 'Effacer toute la transcription ?',
		reading: 'Lecture du fichier…', fileDone: 'Fichier terminé', fileBad: 'Ce fichier ne peut pas être lu comme de l’audio.',
		filePart: 'Fichier : {d} sur {t} morceaux',
		ldTitle: 'Préparation de Whisper {m}', ldDownload: 'Téléchargement du modèle (la première fois seulement)',
		ldCompile: 'Préparation du modèle sur {d}', ldWarmup: 'Premier essai du modèle',
		ldRetry: 'Connexion perdue sur {f} : nouvel essai ({n}/4)…', ldFailed: 'Le modèle n\u2019a pas pu être chargé : {e}',
		ldAgainIn: 'Nouvel essai dans quelques secondes…', ldAgain: 'Réessayer', ldHide: 'Continuer en arrière-plan',
		ldNote: 'Seul le modèle est téléchargé ; ton audio n\u2019est jamais envoyé nulle part.',
		ldMic: 'Le micro démarre dès que le modèle est prêt.', ldWaiting: '{n} morceau(x) en attente, écrits dès que le modèle est prêt.',
		ldFrom: 'depuis le cache', ldCancel: 'Annuler', log: 'Journal', logTitle: 'Journal (reste sur cet appareil)', close: 'Fermer',
	},
};
const LANG = (navigator.language || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en';
document.documentElement.lang = LANG;
function t(key, vars = {}) {
	let s = TEXT[LANG][key] ?? TEXT.en[key] ?? key;
	for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
	return s;
}
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);

// ---------------------------------------------------------------------------
// Settings (kept in this browser only)
// ---------------------------------------------------------------------------

const store = {
	get(k, d) { try { return localStorage.getItem('pt.' + k) ?? d; } catch { return d; } },
	set(k, v) { try { localStorage.setItem('pt.' + k, v); } catch { /* private mode */ } },
};
const hasGpu = 'gpu' in navigator;
$('gpu').checked = store.get('gpu', String(hasGpu)) === 'true';
$('gpu').disabled = !hasGpu;
$('model').value = store.get('model', hasGpu ? 'small' : 'base');
// Whisper here does not guess the language (it would assume English), so
// start from the browser's language.
const browserLang = (navigator.language || 'en').slice(0, 2).toLowerCase();
const known = [...$('language').options].map((o) => o.value);
$('language').value = store.get('language', known.includes(browserLang) ? browserLang : 'en');
if (!known.includes($('language').value)) $('language').value = 'en';
$('task').value = store.get('task', 'transcribe');
const qp = new URLSearchParams(location.search);
if (qp.get('model')) $('model').value = qp.get('model'); // test hooks
if (qp.get('language')) $('language').value = qp.get('language');
for (const id of ['gpu', 'model', 'language', 'task']) {
	$(id).addEventListener('change', () => {
		store.set(id, id === 'gpu' ? $(id).checked : $(id).value);
		log(`setting ${id} → ${id === 'gpu' ? $(id).checked : $(id).value}`);
		if (id === 'gpu' || id === 'model') loadModel();
	});
}

// ---------------------------------------------------------------------------
// Transcript
// ---------------------------------------------------------------------------

let segments = [];
try { segments = JSON.parse(store.get('segments', '[]')); } catch { segments = []; }
let draftEl = null;
let draftSerial = -1; // piece the grey draft belongs to

function clock(s, sep = ',') {
	const ms = Math.round(s * 1000);
	const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60;
	return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}${sep}${String(ms % 1000).padStart(3, '0')}`;
}
function short(s) {
	const m = Math.floor(s / 60), sec = Math.floor(s % 60);
	return `${m}:${String(sec).padStart(2, '0')}`;
}

function segmentEl(seg, i) {
	const p = document.createElement('p');
	const time = document.createElement('time');
	time.textContent = short(seg.start);
	const span = document.createElement('span');
	span.textContent = seg.text;
	span.contentEditable = 'true';
	span.spellcheck = true;
	span.addEventListener('input', () => {
		segments[i].text = span.textContent;
		save();
	});
	p.append(time, span);
	return p;
}

function render() {
	const box = $('transcript');
	box.replaceChildren(...segments.map(segmentEl));
	if (draftEl) box.append(draftEl);
	$('empty').hidden = segments.length > 0 || !!draftEl;
}

function save() { store.set('segments', JSON.stringify(segments)); }

function showDraft(text, start, serial) {
	if (!text) return;
	draftSerial = serial;
	if (!draftEl) {
		draftEl = document.createElement('p');
		draftEl.className = 'draft';
		draftEl.append(document.createElement('time'), document.createElement('span'));
		$('transcript').append(draftEl);
		$('empty').hidden = true;
	}
	draftEl.firstChild.textContent = short(start);
	draftEl.lastChild.textContent = text;
	stickToBottom();
}

function dropDraft() {
	draftEl?.remove();
	draftEl = null;
}

function stickToBottom() {
	const nearEnd = window.innerHeight + window.scrollY > document.body.scrollHeight - 160;
	if (nearEnd) window.scrollTo({ top: document.body.scrollHeight });
}

// Whisper invents these on silence or noise; never keep them.
const PHANTOMS = [
	'amara.org', 'sous-titres réalisés', 'sous-titrage', 'merci d’avoir regardé', "merci d'avoir regardé",
	'thanks for watching', 'thank you for watching', 'subtitles by', 'please subscribe', 'abonnez-vous',
	'[musique]', '(musique)', '[music]', '(music)', '[blank_audio]',
];
function phantom(text) {
	const s = text.toLowerCase().trim();
	if (!/[\p{L}\p{N}]/u.test(s)) return true;
	return PHANTOMS.some((p) => s.includes(p));
}

// When Whisper gets stuck it repeats a token or a few words forever:
// keep the first two occurrences only.
function unloop(text) {
	return text.replace(/(.{1,40}?)(?:\s*\1){2,}/gsu, '$1 $1').trim();
}

function addSegment(text, start, end) {
	const raw = text;
	text = unloop(text);
	if (text !== raw.trim()) log('repeated words removed from a piece', 'warn');
	if (phantom(text)) {
		if (text) log(`dropped a phantom sentence: "${text.slice(0, 60)}"`, 'warn');
		return;
	}
	segments.push({ start, end, text });
	save();
	const box = $('transcript');
	const el = segmentEl(segments[segments.length - 1], segments.length - 1);
	if (draftEl) box.insertBefore(el, draftEl);
	else box.append(el);
	$('empty').hidden = true;
	stickToBottom();
}

function download(name, text, type) {
	const a = document.createElement('a');
	a.href = URL.createObjectURL(new Blob([text], { type }));
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const plain = () => segments.map((s) => s.text.trim()).join('\n');
$('copy').onclick = async () => {
	try {
		await navigator.clipboard.writeText(plain());
		setStatus(t('copied'));
	} catch (e) {
		setStatus(t('failed', { e: e.message }));
	}
};
$('txt').onclick = () => download(`transcript-${stamp()}.txt`, plain() + '\n', 'text/plain');
$('srt').onclick = () => download(`transcript-${stamp()}.srt`,
	segments.map((s, i) => `${i + 1}\n${clock(s.start)} --> ${clock(s.end)}\n${s.text.trim()}\n`).join('\n'), 'application/x-subrip');
$('vtt').onclick = () => download(`transcript-${stamp()}.vtt`,
	'WEBVTT\n\n' + segments.map((s) => `${clock(s.start, '.')} --> ${clock(s.end, '.')}\n${s.text.trim()}\n`).join('\n'), 'text/vtt');
$('clear').onclick = () => {
	if (segments.length && !confirm(t('confirmClear'))) return;
	segments = [];
	save();
	dropDraft();
	render();
};

// ---------------------------------------------------------------------------
// Status line
// ---------------------------------------------------------------------------

let readyText = '';
function setStatus(text) { $('status').textContent = text; }
function setProgress(p) {
	$('bar').hidden = p === null;
	if (p !== null) $('bar').firstChild.style.width = `${p}%`;
}
function idleStatus() {
	if (recording) setStatus(queue.length > 1 ? t('working', { n: queue.length }) : t('listening'));
	else if (fileTotal) setStatus(t('filePart', { d: fileDone, t: fileTotal }));
	else if (readyText) setStatus(readyText);
}

// ---------------------------------------------------------------------------
// Model worker and job queue
// ---------------------------------------------------------------------------

const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let ready = false;
let busy = false; // a job is in the worker
let wanted = ''; // model asked for
const queue = []; // final pieces waiting: {audio, start, end, file}
let jobId = 0;
const jobs = new Map(); // id -> job sent

let started = false; // something was asked of the model this visit
let loadTries = 0;
let loadStart = 0;
const filesSeen = new Set();
let pendingMic = false; // microphone granted, waiting for the model

function loadModel() {
	started = true;
	const key = `${$('model').value}:${$('gpu').checked}`;
	if (key === wanted) {
		if (!ready) showLoader();
		return;
	}
	wanted = key;
	ready = false;
	loadStart = performance.now();
	log(`loading model ${$('model').value} (${$('gpu').checked ? 'GPU wanted' : 'CPU'})`);
	showLoader();
	worker.postMessage({ type: 'load', model: $('model').value, gpu: $('gpu').checked, local: qp.has('localmodels') });
}

// --- Loading screen -------------------------------------------------------

let loaderHidden = false; // the visitor chose to wait in the background
let device = 'wasm';
function showLoader() {
	$('ld-title').textContent = t('ldTitle', { m: $('model').value });
	$('ld-hide').textContent = pendingMic ? t('ldCancel') : t('ldHide');
	$('ld-retry').textContent = t('ldAgain');
	loaderNote();
	if (!loaderHidden) $('loader').hidden = false;
}
function hideLoader() { $('loader').hidden = true; }
function loaderNote() {
	$('ld-note').textContent = queue.length ? t('ldWaiting', { n: queue.length }) : pendingMic ? t('ldMic') : t('ldNote');
}
function loaderTask(text, busyBar) {
	$('ld-task').textContent = text;
	$('ld-fill').parentElement.classList.toggle('busy', !!busyBar);
}
const mb = (b) => (b / 1e6).toFixed(b < 1e7 ? 1 : 0);
$('ld-hide').onclick = () => {
	if (pendingMic) {
		pendingMic = false;
		stream?.getTracks().forEach((tr) => tr.stop());
		stream = null;
	}
	loaderHidden = true;
	hideLoader();
};
$('ld-retry').onclick = () => {
	loadTries = 0;
	$('ld-retry').hidden = true;
	loadModel();
};

worker.onmessage = (e) => {
	const m = e.data;
	if (m.type === 'log') {
		log(`worker: ${m.message}`, m.level || 'info');
	} else if (m.type === 'stage') {
		device = m.device;
		log(`stage ${m.stage} on ${m.device} (${((performance.now() - loadStart) / 1000).toFixed(1)} s)`);
		$('ld-retry').hidden = true;
		if (m.stage === 'download') {
			loaderTask(t('ldDownload'), false);
			$('ld-fill').style.width = '0%';
			$('ld-file').textContent = '';
			$('ld-bytes').textContent = '';
		} else {
			loaderTask(t('ldWarmup'), true);
			setStatus(t('warming'));
			setProgress(null);
		}
	} else if (m.type === 'progress') {
		setProgress(m.progress);
		setStatus(t('downloading', { p: Math.floor(m.progress), mb: Math.round(m.total / 1e6) }));
		$('ld-fill').style.width = `${m.progress}%`;
		$('ld-bytes').textContent = `${Math.floor(m.progress)} % · ${mb(m.loaded)} / ${mb(m.total)} MB`;
		if (m.progress >= 99.9 && !filesSeen.has('*all')) {
			filesSeen.add('*all');
			log(`all files in: ${mb(m.total)} MB after ${((performance.now() - loadStart) / 1000).toFixed(1)} s`);
		}
		if (m.progress >= 99.9) {
			// Files are in; building the model on the device takes a moment.
			loaderTask(t('ldCompile', { d: device === 'webgpu' ? t('gpuName') : t('cpuName') }), true);
			$('ld-file').textContent = '';
		}
	} else if (m.type === 'file') {
		if (!m.done && !filesSeen.has(m.file)) {
			filesSeen.add(m.file);
			log(`downloading ${m.file} (${mb(m.total)} MB)`);
		}
		if (m.done) log(`file ready: ${m.file}`);
		if (!m.done) $('ld-file').textContent = `${m.file.split('/').pop()} · ${mb(m.loaded)} / ${mb(m.total)} MB`;
	} else if (m.type === 'retry') {
		log(`network error on ${m.file}, retry ${m.attempt}/4`, 'warn');
		loaderTask(t('ldRetry', { f: m.file, n: m.attempt }), true);
	} else if (m.type === 'loadfail') {
		log(`model load failed: ${m.message}`, 'error');
		wanted = '';
		ready = false;
		setProgress(null);
		loaderHidden = false;
		showLoader();
		loaderTask(t('ldFailed', { e: m.message }), false);
		setStatus(t('ldFailed', { e: m.message }));
		if (++loadTries < 3) {
			$('ld-note').textContent = t('ldAgainIn');
			setTimeout(loadModel, 3000 * loadTries);
		} else {
			$('ld-retry').hidden = false;
		}
	} else if (m.type === 'ready') {
		log(`model ready: ${m.model} on ${m.device} in ${((performance.now() - loadStart) / 1000).toFixed(1)} s`);
		filesSeen.clear();
		ready = true;
		loadTries = 0;
		loaderHidden = false;
		hideLoader();
		setProgress(null);
		readyText = t('ready', { m: m.model, d: m.device === 'webgpu' ? t('gpuName') : t('cpuName') });
		if (pendingMic) {
			pendingMic = false;
			beginCapture();
		}
		idleStatus();
		pump();
	} else if (m.type === 'result') {
		busy = false;
		const job = jobs.get(m.id);
		jobs.delete(m.id);
		if (job) {
			// How long the model takes per second of audio (lower is faster).
			const ratio = m.ms / (1000 * (job.audio.length / SR));
			speed = speed === null ? ratio : speed * 0.7 + ratio * 0.3;
			log(`${job.final ? 'piece' : 'draft'} ${(job.audio.length / SR).toFixed(1)} s → ${Math.round(m.ms)} ms (×${ratio.toFixed(2)}), ${m.text.length} chars, ${queue.length} waiting`);
		}
		if (job?.final) {
			addSegment(m.text, job.start, job.end);
			if (job.serial === draftSerial || !recording) dropDraft();
			if (job.file) {
				fileDone++;
				if (fileDone >= fileTotal) {
					fileTotal = 0;
					setStatus(t('fileDone'));
				}
			}
		} else if (job && recording && job.serial === liveSerial && seg.active) {
			showDraft(unloop(m.text), job.start, job.serial);
		}
		if (!job?.file || fileTotal) idleStatus();
		pump();
	} else if (m.type === 'error') {
		log(`transcription error: ${m.message}`, 'error');
		busy = false;
		jobs.delete(m.id);
		setProgress(null);
		setStatus(t('failed', { e: m.message }));
		pump();
	}
};

function send(job) {
	const id = ++jobId;
	jobs.set(id, job);
	busy = true;
	// Copy: the transcript keeps no audio, the worker gets its own buffer.
	const audio = job.audio.slice();
	worker.postMessage({ type: 'run', id, audio, language: $('language').value, task: $('task').value }, [audio.buffer]);
}

let lastDraft = 0;
let speed = null; // seconds of work per second of audio
function pump() {
	if (!ready || busy) return;
	if (queue.length) {
		send({ ...queue.shift(), final: true });
		idleStatus();
		return;
	}
	// Nothing final waiting: show what is being said right now.
	const now = performance.now();
	// Drafts only when the machine is fast enough to spare the time.
	if (recording && seg.active && seg.length() > SR * 1.0 && now - lastDraft > 700 && (speed === null || speed < 0.3)) {
		lastDraft = now;
		send({ audio: seg.current(), start: seg.startTime(), serial: liveSerial, final: false });
	}
}
setInterval(pump, 250);

// ---------------------------------------------------------------------------
// Cutting speech into pieces at pauses
// ---------------------------------------------------------------------------

let liveSerial = 0;

class Segmenter {
	constructor(onPiece, maxSeconds) {
		this.onPiece = onPiece;
		this.max = maxSeconds * SR;
		this.reset(0);
	}

	reset(base) {
		this.base = base; // seconds added to every timestamp
		this.pos = 0; // samples seen
		this.pending = new Float32Array(0);
		this.pre = []; // last frames before speech starts
		this.parts = [];
		this.size = 0;
		this.active = false;
		this.voiced = 0;
		this.silent = 0;
		this.noise = 0.003;
		this.begin = 0;
		this.levels = []; // rms of each frame of the current piece
	}

	length() { return this.size; }
	startTime() { return this.base + this.begin / SR; }
	current() {
		const out = new Float32Array(this.size);
		let o = 0;
		for (const p of this.parts) { out.set(p, o); o += p.length; }
		return out;
	}

	push(samples) {
		let data = samples;
		if (this.pending.length) {
			data = new Float32Array(this.pending.length + samples.length);
			data.set(this.pending);
			data.set(samples, this.pending.length);
		}
		let i = 0;
		for (; i + FRAME <= data.length; i += FRAME) this.frame(data.subarray(i, i + FRAME));
		this.pending = data.slice(i);
	}

	frame(f) {
		let sum = 0;
		for (let k = 0; k < f.length; k++) sum += f[k] * f[k];
		const rms = Math.sqrt(sum / f.length);
		const thr = Math.max(0.008, this.noise * 3.2);
		const loud = rms > thr;
		const copy = f.slice();
		this.pos += f.length;
		if (!this.active) {
			// The background level follows the room while nobody speaks.
			this.noise = Math.max(0.0015, this.noise * 0.97 + rms * 0.03);
			this.pre.push(copy);
			if (this.pre.length > 12) this.pre.shift(); // ~360 ms kept before speech
			this.voiced = loud ? this.voiced + 1 : 0;
			if (this.voiced >= 3) {
				this.active = true;
				this.silent = 0;
				this.parts = this.pre;
				this.levels = this.pre.map(() => thr);
				this.pre = [];
				this.size = this.parts.reduce((n, p) => n + p.length, 0);
				this.begin = this.pos - this.size;
				liveSerial++;
			}
			return;
		}
		this.parts.push(copy);
		this.levels.push(rms);
		this.size += copy.length;
		this.silent = loud ? 0 : this.silent + 1;
		if (this.silent * FRAME >= SR * 0.7) {
			this.cut(this.parts.length - Math.max(0, this.silent - 7)); // keep ~200 ms of the pause
		} else if (this.size >= this.max) {
			// Too long without a pause: cut at the quietest moment of the last 3 s.
			const from = Math.max(1, this.levels.length - Math.round((3 * SR) / FRAME));
			let best = this.levels.length - 1;
			for (let k = from; k < this.levels.length; k++) if (this.levels[k] < this.levels[best]) best = k;
			this.cut(best + 1, true);
		}
	}

	// End the piece after `n` frames; the rest starts the next piece when
	// `carry` (speech still going on), or is dropped (silence).
	cut(n, carry = false) {
		const keep = this.parts.slice(0, n);
		const rest = this.parts.slice(n);
		const restLevels = this.levels.slice(n);
		const size = keep.reduce((s, p) => s + p.length, 0);
		const audio = new Float32Array(size);
		let o = 0;
		for (const p of keep) { audio.set(p, o); o += p.length; }
		const start = this.base + this.begin / SR;
		if (size >= SR * 0.4) this.onPiece(audio, start, start + size / SR, liveSerial);
		const restSize = rest.reduce((s, p) => s + p.length, 0);
		if (carry) {
			this.parts = rest;
			this.levels = restLevels;
			this.size = restSize;
			this.begin += size;
			this.silent = 0;
			liveSerial++;
		} else {
			this.active = false;
			this.parts = [];
			this.levels = [];
			this.size = 0;
			this.voiced = 0;
			this.pre = rest.slice(-12);
		}
	}

	flush() {
		this.push(new Float32Array(FRAME - (this.pending.length % FRAME || FRAME)));
		if (this.active) this.cut(this.parts.length);
	}
}

// ---------------------------------------------------------------------------
// Microphone
// ---------------------------------------------------------------------------

let recording = false;
let ctx = null, stream = null, node = null, wake = null;
const seg = new Segmenter((audio, start, end, serial) => {
	log(`piece cut at ${short(start)}: ${(end - start).toFixed(1)} s`);
	queue.push({ audio, start, end, serial });
	pump();
}, 20);

// Streaming linear resampler from the device rate down to 16 kHz.
class Resampler {
	constructor(from) { this.step = from / SR; this.t = 0; this.last = 0; }
	run(input) {
		const out = new Float32Array(Math.ceil((input.length - this.t) / this.step) + 1);
		let n = 0;
		let t = this.t;
		while (t < input.length) {
			const i = Math.floor(t);
			const a = i === 0 ? this.last : input[i - 1];
			const b = input[i];
			const frac = t - i;
			out[n++] = a + (b - a) * frac; // between sample i-1 and i
			t += this.step;
		}
		this.t = t - input.length;
		this.last = input[input.length - 1];
		return out.subarray(0, n);
	}
}

async function startMic() {
	started = true;
	if (pendingMic) return;
	try {
		stream = await navigator.mediaDevices.getUserMedia({
			audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
		});
	} catch (e) {
		log(`microphone refused or missing: ${e.name} ${e.message}`, 'error');
		setStatus(t('noMic'));
		return;
	}
	log(`microphone granted: ${stream.getAudioTracks()[0]?.label || 'unnamed'}`);
	if (!ready) {
		// Listen only once the model can keep up; the loading screen says so.
		pendingMic = true;
		loaderHidden = false;
		loadModel();
		showLoader();
		return;
	}
	beginCapture();
}

async function beginCapture() {
	if (!stream) return;
	ctx = new AudioContext();
	await ctx.audioWorklet.addModule(new URL('./recorder-worklet.js', import.meta.url));
	const src = ctx.createMediaStreamSource(stream);
	node = new AudioWorkletNode(ctx, 'recorder');
	const mute = ctx.createGain();
	mute.gain.value = 0;
	src.connect(node).connect(mute).connect(ctx.destination);
	const rs = new Resampler(ctx.sampleRate);
	const last = segments[segments.length - 1];
	seg.reset(last ? Math.ceil(last.end + 1) : 0);
	let level = 0;
	node.port.onmessage = (e) => {
		const block = e.data;
		let peak = 0;
		for (let i = 0; i < block.length; i++) peak = Math.max(peak, Math.abs(block[i]));
		level = Math.max(peak, level * 0.85);
		document.documentElement.style.setProperty('--level', Math.min(1, level * 2.5).toFixed(3));
		seg.push(rs.run(block));
	};
	recording = true;
	log(`listening at ${ctx.sampleRate} Hz, resampled to 16 kHz`);
	$('mic').setAttribute('aria-pressed', 'true');
	$('mic-label').textContent = t('stop');
	try { wake = await navigator.wakeLock?.request('screen'); } catch { wake = null; }
	idleStatus();
}

function stopMic() {
	log('microphone stopped');
	recording = false;
	seg.flush();
	node?.port.close();
	stream?.getTracks().forEach((tr) => tr.stop());
	ctx?.close();
	ctx = stream = node = null;
	wake?.release?.();
	wake = null;
	document.documentElement.style.setProperty('--level', 0);
	$('mic').setAttribute('aria-pressed', 'false');
	$('mic-label').textContent = t('start');
	if (!queue.length && !busy) dropDraft();
	idleStatus();
	pump();
}

$('mic').onclick = () => (recording ? stopMic() : startMic());

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

let fileTotal = 0, fileDone = 0;

async function readFile(file) {
	started = true;
	setStatus(t('reading'));
	loadModel();
	let samples;
	try {
		const ac = new AudioContext();
		const decoded = await ac.decodeAudioData(await file.arrayBuffer());
		ac.close();
		const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * SR), SR);
		const src = off.createBufferSource();
		src.buffer = decoded;
		src.connect(off.destination);
		src.start();
		samples = (await off.startRendering()).getChannelData(0);
	} catch (e) {
		log(`could not decode ${file.name}: ${e.message || e}`, 'error');
		setStatus(t('fileBad'));
		return;
	}
	log(`file ${file.name}: ${mb(file.size)} MB, ${(samples.length / SR).toFixed(1)} s of audio`);
	const last = segments[segments.length - 1];
	const pieces = [];
	const cutter = new Segmenter((audio, start, end) => pieces.push({ audio, start, end, file: true }), 28);
	cutter.reset(last ? Math.ceil(last.end + 1) : 0);
	cutter.push(samples);
	cutter.flush();
	fileTotal += pieces.length;
	log(`file cut into ${pieces.length} pieces`);
	queue.push(...pieces);
	if (!ready) loaderNote();
	idleStatus();
	pump();
}

$('file').onchange = () => { if ($('file').files[0]) readFile($('file').files[0]); $('file').value = ''; };
const drop = $('drop');
for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); });
for (const ev of ['dragleave', 'drop']) drop.addEventListener(ev, () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); });

// ---------------------------------------------------------------------------
// Start-up
// ---------------------------------------------------------------------------

render();

// Load the model at once when this browser already has it; otherwise wait
// for the first click, so nobody downloads hundreds of MB by surprise.
(async () => {
	try {
		const cache = await caches.open('transformers-cache');
		const keys = await cache.keys();
		const name = `whisper-${$('model').value === 'turbo' ? 'large-v3-turbo' : $('model').value}/`;
		if (keys.some((k) => k.url.includes(name))) loadModel();
		else setStatus('');
	} catch { /* no Cache API */ }
})();

// Offline use, and the cross-origin isolation that lets the CPU path use
// several threads (see sw.js).
if ('serviceWorker' in navigator) {
	navigator.serviceWorker.register('sw.js').then(() => {
		log('service worker registered');
		// First visit: one reload makes the page cross-origin isolated (faster
		// CPU path). Never while the visitor is already doing something: it
		// would cut the downloads; the next visit is isolated anyway.
		if (!crossOriginIsolated && navigator.serviceWorker.controller === null && !sessionStorage.getItem('pt.reloaded')) {
			navigator.serviceWorker.ready.then(() => {
				if (started) {
					log('isolation reload skipped: work already started (the next visit will be isolated)', 'warn');
					return;
				}
				sessionStorage.setItem('pt.reloaded', '1');
				location.reload();
			});
		}
	});
}

// Test hook: ?autotest starts the microphone by itself (headless checks).
if (new URLSearchParams(location.search).has('autotest')) {
	window.__pt = { segments: () => segments, status: () => $('status').textContent };
	addEventListener('load', () => setTimeout(startMic, 500));
}

// ---------------------------------------------------------------------------
// Log panel buttons and the start-up facts worth knowing
// ---------------------------------------------------------------------------

$('log-open').onclick = openLog;
$('ld-log').onclick = openLog;
$('log-close').onclick = () => { $('logpanel').hidden = true; };
$('log-clear').onclick = () => { logLines.length = 0; $('log').replaceChildren(); };
$('log-copy').onclick = async () => {
	try { await navigator.clipboard.writeText(logText()); log('log copied to the clipboard'); } catch (e) { log(`copy failed: ${e.message}`, 'warn'); }
};
log(`Private Transcriber ${VERSION}, ${navigator.language}, ${navigator.hardwareConcurrency || '?'} threads, memory ${navigator.deviceMemory ?? '?'} GB`);
log(`WebGPU ${'gpu' in navigator ? 'present' : 'absent'}, cross-origin isolated ${crossOriginIsolated}, service worker ${navigator.serviceWorker?.controller ? 'active' : 'not yet'}`);
log(`settings: model ${$('model').value}, GPU ${$('gpu').checked}, language ${$('language').value}, output ${$('task').value}`);
