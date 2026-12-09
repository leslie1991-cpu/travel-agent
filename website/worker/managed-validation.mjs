// Exact existing release validators, bundled for Worker nodejs_compat. The
// unchanged CommonJS dependency graph needs native Node builtin ESM interop;
// it performs no source/credential/network or filesystem IO while validating.
import validators from '../scripts/managed-catalog-source.cjs';
// Public flight fields are the approved family-app projection. The underlying
// privacy validator still rejects other private fields; callers can opt out.
const optionsWithFlights=options=>({...options,includePublicFlightDetails:options.includePublicFlightDetails??true});
export function validatePublicRuntime(runtime,options={}){
 return validators.validatePublicRuntime(runtime,optionsWithFlights(options));
}
export function verifyManagedRuntime(runtime,metadata,options={}){
 return validators.verifyManagedRuntime(runtime,metadata,optionsWithFlights(options));
}
