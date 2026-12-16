// Same breathing field in the Windows popup and the browser's isolated renderer.
globalThis.ffDrawBreath = function (ctx, size, skin, palette, t, progress) {
  const [surface, ink, accent, pigment, secondary] = palette;
  const tau = Math.PI*2;
  const expansion = (1 - Math.cos(t*tau/8))/2;
  const sun = skin === 'sun';
  const tint = sun ? '#2855c1' : skin === 'obsidian' ? '#36d5bd' : pigment;
  const waves = {sand:3, sakura:5, court:2, fish:6, clay:7, book:4, space:2, sun:3}[skin] || 4;
  const radius = size*(.319 + .056*expansion);
  const orbit = size*.437;
  const angle = -Math.PI/2 + tau*progress;
  const dot = (x,y,r,color) => {
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.arc(x,y,r,0,tau);
    ctx.fill();
  };
  ctx.save();
  ctx.translate(size/2,size/2);
  // Slowly crossing strands instead of equally spaced rigid circles.
  for(let i=0;i<26;i++){
    const u=i/25;
    const phase=u*4.4+t*.54;
    ctx.lineWidth=skin==='clay'?1.55:.85;
    ctx.strokeStyle=sun?(i<20?tint:'#ec8919'):(i<19?tint:secondary);
    ctx.globalAlpha=.105+.23*Math.sin(Math.PI*u);
    ctx.beginPath();
    for(let n=0;n<=160;n++){
      const a=n*tau/160;
      const swell=.057*Math.sin(waves*a+phase)+.035*Math.cos(2*a-t*.43+u);
      const r=radius*(.968+.075*u+swell);
      ctx.lineTo(r*Math.cos(a), r*Math.sin(a));
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.globalAlpha=.23;
  ctx.strokeStyle=ink;
  ctx.lineWidth=.8;
  ctx.beginPath();
  ctx.arc(0,0,orbit,0,tau);
  ctx.stroke();
  if(sun){
    ctx.save();
    for(let n=0;n<120;n++){
      ctx.rotate(tau/120);
      ctx.globalAlpha=n%10===0?.75:.25;
      ctx.fillStyle=n%10===0?accent:secondary;
      ctx.fillRect(-.6,-orbit-1,1.2,n%10===0?9:3.5);
    }
    ctx.restore();
  }
  const count=skin==='sand'?210:skin==='sakura'?16:44;
  for(let i=0;i<count;i++){
    const a=t*.094+i*2.4;
    const r=radius*(1.03+.084*Math.sin(i*3.97+t*.65));
    const x=r*Math.cos(a), y=r*Math.sin(a);
    ctx.globalAlpha=.44+.31*Math.sin(i+t);
    ctx.fillStyle=i%4?tint:secondary;
    if(skin==='sakura'){
      ctx.beginPath();
      ctx.ellipse(x,y,2,4,a+t*.45,0,tau);
      ctx.fill();
    }else if(skin==='obsidian')ctx.fillRect(x,y,1.8,1.8);
    else dot(x,y,skin==='sand'?.72:1.2,i%4?tint:pigment);
  }
  ctx.rotate(angle);
  ctx.translate(orbit,0);
  ctx.globalAlpha=1;
  if(sun){
    const r=size*.024;
    dot(0,0,r+2,surface);
    dot(0,0,r,'#ff8121');
    dot(-r*.13,-r*.15,r*.73,'#ffd359');
    ctx.fillStyle='#f58124';
    for(let i=0;i<20;i++){
      ctx.rotate(tau/20);
      ctx.fillRect(-.65,r*1.28,1.3,r*.45);
    }
  }else{
    dot(0,0,6,surface);
    dot(0,0,4,accent);
  }
  ctx.restore();
};
