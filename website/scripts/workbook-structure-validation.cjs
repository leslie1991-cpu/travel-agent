// Runtime metadata carries positions, type/presence information and reference
// anchors only. Content-bearing containers must contain no primitive fallback.
const assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const {shapes}=require('./website-schema.cjs');
const {sourceFields}=require('./source-metadata.cjs');
const fieldNames=new Set([...Object.values(shapes).flatMap(v=>v.split(' ')),...Object.values(sourceFields).flatMap(v=>Object.keys(v))]);
for(const name of ['total','baseFare','taxes','processingFee','changeFee','approvedPayments','receipt','bookingDate','balanceDue','fare','seatFees','miles','milesDiscount','includes'])fieldNames.add(name);
const kinds=new Set(['null','string','number','boolean','object','array','pair','list','undefined']);
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
const text=v=>assert.ok(typeof v==='string','Invalid structural reference');
const index=v=>assert.ok(Number.isSafeInteger(v)&&v>=0,'Invalid structural position');
const type=v=>assert.ok(kinds.has(v),'Invalid structural field type');
const map=(value,check)=>{assert.ok(plain(value),'Invalid structural map');for(const [key,item]of Object.entries(value)){assert.ok(!['__proto__','prototype','constructor'].includes(key),'Unsafe structural key');check(item,key);}};
const array=(value,check)=>{assert.ok(Array.isArray(value),'Invalid structural list');value.forEach(check);};
const fields=value=>map(value,(v,k)=>{assert.ok(fieldNames.has(k),'Unknown structural source field');type(v);});
const fieldList=value=>array(value,v=>assert.ok(fieldNames.has(v),'Unknown structural field name'));
const nullShape=value=>{if(value===null)return;assert.ok(value&&typeof value==='object','Mutable content is forbidden in structural shape');if(Array.isArray(value))value.forEach(nullShape);else map(value,nullShape);};
function desc(value,required,optional={}){assert.ok(plain(value),'Invalid structural record');assert.ok(Object.keys(value).every(k=>Object.hasOwn(required,k)||Object.hasOwn(optional,k))&&Object.keys(required).every(k=>Object.hasOwn(value,k)),'Unknown or missing structural metadata');for(const [k,check]of Object.entries({...required,...optional}))if(Object.hasOwn(value,k))check(value[k]);}
const bool=v=>assert.equal(typeof v,'boolean','Invalid structural flag');
const anchors=value=>map(value,v=>assert.ok(typeof v==='string'||typeof v==='number'&&Number.isFinite(v),'Invalid structural anchor'));
function validate(name,stage,module){
 if(name==='foodPool')return module.validateStructure(stage);
 desc(stage,{version:v=>assert.equal(v,1),scope:text,trip:text,sourceRevision:v=>assert.match(v,/^[a-f0-9]{64}$/),bindings:v=>assert.ok(plain(v)),tables:v=>assert.ok(plain(v))});
 const b=stage.bindings;
 if(name==='plan')desc(b,{days:v=>map(v,x=>assert.equal(x,true)),stops:v=>map(v,x=>desc(x,{day:text,row:index})),times:v=>map(v,x=>assert.equal(x,true)),cells:v=>array(v,x=>desc(x,{row:index,column:index,table:text,id:text,field:text,type}))});
 else if(name==='flights')desc(b,{flights:v=>map(v,fields),passengers:v=>map(v,x=>desc(x,{flight:text,group:text,fields})),groups:v=>map(v,text)});
 else if(name==='stays')map(b,x=>desc(x,{fields,amenities:fields,cost:fields}));
 else if(name==='quizzes')desc(b,{banks:v=>map(v,x=>desc(x,{row:index,source:text})),questions:v=>map(v,x=>desc(x,{fields:fieldList,source:fieldList})),themes:v=>map(v,x=>desc(x,{state:text,fields:fieldList})),overview:v=>v===null||desc(v,{bank:text,fields:fieldList})});
 else if(name==='reading')desc(b,{articles:v=>map(v,x=>desc(x,{row:index,kind:text,index,fields})),sources:v=>map(v,x=>desc(x,{parent:text,fields}))});
 else if(name==='journeys')desc(b,{groups:v=>map(v,x=>desc(x,{row:index,index,fields})),legs:v=>map(v,x=>desc(x,{parent:text,fields})),meals:v=>map(v,x=>desc(x,{parent:text,fields,timing:fields})),sources:v=>map(v,x=>desc(x,{parent:text}))});
 else if(name==='guides'){
  assert.ok(isDeepStrictEqual(Object.keys(b).sort(),Object.keys(module.headers).sort()),'Unknown guide metadata group');for(const [table,rows]of Object.entries(b))map(rows,x=>table==='Guides'?desc(x,{row:index,index,fields}):table==='Guide Notes'?desc(x,{parent:text,field:text}):desc(x,{parent:text,fields},{scalar:bool}));
 }else if(name==='cards'){
  assert.ok(isDeepStrictEqual(Object.keys(b).sort(),[...Object.keys(module.headers),'sections'].sort()),'Unknown card metadata group');for(const [table,rows]of Object.entries(b))if(table==='sections')map(rows,fields);else map(rows,x=>desc(x,{fields},{row:index,index,date:text,anchors,parent:text,order:index,section:text,tupleTypes:v=>array(v,type),meal:text,sourceKey:text,cuisineType:type}));
 }else if(name==='context')desc(b,{roots:v=>map(v,x=>desc(x,{row:index,section:text,partial:bool,shape:nullShape})),records:v=>map(v,x=>desc(x,{table:text,context:text,order:index,anchors})),cells:v=>array(v,x=>desc(x,{root:text,path:p=>array(p,k=>{assert.ok(typeof k==='string'||Number.isSafeInteger(k)&&k>=0,'Invalid structural path');assert.ok(!['__proto__','prototype','constructor'].includes(k),'Unsafe structural path');}),record:text,column:index,type}))});
 else if(name==='bookingRecords')desc(b,{sections:v=>map(v,x=>desc(x,{row:index,fields},{completionRules:r=>typeof r==='string'?type(r):fields(r)})),tables:v=>{assert.ok(isDeepStrictEqual(Object.keys(v).sort(),Object.keys(module.headers).sort()),'Unknown booking metadata group');map(v,rows=>map(rows,x=>desc(x,{fields},{parent:text,order:index,valueColumn:text,rule:text,section:text})));}},{trains:v=>desc(v,{present:bool,records:r=>map(r,x=>desc(x,{fields:fieldList,order:index},{layout:a=>array(a,index)})),passengers:p=>map(p,x=>desc(x,{fields:fieldList,parent:text,order:index})),links:l=>map(l,text)})});
 else throw Error('Unknown structural family: '+name);
}
module.exports={validate,nullShape};
