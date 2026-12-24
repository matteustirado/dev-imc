export function sectionStatus(section,integration,syncStatus,insights,native,auditAvailable){
  if(section.capability?.startsWith('native-'))return native?.available===true?'green':'red';
  const configured=integration?.gestao?.configured===true;
  if(section.capability==='catalog-wages')return configured?'yellow':'red';
  if(section.capability?.startsWith('records-'))return configured?(section.capability==='records-profiler'?'green':'yellow'):'red';
  if(section.capability?.startsWith('insights-')){
    if(!configured||!insights)return 'red';
    const type=section.capability.slice(9);
    if(type==='organization'&&insights.people.active>1&&!insights.coverage.managerLinks)return 'yellow';
    if(type==='turnover'&&(insights.coverage.missingAdmission||insights.coverage.missingDismissal||insights.turnover.some(month=>month.rate===null)))return 'yellow';
    if(type==='birthdays'&&insights.coverage.missingBirthdays)return 'yellow';
    if(type==='termination'&&insights.coverage.missingDismissal)return 'yellow';
    return 'green';
  }
  switch(section.capability){
    case 'team-access':case 'team-freela':case 'team-recruitment':case 'clients':case 'guests':case 'client-incidents':case 'announcements':return 'green';
    case 'directory':return configured?(integration.gestao.writeAvailable?'green':'yellow'):'red';
    case 'official-catalogs':return configured?(integration.gestao.catalogWriteAvailable?'green':'yellow'):'red';
    case 'links':return integration?.gestao?.linksEnabled?'green':'red';
    case 'connection':return configured||integration?.dp?.configured?'yellow':'red';
    case 'dp-journey-report':case 'dp-schedules':case 'dp-adjustments':case 'dp-adjustment-records':case 'dp-history':case 'dp-balance':return integration?.dp?.readEnabled===true?'yellow':'red';
    case 'sync':return syncStatus?.enabled&&syncStatus?.configured?(syncStatus.lastSyncedAt&&!syncStatus.lastError?'green':'yellow'):'red';
    case 'sync-audit':return auditAvailable?'green':syncStatus?.enabled&&syncStatus?.configured?'yellow':'red';
    default:return 'red';
  }
}
