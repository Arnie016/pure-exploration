import * as THREE from '../vendor/three.module.js';
import { newFrame } from './track.js';
import { makeGates, newGateState, advanceGate, forwardDistance } from './checkpoint-rules.js';
export function createRaceGuide(scene, track, onGate) {
  const root = new THREE.Group(); root.name = 'Rift checkpoint course'; scene.add(root);
  const gates = makeGates(track), F = newFrame(), matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0,1,0);
  const teal = new THREE.MeshBasicMaterial({ color: 0x70ead0 }), amber = new THREE.MeshBasicMaterial({ color: 0xf2bd78 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x263538, roughness: .7, metalness: .5 });
  const flags = [];
  for(let g=0;g<3;g++) {
    const pair = new THREE.Group(); root.add(pair);
    for(const side of [-1,1]) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(.16,.25,12,6), dark); stem.position.set(side,6,0); pair.add(stem);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(2.4,9,.15), g===0?teal:amber); flag.position.set(side,7,0); pair.add(flag);
      const foot = new THREE.Mesh(new THREE.ConeGeometry(1.2,2,6), amber);foot.position.set(side,1,0);pair.add(foot);
    }
    flags.push(pair);
  }
  const arrowGeo = new THREE.BufferGeometry(); arrowGeo.setAttribute('position',new THREE.Float32BufferAttribute([-1.25,0,1.7,0,0,-1.7,1.25,0,1.7,.48,0,1.3,0,0,0,-.48,0,1.3],3));arrowGeo.setIndex([0,1,5,5,1,4,4,1,3,3,1,2]);arrowGeo.computeVertexNormals();
  const arrows = new THREE.InstancedMesh(arrowGeo,new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,transparent:true,opacity:.72,depthWrite:false}),60);arrows.frustumCulled=false;root.add(arrows);
  const hud = document.createElement('div'); hud.id='race-guide';hud.hidden=true;document.body.append(hud);
  const color = new THREE.Color(), pos = new THREE.Vector3(), scale = new THREE.Vector3(1,1,1);
  let state=newGateState(), prev=null, laps=2, missAt=0;
  const sample = r => ({path:r.path.name,s:r.s,x:r.x,h:r.h});
  return { root,gates, get state(){return state;},
    reset(r,n){state=newGateState();prev=sample(r);laps=n;missAt=0;},
    step(r,dt){const cur=sample(r);const result=advanceGate(state,gates,prev,cur,track.main.length,laps);prev=cur;
      if(result)onGate?.(result,state);
      if(state.missed){missAt+=dt;if(missAt>2.5){const g=gates[state.next];r.place(track.main,g.s-30,0,15);state.missed=false;prev=sample(r);missAt=0;onGate?.('recover',state);}}
    },
    update(r,visible,line=true){root.visible=visible;hud.hidden=!visible;if(!visible)return;
      const gate=gates[state.next],distance=forwardDistance(track.mainEq(r.path,r.s),gate.s,track.main.length);
      const target=Math.max(44,Math.min(135,Math.sqrt(15/Math.max(.0007,Math.abs(r.path.frame(r.s+100,F).k)))));
      const braking=r.v>target+9;
      hud.replaceChildren();const a=document.createElement('strong'),b=document.createElement('span');a.textContent=state.missed?'CHECKPOINT MISSED':state.done?'COURSE COMPLETE':`${Math.round(distance)} m · CHECKPOINT ${state.next+1}/${gates.length}`;b.textContent=state.missed?'Returning to the gate…':`LAP ${Math.min(laps,state.laps+1)}/${laps} · ${braking?'BRAKE BEFORE THE TURN':'FOLLOW THE FLAGS'}`;hud.append(a,b);hud.dataset.brake=String(braking||state.missed);
      flags.forEach((pair,j)=>{const g=gates[(state.next+j)%gates.length];track.main.frame(g.s,F);pair.position.copy(F.p);matrix.makeBasis(F.r,F.u,F.t.clone().negate());pair.quaternion.setFromRotationMatrix(matrix);pair.children.forEach((o,k)=>{const side=k<3?-1:1;o.position.x=side*g.halfWidth;});});
      arrows.visible=line;
      if(line)for(let i=0;i<60;i++){const s=r.s+12+i*8;r.path.frame(s,F);pos.copy(F.p).addScaledVector(F.r,F.line*.65).addScaledVector(F.u,.35);matrix.makeBasis(F.r,F.u,F.t.clone().negate());q.setFromRotationMatrix(matrix);matrix.compose(pos,q,scale);arrows.setMatrixAt(i,matrix);const safe=Math.sqrt(15/Math.max(.0007,Math.abs(F.k)));color.set(r.v>safe+12?0xf38c61:r.v>safe-7?0xf2ce79:0x74dace);arrows.setColorAt(i,color);}arrows.instanceMatrix.needsUpdate=true;if(arrows.instanceColor)arrows.instanceColor.needsUpdate=true;
    }
  };
}
