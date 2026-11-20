---
id: scflow-plugin/graph
title: "Le graphe de flux"
summary: "Lire et modifier un flux de chaîne logistique sur le graphe : couloirs, acteurs, flux et palette d'entités."
kind: how-to
audience: user
locale: fr
context: ["scflow.graph", "scflow.entity_palette"]
uses: []
generated: false
---
# Le graphe de flux

Le graphe montre un modèle SCFLOW sous forme de **couloirs** (périmètres),
d'**acteurs** placés dedans et de **flux** tracés entre acteurs. Un graphe est
une vue : plusieurs graphes peuvent montrer le même modèle, chacun avec sa
disposition, et un nouveau graphe commence vide.

## Ajouter

- Glissez une entrée de la palette d'entités (barre latérale gauche) sur le
  graphe pour ajouter l'acteur, le périmètre ou le flux qu'elle représente.
- Glissez d'un acteur vers un autre pour créer un flux. Un flux entre un acteur
  parent et l'un de ses enfants porte un article.
- Chaque changement est une étape d'annulation.

## Disposer et lire

- Déplacez un nœud pour le placer ; le bouton de disposition range les couloirs.
- Repliez un acteur pour masquer son contenu. Les liens vers le contenu masqué
  s'attachent à l'acteur replié ; rien n'est supprimé.
- Sélectionnez un nœud ou un lien pour modifier ses propriétés dans le panneau
  de droite.

## Flux entre deux acteurs, et modes

- Les flux sans mode entre les deux mêmes nœuds, dans le même domaine, sont
  tracés comme **un seul lien**. Il a une flèche quand ils vont tous dans un
  sens, deux quand certains vont dans l'autre. Sélectionnez-le pour voir tous
  ses flux dans le panneau de droite : cliquez une ligne pour ouvrir un flux,
  cochez **Afficher les flux séparément** pour les tracer un par un dans ce
  graphe.
- Un **mode** dit comment les flux circulent (une navette, une tournée
  hebdomadaire). Il est tracé par ses tronçons, un lien par paire d'arrêts
  consécutifs ; sélectionner un tronçon sélectionne le mode. Ses arrêts, son
  horaire et ses délais se modifient dans le panneau de droite.
- Créez un mode en déposant un **type de mode** de la palette des types sur un
  acteur : le mode commence par un arrêt là. Sélectionnez d'abord plusieurs
  acteurs (Ctrl-clic, dans l'ordre) et déposez sur l'un d'eux pour créer une
  tournée qui les dessert. Déposez un mode de la palette d'entités sur un
  acteur pour lui ajouter un arrêt.
- Sur un lien groupé, **Transformer en mode** met tous ses flux sur un nouveau
  mode, et **Mettre sur un mode** les fait passer par un mode existant.
  Supprimer une ligne du tableau des flux d'un mode retire le flux du mode et
  le conserve.

Voir [[scflow/concepts]] pour le sens des acteurs, flux, articles et périmètres.
