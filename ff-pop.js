// Scenes for the album, court, darkroom and clay editions.
(() => {
  const TAU = 2 * Math.PI;
  const seeded = initial => {
    let state = initial;
    return () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  };
  function gradient(g, stops) {
    stops.forEach(([at, color]) => g.addColorStop(at, color));
    return g;
  }
  function disk(c, x, y, r, color) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = color;
    c.fill();
  }
  function ring(c, x, y, radius, color, width = 1, a = 0, b = TAU) {
    c.beginPath();
    c.arc(x, y, radius, a, b);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function polygon(c, points, color) {
    c.beginPath();
    points.forEach(([x, y]) => c.lineTo(x, y));
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  function line(c, x, y, xx, yy, color, width = 1) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(xx, yy);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function box(c, x, y, w, h, r, color) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = color;
    c.fill();
  }
  function oval(c, x, y, w, h, color, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, w, h, angle, 0, TAU);
    c.fillStyle = color;
    c.fill();
  }
  function stage(c, w, h) {
    const scale = Math.min(w / 280, h / 190);
    c.translate(w/2, h/2);
    c.scale(scale, scale);
  }
  function texture(c, w, h, color, density, size = 1) {
    const rand = seeded(528);
    c.fillStyle = color;
    const count = Math.min(14000, w*h*density);
    for (let i = 0; i < count; i++) {
      c.fillRect(rand()*w, rand()*h, size, size);
    }
  }
  function base(c, w, h, p, color) {
    const end = w * p;
    c.beginPath();
    c.rect(0, 0, end, h);
    c.clip();
    c.fillStyle = color;
    c.fillRect(0, 0, end, h);
    return end;
  }
  function curve(c, x, y, xx, yy, x2, y2, color, width) {
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(xx, yy, x2, y2);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  // Molded hub, data tracks and a pair of diffraction cones.
  function compactDisc(c, x, y, r, spin) {
    c.save();
    c.translate(x,y);
    c.scale(r / 100, r / 100);
    const foil = gradient(c.createConicGradient(spin, 0, 0), [
      [0, '#8b92a4'], [.055, '#d2d8e6'], [.093, '#fff'], [.12, '#bfc5e2'],
      [.145, '#f8e1ee'], [.17, '#ffecab'], [.19, '#cbf8dd'], [.215, '#93dfff'],
      [.235, '#b6b9f1'], [.295, '#626879'], [.4, '#fdfdff'], [.5, '#959baa'],
      [.56, '#f5f6ff'], [.60, '#979bad'], [.645, '#bbb2f2'], [.67, '#a5e9ff'],
      [.69, '#c6ffdc'], [.72, '#fff9b7'], [.74, '#ffddd9'], [.77, '#fafcff'],
      [.845, '#b2bccc'], [.93, '#e9eef6'], [1, '#8b92a4']
    ]);
    disk(c, 0, 0, 100, foil);
    ring(c, 0, 0, 98.8, '#ffffffc9', 1.5);
    ring(c, 0, 0, 96.5, '#28304576', 1);
    for (let i = 39; i < 96; i += 2.1) {
      ring(c, 0, 0, i, '#29365129', .48);
      ring(c, 0, 0, i + .72, '#ffffff6a', .55);
    }
    ring(c, 0, 0, 38, '#717b9c9a', 2);
    disk(c, 0, 0, 36, '#e9edfb73');
    ring(c, 0, 0, 33, '#ffffffca', 1.3);
    ring(c, 0, 0, 27, '#14162c57');
    ring(c, 0, 0, 23, '#ffffffb8', 2.6);
    disk(c, 0, 0, 13, '#24243e');
    ring(c, 0, 0, 13.5, '#fff', 1.5);
    c.restore();
  }
  window.art.cd = {
    scene(c,w,h,t=0) {
      stage(c,w,h);
      c.rotate(-.14);
      const x = -107, y = -74;
      const lid = gradient(c.createLinearGradient(x,y,48,72), [
        [0,'#d1d8e9'], [.16,'#fff'], [.24,'#b9bed9'], [.63,'#d9dcee'], [1,'#808caa']
      ]);
      box(c,x+1,y+3,159,145,4,'#515d7a8a');
      box(c,x,y,159,145,4,lid);
      c.strokeStyle = '#7e899e';
      c.stroke();
      box(c,x+3,y+3,152,139,2,'#eef3ff');
      box(c,x+6,y+4,13,137,2,'#21233a');
      for(let i=0; i<136; i+=2) line(c,x+7,y+i+5,x+18,y+i+5,'#d1d4e970',.65);
      box(c,-86,-70,134,137,1,'#3545aa');
      c.save();
      c.beginPath(); c.rect(-86,-70,134,137); c.clip();
      for(let i=0; i<43; i++) {
        ring(c,-20,-5,20+i*1.54,'#bac5fe98',.61);
      }
      disk(c,-26,9,24,'#ccff72');
      for (let i=0; i<8; i++) line(c,-76,54-i*1.6,-58,54-i*1.6,'#ffffffa3',.8);
      c.restore();
      // The cover sits in front of the printed sleeve.
      for(const yy of [-62,56]) {
        box(c,x+6,yy,13,7,1,'#838ba1');
        box(c,x+6,yy,11,4,1,'#dbe1f0');
        box(c,-61,yy,16,5,1,'#eff6ff77');
      }
      polygon(c,[[-86,-68],[-28,-68],[-75,66],[-86,66]],'#ffffff16');
      line(c,-84,-68,-84,64,'#a0aeff');
      disk(c,43,11,77,'#11173044');
      compactDisc(c,42,7,77,-.41+Math.sin(t*.81)*.64);
      for(const [xx,yy] of [[112,-40],[-134,6],[106,67]]) {
        polygon(c,[[xx,yy-9],[xx+2,yy-2],[xx+8,yy],[xx+2,yy+2],[xx,yy+9],[xx-2,yy+2],[xx-8,yy],[xx-2,yy-2]],'#495dc0');
      }
    },
    bar(c,w,h,p) {
      const width = w*p;
      base(c,w,h,p,gradient(c.createLinearGradient(0,0,width,h),[
        [0,'#bbc7e5'],[.35,'#dce5fc'],[.62,'#fff'],[.72,'#b4bae4'],[.78,'#f6dced'],[.82,'#fffbc6'],[.88,'#cdfdf1'],[1,'#a5b7f8']
      ]));
      for(let i=5; i<width; i+=3.2) ring(c,width+64,h*.7,i+65,'#4253a63d',.7);
      for(let i=0; i<6; i++) ring(c,width+62,h*.7,67+i*2,'#ffffffab',1.1);
    },
    ground(c,w,h) {
      for(let i=0; i<32; i++) ring(c,w*1.13,-h*.43,h*.55+i*4,'#2d408612',.8);
      for(let i=0; i<14; i++) ring(c,-88,h*1.5,h*.56+i*5,'#2d408610',.8);
    }
  };

  const stripe = '#fffae1';
  function courtFloor(c) {
    c.fillStyle='#1e7662';
    c.fillRect(-90,-76,180,152);
    c.save();
    c.beginPath(); c.rect(-90,-76,180,152); c.clip();
    disk(c,-96,-83,113,'#f58a3a');
    disk(c,-120,-82,75,'#bf3f21');
    disk(c,64,96,96,'#7bba87');
    disk(c,83,99,61,'#ef6330');
    c.fillStyle='#f46832';
    c.fillRect(-24,-70,48,69);
    disk(c,0,0,24,'#f46832');
    c.strokeStyle=stripe;
    c.lineWidth=2;
    c.strokeRect(-83,-69,166,138);
    c.strokeRect(-24,-69,48,69);
    ring(c,0,0,24,stripe,2);
    ring(c,0,-48,69,stripe,2,0,Math.PI);
    ring(c,0,-48,13,stripe,2,0,Math.PI);
    for(let i=-1; i<=1; i+=2) {
      line(c,i*69,-48,i*69,-68,stripe,2);
      for(let j=0; j<5; j++) line(c,i*24,j*10-54,i*29,j*10-54,stripe,1.6);
    }
    ring(c,0,68,22,stripe,2,Math.PI,TAU);
    c.translate(-90,-76);
    texture(c,180,152,'#13361d50',.11,1.3);
    c.restore();
  }
  function basketball(c,x,y,r) {
    c.save();
    c.translate(x,y); c.rotate(.45);
    const paint=gradient(c.createRadialGradient(-r*.42,-r*.45,0,0,0,r),[
      [0,'#ffbf53'],[.62,'#fc672a'],[1,'#c03715']
    ]);
    disk(c,0,0,r,paint);
    c.clip();
    const edge='#4b241a';
    ring(c,0,0,r-.5,edge,1.8);
    line(c,-r,0,r,0,edge,1.3);
    line(c,0,-r,0,r,edge,1.3);
    for(const s of [-1,1]) curve(c,s*r*.62,-r,s*r*.18,0,s*r*.62,r,edge,1.4);
    c.restore();
  }
  window.art.court = {
    scene(c,w,h,t=0) {
      stage(c,w,h);
      // Render a low-resolution, isometric slab, with a separate upright hoop.
      const slab = document.createElement('canvas');
      slab.width=264; slab.height=146;
      const iso=slab.getContext('2d');
      iso.translate(132,73);
      iso.transform(.78,.434,-.78,.434,0,0);
      courtFloor(iso);
      c.imageSmoothingEnabled=false;
      polygon(c,[[-129,14],[11,92],[129,26],[129,21],[-129,8]],'#173d39');
      polygon(c,[[-129,14],[11,92],[11,86],[-129,8]],'#256653');
      c.drawImage(slab,-132,-58,264,146);
      polygon(c,[[48,12],[84,22],[81,24],[48,17]],'#092e2944');
      line(c,50,14,50,-54,'#122b30',6);
      line(c,49,14,49,-54,'#577e77',2);
      line(c,50,-31,32,-52,'#203030',3);
      c.save();
      c.translate(38,-58); c.transform(1,.35,0,1,0,0);
      box(c,-25,-21,54,37,1,'#122b30');
      box(c,-22,-19,49,32,1,'#fffce8');
      c.strokeStyle='#e25721'; c.lineWidth=2;
      c.strokeRect(-8,-6,18,14);
      c.restore();
      line(c,37,-49,27,-45,'#de3a1b',4);
      for(let i=0; i<6; i++) {
        const x=13+i*4;
        line(c,x,-45,Math.min(x+7,29),-29,stripe,1.25);
        line(c,x,-45,Math.max(x-7,17),-29,stripe,1.25);
      }
      oval(c,23,-45,12,4,'#7b442328');
      c.strokeStyle='#e34520'; c.lineWidth=3; c.stroke();
      c.save();
      c.setLineDash([3,5]);
      curve(c,-93,13,-46,-118,19,-51,'#274d40',1.6);
      c.restore();
      oval(c,-67,15,14,5,'#37170666');
      const step=(t%5)/5;
      const arc=Math.min(1,step/.45);
      const x=-93+94*arc+18*arc*arc;
      const y=13-262*arc+198*arc*arc;
      if(!t)basketball(c,-38,-54,16);
      else if(step<.45)basketball(c,x,y,13);
      else if(step<.62)basketball(c,19,-51+68*(step-.45)/.17,12);
      else {
        const back=(step-.62)/.38;
        basketball(c,19-112*back,17-4*back-Math.abs(Math.sin(back*3*Math.PI))*32*(1-back),12);
      }
    },
    bar(c,w,h,p) {
      const width=base(c,w,h,p,'#1c6555');
      texture(c,width,h,'#fff9df30',.11,1.2);
      if(width<245) return;
      c.translate(motifEnd(width,w)-h*.45,h/2);
      disk(c,-h*.5,h*.76,h*1.25,'#1d7760');
      disk(c,-h*.45,-h*.8,h*.92,'#cf481f');
      ring(c,-h*.45,0,h,'#ffeec9dc',1.6);
      ring(c,-h*.45,0,h*.3,'#ffeec9dc',1.6);
      c.strokeStyle='#ffeed0eb'; c.lineWidth=1.5;
      c.strokeRect(-h*.45,-h*.3,h*.6,h*.6);
      c.fillStyle=stripe;
      for(let k=0; k<7; k++) c.fillRect(-k*8-4,h*.39,4,3);
    },
    ground(c,w,h) {
      texture(c,w,h,'#75361213',.023,1.1);
      ring(c,w+40,-34,h*.45,'#dc4c1518',8);
      ring(c,w+40,-34,h*.49,'#193d3514',2);
      ring(c,-50,h+49,h*.39,'#193d350f',4);
    }
  };
  function filmFrame(c,x,y,w,h,number) {
    c.save();
    c.beginPath(); c.rect(x,y,w,h); c.clip();
    c.translate(x,y);
    c.scale(w/70,h/56);
    const color = number%2 ? '#ed6c27' : '#f8bb56';
    c.fillStyle='#21181b';
    c.fillRect(0,0,70,56);
    disk(c,40,25,22,color);
    ring(c,40,25,29,color,1);
    if(number%2) {
      for(let i=0; i<8; i++) line(c,0,25+i*4,70,25+i*4,'#291712',1+i*.42);
      for(let i=0; i<6; i++) box(c,6+i*5,42-i*6,5,46,0,'#2c1b17');
    } else {
      disk(c,27,22,17,'#21181b');
      for(let i=0; i<11; i++) ring(c,40,25,15+i*.75,'#422c2358',.5);
    }
    texture(c,70,56,'#ffde9344',.21);
    c.restore();
  }
  function sprockets(c,width,height,color) {
    const step=height/6.8;
    for(let i=step*.4; i<width; i+=step) {
      for(const y of [.043,.89]) box(c,i,height*y,step*.61,height*.072,1.2,color);
    }
  }
  window.art.film = {
    scene(c,w,h) {
      stage(c,w,h);
      c.rotate(-.20);
      c.save();
      c.translate(-76,-45);
      box(c,0,0,199,91,2,gradient(c.createLinearGradient(0,0,200,0),[
        [0,'#713f25'],[.45,'#b36629'],[.65,'#663719'],[.87,'#ca7535'],[1,'#7a4626']
      ]));
      sprockets(c,199,91,'#211e1b');
      filmFrame(c,44,14,72,63,1);
      filmFrame(c,121,14,72,63,2);
      texture(c,199,91,'#ffb56840',.07);
      c.restore();
      c.translate(-76,-4);
      c.rotate(.32);
      const body=gradient(c.createLinearGradient(-41,0,41,0),[
        [0,'#351d0b'],[.22,'#ea9116'],[.37,'#ffcd51'],[.66,'#fca81c'],[1,'#b04e12']
      ]);
      const black=gradient(c.createLinearGradient(-43,0,43,0),[
        [0,'#181414'],[.23,'#524c49'],[.36,'#797879'],[.52,'#262123'],[1,'#0b0b0c']
      ]);
      box(c,-42,-57,84,121,6,black);
      oval(c,0,61,42,8,'#18161a');
      box(c,-39,-52,78,108,3,body);
      oval(c,0,54,39,7,body);
      box(c,-39,-27,78,18,0,'#a43813');
      oval(c,0,-55,42,9,'#8d8274');
      oval(c,0,-55,40,8,'#18181b');
      box(c,-16,-70,32,15,2,black);
      oval(c,0,-69,16,4,'#6f6a64');
      oval(c,0,-69,11,3,'#151417');
      c.fillStyle='#2d201c';
      c.font='900 31px Arial';
      c.textAlign='center';
      c.fillText('35',0,23);
      for(let i=0; i<22; i++) {
        c.fillRect(-25+i*2.3,33,i%3?1:2,13);
      }
      line(c,-37,53,36,53,'#fff5bc66');
      box(c,35,-43,8,98,2,black);
    },
    bar(c,w,h,p) {
      const width=base(c,w,h,p,gradient(c.createLinearGradient(0,0,w,0),[
        [0,'#df8f37'],[.36,'#ffc358'],[.54,'#f68631'],[.85,'#ffe287'],[1,'#f2b558']
      ]));
      for(let i=0; i<width; i+=h*1.28) {
        line(c,i,h*.15,i,h*.85,'#411f1466',2);
        if(i>190) {
          box(c,i+3,h*.15,h*1.28-6,h*.7,2,'#42181326');
          ring(c,i+h*.64,h*.5,h*.25,'#79382660',1);
        }
      }
      sprockets(c,width,h,'#251b16');
      texture(c,width,h,'#64290944',.13);
    },
    ground(c,w,h) {
      texture(c,w,h,'#ffe9ca14',.045);
      const glow=c.createRadialGradient(w,0,0,w,0,w*.44);
      glow.addColorStop(0,'#b6461238');glow.addColorStop(1,'#e6620800');
      c.fillStyle=glow; c.fillRect(0,0,w,h);
    }
  };
  const clayPigments = {
    pumpkin:['#ffb576','#eb6730','#bf3916','#82240d'],
    blue:['#abcbee','#5577ce','#394eb0','#2f296a'],
    lemon:['#fff7a1','#ffcb2f','#ec9c11','#ad5415']
  };
  function clayBall(c,x,y,r,colors) {
    const paint=gradient(c.createRadialGradient(x-r*.3,y-r*.52,0,x,y,r),[
      [0,colors[0]],[.57,colors[1]],[.9,colors[2]],[1,colors[3]]
    ]);
    disk(c,x,y,r,paint);
  }
  function whorls(c,x,y,r) {
    c.save();
    c.translate(x,y);
    c.rotate(-.74);
    c.scale(1.35,.76);
    for(let i=5; i<r; i+=2.8) {
      ring(c,0,0,i,'#4f1a1921',.9,.4,4.75);
      ring(c,0,0,i+.9,'#ffefbc45',.75,.4,4.75);
    }
    c.restore();
  }
  function clayTorus(c,x,y,r,thick,colors,tilt) {
    c.save();
    c.translate(x,y);c.rotate(tilt);
    // Pressed, subtly uneven tube, darker on the inside of the bend.
    const paint=gradient(c.createRadialGradient(0,0,r-thick,0,0,r+thick),[
      [0,colors[3]],[.22,colors[2]],[.55,colors[1]],[.77,colors[1]],[1,colors[2]]
    ]);
    c.beginPath();
    for(let i=0;i<2;i++) {
      const radius=i?r-thick:r+thick;
      for(let j=0; j<=120; j++) {
        const a=TAU*j/120;
        const dist=radius+1.65*Math.cos(a*3)+.86*Math.sin(7*a);
        const xx=dist*Math.cos(a)*1.13, yy=dist*Math.sin(a)*.9;
        if(j===0) c.moveTo(xx,yy);
        else c.lineTo(xx,yy);
      }
      c.closePath();
    }
    c.fillStyle=paint;
    c.fill('evenodd'); c.clip('evenodd');
    const light=gradient(c.createLinearGradient(-30,-r-thick,30,r+thick),[
      [0,'#ffedbc6b'],[.43,'#ffdea400'],[1,'#3909007d']
    ]);
    c.fillStyle=light;
    c.fillRect(-100,-90,200,180);
    whorls(c,r,3,22);
    whorls(c,-r*.6,-r*.7,20);
    c.restore();
  }
  window.art.clay = {
    scene(c,w,h) {
      stage(c,w,h);
      oval(c,-7,69,100,8,'#9b420c16');
      oval(c,-4,68,77,5,'#8a3c1938');
      clayTorus(c,-32,-3,45,23,clayPigments.pumpkin,-.85);
      clayTorus(c,45,22,35,17,clayPigments.blue,.37);
      clayBall(c,-84,39,30,clayPigments.lemon);
      whorls(c,-86,36,15);
      clayBall(c,96,55,15,clayPigments.pumpkin);
      clayBall(c,55,-45,13,clayPigments.lemon);
      clayBall(c,82,-59,6,clayPigments.pumpkin);
      clayBall(c,-88,-59,9,clayPigments.blue);
      c.beginPath();
      c.ellipse(0,0,119,80,0,0,TAU);
      c.clip();
      c.translate(-120,-80);
      texture(c,240,160,'#6524001f',.085,.95);
      texture(c,240,160,'#fffab541',.075,1.1);
    },
    bar(c,w,h,p) {
      const width=w*p;
      if(width<=0) return;
      const paint=gradient(c.createLinearGradient(0,0,0,h),[
        [0,'#db7953'],[.2,'#bd4b2a'],[.78,'#ae3d22'],[.95,'#882f18'],[1,'#aa4126']
      ]);
      box(c,0,0,width,h,Math.min(width/2,h*.42),paint);
      c.clip();
      for(let i=-10; i<width+40;i+=133) whorls(c,i,i%65,42);
      texture(c,width,h,'#4616062b',.158,1.1);
      texture(c,width,h,'#ffd98b39',.15);
      if(width>260) {
        const front=motifEnd(width,w);
        clayBall(c,front-29,h*.52,14,clayPigments.lemon);
        clayBall(c,front-54,h*.37,8,clayPigments.blue);
      }
    },
    ground(c,w,h) {
      texture(c,w,h,'#693a190f',.037,1.1);
      c.globalAlpha=.13;
      whorls(c,w-42,28,88);
      whorls(c,24,h-42,76);
    }
  };
})();
