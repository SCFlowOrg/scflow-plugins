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

## Flux entre deux acteurs, et routes

- Les flux sans route entre les deux mêmes nœuds, dans le même domaine, sont
  tracés comme **un seul lien**. Il a une flèche quand ils vont tous dans un
  sens, deux quand certains vont dans l'autre. Son bouton **+n** trace les flux
  un par un dans ce graphe, et le bouton **−** sur le premier d'entre eux les
  regroupe. Sélectionnez-le pour voir tous ses flux dans le panneau de droite,
  où une ligne ouvre un flux.
- Une **route** dit comment les flux circulent (une navette, une tournée
  hebdomadaire). Il est tracé par ses tronçons, un lien par paire d'arrêts
  consécutifs ; sélectionner un tronçon sélectionne la route. Ses arrêts, son
  horaire et ses délais se modifient dans le panneau de droite.
- Créez une route en déposant un **mode** de la palette des types sur un
  acteur : la route commence par un arrêt là. Sélectionnez d'abord plusieurs
  acteurs (Ctrl-clic, dans l'ordre) et déposez sur l'un d'eux pour créer une
  tournée qui les dessert. Déposez une route de la palette d'entités sur un
  acteur pour lui ajouter un arrêt.
- Déposez un article sur un lien pour créer un flux qui le porte entre les
  mêmes acteurs, sur la route pour un tronçon. Déposez un mode sur un
  lien groupé pour mettre tous ses flux sur une nouvelle route.
- Sur un lien groupé, **Transformer en route** (panneau ou clic droit) met tous
  ses flux sur une nouvelle route, et **Mettre sur une route** les fait passer par
  une route existante du même domaine. Supprimer une ligne du tableau des flux
  d'une route, ou **Retirer ce flux de sa route** sur un flux déplié, retire le
  flux de la route et le conserve.

Voir [[scflow/concepts]] pour le sens des acteurs, flux, articles et périmètres.
