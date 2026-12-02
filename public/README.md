# Farm Tracker

Offline-first livestock management PWA for **cattle and goats**. Plain HTML, CSS and vanilla JavaScript, **no build step**.
Backend: Supabase (Postgres, Auth, Storage, RLS). Local database: Dexie.js / IndexedDB.
Look and feel follow the Rice Miller Tracker design tokens (see "Design source" below).

## Run it now (demo mode, no Supabase needed)

```bash
cd farm-tracker/public
python -m http.server 8080
```

Open the address shown, tap **Try demo mode**. You get a sample herd (cattle and goats, activities, pregnancies, a withdrawal period)
stored only on that device. Settings > Data on this device > **Reset demo data** restores it.
The page needs internet once to load its pinned CDN libraries (they are cached for offline use by `sw.js`). For local testing, serve the `public/` directory over HTTP; `file://` breaks browser storage, service workers and auth redirects.

## Connect Supabase (real use)

1. Create a project at supabase.com.
2. **SQL Editor**: paste and run `supabase/schema.sql` (safe to re-run).
3. **Authentication > Providers > Email**: keep it enabled, and turn **off** "Allow new users to sign up" (the owner invites staff).
   **Authentication > URL Configuration**: set your production Site URL and add both `http://localhost:8080/**` (local testing) and your deployed HTTPS address to Redirect URLs.
4. **Authentication > Users > Add user**: create the owner (email + password, tick "Auto confirm").
5. Paste your **Project URL** and **publishable key** (`sb_publishable_...`) or legacy **anon public key** from Project Settings > API into `js/config.js` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`). Never paste a `sb_secret_...` or `service_role` key into browser code.
6. Deploy the invitation function (needed for the "Invite" button). Install the Supabase CLI, then run from the `farm-tracker/public` directory:
   ```bash
   supabase login
   supabase link --project-ref eymodxkbjgagdmawqpki
   supabase functions deploy invite-staff
   ```
   The Edge Function uses the service-role key only inside Supabase's server environment; never add it to `js/config.js` or commit it.
7. Open `http://localhost:8080`, tap **Test connection**, and resolve any reported schema/permission issue. Then log in as the owner. First login shows "Set up your farm" (calls `create_farm()`), then you are the owner.

## Deploy

The `public/` folder is a static site. Vercel: import the repo, set **Output directory** to `public`, no build command.
Netlify: publish directory `public`. Firebase Hosting: `"public": "public"`. HTTPS is required for the service worker (localhost is fine).
When you change files, bump `CACHE` in `sw.js` so phones pick up the new version.

## Files

```
public/
  index.html  manifest.json  sw.js  README.md
  assets/icon.svg
  css/style.css  css/motion.css
  js/config.js      species, breeds, class thresholds, vaccine starter list, UI strings, Supabase placeholders
  js/helpers.js     $, esc, uuid, dates (pure dates, East Africa Time), toast, sheet, confirmBox, countUp, image compression
  js/classify.js    the ONE classification function (PDF section 3), runs in browser and Node
  js/localdb.js     Dexie schema, write helpers, pending-change queue (outbox)
  js/sync.js        push/pull, operation IDs, change-counter cursor, conflicts, photo queue, photo cache
  js/data.js        service layer: animals, activities, health, alerts, permissions, demo seed
  js/analytics.js   dashboard numbers, Chart.js charts, 8 reports, PDF/Excel/CSV, import, notifications
  js/views.js       Home, Animals (grid/list + profile), Add animal, Activities (list + calendar)
  js/breeding.js    mating, pregnancy, birth (twins, stillborn), offspring
  js/manager.js     Management profile, staff, Settings, Reports hub, Sync Centre, More sheet
  js/app.js         navigation, landing/login, auth state, offline access expiry, auto-lock, demo
  supabase/schema.sql   tables, indexes, constraints, triggers, RLS, apply_op(), storage policies
  supabase/functions/invite-staff/index.ts   owner-only invitation (Edge Function)
  tests/classify.test.html   open in a browser;   node tests/cases.js   runs the same 23 cases in Node
```

## How it works

- **Every write goes to IndexedDB first**, shows instantly, and is queued with a unique operation ID. Edits to a record that has not synced yet are merged into its queued operation.
- **Sync** (on launch, reconnect, after saves, every 45 s, and "Force sync"): the queue is sent to the `apply_op()` function, which applies each operation ID at most once.
  Then changes are pulled using a **server-assigned change counter** (not device clocks). Photos upload from a separate queue and never block a record.
- **Pending badge** until the server confirms, then a short "saved to cloud" tick. Demo mode has no badges.
- **Conflicts**: different fields merge automatically. Same field edited on two devices is held in the **Sync Centre** for a choice;
  sensitive fields (status, sex, date of birth, parents, tag) always need a deliberate choice per field. A duplicate ear tag created offline on two devices is held back and you can re-tag or discard.
- **Soft deletes / archive only.** There is no DELETE policy; animals leave the herd through status (sold, deceased, transferred) with a reason, and keep their history.
- **Offline access**: cached access expires after 14 days without an online check; auto-lock after inactivity (Settings, default 10 minutes).
  Offline unlock uses a salted PBKDF2 hash of the password kept on the device (a convenience lock, not a substitute for a device passcode).
- **Permissions** are enforced by RLS and triggers (not only by hiding buttons): Owner everything; Veterinary officer: animals, health, births, reports, export;
  Worker: only the switches the owner turns on. Only the owner can change status, record sales/deaths/transfers, manage staff and settings.

### Where the spec's tables live

`treatments` = activities (type treatment) + activity_animals (view provided); `birth_records` = breeding_records (kind birth);
`animal_relationships` = animals.mother_id / father_id (view provided); `farm_staff` = farm_members; `sync_metadata` = sync_metadata.

## Defaults I chose (PDF "Decisions still to confirm") - change in Settings or config.js

| Decision | Default used |
|---|---|
| Goat classes | kid to 6 months, doeling/buckling to 12 months, then doe/buck; castrated male = wether |
| Cow conversion | has calved, or 36 months (heifer fills 12 to 36 months) |
| Castration | one-off; no required next date |
| Gestation | 283 days cattle, 150 days goats (editable) |
| Reminders | in-app first; optional daily phone notification where supported; no SMS |
| Vaccine list | starter list in `config.js`. **The veterinary officer must confirm vaccines, diseases and schedules.** |
| Farms per account | one (schema is multi-farm ready) |
| Currency / units | UGX, kilograms, East Africa Time |

Sync indicator colours follow PDF section 6/7: online green, syncing amber (pulsing), offline amber, error red.

## Test checklist (PDF section 13)

| Test | Where to check |
|---|---|
| Register cow / goat, class shown | Add: live class preview, then profile |
| Duplicate ear tag rejected | Add the same tag twice |
| Search by tag | Top-bar search icon, Animals search box |
| Vaccinate many animals | Activities > New > Vaccination > Select all shown |
| Offspring link both ways | Mother profile > Add offspring |
| Class changes with age | Change a date of birth, or Settings thresholds |
| Offline works | DevTools > Network > Offline (after one online load); add and edit animals |
| Reconnect syncs, none duplicated | Go online; Sync Centre shows 0 waiting |
| Two devices, same field | Edit the same animal's breed offline on two devices, then sync both |
| Same tag on two devices | Sync Centre shows "Duplicate ear tag" |
| Photo offline | Add photo offline; it uploads after reconnect |
| Sold / deceased leaves active herd | Profile > Change status; Home total drops |
| Worker restricted action | Log in as a worker without the switch; the database refuses it |
| Removed worker | Deactivate in Management; access ends at next sync or after 14 days offline |
| Export | Reports > any report > PDF / Excel / CSV; Settings > Download backup |

## What was and was not verified (be aware)

Verified in this build: the 23 classification cases (Node); a headless-browser walkthrough of demo mode (landing, dashboard, animals, profile tabs,
add with live preview and duplicate check, add offspring, vaccination, weighing, birth with twins, 7 reports, settings, Sync Centre, mobile and desktop layouts) with no console errors,
using stand-ins for Dexie and Chart.js; and the queue / sync / conflict / duplicate-tag / offline logic against a simulated server.

**Not yet verified**: `schema.sql` against a live Supabase project; the pinned CDN library versions in `index.html` and `sw.js` loading for real
(check the versions exist; Chart.js 4.4.1, Dexie 3.2.7, supabase-js 2.45.4, SheetJS 0.18.5, html2pdf 0.10.1, Bootstrap Icons 1.10.5 were chosen from memory);
real icons and charts; PDF/Excel export and CSV/Excel import with real files; the service worker's offline behaviour; photo upload to Storage; invitations; iPhone behaviour; push notifications.
Run the checklist above on your Supabase project and a real phone before using it with real farm records.

## Known limits and next steps

- UI strings are in `CFG.STR` for headings, buttons and common messages, but some labels inside forms are still written inline; finish moving them before adding Luganda.
- A worker with only the "record activities" switch cannot record castration (it also updates the animal, which needs "edit animals").
- Staff list and invitations need to be online. Photos are not downloaded in bulk; they cache as you view them.
- No SMS/WhatsApp reminders, expenses, milk records or multi-farm screens yet (planned as "Later" in the spec).
- Image/icon note: `assets/icon.svg` is used for the PWA icon; some browsers want PNG icons for install. Add 192 and 512 px PNGs to `manifest.json` if needed.

## Design source

The Rice Miller Tracker zip was named in the brief but was not attached when this was built. The design system, patterns and motion were rebuilt from the
tokens and the numbered list in the brief (colours, radius, floating dock, sheets, toasts, count-up, insight card, keyframes and timings). Compare against the zip and adjust `css/style.css` / `css/motion.css` where they differ.

## Changelog 1.0.5

- **Fixed: dashboard charts blank / app failing to start.** `js/config.js` was missing `palette`, `activityTypes`, `reminders`, `sensitive`, `vaccines` and many UI strings (`saved`, `tagReq`, `emptyAnimals` ...). Restored. Charts now also show "No records to show yet" when empty, and fill their boxes correctly.
- **Fixed: photo "saved" but not shown.** Saving could run before the chosen photo finished processing; the form now waits. Photos are stored as raw bytes (safer on iPhones). The camera-only `capture` attribute was removed: you can now **Take photo** or **Choose from gallery**.
- **New: tap the animal photo on its profile to open it full screen** (tap to zoom, tap outside or Esc to close).
- **Better images:** upright orientation, white background for PNGs, gentle contrast/colour lift, full image up to 1600 px, square 360 px thumbnails centred on the animal.

## Changelog 1.0.7 (Android)

- **Charts no longer depend on Chart.js or a download.** The dashboard now draws its own SVG charts (donuts with counts beside each label, bars, age classes), so they appear on every phone, online or offline.
- **Icons are bundled** (`css/icons.css`, Bootstrap Icons, MIT licence) instead of loaded from a CDN, so buttons never go blank on a slow or blocked connection.
- **Photo viewer rebuilt for touch:** tap to zoom, scroll to pan, the Android Back button or X closes it.
- **Stale-file protection:** local files carry `?v=1.0.7` and the service worker waits up to 12 s for the network, so a phone no longer mixes old and new files. When you change files, bump the version in `index.html`, `sw.js` (`V` and `CACHE`) and `js/config.js`.
- Profile action buttons are a tidy 2-column grid on phones.
