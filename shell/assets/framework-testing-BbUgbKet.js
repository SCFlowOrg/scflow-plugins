var e=`---
id: framework/testing
title: "Enregistrer et rejouer des scénarios d'événements"
summary: "Enregistrer, rejouer et tester des scénarios d'événements avec le kernel sans interface."
kind: how-to
audience: plugin-dev
locale: fr
context: []
uses: []
generated: false
---
# Enregistrer et rejouer des scénarios d'événements

Un **scénario** capture une session sous forme rejouable :

\`\`\`json
{
  "version": 1,
  "name": "create, edit, rename",
  "initialState": { "documents": { "documents": [], "activeDocId": null } },
  "events": [
    { "name": "documents/document.new", "payload": { "typeId": "graph", "id": "doc-1" }, "source": "graph-lab", "at": 0 }
  ],
  "expectedFinal": { "documents": { "documents": ["…"], "activeDocId": "doc-1" } }
}
\`\`\`

Seuls les événements **primaires** (ceux déclenchés par une action UI ou une
macro) sont enregistrés : les cascades sont régénérées par les handlers au
moment du rejeu. L'état initial et l'état final attendu sont des snapshots des
slices du store (hors \`core\` et \`settings\` par défaut).

Voir [[framework/transactions]] pour les événements primaires.

## Enregistrer depuis l'application

Panneau **Événements** (inspecteur d'événements) :

1. Bouton **enregistrer** (rond rouge) — chaque action UI est capturée.
2. Bouton **arrêter et exporter** — télécharge le scénario en JSON
   (état initial + événements + état final).
3. Bouton **rejouer** (flèche) — ouvre un fichier scénario et le rejoue
   visuellement dans l'application (150 ms entre étapes) ; le résultat
   s'affiche dans la barre de statut et les divergences dans la console.

## Rejouer en headless (tests unitaires)

\`\`\`ts
import { createHeadlessKernel } from "../src/kernel/headless";
import { replayScenario } from "../src/kernel/replay";

const kernel = await createHeadlessKernel({
  plugins: [{ definition: plugin, resources: { "ui.json": uiJson } }],
});
const result = await replayScenario(kernel, scenario);
// result.ok, result.steps (cascades, erreurs), result.divergences
\`\`\`

Le noyau headless (\`createHeadlessKernel\`) fonctionne sans React ni DOM :
services en mémoire, plugins enregistrés depuis leur définition TypeScript,
\`ui.json\` fourni via une base de ressources en mémoire. Voir
\`tests/scenario-replay.test.ts\`.

\`\`\`bash
bun test            # tous les tests
\`\`\`

## Déterminisme

Les handlers génèrent les identifiants avec \`crypto.randomUUID()\`. Pour des
tests déterministes :

- le handler accepte un \`id\` optionnel dans le payload (le scénario écrit à la
  main le fournit) — c'est le cas de \`documents/document.new\` ;
- dans \`expectedFinal\`, la chaîne \`"*"\` est un joker qui accepte n'importe
  quelle valeur (utile pour les scénarios enregistrés depuis l'application,
  dont les ids sont aléatoires).

## Écrire un scénario à la main

1. \`initialState\` : les slices des plugins concernés avant le premier
   événement (souvent leurs valeurs initiales).
2. \`events\` : les événements primaires dans l'ordre, avec \`name\`, \`payload\`,
   \`source\`.
3. \`expectedFinal\` : les mêmes slices après exécution ; utilisez \`"*"\` pour
   les valeurs non déterministes.

## Déboguer

Le rejeu visuel (bouton ▶ de l'inspecteur) réémet chaque événement avec
l'origine \`macro\` : les transactions, les cascades et les états intermédiaires
sont visibles en direct dans le journal des événements.
`;export{e as default};