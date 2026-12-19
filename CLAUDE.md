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
  - Migrations SQL : `supabase/migrations/`, appliquées avec la CLI (`npm run db:check`
    pour voir ce qui partira, puis `npm run db:push`). Projet lié une fois avec
    `npx supabase link <ref>` (celui de `NEXT_PUBLIC_SUPABASE_URL`).
    **La CLI (v3) vise la base locale (Docker) par défaut** : toute commande sur la base
    du projet prend `--remote` (`migration list --remote`, `db push --remote`), comme
    les scripts `db:*`. Config CLI : `supabase/config.jsonc`.
  - Un module qui importe `@/lib/supabase/server` (ou `profile`, `vision`…) ne doit
    jamais être importé par un composant client, sauf en `import type`.
  - Types : `src/types/database.ts` (à régénérer avec `supabase gen types typescript`)
- Hébergement : **Vercel** (voir « Déploiement »)
- Variables d'env : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `APP_URL`
  (`.env.local`, modèle dans `.env.example`). La clé `service_role` ne doit jamais
  être exposée au client (pas de préfixe `NEXT_PUBLIC_`).

## Routes

- Publiques : `/`, `/connexion`, `/inscription`, et `/r/<token>` (lien « Ouvrir mon planner »
  des e-mails : marque `opened_at` puis redirige ; préfixes publics dans `PUBLIC_PREFIXES`,
  `src/lib/supabase/proxy.ts`)
- Tout le reste est protégé (redirection vers `/connexion?next=…`)
- Groupes : `src/app/(auth)/` (pages publiques d'authentification),
  `src/app/(app)/` (pages protégées)
- **Mots de passe** (nouveaux seulement : inscription, et changement s'il est ajouté) : règles dans
  `src/lib/password.ts` (module pur, testé) — 10 caractères min. (72 octets max.), une minuscule
  a–z, une majuscule A–Z, un chiffre, refus des mots évidents (planner, 2027, password,
  motdepasse) et de l'adresse e-mail. Vérifiées dans le formulaire **et** dans la Server Action
  `signUp`. **Jamais à la connexion** : les comptes existants gardent leur ancien mot de passe.
  Champ `PasswordField` (`src/components/ui/`) : afficher / masquer, et avec `withStrength`,
  indicateur faible / moyen / solide (`role="meter"`) et messages précis. Supabase Auth doit
  rester aligné : longueur min. 10, « Lowercase, uppercase letters and digits ».

## Données (résumé)

Toutes les tables ont la RLS activée : chaque utilisatrice ne voit que ses données
(`user_id = auth.uid()`).

- `profiles` (1–1 avec `auth.users`, créé par trigger à l'inscription ; contient
  `timezone`, défaut `Africa/Abidjan`, et les préférences de thème `theme`, `theme_dark`, `follow_system`)
- `goals`, `vision_items`, `tasks`, `reminders`
- **Progression des objectifs automatique** : tâches liées cochées / tâches liées
  (`tasks.goal_id`), calculée par la vue `goal_progress` (`security_invoker`, RLS respectée),
  lue via `getGoalProgress()` (`src/lib/goal-progress.ts`, serveur). `goals.progress` est
  obsolète : ne plus l'écrire ni l'afficher. Côté client, `<GoalProgressProvider>` +
  `GoalProgressBar` / `GoalPercent` (`src/components/goals/GoalProgress.tsx`) ; cocher une
  tâche liée appelle `bump()` **hors** de `startTransition` (sinon l'affichage attend la fin
  de l'action), le serveur confirme au `refresh()`.
- `reminders.schedule` (jsonb) : `once` (`at`), `daily` (`time`), `weekly` (`time`, `days` ISO 1–7),
  `monthly` (`time`, `day` 1–28 ou `"last"`) — **sans fuseau** : on utilise `profiles.timezone`.
  Calculs et libellés dans `src/lib/reminder-schedule.ts` (module pur, testé : `npm test`).
  `next_run_at` est recalculé côté serveur (`nextRunAt()`) à chaque création / modification /
  réactivation, null si inactif. `reminders.color` = couleurs des tuiles.
- Réglages du rappel insistant dans `profiles` : `insistent_enabled`, `sms_delay_min` (5/10/15),
  `call_delay_min` (15/30/60), `quiet_start`/`quiet_end`, `max_calls_per_day` (0–5), `phone`
  (format international, non vérifié), `whatsapp_consent` + `whatsapp_consent_at` (accord
  daté, effacé si le numéro change ; **sans accord, jamais de WhatsApp**), `is_test_account`.
- `reminder_deliveries` : lecture seule côté client ; les écritures (envoi, escalade,
  `opened_at`) se font côté serveur avec la clé service role. `status` : `pending`, `sent`,
  `failed`, `skipped` (raison dans `error`), `uncertain` (envoi interrompu après l'appel au
  fournisseur : **jamais renvoyé**). Une ligne par occurrence et canal (`scheduled_for`,
  index unique hors tests) ; `open_token` pour le lien ; `is_test` pour le bouton de test.

- Calendrier : `events` (dates importantes : titre, date, heure optionnelle, couleur,
  note), `month_goals` (5 max par mois, limite garantie par un trigger), `month_reviews`
  (un bilan par mois, `unique (user_id, month)`). `month` = 1er jour du mois.
- Étiquettes de jour : `day_labels` (8 max, trigger ; nom 1–20 car. ; couleur `tile-*`) et
  `day_marks` (une par jour, clé `(user_id, date)`, supprimées avec leur étiquette). Étiquettes
  par défaut créées une seule fois par `ensure_default_day_labels()` (drapeau
  `profiles.day_labels_seeded`), appelée par `getDayLabels()` (`src/lib/day-labels-data.ts`).
  Affichage : teinte `LABEL_TINT` (toujours sur `surface`) + bande `LABEL_SOLID`
  (`src/lib/day-labels.ts`, contraste testé dans tous les thèmes). UI client :
  `src/components/day-labels/DayLabels.tsx` (menu clic droit / appui long, légende-filtre, gestion).
- Semaine : `week_priorities` (Top 3, `week_start` = lundi, `position` 1–3), `habits`
  (6 actives max, trigger), `habit_logs` (un par habitude et par jour). Semaines ISO dans
  l'URL (`/semaine?semaine=2027-W01`), calculs dans `src/lib/week.ts`.
- Tâches : `tasks.due_date` null = « À planifier ». Mutations partagées dans
  `src/app/(app)/task-actions.ts` (accueil, calendrier, semaine).
- `vision_items` : positions en **pourcentages** d'une toile 16:9 (`pos_x`, `pos_y`,
  `width`, `height`, min 10 % × 12 %), `z_index` pour l'empilement.
- Storage : buckets privés `avatars` et `vision`, fichiers rangés sous `{user_id}/…`,
  affichage via URLs signées.

## Envoi des rappels (étape 8)

- **Supabase Cron** (pg_cron + pg_net) appelle chaque minute l'Edge Function
  `supabase/functions/send-reminders` (en-tête `x-cron-secret`). URL et secret dans le **Vault**
  (`send_reminders_url`, `send_reminders_secret`) ; le cron ne fait rien sans eux.
- La fonction réserve les rappels dus (`claim_due_reminders`, `for update skip locked`,
  `locked_until`), envoie par canal via **Brevo** (`src/lib/brevo.ts`), puis recalcule
  `next_run_at` (un `once` est désactivé). Échec → 2 nouvelles tentatives max (2 puis 10 min,
  `retry_count`). Logique pure et testée dans `src/lib/reminder-dispatch.ts` ; accès base dans
  `src/lib/reminder-store.ts` ; gabarit e-mail dans `src/lib/reminder-email.ts`.
- **Compte de test** : jamais de vrai e-mail. `profiles.is_test_account` (posé par
  `npm run seed:test`) et les domaines réservés (example.com, .test…) → `skipped`,
  raison « adresse de test », cron compris.
- **WhatsApp** préparé mais inactif tant que `BREVO_WHATSAPP_SENDER` /
  `BREVO_WHATSAPP_TEMPLATE_ID` manquent. Le canal « Notification » (push) n'est pas encore envoyé.
- **Code partagé** : la fonction (Deno) importe des copies de modules purs dans
  `supabase/functions/_shared/`. Après toute modification de ces fichiers
  (`EDGE_SHARED_FILES`, `scripts/sync-edge-shared.mjs`) : `npm run edge:sync`
  (`src/lib/edge-shared.test.ts` échoue si les copies diffèrent), puis redéployer.
- Secrets de la fonction : `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`,
  `APP_URL`, `CRON_SECRET` (`npx supabase secrets set --remote=<ref> …` ; `--project-ref` est
  déprécié). Déploiement :
  `npx supabase functions deploy send-reminders --remote=<ref> --no-verify-jwt --use-api`.
- `APP_URL` (aussi dans `.env.local` et sur Vercel) : base des liens des e-mails, jamais en dur.
- Bouton « M'envoyer un rappel test » sur `/rappels`, en développement uniquement
  (`sendTestReminder`, 5 par heure max).
- Ne jamais afficher ni journaliser les clés Brevo.

## Déploiement (Vercel)

- Chaque push sur `main` est déployé par Vercel (projet importé depuis GitHub, réglages
  Next.js par défaut). `npm run build` doit passer avant de pousser.
- Variables Vercel (Production) : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
  `APP_URL` (= URL de production). **Les clés Brevo ne vont pas dans Vercel** : seule l'Edge
  Function les lit (secrets Supabase). La clé `service_role` non plus.
- Secret `APP_URL` de l'Edge Function = URL de production
  (`npx supabase secrets set --remote=<ref> APP_URL="https://…"`). Le bouton de test local
  continue d'envoyer des liens localhost (adresses locales acceptées par `isAllowedAppUrl`).
- Supabase Auth → URL Configuration : Site URL = URL de production ; Redirect URLs =
  `<prod>/auth/confirmation`, `http://localhost:3000/auth/confirmation`,
  `http://10.10.10.16:3000/auth/confirmation`.
- `allowedDevOrigins` n'existe qu'en `next dev` (`next.config.ts`, `PHASE_DEVELOPMENT_SERVER`).
- e2e contre le site déployé : `E2E_BASE_URL=https://… npm run test:e2e` (le bouton de test
  doit y être absent ; `E2E_PRODUCTION=1` pour un `next start` local).

### Avant ouverture au public (à faire)

- [ ] Réactiver la confirmation par e-mail dans Supabase Auth (Authentication → Sign In /
  Providers → Email → « Confirm email »).
- [ ] Brancher Brevo en SMTP pour les e-mails d'authentification (Authentication → Emails →
  SMTP Settings) : l'envoi intégré de Supabase est limité à quelques e-mails par heure.

## Identité visuelle

Tokens **sémantiques** Tailwind (noms en anglais), déclarés dans `src/app/globals.css`.
**Jamais de couleur brute dans un composant** (ni `#hex`, ni `bg-white`, ni l'ancienne palette
cream/ink/clay…) : seul le blanc littéral reste permis pour du texte posé sur une photo ou une tuile.

| Token | Terracotta | Usage |
|---|---|---|
| `background` | `#FBF7F1` | fond de page |
| `surface` / `surface-muted` | `#FFFFFF` / `#F3ECE2` | cartes, champs / surfaces secondaires |
| `border` | `#E6DED2` | bordures |
| `text` / `text-muted` | `#1F2A2E` / `#5B6468` | texte principal / secondaire |
| `accent` / `accent-hover` / `on-accent` | `#C2562F` / `#9E3F1E` / blanc | boutons principaux, focus |
| `accent-text` | `#9E3F1E` | accent utilisé comme texte (contraste AA) |
| `secondary` / `on-secondary` | `#1F2A2E` / blanc | boutons sombres, pastilles sélectionnées |
| `inverse` / `inverse-text` | `#1F2A2E` / blanc | cartes et bandeaux sombres |
| `scrim` | `#1F2A2E` | voile derrière panneaux et tiroir (avec opacité) |
| `success` / `info` | `#2F6B5A` / `#3A5BA0` | succès, catégorie Perso / info |
| `tile-{clay,sage,ocean,umber,taupe,moss,slate,ink}` | | fond des tuiles et domaines (texte blanc) |
| `tile-*-text` | | même teinte, lisible en texte sur `surface` |

Exemples : `bg-surface text-text`, `text-text-muted`, `bg-accent text-on-accent`,
`bg-secondary text-on-secondary`, `border-border`, `TILE_BG` / `AREA_STYLES` (`src/lib/goals.ts`).
Après un changement de `@theme`, **redémarrer `next dev`** (le CSS n'est pas toujours recompilé).

**Thèmes (12)** : source unique `src/lib/themes.ts` (valeurs de chaque token par thème, clairs et
sombres, tous gratuits pour toutes : aucune notion de Premium). **Ajouter un thème = ajouter une entrée dans
`THEMES`**, aucun composant à modifier. Le `@theme` de `globals.css` doit rester égal à Terracotta
(vérifié par `src/lib/themes.test.ts`, qui contrôle aussi le contraste AA 4,5:1 de chaque thème).

- `src/app/layout.tsx` injecte `themeCss()` (règles `[data-theme="…"]`) et `themeScript()` dans
  `<head>` : le script lit le cookie `planner-theme` (`theme|themeDark|0/1`) et pose `data-theme` sur
  `<html>` avant le premier rendu (pas de flash, pas de lecture de cookie côté serveur).
- « Suivre mon appareil » : thème du jour, ou `themeDark` quand l'appareil est en mode sombre.
- Préférences enregistrées dans le cookie (écrit côté client) et dans `profiles.theme`,
  `theme_dark`, `follow_system` (`saveThemePrefs`, `src/app/theme-actions.ts`). À la connexion, le
  cookie est recréé depuis le profil ; `ThemeSync` resynchronise un appareil resté sur un ancien cookie.
- Sélecteur : `ThemePicker` (`src/components/layout/`), icône palette dans la barre de gauche
  (popover) et dans l'en-tête mobile (feuille du bas). Maquette : `docs/maquette/palette.png`.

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
