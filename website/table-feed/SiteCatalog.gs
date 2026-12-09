// Read-only discovery from existing registration. Never initializes/reset state.
function tableSiteCatalog_(){
 const props=PropertiesService.getScriptProperties();
 const object=key=>{const value=JSON.parse(props.getProperty(key)||'{}');if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length>5000)throw Error('not_configured');return value;};
 if(props.getProperty('TABLE_REGISTRY_AUTHORITY')==='d1'&&typeof tableRegistryEnabled_!=='function')throw Error('table_registry_config');
 const authority=typeof tableRegistryEnabled_==='function'&&tableRegistryEnabled_()?tableRegistryAuthorityMetadata_():null;
 const routeKeys=['sourceFormat','workbook','registry','manifestSheet','tablePrefix','manifestDigest','finance'];
 const files=object('TABLE_FEED_FILES');
 // Pending routes are preserved in D1 metadata but are not registered feeds.
 // Existing paused feeds retain last-verified navigation; discovery does not
 // grant permission to read their source or bypass the private route gate.
 const configs=authority?Object.fromEntries(authority.routes.filter(route=>Object.prototype.hasOwnProperty.call(files,route.trip)).map(route=>[route.trip,Object.fromEntries(routeKeys.map(key=>[key,route[key]]))])):object('TABLE_TRIPS');
 const registries=[...new Set(Object.values(configs).map(value=>value?.registry))];
 const registryId=authority?authority.source.registryId:props.getProperty('TABLE_REGISTRY_ID')||(registries.length===1?registries[0]:null);
 if(typeof registryId!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(registryId)||registries.some(value=>value!==registryId))throw Error('not_configured');
 // Use the existing Values API adapter and its read-only OAuth scope. Do not
 // read Users, Profile media, service routes or source/state file contents.
 const rows=authority?tableRegistryAuthorityMetadataTripsRows_(authority):tableBatch_(registryId,['Trips']).Trips;
 if(!authority)for(const key of Object.keys(configs))if(key!=='demo'&&Object.prototype.hasOwnProperty.call(files,key))tableConfig_(key);
 const result=TableFeed.siteCatalog({rows,configs,files,registryId,checkedAt:new Date().toISOString(),publicDrafts:typeof tablePublicDrafts_==='function'?tablePublicDrafts_():[]});
 if(authority)tableRegistryAuthorityMetadata_(authority.revision);
 return result;
}
