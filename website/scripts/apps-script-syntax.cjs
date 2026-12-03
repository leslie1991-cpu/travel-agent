// Conservative Apps Script editor grammar: ES2020 without BigInt literals.
// Node-only parsing misses the observed numeric-separator rejection.
const path=require('node:path');
const acorn=require(require.resolve('acorn',{paths:[path.resolve(__dirname,'../itinerary-editor')]}));
function check(source,name='Apps Script bundle'){
 try{
  acorn.parse(source,{ecmaVersion:2020,sourceType:'script',onToken:token=>{
   if(typeof token.value==='bigint')throw Error('BigInt literal is unsupported; use BigInt(...)');
  }});
 }catch(error){throw Error(name+' uses unsupported Apps Script syntax: '+error.message);}
 return source;
}
module.exports={check};
