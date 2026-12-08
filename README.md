# Private Transcriber

<img src=".github/flags/gb.svg" height="14" alt="GB"> [English](#english) | <img src=".github/flags/fr.svg" height="14" alt="FR"> [Français](#francais)

**[Open the app / Ouvrir l'appli](https://le-syl21.github.io/private-transcriber/)**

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
- **Offline**: the first time, the speech model (Whisper) is downloaded from
  Hugging Face and kept by your browser. After that the app works without a
  connection, and it can be installed like an app.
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
(cdn.jsdelivr.net). The audio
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
- **Hors ligne** : la première fois, le modèle de reconnaissance (Whisper)
  est téléchargé depuis Hugging Face et gardé par ton navigateur. Ensuite
  l'appli marche sans connexion, et peut s'installer comme une application.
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
(cdn.jsdelivr.net).
L'audio et la transcription restent sur ton appareil ; la transcription est
gardée dans le stockage du navigateur jusqu'à ce que tu cliques sur Effacer.

### L'héberger soi-même

N'importe quel serveur web statique convient, par exemple
`python3 -m http.server` dans ce dossier, puis http://localhost:8000. Le
micro demande `localhost` ou HTTPS.

## License / Licence

MIT. Transformers.js is Apache 2.0; Whisper models are MIT
(OpenAI), converted to ONNX by the Hugging Face community.
