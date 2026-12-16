// Build the mark from the header's three bars, with transparent space around it.
// Each icon size is rasterized independently, including the Windows AND mask.
const fs = require("node:fs");
const path = require("node:path");
const {crc32,deflateSync} = require("node:zlib");
const sizes = [16,20,24,28,32,36,40,48,56,64,72,80,96,128,256];
const bars = [[-10,15],[0,24],[10,30]];
const skew = Math.tan(22*Math.PI/180);

function coverage(x,y,n) {
  let sum=0;
  for(let row=0;row<12;row++){
    const v=((y+(row+.5)/12)/n-.5)*37;
    const left=(x/n-.5)*37+1.51+skew*v;
    for(const [center,height] of bars){
      if(Math.abs(v)>height/2)continue;
      sum+=Math.max(0,Math.min(left+37/n,center+3.5)-Math.max(left,center-3.5));
    }
  }
  return Math.round(Math.min(1,sum*n/(37*12))*255);
}

function chunk(type,content) {
  const block=Buffer.alloc(content.length+12);
  block.writeUInt32BE(content.length);
  block.write(type,4);
  content.copy(block,8);
  block.writeUInt32BE(crc32(block.subarray(4,-4)),block.length-4);
  return block;
}

function png(n,pixels) {
  const header=Buffer.alloc(13);
  header.writeUInt32BE(n,0);
  header.writeUInt32BE(n,4);
  header[8]=8;
  header[9]=6;
  return Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),chunk("IHDR",header),
    chunk("IDAT",deflateSync(pixels)),chunk("IEND",Buffer.alloc(0))]);
}

let offset=6+sizes.length*16;
const table=Buffer.alloc(offset);
table.writeUInt16LE(1,2);
table.writeUInt16LE(sizes.length,4);
const images=sizes.map((size,index)=>{
  const stride=Math.ceil(size/32)*4;
  const mask=40+size*size*4;
  const dib=Buffer.alloc(mask+stride*size);
  const scan=Buffer.alloc(size*(1+size*4));
  dib.writeUInt32LE(40,0);
  dib.writeUInt32LE(size,4);
  dib.writeUInt32LE(2*size,8);
  dib.writeUInt16LE(1,12);
  dib.writeUInt16LE(32,14);
  dib.writeUInt32LE(size*size*4,20);
  for(let y=0;y<size;y++){
    const bottom=size-y-1;
    for(let x=0;x<size;x++){
      const alpha=coverage(x,y,size);
      const p=40+(bottom*size+x)*4;
      const q=y*(size*4+1)+1+x*4;
      if(!alpha){
        dib[mask+bottom*stride+(x>>3)]|=128>>(x&7);
        continue;
      }
      dib[p]=scan[q+2]=253;
      dib[p+1]=scan[q+1]=75;
      dib[p+2]=scan[q]=36;
      dib[p+3]=scan[q+3]=alpha;
    }
  }
  if([16,32,48,128].includes(size)){
    fs.writeFileSync(path.join(__dirname,"extension","icon"+size+".png"),png(size,scan));
  }
  const start=6+index*16;
  table[start]=table[start+1]=size===256?0:size;
  table.writeUInt16LE(1,start+4);
  table.writeUInt16LE(32,start+6);
  table.writeUInt32LE(dib.length,start+8);
  table.writeUInt32LE(offset,start+12);
  offset+=dib.length;
  return dib;
});
fs.writeFileSync(path.join(__dirname,"icon.ico"),Buffer.concat([table,...images]));
