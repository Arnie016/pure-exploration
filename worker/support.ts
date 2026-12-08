import {supportConfig} from '../app/support-model';
export interface SupportEnv { PURE_EXPLORATION_SUPPORT_LINK?:string; PURE_EXPLORATION_SUPPORT_CURRENCY?:string }
/** Public checkout configuration only. Never accepts money or grants entitlements. */
export function support(request:Request,env:SupportEnv):Response {
 const headers = {'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 if(request.method !== 'GET') return Response.json({error:'method_not_allowed'},{status:405,headers:{...headers,Allow:'GET'}});
 return Response.json(supportConfig(env.PURE_EXPLORATION_SUPPORT_LINK,env.PURE_EXPLORATION_SUPPORT_CURRENCY),{headers});
}
