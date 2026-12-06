# PLT-12 Backup and restore

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- **Backup and Restore (BK01)** under Settings › Setup.
- **Automatic backups**: Numera backs up each company once a day on its own and keeps the last 7 (Company Settings › System › Automatic backups to keep, 1 to 60). Older automatic backups are removed on their own.
- **Back Up Now**: the owner can make a backup at any time. These are kept until the owner removes them.
- A backup holds every record of the company: masters, vouchers and their lines, bills, stock movements, batches and serials, GST and TDS records, settings, number series and the audit trail. It does not hold sign-in sessions.
- **Download**: any backup can be downloaded as a .numera-backup file (compressed) to keep outside Numera.
- **Restore as Copy**: a backup, kept or uploaded from a file, is added as a **new company** named "<company> (restored dd-mm-yyyy)" or a name you give. The books in use are never overwritten. All records get new internal ids, so the copy and the original are fully separate. The copy keeps the lock date and every other setting. The person restoring gets owner access to the copy.
- A backup file is checked before restore: a file that is not a Numera backup, one made by a newer Numera, or one from another Numera account is refused. A name already used by a company is refused.
- **Select Company**: the company name at the top left now opens a list of the companies you can use; Numera opens the last one you used when you sign in.
- Only the owner (or admin) can make, download, remove or restore backups. Every backup and restore is written to the audit trail.
- **Whole-database backup** (for the computer that hosts Numera): `scripts/backup-db.sh` writes a full PostgreSQL backup of all companies and users, keeps the last 14, and can run every night.

## Points for the CA panel
- Should an auditor's copy be restorable as read-only (no new entries allowed in the copy)?
- Is 7 daily backups the right default, or should weekly and month-end backups also be kept?

## Not yet
- Copying backups to cloud storage (Google Drive, OneDrive, S3) on their own.
- Restoring over the current company (replace), with a backup made just before.
- Backups encrypted with a password of your own.
