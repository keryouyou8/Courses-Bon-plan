# Veille open source : ce qu'on réutilise, ce qu'on écarte

Objectif de cette note : justifier chaque brique. Le projet part d'une consigne
explicite — chercher, comparer et fusionner l'existant plutôt que réinventer.
Elle s'applique aussi en creux : ne pas *utiliser* un projet mûr quand il ne
répond pas au besoin coûte moins cher que de l'héberger pour rien.

## Le besoin, en une phrase

Une personne seule, 18e arrondissement de Paris, halal, budget serré, deux
heures de cuisine par semaine, pas d'aliment ultra-transformé, usage depuis le
téléphone.

Aucune des quatre applications de référence ne sait faire *l'une* de ces
contraintes. C'est ce constat qui décide de l'architecture.

## Les gestionnaires de recettes existants

| Projet | Licence | Pile | Verdict |
|---|---|---|---|
| [Mealie](https://github.com/mealie-recipes/mealie) (≈13 k ★) | AGPL-3.0 | Python/FastAPI + Vue, Docker | **Écarté comme socle.** Impose d'héberger un serveur applicatif complet, en continu, pour un seul utilisateur. Retenu comme **cible d'export** : son API REST accepte des recettes, la porte de sortie reste ouverte. |
| [Tandoor](https://github.com/TandoorRecipes/recipes) (≈8,5 k ★) | AGPL-3.0 + *commons clause* | Django + Vue 3 | **Écarté.** Le plus riche fonctionnellement, mais aussi le plus lourd, et sa clause additionnelle brouille les conditions de réutilisation. |
| [KitchenOwl](https://github.com/TomBursch/kitchenowl) | AGPL-3.0 | Flutter + Flask | **Écarté.** Sa vraie force est la liste partagée entre plusieurs personnes d'un foyer. À une personne, on paie la complexité sans toucher le bénéfice. |
| [Grocy](https://github.com/grocy/grocy) | MIT | PHP | **Écarté.** C'est un ERP domestique — stocks, corvées, dates de péremption de toute la maison. Le recouvrement avec le besoin est mince. |

Un point commun décisif : les quatre supposent un serveur allumé en permanence.
Pour un usage personnel a budget serré, c'est une dépense mensuelle et une
maintenance récurrente en échange de fonctions qui ne couvrent ni le halal, ni
le NOVA, ni les prix locaux, ni l'ordonnancement d'une session de deux heures.

### Et un comparateur de prix français ?

Recherche infructueuse : **il n'existe pas** de projet open source sérieux
agrégeant les prix des enseignes françaises. Les projets trouvés sous ce nom
sont des exercices d'école ou du *scraping* abandonné. Open Prices est donc le
seul substitut crédible — et il a l'avantage d'être alimenté par des preuves
photographiques plutôt que par du *scraping* fragile et juridiquement gris.

## Ce qui est réellement fusionné dans le projet

| Brique | Licence | Ce qu'elle fait ici |
|---|---|---|
| **[`@tmlmt/cooklang-parser`](https://github.com/tmlmt/cooklang-parser)** | MIT | Le format des recettes. Fournit `Recipe` (analyse + mise à l'échelle), `ShoppingList` (agrégation multi-recettes) et `CategoryConfig` (regroupement par rayon). Plusieurs centaines de lignes qu'on n'écrit pas. L'implémentation de référence [`cooklang-rs`](https://github.com/cooklang/cooklang-rs) (MIT) a été écartée : elle passe par WebAssembly, inutile ici. |
| **[OpenStreetMap / Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API)** | ODbL | Les commerces réellement présents autour du 35 rue Championnet, avec les étiquettes `diet:halal`, `organic`, `opening_hours`. |
| **[Open Prices](https://github.com/openfoodfacts/open-prices)** | AGPL / données ODbL | Les prix relevés par la communauté, avec photo de l'étiquette. Filtres confirmés dans le code source du projet (`open_prices/api/prices/filters.py`) : `product_code`, `location_osm_id`, `category_tag`, `price__lte`, `date__gte`, `order_by`. |
| **[Open Food Facts](https://world.openfoodfacts.org/data)** | ODbL | `nova_group`, `nutriscore_grade`, `proteins_100g`, `ingredients_analysis_tags`. |
| **[CIQUAL](https://ciqual.anses.fr) (ANSES)** | Licence Ouverte | Composition des aliments bruts, que les codes-barres ne couvrent pas. |
| **[Ville de Paris — données ouvertes](https://opendata.paris.fr)** | Licence Ouverte | Marchés découverts : emplacements, jours, horaires. |

### La charnière : l'identifiant OSM

C'est le point qui rend le projet possible sans *scraping*, sans clé d'API et
sans compte :

> **Open Prices rattache chaque prix a un magasin par son identifiant
> OpenStreetMap — exactement l'identifiant que renvoie Overpass.**

« Quels commerces autour de chez moi » et « combien ça coûte » deviennent donc
une seule requête jointe sur la même clé. Sans cette correspondance, il aurait
fallu rapprocher des noms d'enseignes à la main, ce qui n'aurait jamais tenu.

## Ce que le projet ajoute, et que personne ne fournit

1. **Le classement € / 100 g de protéines.** Ni Mealie, ni Tandoor, ni
   KitchenOwl, ni Grocy ne le calculent. C'est pourtant la seule métrique qui
   répond à « protéiné » et « budget serré » en même temps.
2. **L'ordonnanceur de session.** Les autres proposent un calendrier de repas.
   Ici, on résout un ordonnancement sous contrainte de ressources : le four et
   ses niveaux, les feux, une seule paire de mains, et un budget de 120 minutes.
   Les cuissons passives libèrent les mains, et l'algorithme y case les gestes.
3. **Les filtres durs.** Halal via `diet:halal` et l'analyse des ingrédients ;
   anti-ultra-transformé via `nova_group === 4`. Des règles binaires adossées a
   des classifications publiées, pas un curseur « healthy ».
4. **La fenêtre d'achat.** Le créneau de fin de marché, propre a l'adresse, que
   nulle application générique ne porte.

## La règle qui traverse tout : aucun chiffre sans source

Chaque valeur affichée porte une provenance typée (`src/lib/provenance.ts`) :
Open Prices, Open Food Facts, CIQUAL, ticket de caisse, relevé a la main, ou
`inconnu`. Le composant `<Chiffre>` est le seul autorisé à afficher un nombre,
et il affiche la source avec.

Conséquence assumée : **l'application démarre avec la colonne prix vide.** Elle
se remplit au fil des relevés. Un prix inventé serait faux à Paris 18e, et
fausserait le classement, donc la liste de courses, donc le budget.

Une exception est signalée telle quelle : les teneurs en protéines de
`data/proteines-ciqual.json` ont été **transcrites et non téléchargées** — le
réseau de l'environnement de développement bloque l'ANSES. Chaque entrée porte
`verifie: false`, l'interface affiche « CIQUAL · à vérifier », et
`scripts/verifie-proteines.ts` permet de les recouper avec Open Food Facts.

## Licences

Le projet est sous MIT. Il n'incorpore aucun code AGPL : Mealie, Tandoor,
KitchenOwl et Open Prices ne sont pas embarqués — seules leurs **API publiques**
sont appelées, ce que leur licence n'entrave pas. Les données OpenStreetMap et
Open Food Facts sont sous ODbL : l'attribution figure dans l'interface, aux
endroits ou elles servent.
