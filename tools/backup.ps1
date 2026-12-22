# Pull a full copy of the live service to this folder: the database and the recordings.
# Run in PowerShell from any folder. Works in Windows PowerShell 5.1 and PowerShell 7.
# The remote commands carry single quotes only: PowerShell 5.1 drops doubled quotes before fly sees them.
$ErrorActionPreference = "Stop"
$stamp = Get-Date -Format "yyyy-MM-dd_HHmm"
$dir = "backups\$stamp"
New-Item -ItemType Directory -Force $dir | Out-Null

# 1. The database, copied by SQLite itself so a write in progress cannot tear it.
fly ssh console -a scenapse -C "python -c 'import sqlite3,sys;s=sqlite3.connect(sys.argv[1]);d=sqlite3.connect(sys.argv[2]);s.backup(d);d.close()' /data/scenapse.db /data/backup.db"
if ($LASTEXITCODE -ne 0) { throw "The database copy failed on the server." }
fly ssh sftp get -a scenapse /data/backup.db "$dir\scenapse.db"
if ($LASTEXITCODE -ne 0) { throw "The database download failed." }

# 2. The recordings. They are files beside the database, not rows in it.
fly ssh console -a scenapse -C "tar -czf /data/recordings-backup.tgz -C /data recordings"
if ($LASTEXITCODE -ne 0) { throw "Packing the recordings failed on the server." }
fly ssh sftp get -a scenapse /data/recordings-backup.tgz "$dir\recordings.tgz"
if ($LASTEXITCODE -ne 0) { throw "The recordings download failed." }
fly ssh console -a scenapse -C "rm -f /data/recordings-backup.tgz"

# 3. Prove the copy opens before calling it a backup.
$check = python -c "import sqlite3,sys;c=sqlite3.connect(sys.argv[1]);print(c.execute('pragma integrity_check').fetchone()[0], c.execute('select count(*) from chunks').fetchone()[0])" "$dir\scenapse.db"
$files = (tar -tzf "$dir\recordings.tgz" | Where-Object { $_ -notmatch '/$' }).Count
Write-Host "Database: $check (integrity, recording rows). Recording files in the archive: $files. Saved in $dir"
