// Decode complete connector captures without logging cell values. Some connector
// pages wrap RAW JSON fragments, so individual pages need not be valid JSON.
const assert=require('node:assert/strict');
const maxPages=1000,maxBytes=20*1024*1024;
function text(capture) {
  if(typeof capture==='string')return capture;
  assert.ok(capture&&capture.isError!==true&&Array.isArray(capture.content),'Expected successful connector capture');
  const blocks=capture.content.filter(item=>item.type==='text');
  assert.ok(blocks.length===1&&typeof blocks[0].text==='string','Expected one connector text block');
  return blocks[0].text;
}
function parse(value) {
  try{return JSON.parse(value);}catch{throw new Error('Incomplete or malformed connector JSON; no source values were logged');}
}
function shape(value) {
  const rows=Array.isArray(value)?value:value?.values;
  assert.ok(Array.isArray(rows)&&rows.every(Array.isArray),'Expected complete Sheet rows');
  if(!Array.isArray(value)) {
    assert.ok(Object.keys(value).every(key=>['values','chips'].includes(key)),'Unexpected Sheet response fields');
    if(value.chips!==undefined)assert.ok(value.chips&&typeof value.chips==='object'&&!Array.isArray(value.chips),'Invalid Sheet chips');
  }
  return value;
}
function assemble(captures) {
  assert.ok(Array.isArray(captures)&&captures.length>0&&captures.length<=maxPages,'Missing or oversized connector page set');
  const parts=captures.map(text);
  assert.ok(parts.reduce((n,s)=>n+Buffer.byteLength(s),0)<=maxBytes,'Oversized connector capture');
  const envelope=/^\s*\{\s*"page_number"\s*:\s*([1-9]\d*)\s*,\s*"total_number_of_pages"\s*:\s*([1-9]\d*)\s*,\s*"content"\s*:([\s\S]*)\}\s*$/;
  const first=parts[0].match(envelope);
  if(!first) { assert.equal(parts.length,1,'Mixed paginated and unpaginated captures');return shape(parse(parts[0])); }
  const total=Number(first[2]); assert.ok(total<=maxPages&&total===parts.length,'Incomplete connector page set');
  const chunks=new Map();
  for(const part of parts) {
    const match=part.match(envelope);
    assert.ok(match&&Number(match[2])===total,'Mixed connector page totals or envelopes');
    const number=Number(match[1]);
    assert.ok(number<=total&&!chunks.has(number),'Duplicate or out-of-range connector page');
    chunks.set(number,match[3]);
  }
  const raw=Array.from({length:total},(_,i)=>{assert.ok(chunks.has(i+1),'Missing connector page');return chunks.get(i+1);}).join('');
  return shape(parse(raw));
}
module.exports={assemble};
