# Farm Tracker Android compatibility audit

**Build reviewed:** 1.0.8  
**Scope:** dashboard charts, animal registration and photos, activities, reports/exports, navigation, CSS layout, offline/PWA asset caching, and delegated UI handlers.

## Changes made

- Replaced `display:none` photo inputs nested in labels with full-label transparent file inputs. This is more reliable for Android Chrome's camera/gallery picker while preserving the same photo-processing flow.
- Deferred dashboard SVG chart insertion until the next animation frame after the home view becomes visible. This reduces blank chart paints during Android view transitions and slower layout.
- Added explicit mobile overflow/min-width safeguards for chart cards, week calendar columns, and narrow forms; added compact-screen single-column layouts and larger touch targets.
- Added `100vh` fallbacks before dynamic viewport units for older Android browser/WebView versions.
- Wrapped delegated click/input/change/submit handlers so synchronous and asynchronous failures are logged and surfaced as an in-app error instead of becoming silent unhandled rejections.
- Hardened PDF and Excel exports for mobile memory/download behavior and added user-facing failure messages. Blob downloads now remain valid longer while Android begins the download.
- Bumped the app and service-worker cache version to **1.0.8**, forcing installed PWAs to refresh the updated CSS and JavaScript.

## Static checks

- JavaScript syntax checks: passed.
- Existing classification tests: **23/23 passed**.
- Static handler audit: all statically discoverable `data-act`, `data-form`, `data-chg`, and `data-inp` references resolve to registered handlers.

## Important verification boundary

This source audit and automated checks do not replace testing on a physical Android phone. The browser automation environment blocked local page navigation, so I could not honestly claim a live Android-device run. Before using the updated build with real farm records, test these flows on the target phone:

1. Open Home with synced records and confirm all six dashboard charts render; switch Overall/Cattle/Goats and return to Home.
2. Add an animal using both **Take photo** and **Choose from gallery**; save, reopen its profile, and confirm the thumbnail/full photo display.
3. Create a vaccination, deworming, treatment, weighing, inspection, and planned activity; verify animal selection, filtering, and calendar views.
4. Open each report, change its date range where available, and test CSV, Excel, and PDF downloads.
5. Go offline, add/edit records, reconnect, and confirm the Sync Centre reports completion without duplicate records.
6. Install/update the PWA from Chrome and confirm it shows version 1.0.8 assets after the service worker refreshes.

**Data note:** this update does not change the database schema or intentionally alter existing farm records.
