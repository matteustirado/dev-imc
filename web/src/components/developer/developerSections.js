import {
 Activity, Server, Database, Globe, HardDrive, ScrollText, ChartNoAxesCombined, Monitor, Printer, Fingerprint, ShieldCheck, ClipboardCheck, FlaskConical, KeyRound, Link2, UsersRound, LifeBuoy, History, AudioLines, Laptop, Wrench
} from 'lucide-react';

const section = (id,label,icon,description,parts) => ({id,label,icon,description,parts});

// Each original capability belongs to one workspace. Navigation describes jobs,
// not every button or individual metric.
export const DEV_MODULES = [
 {id:'infra',title:'Infraestrutura',label:'Infraestrutura',desc:'Servidor, banco e disponibilidade',icon:Server,tone:'entry',tabs:[
  section('server','Servidor e API',Server,'Processo, recursos do host e disponibilidade.', ['runtime','host']),
  section('database','Banco de dados',Database,'Saúde e latência do banco.', ['database']),
  section('web','Web e rede',Globe,'Site, DNS, TLS, Cloudflare e disponibilidade externa.', ['web']),
  section('deploy','Storage, backup e versões',HardDrive,'Armazenamento, backups, migrações e versão instalada.', ['storage','maintenanceDeploy','deploy'])
 ]},
 {id:'devices',title:'Dispositivos',label:'Dispositivos',desc:'Operar e diagnosticar equipamentos',icon:Monitor,tone:'return',tabs:[
  section('terminals','Terminais e Connect',Laptop,'Conexões, modos do DEV, agentes e ressincronização.', ['terminals','devterminals','connect','connectivity','resync']),
  section('nfc','Leitores NFC',Fingerprint,'Leitura, autenticação e calibração do equipamento.', ['nfc','calibration']),
  section('printers','Impressoras',Printer,'Configuração, pareamento, teste e fila de impressão.', ['printtools','printers']),
  section('screen','Telão de clipes',AudioLines,'Heartbeat e estado informado pelo player.', ['screen'])
 ]},
 {id:'qa',title:'Testes e manutenção',label:'Testes e manutenção',desc:'Homologação, diagnóstico e correções',icon:Wrench,tone:'entry',tabs:[
  section('operationQA','Comandas e turnos',ClipboardCheck,'Abrir, testar, encerrar e limpar registros; exclusões manuais exigem inspeção.', ['operationQA']),
  section('integrity','Integridade e correção',FlaskConical,'Verificar banco, recursos e vínculos, corrigir com revisão e consultar resultados.', ['checks','operational','relations','resourcesfix','testHistory'])
 ]},
 {id:'monitor',title:'Monitoramento',label:'Monitoramento',desc:'Telemetria, erros e auditoria',icon:Activity,tone:'return',tabs:[
  section('telemetry','Telemetria e erros',ChartNoAxesCombined,'Requisições, latências, erros e diagnóstico do frontend.', ['telemetry','errors','frontend']),
  section('audit','Auditoria',ScrollText,'Eventos recentes e teste explícito de registro.', ['audit','auditTest'])
 ]},
 {id:'security',title:'Segurança e integrações',label:'Segurança',desc:'Acessos e serviços externos',icon:ShieldCheck,tone:'entry',tabs:[
  section('auth','Autenticação e acesso',KeyRound,'Permissões, sessões e autenticação.', ['auth']),
  section('solides','Sólides RH e DP',UsersRound,'Sincronização e vínculos aprovados.', ['solides']),
  section('providers','Site e integrações',Link2,'Publicação, armazenamento, e-mail e integrações externas.', ['site','providers'])
 ]},
 {id:'support',title:'Suporte e versões',label:'Suporte',desc:'Chamados, versões e procedimentos',icon:LifeBuoy,tone:'return',tabs:[
  section('tickets','Chamados',LifeBuoy,'Atender chamados e bugs.', ['tickets']),
  section('release','Notas e procedimentos',History,'Publicar notas, consultar histórico e procedimentos da equipe DEV.', ['release','runbook'])
 ]}
];
