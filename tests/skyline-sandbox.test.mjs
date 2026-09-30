import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import ts from 'typescript';
const compile=path=>ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const billing='data:text/javascript;base64,'+Buffer.from(compile('worker/skyline-billing.ts')).toString('base64');
const source=compile('worker/skyline-sandbox.ts').replace("'./skyline-billing'",JSON.stringify(billing));
const {sandboxBilling}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const DB=new Proxy({},{get(){throw new Error('Unexpected database access');}});
const req=(path='/api/skyline/environment',environment)=>new Request('https://sandbox.example.invalid'+path,{headers:environment?{'X-Skyline-Billing-Environment':environment}:{}});
test('separate sandbox entry rejects missing and production configuration before storage access',async()=>{
 for(const env of [{DB},{DB,SKYLINE_BILLING_ENVIRONMENT:'production'},{DB,SKYLINE_BILLING_ENVIRONMENT:'sandbox',SKYLINE_PAYMENTS_ENABLED:'production'}]){
  const response=await sandboxBilling(req(),env);assert.equal(response.status,503);assert.equal((await response.json()).error,'sandbox_configuration_required');
 }
});
test('sandbox entry reports closed checkout until explicitly opened for TEST receipts',async()=>{
 const env={DB,SKYLINE_BILLING_ENVIRONMENT:'sandbox'};
 assert.deepEqual(await (await sandboxBilling(req(),env)).json(),{billingEnvironment:'sandbox',paymentsOpen:false});
 assert.deepEqual(await (await sandboxBilling(req(),{...env,SKYLINE_PAYMENTS_ENABLED:'sandbox'})).json(),{billingEnvironment:'sandbox',paymentsOpen:true});
 assert.equal((await sandboxBilling(req('/api/skyline/environment','production'),env)).status,409);
});
test('sandbox deployment serves no app, public assets or unrelated API',async()=>{
 for(const path of ['/','/api/explorers','/games/skyline/index.html'])assert.equal((await sandboxBilling(req(path),{DB,SKYLINE_BILLING_ENVIRONMENT:'sandbox'})).status,404);
});
