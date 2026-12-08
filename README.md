# Private Transcriber

<img src=".github/flags/gb.svg" height="14" alt="GB"> [English](#english) | <img src=".github/flags/fr.svg" height="14" alt="FR"> [Français](#francais)

**[Open the app / Ouvrir l'appli](https://le-syl21.github.io/private-transcriber/)** ·
[Report a problem / Signaler un problème](https://github.com/Le-Syl21/private-transcriber/issues) ·
[Discord](https://discord.gg/zq9UsGbm5G)

<a id="english"></a>

## <img src=".github/flags/gb.svg" height="14" alt="GB"> English

Speech to text that runs entirely in your browser. Press the button, speak,
and the words appear as you go. Your voice never leaves your device: there
is no server, no account, nothing to install.

- **Live microphone**: the speech is cut at your pauses and each sentence is
  written as soon as you stop; on a fast machine a grey draft follows you
  while you are still talking.
- **Files too**: drop an audio or video file to transcribe it.
- **Fix and export**: click any word to correct it, then copy the text or
  save it as TXT, SRT or VTT subtitles.
- **Language detection**: the spoken language is recognised by Whisper
  itself, or can be set by hand.
- **Translation**: into English by Whisper, and into French, German, Spanish,
  Italian, Dutch, Russian, Ukrainian, Arabic or Chinese through English with
  an OPUS-MT model (about 110 MB, fetched when first chosen), still on the
  device. The turbo model cannot translate.
- **Welcome screen**: it checks the browser, graphics card, processor and
  memory, picks the model that suits the machine and downloads it, ticking
  each step as it goes. Later visits of the same version go straight to the
  app while the model loads from the cache.
- **Offline**: the first time, the speech model (Whisper) is downloaded from
  Hugging Face and kept by your browser. After that the app works without a
  connection, and it can be installed like an app.
- **Reset**: one button in the settings deletes the downloaded models, the
  transcript and the settings from the browser.
- **Log**: the Log link at the bottom (also on the loading screen) shows
  what the app did step by step; copy it into a bug report. It stays on
  your device.
- **Graphics card**: with WebGPU (recent Chrome, Edge and others) the
  transcription runs on the GPU; otherwise on the processor.

| Model | Download | Notes |
|---|---|---|
| Tiny | ~40 MB | fastest, rough |
| Base | ~80 MB | fast, the default without a GPU |
| Small | 250 MB (CPU) to 590 MB (GPU) | accurate, the default with a GPU |
| Turbo | ~760 MB | best, needs a good graphics card |

What goes over the network, once: the app itself, the model files
(huggingface.co), and Transformers.js with its ONNX Runtime engine
(cdn.jsdelivr.net). Where Hugging Face is blocked (company networks), the
models come from our copies on GitHub Pages instead
([tiny and base](https://github.com/Le-Syl21/private-transcriber-models),
[small](https://github.com/Le-Syl21/private-transcriber-models-small),
[turbo](https://github.com/Le-Syl21/private-transcriber-models-turbo),
translation [1](https://github.com/Le-Syl21/private-transcriber-models-translate)
and [2](https://github.com/Le-Syl21/private-transcriber-models-translate-2)). The audio
and the transcript stay on your device; the transcript is kept in your
browser's storage until you press Clear.

### Run it yourself

Any static web server works, for example `python3 -m http.server` in this
folder, then open http://localhost:8000. The microphone needs `localhost`
or HTTPS.

### How it works

`app.js` captures the microphone (an AudioWorklet), resamples it to 16 kHz
and cuts it at pauses with a small energy-based detector; `worker.js` runs
Whisper through [Transformers.js](https://github.com/huggingface/transformers.js)
(Apache 2.0, pinned version from jsDelivr, cached for offline use). `sw.js` caches the app for offline use
and adds the cross-origin isolation headers that let the CPU path use
several threads on static hosts such as GitHub Pages.

<a id="francais"></a>

## <img src=".github/flags/fr.svg" height="14" alt="FR"> Français

De la voix au texte, entièrement dans ton navigateur. Appuie sur le bouton,
parle, et les mots s'affichent au fur et à mesure. Ta voix ne quitte jamais
ton appareil : pas de serveur, pas de compte, rien à installer.

- **Micro en direct** : la parole est découpée à tes pauses et chaque phrase
  s'écrit dès que tu t'arrêtes ; sur une machine rapide, un brouillon gris te
  suit pendant que tu parles encore.
- **Fichiers aussi** : dépose un fichier audio ou vidéo pour le transcrire.
- **Corriger et exporter** : clique sur un mot pour le corriger, puis copie
  le texte ou enregistre-le en TXT, ou en sous-titres SRT ou VTT.
- **Détection de la langue** : Whisper reconnaît la langue parlée, ou on la
  choisit à la main.
- **Traduction** : en anglais par Whisper, et en français, allemand, espagnol,
  italien, néerlandais, russe, ukrainien, arabe ou chinois en passant par
  l'anglais avec un modèle OPUS-MT (environ 110 Mo, téléchargé au premier
  choix), toujours sur l'appareil. Le modèle turbo ne sait pas traduire.
- **Écran d'accueil** : il vérifie le navigateur, la carte graphique, le
  processeur et la mémoire, choisit le modèle adapté à la machine et le
  télécharge, en cochant chaque étape au fur et à mesure. Les visites
  suivantes de la même version vont directement dans l'appli pendant que le
  modèle se charge depuis le cache.
- **Hors ligne** : la première fois, le modèle de reconnaissance (Whisper)
  est téléchargé depuis Hugging Face et gardé par ton navigateur. Ensuite
  l'appli marche sans connexion, et peut s'installer comme une application.
- **Réinitialiser** : un bouton dans les réglages supprime du navigateur les
  modèles téléchargés, la transcription et les réglages.
- **Journal** : le lien Journal en bas de page (et sur l'écran de
  chargement) montre ce que fait l'appli étape par étape ; copie-le dans un
  rapport de bug. Il reste sur ton appareil.
- **Carte graphique** : avec WebGPU (Chrome, Edge récents et d'autres) la
  transcription tourne sur la carte graphique, sinon sur le processeur.

| Modèle | Téléchargement | Remarques |
|---|---|---|
| Tiny | ~40 Mo | le plus rapide, approximatif |
| Base | ~80 Mo | rapide, par défaut sans carte graphique |
| Small | 250 Mo (processeur) à 590 Mo (carte graphique) | précis, par défaut avec carte graphique |
| Turbo | ~760 Mo | le meilleur, carte graphique puissante |

Ce qui passe par le réseau, une seule fois : l'appli elle-même, les fichiers
du modèle (huggingface.co), et Transformers.js avec son moteur ONNX Runtime
(cdn.jsdelivr.net). Là où Hugging Face est bloqué (réseaux d'entreprise),
les modèles viennent de nos copies sur GitHub Pages
([tiny et base](https://github.com/Le-Syl21/private-transcriber-models),
[small](https://github.com/Le-Syl21/private-transcriber-models-small),
[turbo](https://github.com/Le-Syl21/private-transcriber-models-turbo),
traduction [1](https://github.com/Le-Syl21/private-transcriber-models-translate)
et [2](https://github.com/Le-Syl21/private-transcriber-models-translate-2)).
L'audio et la transcription restent sur ton appareil ; la transcription est
gardée dans le stockage du navigateur jusqu'à ce que tu cliques sur Effacer.

### L'héberger soi-même

N'importe quel serveur web statique convient, par exemple
`python3 -m http.server` dans ce dossier, puis http://localhost:8000. Le
micro demande `localhost` ou HTTPS.

## Thanks / Merci

Private Transcriber stands on the work of others; thank you to all of them.
Private Transcriber repose sur le travail d'autres personnes ; merci à elles.

- [Whisper](https://github.com/openai/whisper): Alec Radford and the OpenAI team (MIT)
- [Transformers.js](https://github.com/huggingface/transformers.js): Joshua Lochner (Xenova) and Hugging Face (Apache 2.0)
- [OPUS-MT](https://huggingface.co/Helsinki-NLP): Jörg Tiedemann and the Helsinki-NLP team, trained with Marian NMT on OPUS data (Apache 2.0, CC BY 4.0)
- [ONNX Runtime Web](https://onnxruntime.ai/): Microsoft and contributors (MIT)
- [onnx-community](https://huggingface.co/onnx-community) for the ONNX conversions, and the Hugging Face Hub for hosting them
- [WebGPU](https://www.w3.org/TR/webgpu/), [WebAssembly](https://webassembly.org/) and the Web Audio API: the W3C groups and browser teams
- [jsDelivr](https://www.jsdelivr.com/) and [GitHub Pages](https://pages.github.com/) for free hosting

Questions, ideas, bugs: [GitHub issues](https://github.com/Le-Syl21/private-transcriber/issues) or
the [#private-transcriber channel on Discord](https://discord.gg/zq9UsGbm5G).

## License / Licence

MIT. Transformers.js is Apache 2.0; Whisper models are MIT
(OpenAI), converted to ONNX by the Hugging Face community.
