var e=`---
id: scflow/assistant
title: Interroger l'assistant d'aide
summary: Demander à l'assistant d'aide IA comment faire quelque chose ; il lit la documentation et les commandes de l'application.
kind: how-to
audience: user
locale: fr
context: []
uses: []
generated: false
---
# Interroger l'assistant d'aide

Appuyez sur **Ctrl+Maj+H** (**Cmd+Maj+H** sur Mac) ou exécutez **Aide : comment faire… ?** pour ouvrir l'assistant d'aide dans la barre latérale gauche, puis posez votre question avec vos propres mots.

- L'assistant lit les rubriques de documentation et les commandes, panneaux et réglages réellement installés avant de répondre.
- Il peut exécuter une commande pour vous, mais demande d'abord votre accord.
- Le **mode automatique**, le bouton éclair à côté de la zone de question, applique toutes les modifications sans demander, suppressions comprises ; vous pouvez toujours les annuler. Il est désactivé à chaque démarrage de l'application.
- Il faut une clé d'API et un modèle dans Réglages › Support IA. Sans cela, utilisez les rubriques d'aide (**F1**) : [[scflow/help]].
- Un **Modèle puissant** peut y être ajouté à côté du **Modèle rapide** : le rapide répond d'abord, et le puissant prend le relais pour la suite de la demande quand le rapide échoue (une courte note en italique le signale). Le bouton cerveau à côté de la zone de question interroge le modèle puissant dès le départ.

Voir aussi : [[scflow/commands]].
`;export{e as default};