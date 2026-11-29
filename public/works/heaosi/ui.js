/* ============================================================
   禾安四季 V1 · ui.js
   阶段1：通用组件与全局交互规范（G1–G21）
   ============================================================ */
(function(global){
'use strict';
var C=global.Core;
var UI={};

/* ---------- 金额与格式（G13/G14） ---------- */
function money(fen){
  var neg=fen<0; fen=Math.abs(fen);
  var s=(fen/100).toFixed(2);
  // v785 B方案 P1-1：整数金额去尾零（¥199.00→¥199、¥4,500.00→¥4,500）——仅显示格式，
  //   金额数值（fen）不变；有实际零头的金额（如 ¥9.95）原样保留两位小数。
  s=s.replace(/\.00$/,'');
  var parts=s.split('.');
  parts[0]=parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');
  return (neg?'-':'')+'¥'+parts.join('.');
}
UI.money=money;

/* ---------- toast（G4）：最多一个、2秒、路由切换清除 ---------- */
var toastTimer=null;
UI.toast=function(msg){
  var old=document.querySelector('.v1-toast'); if(old) old.remove();
  if(toastTimer) clearTimeout(toastTimer);
  var el=document.createElement('div'); el.className='v1-toast'; el.setAttribute('role','status');
  el.textContent=msg; document.body.appendChild(el);
  requestAnimationFrame(function(){ el.classList.add('show'); });
  toastTimer=setTimeout(function(){ el.classList.remove('show'); setTimeout(function(){ el.remove(); },200); },2000);
};
UI.clearToast=function(){ var old=document.querySelector('.v1-toast'); if(old) old.remove(); if(toastTimer) clearTimeout(toastTimer); };

/* ---------- 弹层与底部面板（G5）：同时最多一个，锁滚动，焦点陷阱 ---------- */
var layerStack=[];
/* v69：弹层滚动穿透修复（适配独立滚动容器）。
   v66 用的是 body{position:fixed;top:-scrollY}，但 v69 起页面滚动源已迁到 #app-scroll，
   body 本身 overflow:hidden 不再滚动，锁 body 无意义。改为直接锁 #app-scroll：
   打开首个弹层时 overflow:hidden 冻结容器并记忆 scrollTop，关闭最后一层时还原 scrollTop，
   弹层自身仍是 fixed 独立滚动。保留 body 锁作为无容器环境的兜底。 */
var _bodyLocked=false, _savedScrollY=0;
function _getScroller(){ return document.getElementById('app-scroll')||document.scrollingElement||document.documentElement||document.body; }
function syncBodyLock(){
  var need=layerStack.length>0, b=document.body, sc=_getScroller();
  if(need && !_bodyLocked){
    _savedScrollY=sc.scrollTop||0;
    if(sc.id==='app-scroll'){ sc.style.overflow='hidden'; }
    else {
      b.style.position='fixed'; b.style.top=(-_savedScrollY)+'px';
      b.style.left='0'; b.style.right='0'; b.style.width='100%';
    }
    b.classList.add('no-scroll'); _bodyLocked=true;
  }else if(!need && _bodyLocked){
    if(sc.id==='app-scroll'){ sc.style.overflow=''; sc.scrollTop=_savedScrollY; }
    else {
      b.style.position=''; b.style.top=''; b.style.left=''; b.style.right=''; b.style.width='';
      try{ window.scrollTo(0,_savedScrollY); }catch(e){}
    }
    b.classList.remove('no-scroll'); _bodyLocked=false;
  }
}
function closeTopLayer(){
  var top=layerStack.pop(); if(!top) return;
  var el=top.el; if(el&&el.parentNode) el.remove();
  syncBodyLock();
  if(top.onClose) top.onClose();
  if(top.trigger && top.trigger.focus) try{ top.trigger.focus(); }catch(e){}
}
UI.closeLayer=closeTopLayer;
UI.closeAllLayers=function(){ while(layerStack.length) closeTopLayer(); };
UI.hasLayer=function(){ return layerStack.length>0; };
// v60：把自定义全屏图层压入栈，复用返回键/Esc 关闭与滚动锁
UI.pushLayer=function(el,onClose){
  var trigger=document.activeElement;
  document.body.appendChild(el);
  layerStack.push({el:el,trigger:trigger,onClose:onClose,destructive:false});
  syncBodyLock();
};

// 中央弹窗
// opts: {title, body(html), actions:[{label,kind:'primary|secondary|danger',onClick}], destructive:bool, onClose}
UI.dialog=function(opts){
  UI.closeAllLayers();
  var trigger=document.activeElement;
  var mask=document.createElement('div'); mask.className='v1-mask';
  var box=document.createElement('div'); box.className='v1-dialog';
  box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true');
  var h='';
  if(opts.title) h+='<h3 class="dlg-title">'+esc(opts.title)+'</h3>';
  if(opts.body) h+='<div class="dlg-body">'+(opts.bodyRender?opts.body:esc(opts.body))+'</div>';
  h+='<div class="dlg-actions">';
  (opts.actions||[]).forEach(function(a,i){
    h+='<button type="button" class="btn '+(a.kind||'secondary')+'" data-i="'+i+'">'+esc(a.label)+'</button>';
  });
  h+='</div>';
  box.innerHTML=h; mask.appendChild(box); document.body.appendChild(mask);
  layerStack.push({el:mask,trigger:trigger,onClose:opts.onClose,destructive:!!opts.destructive});
  syncBodyLock();
  box.querySelectorAll('.dlg-actions .btn').forEach(function(b){
    b.addEventListener('click',function(){
      var a=opts.actions[+b.dataset.i];
      if(a && a.keepOpen){ if(a.onClick) a.onClick(); } else { closeTopLayer(); if(a&&a.onClick) a.onClick(); }
    });
  });
  if(!opts.destructive) mask.addEventListener('click',function(e){ if(e.target===mask) closeTopLayer(); });
  focusFirst(box);
  return mask;
};

// 底部面板
UI.sheet=function(opts){
  UI.closeAllLayers();
  var trigger=document.activeElement;
  var mask=document.createElement('div'); mask.className='v1-mask sheet-mask';
  var box=document.createElement('div'); box.className='v1-sheet';
  box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true');
  if(opts.title) opts.head='<div class="sheet-head"><h3>'+esc(opts.title)+'</h3>'+(opts.closeable!==false?'<button type="button" class="icon-btn" aria-label="关闭" data-sheet-close>×</button>':'')+'</div>';
  box.innerHTML=(opts.head||'')+'<div class="sheet-body">'+(opts.bodyRender?opts.body:esc(opts.body||''))+'</div>';
  mask.appendChild(box); document.body.appendChild(mask);
  layerStack.push({el:mask,trigger:trigger,onClose:opts.onClose,destructive:!!opts.destructive});
  syncBodyLock();
  var cb=box.querySelector('[data-sheet-close]'); if(cb) cb.addEventListener('click',function(){
    // 处理中的收银台不可关闭
    if(box.querySelector('[data-processing]')) return;
    closeTopLayer();
  });
  if(opts.destructive!==true && opts.closeable!==false) mask.addEventListener('click',function(e){ if(e.target===mask) closeTopLayer(); });
  if(opts.onMount) opts.onMount(box);
  focusFirst(box);
  return box;
};
function focusFirst(root){
  var f=root.querySelector('button,input,select,textarea,[tabindex]:not([tabindex="-1"])');
  if(f) try{ f.focus(); }catch(e){}
}
// Esc 关闭非破坏性顶层
document.addEventListener('keydown',function(e){
  if(e.key==='Escape' && layerStack.length){ var t=layerStack[layerStack.length-1]; if(!t.destructive) closeTopLayer(); }
  // 焦点陷阱（简化：Tab 循环于顶层弹层）
  if(e.key==='Tab' && layerStack.length){
    var top=layerStack[layerStack.length-1].el;
    var fs=top.querySelectorAll('button,input,select,textarea,[tabindex]:not([tabindex="-1"])');
    if(!fs.length) return;
    var first=fs[0], last=fs[fs.length-1];
    if(e.shiftKey && document.activeElement===first){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && document.activeElement===last){ e.preventDefault(); first.focus(); }
  }
});

/* ---------- 步进器（G1/G2/G11） ---------- */
// opts:{value,min,max,onChange,reasonHtml} 返回HTML；事件由 actions 统一委托 data-act=step
UI.stepper=function(key,value,min,max){
  return '<div class="stepper" data-step="'+esc(key)+'">'+
    '<button type="button" class="step-btn" data-act="step" data-key="'+esc(key)+'" data-d="-1" aria-label="减少" '+(value<=min?'disabled':'')+'>−</button>'+
    '<span class="step-val" aria-live="polite">'+value+'</span>'+
    '<button type="button" class="step-btn" data-act="step" data-key="'+esc(key)+'" data-d="1" aria-label="增加" '+(value>=max?'disabled':'')+'>+</button>'+
  '</div>';
};

/* ---------- 空状态（G17） ---------- */
UI.empty=function(text, btnLabel, act){
  return '<div class="empty"><div class="empty-ico" aria-hidden="true"></div><p>'+esc(text)+'</p>'+
    (btnLabel?'<button type="button" class="btn primary" data-act="'+esc(act.act)+'"'+(act.id?' data-id="'+esc(act.id)+'"':'')+'>'+esc(btnLabel)+'</button>':'')+'</div>';
};

/* ---------- 顶部栏 / 底部导航 ---------- */
UI.topbar=function(title,opts){
  opts=opts||{};
  var back=(opts.back!==false)?'<button type="button" class="icon-btn back" data-act="back" aria-label="返回">‹</button>':'<span class="icon-btn-ph"></span>';
  var right=opts.right||'';
  // 首页品牌名降权：topbar 标题可注入轻量类，使品牌名明显弱于节奏条焦点
  var tc=opts.titleClass?' class="'+esc(opts.titleClass)+'"':'';
  return '<header class="topbar">'+back+'<h1'+tc+'>'+esc(title)+'</h1><div class="topbar-right">'+right+'</div></header>';
};
/* 底部导航图标：24 viewBox 线性 SVG，stroke=currentColor 随选中态/深色模式自动变色 */
var TAB_ICONS={
  home:'<path d="M3 11l9-8 9 8"/><path d="M5 9.8V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.8"/>',
  play:'<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  farm:'<path d="M12 21v-8"/><path d="M12 13c-4 0-7-3-7-7 4 0 7 3 7 7z"/><path d="M12 13c4 0 7-3 7-7-4 0-7 3-7 7z"/>',
  me:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-6.5 8-6.5s8 2.5 8 6.5"/>'
};
var TABS=[{v:'home',label:'首页'},{v:'play',label:'玩场'},{v:'farm',label:'农场'},{v:'me',label:'我的'}];
UI.tabbar=function(cur){
  return '<nav class="tabbar" aria-label="主导航">'+TABS.map(function(t){
    var on=t.v===cur;
    return '<a data-nav="#/'+t.v+'" class="tab'+(on?' on':'')+'" data-v="'+t.v+'"'+(on?' aria-current="page"':'')+'>'+
      '<svg class="tab-ico" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+TAB_ICONS[t.v]+'</svg><span>'+t.label+'</span></a>';
  }).join('')+'</nav>';
};

/* ---------- 按钮（G2）：default/pressed/disabled/processing ---------- */
UI.primaryBtn=function(label,act,opts){
  opts=opts||{};
  var dis=opts.disabled?' disabled':'';
  var proc=opts.processing?' data-processing="1"':'';
  var reason=(opts.disabled&&opts.reason)?'<span class="btn-reason">'+esc(opts.reason)+'</span>':'';
  return '<button type="button" class="btn primary block" data-act="'+esc(act)+'"'+dis+proc+(opts.id?' data-id="'+esc(opts.id)+'"':'')+'>'+(opts.processing?'处理中…':esc(label))+'</button>'+reason;
};

/* ---------- HTML 转义 ---------- */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
UI.esc=esc;

/* ---------- 名额/库存文案（10.3） ---------- */
/* v780 中性化稀缺话术：保留真实数字（不虚构、不隐藏），去掉"仅/仅剩"的催促感。
   口径与协议一致——如实呈现可订/可报数量，不做限时逼单。 */
UI.seatText=function(remaining, status){
  if(status==='ended'||status==='ongoing'||status==='closed') return '';
  if(remaining===0) return '已满';
  if(remaining<=3) return '余 '+remaining+' 席可报';
  return '余 '+remaining+' 席可报';
};
UI.stockText=function(remaining){ return remaining===0?'本期已售罄':('本期 '+remaining+' 箱可订'); };

/* ---------- 品牌色块（缺图降级，2.2/G16） ---------- */
UI.placeholder=function(title,alt){
  return '<div class="ph-block" role="img" aria-label="'+esc(alt||title)+'"><span>'+esc(title)+'</span></div>';
};

/* ---------- V2：五维生活方式标签（食物/运动/睡眠/情绪/营养补充） ---------- */
UI.dimChips=function(dims){
  if(!dims||!dims.length) return '';
  return '<div class="dim-chips" role="list" aria-label="生活方式维度">'+dims.map(function(d){
    return '<span class="dim-chip" role="listitem">'+esc(d)+'</span>';
  }).join('')+'</div>';
};

/* ---------- V2：域内分段导航（农场=菜箱/鲜选/礼盒/酱品；玩场=活动/点单/场地） ----------
   数据驱动：items 只渲染传入的分段；仅一个分段时不渲染（避免占位假入口） */
UI.segmentBar=function(items){
  if(!items||items.length<=1) return '';
  return '<div class="segbar" role="tablist">'+items.map(function(it){
    return '<a href="'+it.href+'" class="seg'+(it.on?' on':'')+'"'+(it.on?' aria-current="true"':'')+'>'+esc(it.label)+'</a>';
  }).join('')+'</div>';
};

/* ---------- V2：场所卡（地图导航 / 地址引用共用；名称与坐标一律来自 Core.VENUES） ---------- */
UI.venueCard=function(v,opts){
  opts=opts||{};
  var coord=v.lat+','+v.lng;
  var navUri='https://apis.map.qq.com/uri/v1/routeplan?mode=drive&to='+encodeURIComponent(v.name)+
    '&tocoord='+coord+'&referer=HASJV2';
  var markUri='https://apis.map.qq.com/uri/v1/marker?marker=coord:'+coord+';title:'+encodeURIComponent(v.name)+
    ';addr:'+encodeURIComponent(v.address)+'&referer=HASJV2';
  return '<div class="card venue-card"><h3>'+esc(v.name)+'</h3>'+
    '<div class="status-line">'+esc(v.address)+'</div>'+
    '<div class="venue-actions">'+
    (opts.noNav?'':'<a class="btn primary" target="_blank" rel="noopener" href="'+navUri+'">一键导航</a>')+
    '<a class="btn" target="_blank" rel="noopener" href="'+markUri+'">查看位置</a>'+
    (opts.copy?'<button type="button" class="btn" data-act="copyVenue" data-id="'+esc(v.id)+'">复制地址</button>':'')+
    '</div></div>';
};
// 图片：带固定宽高比占位、alt、失败降级
UI.img=function(src,alt,ratio){
  if(!src) return UI.placeholder(alt,alt);
  return '<div class="imgbox"'+(ratio?' style="aspect-ratio:'+ratio+'"':'')+'>'+
    '<img src="'+esc(src)+'" alt="'+esc(alt)+'" loading="lazy" decoding="async" onerror="this.style.display=\'none\';this.parentNode.classList.add(\'img-fail\')">'+
    '<span class="img-fail-txt">'+esc(alt)+'</span></div>';
};

// v59 内容型图片：按原始比例完整显示，不裁切（导师海报/菜单/实拍/现场照等）
// 与 UI.img 的区别：UI.img 固定 aspect-ratio + cover 会裁切；imgFit 保留整张图。
UI.imgFit=function(src,alt){
  if(!src) return UI.placeholder(alt,alt);
  return '<div class="imgbox img-fit">'+
    '<img src="'+esc(src)+'" alt="'+esc(alt)+'" loading="lazy" decoding="async" onerror="this.style.display=\'none\';this.parentNode.classList.add(\'img-fail\')">'+
    '<span class="img-fail-txt">'+esc(alt)+'</span></div>';
};
// v60 详情封面：按原比例完整显示（限高不裁切），点击可全屏放大
UI.coverFit=function(src,alt){
  if(!src) return UI.placeholder(alt,alt);
  return '<button type="button" class="cover-fit" data-act="viewImage" data-src="'+esc(src)+'" data-alt="'+esc(alt||'')+'" aria-label="点开看大图">'+
    '<img src="'+esc(src)+'" alt="'+esc(alt)+'" decoding="async" onerror="this.style.display=\'none\'">'+
    '</button>';
};
// v60 图集项：自适应完整显示 + 点击全屏放大（带 data-src 供同组翻页收集）
UI.galleryImg=function(src,alt){
  if(!src) return UI.placeholder(alt,alt);
  return '<button type="button" class="shot-item" data-act="viewImage" data-src="'+esc(src)+'" data-alt="'+esc(alt||'')+'" aria-label="点开看大图">'+
    '<div class="imgbox img-fit"><img src="'+esc(src)+'" alt="'+esc(alt)+'" loading="lazy" decoding="async" onerror="this.style.display=\'none\';this.parentNode.classList.add(\'img-fail\')">'+
    '<span class="img-fail-txt">'+esc(alt)+'</span></div></button>';
};

// v60 主 Tab 头图轮播：原生横向滚动 + scroll-snap 吸附 + 指示点，最多 9 张。
// items: [{src,alt}]；≤1 张时由调用方回退到单图。指示点同步/自动轮播由 boot.js 全局处理。
// v777 三幕叙事：item 带 sceneLabel 时叠加色签/标题/副标题/CTA，并在轮播下方渲染可点击索引条；
//   玩场/农场轮播无这些字段，渲染结果与旧版完全一致（向后兼容）。CTA 走 data-nav 全局委托，不用内联脚本。
UI.heroCarousel=function(items,aria){
  items=(items||[]).filter(function(x){ return x&&(x.src||x); }).slice(0,9);
  if(!items.length) return '';
  var hasNarrative=items.some(function(it){ return it&&it.sceneLabel; });
  var slides=items.map(function(it,i){
    var src=it.src||it, alt=it.alt||((aria||'头图')+' '+(i+1));
    var narrative='';
    if(it.sceneLabel){
      // v791（应用户要求）：移除头图左上角品牌锁覆盖层（图标+中文品牌名+旗下农场英文名全部去掉）。
      // 该块原为 position:absolute 覆盖层，仅删此 DOM 即可，底部标题/副标题/CTA 与轮播逻辑不变。
      narrative='<div class="hc-narrative">'+
        '<div class="hc-nr-bottom">'+
          '<div class="hc-headline">'+esc(it.headline||'')+'</div>'+
          (it.subline?'<div class="hc-subline">'+esc(it.subline)+'</div>':'')+
        '</div>'+
        (it.ctaText&&it.ctaTarget?'<a class="hc-cta" data-nav="'+esc(it.ctaTarget)+'">'+esc(it.ctaText)+' ›</a>':'')+
      '</div>';
    }
    return '<div class="hc-slide">'+
      '<button type="button" class="hc-imgbtn" data-act="viewImage" data-src="'+esc(src)+'" data-alt="'+esc(alt)+'" data-hcgroup="'+esc(aria||'hero')+'" aria-label="点开看大图">'+
        '<img src="'+esc(src)+'" alt="'+esc(alt)+'" loading="'+(i?'lazy':'eager')+'" decoding="async" onerror="this.style.display=\'none\'">'+
      '</button>'+narrative+'</div>';
  }).join('');
  // v784 导航合并：三幕文字索引（scenebar）与轮播圆点（dots）同为「第几幕」索引、功能重复。
  //   有叙事时移除圆点，只保留信息量更大的文字 scenebar；无叙事轮播（玩场/农场）没有 scenebar，仍用圆点。
  var dots=items.map(function(_,i){ return '<span class="hc-dot'+(i===0?' on':'')+'"></span>'; }).join('');
  var carousel='<div class="hero-carousel" aria-label="'+esc(aria||'头图轮播')+'">'+
    '<div class="hc-track">'+slides+'</div>'+
    // v784：有叙事时圆点已由 scenebar 取代，不再渲染；无叙事时保留原圆点+计数
    (!hasNarrative&&items.length>1?'<div class="hc-dots">'+dots+'</div>'+'<span class="hc-count" data-hc-count>1/'+items.length+'</span>':'')+
  '</div>';
  if(hasNarrative){
    // scenebar 作为兄弟层放在轮播外，避免被 .hero-carousel 的 aspect-ratio+overflow:hidden 裁掉；现为三幕唯一索引
    var scenebar='<div class="hc-scenebar" role="tablist" aria-label="到农场叙事">'+items.map(function(it,i){
      return '<button type="button" data-scene="'+i+'" class="hc-scene-tab'+(i===0?' on':'')+'"'+(i===0?' aria-current="true"':'')+'>'+esc(it.sceneLabel||('第'+(i+1)+'幕'))+'</button>';
    }).join('')+'</div>';
    return '<div class="hc-narrative-wrap">'+carousel+scenebar+'</div>';
  }
  return carousel;
};

global.UI=UI;
})(window);
