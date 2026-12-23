// Read-only / invalid-input probes: never creates or modifies a member record.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const context={window:{}};
vm.runInNewContext(fs.readFileSync(new URL('../supabase-config.js',import.meta.url),'utf8'),context);
const cfg=context.window.RAINDOGS_SUPABASE;
for(const [name,expected] of [['app-api',[401]],['manage-member-applications',[401]],['login-by-nick',[400]],['register-member',[400]],['request-password-reset',[200]]]){
 const r=await fetch(`${cfg.url}/functions/v1/${name}`,{method:'POST',headers:{apikey:cfg.publishableKey,'content-type':'application/json'},body:'null',signal:AbortSignal.timeout(20000)});
 assert.ok(expected.includes(r.status),`${name}: expected ${expected}, received ${r.status}`);
 const data=await r.json();assert.ok(data&&typeof data==='object');console.log(`${name}: ${r.status} OK`);
}
