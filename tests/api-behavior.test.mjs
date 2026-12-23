import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
const source=fs.readFileSync(new URL('../supabase/functions/app-api/index.ts',import.meta.url),'utf8');
const compiled=stripTypeScriptTypes(source.replace(/^import .*;\n/gm,'').replace('export default','globalThis.api ='));
const actorBase={id:'actor',account_status:'active',charter_id:'a',charter_role:null,national_role:null,is_app_admin:false};
function harness(actor={},tables={},options={}){
 const calls=[];
 const db={auth:{getUser:async()=>({data:{user:options.noUser?null:{id:'actor'}}})},from(table){
  const call={table,op:'select',filters:[]};calls.push(call);
  const q={select(){return q},eq(k,v){call.filters.push([k,v]);return q},is(k,v){return q},or(){return q},order(){return q},limit(){return q},in(){return q},neq(){return q},not(){return q},insert(value){call.op='insert';call.value=value;return q},update(value){call.op='update';call.value=value;return q},delete(){call.op='delete';return q},upsert(value){call.op='upsert';call.value=value;return q},single(){return Promise.resolve(result())},maybeSingle(){return Promise.resolve(result())},then(resolve,reject){return Promise.resolve(result()).then(resolve,reject)}};
  function result(){if(table==='profiles'&&call.filters.some(([k,v])=>k==='id'&&v==='actor'))return {data:{...actorBase,...actor}};if(call.op!=='select')return {data:options.conflict?null:{...tables[table],...call.value},error:null};return {data:tables[table]??null,error:null}}
  return q;
 },rpc:async(name,args)=>{calls.push({rpc:name,args});return {data:1}}};
 const sandbox={Response,Request,URL,console,Deno:{env:{get:()=>''}},withSupabase:(_,handler)=>handler};vm.runInNewContext(compiled,sandbox);
 return {calls,async run(action,body={},method='POST'){const req=new Request('https://test.invalid/?action='+action,{method,headers:{authorization:'Bearer test','content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(body)})});return sandbox.api.fetch(req,{supabaseAdmin:db})}};
}
const km={id:'km1',member_id:'other',status:'pending',km:100,route_name:'Route',profiles:{charter_id:'a'}};
for(const [role,expected] of [[null,403],['President',200],['Vice President',200],['Secretary',200],['Treasurer',200],['Road Captain',200],['Tail Gunner',200],['Sgt. at Arms',200]])test(`KM review role ${role}: ${expected}`,async()=>{const h=harness({charter_role:role},{km_entries:km});assert.equal((await h.run('km.approve',{id:'km1',approve:true})).status,expected);if(expected===403)assert.ok(!h.calls.some(c=>c.op==='update'))});
for(const national of ['Amir','NVP','National Secretary','National Sgt. at Arms'])test(`Full National ${national} cross-charter KM`,async()=>{const h=harness({national_role:national,charter_id:'b'},{km_entries:km});assert.equal((await h.run('km.approve',{id:'km1',approve:true})).status,200)});
test('Charter cannot approve other charter',async()=>{const h=harness({charter_role:'President',charter_id:'b'},{km_entries:km});assert.equal((await h.run('km.approve',{id:'km1',approve:true})).status,403)});
test('Member cannot approve own KM',async()=>{const h=harness({},{km_entries:{...km,member_id:'actor'}});assert.equal((await h.run('km.approve',{id:'km1',approve:true})).status,403)});
test('Owner can update pending KM',async()=>{const h=harness({},{km_entries:{...km,member_id:'actor'}});assert.equal((await h.run('km.update',{id:'km1',km:22,routeName:'New'})).status,200)});
for(const value of [0,-1,1.5,3001,'oops'])test(`Invalid KM ${value}`,async()=>{assert.equal((await harness().run('km.submit',{km:value,routeName:'Route'})).status,400)});
test('Approval requires explicit boolean',async()=>{assert.equal((await harness({is_app_admin:true},{km_entries:km}).run('km.approve',{id:'km1'})).status,400)});
test('Finalized KM cannot be edited',async()=>{assert.equal((await harness({is_app_admin:true},{km_entries:{...km,status:'active'}}).run('km.approve',{id:'km1',approve:false})).status,409)});
test('Concurrent KM modification returns conflict with no notification',async()=>{const h=harness({is_app_admin:true},{km_entries:km},{conflict:true});assert.equal((await h.run('km.approve',{id:'km1',approve:true})).status,409);assert.ok(!h.calls.some(c=>c.table==='notifications'))});
test('Approval CAS includes original state',async()=>{const h=harness({is_app_admin:true},{km_entries:km});await h.run('km.approve',{id:'km1',approve:true});const c=h.calls.find(c=>c.op==='update');assert.ok(c.filters.some(([k,v])=>k==='status'&&v==='pending'));assert.ok(c.filters.some(([k,v])=>k==='km'&&v===100))});
test('Content owner spoof cannot update another charter',async()=>{const h=harness({charter_role:'President'},{events:{owner_charter_id:'b',scope:'charter'}});assert.equal((await h.run('content.save',{id:'e1',kind:'event',data:{owner_charter_id:'a',scope:'charter',title:'Spoof'}})).status,403);assert.ok(!h.calls.some(c=>c.op==='update'))});
test('Local manager can edit own event',async()=>{const h=harness({charter_role:'President'},{events:{id:'e1',owner_charter_id:'a',scope:'charter'}});assert.equal((await h.run('content.save',{id:'e1',kind:'event',data:{owner_charter_id:'a',scope:'charter',title:'Title'}})).status,200)});
for(const action of ['km.approve','admin.resetKm','notification.clear'])test(`GET cannot mutate ${action}`,async()=>{assert.equal((await harness({is_app_admin:true}).run(action,{},'GET')).status,405)});
test('Inactive account denied',async()=>{assert.equal((await harness({account_status:'frozen'}).run('km.submit',{km:10,routeName:'Route'})).status,403)});
test('Unknown auth user denied',async()=>{assert.equal((await harness({}, {}, {noUser:true}).run('bootstrap')).status,401)});
test('Null JSON rejected',async()=>{assert.equal((await harness().run('km.submit',null)).status,400)});
const actions=[...new Set([...source.matchAll(/action===\"([^\"]+)\"/g)].map(m=>m[1]))];
for(const action of actions)test(`Inactive account blocked across module: ${action}`,async()=>{const h=harness({account_status:'frozen'});assert.equal((await h.run(action)).status,403);assert.equal(h.calls.length,1)});
for(const action of ['finance.save','discipline.save','board.create','archive.upload','member.create','charter.create','culture.save','admin.resetKm','admin.resetContent','admin.deleteAccount'])test(`Ordinary member denied privileged action ${action}`,async()=>{assert.equal((await harness().run(action)).status,403)});
for(const endpoint of ['https://127.0.0.1/push','https://example.com/push','http://fcm.googleapis.com/push','https://fcm.googleapis.com.evil.invalid/push'])test(`Push rejects untrusted destination ${endpoint}`,async()=>{assert.equal((await harness().run('push.subscribe',{endpoint,keys:{p256dh:'x',auth:'y'}})).status,400)});
test('Push accepts established provider',async()=>{assert.equal((await harness().run('push.subscribe',{endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:'x',auth:'y'}})).status,200)});
test('Charter emergency data stays in own charter',async()=>{const h=harness({charter_role:'President'},{profiles:[{id:'one',charter_id:'a'},{id:'two',charter_id:'b'}],emergency_profiles:[{member_id:'one'},{member_id:'two'}]});const r=await h.run('bootstrap');assert.equal(r.status,200);assert.deepEqual((await r.json()).emergencyProfiles,[{member_id:'one'}])});
for(const [actor,owner,scope,expected] of [
 [{charter_role:'President'},'a','charter',200],
 [{charter_role:'President'},'b','charter',403],
 [{charter_role:'Secretary'},'a','charter',403],
 [{national_role:'National Sgt. at Arms'},'a','national',403],
 [{national_role:'National Secretary'},'a','national',200]
])test(`Event archive scope ${JSON.stringify(actor)} / ${owner} / ${scope}`,async()=>{const h=harness(actor,{events:{id:'event',owner_charter_id:owner,scope}});assert.equal((await h.run('content.archive',{kind:'event',id:'event'})).status,expected);if(expected===200){assert.equal(h.calls.find(c=>c.op==='update').value.status,'archived');assert.ok(!h.calls.some(c=>c.op==='delete'||c.table==='km_entries'||c.table==='attendance'))}else assert.ok(!h.calls.some(c=>c.op==='update'))});
for(const action of ['attendance.set','attendance.finalize'])test(`Archived event rejects stale shortcut ${action}`,async()=>{const h=harness({is_app_admin:true},{events:{owner_charter_id:'a',status:'archived'}});assert.equal((await h.run(action,{eventId:'archived',memberId:'member',status:'attended'})).status,409);assert.ok(!h.calls.some(c=>c.rpc||c.op==='upsert'))});
test('Bootstrap hides obsolete content notifications while keeping live ones',async()=>{const h=harness({is_app_admin:true},{events:[{id:'gone',scope:'national',status:'archived'},{id:'live',scope:'national',status:'active'}],notifications:[{id:'n1',action_path:'events:national:gone'},{id:'n2',action_path:'events:national:live'}]});const r=await h.run('bootstrap');assert.equal(r.status,200);assert.deepEqual((await r.json()).notifications.map(n=>n.id),['n2'])});
