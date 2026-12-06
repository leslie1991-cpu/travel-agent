/* MAIN world: observe existing successful calculator requests; never send one. */
(()=>{
 'use strict';
 const api=globalThis.EmilieCardCapture;if(!api)return;
 function publish(url,body){try{const candidate=api.extract(url,body,new Date().toISOString());if(candidate)window.postMessage({type:'emilie-card-rate-observed',candidate},location.origin);}catch{}}
 async function consume(response,url){
  if(!response.ok||response.url&&response.url!==url)return;
  const copy=response.clone();if(!copy.body?.getReader)return;const reader=copy.body.getReader(),chunks=[];let size=0;
  try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>api.maxBody){await reader.cancel();return;}chunks.push(part.value);}const bytes=new Uint8Array(size);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.byteLength;}publish(url,new TextDecoder().decode(bytes));}finally{reader.releaseLock();}
 }
 const originalFetch=window.fetch;
 if(typeof originalFetch==='function')window.fetch=function(...args){
  let url,watch;try{const raw=args[0];url=typeof raw==='string'?new URL(raw,location.href).href:raw instanceof URL?raw.href:raw?.url;const method=String(args[1]?.method||raw?.method||'GET').toUpperCase();watch=method==='GET'&&api.endpoint(url);}catch{}
  return originalFetch.apply(this,args).then(response=>{if(watch)consume(response,url).catch(()=>{});return response;});
 };
 const requests=new WeakMap(),open=XMLHttpRequest.prototype.open,send=XMLHttpRequest.prototype.send;
 XMLHttpRequest.prototype.open=function(method,url,...rest){try{requests.set(this,String(method).toUpperCase()==='GET'?new URL(url,location.href).href:null);}catch{requests.delete(this);}return open.call(this,method,url,...rest);};
 XMLHttpRequest.prototype.send=function(...args){
  const url=requests.get(this);if(api.endpoint(url))this.addEventListener('load',()=>{try{if(this.status<200||this.status>=300||this.responseURL&&this.responseURL!==url)return;if(this.responseType==='json'){const candidate=api.extractJSON(url,this.response,new Date().toISOString());if(candidate)window.postMessage({type:'emilie-card-rate-observed',candidate},location.origin);}else if((!this.responseType||this.responseType==='text')&&this.responseText.length<=api.maxBody)publish(url,this.responseText);}catch{}},{once:true});
  return send.apply(this,args);
 };
})();
