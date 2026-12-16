const tau=Math.PI*2;
let stopAnimations=()=>{};
function drawPetal(c,x,y,r,angle) {
  c.save();
  c.translate(x,y); c.rotate(angle); c.scale(r,r);
  c.beginPath(); c.moveTo(0,.79);
  c.bezierCurveTo(-1,-.15,-.61,-1,0,-.56);
  c.bezierCurveTo(.62,-1,.94,-.1,0,.79);
  c.fill();
  c.restore();
}

function circle(c,x,y,r,outline=false) {
  c.beginPath();
  c.arc(x,y,r,0,tau);
  if(outline)c.stroke(); else c.fill();
}

function particle(c,x,y,r,a,idx,kind=theme){
  if(kind==='sakura')return drawPetal(c,x,y,r*2.2,a);
  if(kind==='fish'||kind==='space'||kind==='cd'){
    circle(c,x,y,r,idx%3!==0);
    if(kind==='fish')circle(c,x-r*.28,y-r*.42,r*.16);
    return;
  }
  if(kind==='court' && idx%4===0) {
    c.save();
    c.translate(x,y); c.rotate(a);
    c.fillStyle='#fb7b2a';
    circle(c,0,0,r*1.8);
    c.strokeStyle='#492711'; c.lineWidth=Math.max(.65,r*.19);
    circle(c,0,0,r*1.8,true);
    c.beginPath();c.moveTo(-1.8*r,0);c.lineTo(1.8*r,0);
    c.moveTo(0,-r*1.8);c.lineTo(0,r*1.8);c.stroke();
    c.restore();return;
  }
  if(kind==='sand'||kind==='clay')return circle(c,x,y,r);
  c.save();
  c.translate(x,y);
  if(kind!=='obsidian')c.rotate(a);
  if(kind==='book'){
    c.beginPath();c.moveTo(-r,-r);c.lineTo(r,-r);c.lineTo(r,r);c.fill();
  } else if(kind==='film'||kind==='sun')c.fillRect(-.5*r,-1.7*r,r,r*3.4);
  else c.fillRect(-r,-r,r*2,r*2);
  c.restore();
}

// Arc length coordinates keep the beam moving at a constant speed through corners.
function track(w,h,r,phase){
  const x=w-2*r,y=h-2*r,q=r*Math.PI/2;
  let s=((phase%1+1)%1)*2*(x+y+2*q);
  const corner=(cx,cy,angle)=>[cx+r*Math.cos(angle),cy+r*Math.sin(angle)];
  if(s<x)return [r+s,0];
  s-=x;
  if(s<q)return corner(w-r,r,s/r-Math.PI/2);
  s-=q;
  if(s<y)return [w,r+s];
  s-=y;
  if(s<q)return corner(w-r,h-r,s/r);
  s-=q;
  if(s<x)return [w-r-s,h];
  s-=x;
  if(s<q)return corner(r,h-r,s/r+Math.PI/2);
  s-=q;
  if(s<y)return [0,h-r-s];
  return corner(r,r,(s-y)/r+Math.PI);
}

function borderMotion(canvas,shield) {
  const {ctx:c,w,h}=fitCanvas(canvas);
  const pad=shield?6:9;
  const radius=Math.min((h-pad*2)/2,parseFloat(getComputedStyle(canvas.parentElement).borderTopLeftRadius)||2);
  const palette=themes[theme];
  const count=theme==='sand'?185:theme==='obsidian'?110:theme==='sakura'?10:24;
  const pointer={x:-100,y:-100};
  if(!shield){
    canvas.parentElement.onpointermove=e=>{
      const rect=canvas.getBoundingClientRect();
      pointer.x=e.clientX-rect.left;pointer.y=e.clientY-rect.top;
    };
    canvas.parentElement.onpointerleave=()=>{pointer.x=-100;};
  }
  return t=>{
    c.clearRect(0,0,w,h);
    const phase=t/(shield?9:5);
    const progress=shield?1-waitLeft()/Math.max(1,gate.total):1;
    const colors=shield?['#ff8d47',palette[5],palette[6],'#70ddde']:[palette[5],palette[6],palette[4]];
    const front=theme==='court'?4:theme==='sand'?1.22:theme==='obsidian'?1.1:2.2;
    if(shield) {
      // Preserve the warm-to-cool pixel shield under each theme's own particles.
      for(let i=0;i<145;i++){
        const tail=i/145;
        const [x,y]=track(w-pad*2,h-pad*2,radius,phase-tail*.37);
        c.globalAlpha=(1-tail)*(.75+.22*Math.sin(i+t*3));
        c.fillStyle=colors[Math.min(3,Math.floor(progress*3+tail*1.9))];
        c.fillRect(x+pad+Math.sin(i*19)*3,y+pad+Math.cos(i*43)*3,2,2);
      }
    }
    for(let i=0;i<count;i++){
      const f=i/count;
      const pos=phase-f*(theme==='sand'?.99:theme==='obsidian'?.53:.85);
      let [x,y]=track(w-pad*2,h-pad*2,radius,pos);
      const offset=theme==='sand'?5:theme==='obsidian'?2.6:3;
      x+=pad+Math.cos(i*37+t*1.6)*offset;
      y+=pad+Math.sin(i*51+t*1.8)*offset;
      const d=Math.hypot(x-pointer.x,y-pointer.y);
      if(d>0 && d<32){
        const push=(32-d)*.42/d;
        x+=(x-pointer.x)*push;y+=(y-pointer.y)*push;
      }
      c.fillStyle=c.strokeStyle=shield?colors[Math.min(3,Math.floor(progress*3+f))]:colors[i%3];
      c.globalAlpha=(.22+.78*(1-f))*(.8+.2*Math.cos(i*2.3+t*2));
      const size=front*(1-f*.5);
      particle(c,x,y,size,t+i,i);
    }
    c.globalAlpha=1;
  };
}

function breath(canvas) {
  const {ctx,w,h}=fitCanvas(canvas,1.6);
  const palette=themes[theme].slice(2,7);
  return t=>{
    ctx.clearRect(0,0,w,h);
    const progress=1-waitLeft()/Math.max(1,gate.total);
    ffDrawBreath(ctx,Math.min(w,h),theme,palette,t,progress);
  };
}

function burst(x,y,kind) {
  if(reduced.matches)return;
  const canvas=document.createElement('canvas');
  canvas.className='burst';
  canvas.style.left=x+'px';canvas.style.top=y+'px';
  document.body.append(canvas);
  const {ctx:c,w,h}=fitCanvas(canvas);
  const colors=themes[kind];
  const pieces=Array.from({length:kind==='sand'?160:kind==='sakura'?22:40},(_,i)=>{
    const angle=i*2.39996;
    const force=30+Math.random()*75;
    return {dx:force*Math.cos(angle),dy:force*Math.sin(angle),r:.52+Math.random()};
  });
  const start=performance.now();
  function frame(now){
    const t=Math.min(1,(now-start)/(kind==='sakura'?1050:kind==='sand'?810:540));
    if(t>=1){canvas.remove();return;}
    c.clearRect(0,0,w,h);
    c.globalAlpha=1-t*t;
    if(['sand','fish','cd'].includes(kind)){
      c.strokeStyle=colors[5];
      for(let n=0;n<3;n++)circle(c,w/2,h/2,Math.max(0,t*78-n*10),true);
    }
    pieces.forEach(({dx,dy,r},i)=>{
      c.fillStyle=c.strokeStyle=colors[4+i%3];
      const u=1-(1-t)**3;
      const drift=kind==='sakura'?16*Math.sin(t*7+i):0;
      const fall=kind==='fish'?-52*t:kind==='sakura'?85*t*t:kind==='sand'?60*t*t:0;
      const size=kind==='sand'?1:kind==='court'||kind==='sakura'?3:1.9;
      particle(c,w/2+dx*u+drift,h/2+dy*u*.68+fall,r*size,t*5+i,i,kind);
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function sceneMotion(canvas) {
  const {ctx:c,w,h}=fitCanvas(canvas);
  const key=theme;
  const source=art[key];
  const dynamic=['space','court','cd','obsidian'].includes(key);
  const start=performance.now()/1000;
  const cached=document.createElement('canvas');
  cached.width=canvas.width;cached.height=canvas.height;
  const base=cached.getContext('2d');
  base.scale(canvas.width/w,canvas.height/h);
  if(!dynamic)source.scene(base,w,h);
  let x=w/2,y=h/2,hover=false,previous=0;
  canvas.onpointermove=event=>{
    x=event.offsetX;y=event.offsetY;hover=true;
  };
  canvas.onpointerleave=()=>{hover=false;};
  const colors=themes[key];
  return t=>{
    if(t-previous<.045)return;
    previous=t;
    const time=t-start;
    c.clearRect(0,0,w,h);
    c.save();
    if(dynamic)source.scene(c,w,h,reduced.matches?0:time);
    else{
      if(key==='book'){
        const rise=hover?.13:.03;
        const height=reduced.matches?1:1-Math.exp(-time*4)*.84+Math.sin(2*time)*rise;
        c.translate(0,h*(1-height));c.scale(1,height);
      }
      if(key==='post'){
        const offset=reduced.matches?0:Math.max(0,1-time*2.5);
        c.translate(w*.5,h*.5);c.scale(1+offset*.3,1+offset*.3);
        c.rotate(hover?-.08:offset*.4);c.translate(-w*.5,-h*.5);
      }
      if(key==='clay'){
        const squash=hover?.12:.027*Math.sin(2.4*t);
        c.translate(w*.5,h*.85);c.scale(1+squash,1-squash);c.translate(-w*.5,-h*.85);
      }
      c.drawImage(cached,0,0,w,h);
    }
    c.restore();
    c.save();
    if(key==='sakura'||key==='sand'||key==='fish'){
      const count=key==='sand'?220:15;
      for(let i=0;i<count;i++){
        const f=(i*.618+t*(key==='sand'?.19:.14))%1;
        let px=w*(.5+.31*Math.sin(i*13.34)+.067*Math.sin(i+7*f));
        let py=h*(.24+f*.72);
        if(key==='sand'){
          px=w*(.07+.86*f);
          py=h*(.5+.29*Math.sin(21*i)+.092*Math.cos(f*9+t));
        }else if(key==='fish')py=h-py;
        const dist=Math.hypot(x-px,y-py);
        if(hover&&dist<50&&dist>0){
          const jump=(50-dist)*.85/dist;
          px+=(px-x)*jump;py+=(py-y)*jump;
        }
        c.fillStyle=c.strokeStyle=colors[5+i%2];
        c.globalAlpha=.85*Math.sin(f*Math.PI);
        particle(c,px,py,key==='sand'?.5+i%3*.22:2.55,t+i,i,key);
      }
    }else if(key==='film'){
      const fx=w*((t*.19)%1);
      const leak=c.createLinearGradient(fx-23,0,fx+23,0);
      leak.addColorStop(0,'transparent');leak.addColorStop(.5,'#ffac3769');leak.addColorStop(1,'transparent');
      c.globalCompositeOperation='source-atop';c.fillStyle=leak;c.fillRect(0,0,w,h);
    }else if(key==='print'&&hover){
      c.globalCompositeOperation='multiply';c.globalAlpha=.48;
      c.drawImage(cached,8*(x/w-.5),8*(y/h-.5),w,h);
    }else if(key==='sun'){
      const angle=t*.27;
      c.fillStyle=colors[4];
      circle(c,w*.5+Math.cos(angle)*h*.65,h*.55+Math.sin(angle)*h*.35,3.6);
    }
    c.restore();
  };
}

function timeSpark(canvas){
  const {ctx:c,w,h}=fitCanvas(canvas);
  const count=theme==='sand'?78:theme==='obsidian'?42:12;
  const palette=themes[theme];
  return time=>{
    c.clearRect(0,0,w,h);
    const grant=state.pass;
    const progress=grant.seconds/Math.max(1,grant.total);
    const colors=grant.warning?['#f38b48','#ffb867',palette[4]]:[palette[4],palette[5],palette[6]];
    // At either end, turn the trail inward so its tip never meets a window corner.
    const bias=Math.min(1,Math.max(-1,(.5-progress)*3));
    for(let i=0;i<count;i++){
      const age=(i/count+time*(.43+.12*Math.sin(i*37)))%1;
      const x=w/2+age*(bias*33+27*Math.cos(i*13));
      const y=h/2+Math.sin(i*19+time*1.9)*(1+Math.sin(Math.PI*age)*4);
      c.fillStyle=c.strokeStyle=colors[i%3];
      c.globalAlpha=(1-age)*.94;
      const size=theme==='obsidian'?1:theme==='sand'?.8:1.6;
      particle(c,x,y,size*(1-.34*age),time+i,i);
    }
    c.globalAlpha=1;
  };
}

function redraw() {
  stopAnimations();
  const cleanups=[], frames=[];
  const visible=selector=>$$(selector).filter(node=>node.clientWidth&&node.clientHeight);
  for(const canvas of visible('.ground'))paint(canvas,art[theme].ground,1.4);
  for(const canvas of visible('.scene')){
    if(!modal && canvas.closest('.hero') && !reduced.matches)frames.push(sceneMotion(canvas));
    else paint(canvas,art[theme].scene);
  }
  for(const canvas of visible('.beam')){
    if(!modal||canvas.closest('#layer'))frames.push(borderMotion(canvas,canvas.classList.contains('shield')));
  }
  for(const canvas of visible('.breath'))frames.push(breath(canvas));
  for(const canvas of visible('.timeSpark'))frames.push(timeSpark(canvas));
  if(theme==='obsidian'){
    for(const canvas of visible('.edge'))cleanups.push(FF_FX.mountDitherBeam(canvas,{pixelSize:2,warm:state.paused,staticMode:!!modal}));
  }else for(const canvas of visible('.edge')){
    const draw=edgeMotion(canvas);
    if(!modal)frames.push(draw);
  }
  for(const canvas of visible('.wave'))frames.push(waveform(canvas));
  for(const canvas of visible('.quota-base')){
    if(theme==='obsidian'&&ratio()>0)cleanups.push(FF_FX.mountTextureBar(canvas,{value:ratio,staticMode:!!modal}));
    else paint(canvas,(c,w,h)=>{if(ratio()>0) art[theme].bar(c,w,h,ratio())});
  }
  if(theme!=='obsidian'&&!modal)for(const canvas of visible('.quota-fx'))frames.push(quotaMotion(canvas));
  else for(const canvas of visible('.quota-fx'))paint(canvas,null);
  let raf,last=0;
  function animate(now){
    if(now-last>=32 || !last){
      for(const frame of frames)frame(now/1000);
      last=now;
    }
    if(!reduced.matches && frames.length)raf=requestAnimationFrame(animate);
  }
  animate(performance.now());
  stopAnimations=()=>{cancelAnimationFrame(raf);for(const fn of cleanups)fn()};
}
