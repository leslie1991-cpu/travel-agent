// Public, read-only projection of one archived rate. Never publishes workbook notes.
function ratePublicQuery_(event){
  var query=event&&event.parameter,keys=['v','from','date','provider'];
  if(!query||typeof query!=='object'||Array.isArray(query)||Object.keys(query).length!==keys.length)throw Error('Unavailable');
  keys.forEach(function(key){if(!Object.prototype.hasOwnProperty.call(query,key)||typeof query[key]!=='string')throw Error('Unavailable');});
  if(event.parameters!==undefined){
    var all=event.parameters;if(!all||typeof all!=='object'||Array.isArray(all)||Object.keys(all).length!==keys.length)throw Error('Unavailable');
    keys.forEach(function(key){if(!Object.prototype.hasOwnProperty.call(all,key)||!Array.isArray(all[key])||all[key].length!==1||all[key][0]!==query[key])throw Error('Unavailable');});
  }
  if(query.v!=='1'||RATE_CURRENCIES.indexOf(query.from)<0||RATE_NETWORKS.indexOf(query.provider)<0||rateDate_(query.date)>rateToday_())throw Error('Unavailable');
  return query;
}
function ratePublicRow_(row,query){
  if(row.length!==RATE_HEADERS.length||row[2]!=='SGD'||row[5]!=='archive')throw Error('Unavailable');
  var raw=row[4];
  if(typeof raw!=='number'&&(typeof raw!=='string'||raw.length>64||!/^\d+(?:\.\d+)?$/.test(raw)))throw Error('Unavailable');
  var rate=Number(raw);if(!isFinite(rate)||rate<=0||rate>1000000)throw Error('Unavailable');
  var sourceDate=rateDate_(row[6]);if(sourceDate>query.date||Date.parse(query.date)-Date.parse(sourceDate)>7*86400000)throw Error('Unavailable');
  var retrieved=row[7];
  if(typeof retrieved!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(retrieved)||!isFinite(Date.parse(retrieved))||new Date(retrieved).toISOString()!==retrieved||Date.parse(retrieved)>Date.now())throw Error('Unavailable');
  var revision=row[9];if(typeof revision!=='string'||!/^[a-f0-9]{40}$/.test(revision))throw Error('Unavailable');
  var source='https://raw.githubusercontent.com/cary17/daily-exchange-rates/'+revision+'/history/'+query.date.slice(0,4)+'/'+query.date.slice(5,7)+'/'+query.provider+'/'+query.date+'.json';
  if(row[8]!==source)throw Error('Unavailable');
  // Recompute the limited verification vocabulary; user-editable text stays private.
  var verification=rateVerification_(query.provider,query.date,query.from,rate);
  if(['User calculator sample matched','User calculator display matched (6dp)','Awaiting calculator comparison'].indexOf(verification)<0)verification='Awaiting calculator comparison';
  return [query.date,query.from,'SGD',query.provider,rate,'archive',sourceDate,retrieved,source,revision,verification];
}
function doGet(event){
  var reply={v:1,rows:[RATE_HEADERS.slice()]};
  try{
    var query=ratePublicQuery_(event),sheet=rateWorkbook_().getSheetByName('Rates');if(!sheet)throw Error('Unavailable');
    var count=sheet.getLastRow();if(count<1||count>50000)throw Error('Unavailable');
    var rows=sheet.getRange(1,1,count,RATE_HEADERS.length).getValues();
    if(!Array.isArray(rows)||rows.length!==count||JSON.stringify(rows[0])!==JSON.stringify(RATE_HEADERS))throw Error('Unavailable');
    var selected=rows.slice(1).filter(function(row){
      if(!Array.isArray(row)||row[1]!==query.from||row[3]!==query.provider)return false;
      try{return rateDate_(row[0])===query.date;}catch(error){return false;}
    });
    if(selected.length===1)reply.rows.push(ratePublicRow_(selected[0],query));
  }catch(error){/* Return no rate and no internal error/workbook details. */}
  return ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);
}
