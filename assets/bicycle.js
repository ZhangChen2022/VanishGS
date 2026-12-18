// A procedural point illustration inspired by the Bicycle scene, independent of the measured renders.
(() => {
  const canvas = document.getElementById('bicycle');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false });
  if (!gl) return;
  const program = gl.createProgram();
  function shader(type, code) {
    const part = gl.createShader(type);
    gl.shaderSource(part, code);
    gl.compileShader(part);
    if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part));
    gl.attachShader(program, part);
  }
  shader(gl.VERTEX_SHADER, `
    attribute vec3 position;
    attribute vec3 style;
    uniform vec4 camera;
    uniform vec3 screen;
    uniform float wave;
    varying vec3 color;
    void main() {
      float seed = style.z;
      vec3 p = position - vec3(0.,.51,0.);
      float trail = max(0., p.x-.05);
      p.xy += vec2(sin(screen.z*.9+seed*34.),cos(screen.z+seed*18.))*trail*trail*.018;
      // A user-triggered sweep dissolves the illustration, then retraces each point's path.
      float start = clamp(.22 - .24*p.x + .12*seed,0.,.55);
      float t = smoothstep(start,start+.45,wave);
      vec3 drift = vec3(.45+.28*sin(seed*132.), .36*cos(seed*87.)+.18, .45*sin(seed*53.));
      p += drift*t;
      float x = camera.x*p.x+camera.y*p.z;
      float z = camera.x*p.z-camera.y*p.x;
      float y = camera.z*p.y-camera.w*z;
      z = camera.z*z+camera.w*p.y;
      float f = 3.7/(3.7-z);
      gl_Position = vec4((x*f+.082*camera.y/.5)*.92, (y*f+.01)*.92*screen.x, 0., 1.);
      gl_PointSize = max(1.,style.x*screen.y*f);
      // An ice-blue front wheel, a silver frame, and violet particles dispersing at the rear.
      vec3 blue = mix(vec3(.035,.32,1.),vec3(.10,.96,1.),seed);
      vec3 violet = mix(vec3(.26,.09,1.),vec3(.94,.32,1.),seed);
      vec3 tint = mix(blue,violet,smoothstep(-.36,.74,p.x+seed*.16));
      float light = smoothstep(.72,1.,seed);
      tint = mix(tint,vec3(.89,.97,1.),light*.82);
      color = tint*style.y*(.90+.10*sin(seed*113.+screen.z*2.))*(1.+.24*z)*(1.-.93*t);
    }`);
  shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying vec3 color;
    void main(){
      vec2 q = gl_PointCoord * 2. - 1.;
      float v = max(0.,exp(-3.8*dot(q,q))-.024);
      gl_FragColor = vec4(color * v, 0.);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  
  gl.clearColor(0,0,0,1);


  // Distances are in metres. Sample tubes, hoops and spokes on both sides of the frame.
  let state = 618;
  const rand = () => (state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296;
  const noise = () => rand()+rand()+rand()-1.5;
  const points = [], tau = 2*Math.PI;
  const { sin, cos } = Math;
  function dot(x,y,z,w,b,c=rand()){
    points.push(x,y,z,w,b,c);
  }
  function particle(x,y,z,b) {
    const rear = Math.max(0,x+.15);
    const burst = rand() < .045 + rear*rear*.51;
    let scatter = .0015*rand();
    if (burst) scatter += .012 + rand()**3*(.12+rear*.6);
    x += noise()*scatter + scatter*rear*1.26;
    y += (noise()+.23)*scatter;
    z += noise()*scatter;
    const w = 1.5 + 2.55*rand()**2 + (burst ? rand()**5*6 : 0);
    const energy = b*(.38+rand()**2*1.38)*(burst?.78:1);
    dot(x,y,z,w,energy);
    if (rand()<.055) dot(x,y,z,15+rand()*18,.032*b);
  }
  function tube(a,b,r,energy=.72,density=1) {
    const [x,y,z] = b.map((v,i)=>v-a[i]);
    const len=Math.hypot(x,y,z), xy=Math.hypot(x,y)||1;
    const n=Math.ceil(len*(370+125000*r)*density);
    for(let i=0;i<n;i++) {
      const t=rand(), u=rand()*tau, h=r*cos(u), v=r*sin(u);
      particle(a[0]+x*t-y/xy*h-x/xy*z/len*v, a[1]+y*t+x/xy*h-y/xy*z/len*v,
        a[2]+z*t+xy/len*v,energy*(.78+cos(u)*.37));
    }
  }
  function path(list,r,b,d) { for(let i=1;i<list.length;i++) tube(list[i-1],list[i],r,b,d); }
  function hoop(x,y,z,r,width,thickness,n,b){
    for(let i=0;i<n;i++){
      const t=tau*rand(), u=tau*rand(), a=r+width*cos(u);
      particle(x+a*cos(t),y+a*sin(t),z+thickness*sin(u),b);
    }
  }
  const crank=[.097,.27,0], seat=[.254,.785,0], head=[-.348,.843,0], fork=[-.392,.707,0];
  for (const x of [-.516,.516]){
    hoop(x,.346,0,.329,.017,.017,9700,.57);
    hoop(x,.346,0,.304,.009,.012,5600,.68);
    hoop(x,.346,0,.02,.007,.055,650,.82);
    for (const s of [-1,1]) {
      hoop(x,.346,.012*s,.315,.001,.001,1470,.66);
      hoop(x,.346,.038*s,.028,.004,.003,340,.65);
      for(let j=0;j<14;j++){
        const a=tau*(j+(s+1)*.25)/14, t=a+(j%2?.82:-.82);
        tube([x+.026*cos(t),.346+.026*sin(t),s*.039],
             [x+.299*cos(a),.346+.299*sin(a),0],.0007,.56,.85);
      }
      const axle=[x,.346,.052*s];
      if(x>0){
        tube(axle,seat,.008,.69);
        tube(axle,[.097,.27,s*.033],.011,.72);
      }else{
        path([axle,[-.48,.424,s*.046],[-.409,.671,s*.036],fork],.012,.79);
      }
    }
  }
  tube(crank,seat,.018,.92);
  tube(fork,crank,.023,.94);
  tube(seat,head,.016,.97);
  tube(fork,head,.023,.86);
  tube(seat,[.319,.992,0],.012,.73);
  // Curved saddle and rails
  for(let i=0;i<2400;i++){
    const f=rand(), w=.018+.058*Math.exp(-((f-.77)**2)/.046);
    particle(.143+f*.284,1.004+.023*f**3+noise()*.016,w*(rand()*2-1),.65);
  }
  for(const s of [-1,1]){
    path([[.204,1.002,s*.012],[.31,.967,s*.012],[.39,1.016,s*.038]],.003,.62);
    // Handlebar, brake levers and cables
    path([[-.445,.937,0],[-.447,.937,s*.108],[-.425,.963,s*.175],[-.386,.97,s*.286]],.011,.85);
    tube([-.425,.963,s*.175],[-.386,.97,s*.286],.017,.69);
    path([[-.427,.97,s*.173],[-.48,.934,s*.18],[-.483,.924,s*.261]],.005,.76);
    const cable=[];
    for(let j=0;j<=32;j++){
      const t=j/32;
      cable.push([-.474+t*.086-.132*sin(Math.PI*t),.932-.212*t-.069*sin(Math.PI*t),s*(.18-.16*t)]);
    }
    path(cable,.0018,.60,1.4);
  }
  path([head,[-.329,.9,0],[-.446,.937,0]],.015,.91);
  // Transmission, pedals and chain
  for(const s of [-1,1]){
    const p=[.097+s*.129,.27-s*.115,s*.075];
    tube([.097,.27,s*.063],p,.012,.84);
    for(const k of [-1,1]) tube([p[0]+k*.039,p[1],p[2]],[p[0]+k*.039,p[1],s*.17],.006,.8);
    tube([p[0]-.039,p[1],s*.17],[p[0]+.039,p[1],s*.17],.006,.8);
    tube([.097,.27+s*.09,.055],[.516,.346+s*.041,.056],.003,.68,1.8);
  }
  for (const r of [.065,.09]) hoop(.097,.27,.055,r,.004,.005,1010,.7);
  for (let i=0;i<5;i++) tube(crank,[.097+.086*cos(i*tau/5),.27+.086*sin(i*tau/5),.055],.008,.73);
  hoop(.516,.346,.056,.04,.004,.005,500,.68);

  // A bed of scattered points under the tyres and distant luminous specks.
  for(let i=0;i<7100;i++) {
    const x=noise()*1.13, z=noise()*.62;
    dot(x,noise()*.017,z,.9+rand()**3*3.5,rand()**3*.63);
  }
  for(let i=0;i<4600;i++){
    dot(noise()*1.95,.54+noise()*1.32,noise()*.94,1+rand()**5*4,.12+rand()**5*.79);
  }
  const buf=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
  for (const [i,name] of ['position','style'].entries()) {
    const attr=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr,3,gl.FLOAT,false,24,i*12);
  }
  const camera=gl.getUniformLocation(program,'camera');
  const screen=gl.getUniformLocation(program,'screen');
  const wave=gl.getUniformLocation(program,'wave');
  let sweep=0;
  let angle=.435, tilt=.16, pointer=null, active=false, task, last=0, seconds=0;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const toggle=document.getElementById('motion');
  let moving=!motion.matches;
  const controls=document.getElementById('bike-controls');
  function draw(){
    const yaw=angle+.093*sin(seconds*.58), pitch=tilt+.019*sin(seconds*.86);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4f(camera,cos(yaw),sin(yaw),cos(pitch),sin(pitch));
    gl.uniform3f(screen,canvas.width/canvas.height,Math.max(.73,canvas.width/713),seconds);
    gl.uniform1f(wave,sweep ? sin(sweep*Math.PI) : 0);
    gl.drawArrays(gl.POINTS,0,points.length/6);
  }
  function tick(now){
    if (now-last>32) {
      const dt=Math.min(.08,(now-last)*.001);
      if(moving) seconds+=dt;
      if(sweep) {
        sweep+=dt/3.2;
        if(sweep>=1) sweep=0;
      }
      last=now;
      draw();
    }
    if(moving || sweep) task=requestAnimationFrame(tick);
  }
  function update(){
    cancelAnimationFrame(task);
    if((moving || sweep) && active && !document.hidden && !pointer) task=requestAnimationFrame(tick);
    toggle.setAttribute('aria-label', moving ? 'Pause motion' : 'Resume motion');
    toggle.querySelector('use').setAttribute('href',moving?'#pause':'#play');
  }
  function resize(){
    const ratio=Math.min(devicePixelRatio,2,1700/canvas.clientWidth);
    canvas.width=Math.round(canvas.clientWidth*ratio);
    canvas.height=Math.round(canvas.clientHeight*ratio);
    gl.viewport(0,0,canvas.width,canvas.height);
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e])=>{active=e.isIntersecting;update()}).observe(canvas);
  document.addEventListener('visibilitychange',update);
  toggle.onclick=()=>{moving=!moving;sweep=0;draw();update()};
  document.getElementById('vanish').onclick=()=>{sweep=.001;update()};
  document.getElementById('recenter').onclick=()=>{angle=.435;tilt=.16;seconds=0;sweep=0;draw()};
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    pointer=[e.clientX,e.clientY,angle,tilt];
    update();
  };
  canvas.onpointermove=e=>{
    if(!pointer) return;
    angle=pointer[2]+(e.clientX-pointer[0])*5/canvas.clientWidth;
    tilt=Math.min(1.25,Math.max(-.95,pointer[3]+(e.clientY-pointer[1])*.005));
    draw();
  };
  canvas.onlostpointercapture=()=>{pointer=null;update()};
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    if(e.key==='ArrowLeft'||e.key==='ArrowRight') angle+=e.key==='ArrowLeft'?-.12:.12;
    else tilt=Math.min(1.25,Math.max(-.95,tilt+(e.key==='ArrowUp'?-.09:.09)));
    draw();
  };
  canvas.addEventListener('webglcontextlost',()=>{
    cancelAnimationFrame(task);
    canvas.hidden=true;
    controls.hidden=true;
    document.querySelector('.sculpture').classList.remove('live');
  });
  resize();
  canvas.parentNode.classList.add('live');
  controls.hidden=false;
  update();
})();
