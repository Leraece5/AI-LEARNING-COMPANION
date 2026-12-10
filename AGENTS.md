# AGENTS.md — Règles de développement « AI Learning Companion »

Ce fichier rédige les règles que nous suivons **à la lettre**. Il est dérivé uniquement du
`CAHIERS DES CHARGES`, du `DESIGN-HANDOFF.md` (archive d'interface) et de l'état réel du projet
`ai-learning-companion/`. Aucune règle inventée : chaque point renvoie à une exigence existante.

---

## 1. Documents de référence (autorité)

1. `CAHIERS DES CHARGES` — source de vérité **fonctionnelle et technique**. À lire avant toute modification (règle 13.1).
2. `AI-Learning-Companion-Interface (1).zip` + son `DESIGN-HANDOFF.md` — **contrat visuel** (design à porter tel quel, pas une réinterprétation).
3. Le code existant dans `ai-learning-companion/` — point de départ réel.
4. En cas de conflit : le cahier des charges tranche le **comportement et la technique** ; le handoff de design tranche le **visuel**.

Ne jamais contredire ces documents sans justification écrite et validée.

---

## 2. Stack technique imposée

### Frontend (existant)
- React 19, TypeScript (mode `strict` déjà activé).
- Vite 7.
- Tailwind CSS v4.
- shadcn/ui (composants dans `src/components/ui/`).
- CRXJS (`@crxjs/vite-plugin`).

### Extension Chrome
- Manifest V3.
- Service worker (`chrome.runtime`, `chrome.tabs`).
- `chrome.tabCapture` API pour la capture audio de l'onglet.
- `MediaRecorder` API pour le découpage en segments.
- Document offscreen (`chrome.offscreen`) pour la capture hors interface.
- `chrome.storage` / IndexedDB pour le stockage local.
- Side panel et content scripts.

### Backend (local P0.5a créé, cf. §7.3 du cahier)
- Node.js + TypeScript (`backend/`, Node >= 22.5).
- Express 5, API REST.
- WebSocket si nécessaire.
- Groq Whisper via le backend, clé `GROQ_API_KEY` uniquement dans `backend/.env`.

### Base de données
- SQLite d'abord (stockage des sessions, formations, segments, traductions, résumés, quiz, paramètres).
- P0.5a : `node:sqlite` (`DatabaseSync`), tables `sessions`, `transcripts`, `transcript_segments`.
- Architecture permettant la migration vers PostgreSQL (SaaS).

### Intelligence artificielle
- Transcription type Whisper, **fournisseur interchangeable**.
- Couche d'abstraction séparée pour : transcription, traduction, résumé, assistant, quiz.
- Aucune clé API dans l'extension : **clés côté backend uniquement**.
- Modèle hybride : clés cloud côté backend ; fournisseurs locaux (Ollama, whisper.cpp,
  LibreTranslate) via URL locale, sans clé.
- P0.5.0 : registre de capacités dans `src/core/providers/` ; aucune dépendance Chrome.
- `isRequired` : `TRANSCRIPTION` `true` (clé obligatoire) ; `TRANSLATION` et
  `AI_ASSISTANT` `false` (fonctions optionnelles).
- LLM prioritaire : si un LLM est configuré, il traduit (EN→FR) et répond à l'assistant ;
  les traducteurs dédiés (DeepL, etc.) sont secondaires.
- P0.5.1 : `src/core/services/` (traduction LLM-first, assistant, messages d'invitation)
  et `src/core/export/` (copier / PDF / Word côté client, `jspdf` + `docx`).
- P0.5a : `src/core/ports/transcription-gateway.ts`, `src/core/services/transcription.ts`,
  `src/platform/web/backend-transcription-gateway.ts` ; le cœur ne fait pas de `fetch`.

### Architecture portable (cible)
- Objectif : réutiliser la logique métier et l'UI sur une application desktop, une version
  web mobile et d'autres cibles.
- `core/` : types du domaine, cas d'usage, client API. Aucune dépendance à Chrome, au DOM
  ou à un stockage particulier.
- `platform/` : adaptateurs par cible (capture, stockage, messagerie, notifications).
- UI partagée : composants React ; les surfaces Chrome restent isolées.
- Aucun module réutilisable n'importe de code `chrome.*`.

### Cible et performance
- Chrome / navigateurs Chromium (après vérification).
- Machine de référence : Windows 64 bits, 8 Go RAM, Intel Core i3, sans GPU dédié.
- **Aucun modèle IA lourd exécuté localement.**

---

## 3. Principes non négociables (cahier §2.3)

- Simplicité d'utilisation.
- Rapidité d'exécution.
- Fiabilité de la transcription.
- Qualité de la traduction.
- Protection des données.
- Maîtrise des coûts.
- Architecture évolutive.
- Compatibilité avec des ordinateurs modestes.
- Portabilité (cœur métier partagé entre plateformes).

---

## 4. Ordre des priorités (cahier §14) — ordre strict

**P0 — Indispensable**
- Extension Chrome.
- Capture audio réelle.
- Transcription réelle (clé obligatoire).
- Traduction (LLM optionnel ; LLM prioritaire, DeepL secondaire).
- Sauvegarde locale.
- Export de la transcription (copier / PDF / Word) — ré-orientation validée.

**P1 — Important**
- Bibliothèque.
- Recherche.
- Gestion des sessions.

**P2 — Intelligence artificielle**
- Résumés.
- Assistant pédagogique.
- Quiz.
- Flashcards.

**P3 — Commercialisation**
- Compte utilisateur, synchronisation, application Windows, abonnements, administration.

> **Interdiction absolue :** ne pas commencer P1, P2 ou P3 tant que les fonctionnalités **P0 ne sont pas validées**.

---

## 5. Méthode de développement (cahier §13) — règles obligatoires

1. Lire le cahier des charges avant toute modification.
2. Examiner l'environnement et les fichiers existants avant de coder.
3. Ne pas construire toutes les fonctionnalités simultanément.
4. Développer **une phase à la fois**.
5. Tester chaque fonctionnalité avant de poursuivre.
6. Ne pas simuler une fonctionnalité en prétendant qu'elle est opérationnelle.
7. Ne pas utiliser de fausses données comme preuve de fonctionnement réel.
8. Ne pas ajouter de dépendances inutiles.
9. Documenter les décisions techniques.
10. Maintenir un code propre, modulaire et maintenable.
11. Ne pas remplacer une fonctionnalité fonctionnelle sans justification.
12. Signaler les limites techniques avant de proposer une solution de contournement.

**Chaque phase se termine par un rapport contenant :**
- un résumé des modifications ;
- les fichiers créés ou modifiés ;
- les tests effectués ;
- les résultats obtenus ;
- les problèmes encore présents ;
- les prochaines étapes.

---

## 6. Conventions de code

- TypeScript strict (déjà imposé par `tsconfig.app.json` : `strict`, `noUnusedLocals`, `noUnusedParameters`).
- Code modulaire, composants petits et ciblés, logique métier séparée de l'UI.
- Réutiliser les composants `src/components/ui/` existants avant d'en créer.
- Alias d'import `@/` (déjà configuré) pour les imports depuis `src/`.
- Ne pas introduire de dépendance non nécessaire (règle 13.8).
- Respecter l'architecture par surfaces : `popup/`, `sidepanel/`, `content/`, `background.ts`, `offscreen.ts`, `lib/`.
- Séparer le cœur métier (`core/`) des adaptateurs de plateforme (`platform/`) et des surfaces Chrome.
- Aucun appel direct à `chrome.*`, `indexedDB` ou `fetch` dans le cœur métier : passer par une interface/adaptateur.
- Ne pas mélanger les données : types, accès au stockage et présentation dans des modules distincts.

---

## 7. Sécurité et confidentialité (cahier §9) — obligations

- Demander les autorisations nécessaires.
- Indiquer clairement lorsqu'une capture est active.
- Permettre l'arrêt immédiat de la capture.
- **Ne jamais enregistrer sans action explicite.**
- Protéger les communications réseau.
- **Ne jamais exposer les clés API.**
- Ne pas transmettre de données personnelles inutiles.
- Permettre la suppression des sessions.
- Prévoir une politique de conservation des données.
- Ne pas capturer le son ou les contenus d'autres onglets sans autorisation.
- Ne pas utiliser les données utilisateurs pour entraîner des modèles sans consentement explicite.

---

## 8. Gestion des coûts (cahier §8)

- Utiliser les quotas gratuits lorsqu'ils existent.
- Éviter les appels IA inutiles.
- Ne pas retranscrire plusieurs fois le même segment.
- Traiter les segments audio progressivement.
- Permettre de désactiver la traduction automatique.
- Lancer les résumés uniquement à la demande.
- Afficher les erreurs de quota et les limites de service.
- **Aucune API payante activée sans configuration et validation explicites de l'utilisateur.**
- Le projet doit fonctionner avec des fournisseurs interchangeables.
- La clé de transcription est requise ; traduction et assistant sont optionnels : aucune
  facturation ni appel LLM sans configuration explicite.
- Ne jamais déclencher un appel LLM (traduction/assistant) sans configuration explicite.

---

## 9. Capture audio (cahier §4.2) — contraintes

- Capturer uniquement le son autorisé de l'onglet sélectionné.
- Ne pas enregistrer automatiquement sans action de l'utilisateur.
- Préserver la lecture audio de la formation.
- Ne pas appliquer de traitement voix au flux d'onglet (`googEchoCancellation`,
  `googAutoGainControl`, `googNoiseSuppression`, `googHighpassFilter` à `false`) : ces
  filtres étouffent le son. Ne pas mélanger `mandatory` et contraintes standard dans
  `getUserMedia` (Chrome rejette la contrainte).
- Gérer les erreurs de permissions et les interruptions de capture.
- Ne pas capturer les autres onglets sans autorisation.
- Ne pas contourner les protections des plateformes.

---

## 10. Fonctionnalités cœur attendues avant de passer à P1

- **Transcription** (§4.3) : reconnaissance de langue, EN + FR, transcription progressive, ponctuation, paragraphes, horodatages, texte original conservé, segments courts, ordre correct, sans doublons. Clé obligatoire.
- **Traduction** (§4.4) : détection langue source, langue cible, EN→FR, les deux versions affichées et conservées, termes techniques non mal traduits. LLM prioritaire ; DeepL secondaire ; invitation si absent.
- **Interface de transcription** (§4.5) : original, traduit, horodatages, états, erreurs, recherche, copie, horodatage cliquable, export.
- **Sauvegarde locale** (§4.6/§7.5) : sessions persistantes après fermeture de Chrome.
- **Export** (§4.8) : copier, PDF, Word (.docx), généré côté client (`jspdf`, `docx`) sans backend.
- **Fonctions optionnelles** : traduction/assistant via LLM ; invitation claire si absent (pas d'erreur rouge).

---

## 11. Critères de validation obligatoires (cahier §12) — à documenter

1. **Installation** : l'extension s'installe, l'interface s'ouvre sans erreur.
2. **Capture** : onglet sélectionné, capture démarre, le son continue d'être audible, l'arrêt fonctionne.
3. **Transcription** : voix anglaise transcrite, texte progressif, segments ni perdus ni dupliqués.
4. **Traduction** : EN→FR, deux versions accessibles, termes techniques conservés.
5. **Sauvegarde** : session enregistrée et disponible après réouverture de Chrome.
6. **Exportation** : TXT correct, PDF lisible et structuré, Word (.docx) lisible.
7. **Gestion des erreurs** : perte de connexion sans corruption, erreurs API affichées, segments non traités identifiables.
8. **Performance** : interface réactive, sessions longues sans blocage, mémoire raisonnable.
9. **Export / fonctions optionnelles** : sans clé LLM, la traduction et l'assistant affichent une invitation claire (pas d'erreur rouge) ; avec un LLM, la traduction EN→FR est produite par le LLM (sans DeepL) ; le bouton Exporter propose Copier / PDF / Word et les fichiers sont lisibles ; l'export sans traduction fonctionne.

Tous les tests doivent être documentés.

---

## 12. Interdictions formelles

- Ne pas simuler une fonctionnalité (règle 13.6).
- Ne pas utiliser de fausses données comme preuve (règle 13.7).
- Ne pas ajouter de dépendances inutiles (règle 13.8).
- Ne pas remplacer une fonctionnalité qui marche sans justification (règle 13.11).
- Ne pas masquer une limite technique ; la signaler avant tout contournement (règle 13.12).
- Ne pas commencer P1/P2/P3 avant validation des P0 (§14).
- Ne pas exécuter de modèle IA lourd en local (§10).
- Ne pas intégrer de clé API dans l'extension (§7.6 / §9).
- Ne jamais enregistrer sans action explicite de l'utilisateur (§4.2 / §9).
- Ne pas écrire de secrets dans le code ni dans le dépôt.

---

## 13. Définition du succès de la V1 (cahier §15)

La V1 est réussie lorsque l'utilisateur peut :
1. Installer l'extension dans Chrome.
2. Ouvrir une formation en anglais.
3. Activer la capture audio.
4. Suivre la formation normalement.
5. Obtenir une transcription en anglais.
6. Obtenir sa traduction en français.
7. Enregistrer le cours.
8. Fermer Chrome.
9. Retrouver son cours ultérieurement.
10. Exporter son contenu pour réviser.

**Objectif final V1 :** transformer une formation vidéo en document bilingue exploitable pour apprendre et réviser.

---

## 14. État de référence actuel du projet (constat, à corriger en priorité)

Déjà écrit et validé en Chrome (08/12/2026) et branché en P0.5a (09/12/2026) :
- **P0.1 — Capture audio : terminée.** `src/popup/App.tsx` (bouton Démarrer/Arrêter synchronisé avec `chrome.storage.session`, état `busy`, erreurs lisibles), `src/background.ts` (document offscreen `USER_MEDIA` + `AUDIO_PLAYBACK`, `getMediaStreamId`, start idempotent avec reprise « active stream », verrou `isBusy`, réinitialisation sur fermeture d'onglet / fin de piste), `src/offscreen.ts` + `offscreen.html` (capture du son d'onglet, son maintenu audible via `latencyHint: 'playback'`, traitements voix désactivés).
- **P0.2/P0.3 — Segmentation et persistance : validées en Chrome.** `MediaRecorder` (~15 s, `audio/webm;codecs=opus`, repli `audio/webm`, log par segment, flush final) et `src/lib/segment-store.ts` (sauvegarde immédiate dans IndexedDB `audio-segments`, index `bySession` / `bySessionIndex`).
- **P0.4 — Sessions locales et UX : validées en Chrome.** Entité `sessions` (`src/lib/session-store.ts`), badge vert clignotant (`#20B875`), méta `chrome.storage.session`, raccourci `Alt+Shift+S`, side panel réel.
- **P0.5.0 — Socle fournisseurs (mocks) : en place.** `src/core/providers/*` (capacités, définitions, registre typé, `getProvider`), port `ProviderConfigStore`, adaptateurs Chrome et mémoire, mocks transcription/traduction/assistant. Aucun appel réseau ; `npm run build` OK ; non testé à l'exécution.
- **P0.5.1 — Clés optionnelles, LLM-first, écran transcription et export : validés en Chrome.** `CAPABILITY_REQUIREMENTS`/`isRequired` (`TRANSCRIPTION` requis ; traduction/assistant optionnels), `ProviderConfigStore.isProviderConfigured`, services `translateText`/`askAssistant` (LLM prioritaire, messages d'invitation), export `toPlainText`/`toPdfBlob`/`toDocxBlob` + helpers web (`jspdf`, `docx`). Page plein onglet `app.html` (React, CSS/polices du design) : deux colonnes original/traduction, recherche, copie, menu Exporter (Copier / PDF / Word / TXT), invitations, thème clair/sombre. `BilingualTranscript`, port `TranscriptStore` + adaptateur IndexedDB `transcripts` (base v3, stores préservés), `getLatestSession`, bouton « Ouvrir la transcription » dans le side panel. **Validé en Chrome :** page, recherche, copie, PDF, Word, TXT lisibles.
- **P0.5a — Transcription batch Groq + SQLite : validée par un test réel.** Backend local `backend/` : Express 5, `node:sqlite` (`DatabaseSync`), Groq Whisper (`whisper-large-v3-turbo`), clé uniquement dans `backend/.env`. Routes `/api/health`, `/api/providers/status`, `POST /api/transcribe` (audio brut, limite 24 Mo), `GET /api/transcripts/:sessionId` ; tables `sessions`, `transcripts`, `transcript_segments`. Extension : `TranscriptionGateway`, service `transcribeSession`, adaptateur `backend-transcription-gateway`, `src/core/domain/language.ts`, `getSegmentsBySession`/`deleteSegmentsBySession`, bouton « Transcrire cette session », états en cours/erreur avec « Réessayer », `host_permissions` localhost. **Test réel Groq validé** par un export PDF du 09/12/2026 (transcription anglaise avec timings). **Tests :** `npm run typecheck` + `npm run build` backend OK ; `npm run build` extension OK ; `/api/health`, `/api/providers/status`, CORS et erreurs 400/404 testés sans appel Groq ; test d'intégration avec faux serveur Groq local (`/api/transcribe` → SQLite → GET, 2 segments) OK.
- **P0.5a.1 — Traduction à la demande, exports sans timings, suppression audio automatique : branchés.** La page `app.html` affiche d'abord l'original seul ; une carte CTA dans la colonne droite propose « Traduire en français » et n'appelle le LLM qu'au clic. Backend `POST /api/translate` (Groq chat, modèle configurable `GROQ_LLM_MODEL`, défaut `openai/gpt-oss-120b`, réponse JSON par lots de 12 segments ; anciens IDs Llama retirés automatiquement remplacés), mise à jour de `transcript_segments.translation` et `transcripts.target_language`. Exports Copier/PDF/Word/TXT : choix **Original** ou **Bilingue** dans le menu, **aucun horodatage** dans le corps. Audio supprimé automatiquement après transcription **et** sauvegarde réussies, avec option « Conserver l'audio » désactivée par défaut ; suppression manuelle conservée comme secours. La page affiche un statut vérifiable « Audio local : supprimé / N segments conservés ». **Tests :** backend build/typecheck OK ; route `/api/translate` testée avec faux serveur Groq (2 segments, SQLite mis à jour, 1 appel LLM) ; export testé (aucun `[00:00]`, traduction optionnelle, PDF/DOCX générés) ; build extension OK. **Validation Chrome/réelle de la traduction encore à faire.**
- `manifest.config.ts` : permissions `sidePanel`, `tabCapture`, `offscreen`, `activeTab`, `storage` ; `host_permissions` `http://127.0.0.1:3001/*` et `http://localhost:3001/*` ; service worker déclaré ; `commands` ; `options_page: offscreen.html` en mode serve uniquement (solution dev CRXJS).
- `vite.config.ts` : entrées `offscreen.html` + `app.html` réservées au build (`command === 'build'`), sinon CRXJS ne régénère plus `dist/` ; CORS chrome-extension ; zip.

Encore au stade template (à remplacer) :
- `src/content/views/App.tsx`, `src/components/HelloWorld.tsx`.

Non implémenté : progressivité par segment (P0.5b), bibliothèque (P1), IA/résumés/quiz/flashcards (P2), page Assistant IA, détection de silence, notification de fermeture d'onglet, téléchargement `.webm` avant suppression. La page `app.html` n'affiche l'aperçu de démonstration que sans session réelle ; une transcription Groq réelle n'a pas ce badge.

**Points restants à traiter (P0) :**
1. Valider dans Chrome la traduction à la demande (CTA, affichage bilingue, persistance, erreurs) avec une vraie session Groq.
2. Détection de silence (RMS / `AnalyserNode`) avant envoi à la transcription.
3. Notification à la fermeture de l'onglet source (permission `notifications` requise).
4. Les blocs `MediaRecorder` (timeslice) partagent l'en-tête WebM : P0.5a concatène la session complète ; P0.5b doit rendre les segments autonomes ou streamer. Limite batch 24 Mo à lever.
5. Portabilité : isoler capture et orchestration Chrome derrière des adaptateurs (§2, §6, §15.10), sans réécrire P0.1–P0.4.
6. `getMediaStreamId` est appelé depuis le service worker : fonctionne, mais reste dépendant du geste utilisateur (à surveiller).
7. Assistant IA réel ; ne pas le déclencher sans configuration explicite.

**Prochaine étape :** recharger `dist` dans Chrome et valider la traduction à la demande sur une session réelle (backend `cd backend; npm run dev`), puis P0.5b — progressivité (§4.3) et limite audio.

---

## 15. Décisions produit et UX validées (consolidation)

Ces décisions sont validées et s'appliquent à toutes les phases suivantes.

### 15.1 Continuité de la capture
- La capture continue malgré le changement d'onglet ou la navigation dans Chrome.
- Elle ne s'arrête jamais à la fermeture du popup ou du side panel.
- Seul un arrêt explicite (§15.3) ou un cas limite (§15.4) l'interrompt.

### 15.2 Indicateur de statut
- L'utilisateur doit toujours savoir qu'une capture est active.
- Badge sur l'icône (pastille verte clignotante, couleur de succès `#20B875`) **et** état clair dans le side panel (qui reste ouvert).
- Source de vérité unique : `chrome.storage.session` ; badge, popup et side panel dérivent du même état.

### 15.3 Arrêt multi-canal
- Popup (bouton « Arrêter »), side panel (bouton « Arrêter »), raccourci global `Alt+Shift+S` (`chrome.commands`).
- Une seule routine d'arrêt ; aucun second moteur de capture.

### 15.4 Cas limites obligatoires
- Changement d'onglet : la capture continue.
- Pause vidéo : pas de segments vides ; détection de silence (seuil de volume / RMS) avant l'envoi à la transcription.
- Fermeture de l'onglet source : arrêt propre, flush du segment en cours, notification à l'utilisateur.
- Révocation des permissions : erreur claire dans le side panel et le popup, état réinitialisé, badge éteint.
- Quota/stockage : erreurs explicites, aucune perte silencieuse.

### 15.5 Cycle de vie des données
- Segments conservés dans IndexedDB jusqu'à transcription terminée **et** sauvegarde du
  texte réussie.
- **P0.5a.1 :** audio supprimé **automatiquement** après transcription + sauvegarde
  réussies ; seule la transcription est conservée.
- Option « Conserver l'audio après la transcription » (désactivée par défaut) pour
  permettre la réécoute ou une nouvelle transcription ; suppression manuelle conservée
  comme secours.
- Si la transcription ou la sauvegarde échoue, l'audio est conservé pour « Réessayer ».
- Téléchargement de l'audio original (`.webm`) avant suppression : à implémenter.
- Données locales tant que le backend n'est pas validé (RGPD).
- La suppression couvre les blobs audio ; la transcription et ses métadonnées restent.

### 15.6 Backend (local P0.5a implémenté)
- Endpoints implémentés : `GET /api/health`, `GET /api/providers/status`, `POST /api/transcribe`, `POST /api/translate`, `GET /api/transcripts/:sessionId`. Prévu : `POST /api/chat`.
- Backend local `backend/` : Express 5, Groq Whisper + Groq LLM (`GROQ_LLM_MODEL`, défaut `openai/gpt-oss-120b`), `node:sqlite` (`DatabaseSync`), limite 24 Mo, CORS local.
- Traduction : route déclenchée uniquement par le CTA de la page, par lots de 12 segments, réponse JSON, sauvegarde dans SQLite.
- Clé `GROQ_API_KEY` uniquement dans `backend/.env` (ignoré par Git).
- MVP : pas d'authentification (fonctionnement local). JWT uniquement après déploiement du backend et protection des clés.
- Clés API uniquement côté serveur (variables d'environnement), adaptateurs interchangeables.
- Fournisseurs locaux (Ollama, whisper.cpp, LibreTranslate) : URL locale, sans clé.
- `isRequired` : transcription obligatoire ; traduction et assistant optionnels.
- LLM prioritaire pour la traduction (EN→FR) et l'assistant ; DeepL secondaire.
- L'extension ne stocke aucune clé cloud : elle conserve seulement la configuration non
  secrète (fournisseur actif, URL locale) et un indicateur « configuré / manquant ».

### 15.7 RAG (anticipation, P2)
- Chunking ~500 caractères avec chevauchement.
- Embeddings (OpenAI ou modèle local).
- Base vectorielle (FAISS ou Pinecone).
- Retrieval des chunks pertinents puis génération par LLM, ancrée dans la formation (aucune invention).

### 15.8 État « Traitement en cours »
- Après l'arrêt : afficher clairement la transcription/traduction en cours avant le résultat final.
- P0.5a : spinner « Transcription en cours… », nom de la session, consigne de garder l'onglet ouvert ; erreur explicite + « Réessayer ».
- P0.5a.1 : CTA « Traduire en français » avec état « Traduction en cours… », erreur lisible et nouvelle tentative ; aucune traduction automatique.
- P0.5b : progression et statuts par segment. Ne jamais afficher un faux succès.

### 15.9 Design system
- Interface finale = maquettes Open Design validées : violet `#6040E8`, Tailwind, shadcn/ui.
- Transition après validation des P0 ; préserver l'identité visuelle.
- Source : `AI-Learning-Companion-Interface (1).zip` ; porter la maquette telle quelle, sans
  réinterprétation (écran transcription en deux colonnes original/traduction).
- Écran transcription porté en page plein onglet `app.html` ; une transcription Groq réelle
  n'a pas de badge démo. Le badge « Aperçu de démonstration » n'apparaît que sans session
  réelle (ou via le bouton dédié).
- La maquette ne contient pas de section « Fournisseurs » : l'ajouter dans Paramètres.
- Le menu export de la maquette (TXT/SRT/MD) est complété par les options requises
  Copier / PDF / Word (.docx) sans casser le style, avec choix **Original** ou
  **Bilingue**. Les horodatages restent visibles à l'écran mais sont retirés des exports.
- États d'invitation (LLM manquant) : call-to-action, sans erreur rouge.
- Traduction initialement masquée : l'original seul est affiché, avec un CTA
  « Traduire en français » dans la colonne droite ; la traduction n'apparaît qu'au clic.

### 15.10 Portabilité multi-plateforme
- Le cœur métier (types, cas d'usage, client API) et l'UI partagée restent indépendants de
  Chrome pour être réutilisés sur une application desktop, une version web mobile et
  d'autres cibles.
- Les dépendances de plateforme (capture, stockage, messagerie, notifications) passent par
  des adaptateurs.
- Aucun module réutilisable n'importe de code `chrome.*` ; les données ne sont pas mélangées
  (types, stockage, présentation séparés).
- Mise en œuvre progressive à partir de P0.5, sans réécriture destructive de P0.1–P0.4.

---

## 16. Règle de mise à jour

Toute nouvelle règle ne peut être ajoutée que si elle découle du `CAHIERS DES CHARGES` ou d'une décision technique explicitement validée et documentée (§5, règle 9). Mettre à jour ce fichier en conséquence.
