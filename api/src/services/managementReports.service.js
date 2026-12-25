import { calculateAudienceForecast, audienceForecastDates } from './hourlyAudience.service.js';


const MAX_ROWS = 12000;
export const MONEY = x => x == null ? 'Não informado' : Number(x).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const qty = x => Number(x).toLocaleString('pt-BR',{maximumFractionDigits:3});
const n = x => Number(x ?? 0);
const sum = (a,fn) => a.reduce((s,x)=>s+n(fn(x)),0);
const pct = (a,b) => b>0 ? (100*a/b).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%' : 'Não aplicável';

const median = a=>{const b=[...a].sort((x,y)=>x-y);return b.length?(b[Math.floor((b.length-1)/2)]+b[Math.floor(b.length/2)])/2:null};
const minutes = x=>x==null?'Sem registro':qty(x)+' min';
const diffMinutes=(a,b)=>(+new Date(b)-+new Date(a))/60000;
const date=(x,tz)=>x?new Date(x).toLocaleString('pt-BR',{timeZone:tz,dateStyle:'short',timeStyle:'short'}):'—';
const day=(x,tz)=>new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x));
const group=(rows,key)=>{const m=new Map();for(const row of rows){const k=key(row);if(!m.has(k))m.set(k,[]);m.get(k).push(row)}return [...m.entries()]};
const summary=(label,value)=>({label,value:String(value)});
const cols=(labels)=>labels.map((label,i)=>({key:'c'+i,label,width:'flex-1',align:i?'right':'left'}));
const table=(source,labels,rows,stats=[],notes=[],status='available')=>({source,status,notes,columns:cols(labels),rows:rows.map(values=>Object.fromEntries(values.map((v,i)=>['c'+i,String(v??'—')]))),summary:stats.map(([k,v])=>summary(k,v))});
const blocked=(source,reason)=>table(source,['Disponibilidade'],[],[],[reason],'unavailable');
const partial=(t,note)=>({...t,status:'partial',notes:[...t.notes,note]});
async function read(model,args){
 const data=await model.findMany({...args,take:MAX_ROWS+1});
 if(data.length>MAX_ROWS){const e=new Error('REPORT_RANGE_TOO_LARGE');e.status=422;throw e}
 return data;
}
const inPeriod=r=>({gte:r.start,lt:new Date(+r.end+1)});
const cleanCheckin=unitId=>({shift:{unitId},isTest:false,player:{isTest:false}});
const paidOrder=(unitId,r)=>({status:{not:'CANCELLED'},shift:{unitId},checkIn:{isTest:false,player:{isTest:false}},OR:[{checkoutId:{not:null},checkout:{createdAt:inPeriod(r)}},{checkoutId:null,status:{in:['PAID','COMPLETED']},checkIn:{isTest:false,player:{isTest:false},status:'CLOSED',checkoutAt:inPeriod(r)}}]});
const paidItems=(db,u,r)=>read(db.orderItem,{where:{voidedAt:null,order:paidOrder(u,r)},select:{quantity:true,totalPrice:true,totalCostSnapshot:true,labelSnapshot:true,productId:true,product:{select:{name:true,category:{select:{name:true}}}}}});
const realCheckouts=(db,u,r)=>read(db.checkout,{where:{shift:{unitId:u},createdAt:inPeriod(r),checkoutAccountRecords:{some:{checkIn:{isTest:false,player:{isTest:false}}},none:{checkIn:{OR:[{isTest:true},{player:{isTest:true}}]}}}},select:{id:true,total:true,change:true,createdAt:true}});

const byStatus = (src,rows,notes=[]) => table(src,['Estado','Registros'],group(rows,x=>x.status??'Não informado').map(([k,v])=>[k,v.length]),[['Registros',rows.length]],notes);
const costKnown=x=>x.totalCostSnapshot!==null&&x.totalCostSnapshot!==undefined;
export function contribution(rows){
 const known=rows.filter(costKnown),total=sum(rows,x=>x.totalPrice),covered=sum(known,x=>x.totalPrice),cost=sum(known,x=>x.totalCostSnapshot);
 return {total,covered,cost,margin:known.length?covered-cost:null,coverage:pct(covered,total),knownLines:known.length,unknownLines:rows.length-known.length};
}
export function cashResult(revenue,fees,expenses,withdrawals){return {contributionBeforeCmv:revenue-fees-expenses,selectedCashOutflowBalance:revenue-fees-expenses-withdrawals}}

export const EXTENDED_REPORT_IDS = Object.freeze(['fin_open','fin_ticket','fin_mix','fin_margin','port_audience','port_resources','port_incidents','ven_delivery','est_orders','est_validity','est_quotes','est_production','est_cmv','rh_links','rh_journey','rh_development','crm_frequency','crm_conversion','mkt_publications','mkt_careers','mkt_traffic','dj_playback','dj_suggestions','dj_interventions','dj_refusals','sys_audit','sys_print','sys_support','sys_security','sys_availability']);
export async function runExtendedReport({db,reportId,unitId:u,range:r,actor,journey,cmv,journeyPage=1,journeySnapshot,now=new Date()}){
 const tz=r.timeZone||'America/Sao_Paulo', range=inPeriod(r), fmt=x=>date(x,tz), unitPeriod={unitId:u,createdAt:range};
 switch(reportId){
 case 'fin_open':{
  const a=await read(db.checkIn,{where:{...cleanCheckin(u),status:'OPEN'},select:{comandaCode:true,createdAt:true,entryPrice:true,entryDiscount:true,orders:{where:{status:'UNPAID'},select:{totalAmount:true}}}});
  const amount=x=>Math.max(0,n(x.entryPrice)-n(x.entryDiscount))+sum(x.orders,o=>o.totalAmount);
  return table('Comandas abertas e pedidos não pagos',['Comanda','Abertura','Idade','Saldo estimado'],a.map(x=>[x.comandaCode,fmt(x.createdAt),minutes(diffMinutes(x.createdAt,now)),MONEY(amount(x))]),[['Abertas',a.length],['Valor estimado',MONEY(sum(a,amount))]],['Posição atual. Não é receita e não inclui descontos/encargos futuros de checkout.']);
 }
 case 'fin_ticket':{
  const a=await realCheckouts(db,u,r),total=sum(a,x=>x.total),value=a.length?total/a.length:null;
  return table('Checkouts liquidados (sem testes)',['Data','Liquidados','Receita','Ticket médio'],group(a,x=>day(x.createdAt,tz)).map(([k,v])=>[k,v.length,MONEY(sum(v,x=>x.total)),MONEY(sum(v,x=>x.total)/v.length)]),[['Checkouts',a.length],['Faturamento liquidado',MONEY(total)],['Ticket médio',MONEY(value)],['Mediana',MONEY(median(a.map(x=>n(x.total))))]],['Ticket por checkout, não por pessoa/comanda. Checkouts mistos com testes ou sem contas são excluídos.']);
 }
 case 'fin_mix':{
  const a=await read(db.checkoutAccount,{where:{checkout:{shift:{unitId:u},createdAt:range},checkIn:{...cleanCheckin(u)}},select:{subtotal:true,total:true,discount:true,checkoutId:true,checkIn:{select:{entryPrice:true,entryDiscount:true,orders:{where:{status:{in:['PAID','COMPLETED']},checkoutId:{not:null}},select:{checkoutId:true,totalAmount:true}}}}}});
  const entry=x=>Math.max(0,n(x.checkIn.entryPrice)-n(x.checkIn.entryDiscount));
  const cons=x=>sum(x.checkIn.orders.filter(o=>o.checkoutId===x.checkoutId),o=>o.totalAmount);
  const e=sum(a,entry),c=sum(a,cons),subtotal=sum(a,x=>x.subtotal),discount=sum(a,x=>x.discount),liquid=sum(a,x=>x.total);
  return table('Contas de checkout e pedidos vinculados',['Componente','Valor'],[['Entrada após desconto imediato',MONEY(e)],['Consumo bruto registrado',MONEY(c)],['Outros/diferença sem classificação',MONEY(subtotal-e-c)],['Descontos do checkout',MONEY(discount)],['Total líquido das contas',MONEY(liquid)]],[['Contas',a.length],['Subtotal',MONEY(subtotal)],['Descontos',MONEY(discount)],['Liquidado',MONEY(liquid)]],['Não distribui descontos de checkout artificialmente entre entrada e consumo. Diferença inclui encargos/outros valores registrados no subtotal.']);
 }
 case 'fin_margin':{
  const a=await paidItems(db,u,r),m=contribution(a);
  return partial(table('Itens liquidados e custo histórico congelado',['Categoria','Receita bruta de itens','Receita coberta','CMV conhecido','Margem bruta coberta'],group(a,x=>x.product?.category?.name||'Geral').map(([k,v])=>{const p=contribution(v);return[k,MONEY(p.total),MONEY(p.covered),MONEY(p.cost),MONEY(p.margin)]}),[['Receita de itens',MONEY(m.total)],['Custo conhecido',MONEY(m.cost)],['Margem bruta coberta',MONEY(m.margin)],['Cobertura de receita',m.coverage],['Linhas sem custo',m.unknownLines]],['Margem de itens antes dos descontos do checkout, taxas e despesas; não é lucro nem DRE. Não substitui custo ausente por preço atual.']),'Cobre somente itens com custo congelado.');
 }
 case 'port_audience':{
  const {lastWeek}=audienceForecastDates(now);
  const [a,s]=await Promise.all([read(db.checkIn,{where:{...cleanCheckin(u),status:{in:['OPEN','CLOSED']},createdAt:{lte:now},OR:[{checkoutAt:null},{checkoutAt:{gte:lastWeek}}]},select:{createdAt:true,checkoutAt:true,status:true,checkInEventRecords:{where:{kind:{in:['OPENED','REOPENED','CHECKED_OUT','CANCELLED']},createdAt:{lte:now}},select:{kind:true,createdAt:true}}}}),read(db.shift,{where:{unitId:u,openedAt:{lte:now},OR:[{closedAt:null},{closedAt:{gte:lastWeek}}]},select:{openedAt:true,closedAt:true}})]);
  const x=calculateAudienceForecast(a,s,now);
  return table('Mesmo cálculo de ocupação do painel operacional',['Hora','Real','Previsão','Fonte'],x.chartData.map(b=>[b.hour,b.kind==='actual'?qty(b.today):'—',b.kind==='forecast'?qty(b.today):'—',b.kind==='actual'?'Observado':b.source==='lastWeek'?'Semana anterior':b.source==='yesterday'?'Dia anterior':'Sem base']),[['Pico real',x.peak.count+' · '+x.peak.hour]],['Hoje: ocupação média temporal derivada dos eventos; previsões não são fatos. Hora corrente parcial. Não inclui testes.']);
 }
 case 'port_resources':{
  const [a,b]=await Promise.all([read(db.locker,{where:{unitId:u},select:{status:true,holdUntil:true,tier:{select:{name:true}}}}),read(db.wristband,{where:{unitId:u},select:{status:true}})]);
  const rows=[...group(a,x=>(x.tier?.name||'Sem tamanho')+' · '+(x.status==='AVAILABLE'&&x.holdUntil&&+new Date(x.holdUntil)>+now?'RESERVED':x.status)).map(([k,v])=>['Armário',k,v.length]),...group(b,x=>x.status).map(([k,v])=>['Pulseira',k,v.length])];
  return table('Estado atual dos armários e pulseiras',['Recurso','Grupo / estado','Quantidade'],rows,[['Armários',a.length],['Pulseiras',b.length]],['Fotografia atual. Não expõe identificadores NFC nem simula histórico.']);
 }
 case 'port_incidents':{
  const a=await read(db.incident,{where:{OR:[{unitId:u,checkInId:null},{checkIn:{...cleanCheckin(u)}}],createdAt:range},select:{category:true,isBlock:true,reviewStatus:true,blockExpiresAt:true,incidentKind:true}});
  const b=await read(db.lostFoundItem,{where:{unitId:u,foundOn:{gte:r.startDateOnly,lte:r.endDateOnly}},select:{type:true,status:true}});
  return table('Ocorrências, bloqueios e achados',['Origem','Categoria','Estado','Quantidade'],[...group(a,x=>JSON.stringify([x.incidentKind||x.category,x.reviewStatus||'Sem revisão'])).map(([k,v])=>['Ocorrência',...JSON.parse(k),v.length]),...group(b,x=>JSON.stringify([x.type,x.status])).map(([k,v])=>['Achados',...JSON.parse(k),v.length])],[['Ocorrências',a.length],['Bloqueios registrados',a.filter(x=>x.isBlock).length],['Achados registrados',b.length]],['Relatório agregado; sem narrativas, identidade, contatos ou documentos.']);
 }
 case 'ven_abc':{
  const a=await paidItems(db,u,r),p=group(a,x=>x.productId).map(([,v])=>({name:v[0].labelSnapshot||v[0].product?.name||'Produto',category:v[0].product?.category?.name||'Geral',qty:sum(v,x=>x.quantity),...contribution(v)})).sort((x,y)=>y.total-x.total),m=contribution(a);
  let cumulative=0;
  return table('Itens liquidados e snapshots de custo',['Curva','Produto','Categoria','Quantidade','Receita bruta','CMV conhecido','Cobertura','Margem bruta coberta'],p.map(x=>{const before=m.total>0?100*cumulative/m.total:100;const curve=before<80?'A':before<95?'B':'C';cumulative+=x.total;return[curve,x.name,x.category,qty(x.qty),MONEY(x.total),MONEY(x.cost),x.coverage,MONEY(x.margin)]}),[['Receita bruta de itens',MONEY(m.total)],['CMV conhecido',MONEY(m.cost)],['Cobertura de receita',m.coverage],['Itens sem custo',m.unknownLines]],['Competência pela liquidação; descontos/encargos do checkout não alocados por produto. Custo ausente não é custo zero.'],m.unknownLines?'partial':'available');
 }
 case 'ven_delivery':{
  const a=await read(db.orderItem,{where:{voidedAt:null,fulfillmentStation:{not:'NONE'},order:{...{shift:{unitId:u},checkIn:{isTest:false,player:{isTest:false}},status:{not:'CANCELLED'}},createdAt:range}},select:{fulfillmentStation:true,fulfillmentStatus:true,consumedAt:true,deliveredAt:true,order:{select:{createdAt:true}}}});
  const lag=x=>x.deliveredAt?diffMinutes(x.order.createdAt,x.deliveredAt):null;const valid=v=>v.map(lag).filter(x=>x!==null&&x>=0);
  return table('Fila registrada de itens e carimbos de entrega',['Estação','Entregues','Pendentes','Mediana até entrega','Amostras'],group(a,x=>x.fulfillmentStation).map(([k,v])=>[k,v.filter(x=>x.fulfillmentStatus==='DELIVERED').length,v.filter(x=>x.fulfillmentStatus==='PENDING').length,minutes(median(valid(v))),valid(v).length]),[['Itens na fila',a.length],['Entregues',a.filter(x=>x.fulfillmentStatus==='DELIVERED').length],['Pendentes',a.filter(x=>x.fulfillmentStatus==='PENDING').length]],['Coorte por criação do pedido; tempo entre pedido e entrega, não tempo isolado de preparo.']);
 }
 case 'est_orders':{
  const a=await read(db.purchaseOrder,{where:unitPeriod,select:{id:true,status:true,paymentStatus:true,paidAmount:true,freightCost:true,discountAmount:true,supplier:{select:{name:true}},purchaseOrderItemRecords:{select:{quantity:true,unitCost:true}},stockReceiptRecords:{where:{status:'CONFIRMED'},select:{stockReceiptItemRecords:{select:{quantity:true,unitCost:true}}}}}});
  const orderValue=x=>x.purchaseOrderItemRecords.some(y=>y.unitCost==null)?null:Math.max(0,sum(x.purchaseOrderItemRecords,y=>n(y.quantity)*n(y.unitCost))+n(x.freightCost)-n(x.discountAmount));
  const received=x=>sum(x.stockReceiptRecords,y=>sum(y.stockReceiptItemRecords,z=>n(z.quantity)*n(z.unitCost)));
  const committed=a.filter(x=>['ORDERED','PARTIALLY_RECEIVED','RECEIVED'].includes(x.status)),known=committed.filter(x=>orderValue(x)!=null);
  return table('Pedidos, recebimentos confirmados e pagamentos',['Pedido','Fornecedor','Estado','Valor do pedido','Recebido','Pagamento','Pago'],a.map(x=>[x.id.slice(0,8),x.supplier.name,x.status,MONEY(orderValue(x)),MONEY(received(x)),x.paymentStatus,MONEY(x.paidAmount)]),[['Pedidos',a.length],['Comprometido conhecido',MONEY(sum(known,orderValue))],['Sem custo completo',committed.length-known.length],['Recebido',MONEY(sum(committed,received))],['Pago',MONEY(sum(committed,x=>x.paidAmount))]],['Coorte por criação do pedido; rascunhos/cancelados não entram nos totais; recebimento e pagamento podem ocorrer depois do período.']);
 }
 case 'est_validity':{
  const a=await read(db.inventoryLot,{where:{unitId:u,status:'ACTIVE',remainingQty:{gt:0}},select:{lotCode:true,expiresAt:true,remainingQty:true,unitLabel:true,inventoryItem:{select:{name:true}}},orderBy:{expiresAt:'asc'}});
  const hours=x=>(+new Date(x.expiresAt)-+now)/3600000;
  return table('Lotes ativos com saldo',['Item','Lote','Saldo','Validade','Estado'],a.map(x=>[x.inventoryItem.name,x.lotCode,qty(x.remainingQty)+' '+x.unitLabel,fmt(x.expiresAt),hours(x)<0?'Vencido':hours(x)<=24?'24h':hours(x)<=48?'48h':'Regular']),[['Ativos',a.length],['Vencidos',a.filter(x=>hours(x)<0).length],['Vencem em até 24h',a.filter(x=>hours(x)>=0&&hours(x)<=24).length],['24–48h',a.filter(x=>hours(x)>24&&hours(x)<=48).length]],['Posição atual; etiqueta impressa não confirma adesão no item.']);
 }
 case 'est_quotes':{
  const a=await read(db.quoteOffer,{where:{quoteRound:{unitId:u},createdAt:range,inventoryItem:{unitId:u},supplier:{unitId:u}},select:{supplier:{select:{name:true}},inventoryItem:{select:{name:true}},quoteRound:{select:{title:true,status:true}},offeredPackContent:true,baseUnit:true,packPrice:true,freightCost:true,discountAmount:true,isCompatible:true,isSelected:true,status:true,validUntil:true}});
  return table('Cotações registradas (sem inferir economia)',['Rodada','Item','Fornecedor','Embalagem','Preço pacote','Preço base sem frete','Frete','Desconto','Situação'],a.map(x=>[x.quoteRound.title,x.inventoryItem.name,x.supplier.name,qty(x.offeredPackContent)+' '+x.baseUnit,MONEY(x.packPrice),n(x.offeredPackContent)>0?(n(x.packPrice)/n(x.offeredPackContent)).toLocaleString('pt-BR',{maximumFractionDigits:4}):'Não informado',MONEY(x.freightCost),MONEY(x.discountAmount),x.status+' · '+(x.isSelected?'Selecionada':x.isCompatible?'Compatível':'Incompatível')]),[['Ofertas',a.length],['Compatíveis',a.filter(x=>x.isCompatible).length],['Selecionadas',a.filter(x=>x.isSelected).length]],['Preço base não incorpora frete/desconto; comparador de Compras continua sendo fonte para decisão.']);
 }
 case 'est_production':{
  const a=await read(db.productionBatch,{where:{unitId:u,producedAt:range},select:{lotCode:true,producedQty:true,unitCost:true,totalCost:true,producedAt:true,recipe:{select:{name:true}},recipeVersion:{select:{versionNumber:true}},outputInventoryItem:{select:{baseUnit:true}}}});
  return table('Lotes de produção e versões de ficha técnica',['Lote','Receita','Versão','Rendimento','Custo','Produção'],a.map(x=>[x.lotCode,x.recipe.name,x.recipeVersion.versionNumber,qty(x.producedQty)+' '+x.outputInventoryItem.baseUnit,MONEY(x.totalCost),fmt(x.producedAt)]),[['Lotes',a.length],['Custo total',MONEY(sum(a,x=>x.totalCost))]],['Quantidades de unidades diferentes não são somadas.']);
 }
 case 'est_cmv':{
  if(!cmv)return blocked('Fechamento CMV','Serviço de fechamento indisponível.');
  const x=await cmv({actor,from:r.startKey,to:r.endKey});
  return table('Motor de fechamento de CMV já utilizado em Compras',['Produto','Receita bruta','Quantidade','Custo teórico','CMV %','Fonte'],x.productSales.map(p=>[p.productName,MONEY(p.revenue),qty(p.qtySold),p.costSource==='Sem ficha'?'Não informado':MONEY(p.theoreticalCost),p.theoreticalCmvPct==null?'Não informado':qty(p.theoreticalCmvPct)+'%',p.costSource]),[['CMV medido',MONEY(x.inventoryCmv.measuredCmvBrl)],['CMV teórico',MONEY(x.theoreticalCmv.theoreticalCmvBrl)],['Cobertura',qty(x.theoreticalCmv.mappedRevenuePct)+'%'],['Receita sem ficha',MONEY(x.theoreticalCmv.unmappedSalesRevenueBrl)]],[x.period.valuationPolicy,'Detalhamento dos até 40 produtos de maior receita, conforme fechamento de Compras.']);
 }
 case 'rh_links':{
  const [a,b,c]=await Promise.all([read(db.user,{where:{unitId:u},select:{role:true,isActive:true,staffProfile:{select:{sector:true}},solidesDpLinks:{where:{unitId:u},select:{id:true}},solidesGestaoLinks:{where:{unitId:u},select:{id:true}}}}),db.solidesGestaoDirectory.count({where:{unitId:u,active:true,present:true}}),db.solidesGestaoDirectory.count({where:{unitId:u,present:true}})]);
  return table('Contas Vórtice, vínculos e diretório Sólides Gestão',['Perfil','Contas','Ativas','Vínculo RH','Vínculo DP'],group(a,x=>x.role).map(([k,v])=>[k,v.length,v.filter(x=>x.isActive).length,v.filter(x=>x.solidesGestaoLinks.length).length,v.filter(x=>x.solidesDpLinks.length).length]),[['Contas do Vórtice',a.length],['RH ativos no diretório',b],['RH presentes no diretório',c]],['Contas de sistema/avulsas não equivalem a colaboradores. Vínculo cadastral não é prova de contrato ativo.']);
 }
 case 'rh_journey':{
  if(!journey)return blocked('Sólides DP','Integração oficial indisponível.');
  if(+r.end-+r.start>=31*86400000)return blocked('Sólides DP','Selecione até 31 dias para a consulta oficial.');
  let data;try{data=await journey(actor,{from:r.startKey,to:r.endKey,page:String(journeyPage),...(journeySnapshot?{snapshot:journeySnapshot}:{})});}catch(e){if(e.status&&e.status<500)throw e;return blocked('Sólides DP','Não foi possível consultar o provedor oficial. Nenhum saldo estimado foi utilizado.')}
  const rows=data.rows;
  const result=table('Jornada gerencial oficial do Sólides DP',['Colaborador','Escala','Saldo (min)','Trabalhado (min)','Planejado (min)','Estado'],rows.map(x=>[x.name,x.currentSchedule??'Sem informação',x.totalMinutes??'Sem informação',x.workedMinutes??'Sem informação',x.plannedMinutes??'Sem informação',x.balanceStatus]),[['Vínculos nesta página',rows.length],['Saĺdo disponível',rows.filter(x=>x.balanceStatus==='available').length],['Sem saldo informado',rows.filter(x=>x.balanceStatus!=='available').length]],['Dados oficiais consultados, sem converter ausências em zero. Escala é a vigente no momento da consulta.'],rows.some(x=>x.balanceStatus!=='available')?'partial':'available');
  return {...result,pagination:{total:data.total??rows.length,page:journeyPage,nextPage:data.nextPage,snapshot:data.snapshot}};
 }
 case 'rh_development':{
  const [a,b,c,d]=await Promise.all([read(db.solidesDpRequest,{where:unitPeriod,select:{status:true}}),read(db.hrProgram,{where:unitPeriod,select:{kind:true,status:true}}),read(db.hrAssignment,{where:{program:{unitId:u,createdAt:range},employee:{unitId:u}},select:{status:true}}),read(db.hrSuggestion,{where:unitPeriod,select:{status:true}})]);
  return table('Solicitações locais, programas, atribuições e sugestões',['Tipo','Estado','Quantidade'],[...group(a,x=>x.status).map(([k,v])=>['Solicitação DP',k,v.length]),...group(b,x=>x.kind+' · '+x.status).map(([k,v])=>['Programa',k,v.length]),...group(c,x=>x.status).map(([k,v])=>['Atribuição',k,v.length]),...group(d,x=>x.status).map(([k,v])=>['Sugestão',k,v.length])],[['Solicitações locais',a.length],['Programas',b.length],['Atribuições',c.length],['Sugestões',d.length]],['Solicitações registradas no Vórtice, não o universo do provedor; sem respostas ou informações pessoais.']);
 }
 case 'crm_frequency':{
  const a=await read(db.checkIn,{where:{...cleanCheckin(u),status:{in:['OPEN','CLOSED']},createdAt:range},select:{clientAccountId:true}});
  const identified=a.filter(x=>x.clientAccountId),g=group(identified,x=>x.clientAccountId),rec=g.filter(([,v])=>v.length>1).length;
  return table('Check-ins e clientes identificados',['Faixa de visitas','Clientes únicos'],group(g,([,v])=>v.length===1?'1 visita':v.length<=3?'2–3 visitas':'4+ visitas').map(([k,v])=>[k,v.length]),[['Identificados',g.length],['Recorrentes no período',rec],['Recorrência',pct(rec,g.length)],['Visitas avulsas',a.length-identified.length]],['Uma conta identificada = um cliente; visitas avulsas não são pessoas únicas.']);
 }
 case 'crm_conversion':{
  const a=await read(db.clientVoucherClaim,{where:{unitId:u,issuedAt:range},select:{status:true,usedAt:true,campaignCoupon:{select:{name:true}}}});
  const used=x=>Boolean(x.usedAt)&&+new Date(x.usedAt)<=+now;
  return table('Coorte de convites emitidos',['Campanha','Emitidos','Usados','Conversão'],group(a,x=>x.campaignCoupon.name||'Sem nome').map(([k,v])=>[k,v.length,v.filter(used).length,pct(v.filter(used).length,v.length)]),[['Emitidos',a.length],['Usados até agora',a.filter(used).length],['Conversão da coorte',pct(a.filter(used).length,a.length)]],['Coorte por data de emissão; uso pode ocorrer depois do período selecionado. Não inclui visitas ao site.']);
 }
 case 'mkt_publications':{
  const [a,b]=await Promise.all([read(db.sitePost,{where:unitPeriod,select:{category:true,status:true}}),read(db.siteContactMessage,{where:unitPeriod,select:{topic:true,status:true}})]);
  return table('Posts e contatos recebidos',['Origem','Categoria','Estado','Quantidade'],[...group(a,x=>JSON.stringify([x.category,x.status])).map(([k,v])=>['Publicação',...JSON.parse(k),v.length]),...group(b,x=>JSON.stringify([x.topic,x.status])).map(([k,v])=>['Contato',...JSON.parse(k),v.length])],[['Posts criados',a.length],['Contatos recebidos',b.length]],['Coorte por criação; estado atual. Sem dados de contato ou conteúdo de mensagem.']);
 }
 case 'mkt_careers':{
  const a=await read(db.careerApplication,{where:unitPeriod,select:{area:true,status:true}});
  return table('Candidaturas enviadas pelo site',['Área','Estado','Quantidade'],group(a,x=>JSON.stringify([x.area,x.status])).map(([k,v])=>[...JSON.parse(k),v.length]),[['Recebidas no período',a.length]],['Estado atual das candidaturas recebidas no período. Sem nome, currículo ou contato.']);
 }

 case 'mkt_traffic':{
  const [a,contacts,careers,claims]=await Promise.all([read(db.reportMetricBucket,{where:{unitId:u,kind:'SITE_PAGE_VIEW',bucketAt:range},select:{bucketAt:true,dimension:true,count:true},orderBy:{bucketAt:'asc'}}),read(db.siteContactMessage,{where:unitPeriod,select:{createdAt:true}}),read(db.careerApplication,{where:unitPeriod,select:{createdAt:true}}),read(db.clientVoucherClaim,{where:{unitId:u,issuedAt:range},select:{issuedAt:true}})]);
  if(!a.length)return blocked('Visualizações anônimas do site','Nenhuma visualização coletada neste período. Não existe histórico retroativo nem identificação de visitantes.');
  const views=sum(a,x=>x.count),first=+new Date(a[0].bucketAt);
  const actions=[...contacts.map(x=>({at:x.createdAt})),...careers.map(x=>({at:x.createdAt})),...claims.map(x=>({at:x.issuedAt}))].filter(x=>+new Date(x.at)>=first);
  const daily=group(a,x=>day(x.bucketAt,tz));
  return partial(table('Contagem agregada de visualizações e ações registradas',['Data','Visualizações','Ações registradas'],daily.map(([k,v])=>[k,sum(v,x=>x.count),actions.filter(x=>day(x.at,tz)===k).length]),[['Visualizações registradas',views],['Ações registradas após primeira coleta',actions.length],['Ações por 100 visualizações',pct(actions.length,views)]],['Ações: contato, candidatura e emissão de convite. Não correlaciona pessoa/sessão e não é taxa de conversão individual. A contagem pode incluir repetições e robôs. Nenhum identificador de visitante é coletado.']),'Cobertura começa na primeira visualização registrada: '+fmt(a[0].bucketAt)+'.');
 } case 'dj_playback':{
  const a=await read(db.djQueueItem,{where:{unitId:u,createdAt:range,OR:[{checkInId:null},{checkIn:{isTest:false,player:{isTest:false}}}]},select:{source:true,status:true,track:{select:{title:true,artist:true}},startedAt:true,finishedAt:true}});
  return table('Fila DJ e Jukebox registrada',['Origem','Estado','Música / artista','Quantidade'],group(a,x=>JSON.stringify([x.source,x.status,x.track.title+' · '+x.track.artist])).map(([k,v])=>[...JSON.parse(k),v.length]).sort((a,b)=>b[3]-a[3]),[['Itens de fila',a.length],['Reproduzidos',a.filter(x=>x.status==='PLAYED').length],['Pedidos Jukebox',a.filter(x=>x.source==='JUKEBOX').length]],['Coorte de itens inseridos; estado atual. Histórico depende da retenção da fila.']);
 }
 case 'dj_suggestions':{
  const a=await read(db.djSuggestion,{where:unitPeriod,select:{status:true,title:true,artist:true}});
  return table('Sugestões musicais',['Música','Artista','Estado','Quantidade'],group(a,x=>JSON.stringify([x.title,x.artist,x.status])).map(([k,v])=>[...JSON.parse(k),v.length]),[['Sugestões',a.length]],['Não inclui WhatsApp nem identidade de solicitante.']);
 }
 case 'dj_interventions':{
  const a=await read(db.auditEvent,{where:{...unitPeriod,action:{in:['DJ_PLAYBACK_RESUMED','DJ_PLAYBACK_PAUSED','DJ_QUEUE_OVERRIDE_ADDED','DJ_QUEUE_ITEM_VETOED','DJ_PLAYLIST_ACTIVATED','DJ_AUDIO_MUTE_CHANGED','DJ_GUEST_STARTED']}},select:{action:true,createdAt:true}});
  return partial(table('Auditoria de intervenções DJ',['Ação','Quantidade'],group(a,x=>x.action).map(([k,v])=>[k,v.length]),[['Eventos registrados',a.length]],['Apenas ações que geraram auditoria. Não inferir reproduções ou ações anteriores ao registro.']),'Cobertura depende das versões em operação.');
 }
 case 'dj_refusals':{
  const a=await read(db.reportMetricBucket,{where:{unitId:u,kind:'JUKEBOX_REFUSED',bucketAt:range},select:{dimension:true,count:true}});
  const sample=await db.reportMetricBucket.count({where:{unitId:u,kind:'HEALTH_SAMPLE',bucketAt:range}});
  if(!sample&&!a.length)return blocked('Registro agregado de recusas Jukebox','Sem cobertura da coleta no período. Não é possível inferir ausência de recusas.');
  return partial(table('Respostas de recusa registradas',['Código HTTP','Quantidade'],group(a,x=>x.dimension).map(([k,v])=>[k,sum(v,x=>x.count)]),[['Recusas registradas',sum(a,x=>x.count)],['Amostras de processo',sample]],['Conta apenas rejeições registradas pela rota autenticada de pedidos; não inclui bloqueios prévios de rate limit, erros técnicos ou histórico anterior.']),'Contagem agregada, sem dados de cartão, cliente ou música.');
 } case 'sys_audit':{
  const a=await read(db.auditEvent,{where:unitPeriod,select:{action:true,entityType:true,createdAt:true}});
  return table('Trilha de auditoria da unidade',['Entidade','Ação','Quantidade'],group(a,x=>JSON.stringify([x.entityType,x.action])).map(([k,v])=>[...JSON.parse(k),v.length]),[['Eventos',a.length]],['Exporta contagens, nunca detalhes privados ou credenciais.']);
 }
 case 'sys_print':{
  const [a,b]=await Promise.all([read(db.directPrintJob,{where:unitPeriod,select:{status:true,station:{select:{label:true}}}}),read(db.directPrintStation,{where:{unitId:u},select:{label:true,enabled:true,ready:true,lastSeenAt:true}})]);
  return table('Fila e estações do Connect',['Estação','Estado','Quantidade / última comunicação'],[...group(a,x=>JSON.stringify([x.station.label,x.status])).map(([k,v])=>[...JSON.parse(k),v.length]),...b.map(x=>[x.label,x.enabled?(x.ready?'Pronta (último estado)':'Não pronta'):'Desativada',fmt(x.lastSeenAt)])],[['Trabalhos registrados',a.length],['Estações cadastradas',b.length]],['SPOOLED não confirma impressão física. Trabalhos expirados/removidos podem não estar no histórico.']);
 }
 case 'sys_support':{
  const a=await read(db.supportTicket,{where:unitPeriod,select:{status:true,createdAt:true,resolvedAt:true}});
  const l=a.filter(x=>x.resolvedAt).map(x=>diffMinutes(x.createdAt,x.resolvedAt)).filter(x=>x>=0);
  return table('Chamados internos',['Estado','Quantidade'],group(a,x=>x.status).map(([k,v])=>[k,v.length]),[['Chamados',a.length],['Resolvidos com horário',l.length],['Mediana até resolver',minutes(median(l))]],['Estado atual dos chamados abertos no período. Não inclui descrições ou anexos.']);
 }
 case 'sys_security':{
  const a=await read(db.auditEvent,{where:{...unitPeriod,OR:[{action:{startsWith:'AUTH_'}},{action:{startsWith:'STAFF_PORTAL_'}},{action:{startsWith:'SOLIDES_DP_LINK_'}}]},select:{action:true}});
  return partial(table('Eventos de segurança auditados',['Ação','Quantidade'],group(a,x=>x.action).map(([k,v])=>[k,v.length]),[['Eventos',a.length]],['Sem credenciais, identificadores, IPs, dados de crachás ou detalhes de falhas.']),'Apenas eventos que o sistema registra; ausência não comprova ausência de incidente.');
 }
 case 'sys_availability':{
  const a=await read(db.reportMetricBucket,{where:{unitId:u,kind:'HEALTH_SAMPLE',bucketAt:range},select:{bucketAt:true},orderBy:{bucketAt:'asc'}});
  if(!a.length)return blocked('Amostras de disponibilidade da API e banco','Nenhuma amostra persistida neste período. Não significa indisponibilidade do serviço.');
  const first=+new Date(a[0].bucketAt),last=Math.min(+r.end,+now),available=new Set(a.map(x=>+new Date(x.bucketAt))),buckets=[];
  for(let at=first;at<=last;at+=600000)buckets.push({at,present:available.has(at)});
  const g=group(buckets,x=>day(x.at,tz));
  return partial(table('Amostras internas a cada 10 minutos',['Data','Amostras confirmadas','Lacunas sem confirmação'],g.map(([k,v])=>[k,v.filter(x=>x.present).length,v.filter(x=>!x.present).length]),[['Amostras confirmadas',available.size],['Lacunas',buckets.filter(x=>!x.present).length],['Cobertura observada',pct(available.size,buckets.length)]],['Amostra confirma API e banco responsivos nesse instante; lacuna significa desconhecido, não indisponível. Não é uptime externo nem monitoramento do site.']),'Cobertura inicia na primeira amostra registrada: '+fmt(a[0].bucketAt)+'.');
 } default:return null;
 }
}