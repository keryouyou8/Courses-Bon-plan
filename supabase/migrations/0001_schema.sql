-- Schéma de « Courses & Bon Plan ».
--
-- Le dépôt est public : la clé anon est visible dans le bundle de l'app. Toute
-- la protection repose donc sur RLS. Chaque table porte un user_id et chaque
-- politique le compare a auth.uid(). Sans ça, les données seraient lisibles et
-- modifiables par n'importe qui.

create extension if not exists "pgcrypto";

-- Fiches produit mises en cache depuis Open Food Facts, plus les corrections
-- saisies a la main. On garde la date de récupération : une fiche vieillit.
create table if not exists public.produits (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  ean             text not null,
  nom             text not null,
  marque          text,
  nova            smallint check (nova between 1 and 4),
  nutriscore      char(1),
  proteines_100g  numeric(6, 2),
  halal           text check (halal in ('probable', 'a-verifier', 'exclu')),
  source          text not null default 'off',
  recupere_le     date not null default current_date,
  cree_le         timestamptz not null default now(),
  unique (user_id, ean)
);

-- Historique de prix. `provenance` dit d'ou vient le chiffre : c'est la regle
-- du projet, aucune valeur n'est stockée sans sa source.
create table if not exists public.prix (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  ean              text,
  libelle          text not null,
  magasin_osm_id   bigint,
  magasin_nom      text,
  montant_cents    integer not null check (montant_cents >= 0),
  devise           char(3) not null default 'EUR',
  quantite         numeric(10, 2),
  unite            text check (unite in ('g', 'ml', 'piece')),
  en_promotion     boolean not null default false,
  provenance       text not null check (provenance in ('open-prices', 'ticket', 'saisie')),
  ticket_id        uuid,
  releve_le        date not null default current_date,
  cree_le          timestamptz not null default now()
);
create index if not exists prix_user_ean_idx on public.prix (user_id, ean, releve_le desc);
create index if not exists prix_user_libelle_idx on public.prix (user_id, libelle, releve_le desc);

-- Portions cuisinées et rangées au congélateur ou au frais.
create table if not exists public.stock_congelo (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  recette_slug   text not null,
  titre          text not null,
  portions       integer not null check (portions >= 0),
  cuisine_le     date not null default current_date,
  a_consommer_avant date,
  congele        boolean not null default false,
  maj_le         timestamptz not null default now()
);

-- Liste de courses de la semaine. `coche` porte l'appui unique en magasin.
create table if not exists public.liste_courses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  semaine        date not null,
  article_id     text not null,
  nom            text not null,
  quantite_texte text,
  rayon          text,
  commerce       text,
  coche          boolean not null default false,
  coche_le       timestamptz,
  ordre          integer not null default 0,
  maj_le         timestamptz not null default now(),
  unique (user_id, semaine, article_id)
);

-- Commerces confirmés sur place : la carte OSM propose, l'utilisateur valide.
create table if not exists public.commerces_confirmes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  osm_id        bigint not null,
  osm_type      text not null check (osm_type in ('node', 'way', 'relation')),
  nom           text not null,
  favori        boolean not null default false,
  halal_confirme boolean,
  notes         text,
  confirme_le   date not null default current_date,
  unique (user_id, osm_type, osm_id)
);

-- RLS : chaque ligne n'appartient qu'a son propriétaire.
alter table public.produits            enable row level security;
alter table public.prix                enable row level security;
alter table public.stock_congelo       enable row level security;
alter table public.liste_courses       enable row level security;
alter table public.commerces_confirmes enable row level security;

do $$
declare t text;
begin
  foreach t in array array[
    'produits', 'prix', 'stock_congelo', 'liste_courses', 'commerces_confirmes'
  ] loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t || '_proprietaire', t
    );
  end loop;
end $$;

-- Photos de tickets de caisse. Bucket privé : mêmes règles que les tables.
insert into storage.buckets (id, name, public)
values ('tickets', 'tickets', false)
on conflict (id) do nothing;

create policy "tickets_proprietaire"
  on storage.objects for all to authenticated
  using (bucket_id = 'tickets' and owner = auth.uid())
  with check (bucket_id = 'tickets' and owner = auth.uid());
