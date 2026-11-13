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

Voir [[scflow/concepts]] pour le sens des acteurs, flux, articles et périmètres.
