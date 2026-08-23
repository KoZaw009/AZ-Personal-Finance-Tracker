# AZ Personal Finance Tracker

A private, offline-first Personal Income & Expense Tracker designed for iPhone.

## Main features

- English-only interface
- MMK-only income and expense tracking
- Monthly income, expense and net balance dashboard
- Expense breakdown by category
- Monthly budget tracking
- Add, edit, search and delete transactions
- Dedicated **MOM Medicine** and **DAD Expense** categories
- Dedicated **Charity**, **Maid**, **Relative** and **Personal** categories
- **Loan Repayments** with Name, Description, Term and Remark
- Manage income and expense categories: add, rename, archive and restore
- Cash, Bank, KBZPay, WavePay and Card accounts
- Local 4-digit App PIN lock
- Dark mode
- CSV export for Excel or Apple Numbers
- PIN-encrypted backup and restore through Files or iCloud Drive
- Backward-compatible restore for older unencrypted JSON backups
- Offline support after the first successful load

## Backup Safety Mode

- Shows a red **Backup required** state after financial records change
- Counts unbacked transaction, budget and category changes
- Shows the last successful save/share date and time
- Adds a red alert dot to Settings while a backup is required
- Reminds you again when the app opens with unbacked records
- Creates time-stamped `.azfinance` files so multiple backups can be kept each day

iPhone requires a user action before a Web App can save or share a file. After tapping **Back up now**, choose **Save to Files → iCloud Drive**, then confirm **Synced with iCloud** in the Files app.

## Privacy

Financial records are stored locally in the browser on the device. They are not stored in this GitHub repository and are not sent to a server.

Create regular encrypted backups before clearing Safari website data, deleting the Home Screen app, renaming the repository, or changing devices.

## Update without losing local records

Upload the supplied update files to the existing repository and commit them to `main`. Do **not** delete and reinstall the Home Screen app. Open the installed app with internet access, wait briefly, force-close it, and reopen it to activate the latest offline files.

## Publish with GitHub Pages

1. Upload every file and folder in this package to the repository root.
2. Open the repository **Settings**.
3. Select **Pages**.
4. Under **Build and deployment**, select **Deploy from a branch**.
5. Select branch **main** and folder **/(root)**.
6. Select **Save**.

The site will normally be available at:

https://kozaw009.github.io/AZ-Personal-Finance-Tracker/

## Install on iPhone

1. Open the published site in Safari.
2. Tap **Share**.
3. Tap **Add to Home Screen**.
4. Turn on **Open as Web App** when shown.
5. Tap **Add**.

## Important

The 4-digit App PIN protects access to the interface. Backup files use a separate 6-digit encryption PIN. The Backup PIN is never stored and cannot be recovered if forgotten.
