/* ============================================================
   禾安四季 V2 · boot.js（路由 G7 / 渲染 / 事件委托 / 跨标签同步 / 计时器）
   V2-P0：新增 /about /nav /addresses /address/edit 四路由；地址簿需登录
   ============================================================ */
(function(global){
'use strict';
var C=global.Core, U=global.UI, V=global.Views, A=global.Actions, D=global.Debug;
global.VSTATE={qty:1,codeFails:0,cartNotice:[]};
global.genIdem=function(){ return 'IDEM'+Date.now().toString(36)+Math.random().toString(36).slice(2,8); };
global.LEGAL=global.LEGAL||{};
var isStaffMode=/(?:^|[?&])mode=staff(?:&|$)/.test(location.search);
var tickTimer=null;
var LS_THEME='hasj.v2.theme';

/* ---------- 主题：跟随系统 / 浅色 / 深色（听湖的夜晚） ---------- */
global.getTheme=function(){
  try{ var v=localStorage.getItem(LS_THEME); return (v==='light'||v==='dark'||v==='auto')?v:'auto'; }catch(e){ return 'auto'; }
};
global.applyTheme=function(){
  var t=global.getTheme(), root=document.documentElement;
  if(t==='light') root.setAttribute('data-theme','light');
  else if(t==='dark') root.setAttribute('data-theme','dark');
  else root.removeAttribute('data-theme'); // auto：交给 CSS prefers-color-scheme
};
global.setTheme=function(t){
  try{ localStorage.setItem(LS_THEME,t); }catch(e){}
  global.applyTheme(); global.render();
};
// 尽早应用，避免首帧白闪（在 render 之前）
global.applyTheme();

/* ---------- 路由解析 ---------- */
function parseHash(){
  var h=location.hash.slice(1)||'/home';
  var qi=h.indexOf('?');
  var path=qi<0?h:h.slice(0,qi), qs=qi<0?'':h.slice(qi+1);
  var q={}; qs.split('&').forEach(function(p){ if(!p)return; var kv=p.split('='); q[decodeURIComponent(kv[0])]=decodeURIComponent(kv[1]||''); });
  return {path:path,q:q};
}
var CUSTOMER_ROUTES=[
  /^\/home$/,/^\/play$/,/^\/play\/[^/]+$/,/^\/activities$/,/^\/activity\/[^/]+$/,/^\/checkout\/activity$/,
  /^\/farm$/,/^\/farm\/(boxes|fresh|gift)$/,/^\/farm\/about$/,/^\/reports$/,/^\/report\/[^/]+$/,/^\/intro\/(play|farm)$/,/^\/logs$/,/^\/log\/[^/]+$/,/^\/box\/[^/]+$/,/^\/cart$/,
  /^\/checkout\/box$/,/^\/card-product$/,/^\/checkout\/card$/,/^\/orders$/,
  /^\/order\/[^/]+$/,/^\/order\/[^/]+\/pay$/,/^\/order\/[^/]+\/success$/,
  /^\/card\/[^/]+$/,/^\/card\/[^/]+\/code$/,/^\/me$/,/^\/service$/,/^\/settings$/,/^\/legal\/[^/]+$/,
  /* V2-P0 */
  /^\/about$/,/^\/nav$/,/^\/addresses$/,/^\/address\/edit$/,
  /* V2-P1 */
  /^\/goods\/[^/]+$/,/^\/checkout\/retail$/,
  /* V2-P2 */
  /^\/space\/[^/]+$/,/^\/dining\/[^/]+$/,/^\/drink\/[^/]+$/,/^\/checkout\/space$/,/^\/checkout\/dining$/,/^\/checkout\/drink$/,
  /* V2-P3 */
  /^\/subscribe$/,/^\/checkout\/subscription$/,/^\/subscription$/,/^\/subscription\/refund$/,
  /* v775 人均账本 */
  /^\/budget$/,
  /* v777 农场引流承接页（线下场景码兜底落点） */
  /^\/farm-trail$/
];
var STAFF_ROUTES=[/^\/staff\/login$/,/^\/staff$/,/^\/staff\/records$/];
function isKnownCustomer(path){ return CUSTOMER_ROUTES.some(function(r){return r.test(path);}); }
function isKnownStaff(path){ return STAFF_ROUTES.some(function(r){return r.test(path);}); }

function needsLogin(path){
  return /^\/checkout\//.test(path)||/^\/orders/.test(path)||/^\/order\//.test(path)||/^\/card\/[^/]+/.test(path)
    ||/^\/addresses/.test(path)||/^\/address\/edit/.test(path); // V2：地址簿为个人数据
}

/* ---------- 渲染 ---------- */
function route(){
  var r=parseHash(), path=r.path, q=r.q;
  // 店员端模式分流
  if(isStaffMode){
    if(!isKnownStaff(path)){ location.replace(location.pathname+location.search+'#/staff'); return null; }
    // 会话校验
    var exp=sessionStorage.getItem('hasj.v2.staff');
    if(path!=='/staff/login' && (!exp || C.parseISO(exp)<C.now())){ location.replace(location.pathname+location.search+'#/staff/login'); return null; }
    if(path==='/staff/login') return V.staffLogin();
    if(path==='/staff/records') return V.staffRecords();
    return V.staff(q);
  }
  // 顾客端：已下线/未知路由静默跳首页
  if(!isKnownCustomer(path)){ location.replace('#/home'); return null; }
  // V2：地址编辑草稿仅在本页存活，离开即清
  if(path!=='/address/edit'){ global.VSTATE.addrDraft=null; global.VSTATE.addrLoc=null; }
  // 登录校验
  if(needsLogin(path) && !global.curUser()){
    global.needLoginRoute='#'+location.hash.slice(1);
    setTimeout(function(){ A.openLogin(); },30);
    location.replace('#/me');
    return null;
  }
  var html='';
  if(path==='/home') html=V.home(q);
  else if(path==='/play') html=V.play(q);
  else if(path==='/activities') html=V.activities(q);
  else if(/^\/play\/([^/]+)$/.test(path)) html=V.playSection(path.split('/')[2]);
  else if(/^\/activity\/([^/]+)$/.test(path)) html=V.activity(path.split('/')[2],q);
  else if(path==='/checkout/activity') html=V.checkoutActivity();
  else if(path==='/order/([^/]+)/pay'){ /* handled below */ }
  if(path==='/farm') html=V.farm(q);
  else if(/^\/farm\/(boxes|fresh|gift)$/.test(path)) html=V.farmSection(path.split('/')[2],q);
  else if(path==='/farm/about') html=V.farmAbout();
  else if(path==='/farm-trail') html=V.farmTrail();
  else if(/^\/intro\/(play|farm)$/.test(path)) html=V.intro(path.split('/')[2]);
  else if(path==='/reports') html=V.reports();
  else if(/^\/report\/([^/]+)$/.test(path)) html=V.report(path.split('/')[2]);
  else if(path==='/logs') html=V.logs();
  else if(/^\/log\/([^/]+)$/.test(path)) html=V.log(path.split('/')[2]);
  else if(/^\/box\/([^/]+)$/.test(path)) html=V.box(path.split('/')[2]);
  else if(path==='/cart') html=V.cart();
  else if(path==='/checkout/box') html=V.checkoutBox();
  else if(path==='/card-product') html=V.cardProduct();
  else if(path==='/checkout/card') html=V.checkoutCard();
  else if(path==='/orders') html=V.orders(q);
  else if(/^\/order\/([^/]+)\/success$/.test(path)) html=V.result();
  else if(/^\/order\/([^/]+)\/pay$/.test(path)) html=V.order(path.split('/')[2]);
  else if(/^\/order\/([^/]+)$/.test(path)) html=V.order(path.split('/')[2]);
  else if(/^\/card\/([^/]+)\/code$/.test(path)) html=V.cardCode(path.split('/')[2]);
  else if(/^\/card\/([^/]+)$/.test(path)) html=V.card(path.split('/')[2]);
  else if(path==='/me') html=V.me();
  else if(path==='/service') html=V.service();
  else if(path==='/settings') html=V.settings();
  else if(/^\/legal\/([^/]+)$/.test(path)) html=V.legal(path.split('/')[2]);
  /* V2-P0 */
  else if(path==='/about') html=V.about();
  else if(path==='/budget') html=V.budget(q);
  else if(path==='/nav') html=V.navPage();
  else if(path==='/addresses') html=V.addresses();
  else if(path==='/address/edit') html=V.addressEdit(q);
  /* V2-P1 */
  else if(/^\/goods\/([^/]+)$/.test(path)) html=V.goods(path.split('/')[2]);
  else if(path==='/checkout/retail') html=V.checkoutRetail();
  /* V2-P2 */
  else if(/^\/space\/([^/]+)$/.test(path)) html=V.space(path.split('/')[2]);
  else if(/^\/dining\/([^/]+)$/.test(path)) html=V.dining(path.split('/')[2]);
  else if(/^\/drink\/([^/]+)$/.test(path)) html=V.drink(path.split('/')[2]);
  else if(path==='/checkout/space') html=V.checkoutSpace();
  else if(path==='/checkout/dining') html=V.checkoutDining();
  else if(path==='/checkout/drink') html=V.checkoutDrink();
  /* V2-P3 */
  else if(path==='/subscribe') html=V.subscribe(q);
  else if(path==='/checkout/subscription') html=V.checkoutSubscription();
  else if(path==='/subscription') html=V.mySub();
  else if(path==='/subscription/refund') html=V.subRefund();
  return html;
}

/* 首帧骨架屏：与真实首页结构对齐（安静图→节奏条→价格卡→按钮），内容就绪后平滑切换 */
function skeletonHTML(){
  return '<div class="skeleton" aria-hidden="true" data-skeleton="1">'+
    '<div class="sk-block sk-hero"></div>'+
    '<div class="sk-anchor"></div>'+
    '<div class="sk-line w40"></div>'+
    '<div class="sk-card"></div><div class="sk-btn"></div>'+
    '<div class="sk-card"></div><div class="sk-btn"></div>'+
    '</div>';
}
/* v73：全站右下角悬浮客服入口已移除。联系方式（公众号/客服号二维码 + 电话）
   统一收拢到「我的 → 联系客服」，用户端不再有全局悬浮客服按钮。 */
/* v69-②「先构建、后挂载」升级为 DOMParser + DocumentFragment：
   1) DOMParser.parseFromString 在【完全离屏】的独立 document 里一次性解析完整 HTML，
      该 document 不在渲染树、不加载图片、不触发布局，浏览器绝不会把中间态上屏；
   2) 把解析出的 body.childNodes 逐个搬入孤儿 DocumentFragment（appendChild 会自动从源文档移走节点）；
   3) app.replaceChildren(frag) 一次性原子挂载——旧节点移除与新节点挂入在同一帧完成，
      不存在「旧的已销毁、新的还没上屏」的空白帧。比 innerHTML= 在低端 WebView 上更稳。 */
var _htmlParser=new DOMParser();
/* v71-iOS①：底部 fixed 元素提升出滚动容器。
   .tabbar / .debug-fab 原本生成在 #app 内（即 #app-scroll 滚动容器内），
   iOS WKWebView 中 position:fixed 嵌在 overflow 滚动容器里会失效/跟随滚动 → 底部按钮不吸底。
   这里在挂载前把它们拆到 body 层的 #app-fixed，直接相对视口定位；安卓行为不变。
   v73：悬浮客服 FAB 已移除，不再参与提升。 */
var FIXED_SEL=/(^|\s)(tabbar|debug-fab)(\s|$)/;
/* v72-iOS③：图片元素复用，消除「点击按钮后页面图片闪跳一下」。
   根因：全量 replaceChildren 会销毁所有 <img> 并重建；图片带 decoding="async"，
   iOS WKWebView 对新建 img 即使命中 HTTP 缓存也要重新异步解码，空白→上屏之间出现闪跳。
   解法：挂载前把旧 DOM 中【已解码完成】的 img（complete && naturalWidth>0）按 src 建池，
   新 DOM 中同 src 的 img 用旧节点顶替（把新节点属性同步过去），复用内存位图、零重新解码。
   src 不同的图片（如切换 SKU 换图）不复用，仍走正常加载。 */
function reuseImgs(app,frag){
  var pool={},used=0;
  var old=app.querySelectorAll('img[src]');
  for(var i=0;i<old.length;i++){
    var im=old[i];
    if(im.complete && im.naturalWidth>0){
      var k=im.getAttribute('src');
      (pool[k]||(pool[k]=[])).push(im);
    }
  }
  var fresh=frag.querySelectorAll('img[src]');
  if(!fresh.length) return;
  var swaps=[];
  for(var j=0;j<fresh.length;j++){
    var ni=fresh[j],arr=pool[ni.getAttribute('src')];
    if(arr&&arr.length){
      var oi=arr.shift();
      // 把新节点的属性同步到旧节点（class/alt/style/loading/decoding/onerror 等）
      var at=ni.attributes;
      for(var a=0;a<at.length;a++){
        var nm=at[a].name;
        try{ if(oi.getAttribute(nm)!==at[a].value) oi.setAttribute(nm,at[a].value); }catch(e){}
      }
      swaps.push([ni,oi]); used++;
    }
  }
  for(var s=0;s<swaps.length;s++){
    var ni2=swaps[s][0],oi2=swaps[s][1];
    if(ni2.parentNode) ni2.parentNode.replaceChild(oi2,ni2);
  }
  if(used) global.VSTATE.imgReused=used;
}
function mountApp(app,htmlStr){
  var doc=_htmlParser.parseFromString(htmlStr,'text/html');
  var frag=document.createDocumentFragment();
  var fixedFrag=document.createDocumentFragment();
  var kids=doc.body.childNodes;
  while(kids.length){
    var node=kids[0];
    if(node.nodeType===1 && FIXED_SEL.test(node.className||'')) fixedFrag.appendChild(node);
    else frag.appendChild(node);
  }
  // v72：在原子挂载前完成同 src 图片复用（旧节点仍在 app 内，可直接搬运）
  try{ reuseImgs(app,frag); }catch(e){}
  if(app.replaceChildren) app.replaceChildren(frag);
  else { app.textContent=''; app.appendChild(frag); }
  var fx=document.getElementById('app-fixed');
  if(fx){
    if(fx.replaceChildren) fx.replaceChildren(fixedFrag);
    else { fx.textContent=''; fx.appendChild(fixedFrag); }
  }
}
var firstPaintDone=false;
global.render=function(){
  // toast 由路由切换（hashchange）与显式调用管理；render 不清除，避免"点击→toast→render清掉"丢失反馈
  // v65：记录渲染前的滚动位置。全量替换 #app.innerHTML 会触发浏览器滚动锚定/焦点回落，
  // 某些设备（尤其移动端 WebView）会把页面滚到别处。渲染后强制恢复到原位置，
  // 从根本上保证"数量/日期等同页操作"绝不跳位。路由切换的归零由 scrollAfterRoute 在 render 之后覆盖。
  // 路由切换（hashchange）由 scrollAfterRoute 统一归零/定位，render 不恢复位置；
  // 同页重渲染（数量/日期/倒计时等）才恢复 keepY 防跳位。
  var keepScroll=!global.VSTATE.routeChanging;
  var keepY=scroller().scrollTop;
  /* v71-iOS②：同页重渲染（数量/日期/场次等）前，让非输入类焦点元素失焦。
     iOS WebKit 在 DOM 替换移除 activeElement 时会自动把该元素滚回可见区（焦点滚动），
     覆盖 keepY 恢复 → 表现为「一按数量/日期就跳到页面中间」。blur 后该机制不再触发。
     输入框/文本域保留焦点，避免打断正在填写的表单。 */
  var ae=document.activeElement;
  if(keepScroll && ae && ae!==document.body && ae.blur &&
     !/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName||'')) ae.blur();
  var html=route();
  if(html===null) return;
  var app=document.getElementById('app');
  // v68：改为「先构建、后挂载」——离屏 template 解析完整 HTML，再原子替换，消除中间空白帧。
  // 仍保持同步挂载（不引入异步），故 hashchange 回调里 render 完成后滚动控制依然可靠。
  mountApp(app,D.bannerHTML()+html+D.fabHTML());
  if(keepScroll){
    // v68：改用滚动容器 scrollTop（合成层开销低于 window.scrollTo），保留同帧+rAF 双次恢复防跳位。
    var sc=scroller();
    if(sc.scrollTop!==keepY) sc.scrollTop=keepY;
    // v71：WebKit 的焦点/锚点调整可能晚一帧，补到双 rAF 再确认一次
    requestAnimationFrame(function(){ requestAnimationFrame(function(){
      if(sc.scrollTop!==keepY) sc.scrollTop=keepY;
    }); });
  }
  // 记录来源 tab
  var seg=(parseHash().path.split('/')[1]||'home');
  if(['home','play','farm','me'].indexOf(seg)>=0) global.VSTATE.originTab=seg;
  // 收银台面板
  var pr=parseHash();
  if(/^\/order\/([^/]+)\/pay$/.test(pr.path)){
    var oid=pr.path.split('/')[2];
    setTimeout(function(){ A.openPay(oid); },40);
  }
  startTicks();
  initCarousels();
  // 刷新保留：确认订单草稿字段已在 VSTATE；详情场次/人数靠 URL/VSTATE
};
/* v60 头图轮播：滚动同步指示点 + 4.5s 自动翻页（用户手动滑动后暂停 8s）。仅操作当前 DOM，不碰内核。 */
var hcTimer=null, hcPauseUntil=0;
function initCarousels(){
  if(hcTimer){ clearInterval(hcTimer); hcTimer=null; }
  var carousels=document.querySelectorAll('.hero-carousel');
  if(!carousels.length) return;
  carousels.forEach(function(hc){
    var track=hc.querySelector('.hc-track'); if(!track) return;
    var dots=hc.querySelectorAll('.hc-dot'), cnt=hc.querySelector('[data-hc-count]');
    var sceneTabs=(hc.parentElement&&hc.parentElement.classList.contains('hc-narrative-wrap'))
      ? hc.parentElement.querySelectorAll('.hc-scene-tab') : hc.querySelectorAll('.hc-scene-tab'); // v777 三幕索引条（兄弟层）
    // v784 导航合并：有叙事时圆点已移除，幕数改从 sceneTabs 取；无叙事轮播仍用 dots
    var n=sceneTabs.length||dots.length; if(!n) return;
    var sync=function(){
      var i=Math.round(track.scrollLeft/(track.clientWidth||1));
      if(i<0)i=0; if(i>=n)i=n-1;
      dots.forEach(function(d,k){ d.classList.toggle('on',k===i); });
      sceneTabs.forEach(function(t,k){ t.classList.toggle('on',k===i); if(k===i)t.setAttribute('aria-current','true'); else t.removeAttribute('aria-current'); });
      if(cnt) cnt.textContent=(i+1)+'/'+n;
    };
    track.addEventListener('scroll',function(){
      hcPauseUntil=Date.now()+8000;
      clearTimeout(hc._st); hc._st=setTimeout(sync,60);
    },{passive:true});
    hc._go=function(i){ if(track.scrollTo) track.scrollTo({left:i*track.clientWidth,behavior:'smooth'}); };
    dots.forEach(function(d,k){ d.style.pointerEvents='none'; }); // 指示点仅作指示，滑动翻页
    sceneTabs.forEach(function(t,k){ // v777 索引条点击切到对应幕，并暂停自动翻页
      t.addEventListener('click',function(){ hcPauseUntil=Date.now()+8000; hc._go(k); });
    });
    sync();
  });
  hcTimer=setInterval(function(){
    if(Date.now()<hcPauseUntil) return;
    document.querySelectorAll('.hero-carousel').forEach(function(hc){
      var track=hc.querySelector('.hc-track'); if(!track) return;
      // v784 导航合并：幕数优先取 sceneTabs（叙事轮播），回退 dots（普通轮播）
      var sceneTs=(hc.parentElement&&hc.parentElement.classList.contains('hc-narrative-wrap'))
        ? hc.parentElement.querySelectorAll('.hc-scene-tab') : hc.querySelectorAll('.hc-scene-tab');
      var n=sceneTs.length||hc.querySelectorAll('.hc-dot').length; if(n<2) return;
      var i=Math.round(track.scrollLeft/(track.clientWidth||1));
      var next=(i+1)%n;
      if(track.scrollTo) track.scrollTo({left:next*track.clientWidth,behavior:'smooth'});
    });
  },4500);
}

/* ---------- 计时器：倒计时、动态码、状态刷新 ---------- */
function startTicks(){
  if(tickTimer) clearInterval(tickTimer);
  tickTimer=setInterval(function(){
    var need=false;
    document.querySelectorAll('[data-countdown]').forEach(function(el){
      var o=C.getState().orders.find(function(x){return x.orderNo===el.dataset.countdown;});
      if(o){
        var left=Math.max(0,C.parseISO(o.expiresAt)-C.now());
        el.textContent=String(Math.floor(left/60000)).padStart(2,'0')+':'+String(Math.floor(left/1000)%60).padStart(2,'0');
      }
    });
    if(document.getElementById('dyncode')){
      var card=document.getElementById('dyncode').dataset.card;
      document.getElementById('dyncode').textContent=V.fmtCode8(C.dynamicCode(C.getState(),card));
      var slice=(C.now()/30000)%1; var prog=document.getElementById('codeprog');
      if(prog) prog.style.width=(100-slice*100)+'%';
      var sec=document.getElementById('codesec'); if(sec) sec.textContent=Math.ceil(30-slice*30);
      need=true;
    }
    // 时间驱动流转变化则刷新
    var before=C.getState().version; C.reconcile(); var after=C.getState().version;
    if(after!==before) global.render();
  },1000);
}

/* ============================================================
   v67 路由：hashchange 单一驱动源（vanilla SPA 的 RouterLink 等价实现）
   ------------------------------------------------------------
   背景：Hash 路由（#/xxx），静态托管、固定分享链接、sharecode 在 ?query 中。
   根因（v66 致命缺陷）：v66 用 history.pushState 改 hash —— pushState 【不会】触发
     hashchange，视图切换完全依赖手动调 Router._render()；一旦该调用被跳过（catch 降级
     分支 return、渲染竞态、异常），就出现「URL 变了但页面停在全首页」= 路由死了。
   重构原则（本版）：
     ① 唯一驱动源 = hashchange。任何 hash 变化（点击 / 前进 / 后退 / 直接改地址栏）
        都必然触发 hashchange，回调里同步 render() + 控制滚动。路由绝不会「死」。
     ② 导航只做一件事：设置 location.hash（必然触发 hashchange）。绝不手动 render，
        也绝不用 pushState —— 消除「手动调用失效」这一整类故障。
     ③ 全站无原生 <a href="#/...">，统一 data-nav + 全局 preventDefault + 程序化导航。
     ④ 进入新页瞬时滚顶（v70 去掉 smooth，iOS 上动画会与位置恢复互相打断）；
        后退/前进从 history.state 恢复
        scrollY；同页重渲染（数量/日期等）不经过路由，位置由 render 内 keepY 保持。
     ============================================================ */
var Router={
  _lastGo:0,
  _lastGoTarget:'',
  _norm:function(h){
    h=String(h==null?'#/home':h);
    if(h.charAt(0)!=='#') h='#'+h;          // 容忍传入 '/farm'
    if(h==='#'||h==='#/') h='#/home';
    return h;
  },
  _shareQuery:function(){
    // sharecode 位于 ?query：优先当前地址，回退到会话快照，确保任何跳转都不丢归因
    var q=location.search||'';
    if(!q){ try{ q=sessionStorage.getItem('hasj.v2.shareQuery')||''; }catch(e){} }
    return q||'';
  },
  captureShare:function(){
    try{ if(location.search) sessionStorage.setItem('hasj.v2.shareQuery',location.search); }catch(e){}
  },
  go:function(h,opts){
    opts=opts||{};
    var target=Router._norm(h);
    if(opts.throttle!==false){
      var now=Date.now();
      // 300ms 节流：仅拦截「重复跳向同一目标」的连点，不误伤登录→结算等连续异目标跳转
      if(target===Router._lastGoTarget && now-Router._lastGo<300) return;
      Router._lastGo=now; Router._lastGoTarget=target;
    }
    if(target===location.hash){
      // v70-iOS④：再次点击当前页/Tab 改为瞬时回顶。原 smooth 是跨帧动画，iOS 上会与
      // DOM 挂载后的位置恢复互相打断，表现为上下跳动；瞬时赋值无此问题，也不新增历史。
      requestAnimationFrame(function(){ scroller().scrollTop=0; });
      return;
    }
    // 记录离开当前页前的滚动位置（供后退恢复）。replaceState 不改变 URL、不触发 hashchange。
    try{ history.replaceState(Object.assign({},history.state||{},{hasj:1,scrollY:scroller().scrollTop}),''); }catch(e){}
    // 关键：直接设置 location.hash —— 必然触发 hashchange，由唯一驱动源完成渲染。
    // sharecode 在 location.search 中，改 hash 不丢归因。绝不手动 render。
    var base=location.pathname+Router._shareQuery();
    location.href=base+target;
  },
  replace:function(h){
    var target=Router._norm(h);
    var url=location.pathname+Router._shareQuery()+target;
    // replace 用 replaceState 改写当前历史条目后，若 hash 变化需手动补一次渲染
    // （replaceState 不触发 hashchange）；这是唯一保留的手动渲染路径，且无异步、必达。
    try{ history.replaceState({hasj:1,scrollY:0},'',url); }
    catch(e){ location.replace(url); return; }
    Router._render('top');
  },
  back:function(){
    if(history.length>1) history.back();
    else Router.go('#/home',{throttle:false});
  },
  _render:function(mode,y){
    if(U.closeAllLayers) U.closeAllLayers();
    if(U.clearToast) U.clearToast();
    global.VSTATE.routeChanging=true;
    try{ global.render(); }
    finally{ global.VSTATE.routeChanging=false; }
    scrollAfterRoute(mode,y);
  }
};
global.Router=Router;
Router.captureShare();

/* 全局拦截所有 data-nav 链接：preventDefault 阻止任何原生片段行为，交 Router 程序化导航。
   等价于 Vue <RouterLink>；带 data-act 的链接（如 legalLink）也走这里统一导航。 */
document.addEventListener('click',function(e){
  var a=e.target&&e.target.closest&&e.target.closest('a[data-nav]');
  if(a && !a.target && !e.defaultPrevented &&
     !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && (e.button==null||e.button===0)){
    e.preventDefault();
    Router.go(a.getAttribute('data-nav'));
    return;
  }
  if(D.isDebug() && e.target.closest && e.target.closest('[data-act^="dbg"]')){ D.handle(e); return; }
  if(U.closeAllLayers && e.target.classList && e.target.classList.contains('v1-mask')){ /* handled in ui */ }
  A.handle(e);
},false);
// v66 P1.6：iOS 软键盘弹出时，聚焦输入框滚动到视口中部，避免被键盘遮挡
document.addEventListener('focusin',function(e){
  var t=e.target;
  if(!t || !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName||'')) return;
  // v70-iOS③：弹层内输入框由弹层自身滚动，不去动背景容器
  if(t.closest && t.closest('.v1-mask,.sheet,.lb-mask')) return;
  setTimeout(function(){ scrollToInContainer(t,true); },120);
},false);
// 确认订单字段实时保存
document.addEventListener('input',function(e){
  var f=e.target.dataset&&e.target.dataset.field;
  if(f&&global.VSTATE.checkout){ global.VSTATE.checkout[f]=e.target.value; if(f==='remark'){var c=document.querySelector('[data-counter="remark"]');if(c)c.textContent=e.target.value.length+'/50';} }
  var lf=e.target.dataset&&e.target.dataset.login;
  // v775：账本人数滑块动态测算（纯DOM更新，不碰交易）
  if(e.target.dataset&&e.target.dataset.act==='budgetCalc'&&global.Actions&&global.Actions.budgetCalc){
    global.Actions.budgetCalc(e.target);
  }
},false);
// 手机号/验证码只允许数字
/* v69-③：路由切换后的滚动定位，与 DOM 变更【双重解耦】。
   根因：iOS WKWebView / 安卓 X5 对「window 根滚动 + 同帧 DOM 全量替换」存在合成层闪白缺陷。
   双重解法：
     (a) 滚动源从 window 迁到独立容器 #app-scroll（overflow-y:auto），DOM 替换不再触碰根滚动层；
     (b) 滚动动作用 requestAnimationFrame 推到下一帧（布局/绘制完成后），避免与挂载同任务。
   - mode='restore'（后退/前进）：恢复离开时的 scrollTop（savedPosition）。
   - 否则（新页导航）：瞬时滚顶（v70 去掉 smooth，避免 iOS 上动画与位置恢复互相打断）。
   - 两种明确意图例外：VSTATE.scrollAnchor / VSTATE.scrollCode，滚到指定锚点。
   - 同页重渲染（数量/日期/倒计时/storage/setTheme）不经过路由，位置由 render 内 keepY 保持。 */
function scroller(){ return document.getElementById('app-scroll')||document.scrollingElement||document.documentElement||document.body; }
/* v70-iOS③：容器内精确滚动，替代 scrollIntoView。
   scrollIntoView 会滚动【所有可滚动祖先】；iOS WebKit 下即使 html,body{overflow:hidden}
   仍可能滚动根容器，整页跳走；behavior:'smooth' 还会与 DOM 全量替换/合成层刷新打架。
   本函数只滚动离元素最近的那个可滚动祖先（正常页面即 #app-scroll），整数瞬时赋值，
   不跨帧、不碰根容器。安卓 Blink 无此缺陷，但同样受益于更可控的定位。 */
function scrollToInContainer(el,center){
  if(!el) return;
  var sc=null,p=el.parentElement;
  while(p && p!==document.body){
    try{
      var st=getComputedStyle(p);
      if(/(auto|scroll)/.test(st.overflowY) && p.scrollHeight>p.clientHeight+2){ sc=p; break; }
    }catch(e){}
    p=p.parentElement;
  }
  if(!sc) sc=scroller();
  if(!sc || typeof sc.scrollTop!=='number') return;
  var er=el.getBoundingClientRect(), sr=sc.getBoundingClientRect();
  var top=er.top-sr.top+sc.scrollTop;
  top-=center ? (sc.clientHeight-er.height)/2 : 12;
  try{ sc.scrollTop=Math.max(0,Math.round(top)); }catch(e){}
}
function scrollAfterRoute(mode,y){
  var want=null;
  if(global.VSTATE.scrollAnchor){ want='#'+global.VSTATE.scrollAnchor; global.VSTATE.scrollAnchor=null; }
  else if(global.VSTATE.scrollCode){ want='.code-num'; global.VSTATE.scrollCode=false; }
  if(want){
    requestAnimationFrame(function(){ requestAnimationFrame(function(){
      var el=document.querySelector(want);
      if(el) scrollToInContainer(el,true);
      else scroller().scrollTop=0;
    }); });
  }else if(mode==='restore'){
    requestAnimationFrame(function(){ try{ scroller().scrollTop=(y||0); }catch(e){ scroller().scrollTop=0; } });
  }else{
    // v70-iOS④：进入新页面瞬时滚顶。原 smooth 是跨帧动画，与 v69 的双 rAF 位置恢复
    // 在 iOS 上互相打断造成跳动；瞬时赋值既消除跳动，也保留「挂载后下一帧」的解耦。
    requestAnimationFrame(function(){ scroller().scrollTop=0; });
  }
}

/* 后退/前进（历史导航）：记录要恢复的滚动位置，实际渲染交给随后触发的 hashchange。
   规范中历史导航会同时触发 popstate 与 hashchange，且 popstate 在前，故此处仅登记位置、不渲染。 */
var pendingRestore=null;
window.addEventListener('popstate',function(e){
  pendingRestore={ y:(e.state&&typeof e.state.scrollY==='number')?e.state.scrollY:0 };
});

/* ===== 路由唯一驱动源：hashchange =====
   任何 hash 变化都必然触发它：点击 data-nav / 前进 / 后退 / 地址栏直改 / 兜底 location.replace。
   回调里同步 render() 切换视图，再按 mode 控制滚动。这是「路由必须活」的根本保证。 */
window.addEventListener('hashchange',function(){
  var mode='top', y=0;
  if(pendingRestore){ mode='restore'; y=pendingRestore.y; pendingRestore=null; }
  Router._render(mode,y);
});
// V2-P2：复选框变更委托（场地须知已读 / 次卡抵扣开关——触发重渲染）
document.addEventListener('change',function(e){
  var el=e.target;
  if(el&&el.dataset&&el.dataset.actCheck&&global.Actions[el.dataset.actCheck]){
    global.Actions[el.dataset.actCheck](el.checked);
  }
},false);
// 跨标签同步 G22：storage 变化 1 秒内反映
window.addEventListener('storage',function(e){
  if(e.key==='hasj.v2.state'||e.key==='hasj.v2.offset'){
    C.reconcile();
    global.render();
    U.toast('订单状态已更新');
  }
});

/* ---------- 启动 ---------- */
C.initState();
// v61 首屏直出：先显示骨架，等线上快照就绪后再渲染真实内容，彻底消除「先看到旧 seed、再跳成新内容」的闪现。
// 快照已瘦身到 ~0.16MB，正常网络下几十毫秒就绪；另设 2.5s 超时兜底，离线/弱网也能及时出内容不白屏。
// ?preview=1（后台内嵌预览）与店员模式跳过快照覆盖，直接渲染本机数据。
var isPreviewMode=/(?:^|[?&])preview=1(?:&|$)/.test(location.search);
var SNAP_TIMEOUT_MS=2500;
function getSnapVerSafe(){ try{ return C.getSnapshotVersion(); }catch(e){ return 0; } }
function firstRender(){
  C.reconcile();
  global.render();
}
if(isPreviewMode || isStaffMode){
  firstRender();
  global.dispatchEvent(new CustomEvent('hasj:snapshot',{detail:{version:getSnapVerSafe(),skipped:true}}));
}else{
  var settled=false;
  // 首屏骨架（仅首页），并标记已完成首帧，避免 settle 时 render 再次插入骨架
  if(/^\/home$/.test(parseHash().path)){
    var app0=document.getElementById('app');
    if(app0) mountApp(app0,D.bannerHTML()+skeletonHTML()+D.fabHTML());
    firstPaintDone=true;
  }
  function settle(){
    if(settled) return; settled=true;
    firstRender();
  }
  // healStale:true —— 顾客端永远以线上快照为准，本地标记异常虚高时自愈，杜绝信息被锁死在旧版本
  C.loadSnapshot(null,{healStale:true}).then(function(res){
    global.dispatchEvent(new CustomEvent('hasj:snapshot',{detail:{version:(res&&res.version)||getSnapVerSafe(),applied:!!(res&&res.applied),detail:res&&res.detail}}));
    settle();
  }).catch(function(){
    settle();
  });
  setTimeout(settle,SNAP_TIMEOUT_MS);
}
})(window);
