import {skylineBilling,type SkylineEnv} from './skyline-billing';

/** Deploy separately with a dedicated sandbox DB; never mount in the public app. */
export async function sandboxBilling(request:Request,env:SkylineEnv){
 const path=new URL(request.url).pathname;
 if(!path.startsWith('/api/skyline/'))return Response.json({error:'not_found'},{status:404,headers:{'Cache-Control':'no-store'}});
 // Missing configuration cannot silently inherit the backend's legacy default.
 if(env.SKYLINE_BILLING_ENVIRONMENT!=='sandbox'||(env.SKYLINE_PAYMENTS_ENABLED!==undefined&&env.SKYLINE_PAYMENTS_ENABLED!=='sandbox')){
  return Response.json({error:'sandbox_configuration_required'},{status:503,headers:{'Cache-Control':'no-store'}});
 }
 return await skylineBilling(request,env)??Response.json({error:'not_found'},{status:404,headers:{'Cache-Control':'no-store'}});
}
export default {fetch:sandboxBilling};
