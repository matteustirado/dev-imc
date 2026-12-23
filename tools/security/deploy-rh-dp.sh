#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
export LC_ALL=C
cd /opt/vortice/dev-imc
expected=${1:?Informe o SHA exato aprovado.}
approved=${2:?Informe a migracao aprovada.}
cnpj=${3:?Informe CNPJ DP validado.}
[[ "$cnpj" =~ ^[0-9]{14}$ ]]
token_file=/root/.config/vortice/solides-dp-token
[[ -f "$token_file" && ! -L "$token_file" && "$(stat -c %u:%a "$token_file")" = 0:600 ]] || { echo DP_TOKEN_NOT_PROTECTED; exit 1; }
IFS= read -r SOLIDES_DP_TOKEN < "$token_file"
[[ "$SOLIDES_DP_TOKEN" =~ ^[a-zA-Z0-9_./+=:-]{8,4096}$ ]] || { echo DP_TOKEN_FORMAT_CHECK_REQUIRED; exit 1; }
export SOLIDES_DP_TOKEN
export SOLIDES_DP_COMPANY_CNPJ="$cnpj"
export SOLIDES_DP_READ_ENABLED=true
trap 'unset SOLIDES_DP_TOKEN' EXIT
[[ "$expected" =~ ^[0-9a-f]{40}$ ]]
[[ "$approved" = 20261223073000_native_hr_workflows ]]
[[ -z "$(git status --porcelain --untracked-files=no)" ]] || { echo 'Alteracoes locais no servidor; publicacao interrompida.' >&2; exit 1; }
exec 9>/tmp/vortice-rh-deploy.lock
flock -n 9 || { echo 'Publicacao RH em andamento.' >&2; exit 1; }
git fetch origin main
[[ "$(git rev-parse origin/main)" = "$expected" ]] || { echo 'SHA remoto diverge da aprovacao.' >&2; exit 1; }
git merge-base --is-ancestor HEAD "$expected"
git merge --ff-only "$expected"
[[ "$(git rev-parse HEAD)" = "$expected" ]]
compose=(docker compose -f docker-compose.prod.yml --env-file .env.prod)
"${compose[@]}" build api web
"${compose[@]}" run --rm --no-deps -T -e APPROVED_RH_MIGRATION="$approved" api node --input-type=module <<'NODE'
import fs from 'node:fs';
import prisma from './src/config/db.js';
try {
  const local=fs.readdirSync('./prisma/migrations',{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>x.name).sort();
  const rows=await prisma.$queryRaw`SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations`;
  if(rows.some(r=>!r.finished_at&&!r.rolled_back_at))throw Error('UNFINISHED_MIGRATION');
  const applied=new Set(rows.filter(r=>r.finished_at&&!r.rolled_back_at).map(r=>r.migration_name));
  if([...applied].some(n=>!local.includes(n)))throw Error('UNKNOWN_DATABASE_MIGRATION');
  const pending=local.filter(n=>!applied.has(n));
  if(pending.some(n=>n!==process.env.APPROVED_RH_MIGRATION)||pending.length>1)throw Error('UNAPPROVED_MIGRATION');
  console.log('RH_PREFLIGHT_OK '+JSON.stringify({pending}));
  await Promise.race([prisma.$disconnect(),new Promise(resolve=>setTimeout(resolve,2000))]);
  process.exit(0);
} catch(e){console.error('RH_PREFLIGHT_FAILED '+(typeof e.message==='string'&&/^[A-Z_]+$/.test(e.message)?e.message:'CHECK_REQUIRED'));process.exit(1);}
NODE
# Read-only smoke with the new API image, before any schema or service change.
"${compose[@]}" run --rm --no-deps -T api node --input-type=module <<'NODE'
import prisma from './src/config/db.js';
import {createSolidesReader} from './src/services/solides.service.js';
try {
 const actor=await prisma.user.findFirst({where:{unitId:process.env.SOLIDES_UNIT_ID,role:'ADMIN',isActive:true},select:{id:true,unitId:true,role:true}});
 if(!actor)throw Error('MANAGER_MISSING');
 actor.effectiveRole='ADMIN';
 const reader=createSolidesReader();
 if((await reader.connection(actor,'dp')).status!=='connected')throw Error('DP_CONNECTION_FAILED');
 const directory=await reader.dpDirectory(actor,{page:'1',pageSize:'100'});
 if(!directory.items.length||!directory.items.some(row=>row.position)||directory.hasMore)throw Error('DP_DIRECTORY_CHECK_REQUIRED');
 console.log('DP_PREFLIGHT_OK '+JSON.stringify({total:directory.items.length,active:directory.items.filter(x=>x.active).length,withPosition:directory.items.filter(x=>x.position).length}));
 for(const kind of ['job-roles','work-schedules','workplaces','adjustment-reasons']){
  try{const data=await reader.dpCatalog(actor,kind,{page:'1',pageSize:'100'});console.log('DP_CATALOG_CHECK '+JSON.stringify({kind,count:data.items.length,hasMore:data.hasMore}));}
  catch(e){console.log('DP_CATALOG_CHECK '+JSON.stringify({kind,status:e.code||'CHECK_REQUIRED'}));}
 }
 await prisma.$disconnect();process.exit(0);
} catch(e){console.error('DP_PREFLIGHT_FAILED '+(e.code||(/^[A-Z_]+$/.test(e.message)?e.message:'CHECK_REQUIRED')));process.exit(1);}
NODE

# Create and verify an encrypted local rollback snapshot; retain the previous backups.
backup_dir=/var/backups/vortice
key_dir=/root/.config/vortice/backup-keys
install -d -m 700 -- "$backup_dir" "$key_dir"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
backup="$backup_dir/vortice-dp-predeploy-$stamp.sql.gz.gpg"
key="$key_dir/dp-predeploy-$stamp.key"
[[ ! -e "$backup" && ! -e "$key" ]]
openssl rand -hex 32 > "$key"
chmod 600 "$key"
partial=$(mktemp "$backup_dir/.dp-predeploy-$stamp.XXXXXX")
trap 'unset SOLIDES_DP_TOKEN; [[ -z "${partial:-}" ]] || rm -f -- "$partial"' EXIT
"${compose[@]}" exec -T db sh -ec 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump --user=root --single-transaction --quick --no-tablespaces --set-gtid-purged=OFF --hex-blob --routines --triggers --events --databases "$MYSQL_DATABASE"' |
 gzip -c | gpg --batch --yes --pinentry-mode loopback --passphrase-file "$key" --symmetric --cipher-algo AES256 --output "$partial"
test -s "$partial"
gpg --batch --pinentry-mode loopback --passphrase-file "$key" --decrypt "$partial" | gzip -t
mv -- "$partial" "$backup"
partial=''
(cd "$backup_dir" && sha256sum -- "$(basename "$backup")" > "$(basename "$backup").sha256")
echo RH_BACKUP_VERIFIED
"${compose[@]}" run --rm --no-deps -T api ./node_modules/.bin/prisma migrate deploy
# Persist only validated DP configuration; do not change any Gestão variable.
python3 - <<'PY'
import os, pathlib, re, stat, tempfile
root=pathlib.Path('/opt/vortice/dev-imc')
target=root/'.env.prod'
if target.is_symlink() or not target.is_file():
    raise SystemExit('ENV_NOT_REGULAR')
token=os.environ['SOLIDES_DP_TOKEN']
cnpj=os.environ['SOLIDES_DP_COMPANY_CNPJ']
if not re.fullmatch(r'[a-zA-Z0-9_./+=:-]{8,4096}',token) or not re.fullmatch(r'[0-9]{14}',cnpj):
    raise SystemExit('DP_CONFIG_INVALID')
original=target.read_bytes()
values={'SOLIDES_DP_TOKEN':token,'SOLIDES_DP_COMPANY_CNPJ':cnpj,'SOLIDES_DP_READ_ENABLED':'true'}
lines=original.decode('utf-8').splitlines(keepends=True)
for key in values:
    pattern=re.compile(r'^\s*(?:export\s+)?'+re.escape(key)+r'\s*=')
    matches=[index for index,line in enumerate(lines) if pattern.match(line)]
    if len(matches)>1: raise SystemExit('DUPLICATE_DP_ENV')
    if matches: lines[matches[0]]=key+'='+values[key]+'\n'
    else:
        if lines and not lines[-1].endswith('\n'): lines[-1]+='\n'
        lines.append(key+'='+values[key]+'\n')
with tempfile.NamedTemporaryFile(prefix='env-pre-dp-',dir='/root/.config/vortice',delete=False) as backup:
    os.fchmod(backup.fileno(),0o600);backup.write(original);backup.flush();os.fsync(backup.fileno())
with tempfile.NamedTemporaryFile(prefix='.env.prod.dp-',dir=root,delete=False) as tmp:
    os.fchmod(tmp.fileno(),0o600);tmp.write(''.join(lines).encode());tmp.flush();os.fsync(tmp.fileno())
    tmp_name=tmp.name
os.replace(tmp_name,target)
print('DP_ENV_PERSISTED')
PY
"${compose[@]}" up -d --wait --wait-timeout 180 api web
"${compose[@]}" exec -T api curl -fsS http://127.0.0.1:3000/api/health/ready
printf '\n'
"${compose[@]}" exec -T api node --input-type=module <<'NODE'
import prisma from './src/config/db.js';
import { createSolidesReader } from './src/services/solides.service.js';
import { createSolidesSyncService } from './src/services/solidesSync.service.js';
import { catalogWriteEnabled } from './src/services/solidesCatalog.service.js';
import { createNativeHrService } from './src/services/nativeHr.service.js';
try {
  const unitId=process.env.SOLIDES_UNIT_ID;
  const manager=await prisma.user.findFirst({where:{unitId,role:'ADMIN',isActive:true},select:{id:true,unitId:true,role:true,isActive:true}});
  if(!manager)throw Error('MANAGER_MISSING');
  const actor={...manager,effectiveRole:'ADMIN'};
  const reader=createSolidesReader();
  const service=createSolidesSyncService({prisma,reader});
  const readiness=await createNativeHrService(prisma).readiness(actor);
  const audit=await service.audit(actor,{page:'1',pageSize:'5'});
  const sync=await service.status(actor);
  const state=reader.status(actor);
  if(!readiness.available||!sync.enabled||!state.gestao.configured||state.gestao.writeAvailable||!catalogWriteEnabled(actor)||state.livePunchSupported)throw Error('UNEXPECTED_RH_STATUS');
  const dp=await reader.dpDirectory(actor,{page:'1',pageSize:'100'});
  if(!state.dp.readEnabled||!dp.items.length||!dp.items.some(x=>x.position))throw Error('DP_SMOKE_FAILED');
  console.log('DP_READONLY_SMOKE_OK '+JSON.stringify({total:dp.items.length,active:dp.items.filter(x=>x.active).length,withPosition:dp.items.filter(x=>x.position).length}));
  const [cargos,setores]=await Promise.all([reader.gestaoCatalog(actor,'cargos'),reader.gestaoCatalog(actor,'departamentos')]);
  console.log('RH_READONLY_SMOKE_OK '+JSON.stringify({native:readiness.available,auditEvents:audit.items.length,syncEnabled:sync.enabled,catalogWriteEnabled:true,employeeWriteEnabled:false,livePunchSupported:false,cargos:cargos.items.length,setores:setores.items.length}));
  await Promise.race([prisma.$disconnect(),new Promise(resolve=>setTimeout(resolve,2000))]);
  process.exit(0);
} catch(e){console.error('RH_SMOKE_FAILED '+(typeof e.message==='string'&&/^[A-Z_]+$/.test(e.message)?e.message:'CHECK_REQUIRED'));process.exit(1);}
NODE
for endpoint in hr/status hr/me/suggestion hr/admin/employees solides-sync/audit solides/gestao/records/profiler solides/me/profiler solides/dp/collaborators; do
  status=$("${compose[@]}" exec -T api curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:3000/api/$endpoint")
  [[ "$status" = 401 ]] || { echo "RH_AUTH_SMOKE_FAILED $endpoint $status" >&2; exit 1; }
done
echo RH_DP_DEPLOY_OK