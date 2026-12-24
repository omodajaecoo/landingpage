/* OMODA | JAECOO Ecuador · comportamiento común (sin dependencias)
   Configuración en <body>: data-endpoint (URL que recibe formularios), data-ga (Google Analytics 4), data-gtm (Tag Manager). */
(function(){
  'use strict';
  var $=function(s,r){return (r||document).querySelector(s)},$$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
  var Q=new URLSearchParams(location.search),B=document.body;
  var store={get:function(k){try{return localStorage.getItem(k)}catch(e){return null}},set:function(k,v){try{localStorage.setItem(k,v)}catch(e){}}};

  /* ---------- Menú móvil y desplegables ---------- */
  var hdr=$('.hdr'),menu=$('.menu');
  if(menu&&hdr){menu.addEventListener('click',function(){var o=hdr.classList.toggle('open');menu.setAttribute('aria-expanded',o);menu.textContent=o?'Cerrar':'Menú'})}
  function closeAll(){$$('.has.open').forEach(function(x){x.classList.remove('open');x.firstElementChild.setAttribute('aria-expanded','false')})}
  $$('.has>button').forEach(function(b){
    var li=b.parentNode;
    b.addEventListener('click',function(e){e.stopPropagation();var o=!li.classList.contains('open');closeAll();li.classList.toggle('open',o);b.setAttribute('aria-expanded',o)});
  });
  document.addEventListener('click',function(e){if(!e.target.closest('.has'))closeAll()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')closeAll()});

  /* ---------- Filtros de modelos (por tecnología y por marca, combinables) ---------- */
  var fstate={};
  function applyFilter(sel){
    var t=$(sel);if(!t)return;var st=fstate[sel]||{};
    $$('[data-brand]',t).forEach(function(c){
      var ok=Object.keys(st).every(function(k){return st[k]==='all'||c.getAttribute('data-'+k)===st[k]});
      c.hidden=!ok;
    });
  }
  $$('[data-filter-group]').forEach(function(g){
    var sel=g.getAttribute('data-filter-group'),key=g.getAttribute('data-filter-key')||'brand';
    fstate[sel]=fstate[sel]||{};fstate[sel][key]='all';
    $$('button[data-f]',g).forEach(function(b){b.addEventListener('click',function(){
      $$('button[data-f]',g).forEach(function(x){x.setAttribute('aria-pressed',x===b)});
      fstate[sel][key]=b.getAttribute('data-f');applyFilter(sel);
    })});
    var pre=key==='brand'?Q.get('marca'):Q.get('tipo');
    if(pre){var pb=$('button[data-f="'+pre.replace(/"/g,'')+'"]',g);if(pb)pb.click()}
  });

  /* ---------- Carrusel del home ---------- */
  $$('.car').forEach(function(car){
    var track=$('.slides',car),slides=$$('.slide',car),dots=$$('.dots button',car),i=0,timer;
    function go(n){i=(n+slides.length)%slides.length;track.scrollTo({left:slides[i].offsetLeft,behavior:'smooth'})}
    function mark(){var n=Math.round(track.scrollLeft/track.clientWidth);i=n;dots.forEach(function(d,k){d.setAttribute('aria-current',k===n)})}
    track.addEventListener('scroll',function(){clearTimeout(timer);timer=setTimeout(mark,60)});
    dots.forEach(function(d,k){d.addEventListener('click',function(){go(k)})});
    var p=$('[data-prev]',car),nx=$('[data-next]',car);
    if(p)p.addEventListener('click',function(){go(i-1)});
    if(nx)nx.addEventListener('click',function(){go(i+1)});
    car.addEventListener('keydown',function(e){if(e.key==='ArrowLeft')go(i-1);if(e.key==='ArrowRight')go(i+1)});
    /* Clic en la imagen: mitad derecha avanza, mitad izquierda retrocede (no en enlaces ni botones) */
    track.addEventListener('click',function(e){
      if(e.target.closest('a,button,input,select,textarea,label'))return;
      if(window.getSelection&&String(window.getSelection()).length)return;
      var r=track.getBoundingClientRect();go(e.clientX-r.left>r.width/2?i+1:i-1);
    });
  });

  /* ---------- Colores en la ficha de modelo ---------- */
  $$('.colors').forEach(function(box){
    var sws=$$('.sw',box),stages=$$('.stage>*',box),name=$('[data-colorname]',box);
    sws.forEach(function(s,k){s.addEventListener('click',function(){
      sws.forEach(function(x){x.setAttribute('aria-pressed',x===s)});
      var go=function(){stages.forEach(function(st,j){st.classList.toggle('show',j===k)})};
      var im=stages[k]&&(stages[k].tagName==='IMG'?stages[k]:$('img',stages[k]));
      if(im&&!(im.complete&&im.naturalWidth)){im.loading='eager';(im.decode?im.decode():Promise.reject()).then(go,go)}else go();
      if(name)name.textContent=s.getAttribute('data-name');
    })});
    // Precarga de todos los colores cuando la sección se acerca, para que el cambio sea inmediato
    function preload(){$$('img',box).forEach(function(i){i.loading='eager';if(i.decode)i.decode().catch(function(){})})}
    if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){if(es.some(function(e){return e.isIntersecting})){preload();io.disconnect()}},{rootMargin:'800px 0px'});io.observe(box)}else preload();
    sws.forEach(function(s){s.addEventListener('pointerenter',preload,{once:true});s.addEventListener('touchstart',preload,{once:true,passive:true})});
  });

  /* ---------- Pestañas (Encuéntranos) ---------- */
  $$('[role=tablist]').forEach(function(tl){
    var tabs=$$('[role=tab]',tl);
    function show(t){tabs.forEach(function(x){var on=x===t;x.setAttribute('aria-selected',on);$('#'+x.getAttribute('aria-controls')).hidden=!on})}
    tabs.forEach(function(t){t.addEventListener('click',function(){show(t);history.replaceState(null,'','#'+t.getAttribute('aria-controls'))})});
    var h=location.hash.slice(1),t=tabs.filter(function(x){return x.getAttribute('aria-controls')===h})[0];
    if(t)show(t);
  });

  /* ---------- Filtro por ciudad (talleres) ---------- */
  $$('[data-city-filter]').forEach(function(g){
    var list=$(g.getAttribute('data-city-filter'));
    $$('button',g).forEach(function(b){b.addEventListener('click',function(){
      $$('button',g).forEach(function(x){x.setAttribute('aria-pressed',x===b)});
      var c=b.getAttribute('data-city');
      $$('[data-city]',list).forEach(function(s){s.hidden=!(c==='all'||s.getAttribute('data-city')===c)});
    })});
  });

  /* ---------- Mapa de Encuéntranos ---------- */
  $$('.fmap').forEach(function(m){
    var marks=$$('.mk',m);
    function panel(){return $$('.finder [role=tabpanel]').filter(function(p){return !p.hidden})[0]}
    function sync(){
      var p=panel();if(!p)return;var key={concesionarios:'dealers',talleres:'shops',exhibiciones:'exhibits'}[p.id]||'dealers';m.setAttribute('data-mode',key);
      var cur=($('[data-city-filter] [aria-pressed=true]',p)||{}).getAttribute?$('[data-city-filter] [aria-pressed=true]',p).getAttribute('data-city'):'all';
      marks.forEach(function(k){var n=+k.getAttribute('data-'+key);k.classList.toggle('off',!n);$('.n',k).textContent=n;k.classList.toggle('on',k.getAttribute('data-city')===cur)});
      var tb=$('[data-tot]',m),tl=$('[data-tot-l]',m);if(tb){var t=$$('.shop',p).length;var L={dealers:['Concesionario','Concesionarios'],shops:['Taller','Talleres'],exhibits:['Exhibición','Exhibiciones']}[key];tb.textContent=t;tl.textContent=L[t===1?0:1]}
    }
    function pick(k){var p=panel();if(!p)return;var c=k.getAttribute('data-city');
      if(k.classList.contains('on'))c='all';
      var b=$('[data-city-filter] [data-city="'+c+'"]',p);if(b)b.click();
      if(innerWidth<=900){var g=$('[data-city-filter]',p);if(g)g.scrollIntoView({behavior:'smooth',block:'start'})}}
    marks.forEach(function(k){k.addEventListener('click',function(){pick(k)});k.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(k)}})});
    document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('[role=tab],[data-city-filter] button'))setTimeout(sync,0)});
    sync();
  });

  /* ---------- Calculadora de ahorro ---------- */
  $$('[data-calc]').forEach(function(C){
    var sec=C.closest('section')||document;
    function price(k){var e=$('[data-p="'+k+'"]',sec);if(!e)return 0;var t=e.textContent.replace(/[^0-9,.]/g,'');
      if(t.indexOf(',')>-1)t=t.replace(/\./g,'').replace(',','.');return parseFloat(t)||0}
    function money(v){v=Math.round(v*100)/100;var p=v.toFixed(2).split('.');return '$'+p[0].replace(/\B(?=(\d{3})+(?!\d))/g,'.')+','+p[1]}
    function num(v,d){var s=v.toFixed(d||0);var p=s.split('.');return p[0].replace(/\B(?=(\d{3})+(?!\d))/g,'.')+(p[1]?','+p[1]:'')}
    function o(k){return $('[data-o="'+k+'"]',C)}
    function pressed(sel){return $(sel+'[aria-pressed=true]',C)}
    var km=$('#calc-km',C),ref=$('#calc-ref',C),LOSS=1.1,DAYS=30;
    function fill(r){var p=(r.value-r.min)/(r.max-r.min)*100;r.parentNode.style.setProperty('--p',p+'%');r.parentNode.style.setProperty('--pn',p/100)}
    function plural(n,a,b){return n===1?a:b}
    function run(){
      var mb=pressed('[data-m]'),t=mb.getAttribute('data-t'),d=JSON.parse(mb.getAttribute('data-d'));
      var day=+km.value,kmgalRef=+ref.value,fuel=price(pressed('[data-fuel]').getAttribute('data-fuel')),kwh=price('kwh');
      var home=pressed('[data-home]').getAttribute('data-home')==='1';
      C.setAttribute('data-type',t);
      var month=day*DAYS,old=month/kmgalRef*fuel,gas=0,ele=0,l3,v3,l4,v4;
      if(t==='h'){gas=month/d.kmgal*fuel;
        var tanks=month/(d.kmgal*d.tank);l3='Llenarás el tanque';v3=(tanks<1?'Menos de 1 vez':num(Math.ceil(tanks))+' '+plural(Math.ceil(tanks),'vez','veces'))+' al mes';
        var dd=Math.floor(d.kmgal*d.tank/day);l4='Un tanque lleno te dura';v4=num(dd)+' '+plural(dd,'día','días');}
      else if(t==='e'){ele=month*d.kwhkm*LOSS*kwh;
        var ch=month/d.range;l3='Cargarás la batería completa';v3=(ch<1?'Menos de 1 vez':num(Math.ceil(ch))+' '+plural(Math.ceil(ch),'vez','veces'))+' al mes';
        var de=Math.floor(d.range/day);l4='Una carga completa te dura';v4=de<1?'Menos de 1 día':num(de)+' '+plural(de,'día','días');}
      else{var evd=home?Math.min(day,d.ev):0,gd=day-evd;ele=evd*DAYS*d.kwhkm*LOSS*kwh;gas=gd*DAYS/d.kmgal*fuel;
        l3='Manejarás en modo 100 % eléctrico';v3=num(Math.round(evd/day*100))+' % de tus km';
        l4='Un tanque lleno te dura';v4=gd<=0?'Casi no usarás gasolina':(function(n){return num(n)+' '+plural(n,'día','días')})(Math.floor(d.kmgal*d.tank/gd));}
      var nw=gas+ele,sm=Math.max(0,old-nw);
      o('km').textContent=day;o('ref').textContent=kmgalRef;o('name').textContent=$('span',mb).textContent;
      o('old').textContent=money(old);o('new').textContent=money(nw);
      o('mix').textContent=(t==='p'&&home&&ele>0)?(gas>0?'Gasolina '+money(gas)+' · electricidad '+money(ele):'Solo electricidad, cargando en casa'):'';
      o('l3').textContent=l3;o('v3').textContent=v3;o('l4').textContent=l4;o('v4').textContent=v4;
      o('sm').textContent=money(sm);o('sy').textContent=money(sm*12);
      fill(km);fill(ref);
    }
    C.addEventListener('click',function(e){var b=e.target.closest('.tab');if(!b||!C.contains(b))return;
      $$('.tab',b.parentNode).forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false')});run()});
    km.addEventListener('input',run);ref.addEventListener('input',run);
    var qm=Q.get('modelo');if(qm){var mb=$('[data-m="'+qm+'"]',C);if(mb)$$('[data-m]',C).forEach(function(x){x.setAttribute('aria-pressed',x===mb?'true':'false')})}
    run();
  });

  /* ---------- Formularios ---------- */
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  // Cédula ecuatoriana: provincia 01-24 o 30, tercer dígito menor a 6 y dígito verificador módulo 10
  function cedulaOk(v){
    if(!/^\d{10}$/.test(v))return false;var p=+v.slice(0,2);if(!((p>=1&&p<=24)||p===30)||+v[2]>=6)return false;
    var s=0;for(var i=0;i<9;i++){var d=+v[i]*(i%2?1:2);s+=d>9?d-9:d}return (10-s%10)%10===+v[9];
  }
  $$('[data-cedula]').forEach(function(inp){inp.addEventListener('input',function(){inp.setCustomValidity(inp.value&&!cedulaOk(inp.value)?'Revisa el número de cédula.':'')})});
  var today=new Date();today.setMinutes(today.getMinutes()-today.getTimezoneOffset());
  $$('[data-min-today]').forEach(function(d){d.min=today.toISOString().slice(0,10)});

  // Modelo y versión preseleccionados por URL (?modelo=jaecoo-j7&version=Premium)
  var qm=Q.get('modelo');
  if(qm)$$('input[name=modelo]').forEach(function(r){if(r.value===qm)r.checked=true});
  function fillVersions(form){
    var m=$('input[name=modelo]:checked',form),sel=$('select[data-versions]',form);if(!m||!sel)return;
    var vs=JSON.parse(m.getAttribute('data-versions')||'[]'),cur=sel.value||Q.get('version');
    sel.innerHTML='<option value="">Elige una versión</option>'+vs.map(function(v){return '<option'+(v===cur?' selected':'')+'>'+esc(v)+'</option>'}).join('');
  }
  $$('form').forEach(function(f){
    fillVersions(f);
    $$('input[name=modelo]',f).forEach(function(r){r.addEventListener('change',function(){fillVersions(f)})});
  });

  function payload(f){
    var d={};new FormData(f).forEach(function(v,k){d[k]=v});
    var m=$('input[name=modelo]:checked',f);if(m)d.modelo_nombre=m.getAttribute('data-name');
    d.formulario=f.getAttribute('data-form');d.pagina=location.pathname;d.fecha_envio=new Date().toISOString();
    ['utm_source','utm_medium','utm_campaign','utm_content','gclid','fbclid'].forEach(function(k){if(Q.get(k))d[k]=Q.get(k)});
    return d;
  }
  function done(f,ok){
    var box=$(f.getAttribute('data-ok')),err=$(f.getAttribute('data-ok')+'-err'),btn=$('button[type=submit]',f);
    if(btn)btn.disabled=false;
    if(ok){f.hidden=true;if(err)err.hidden=true;box.hidden=false;box.focus();box.scrollIntoView({block:'center'});
      if(window.dataLayer)window.dataLayer.push({event:'form_submit',form:f.getAttribute('data-form')});
      if(window.gtag)window.gtag('event','generate_lead',{form:f.getAttribute('data-form')});
    }else if(err){err.hidden=false}
  }
  $$('form[data-form]').forEach(function(f){
    f.addEventListener('submit',function(e){
      e.preventDefault();
      if(!f.reportValidity())return;
      var d=payload(f);if(d.empresa)return; // trampa anti-spam: los bots llenan este campo oculto
      var ep=B.getAttribute('data-endpoint'),btn=$('button[type=submit]',f);
      if(!ep){done(f,true);return} // sin servidor configurado: modo demostración
      if(btn)btn.disabled=true;
      fetch(ep,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(d)})
        .then(function(r){done(f,r.ok)}).catch(function(){done(f,false)});
    });
  });

  /* ---------- Reservas: pasos ---------- */
  var rs=$('#reserva');
  if(rs){
    var panes=$$('[data-step]',rs),marks=$$('.steps li'),cur=0;
    var step=function(n,quiet){cur=n;panes.forEach(function(p,k){p.hidden=k!==n});marks.forEach(function(m,k){m.className=k<n?'done':(k===n?'on':'')});sum();if(!quiet)window.scrollTo({top:rs.getBoundingClientRect().top+scrollY-140,behavior:'smooth'})};
    var val=function(n){var el=$('input[name='+n+']:checked',rs)||$('[name='+n+']',rs);if(!el)return '';return n==='modelo'?el.getAttribute('data-name'):el.value};
    var sum=function(){
      $$('[data-sum]').forEach(function(d){d.textContent=val(d.getAttribute('data-sum'))||'—'});
      var m=$('input[name=modelo]:checked',rs),cl=$('#colorOpts');
      if(m&&cl&&cl.getAttribute('data-for')!==m.value){
        var cols=JSON.parse(m.getAttribute('data-colors'));cl.setAttribute('data-for',m.value);
        cl.innerHTML=cols.map(function(c,k){return '<label><input type="radio" name="color" value="'+esc(c[0])+'"'+(k?'':' checked')+' required><i style="display:block;width:100%;height:36px;background:'+esc(c[1])+';border:1px solid var(--line)"></i><b>'+esc(c[0])+'</b></label>'}).join('');
        sum();
      }
    };
    $$('[data-next-step]',rs).forEach(function(b){b.addEventListener('click',function(){var p=panes[cur];var bad=$$('input,select',p).filter(function(x){return !x.checkValidity()})[0];if(bad){bad.reportValidity();return}step(cur+1)})});
    $$('[data-prev-step]',rs).forEach(function(b){b.addEventListener('click',function(){step(cur-1)})});
    rs.addEventListener('change',sum);
    step(0,true);
  }

  /* ---------- Cookies (Ley Orgánica de Protección de Datos Personales) y analítica ---------- */
  function loadAnalytics(){
    var ga=B.getAttribute('data-ga'),gtm=B.getAttribute('data-gtm');
    window.dataLayer=window.dataLayer||[];
    if(gtm){window.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id='+encodeURIComponent(gtm);document.head.appendChild(s)}
    var ids=(ga||'').split(',').map(function(x){return x.trim()}).filter(Boolean);   /* admite varios ID de GA4 separados por coma */
    if(ids.length){var g=document.createElement('script');g.async=true;g.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(ids[0]);document.head.appendChild(g);
      window.gtag=function(){window.dataLayer.push(arguments)};window.gtag('js',new Date());ids.forEach(function(id){window.gtag('config',id,{anonymize_ip:true})})}
  }
  var ck=$('#cookie'),pref=store.get('oj-cookies');
  if(pref==='all')loadAnalytics();
  if(ck){
    if(!pref)ck.hidden=false;
    $$('[data-cookie]',ck).forEach(function(b){b.addEventListener('click',function(){
      var a=b.getAttribute('data-cookie'),det=$('[data-cookie-detail]',ck);
      if(a==='config'){det.hidden=false;b.textContent='Guardar';b.setAttribute('data-cookie','save');return}
      var v=(a==='accept'||(a==='save'&&$('#ck-analytics').checked))?'all':'necessary';
      store.set('oj-cookies',v);ck.hidden=true;if(v==='all')loadAnalytics();
    })});
    $$('[data-cookie-settings]').forEach(function(b){b.addEventListener('click',function(){ck.hidden=false;$('#ck-analytics').checked=store.get('oj-cookies')==='all';ckh()})});
    // Los botones flotantes suben mientras se ve el aviso de cookies
    var ckh=function(){document.documentElement.style.setProperty('--ckh',ck.hidden?'0px':ck.offsetHeight+'px')};
    ckh();addEventListener('resize',ckh);ck.addEventListener('click',function(){setTimeout(ckh,0)});
  }

  /* ---------- Botones flotantes: en pantallas táctiles el primer toque abre y el segundo entra ---------- */
  var fabs=$$('.fab'),fabBox=$('.fabs');
  // Aparecen después de bajar un poco (Martín, 2026-12-14)
  if(fabBox){var fabShow=function(){var on=scrollY>Math.min(320,innerHeight*.4);fabBox.classList.toggle('on',on);if(!on)fabs.forEach(function(x){x.classList.remove('open')})};fabShow();addEventListener('scroll',fabShow,{passive:true})}
  if(fabs.length){
    var ptr='mouse';
    fabs.forEach(function(f){
      f.addEventListener('pointerdown',function(e){ptr=e.pointerType});
      f.addEventListener('click',function(e){
        var touch=ptr==='touch'||ptr==='pen'||matchMedia('(hover: none)').matches;
        if(touch&&!f.classList.contains('open')){e.preventDefault();fabs.forEach(function(x){x.classList.toggle('open',x===f)})}
      })});
    document.addEventListener('click',function(e){if(!e.target.closest('.fab'))fabs.forEach(function(x){x.classList.remove('open')})});
  }

  /* ---------- Etiquetas de maqueta ---------- */
  var tg=$('#toggleTbd');
  if(tg){tg.addEventListener('click',function(){var c=B.classList.toggle('clean');tg.textContent=c?'Mostrar pendientes':'Ocultar pendientes'})}
})();

// Video del comercial: se carga YouTube solo al hacer clic (más rápido y sin cookies antes de tiempo)
document.querySelectorAll('.yt[data-yt]').forEach(function(box){
  var b = box.querySelector('.yt-play'); if(!b) return;
  b.addEventListener('click', function(){
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(box.dataset.yt) + '?autoplay=1&rel=0&playsinline=1';
    f.title = 'Comercial OMODA | JAECOO Ecuador';
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    f.referrerPolicy = 'strict-origin-when-cross-origin'; f.allowFullscreen = true;
    box.innerHTML = ''; box.style.backgroundImage = 'none'; box.appendChild(f); box.classList.add('on');
  });
});

// Visor 3D: se carga al hacer clic
document.querySelectorAll('.v3d-play').forEach(function(b){
  b.addEventListener('click', function(){
    var f = document.createElement('iframe');
    f.src = b.dataset.src; f.title = b.dataset.title || 'Visor 3D';
    f.allow = 'fullscreen; xr-spatial-tracking; gyroscope; accelerometer'; f.allowFullscreen = true;
    var box = b.parentNode; box.innerHTML = ''; box.appendChild(f); box.classList.add('on');
  });
});

/* Videos en bucle (Súper híbrido): se reproducen solo cuando están en pantalla; sin movimiento si el usuario lo pide */
(function () {
  var vids = document.querySelectorAll('video.loopv');
  if (!vids.length) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) { vids.forEach(function (v) { v.controls = true; }); return; }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () { v.controls = true; }); }
      else v.pause();
    });
  }, { threshold: 0.35 });
  vids.forEach(function (v) { io.observe(v); });
})();

/* ---------- Formularios de Power Apps (CRM de AYASA) ----------
   Mismo puente que la web anterior: el formulario avisa a la página con postMessage.
   resize = ajusta el alto · redirect = se envió (muestra «Gracias» en /thank-you, donde GTM cuenta la conversión)
   payment_redirect = solo Reservas: envía al usuario a la pasarela de pago (checkout). */
(function () {
  var ORIGIN = 'https://ayas-formweb-prd.powerappsportals.com';
  var PAY_HOSTS = ['checkout.ayasa.ec', 'checkout.omodajaecoo.ec'];
  var B = document.body, prod = B.classList.contains('prod');
  var TY = prod ? '/thank-you' : 'thank-you.html';
  var frames = [].slice.call(document.querySelectorAll('iframe[data-powerapps-form]'));

  /* Página /thank-you abierta directamente: válida solo si viene del formulario (como la web anterior) */
  if (B.classList.contains('ty-page')) {
    var t = null; try { t = sessionStorage.getItem('tyAccess'); sessionStorage.removeItem('tyAccess'); } catch (e) {}
    var fromForm = (document.referrer || '').indexOf('powerappsportals.com') > -1 || (t && Date.now() - parseInt(t, 10) < 15000);
    if (!fromForm) { if (prod) location.replace('/'); return; }
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: 'gtm.historyChange', 'gtm.newUrl': location.href, 'gtm.historyChangeSource': 'load' });  /* dispara las conversiones de GTM */
    return;
  }
  if (!frames.length) return;

  /* En iPhone/iPad, Reservas abre el formulario directo (antes lo hacía la etiqueta 31 de GTM) */
  var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var direct = frames.filter(function (f) { return f.getAttribute('data-ios-direct') === '1'; })[0];
  if (ios && direct) { location.replace(direct.src.split('?')[0] + location.search); return; }

  /* Pasa las UTM de la campaña al formulario (antes lo hacía la etiqueta 32 de GTM) */
  if (location.search.length > 1) frames.forEach(function (f) {
    f.src = f.src + (f.src.indexOf('?') > -1 ? '&' : '?') + location.search.slice(1);
  });

  function parse(d) {
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { return null; } }
    return d && typeof d === 'object' && !Array.isArray(d) ? d : null;
  }
  function frameOf(w) { for (var i = 0; i < frames.length; i++) if (frames[i].contentWindow === w) return frames[i]; return null; }
  function thanks() {
    try { sessionStorage.setItem('tyAccess', String(Date.now())); } catch (e) {}
    var src = location.pathname.replace(/^\/+/, '').replace(/\.html$/, '') || 'inicio';
    history.pushState({ ty: 1 }, '', TY + '?source=' + encodeURIComponent(src));   /* GTM lo ve como cambio de página */
    var ty = document.getElementById('ty-inline'), main = document.getElementById('main');
    if (ty && main) { [].forEach.call(main.children, function (el) { if (el !== ty) el.hidden = true; }); ty.hidden = false; }
    window.scrollTo(0, 0);
    window.addEventListener('popstate', function () { location.reload(); });
  }
  function pay(url, fields) {
    var u; try { u = new URL(url); } catch (e) { return; }
    if (u.protocol !== 'https:' || PAY_HOSTS.indexOf(u.hostname) < 0 || !fields || typeof fields !== 'object' || Array.isArray(fields)) return;
    var f = document.createElement('form'); f.method = 'POST'; f.action = u.href; f.acceptCharset = 'UTF-8'; f.style.display = 'none';
    Object.keys(fields).forEach(function (k) {
      var i = document.createElement('input'); i.type = 'hidden'; i.name = k; i.value = fields[k] == null ? '' : String(fields[k]); f.appendChild(i);
    });
    document.body.appendChild(f); f.submit();
  }
  window.addEventListener('message', function (ev) {
    if (ev.origin !== ORIGIN) return;
    var m = parse(ev.data); if (!m || typeof m.type !== 'string') return;
    var fr = frameOf(ev.source) || frames[0];
    if (m.type === 'resize') { var h = Number(m.height); if (isFinite(h) && h > 0) fr.style.height = h + 'px'; return; }
    if (m.type === 'redirect') { thanks(); return; }
    if (m.type === 'payment_redirect' && fr.getAttribute('data-payment') === '1' && typeof m.url === 'string') pay(m.url, m.fields);
  }, false);
})();
/* Alto de la cabecera (y aviso superior si se ve) para que los banners quepan en la primera pantalla */
(function(){var h=document.getElementById('hdr');if(!h)return;var n=document.querySelector('.notice');
function f(){var v=h.offsetHeight+(n&&!n.hidden&&n.offsetParent!==null?n.offsetHeight:0);document.documentElement.style.setProperty('--hdr',v+'px')}
f();addEventListener('resize',f);addEventListener('load',f);if(window.ResizeObserver){var ro=new ResizeObserver(f);ro.observe(h);if(n)ro.observe(n)}})();

/* Fotos ampliables (Martín 2026-12-21): visor propio, sin librerías. Usa el mismo archivo que ya cargó la página,
   así que no descarga nada extra. Grupos: cada galería, las tarjetas de Tecnología y la foto de Colores.
   Celular: deslizar a los lados = otra foto; deslizar hacia abajo o tocar fuera = cerrar. PC: flechas y Esc. */
(function(){
  var SEL='.gal>img.pic,#tecnologia .feat img.pic,.colors .stage>img.pic';
  var imgs=[].slice.call(document.querySelectorAll(SEL)).filter(function(i){return !i.closest('a,button')});
  if(!imgs.length)return;
  var box,pic,cap,cnt,prev,next,list=[],k=0,last=null,sx=0,sy=0,dx=0,dy=0,touching=false;
  function group(i){
    var g=i.closest('.gal,.feat,.stage');
    return [].slice.call(g.querySelectorAll('img.pic')).filter(function(x){return imgs.indexOf(x)>-1});
  }
  function build(){
    box=document.createElement('div');box.className='zv';box.hidden=true;
    box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Foto ampliada');
    box.innerHTML='<button type="button" class="zv-x">Cerrar</button>'+
      '<button type="button" class="zv-nav zv-prev" aria-label="Foto anterior"></button>'+
      '<figure class="zv-f"><img alt=""><figcaption><span class="zv-cap"></span><span class="zv-cnt"></span></figcaption></figure>'+
      '<button type="button" class="zv-nav zv-next" aria-label="Foto siguiente"></button>';
    document.body.appendChild(box);
    pic=box.querySelector('img');cap=box.querySelector('.zv-cap');cnt=box.querySelector('.zv-cnt');
    prev=box.querySelector('.zv-prev');next=box.querySelector('.zv-next');
    box.querySelector('.zv-x').addEventListener('click',close);
    prev.addEventListener('click',function(e){e.stopPropagation();go(k-1)});
    next.addEventListener('click',function(e){e.stopPropagation();go(k+1)});
    box.addEventListener('click',function(e){if(e.target===box||e.target.classList.contains('zv-f'))close()});
    box.addEventListener('touchstart',function(e){if(e.touches.length!==1)return;touching=true;sx=e.touches[0].clientX;sy=e.touches[0].clientY;dx=dy=0;pic.style.transition='none'},{passive:true});
    box.addEventListener('touchmove',function(e){if(!touching||e.touches.length!==1)return;dx=e.touches[0].clientX-sx;dy=e.touches[0].clientY-sy;
      if(Math.abs(dx)>Math.abs(dy))pic.style.transform='translateX('+dx+'px)';else if(dy>0){pic.style.transform='translateY('+dy+'px)';box.style.setProperty('--zo',Math.max(.3,1-dy/400))}},{passive:true});
    box.addEventListener('touchend',function(){if(!touching)return;touching=false;pic.style.transition='';pic.style.transform='';box.style.removeProperty('--zo');
      if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy))go(k+(dx<0?1:-1));else if(dy>90&&dy>Math.abs(dx))close()});
    document.addEventListener('keydown',function(e){if(box.hidden)return;
      if(e.key==='Escape')close();else if(e.key==='ArrowRight')go(k+1);else if(e.key==='ArrowLeft')go(k-1);
      else if(e.key==='Tab'){var f=[].slice.call(box.querySelectorAll('button')).filter(function(b){return !b.hidden}),a=f.indexOf(document.activeElement);
        if(e.shiftKey&&a<=0){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&a===f.length-1){e.preventDefault();f[0].focus()}}});
  }
  function go(n){
    if(!list.length)return;k=(n+list.length)%list.length;var s=list[k];
    pic.src=s.currentSrc||s.src;pic.alt=s.alt||'';cap.textContent=s.alt||'';
    var many=list.length>1;prev.hidden=next.hidden=!many;cnt.textContent=many?(k+1)+' / '+list.length:'';
    if(many){[list[(k+1)%list.length],list[(k-1+list.length)%list.length]].forEach(function(x){var p=new Image();p.src=x.currentSrc||x.src})}
  }
  function open(i){
    if(!box)build();
    list=group(i);if(i.closest('.stage')){var sh=i.closest('.stage').querySelector('.show');if(sh)i=sh}
    last=document.activeElement;go(list.indexOf(i));
    box.hidden=false;document.documentElement.classList.add('zv-on');
    box.querySelector('.zv-x').focus({preventScroll:true});
  }
  function close(){if(!box||box.hidden)return;box.hidden=true;document.documentElement.classList.remove('zv-on');if(last&&last.focus)last.focus({preventScroll:true})}
  imgs.forEach(function(i){
    i.classList.add('zv-t');i.tabIndex=0;i.setAttribute('role','button');
    i.setAttribute('aria-label','Ampliar foto'+(i.alt?': '+i.alt:''));
    i.addEventListener('click',function(){open(i)});
    i.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();open(i)}});
  });
})();

/* Botones flotantes en celular (revisión 2026-12-21): se apartan mientras la persona desplaza la página
   y cuando el pie está a la vista (el pie ya tiene WhatsApp y Promesas), para no tapar contenido ni enlaces */
(function(){
  var box=document.querySelector('.fabs'),ftr=document.querySelector('.ftr');if(!box)return;
  var mq=window.matchMedia('(max-width:700px)'),t=null;
  addEventListener('scroll',function(){if(!mq.matches)return;box.classList.add('away');clearTimeout(t);t=setTimeout(function(){box.classList.remove('away')},700)},{passive:true});
  if(ftr&&window.IntersectionObserver){new IntersectionObserver(function(es){es.forEach(function(e){box.classList.toggle('at-ftr',e.isIntersecting&&mq.matches)})},{rootMargin:'0px 0px -60px 0px'}).observe(ftr)}
})();

/* Navidad (Martín 2026-12-23): gorro de Santa en el logo y nieve suave. Se activa solo entre NAV_DESDE y NAV_HASTA
   (inclusive). Para apagarlo antes, cambiar NAV_HASTA a una fecha pasada. Sin nieve si el usuario pidió menos movimiento. */
(function(){
  var NAV_DESDE='2026-12-01',NAV_HASTA='2027-01-06';
  var d=new Date(),hoy=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  if(/[?&]navidad=0/.test(location.search)||hoy<NAV_DESDE||hoy>NAV_HASTA)return;
  document.documentElement.classList.add('navidad');
  if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  var c=document.createElement('canvas'),x=c.getContext('2d');if(!x)return;
  c.className='nieve';c.setAttribute('aria-hidden','true');document.body.appendChild(c);
  var W,H,R,F=[],run=true,last=0;
  function size(){R=Math.min(window.devicePixelRatio||1,2);W=innerWidth;H=innerHeight;c.width=W*R;c.height=H*R;x.setTransform(R,0,0,R,0,0);
    var n=Math.round(Math.min(110,Math.max(35,W*H/12000)));
    while(F.length<n)F.push(flake(true));F.length=n}
  function flake(any){var r=Math.random()*2.6+1.6;return{x:Math.random()*W,y:any?Math.random()*H:-6,r:r,v:r*.35+.25,s:Math.random()*6.28,w:Math.random()*.6+.2,
    col:Math.random()<.5?'255,255,255':'178,179,179',a:Math.random()*.35+.55}}
  function draw(t){if(!run)return;var dt=Math.min(50,t-(last||t));last=t;x.clearRect(0,0,W,H);
    for(var i=0;i<F.length;i++){var f=F[i];f.y+=f.v*dt/16;f.s+=.012*dt/16;f.x+=Math.sin(f.s)*f.w*dt/16;
      if(f.y>H+6||f.x<-10||f.x>W+10){F[i]=flake(false);continue}
      x.beginPath();x.arc(f.x,f.y,f.r,0,6.283);x.fillStyle='rgba('+f.col+','+f.a+')';x.fill()}
    requestAnimationFrame(draw)}
  size();addEventListener('resize',size);
  document.addEventListener('visibilitychange',function(){run=!document.hidden;if(run){last=0;requestAnimationFrame(draw)}});
  requestAnimationFrame(draw);
})();

/* Santa en trineo (Martín 2026-12-24): mismo período que la nieve (clase .navidad). Al tocarlo dice «ho ho ho»
   (voz sintetizada con Web Audio, sin archivo), avanza, pasa en grande sobre la imagen y vuelve a su lugar. */
(function(){
  if(!document.documentElement.classList.contains('navidad'))return;
  var logo=document.querySelector('.hdr .brandlink');if(!logo)return;
  var li=logo.querySelector('img'),SRC=li?new URL('../navidad/santa.svg',li.src).href:'/assets/img/navidad/santa.svg';
  var b=document.createElement('button');b.type='button';b.className='santa';b.setAttribute('aria-label','Santa Claus: tócalo');
  b.innerHTML='<img src="'+SRC+'" alt="" width="960" height="570">';var hdr=logo.closest('.hdr');hdr.appendChild(b);
  /* El trineo usa solo el espacio libre entre el logo y el menú (máx. 72 px); si no hay lugar, se oculta */
  function fit(){b.style.width='';b.hidden=false;var n=[].slice.call(document.querySelectorAll('.hdr .nav>*,.hdr .menu')).filter(function(x){return x.offsetParent});
    if(!n.length)return;var lr=(logo.querySelector('img')||logo).getBoundingClientRect().right,nl=Math.min.apply(null,n.map(function(x){return x.getBoundingClientRect().left}));
    var room=nl-lr-12,w=Math.min(b.getBoundingClientRect().width,room);if(w<34){b.hidden=true;return}b.style.width=w+'px';
    var lb=logo.getBoundingClientRect(),hb=hdr.getBoundingClientRect(),li2=logo.querySelector('img'),ib=li2?li2.getBoundingClientRect():lb;
    b.style.left=(ib.right-hb.left+1)+'px';b.style.top=(ib.top+ib.height/2-hb.top)+'px'}
  fit();addEventListener('resize',fit);addEventListener('load',fit);
  var ac=null;
  function ho(){
    try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume()}catch(e){return}
    var t0=ac.currentTime+.05,out=ac.createGain();out.gain.value=.9;out.connect(ac.destination);
    var comp=ac.createDynamicsCompressor();comp.connect(out);
    [0,.42,.84].forEach(function(o,k){
      var t=t0+o,len=k===2?.42:.3;
      /* «h»: soplo corto */
      var n=ac.createBufferSource(),buf=ac.createBuffer(1,ac.sampleRate*.12,ac.sampleRate),d=buf.getChannelData(0);
      for(var i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);
      n.buffer=buf;var nf=ac.createBiquadFilter();nf.type='bandpass';nf.frequency.value=1200;nf.Q.value=.8;
      var ng=ac.createGain();ng.gain.setValueAtTime(0,t);ng.gain.linearRampToValueAtTime(.25,t+.03);ng.gain.linearRampToValueAtTime(0,t+.1);
      n.connect(nf);nf.connect(ng);ng.connect(comp);n.start(t);n.stop(t+.12);
      /* «o»: voz grave con formantes de la vocal o */
      var v=ac.createOscillator();v.type='sawtooth';var f0=k===2?92:104;
      v.frequency.setValueAtTime(f0*1.12,t+.06);v.frequency.exponentialRampToValueAtTime(f0*.82,t+.06+len);
      var vib=ac.createOscillator(),vg=ac.createGain();vib.frequency.value=5.5;vg.gain.value=2.5;vib.connect(vg);vg.connect(v.frequency);
      var g=ac.createGain();g.gain.setValueAtTime(0,t+.05);g.gain.linearRampToValueAtTime(.55,t+.1);g.gain.setValueAtTime(.5,t+.04+len*.6);g.gain.exponentialRampToValueAtTime(.001,t+.08+len);
      [[480,7,1],[820,9,.55],[2600,12,.12]].forEach(function(F){var bp=ac.createBiquadFilter();bp.type='bandpass';bp.frequency.value=F[0];bp.Q.value=F[1];var fg=ac.createGain();fg.gain.value=F[2]*3;v.connect(bp);bp.connect(fg);fg.connect(g)});
      g.connect(comp);v.start(t+.05);vib.start(t+.05);v.stop(t+.12+len);vib.stop(t+.12+len);
    });
  }
  /* Voz real (archivo de audio). Si el archivo no está, no suena nada (la voz sintetizada ho() quedó como respaldo sin uso). */
  var AUD=li?new URL('../../audio/santa-hohoho.mp3',li.src).href:'/assets/audio/santa-hohoho.mp3',snd=null;
  function voz(){try{snd=snd||new Audio(AUD);snd.currentTime=0;var pr=snd.play();if(pr&&pr.catch)pr.catch(function(){})}catch(e){}}
  var busy=false;
  b.addEventListener('click',function(){
    if(busy)return;busy=true;voz();
    var r=b.getBoundingClientRect(),vw=innerWidth,vh=innerHeight;
    if(!document.body.animate){busy=false;return}
    var f=document.createElement('img');f.src=SRC;f.alt='';f.className='santa-vuelo';
    f.style.left=r.left+'px';f.style.top=r.top+'px';f.style.width=r.width+'px';document.body.appendChild(f);b.classList.add('vuela');
    var big=Math.min(vw*.62,560)/r.width,h=r.height,
        cx=vw*.5-r.width*big/2-r.left,cy=Math.max(vh*.42,160)-h*big/2-r.top,
        T=function(x,y,s,a){return 'translate('+x+'px,'+y+'px) scale('+s+') rotate('+(a||0)+'deg)'};
    var an=f.animate([
      {transform:T(0,0,1),offset:0},
      {transform:T(6,-10,1.1,-6),offset:.1},
      {transform:T(cx+vw*.18,cy-vh*.08,big*.8,-4),offset:.38,easing:'ease-in-out'},
      {transform:T(cx,cy,big,3),offset:.55,easing:'ease-in-out'},
      {transform:T(-r.left-r.width*big-60,cy+vh*.06,big,6),offset:.76,opacity:1},
      {transform:T(-r.left-r.width*big-60,cy,big,0),offset:.77,opacity:0},
      {transform:T(vw-r.left+40,-r.top-h*2,1.6,0),offset:.78,opacity:0},
      {transform:T(vw-r.left+20,-r.top-h*2,1.6,-8),offset:.8,opacity:1},
      {transform:T(0,0,1,0),offset:1,opacity:1,easing:'ease-out'}
    ],{duration:5600,easing:'ease-in-out'});
    var end=function(){f.remove();b.classList.remove('vuela');busy=false};
    an.onfinish=end;an.oncancel=end;
  });
})();
