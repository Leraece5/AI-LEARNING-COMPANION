# AI Learning Companion — Cahier des charges officiel

> **Référence absolue du projet.** Ce document décrit l'état réel, l'architecture,
> les décisions validées, les cas limites et la trajectoire de mise en production.
> Il est mis à jour à chaque phase terminée.
>
> **Dernière mise à jour :** 09/12/2026
>
> **Autorité documentaire** — en cas de conflit :
> 1. `../CAHIERS DES CHARGES` tranche le **fonctionnel et le technique** ;
> 2. le handoff de design (`AI-Learning-Companion-Interface`) tranche le **visuel** ;
> 3. `../AGENTS.md` fixe les **règles de développement** ;
> 4. ce README est la **référence opérationnelle** : il doit toujours refléter l'état réel.
>
> **Langue de travail :** français. Les décisions techniques sont expliquées simplement.

## Sommaire

1. [État d'avancement](#1-état-davancement)
2. [Architecture et choix techniques](#2-architecture-et-choix-techniques)
3. [Décisions d'architecture et UX](#3-décisions-darchitecture-et-ux-nouvelles-règles)
4. [Gestion des cas limites](#4-gestion-des-cas-limites-edge-cases--priorité-production)
5. [Cycle de vie des données](#5-cycle-de-vie-des-données-data-lifecycle)
6. [Architecture backend](#6-architecture-backend-p05a-implémenté-extensions-prévues)
7. [Architecture RAG (anticipation documentée)](#7-architecture-rag-assistant-ia--anticipation-documentée)
8. [État « Traitement en cours »](#8-état-traitement-en-cours)
9. [Design System](#9-design-system)
10. [Limites connues](#10-limites-connues)
11. [Journal des mises à jour](#11-journal-des-mises-à-jour)
12. [Plan P0.5 — Transcription réelle](#12-plan-p05--transcription-réelle-validé)

---

## 1. État d'avancement

| Phase | Périmètre | État |
| --- | --- | --- |
| P0.1 — Capture audio | `tabCapture` → document offscreen → `getUserMedia` → `AudioContext` ; start/stop fiable ; état persisté (`chrome.storage.session`) ; reprise sur erreur « active stream » ; réinitialisation sur fermeture d'onglet / fin de piste | **Terminée** (validée en Chrome) |
| P0.2 — Segmentation `MediaRecorder` | Découpage ~15 s, `audio/webm;codecs=opus`, log par segment, flush final à l'arrêt | **Terminée** (validée en Chrome le 08/12/2026) |
| P0.3 — Persistance IndexedDB | Écriture immédiate de chaque segment, index `bySession` / `bySessionIndex` | **Terminée** (validée en Chrome le 08/12/2026) |
| P0.4 — Sessions locales / UX | Entité session (id, onglet, début/fin, statut, segments), reprise après fermeture de Chrome, badge, raccourci `Alt+Shift+S`, side panel réel | **Terminée** (validée en Chrome le 08/12/2026) |
| P0.5.0 — Socle fournisseurs | Registre de capacités, adaptateurs, mocks (aucun appel réseau) | **Terminé** (scaffold, build OK) |
| P0.5.1 — Clés optionnelles / LLM-first / export | `isRequired`, services traduction/assistant, page transcription `app.html` (design), export Copier/PDF/DOCX (`jspdf`, `docx`) | **Terminé et validé en Chrome** (page, recherche, copie, PDF, Word, TXT) |
| P0.5a — Transcription batch | Backend Node/TS + Groq (gratuit), SQLite, concaténation WebM, bouton « Transcrire » | **Validée** (test Groq réel du 09/12/2026, export PDF) |
| P0.5a.1 — Traduction à la demande / exports / audio | CTA « Traduire en français », choix Original/Bilingue sans timings, suppression audio auto + option de conservation | **Branchée** (tests backend/export/build OK ; validation Chrome réelle à faire) |
| P0.5b — Transcription progressive | Segments autonomes ou streaming (§4.3) | À faire |
| P0.6 — Traduction EN → FR | LLM prioritaire (optionnel), DeepL secondaire ; deux versions | **Branchée à la demande** (Groq LLM ; validation réelle à faire) |
| P1 — Bibliothèque / recherche | Sessions, recherche | Non commencé |
| P2 — IA pédagogique | Résumés, assistant, quiz, flashcards | Non commencé |
| P3 — Commercialisation | Compte, synchronisation, app Windows, abonnements | Non commencé |

**Phase actuelle :** P0.4 et P0.5.1 sont **validés en Chrome le 08/12/2026**. P0.5a est
**validée par un test Groq réel le 09/12/2026** : le backend local Express + SQLite reçoit
l'audio, Groq Whisper renvoie la transcription, puis elle est enregistrée côté backend et
dans IndexedDB. P0.5a.1 est **branchée** : traduction française uniquement au clic,
exports Original/Bilingue sans timings, suppression automatique de l'audio après
transcription et sauvegarde (option « Conserver l'audio »). Les tests backend avec faux
serveur Groq, export et build passent. **Prochaine étape : valider dans Chrome la
traduction à la demande sur une session réelle**, puis P0.5b (progressivité §4.3).
Décisions validées : Groq (gratuit), batch puis progressif, budget gratuit, clés cloud
côté backend (modèle hybride), transcription obligatoire, traduction/assistant optionnels,
SQLite pour le backend local.

### Critères de sortie P0.2/P0.3 — validés le 08/12/2026

- [x] Sur une capture d'environ 45 s : au moins 3 segments produits, contigus, sans perte
  ni doublon.
- [x] Un log par segment : index, taille, durée, type MIME.
- [x] Le nombre d'entrées IndexedDB est égal au nombre de segments produits.
- [x] Les données restent présentes après fermeture du popup, du side panel et après
  réouverture de Chrome.
- [x] L'arrêt vide le dernier segment avant de fermer le flux (flush final confirmé).
- [ ] Aucun segment vide n'est généré pendant une pause vidéo — **non implémenté**
  (détection de silence à ajouter, voir §4 et §10).

Preuves : deux sessions distinctes coexistent dans IndexedDB (`sessionId` différents,
`index` repartant à 0, clé primaire continue), dernière entrée partielle à chaque arrêt
(flush), erreur console « client » absente du build de production (bruit du mode dev).

---

## 2. Architecture et choix techniques

### 2.1 Pipeline audio

```text
Onglet Chrome (son de la formation)
        │
        │  chrome.tabCapture.getMediaStreamId({ targetTabId })
        │  (service worker, à la suite d'une action utilisateur)
        ▼
chrome.offscreen.createDocument({ reasons: [USER_MEDIA, AUDIO_PLAYBACK] })
        │
        ▼
Document offscreen (invisible)
        │  navigator.mediaDevices.getUserMedia({
        │    audio: { mandatory: { chromeMediaSource: 'tab',
        │                          chromeMediaSourceId: streamId } }
        │  })
        ▼
MediaStream (une piste audio)
        │
        ├──► AudioContext({ latencyHint: 'playback' })
        │        └── createMediaStreamSource(stream).connect(destination)
        │            (le son de l'onglet reste audible : pas de mute)
        │
        └──► MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' })
                 └── start(15 000)  → ondataavailable toutes les ~15 s
                          │
                          ▼
                     Blob segment ──► IndexedDB (écriture immédiate)
```

Détails et contraintes :

- `getMediaStreamId` est obtenu dans le service worker au plus près du geste utilisateur,
  puis transmis au document offscreen.
- Le réacheminement via `AudioContext` est **obligatoire** : sans lui, `tabCapture`
  coupe le son de l'onglet pour l'utilisateur.
- `latencyHint: 'playback'` évite les craquements d'une lecture continue sur du matériel
  modeste.
- Le flux est demandé **sans traitement voix** (`googEchoCancellation`, `googAutoGainControl`,
  `googNoiseSuppression`, `googHighpassFilter` à `false`, dans le bloc `mandatory`) : ces
  filtres, pensés pour un micro, étouffaient le son d'onglet (perte de hautes fréquences).
  Ne pas mélanger `mandatory` avec des contraintes standard (`echoCancellation`, etc.) :
  Chrome rejette la contrainte (« Malformed constraint »). Validé en Chrome le 08/12/2026.
- `MediaRecorder` est démarré avec un `timeslice` de 15 000 ms ; le dernier bloc est vidé
  par `stop()`. Le type MIME est détecté (`audio/webm;codecs=opus`, repli `audio/webm`).
- Chaque segment porte : `sessionId`, `index`, `capturedAt`, `durationMs`, `mimeType`,
  `size`, `blob`.
- Le `sessionId` est généré au démarrage de la capture et partagé par tous les segments.

### 2.2 Stockage local — rôle critique d'IndexedDB

IndexedDB est la **couche de résilience**. Chaque segment est écrit **dès sa génération**,
avant toute opération suivante, pour qu'aucune donnée ne soit perdue si :

- le popup ou le side panel est fermé ;
- le service worker est suspendu par Chrome ;
- le navigateur plante ou est fermé brutalement ;
- la transcription échoue ou est interrompue.

Pourquoi pas `chrome.storage.local` ? Il est inadapté aux gros objets binaires, n'est pas
conçu pour des `Blob` audio et n'offre pas d'index ni de transactions. Le son ne doit
**jamais** être conservé uniquement en mémoire.

Schéma actuel (base `ai-learning-companion`, version 3) :

```text
audio-segments
  keyPath : id (autoIncrement)
  index   : bySession      → sessionId
  index   : bySessionIndex → [sessionId, index] (unique)
  champs  : sessionId, index, capturedAt, durationMs, mimeType, size, blob

sessions
  keyPath : id
  index   : byStatus    → status
  index   : byStartedAt → startedAt
  champs  : id, tabId, title, url, startedAt, endedAt, status, segmentCount

transcripts
  keyPath : sessionId
  index   : byCreatedAt → createdAt
  champs  : sessionId, title, sourceUrl, createdAt, originalLanguage,
            targetLanguage, segments (original + traduction)
```

Stores prévus (phases suivantes) : `translations`, `settings`.

Le cycle de vie complet des données est décrit au §5.

### 2.3 Surfaces de l'extension

| Surface | Rôle |
| --- | --- |
| `src/background.ts` | Service worker : document offscreen, `getMediaStreamId`, orchestration start/stop, état persisté, badge, raccourci clavier, arrêt propre. |
| `src/offscreen.ts` | Capture du flux, restitution audio, `MediaRecorder`, persistance immédiate des segments. |
| `offscreen.html` | Page invisible du document offscreen (dev + build). |
| `src/popup/` | Popup : Démarrer / Arrêter + statut. |
| `src/sidepanel/` | Side panel réel : statut, onglet source, chrono, bouton Arrêter, bouton « Ouvrir la transcription ». |
| `src/content/` | Content script — **désactivé** (le template injectait un bouton flottant ; à réactiver avec l'UI réelle). |
| `src/app/` | Page plein onglet `app.html` : transcription bilingue, recherche, copie, export, bouton « Transcrire cette session ». |
| `src/lib/segment-store.ts` | Accès IndexedDB (segments, ouverture base v3, helpers par session). |
| `src/lib/session-store.ts` | Accès IndexedDB (sessions) : create / finish / interrupted. |
| `backend/` | Backend local Node/TS : Express, Groq Whisper, SQLite ; clé API uniquement dans `backend/.env`. |
| `manifest.config.ts` | Manifest MV3 : permissions, `host_permissions` localhost, service worker, side panel, `commands`, `options_page` dev uniquement. |
| `vite.config.ts` | Vite + CRXJS : entrées `offscreen.html` + `app.html` réservées au build, CORS extension, zip. |

### 2.4 Stack technique

- Frontend : React 19, TypeScript strict, Vite 7, Tailwind CSS v4, shadcn/ui.
- Extension : Manifest V3, CRXJS, `chrome.tabCapture`, `chrome.offscreen`,
  `chrome.storage`, `chrome.commands`, `MediaRecorder`, IndexedDB.
- Backend local (créé en P0.5a) : Node.js 24 + TypeScript, Express 5, API REST, SQLite
  via `node:sqlite` (`DatabaseSync`, sans dépendance native), migration PostgreSQL possible.
- IA : fournisseurs interchangeables via adaptateurs (transcription, traduction,
  assistant, quiz). **Aucune clé API dans l'extension** ; Groq Whisper est appelé par le
  backend avec la clé de `backend/.env`.
- Cible matérielle : Windows 64 bits, 8 Go, i3, sans GPU. Aucun modèle IA lourd local.

### 2.5 Portabilité et cœur métier partagé

Objectif validé : réutiliser la majorité du code pour une **application desktop**, une
**version web mobile** et d'autres cibles, sans réécrire la logique métier.

| Couche | Contenu | Réutilisable |
| --- | --- | --- |
| `core/` | Types du domaine (session, segment, transcription, traduction), cas d'usage (cycle de vie, assemblage audio, orchestration), client API (`fetch`) | Oui, toutes cibles |
| `platform/` | Adaptateurs : capture audio, stockage, messagerie, notifications | Non (une implémentation par cible) |
| UI partagée | Composants React, design system | Oui (web, desktop, mobile web) |
| Surfaces Chrome | `background.ts`, `offscreen.ts`, `popup/`, `sidepanel/`, `content/`, manifest | Non (spécifique Chrome) |

Règles :

- Le cœur métier n'appelle jamais directement `chrome.*`, `indexedDB` ou `fetch` : il passe
  par une interface (port) et un adaptateur.
- Les données ne sont pas mélangées : types, accès au stockage et présentation vivent dans
  des modules distincts.
- Aucun module réutilisable n'importe de code Chrome.

État actuel (08/12/2026) : types et UI déjà largement portables ; IndexedDB est portable
web/mobile web (à adapter pour desktop) ; la capture et l'orchestration restent couplées à
Chrome. La séparation est introduite **progressivement à partir de P0.5**, sans réécriture
destructive de P0.1–P0.4.

### 2.6 Socle fournisseurs, services et transcription réelle (P0.5.0 → P0.5a)

Le registre de capacités et les mocks restent disponibles (aucun appel réseau pour les
tests). La transcription réelle est maintenant branchée sur le backend local et Groq ;
elle n'est **pas simulée** : sans backend ou sans clé, l'interface affiche une erreur
explicite et permet de réessayer.

- `src/core/providers/capabilities.ts` : capacités → fournisseurs disponibles +
  `CAPABILITY_REQUIREMENTS` (`isRequired` : transcription requise ; traduction/assistant
  optionnels).
- `src/core/providers/definitions.ts` : métadonnées (transport `backend`/`direct`, clé requise).
- `src/core/providers/provider-config.ts` : fournisseur actif, URL locale, refus des clés
  cloud (modèle hybride : clés côté backend).
- `src/core/providers/provider-adapter.ts` : `getProvider(capability)` (async).
- `src/core/providers/registry.ts` : fabriques typées + contrôle de cohérence.
- `src/core/providers/mocks/*` : fournisseurs factices (délai 1 s, texte explicite).
- `src/core/ports/provider-config-store.ts` : port de stockage (aucun `chrome.*`).
- `src/platform/chrome/provider-config-store.ts` : `chrome.storage.local` (non-secret + URL +
  indicateur `configured_<provider>`).
- `src/platform/memory/provider-config-store.ts` : mémoire (tests, desktop).
- `src/core/services/translation.ts` : traduction **LLM prioritaire** (prompt
  « Traduis le texte suivant en français en gardant le sens technique exact. »), puis
  traducteur dédié ; sinon message d'invitation.
- `src/core/services/assistant.ts` : assistant LLM ; invitation si non configuré.
- `src/core/services/messages.ts` : messages d'invitation (aucune erreur rouge).
- `src/core/export/transcript-export.ts` : texte, PDF (`jsPDF`), Word (`docx`) et nom de
  fichier ; génération côté client.
- `src/platform/web/clipboard.ts` / `download.ts` : copie et téléchargement navigateur.
- `src/core/domain/transcript.ts` : `BilingualTranscript` / `BilingualSegment` (original +
  traduction alignés).
- `src/core/ports/transcript-store.ts` + `src/platform/chrome/transcript-store.ts` :
  transcriptions dans IndexedDB `transcripts` (base v3, stores existants préservés).
- `src/core/ports/transcription-gateway.ts` : port `TranscriptionGateway` (aucun `fetch`
  dans le cœur métier).
- `src/core/services/transcription.ts` : cas d'usage `transcribeSession` — appelle la
  passerelle, mappe le résultat en `BilingualTranscript` (traduction `null`) et sauvegarde.
- `src/platform/web/backend-transcription-gateway.ts` : adaptateur `fetch` vers le backend
  local, validation de la réponse, timeouts et messages d'erreur.
- `src/core/ports/translation-gateway.ts` + `src/platform/web/backend-translation-gateway.ts`
  : port et adaptateur `POST /api/translate` (aucun `fetch` dans le cœur métier).
- `src/core/services/translate-session.ts` : cas d'usage `translateSession` — appelle le
  backend, sauvegarde la transcription traduite dans IndexedDB.
- `src/core/domain/language.ts` : normalisation des langues (`en`/`english` → `Anglais`,
  code `EN`, etc.).
- `src/core/config/backend.ts` : URL par défaut `http://127.0.0.1:3001`.
- `src/lib/segment-store.ts` : `getSegmentsBySession` / `deleteSegmentsBySession` pour
  concaténer ou supprimer l'audio d'une session.
- `src/app/` : page plein onglet `app.html` (React, CSS et polices du design) — original
  seul avec timings, CTA « Traduire en français » dans la colonne droite, affichage
  bilingue au clic, recherche, copie, menu Exporter Original/Bilingue, thème clair/sombre,
  bouton « Transcrire cette session », états en cours/erreur, suppression automatique de
  l'audio avec option de conservation, statut « Audio local : supprimé / N segments
  conservés » et aperçu de démonstration étiqueté.
- `src/lib/session-store.ts` : `getLatestSession()` pour retrouver la dernière session.
- Side panel : bouton « Ouvrir la transcription » (production) vers `app.html`.

Défauts : transcription `groq`, traduction `deepl`, assistant `openai`. Les fournisseurs
cloud passent par le backend (clés serveur) ; seuls les fournisseurs locaux stockent une URL
(`url_ollama`, `url_local_whisper`, `url_libretranslate`). L'extension ne conserve qu'un
indicateur « configuré / manquant », jamais de clé cloud.

### 2.7 Backend local P0.5a (Groq + SQLite)

Le backend vit dans `backend/` et n'est **pas** inclus dans l'extension. Il tourne en local
sur `127.0.0.1:3001` et garde la clé Groq dans `backend/.env` (fichier ignoré par Git).

Commandes :

```bash
cd backend
npm install
npm run typecheck
npm run build
npm run dev          # ou : npm run build && npm start
```

Variables de `backend/.env` : `PORT`, `HOST`, `GROQ_API_KEY`, `GROQ_WHISPER_MODEL`
(`whisper-large-v3-turbo` par défaut), `GROQ_LLM_MODEL`
(`openai/gpt-oss-120b` par défaut ; les anciens IDs Llama retirés par Groq sont
automatiquement remplacés), `GROQ_TIMEOUT_MS`, `DATABASE_PATH`
(`./data/app.db`), `MAX_AUDIO_MB` (24). Le fichier modèle est `backend/.env.example` ;
ne jamais committer `.env`.

Endpoints implémentés :

| Méthode | Endpoint | Entrée | Sortie |
| --- | --- | --- | --- |
| `GET` | `/api/health` | — | `{ ok, database }` |
| `GET` | `/api/providers/status` | — | Statut Groq Whisper et Groq LLM |
| `POST` | `/api/transcribe` | Corps brut `audio/*` + query `sessionId`, `title`, `sourceUrl`, `startedAt`, `endedAt`, `language` | `{ sessionId, text, language, segments }` + persistance SQLite |
| `POST` | `/api/translate` | JSON `{ sessionId, targetLanguage }` | Transcription traduite + mise à jour SQLite |
| `GET` | `/api/transcripts/:sessionId` | — | Transcription et segments persistés, ou 404 |

Fonctionnement P0.5a : l'extension concatène les blobs WebM de la session, vérifie la
limite de 24 Mo, envoie le corps brut au backend, Groq renvoie `text` + `segments` avec
horodatages, puis le backend écrit dans SQLite (`sessions`, `transcripts`,
`transcript_segments`) et l'extension écrit dans IndexedDB (`transcripts`).

Fonctionnement P0.5a.1 : la page affiche l'original seul. Le CTA « Traduire en français »
appelle `POST /api/translate` uniquement au clic ; Groq LLM traduit par lots de 12
segments, le backend met à jour `transcript_segments.translation`, puis l'extension
sauvegarde la version bilingue. Après transcription et sauvegarde réussies, l'audio local
est supprimé automatiquement, sauf si l'option « Conserver l'audio après la
transcription » est cochée ; le bouton de suppression manuelle reste un secours.

Sécurité : clé uniquement côté backend, aucune clé dans l'extension ; CORS local pour le
MVP ; `host_permissions` limitées à `http://127.0.0.1:3001/*` et
`http://localhost:3001/*` ; pas d'authentification tant que le backend reste local. Les
erreurs (backend arrêté, clé absente, quota Groq, audio trop gros) sont affichées dans la
page avec possibilité de réessayer.

Limites P0.5a : traitement **batch** après l'arrêt, pas encore de progression par segment
(P0.5b) ; pas de détection de silence ; téléchargement `.webm` avant suppression non
implémenté.

---

## 3. Décisions d'architecture et UX (nouvelles règles)

### 3.1 Continuité de la capture

La capture **doit continuer** même si l'utilisateur change d'onglet ou navigue ailleurs
dans Chrome. Le flux est attaché à l'onglet source, pas à l'onglet actif.

- Ne jamais arrêter la capture sur un changement d'onglet.
- Ne jamais arrêter la capture à la fermeture du popup ou du side panel.
- L'arrêt n'a lieu que sur action explicite (voir §3.3) ou sur un cas limite (§4).

### 3.2 Indicateur de statut

L'utilisateur doit **toujours** savoir qu'une capture est en cours.

Décision retenue :

- **Badge visuel sur l'icône de l'extension** : pastille verte clignotante pendant la
  capture (`chrome.action.setBadgeText` / `setBadgeBackgroundColor`, clignotement,
  couleur `#20B875`).
- **État clair dans le side panel** : statut, onglet source, chronomètre, bouton Arrêter.
  Le side panel reste ouvert sur le côté.

C'est le meilleur compromis : contrôle permanent sans perturber la navigation. Le badge
est dérivé du même état que le popup et le side panel (source de vérité unique :
`chrome.storage.session`).

### 3.3 Arrêt de la capture

Trois canaux, une seule routine d'arrêt :

1. **Popup de l'extension** — bouton « Arrêter ».
2. **Side panel** — bouton « Arrêter ».
3. **Raccourci clavier global** — `Alt+Shift+S` (via `chrome.commands`), implémenté.

Tous les canaux convergent vers `handleStopCapture` dans le service worker. Aucun second
moteur de capture, aucun état divergent. L'arrêt vide le dernier segment et libère les
ressources.

---

## 4. Gestion des cas limites (edge cases) — priorité production

| Cas | Comportement attendu |
| --- | --- |
| **Changement d'onglet** | La capture continue (validé). Aucun impact sur le flux. |
| **Pause de la vidéo** | Ne pas envoyer de segments vides. Détection de silence par seuil de volume (`AnalyserNode` / RMS) avant l'envoi à l'API de transcription. Les silences ne doivent pas polluer la facturation ni la transcription. |
| **Fermeture de l'onglet source** | Arrêt propre du `MediaRecorder`, finalisation et persistance du segment en cours, puis notification à l'utilisateur : « capture arrêtée car l'onglet a été fermé ». Badge éteint, état réinitialisé. |
| **Révocation des permissions** | Message d'erreur clair dans le side panel et le popup, sans échec silencieux. Indiquer comment réactiver la permission, réinitialiser l'état et éteindre le badge. |
| **Erreur « active stream »** | Déjà gérée : arrêt du flux résiduel, court délai, nouvelle tentative. |
| **Coupure réseau / backend arrêté** | Message explicite dans la page (« Backend injoignable… »), audio local conservé, bouton « Réessayer ». Aucune corruption locale. |
| **Quota Groq / audio trop gros** | Erreur 429 ou 413 affichée clairement ; aucun faux succès ; audio conservé pour réessayer ou réduire la durée. |
| **Quota de stockage atteint** | Erreur explicite, pas de perte silencieuse ; proposer de libérer de l'espace. |
| **Redémarrage de Chrome** | Les sessions et segments déjà écrits restent disponibles (validé en P0.4 ; sessions `interrupted`). |

---

## 5. Cycle de vie des données (Data Lifecycle)

**Conservation par défaut :** les segments audio restent dans IndexedDB **jusqu'à ce que
la transcription et la sauvegarde du texte soient réussies**.

**Après transcription (P0.5a.1) :** les segments audio sont **supprimés automatiquement**
après transcription et sauvegarde réussies. Seul le texte reste conservé (transcription
originale, puis traduction si l'utilisateur la demande). Si la transcription ou la
sauvegarde échoue, l'audio est conservé pour « Réessayer ».

**Option utilisateur :** la case « Conserver l'audio après la transcription » (désactivée
par défaut) permet de garder l'audio pour la réécoute ou une nouvelle transcription. Le
bouton « Supprimer l'audio local » reste disponible comme secours. Le téléchargement
préalable de l'audio `.webm` reste à implémenter.

**Confidentialité :** les données restent **locales** tant que le backend n'est pas
validé et déployé (RGPD). Aucun envoi à un service tiers sans action et information
explicites de l'utilisateur.

États d'une session :

```text
enregistrement → segments sauvegardés → transcription batch → sauvegarde du texte
→ audio supprimé automatiquement (sauf option « Conserver l'audio »)
→ traduction à la demande (CTA) → session archivée
→ suppression manuelle possible à tout moment
```

La suppression doit couvrir les blobs **et** les métadonnées associées.

---

## 6. Architecture backend (P0.5a implémenté, extensions prévues)

Implémenté dans `backend/` (voir §2.7) :

| Méthode | Endpoint | Entrée | Sortie |
| --- | --- | --- | --- |
| `GET` | `/api/health` | — | État du serveur et de SQLite |
| `GET` | `/api/providers/status` | — | `transcription` et `translation` configurées ou non |
| `POST` | `/api/transcribe` | Audio complet de la session (corps brut) + métadonnées query | Texte, langue détectée, segments horodatés ; persistance SQLite |
| `POST` | `/api/translate` | `{ sessionId, targetLanguage }` | Segments traduits, SQLite mis à jour |
| `GET` | `/api/transcripts/:sessionId` | — | Transcription persistée et segments |

Prévu ensuite : `POST /api/chat`, puis la progressivité P0.5b.

Règles :

- Validation stricte des fichiers audio (type, taille, durée) ; limite 24 Mo en P0.5a.
- Traitement ordonné des segments, sans doublon.
- Adaptateurs interchangeables pour chaque fournisseur.
- Clés API **uniquement** côté backend, via variables d'environnement.
- Erreurs de quota et limites de service affichées.
- SQLite (`sessions`, `transcripts`, `transcript_segments`) avec WAL et clés étrangères ;
  migration PostgreSQL possible plus tard.

**Authentification :** pour le MVP, pas d'authentification — l'extension fonctionne en
local. JWT sera introduit **uniquement** quand le backend sera déployé et que les clés
API devront être protégées (limitation de débit incluse).

---

## 7. Architecture RAG (assistant IA) — anticipation documentée

Pipeline cible (P2, non implémenté) :

1. **Chunking** — découpage de la transcription en morceaux d'environ **500 caractères**,
   avec chevauchement et alignement sur les horodatages.
2. **Embeddings** — vectorisation des chunks (ex. OpenAI Embeddings ou modèle local).
3. **Base vectorielle** — stockage des vecteurs (ex. FAISS local ou Pinecone cloud).
4. **Retrieval** — recherche des chunks les plus pertinents pour la question.
5. **Génération** — envoi des chunks pertinents + question au LLM pour une réponse
   **ancrée dans la formation**. Ne jamais inventer d'information absente du cours.

Contraintes : coût maîtrisé, confidentialité, fournisseur interchangeable, citations
avec horodatages.

---

## 8. État « Traitement en cours »

Une fois la capture arrêtée, l'interface doit afficher un état clair de **« Traitement en
cours »** (transcription et traduction) avant l'affichage du résultat final :

- P0.5a : spinner « Transcription en cours… », nom de la session, consigne de garder
  l'onglet ouvert ; erreur explicite et bouton « Réessayer » ; aucun faux succès.
- P0.5a.1 : CTA « Traduire en français » avec état « Traduction en cours… », erreur
  lisible et nouvelle tentative ; aucune traduction automatique.
- P0.5b : progression (% ou segments traités / total) et états par segment (en attente,
  en cours, terminé, échec). Non implémenté pour l'instant.

---

## 9. Design System

L'interface finale suivra les **maquettes validées sur Open Design** : palette violette
**#6040E8**, Tailwind CSS, shadcn/ui. La transition vers cette interface se fera **après
validation des P0**.

- Ne pas remplacer l'identité visuelle par un dashboard générique.
- Préserver la structure, les cartes, la typographie, les espacements et les icônes.
- Fournir des états honnêtes : chargement, vide, erreur, succès.
- Les boutons doivent avoir de vraies actions ; la navigation doit fonctionner.

État actuel : le side panel, la page transcription et la transcription Groq réelle sont
branchés ; le content script reste un template. L'écran est fidèle à la maquette validée.

---

## 10. Limites connues

- **Mode dev CRXJS** : historiquement, `offscreen.html` n'était pas généré en dev
  (`npm run dev`). **Solution retenue :** `options_page: 'offscreen.html'` **en mode
  serve uniquement** (`manifest.config.ts`) + entrée `offscreen.html` réservée au build
  (`vite.config.ts`). Relancer `npm run dev` après toute modification de ces deux fichiers.
- **Blocs WebM partagés** : les segments `timeslice` partagent l'en-tête WebM. P0.5a
  concatène donc la session complète avant l'envoi ; les segments restent contigus et sans
  perte. Une stratégie de segments autonomes ou de streaming est prévue en P0.5b.
- **Content script** : désactivé (aucune injection tant que l'UI réelle n'est pas prête).
- **Backend local** : transcription réelle branchée sur Groq via `backend/` ; limite de
  **24 Mo par session** en batch. Au-delà, message explicite et découpe progressive à faire
  en P0.5b. Le backend doit être démarré (`cd backend; npm run dev`) avant de cliquer sur
  « Transcrire ». Test Groq réel validé le 09/12/2026.
- **Traduction à la demande** : route `/api/translate` branchée sur Groq LLM
  (`GROQ_LLM_MODEL`) ; elle n'est appelée qu'au clic. Test backend avec faux serveur Groq
  OK ; validation réelle dans Chrome encore à faire.
- **Audio local** : supprimé automatiquement après transcription et sauvegarde réussies ;
  l'option « Conserver l'audio après la transcription » (désactivée par défaut) permet de
  le garder. Le bouton de suppression manuelle reste un secours. Le téléchargement `.webm`
  reste à faire.
- **Backend local uniquement** : pas d'authentification, CORS local, `node:sqlite`
  (Node >= 22.5, API expérimentale) ; la migration PostgreSQL et le déploiement sécurisé
  restent à prévoir.
- **Une seule capture active par onglet** (contrainte Chrome) ; `getMediaStreamId` doit
  suivre un geste utilisateur.
- **Couplage Chrome actuel** : la capture (`background.ts`, `offscreen.ts`) et une partie
  de l'orchestration sont spécifiques à Chrome. Ces modules devront être isolés derrière
  des adaptateurs pour la réutilisation desktop / mobile web (§2.5) ; le cœur métier et
  l'UI restent portables.
- **Pas encore de bibliothèque** : les transcriptions sont stockées, mais il n'existe pas
  encore d'écran de liste/recherche globale (P1).
- **Aperçu de démonstration** : la page `app.html` affiche encore les données de la
  maquette avec un badge « Aperçu de démonstration » **uniquement** lorsqu'aucune session
  réelle n'existe (ou via le bouton dédié). Une transcription Groq réelle n'a jamais ce
  badge et n'est jamais présentée comme une démo.
- **Page `app.html` générée au build** : CRXJS ne produit pas cette page en `npm run dev`
  (même contrainte que `offscreen.html`). Valider et ouvrir la page depuis le build de
  production (`npm run build`, puis side panel → « Ouvrir la transcription »).
- **Bundle de la page transcription** : `jspdf` + `docx` ajoutent ~184 kB gzip, chargés
  uniquement sur `app.html` ; le popup et le side panel restent légers.
- **Détection de silence absente** : `MediaRecorder` produit des blocs même pendant une
  pause vidéo (seul `size > 0` est filtré). La détection RMS (`AnalyserNode`) reste à
  implémenter pour ne pas envoyer de silence à la transcription.
- **Bruit du client de dev** : en `npm run dev`, la console du document offscreen affiche
  une erreur provenant du client CRXJS/Vite (`client`). Elle **disparaît** dans
  `npm run build` : valider toujours sur le build de production.

---

## 11. Journal des mises à jour

- **09/12/2026 — Correctif modèle Groq et statut audio vérifiable.** Groq a retiré
  `llama-3.3-70b-versatile` et `llama-3.1-8b-instant` pour les offres Free/Developer
  (16/08/2026). Le modèle par défaut passe à `openai/gpt-oss-120b` ; les anciens IDs
  encore présents dans `backend/.env` sont remplacés automatiquement. Une erreur 404
  affiche désormais un message actionnable sur `GROQ_LLM_MODEL`. La page indique en clair
  « Audio local : supprimé après transcription » ou « N segments conservés », avec mise à
  jour après suppression manuelle. **Validation Chrome de la traduction avec le nouveau
  modèle à refaire.**
- **09/12/2026 — P0.5a.1 traduction à la demande, exports sans timings, audio auto.**
  La page affiche d'abord l'original seul et propose un CTA « Traduire en français » dans
  la colonne droite ; la traduction n'est générée qu'au clic. Backend
  `POST /api/translate` : Groq LLM (`GROQ_LLM_MODEL`, défaut
  `openai/gpt-oss-120b`), lots de 12 segments, réponse JSON, mise à jour de
  `transcript_segments.translation` et `transcripts.target_language`. Menu d'export avec
  choix **Original / Bilingue** ; copie, PDF, Word et TXT ne contiennent **aucun
  horodatage**. Suppression automatique de l'audio après transcription et sauvegarde
  réussies, avec option « Conserver l'audio après la transcription » désactivée par défaut.
  Tests : backend build/typecheck OK ; `/api/translate` avec faux serveur Groq (2 segments,
  SQLite mis à jour, 1 appel LLM) OK ; `toPlainText`/PDF/DOCX sans timings, traduction
  optionnelle, blobs non vides OK ; `npm run build` extension OK. **Validation Chrome
  réelle de la traduction encore à faire.**
- **09/12/2026 — P0.5a backend Groq + SQLite et extension branchés.** Backend local
  `backend/` (Express 5, `node:sqlite`, Groq Whisper `whisper-large-v3-turbo`) :
  `/api/health`, `/api/providers/status`, `/api/transcribe` (corps audio brut, limite
  24 Mo), `/api/transcripts/:sessionId` ; tables `sessions`, `transcripts`,
  `transcript_segments`. Côté extension : port `TranscriptionGateway`, service
  `transcribeSession`, adaptateur `fetch` backend, normalisation des langues, bouton
  « Transcrire cette session », états en cours/erreur avec « Réessayer », suppression
  manuelle de l'audio, `host_permissions` localhost. `npm run typecheck` et
  `npm run build` OK côté backend ; `npm run build` OK côté extension ; `/api/health`,
  `/api/providers/status`, CORS preflight et les erreurs 400/404 testées sans appel Groq.
  Test d'intégration backend avec un **faux serveur Groq local** : `/api/transcribe` →
  SQLite → `GET /api/transcripts/:sessionId`, 2 segments persistés, OK (aucun quota
  consommé). Test du service/adaptateur frontend avec `fetch` simulé : langue `english`
  → `Anglais`, traduction `null`, transcript sauvegardé, OK. **Test réel d'une capture
  courte avec Groq encore à faire** (consomme le quota utilisateur).
- **08/12/2026 — P0.5.1 écran transcription et export branché.** Page plein onglet
  `app.html` (React + CSS/polices du design), écran deux colonnes original/traduction,
  recherche, copie par segment, menu Exporter (Copier / PDF / Word / TXT), thème
  clair/sombre, badge « Aperçu de démonstration » tant que la transcription réelle
  (P0.5a) n'est pas produite. `BilingualTranscript`, store IndexedDB `transcripts`
  (base v3, stores existants préservés), `getLatestSession`, bouton « Ouvrir la
  transcription » dans le side panel. `npm run build` OK ; page, recherche, copie et
  exports PDF/Word/TXT **validés en Chrome**.
- **08/12/2026 — P0.5.1 clés optionnelles, LLM-first et export (logique).** `isRequired` :
  transcription requise, traduction/assistant optionnels (`CAPABILITY_REQUIREMENTS`).
  `ProviderConfigStore.isProviderConfigured` + indicateur `configured_<provider>`.
  Services `translateText` (LLM prioritaire, puis traducteur dédié, sinon invitation) et
  `askAssistant` ; messages d'invitation centralisés. Export côté client :
  `toPlainText`, `toPdfBlob` (`jsPDF`), `toDocxBlob` (`docx`), nom de fichier, helpers
  copier/télécharger. `npm run build` OK ; non testé à l'exécution à ce stade.
  Documentation mise à jour (CAHIERS, AGENTS).
- **08/12/2026 — P0.5.0 socle fournisseurs (mocks).** Registre de capacités, définitions,
  interfaces typées, registre de fabriques, `getProvider(capability)`, configuration via
  port `ProviderConfigStore`, adaptateurs Chrome (`chrome.storage.local`, non-secret + URL)
  et mémoire. Mocks pour transcription/traduction/assistant (délai 1 s, texte explicite,
  aucun appel réseau). Modèle hybride : clés cloud côté backend. `npm run build` OK ; non
  testé à l'exécution.
- **08/12/2026 — Décision d'architecture portable.** Objectif : réutiliser le cœur métier
  et l'UI pour une application desktop et une version web mobile. Séparation cible :
  `core/` (types, cas d'usage, client API) / adaptateurs de plateforme / surfaces Chrome.
  Constat : types et UI déjà portables ; IndexedDB portable web ; capture et orchestration
  encore couplées à Chrome, à isoler à partir de P0.5. Décision documentée dans
  `../CAHIERS DES CHARGES` §7.7 et `../AGENTS.md` §15.10. Aucune réécriture de P0.1–P0.4.
  Plan P0.5 préparé, en attente de validation du fournisseur et du coût.
- **08/12/2026 — Qualité audio de la capture corrigée.** Le son d'onglet était légèrement
  étouffé pendant la capture : `getUserMedia` appliquait par défaut les traitements voix
  (annulation d'écho, réduction de bruit, gain automatique, filtre passe-haut). Désactivés
  via les contraintes `goog*` dans le bloc `mandatory` (`src/offscreen.ts`). Son net confirmé
  en Chrome. Log de diagnostic enrichi (`trackSettings`, `trackConstraints`, canaux et taux
  d'échantillonnage).
- **08/12/2026 — P0.4 sessions locales et UX validés en Chrome.** Entité `sessions`
  (IndexedDB v2, store `sessions` + `audio-segments` préservé), création à la capture et
  finalisation à l'arrêt (`status`, `endedAt`, `segmentCount`), sessions `interrupted` après
  fermeture de Chrome. Badge clignotant (vert `#20B875`), méta d'état dans
  `chrome.storage.session` (`captureStartedAt`, `currentSessionId`, `captureTabTitle`),
  raccourci global `Alt+Shift+S`, side panel réel (statut, onglet, chrono, Arrêter). Testé :
  reload, fermeture/réouverture Chrome, deux sessions, side panel, raccourci, badge.
  Détection de silence et notification de fermeture d'onglet restent hors périmètre.
- **08/12/2026 — P0.2/P0.3 validés en Chrome.** Segmentation `MediaRecorder` (~15 s,
  `audio/webm;codecs=opus`) et persistance IndexedDB (`audio-segments`) validées : segments
  contigus sans doublon, flush final à l'arrêt, données conservées après fermeture du popup,
  changement d'onglet, fermeture de l'onglet source et redémarrage de Chrome. Deux sessions
  distinctes coexistent dans la même base (`sessionId` différents, `index` repartant à 0,
  clé primaire continue). Erreur console du client de dev CRXJS absente du build de
  production. **Documentation uniquement : aucun code modifié.**
- **07/12/2026 — Capture audio stabilisée.** Manifest complété (`tabCapture`, `offscreen`,
  `activeTab`, `storage`), service worker déclaré, `offscreen.html` intégré au build,
  capture `tabCapture` opérationnelle avec restitution du son. État de capture persisté,
  démarrage idempotent (« active stream »), gestion d'erreurs propre.
- **07/12/2026 — Mode dev, segments et persistance.** `offscreen.html` généré en dev via
  `options_page` conditionné à `command === 'serve'` (entrée rollup réservée au build).
  `MediaRecorder` ~15 s (`audio/webm;codecs=opus`) avec log par segment et flush final.
  `src/lib/segment-store.ts` : sauvegarde immédiate dans IndexedDB.
- **07/12/2026 — Consolidation du cahier des charges (ce document).** Ajout des sections
  1–11 : état d'avancement, pipeline audio, rôle d'IndexedDB, continuité de capture,
  badge + side panel, arrêt multi-canal (`Alt+Shift+S`), cas limites, cycle de vie des
  données, endpoints backend, architecture RAG, état « Traitement en cours », design
  system et limites connues. **Documentation uniquement : aucun code modifié.**

---

## 12. Plan P0.5 — Transcription, écran et export (validé)

Décisions validées (08/12/2026) :

- **Fournisseur** : Groq Whisper (quota gratuit). Adaptateurs interchangeables.
- **Progressivité** : **P0.5a** batch (concaténation des segments WebM, transcription après
  arrêt), puis **P0.5b** progressif (segments autonomes ou streaming) pour satisfaire §4.3.
- **Budget** : gratuit uniquement ; aucune API payante sans validation.
- **Clés** : modèle hybride — cloud côté backend ; local (Ollama, whisper.cpp,
  LibreTranslate) via URL locale, sans clé. Transcription obligatoire ; traduction et
  assistant optionnels. LLM prioritaire pour la traduction ; DeepL secondaire.
- **Export** : Copier / PDF / Word (.docx) côté client (`jspdf` + `docx`), branché dans la
  page `app.html` ; **testé et validé en Chrome** (PDF, Word et TXT lisibles).
- **Écran transcription** : page plein onglet `app.html` (deux colonnes
  original/traduction, recherche, copie, export, invitations), validée en Chrome ; bouton
  « Transcrire cette session » pour les transcriptions réelles ; l'aperçu de démonstration
  reste étiqueté et n'est affiché que sans session réelle.
- **Persistance backend** : **SQLite** via `node:sqlite` (`DatabaseSync`), tables
  `sessions`, `transcripts`, `transcript_segments` ; base `backend/data/app.db`. Aligné sur
  le cahier (SQLite d'abord, migration PostgreSQL possible).
- **P0.5a** : validée par un **test Groq réel** le 09/12/2026 (export PDF).
- **P0.5a.1** : traduction à la demande, exports Original/Bilingue sans timings, audio
  auto-supprimé avec option de conservation. Reste la validation Chrome réelle de la
  traduction, puis P0.5b (progressivité).

Critère de sortie P0.5 : Test 3 du cahier — voix anglaise transcrite, texte progressif,
segments ni perdus ni dupliqués ; Test 9 — invitations claires et export lisible.

### Maintenance de ce document

À chaque phase terminée : mettre à jour le tableau §1, les décisions §3–§9 si elles
évoluent, les limites §10, puis ajouter une entrée datée ici.
