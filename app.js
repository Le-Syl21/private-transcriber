// Private Transcriber: live microphone transcription with Whisper, entirely
// in the browser. The page captures and segments the audio; worker.js runs
// the model.

const SR = 16000; // Whisper's sample rate
const FRAME = 480; // 30 ms analysis frames
const $ = (id) => document.getElementById(id);
const VERSION = '0.5.1';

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
		ldRetry: '{f}: {r}, trying again ({n}/4)…', ldFailed: 'The model could not be loaded: {e}',
		ldAgainIn: 'Trying again in a few seconds…', ldAgain: 'Try again', ldHide: 'Continue in the background',
		ldNote: 'Only the model is downloaded; your audio is never sent anywhere.',
		ldMic: 'The microphone starts as soon as the model is ready.', ldWaiting: '{n} piece(s) waiting, written once the model is ready.',
		ldFrom: 'from the cache', ldCancel: 'Cancel', log: 'Log', logTitle: 'Log (stays on this device)', close: 'Close',
		wTitle: 'Welcome', wReady: 'All set!', wStart: 'Start', wIntro: 'Speech to text, entirely on your device. Checking your machine and getting the model ready.',
		sBrowser: 'Browser', sGpu: 'Graphics card', sCpu: 'Processor and memory', sModel: 'Model for this machine',
		sDownload: 'Download (first time only)', sPrepare: 'Preparing the model', sWarmup: 'First trial run',
		wBrowserOk: 'compatible', wBrowserBad: 'missing: {x}. Try a recent Chrome, Edge, Firefox or Safari.',
		wNoJit: 'WebAssembly is switched off because the browser\u2019s JavaScript optimizer (V8) is disabled, often by a company policy. Allow this site in chrome://settings/content/v8 (or edge://settings/content/v8) if you may; chrome://policy shows whether DefaultJavaScriptJitSetting blocks it. Otherwise try another browser, such as Firefox.',
		wGpuYes: 'available', wGpuNo: 'none usable: the processor will do the work', wGpuTesting: 'testing…',
		wGpuNoAdapter: 'WebGPU offers no adapter: the processor will do the work', wGpuNoWebgpu: 'this browser has no WebGPU: the processor will do the work',
		wGpuSoftware: 'emulated in software, not really available: the processor will do the work',
		wGpuMasked: '{x} or similar (the browser hides the exact model)',
		wGpuNoBench: 'speed could not be measured', wGpuBench: 'working · memory ≈ {bw} GB/s · compute ≈ {tf} TFLOPS · half precision {f16}',
		t_to: 'Translated into {l}', turboNoTranslate: 'Turbo cannot translate: pick small or a smaller model for that.',
		detected: 'Language heard: {l} ({p} %)', mtLoading: 'Translation model ({l}): {p} %', mtFailed: 'Translation into {l} unavailable: {e}',
		wQuick: 'Starting…',
		yes: 'yes', no: 'no', notMirrored: 'This model is not in our copy:',
		about: 'About', issues: 'Report a problem', discord: 'Chat on Discord', source: 'Source code (MIT)',
		aboutLead: 'Speech to text that runs entirely on your device. It exists thanks to the people and projects below: thank you.',
		tWhisper: ', the speech recognition model, by Alec Radford and the OpenAI team (MIT licence)',
		tTjs: ', which runs the model in the browser, by Joshua Lochner (Xenova) and Hugging Face (Apache 2.0)',
		tOrt: ', the engine underneath, by Microsoft and its contributors (MIT)',
		tOpus: ', the translation models, by Jörg Tiedemann and the Helsinki-NLP team, trained with Marian NMT on OPUS data (Apache 2.0, CC BY 4.0)',
		tOnnx: ', for converting Whisper to ONNX, and the Hugging Face Hub for hosting the models',
		tWeb: 'and the Web Audio API: the W3C groups and browser teams who made the graphics card, near-native speed and the microphone reachable from a web page',
		tCdn: 'and', tHost: ', which serve the app and its libraries for free',
		reset: 'Reset everything', resetNote: 'Deletes the downloaded models, the transcript and the settings from this browser.',
		resetConfirm: 'Delete the downloaded models, the transcript and the settings from this browser, then start again?', wCpu: '{c} threads, {m} of memory',
		wModel: 'Whisper {m}, {mb} MB, on the {d}', wConnecting: 'connecting to Hugging Face…',
		wCached: 'already on this device ({mb} MB)', wGot: '{mb} MB received', ldSeeLog: 'The Log shows what happened, step by step.',
		hfCheck: 'Hugging Face asked this browser for a bot check: open huggingface.co in a new tab, then press Try again.',
		wMirror: 'Hugging Face is out of reach: downloading from our copy on GitHub', wFromCopy: 'from our copy on GitHub', wOn: 'on the {d}',
		netBlocked: 'The browser could not reach huggingface.co (ad blocker, firewall, company network or offline?).',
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
		ldRetry: '{f} : {r}, nouvel essai ({n}/4)…', ldFailed: 'Le modèle n\u2019a pas pu être chargé : {e}',
		ldAgainIn: 'Nouvel essai dans quelques secondes…', ldAgain: 'Réessayer', ldHide: 'Continuer en arrière-plan',
		ldNote: 'Seul le modèle est téléchargé ; ton audio n\u2019est jamais envoyé nulle part.',
		ldMic: 'Le micro démarre dès que le modèle est prêt.', ldWaiting: '{n} morceau(x) en attente, écrits dès que le modèle est prêt.',
		ldFrom: 'depuis le cache', ldCancel: 'Annuler', log: 'Journal', logTitle: 'Journal (reste sur cet appareil)', close: 'Fermer',
		wTitle: 'Bienvenue', wReady: 'Tout est prêt !', wStart: 'Commencer', wIntro: 'De la voix au texte, entièrement sur ton appareil. Je vérifie ta machine et je prépare le modèle.',
		sBrowser: 'Navigateur', sGpu: 'Carte graphique', sCpu: 'Processeur et mémoire', sModel: 'Modèle adapté à ta machine',
		sDownload: 'Téléchargement (la première fois seulement)', sPrepare: 'Préparation du modèle', sWarmup: 'Premier essai',
		wBrowserOk: 'compatible', wBrowserBad: 'il manque : {x}. Essaie un Chrome, Edge, Firefox ou Safari récent.',
		wNoJit: 'WebAssembly est coupé parce que l\u2019optimiseur JavaScript (V8) du navigateur est désactivé, souvent par une stratégie d\u2019entreprise. Autorise ce site dans chrome://settings/content/v8 (ou edge://settings/content/v8) si tu en as le droit ; chrome://policy indique si DefaultJavaScriptJitSetting le bloque. Sinon, essaie un autre navigateur, par exemple Firefox.',
		wGpuYes: 'disponible', wGpuNo: 'aucune utilisable : le processeur fera le travail', wGpuTesting: 'test en cours…',
		wGpuNoAdapter: 'WebGPU ne propose aucune carte : le processeur fera le travail', wGpuNoWebgpu: 'ce navigateur n\u2019a pas WebGPU : le processeur fera le travail',
		wGpuSoftware: 'émulée par logiciel, pas vraiment disponible : le processeur fera le travail',
		wGpuMasked: '{x} ou équivalente (le navigateur masque le modèle exact)',
		wGpuNoBench: 'vitesse impossible à mesurer', wGpuBench: 'fonctionne · mémoire ≈ {bw} Go/s · calcul ≈ {tf} TFLOPS · demi-précision {f16}',
		t_to: 'Traduit en {l}', turboNoTranslate: 'Turbo ne sait pas traduire : choisis small ou plus petit pour ça.',
		detected: 'Langue entendue : {l} ({p} %)', mtLoading: 'Modèle de traduction ({l}) : {p} %', mtFailed: 'Traduction en {l} indisponible : {e}',
		wQuick: 'Démarrage…',
		yes: 'oui', no: 'non', notMirrored: 'Ce modèle n\u2019est pas dans notre copie :',
		about: 'À propos', issues: 'Signaler un problème', discord: 'Discuter sur Discord', source: 'Code source (MIT)',
		aboutLead: 'De la voix au texte, entièrement sur ton appareil. Elle existe grâce aux personnes et aux projets ci-dessous : merci à eux.',
		tWhisper: ', le modèle de reconnaissance vocale, par Alec Radford et l\u2019équipe d\u2019OpenAI (licence MIT)',
		tTjs: ', qui fait tourner le modèle dans le navigateur, par Joshua Lochner (Xenova) et Hugging Face (Apache 2.0)',
		tOrt: ', le moteur en dessous, par Microsoft et ses contributeurs (MIT)',
		tOpus: ', les modèles de traduction, par Jörg Tiedemann et l\u2019équipe Helsinki-NLP, entraînés avec Marian NMT sur les données OPUS (Apache 2.0, CC BY 4.0)',
		tOnnx: ', pour la conversion de Whisper en ONNX, et le Hub de Hugging Face qui héberge les modèles',
		tWeb: 'et la Web Audio API : les groupes du W3C et les équipes des navigateurs qui ont rendu la carte graphique, la vitesse quasi native et le micro accessibles depuis une page web',
		tCdn: 'et', tHost: ', qui servent gratuitement l\u2019appli et ses bibliothèques',
		reset: 'Tout réinitialiser', resetNote: 'Supprime de ce navigateur les modèles téléchargés, la transcription et les réglages.',
		resetConfirm: 'Supprimer de ce navigateur les modèles téléchargés, la transcription et les réglages, puis repartir de zéro ?', wCpu: '{c} threads, {m} de mémoire',
		wModel: 'Whisper {m}, {mb} Mo, sur {d}', wConnecting: 'connexion à Hugging Face…',
		wCached: 'déjà sur cet appareil ({mb} Mo)', wGot: '{mb} Mo reçus', ldSeeLog: 'Le Journal montre ce qui s\u2019est passé, étape par étape.',
		hfCheck: 'Hugging Face demande une vérification anti-robot à ce navigateur : ouvre huggingface.co dans un nouvel onglet, puis clique sur Réessayer.',
		wMirror: 'Hugging Face est injoignable : téléchargement depuis notre copie sur GitHub', wFromCopy: 'depuis notre copie GitHub', wOn: 'sur {d}',
		netBlocked: 'Le navigateur n\u2019a pas pu joindre huggingface.co (bloqueur de pub, pare-feu, réseau d\u2019entreprise ou hors ligne ?).',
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
// Spoken language: detected by default (see detect() in the worker).
const known = [...$('language').options].map((o) => o.value);
$('language').value = store.get('language', 'auto');
if (!known.includes($('language').value)) $('language').value = 'auto';

// Output: as spoken, or translated. Whisper gives English itself; other
// languages go through English with an opus-mt model (~110 MB each, fetched
// the first time it is chosen).
const TARGETS = ['', 'en', 'fr', 'de', 'es', 'it', 'nl', 'ru', 'uk', 'ar', 'zh'];
const langName = (c) => {
	try { return new Intl.DisplayNames([LANG], { type: 'language' }).of(c); } catch { return c; }
};
for (const c of TARGETS) {
	const o = document.createElement('option');
	o.value = c;
	o.textContent = c ? t('t_to', { l: langName(c) }) + (c === 'en' ? '' : ' (+110 MB)') : t('t_same');
	$('task').append(o);
}
{
	const old = store.get('task', '');
	$('task').value = old === 'translate' ? 'en' : TARGETS.includes(old) ? old : '';
}
// Turbo was not trained to translate: only "as spoken" with it.
function syncTask() {
	const turbo = $('model').value === 'turbo';
	for (const o of $('task').options) o.disabled = turbo && o.value !== '';
	if (turbo && $('task').value !== '') {
		log('turbo cannot translate: output set back to the spoken language', 'warn');
		$('task').value = '';
		store.set('task', '');
	}
	$('task-note').hidden = !turbo;
	$('task-note').textContent = t('turboNoTranslate');
}
syncTask();
const qp = new URLSearchParams(location.search);
if (qp.get('model')) $('model').value = qp.get('model'); // test hooks
if (qp.get('language')) $('language').value = qp.get('language');
for (const id of ['gpu', 'model', 'language', 'task']) {
	$(id).addEventListener('change', () => {
		store.set(id, id === 'gpu' ? $(id).checked : $(id).value);
		log(`setting ${id} → ${id === 'gpu' ? $(id).checked : $(id).value}`);
		if (id === 'model') syncTask();
		if (id === 'gpu' || id === 'model') loadModel();
		if (id === 'task') prepareTranslation();
		if (id === 'language') resetDetection();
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
	if (seg.via) {
		// The English it was translated from.
		const via = document.createElement('small');
		via.className = 'via';
		via.textContent = seg.via;
		p.append(via);
	}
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

function addSegment(text, start, end, via = '') {
	const raw = text;
	text = unloop(text);
	if (text !== raw.trim()) log('repeated words removed from a piece', 'warn');
	if (phantom(text)) {
		if (text) log(`dropped a phantom sentence: "${text.slice(0, 60)}"`, 'warn');
		return;
	}
	segments.push(via ? { start, end, text, via } : { start, end, text });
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
		if (!ready && !quick) showLoader();
		return;
	}
	wanted = key;
	ready = false;
	loadStart = performance.now();
	log(`loading model ${$('model').value} (${$('gpu').checked ? 'GPU wanted' : 'CPU'})`);
	resetLoadSteps();
	if (!quick) showLoader();
	worker.postMessage({
		type: 'load',
		model: $('model').value,
		gpu: $('gpu').checked,
		local: qp.has('localmodels'),
		// Our copy of the models, next to this app on the same site.
		mirrors: ['', '-small', '-turbo', '-translate', '-translate-2'].map((x) => new URL(`../private-transcriber-models${x}/`, location.href).href),
		useMirror: store.get('mirror', '') === '1',
	});
}

// --- Welcome screen ---------------------------------------------------------
// Checks the machine, picks a model that suits it and fetches it, ticking a
// list as it goes. Shown on every visit until the model is ready (fast once
// the model is in the browser's cache).

let swReady = null; // settles once the service worker has decided
let gpu = null; // results of the graphics card test

// The card's marketing name, as WebGL reports it (WebGPU keeps it vague).
// Firefox hides the real name behind a class of cards ("NVIDIA GeForce GTX
// 980, or similar" for a recent GeForce): say so rather than pass it off as
// the card.
function glRenderer() {
	try {
		const gl = document.createElement('canvas').getContext('webgl');
		const ext = gl.getExtension('WEBGL_debug_renderer_info');
		let r = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
		const angle = r.match(/^ANGLE \((.*)\)$/);
		if (angle) {
			const parts = angle[1].split(', ');
			r = parts.length > 1 ? parts[1] : parts[0];
		}
		r = r.replace(/\s*\(0x[0-9a-f]+\)/gi, '').replace(/\s+(Direct3D|OpenGL|Vulkan|Metal).*$/i, '').replace(/\/PCIe\/SSE2$/, '');
		const masked = /, or similar$/.test(r);
		r = r.replace(/, or similar$/, '').trim();
		if (/swiftshader|llvmpipe|software/i.test(r)) return '';
		return masked && r ? t('wGpuMasked', { x: r }) : r;
	} catch {
		return '';
	}
}
function adapterName(adapter) {
	const i = adapter?.info || {};
	return [i.vendor, i.architecture, i.description].filter(Boolean).join(' ');
}

// Half a second of measuring: memory bandwidth (buffer copies) and raw
// compute (a loop of fused multiply-adds). Rough, but tells a gaming card
// from a laptop chip.
async function gpuBench(adapter) {
	const device = await adapter.requestDevice();
	try {
		const done = () => device.queue.onSubmittedWorkDone();
		const size = Math.min(64 << 20, adapter.limits.maxBufferSize);
		const usage = GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
		const a = device.createBuffer({ size, usage });
		const b = device.createBuffer({ size, usage });
		const copies = async (n) => {
			const enc = device.createCommandEncoder();
			for (let i = 0; i < n; i++) enc.copyBufferToBuffer(i % 2 ? b : a, 0, i % 2 ? a : b, 0, size);
			device.queue.submit([enc.finish()]);
			await done();
		};
		await copies(2);
		let t0 = performance.now();
		await copies(24);
		const bandwidth = (24 * size * 2) / ((performance.now() - t0) / 1000) / 1e9;

		const WG = 256, GROUPS = 1024, ITERS = 1024;
		const module = device.createShaderModule({ code: `
@group(0) @binding(0) var<storage, read_write> o: array<vec4f>;
@compute @workgroup_size(${WG}) fn main(@builtin(global_invocation_id) id: vec3u) {
	var x = vec4f(f32(id.x) * 1e-6, 1.0, 2.0, 3.0);
	let y = vec4f(0.9999, 0.9998, 0.9997, 0.9996);
	let z = vec4f(1e-4);
	for (var i = 0u; i < ${ITERS}u; i++) { x = fma(x, y, z); x = fma(x, y, z); x = fma(x, y, z); x = fma(x, y, z); }
	o[id.x] = x;
}` });
		const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'main' } });
		const out = device.createBuffer({ size: WG * GROUPS * 16, usage: GPUBufferUsage.STORAGE });
		const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: out } }] });
		const dispatch = async (n) => {
			const enc = device.createCommandEncoder();
			const pass = enc.beginComputePass();
			pass.setPipeline(pipeline);
			pass.setBindGroup(0, group);
			for (let i = 0; i < n; i++) pass.dispatchWorkgroups(GROUPS);
			pass.end();
			device.queue.submit([enc.finish()]);
			await done();
		};
		await dispatch(1);
		t0 = performance.now();
		await dispatch(6);
		const flops = 6 * WG * GROUPS * ITERS * 4 * 4 * 2; // 4 fma × 4 lanes × 2 flops
		const tflops = flops / ((performance.now() - t0) / 1000) / 1e12;
		return { bandwidth, tflops, f16: adapter.features.has('shader-f16'), maxBuffer: adapter.limits.maxBufferSize };
	} finally {
		device.destroy();
	}
}
let device = 'wasm';
let allIn = false; // every model file has arrived
let fromMirror = false; // files come from our copy on GitHub
let failHint = '';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const mb = (b) => (b / 1e6).toFixed(b < 1e7 ? 1 : 0);

function step(name, state, detail) {
	const li = document.querySelector(`#steps [data-step="${name}"]`);
	if (!li) return;
	li.className = state;
	if (detail !== undefined) li.querySelector('small').textContent = detail;
}
function showLoader() {
	$('welcome').hidden = false;
}
function hideLoader() {
	$('welcome').hidden = true;
}
function loaderNote() {
	$('ld-note').textContent = pendingMic ? t('ldMic') : t('ldNote');
}

// Download size of each model, by device (MB).
const SIZES = { tiny: [40, 40], base: [80, 80], small: [250, 590], turbo: [760, 760] };
function modelDetail() {
	const m = $('model').value;
	const gpu = $('gpu').checked;
	return t('wModel', { m, mb: SIZES[m][gpu ? 1 : 0], d: gpu ? t('gpuName') : t('cpuName') });
}

// What a finished welcome found, so later visits of the same version go
// straight to the app while the model loads from the browser's cache.
let quick = false;
function setupKey() { return `${VERSION}:${$('model').value}:${$('gpu').checked}`; }
function saveSetup() {
	const steps = {};
	for (const li of document.querySelectorAll('#steps li')) steps[li.dataset.step] = li.querySelector('small').textContent;
	store.set('setup', JSON.stringify({ key: setupKey(), steps }));
}
function knownSetup() {
	try {
		const s = JSON.parse(store.get('setup', 'null'));
		return s && s.key === setupKey() && typeof WebAssembly === 'object' && !qp.has('welcome') ? s : null;
	} catch {
		return null;
	}
}

async function welcome() {
	const setup = knownSetup();
	if (setup) {
		// Same version, same model, done before: skip the checks.
		quick = true;
		log('setup already done for this version and model: straight to the app');
		for (const name of ['browser', 'gpu', 'cpu', 'model']) step(name, 'done', setup.steps[name] || '');
		setStatus(t('wQuick'));
		if (swReady) await Promise.race([swReady, pause(4000)]);
		loadModel();
		return;
	}
	$('ld-title').textContent = t('wTitle');
	loaderNote();
	showLoader();
	// 1. The browser
	step('browser', 'active');
	await pause(350);
	const missing = [];
	if (typeof WebAssembly !== 'object') missing.push('WebAssembly');
	if (typeof AudioWorkletNode === 'undefined') missing.push('AudioWorklet');
	if (!('caches' in self)) missing.push('Cache');
	const brand = navigator.userAgentData?.brands?.find((b) => !/not.a.brand|chromium/i.test(b.brand));
	const name = brand ? `${brand.brand} ${brand.version}` : (navigator.userAgent.match(/(Firefox|Edg|Chrome|Safari)\/[\d]+/)?.[0] || '').replace('/', ' ').replace('Edg', 'Edge');
	if (missing.length) {
		// A recent Chromium without WebAssembly runs without JIT: the V8
		// optimizer is switched off, by the user or a company policy.
		const jitless = missing[0] === 'WebAssembly' && !!navigator.userAgentData;
		step('browser', 'fail', jitless ? t('wNoJit') : t('wBrowserBad', { x: missing.join(', ') }));
		log(`browser lacks ${missing.join(', ')}${jitless ? ' (Chromium running without JIT: V8 optimizer disabled, see chrome://policy DefaultJavaScriptJitSetting and chrome://settings/content/v8)' : ''}`, 'error');
		return;
	}
	step('browser', 'done', name || t('wBrowserOk'));
	// 2. The graphics card: its name, whether it really works, how fast
	step('gpu', 'active', t('wGpuTesting'));
	let adapter = null;
	try { adapter = navigator.gpu ? await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }) : null; } catch { adapter = null; }
	const gpuName = glRenderer() || adapterName(adapter);
	gpu = null;
	if (!adapter) {
		step('gpu', 'done', [gpuName, navigator.gpu ? t('wGpuNoAdapter') : t('wGpuNoWebgpu')].filter(Boolean).join(' · '));
	} else if (adapter.isFallbackAdapter || adapter.info?.isFallbackAdapter) {
		step('gpu', 'done', [gpuName, t('wGpuSoftware')].filter(Boolean).join(' · '));
		log('GPU adapter is a software fallback', 'warn');
		adapter = null;
	} else {
		try {
			gpu = await gpuBench(adapter);
			gpu.name = gpuName;
			log(`GPU ${gpuName || '?'}: memory ${gpu.bandwidth.toFixed(0)} GB/s, compute ${gpu.tflops.toFixed(2)} TFLOPS, f16 ${gpu.f16}, max buffer ${mb(gpu.maxBuffer)} MB`);
			step('gpu', 'done', `${gpuName || t('wGpuYes')}\n${t('wGpuBench', { bw: gpu.bandwidth.toFixed(0), tf: gpu.tflops.toFixed(1), f16: gpu.f16 ? t('yes') : t('no') })}`);
		} catch (err) {
			// The measurement failed, not necessarily the card: the model load
			// will tell (and falls back to the processor if it must).
			log(`GPU test failed: ${err.message}`, 'warn');
			step('gpu', 'done', [gpuName || t('wGpuYes'), t('wGpuNoBench')].join(' · '));
		}
	}
	if (!adapter && $('gpu').checked) {
		$('gpu').checked = false;
		store.set('gpu', false);
		log('graphics card not usable: running on the processor');
	}
	// 3. Processor and memory
	step('cpu', 'active');
	await pause(250);
	const cores = navigator.hardwareConcurrency || 0;
	const mem = navigator.deviceMemory;
	step('cpu', 'done', t('wCpu', { c: cores || '?', m: mem ? `${mem} GB` : '?' }));
	// 4. The model: the visitor's choice, else what the machine can carry
	step('model', 'active');
	await pause(250);
	if (store.get('model', null) === null && !qp.get('model')) {
		const mobile = navigator.userAgentData?.mobile || /Android|iPhone|iPad/i.test(navigator.userAgent);
		// A strong card gets the best model, a decent one small; otherwise
		// what the processor can carry in real time.
		let pick = cores >= 8 && !mobile ? 'base' : 'tiny';
		if (gpu && $('gpu').checked) {
			if (gpu.tflops >= 6 && gpu.bandwidth >= 300 && !mobile) pick = 'turbo';
			else if (gpu.tflops >= 1) pick = 'small';
			else pick = 'base';
		}
		$('model').value = pick;
		log(`model picked for this machine: ${$('model').value}`);
	}
	step('model', 'done', modelDetail());
	// 5-7. Download, preparation, trial run: driven by the worker. A first
	// visit may reload once for isolation; let that happen before fetching.
	if (swReady) await Promise.race([swReady, pause(4000)]);
	loadModel();
}

function resetLoadSteps() {
	allIn = false;
	step('model', 'done', modelDetail());
	step('download', 'active', t('wConnecting'));
	step('prepare', '', '');
	step('warmup', '', '');
	$('ld-fill').style.width = '0%';
	$('ld-bytes').textContent = '';
	$('ld-bar').hidden = false;
	$('ld-retry').hidden = true;
	$('ld-start').hidden = true;
	$('ld-title').textContent = t('wTitle');
	failHint = '';
}

$('ld-retry').onclick = () => {
	loadTries = 0;
	loadModel();
};
$('ld-start').onclick = hideLoader;

worker.onmessage = (e) => {
	const m = e.data;
	if (m.type === 'log') {
		log(`worker: ${m.message}`, m.level || 'info');
		if (m.hint) failHint = m.hint;
	} else if (m.type === 'stage') {
		device = m.device;
		log(`stage ${m.stage} on ${m.device} (${((performance.now() - loadStart) / 1000).toFixed(1)} s)`);
		if (m.stage === 'warmup') {
			if (!allIn) step('download', 'done', '');
			step('prepare', 'done', t('wOn', { d: m.device === 'webgpu' ? t('gpuName') : t('cpuName') }));
			step('warmup', 'active', '');
			$('ld-bar').hidden = true;
			setStatus(t('warming'));
			setProgress(null);
		}
	} else if (m.type === 'progress') {
		setProgress(m.progress);
		setStatus(t('downloading', { p: Math.floor(m.progress), mb: Math.round(m.total / 1e6) }));
		if (quick && !allIn && m.progress < 90 && performance.now() - loadStart > 2500) {
			// Not in the cache after all: show what is happening.
			quick = false;
			log('model not in the cache: showing the welcome screen', 'warn');
			showLoader();
		}
		if (!allIn) {
			$('ld-fill').style.width = `${m.progress}%`;
			$('ld-bytes').textContent = `${Math.floor(m.progress)} % · ${mb(m.loaded)} / ${mb(m.total)} MB`;
		}
		if (m.progress >= 99.9 && !allIn) {
			allIn = true;
			const secs = (performance.now() - loadStart) / 1000;
			log(`all files in: ${mb(m.total)} MB after ${secs.toFixed(1)} s`);
			step('download', 'done', (secs < 2 ? t('wCached', { mb: mb(m.total) }) : t('wGot', { mb: mb(m.total) })) + (fromMirror ? ` · ${t('wFromCopy')}` : ''));
			$('ld-bar').hidden = true;
			$('ld-bytes').textContent = '';
			step('prepare', 'active', t('wOn', { d: device === 'webgpu' ? t('gpuName') : t('cpuName') }));
		}
	} else if (m.type === 'file') {
		if (!m.done && !filesSeen.has(m.file)) {
			filesSeen.add(m.file);
			log(`downloading ${m.file} (${mb(m.total)} MB)`);
		}
		if (m.done) log(`file ready: ${m.file}`);
		else if (!allIn) step('download', 'active', `${m.file.split('/').pop()} · ${mb(m.loaded)} / ${mb(m.total)} MB`);
	} else if (m.type === 'mirror') {
		fromMirror = true;
		log(`switched to the copy on GitHub: ${m.reason}`, 'warn');
		store.set('mirror', '1');
		step('download', 'active', t('wMirror'));
	} else if (m.type === 'retry') {
		log(`retry ${m.attempt}/4 for ${m.url} (${m.reason})`, 'warn');
		step('download', 'active', t('ldRetry', { f: m.file, n: m.attempt, r: m.reason }));
	} else if (m.type === 'loadfail') {
		log(`model load failed: ${m.message}`, 'error');
		if (m.hint) failHint = m.hint;
		quick = false;
		if (m.hint === 'notMirrored') {
			// Hugging Face is blocked and our copy stops at small.
			log('Hugging Face blocked and this model has no copy: switching to small', 'warn');
			wanted = '';
			$('model').value = 'small';
			step('model', 'done', modelDetail());
			loadModel();
			return;
		}
		wanted = '';
		ready = false;
		setProgress(null);
		showLoader();
		const where = !allIn ? 'download' : document.querySelector('#steps .active')?.dataset.step || 'download';
		step(where, 'fail', (failHint ? t(failHint) + ' ' : '') + t('ldFailed', { e: m.message }));
		$('ld-bar').hidden = true;
		setStatus(t('ldFailed', { e: m.message }));
		if (++loadTries < 3) {
			$('ld-note').textContent = t('ldAgainIn');
			setTimeout(loadModel, 3000 * loadTries);
		} else {
			$('ld-retry').hidden = false;
			$('ld-note').textContent = t('ldSeeLog');
		}
	} else if (m.type === 'ready') {
		log(`model ready: ${m.model} on ${m.device} in ${((performance.now() - loadStart) / 1000).toFixed(1)} s`);
		if (m.device !== 'webgpu' && $('gpu').checked) {
			// The card failed (loading or the trial run): next time, start on
			// the processor directly; the settings can turn it back on.
			$('gpu').checked = false;
			store.set('gpu', false);
			log('graphics card failed: the processor is used from now on (settings to try it again)', 'warn');
		}
		filesSeen.clear();
		ready = true;
		loadTries = 0;
		if (!allIn) step('download', 'done', '');
		step('prepare', 'done');
		step('warmup', 'done', '');
		$('ld-title').textContent = t('wReady');
		$('ld-start').hidden = false;
		$('ld-start').focus();
		setProgress(null);
		readyText = t('ready', { m: m.model, d: m.device === 'webgpu' ? t('gpuName') : t('cpuName') });
		// Let the ticked list be seen, then step aside.
		if (quick) hideLoader();
		else setTimeout(hideLoader, pendingMic ? 300 : 1400);
		quick = false;
		saveSetup();
		prepareTranslation();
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
		if (m.detected) noteDetection(m.detected, job);
		if (job?.final) {
			addSegment(m.text, job.start, job.end, m.via);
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
	} else if (m.type === 'mtprogress') {
		setProgress(m.progress);
		setStatus(t('mtLoading', { l: langName(m.target), p: Math.floor(m.progress) }));
	} else if (m.type === 'mtready') {
		log(`translation into ${m.target} ready`);
		setProgress(null);
		idleStatus();
	} else if (m.type === 'mterror') {
		log(`translation model failed: ${m.message}`, 'error');
		setProgress(null);
		setStatus(t('mtFailed', { l: langName(m.target), e: m.message }));
	} else if (m.type === 'error') {
		log(`transcription error: ${m.message}`, 'error');
		busy = false;
		jobs.delete(m.id);
		setProgress(null);
		setStatus(t('failed', { e: m.message }));
		pump();
	}
};

// --- Spoken language detection -------------------------------------------
// With "detect automatically", the probabilities of each piece add up until
// one language clearly leads; it then holds until the microphone stops or a
// new file comes. Unsure pieces lean towards the leader so far, then towards
// the browser's language.
let heard = null; // { sums: {code: p}, n, lang, share, locked }
const browserLang = (navigator.language || 'en').slice(0, 2).toLowerCase();
function resetDetection() {
	heard = null;
	$('langchip').hidden = true;
}
function spokenLanguage() {
	const chosen = $('language').value;
	if (chosen !== 'auto') return chosen;
	return heard?.locked ? heard.lang : 'auto';
}
function preferred() {
	return [...new Set([heard?.lang, browserLang].filter(Boolean))];
}
function noteDetection(top5, job) {
	const secs = job ? job.audio.length / SR : 0;
	log(`language heard on ${secs.toFixed(1)} s: ${top5.map(([c, p]) => `${c} ${(p * 100).toFixed(0)} %`).join(', ')}`);
	if (heard?.locked || secs < 1.5) return;
	heard ??= { sums: {}, n: 0 };
	for (const [c, p] of top5) heard.sums[c] = (heard.sums[c] || 0) + p * secs;
	heard.n++;
	const total = Object.values(heard.sums).reduce((x, y) => x + y, 0);
	const [lang, sum] = Object.entries(heard.sums).sort((x, y) => y[1] - x[1])[0];
	heard.lang = lang;
	heard.share = sum / total;
	if ((heard.n >= 1 && top5[0][1] >= 0.8 && top5[0][0] === lang && secs >= 2) || (heard.n >= 3 && heard.share >= 0.5)) {
		heard.locked = true;
		log(`language settled: ${lang}`);
	}
	$('langchip').hidden = false;
	$('langchip').textContent = t('detected', { l: langName(lang), p: Math.round(heard.share * 100) });
}

// --- Translation model ------------------------------------------------------
function prepareTranslation() {
	const target = $('task').value;
	if (!target || target === 'en') return;
	log(`preparing translation into ${target}`);
	setStatus(t('mtLoading', { l: langName(target), p: 0 }));
	worker.postMessage({ type: 'loadmt', target });
}

function send(job) {
	const id = ++jobId;
	jobs.set(id, job);
	busy = true;
	// Copy: the transcript keeps no audio, the worker gets its own buffer.
	const audio = job.audio.slice();
	job.language = spokenLanguage();
	worker.postMessage({ type: 'run', id, audio, language: job.language, target: $('task').value, draft: !job.final, prefer: preferred() }, [audio.buffer]);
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
	resetDetection();
	if (!ready) {
		// Listen only once the model can keep up; the loading screen says so.
		pendingMic = true;
		loaderNote();
		quick = false;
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
	resetDetection();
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

welcome();

// Offline use, and the cross-origin isolation that lets the CPU path use
// several threads (see sw.js).
if ('serviceWorker' in navigator) {
	navigator.serviceWorker.register('sw.js').then(() => {
		log('service worker registered');
		// First visit: one reload makes the page cross-origin isolated (faster
		// CPU path). Never while the visitor is already doing something: it
		// would cut the downloads; the next visit is isolated anyway.
		if (!crossOriginIsolated && navigator.serviceWorker.controller === null && !sessionStorage.getItem('pt.reloaded')) {
			swReady = navigator.serviceWorker.ready.then(() => {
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

// ---------------------------------------------------------------------------
// About, and starting over
// ---------------------------------------------------------------------------

$('about-version').textContent = VERSION;
$('about-open').onclick = () => $('about').showModal();

$('reset').onclick = async () => {
	if (!confirm(t('resetConfirm'))) return;
	log('reset: deleting models, transcript and settings', 'warn');
	if (recording) stopMic();
	worker.terminate();
	try { for (const k of Object.keys(localStorage)) if (k.startsWith('pt.')) localStorage.removeItem(k); } catch { /* blocked */ }
	try { sessionStorage.clear(); } catch { /* blocked */ }
	try { for (const name of await caches.keys()) await caches.delete(name); } catch { /* no Cache API */ }
	try { for (const r of (await navigator.serviceWorker?.getRegistrations()) || []) await r.unregister(); } catch { /* none */ }
	location.reload();
};
