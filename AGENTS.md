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

### Backend (à créer, cf. §7.3 du cahier)
- Node.js + TypeScript.
- Express ou framework équivalent, API REST.
- WebSocket si nécessaire.

### Base de données
- SQLite d'abord (stockage des sessions, formations, segments, traductions, résumés, quiz, paramètres).
- Architecture permettant la migration vers PostgreSQL (SaaS).

### Intelligence artificielle
- Transcription type Whisper, **fournisseur interchangeable**.
- Couche d'abstraction séparée pour : transcription, traduction, résumé, assistant, quiz.
- Aucune clé API dans l'extension : **clés côté backend uniquement**.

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

---

## 4. Ordre des priorités (cahier §14) — ordre strict

**P0 — Indispensable**
- Extension Chrome.
- Capture audio réelle.
- Transcription réelle.
- Traduction réelle.
- Sauvegarde locale.

**P1 — Important**
- Bibliothèque.
- Export TXT/PDF.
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

---

## 9. Capture audio (cahier §4.2) — contraintes

- Capturer uniquement le son autorisé de l'onglet sélectionné.
- Ne pas enregistrer automatiquement sans action de l'utilisateur.
- Préserver la lecture audio de la formation.
- Gérer les erreurs de permissions et les interruptions de capture.
- Ne pas capturer les autres onglets sans autorisation.
- Ne pas contourner les protections des plateformes.

---

## 10. Fonctionnalités cœur attendues avant de passer à P1

- **Transcription** (§4.3) : reconnaissance de langue, EN + FR, transcription progressive, ponctuation, paragraphes, horodatages, texte original conservé, segments courts, ordre correct, sans doublons.
- **Traduction** (§4.4) : détection langue source, langue cible, EN→FR, les deux versions affichées et conservées, termes techniques non mal traduits.
- **Interface de transcription** (§4.5) : original, traduit, horodatages, états, erreurs, recherche, copie, horodatage cliquable.
- **Sauvegarde locale** (§4.6/§7.5) : sessions persistantes après fermeture de Chrome.

---

## 11. Critères de validation obligatoires (cahier §12) — à documenter

1. **Installation** : l'extension s'installe, l'interface s'ouvre sans erreur.
2. **Capture** : onglet sélectionné, capture démarre, le son continue d'être audible, l'arrêt fonctionne.
3. **Transcription** : voix anglaise transcrite, texte progressif, segments ni perdus ni dupliqués.
4. **Traduction** : EN→FR, deux versions accessibles, termes techniques conservés.
5. **Sauvegarde** : session enregistrée et disponible après réouverture de Chrome.
6. **Exportation** : TXT correct, PDF lisible et structuré.
7. **Gestion des erreurs** : perte de connexion sans corruption, erreurs API affichées, segments non traités identifiables.
8. **Performance** : interface réactive, sessions longues sans blocage, mémoire raisonnable.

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

Déjà écrit et validé :
- **P0.1 — Capture audio : terminée.** `src/popup/App.tsx` (bouton Démarrer/Arrêter synchronisé avec `chrome.storage.session`, état `busy`, erreurs lisibles), `src/background.ts` (document offscreen `USER_MEDIA` + `AUDIO_PLAYBACK`, `getMediaStreamId`, start idempotent avec reprise « active stream », verrou `isBusy`, réinitialisation sur fermeture d'onglet / fin de piste), `src/offscreen.ts` + `offscreen.html` (capture du son d'onglet, son maintenu audible via `latencyHint: 'playback'`).
- **P0.2/P0.3 — Implémentés, validation Chrome en attente.** `MediaRecorder` (~15 s, `audio/webm;codecs=opus`, repli `audio/webm`, log par segment, flush final) et `src/lib/segment-store.ts` (sauvegarde immédiate dans IndexedDB `audio-segments`, index `bySession` / `bySessionIndex`).
- `manifest.config.ts` : permissions `sidePanel`, `tabCapture`, `offscreen`, `activeTab`, `storage` ; service worker déclaré ; `options_page: offscreen.html` en mode serve uniquement (solution dev CRXJS).
- `vite.config.ts` : entrée `offscreen.html` réservée au build (`command === 'build'`), sinon CRXJS ne régénère plus `dist/` ; CORS chrome-extension ; zip.

Encore au stade template (à remplacer) :
- `src/sidepanel/App.tsx`, `src/content/views/App.tsx`, `src/components/HelloWorld.tsx`.

Non implémenté : sessions persistantes/bibliothèque, transcription, traduction, export, backend, IA.

**Points restants à traiter (P0) :**
1. Valider en Chrome les segments + IndexedDB (nombre, continuité, absence de doublon, flush final).
2. Les blocs `MediaRecorder` (timeslice) partagent l'en-tête WebM : la transcription devra traiter la session complète ou une stratégie de segments autonomes sera choisie et documentée.
3. Ajouter l'entité session (id, onglet, début/fin, statut) et la reprise après fermeture de Chrome.
4. Implémenter les décisions UX validées (§15) : badge clignotant, état side panel, raccourci `Alt+Shift+S`, détection de silence, notification de fermeture d'onglet, erreurs de permissions.
5. `getMediaStreamId` est appelé depuis le service worker : fonctionne, mais reste dépendant du geste utilisateur (à surveiller).

**Prochaine étape :** valider P0.2/P0.3 en Chrome (`npm run dev`), puis sessions locales + indicateurs UX (§15).

---

## 15. Décisions produit et UX validées (consolidation)

Ces décisions sont validées et s'appliquent à toutes les phases suivantes.

### 15.1 Continuité de la capture
- La capture continue malgré le changement d'onglet ou la navigation dans Chrome.
- Elle ne s'arrête jamais à la fermeture du popup ou du side panel.
- Seul un arrêt explicite (§15.3) ou un cas limite (§15.4) l'interrompt.

### 15.2 Indicateur de statut
- L'utilisateur doit toujours savoir qu'une capture est active.
- Badge sur l'icône (pastille rouge clignotante) **et** état clair dans le side panel (qui reste ouvert).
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
- Segments conservés dans IndexedDB jusqu'à transcription terminée **et** validée par l'utilisateur.
- Après transcription : audio supprimé automatiquement ; seul le texte est conservé.
- Option paramètres : téléchargement de l'audio original (`.webm`) avant suppression.
- Données locales tant que le backend n'est pas validé (RGPD).
- Suppression manuelle possible ; elle couvre les blobs **et** les métadonnées.

### 15.6 Backend (anticipation)
- Endpoints prévus : `POST /api/transcribe`, `POST /api/translate`, `POST /api/chat`.
- MVP : pas d'authentification (fonctionnement local). JWT uniquement après déploiement du backend et protection des clés.
- Clés API uniquement côté serveur (variables d'environnement), adaptateurs interchangeables.

### 15.7 RAG (anticipation, P2)
- Chunking ~500 caractères avec chevauchement.
- Embeddings (OpenAI ou modèle local).
- Base vectorielle (FAISS ou Pinecone).
- Retrieval des chunks pertinents puis génération par LLM, ancrée dans la formation (aucune invention).

### 15.8 État « Traitement en cours »
- Après l'arrêt : afficher clairement la transcription/traduction en cours avant le résultat final.
- Progression, statuts par segment, erreurs et possibilité de réessayer.
- Ne jamais afficher un faux succès.

### 15.9 Design system
- Interface finale = maquettes Open Design validées : violet `#6040E8`, Tailwind, shadcn/ui.
- Transition après validation des P0 ; préserver l'identité visuelle.

---

## 16. Règle de mise à jour

Toute nouvelle règle ne peut être ajoutée que si elle découle du `CAHIERS DES CHARGES` ou d'une décision technique explicitement validée et documentée (§5, règle 9). Mettre à jour ce fichier en conséquence.
