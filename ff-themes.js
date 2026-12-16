'use strict';
window.art = {};
const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => Array.from(parent.querySelectorAll(selector));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const themes = {
  obsidian: ['黑曜石','#050507','#0e0f14','#f4f4f8','#2dd4bf','#10b981','#a78bfa','#f6fffa'],
  sand: ['沙金','#ede0c4','#f9f0db','#43311e','#93601e','#bd8939','#efd091','#3c260e'],
  sakura: ['樱花','#f6e7e6','#fffaf6','#482237','#bc365d','#df728c','#f7b9c7','#511a2a'],
  cd: ['口袋唱片机','#dae0e5','#f0f1f3','#182036','#4253b8','#586cd8','#9c77bb','#182036'],
  court: ['街头球场','#dbdfbc','#fff2d7','#173d39','#bd3917','#eb6c31','#207565','#fff9e3'],
  film: ['暗房','#100f0d','#211e1b','#fff6da','#ffab36','#ed751e','#ffcb76','#331f0f'],
  print: ['套色印刷','#edeadf','#fcf9ed','#222222','#0064a7','#017bba','#ee472d','#102438'],
  fish: ['键帽鱼缸','#040f18','#0b1c29','#effcfb','#70dfeb','#21c5e3','#b9a9ec','#ffffff'],
  post: ['旅行邮局','#e6dcc7','#fff8e8','#223b62','#b43a2a','#b43a2a','#41648e','#223b62'],
  book: ['立体书','#e4eaf2','#fffbf1','#202e69','#314eb7','#354cba','#ef8a54','#202e69'],
  space: ['天文馆','#050610','#0c1020','#f6f4ee','#f9c961','#ecb647','#98bbfb','#392916'],
  clay: ['黏土工坊','#f3d7bc','#fff5e4','#452d29','#bd4325','#db6940','#f6b536','#ffffff'],
  sun: ['日光钟','#dae5f9','#f5f8fd','#173d90','#bd5010','#ef7520','#3166dd','#12357b']
};
const themeNames = Object.keys(themes);
const darkThemes = new Set(['obsidian','fish','film','space']);
// Reserve the last few characters for the balance, never shorten the fill.
function motifEnd(end, width) {
  return Math.min(end, Math.max(0,width-126));
}
let theme = themeNames.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'obsidian';

function applyPalette() {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = darkThemes.has(theme) ? 'dark' : 'light';
  const fields = ['page','surface','ink','accent','pigment','second','barInk'];
  fields.forEach((name,i) => root.style.setProperty('--'+name,themes[theme][i+1]));
  root.style.setProperty('--onAccent',darkThemes.has(theme) ? '#10181b' : '#fff');
  for(const item of $$('[data-theme-id]')) item.setAttribute('aria-pressed',item.dataset.themeId === theme);
}

function fitCanvas(canvas, maxScale = 2) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if(!w || !h) return null;
  const scale = Math.min(maxScale,window.devicePixelRatio || 1);
  canvas.width = Math.ceil(w*scale);
  canvas.height = Math.ceil(h*scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale,scale);
  return {ctx,w,h};
}

function paint(canvas,draw,maxScale) {
  const dims=fitCanvas(canvas,maxScale);
  if(!dims || !draw) return;
  const {ctx,w,h}=dims;
  ctx.save();
  draw(ctx,w,h);
  ctx.restore();
}


function drawThumbnails() {
  $('#choices').innerHTML=themeNames.map(key=>
    '<button data-theme-id="'+key+'" style="--chip:'+themes[key][2]+'"><canvas></canvas><span>'+themes[key][0]+'</span></button>'
  ).join('');
  for(const button of $$('#choices button')){
    const key=button.dataset.themeId;
    const canvas=$('canvas',button);
    // Keep the same framing as the full size illustrations.
    canvas.width=320;
    canvas.height=166;
    const ctx=canvas.getContext('2d');
    art[key].scene(ctx,canvas.width,canvas.height);
  }
}
