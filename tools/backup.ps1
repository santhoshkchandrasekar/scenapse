# Pull a copy of the live database to this folder (run in PowerShell from Scenapse\Hosting).
$stamp = Get-Date -Format "yyyy-MM-dd_HHmm"
New-Item -ItemType Directory -Force backups | Out-Null
fly ssh console -C "python -c ""import sqlite3;s=sqlite3.connect('/data/scenapse.db');d=sqlite3.connect('/data/backup.db');s.backup(d);d.close()"""
fly ssh sftp get /data/backup.db "backups\scenapse_$stamp.db"
