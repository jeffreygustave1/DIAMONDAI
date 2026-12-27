import assert from 'node:assert/strict';
import {onRequestPost} from '../../functions/api/chat.js';

const realFetch = globalThis.fetch;
let calls = 0;
globalThis.fetch = async (url, init) => {
  calls++;
  assert.equal(url, 'http://127.0.0.1:8791/generate');
  assert.deepEqual(JSON.parse(init.body), {prompt:'ROYES:', count:15});
  assert.equal(init.redirect, 'error');
  return realFetch('http://127.0.0.1:'+process.argv[2]+'/generate', init);
};
async function check(status, {premium=true, enabled=true, revoked=false, limited=false,
                              token=process.env.DIAMOND_NATIVE_TOKEN, message='/native-check'}={}) {
  const request = new Request('https://test.invalid/api/chat', {
    method:'POST', headers:{cookie:'diamond_guest='+'a'.repeat(44)},
    body: JSON.stringify({message, expectedCharacter:'royes', nativeProbe:true, history:[{content:'private'}]})
  });
  const DB = {prepare(sql){return {bind(){return this}, async first(){
    if(sql.includes('FROM guest_sessions')) return {user_id:'user',owner_id:'owner'};
    if(sql.includes('auth_attempts')) return {count:limited?21:1};
    if(sql.includes('SELECT l.sub')) return premium?{sub:'subject'}:null;
    if(sql.includes('SELECT 1 AS premium')) return revoked?null:{premium:1};
    throw new Error('Unexpected query');
  }}}};
  const env={DB,ROYES_NATIVE_PROBE:enabled?'enabled':undefined,DIAMOND_NATIVE_TOKEN:token};
  const response=await onRequestPost({request,env});
  const body=await response.json();
  assert.equal(response.status,status,JSON.stringify(body));
  if(status===200) assert.equal(body.nativeProbe,true);
}
await check(403,{enabled:false});
await check(403,{premium:false});
await check(403,{message:'secret'});
await check(429,{limited:true});
assert.equal(calls,0);
await check(503,{token:'b'.repeat(40)});
await check(403,{revoked:true});
await check(200);
assert.equal(calls,3);
globalThis.fetch=async()=>Response.json({model:'diamond-native-experimental',text:'wrong'});
await check(503);
globalThis.fetch=async()=>{throw new Error('offline')};
await check(503);
console.log('PASS 9 ROYES routing, privacy, authorization and failure checks');
