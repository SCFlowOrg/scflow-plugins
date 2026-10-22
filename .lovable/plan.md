# Plugin AI assistant (langage naturel → script MCL)

## Faisabilité

Faisable, avec un point qui bloque : **l'appel au LLM ne peut pas partir du navigateur**. Ce projet est déployé en statique (shell + plugins dans `dist/`), sans serveur. La clé d'accès au modèle doit rester côté serveur. Il faut donc un petit relais :

- **Option A (recommandée)** : une fonction serveur Lovable Cloud (`ai-assist`) qui reçoit `{system, context, question}`, appelle le Lovable AI Gateway (modèle par défaut, sortie JSON stricte) et renvoie `{explanation, script}`. Aucune clé à gérer, facturation sur les crédits du workspace.
- Option B : un point d'accès fourni par l'hôte du framework (`scflow-app-framework`), si l'application en a ou en aura un.

Tout le reste se fait côté plugin et peut être testé : construire le contexte, valider le script, l'appliquer en une seule étape annulable.

## Flux

```text
question ─▶ plugin ai-assistant
            ├─ contexte : prompt système + schémas (built-in js:app)
            │             + résumé du dataset du document actif
            ├─ relais ─▶ LLM ─▶ { explanation, commands[] }
            ├─ validation : commandes connues, schémas existants, essai à blanc
            └─ panneau : explication + « N commandes à appliquer » [Annuler] [Appliquer]
                          Appliquer = mcl.runScript dans une transaction → un seul undo
```

## Éléments

1. **`packages/ai-assistant-core/`** (pur, testé avec `createTestDocument`)
   - `describeSchemas(mcl)` : schémas enregistrés, propriétés, types, enums, relations, champs obligatoires, extensions, en format compact.
   - `describeDataset(mcl, locator, limits)` : instances par schéma (id, nom, clés), tronqué au-delà d'une taille fixée.
   - `buildPrompt(...)` : prompt système (objectif, grammaire des commandes MCL tirée de `docs/mcl.md`, utilisation de `as` / `${...}` pour chaîner, format de sortie JSON).
   - `parseProposal(json)` / `validateScript(script, schemas)` : rejette les schémas et commandes inconnus.
   - `summarizeCommand(cmd)` → libellé lisible (« Ajouter actor "C1" »).
   - `dryRun(mcl, locator, script)` : exécute puis annule pour détecter les erreurs avant de les montrer.
2. **`plugins/ai-assistant/`** (`dependsOn: ["core-plugin", "documents"]`)
   - Panneau à droite (déclaré dans `ui.json`) avec un composant React de chat : messages, explication, liste des commandes, Annuler / Appliquer, saisie + Envoyer.
   - Handlers : `ai-assistant/ask`, `ai-assistant/apply`, `ai-assistant/cancel`.
   - L'historique de la conversation est gardé en mémoire, par document, et renvoyé à chaque question pour le contexte.
3. **Relais** (Option A) : activer Lovable Cloud, une fonction serveur, l'URL est donnée au plugin via un réglage dans `ui.json`.

## Limites à prévoir
- Pour un gros dataset, il faut résumer ou filtrer par schémas concernés (première version : plafond du nombre d'instances par schéma).
- Les règles métier qui ne sont pas des contraintes MCL (par exemple : un flux par domaine commun) doivent passer par le prompt ; à terme, on pourra exposer des « commandes métier » nommées.
- En cas d'erreur à l'essai à blanc, un aller-retour automatique avec le LLM pour corriger (une seule tentative).

## Questions ouvertes
- Relais : option A (Lovable Cloud) ou B (point d'accès de l'hôte) ?
- Plugin générique (tous les schémas) ou propre à SCFLOW, avec des consignes métier en plus ?
