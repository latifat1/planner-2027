@AGENTS.md

# Planner 2027

Application web de planification personnelle : vision board, calendrier mensuel et
hebdomadaire, to-do listes, rappels personnalisés (dont un « rappel insistant » qui
escalade : notification → WhatsApp/SMS → appel).

## Stack

- **Next.js 16** (App Router, `src/`), TypeScript, React 19
  - Le middleware s'appelle désormais **`proxy`** : `src/proxy.ts` (runtime Node.js).
  - `cacheComponents: true` : toute lecture de données runtime (`cookies()`, Supabase
    côté serveur) doit être dans un composant enveloppé par `<Suspense>`.
  - **Règle « Blocking Route » / `Date.now()`** : tout Server Component qui appelle
    Supabase côté serveur (`createClient()` de `@/lib/supabase/server`, `getClaims()`,
    requêtes) ou utilise `Date.now()`, `new Date()`, `Math.random()`,
    `crypto.randomUUID()` doit commencer par `await connection()` (`import { connection }
    from "next/server"`), **avant** tout autre code, et rester sous une frontière
    `<Suspense>`. Raison : `getClaims()` lit `Date.now()` en interne pour vérifier
    l'expiration du jeton. Exemple : `Greeting` dans `src/app/(app)/accueil/page.tsx`.
    Non nécessaire dans les Server Actions, Route Handlers et le proxy.
- **Tailwind CSS v4** : pas de `tailwind.config`, le thème est déclaré via `@theme`
  dans `src/app/globals.css`.
- **Supabase** (PostgreSQL, Auth, Storage) via `@supabase/ssr`
  - Client navigateur : `src/lib/supabase/client.ts`
  - Client serveur : `src/lib/supabase/server.ts` (un client par requête)
  - Rafraîchissement de session + protection des routes : `src/lib/supabase/proxy.ts`
  - Migrations SQL : `supabase/migrations/`
  - Types : `src/types/database.ts` (à régénérer avec `supabase gen types typescript`)
- Hébergement : **Vercel**
- Variables d'env : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  (`.env.local`, modèle dans `.env.example`). La clé `service_role` ne doit jamais
  être exposée au client (pas de préfixe `NEXT_PUBLIC_`).

## Routes

- Publiques : `/`, `/connexion`, `/inscription`
- Tout le reste est protégé (redirection vers `/connexion?next=…`)
- Groupes : `src/app/(auth)/` (pages publiques d'authentification),
  `src/app/(app)/` (pages protégées)

## Données (résumé)

Toutes les tables ont la RLS activée : chaque utilisatrice ne voit que ses données
(`user_id = auth.uid()`).

- `profiles` (1–1 avec `auth.users`, créé par trigger à l'inscription ; contient
  `timezone`, défaut `Africa/Abidjan`)
- `goals`, `vision_items`, `tasks`, `reminders`
- `reminders.schedule` (jsonb) : `{ "type": "once"|"daily"|"weekly", "at"?, "time"?, "days"? }`
  — **sans fuseau** : on utilise `profiles.timezone`.
- `reminder_deliveries` : lecture seule côté client ; les écritures (envoi, escalade,
  `opened_at`) se font côté serveur avec la clé service role.
- Storage : buckets privés `avatars` et `vision`, fichiers rangés sous `{user_id}/…`,
  affichage via URLs signées.

## Identité visuelle

Tokens Tailwind (noms en anglais) :

| Token | Valeur | Usage |
|---|---|---|
| `cream` | `#FBF7F1` | fond de page |
| `ink` | `#1F2A2E` | texte principal |
| `stone` | `#5B6468` | texte secondaire |
| `sand` | `#F3ECE2` | surfaces, cartes |
| `line` | `#E6DED2` | bordures |
| `clay` | `#C2562F` | accent (boutons, focus) |
| `clay-dark` | `#9E3F1E` | texte accent (contraste suffisant sur fond clair) |
| `sage` | `#2F6B5A` | vert (succès, catégorie perso) |
| `ocean` | `#3A5BA0` | bleu (info, catégorie travail) |

- Polices : `font-display` = Fraunces (titres), `font-sans` = Inter (texte), via `next/font/google`
- Arrondis : `rounded-card` (20px), `rounded-field` (14px) ; boutons `rounded-full` (pilule)
- **Maquettes de référence** : `docs/maquette/` (accueil, janvier, semaine, vision-board,
  rappels). Chaque écran doit suivre fidèlement sa maquette — les consulter avant de coder une page.

## Conventions

- **Code en anglais** (noms de variables, fonctions, colonnes SQL, tokens) ;
  **interface en français** (textes, messages d'erreur, URLs des pages).
- Composants réutilisables dans `src/components/` (`ui/` pour les primitives).
- Mutations via Server Actions ; valider côté serveur, ne jamais faire confiance au client.
- Côté serveur, vérifier l'utilisatrice avec `supabase.auth.getClaims()` (ou `getUser()`),
  jamais `getSession()` seul.
- Ne pas committer sans demander.
