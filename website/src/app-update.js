/* App-code updates are offered explicitly; checking never reloads or clears state. */
function createAppUpdate({currentCodeSha,fetchBuild,onChange=()=>{},canReload=()=>true,reload=()=>{}}){
 const valid=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
 let available=null,busy=false;
 return {
  get available(){return available;},
  async check(){
   if(!valid(currentCodeSha)||busy)return available;busy=true;
   try{
    const info=await fetchBuild();
    if(info?.v!==1||!['validated-public-google-feed','validated-public-mixed-trip-authorities'].includes(info.sourceAuthority)||!valid(info.codeSha))return available;
    // A rollback to the code this page already runs cancels the update offer.
    const next=info.codeSha===currentCodeSha?null:info.codeSha;
    if(next!==available){available=next;onChange(available);}
   }catch{/* Offline/invalid checks do not affect trip content or pending saves. */}
   finally{busy=false;}
   return available;
  },
  apply(){if(!available||!canReload())return false;reload();return true;},
 };
}
if(typeof module!=='undefined'&&module.exports)module.exports=createAppUpdate;
else globalThis.createAppUpdate=createAppUpdate;
