// Family result storage only. Question banks, participants and meal choices remain
// in the trusted published Sheets projection passed as config.sections.
const fail=code=>{throw Error(code);};
const QUIZ_MAX_ROWS=2000;
const copy=value=>JSON.parse(JSON.stringify(value));
const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
function identity(trip,config){
 if(!qId(trip)||!config||!config.sections)fail('not_configured');
 const aliases=config.aliases===undefined?[]:config.aliases;
 if(!Array.isArray(aliases)||aliases.some(alias=>!qId(alias)||alias===trip)||new Set(aliases).size!==aliases.length)fail('not_configured');
 return [trip,...aliases];
}
function playersOf(overview){
 const players=(overview?.participants||[]).map(person=>person.id);
 if(!players.length||players.some(player=>!qId(player)||player==='device')||new Set(players).size!==players.length)fail('invalid_source');
 return players;
}
async function digest(value){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(byte=>byte.toString(16).padStart(2,'0')).join('');}
function storedRows(record,width,error,quiz=false){
 if(record===null)return [];
 const state=record.state;
 if(!state||state.v!==1||Object.keys(state).some(key=>!(quiz?['v','rows','resultsEpoch']:['v','rows','resetEpoch']).includes(key))||!Array.isArray(state.rows)||state.rows.length>2000||state.rows.some(row=>!Array.isArray(row)||row.length!==width))fail(error);
 if(quiz&&own(state,'resultsEpoch')&&(!Number.isSafeInteger(state.resultsEpoch)||state.resultsEpoch<=0))fail(error);
 if(!quiz&&own(state,'resetEpoch')&&(!Number.isSafeInteger(state.resetEpoch)||state.resetEpoch<=0))fail(error);
 return copy(state.rows);
}
function quizRows(record,config){
 const rows=storedRows(record,11,'invalid_results',true);
 if(record?.state.resultsEpoch!==config.sections.overview.quiz.resultsEpoch)fail('source_changed');
 return rows;
}
function output(value){return new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});}
async function requestBody(request){
 let size=0,chunks=[];const reader=request.body?.getReader();if(!reader)fail('invalid_request');
 try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>32768){await reader.cancel();fail('invalid_request');}chunks.push(part.value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{fail('invalid_request');}if(text.length>8192)fail('invalid_request');
 try{return JSON.parse(text);}catch{fail('invalid_request');}
}
function paramsOf(request){const params={};for(const [key,value]of new URL(request.url).searchParams){if(own(params,key))fail('invalid_request');params[key]=value;}return params;}
function requestedTrip(value,trip,config){if(!identity(trip,config).includes(value))fail('unknown_trip');return value;}
const qFail=fail,dFail=fail;
function qObject(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !fields.includes(key))) qFail('invalid_request');
}
function qId(value) { return typeof value === 'string' && /^[a-z][a-z0-9-]{0,79}$/.test(value); }
function qFingerprint(quiz) {
  const input = JSON.stringify(quiz); let a = 2166136261, b = 5381;
  for (let i = 0; i < input.length; i++) { const c = input.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; }
  return input.length + ':' + (a >>> 0).toString(36) + ':' + (b >>> 0).toString(36);
}
function qCatalog(trip,config){
 const ids=identity(trip,config),sections=config.sections,overview=sections.overview,primary=overview?.quiz;
 if(!primary)fail('invalid_source');
 if(primary.resultsEpoch!==undefined&&(!Number.isSafeInteger(primary.resultsEpoch)||primary.resultsEpoch<=0))fail('invalid_source');
 const players=playersOf(overview),bank=[primary,...(primary.versionIds||[]).map(id=>sections.quiz?.[id])],questions=new Map();
 for(const quiz of bank){if(!quiz)fail('invalid_source');for(const question of quiz.questions||[]){
  if(!qId(question.id)||questions.has(question.id)||!Number.isInteger(question.answer)||question.answer<0||question.answer>3)fail('invalid_source');questions.set(question.id,question);
 }}
 const quizzes=(primary.themes?[...primary.themes,...(primary.archivedThemes||[])].map(theme=>({id:theme.id,title:theme.title,icon:theme.icon,questions:theme.questionIds.map(id=>questions.get(id))})):bank).map(quiz=>primary.resultsEpoch===undefined?quiz:{...quiz,resultsEpoch:primary.resultsEpoch});
 if(!quizzes.length||new Set(quizzes.map(quiz=>quiz.id)).size!==quizzes.length)fail('invalid_source');
 for(const quiz of quizzes)if(!qId(quiz.id)||!Array.isArray(quiz.questions)||quiz.questions.length!==10||quiz.questions.some(question=>!question))fail('invalid_source');
 return {ids,players,quizzes};
}
function qSummary(trip, catalog, rows, historical = false) {
  const current = new Map(catalog.quizzes.map(quiz => [quiz.id, qFingerprint(quiz)])), summaries = new Map(), tripIds=catalog.ids, attempts=new Set();
  for (const row of rows) {
    const [rowTrip, player, quiz, fingerprint, attempt, revision, answered, complete, score, updatedAt, hash] = row;
    if (!tripIds.includes(rowTrip) || !catalog.players.includes(player) || (current.get(quiz) !== fingerprint) !== historical) continue;
    if (!qId(quiz) || typeof fingerprint !== 'string' || !/^[1-9]\d{0,6}:[a-z0-9]{1,7}:[a-z0-9]{1,7}$/.test(fingerprint) || typeof attempt !== 'string' || !/^[A-Za-z0-9-]{16,80}$/.test(attempt) || !Number.isSafeInteger(revision) || revision < 1 || !Number.isInteger(answered) || answered < 1 || answered > 10 || complete !== (answered === 10) || (complete ? !Number.isInteger(score) || score < 0 || score > 10 : score !== '') || typeof updatedAt !== 'string' || !/^\d{4}-\d\d-\d\dT.*Z$/.test(updatedAt) || !Number.isFinite(Date.parse(updatedAt)) || typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) qFail('invalid_results');
    const key = JSON.stringify([player,quiz,fingerprint]),attemptKey=JSON.stringify([player,quiz,fingerprint,attempt]);
    if(attempts.has(attemptKey))qFail('invalid_results');attempts.add(attemptKey);
    let summary = summaries.get(key);
    if (!summary) { summary = { player, quiz, fingerprint, answered: 0, best: null, last: null, updatedAt }; summaries.set(key, summary); }
    summary.answered = Math.max(summary.answered, answered);
    if (complete) {
      summary.best = Math.max(summary.best === null ? 0 : summary.best, score);
      if (!summary.completedAt || updatedAt >= summary.completedAt) { summary.last = score; summary.completedAt = updatedAt; }
    }
    if (updatedAt > summary.updatedAt) summary.updatedAt = updatedAt;
  }
  return [...summaries.values()].map(({ completedAt, ...summary }) => summary);
}
function qResult(trip, catalog, rows, version = 1, ack) {
  return { v: version, ok: true, trip, catalog: catalog.quizzes.map(quiz => ({ id: quiz.id, fingerprint: qFingerprint(quiz) })), rows: qSummary(trip, catalog, rows), ...(version===2?{history:qSummary(trip,catalog,rows,true)}:{}), ...(ack ? {ack} : {}) };
}
function qAck(body, row) {
  return {trip: body.trip, player: body.player, quiz: body.quiz, fingerprint: body.fingerprint,
    attempt: body.attempt, revision: row[5], hash: row[10]};
}
function dObject(value,fields){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!fields.includes(key)))dFail('invalid_request');}
function dId(value){return typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value);}
function dHash(value){const input=JSON.stringify(value);let a=2166136261,b=5381;for(let i=0;i<input.length;i++){const c=input.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c;}return input.length+':'+(a>>>0).toString(36)+':'+(b>>>0).toString(36);}
function dChoices(dinner){return [...new Set(dinner.groups.flatMap(([,places])=>places.map(place=>place.id||'option-'+dHash([place.name,place.source]).replaceAll(':','-'))))];}
// Legacy single-choice cells remain readable; new ballots store a bounded JSON array.
function dSelections(value){
 if(value===''||value===null)return [];
 if(Array.isArray(value))return value;
 if(typeof value==='string'&&value.startsWith('[')){try{return JSON.parse(value);}catch{dFail('invalid_votes');}}
 return [value];
}
function dValidSelections(value,options){return Array.isArray(value)&&value.length<=options.length&&new Set(value).size===value.length&&value.every(id=>options.includes(id));}
function dCatalog(trip,meal,config){
 if(!['lunch','dinner'].includes(meal))fail('invalid_request');
 const ids=identity(trip,config),sections=config.sections,players=playersOf(sections.overview),catalog=[];
 if(!sections.route||typeof sections.route!=='object'||Array.isArray(sections.route))fail('invalid_source');
 for(const [date,route]of Object.entries(sections.route)){
  if(!/^\d{4}-\d\d-\d\d$/.test(date))fail('invalid_source');
  const dinner=route[meal];if(!dinner)continue;if(meal==='lunch'&&dinner.meal!=='lunch')fail('invalid_source');
  if(!Array.isArray(dinner.groups)||dinner.groups.some(group=>!Array.isArray(group)||!Array.isArray(group[1])||group[1].some(place=>!(typeof place.name==='string'&&place.name.trim()||Array.isArray(place.name)&&place.name.length===2&&place.name.every(value=>typeof value==='string'&&value.trim()))||typeof place.source!=='string'||!/^https:\/\//.test(place.source))))fail('invalid_source');
  const options=dChoices(dinner);if(!options.length||options.length>100||options.some(id=>!dId(id))||new Set(options).size!==options.length)fail('invalid_source');
  catalog.push({date,options,fingerprint:dHash(meal==='lunch'?['lunch',options.slice().sort()]:options.slice().sort())});
 }
 return {ids,players,catalog};
}
function dResult(trip,catalog,rows,ack){
 const votes=[],seen=new Set(),tripIds=catalog.ids;
 for(const row of rows){
  const [rowTrip,date,fingerprint,player,choice,revision,request,hash,updatedAt]=row;
  if(!tripIds.includes(rowTrip))continue;
  const ballot=catalog.catalog.find(item=>item.date===date&&item.fingerprint===fingerprint);if(!ballot)continue;
  const key=JSON.stringify([date,fingerprint,player]);
  if(seen.has(key)||!catalog.players.includes(player)||!dValidSelections(dSelections(choice),ballot.options)||!Number.isSafeInteger(revision)||revision<1||typeof request!=='string'||!/^[A-Za-z0-9-]{16,80}$/.test(request)||typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash)||typeof updatedAt!=='string'||!/^\d{4}-\d\d-\d\dT.*Z$/.test(updatedAt))dFail('invalid_votes');
  seen.add(key);votes.push({date,fingerprint,player,choice:dSelections(choice),revision});
 }
 return {v:2,ok:true,trip,catalog:catalog.catalog,votes,...(ack?{ack}:{})};
}
async function qSave(body,{trip,config,store}) {
  qObject(body, ['v', 'trip', 'player', 'quiz', 'fingerprint', 'attempt', 'revision', 'answers', 'submitted']);
  if (![1, 2].includes(body.v) || !qId(body.player) || !qId(body.quiz) || typeof body.attempt !== 'string' || !/^[A-Za-z0-9-]{16,80}$/.test(body.attempt) || !Number.isSafeInteger(body.revision) || body.revision < 1 || body.revision > 1000000 || !Number.isInteger(body.submitted) || body.submitted < 1 || body.submitted > 10 || !Array.isArray(body.answers) || body.answers.length !== 10 || body.answers.some((answer, index) => index < body.submitted ? !Number.isInteger(answer) || answer < 0 || answer > 3 : answer !== null)) qFail('invalid_request');
  requestedTrip(body.trip,trip,config);
  const catalog = qCatalog(trip,config), quiz = catalog.quizzes.find(item => item.id === body.quiz);
  if (!catalog.players.includes(body.player) || !quiz) qFail('unknown_player_or_quiz');
  if (body.fingerprint !== qFingerprint(quiz)) qFail('source_changed');
  const record=await store.load('quiz',trip),rows=quizRows(record,config);
  const canonical = JSON.stringify([body.fingerprint, body.answers, body.submitted]);
  const hash=await digest(canonical);
  const tripIds=catalog.ids;
  const matches = rows.map((row, index) => tripIds.includes(row[0]) && row[1] === body.player && row[2] === body.quiz && row[3] === body.fingerprint && row[4] === body.attempt ? index : -1).filter(index => index >= 0);
  if (matches.length > 1) qFail('invalid_results');
  const index = matches[0], previous = index === undefined ? null : rows[index];
  if (previous) {
    if (body.revision < previous[5]) {
      if (body.v === 2) qFail('revision_conflict');
      return qResult(body.trip, catalog, rows);
    }
    if (body.revision === previous[5]) {
      if (previous[10] !== hash) qFail('revision_conflict');
      return qResult(body.trip, catalog, rows, body.v, body.v === 2 ? qAck(body, previous) : undefined);
    }
    if (previous[7]) {
      if (previous[10] !== hash) qFail('attempt_conflict');
      // Persist a newer revision even if completed answers are identical.
      // A v2 acknowledgement must describe the exact persisted request.
    }
    if (body.submitted < previous[6]) qFail('attempt_conflict');
  } else if (rows.length >= QUIZ_MAX_ROWS) qFail('results_full');
  const complete = body.submitted === 10, score = complete ? quiz.questions.reduce((total, question, index) => total + (question.answer === body.answers[index] ? 1 : 0), 0) : '';
  const row = [previous?previous[0]:body.trip, body.player, body.quiz, body.fingerprint, body.attempt, body.revision, body.submitted, complete, score, previous && previous[7] ? previous[9] : new Date().toISOString(), hash];
  // Validate the whole candidate before any write; never overwrite itinerary tabs.
  const candidate = rows.slice(); if (previous) candidate[index] = row; else candidate.push(row);
  const result = qResult(body.trip, catalog, candidate, body.v, body.v === 2 ? qAck(body, row) : undefined);
  const fresh = qCatalog(trip,config), current = fresh.quizzes.find(item => item.id === body.quiz);
  if (JSON.stringify(fresh.ids)!==JSON.stringify(catalog.ids)||!fresh.players.includes(body.player) || !current || qFingerprint(current) !== body.fingerprint) qFail('source_changed');
  await persist(store,'quiz',trip,record,candidate,record?.state.resultsEpoch);
  return result;
}
async function dSave(body,{trip,meal,config,store}){
 dObject(body,['v','trip','date','fingerprint','player','choice','before','request','meal','resetEpoch']);
 if(own(body,'resetEpoch')&&(!Number.isSafeInteger(body.resetEpoch)||body.resetEpoch<=0))fail('invalid_request');
 if(![1,2].includes(body.v)||!dId(body.player)||typeof body.date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(body.date)||typeof body.fingerprint!=='string'||!Number.isSafeInteger(body.before)||body.before<0||body.before>1000000||typeof body.request!=='string'||!/^[A-Za-z0-9-]{16,80}$/.test(body.request)||(body.v===1?body.choice!==null&&!dId(body.choice):!Array.isArray(body.choice)||body.choice.length>100||new Set(body.choice).size!==body.choice.length||body.choice.some(id=>!dId(id))))dFail('invalid_request');
 requestedTrip(body.trip,trip,config);if(body.meal!==undefined&&body.meal!==meal)fail('invalid_request');
 const catalog=dCatalog(trip,meal,config),ballot=catalog.catalog.find(item=>item.date===body.date);
 if(!catalog.players.includes(body.player)||!ballot)dFail('unknown_player_or_dinner');
 if(ballot.fingerprint!==body.fingerprint)dFail('source_changed');
 if(!dValidSelections(dSelections(body.choice),ballot.options))dFail('unknown_choice');
 const record=await store.load('votes-'+meal,trip),rows=storedRows(record,9,'invalid_votes');dResult(body.trip,catalog,rows);
 if(body.resetEpoch!==record?.state.resetEpoch)fail('reset_required');
 const hash=await digest(JSON.stringify([body.trip,body.date,body.fingerprint,body.player,body.choice,body.before,body.request]));
 const index=rows.findIndex(row=>catalog.ids.includes(row[0])&&row[1]===body.date&&row[2]===body.fingerprint&&row[3]===body.player),previous=rows[index];
 const ack={request:body.request,date:body.date,player:body.player,fingerprint:body.fingerprint,revision:previous?.[5]||1};
 if(previous?.[6]===body.request){if(previous[7]!==hash)dFail('request_conflict');return {...dResult(body.trip,catalog,rows,ack),...(record?.state.resetEpoch===undefined?{}:{resetEpoch:record.state.resetEpoch})};}
 if(body.before!==(previous?.[5]||0))dFail('revision_conflict');
 if(!previous&&rows.length>=2000)dFail('votes_full');
 const latestCatalog=dCatalog(trip,meal,config),latest=latestCatalog.catalog.find(item=>item.date===body.date);if(latest?.fingerprint!==body.fingerprint||!latestCatalog.players.includes(body.player)||JSON.stringify(latestCatalog.ids)!==JSON.stringify(catalog.ids))dFail('source_changed');
 const row=[previous?previous[0]:body.trip,body.date,body.fingerprint,body.player,body.v===1?(body.choice||''):JSON.stringify(body.choice.slice().sort()),body.before+1,body.request,hash,new Date().toISOString()],candidate=rows.slice();
 if(previous)candidate[index]=row;else candidate.push(row);
 ack.revision=row[5];const result=dResult(body.trip,catalog,candidate,ack);
 await persist(store,'votes-'+meal,trip,record,candidate,record?.state.resetEpoch);
 return {...result,...(record?.state.resetEpoch===undefined?{}:{resetEpoch:record.state.resetEpoch})};
}
async function persist(store,scope,trip,record,rows,resultsEpoch){
 const state={v:1,rows,...(resultsEpoch===undefined?{}:scope==='quiz'?{resultsEpoch}:{resetEpoch:resultsEpoch})},saved=await store.commit(scope,trip,record===null?null:record.revision,state);
 if(!saved||JSON.stringify(saved.state)!==JSON.stringify(state)||saved.revision!==(record===null?0:record.revision+1))fail('write_not_verified');
}
// CAS collisions reload and reapply the original user request. Per-attempt and
// per-ballot revisions still decide whether a retry is safe or conflicts.
async function retry(save){for(let attempt=0;attempt<3;attempt++){try{return await save();}catch(error){if(error.message!=='stale')throw error;}}fail('busy');}
const quizErrors=new Set(['invalid_request','not_configured','unknown_trip','source_unavailable','invalid_source','results_not_ready','results_full','invalid_results','unknown_player_or_quiz','source_changed','revision_conflict','attempt_conflict','write_not_verified','busy']);
const voteErrors=new Set(['invalid_request','not_configured','unknown_trip','source_unavailable','invalid_source','votes_not_ready','votes_full','invalid_votes','unknown_player_or_dinner','source_changed','unknown_choice','revision_conflict','request_conflict','write_not_verified','busy','reset_required']);
export async function handleQuiz(request,context){
 try{
  if(request.method==='GET'){
   const params=paramsOf(request);qObject(params,['v','trip']);if(!['1','2'].includes(params.v))fail('invalid_request');
   requestedTrip(params.trip,context.trip,context.config);const catalog=qCatalog(context.trip,context.config),record=await context.store.load('quiz',context.trip);
   return output(qResult(params.trip,catalog,quizRows(record,context.config),Number(params.v)));
  }
  if(request.method!=='POST')fail('invalid_request');
  const body=await requestBody(request);return output(await retry(()=>qSave(body,context)));
 }catch(error){return output({v:1,ok:false,error:quizErrors.has(error.message)?error.message:'service_unavailable'});}
}
export async function handleVotes(request,context){
 try{
  if(!['lunch','dinner'].includes(context.meal))fail('invalid_request');
  if(request.method==='GET'){
   const params=paramsOf(request);dObject(params,['v','trip','meal']);if(params.v!=='2'||params.meal!==undefined&&params.meal!==context.meal)fail('invalid_request');
   requestedTrip(params.trip,context.trip,context.config);const catalog=dCatalog(context.trip,context.meal,context.config),record=await context.store.load('votes-'+context.meal,context.trip),result=dResult(params.trip,catalog,storedRows(record,9,'invalid_votes'));
   return output({...result,...(params.meal===undefined?{}:{meal:context.meal}),...(record?.state.resetEpoch===undefined?{}:{resetEpoch:record.state.resetEpoch})});
  }
  if(request.method!=='POST')fail('invalid_request');
  const body=await requestBody(request),result=await retry(()=>dSave(body,context));return output(body.meal===undefined?result:{...result,meal:context.meal});
 }catch(error){return output({v:2,ok:false,error:voteErrors.has(error.message)?error.message:'service_unavailable'});}
}
export {qFingerprint as resultFingerprint};
