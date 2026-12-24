import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
test('groups render without and with the account query, and with an established group',async()=>{
 const server=await createServer({root,server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'});
 try{
  const {ChatExtraPanel}=await server.ssrLoadModule('/src/components/chat/ChatWorkspacePanels.jsx');
  const user={id:'one',unitId:'u',name:'QA'};
  const props={view:'groups',user,contacts:[],previewGroups:{groups:[{id:'g1',name:'Grupo QA',members:[{id:'one',name:'QA',role:'owner'}],ownerId:'one',invites:[]}],invites:[]}};
  for(const account of [undefined,{data:{user:{name:'QA',directory:{name:'Nome Oficial'}}}}]){
   const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
   const markup=renderToStaticMarkup(React.createElement(QueryClientProvider,{client},React.createElement(ChatExtraPanel,{...props,account})));
   assert.match(markup,/Grupo QA/);assert.match(markup,/Meus grupos/);client.clear();
  }
 }finally{await server.close();}
});
test('chat settings and account profile render the same profile values; a site card shows only explicit linkage',async()=>{
 const server=await createServer({root,server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'});
 try{
  const {ChatPreferences}=await server.ssrLoadModule('/src/components/chat/ChatWorkspacePanels.jsx');
  const {ProfileChatFields,SiteRegistrationCard}=await server.ssrLoadModule('/src/components/configuracoes/ProfilePersonalFields.jsx');
  const user={id:'u1',name:'Exemplo'};
  const form={chatBio:'Bio unificada',chatInstagram:'perfil.exemplo',chatX:'xexemplo',chatBubbleColor:'lilac'};
  const chat=renderToStaticMarkup(React.createElement(ChatPreferences,{user,account:{data:{profile:form,user}},onOpenProfile:()=>{}}));
  const profile=renderToStaticMarkup(React.createElement(ProfileChatFields,{form,formId:'test',setForm:()=>{}}));
  for(const markup of [chat,profile]){
   assert.match(markup,/Bio unificada/);
   assert.match(markup,/perfil.exemplo/);
   assert.match(markup,/xexemplo/);
   assert.match(markup,/data-chat-color="lilac" aria-pressed="true"/);
   assert.match(markup,/workspace-profile-chat-bio/);
  }
  assert.match(chat,/Editar perfil completo/);
  assert.match(renderToStaticMarkup(React.createElement(SiteRegistrationCard,{registration:{linked:true,username:'exemplo',fullName:'Exemplo',email:'site@exemplo.invalid'}})),/@exemplo/);
  assert.match(renderToStaticMarkup(React.createElement(SiteRegistrationCard,{registration:{linked:false}})),/Nenhuma conta/);
  assert.equal(renderToStaticMarkup(React.createElement(SiteRegistrationCard,{})),'');
 }finally{await server.close();}
});
