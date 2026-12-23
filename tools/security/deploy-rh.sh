#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
export LC_ALL=C
cd /opt/vortice/dev-imc
expected=${1:?Informe o SHA exato aprovado.}
approved=${2:?Informe a migracao aprovada.}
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
"${compose[@]}" run --rm --no-deps -T api ./node_modules/.bin/prisma migrate deploy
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
  const [cargos,setores]=await Promise.all([reader.gestaoCatalog(actor,'cargos'),reader.gestaoCatalog(actor,'departamentos')]);
  console.log('RH_READONLY_SMOKE_OK '+JSON.stringify({native:readiness.available,auditEvents:audit.items.length,syncEnabled:sync.enabled,catalogWriteEnabled:true,employeeWriteEnabled:false,livePunchSupported:false,cargos:cargos.items.length,setores:setores.items.length}));
  await Promise.race([prisma.$disconnect(),new Promise(resolve=>setTimeout(resolve,2000))]);
  process.exit(0);
} catch(e){console.error('RH_SMOKE_FAILED '+(typeof e.message==='string'&&/^[A-Z_]+$/.test(e.message)?e.message:'CHECK_REQUIRED'));process.exit(1);}
NODE
for endpoint in hr/status hr/me/suggestion hr/admin/employees solides-sync/audit solides/gestao/records/profiler solides/me/profiler; do
  status=$("${compose[@]}" exec -T api curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:3000/api/$endpoint")
  [[ "$status" = 401 ]] || { echo "RH_AUTH_SMOKE_FAILED $endpoint $status" >&2; exit 1; }
done
echo RH_DEPLOY_OK