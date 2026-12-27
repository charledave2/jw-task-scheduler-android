# JW Task Scheduler (React Web App)

A React, Vite, TypeScript, and Tailwind CSS rewrite of the [JW Task Scheduler Android app](https://github.com/charledave2/jw-task-scheduler-android), preserving its core scheduling workflows, workspace modes, Material 3 Expressive aesthetic, and Google Sans typography.

## Features

- **Local Workspace** (`localStorage`): Offline-first scheduling stored in the browser under `jw-task-scheduler.local-workspace.v1`, with configurable groups, departments, roles, and meeting rules, manual/auto schedule generation, person profiles with cropped WebP avatars, task reviews, and `.bcdv` JSON backup export/restore.
- **Shared Workspace**: Connects to `https://congregation-scheduler-pro.pages.dev/` with serialized refresh-token session handling stored in `localStorage` (`jw-task-scheduler.session.v1`), schedule editing, role-based access, task reviews, and account management (role changes, page access, enable/disable, delete).
- **Views**: Home dashboard, Schedule Calendar, Manage Schedule (with assignment picker modal), People Directory & Editor, Task Review, Top Performers, Reports, Export Studio (1080px parchment PNG poster generator), and Settings & Accounts.
- **Theming**: Light, dark, and system appearance modes across 6 palettes (`forest`, `ocean`, `teal`, `amber`, `terracotta`, `graphite`), adjustable font scale, and bundled Google Sans fonts.

## Development

```bash
npm install
npm run dev
```

The dev server binds to `0.0.0.0:3000`.

## Build & Check

```bash
npm run build
npm run lint
```

## Omitted Android-Only Features

- Biometric app lock (`androidx.biometric`)
- Firebase Cloud Messaging push notifications
- Android home-screen widgets
- Android SAF automatic backup folder (`OpenDocumentTree`) — replaced by manual `.bcdv` export/restore
- GitHub APK self-updater
- Remote avatar upload/delete UI in shared mode (local mode avatars work via `localStorage`)
- Shared-mode account creation and password-reset dialogs

## Notes

- Shared workspace connectivity depends on CORS headers from `https://congregation-scheduler-pro.pages.dev/`.
- Local workspace data and avatars are stored exclusively in browser `localStorage`; clearing site data will remove them unless exported as a `.bcdv` backup.
