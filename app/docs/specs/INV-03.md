# INV-03 Multiple godowns and bins

## What it does
- **Godowns (GD01).** Godowns are set up here. A rack or bin is a godown under a parent godown (`godown.parent_id`), so stock can be kept and reported at any level.
- **Where stock goes.** Every stock movement names its godown: purchases, sales, transfers, production and stock journals. The default godown is used when none is chosen.
- **Stock summary and transfers.** Stock summary shows stock by godown. A stock transfer (ST01) moves stock between godowns without changing its value.
- **Special godowns.** Work in progress, Rejected Stock and job-worker godowns are kept apart from the normal godown lists.
- **Godown access.** Users can be limited to their own godowns (INV-14).

## Tests
inv.transfer
