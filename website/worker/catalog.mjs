// Read-only live Sheets projection. The deployed asset pins the only allowed
// upstream; neither a browser request nor a feed response may change that pin.
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const id=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value);
const pair=value=>Array.isArray(value)&&value.length===2&&value.every(item=>typeof item==='string'&&item.trim());
const check=value=>{if(!value)throw Error('catalog_unavailable');};
const clone=value=>JSON.parse(JSON.stringify(value));
const endpointPattern=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/;
const canonical=value=>Array.isArray(value)?value.map(canonical):object(value)?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
export async function catalogDigest(value){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(value)))))].map(byte=>byte.toString(16).padStart(2,'0')).join('');}
function validateShape(data){
 check(object(data)&&Object.keys(data).sort().join(',')==='days,images,schedules,sections');
 check(Array.isArray(data.days)&&data.days.length>0&&data.days.length<=1000&&object(data.images)&&object(data.schedules));
 const dates=new Set();for(const day of data.days){check(object(day)&&typeof day.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(day.date)&&Number.isFinite(Date.parse(day.date))&&!dates.has(day.date)&&Array.isArray(day.stops));dates.add(day.date);}
 const sections=data.sections;check(object(sections)&&object(sections.overview)&&object(sections.route)&&object(sections.arrival));
 const overview=sections.overview,people=overview.participants??[];check(Array.isArray(people)&&people.length<=1000);
 const players=new Set();for(const person of people){check(object(person)&&id(person.id)&&person.id!=='device'&&!players.has(person.id)&&pair(person.name));players.add(person.id);}
 const primary=overview.quiz,extra=sections.quiz??{};check(object(extra));
 if(primary!==undefined){
  check(object(primary)&&id(primary.id)&&pair(primary.title));
  check(primary.resultsEpoch===undefined||Number.isSafeInteger(primary.resultsEpoch)&&primary.resultsEpoch>0);
  const versions=primary.versionIds??[];check(Array.isArray(versions)&&versions.length<=9&&versions.every(id)&&new Set([primary.id,...versions]).size===versions.length+1);
  check(Object.keys(extra).sort().join(',')===versions.slice().sort().join(','));
  check(versions.every(key=>extra[key]?.id===key));
  const questions=new Set();for(const quiz of [primary,...versions.map(key=>extra[key])]){
   check(object(quiz)&&id(quiz.id)&&pair(quiz.title)&&Array.isArray(quiz.questions)&&quiz.questions.length===10);
   for(const question of quiz.questions){
    check(object(question)&&id(question.id)&&!questions.has(question.id)&&pair(question.prompt)&&Array.isArray(question.options)&&question.options.length===4&&question.options.every(pair)&&Number.isInteger(question.answer)&&question.answer>=0&&question.answer<4);questions.add(question.id);
   }
  }
  check(primary.archivedThemes===undefined||primary.themes!==undefined);
  if(primary.themes!==undefined){
   check(Array.isArray(primary.themes)&&primary.themes.length>0&&primary.themes.length<=10&&Array.isArray(primary.archivedThemes??[])&&(primary.archivedThemes??[]).length<=10);
   const themes=new Set();for(const theme of [...primary.themes,...(primary.archivedThemes??[])]){
    check(object(theme)&&id(theme.id)&&!themes.has(theme.id)&&pair(theme.title)&&typeof theme.icon==='string'&&Array.isArray(theme.questionIds)&&theme.questionIds.length===10&&theme.questionIds.every(key=>questions.has(key))&&new Set(theme.questionIds).size===10);themes.add(theme.id);
   }
  }
 }else check(Object.keys(extra).length===0);
 for(const [date,route]of Object.entries(sections.route)){
  check(/^\d{4}-\d\d-\d\d$/.test(date)&&object(route));
  for(const meal of ['lunch','dinner']){
   const ballot=route[meal];if(ballot===undefined)continue;
   check(object(ballot)&&(meal!=='lunch'||ballot.meal==='lunch')&&Array.isArray(ballot.groups)&&ballot.groups.length>0&&ballot.groups.length<=100);
   let places=0;for(const group of ballot.groups){
    check(Array.isArray(group)&&group.length===2&&pair(group[0])&&Array.isArray(group[1]));
    for(const place of group[1]){check(object(place)&&(pair(place.name)||typeof place.name==='string'&&place.name.trim())&&typeof place.source==='string'&&/^https:\/\//.test(place.source)&&(place.id===undefined||id(place.id)));places++;}
   }check(places>0&&places<=1000);
  }
 }
 return data;
}
async function decode(reply,{trip,endpoint,now}){
 check(object(reply)&&Object.keys(reply).every(key=>['v','ok','contract','trip','revision','checkedAt','changedAt','data'].includes(key))&&reply.v===1&&reply.ok===true&&reply.contract===1&&reply.trip===trip&&typeof reply.revision==='string'&&/^[a-f0-9]{64}$/.test(reply.revision));
 const time=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT.*Z$/.test(value)&&Number.isFinite(Date.parse(value));
 check(time(reply.checkedAt)&&time(reply.changedAt)&&Date.parse(reply.changedAt)<=Date.parse(reply.checkedAt)&&Date.parse(reply.checkedAt)>=now-15*60000&&Date.parse(reply.checkedAt)<=now+60000);
 const data=validateShape(reply.data);check(data.sections.overview.dataFeed?.endpoint===endpoint&&await catalogDigest(data)===reply.revision);return data;
}
async function boundedJSON(response,maxBytes){
 check(response.ok);const length=response.headers.get('content-length');check(length===null||/^\d+$/.test(length)&&Number(length)<=maxBytes);
 const reader=response.body?.getReader();check(reader);let size=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes){await reader.cancel();throw Error('catalog_unavailable');}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
function wait(ms,signal){return new Promise((resolve,reject)=>{
 if(signal.aborted){reject(Error('catalog_unavailable'));return;}
 const stop=()=>{clearTimeout(timer);reject(Error('catalog_unavailable'));};
 const timer=setTimeout(()=>{signal.removeEventListener('abort',stop);resolve();},ms);
 signal.addEventListener('abort',stop,{once:true});
});}
export function createCatalogProvider({fetchImpl=globalThis.fetch,now=Date.now,ttlMs=60000,timeoutMs=30000,maxBytes=16*1024*1024,delayImpl=wait}={}){
 check(typeof fetchImpl==='function'&&typeof now==='function'&&typeof delayImpl==='function'&&Number.isFinite(ttlMs)&&ttlMs>=30000&&ttlMs<=60000&&Number.isFinite(timeoutMs)&&timeoutMs>0&&timeoutMs<=30000&&Number.isInteger(maxBytes)&&maxBytes>0&&maxBytes<=16*1024*1024);
 const cache=new Map();
 return {async load(deployed,{trip,force=false}={}){
  try{
   check(id(trip)&&object(deployed));const pin=deployed.sections?.overview?.dataFeed;
   if(pin===undefined)return clone(deployed);
   const endpoint=pin?.endpoint;check(typeof endpoint==='string'&&endpointPattern.test(endpoint));
   const key=JSON.stringify([endpoint,trip]);let state=cache.get(key);
   if(!state){if(cache.size>=64){const evict=[...cache].find(([,value])=>!value.pending);check(evict);cache.delete(evict[0]);}state={data:null,expires:0,pending:null};cache.set(key,state);}
   if(!state.pending&&(force||!state.data||now()>=state.expires)){
    // A forced refresh follows a known source mismatch. Do not reuse that
    // cached catalog on a later request if its replacement cannot be verified.
    if(force)state.expires=0;
    state.pending=(async()=>{
     const abort=new AbortController();let timer;
     try{
      const operation=(async()=>{
       for(let attempt=0;attempt<3;attempt++){
        check(!abort.signal.aborted);
        let target=new URL(endpoint);target.searchParams.set('v','1');target.searchParams.set('trip',trip);
        let response;for(let hop=0;hop<3;hop++){
         check(!abort.signal.aborted);
         response=await fetchImpl(target.href,{method:'GET',headers:{accept:'application/json'},redirect:'manual',credentials:'omit',cache:'no-store',signal:abort.signal});
         if(![301,302,303,307,308].includes(response.status))break;
         const location=response.headers.get('location');check(location&&hop<2);target=new URL(location,target);
         check(target.protocol==='https:'&&target.hostname==='script.googleusercontent.com'&&!target.port&&!target.username&&!target.password&&!target.hash&&target.pathname==='/macros/echo');
         await response.body?.cancel();
        }
        const reply=await boundedJSON(response,maxBytes);
        // The public feed shares a lock with other readers. Retry only its exact
        // busy envelope, never validation gates, HTTP failures or unknown errors.
        const busy=object(reply)&&Object.keys(reply).sort().join(',')==='error,ok,v'&&reply.v===1&&reply.ok===false&&reply.error==='busy';
        if(!busy)return decode(reply,{trip,endpoint,now:now()});
        check(attempt<2&&!abort.signal.aborted);
        await delayImpl(1000*(attempt+1),abort.signal);
       }
      })();
      const data=await Promise.race([operation,new Promise((_,reject)=>{timer=setTimeout(()=>{abort.abort();reject(Error('catalog_unavailable'));},timeoutMs);})]);
      state.data=data;state.expires=now()+ttlMs;return data;
     }finally{clearTimeout(timer);}
    })();
    const pending=state.pending;pending.then(()=>{if(state.pending===pending)state.pending=null;},()=>{if(state.pending===pending)state.pending=null;});
   }
   return clone(state.pending?await state.pending:state.data);
  }catch{throw Error('catalog_unavailable');}
 }};
}
