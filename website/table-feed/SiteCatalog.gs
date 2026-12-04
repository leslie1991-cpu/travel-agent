// Read-only discovery from existing registration. Never initializes/reset state.
function tableSiteCatalog_(){
 const props=PropertiesService.getScriptProperties();
 const object=key=>{const value=JSON.parse(props.getProperty(key)||'{}');if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length>5000)throw Error('not_configured');return value;};
 const configs=object('TABLE_TRIPS'),files=object('TABLE_FEED_FILES');
 const registries=[...new Set(Object.values(configs).map(value=>value?.registry))];
 const registryId=props.getProperty('TABLE_REGISTRY_ID')||(registries.length===1?registries[0]:null);
 if(typeof registryId!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(registryId)||registries.some(value=>value!==registryId))throw Error('not_configured');
 // Use the existing Values API adapter and its read-only OAuth scope. Do not
 // read Users, Profile media, service routes or source/state file contents.
 const rows=tableBatch_(registryId,['Trips']).Trips;
 for(const key of Object.keys(configs))if(key!=='demo'&&Object.prototype.hasOwnProperty.call(files,key))tableConfig_(key);
 return TableFeed.siteCatalog({rows,configs,files,registryId,checkedAt:new Date().toISOString(),publicDrafts:typeof tablePublicDrafts_==='function'?tablePublicDrafts_():[]});
}
