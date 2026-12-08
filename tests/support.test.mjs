import {test} from 'node:test';
import assert from 'node:assert/strict';
import {supportConfig} from '../app/support-model.ts';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
const transpile=path=>ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const moduleUrl=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const source=transpile('../worker/support.ts').replace(/(['"])\.\.\/app\/support-model\1/,JSON.stringify(moduleUrl(transpile('../app/support-model.ts'))));
const {support}=await import(moduleUrl(source));
test('support stays closed without an approved hosted link',()=>{
 for(const link of [undefined,'','https://example.com/pay','javascript:alert(1)','https://buy.stripe.com.evil.test/a','https://user@buy.stripe.com/a','http://buy.stripe.com/a','https://buy.stripe.com/a?amount=1','https://buy.stripe.com/a#fragment','https://buy.stripe.com/']) assert.equal(supportConfig(link,'usd').available,false);
});
test('support keeps chosen currency and does not accept amounts or entitlements',()=>{
 assert.deepEqual(supportConfig('https://buy.stripe.com/example','sgd'),{available:true,checkoutUrl:'https://buy.stripe.com/example',currency:'sgd'});
 assert.equal(supportConfig(undefined,'invalid').currency,'usd');
 for(const currency of [undefined,'invalid','USD']) assert.equal(supportConfig('https://buy.stripe.com/example',currency).available,false);
});
test('support endpoint is read only and does not cache checkout availability',async()=>{
 const closed=support(new Request('https://example.test/api/support?paid=true'),{});
 assert.equal(closed.status,200);assert.equal(closed.headers.get('cache-control'),'no-store');
 assert.deepEqual(await closed.json(),{available:false,checkoutUrl:null,currency:'usd'});
 for(const method of ['POST','PUT','DELETE']) assert.equal(support(new Request('https://example.test/api/support',{method}),{}).status,405);
 const open=support(new Request('https://example.test/api/support'),{PURE_EXPLORATION_SUPPORT_LINK:'https://buy.stripe.com/example',PURE_EXPLORATION_SUPPORT_CURRENCY:'usd'});
 assert.equal((await open.json()).available,true);
});
