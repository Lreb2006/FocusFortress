// Small faceted glass sculpture. Generate the faces once, then project the
// rings in depth order so that reflection and silhouette follow the same turn.
(() => {
  function random(seed){
    return ()=> (seed=seed*16807%2147483647)/2147483647;
  }
  const rnd=random(137);
  const ring=(radius,y,offset)=>Array.from({length:7},(_,i)=>{
    const angle=(i+offset)*tau/7;
    const r=radius*(.87+.26*rnd());
    return [Math.cos(angle)*r,y+15*(rnd()-.5),Math.sin(angle)*r];
  });
  const crown=ring(44,-33,.12);
  const middle=ring(49,6,.48);
  const lower=ring(32,43,.22);
  const top=[-6,-78,5],bottom=[2,74,-6];
  const faces=[];
  function add(a,b,c){
    faces.push({points:[a,b,c],tone:rnd(),flash:rnd(),violet:rnd()>.71});
  }
  for(let i=0;i<7;i++){
    const j=(i+1)%7;
    add(top,crown[i],crown[j]);
    add(crown[i],middle[i],crown[j]);
    add(crown[j],middle[i],middle[j]);
    add(middle[i],lower[i],lower[j]);
    add(middle[i],lower[j],middle[j]);
    add(lower[i],bottom,lower[j]);
  }
  const fragments=Array.from({length:82},()=>({
    x:(rnd()-.5)*295,y:(rnd()-.5)*145,r:.4+rnd()*1.5,phase:rnd()*tau
  }));
  function scene(c,w,h,t=0) {
    const scale=Math.min(w/316,h/184);
    c.save();c.translate(w/2,h*.5);c.scale(scale,scale);
    for(const {x,y,r,phase} of fragments){
      c.globalAlpha=.39+.33*Math.sin(t+phase);
      c.fillStyle=x>0?'#64cecd':'#7b919f';
      c.fillRect(x,y+3*Math.sin(t*.4+phase),r,r);
    }
    c.globalAlpha=1;
    c.translate(0,3*Math.sin(t*.82));
    c.rotate(.29+.04*Math.sin(t*.32));
    const turn=.46+.37*Math.sin(t*.24);
    const cos=Math.cos(turn),sin=Math.sin(turn);
    const project=([x,y,z])=>[x*cos-z*sin,y+(x*sin+z*cos)*.1,x*sin+z*cos];
    const surfaces=faces.map(face=>{
      const p=face.points.map(project);
      return {...face,p,z:p[0][2]+p[1][2]+p[2][2]};
    }).sort((a,b)=>a.z-b.z);
    for(const {p,tone,flash,violet} of surfaces){
      const [a,b,d]=p;
      const lighting=Math.pow(Math.max(0,Math.cos(turn*3+flash*6)),9);
      const bright=Math.floor(25+tone*56+lighting*85);
      const color=violet?'81,113,222':'51,241,210';
      const edge=violet?'157,176,248':'139,255,241';
      const g=c.createLinearGradient(a[0],a[1],(b[0]+d[0])/2,(b[1]+d[1])/2);
      g.addColorStop(0,'rgb('+Math.round(bright*.23)+','+Math.round(bright*.47)+','+Math.round(bright*.64)+')');
      g.addColorStop(.61,'#080e19');
      g.addColorStop(1,violet?'#1d213e':'#08252b');
      c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.lineTo(d[0],d[1]);c.closePath();
      c.fillStyle=g;c.fill();
      const shine=c.createLinearGradient(b[0],b[1],d[0],d[1]);
      shine.addColorStop(0,'rgba('+color+','+(.04+lighting*.73)+')');
      shine.addColorStop(.52,'rgba('+color+',0)');
      shine.addColorStop(1,'rgba('+edge+','+(.025+tone*.14)+')');
      c.fillStyle=shine;c.fill();
      c.strokeStyle='rgba('+edge+','+(.15+tone*.3)+')';
      c.lineWidth=.58;c.stroke();
      c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);
      c.lineWidth=1.25;c.strokeStyle='rgba('+edge+','+(.07+lighting*.89)+')';c.stroke();
    }
    c.restore();
  }

  function ground(c,w,h){
    const noise=random(209);
    const haze=c.createRadialGradient(w*.51,h*.19,0,w*.51,h*.19,w*.52);
    haze.addColorStop(0,'#123137');haze.addColorStop(.4,'#121c26');haze.addColorStop(1,'#0e0f14');
    c.fillStyle=haze;c.fillRect(0,0,w,h);
    for(let i=0;i<w*h/285;i++){
      const x=noise()*w,y=noise()*h;
      c.fillStyle=noise()<.8?'#a3babf':'#59f1df';
      c.globalAlpha=noise()**4*.28;
      c.fillRect(x,y,1.15,1.15);
    }
    // Paired contour fields fade into the margins, never drawn over type.
    for(let i=0;i<24;i++){
      c.globalAlpha=.017+.062*Math.sin(i/24*Math.PI)**2;
      c.strokeStyle=i<13?'#3fc7ba':'#8b9aff';
      c.lineWidth=.7;
      c.beginPath();c.moveTo(w*.16+i*7,-10);
      c.bezierCurveTo(w*.42,h*(.47-i*.009),w*.58,h*(.1+i*.002),w*1.05,-8+i*6);
      c.stroke();
      c.beginPath();c.moveTo(-8,h*.78+i*4);
      c.bezierCurveTo(w*.23,h*(.81+i*.009),w*.26,h*(1.08-i*.012),w*.83,h+10);
      c.stroke();
    }
    c.globalAlpha=1;
  }
  art.obsidian={ground,scene};
})();

function waveform(canvas){
  const {ctx:c,w,h}=fitCanvas(canvas);
  const n=Math.min(240,Math.floor(w/4));
  const dots=Array.from({length:n},(_,i)=>{
    const m=(i+.5)/n*1440;
    const peak=state.slots.reduce((height,slot)=>{
      if(!slot.enabled)return height;
      const start=minutes(slot.start);
      const span=(minutes(slot.end)-start+1440)%1440||1440;
      const x=((m-start+1440)%1440)/span;
      return x>1?height:Math.max(height,.29+.64*Math.sin(Math.PI*x)**.7);
    },0);
    return {peak,x:(i+.5)*w/n};
  });
  return t=>{
    c.clearRect(0,0,w,h);
    const grad=c.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,'#a4fcde');grad.addColorStop(.54,'#2dd4bf');grad.addColorStop(1,'#387fa7');
    for(let i=0;i<n;i++){
      const {peak,x}=dots[i];
      const beat=Math.sin(t*.85+i*.3)+Math.sin(i*.23-t*1.4)*.55;
      const size=peak?h*peak*(.78+.105*beat):h*(i%10===0?.29:i%5===0?.2:.097);
      c.fillStyle=peak?grad:'#43495a';
      const width=Math.max(1.5,w/n*.61);
      c.beginPath();c.roundRect(x-width/2,(h-size)/2,width,Math.max(2,size),width*.46);c.fill();
    }
  };
}
