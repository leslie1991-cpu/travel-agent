// Explicit owner-only, prepared-only intake. Never called by a runtime route.
import {RATE_HEADERS,REQUEST_HEADERS,validateRateRow,validateRequestRows} from './rates.mjs';
const enc=new TextEncoder(),MAX_BYTES=4194304,CHUNK=65536,MAX_STATEMENTS=90;
const check=(ok,code='rate_intake_invalid')=>{if(!ok)throw Error(code);};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.slice().sort().join();
const hash=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(text)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
function chunks(text){const out=[];let part='',bytes=0;for(const char of text){const size=enc.encode(char).length;if(bytes+size>CHUNK){out.push(part);part='';bytes=0;}part+=char;bytes+=size;}if(part)out.push(part);return out;}
export async function rateSourceDigest(archive){return hash(JSON.stringify(archive));}
function table(archive,kind,title){
 const ranges=archive[kind]?.valueRanges;check(Array.isArray(ranges));
 const found=ranges.filter(r=>typeof r.range==='string'&&r.range.split('!')[0].replace(/^'|'$/g,'')===title);check(found.length===1);
 const rows=found[0].values??[];check(Array.isArray(rows)&&rows.every(row=>Array.isArray(row)));return rows;
}
async function projection(capture){
 check(exact(capture,['v','at','readOnly','accountVerified','archive','digest','quotes','requests'])&&capture.v===1&&capture.readOnly===true&&capture.accountVerified===true&&typeof capture.at==='string'&&new Date(capture.at).toISOString()===capture.at);
 check(exact(capture.archive,['metadata','values','formulas','formatted'])&&typeof capture.archive.metadata?.spreadsheetId==='string');
 const archive=capture.archive,id=archive.metadata.spreadsheetId;check(id.length>0);
 const sheets=archive.metadata.sheets;check(Array.isArray(sheets)&&sheets.length>0&&sheets.length<=100);
 const titles=sheets.map(s=>s.properties?.title);check(titles.every(t=>typeof t==='string')&&new Set(titles).size===titles.length&&titles.includes('Rates')&&titles.includes('Requests'));
 for(const kind of ['values','formulas','formatted']){check(archive[kind]?.spreadsheetId===id&&Array.isArray(archive[kind].valueRanges));const names=archive[kind].valueRanges.map(r=>r.range?.split('!')[0].replace(/^'|'$/g,''));check(same(names.slice().sort(),titles.slice().sort()));}
 check(capture.digest===await rateSourceDigest(archive),'rate_intake_digest');
 const rates=table(archive,'values','Rates'),requests=table(archive,'values','Requests'),formatted=table(archive,'formatted','Rates'),formulas=table(archive,'formulas','Rates');
 check(same(rates[0],RATE_HEADERS)&&same(formatted[0],RATE_HEADERS)&&same(formulas[0],RATE_HEADERS)&&same(requests[0],REQUEST_HEADERS));
 check(same(table(archive,'formulas','Requests')[0],REQUEST_HEADERS)&&same(table(archive,'formatted','Requests')[0],REQUEST_HEADERS));
 const quotes=[];
 for(let i=1;i<rates.length;i++){
  const row=rates[i];if(row.every(value=>value===''||value===null))continue;
  // A formula rate requires explicit evidence preparation, never a rounded
  // formatted display masquerading as its exact decimal provenance.
  check(typeof formulas[i]?.[4]!=='string'||!formulas[i][4].startsWith('='),'rate_intake_formula');
  const raw=formatted[i]?.[4];check(typeof raw==='string'&&Number(raw)===Number(row[4]));quotes.push(validateRateRow(row,raw));
 }
 check(same(capture.quotes,quotes)&&same(capture.requests,validateRequestRows(requests)),'rate_intake_projection');
 const unique=new Map();for(const q of quotes){const key=JSON.stringify([q.row[0],q.row[1],q.row[3]]);check(!unique.has(key)||same(unique.get(key),q),'rate_intake_ambiguous');unique.set(key,q);}
 const jobs=[];for(const request of capture.requests)for(const [index,network]of [[2,'mastercard'],[3,'visa']])if(request.row[index]===true){const key=JSON.stringify([request.row[0],request.row[1],network]),quote=unique.get(key);jobs.push({owner:'row-'+request.index,date:request.row[0],currency:request.row[1],network,status:quote&&quote.row[5]!=='ecb-estimate'?'done':'pending',original:JSON.stringify(request.row)});}
 return {quotes:[...unique.values()],jobs};
}
export function createRateIntake(db,{authorizeOwner,validateCapture}={}){
 check(db?.prepare&&db?.batch&&typeof authorizeOwner==='function'&&typeof validateCapture==='function');
 async function authorized(context,operation){check(await authorizeOwner(context,{operation})===true,'rate_intake_owner_required');}
 async function all(sql,args=[]){const r=await db.prepare(sql).bind(...args).all();check(r.success===true&&Array.isArray(r.results),'rate_intake_unavailable');return r.results;}
 async function readback({digest,context}={}){
  await authorized(context,'readback');const service=await db.prepare('SELECT * FROM managed_rate_service WHERE singleton=1').first(),head=await db.prepare('SELECT * FROM managed_rate_source_archive WHERE singleton=1').first();
  check(head&&head.source_digest===digest&&service?.source_digest===digest,'rate_intake_missing');
  const parts=await all('SELECT position,data FROM managed_rate_source_chunks ORDER BY position');check(parts.length===head.chunk_count&&parts.every((p,i)=>p.position===i&&typeof p.data==='string'&&enc.encode(p.data).length>0&&enc.encode(p.data).length<=CHUNK),'rate_intake_corrupt');
  const raw=parts.map(p=>p.data).join('');check(enc.encode(raw).length===head.capture_bytes&&await hash(raw)===head.capture_hash,'rate_intake_corrupt');
  const capture=JSON.parse(raw);check(capture.digest===digest,'rate_intake_corrupt');await projection(capture);
  const latest=await db.prepare('SELECT * FROM managed_rate_service WHERE singleton=1').first(),latestHead=await db.prepare('SELECT * FROM managed_rate_source_archive WHERE singleton=1').first();check(latest?.mode===service.mode&&latest.source_digest===digest&&same(latestHead,head),'rate_intake_stale');
  return {mode:service.mode,digest,capture};
 }
 async function prepare(input,{expectedDigest=null,context}={}){
  const raw=JSON.stringify(input);check(typeof raw==='string'&&enc.encode(raw).length<=MAX_BYTES,'rate_intake_limit');const capture=freeze(JSON.parse(raw));await authorized(context,'prepare');const projected=await projection(capture);
  check(await validateCapture(capture,{operation:'prepare'})===true,'rate_intake_validation_required');
  const digest=capture.digest,captureHash=await hash(raw),parts=chunks(raw),service=await db.prepare('SELECT * FROM managed_rate_service WHERE singleton=1').first(),head=await db.prepare('SELECT * FROM managed_rate_source_archive WHERE singleton=1').first();
  check(!service||service.mode==='prepared','rate_intake_not_prepared');check((head?.source_digest??null)===expectedDigest,'rate_intake_stale');check(!service||service.source_digest===digest,'rate_intake_stale');
  const quotes=await all('SELECT * FROM managed_rate_quotes ORDER BY requested_date,currency,network'),requests=await all('SELECT * FROM managed_rate_requests ORDER BY origin,owner,requested_date,currency,network');
  const quoteMatch=q=>projected.quotes.some(p=>p.row[0]===q.requested_date&&p.row[1]===q.currency&&p.row[3]===q.network&&q.revision===0&&q.rate_type===p.row[5]&&q.raw_decimal===p.rawDecimal&&q.row_json===JSON.stringify(p.row));
  const requestMatch=r=>projected.jobs.some(p=>r.origin==='manual'&&r.owner===p.owner&&r.requested_date===p.date&&r.currency===p.currency&&r.network===p.network&&r.attempts===0&&r.due_at===capture.at&&r.status===p.status&&r.original_json===p.original);
  check(quotes.every(quoteMatch)&&requests.every(requestMatch),'rate_intake_conflict');
  async function acknowledge(resumed){
   // One SQLite statement supplies a coherent final snapshot of every imported
   // row and both ownership heads. Separate awaited table reads can miss a
   // quote/request change during archive verification, including zero-write
   // resume. Nothing yields or reads another database snapshot after this one.
   const snapshot=await all(`/* rate_intake_final_snapshot */
    SELECT 'service' AS kind,json_object('singleton',singleton,'mode',mode,'source_digest',source_digest) AS payload FROM managed_rate_service
    UNION ALL SELECT 'archive',json_object('singleton',singleton,'source_digest',source_digest,'capture_hash',capture_hash,'capture_bytes',capture_bytes,'chunk_count',chunk_count) FROM managed_rate_source_archive
    UNION ALL SELECT 'chunk',json_object('position',position,'data',data) FROM managed_rate_source_chunks
    UNION ALL SELECT 'quote',json_object('requested_date',requested_date,'currency',currency,'network',network,'revision',revision,'rate_type',rate_type,'raw_decimal',raw_decimal,'row_json',row_json) FROM managed_rate_quotes
    UNION ALL SELECT 'request',json_object('origin',origin,'owner',owner,'requested_date',requested_date,'currency',currency,'network',network,'attempts',attempts,'due_at',due_at,'status',status,'original_json',original_json) FROM managed_rate_requests
    LIMIT ${MAX_STATEMENTS+1}`);
   const grouped={service:[],archive:[],chunk:[],quote:[],request:[]};
   for(const row of snapshot){check(Object.hasOwn(grouped,row.kind),'rate_intake_conflict');grouped[row.kind].push(JSON.parse(row.payload));}
   check(grouped.service.length===1&&grouped.service[0].singleton===1&&grouped.service[0].mode==='prepared'&&grouped.service[0].source_digest===digest,'rate_intake_stale');
   const archived=grouped.archive[0];check(grouped.archive.length===1&&archived.singleton===1&&archived.source_digest===digest&&archived.capture_hash===captureHash&&archived.capture_bytes===enc.encode(raw).length&&archived.chunk_count===parts.length,'rate_intake_conflict');
   const finalParts=grouped.chunk.sort((a,b)=>a.position-b.position);check(finalParts.length===parts.length&&finalParts.every((part,i)=>part.position===i&&part.data===parts[i]),'rate_intake_conflict');
   check(grouped.quote.length===projected.quotes.length&&grouped.quote.every(quoteMatch)&&grouped.request.length===projected.jobs.length&&grouped.request.every(requestMatch),'rate_intake_conflict');
   return {mode:'prepared',digest,quotes:grouped.quote.length,requests:grouped.request.length,resumed};
  }
  // Resume only exact acknowledged state, never repair or overwrite divergence.
  if(head){check(head.capture_hash===captureHash&&quotes.length===projected.quotes.length&&requests.length===projected.jobs.length,'rate_intake_conflict');const saved=await readback({digest,context});check(saved.mode==='prepared'&&same(saved.capture,capture),'rate_intake_corrupt');return acknowledge(true);}
  check(!quotes.length&&!requests.length,'rate_intake_conflict');
  const token=crypto.randomUUID(),statements=[db.prepare(`INSERT INTO managed_rate_guards(token,accepted) SELECT ?,CASE WHEN NOT EXISTS(SELECT 1 FROM managed_rate_source_archive) AND NOT EXISTS(SELECT 1 FROM managed_rate_quotes) AND NOT EXISTS(SELECT 1 FROM managed_rate_requests) AND NOT EXISTS(SELECT 1 FROM managed_rate_service WHERE mode!='prepared' OR source_digest!=?) THEN 1 ELSE 0 END`).bind(token,digest),db.prepare("INSERT INTO managed_rate_service VALUES(1,'prepared',?) ON CONFLICT(singleton) DO NOTHING").bind(digest),db.prepare('INSERT INTO managed_rate_source_archive VALUES(1,?,?,?,?)').bind(digest,captureHash,enc.encode(raw).length,parts.length)];
  parts.forEach((part,i)=>statements.push(db.prepare('INSERT INTO managed_rate_source_chunks VALUES(?,?)').bind(i,part)));
  for(const q of projected.quotes)statements.push(db.prepare('INSERT INTO managed_rate_quotes VALUES(?,?,?,0,?,?,?)').bind(q.row[0],q.row[1],q.row[3],q.row[5],q.rawDecimal,JSON.stringify(q.row)));
  for(const r of projected.jobs)statements.push(db.prepare("INSERT INTO managed_rate_requests VALUES('manual',?,?,?,?,0,?,?,?)").bind(r.owner,r.date,r.currency,r.network,capture.at,r.status,r.original));
  statements.push(db.prepare('DELETE FROM managed_rate_guards WHERE token=?').bind(token));check(statements.length<=MAX_STATEMENTS,'rate_intake_limit');
  try{const r=await db.batch(statements);check(r.length===statements.length&&r.every(s=>s.success===true),'rate_intake_save_unknown');}catch(error){throw Error(String(error.message).includes('managed_rate_cas')?'rate_intake_stale':'rate_intake_save_unknown');}
  const saved=await readback({digest,context});check(saved.mode==='prepared'&&same(saved.capture,capture),'rate_intake_save_unknown');
  // Exact projection readback is mandatory, not just an archive acknowledgement.
  const afterQuotes=await all('SELECT * FROM managed_rate_quotes'),afterJobs=await all('SELECT * FROM managed_rate_requests');check(afterQuotes.length===projected.quotes.length&&afterQuotes.every(quoteMatch)&&afterJobs.length===projected.jobs.length&&afterJobs.every(requestMatch),'rate_intake_save_unknown');
  return acknowledge(false);
 }
 return {prepare,readback};
}
