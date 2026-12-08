// Rotary presentation backed by native range inputs for keyboard/accessibility.
export function installInstruments(root) {
  for (const input of root.querySelectorAll('input[type=range]')) {
    const dock = document.createElement('div'); dock.className = 'instrument';
    const dial = document.createElement('div'); dial.className = 'rotary'; dial.setAttribute('aria-hidden','true');
    dial.innerHTML = '<span class="rotor"><i></i><b></b></span>';
    input.before(dock); dock.append(dial, input); input.classList.add('instrument-input');
    const update = () => { const f=(+input.value-+input.min)/(+input.max-+input.min);dial.style.setProperty('--angle',`${-135+270*f}deg`);dial.style.setProperty('--fill',`${270*f}deg`); };
    const change = value => { input.value = Math.round(Math.max(+input.min,Math.min(+input.max,value))); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true}));update(); };
    for (const [text, delta] of [['−',-1],['+',1]]) { const button=document.createElement('button');button.textContent=text;button.type='button';button.setAttribute('aria-label',`${delta<0?'Decrease':'Increase'} ${input.labels[0]?.textContent.replace(/\d+%/,'').trim()}`);button.onclick=()=>change(+input.value+delta);dock.append(button); }
    let drag=null;dial.onpointerdown=e=>{e.preventDefault();drag={y:e.clientY,v:+input.value};dial.setPointerCapture(e.pointerId);input.focus({preventScroll:true});};
    dial.onpointermove=e=>{if(drag)change(drag.v+(drag.y-e.clientY)/2);};
    dial.onpointerup=dial.onpointercancel=()=>{drag=null;};
    input.addEventListener('input',update);input.addEventListener('change',update);input._syncDial=update;update();
  }
}

export function renderRouteBrief(root, track, sector=0) {
  const paths=track.paths, all=paths.flatMap(p=>Array.from({length:p.n},(_,i)=>[p.p[i*3],p.p[i*3+2]]));
  const xs=all.map(p=>p[0]),zs=all.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  const scale=Math.min(330/(maxX-minX),230/(maxZ-minZ));
  const line=p=>Array.from({length:p.n},(_,i)=>`${(25+(p.p[i*3]-minX)*scale).toFixed(1)},${(20+(p.p[i*3+2]-minZ)*scale).toFixed(1)}`).join(' ');
  const name=track.open?track.name:['Veyra Run','Lake branch','Crystal cave'][sector];
  const text=['A continuous jungle circuit with two optional branches. Choose your line at each fork.','Open water, cooling spray and rock stacks. Enter at the first fork; rejoin the jungle after the lake.','A sheltered crystal passage and tighter sightlines. Enter at the second fork; rejoin before the storm flats.'][sector];
  root.innerHTML=`<div class="route-heading"><span>VEYRA IV / ROUTE BRIEFING</span><strong>${name}</strong></div><svg viewBox="0 0 380 280" role="img" aria-label="${track.name} circuit map${track.open ? '' : ' with lake and cave branches'}"><defs><pattern id="route-grid" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="#ffffff0b"/></pattern></defs><rect width="380" height="280" fill="url(#route-grid)"/>${paths.map((p,i)=>`<polyline points="${line(p)}" fill="none" stroke="${i===sector?'#efbb77':'#648487'}" stroke-width="${i===sector?4:2}" stroke-linejoin="round" ${i?'stroke-dasharray="5 3"':''}/>`).join('')}</svg><p>${track.open?track.detail:text}</p><div class="route-stats"><span>${(paths[sector].length/1000).toFixed(2)} km ${sector?'path geometry':'main loop'}</span><span>${sector?'OPTIONAL BRANCH':'ONE CONNECTED CIRCUIT'}</span></div><small>${track.open?'Pass between every checkpoint flag. Follow the colored racing line; amber and red mark braking zones.':'Optional branches remain open. Checkpoints are placed before and after each fork.'}</small>`;
}
