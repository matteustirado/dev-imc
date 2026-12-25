import test from 'node:test';import assert from 'node:assert/strict';
import {collectDeveloperPanel,isHumanDeveloper,createDeveloperSnapshotLoader,requireHumanDeveloper} from './developerPanel.service.js';
import {createDeveloperTelemetry} from './developerTelemetry.service.js';
const time=1_800_000_000_000;const unitId='unit-a';const date=new Date(time-5000);
function mock(){
 const calls=[];const wrap=(name,method,value)=>async args=>{calls.push({name,method,args});return value};
 const countModel=name=>({count:wrap(name,'count',2)});
 const prisma={ $queryRaw:async()=>[1],checkIn:countModel('checkIn'),locker:countModel('locker'),wristband:countModel('wristband'),orderItem:countModel('orderItem'),supportTicket:countModel('supportTicket'),solidesDpLink:countModel('solidesDpLink'),solidesGestaoLink:countModel('solidesGestaoLink'),
 auditEvent:{findMany:wrap('auditEvent','findMany',[{action:'LOGIN_OK',entityType:'User',createdAt:date,actorId:'sensitive',details:{password:'secret',cpf:'secret'}},{action:'user secret 123',entityType:'secret 123',createdAt:date}])},
 directPrintStation:{findMany:wrap('directPrintStation','findMany',[{paperWidth:80,enabled:true,ready:false,lastSeenAt:date,label:'private station',tokenHash:'secret'}])},
 directPrintJob:{groupBy:wrap('directPrintJob','groupBy',[{status:'SPOOLED',_count:{_all:3},payload:'secret'}])},
 djPlaybackState:{findUnique:wrap('djPlaybackState','findUnique',{isPlaying:true,lastDisplayHeartbeatAt:date,currentTrackId:'secret'})},
 unitSettings:{findUnique:wrap('unitSettings','findUnique',{nfcEnabled:true,pixKey:'secret'})},
 solidesGestaoSyncState:{findUnique:wrap('solidesGestaoSyncState','findUnique',{lastSyncedAt:date,lastAttemptAt:date,count:4,lastError:'private reason',providerBinding:'secret'})},
 siteConfig:{findUnique:wrap('siteConfig','findUnique',{updatedAt:date,media:'secret'})}};
 return {prisma,calls};
}
test('human developer only: system terminal, inactive, other roles denied',()=>{
 const valid={id:'x',unitId,role:'DEVELOPER',position:'Desenvolvedor',isActive:true};assert.equal(isHumanDeveloper(valid),true);assert.equal(isHumanDeveloper({...valid,position:'Sistema'}),false);assert.equal(isHumanDeveloper({...valid,effectiveRole:'SYSTEM'}),false);assert.equal(isHumanDeveloper({...valid,role:'ADMIN'}),false);assert.equal(isHumanDeveloper({...valid,isActive:false}),false);assert.equal(isHumanDeveloper({...valid,unitId:null}),false);let code;requireHumanDeveloper({user:{...valid,position:'Sistema'}},{status:n=>({json:()=>{code=n}})},()=>assert.fail('terminal passed'));assert.equal(code,403);
});
test('each DB query scoped to unit, explicit select and no sensitive metric data',async()=>{
 const {prisma,calls}=mock();const rawIo={sockets:{sockets:new Map([['socket-a',{user:{unitId,role:'RECEPTION',name:'secret name',id:'secret id'}}],['other',{user:{unitId:'unit-b',role:'DEVELOPER',name:'other unit'}}]])}};
 const snap=await collectDeveloperPanel({prisma,rawIo,unitId,now:()=>time});assert.equal(snap.devices.socketCount,1);assert.deepEqual(snap.devices.terminals,[{role:'RECEPTION',count:1}]);assert.equal(snap.devices.printStations[0].online,true);assert.equal(snap.devices.printStations[0].ready,false);assert.equal(snap.devices.printJobs.SPOOLED,3);assert.equal(snap.integrations.gestao.failed,true);assert.equal(snap.auditLogs[1].action,'OCULTO');assert.equal(snap.auditLogs[1].entityType,'OCULTO');
 for(const c of calls){assert.ok(JSON.stringify(c.args.where).includes(unitId),c.name+': '+JSON.stringify(c.args));assert.ok(!JSON.stringify(c.args).includes('secret'));}const serialized=JSON.stringify(snap);for(const forbidden of ['secret','private','socket-a','unit-b','other unit','tokenHash','providerBinding','payload','details','actorId','cpf','password','pixKey'])assert.ok(!serialized.includes(forbidden),forbidden);
});
test('partial query failures do not appear as zero or healthy',async()=>{const {prisma}=mock();prisma.auditEvent.findMany=async()=>{throw Error('private')};prisma.directPrintStation.findMany=async()=>{throw Error('private')};prisma.$queryRaw=async()=>{throw Error('private')};const snap=await collectDeveloperPanel({prisma,unitId,now:()=>time});assert.equal(snap.runtime.databaseOk,false);assert.equal(snap.runtime.dbLatencyMs,undefined);assert.equal(snap.devices.printStations,undefined);assert.equal(snap.auditAvailable,false);assert.equal(snap.auditLogs,undefined);assert.equal(snap.devices.socketCount,undefined);assert.equal(snap.counters.lockersAvailable,2)});
test('cache deduplicates concurrent requests by unit, expires and isolates',async()=>{let calls=0,now=time;const load=createDeveloperSnapshotLoader({ttlMs:100,now:()=>now,collect:async opts=>({unit:opts.unitId,n:++calls})});const [a,b,c]=await Promise.all([load({unitId:'a'}),load({unitId:'a'}),load({unitId:'b'})]);assert.deepEqual(a,b);assert.notEqual(a.n,c.n);now+=101;assert.notEqual((await load({unitId:'a'})).n,a.n);assert.equal(calls,3)});
test('telemetry bounded, time window, isolated unit and only aggregate',()=>{let now=time;const t=createDeveloperTelemetry({now:()=>now,maxSamples:3,maxUnits:2,windowMs:100});for(const n of [1,2,3,100])t.record('a',n,n===100?500:200);t.record('b',99,200);assert.deepEqual(t.snapshot('a'),{count:3,p50:3,p95:100,p99:100,errors:1,windowSeconds:.1,maxSamples:3,source:'authenticated-unit-request-sample'});assert.equal(t.snapshot('b').count,1);t.record('c',10,200);assert.equal(t.snapshot('a').count,0);now+=101;assert.equal(t.snapshot('c').count,0);});
