// Public feed privacy/validation checks with read-only Apps Script stubs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'../rate-sheet'),code=fs.readFileSync(path.join(root,'Code.gs'),'utf8'),publicCode=fs.readFileSync(path.join(root,'PublicRates.gs'),'utf8');
require('../scripts/apps-script-syntax.cjs').check(publicCode,'Public archived rate projection');
const revision='e31b516ec8961465e2d1e2567687f56ad171b98f',now='2026-12-06T08:00:00.000Z';
let passed=0;
function test(name,run){try{run();passed++;}catch(error){error.message=name+': '+error.message;throw error;}}
function fixture(options={}){
 const h={books:0,sheets:[],ranges:[],outputs:[]};
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return Date.parse(now);}}
 const prohibited=new Proxy({}, {get:(_,key)=>()=>{throw Error('Forbidden API '+String(key));}});
 const c=vm.createContext({Date:Clock,console,Utilities:{formatDate:value=>new Date(value).toISOString().slice(0,10)},ContentService:{MimeType:{JSON:'application/json'},createTextOutput:text=>{const output={text,setMimeType(type){this.mimeType=type;return this;}};h.outputs.push(output);return output;}},UrlFetchApp:prohibited,SpreadsheetApp:prohibited,PropertiesService:prohibited,ScriptApp:prohibited,DriveApp:prohibited,LockService:prohibited});
 vm.runInContext(code+'\n'+publicCode,c);
 const source='https://raw.githubusercontent.com/cary17/daily-exchange-rates/'+revision+'/history/2026/12/mastercard/2026-12-04.json';
 h.row=['2026-12-04','JPY','SGD','mastercard',0.0080919,'archive','2026-12-04','2026-12-05T00:00:00.000Z',source,revision,'Secret note about a traveller'];
 h.rows=[Array.from(c.RATE_HEADERS),h.row];
 h.event={parameter:{v:'1',from:'JPY',date:'2026-12-04',provider:'mastercard'}};
 c.rateWorkbook_=()=>{h.books++;if(options.failure)throw Error('PRIVATE WORKBOOK ID');return {getSheetByName:name=>{h.sheets.push(name);assert.equal(name,'Rates');if(options.noSheet)return null;return {getLastRow:()=>options.rowCount??h.rows.length,getRange:(...args)=>{h.ranges.push(args);assert.deepEqual(args,[1,1,h.rows.length,11]);return {getValues:()=>h.rows};}};}};};
 h.call=function(event){if(!arguments.length)event=h.event;const output=c.doGet(event);assert.equal(output.mimeType,'application/json');return JSON.parse(output.text);};
 h.empty=function(event){const result=arguments.length?h.call(event):h.call();assert.deepEqual(result,{v:1,rows:[Array.from(c.RATE_HEADERS)]});return result;};
 h.c=c;return h;
}
test('one exact archive row is projected with canonical fields and reconstructed verification',()=>{
 const h=fixture(),result=h.call();assert.deepEqual(Object.keys(result),['v','rows']);assert.equal(result.v,1);assert.equal(result.rows.length,2);assert.deepEqual(result.rows[1],h.row.slice(0,10).concat('User calculator sample matched'));assert.deepEqual(h.sheets,['Rates']);assert.equal(JSON.stringify(result).includes('Secret'),false);
});
test('Visa and each supported currency work without exposing other keys',()=>{
 for(const from of ['JPY','CNY','MYR'])for(const provider of ['mastercard','visa']){const h=fixture();h.event.parameter.from=from;h.event.parameter.provider=provider;h.row[1]=from;h.row[3]=provider;h.row[8]=h.row[8].replace('/mastercard/','/'+provider+'/');const result=h.call();assert.equal(result.rows.length,2);assert.equal(result.rows[1][1],from);assert.equal(result.rows[1][3],provider);}
});
test('unrelated rows and adjacent private columns are never published',()=>{
 const h=fixture();h.rows.push(['PRIVATE DATE','CNY','SGD','visa',1,'manual','','','PRIVATE URL','','PRIVATE PERSON']);const result=h.call();assert.equal(result.rows.length,2);assert.doesNotMatch(JSON.stringify(result),/PRIVATE|Secret/);assert.deepEqual(h.ranges,[[1,1,3,11]]);
});
test('valid Apps Script parameter arrays contain exactly one value per key',()=>{
 const h=fixture();h.event.parameters=Object.fromEntries(Object.entries(h.event.parameter).map(([k,v])=>[k,[v]]));assert.equal(h.call().rows.length,2);
});
for(const [label,change]of [
 ['missing event',()=>undefined],['missing parameters',()=>({})],['missing key',e=>{delete e.parameter.provider;return e;}],
 ['unknown key',e=>{e.parameter.sheet='Requests';return e;}],['unknown file',e=>{e.parameter.file='secret';return e;}],
 ['wrong version',e=>{e.parameter.v='01';return e;}],['numeric version',e=>{e.parameter.v=1;return e;}],
 ['unsupported currency',e=>{e.parameter.from='USD';return e;}],['base currency',e=>{e.parameter.from='SGD';return e;}],
 ['unknown provider',e=>{e.parameter.provider='average';return e;}],['invalid date',e=>{e.parameter.date='2026-02-30';return e;}],
 ['noncanonical date',e=>{e.parameter.date='2026-12-4';return e;}],['future date',e=>{e.parameter.date='2026-12-07';return e;}],
 ['duplicate key',e=>{e.parameters={v:['1','1'],from:['JPY'],date:['2026-12-04'],provider:['mastercard']};return e;}],
 ['array parameter unknown key',e=>{e.parameters={v:['1'],from:['JPY'],date:['2026-12-04'],provider:['mastercard'],sheet:['Rates']};return e;}],
 ['inconsistent parameter arrays',e=>{e.parameters={v:['1'],from:['MYR'],date:['2026-12-04'],provider:['mastercard']};return e;}]
])test('reject '+label+' without workbook access',()=>{const h=fixture();h.empty(change(h.event));assert.equal(h.books,0);});
test('absent and duplicate matching keys fail closed, including archive/manual conflicts',()=>{
 const missing=fixture();missing.row[1]='CNY';missing.empty();
 for(const type of ['archive','manual','ecb-estimate']){const h=fixture(),duplicate=h.row.slice();duplicate[5]=type;h.rows.push(duplicate);h.empty();}
});
for(const [label,col,value]of [
 ['manual row',5,'manual'],['estimated row',5,'ecb-estimate'],['unknown type',5,'official'],['wrong target currency',2,'USD'],
 ['zero',4,0],['negative',4,-0.01],['infinite',4,Infinity],['NaN',4,NaN],['boolean',4,true],['null',4,null],['object',4,{}],['blank',4,''],['spaced',4,' 0.01'],['expression',4,'=1/123'],['exponent string',4,'8e-3'],['large',4,1000001],
 ['future source date',6,'2026-12-05'],['old source date',6,'2026-11-26'],['invalid source date',6,'2026-02-30'],
 ['future retrieval',7,'2026-12-07T00:00:00.000Z'],['invalid retrieval',7,'2026-02-30T00:00:00.000Z'],['noncanonical UTC',7,'2026-12-05T00:00:00Z'],['non-UTC',7,'2026-12-05T00:00:00.000+00:00'],
 ['branch revision',9,'data'],['mismatched revision',9,'a'.repeat(40)],['source credentials',8,'https://secret@raw.githubusercontent.com/archive'],['source query',8,'https://raw.githubusercontent.com/archive?secret=person'],
 ['wrong source date',8,'https://raw.githubusercontent.com/cary17/daily-exchange-rates/'+revision+'/history/2026/12/mastercard/2026-12-03.json'],
 ['wrong source provider',8,'https://raw.githubusercontent.com/cary17/daily-exchange-rates/'+revision+'/history/2026/12/visa/2026-12-04.json']
])test('fail closed on '+label,()=>{const h=fixture();h.row[col]=value;h.empty();});
test('positive decimal strings and source dates within seven days are accepted',()=>{const h=fixture();h.row[4]='0.0080919';h.row[6]='2026-11-27';const result=h.call();assert.equal(result.rows.length,2);assert.equal(result.rows[1][4],0.0080919);});
test('editable verification notes and falsely claimed verification are never trusted',()=>{
 const h=fixture();h.row[4]=0.008123;h.row[10]='User calculator sample matched';assert.equal(h.call().rows[1][10],'Awaiting calculator comparison');
 h.c.rateVerification_=()=>'<private email>';assert.equal(h.call().rows[1][10],'Awaiting calculator comparison');
});
test('header mismatch, missing sheet, workbook failure and excessive row counts disclose no details',()=>{
 const wrong=fixture();wrong.rows[0][0]='PRIVATE HEADER';wrong.empty();
 for(const options of [{noSheet:true},{failure:true},{rowCount:50001},{rowCount:0}])fixture(options).empty();
});
test('sheet Date cells are canonicalized without publishing Date objects or arbitrary text',()=>{const h=fixture();h.row[0]=new Date('2026-12-04T00:00:00Z');h.row[6]=new Date('2026-12-04T00:00:00Z');assert.equal(h.call().rows[1][0],'2026-12-04');assert.equal(h.call().rows[1][6],'2026-12-04');});
assert.doesNotMatch(publicCode,/UrlFetchApp|SpreadsheetApp|PropertiesService|ScriptApp|DriveApp|rateSheet_|rateBackfill_|rateEnsureDailySchedule_|setValues|setValue\(/,'Public projection cannot fetch, mutate, schedule or read configurable workbooks');
console.log('Public archived expense rates: '+passed+' mocked privacy/validation checks passed; no live deployment claimed.');
