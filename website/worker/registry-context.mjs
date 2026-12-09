// Compose narrow runtime contexts from one active D1 Registry revision.
// This never edits Registry records, ledgers, accounts or participation.
const check=(ok,code='registry_unavailable')=>{if(!ok)throw Error(code);};
const slug=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value);
const clone=value=>structuredClone(value);
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join(',')===keys.slice().sort().join(',');
export function createRegistryContext(registry,{loadLedger}={}){
 check(registry&&['status','trip','roster','user','media'].every(key=>typeof registry[key]==='function'));
 async function current(revision){const head=await registry.status();check(head?.mode==='active'&&head.revision===revision,'registry_stale_read');}
 async function loadRoster(trip){
  check(slug(trip));const head=await registry.status();check(head?.mode==='active',head?.mode==='paused'?'registry_paused':'registry_not_active');
  const entry=await registry.trip(trip);check(entry.revision===head.revision,'registry_stale_read');if(!entry.trip){await current(head.revision);return null;}
  check(entry.trip.key===trip&&['trip','draft'].includes(entry.trip.recordType));
  const roster=await registry.roster(trip);check(roster.revision===head.revision,'registry_stale_read');check(Array.isArray(roster.members)&&roster.members.length>0&&roster.members.length<=200);
  const participants=[],images={},users=new Set(),orders=new Set();let previous=0;
  for(const member of roster.members){
   check(exact(member,['trip','user','order','participation'])&&member.trip===trip&&slug(member.user)&&!users.has(member.user)&&Number.isSafeInteger(member.order)&&member.order>previous&&!orders.has(member.order)&&['planned','attended','unconfirmed'].includes(member.participation));users.add(member.user);orders.add(member.order);previous=member.order;
   const reply=await registry.user(member.user);check(reply.revision===head.revision,'registry_stale_read');const user=reply.user;
   check(exact(user,['id','name','nameZh','portrait'])&&user.id===member.user&&[user.name,user.nameZh].every(value=>typeof value==='string'&&value.trim())&&typeof user.portrait==='string');
   const participant={id:user.id,name:[user.name,user.nameZh]};
   if(user.portrait){
    check(slug(user.portrait));const reply=await registry.media(user.portrait);check(reply.revision===head.revision,'registry_stale_read');const media=reply.media;
    check(exact(media,['id','url','alt','altZh','credit','sourceUrl'])&&media.id===user.portrait&&[media.url,media.alt,media.altZh,media.credit,media.sourceUrl].every(value=>typeof value==='string'&&value.trim()));
    for(const raw of [media.url,media.sourceUrl]){const url=new URL(raw);check(url.protocol==='https:'&&!url.username&&!url.password);}
    const image={path:media.url,alt:[media.alt,media.altZh],credit:media.credit,source:media.sourceUrl};
    check(!Object.hasOwn(images,media.id)||JSON.stringify(images[media.id])===JSON.stringify(image));images[media.id]=image;participant.image=media.id;
   }participants.push(participant);
  }
  await current(head.revision);return {v:1,trip,mode:'active',revision:head.revision,participants,images};
 }
 async function resolvePreferences(_request,{trip,profile}){
  check(typeof loadLedger==='function','access_denied');const roster=await loadRoster(trip);
  check(roster&&roster.participants.some(person=>person.id===profile),'access_denied');
  const saved=await loadLedger(trip),ledger=saved?.state?.ledger;
  // The expense service already owns the validated account/contact graph. Keep
  // historical people and groups intact; a selected profile adds no privileges.
  check(ledger?.tripId===trip&&Array.isArray(ledger.people)&&Array.isArray(ledger.accounts)&&ledger.people.some(person=>person.id===profile),'access_denied');
  const currency=({ 'Asia/Tokyo':'JPY','Asia/Shanghai':'CNY','Asia/Kuala_Lumpur':'MYR','Asia/Kuching':'MYR'})[(await registry.trip(trip)).trip?.timezone];
  await current(roster.revision);
  return {authorized:true,trip,profile,people:clone(ledger.people.map(({id,accountId})=>({id,accountId}))),accounts:clone(ledger.accounts.map(({id,contactId})=>({id,contactId}))),currencies:[...new Set(['SGD',...(currency?[currency]:[])])]};
 }
 return {loadRoster,resolvePreferences};
}
