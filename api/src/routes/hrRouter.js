import { Router } from 'express';

export function createHrRouter({service,middleware=[]}) {
  const router=Router();
  router.use(...middleware);
  const run=fn=>async(req,res)=>{
    try{res.json(await fn(req));}
    catch(error){const status=[400,403,404,409].includes(error.status)?error.status:500;res.status(status).json({error:status===500?'Não foi possível realizar a operação.':error.message});}
  };
  router.get('/status',run(r=>service.readiness(r.user)));
  router.get('/me/:kind',run(r=>service.mine(r.user,r.params.kind,r.query.page)));
  router.post('/me/suggestion',run(r=>service.suggest(r.user,r.body)));
  router.patch('/me/assignments/:id',run(r=>service.submit(r.user,r.params.id,r.body)));
  router.get('/admin/employees',run(r=>service.employees(r.user)));
  router.get('/admin/:kind',run(r=>service.management(r.user,r.params.kind,r.query.page)));
  router.post('/admin/:kind',run(r=>service.publish(r.user,r.params.kind,r.body)));
  router.patch('/admin/programs/:kind/:id/close',run(r=>service.close(r.user,r.params.kind,r.params.id,r.body)));
  router.patch('/admin/assignments/:id/verify',run(r=>service.verify(r.user,r.params.id,r.body)));
  router.patch('/admin/suggestions/:id/review',run(r=>service.reviewSuggestion(r.user,r.params.id,r.body)));
  return router;
}