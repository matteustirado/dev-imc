#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

project_dir=${VORTICE_PROJECT_DIR:-/opt/vortice/dev-imc}
backup_dir=${VORTICE_BACKUP_DIR:-/var/backups/vortice}
recipient=${VORTICE_BACKUP_RECIPIENT:?Informe o fingerprint da chave publica GPG.}
remote=${VORTICE_BACKUP_REMOTE:-}

[[ "$recipient" =~ ^[[:xdigit:]]{40,64}$ ]] || { echo 'Fingerprint GPG invalido.' >&2; exit 1; }
test -d "$project_dir"
test -f "$project_dir/.env.prod"
test -f "$project_dir/docker-compose.prod.yml"
command -v docker >/dev/null
command -v gpg >/dev/null
command -v gzip >/dev/null
command -v sha256sum >/dev/null
command -v flock >/dev/null
gpg --batch --list-keys "$recipient" >/dev/null
install -d -m 700 -- "$backup_dir"
exec 9>"$backup_dir/.backup.lock"
flock -n 9 || { echo 'Backup em andamento.' >&2; exit 1; }

stamp=$(date -u +%Y%m%dT%H%M%SZ)
name="vortice-mysql-$stamp.sql.gz.gpg"
output="$backup_dir/$name"
test ! -e "$output"
partial=$(mktemp "$backup_dir/.${name}.XXXXXX")
trap 'rm -f -- "$partial"' EXIT

cd "$project_dir"
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T db sh -ec \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump --user=root --single-transaction --quick --no-tablespaces --set-gtid-purged=OFF --hex-blob --routines --triggers --events --databases "$MYSQL_DATABASE"' \
  | gzip -c \
  | gpg --batch --yes --trust-model always --recipient "$recipient" --encrypt --output "$partial"
test -s "$partial"
mv -- "$partial" "$output"
(cd "$backup_dir" && sha256sum -- "$name" > "$name.sha256")

if [[ -n "$remote" ]]; then
  command -v rclone >/dev/null
  rclone copyto "$output" "${remote%/}/$name"
  rclone copyto "$output.sha256" "${remote%/}/$name.sha256"
  echo 'Copia criptografada enviada ao destino externo configurado.'
else
  echo 'Aviso: copia local criptografada; destino externo ainda nao configurado.' >&2
fi
echo "Backup concluido: $name"
