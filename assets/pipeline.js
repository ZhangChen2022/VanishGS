// Two synthetic orthographic scenes share the dual-path score and pruning ratio.
// The ten-primitive example makes the individual scores legible beside the chapel.
(() => {
  'use strict';
  const root = document.getElementById('pipeline');
  const get = s => root.querySelector(s);
  const all = s => [...root.querySelectorAll(s)];
  const canvas = get('canvas');
  let ctx = canvas.getContext('2d');
  if (!ctx) return;
  const {sin,cos,exp,PI,sqrt,abs,min,max} = Math;
  const tau=2*PI, A='#58e0ff', S='#ba91ff', W='#f0f7ff', dim='#a6badb', mint='#71f3ce', red='#ff90a9';
  const clamp = t => max(0,min(1,t));
  const ease = t => clamp(t)**2*(3-2*clamp(t));
  const ramp = (t,a,b) => ease((t-a)/(b-a));
  const mix = (a,b,t) => a+(b-a)*t;
  const lerp = (a,b,t) => a.map((x,i)=>mix(x,b[i],t));
  function random(seed) {
    return () => (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  }
  const data = [
    // centre xyz, principal scales, opacity, RGB
    [-.74,.22,-.2, .26,.38,.18, .81,'#388bff'],
    [-.35,.65,.13, .32,.22,.16, .62,'#7e67ff'],
    [ .13,.58,-.1, .24,.4,.21, .74,'#33bdfa'],
    [ .58,.33,-.1, .26,.35,.25, .57,'#ff84b4'],
    [ .78,-.18,.3, .22,.33,.26, .84,'#30e1d0'],
    [ .39,-.57,0, .35,.23,.24, .63,'#8d6aff'],
    [-.06,-.48,.4, .33,.29,.22, .77,'#47bafa'],
    [-.58,-.37,.05, .34,.19,.16, .52,'#c98aff'],
    [-.25,.06,.22, .27,.22,.28, .39,'#56f1d7'],
    [ .25,.05,.31, .25,.22,.34, .29,'#92afff']
  ].map((row,id)=>({
    id, p:row.slice(0,3), s:row.slice(3,6), a:row[6], color:row[7],
    rgb:row[7].slice(1).match(/../g).map(v=>parseInt(v,16)/255), h:[0,0,0,0]
  }));
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  function view(yaw,pitch) {
    const c=cos(yaw),s=sin(yaw),u=cos(pitch),v=sin(pitch);
    return [[c,0,s],[s*v,u,-c*v],[-s*u,v,c*u]];
  }
  function project(g,[x,y,z]){
    const cov=(a,b)=>g.s.reduce((r,s,k)=>r+s*s*a[k]*b[k],0);
    const xx=cov(x,x),yy=cov(y,y),xy=cov(x,y),det=xx*yy-xy*xy;
    const d=sqrt((xx-yy)**2+4*xy*xy);
    return {g,x:dot(x,g.p),y:dot(y,g.p),z:dot(z,g.p),xx,yy,xy,det,
      major:sqrt((xx+yy+d)/2),minor:sqrt((xx+yy-d)/2),angle:-Math.atan2(2*xy,xx-yy)/2};
  }
  // Both examples use a signed RGB projection per view. Rasterize splats twice
  // in depth order, visiting only the footprint of each chapel primitive.
  // The first pass finds the composited color; the second removes the front
  // layers from that color to recover each sample's rendering gradient.
  function score(scene=data,side=40,angles=[[-.55,.16],[.2,-.27],[.86,.43]],origin=[0,0,0]){
    const r=random(215), step=3.2/side, pixels=side*side;
    const signs=new Int8Array(3*pixels), T=new Float64Array(pixels), remaining=new Float64Array(pixels);
    for(const args of angles){
      const rot=view(...args), ox=dot(rot[0],origin), oy=dot(rot[1],origin);
      const list=scene.map(g=>project(g,rot)).sort((a,b)=>b.z-a.z);
      for(let i=0;i<signs.length;i++)signs[i]=r()<.5?-1:1;
      remaining.fill(0);
      for(let pass=0;pass<2;pass++){
        T.fill(1);
        for(const p of list){
          const {g,xx,yy,xy,det}=p, col=g.rgb;
          const x=(p.x-ox)/step+side/2-.5, y=(p.y-oy)/step+side/2-.5;
          const extent=scene===data?side:3*p.major/step;
          const x0=max(0,Math.ceil(x-extent)), x1=min(side-1,Math.floor(x+extent));
          const y0=max(0,Math.ceil(y-extent)), y1=min(side-1,Math.floor(y+extent));
          let ga=0,gx=0,gy=0,gz=0;
          for(let j=y0;j<=y1;j++){
            const dy=(j-y)*step;
            for(let i=x0;i<=x1;i++){
              const index=j*side+i, k=3*index, dx=(i-x)*step;
              const u=(yy*dx-xy*dy)/det,v=(xx*dy-xy*dx)/det;
              const a=g.a*exp(-.5*(u*dx+v*dy));
              const signed=col[0]*signs[k]+col[1]*signs[k+1]+col[2]*signs[k+2];
              const weight=T[index]*a;
              T[index]*=1-a;
              if(pass===0)remaining[index]+=weight*signed;
              else {
                remaining[index]-=weight*signed;
                // remaining = T_before (1 - a) C_behind.
                const adj=weight*signed-a*remaining[index]/(1-a);
                ga+=adj*(1-g.a);
                gx+=adj*(g.s[0]*(rot[0][0]*u+rot[1][0]*v))**2;
                gy+=adj*(g.s[1]*(rot[0][1]*u+rot[1][1]*v))**2;
                gz+=adj*(g.s[2]*(rot[0][2]*u+rot[1][2]*v))**2;
              }
            }
          }
          if(pass===1){
            const n=3*pixels*angles.length;
            g.h[0]+=ga*ga/n;g.h[1]+=gx*gx/n;g.h[2]+=gy*gy/n;g.h[3]+=gz*gz/n;
          }
        }
      }
    }
    for(const g of scene){
      g.opacityCost=g.h[0]/(1-g.a)**2;
      g.scaleCost=g.h[1]+g.h[2]+g.h[3];
      g.total=g.opacityCost+g.scaleCost;
    }
    const ranked=scene.slice().sort((a,b)=>b.total-a.total);
    ranked.forEach((g,rank)=>{g.rank=rank});
    return ranked;
  }
  const ranked=score(), peak=ranked[0].total, focus=ranked[6];
  let keep=1, seconds=0, previousStep=-1;
  const phases=[0,6,13,18.5,24];
  const stepAt=t=>t<6?0:t<13?1:t<18.5?2:3;
  const randomPoint=random(36);
  const sprites=new Map();
  function sprite(color){
    if(!sprites.has(color)){
      const tile=document.createElement('canvas');tile.width=tile.height=80;
      const c=tile.getContext('2d'), grad=c.createRadialGradient(40,40,0,40,40,40);
      for(const [p,a] of [[0,'ff'],[.15,'d8'],[.41,'5a'],[.75,'12'],[1,'00']]) grad.addColorStop(p,color+a);
      c.fillStyle=grad;c.fillRect(0,0,80,80);sprites.set(color,tile);
    }
    return sprites.get(color);
  }
  function glow(x,y,r,color,alpha=1){
    if(alpha<=0 || r<.01)return;
    ctx.globalAlpha=clamp(alpha);ctx.drawImage(sprite(color),x-r,y-r,2*r,2*r);
    ctx.globalAlpha=1;
  }
  function line(pts,color,alpha=1,width=1,dash=[]){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.globalAlpha=clamp(alpha);
    ctx.beginPath();for(const p of pts)ctx.lineTo(...p);ctx.stroke();
    ctx.setLineDash([]);ctx.globalAlpha=1;
  }
  function text(msg,x,y,size=17,color=dim,align='center',alpha=1,weight=500){
    ctx.globalAlpha=clamp(alpha);ctx.fillStyle=color;
    ctx.font=weight+' '+size+'px "Segoe UI",sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';
    ctx.fillText(msg,x,y);ctx.globalAlpha=1;
  }
  function ellipse(x,y,rx,ry,angle,color,alpha=.5,dash=[],width=1.3){
    ctx.globalAlpha=clamp(alpha);ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,tau);
    ctx.lineWidth=width;ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.stroke();ctx.globalAlpha=1;ctx.setLineDash([]);
  }
  function pulse(x,y,color,strength=1){
    glow(x,y,22,color,strength*.65);glow(x,y,7,color,strength);glow(x,y,4,W,strength);
  }
  function arrow(a,b,color,alpha=1){
    line([a,b],color,alpha,1.8);
    const t=Math.atan2(b[1]-a[1],b[0]-a[0]);
    const wing=k=>[b[0]-10*cos(t+k),b[1]-10*sin(t+k)];
    line([wing(.49),b,wing(-.49)],color,alpha,1.8);
  }
  function ribbon(start,end,color,progress,amount=1){
    const curve=t=>[mix(start[0],end[0],t),mix(start[1],end[1],ease(t))];
    const path=Array.from({length:51},(_,k)=>curve(k/50));
    line(path,color,.32*amount,1.4);
    for(let j=0;j<3;j++){
      const u=(progress+j/3)%1;
      for(let k=0;k<16;k++){
        const t=u-k*.008;if(t<0)break;
        glow(...curve(t),k?5:11,color,(1-k/16)*amount*.6*sin(PI*t));
      }
      glow(...curve(u),3,W,sin(PI*u)*amount);
    }
    arrow(curve(.92),end,color,.76*amount);
  }
  const dust=Array.from({length:750},()=>[randomPoint()*800,randomPoint()*480,randomPoint(),randomPoint()]);
  function background(){
    ctx.globalCompositeOperation='source-over';
    ctx.clearRect(0,0,800,480);
    ctx.globalCompositeOperation='lighter';
    for(const [x,y,k,w] of dust) glow(x,y+sin(k*50+seconds*.45)*4,1+3*w**5,k<.48?A:S,.22*k);
    glow(242,218,335,'#114799',.13);glow(581,251,285,'#632da9',.13);
    ctx.globalCompositeOperation='source-over';
  }
  // Project a sampled 3D ellipsoid onto its covariance ellipse. Keep the same
  // surface samples in both hypotheses so changing alpha never changes shape.
  const shell=Array.from({length:2800},()=>{
    const a=randomPoint()*tau,h=2*randomPoint()-1,r=sqrt(1-h*h);
    return [r*cos(a),h,r*sin(a),randomPoint()];
  });
  function splat(x,y,rx,ry,angle,color,alpha=1,phase=0,density=1){
    if(alpha<.002 || rx<.8 || ry<.8)return;
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    ctx.globalCompositeOperation='lighter';
    ctx.save();ctx.scale(1,ry/rx);
    glow(0,0,rx*1.72,color,.34*alpha);glow(-rx*.18,-rx*.26,rx*.98,color,.38*alpha);
    glow(-rx*.26,-rx*.35,rx*.62,W,.17*alpha);
    ctx.restore();
    const u=cos(phase),v=sin(phase),n=Math.floor(density*shell.length);
    for(let i=0;i<n;i++){
      const [a,b,c,k]=shell[i], px=a*u+c*v, pz=c*u-a*v;
      const rad=(.8+1.8*k)*min(1.45,(rx+ry)/100);
      glow(px*rx,b*ry,rad,k>.91?W:color,alpha*(pz<0?.25:.75)*(.3+.7*k));
    }
    ellipse(0,0,rx,ry,0,color,alpha*.68,[],1.1);
    ellipse(0,0,rx*.37,ry,0,color,alpha*.36);
    ellipse(0,0,rx,ry*.33,0,color,alpha*.45);
    ctx.restore();
  }
  const sub=n=>String(n).split('').map(c=>'₀₁₂₃₄₅₆₇₈₉'[c]).join('');
  const name=g=>'G'+sub(g.id+1);
  function patch(cx,cy,scale,turn,cut=0,selected=false){
    const v=view(turn,.25), list=data.map(g=>project(g,v)).sort((a,b)=>a.z-b.z);
    function draw(p){
      const g=p.g,removed=g.rank>=keep;
      const x=cx+p.x*scale,y=cy-p.y*scale;
      const rx=scale*p.major*1.12,ry=scale*p.minor*1.12;
      const a=removed?1-cut:1;
      splat(x,y,rx,ry,p.angle,g.color,a*(.62+.33*g.a),selected?seconds*.44:0,.34);
      if(removed && cut>.01){
        ellipse(x,y,rx,ry,p.angle,red,.4*cut,[4,5]);
        for(const k of [-1,1])line([[x-5,y-5*k],[x+5,y+5*k]],red,.86*cut,1.9);
      }
      if(selected && g===focus){
        ellipse(x,y,rx+8,ry+8,p.angle,W,.94,[5,4],1.7);
        return [x,y];
      }
    }
    let anchor;
    for(const p of list)if(!selected || p.g!==focus)draw(p);else anchor=p;
    if(anchor)return draw(anchor);
  }
  // Sample the walls, gables, steeple, roof tiles, windows, tree and ground
  // in three dimensions. Cache this view, keeping the moving ray independent.
  function chapel(){
    const r=random(499), rot=view(-.64,.32);
    const blue='#499dff',ice='#6addff',violet='#9762ff', sky='#9ebdff';
    const samples=[];
    const colors=new Map();
    const put=(p,color,b=1)=>{
      const k=r(), z=dot(rot[2],p);
      const radius=1.52*(.9+2.5*k**3)*(1+.12*z);
      // The glowing illustration draws each splat out to about three sigmas.
      const sigma=radius/(3*157);
      if(!colors.has(color))colors.set(color,color.slice(1).match(/../g).map(v=>parseInt(v,16)/255));
      samples.push({id:samples.length,p,color,radius,a:min(.99,b*(.36+.85*k)),s:[sigma,sigma,sigma],
        rgb:colors.get(color),h:[0,0,0,0],x:300+157*dot(rot[0],p),y:372-157*dot(rot[1],p),z});
    };
    function edge(a,b,c=ice,strength=1){
      const count=110*Math.hypot(...a.map((x,i)=>x-b[i]));
      for(let i=0;i<count;i++)put(lerp(a,b,i/count),c,strength);
    }
    function face(a,b,c,d,color,n,shade){
      for(let j=0;j<n;j++){
        const u=r();put(lerp(lerp(a,b,u),lerp(c,d,u),r()),color,shade);
      }
    }
    function wall(w,height,base,front,back,shade){
      const top=base+height;
      for(const s of [-1,1]){
        const left=[s*w,base,front],right=[s*w,base,back];
        const upper=[s*w,top,front],far=[s*w,top,back];
        edge(left,upper);edge(upper,far);edge(left,right);
        if(s===1)face(left,right,upper,far,blue,3000*height,.38*shade);
        for(const y of [base,top])edge([-w,y,front],[w,y,front],sky);
      }
      face([-w,base,front],[w,base,front],[-w,top,front],[w,top,front],ice,3800*height,.52*shade);
    }
    function arch(x,bottom,z,w,h,side=false){
      const pos=(u,v)=>[x+(side?0:u),bottom+v,z+(side?u:0)];
      for(const s of [-1,1])edge(pos(s*w,0),pos(s*w,h),W);
      for(let j=0;j<70;j++)put(pos(w*cos(PI*j/70),h+w*sin(PI*j/70)),W,.93);
      for(let j=0;j<200;j++)put(pos(w*(r()-.5)*1.9,h*r()),violet,.41);
    }
    wall(.48,.76,0,.69,-.76,1);
    for(const s of [-1,1]){
      const a=[s*.56,.75,.77], b=[s*.56,.75,-.84],c=[0,1.12,.77],d=[0,1.12,-.84];
      face(a,b,c,d,s>0?violet:blue,2600,.64);
      for(let j=0;j<=12;j++)edge(lerp(a,c,j/12),lerp(b,d,j/12),s>0?S:blue,.54);
      edge(a,c,W);edge(a,b,ice);edge(c,d,W);
      face([s*.48,.75,.69],[0,.75,.69],[0,1.1,.69],[0,1.1,.69],ice,430,.48);
    }
    arch(0,0,.701,.128,.33);
    for(const x of [-.31,.31])arch(x,.25,.706,.064,.194);
    for(const z of [-.535,-.16,.21,.5])arch(.49,.22,z,.077,.226,true);
    wall(.184,.57,1.025,.37,-.004,1.05);
    arch(0,1.154,.38,.09,.212);arch(.19,1.154,.18,.09,.212,true);
    for(const y of [1.1,1.52,1.566]){
      edge([-.21,y,.39],[.21,y,.39],W);
      edge([.21,y,.39],[.21,y,-.03],S);
    }
    const apex=[0,2.055,.18], rim=[[-.23,1.59,.41],[.23,1.59,.41],[.23,1.59,-.05],[-.23,1.59,-.05]];
    rim.forEach((p,i)=>{
      const q=rim[(i+1)%4];
      face(p,q,apex,apex,i?S:blue,630,.63);edge(p,apex,W);edge(p,q,A);
    });
    const trunk=[.96,0,-.11];
    for(let j=0;j<18;j++){
      const t=j*2.4, branch=[.96+.26*cos(t),.68+.25*r(),-.11+.26*sin(t)];
      edge(trunk,[.96,.51,-.11],blue,.21);
      edge([.96,.47,-.11],branch,mint,.67);
      for(let k=0;k<250;k++){
        const a=r()*tau,h=r()*2-1,w=.254*sqrt(1-h*h)*r()**.36;
        put([branch[0]+w*cos(a),branch[1]+h*.26,branch[2]+w*sin(a)],r()<.45?mint:blue,.67);
      }
    }
    for(let i=0;i<5000;i++){
      const a=r()*tau,d=1.46*sqrt(r());
      put([d*cos(a)+.12,r()**6*.096,d*sin(a)*.87],r()<.51?ice:violet,.26+.46*r());
    }
    // One fixed camera and one common ranking. Each budget draws a nested
    // subset with exactly the same positions, sizes, colors and brightness.
    // The static site ships just the five rank bands (three base-5 digits per
    // byte), indexed by sample ID. A missing cache falls back to live scoring.
    const bands=[1,3,5,7,10];
    const packed=window.chapelBands;
    if(packed && packed.count===samples.length){
      const bytes=atob(packed.base64);
      for(const g of samples){
        const n=bytes.charCodeAt(Math.floor(g.id/3));
        g.band=bands[Math.floor(n/5**(g.id%3))%5];
      }
    }
    samples.sort((a,b)=>a.z-b.z);
    const layers=new Map();
    function layer(tenths){
      if(layers.has(tenths))return layers.get(tenths);
      if(tenths!==10 && samples[0].band===undefined){
        score(samples,384,[[-.64,.32],[.38,.16],[-1.54,.18]],[0,.82,0]);
        for(const g of samples)g.band=bands.find(n=>g.rank<Math.round(samples.length*n/10));
      }
      const image=document.createElement('canvas');
      const resolution=2;
      image.width=600*resolution;image.height=500*resolution;
      const c=image.getContext('2d');
      c.scale(resolution,resolution);
      // Far to near with source-over is the same alpha blend as the forward
      // pass above. Only the identities of the retained primitives change.
      c.globalCompositeOperation='source-over';
      const count=Math.round(samples.length*tenths/10);
      for(const g of samples){
        if(tenths!==10 && g.band>tenths)continue;
        const r=g.radius;
        c.globalAlpha=g.a;
        c.drawImage(kernel(g.color),g.x-r,g.y-r,2*r,2*r);
      }
      const result={image,count};
      layers.set(tenths,result);
      return result;
    }
    const kernels=new Map();
    function kernel(color){
      if(!kernels.has(color)){
        const tile=document.createElement('canvas');tile.width=tile.height=64;
        const c=tile.getContext('2d'), grad=c.createRadialGradient(32,32,0,32,32,32);
        for(let j=0;j<=24;j++){
          const x=j/24, a=Math.round(255*exp(-4.5*x*x));
          grad.addColorStop(x,color+a.toString(16).padStart(2,'0'));
        }
        c.fillStyle=grad;c.fillRect(0,0,64,64);kernels.set(color,tile);
      }
      return kernels.get(color);
    }
    return layer;
  }
  let model;
  function chapelView(tenths){
    if(!model)model=chapel();
    return model(tenths);
  }
  function camera(origin,target,t){
    const [x,y]=origin,theta=Math.atan2(target[1]-y,target[0]-x);
    const f=.45+.55*ramp(t,0,1.9);
    ctx.save();ctx.translate(x,y);ctx.rotate(theta);
    // A lens and its image plane, shown from the side.
    const d=Math.hypot(target[0]-x,target[1]-y);
    const plane=138;
    const planePoint=(u,v)=>[plane+u*27,u*19+v*79];
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(p=>planePoint(...p));
    for(let j=0;j<4;j++)line([[0,0],corners[j]],A,.25);
    ctx.fillStyle='#287dd326';ctx.beginPath();corners.forEach(p=>ctx.lineTo(...p));ctx.fill();
    line(corners,A,.83,1.5);
    for(let j=-.8;j<1;j+=.2){
      line([planePoint(-1,j),planePoint(1,j)],A,.21);
      line([planePoint(j,-1),planePoint(j,1)],A,.21);
    }
    line([[-79,-37],[-24,-37],[-24,37],[-79,37],[-87,26],[-87,-27],[-79,-37]],A,.98,1.7);
    line([[-79,-37],[-79,37]],A,.72);line([[-73,-37],[-67,-48],[-45,-48],[-40,-37]],A,.88,2);
    ctx.fillStyle='#15447699';ctx.fillRect(-78,-36,54,72);
    for(let u=-27;u<=3;u+=6){
      const h=u<0?26:22;
      ellipse(u,0,9,h,0,A,.8);
    }
    ellipse(4,0,6,16,0,W,.92);
    const r=random(316);
    for(let j=0;j<435;j++)glow(-78+r()*50,72*r()-36,1+r()*2,A,r()*.58);
    for(let j=0;j<2;j++)line([[1,(j?1:-1)*25],[5,(j?1:-1)*23]],A,.93,2);
    glow(0,0,66,A,.49);
    line([[1,0],[d,0]],A,.51,1.4,[6,6]);
    line([[0,0],[d*f,0]],A,.82,2);
    for(let i=0;i<3;i++)pulse(((t*.61+i/3)%1)*d,0,A);
    line([[132,-8],[144,-8],[144,8],[132,8],[132,-8]],W,1,2);
    ctx.restore();
    const u=x+plane*cos(theta),v=y+plane*sin(theta);
    text('Camera',x-30,y+85,19,W);
    text('Pixel p',u,v-113,19,W);
    line([[u,v-93],[u,v-20]],A,.61,1,[3,4]);
  }
  function rendering(t){
    const original=chapelView(10);
    const zoom=ramp(t,2.6,3.5);
    const center=[524,142], mag=1+.08*zoom;
    ctx.save();ctx.globalAlpha=1-zoom;ctx.globalCompositeOperation='lighter';
    ctx.translate(524,142);ctx.scale(mag,mag);ctx.drawImage(original.image,-283,-143,600,500);ctx.restore();
    let dest=center;
    if(zoom>0){
      const [x,y]=lerp(center,[552,227],zoom);
      dest=patch(x,y,152*zoom,.32+.11*sin(t),0,true);
      text('10 example Gaussians',550,435,21,W,'center',zoom,600);
      text(name(focus),dest[0],dest[1]-68,21,W,'center',zoom);
    }
    camera([129,303],dest,t);
    if(zoom<1){
      ellipse(...center,66,85,-.25,A,1-zoom,[6,6]);
      ellipse(...center,67+12*(t%1),86+12*(t%1),-.25,A,(1-zoom)*(1-t%1)*.6);
      line([[584,103],[625,65],[675,65]],A,.8*(1-zoom));
      text('3DGS scene',684,43,20,W,'center',1-zoom);
    }
  }
  function paths(t){
    const t0=ramp(t,.15,1.65);
    const move=t<4.3?ramp(t,1.5,4.0):t<4.8?1:t<5.35?1-ramp(t,4.8,5.35):ramp(t,5.35,6.95);
    const tilt=-.56,phase=.43;
    ribbon([186,239],[313,126],A,t*.44,t0);
    ribbon([186,241],[313,354],S,t*.44,t0);
    glow(120,240,124,focus.color,.13);
    splat(119,240,70,52,tilt,focus.color,1,phase);
    text(name(focus),119,148,23,W,'center',1,600);
    text('Original',119,329,20,dim);
    for(const i of [0,1]){
      const y=i?354:126, color=i?S:A;
      const [x1,y1]=lerp([119,240],[391,y],t0);
      const [x2,y2]=lerp([391,y],[662,y],t0);
      splat(x1,y1,71,53,tilt,focus.color,t0,phase);
      ellipse(x1,y1,71,53,tilt,color,.83*t0,[],2);
      if(t0<.1)continue;
      text(i?'Geometric collapse':'Opacity dissolution',525,y-95,22,color,'center',t0,600);
      if(t0>.65){
        const f=ramp(t0,.65,1);
        arrow([473,y],[574,y],color,f);
        pulse(479+(t*.62%1)*85,y,color,f);
        ellipse(x2,y2,71,53,tilt,color,f*.62,[5,6]);
        const k=i?max(.006,1-move):1;
        splat(x2,y2,71*k,53*k,tilt,focus.color,i?f:f*(1-move),phase);
        if(i){
          for(const [u,v] of [[0,-1],[.99,.13],[-.8,.63]]){
            line([[x2,y2],[x2+u*83,y2+v*83]],S,.62*f,1,[4,4]);
            arrow([x2+u*81,y2+v*81],[x2+u*(67*k+4),y2+v*(67*k+4)],S,f);
          }
          glow(x2,y2,5,W);
        }else{
          ellipse(x2,y2,71,17,tilt,A,.59*move*f,[4,5]);
          ellipse(x2,y2,23,53,tilt,A,.59*move*f,[4,5]);
        }
        text(i?'Δsᵢ = −sᵢ':'Δαᵢ = −αᵢ',391,y+92,21,W,'center',f);
        const pc=Math.round((1-move)*100);
        text((i?'Scale left  ':'Opacity left  ')+pc+'%',662,y+92,19,color,'center',f);
      }
    }
  }
  function bars(t,pruning,cut) {
    const sorted=pruning?1:ramp(t,3.2,4.65);
    const base=pruning?428:381, w=65, first=108;
    const top=pruning?309:199;
    const boundary=first+(keep-.5)*w;
    line([[65,base],[743,base]],dim,.52);
    for(const g of data){
      const x=first+w*mix(g.id,g.rank,sorted);
      const removed=pruning && g.rank>=keep;
      const height=(base-top)*g.total/peak;
      const a=height*g.opacityCost/g.total*(pruning?1:ramp(t,.2+g.id*.065,1.6+g.id*.065));
      const s=height*g.scaleCost/g.total*(pruning?1:ramp(t,1+g.id*.055,2.5+g.id*.055));
      ctx.globalAlpha=1-(removed?cut*.7:0);
      const segment=(y,h,light,dark)=>{
        if(!h)return;
        const grad=ctx.createLinearGradient(0,y,0,y+h);grad.addColorStop(0,light);grad.addColorStop(1,dark);
        ctx.fillStyle=grad;ctx.beginPath();ctx.roundRect(x-20,y,40,h,min(4,h/2));ctx.fill();
      };
      segment(base-a,a,A,'#3286d6');
      segment(base-a-s,s,S,'#7759d7');
      ctx.globalAlpha=1;
      if(g===focus && !pruning){
        ctx.strokeStyle=W;ctx.lineWidth=1.6;ctx.beginPath();ctx.roundRect(x-25,base-a-s-6,50,a+s+10,5);ctx.stroke();
      }
      const labelOpacity=pruning || g.rank===g.id ? 1 : 1-ramp(sorted,0,.13)+ramp(sorted,.87,1);
      text(name(g),x,base+23,18,removed?red:g===focus?W:dim,'center',labelOpacity);
    }
    if(pruning){
      line([[boundary,top-3],[boundary,base+37]],red,.96,2,[5,5]);
      text('Keep',mix(76,boundary,.5),top-21,19,mint,'center',1,600);
      text('Prune',mix(726,boundary,.5),top-21,19,red,'center',1,600);
    }else{
      text(sorted>.55?'Highest to lowest importance':'Relative importance per Gaussian',400,450,19,W);
    }
  }
  function importance(t){
    const pct=v=>(100*v/peak).toFixed(1)+'%';
    const a=focus.opacityCost,s=focus.scaleCost;
    text('Opacity',134,47,20,A,'center',1,600);
    text('Scale',402,47,20,S,'center',1,600);
    text(name(focus)+' score',670,47,20,W,'center',1,600);
    for(const [x,value,color] of [[134,a,A],[402,s,S],[670,a+s,W]]){
      glow(x,96,109,color,.125);
      text(pct(value),x,92,37,color,'center',1,600);
    }
    text('+',271,90,37,W);
    text('=',535,90,37,W);
    ribbon([116,135],[625,147],A,t*.29);
    ribbon([397,164],[625,147],S,t*.41);
    pulse(635,147,W);
    text('of max',690,145,17,dim);
    bars(t,false,0);
  }
  // Keep the close-up's viewing angle fixed for a direct comparison.
  const closeups=new Map();
  function closeup(x,y,n,alpha){
    if(alpha<=0)return;
    if(!closeups.has(n)){
      const layer=document.createElement('canvas');
      layer.width=332;layer.height=308;
      const main=ctx;
      try{
        ctx=layer.getContext('2d');
        ctx.scale(2,2);
        patch(83,77,64,.29,n===10?0:1);
      }finally{ctx=main}
      closeups.set(n,layer);
    }
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=alpha;
    ctx.drawImage(closeups.get(n),x-83,y-77,166,154);ctx.restore();
  }
  function prune(t){
    const cut=ramp(t,.65,2.55), original=chapelView(10), pruned=chapelView(keep);
    // Repeat the opening camera on both sides. The ellipsoids are a separate
    // ten-primitive example pruned at the same ratio, as in the bars below.
    for(const side of [0,1]){
      const x=side*438, color=side?mint:W, fade=side?cut:0;
      const center=x+108, ratio=.436;
      text(side?'Pruned 3DGS':'Original 3DGS',x+181,27,21,color,'center',1,600);
      ctx.save();ctx.globalCompositeOperation='lighter';
      ctx.translate(center,132);ctx.scale(ratio,ratio);
      ctx.globalAlpha=1-fade;
      ctx.drawImage(original.image,-300,-253,600,500);
      if(fade>0){
        ctx.globalAlpha=fade;
        ctx.drawImage(pruned.image,-300,-253,600,500);
      }
      ctx.restore();
      const accent=side?mint:A;
      ellipse(center-7,84,25,35,-.25,accent,.8,[4,4]);
      line([[center+17,76],[x+193,65],[x+249,93]],accent,.72,1.4,[4,4]);
      pulse(x+249,93,accent,.8);
      closeup(x+282,156,10,1-fade);
      closeup(x+282,156,keep,fade);
      const count=side?pruned.count:original.count;
      text(count.toLocaleString('en-US')+' splats',center,244,17,color,'center',1,550);
      text((side?keep:10)+' / 10',x+282,244,17,color,'center',1,550);
    }
    ribbon([364,152],[436,152],mint,t*.43);
    text((10-keep)*10+'%',400,122,23,mint,'center',1,600);
    bars(t,true,cut);
  }

  const buttons=all('.chapters button'),notes=all('.notes > div');
  const scrub=get('.scrub'), play=get('.toggle'), rate=get('.rate');
  const clock=t=>'0:'+String(Math.floor(t)).padStart(2,'0');
  let running=!matchMedia('(prefers-reduced-motion: reduce)').matches, visible=false;
  let last=0,frame;
  function draw(){
    const step=stepAt(seconds);
    if(previousStep!==step){
      buttons.forEach((b,i)=>{
        if(i===step)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
        notes[i].hidden=i!==step;
      });
      previousStep=step;
    }
    const ratio=canvas.width/800;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    background();
    const t=seconds-phases[step];
    [rendering,paths,importance,prune][step](t);
    // Darken the diagram at chapter boundaries without moving the controls.
    const shade=.5*max(step?1-ramp(t,0,.23):0,step===3?0:ramp(seconds,phases[step+1]-.23,phases[step+1]));
    if(shade>0){ctx.fillStyle='rgba(6,10,20,'+shade+')';ctx.fillRect(0,0,800,480)}
    scrub.value=seconds;
    const stamp=clock(seconds)+' / 0:24';
    if(get('.clock').textContent!==stamp)get('.clock').textContent=stamp;
  }
  function tick(now){
    if(!last || now-last>=1000/32){
      seconds=min(24,seconds+(last?min(200,now-last):0)*Number(rate.value)/1000);
      last=now;draw();
      if(seconds>=24){running=false;update();return}
    }
    frame=requestAnimationFrame(tick);
  }
  function update(){
    cancelAnimationFrame(frame);last=0;
    const icon=running?'pause':seconds>=24?'replay':'play';
    play.querySelector('use').setAttribute('href','#'+icon);
    play.title=running?'Pause':seconds>=24?'Replay':'Play';
    play.setAttribute('aria-label',play.title+' animation');
    if(running && visible && !document.hidden)frame=requestAnimationFrame(tick);
  }
  function seek(t,go){
    seconds=t;running=go;draw();update();
  }
  function budget(n){
    keep=n;
    const total=window.chapelBands?.count ?? chapelView(10).count;
    const count=Math.round(total*keep/10);
    get('#kept').textContent=count.toLocaleString('en-US');
    get('#removed').textContent=(total-count).toLocaleString('en-US');
    all('.budgets button').forEach(b=>b.setAttribute('aria-pressed',String(10-parseInt(b.textContent)/10===keep)));
  }
  budget(1);
  all('.budgets button').forEach(b=>b.onclick=()=>{
    budget(10-parseInt(b.textContent)/10);seek(21.5,false);
  });
  buttons.forEach((b,i)=>b.onclick=()=>seek(phases[i]+.26,true));
  play.onclick=()=>seek(seconds>=24?0:seconds,!running);
  get('.restart').onclick=()=>seek(0,true);
  scrub.oninput=()=>seek(Number(scrub.value),false);
  get('.enlarge').onclick=async()=>{
    if(root.classList.contains('floating'))return root.classList.remove('floating');
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await root.requestFullscreen();
    }catch{root.classList.add('floating')}
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape')root.classList.remove('floating');
    if(document.fullscreenElement!==root && !root.classList.contains('floating'))return;
    if(e.target.matches('input,select'))return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      const next=max(0,min(3,stepAt(seconds)+(e.key==='ArrowRight'?1:-1)));
      seek(phases[next]+.26,true);e.preventDefault();
    }
  });
  document.addEventListener('visibilitychange',update);
  new IntersectionObserver(([entry])=>{
    visible=entry.intersectionRatio>=.26;
    if(visible && !model)draw();
    update();
  },{threshold:.26}).observe(canvas);
  new ResizeObserver(()=>{
    const w=Math.round(max(800,min(1920,canvas.clientWidth*max(1.5,devicePixelRatio)))/5)*5;
    if(canvas.width!==w){canvas.width=w;canvas.height=w*.6;if(visible)draw()}
  }).observe(canvas);
  root.hidden=false;
  document.getElementById('pipeline-fallback').hidden=true;
})();
