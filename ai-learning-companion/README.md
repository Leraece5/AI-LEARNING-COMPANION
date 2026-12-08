# AI Learning Companion — Cahier des charges officiel

> **Référence absolue du projet.** Ce document décrit l'état réel, l'architecture,
> les décisions validées, les cas limites et la trajectoire de mise en production.
> Il est mis à jour à chaque phase terminée.
>
> **Dernière mise à jour :** 08/12/2026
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
6. [Architecture backend (anticipation)](#6-architecture-backend-anticipation)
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
| P0.5a — Transcription batch | Backend Node/TS + Groq (gratuit), concaténation WebM | À faire |
| P0.5b — Transcription progressive | Segments autonomes ou streaming (§4.3) | À faire |
| P0.6 — Traduction EN → FR | Backend, conservation des deux versions | À faire |
| P1 — Bibliothèque / export / recherche | Sessions, export TXT/PDF, recherche | Non commencé |
| P2 — IA pédagogique | Résumés, assistant, quiz, flashcards | Non commencé |
| P3 — Commercialisation | Compte, synchronisation, app Windows, abonnements | Non commencé |

**Phase actuelle :** P0.4 **validé en Chrome le 08/12/2026** et **P0.5.0 (socle
fournisseurs, mocks) en place et compilé**. Prochaine étape : **P0.5a** (pipeline batch,
Groq gratuit), puis **P0.5b** (progressivité §4.3). Décisions validées : Groq (gratuit),
batch puis progressif, budget gratuit, clés cloud côté backend (modèle hybride).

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

Schéma actuel (base `ai-learning-companion`, version 2) :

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
```

Stores prévus (non implémentés, phases suivantes) : `transcripts`, `translations`,
`settings`.

Le cycle de vie complet des données est décrit au §5.

### 2.3 Surfaces de l'extension

| Surface | Rôle |
| --- | --- |
| `src/background.ts` | Service worker : document offscreen, `getMediaStreamId`, orchestration start/stop, état persisté, badge, raccourci clavier, arrêt propre. |
| `src/offscreen.ts` | Capture du flux, restitution audio, `MediaRecorder`, persistance immédiate des segments. |
| `offscreen.html` | Page invisible du document offscreen (dev + build). |
| `src/popup/` | Popup : Démarrer / Arrêter + statut. |
| `src/sidepanel/` | Side panel réel : statut, onglet source, chrono, bouton Arrêter ; futur espace de travail (transcription). |
| `src/content/` | Content script — **désactivé** (le template injectait un bouton flottant ; à réactiver avec l'UI réelle). |
| `src/lib/segment-store.ts` | Accès IndexedDB (segments + ouverture de la base v2). |
| `src/lib/session-store.ts` | Accès IndexedDB (sessions) : create / finish / interrupted. |
| `manifest.config.ts` | Manifest MV3 : permissions, service worker, side panel, content script, `commands` (raccourci), `options_page` dev uniquement. |
| `vite.config.ts` | Vite + CRXJS : entrée `offscreen.html` réservée au build, CORS extension, zip. |

### 2.4 Stack technique

- Frontend : React 19, TypeScript strict, Vite 7, Tailwind CSS v4, shadcn/ui.
- Extension : Manifest V3, CRXJS, `chrome.tabCapture`, `chrome.offscreen`,
  `chrome.storage`, `chrome.commands`, `MediaRecorder`, IndexedDB.
- Backend (à créer) : Node.js + TypeScript, API REST (Express ou équivalent), SQLite
  d'abord, migration PostgreSQL possible.
- IA : fournisseurs interchangeables via adaptateurs (transcription, traduction,
  assistant, quiz). **Aucune clé API dans l'extension.**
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

### 2.6 Socle fournisseurs (P0.5.0)

Registre de capacités et adaptateurs interchangeables, **sans appel réseau** pour l'instant
(mocks uniquement).

- `src/core/providers/capabilities.ts` : capacités → fournisseurs disponibles.
- `src/core/providers/definitions.ts` : métadonnées (transport `backend`/`direct`, clé requise).
- `src/core/providers/provider-config.ts` : fournisseur actif, URL locale, refus des clés
  cloud (modèle hybride : clés côté backend).
- `src/core/providers/provider-adapter.ts` : `getProvider(capability)` (async).
- `src/core/providers/registry.ts` : fabriques typées + contrôle de cohérence.
- `src/core/providers/mocks/*` : fournisseurs factices (délai 1 s, texte explicite).
- `src/core/ports/provider-config-store.ts` : port de stockage (aucun `chrome.*`).
- `src/platform/chrome/provider-config-store.ts` : `chrome.storage.local` (non-secret + URL).
- `src/platform/memory/provider-config-store.ts` : mémoire (tests, desktop).

Défauts : transcription `groq`, traduction `deepl`, assistant `openai`. Les fournisseurs
cloud passent par le backend (clés serveur) ; seuls les fournisseurs locaux stockent une URL
(`url_ollama`, `url_local_whisper`, `url_libretranslate`).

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
| **Coupure réseau (futur backend)** | Aucune corruption locale ; segments non traités identifiables ; reprise possible. |
| **Quota de stockage atteint** | Erreur explicite, pas de perte silencieuse ; proposer de libérer de l'espace. |
| **Redémarrage de Chrome** | Les sessions et segments déjà écrits restent disponibles (validé en P0.4 ; sessions `interrupted`). |

---

## 5. Cycle de vie des données (Data Lifecycle)

**Conservation par défaut :** les segments audio restent dans IndexedDB **jusqu'à ce que
la transcription soit terminée et validée par l'utilisateur**.

**Après transcription :** les segments audio sont **automatiquement supprimés**
d'IndexedDB pour libérer de l'espace. Seul le texte est conservé (transcription originale
+ traduction).

**Option utilisateur :** un réglage dans les paramètres permet de **télécharger l'audio
original** (`.webm`) sur le disque avant sa suppression. Cela respecte la promesse
« pas de perte de données ».

**Confidentialité :** les données restent **locales** tant que le backend n'est pas
validé et déployé (RGPD). Aucun envoi à un service tiers sans action et information
explicites de l'utilisateur.

États d'une session :

```text
enregistrement → segments sauvegardés → traitement (transcription/traduction)
→ transcrit → validé par l'utilisateur → audio supprimé (ou téléchargé)
→ session archivée → suppression manuelle possible à tout moment
```

La suppression doit couvrir les blobs **et** les métadonnées associées.

---

## 6. Architecture backend (anticipation)

Endpoints prévus (à valider avec le futur backend) :

| Méthode | Endpoint | Entrée | Sortie |
| --- | --- | --- | --- |
| `POST` | `/api/transcribe` | Un segment audio (+ langue source optionnelle) | Texte transcrit, langue détectée, horodatages |
| `POST` | `/api/translate` | Un texte ou des segments alignés (+ langue cible) | Traduction FR, alignement conservé |
| `POST` | `/api/chat` | Question + chunks RAG pertinents | Réponse IA ancrée dans la formation |

Règles :

- Validation stricte des fichiers audio (type, taille, durée).
- Traitement ordonné des segments, sans doublon.
- Adaptateurs interchangeables pour chaque fournisseur.
- Clés API **uniquement** côté backend, via variables d'environnement.
- Erreurs de quota et limites de service affichées.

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

- statut global et progression (% ou segments traités / total) ;
- états par segment : en attente, en cours, terminé, échec ;
- erreurs explicites et possibilité de réessayer ;
- aucun faux succès : ne jamais afficher un résultat tant qu'il n'existe pas réellement.

---

## 9. Design System

L'interface finale suivra les **maquettes validées sur Open Design** : palette violette
**#6040E8**, Tailwind CSS, shadcn/ui. La transition vers cette interface se fera **après
validation des P0**.

- Ne pas remplacer l'identité visuelle par un dashboard générique.
- Préserver la structure, les cartes, la typographie, les espacements et les icônes.
- Fournir des états honnêtes : chargement, vide, erreur, succès.
- Les boutons doivent avoir de vraies actions ; la navigation doit fonctionner.

État actuel : le side panel et le content script sont encore des templates.

---

## 10. Limites connues

- **Mode dev CRXJS** : historiquement, `offscreen.html` n'était pas généré en dev
  (`npm run dev`). **Solution retenue :** `options_page: 'offscreen.html'` **en mode
  serve uniquement** (`manifest.config.ts`) + entrée `offscreen.html` réservée au build
  (`vite.config.ts`). Relancer `npm run dev` après toute modification de ces deux fichiers.
- **Blocs WebM partagés** : les segments `timeslice` partagent l'en-tête WebM. Ils sont
  contigus et sans perte, mais un bloc isolé n'est pas toujours décodable seul. La
  transcription devra traiter la session complète (concaténation) ou une stratégie de
  segments autonomes sera choisie et documentée.
- **Content script** : désactivé (aucune injection tant que l'UI réelle n'est pas prête).
- **Backend absent** : aucun appel réseau réel pour l'instant ; transcription et
  traduction non branchées. Plan P0.5 préparé, en attente de validation (fournisseur,
  coût, progressivité).
- **Une seule capture active par onglet** (contrainte Chrome) ; `getMediaStreamId` doit
  suivre un geste utilisateur.
- **Couplage Chrome actuel** : la capture (`background.ts`, `offscreen.ts`) et une partie
  de l'orchestration sont spécifiques à Chrome. Ces modules devront être isolés derrière
  des adaptateurs pour la réutilisation desktop / mobile web (§2.5) ; le cœur métier et
  l'UI restent portables.
- **Pas encore de sessions/bibliothèque/export** : les segments sont stockés bruts.
- **Détection de silence absente** : `MediaRecorder` produit des blocs même pendant une
  pause vidéo (seul `size > 0` est filtré). La détection RMS (`AnalyserNode`) reste à
  implémenter pour ne pas envoyer de silence à la transcription.
- **Bruit du client de dev** : en `npm run dev`, la console du document offscreen affiche
  une erreur provenant du client CRXJS/Vite (`client`). Elle **disparaît** dans
  `npm run build` : valider toujours sur le build de production.

---

## 11. Journal des mises à jour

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

## 12. Plan P0.5 — Transcription réelle (validé)

Décisions validées (08/12/2026) :

- **Fournisseur** : Groq Whisper (quota gratuit). Adaptateurs interchangeables.
- **Progressivité** : **P0.5a** batch (concaténation des segments WebM, transcription après
  arrêt), puis **P0.5b** progressif (segments autonomes ou streaming) pour satisfaire §4.3.
- **Budget** : gratuit uniquement ; aucune API payante sans validation.
- **Clés** : modèle hybride — cloud côté backend ; local (Ollama, whisper.cpp,
  LibreTranslate) via URL locale, sans clé.
- **Persistance backend** : à trancher au démarrage de P0.5a (SQLite prévue par le cahier).

Critère de sortie P0.5 : Test 3 du cahier — voix anglaise transcrite, texte progressif,
segments ni perdus ni dupliqués.

### Maintenance de ce document

À chaque phase terminée : mettre à jour le tableau §1, les décisions §3–§9 si elles
évoluent, les limites §10, puis ajouter une entrée datée ici.
