# Courses & Bon Plan

Application personnelle de courses et de *batch cooking*, pour une personne, au
35 rue Championnet (Paris 18e). Halal, budget serré, sans aliment
ultra-transformé, deux heures de cuisine par semaine.

C'est une **PWA installable** : elle s'ouvre depuis l'écran d'accueil du
téléphone et fonctionne sans réseau, y compris au sous-sol d'un supermarché.

## Ce qu'elle fait

| Écran | Ce qu'on y fait |
|---|---|
| **Courses** | La liste, préparée automatiquement depuis le menu de la semaine. Un appui pleine largeur pour retirer ce qui est dans le caddie, annulation possible. Deux modes : **tournée** (primeur, boucherie, supermarché) ou **un seul magasin**, qui range la liste dans l'ordre des rayons. Signale les produits hors saison avec leur remplaçant, et les viandes qui ne sont pas halal dans une grande surface. |
| **Session** | La séance de *batch cooking* minutée : les cuissons tournent en parallele, les gestes se glissent dans les fenêtres passives. Si ça déborde des deux heures, l'app retire une recette **et dit laquelle et pourquoi**. |
| **Bons plans** | *Quand* acheter (jours de marché, créneau de fin de marché), *où* (commerces OpenStreetMap autour de chez soi, sur carte), et *quoi en priorité* (classement € / 100 g de protéines). |
| **Recettes** | Douze recettes, dont quatre goûters protéinés. Cocher une recette met a jour le planning **et** la liste. |
| **Congélo** | Les portions produites, décomptées en un appui. |
| **Ajouter** | Scan de code-barres en rayon, code-barres tapé, lien produit partagé depuis un site marchand, ou photo d'un ticket de caisse. |

## Le principe : aucun chiffre sans source

Chaque valeur affichée porte sa provenance — Open Prices, Open Food Facts,
CIQUAL, un ticket de caisse, un relevé à la main, ou « à renseigner ». Aucun
prix n'est estimé.

**L'application démarre donc avec la colonne prix vide.** Elle se remplit en
scannant, en photographiant des tickets, ou depuis Open Prices. C'est délibéré :
un prix deviné serait faux, et fausserait tout ce qui en dépend.

Le budget suit la même règle, par paliers de **couverture** — la part des
articles dont on connaît le prix :

| Couverture | Ce que l'app affiche |
|---|---|
| moins de 50 % | aucun total, et une invitation à photographier le ticket |
| 50 à 90 % | un total partiel, avec le nombre de lignes non chiffrées |
| plus de 90 % | le total, et la comparaison au budget visé |

C'est la différence assumée avec les applications payantes du même genre :
elles achètent une base de prix des enseignes et donnent un montant approché dès
le premier passage. Ici le montant est vide au premier passage, et juste au
troisième — parce qu'il vient de tes tickets.

## Démarrer

```bash
npm install
npm run dev          # développement
npm run build        # build de production dans dist/
npm test             # 129 tests
npm run apercu       # affiche le planning de la session dans le terminal
```

### Configuration (facultative)

Sans configuration, tout reste dans le téléphone (IndexedDB) et l'app est
pleinement fonctionnelle. Pour retrouver ses données sur un autre appareil :

```bash
cp .env.example .env.local   # puis renseigner depuis Supabase > Project Settings > API
```

| Variable | Rôle |
|---|---|
| `VITE_SUPABASE_URL` | URL du projet Supabase |
| `VITE_SUPABASE_ANON_KEY` | Clé publique `anon` |

Le dépôt étant public, la clé `anon` est visible dans le bundle : la protection
repose entièrement sur RLS, donc sur un utilisateur identifié. D'ou une
connexion par **lien magique, une seule fois par appareil**.

```bash
supabase db push                          # applique supabase/migrations/
supabase functions deploy extraire-ean    # extraction d'un code-barres depuis une URL
```

### Publication

Cloudflare Pages, en connectant le dépôt :

- commande de build : `npm run build`
- dossier de sortie : `dist`
- variables d'environnement : les deux `VITE_*` ci-dessus

`public/_redirects` renvoie déja toutes les routes vers `index.html`.

## Conventions du dépôt

### Les recettes sont du texte

`recipes/*.cook`, au format [Cooklang](https://cooklang.org). Elles se lisent
sans l'application et se corrigent dans n'importe quel éditeur. Trois
conventions propres au projet, exploitées par l'ordonnanceur :

| Écriture | Sens |
|---|---|
| `#four{180}` | le four, avec sa température |
| `~four{40%min}`, `~repos{10%min}` | minuteur **nommé** = étape passive, les mains sont libres |
| `~{6%min}` | minuteur anonyme = étape active, les mains sont prises |

Les métadonnées `conservation`, `congelation`, `pourquoi` et `courses` sont
relues directement depuis le *frontmatter* : le parser Cooklang ne conserve que
les clés qu'il connaît.

Une recette ne déclare **jamais** son coût ni ses macros : ils se calculent
depuis les ingrédients et les prix relevés. Un test le vérifie.

### Le matériel de cuisine est une donnée

`data/materiel.json` décrit le four, ses niveaux et le nombre de feux. Il porte
`aConfirmer: true` : les valeurs sont des hypothèses, et l'app le dit tant
qu'elles n'ont pas été corrigées.

## Sources de données

OpenStreetMap et Open Food Facts (ODbL), Open Prices (ODbL), CIQUAL de l'ANSES
et données ouvertes de la Ville de Paris (Licence Ouverte). Le détail du
raisonnement — pourquoi ces briques, et pourquoi pas Mealie, Tandoor,
KitchenOwl ou Grocy — est dans [`docs/veille-open-source.md`](docs/veille-open-source.md).

## Limite connue

Les appels a Overpass, Open Food Facts, Open Prices et Nominatim n'ont **pas**
pu être testés en conditions réelles : le réseau de l'environnement de
développement les bloque. Ils sont couverts par des tests sur données figées, et
l'application affiche un avertissement explicite quand une source est
injoignable — sans jamais inventer de valeur de repli. Le premier lancement sur
téléphone reste l'étape de validation.

## Licence

MIT.
