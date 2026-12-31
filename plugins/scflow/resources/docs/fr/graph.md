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
- L'import d'un tableur montre un aperçu avec **Importer et placer dans le
  graphe**, proposé en premier quand le graphe est vide, et **Importer**, proposé
  en premier quand il montre déjà quelque chose. Le placement ajoute au graphe ce
  que l'import a créé, et une seule annulation le retire.
- Glissez d'un acteur vers un autre, quand **aucun ne montre d'item détenu**,
  pour créer une **route** entre eux : voir
  [Flux entre deux acteurs, et routes](#flux-entre-deux-acteurs-et-routes).
- Depuis ou vers un item détenu, ou avec une boîte d'acteur qui montre des items
  détenus, le même geste crée un flux. Un flux relie deux items détenus et porte
  toujours un item : le geste utilise un item des deux acteurs, et ne fait rien
  s'il n'y en a pas.
- Chaque changement est une étape d'annulation.

## Disposer et lire

- Déplacez un nœud pour le placer ; le bouton de disposition range les couloirs.
- Les couloirs suivent l'orientation du graphe. Un nouveau couloir horizontal
  mesure 1200 de long ; les couloirs horizontaux ont le même bord gauche et la
  même longueur, et un couloir qui grandit pousse ceux du dessous. Les couloirs
  d'un même groupe se touchent toujours.
- Un nouveau graphe a sa grille activée, avec des cases de 20.
- Un acteur ne contient jamais d'autres acteurs. Les acteurs qu'il a à
  l'intérieur forment son **intérieur**, montré sur une page à part : voir
  [[scflow-plugin/graph-pages]].
- Un acteur **s'ouvre** quand il transforme des items, ou quand vous y déposez un
  item : sa boîte montre alors chaque item qu'il détient et qu'un flux ou une
  transformation utilise. Un item déposé reste, même si rien ne l'utilise encore.
  Les autres acteurs restent des nœuds simples, et leurs flux les atteignent
  directement.
- Une boîte dessinée pour la première fois, ou affichée à nouveau, se lit le long
  des flux, dans le sens du graphe : ce qui entre, puis les transformations, puis
  ce qui sort. Les items sans lien prennent les places libres. Les autres nœuds
  ne bougent pas : le contenu descend s'il lui faut de la place, et dans un couloir
  étroit suivi d'un autre couloir, la chaîne passe à la ligne. Ce que vous ajoutez
  à une boîte déjà dessinée prend la première place libre.
- L'œil de la barre d'outils, ou **Afficher le contenu** dans les propriétés de l'acteur, masque et affiche ce contenu
  sur ce graphe. **Masquer le contenu** ferme sa boîte
  sur ce graphe : ses flux atteignent alors l'acteur, et ce que vous lui ajoutez
  ensuite n'est pas dessiné. **Afficher le contenu** dessine ses transformations
  et chaque item qu'il détient. Le modèle ne change pas, et les autres graphes
  gardent leur propre choix.
- Sélectionnez un nœud ou un lien pour modifier ses propriétés dans le panneau
  de droite. Un clic sur un nœud sélectionne un seul objet, et un produit dans un
  acteur montre aussi son item.
- Ce qui n'appartient qu'à ce graphe est sur l'onglet **Dans ce graphe**, à côté
  de **Propriétés** : la taille du texte d'un nœud (et l'affichage de l'intérieur
  d'un acteur), ainsi que le tracé d'un lien, la place de son libellé, la taille
  de son texte, la direction du coude, l'ordre parmi les liens parallèles, l'écart
  et la correction du placement. Le coude et la courbure se règlent en faisant
  glisser la poignée du lien.
- Le panneau d'un acteur montre son nom, son type, son périmètre et ses tags.
  Cochez **Détails** pour sa description, son lieu, ses items détenus et ses
  transformations.

## Palettes

Les deux palettes, **Types** et **Entités**, suivent le graphe actif : elles
listent ce qu'on peut y utiliser, dans les domaines qu'il affiche. Le graphe
d'un acteur ne liste ni acteur, ni périmètre, ni route, et seulement les items
des domaines de son type. Le graphe d'une route fait de même avec les domaines de
son type de route. Le graphe d'un produit ne liste ni route ni type de
périmètre. Un acteur, un item ou une route déjà dessiné porte un **✓**. Avec un
seul domaine visible, un nouveau type le prend. Sans graphe ouvert, les
palettes listent tout.

## La barre d'outils et le retrait

Un graphe a les boutons de son genre. **Retirer du graphe** (réseau seulement,
et la touche Suppr) enlève de ce graphe les acteurs, items ou couloirs
sélectionnés : le modèle les garde. **Supprimer du modèle** (corbeille) les
supprime partout, après confirmation ; sur le graphe d'un acteur, d'une route ou
d'un produit, la touche Suppr fait cela. **Réorganiser** dispose à nouveau le graphe.

**Les repères du graphe d'un acteur** disent d'où vient chaque item et où il
va : un autre acteur (son nom, ou un nombre et les noms ; un clic ouvre son
graphe), une source ou une demande, ou un manque en rouge quand rien ne le fait
entrer ou sortir. Quand un lien vers le contenu du graphe passerait à travers
eux, les repères se placent au-dessus ou au-dessous du niveau de leur item.

**Pour rediriger des flux**, glissez le repère d'un acteur ou d'une route sur un
autre item détenu du même item : tous les flux du repère y aboutissent alors, et
gardent leurs notes. Une seule annulation revient en arrière. Un flux que sa
route ne dessert plus la quitte.

Vous pouvez aussi **déplacer un bout d'un lien** : cliquez sur un lien qui
dessine des flux, puis glissez la poignée ronde proche d'un de ses bouts sur un
autre acteur, ou sur un item détenu du même item. Seul un nœud capable de
recevoir ce bout s'allume. Un lien groupé déplace tous ses flux. Un acteur qui ne
détient pas l'item se met à le détenir. Un lien trop court à l'écran ne montre
pas de poignée : zoomez.

**Les repères des routes** disent qu'un flux fait entrer un item détenu dans une
route, ou l'en fait sortir : le repère nomme la route, et un clic ouvre son
graphe. Sur le graphe d'un acteur, chacun de ces flux en a un. Sur le réseau, ils
sont dans la boîte d'un acteur quand la route n'est pas tracée.

## Domaines de flux

La barre d'outils d'un graphe a un bouton par domaine de flux du modèle :
**physique**, **information**, **financier**, **service**. Tous sont actifs au
départ ; désactivez-en un pour masquer ses flux et ses items détenus. Une
transformation reste tant qu'un de ses liens est affiché, un acteur sans rien
dans les domaines affichés est masqué, et les couloirs restent. Rien ne bouge :
seul un nouveau rangement du graphe dispose ce qui est affiché. Le choix est
enregistré avec chaque graphe. Le graphe d'un produit part du seul domaine de ses
items.

## Flux entre deux acteurs, et routes

- Les flux sans route d'**un même type de flux** entre deux acteurs sont tracés
  comme **un seul lien** (les flux sans type sont groupés par domaine). Il a une
  flèche quand ils vont tous dans un sens, deux quand certains vont dans l'autre.
  Sélectionnez-le pour voir tous ses flux dans le panneau de droite, où une ligne
  ouvre un flux. Un flux tracé entre deux boîtes d'items garde sa propre ligne.
- Il **manque sa route** à un flux entre deux acteurs qui n'en a pas : son
  libellé commence par **⚠**, et le panneau de son lien le dit.
- Une **route** dit comment les flux circulent (une navette, une tournée
  hebdomadaire). Elle est tracée par ses tronçons, un lien par paire d'arrêts
  consécutifs ; sélectionner un tronçon sélectionne la route. Son
  horaire se modifie dans le panneau de droite ; ses arrêts et ses flux sont ceux
  de son graphe. Une route dont
  tous les flux sont tracés depuis ou vers des items détenus est masquée : ses
  flux sont tracés entre eux.
- Glissez d'un acteur vers un autre, aucun ne montrant d'item détenu, pour créer
  une route avec ces deux arrêts. Elle prend le type de route sélectionné dans la
  palette des types, sinon celui qui partage un domaine avec les deux acteurs, ou
  celui que vous choisissez. Quand aucun type ne convient, ou par **Nouveau
  type…** à la fin de la liste, vous donnez le nom et le domaine d'un nouveau
  type. Des acteurs sans domaine commun ne sont pas reliés.
- Déposez un **type de route** sur le fond du réseau pour créer une route sans
  arrêt ni flux : son graphe s'ouvre.
- Créez une route en déposant un **type de route** de la palette des types sur un
  acteur : la route commence par un arrêt là. Sélectionnez d'abord plusieurs
  acteurs (Ctrl-clic, dans l'ordre) et déposez sur l'un d'eux pour créer une
  tournée qui les dessert. Déposez une route de la palette d'entités sur un
  acteur pour lui ajouter un arrêt.
- Déposez un item, ou un type d'item pour en créer un, sur un lien pour créer un flux qui le porte entre les
  mêmes acteurs, sur la route pour un tronçon, dont le type doit admettre le
  domaine de l'item. Déposez un type de route sur un
  lien groupé pour mettre tous ses flux sur une nouvelle route.
- Déposez une **route** de la palette d'entités sur un flux ou un lien groupé
  pour y mettre tous ses flux. Une route qui ne peut pas prendre l'un d'eux est
  refusée et n'en change aucun.
- Déposez un **type de flux** sur un lien pour le donner à ses flux. Tant qu'un
  type de flux est sélectionné dans la palette des types, un nouveau flux le
  prend. Un type d'un autre domaine est refusé, avec la raison.
- Un clic droit sur un lien groupé le **transforme en route**, et sur un flux
  qui passe par une route le **retire de la route** : le flux est conservé.

## Les transformations

Ce qui se passe à l'intérieur d'un acteur ou d'une route est une transformation.

- Glissez d'un de ses items détenus vers un autre : celui d'arrivée est ce que la
  transformation produit. Si une transformation le produit déjà, l'item de départ
  en devient une entrée de plus ; sinon une nouvelle est créée.
- Une transformation avec une seule entrée ou une seule sortie est dessinée par
  des flèches qui se rejoignent à une jonction ; avec une de chaque, une seule
  flèche. Avec plusieurs des deux côtés, c'est un nœud.
- Déposez sur la jonction pour ajouter une entrée, ou glissez depuis elle pour
  ajouter une sortie.
- Cliquez une flèche pour sélectionner sa transformation. **Suppr** retire
  l'entrée ou la sortie que la flèche dessine.
- **Afficher la transformation comme nœud** (barre d'outils, ou onglet **Dans ce
  graphe**) la dessine en nœud dans ce graphe seulement.
- Les propriétés d'une transformation listent ses entrées et ses sorties : vous
  pouvez en ajouter, en retirer, ou en déplacer une vers une autre
  transformation.
- **Aligner** (deux nœuds ou plus) et **Espacer régulièrement** (trois ou plus)
  rangent les nœuds sélectionnés.

## Le graphe d'une route

**Ouvrir** sur un tronçon sélectionné montre l'intérieur de la route : ce qu'elle
détient et transforme au milieu, et autour les acteurs de ses arrêts, **en
contour**, avec les seuls items détenus que la route touche.

- Glissez entre deux items détenus, dont un au moins dans une boîte d'acteur, pour
  créer un flux de la route. Entre deux items détenus de la route, le geste crée
  ou complète une transformation.
- Déposez un item hors de toute boîte pour que la route le détienne, ou sur une
  boîte pour que cet acteur le détienne. Un type de transformation se dépose hors
  des boîtes.
- Cliquez une boîte pour voir l'arrêt de son acteur : son rang, qui ordonne les
  arrêts, et ses heures de passage. Suppr sur une boîte retire l'acteur de la
  route, avec tous ses arrêts ; l'acteur reste dans le modèle.
- Déposez un acteur de la palette d'entités pour ajouter un arrêt à la fin de la
  route ; le graphe est alors rangé à nouveau.
- Cliquez dans le vide pour sélectionner la route. Sur le graphe d'un acteur ou
  d'un produit, le clic sélectionne l'acteur ou l'item.
- Changer le sens du flux range à nouveau le graphe.

## L'apparence des liens

- La couleur, le style de trait, le style de flèche et l'épaisseur d'un lien
  viennent de son **type de flux** ou de son **type de route** : sélectionnez le
  type dans la palette des types et modifiez-le. Les styles de tags s'ajoutent.
  La légende liste les types affichés, puis les tags.
- Un type de route a aussi une **icône**, affichée sur les cartes de ses routes
  et de ses types dans les palettes. Sans icône, ses domaines la donnent : un
  camion (physique), un serveur (information), un billet (financier) ou une
  poignée de main (service).
- Un lien est tracé à partir du modèle : il ne quitte un graphe qu'avec ses
  nœuds. Sur un lien, dans un graphe, vous ne modifiez que sa **géométrie** :
  tracé, coude (avec la poignée du lien), place du libellé, et la **correction du
  placement** (onglet **Dans ce graphe**), qui met un nœud au même niveau, à contre-sens ou
  plus loin.
- Les **réglages du graphe** (barre d'outils) montrent ou masquent les libellés
  des liens et les icônes des types de route, choisissent le domaine qui donne les niveaux
  du placement, et une **grille** sur laquelle les nœuds s'alignent.
- Un lien peut avoir son propre libellé : **Libellé**, dans l'onglet **Dans ce
  graphe**. Un flux n'a pas de nom : choisissez **Description** pour le nommer,
  avec la première ligne de sa description, raccourcie. Un lien qui représente
  plusieurs flux l'affiche quand ils ont tous la même.
- Un tronçon de route montre aussi l'**icône de son type de route**, celle
  choisie pour le type, sinon celle de ses domaines. Décidez pour un tronçon
  avec **Icône du type de route**, dans l'onglet **Dans ce graphe**. Des liens
  de route regroupés la montrent quand ils ont la même.
- **Ce que montrent les liens se choisit sur leur type**, pour tous les graphes :
  **Libellé des liens** sur le type de flux ou de route (par défaut le nom du
  type), et **Icône sur les liens** sur le type de route (affichée par défaut).
  Un graphe ne fait que suivre les types ou masquer : **Libellés des flux**,
  **Libellés des routes** et **Icônes des types de route** dans ses réglages. Un
  lien peut encore avoir son propre choix, même sur un graphe qui masque.

## Grouper par tag

Dans le panneau **Tags**, le bouton à côté d'un tag le fait grouper dans le
graphe actif, du réseau ou d'un acteur.

- Les nœuds d'un même périmètre, ou d'un même acteur, qui portent le tag sont
  dessinés dans une boîte. Un item détenu compte ses tags et ceux de son item.
  Un nœud avec plusieurs tags groupants va avec le tag marqué en premier.
- Un lien que tous les membres d'une boîte ont est dessiné une seule fois, vers
  la boîte : même sens, même type de flux, même type de route. Les autres liens
  restent sur les membres. Entre deux boîtes, il n'y a qu'un lien quand chaque
  membre de l'une est lié à chaque membre de l'autre ; sinon, un membre lié à
  tous les membres de l'autre boîte a un seul lien vers cette boîte.
- Un lien fusionné sélectionne, et supprime, tous ses flux. Changer son tracé
  (droit, taxi, courbe, automatique, sa poignée ou son formulaire) le change sur
  tous les liens qu'il représente, qui le gardent quand le tag ne groupe plus.
  Il est dessiné avec le tracé qu'ils partagent, automatique s'ils diffèrent.
- Faites glisser une boîte par son titre pour la déplacer avec ses membres.
- Grouper ne déplace rien : les acteurs placés ensuite vont à côté des autres
  membres, ceux déjà là restent en place, et deux boîtes peuvent se chevaucher
  jusqu'à ce que vous en déplaciez une.

## Le graphe d'un produit

Le bouton **Nouveau graphe d'un produit…** du panneau Documents demande un item
et crée son graphe : d'où vient le produit et où il va, à travers les flux, les
transformations. Les coproduits et les autres usages d'un
composant n'y sont pas. Les acteurs sont des boîtes autour de ce qu'ils
détiennent, l'intérieur d'un acteur dans sa boîte.

La liste de la barre choisit **Amont**, **Aval** ou les deux. La coupure se fait
là où le produit apparaît : où il est fabriqué, où une source l'apporte ou, à
défaut, où rien ne l'amène.

Un marqueur rouge signale ce qui manque : **Source manquante** pour un produit
détenu sans entrée, **Destination manquante** sans sortie. Il disparaît quand le
modèle dit d'où vient le produit ou où il va : un flux, une transformation, ou
une source ou une demande déclarée, dessinée en gris.

Chaque source et chaque demande déclarée a son marqueur gris : plusieurs sur un
même item détenu se voient côte à côte. Cliquez un marqueur gris pour ouvrir les
propriétés de **celle-là** (tags et description) ; Suppr la supprime, et
**Annuler** la rétablit. Un clic sur un marqueur rouge sélectionne l'item détenu.
On en ajoute depuis les propriétés d'un item détenu, dans n'importe quel graphe,
avec les boutons de **Hors du réseau** ; chaque appui sur **Ajouter** en déclare
une de plus, et le nombre entre parenthèses compte celles qui existent.

Un produit sélectionné chez un acteur, dans n'importe quel graphe, **Ouvrir**
(la loupe) ouvre le graphe de ce produit, ou revient à celui qui existe.

Son contenu et sa disposition suivent le modèle : on modifie le modèle, pas ce
dessin, dont les nœuds ne se déplacent pas.

**Ajouter un produit** et **Retirer un produit** changent les items que suit le
graphe. **Masquer le contenu** ferme sur place la boîte d'un acteur.

## Avec l'assistant

- L'assistant IA modifie l'apparence des types et des tags, la lecture d'un
  graphe (orientations, libellés, domaine principal, grille) et
  ce qu'il montre. Il ne fixe pas de coordonnées et ne courbe pas les liens :
  cela reste entre vos mains.
- Demandez-lui de réorganiser un graphe, ou de placer un acteur au-dessus ou à
  côté d'un autre : il refait la disposition en colonnes et en lignes, chaque
  acteur dans le couloir de son périmètre. Les nœuds placés à la main se déplacent ;
  annuler les remet en place.
- Un flux qu'il crée entre deux acteurs reçoit une **route** : une route qui les
  dessert déjà, ou une nouvelle. Après ses modifications, il liste les flux
  auxquels il manque encore une route et propose de la leur donner. Demandez-lui
  de ne pas créer de route pour garder des flux sans route.
- Demandez-lui ce qu'une route détient en transit (un stock dans un camion, une
  file d'attente) ou transforme. Sur le graphe d'une route, vos demandes portent
  sur cette route.

Les pages, les nœuds de périmètre, les intérieurs et les exemples sont dans
[[scflow-plugin/graph-pages]].
Voir [[scflow/concepts]] pour le sens des acteurs, flux, items et périmètres.
