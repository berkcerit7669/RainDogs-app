import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const client=fs.readFileSync(new URL('../supabase-data.js',import.meta.url),'utf8');
const helpers=html.slice(html.indexOf('function canDeleteManagedEvent('),html.indexOf('\nfunction managedEvent('));
function harness(user={appAdmin:true},rows=[]){
 const c={currentUser:user,charterEvents:rows,events:[],isApplicationAdmin:u=>u.appAdmin===true,canEditEventV56:()=>false,canUseGlobalManagement:()=>true,canEditLocalItem:()=>false,charterName:()=> 'A',charterCapabilities:()=>({events:true}),eventRuntimeMap:{},eventLifecycle:(_,e)=>e.phase||'Katılım Açık',escapeHtml:x=>String(x??''),section:()=>'',emptyState:()=>''};vm.createContext(c);vm.runInContext(helpers,c);return c;
}
const event={id:'event',backend:true,kind:'charter',ownerCharter:'A',ownerCharterId:'a',title:'Test',status:'active'};
test('Archived, cancelled and pending approval rows stay out of event control',()=>{const c=harness(undefined,[event,{...event,id:'archived',status:'archived'},{...event,id:'legacy',status:'Arşivlendi'},{...event,id:'cancel',status:'İptal'},{...event,id:'pending',backendRequest:true,approvalRequestId:'request'}]);assert.deepEqual(Array.from(c.eventManagementRows('national'),r=>r.key),['event'])});
test('Overdue and finalized active events remain manageable with a delete button',()=>{const c=harness(undefined,[{...event,phase:'Yoklama Bekliyor'},{...event,id:'done',phase:'Tamamlandı'}]);const result=c.eventManagementPanel('national');assert.equal((result.match(/>Sil<\/button>/g)||[]).length,2);assert.match(result,/deleteEventV58\('done','national'\)/)});
test('Duplicate source copies produce one management row',()=>{const c=harness(undefined,[event]);c.events=[{...event}];assert.equal(c.eventManagementRows('national').length,1)});
test('Charter control includes own joint events and excludes other charters',()=>{const c=harness(undefined,[{...event,id:'foreign',ownerCharter:'B'}]);c.events=[{...event,kind:'joint'}];assert.deepEqual(Array.from(c.eventManagementRows('charter'),r=>r.key),['event'])});
for(const [user,e,allowed] of [
 [{role:'Member',charterId:'a'},event,false],
 [{role:'President',charterId:'a'},event,true],
 [{role:'President',charterId:'b'},event,false],
 [{role:'Secretary',charterId:'a'},event,false],
 [{role:'Road Captain',charterId:'a'},event,true],
 [{nationalRole:'National Road Captain'},event,false],
 [{nationalRole:'National Sgt. at Arms'},{...event,kind:'national'},false],
 [{nationalRole:'National Secretary'},{...event,kind:'national'},true],
 [{appAdmin:true},{...event,kind:'national'},true],
])test(`Delete permission ${JSON.stringify(user)} / ${e.kind}`,()=>{const c=harness(user,[e]);assert.equal(c.canDeleteManagedEvent(e),allowed);assert.equal(c.eventManagementPanel('national').includes('>Sil</button>'),allowed)});
const deleteHandler=client.slice(client.indexOf('window.deleteBackendEvent='),client.indexOf('\nwindow.deleteBackendRoute='));
for(const fail of [false,true])test(`Archive ${fail?'failure retains event':'success persists and returns to control'}`,async()=>{
 const c=harness(undefined,[{...event}]);c.currentUser.backend=true;c.customEvents=[];c.eventRuntimeMap={alias:c.charterEvents[0]};c.window={};c.calls=[];c.messages=[];c.saved={};c.call=async(action,args)=>{c.calls.push([action,args]);if(fail)throw Error('failed')};c.appConfirm=(_,callback)=>{c.confirm=callback};c.saveList=(k,v)=>{c.saved[k]=JSON.stringify(v)};c.hydrate=async silent=>{assert.equal(silent,true)};c.closeDetail=()=>{};c.openGeneralAdminModule=module=>{c.returned=module};c.safeToast=m=>c.messages.push(m);vm.runInContext(deleteHandler,c);
 c.window.deleteBackendEvent('alias','national');assert.equal(c.calls.length,0);await c.confirm();assert.equal(c.calls[0][0],'content.archive');assert.equal(c.calls[0][1].id,'event');
 if(fail){assert.equal(c.charterEvents[0].status,'active');assert.equal(c.eventManagementRows('national').length,1);assert.equal(c.returned,undefined)}else{assert.equal(c.eventManagementRows('national').length,0);c.charterEvents=JSON.parse(c.saved.rdCharterEvents);assert.equal(c.eventManagementRows('national').length,0);assert.equal(c.returned,'events')}
});
test('Hydration retains owner charter id for server-aligned permissions',()=>{const code=client.slice(client.indexOf('function eventRow('),client.indexOf('\nfunction newsRow('));const c={scopeName:()=> 'A'};vm.createContext(c);vm.runInContext(code,c);const row=c.eventRow({id:'e',starts_at:'2026-12-23T09:00:00Z',scope:'charter',owner_charter_id:'a'});assert.equal(row.ownerCharterId,'a')});
