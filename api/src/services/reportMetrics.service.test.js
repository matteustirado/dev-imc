import test from 'node:test';
import assert from 'node:assert/strict';
import {metricBucket,metricDimension,recordReportMetric,validPageView,recordHealthyUnits} from './reportMetrics.service.js';
const now=new Date('2026-12-25T14:38:43Z');
test('page view only fixed anonymous category with same origin and nothing else',()=>{
 assert.equal(validPageView({page:'home'},'https://ipanemamensclub.rio','same-origin','https://ipanemamensclub.rio'),true);
 for(const body of [{page:'home',user:'123'},{page:'/novidades/person'},{page:'home',id:'sensitive'}])assert.equal(validPageView(body,'https://ipanemamensclub.rio','same-origin','https://ipanemamensclub.rio'),false);
 assert.equal(validPageView({page:'news'},'https://other.example','cross-site','https://ipanemamensclub.rio'),false);
});
test('bucket widths and refusal codes',()=>{assert.equal(metricBucket('HEALTH_SAMPLE',now).toISOString(),'2026-12-25T14:30:00.000Z');assert.equal(metricBucket('SITE_PAGE_VIEW',now).toISOString(),'2026-12-25T14:00:00.000Z');assert.equal(metricDimension('JUKEBOX_REFUSED','500'),null)});
test('increments anonymous pageviews, health samples are idempotent',async()=>{
 const calls=[];const db={reportMetricBucket:{upsert:async x=>calls.push(x)}};
 assert.equal(await recordReportMetric(db,{unitId:'u',kind:'SITE_PAGE_VIEW',dimension:'home',now}),true);
 assert.equal(await recordReportMetric(db,{unitId:'u',kind:'HEALTH_SAMPLE',dimension:'ready',now}),true);
 assert.deepEqual(calls[0].update,{count:{increment:1}});assert.deepEqual(calls[1].update,{count:1});
 assert.ok(!JSON.stringify(calls).includes('clientId'));
});
test('DB failure does not break business action or fabricate uptime',async()=>{
 const db={$queryRaw:async()=>{throw Error('offline')},unit:{findMany:()=>{throw Error('should not query')}}};
 await recordHealthyUnits(db,now);
 assert.equal(await recordReportMetric({reportMetricBucket:{upsert:async()=>{throw Error('offline')}}},{unitId:'u',kind:'SITE_PAGE_VIEW',dimension:'home',now}),false);
});