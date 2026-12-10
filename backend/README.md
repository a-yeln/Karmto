# backend/

`index.html` is a static frontend with no server code in this repo — the real
backend is a Google Apps Script web app, deployed separately (its URL is
`SHEET_API_URL` near the top of `index.html`). This folder holds reference
code meant to be installed *inside that Apps Script project*, not run from
here — nothing in this repo can deploy or execute it.

## BackupTrigger.gs

Sets up an automated daily backup: a time-driven Apps Script trigger that
calls the same API `index.html`'s `window.storage` already uses, gathers
every root data key, and writes a dated JSON snapshot to a "Karmto Backups"
folder in Google Drive (keeping the last 30 days, pruning older ones).

Full install steps are in the comment block at the top of the file itself —
copy it into the Apps Script editor (Extensions → Apps Script from the Sheet
the app is backed by) and run `installKarmtoDailyBackupTrigger` once.

The resulting JSON files restore through the app's existing "นำเข้าข้อมูล"
(import) button — same format `exportAllData()` produces, so the two stay
interchangeable. If the app ever adds a new root-level storage key, update
`BACKUP_EXTRA_ROOT_KEYS` in **both** `index.html` and this file together, or
the automated backup will silently miss it.

## AuthGuard.gs

Adds a passcode check to the web app API so someone who finds the `/exec` URL in the public
page source can't read or change data. The passcode is never in `index.html`: each device
enters it once in **ตั้งค่า → 🔐 รหัสเข้าใช้ระบบ** and keeps it locally; the server compares
it with the `KARMTO_KEY` Script Property. Until that property is set nothing is enforced.
Install steps are in the comment at the top of the file (set the passcode on every device
first, then add the property and the one-line guard to `doGet`/`doPost`, then redeploy).
`BackupTrigger.gs` sends the same key automatically.

## LineBot.gs

A **separate** Apps Script web app (not the Code.gs project) that sits silently in the branches' LINE group.
Slip images are OCR'd with Google Drive's free OCR and appended (patchOps push, one item at a time) to
`lineInbox:YYYY-MM-DD` through the same API the app uses. In the app, the "จับคู่ยอดโอน" card shows them as chips:
tapping one only fills the amount — choosing the bill and confirming stays manual. The bot never replies or posts
to the group and never writes money fields. Install steps (Thai) are at the top of the file.
Apps Script can't read request headers, so `X-Line-Signature` can't be verified; the webhook is guarded by a secret
`?t=` token, a single allowed `LINE_GROUP_ID`, and images are fetched from LINE with our own token (forged message ids 404).

**Intake endpoint** (`POST …/exec?a=intake&t=<KARMTO_INTAKE_TOKEN>`): for groups our bot cannot join (LINE allows one
official account per group). The server of the bot that *is* in the group (see `docs/line-relay-for-it.md`) or the
folder watcher on the owner's PC (`tools/line-watcher/`) posts `{image: base64, sender, sentAt}`. Images are checked
(real JPEG/PNG header, ≤ 5 MB, ≤ 1,500/day, MD5 de-dup), parked in the Drive folder "Karmto LINE Intake", processed by
the same 1-minute trigger and then permanently deleted. Slips go to `lineInbox:`; order photos become text drafts in
`lineOrders:YYYY-MM-DD` that the app turns into chips on the order page (tap = fill the form only, the owner saves).

## InputGuard.gs

Rejects any write to `rawLots` / `lotProductBills` / `lotTransportBills` whose `id`, `billId`
(or a draw's `id`) contains anything other than `A-Z a-z 0-9 _ -` (max 80 chars, numbers allowed),
so nobody can plant HTML/script inside a lot bill code by calling `/exec` directly. Remove ops
are never blocked (so a planted entry can still be deleted). `index.html` applies the same rule
before sending (`lotBillIdBlocks_`) and escapes these ids everywhere they are shown.
Install: add the file, then in `doPost` right after the AuthGuard line add
`var bad = karmtoInputDenied_(e); if (bad) return bad;` and deploy a new version (steps at the top of the file).
