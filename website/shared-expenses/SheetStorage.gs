// Fixed private Ledger tab. Setup creates this schema; reads never create tabs.
var EXPENSE_SHEET_HEADERS=['Kind','Trip','Revision','SHA256','Index','Data'];
function expenseSHA_(raw){
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,raw,Utilities.Charset.UTF_8).map(function(value){return ('0'+((value+256)%256).toString(16)).slice(-2);}).join('');
}
function expenseMigration_(value){
  if(value===null)return null;expenseObject_(value,['id','hash','actor','at']);
  if(Object.keys(value).length!==4||typeof value.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(value.id)||typeof value.hash!=='string'||!/^[a-f0-9]{64}$/.test(value.hash)||typeof value.actor!=='string'||value.actor.length>200||!value.actor||typeof value.at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.at)||!isFinite(Date.parse(value.at))||new Date(value.at).toISOString()!==value.at)throw new Error('ledger');
  return {id:value.id,hash:value.hash,actor:value.actor,at:value.at};
}
function expenseStoredEncode_(state,migration){
  ExpenseLedger.validate(state);var raw=JSON.stringify({storageVersion:1,state:state,migration:expenseMigration_(migration===undefined?null:migration)});expenseTextSize_(raw);return raw;
}
function expenseStoredDecode_(raw,trip){
  expenseTextSize_(raw);var value=JSON.parse(raw);expenseObject_(value,['storageVersion','state','migration']);
  if(Object.keys(value).length!==3||value.storageVersion!==1)throw new Error('ledger');
  var state=ExpenseLedger.validate(value.state),migration=expenseMigration_(value.migration);
  if(state.tripId!==trip||expenseStoredEncode_(state,migration)!==raw)throw new Error('ledger');return {state:state,migration:migration};
}
function expenseSheet_(access){
  var name=access.storageSheet===undefined?'Ledger':access.storageSheet;
  if(['Ledger','Shared Expenses'].indexOf(name)<0||typeof access.sheetId!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(access.sheetId))throw new Error('ledger');
  var book=SpreadsheetApp.openById(access.sheetId),sheet=book.getSheetByName(name);if(!sheet)throw new Error('ledger');return sheet;
}
function expenseSheetRows_(state,migration){
  var raw=expenseStoredEncode_(state,migration),hash=expenseSHA_(raw),parts=[],start=0;
  while(start<raw.length){var end=Math.min(start+29998,raw.length),last=raw.charCodeAt(end-1),next=raw.charCodeAt(end);if(end<raw.length&&last>=55296&&last<=56319&&next>=56320&&next<=57343)end--;parts.push(raw.slice(start,end));start=end;}
  var rows=[EXPENSE_SHEET_HEADERS.slice(),['ledger',state.tripId,state.revision,hash,parts.length,raw.length]];
  // The literal prefix prevents a chunk starting with '=' from becoming a formula.
  for(var i=0;i<parts.length;i++)rows.push(['chunk',state.tripId,state.revision,hash,i,'j:'+parts[i]]);return rows;
}
function expenseSheetRead_(sheet,trip){
  try{
    var count=sheet.getLastRow();if(count<3||count>103)throw new Error('ledger');
    var rows=sheet.getRange(1,1,count,6).getValues(),meta=rows[1];
    if(JSON.stringify(rows[0])!==JSON.stringify(EXPENSE_SHEET_HEADERS)||!meta||meta[0]!=='ledger'||meta[1]!==trip||!Number.isSafeInteger(meta[2])||meta[2]<0||typeof meta[3]!=='string'||!/^[a-f0-9]{64}$/.test(meta[3])||!Number.isSafeInteger(meta[4])||meta[4]<1||meta[4]>101||!(typeof meta[5]==='string'&&/^\d+$/.test(meta[5])||Number.isSafeInteger(meta[5]))||Number(meta[5])>3000000||Number(meta[5])<1||meta[4]<Math.ceil(Number(meta[5])/29998)||meta[4]>Math.ceil(Number(meta[5])/29997)||count!==meta[4]+2)throw new Error('ledger');
    var parts=[];for(var i=0;i<meta[4];i++){var row=rows[i+2];if(row[0]!=='chunk'||row[1]!==trip||row[2]!==meta[2]||row[3]!==meta[3]||row[4]!==i||typeof row[5]!=='string'||row[5].slice(0,2)!=='j:'||row[5].length<=2||row[5].length>30000||i<meta[4]-1&&row[5].length<29999)throw new Error('ledger');parts.push(row[5].slice(2));}
    var raw=parts.join('');if(raw.length!==Number(meta[5])||expenseSHA_(raw)!==meta[3])throw new Error('ledger');
    var stored=expenseStoredDecode_(raw,trip);if(stored.state.revision!==meta[2])throw new Error('ledger');
    return {raw:raw,state:stored.state,migration:stored.migration,snapshot:JSON.stringify(rows),rows:count};
  }catch(_){throw new Error('ledger');}
}
function expenseSheetWrite_(access,loaded,state,migration){
  var rows=expenseSheetRows_(state,migration),sheet=expenseSheet_(access),length=Math.max(rows.length,loaded.rows);
  while(rows.length<length)rows.push(['','','','','','']);
  // A single rectangular update commits metadata, chunks and old-tail clearing.
  try{
    sheet.getRange(1,1,length,6).setValues(rows);SpreadsheetApp.flush();
    if(JSON.stringify(sheet.getRange(1,1,length,6).getValues())!==JSON.stringify(rows))throw new Error('save_unknown');
    if(access.family===true)expenseFamilyFile_(access);else expenseFile_(access);
    var verified=expenseSheetRead_(sheet,access.tripId);
    if(verified.raw!==expenseStoredEncode_(state,migration))throw new Error('save_unknown');return verified.state;
  }catch(_){throw new Error('save_unknown');}
}
