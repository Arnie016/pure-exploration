import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),ts=require('typescript');
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const code=ts.transpileModule(read('../app/projects.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ctx={exports:{}};vm.runInNewContext(code,ctx);
const {projects,worldHref}=ctx.exports;
test('Rushwing opens its verified hosted edition through the Universe route',()=>{
 const items=projects.filter(p=>p.id==='rushwing');assert.equal(items.length,1);
 const p=items[0];assert.equal(p.title,'Rushwing');assert.equal(p.category,'Play');assert.equal(p.kind,'playable');
 assert.equal(p.url,'https://lemon-beach-03146d800.5.azurestaticapps.net/');assert.equal(p.embed,'external');assert.equal(worldHref(p),'/world/rushwing');
 assert.ok(statSync(new URL('../public'+p.image,import.meta.url)).size<100000);
 assert.match(p.edition,/Opens in its own tab/);
 const route=read('../app/world/[slug]/page.tsx');assert.match(route,/projects\.find/);
});
test('all game leaves including Rushwing fit inside the map without fallback overflow',()=>{
 const source=read('../app/components/exploration-tree.tsx');const points=source.match(/const leafPoints=([\s\S]*?);\ntype Point=/)?.[1];assert.ok(points);
 const leaves=vm.runInNewContext(points),games=projects.filter(p=>p.featured!==false&&p.category==='Play');
 assert.ok(leaves[1].length>=games.length);
 for(const p of leaves[1]){assert.ok(p.x>=100&&p.x<=1900);assert.ok(p.y>=100&&p.y<=1400);}
});
test('help distinguishes the cinematic from the race and optional analytics recognizes the world',()=>{
 const help=read('../app/components/world-help.tsx');assert.match(help,/rushwing:\{start:/);assert.match(help,/The invasion is an opening film; the playable challenge is the race/);
 const analytics=read('../app/components/google-analytics.tsx');assert.match(analytics,/const worlds=new Set\(\[[^\]]*'rushwing'/);
});
