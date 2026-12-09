// Actual authenticated-only GS transport, synthetic identities/HTTP only.
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../itinerary-editor/NewTripAuthority.gs'),'utf8'),helper=require('../scripts/new-trip-workbook.cjs');
const {fixture:archive,makeIntent}=require('./test-registry-owner-updates.cjs'),snapshot=require('../scripts/managed-registry-source.cjs').prepareRegistrySnapshot(archive());
const token='a'.repeat(64),binding={administrator:'admin@example.test',registry:snapshot.source.registryId};
function fixture(){
 const props=new Map([['TABLE_REGISTRY_AUTHORITY','d1'],['REGISTRY_OWNER_TOKEN',token]]),requests=[],state={denied:false,after:null,headers:null,status:200,value:null};
 const context={NewTripWorkbook:helper,PropertiesService:{getScriptProperties:()=>({getProperty:key=>props.get(key)??null})},newTripAdmin_:()=>{if(state.denied)throw Error('new_trip_administrator_required');return {binding,props:{getProperty:key=>props.get(key)??null}};},Utilities:{newBlob:raw=>({getBytes:()=>Array.from(Buffer.from(raw))})},UrlFetchApp:{fetch(url,options){requests.push({url,options});state.after?.();const value=state.value??{v:1,ok:true,mode:'active',revision:1,registry:binding.registry,trips:snapshot.projection.trips,users:snapshot.projection.users,media:snapshot.projection.media};return {getResponseCode:()=>state.status,getContentText:()=>JSON.stringify(value),getAllHeaders:()=>state.headers??{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store',Vary:'Authorization','X-Content-Type-Options':'nosniff'}};}}};
 vm.createContext(context);vm.runInContext(source,context);return {context,state,props,requests,api:context.NewTripAuthority_};
}
test('canonical owner context uses fixed HTTPS and separate token; no Registry Sheet reads',()=>{
 const h=fixture(),value=h.api.context(1);assert.equal(value.authority,'d1');assert.deepEqual(JSON.parse(JSON.stringify(value.records)),snapshot.projection.trips);assert.equal(h.requests.length,1);
 const {url,options}=h.requests[0];assert.equal(url,'https://go.emilie-travel.workers.dev/api/internal/registry/owner/new-trip-context');assert.equal(options.headers.Authorization,'Bearer '+token);assert.equal(options.followRedirects,false);assert.equal(options.method,'get');assert.equal(options.payload,undefined);
});
test('owner identity/config checked before request and rechecked after response',()=>{
 for(const change of [h=>h.state.denied=true,h=>h.props.delete('REGISTRY_OWNER_TOKEN'),h=>h.props.set('TABLE_REGISTRY_AUTHORITY','invalid')]){const h=fixture();change(h);assert.throws(()=>h.api.context());assert.equal(h.requests.length,0);}
 for(const change of [h=>h.state.denied=true,h=>h.props.set('REGISTRY_OWNER_TOKEN','b'.repeat(64)),h=>h.props.set('TABLE_REGISTRY_AUTHORITY','sheets')]){const h=fixture();h.state.after=()=>change(h);assert.throws(()=>h.api.context());assert.equal(h.requests.length,1);}
});
test('private response headers and exact coherent fields reject redirects/public/private additions',()=>{
 for(const change of [h=>h.state.status=302,h=>h.state.headers={'Content-Type':'application/json','Cache-Control':'public, no-store',Vary:'Authorization','X-Content-Type-Options':'nosniff'},h=>h.state.headers={'Content-Type':'application/json','Cache-Control':'private, no-store',Vary:'Authorization','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':'*'},h=>h.state.value={v:1,ok:true,mode:'active',revision:1,registry:binding.registry,trips:[],users:[],media:[],secret:'unknown'}]){const h=fixture();change(h);assert.throws(()=>h.api.context());}
 assert.throws(()=>fixture().api.context(2),/stale/);
});
test('draft RPC binds exact attempt/workbook/template receipt and never exposes raw server errors',()=>{
 const h=fixture(),intent=makeIntent(snapshot),receipt={v:1,kind:'new-trip-draft',attempt:intent.attempt,requestDigest:intent.requestDigest,trip:intent.spec.slug,workbook:intent.workbook,templateDigest:intent.templateDigest,operationDigest:'f'.repeat(64),index:0};
 h.state.value={v:1,ok:true,mode:'active',revision:2,sourceDigest:'d'.repeat(64),receipt,replayed:false};assert.equal(h.api.draft(intent,1).receipt.attempt,intent.attempt);
 assert.deepEqual(JSON.parse(h.requests[0].options.payload),{v:1,expectedRevision:1,intent});assert.equal(h.requests[0].options.contentType,'application/json');
 h.state.value.receipt.workbook='wrong';assert.throws(()=>h.api.draft(intent,1));
 h.state.status=409;h.state.value={v:1,ok:false,error:'registry_owner_stale'};assert.throws(()=>h.api.draft(intent,1),/new_trip_authority_stale/);
 h.state.value.error='private server detail';assert.throws(()=>h.api.draft(intent,1),error=>!error.message.includes('private'));
});
test('transport helper remains syntax-compatible and absent from anonymous package lists',()=>{
 require('../scripts/apps-script-syntax.cjs').check(source,'NewTripAuthority.gs');
 for(const file of ['../itinerary-editor/family-package.cjs','../table-feed/build-entities.cjs','../quiz-sync/build.cjs','../dinner-voting/build.cjs']){
  let code;try{code=fs.readFileSync(require.resolve(file),'utf8');}catch(error){if(error.code==='MODULE_NOT_FOUND')continue;throw error;}assert.equal(code.includes('NewTripAuthority.gs'),false);
 }
});
