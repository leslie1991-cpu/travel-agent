import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegistryContext} from '../worker/registry-context.mjs';
function fixture(){
 const state={mode:'active',revision:4,trip:{key:'example',recordType:'trip',timezone:'Asia/Tokyo'},members:[{trip:'example',user:'alex',order:2,participation:'unconfirmed'}],user:{id:'alex',name:'Alex',nameZh:'亚力',portrait:'alex-photo'},media:{id:'alex-photo',url:'https://example.invalid/alex.png',alt:'Alex',altZh:'亚力',credit:'Synthetic',sourceUrl:'https://example.invalid/credits'}};
 const ledger={state:{ledger:{tripId:'example',people:[{id:'alex',accountId:'family'},{id:'departed',accountId:'family'}],accounts:[{id:'family',contactId:'alex'}],resetEpoch:2,expenses:[{id:'real-existing'}]}}};
 const clone=value=>structuredClone(value),registry={status:async()=>({mode:state.mode,revision:state.revision}),trip:async()=>({revision:state.revision,trip:clone(state.trip)}),roster:async()=>({revision:state.revision,members:clone(state.members)}),user:async()=>({revision:state.revision,user:clone(state.user)}),media:async()=>({revision:state.revision,media:clone(state.media)})};
 return {state,ledger,registry,context:createRegistryContext(registry,{loadLedger:async()=>clone(ledger)})};
}
test('public roster is scoped and retains recorded order while the caller cannot mutate storage',async()=>{
 const f=fixture(),before=structuredClone(f.state),result=await f.context.loadRoster('example');
 assert.deepEqual(result,{v:1,trip:'example',mode:'active',revision:4,participants:[{id:'alex',name:['Alex','亚力'],image:'alex-photo'}],images:{'alex-photo':{path:'https://example.invalid/alex.png',alt:['Alex','亚力'],credit:'Synthetic',source:'https://example.invalid/credits'}}});
 assert.deepEqual(f.state,before);result.participants[0].name[0]='changed';assert.equal((await f.context.loadRoster('example')).participants[0].name[0],'Alex');assert.ok(!JSON.stringify(result).includes('unconfirmed'));
});
test('preference context preserves historical people, groups and contact links without changing epoch/results',async()=>{
 const f=fixture(),before=structuredClone(f.ledger),result=await f.context.resolvePreferences(null,{trip:'example',profile:'alex'});
 assert.deepEqual(result,{authorized:true,trip:'example',profile:'alex',people:[{id:'alex',accountId:'family'},{id:'departed',accountId:'family'}],accounts:[{id:'family',contactId:'alex'}],currencies:['SGD','JPY']});assert.deepEqual(f.ledger,before);
 await assert.rejects(f.context.resolvePreferences(null,{trip:'example',profile:'departed'}),/access_denied/);await assert.rejects(f.context.resolvePreferences(null,{trip:'example',profile:'stranger'}),/access_denied/);
});
test('inactive, paused, missing members and corrupt/private profile values fail closed',async()=>{
 for(const mutate of [f=>f.state.mode='paused',f=>f.state.mode='prepared',f=>f.state.members=[],f=>f.state.user=null,f=>f.state.user.email='private@example.invalid',f=>f.state.media.url='https://name:secret@example.invalid/photo.png',f=>f.state.members[0].participation='automatic',f=>f.state.members.push(structuredClone(f.state.members[0]))]){const f=fixture();mutate(f);await assert.rejects(f.context.loadRoster('example'));}
});
test('a truly unknown trip is absent; changes between indexed reads never produce a mixed roster',async()=>{
 const f=fixture();f.state.trip=null;assert.equal(await f.context.loadRoster('example'),null);
 for(const method of ['trip','roster','user','media']){const f=fixture(),original=f.registry[method];f.registry[method]=async(...args)=>{const response=await original(...args);f.state.revision++;return response;};await assert.rejects(f.context.loadRoster('example'),/registry_stale_read/);}
});
