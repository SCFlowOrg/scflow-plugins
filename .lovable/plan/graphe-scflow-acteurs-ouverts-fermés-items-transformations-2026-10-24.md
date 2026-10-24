# Graphe SCFLOW : acteurs ouverts/fermés, items, transformations

## Règles retenues

- Les couloirs restent réservés aux scopes (aucun couloir-acteur).
- Un acteur est **ouvert** dans un graphe dès que ce graphe contient un nœud de son contenu : acteur enfant, item_at_actor ou transformation. Sinon il est **fermé** (nœud simple). Pas d'état stocké : c'est déduit des nœuds présents.
- Un seul niveau d'imbrication par graphe : un acteur enfant affiché ne peut pas être ouvert. Ses propres enfants existent dans le modèle mais se voient sur un autre graphe (où il est affiché à la racine).
- Un enfant affiché suit son parent (dans sa boîte), quel que soit son scope ; le parent reste dans le couloir de son scope.

## Gestes

| Geste | Résultat |
|---|---|
| Déposer un type d'acteur sur le fond / un couloir | Acteur (comme aujourd'hui) |
| Déposer un type d'acteur sur un acteur ou dans sa boîte | Nouvel acteur enfant (parent_actor) |
| Déposer un acteur existant sur un acteur | Devient enfant (parent_actor modifié), une étape d'annulation |
| Déposer un item ou un type d'item sur un acteur | item_at_actor dans cet acteur (type d'item : crée d'abord l'item) ; refusé hors acteur |
| Déposer un type de transformation sur un acteur | Transformation de cet acteur ; refusé hors acteur |
| Déposer sur un acteur enfant (déjà imbriqué) | Refusé, ou redirigé vers son parent affiché (à valider) |
| Glisser un nœud hors de la boîte | Retire le nœud de la boîte ; le parent modèle n'est pas changé sans Shift (à valider) |

La palette affiche trois groupes : types d'acteur, types d'item, types de transformation.

## Flèches (le type des extrémités décide)

```text
acteur/item d'acteur A  -> acteur/item d'acteur B (A != B)   flow (domaines communs, règles actuelles)
item_at_actor           -> transformation (même acteur)        transformation_line consumed
transformation          -> item_at_actor (même acteur)         transformation_line produced
item_at_actor           -> item_at_actor (même acteur)         transformation implicite (voir ci-dessous)
autres combinaisons                                            refusé
```

### Transformation implicite (item -> item, même acteur) — à décider

- **A. Dans le modèle actuel** : créer une transformation (type demandé à l'utilisateur, ou type par défaut) + 2 lignes ; afficher une arête directe tant que la transformation n'a pas de nœud sur ce graphe.
- **B. Extension du modèle** (votre piste) : une entité légère, ex. `item_conversion` (from/to item_at_actor, type de transformation optionnel), convertible plus tard en transformation complète.

Proposition : A avec le type de transformation demandé par un petit choix au moment de la création (pré-sélection du dernier utilisé). B reste ouvert si la sémantique doit différer.

## Étapes

1. Tables et formulaires : régénérer pour transformation_type, parent_actor, transformations (gen-tables).
2. Schéma graphe : `graph_node_kind` + `transformation`, `graph_node.transformation` et `graph_node.parent` (nœud), `graph_edge_kind` + `transformation_line`, `transformation`, et références associées.
3. Projection : parentId des nœuds, boîte du parent, règle « un seul niveau », arêtes de lignes/transformations, styles item/transformation.
4. Dépôts : enfant, item, transformation ; palette à trois groupes.
5. Flèches selon le tableau ; transformation implicite selon décision.
6. Suppressions : retirer un nœud enfant ferme le parent s'il était le dernier ; suppression modèle respecte les relations obligatoires.
7. Tests (bun test) pour chaque règle ; consignes IA ensuite.

## Détails techniques

- Tout le travail dans `packages/scflow-graph-core` (local) et `plugins/scflow` ; le framework fournit déjà `parentId` et `targetNodeId` sur les dépôts et déplacements.
- Les créations passent par les helpers scflow-core quand ils existent ; chaque geste = une transaction MCL = une étape d'annulation.
