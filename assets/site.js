(() => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];

  const menu = $('#menu-button'), links = $('#links');
  function showMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    links.classList.toggle('open', open);
  }
  menu.onclick = () => showMenu(!links.classList.contains('open'));
  document.addEventListener('click',event => {
    if (!menu.contains(event.target)) showMenu(false);
  });
  document.addEventListener('keydown',event => {
    if (event.key === 'Escape' && links.classList.contains('open')) {
      showMenu(false);
      menu.focus();
    }
  });
  const navItems = $$('#links a, .cite-link');
  const sections = navItems.map(link => $(link.hash));
  function currentSection(){
    const atBottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const active = atBottom ? $('#cite') : sections.filter(s => s.getBoundingClientRect().top <= 150).pop();
    navItems.forEach(link => link.classList.toggle('active', link.hash === '#' + active?.id));
  }
  window.addEventListener('scroll',currentSection,{passive:true});
  currentSection();

  // The first matrix is zero-shot. The 5k runs start at 50% pruning.
  const dataset = $('#dataset'), mode = $('#mode'), ratio = $('#ratio');
  function table(){
    const tuned = mode.value === 'tuned';
    ratio.options[0].disabled = tuned;
    if(tuned && ratio.selectedIndex === 0) ratio.selectedIndex = 1;
    const column = ratio.selectedIndex - Number(tuned);
    const rows = Object.entries(benchmarks[mode.value][dataset.value])
      .map(([name, scores]) => [name,...scores[column]])
      .sort((a,b) => b[1]-a[1]);
    const scores = n => rows.map(row => row[n]);
    const best = [Math.max(...scores(1)), Math.max(...scores(2)), Math.min(...scores(3))];
    const body = $('#rows');
    body.replaceChildren();
    for(const [name,...metrics] of rows) {
      const tr = body.insertRow();
      if (name === 'VanishGS') tr.className='ours';
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = name;
      tr.appendChild(heading);
      metrics.forEach((value,i) => {
        const cell = tr.insertCell();
        const el = value === best[i] ? cell.appendChild(document.createElement('b')) : cell;
        el.textContent = value.toFixed(3);
      });
    }
    const baseline = rows.find(r => r[0]!=='VanishGS');
    const difference = rows.find(r => r[0]==='VanishGS')[1]-baseline[1];
    $('#comparison').textContent = 'VanishGS scores ' + Math.abs(difference).toFixed(3) +
      ' dB ' + (difference >= 0 ? 'above ' : 'below ') + baseline[0] +
      ', the highest-PSNR baseline at ' + ratio.value + ' pruning.';
  }
  [dataset,mode,ratio].forEach(s => s.onchange=table);
  table();

  $$('.gallery').forEach(gallery => {
    const select = gallery.querySelector('select');
    const link = gallery.querySelector('.figure');
    const img = link.querySelector('img');
    select.onchange = () => {
      link.href = 'assets/images/'+select.value;
      img.src = link.href;
      img.alt = gallery.querySelector('h3').textContent+' · '+select.selectedOptions[0].text;
    };
    select.onchange();
  });

  // Browsers may treat a sibling file:// link as a separate origin, ignoring download.
  if (location.protocol === 'file:') {
    $('#cite a[download]').onclick = event => {
      event.preventDefault();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([$('#bib').textContent + '\n'], {type:'application/octet-stream'}));
      link.download = 'VanishGS.bib';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    };
  }
  let reset;
  $('#copy').onclick = async () => {
    const source = $('#bib');
    const label = $('#copy span');
    let copied = false;
    try {
      await navigator.clipboard.writeText(source.textContent);
      copied = true;
    } catch {
      // A local file or private window may restrict Clipboard API access.
      const range = document.createRange();
      range.selectNodeContents(source);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      try { copied = document.execCommand('copy'); } catch {}
      if (copied) selection.removeAllRanges();
    }
    label.textContent = copied ? 'Copied!' : 'Selected · Press Ctrl/Cmd+C';
    clearTimeout(reset);
    reset = setTimeout(() => { label.textContent = 'Copy BibTeX'; }, 2500);
  };

  // Keep the MP4 link usable without JS and fetch the film only on demand.
  const watch = $('#watch-video'), film = $('#project-video');
  if (film?.showModal) {
    const player = film.querySelector('video');
    watch.onclick = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      film.showModal();
      sync();
      player.src = watch.href;
      player.play().catch(() => {}); // Native controls remain available if playback is blocked.
    };
    film.querySelector('button').onclick = () => film.close();
    film.onclick = event => { if (event.target === film) film.close(); };
    film.onclose = () => {
      player.pause();
      player.removeAttribute('src');
      player.load();
      sync();
    };
  }

  // Only the visible pair is loaded. Both streams share one clock and wait for one another.
  const viewer = $('#viewer'), screen = $('.screen');
  const videos = $$('.screen video'), [ours,other] = videos;
  const method = $('#method-select'), playback = $('#playback'), speed = $('#speed');
  const seek = $('#seek'), split = $('#split'), status = $('#video-status');
  let scene = 'bicycle', loaded = false, visible = false, failed = false;
  let requested = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let generation = 0;
  function describe(){
    const info = scenesData[scene];
    const title = $('#scene-title');
    title.firstChild.textContent = scene[0].toUpperCase()+scene.slice(1)+' ';
    title.lastChild.textContent = info.dataset;
    for(const [side,key] of [['left',method.value],['right','vanish']]) {
      const label = $('.tag.'+side), score = info.metrics[key];
      label.textContent = methods[key].title;
      const sub = document.createElement('small');
      sub.textContent = score.psnr.toFixed(2)+' dB · '+score.size.toFixed(1)+' MB';
      label.append(sub);
    }
    other.setAttribute('aria-label',methods[method.value].title+' render');
  }
  function pause(){
    videos.forEach(v=>v.pause());
  }
  function sync(){
    const play = requested && visible && !document.hidden && !failed && !film?.open;
    const ready = videos.every(v=>v.readyState>=3);
    status.textContent = failed ? 'Video unavailable. Select a scene to retry.' :
      (loaded && !ready ? 'Loading views…' : '');
    playback.setAttribute('aria-label',play?'Pause videos':'Play videos');
    playback.querySelector('use').setAttribute('href',play?'#pause':'#play');
    if(!ready || !play) return pause();
    const id = generation;
    for(const v of videos){
      v.playbackRate = Number(speed.value);
      if(v.paused) v.play().catch(error=>{
        if(generation===id && error.name!=='AbortError'){
          requested=false;
          sync();
        }
      });
    }
  }
  function load(){
    generation++;
    failed = false;
    loaded = true;
    pause();
    seek.value=0;
    videos.forEach((v,i)=>{
      v.muted = true;
      const file = 'Visual_Video/'+scene+'/'+scene+'_'+(i?method.value:'vanish')+'.mp4';
      if (v.getAttribute('src') !== file || v.error) {
        v.src = file;
        v.preload = 'auto';
        v.load();
      } else v.currentTime=0;
    });
    sync();
  }
  function setTime(t){
    if(!loaded) load();
    videos.forEach(v => { v.currentTime=t; });
    seek.value=t;
  }
  videos.forEach(v=>{
    v.oncanplay=sync;
    v.onwaiting=sync;
    v.onended=()=>{ setTime(0);sync(); };
    v.onerror=()=>{ failed=true;sync(); };
  });
  ours.ontimeupdate=()=>{
    if(!ours.seeking) seek.value=ours.currentTime;
    if(!ours.paused && !other.seeking && Math.abs(ours.currentTime-other.currentTime)>.075) {
      other.currentTime=ours.currentTime;
    }
  };
  ours.onloadedmetadata=()=>{seek.max=ours.duration};
  seek.oninput=()=>setTime(Number(seek.value));
  speed.onchange=sync;
  playback.onclick=()=>{
    if(!loaded || failed) { requested=true; load(); }
    else { requested=!requested;sync(); }
  };
  split.oninput=()=>{
    screen.style.setProperty('--cut',split.value+'%');
    $('.tag.left').hidden=split.value<24;
    $('.tag.right').hidden=split.value>76;
  };
  $('#expand').onclick=async()=>{
    try{
      if(document.fullscreenElement) await document.exitFullscreen();
      else await viewer.requestFullscreen();
    }catch{
      viewer.classList.toggle('enlarged');
    }
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape') viewer.classList.remove('enlarged');
  });
  method.onchange=()=>{describe();load()};
  $$('[data-scene]').forEach(button=>{
    button.onclick=()=>{
      scene = button.dataset.scene;
      $$('[data-scene]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      describe();
      requested=true;
      load();
      viewer.scrollIntoView({block:'start'});
    };
  });
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(visible && !loaded) load();
    else sync();
  },{threshold:.06}).observe(screen);
  document.addEventListener('visibilitychange',sync);
  describe();
  split.oninput();
})();
