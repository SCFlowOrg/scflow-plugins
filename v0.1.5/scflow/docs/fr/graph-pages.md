---
id: scflow-plugin/graph-pages
title: "Les pages d'un graphe"
summary: "Périmètres et intérieurs, ouverture d'une page, couloirs, nœuds de périmètre, items détenus du propriétaire, déplacement d'un acteur entre niveaux, et ce que l'assistant sait de la page."
kind: how-to
audience: user
locale: fr
context: []
uses: []
generated: false
---
# Les pages d'un graphe

Un modèle est un arbre de **périmètres**, et un graphe montre **un niveau** à la
fois : c'est sa **page**. Un nouveau graphe montre le périmètre global. Ce sujet
décrit ce qu'une page dessine, comment en ouvrir une autre et ce qu'on y fait.
Les gestes généraux (palette, liens, routes) sont dans [[scflow-plugin/graph]].

L'onglet d'un graphe de détail porte l'icône de son genre : une usine (indigo)
pour un acteur, un colis (ambre) pour un item, un camion (vert) pour une route.
Le graphe du réseau n'en a pas.

## Périmètres et intérieurs

- Un **périmètre** regroupe des acteurs. Un périmètre peut être dans un autre,
  ce qui forme un arbre dont la racine est le **périmètre global**.
- Un acteur peut posséder un **intérieur** : un périmètre à lui, qui contient les
  acteurs de l'intérieur, comme les lignes d'une usine. L'acteur en est le
  **propriétaire**.
- Un **niveau** est le périmètre global ou un intérieur, avec les périmètres qu'il
  contient à toute profondeur. Un flux relie toujours deux acteurs d'un même
  niveau, ou un propriétaire et un acteur de son intérieur.
- Pour donner un intérieur à un acteur, choisissez **Ouvrir** sur un acteur qui
  n'en a pas. La commande crée le périmètre et ouvre sa page. L'acteur garde sa
  place et ses flux.

## Créer un périmètre depuis un type

Un périmètre a un **type de périmètre**, qui dit ce que signifie un couloir : une
région, un marché, une filiale, un partenaire. La palette liste les **types de
périmètre**, comme les autres palettes listent leurs types.

- Un modèle démarre sans type : la palette est vide jusqu'à la création du
  premier avec « + ». Un double-clic renomme un type.
- Déposez un type sur le graphe : cela crée un périmètre de ce type sur la page,
  dessiné comme un couloir, et ouvre son nom en édition. Sur la page d'un
  intérieur, le nouveau périmètre est un couloir de cet intérieur. Sous le
  premier niveau d'une page, un périmètre est dessiné comme un nœud de périmètre.
- La couleur et l'icône d'un type sont partagées par les couloirs de tous ses
  périmètres, dans tous les graphes. Pour donner une autre couleur à un seul
  périmètre, réglez la couleur du périmètre.
- L'intérieur d'un acteur et le périmètre global n'ont pas de type.

## Ouvrir une page

Une page s'ouvre dans un onglet **uniquement sur demande**. Créer un intérieur,
importer un modèle ou demander à l'assistant n'ouvre jamais d'onglet.

1. Choisissez **Ouvrir** sur un acteur, sur l'en-tête d'un
   couloir, sur un nœud de périmètre, ou sur le périmètre dans l'arbre de
   l'explorateur.
2. L'onglet s'ouvre à côté de celui d'où vous venez, titré du nom qualifié de son
   périmètre, comme `France / Lyon`. La page du dessus reste visible.
3. Ouvrir une page déjà ouverte donne le focus à son onglet.

Le graphe d'un périmètre est créé à la première ouverture, pas avant. Un autre
graphe du même périmètre, avec d'autres domaines ou une autre orientation, a sa
propre commande ; **Ouvrir** va au premier. Si vous supprimez un périmètre, son
graphe est supprimé et son onglet se ferme.

## Couloirs et acteurs

Une page dessine un **couloir** pour chaque périmètre situé juste en dessous du
sien. Un couloir est toujours un périmètre qui regroupe des acteurs.

- Un couloir a la couleur et l'icône de son **type de périmètre**. Un périmètre
  peut avoir sa propre couleur, qui l'emporte sur celle de son type.
- Son en-tête a des gestes, dont **Ouvrir**.
- Les acteurs de la page sont des nœuds, dans le couloir de leur périmètre ou
  hors de tout couloir. Un acteur qui a un intérieur est un nœud comme les autres,
  avec ce qu'il détient dans sa boîte et ses flux ; les acteurs de son intérieur
  sont dessinés sur sa propre page.

## Nœuds de périmètre

Un périmètre situé sous le premier niveau de la page est **fermé** : il est
dessiné comme un **nœud de périmètre** dans le couloir de son contenant, avec son
nom et le nombre d'acteurs qu'il contient à toute profondeur, comme `MAKE (7)`.

- Les flux des acteurs de l'intérieur sont tracés jusqu'au nœud de périmètre. Les
  flux entre acteurs d'un même périmètre fermé ne sont pas tracés.
- Un lien vers un nœud de périmètre indique son nombre de flux, comme
  `Delivery ×12`. Sélectionnez-le pour lister ses flux dans le panneau de droite,
  avec leurs vraies extrémités.
- **Ouvrir** sur le nœud montre l'intérieur.
- Un nœud de périmètre ne détient aucun item et ne porte aucun flux : y tirer un
  flux est refusé avec « Open the scope to link its actors ». Le supprimer n'est
  pas proposé, car cela ne supprime rien du modèle.

## Items détenus du propriétaire

Sur la page d'un intérieur, le propriétaire n'est pas dessiné : la page est son
intérieur. Les **items détenus du propriétaire** sont dessinés comme des nœuds
d'item détenu ordinaires, avec l'apparence de leur type d'item et leur nom dans
le libellé. C'est là que les flux extérieurs rejoignent les flux intérieurs.

- Déposez un item sur la page, hors de tout acteur, pour que le propriétaire le
  détienne. Le périmètre global et les couloirs n'ont pas de propriétaire : le
  dépôt y est refusé.
- Un item détenu du propriétaire peut être dans un couloir. Déposez-le dans un
  couloir pour le choisir.
- Les flux du niveau supérieur ne sont pas tracés sur cette page.

## Créer sur une page

- Un acteur créé dans un couloir prend le périmètre du couloir. Hors de tout
  couloir, il prend le périmètre de la page.
- Un flux relie deux items détenus. Tirez d'un acteur vers un autre qui montre
  des items détenus, ou de l'item détenu du propriétaire vers un acteur : les
  items détenus manquants sont créés. Entre deux acteurs qui n'en montrent aucun,
  le geste crée une route.

## Déplacer un acteur entre niveaux

Déplacer un acteur change son périmètre.

- Entre deux couloirs d'un même niveau, ou hors d'un couloir, le glisser est
  toujours permis.
- Une page montre un niveau : un glisser ne franchit jamais un niveau. Pour
  déplacer un acteur **dans un intérieur ou hors de lui**, modifiez son
  **périmètre** dans le panneau de droite, déposez-le sur un acteur qui a un
  intérieur ou sur un nœud de périmètre, ou coupez-le et collez-le dans l'autre
  onglet.
- Le déplacement est **refusé** quand un flux de l'acteur, ou un tronçon d'une
  route, quitterait son niveau. Le message nomme les flux. Pour poursuivre,
  faites détenir un item au propriétaire et reliez les flux par lui, ou déplacez
  d'abord les flux.

## Ce que l'assistant sait de la page

L'assistant travaille sur la page du graphe actif. Il en connaît le périmètre et
le propriétaire, les couloirs, les acteurs et les items détenus du propriétaire,
et votre sélection, par leurs noms. Le périmètre est son défaut, jamais sa
limite : demandez-lui un autre périmètre, ou de créer ailleurs, et il le fait.

- Il lit un niveau à la fois, et un niveau plus profond au besoin.
- Il dit où il a créé ce qu'il a créé.
- Sur le graphe d'une route, il connaît ses arrêts, ce qu'elle détient et
  transforme, les items détenus de ses arrêts que la route touche, et ses flux.
- Il propose un intérieur pour un acteur fait de parties qui échangent des flux,
  pas simplement parce qu'il est grand.
- Il ne fixe jamais de coordonnées.

## Exemples

### Une usine à deux lignes

1. Créez l'acteur `Plant`.
2. Choisissez **Ouvrir** sur `Plant` : son intérieur est créé et sa page s'ouvre,
   titrée `Plant`.
3. Créez deux périmètres, `Line 1` et `Line 2`, dans l'intérieur : ce sont des
   couloirs.
4. Dans chaque couloir, créez des acteurs, comme `Press` et `Assembly`, et reliez-
   les en tirant de l'un vers l'autre.
5. Déposez l'item `Part` hors des couloirs : `Plant` le détient, et il apparaît
   comme item détenu du propriétaire. Reliez-le à `Press` dans chaque ligne.
6. Revenez à la page du dessus : `Plant` est toujours un nœud. Ses lignes sont
   dessinées sur sa propre page.

### Un nœud de périmètre

1. Sur la page globale, créez le périmètre `MAKE` et deux acteurs dedans.
2. Tracez des flux d'un fournisseur extérieur vers les acteurs de `MAKE`.
3. Réduisez `MAKE` à un seul nœud : placez-le un niveau plus bas, dans `Plant`.
   La page du dessus montre `MAKE (2)` avec un lien comme `Delivery ×2`.
4. Sélectionnez le lien pour voir les deux vraies extrémités de ses flux, puis
   choisissez **Ouvrir** sur `MAKE` pour les voir.
