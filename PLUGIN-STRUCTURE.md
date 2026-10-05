# Structure d'un plugin métier

Document de référence pour développer un nouveau plugin sur la base de
`core-plugin`. Il évolue avec l'architecture — mettez-le à jour à chaque
changement de convention.

## Vue d'ensemble

Un plugin métier se compose de **deux parties séparées** :

```
packages/<name>-core/     le modèle métier — pur, testable, sans shell ni React
plugins/<name>/           la projection UI — déclarative au maximum (ui.json)
```

Principes directeurs :

- **Le package métier ne connaît rien du shell** : ni kernel, ni React, ni
  `ui.json`. Il reçoit tout ce dont il a besoin par **injection** (un
  `MclAccess` + un locator).
- **Le plugin UI ne contient presque pas de code** : les tableaux, les
  événements CRUD et l'i18n sont déclarés dans `ui.json` et pris en charge
  par les mécanismes génériques de `core-plugin`.
- **Un seul moteur MCL** : `core-plugin` est le seul bundle qui embarque
  `@scfloworg/core` et le format `js`. Les packages métier n'en importent
  que les **types**.

## 1. Le package métier — `packages/<name>-core/`

### Contenu

```
packages/<name>-core/
  package.json        name: "<name>-core", exports typés
  schemas.yaml        les schémas MCL (source de vérité du modèle)
  index.ts            exporte les schémas + les fonctions métier
```

### Les schémas (`schemas.yaml`)

Le modèle de données est déclaré en YAML (lisible, commentable). Exemple :

```yaml
schemas:
  - name: task
    is_root: true
    ui_access: editable
    properties:
      - name: title
        type: string
        mandatory: true
      - name: done
        type: boolean
        default_value: false
```

Toutes les contraintes MCL sont disponibles : `ui_access`, `mandatory`,
`default_value`, `is_array`, `min_length`/`max_length`, relations
(`owner`, `inverse_name`, `inverse_is_array`), types scalaires (`enum`,
`pattern`, `minimum`, `maximum`, `date`, `email`, `uuid`, `markdown`…).
Référence complète : `packages/core/docs/mcl.md`.

Le fichier est chargé tel quel (loader YAML de Bun, déclaré dans
`types/yaml.d.ts`) et réexporté par `index.ts` :

```ts
import schemas from "./schemas.yaml";
export const SCHEMAS = schemas;
```

> À terme, si le package est publié depuis un autre repo, le YAML sera
> compilé en `.ts`/`.json` à la publication pour rester consommable
> partout. La source reste le YAML.

### Les fonctions métier

Chaque fonction reçoit un `MclAccess` et un locator **en paramètres** —
jamais d'import de core-plugin ni du kernel :

```ts
import type { MclAccess } from "@scfloworg/core"; // types uniquement

export async function addTask(
  mcl: MclAccess,
  locator: string,
  values: { title: string },
) {
  await mcl.runCommand(locator, {
    kind: "create",
    schema: "task",
    values,
  });
}
```

### Les tests

Le package se teste avec `bun test`, sans shell, grâce au helper de
`core-plugin-core` qui crée une vraie session MCL en mémoire :

```ts
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";

const { mcl, locator } = await createTestDocument(SCHEMAS);
await addTask(mcl, locator, { title: "A" });
// assertions via mcl.runCommand(locator, { kind: "query", schema: "task" })
```

## 2. Le plugin UI — `plugins/<name>/`

### Contenu

```
plugins/<name>/
  ui.json           vues, i18n, menus — déclaratif
  src/index.tsx     orchestrateur minimal (enregistrements uniquement)
  tsconfig.json
```

### `src/index.tsx` — l'orchestrateur

Il ne fait que **trois choses** :

```ts
const plugin: PluginDefinition = {
  id: "<name>",
  dependsOn: ["core-plugin"],

  async setup(ctx: PluginContext) {
    const core = ctx.useApi("core-plugin");
    if (!core) throw new Error("<name> needs core-plugin");

    // 1. publier les schémas dans le builtin partagé js:app
    await core.registerSchemas("<name>", SCHEMAS);

    // 2. charger la déclaration UI
    await ctx.ui.load("ui.json");

    // 3. déclarer le type de document (+ seed éventuel)
    core.registerDocumentType({
      id: "<name>-docs",
      title: ctx.i18n.key("document.title"),
      async onCreate(_docId, mcl, locator) {
        // contenu initial du document, via les fonctions du package métier
      },
    });
  },
};
```

Pas de handlers CRUD ici : ils sont génériques (voir ci-dessous).

### `ui.json` — la vue tableau déclarative

Convention clé : **l'`id` de la vue est le nom du schéma**. C'est ce qui
permet à la source générique `core-plugin:tableRows` de retrouver les
données.

```json
{
  "version": 1,
  "messages": {
    "en": { "document.title": "Tasks", "tasks.view": "Tasks", "...": "..." },
    "fr": { "document.title": "Tâches", "tasks.view": "Tâches", "...": "..." }
  },
  "views": [
    {
      "id": "task",
      "document": "<name>-docs",
      "default": true,
      "title": "tasks.view",
      "type": "table",
      "config": {
        "rows": { "ref": "core-plugin:tableRows" },
        "creatable": true,
        "deletable": true,
        "createEvent": "core-plugin/row.create",
        "commitEvent": "core-plugin/row.update",
        "deleteEvent": "core-plugin/row.delete",
        "columns": [
          { "key": "title", "type": "text", "title": "tasks.title", "editable": true },
          { "key": "done", "type": "boolean", "title": "tasks.done", "editable": true }
        ]
      }
    }
  ]
}
```

Ce bloc est **généré** (voir §3) puis ajustable à la main : largeurs,
ordre, titres i18n, colonnes masquées. La génération est non destructive.

## 3. Génération des tables — `bun run gen:tables <name>`

Le script `scripts/gen-tables.ts` (hors de `tools/`, donc jamais écrasé
par `sync:packages`) lit `packages/<name>-core/schemas.yaml` et produit
ou met à jour la vue dans `plugins/<name>/ui.json` :

- type MCL → type de colonne (`string`→text, `boolean`→boolean,
  `integer`/`number`→number, `date`→date, `enum`→enum…),
- `ui_access` → `editable`, `creatable`, `deletable`,
- clés i18n par convention `<schema>.<propriété>`,
- câblage sur `core-plugin:tableRows` et les événements
  `core-plugin/row.create|update|delete`.

Les colonnes marquées `"generated": false` ne sont jamais retouchées.

## 4. Ce que fournit core-plugin (rappel)

| Mécanisme | Rôle |
|---|---|
| `registerSchemas(pluginId, schemas)` | publie les schémas dans le builtin partagé `js:app` (avec détection de conflits) |
| `registerDocumentType({ id, title, onCreate })` | un type de document = un dataset `js:app/<docId>` |
| `core.mcl` | `MclAccess` filtré : seuls les documents ouverts sont accessibles en écriture |
| `core.locatorOf(docId)` / `core.isOpen(docId)` | résolution de locator |
| `core.onChange(docId, fn)` | notification à chaque commit |
| `core-plugin:tableRows` | source de tableau générique (l'id de la vue = le schéma) |
| `core-plugin/row.create\|update\|delete` | handlers CRUD génériques des tableaux |
| undo/redo | transactions `ApiSession` branchées sur l'historique des documents |

## 5. Checklist pour un nouveau plugin métier

1. Créer `packages/<name>-core/` : `schemas.yaml` + `index.ts` +
   `package.json`.
2. Écrire les fonctions métier avec injection de `MclAccess`.
3. Écrire les tests avec `createTestDocument` (`bun test`).
4. Créer `plugins/<name>/` : `src/index.tsx` (orchestrateur) +
   `tsconfig.json`.
5. Lancer `bun run gen:tables <name>` pour générer la vue dans `ui.json`.
6. Ajuster `ui.json` (titres, largeurs, i18n fr/en).
7. Vérifier : `bun run check`, `bun run test`, puis un passage dans le
   navigateur (créer le document, ajouter/éditer/supprimer une ligne,
   undo/redo).

## Règles à ne pas enfreindre

- Jamais d'import de `@app/kernel/*` autre que `@app/kernel/plugin-api`.
- Jamais d'import de `core-plugin` ou du kernel dans un package métier.
- Jamais de React bundlé : le builder réécrit les imports `react` vers le
  bridge du shell ; un composant React appelle `setReact(ctx.react)` en
  premier dans `setup()`.
- Ne jamais éditer `shell/`, `tools/`, `plugins/_runtime/`,
  `packages/plugin-api/dist/`, ni les copies faites par `sync:packages`
  (`packages/core/`, `packages/format-js/`…).
- État modifié uniquement dans des handlers (event → handler → slice → UI)
  — pour les plugins MCL, uniquement via `core.mcl` sur un document ouvert.
