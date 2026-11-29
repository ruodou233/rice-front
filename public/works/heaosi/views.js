/* ============================================================
   禾安四季 V1 · views.js（页面渲染）
   阶段2/3/4：P1–P18、S1–S2 的纯渲染函数；事件见 actions.js
   ============================================================ */
(function(global){
'use strict';
var C=global.Core, U=global.UI, esc=U.esc;
var V={};

function S(){ return C.getState(); }
/* v60：主 Tab 头图——后台配了≥2张就渲染可左右滑动的轮播，否则回退到单图（保持 20:9 视觉不变） */
function heroCarouselHTML(tab,fallbackSrc,aria){
  var items=C.getHeroCarousel(tab)||[];
  if(items.length>=2) return U.heroCarousel(items,aria||'头图');
  return '<div class="hero editorial hero-20x9" role="img" aria-label="'+esc(aria||'头图')+'" style="background-image:url('+esc(fallbackSrc)+')"></div>';
}
function sessionOf(sid){ return C.findSession(S(),sid); }
function curUser(){ var st=S(); var id=sessionStorage.getItem('hasj.v2.uid'); return id?st.users.find(function(u){return u.id===id;}):null; }
global.curUser=curUser;

function fmtCode6(code){ if(!code) return '------'; code=String(code); return code.slice(0,3)+' '+code.slice(3,6); }
function fmtCode8(code){ code=String(code||'00000000'); return code.slice(0,4)+' '+code.slice(4,8); }
function typeName(t){ return {open_day:'禾邻四季',dining:'听湖私厨',course:'禾邻四季'}[t]||'活动'; }

/* ========== P1 首页 ========== */
/* 活动中心筛选条（v44 场景维度）：全部 / 大理玩场 / 听湖农场。
   分类依据从内容线(type)切换为场景(location.name)，一张卡只挂一个场景维度。
   label/key 来自 content.homeActTabs（I19 零硬编码），此处为缺省值。 */
var HOME_ACT_TABS_DEFAULT=[{key:'all',label:'全部'},{key:'dali',label:'大理玩场'},{key:'tinghu',label:'听湖农场'}];
function homeActTabs(ct){ var t=ct&&ct.homeActTabs; return (Array.isArray(t)&&t.length)?t:HOME_ACT_TABS_DEFAULT; }
/* 板块归并：heling 合并 open_day 与 course 两类报名活动 */
/* v44：按场景(location.name)筛选；dali=大理玩场，tinghu=听湖农场。
   兼容旧链接 key（heling/dining/course/open_day）一律回落到全部，避免老入口失效。 */
function actInTab(a,tab){
  if(tab==='all') return true;
  var loc=(a.location&&a.location.name)||'';
  if(tab==='dali') return loc==='大理玩场';
  if(tab==='tinghu') return loc==='听湖农场';
  return true; // 旧 key 兜底：不隐藏任何活动
}
/* v818：首屏兜底主角——取「最该被看到」的可报名活动。
   排序：农场开放日 > 农场场地 > 时间更近。菜箱不可订时顶上首屏，调性必须仍是农场体验，
   否则首屏会被茶灸/私房菜这类偏门场次占位（实测最近一场是 06:30 茶灸）。 */
function firstOpenActivity(st){
  var best=null, bestRank=null;
  function rank(a,s){
    var farm=(a.type==='open_day')?0:(((a.location&&a.location.name)||'').indexOf('听湖农场')>=0?1:2);
    return [farm, C.parseISO(s.startAt)];
  }
  (st.activities||[]).forEach(function(a){
    if(!C.isItemVisible(st,'activities',a.id)) return;
    if(['open_day','course','dining'].indexOf(a.type)<0) return;
    var ss=(st.sessions||[]).filter(function(s){ return s.activityId===a.id && C.sessionStatus(st,s.id)==='open'; })
      .sort(function(x,y){ return C.parseISO(x.startAt)-C.parseISO(y.startAt); });
    if(!ss.length) return;
    var r=rank(a,ss[0]);
    if(!bestRank || r[0]<bestRank[0] || (r[0]===bestRank[0] && r[1]<bestRank[1])){ best={a:a,s:ss[0],cnt:ss.length}; bestRank=r; }
  });
  return best;
}
/* 下一批次的提货日文本。没有在售批次（ab=null）时不存在「下期」，不能取历史批次充数 */
function nextBatchLabel(st,ab){
  if(!ab) return '';
  var nxt=null;
  (st.batches||[]).forEach(function(b){
    if(C.parseISO(b.pickupDate)<=C.parseISO(ab.pickupDate)) return;
    if(!nxt || C.parseISO(b.pickupDate)<C.parseISO(nxt.pickupDate)) nxt=b;
  });
  if(!nxt) return '';
  return C.fmtMDW(C.parseISO(nxt.pickupDate));
}
/* 首屏兜底：菜箱让位给体验活动时，先说明原因，再给活动卡，最后是菜箱预告 */
function heroActSection(st,ab,x){
  var why=ab?'本期菜箱已订满':'本期菜箱已截单';
  var h='<div class="sec hero-act"><div class="sec-title"><h2>现在可预约</h2>'+
        '<a class="more" data-nav="#/activities">全部活动 ›</a></div>'+
        '<div class="faint-note" style="margin:-4px 0 10px">'+esc(why)+'，先看看这两天能到的场次。</div>';
  h+=activityHeroCard(x.a,x.s,x.cnt);
  return h+'</div>';
}
V.home=function(q){
  q=q||{};
  var st=S(), ct=st.content||C.defaultContent();
  var h='';
  // v17：首页不显示品牌名与购物车，页面直接从 20:9 头图开始（状态栏安全区由 .page-tab 处理）
  h+='<div class="page page-tab">';
  // v60：头图轮播（后台可配最多9张，左右滑动）；未配置时回退单图
  h+=heroCarouselHTML('home',ct.homeHeroImg||'assets/farm-sunset.webp',C.activeCity().name+C.venueName('farm-tinghu'));
  // v793（应用户要求）：删除首屏取菜安排信息条——开放态为纯展示 DIV 点不动、两行日期又没对齐，
  //   用户认定为摆设。截单时间仍在菜箱主按钮下方 cutTip（"X月X日前预订"）显示，自提时间在结算/订单页保留。
  // v780 形象系统：删除首页灰字 slogan（"到农场/吃一顿/带一箱回家"与索引条、引导条三处重复）。
  //   品牌表达已由头图品牌锁 + 索引条 + 引导条承担，不再需要第四条重复叙事。
  // 原并列大按钮组已移除：首屏唯一焦点=时序锚点，其余入口降为次级导航（底部 TabBar）
  // V2-P5：活动统一收口到首页「活动中心」——农场/玩场不再重复展示报名型活动；
  // 玩场共学/私厨分类按钮带 actTab 直达此处，按类型筛选；不传则为全部。
  // 首屏顺序：节奏条(焦点) → 本期菜箱(含唯一主推动作) → 活动中心 → 订阅入口。核心交易紧随焦点，不被活动挤出首屏。
  // v20：原「农场动态」板块已移至农场主页下方展示，首页不再重复。
  var ab=C.activeBatch(st);
  var vb=C.visibleBoxes(st);
  // v818：首屏必须有一个「现在就能动作」的主角。菜箱可订 → 菜箱主推；
  //   截单或全部售罄 → 自动切到最近一场可报名体验活动，避免首屏出现灰态或没有主按钮。
  var firstAvail=-1;
  if(ab){
    for(var _i0=0;_i0<vb.length;_i0++){ if(boxLimitInfo(vb[_i0],ab).max>0){ firstAvail=_i0; break; } }
  }
  var heroAct=(ab && firstAvail>=0)?null:firstOpenActivity(st);
  if(heroAct) h+=heroActSection(st,ab,heroAct);
  // v794（应用户要求）：删除首页「本期菜箱」标题——下方决策卡本身已表明是菜箱，标题多余。
  //   补 12px 顶部间距，删标题后卡片不与上方标签栏贴脸（内联只作用于首页，不影响农场页同 id 区块）。
  h+='<div class="sec" id="boxes-sec" style="padding-top:12px">';
  // v76 P0：决策卡在前，本周箱含清单降为补充证据移到决策卡之后（顺序调整，字段全部读快照）
  if(!ab){
    // 无在售批次：单张下期预告（含开订日），不再堆一排灰按钮
    var nlab=nextBatchLabel(st,null);
    h+='<div class="card next-preview" style="padding:14px;display:block">'+
       '<div style="font-weight:600;margin-bottom:4px">本期菜箱已截单</div>'+
       '<div class="faint-note" style="margin:0">'+(nlab?'下一期 '+esc(nlab)+' 提货，开订后可在农场页预订':'下一期开订后可在农场页预订')+'</div>'+
       '<a data-nav="#/farm/boxes" class="next-link" style="display:inline-block;margin-top:8px">去看看菜箱 ›</a></div>';
  }
  else{
    vb.forEach(function(bx,i){ h+=boxCard(bx,ab,i===firstAvail,i===firstAvail,i===firstAvail); });
  }
  // v76 P0：菜箱内容清单降为补充证据，移到决策卡之后
  h+=trustStrip(ab,st);
  // v780 架构重排：原独立"当周采收"绿框（补丁细条）并入下方农事日历导语，避免菜箱区多层细条堆砌
  h+='</div>';
  h+=homeActivityCenter(st,q);
  // v782 D3：订阅转化卡上提——从原页面末尾（第4屏）移到活动中心之后、日历之前，
  //   缩短"引流→转化"路径。人均账本并入卡内次级栏（#/budget 路由不变）。
  var _subTier=C.findSubPlan('season','A');
  h+='<div class="sec sub-convert"><a data-nav="#/subscribe" class="sub-entry-card" aria-label="了解美好生活订阅">'+
     '<div class="se-head"><span class="se-badge">美好生活订阅</span><span class="se-more">了解订阅 ›</span></div>'+
     '<div class="se-title">订一季，让餐桌跟着节气走</div>'+
     '<div class="se-meta">约 3 天配送一次 · 空间 '+Math.round(C.benefitForMode('season').spaceDisc*10)+' 折（季付）/ '+Math.round(C.benefitForMode('year').spaceDisc*100)/10+' 折（年付）· 玩场权益随订阅生效</div>'+
     '<div class="se-cta">季付 '+U.money(_subTier?_subTier.priceFen:C.SUB_PLANS.season.tiers[0].priceFen)+' 起 / 年付创始会员 › 看清权益再决定</div>'+
     '</a>'+
     '<a data-nav="#/budget" class="sub-budget" aria-label="算算一家人订阅人均账">'+
       '<span>先算算：一季摊到每人每天是多少？</span><b>人均账本 ›</b></a></div>';
  // v33：节气农事日历——温和的参与感模块，置于订阅卡之后收尾
  h+=farmCalendarBlock(st,ab);
  h+='</div>'+U.tabbar('home');
  return h;
};

/* ========== P2 玩场（V2-P9：四入口点击进入子页面） ========== */
/* 玩场四入口（命名：听湖私厨 / 禾膳食养 / 禾露饮集 / 禾厨手作）
   玩场主页只保留头图+简介卡+四入口+空间预约；四类内容各自进入独立子页面展示。
   入口为运营配置（content.playTabs），页面零硬编码（I19）；每类映射到 V2 真实数据源。 */
var PLAY_TABS_DEFAULT=[
  {key:'meal',    label:'听湖私厨', src:'dining',  note:'预约制私厨 · 席位有限'},
  {key:'food',    label:'禾膳食养', src:'food',    note:'健康餐 · 到园自取'},
  {key:'drink',   label:'禾露饮集', src:'drink',   note:'时令现制 · 次卡可用'},
  {key:'kitchen', label:'禾厨手作', src:'kitchen', note:'厨房自制 · 伴手酱品'}
];
function playTabs(ct){
  var t=ct&&ct.playTabs;
  return (Array.isArray(t)&&t.length)?t:PLAY_TABS_DEFAULT;
}
/* v23：玩场入口「大卡片封面」与分类详情页头图共用同一张高清 AI 图（每类一张、色调统一、真实故事感）。
   旧 AI 图质感差，已整体替换为纪实摄影风格新图；content.playEntryImg / playRealImg 可分别覆盖。 */
var PLAY_ENTRY_IMG={
  meal:'assets/v24-meal.webp',
  food:'assets/v24-food.webp',
  drink:'assets/v24-drink.webp',
  kitchen:'assets/v24-kitchen.webp'
};
function playEntryImg(x,ct){
  var m=(ct&&ct.playEntryImg)||{};
  return m[x.key]||PLAY_ENTRY_IMG[x.key]||'assets/real-space-hall.webp';
}
function playRealImg(x,ct){
  var m=(ct&&ct.playRealImg)||{};
  // v23：缺省与入口封面共用同一张 AI 图；后台如配置 playRealImg 则单独覆盖
  return m[x.key]||playEntryImg(x,ct);
}
/* v23：农场三分类详情页头图（听湖菜箱/鲜选/礼盒）用统一风格高清 AI 图，与玩场色调一致 */
var FARM_DETAIL_IMG={
  boxes:'assets/v24-boxes.webp',
  fresh:'assets/v24-fresh.webp',
  gift:'assets/v24-gift.webp'
};
V.play=function(q){
  var st=S(), ct=st.content||C.defaultContent();
  var tabs=playTabs(ct);
  // 头图与农场页同构：20:9 全宽纯图（图上文字已删，避免与简介卡重复）
  var h='<div class="page page-tab">';
  h+=heroCarouselHTML('play',ct.playHeroImg||'assets/real-space-tea.webp',C.venueName('play-meishi'));
  h+='<div class="farm-intro-card">'+
     '<div class="fi-eyebrow">'+esc(ct.playAboutTitle||'关于本玩场')+'</div>'+
     '<p class="fi-lead">'+esc(ct.playAbout1||'')+'</p>'+
     (ct.playAbout2?'<p class="fi-sub">'+esc(ct.playAbout2)+'</p>':'')+
     (Array.isArray(ct.playChips)&&ct.playChips.length?'<div class="fi-chips">'+ct.playChips.map(function(p){return '<span class="fi-chip">'+esc(p)+'</span>';}).join('')+'</div>':'')+
     '<div class="fi-links">'+
     (C.getIntro('play')?'<a class="fi-more" data-nav="#/intro/play">玩场项目简介 ›</a>':'')+'</div></div>';
  // 四入口卡片：点击进入各自子页面（本页不再平铺分类内容）
  h+='<div class="sec entry-grid-title"><div class="sec-title"><h2>玩场分类</h2><span class="muted">点击进入</span></div></div>';
  h+='<div class="play-entry-grid">'+tabs.map(function(x){
    return '<a class="play-entry-card" data-nav="#/play/'+encodeURIComponent(x.key)+'">'+
      '<div class="pe-img" style="background-image:url('+esc(playEntryImg(x,ct))+')" role="img" aria-label="'+esc(x.label)+'"></div>'+
      '<div class="pe-body"><b>'+esc(x.label)+'</b><span>'+esc(x.note||'')+'</span></div>'+
      '<span class="pe-arrow" aria-hidden="true">›</span></a>';
  }).join('')+'</div>';
  // 厨房手作合规脚注（入口页常驻，酱品细则在子页面）
  h+='<div class="faint-note">厨房手作为厨房加工食品，经营主体为'+esc(C.MERCHANTS.meishi)+'，于玩场经营场所展示与交付。</div>';
  // 空间预约横滑板块（始终可见，点卡片进空间详情）
  h+=spaceBookingRail(st);
  h+='</div>'+U.tabbar('play');
  return h;
};
/* 玩场分类子页面：四类内容各自独立展示，顶部返回玩场 */
V.playSection=function(key){
  var st=S(), ct=st.content||C.defaultContent();
  var tabs=playTabs(ct);
  var cur=tabs.filter(function(x){return x.key===key;})[0];
  if(!cur) return V.notFound();
  var h=U.topbar(cur.label)+'<div class="page">';
  h+='<div class="sub-hero-strip" style="background-image:url('+esc(playRealImg(cur,ct))+')" role="img" aria-label="'+esc(cur.label)+'"></div>';
  h+='<div class="sec-t"><b>'+esc(cur.label)+'</b><span>'+esc(cur.note||'')+'</span></div>';
  if(cur.src==='kitchen'){
    h+=kitchenSauceSection(st,ct);
  }else if(cur.src==='drink'){
    // v21：禾露饮集改用「横排列表」形式（原禾膳食养的展现形式），点饮品进详情页点单
    h+=drinkListSection(st);
  }else if(cur.src==='food'){
    // v21：禾膳食养改用「纵向大封面卡片」形式（原禾露饮集的展现形式），点餐进详情页预订
    h+=foodGallerySection(st,ct);
  }else if(cur.src==='dining'){
    // v23：听湖私厨参照禾膳食养改为「纵向大封面卡片」形式，点卡进活动详情报名，链路不变
    h+=privateKitchenSection(st);
  }else{
    h+=playActivityList(st,cur.src);
  }
  h+='</div>'+U.tabbar('play');
  return h;
};
/* 禾邻共学 / 听湖私厨：按活动 type 渲染可报名场次卡片 */
function playActivityList(st,type){
  var list=[];
  st.activities.forEach(function(a){
    if(a.type!==type) return;
    if(!C.isItemVisible(st,'activities',a.id)) return; // v58 下架/删除的活动不展示
    var ss=st.sessions.filter(function(s){ return s.activityId===a.id && ['open','full'].indexOf(C.sessionStatus(st,s.id))>=0; })
      .sort(function(x,y){ return C.parseISO(x.startAt)-C.parseISO(y.startAt); });
    if(!ss.length) return;
    var open=ss.filter(function(s){ return C.sessionStatus(st,s.id)==='open'; });
    list.push({a:a,s:(open[0]||ss[0]),cnt:ss.length});
  });
  list.sort(function(x,y){ return C.parseISO(x.s.startAt)-C.parseISO(y.s.startAt); });
  if(!list.length) return U.empty('近期暂无可报名场次','去农场看看',{act:'go',v:'farm'});
  return list.map(function(x){ return activityCard(x.a,x.s,x.cnt); }).join('');
}
/* v23：听湖私厨「纵向大封面卡片」列表（展现形式参照禾膳食养 foodGallerySection）。
   数据仍为报名型私厨活动 st.activities(type=dining)，点卡片进 #/activity/{id}?s={sid} 报名，链路不变。 */
/* v73：以下两个活动虽在后台快照里标为 dining 类型，但业务上属于「活动」（采摘/茶会），
   不属于听湖私厨。仅在此处按 id 做展示层过滤，使其只在「活动中心/全部活动」页出现；
   快照数据、type 字段、报名与交易链路一律不动。 */
var NOT_PRIVATE_KITCHEN={ 'A-HARVEST':1, 'A-XIAOXUE':1 };
function privateKitchenSection(st){
  var list=[];
  st.activities.forEach(function(a){
    if(a.type!=='dining') return;
    if(NOT_PRIVATE_KITCHEN[a.id]) return; // v73：采摘/茶会只在活动页出现
    if(!C.isItemVisible(st,'activities',a.id)) return; // v58 下架/删除的活动不展示
    var ss=st.sessions.filter(function(s){ return s.activityId===a.id && ['open','full'].indexOf(C.sessionStatus(st,s.id))>=0; })
      .sort(function(x,y){ return C.parseISO(x.startAt)-C.parseISO(y.startAt); });
    if(!ss.length) return;
    var open=ss.filter(function(s){ return C.sessionStatus(st,s.id)==='open'; });
    list.push({a:a,s:(open[0]||ss[0]),cnt:ss.length});
  });
  list.sort(function(x,y){ return C.parseISO(x.s.startAt)-C.parseISO(y.s.startAt); });
  if(!list.length) return U.empty('近期暂无可报名私厨场次','返回玩场',{act:'go',v:'play'});
  var h='';
  list.forEach(function(x){
    var a=x.a,s=x.s, stat=C.sessionSold(st,s.id), status=C.sessionStatus(st,s.id);
    var seat=U.seatText(stat.remaining,status);
    // v23：私厨卡片放大后，历史叶子占位封面（dish/旧real-dining-table|hotpot）替换为高清真实私厨图
    var PH_FIX={'A-CURED':'assets/v24-meal.webp','A-LAMB':'assets/real-dining-feast.webp','A-TEA':'assets/real-space-tea2.webp'};
    var cover=PH_FIX[a.id]||a.cover||'assets/v24-meal.webp', alt=a.coverAlt||a.title;
    var href='#/activity/'+a.id+'?s='+s.id;
    h+='<div class="card drink-card" style="padding:12px;margin-bottom:10px">';
    h+='<a href="'+href+'" class="drink-cover" aria-label="'+esc(a.title)+' 详情">'+U.img(cover,alt,'16/9')+'</a>';
    h+='<div style="display:flex;align-items:center;gap:8px">'+
       '<h3 style="margin:0;flex:1"><a href="'+href+'" class="drink-name-link">'+esc(a.title)+'</a> '+
       '<span class="price">'+U.money(a.pricePerPerson)+'/人</span><a href="'+href+'" class="drink-more">详情 ›</a></h3></div>';
    h+='<div class="meta" style="margin-top:6px">'+C.fmtMDW(C.parseISO(s.startAt))+' '+C.fmtHM(C.parseISO(s.startAt))+
       (x.cnt>=2?' · 共 '+x.cnt+' 场':'')+(seat?' · '+esc(seat):'')+(status==='full'?' · 已满':'')+'</div>';
    h+='<div class="meta" style="margin-top:2px">'+esc(a.location&&a.location.name||'玩场内')+'</div>';
    h+='</div>';
  });
  h+='<div class="faint-note">预约制私厨 · 席位有限，按场次报名。食材优先取自听湖农场当季产出，具体菜单见活动详情。</div>';
  return h;
}
/* 禾膳食养：餐次型餐饮（meal:true）卡片列表，跳餐饮详情 */
function playFoodList(st){
  var rows=st.dining.filter(function(d){ return d.enabled!==false && d.meal; });
  if(!rows.length) rows=st.dining.filter(function(d){ return d.enabled!==false; });
  var h=rows.map(function(d){
    var md=C.getDiningMedia(d.id)||{}, cover=md.cover||d.cover||'', alt=(md.cover?d.name+' · 菜单实拍':(d.coverAlt||d.name));
    return '<a class="list-card" data-nav="#/dining/'+esc(d.id)+'">'+U.img(cover,alt,'1/1')+'<div class="info">'+
      '<h3>'+esc(d.name)+'</h3><div class="meta">'+esc(d.note)+'</div>'+
      '<div class="price-line"><span class="price">'+U.money(d.priceFen)+'</span><span class="price-unit">/'+esc(d.unit)+'</span>'+
      (d.min>1?'<span class="tag warn">'+d.min+' 人起订</span>':'')+'</div></div></a>';
  }).join('');
  h+='<div class="faint-note">农场厨房当日现做 · 点单后到园自取，私厨客人可送到桌上。具体营养配比与节气菜单见详情页。</div>';
  return h;
}
/* v21：禾膳食养「纵向大封面卡片」列表（展现形式参照原禾露饮集）。
   数据仍为餐饮 st.dining，点卡片进 #/dining/{id} 详情页完成预订，交易功能不变。 */
function foodGallerySection(st,ct){
  var rows=st.dining.filter(function(d){ return d.enabled!==false && d.meal; });
  if(!rows.length) rows=st.dining.filter(function(d){ return d.enabled!==false; });
  if(!rows.length) return U.empty('近期暂无上架餐食','返回玩场',{act:'go',v:'play'});
  var h='';
  rows.forEach(function(d){
    var md=C.getDiningMedia(d.id)||{}, cover=md.cover||d.cover||'', alt=(md.cover?d.name+' · 菜单实拍':(d.coverAlt||d.name));
    h+='<div class="card drink-card" style="padding:12px;margin-bottom:10px">';
    if(cover) h+='<a data-nav="#/dining/'+esc(d.id)+'" class="drink-cover" aria-label="'+esc(d.name)+' 详情">'+U.img(cover,alt,'16/9')+'</a>';
    h+='<div style="display:flex;align-items:center;gap:8px">'+
       '<h3 style="margin:0;flex:1"><a data-nav="#/dining/'+esc(d.id)+'" class="drink-name-link">'+esc(d.name)+'</a> '+
       '<span class="price">'+U.money(d.priceFen)+'</span><a data-nav="#/dining/'+esc(d.id)+'" class="drink-more">详情 ›</a></h3></div>';
    h+='<div class="meta" style="margin-top:6px">'+esc(d.note||'')+(d.min>1?' · '+d.min+' 人起订':'')+'</div>';
    h+='</div>';
  });
  h+='<div class="faint-note">农场厨房当日现做 · 点单后到园自取，私厨客人可送到桌上。具体营养配比与节气菜单见详情页。</div>';
  return h;
}
/* 空间预约横滑板块（数据唯一来源 = content.playSpaces 或 st.spaces，I19）
   v22：由小横滑卡改为 16:9 吸睛横版大卡片，图占主体、文字压在图上，观感统一活动中心。 */
function spaceBookingRail(st){
  var sps=(st.spaces||[]).filter(function(s){return s.enabled!==false;});
  if(!sps.length) return '';
  var h='<div class="sec-t space-rail-title"><b>空间预约</b><span>实景大图 · 点图看详情</span></div>';
  h+='<div class="space-hero-rail">'+sps.map(function(sp){
    var img=sp.cover||'assets/real-space-hall.webp', alt=sp.coverAlt||sp.name;
    var price=U.money(sp.priceFen);
    return '<a class="space-hero-card" data-nav="#/space/'+esc(sp.id)+'">'+
      '<div class="shc-cover" style="background-image:url('+esc(img)+')" role="img" aria-label="'+esc(alt)+'">'+
      '<div class="shc-shade"></div>'+
      '<div class="shc-body"><b>'+esc(sp.name)+'</b>'+
      '<span>可容 '+sp.cap+' 人 · '+esc(sp.pos)+'</span>'+
      '<span class="shc-price">'+price+' / '+esc(sp.unitLabel)+' 起 ›</span></div></div></a>';
  }).join('')+'</div>';
  return h;
}

function activityCard(a,s,cnt){
  var st=S(), stat=C.sessionSold(st,s.id), status=C.sessionStatus(st,s.id);
  var seat=U.seatText(stat.remaining,status);
  var h='<a data-nav="#/activity/'+a.id+'?s='+s.id+'" class="list-card">'+U.img(a.cover,a.coverAlt,'1/1')+'<div class="info">';
  h+='<div>'+(status==='full'?'<span class="tag warn">已满</span>':'')+'</div>';
  h+='<h3>'+esc(a.title)+'</h3>';
  h+='<div class="meta">'+C.fmtMDW(C.parseISO(s.startAt))+' '+C.fmtHM(C.parseISO(s.startAt))+(cnt>=2?' · 共 '+cnt+' 场':'')+'</div>';
  h+='<div class="meta">'+esc(a.location.name)+'</div>';
  h+='<div class="price">'+U.money(a.pricePerPerson)+(a.priceUnit||'/人')+(seat?' · '+esc(seat):'')+'</div>';
  h+='</div></a>';
  return h;
}
V.activityCard=activityCard;
/* v22 首页活动中心：横图大卡片（16:9 吸睛大图 + 图上标签/标题遮罩），替代原 1:1 小方图列表。
   数据/筛选/报名链路完全不变，仅换卡片视觉。收款/报名仍走 V2 真实活动与场次数据。 */
function activityHeroCard(a,s,cnt){
  var st=S(), stat=C.sessionSold(st,s.id), status=C.sessionStatus(st,s.id);
  var seat=U.seatText(stat.remaining,status);
  var img=a.cover||'assets/real-space-hall.webp';
  var h='<a data-nav="#/activity/'+a.id+'?s='+s.id+'" class="act-hero-card">';
  h+='<div class="ahc-cover" style="background-image:url('+esc(img)+')" role="img" aria-label="'+esc(a.coverAlt||a.title)+'">';
  h+='<div class="ahc-shade"></div>';
  // v66 P2.10：余席独立角标（暖色底），与价格分离；售罄显示为“已满员”置灰角标
  var seatBadge='';
  if(status==='full'||stat.remaining===0) seatBadge='<span class="ahc-seat full">已满员</span>';
  else if(stat.remaining<=3 && status==='open') seatBadge='<span class="ahc-seat hot">'+esc(seat||('余 '+stat.remaining+' 席可报'))+'</span>';
  else if(seat) seatBadge='<span class="ahc-seat">'+esc(seat)+'</span>';
  h+='<div class="ahc-top">'+seatBadge+'</div>';
  h+='<div class="ahc-bottom"><h3>'+esc(a.title)+'</h3>'+
     '<div class="ahc-date">'+C.fmtMDW(C.parseISO(s.startAt))+' '+C.fmtHM(C.parseISO(s.startAt))+(cnt>=2?' · 共 '+cnt+' 场':'')+'</div></div>';
  h+='</div>';
  h+='<div class="ahc-info"><div class="ahc-loc">'+esc(a.location.name)+'</div>'+
     '<div class="ahc-price">'+U.money(a.pricePerPerson)+(a.priceUnit||'/人')+'<span class="ahc-go">查看详情 ›</span></div></div>';
  h+='</a>';
  return h;
}
V.activityHeroCard=activityHeroCard;

/* ===== v777 农场活动引流闭环（纯展示 + 动线，不碰报名/收款/价格内核） =====
   设计主线：学农耕知识 → 品尝一顿 → 采摘一箱带回家 → 培养目标客群（季付会员）。
   拆单口径：活动报名由活动自身链路结算，菜箱为听湖农场独立商品；用户端不展示收款主体名。
   活动 ID 仅作"展示映射"定位真实活动，价格/标题/场次一律读 st 数据，零硬编码。 */
// v780 形象系统：三步色点收敛到品牌绿系深浅（原棕#8B6F47/橙#C8763C 属失控色，删除）
var TRAIL_STEPS=[
  {id:'A-EDU',   no:'1', tone:'#2E7D57', label:'学农耕', desc:'下一场耕读研学，先认识脚下的土地'},
  {id:'A-OPEN',  no:'2', tone:'#1F5C3D', label:'吃一顿', desc:'从地里到餐桌，现摘现做的一餐'},
  {id:'A-HARVEST',no:'3', tone:'#17452F', label:'带一箱', desc:'下地自己摘，一份当季蔬菜带回家'}
];
function trailStepData(st){
  var list=TRAIL_STEPS.map(function(s){
    var a=C.findActivity(st,s.id);
    if(!a||!C.isItemVisible(st,'activities',a.id)) return null;
    var ss=st.sessions.filter(function(x){ return x.activityId===a.id&&C.sessionStatus(st,x.id)==='open'; })
      .sort(function(x,y){ return C.parseISO(x.startAt)-C.parseISO(y.startAt); });
    if(!ss.length) return null;
    return {no:s.no,tone:s.tone,label:s.label,desc:s.desc,a:a,s:ss[0],href:'#/activity/'+a.id+'?s='+ss[0].id};
  }).filter(Boolean);
  // 仅显示真实有场次的步骤，编号按展示顺序重排，避免 1/3/4 跳号破坏叙事
  list.forEach(function(x,i){ x.no=String(i+1); });
  return list;
}
/* v796：原 farmTrailStrip（首页/活动中心白色动线引导卡）已按用户要求移除。
   一条龙承接页 #/farm-trail 仍由下方 trailStepData 独立渲染，报名/价格内核不变。 */

/* V2-P5 首页活动中心：全部报名型活动统一入口（农场开放日/禾邻共学/听湖私厨）。
   筛选条 tab 来自 HOME_ACT_TABS；玩场共学/私厨分类按钮以 #/home?actTab=course|dining 直达。
   卡片复用 activityCard；空态与筛选态清晰区分；收款/报名仍走 V2 真实活动与场次数据。 */
function homeActivityCenter(st,q){
  var tabs=homeActTabs(st.content||C.defaultContent());
  var tab=q.actTab||'all';
  if(!tabs.some(function(t){return t.key===tab;})) tab='all';
  // 汇总全部当前有可报名/已满场次的活动
  var all=[];
  st.activities.forEach(function(a){
    if(!C.isItemVisible(st,'activities',a.id)) return; // v58 下架/删除的活动不展示
    if(['open_day','course','dining'].indexOf(a.type)<0) return; // 只收报名型活动；餐饮/饮品为点单型，留玩场
    var ss=st.sessions.filter(function(s){ return s.activityId===a.id && ['open','full'].indexOf(C.sessionStatus(st,s.id))>=0; })
      .sort(function(x,y){ return C.parseISO(x.startAt)-C.parseISO(y.startAt); });
    if(!ss.length) return;
    var open=ss.filter(function(s){ return C.sessionStatus(st,s.id)==='open'; });
    all.push({a:a,s:(open[0]||ss[0]),cnt:ss.length});
  });
  // v780 架构重排：默认"全部"tab 下把一条龙三步涉及的真实活动置顶，使上方引导条与下方卡片一致，
  //   消除"引导说学农耕/吃一顿/带一箱、卡片却是茶灸/私房菜"的调性错位；其余活动仍按时间排。
  var trailOrder=[];
  if(tab==='all'){
    (trailStepData(st)||[]).forEach(function(t){ if(trailOrder.indexOf(t.a.id)<0) trailOrder.push(t.a.id); });
    all.sort(function(x,y){
      var ix=trailOrder.indexOf(x.a.id), iy=trailOrder.indexOf(y.a.id);
      if(ix>=0&&iy>=0) return ix-iy;
      if(ix>=0) return -1;
      if(iy>=0) return 1;
      return C.parseISO(x.s.startAt)-C.parseISO(y.s.startAt);
    });
  }else{
    all.sort(function(x,y){ return C.parseISO(x.s.startAt)-C.parseISO(y.s.startAt); });
  }
  var list=all.filter(function(x){ return actInTab(x.a,tab); });
  // v66 P2.9：首页活动中心首屏只展示 3 张，完整列表收口到独立路由 /activities（不再 #/home 同路径跳转）
  var homeList=list.slice(0,3);
  var h='<div class="sec"><div class="sec-title"><h2>活动中心</h2>'+
        '<a class="more" data-nav="#/activities'+(tab!=='all'?'?actTab='+encodeURIComponent(tab):'')+'">查看全部 ›</a></div>';
  // v796：应用户要求删除首页活动中心的白色动线引导卡（占用首屏且无实际作用）。
  //   一条龙承接页 #/farm-trail、活动报名/价格内核均不受影响；独立活动页的同类卡也一并移除。
  // 筛选条（数据驱动，零主体硬编码；label 为分类名非主体名）
  h+='<div class="filters" role="tablist" aria-label="活动分类">'+tabs.map(function(t){
    return '<a data-nav="#/home?actTab='+encodeURIComponent(t.key)+'" class="chip'+(t.key===tab?' on':'')+'"'+(t.key===tab?' aria-current="true"':'')+'>'+esc(t.label)+'</a>';
  }).join('')+'</div>';
  if(!homeList.length){
    h+=U.empty(tab==='all'?'近期暂无可报名活动':'该分类近期暂无可报名活动','去农场看看',{act:'go',v:'farm'});
  }else{
    homeList.forEach(function(x){ h+=activityHeroCard(x.a,x.s,x.cnt); });
  }
  if(list.length>3) h+='<a data-nav="#/activities'+(tab!=='all'?'?actTab='+encodeURIComponent(tab):'')+'" class="act-more-btn">查看全部 '+list.length+' 场活动 ›</a>';
  h+='</div>';
  return h;
}

/* v66 P2.9：独立活动列表页 /activities —— 完整报名型活动清单，支持场景筛选。
   与首页共用数据源/筛选/卡片，仅展示数量不同；交易与报名链路完全复用，不新增内核。 */
V.activities=function(q){
  q=q||{};
  var st=S();
  var tabs=homeActTabs(st.content||C.defaultContent());
  var tab=q.actTab||'all';
  if(!tabs.some(function(t){return t.key===tab;})) tab='all';
  var all=[];
  st.activities.forEach(function(a){
    if(!C.isItemVisible(st,'activities',a.id)) return;
    if(['open_day','course','dining'].indexOf(a.type)<0) return;
    var ss=st.sessions.filter(function(s){ return s.activityId===a.id && ['open','full'].indexOf(C.sessionStatus(st,s.id))>=0; })
      .sort(function(x,y){ return C.parseISO(x.startAt)-C.parseISO(y.startAt); });
    if(!ss.length) return;
    var open=ss.filter(function(s){ return C.sessionStatus(st,s.id)==='open'; });
    all.push({a:a,s:(open[0]||ss[0]),cnt:ss.length});
  });
  all.sort(function(x,y){ return C.parseISO(x.s.startAt)-C.parseISO(y.s.startAt); });
  var list=all.filter(function(x){ return actInTab(x.a,tab); });
  var h=U.topbar('全部活动')+'<div class="page page-tab">';
  // v796：同上，移除独立活动页的白色动线引导卡，两处保持一致
  h+='<div class="filters" role="tablist" aria-label="活动分类">'+tabs.map(function(t){
    return '<a data-nav="#/activities?actTab='+encodeURIComponent(t.key)+'" class="chip'+(t.key===tab?' on':'')+'"'+(t.key===tab?' aria-current="true"':'')+'>'+esc(t.label)+'</a>';
  }).join('')+'</div>';
  if(!list.length){
    h+=U.empty(tab==='all'?'近期暂无可报名活动':'该分类近期暂无可报名活动','去农场看看',{act:'go',v:'farm'});
  }else{
    list.forEach(function(x){ h+=activityHeroCard(x.a,x.s,x.cnt); });
  }
  h+='</div>'+U.tabbar('play');
  return h;
};

/* 费用说明折叠区（v63）：仅展示退改/包含等规则，不再展示收款方/开票/支付方式（用户端零主体信息）。 */
/* v60 通用信息折叠：履约/说明/须知等干扰购买路径的内容默认收起，DOM 内文保留可复制（合规披露零删） */
/* v764：移除折叠交互——所有说明/须知类信息默认展开、完整可见（合规披露零删，仅把收起态改为常显）。
   保留 .fee-fold/.fold-body 外壳与样式，去掉 details/summary 与「点击展开」提示。 */
function infoFold(title,innerHtml){
  return '<div class="sec fee-fold"><div class="fold-title">'+esc(title)+'</div>'+
    '<div class="fold-body">'+innerHtml+'</div></div>';
}
function feeTicketFold(sellerKey,notes){
  var rows='';
  (notes||[]).forEach(function(n){ rows+='<div class="row"><span class="k">'+esc(n[0])+'</span><span class="v">'+esc(n[1])+'</span></div>'; });
  return '<div class="sec fee-fold"><div class="fold-title">费用说明</div>'+
    '<div class="fold-body">'+rows+'</div></div>';
}

/* v777 农场一条龙承接页 #/farm-trail：线下场景码（采摘区/餐桌）兜底落点 + 完整动线说明。
   纯展示；菜箱价格/名称读快照，活动读 st；不展示收款主体、不改报名与交易内核。 */
V.farmTrail=function(){
  var st=S(), steps=trailStepData(st);
  var h=U.topbar('到农场一条龙')+'<div class="page">';
  h+='<div class="hero"><h1>到农场，过一天</h1><p>学农耕知识 → 采摘一箱带回家 → 订一季餐桌</p></div>';
  h+='<div class="trail-intro">把一季的鲜，走成一条看得见、尝得到、带得走的路。每一步都真实发生，最后一步把这一季的餐桌，交给同一片土地。</div>';
  h+='<div class="trail-list">';
  steps.forEach(function(x){
    h+='<a data-nav="'+x.href+'" class="trail-card"><span class="trail-no" style="background:'+x.tone+'">'+esc(x.no)+'</span>'+
       '<div class="trail-body"><div class="trail-label">'+esc(x.label)+'</div><div class="trail-title">'+esc(x.a.title)+'</div>'+
       '<div class="trail-desc">'+esc(x.desc)+'</div><div class="trail-meta">'+C.fmtMDW(C.parseISO(x.s.startAt))+' · '+U.money(x.a.pricePerPerson)+esc(x.a.priceUnit||'/人')+' · 立即报名 ›</div></div></a>';
  });
  // 末步：带走一箱（读真实菜箱数据，价格零硬编码）
  var bx=C.visibleBoxes(st)[0];
  if(bx){
    h+='<a data-nav="#/farm/boxes" class="trail-card trail-box"><span class="trail-no" style="background:#1a4d3c">'+(steps.length+1)+'</span>'+
       // v785 B方案 P0-2：删除外泄的运营术语"培养目标客群"，与首页引导条 406 行口径统一。
       '<div class="trail-body"><div class="trail-label">订一季 · 把餐桌交给同一片土地</div><div class="trail-title">把这一季的餐桌，交给同一片土地</div>'+
       '<div class="trail-desc">单箱 '+U.money(bx.pricePerBox)+'/箱（'+esc(boxSpecLine(bx))+'），或订一整季按约 3 天配送。</div>'+
       '<div class="trail-meta">了解菜箱与订阅 ›</div></div></a>';
  }
  h+='</div>';
  h+='<div class="sec card" style="padding:12px"><div class="status-line">活动报名与菜箱为两笔独立订单，分开下单、各自结算；菜箱由听湖农场独立配送。价格为展示参考，以结算页与《美好生活订阅服务协议》及附件权益表为准。</div></div>';
  h+='</div>'+U.tabbar('farm');
  return h;
};

/* ========== P3 活动详情 ========== */
V.activity=function(id,q){
  var st=S(), a=C.findActivity(st,id);
  if(!a) return V.notFound();
  var am=C.getActivityMedia(id)||{}; // v37 活动图库（封面/多图/简介）
  var all=st.sessions.filter(function(s){ return s.activityId===id; });
  var ss=all.filter(function(s){ return C.sessionStatus(st,s.id)!=='ended'; })
    .sort(function(x,y){ return C.parseISO(x.startAt)-C.parseISO(y.startAt); });
  var sid=q.s, chosen=ss.find(function(s){return s.id===sid;});
  if(!chosen||C.sessionStatus(st,chosen.id)==='ended'){
    var open=ss.filter(function(s){return C.sessionStatus(st,s.id)==='open';});
    chosen=open[0]||ss[0]||all[0];
  }
  if(!chosen) return V.notFound();
  var sid2=chosen.id, stat=C.sessionSold(st,sid2), status=C.sessionStatus(st,sid2);
  var me=curUser();
  var booked=me?C.userBookedAt(st,me.id,sid2):0;
  var qty=(global.VSTATE&&global.VSTATE.qty)||1;
  var upper=Math.min(stat.remaining, 6-booked);
  if(qty>upper) qty=Math.max(1,upper);
  var h=U.topbar('活动详情')+'<div class="page">';
  /* ===== v39 四层重构：① 海报即主视觉（完整竖版，点开放大） ===== */
  var poster=am.poster||am.cover||a.cover||'';
  var posterAlt=am.posterAlt||am.coverAlt||a.coverAlt||a.title;
  if(poster){
    h+='<div class="act-poster"><button type="button" class="act-poster-btn" data-act="viewImage" data-src="'+esc(poster)+'" data-alt="'+esc(posterAlt)+'" aria-label="点开放大海报">'+
       '<img src="'+esc(poster)+'" alt="'+esc(posterAlt)+'" loading="lazy" decoding="async">'+
       '<span class="act-poster-zoom">点开看大图 ⤢</span></button></div>';
  }
  /* ===== ② 主信息区：标题一次 · 副标题一次 · 一行关键事实（日期/地点/费用） =====
     v41 减法重构：撤掉重复的票根表、标签墙、独立导语；海报做氛围，文字只给决策所需。 */
  var sessLabel=C.fmtFullHM(C.parseISO(chosen.startAt));
  h+='<div class="act-heading">'+
     '<h1 class="act-title">'+esc(a.title)+'</h1>'+
     (a.subtitle?'<p class="act-subtitle">'+esc(a.subtitle)+'</p>':'')+
     '<div class="act-facts">'+
       '<span class="af-item"><span class="af-ico">◷</span>'+esc(sessLabel)+'</span>'+
       '<span class="af-item"><span class="af-ico">◎</span>'+esc(a.location.name)+'</span>'+
       '<span class="af-item af-price"><span class="af-ico">¥</span>'+U.money(a.pricePerPerson).replace(/^¥/,'')+esc(a.priceUnit||'/人')+'</span>'+
     '</div></div>';
  /* ===== v43 详情文字默认展开：去掉 L2 摘要与截断导语，避免与展开原文重复 =====
     L1 海报/标题/关键事实、场次、往期现场、交易内核全部不动。 */
  h+='<div class="sec act-detail"><div class="act-detail-hd">活动详情 · 流程 · 须知</div><div class="act-detail-body">'+
     '<h3>活动介绍</h3><p>'+esc(a.summary)+'</p>'+
     (am.intro?'<div class="act-intro">'+String(am.intro).split('\n').map(function(ln){return ln?'<p>'+esc(ln)+'</p>':'<br>';}).join('')+'</div>':'')+
     (a.teacher?'<div class="card" style="padding:12px"><b>讲师 · '+esc(a.teacher.name)+'</b><div class="status-line">'+esc(a.teacher.title)+'</div></div>':'')+
     (Array.isArray(a.agenda)&&a.agenda.length?'<h3>活动流程</h3><div class="act-agenda">'+
       a.agenda.map(function(x){return '<div class="ag-item"><div class="ag-time">'+esc(x.time)+'</div><div class="ag-body"><b>'+esc(x.title)+'</b>'+
         (x.desc?'<div class="ag-desc">'+esc(x.desc)+'</div>':'')+'</div></div>';}).join('')+'</div>':'')+
     '<h3>费用包含</h3><ul>'+(a.includes||[]).map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>'+
     ((a.notices&&a.notices.length)?'<h3>注意事项</h3><ul>'+a.notices.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>':'')+
     (a.audience&&a.audience.length?'<h3>适合人群</h3><div>'+a.audience.map(function(x){return '<span class="tag">'+esc(x)+'</span>';}).join('')+'</div>':'')+
     // v41：地址收进须知，不再单独成块；地点名已在主信息区，这里只给详细地址+复制
     (a.location&&a.location.address&&a.location.address!=='原文未提及'?'<h3>集合地点</h3><div class="act-addr-inline"><span>'+esc(a.location.address)+'</span><button type="button" class="btn btn-xs" data-act="copyaddr">复制</button></div>':'')+
     '</div></div>';
  // v41：仅多场次才显示切换区（单场次日期已并入主信息区，避免重复）
  if(ss.length>1){
    h+='<div class="sec"><h3 style="margin:0 0 8px">选择场次</h3><div class="filters">'+ss.map(function(s){
      var on=s.id===sid2, stt=C.sessionStatus(st,s.id), sr=C.sessionSold(st,s.id);
      var d=new Date(C.parseISO(s.startAt)+8*3600*1000);
      var lab=(d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日 '+C.WEEK[C.dow(C.parseISO(s.startAt))];
      var sub=stt==='full'?'已满':(stt==='open'?U.seatText(sr.remaining,stt):(stt==='closed'?'已截止':stt==='ongoing'?'进行中':'已结束'));
      return '<a data-nav="#/activity/'+id+'?s='+s.id+'" class="chip chip-2l'+(on?' on':'')+'"><span class="chip-main">'+lab+'</span><span class="chip-sub">'+C.fmtHM(C.parseISO(s.startAt))+' · '+sub+'</span></a>';
    }).join('')+'</div></div>';
  }
  if(me){
    var pp=st.orders.filter(function(o){return o.userId===me.id&&o.type==='activity'&&o.sessionId===sid2&&o.status==='pending_pay';})[0];
    if(pp) h+='<div class="sec card" style="padding:12px;border-color:var(--gold)"><span class="status-line">你有 1 笔待支付订单，剩余 <b data-countdown="'+pp.orderNo+'">--:--</b></span> <a class="btn btn-sm primary" data-nav="#/order/'+pp.id+'/pay">去支付</a></div>';
  }
  /* ===== 图库：海报之外的实拍图（导师介绍 / 菜单图等）；后台「图片管理」在此落地 ===== */
  var galImgs=(Array.isArray(am.images)?am.images:[]).filter(function(p){
    if(!p) return false;
    var src=(typeof p==='string')?p:(p.src||'');
    return src && src!==poster && src!==a.cover; // 与海报同图的跳过，避免重复
  });
  if(galImgs.length){
    h+='<div class="sec"><h3 style="margin:0 0 4px">导师 · 课程实拍</h3>'+
       '<p class="status-line" style="margin:0 0 10px">点开看大图</p><div class="menu-gallery">'+
       galImgs.map(function(p,ix){
         var src=(typeof p==='string')?p:(p.src||'');
         var alt=(typeof p==='string')?(a.title+' 实拍 '+(ix+1)):(p.alt||a.title+' 实拍 '+(ix+1));
         return '<button type="button" class="shot-item" data-act="viewImage" data-src="'+esc(src)+'" data-alt="'+esc(alt)+'" aria-label="点开看大图">'+
                U.imgFit(src,alt)+'</button>';
       }).join('')+'</div></div>';
  }
  /* ===== ④ 往期现场：真实照片墙建立信任；新活动显示"首场期待中" ===== */
  var shots=Array.isArray(am.pastShots)?am.pastShots:(Array.isArray(a.pastShots)?a.pastShots:[]);
  if(shots.length){
    /* v797（应用户要求）：往期现场由单列大图改为 3 列九宫格缩略图（方形裁切），点开全屏看单图并可左右翻页。
       保留 menu-gallery 以复用 A.viewImage 的同组收集 scope；act-past-gallery 为专用样式作用域，不影响其他图集。 */
    h+='<div class="sec"><div class="gal-eyebrow">GALLERY</div>'+
       '<h3 style="margin:0 0 4px">往期现场</h3>'+
       '<p class="status-line" style="margin:0 0 10px">真实发生过的样子 · 点开放大、左右翻页</p>'+
       '<div class="menu-gallery act-past-gallery">'+
       shots.map(function(im,ix){
         var src=(im&&im.src)||(typeof im==='string'?im:'');
         var cap=(im&&im.cap)||'';
         return U.galleryImg(src,a.title+' 往期现场 '+(ix+1)+(cap?' · '+cap:''));
       }).join('')+'</div></div>';
  }else{
    h+='<div class="sec card act-noshot" style="padding:14px;text-align:center"><div style="font-weight:600;margin-bottom:4px">首场期待中</div>'+
       '<div class="status-line" style="margin:0">这场活动尚未举办，待第一场结束后会更新真实现场照片。</div></div>';
  }
  // v41：删掉独立退改卡（与票据折叠重复）；票据折叠只留支付/票据口径与退改规则一次
  h+=feeTicketFold(a.sellerKey,[
    ['退改规则', a.camp?C.COURSE_REFUND_NOTE:'开始前 48 小时以上全额退款，48 小时内不退款；开始前 2 小时截止报名。']
  ]);
  // v777 采摘带走卡：听湖农场采集体验活动，承接"带一箱回家"动线；菜箱读真实数据，独立结算、不暴露主体
  if(['A-OPEN','A-HARVEST','A-EDU'].indexOf(a.id)>=0){
    var _bx=C.visibleBoxes(st)[0];
    var _take='<div class="take-home-card"><div class="thc-eyebrow">带一箱回家 · 听湖农场</div>'+
      '<div class="thc-title">来都来了，把这一季的鲜带回去</div>'+
      (_bx?'<div class="thc-desc">单箱 '+U.money(_bx.pricePerBox)+'/箱（'+esc(boxSpecLine(_bx))+'），下地自己摘。</div>':'')+
      '<div class="thc-note">菜箱与本场活动分开下单、各自结算；订阅按约 3 天配送，以实际配送为准。</div>'+
      '<a data-nav="#/farm/boxes" class="thc-btn">看看菜箱 · 带走一箱 ›</a></div>';
    h+=_take;
  }
  var bb=activityBottomBar(st,a,chosen,status,stat,booked,qty);
  // 把限购提示（btn-reason）从底栏析出，避免与步进器/按钮/合计挤在一行
  var reasonMatch=bb.match(/<div class="btn-reason">([\s\S]*?)<\/div>/);
  var reasonHtml=reasonMatch?reasonMatch[0]:'';
  var bbMain=reasonMatch?bb.replace(reasonMatch[0],''):bb;
  if(reasonHtml) h+='<div class="sec" style="margin:-4px 0 10px;text-align:center">'+reasonHtml.replace('btn-reason','btn-reason-inline')+'</div>';
  h+='</div><div class="bottom-bar">'+bbMain+
     '<div class="amt" style="font-size:14px;flex:0 0 auto;white-space:nowrap">合计 '+U.money(a.pricePerPerson*qty)+'</div></div>';
  return h;
};
function activityBottomBar(st,a,s,status,stat,booked,qty){
  var upper=Math.min(stat.remaining,6-booked);
  if(status==='ongoing'||status==='ended') return U.primaryBtn('活动已结束','noop',{disabled:true});
  if(status==='closed') return U.primaryBtn('报名已截止','noop',{disabled:true});
  var me=curUser();
  var pp=me?st.orders.filter(function(o){return o.userId===me.id&&o.type==='activity'&&o.sessionId===s.id&&o.status==='pending_pay';})[0]:null;
  if(pp) return '<a class="btn primary block" data-nav="#/order/'+pp.id+'/pay">去支付</a>';
  // v66 P2.1：剩 0 席按钮置灰“已满员”，并给“看下期/其他场次”入口，不显示“立即报名”
  if(status==='full'||stat.remaining<=0) return U.primaryBtn('已满员','noop',{disabled:true})+
    '<a data-nav="#/activities" class="btn secondary block" style="margin-top:8px">看看其他场次 / 下期 ›</a>';
  if(booked>=6) return U.primaryBtn('已达报名上限','noop',{disabled:true})+'<div class="btn-reason">你在本场已报 6 人，已达上限</div>';
  var hr;
  if(stat.remaining<=6-booked) hr='剩余 '+stat.remaining+' 席';
  else if(booked>0) hr='你已报 '+booked+' 人，本场最多还可报 '+(6-booked)+' 人';
  else hr='每人每场最多报 6 人';
  return '<div style="display:flex;gap:8px;align-items:center;flex:1;min-width:0">'+U.stepper('actqty',qty,1,Math.max(1,upper))+
    '<button type="button" class="btn primary" style="flex:1;min-width:0;padding:0 10px" data-act="joinActivity" data-id="'+s.id+'">立即报名</button></div>'+
    '<div class="btn-reason">'+esc(hr)+'</div>';
}

/* ========== 表单字段 ========== */
function field(key,label,val,type,ph){
  var max=type==='tel'?' maxlength="11"':'';
  return '<div class="field"><label for="f-'+key+'">'+label+'</label><input id="f-'+key+'" data-field="'+key+'" type="'+type+'"'+(type==='tel'?' inputmode="numeric"':'')+max+' value="'+esc(val)+'" placeholder="'+esc(ph)+'"><span class="err" data-err="'+key+'"></span></div>';
}
function fieldRemark(key,label,val){
  return '<div class="field"><label for="f-'+key+'">'+label+' <span class="counter" data-counter="'+key+'">'+val.length+'/50</span></label><textarea id="f-'+key+'" data-field="'+key+'" maxlength="50" placeholder="如孩子年龄、饮食禁忌">'+esc(val)+'</textarea><span class="err" data-err="'+key+'"></span></div>';
}
V.field=field; V.fieldRemark=fieldRemark;

/* ========== P4 活动确认订单 ========== */
V.checkoutActivity=function(){
  var st=S(), d=global.VSTATE.checkout;
  if(!d||d.type!=='activity') return V.notFound();
  var s=C.findSession(st,d.sid); if(!s) return V.notFound();
  var a=C.findActivity(st,s.activityId);
  var me=curUser();
  var name=d.contactName!==undefined?d.contactName:(me?me.lastContactName||'':'');
  var phone=d.contactPhone!==undefined?d.contactPhone:(me?me.phone:'');
  var remark=d.remark||'';
  var h=U.topbar('确认订单')+'<div class="page">';
  h+='<div class="card" style="padding:12px"><h3 style="margin:0 0 8px">'+esc(a.title)+'</h3>'+
     '<div class="row"><span class="k">场次</span><span class="v">'+C.fmtFullHM(C.parseISO(s.startAt))+'</span></div>'+
     '<div class="row"><span class="k">地点</span><span class="v">'+esc(a.location.name)+'</span></div>'+
     '<div class="row"><span class="k">人数</span><span class="v">'+d.qty+' 人</span></div>'+
     '<div class="row"><span class="k">单价</span><span class="v">'+U.money(a.pricePerPerson)+'/人</span></div>'+
     '<div class="row"><span class="k">合计</span><span class="v price">'+U.money(a.pricePerPerson*d.qty)+'</span></div></div>';
  h+='<div class="sec" style="margin-top:14px">'+field('contactName','联系人姓名',name,'text','如林小满')+
     field('contactPhone','手机号',phone,'tel','11 位手机号')+fieldRemark('remark','备注',remark)+'</div>';
  h+='<div class="sec card" style="padding:12px"><div class="status-line">退改：开始前 48 小时以上可申请全额退款；开始前 48 小时内不可退款。</div></div>';
  h+='</div><div class="bottom-bar"><div class="amt">合计 '+U.money(a.pricePerPerson*d.qty)+'</div>'+
     '<button type="button" class="btn primary" data-act="submitOrder">提交订单并支付</button></div>';
  return h;
};

/* ========== P6 支付结果 ========== */
V.result=function(){
  var st=S(), o=st.orders.find(function(x){return x.id===global.VSTATE.resultId;});
  if(!o) return V.notFound();
  var h=U.topbar('',{back:false})+'<div class="page"><div style="text-align:center;padding:24px 0">';
  h+='<div style="width:56px;height:56px;border-radius:50%;background:var(--brand);color:#fff;font-size:30px;line-height:56px;margin:0 auto 12px">✓</div>';
  if(o.type==='activity'){
    h+='<h2>报名成功</h2><div class="code-num">'+fmtCode6(o.code)+'</div><p class="status-line">到场后向工作人员出示核销码</p>'+
       '<div class="card" style="padding:12px;text-align:left;margin-top:16px">'+
       '<div class="row"><span class="k">场次</span><span class="v">'+esc(o.snapshot.title)+'</span></div>'+
       '<div class="row"><span class="k">时间</span><span class="v">'+esc(o.snapshot.when)+'</span></div>'+
       '<div class="row"><span class="k">地点</span><span class="v">'+esc(o.snapshot.place)+'</span></div>'+
       '<div class="row"><span class="k">人数</span><span class="v">'+o.snapshot.qty+' 人</span></div>'+
       '<div class="row"><span class="k">实付</span><span class="v price">'+U.money(o.amount)+'</span></div></div>';
    h+='<a class="btn block" style="margin-top:16px" data-nav="#/home">返回首页</a><a class="btn primary block" style="margin-top:10px" data-nav="#/order/'+o.id+'">查看订单</a>';
  }else if(o.type==='box'){
    var isDel=o.snapshot.fulfillment==='delivery';
    h+='<h2>预订成功</h2><div class="code-num">'+fmtCode6(o.code)+'</div>'+
       '<p class="status-line">'+(isDel
         ?'预计 '+C.fmtMDW(C.parseISO(o.snapshot.pickupDate))+' 当日配送到家 · 收货人 '+esc((o.snapshot.address||{}).name||'')+' '+esc(maskPhone((o.snapshot.address||{}).phone||''))
         :C.fmtMDW(C.parseISO(o.snapshot.pickupDate))+' 09:00–18:00 到'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'出示提货码')+'</p>'+
       '<div class="card" style="padding:12px;text-align:left;margin-top:16px">'+o.snapshot.items.map(function(it){return '<div class="row"><span class="k">'+esc(it.name)+'</span><span class="v">×'+it.qty+'</span></div>';}).join('')+
       '<div class="row"><span class="k">实付</span><span class="v price">'+U.money(o.amount)+'</span></div></div>';
    h+='<a class="btn block" style="margin-top:16px" data-nav="#/home">继续逛逛</a><a class="btn primary block" style="margin-top:10px" data-nav="#/order/'+o.id+'">查看订单</a>';
  }else if(o.type==='retail'){
    var isDel2=o.snapshot.fulfillment==='delivery';
    h+='<h2>下单成功</h2><div class="code-num">'+fmtCode6(o.code)+'</div>'+
       '<p class="status-line">'+(isDel2
         ?'将配送到家 · 收货人 '+esc((o.snapshot.address||{}).name||'')+' '+esc(maskPhone((o.snapshot.address||{}).phone||''))
         :C.fmtMDW(C.parseISO(o.snapshot.pickupDate))+' 起 09:00–18:00 到'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'出示提货码')+'</p>'+
       '<div class="card" style="padding:12px;text-align:left;margin-top:16px">'+o.snapshot.items.map(function(it){return '<div class="row"><span class="k">'+esc(it.name)+'</span><span class="v">'+U.money(it.unitPrice)+' ×'+it.qty+'</span></div>';}).join('')+
       '<div class="row"><span class="k">实付</span><span class="v price">'+U.money(o.amount)+'</span></div></div>';
    h+='<a class="btn block" style="margin-top:16px" data-nav="#/home">继续逛逛</a><a class="btn primary block" style="margin-top:10px" data-nav="#/order/'+o.id+'">查看订单</a>';
  }else if(o.type==='space'){
    h+='<h2>预约成功'+(o.snapshot.audit?'（待商家确认）':'')+'</h2><div class="code-num">'+fmtCode6(o.code)+'</div>'+
       '<p class="status-line">'+esc(o.snapshot.when)+' 到'+esc(o.snapshot.place||C.venueName('play-meishi'))+'出示核销码</p>'+
       '<div class="card" style="padding:12px;text-align:left;margin-top:16px">'+
       '<div class="row"><span class="k">场地</span><span class="v">'+esc(o.snapshot.title)+'</span></div>'+
       '<div class="row"><span class="k">时段</span><span class="v">'+C.fmtMDW(C.parseISO(o.snapshot.date))+' '+esc(o.snapshot.slotLabel)+'</span></div>'+
       '<div class="row"><span class="k">人数</span><span class="v">'+o.snapshot.qty+' 人</span></div>'+
       (o.snapshot.memberSaved>0?'<div class="row"><span class="k">'+esc(o.snapshot.memberLabel)+'</span><span class="v">会员价已省 '+U.money(o.snapshot.memberSaved)+'</span></div>':'')+
       '<div class="row"><span class="k">实付</span><span class="v price">'+U.money(o.amount)+'</span></div></div>'+
       (o.snapshot.overtimeNote?'<div class="sec card" style="padding:12px;text-align:left;margin-top:10px"><div class="status-line" style="color:var(--color-warning)">'+esc(o.snapshot.overtimeNote)+'</div></div>':'')+
       '<a class="btn block" style="margin-top:16px" data-nav="#/home">返回首页</a><a class="btn primary block" style="margin-top:10px" data-nav="#/order/'+o.id+'">查看订单</a>';
  }else if(o.type==='dining'){
    h+='<h2>预订成功</h2><div class="code-num">'+fmtCode6(o.code)+'</div>'+
       '<p class="status-line">'+esc(o.snapshot.when)+' 到'+esc(o.snapshot.place||C.venueName('play-meishi'))+'出示核销码</p>'+
       '<div class="card" style="padding:12px;text-align:left;margin-top:16px">'+
       '<div class="row"><span class="k">餐饮</span><span class="v">'+esc(o.snapshot.title)+'</span></div>'+
       '<div class="row"><span class="k">人数</span><span class="v">'+o.snapshot.qty+' '+(o.snapshot.isEvent?'位':'人')+'</span></div>'+
       (o.snapshot.venueNote?'<div class="row"><span class="k">场地</span><span class="v">'+esc(o.snapshot.venueNote)+'</span></div>':'')+
       '<div class="row"><span class="k">实付</span><span class="v price">'+U.money(o.amount)+'</span></div></div>'+
       '<a class="btn block" style="margin-top:16px" data-nav="#/home">返回首页</a><a class="btn primary block" style="margin-top:10px" data-nav="#/order/'+o.id+'">查看订单</a>';
  }else if(o.type==='drink'){
    var mkR={queued:'待制作',making:'制作中',ready:'可取餐'}[o.snapshot.make]||'待制作';
    h+='<h2>点单成功</h2><div class="code-num">'+fmtCode6(o.code)+'</div>'+
       '<p class="status-line">'+esc(o.snapshot.servicePointLabel||'')+' · '+mkR+' · '+esc(o.snapshot.readyHint||'约 10 分钟后可取')+'</p>'+
       '<div class="card" style="padding:12px;text-align:left;margin-top:16px">'+o.snapshot.items.map(function(it){return '<div class="row"><span class="k">'+esc(it.name)+'<span class="status-line">'+esc(it.spec||'')+'</span></span><span class="v">'+U.money(it.unitPrice)+' ×'+it.qty+'</span></div>';}).join('')+
       (o.snapshot.cardUses>0?'<div class="row"><span class="k">次卡抵扣</span><span class="v">'+o.snapshot.cardUses+' 次</span></div>':'')+
       (o.snapshot.memberFree?'<div class="row"><span class="k">'+esc(o.snapshot.memberFree)+'</span><span class="v">畅饮免单</span></div>':'')+
       '<div class="row"><span class="k">实付</span><span class="v price">'+U.money(o.amount)+'</span></div></div>'+
       '<a class="btn block" style="margin-top:16px" data-nav="#/home">返回首页</a><a class="btn primary block" style="margin-top:10px" data-nav="#/order/'+o.id+'">查看订单</a>';
  }else if(o.type==='subscription'){
    h+='<h2>订阅成功</h2><div class="code-num">'+fmtCode6(o.code)+'</div>'+
       '<p class="status-line">'+esc(o.snapshot.title)+' · 登记成员 '+o.snapshot.members+' 人</p>'+
       '<div class="card" style="padding:12px;text-align:left;margin-top:16px">'+
       '<div class="row"><span class="k">首次配送</span><span class="v">'+C.fmtMDW(o.snapshot.firstDeliveryMs)+'（周一/周五，以农场通知为准）</span></div>'+
       '<div class="row"><span class="k">服务期</span><span class="v">'+(C.SUB_PLANS[o.snapshot.mode]||{}).days+' 天（自首次配送日起算）</span></div>'+
       '<div class="row"><span class="k">实付</span><span class="v price">'+U.money(o.amount)+'</span></div></div>'+
       '<div class="status-line" style="margin-top:10px">12:00 前下单当日配送；可备注忌口。会员权益（空间折扣/茶饮畅饮）自首次配送日起生效。</div>'+
       '<a class="btn block" style="margin-top:16px" data-nav="#/subscription">查看我的订阅</a><a class="btn primary block" style="margin-top:10px" data-nav="#/home">返回首页</a>';
  }else{
    var card=st.cards.find(function(c){return c.orderId===o.id;});
    h+='<h2>购买成功</h2><p>'+esc(C.CARD_NAME)+'</p><p class="status-line">剩余 10/10 次 · 有效期至 '+(card?C.fmtMD(C.parseISO(card.validUntil)):'')+'</p>'+
       '<a class="btn primary block" style="margin-top:16px" data-nav="#/card/'+(card?card.id:'')+'">查看次卡</a><a class="btn block" style="margin-top:10px" data-nav="#/home">返回首页</a>';
  }
  // v76 P1：结果页闭环——保存凭证 / 加入日历 / 分享次级动作，纯展示层，读已有订单字段
  h+=resultFollowup(o);
  h+='</div></div>';
  return h;
};
/* v76 P1：订单结果闭环动作条。
   ① 保存凭证：把订单号+核销码+时间地点拼成文本复制（复用 A.copy，无新增数据结构）。
   ② 加入日历：生成 .ics 日历文件下载（时间取快照真实字段，缺失则不显示该按钮）。
   ③ 分享：调起系统分享/复制凭证（Web 分享能力不可用时降级为复制）。
   全部只读 o.snapshot 既有字段，不写订单、不碰交易内核。 */
function resultFollowup(o){
  var s=o.snapshot||{};
  var when=s.when||(s.pickupDate?C.fmtMDW(C.parseISO(s.pickupDate))+' 09:00–18:00':'');
  var place=s.place||(s.pickupVenueId?C.venueName(s.pickupVenueId):'');
  var receipt='禾安四季订单凭证\n订单号：'+o.id+'\n核销码：'+fmtCode6(o.code)+
    (s.title?'\n项目：'+s.title:'')+(when?'\n时间：'+when:'')+(place?'\n地点：'+place:'')+'\n实付：'+U.money(o.amount);
  var h='<div class="result-followup" data-receipt="'+esc(receipt)+'" data-code="'+fmtCode6(o.code)+'">';
  h+='<div class="rf-hint">凭证已生成，可保存或分享给同行的人</div><div class="rf-row">'+
     '<button type="button" class="rf-btn" data-act="saveReceipt">保存凭证</button>'+
     (when?'<button type="button" class="rf-btn" data-act="addCalendar">加入日历</button>':'')+
     '<button type="button" class="rf-btn" data-act="shareReceipt">分享</button></div></div>';
  return h;
}
V.fmtCode6=fmtCode6; V.fmtCode8=fmtCode8;

V.notFound=function(){
  return U.topbar('禾安四季',{back:false})+'<div class="page">'+U.empty('页面不存在','去首页',{act:'go',v:'home'})+'</div>'+U.tabbar('home');
};

/* ========== 信任锚点：本周箱含 + 本周备菜家庭数（无图、辅助层、真实数据） ========== */
// 设计意图：订阅信任不靠按钮大小，靠「看见即将加入的节奏」。
// ① 本周箱含：可横向滑动的作物名小标签（无图片，避免把注意力从节奏条拉走），每周随批次更新。
// ② 家庭数：主语为农场（规避邻居隐私），数字=max(运营录入基准, 本期真实下单去重数)。
function trustStrip(ab,st){
  st=st||S();
  if(!ab){
    return '<div class="trust-strip">'+
      '<div class="trust-row"><span class="trust-label">本周箱含</span><span class="trust-sub">下期采收清单公布后更新</span></div>'+
      '</div>';
  }
  var crops=(Array.isArray(ab.weeklyBox)&&ab.weeklyBox.length)?ab.weeklyBox:['青笋','豌豆尖','土鸡蛋','白萝卜','菠菜'];
  var hh=C.weeklyHouseholds(st,ab);
  var chips=crops.map(function(c){ return '<span class="crop-chip">'+esc(c)+'</span>'; }).join('');
  return '<div class="trust-strip">'+
    '<div class="trust-row"><span class="trust-label">本周箱含</span>'+
      '<div class="crop-scroll" role="list" aria-label="本周菜箱包含的作物">'+chips+'</div></div>'+
    '<div class="trust-row households"><span class="trust-sub">听湖农场本周为 <b>'+hh+'</b> 个家庭备菜 · 清单随每周收获更新</span></div>'+
  '</div>';
}
V.trustStrip=trustStrip;

/* ========== 菜箱卡片与主按钮（P1/P7/P9 共用，C16 同规则） ========== */
function boxLimitInfo(bx,ab){
  var st=S(), me=curUser(), uid=me?me.id:null;
  var lim=C.boxLimit(st,uid,bx.id,ab.id);
  return lim;
}
// featured=true：本周主推（唯一实心主色按钮 + 主推标签）；其余为次级描边入口。默认 true 保持农场/详情页行为不变。
// showSkip：仅首页主推箱且已登录时显示「本周跳过」次级入口（辅助灰文字，不抢主按钮）。
// decision=true（v76 P0，仅首页主推）：升级为决策卡——价格/余量最大字号 + 价值一句话 + 截单轻量标签内聚。
function boxCard(bx,ab,featured,showSkip,decision){
  if(featured===undefined) featured=true;
  var st=S(), lim=boxLimitInfo(bx,ab);
  var low=lim.stockRem>0&&lim.stockRem<=3;
  var soldout=lim.stockRem===0;
  if(decision&&ab){
    // 决策卡：一次扫视完成「值不值/还有没有/什么时候截」三个判断；全部读快照字段，不写死
    // v783：截单/自提时间已上提到首屏节奏信息条，本卡不再计算/展示，故移除 hrs/urgent 局部变量
    var valueLine=(ctValue(st,bx));
    // v785 B方案 P1-2：整卡可点进详情（大图/价格/价值行皆是热区），主按钮在卡片外兄弟节点、点击不冲突。
    var h='<div class="list-card decision-card" data-act="go" data-v="box" data-id="'+bx.id+'" role="link" aria-label="查看'+esc(bx.name)+'详情">';
    h+='<div class="dc-head"><span class="tag rec">本周主推</span><span class="dc-name" data-act="go" data-v="box" data-id="'+bx.id+'">'+esc(bx.name)+' ›</span></div>';
    h+=valueLine?'<div class="dc-value">'+esc(valueLine)+'</div>':'';
    h+='<div class="dc-figures"><div class="dc-price"><span class="dc-cur">¥</span>'+U.money(bx.pricePerBox).replace(/^[¥￥]/,'')+'<span class="dc-unit">/箱</span></div>'+
       '<div class="dc-stock'+(low?' low':'')+'">'+(soldout?'本期已售罄':'当季菜 · 按箱现配')+'</div></div>';
    // v783 D4：删除决策卡内重复的截单/自提标签（dc-tags），避免首屏两处重复说同一件事。
    //   v793：首屏取菜安排信息条已按用户要求移除，截单时间由主按钮下方 cutTip 承担；字段仍全部读快照，不改交易数据。
    // v76：固定宽高比容器，图片成败都不改变卡片高度，避免布局偏移导致点击坐标失效；pointer-events 交给名称链接处理进详情
    h+='<div class="dc-thumb">'+imgInner(bx.cover,bx.coverAlt)+'</div>';
    h+='</div>';
    // 主按钮：主色实心、全宽 ≥44px，首屏可见（跟随决策卡紧随其后）
    // v762 ①：稀缺信号贴近 CTA——在主按钮上沿加一行轻量小字（数值读快照 lim.stockRem / ab.cutoffAt，不写死）。
    //   仅在「可售且有余量」时显示，避免售罄/跳过等状态下仍说「仅剩 N 箱」造成语义冲突。
    //   价格行保留余量做双锚点，封面图不动。
    // v780：稀缺话术中性化——数字如实、去"仅剩"催促感
    var near = (lim.stockRem>0 && lim.max>0 && ab)
      ? '<div class="dc-near">本期 '+lim.stockRem+' 箱可订 · 先订先安排</div>' : '';
    h+='<div class="box-main">'+near+boxMainBtn(bx,ab,lim,true)+skipLink(bx,ab,showSkip)+'</div>';
    return h;
  }
  var h='<div class="list-card'+(featured?' featured':'')+'"><div class="imgbox" style="width:104px;flex:none;border-radius:var(--r-tag)" data-act="go" data-v="box" data-id="'+bx.id+'">'+imgInner(bx.cover,bx.coverAlt)+'</div>'+
    '<div class="info" data-act="go" data-v="box" data-id="'+bx.id+'"><h3>'+(featured?'<span class="tag rec">本周主推</span>':'')+esc(bx.name)+'</h3>'+
    '<div class="meta">'+esc(bx.contents.map(function(c){return c.name;}).join('、'))+'</div>'+
    '<div class="price-line"><span class="price">'+U.money(bx.pricePerBox)+'</span><span class="price-unit">/箱</span></div>'+
    (soldout?'<div class="stock-note low">本期已售罄</div>':'<div class="stock-note'+(low?' low':'')+'">'+U.stockText(lim.stockRem)+'</div>')+'</div></div>';
  // 全宽底部操作：主推=主色实心（唯一主动作）；其余=次级描边，热区均≥44px
  h+='<div class="box-main">'+boxMainBtn(bx,ab,lim,featured)+skipLink(bx,ab,showSkip)+'</div>';
  return h;
}
// v782 D3：全站唯一「菜箱规格口径」展示函数——对外不按斤售卖、不承诺固定重量（协议第一条5）。
//   三处（首页决策卡/活动带走卡/承接页末步卡）统一走这里，杜绝某处漏改暴露"10 斤"。
//   底层 SKU 规格字段（servings/specNote/克重/价格）一律不动，仅展示层转换。
function boxSpecLine(bx){
  if(!bx) return '当季菜，按家庭人口动态配比';
  if(bx.sellPoint) return bx.sellPoint;
  if(bx.specNote){
    // v785 B方案 P0-1：删除"约一季"——它把「一箱¥199」读成「一季」，与同屏"本期30箱/加入本周"冲突。
    //   仅去斤两与季量口径，保留"当季菜+动态配比"，不碰底层 SKU 字段与价格。
    var _spec = String(bx.specNote)
      .replace(/（\s*10\s*斤\s*）/g,'')
      .replace(/约\s*5\s*kg\s*/,'')
      .replace(/约一季\s*/,'')
      .replace(/，?\s*以实际配送为准/g,'');
    // v787 P0-1：克重配餐公式（如"每人每餐 300g × 3 餐 × 3 天"）亦属单次重量口径，
    //   与协议第一条5「不承诺固定单次重量」一致，对外统一为动态配比；底层字段不动。
    if(/\d+\s*(kg|g|斤|克)\b/i.test(_spec)) return '当季菜，按家庭人口动态配比';
    return _spec;
  }
  // servings 回退（历史含"约5kg/10斤"）——只取人数天数，绝不显示斤两，也不说"一季"
  if(bx.servings) return '当季菜，按家庭人口动态配比';
  return '当季菜，按家庭人口动态配比';
}
// v787 P0-1：菜箱详情「适合人数」展示遮蔽——去斤两括号（底层 servings 字段不动）。
//   详情页历史上直接渲染 bx.servings 原值，绕过了 boxSpecLine，暴露"约5kg/10斤"。
function boxServingLine(bx){
  if(!bx||!bx.servings) return '';
  return String(bx.servings)
    .replace(/（\s*约?\s*[\d.]+\s*(kg|KG|斤)[^）]*）/g,'')
    .trim();
}
// v76 P0：决策卡「价值一句话」——优先取箱的 specNote/slogan，回退到内容摘要，绝不硬编码营销语
function ctValue(st,bx){
  if(bx&&bx.sellPoint) return bx.sellPoint;
  if(bx&&bx.specNote) return boxSpecLine(bx);
  if(bx&&Array.isArray(bx.contents)&&bx.contents.length){
    return '当季 '+bx.contents.slice(0,3).map(function(c){return c.name;}).join('、')+'，农场直采本周采收';
  }
  return '';
}
// 「本周跳过」：次级文字入口，仅首页主推箱 + 已登录 + 开放窗口 + 未跳过时显示。
// 语义诚实：跳过后本期不配送、下期不受影响；不做「自动续费暂停」的假承诺。
function skipLink(bx,ab,showSkip){
  if(!showSkip||!ab||!curUser()) return '';
  if(C.isSkipped(S(),curUser().id,ab.id)){
    return '<button type="button" class="skip-link done" data-act="unskipWeek" aria-label="已跳过本周，点击恢复">本周已跳过 · 恢复 ›</button>';
  }
  return '<button type="button" class="skip-link" data-act="skipWeek" aria-label="跳过本周配送">本周跳过</button>';
}
V.boxCard=boxCard;
function imgInner(src,alt){
  if(!src) return '<div class="img-fail-txt" style="display:flex">'+esc(alt)+'</div>';
  return '<img src="'+esc(src)+'" alt="'+esc(alt)+'" loading="lazy" decoding="async" onerror="this.style.display=\'none\';this.parentNode.classList.add(\'img-fail\')"><span class="img-fail-txt">'+esc(alt)+'</span>';
}
function boxMainBtn(bx,ab,lim,featured){
  if(featured===undefined) featured=true;
  var st=S();
  // 硬指标：即将截单（≤24h）静态辅助色提示，不用跳动倒计时，不与价格抢视觉
  var hrs=ab?(C.parseISO(ab.cutoffAt)-C.now())/3600000:999;
  var closing=ab&&hrs>0&&hrs<=24;
  // v783 D4：紧迫提示去掉「截单」二字（首屏时间锚点已在顶部信息条唯一呈现），避免重复计数
  var cutTip=closing?'<div class="cut-tip">'+C.fmtMDW(C.parseISO(ab.cutoffAt))+' 前预订</div>':'';
  if(!ab) return U.primaryBtn('本期已截单，查看下期','noop',{disabled:true});
  // 已跳过本周：主按钮禁用（次级入口负责恢复），避免「跳过仍能加购」的状态失真
  if(curUser()&&C.isSkipped(st,curUser().id,ab.id)){
    return '<button type="button" class="btn secondary block" disabled>本周已跳过</button>'+
      '<div class="btn-reason">下期照常开放 · 点下方「恢复」可重新预订</div>';
  }
  if(lim.stockRem===0){
    var uid=curUser()?curUser().id:'guest';
    var waited=C.isWaitlisted(st,uid,bx.id,ab.id);
    if(waited) return U.primaryBtn('已候补 · 开放时优先通知','noop',{disabled:true})+'<div class="btn-reason">可随时取消候补</div>';
    return '<button type="button" class="btn waitlist block" data-act="waitlist" data-id="'+bx.id+'">候补登记</button>'+
      '<div class="btn-reason">售罄不影响下单，开放时优先通知你</div>';
  }
  // 首屏唯一主动作：主推箱=主色实心；其余箱型=次级描边（同为≥44px 热区、点击行为一致）
  if(lim.max>0){
    var cls=featured?'btn primary block':'btn secondary block';
    var label=featured?'加入本周':'选这箱 ›';
    return '<button type="button" class="'+cls+'" data-act="addCart" data-id="'+bx.id+'">'+label+'</button>'+cutTip;
  }
  // v783 D4：限购/上限态从「实心灰假主按钮」降为细描边禁用态——首屏不再出现没有可用动作的实心主角。
  //   出路文案如实读 lim.ordered（你已订 N 箱，真实值），不虚构、不改名额规则本身。
  if(lim.limitRem<=lim.stockAvail) return '<button type="button" class="btn secondary block" disabled>已达每人限购</button>'+
    '<div class="btn-reason">你已订 '+(lim.ordered||0)+' 箱 · 下期可再订</div>'+cutTip;
  return '<button type="button" class="btn secondary block" disabled>已达库存上限</button>'+
    '<div class="btn-reason">本期 '+lim.stockRem+' 箱可订（已选满）</div>'+cutTip;
}
V.boxMainBtn=boxMainBtn;

/* ========== P7 农场（V2-P1：域内分段 菜箱/鲜选/礼盒/酱品） ========== */
var GOODS_CATE={leaf:'叶菜类',root:'根茎类',soli:'瓜果茄类'};
function cartKey(){ return curUser()?curUser().id:'guest'; }
// 零售商品卡（两列网格）：品牌色块降级占位（实拍图后由快照替换），44px 加购热区
function goodsCard(g,stock){
  var st=S(), soldout=stock.stockRem<=0;
  var low=stock.stockRem>0&&stock.stockRem<=5;
  var cover=g.cover||'', alt=g.coverAlt||g.name;
  var h='<div class="goods-card card"><a class="goods-ph" data-nav="#/goods/'+esc(g.id)+'" aria-label="'+esc(cover?alt:g.name)+'">'+
    (cover?imgInner(cover,alt):esc(g.name))+'</a>'+
    '<a class="goods-info" data-nav="#/goods/'+esc(g.id)+'"><h3>'+esc(g.name)+'</h3>'+
    '<div class="meta">'+esc(g.spec)+' · 本周剩 '+stock.stockRem+' 份</div>'+
    '<div class="price-line"><span class="price">'+U.money(g.priceFen)+'</span>'+
    // 划线价已删除（2026-11-26 主理人授权）：无真实历史成交价即不展示对比价，避免价格欺诈风险
    '<span class="price-unit">/'+esc(g.unit||'份')+'</span></div></a>'+
    (soldout?'<button type="button" class="btn secondary block" disabled>本周已售罄</button>'
      :'<button type="button" class="btn '+(low?'secondary':'primary')+' block" data-act="addGoods" data-id="'+esc(g.id)+'">'+(low?'余 '+stock.stockRem+' 份 · 加购':'加入购物车')+'</button>')+
    '</div>';
  return h;
}
function freshSection(q){
  var st=S(), uid=cartKey();
  var cate=q.cate||'all';
  var cats=[['all','全部'],['leaf','叶菜类'],['root','根茎类'],['soli','瓜果茄类']];
  var h='<div class="filters">'+cats.map(function(c){
    return '<a data-nav="#/farm/fresh?cate='+c[0]+'" class="chip'+(cate===c[0]?' on':'')+'">'+c[1]+'</a>';
  }).join('')+'</div>';
  var list=st.goods.filter(function(g){ return g.kind==='fresh'&&g.enabled!==false&&(!q.cate||q.cate==='all'||g.cate===q.cate); });
  if(!list.length) return h+U.empty('该分类本周暂无上架单品','看全部',{act:'go',v:'farm',type:'fresh'});
  h+='<div class="goods-grid">';
  list.forEach(function(g){ h+=goodsCard(g,C.goodsStock(st,uid,g.id)); });
  h+='</div>';
  h+='<div class="sec card" style="padding:12px"><div class="status-line">'+esc(C.DELIVERY_RULE.areaText)+'可配送到家：满 ¥199 免配送费，不满收 ¥'+(C.DELIVERY_RULE.feeFen/100)+'。</div></div>';
  return h;
}
function giftSection(){
  var st=S(), uid=cartKey();
  function giftRow(g){
    var stock=C.goodsStock(st,uid,g.id);
    var gm=C.getGiftMedia(g.id)||{}, cov=gm.cover||g.cover||'', alt=gm.coverAlt||g.coverAlt||g.name;
    var covHtml=cov?('<div class="imgbox" style="width:104px;flex:none;aspect-ratio:1/1;border-radius:var(--r-tag)">'+
        '<img src="'+esc(cov)+'" alt="'+esc(alt)+'" loading="lazy" decoding="async" style="object-position:100% 50%" onerror="this.style.display=\'none\';this.parentNode.classList.add(\'img-fail\')">'+
        '<span class="img-fail-txt">'+esc(alt)+'</span></div>')
      :'<div class="imgbox" style="width:104px;flex:none;border-radius:var(--r-tag)"><div class="img-fail-txt" style="display:flex;flex-direction:column"><b>'+esc(g.line==='yellow'?'黄线':'黑线')+'</b><span>实拍图</span></div></div>';
    var h='<a class="list-card" data-nav="#/goods/'+esc(g.id)+'">'+covHtml+
      '<div class="info"><h3>'+esc(g.name)+'</h3>'+
      '<div class="meta">'+esc(g.spec)+' · '+esc(g.qualityNote)+'</div>'+
      '<div class="price-line"><span class="price">'+U.money(g.priceFen)+'</span><span class="price-unit">/盒</span>'+
      (stock.stockRem<=5?'<span class="stock-note low">本周 '+stock.stockRem+' 盒可订</span>':'')+'</div></div></a>';
    return h;
  }
  var h='';
  [['yellow','黄线 · 标准批次（¥19.9/市斤）'],['black','黑线 · 优选品质（¥71.9/市斤）']].forEach(function(grp){
    var list=st.goods.filter(function(g){ return g.kind==='gift'&&g.enabled!==false&&g.line===grp[0]; });
    if(!list.length) return;
    h+='<div class="sec-title gift-group"><h2>'+grp[1]+'</h2></div>';
    list.forEach(function(g){ h+=giftRow(g); });
  });
  h+='<div class="sec card" style="padding:12px"><div class="status-line">听湖秘境®礼盒：红薯与番茄批次经华测检测（CTI）596 项农残检测，结果均为未检出；辣椒另经 SGS 农残与重金属检测。黑盒为更严格的优选品质线。均为田间与门店实拍。礼盒与鲜选履约方式相同，满 ¥199 免配送费。</div></div>';
  return h;
}
function sauceSection(){
  var st=S(), uid=cartKey();
  var h='';
  st.goods.filter(function(g){ return g.kind==='sauce'&&g.enabled!==false; }).forEach(function(g){ h+=goodsCard(g,C.goodsStock(st,uid,g.id)); });
  return h;
}
/* V2-P5 玩场「厨房手作」板块：酱品=厨房加工食品，经营者为承接主体（食品经营许可场景）。
   标题/脚注来自 content（I19 零主体硬编码）；食品安全提示强制展示不可关闭；商品卡复用 sauceSection。 */
function kitchenSauceSection(st,ct){
  var goods=(st.goods||[]).filter(function(g){ return g.kind==='sauce'&&g.enabled!==false; });
  if(!goods.length) return '';
  var title=ct.playKitchenTitle||'厨房手作 · 伴手酱品';
  var note=ct.playKitchenNote||'玩场厨房自制 · 到园自提';
  var seller=C.MERCHANTS.meishi;
  var h='<div class="sec-t space-rail-title"><b>'+esc(title)+'</b><span>'+esc(note)+'</span></div>';
  // 强制性食品安全提示（不可关闭）
  h+='<div class="sec" style="padding:12px;border:1px solid var(--warn);border-radius:var(--r-card);background:var(--color-surface)">'+
     '<h3 style="margin:0 0 6px">食品安全提示</h3>'+
     '<p class="status-line" style="margin:0">野生菌酱制品请充分加热后食用；对菌类过敏者慎食；开封后请冷藏并尽快食用。</p></div>';
  h+='<div class="sec"><div class="goods-grid">';
  var uid=cartKey();
  goods.forEach(function(g){ h+=goodsCard(g,C.goodsStock(st,uid,g.id)); });
  h+='</div><div class="faint-note">加工与经营：'+esc(seller)+' · 本品为厨房加工食品，非初级农产品，于玩场经营场所展示与交付。</div></div>';
  return h;
}
/* v19：农场四入口大卡片（参照玩场四入口设计）。label/img/note 来自 content（I19 运营可配），
   四张封面用真实农场实拍图，点击进入各自独立子页面。 */
var FARM_ENTRIES_DEFAULT=[
  {key:'boxes', label:'听湖菜箱', note:'应季轮作 · 可配送可自提', img:'assets/v32-box-hero.webp'},
  {key:'fresh', label:'听湖鲜选', note:'时令单品 · 满199免运费', img:'assets/real-veg-tomato2.webp'},
  {key:'gift',  label:'听湖礼盒', note:'走亲访友 · 应季搭配', img:'assets/v812-gift-hero.webp'},
  {key:'sub',   label:'听湖订阅', note:'美好生活 · 每周到家', img:'assets/v32-sub-hero.webp'}
];
function farmEntries(ct){
  var t=ct&&ct.farmEntries;
  return (Array.isArray(t)&&t.length)?t:FARM_ENTRIES_DEFAULT;
}
/* v33：首页「节气农事日历」——把慢的过程产品化，增强情感连接与粘性。
   内容来自 content.farmCalendar（文案运营可配 I19）+ st.logs（真实生产日志，简短图文）。 */
function farmCalendarBlock(st,ab){
  var ct=st.content||C.defaultContent();
  var cfg=ct.farmCalendar||{};
  var title=cfg.title||'节气农事日历', lead=cfg.lead||'', note=cfg.note||'', more=cfg.more||'查看农事日志 ›';
  var term=C.solarTerm(C.now());
  var logs=(st.logs||[]).slice().sort(function(a,b){return C.parseISO(b.date)-C.parseISO(a.date);}).slice(0,4);
  if(!logs.length) return '';
  var h='<div class="sec cal-sec"><div class="sec-title"><h2>'+esc(title)+'</h2><span class="cal-term">'+esc(term)+' · 当季</span></div>';
  h+='<p class="cal-lead">'+esc(lead)+'</p>';
  // v780 架构重排：把原菜箱区独立的"当周采收"绿框并入日历导语（只写真实因果，不写具体日期/地块）
  if(ab) h+='<p class="cal-bridge">这一箱的菜，来自农场当周采收 · <a data-nav="#/logs">看完整农事时间线 ›</a></p>';
  // v66 P2.11：横滑轨道 + 右侧渐隐遮罩，明确提示可左右滑动（下一张露出 10–15px）
  // v76 P1：保持横滑不变；建立三级文字层级（日期浅灰标签 / 农事标题中等字重 / 辅助更弱），
  //   当前节点高亮已有(.cur)再强化；与「本周箱含」作物重叠时加呼应标签，视觉串起采收→菜箱。
  var _abCal=C.activeBatch(st);
  var _crops=(_abCal&&Array.isArray(_abCal.weeklyBox))?_abCal.weeklyBox:[];
  h+='<div class="cal-scroll"><div class="cal-track">';
  logs.forEach(function(l,i){
    var _echo=_crops.filter(function(c){ return (l.content||'').indexOf(c)>=0; });
    // v790：图卡可点化——改用 <a data-nav> 走全局委托（div 上的 data-nav 不生效），
    // 点任意一张进入对应农事日志详情；横滑与高亮样式不变（.cal-item 已是 flex 布局，a 完全兼容）。
    h+='<a class="cal-item'+(i===0?' cur':'')+'" data-nav="#/log/'+esc(l.id)+'" aria-label="查看农事日志：'+esc(l.content)+'">'+
       '<div class="cal-thumb">'+imgInner(l.photo,l.content)+'</div>'+
       '<div class="cal-when"><span class="cal-date">'+C.fmtMD(C.parseISO(l.date))+'</span><span class="cal-weather">'+esc(l.weather||'')+'</span></div>'+
       '<div class="cal-text"><b class="cal-title">'+esc(l.content)+'</b>'+
       (_echo.length?'<span class="cal-echo">来自本周采收</span>':'')+'</div></a>';
  });
  // v780：滑动提示移到轨道下方独立行，不再用 absolute 浮层压住第三张卡文字
  h+='</div><div class="cal-swipe-hint" aria-hidden="true">左右滑动看更多 ›</div></div>';
  if(note) h+='<div class="cal-note">'+esc(note)+'</div>';
  h+='<a data-nav="#/logs" class="cal-more">'+esc(more)+'</a>';
  h+='</div>';
  return h;
}
/* 农场动态（生产日志摘要）：v20 由首页移至农场主页下方展示，函数复用（I19 内容来自日志数据） */
function farmDynamicsBlock(st,n){
  var logs=(st.logs||[]).slice().sort(function(a,b){return C.parseISO(b.date)-C.parseISO(a.date);}).slice(0,n||5);
  if(!logs.length) return '';
  var h='<div class="sec"><div class="sec-title"><h2>农场动态</h2><a class="more" data-nav="#/logs">更多 ›</a></div>';
  logs.forEach(function(l){
    h+='<a data-nav="#/log/'+l.id+'" class="list-card">'+U.img(l.photo,l.content,'1/1')+
       '<div class="info"><div class="meta">'+C.fmtMD(C.parseISO(l.date))+' · '+esc(l.weather)+'</div>'+
       '<div style="font-size:14px">'+esc(l.content)+'</div></div></a>';
  });
  return h+'</div>';
}
V.farm=function(q){
  var st=S(), ct=st.content||C.defaultContent(), h='<div class="page page-tab">';
  var sec=q.sec||'';
  // 头图与玩场同构：20:9 全宽纯图（图上文字已删，避免与简介卡重复）
  h+=heroCarouselHTML('farm',ct.farmHeroImg||'assets/real-farm-panorama.webp',C.venueName('farm-tinghu'));
  // 农场简介前置（内容唯一来源 = content 快照；V2-P4.5 应用户要求把历史完整简介提到首屏）
  h+='<div class="farm-intro-card">'+
     '<div class="fi-eyebrow">'+esc(ct.farmAboutTitle||'关于本农场')+'</div>'+
     '<p class="fi-lead">'+esc(ct.farmAbout1||ct.farmIntro||'')+'</p>'+
     (ct.farmAbout2?'<p class="fi-sub">'+esc(ct.farmAbout2)+'</p>':'')+
     (Array.isArray(ct.planting)&&ct.planting.length?'<div class="fi-chips">'+ct.planting.map(function(p){return '<span class="fi-chip">'+esc(p)+'</span>';}).join('')+'</div>':'')+
     // v775：场景入口——检测信任背书（口径以报告结论为准：所检项目均未检出）+ 线下体验预约
     '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 4px">'+
       (C.allReports().length?'<a data-nav="#/reports" class="cert-badge">✓ 596 项 · 均未检出（附报告）</a>':'')+
       '<a data-nav="#/play" class="cert-badge">预约开放日 / 采摘 ›</a>'+
     '</div>'+
     '<div class="fi-links">'+
     (C.getIntro('farm')?'<a class="fi-more" data-nav="#/intro/farm">农场项目简介 ›</a>':'')+
     '<a class="fi-more" data-nav="#/farm/about">读完整农场故事 ›</a>'+
     (C.allReports().length?'<a class="fi-more" data-nav="#/reports">查看检测报告 ›</a>':'')+'</div></div>';
  // v19：农场第一排改为四入口大卡片（参照玩场），点击进入各自独立子页面。
  // 历史链接兼容：#/farm?sec=fresh|gift|sauce 重定向到对应子页面，不出现空页。
  if(sec==='fresh'){ location.replace('#/farm/fresh'); return null; }
  if(sec==='gift'){ location.replace('#/farm/gift'); return null; }
  if(sec==='boxes'){ location.replace('#/farm/boxes'); return null; }
  if(sec==='sauce'){ location.replace('#/play/kitchen'); return null; }
  var fents=farmEntries(ct);
  h+='<div class="sec entry-grid-title"><div class="sec-title"><h2>农场分类</h2><span class="muted">点击进入</span></div></div>';
  h+='<div class="play-entry-grid">'+fents.map(function(x){
    var href=x.key==='sub'?'#/subscribe':'#/farm/'+encodeURIComponent(x.key);
    var img=(ct&&ct.farmEntryImg&&ct.farmEntryImg[x.key])||x.img||'assets/farm-vegbox.webp';
    return '<a class="play-entry-card" href="'+href+'">'+
      '<div class="pe-img" style="background-image:url('+esc(img)+')" role="img" aria-label="'+esc(x.label)+'"></div>'+
      '<div class="pe-body"><b>'+esc(x.label)+'</b><span>'+esc(x.note||'')+'</span></div>'+
      '<span class="pe-arrow" aria-hidden="true">›</span></a>';
  }).join('')+'</div>';
  // v20：首页「农场动态」移至此展示（生产日志摘要，最多 5 条）
  h+=farmDynamicsBlock(st,5);
  h+='</div>'+U.tabbar('farm');
  return h;
};
/* v19：农场分类子页面（听湖菜箱 / 听湖鲜选 / 听湖礼盒），顶部返回农场，横幅用真实实拍图 */
V.farmSection=function(key,q){
  q=q||{};
  var st=S(), ct=st.content||C.defaultContent();
  var fents=farmEntries(ct);
  var cur=fents.filter(function(x){return x.key===key;})[0];
  if(!cur||key==='sub') return V.notFound();
  // v23：详情页头图统一用高清 AI 图（色调与玩场一致）；后台 farmEntryImg 可覆盖，再回退旧真实图
  var img=(ct&&ct.farmEntryImg&&ct.farmEntryImg[key])||FARM_DETAIL_IMG[key]||cur.img||'assets/farm-vegbox.webp';
  var h=U.topbar(cur.label)+'<div class="page">';
  h+='<div class="sub-hero-strip" style="background-image:url('+esc(img)+')" role="img" aria-label="'+esc(cur.label)+'"></div>';
  h+='<div class="sec-t"><b>'+esc(cur.label)+'</b><span>'+esc(cur.note||'')+'</span></div>';
  if(key==='fresh'){
    h+='<div class="sec">'+freshSection(q)+'</div>';
  }else if(key==='gift'){
    h+='<div class="sec">'+giftSection()+'</div>';
  }else{ /* boxes：本期菜箱 + 生产日志 */
    var ab=C.activeBatch(st);
    h+='<div class="sec" id="boxes-sec"><div class="sec-title"><h2>本期菜箱</h2></div>';
    if(!ab) h+='<div class="card" style="padding:14px;color:var(--sub)">本期菜箱已截单，下期开放后可预订</div>';
    else{
      h+='<p class="status-line" style="margin:0 0 10px">'+C.fmtMDW(C.parseISO(ab.pickupDate))+'自提 · '+C.fmtMDW(C.parseISO(ab.cutoffAt))+' 截单</p>';
      C.visibleBoxes(st).forEach(function(bx){ h+=boxCard(bx,ab); });
    }
    h+='</div>';
    h+='<div class="sec"><div class="sec-title"><h2>生产日志</h2><a class="more" data-nav="#/logs">全部日志 ›</a></div>';
    st.logs.slice().sort(function(a,b){return C.parseISO(b.date)-C.parseISO(a.date);}).slice(0,5).forEach(function(l){ h+=logRow(l); });
    h+='</div>';
  }
  h+='</div>'+U.tabbar('farm');
  return h;
};
function cartBadge(){
  var st=S(), me=curUser();
  var cart=me?(st.carts[me.id]||[]):(st.carts.guest||[]);
  var n=cart.reduce(function(a,i){return a+i.qty;},0);
  return n?'<span class="badge">'+n+'</span>':'';
}
function logRow(l){
  var ms=C.parseISO(l.date), bj=new Date(ms+8*3600*1000);
  var mm=('0'+(bj.getUTCMonth()+1)).slice(-2), dd=('0'+bj.getUTCDate()).slice(-2);
  var w=l.labor>0?(l.labor+' 人'):'';
  var meta=[l.weather||'', l.plan?'待执行':''].filter(Boolean).join(' · ');
  var chip='<div style="width:62px;height:62px;border-radius:10px;background:var(--color-bg);border:1px solid var(--color-border);display:flex;flex-direction:column;align-items:center;justify-content:center;flex:none">'+
    '<span style="font-size:15px;font-weight:700;color:var(--color-action-primary);letter-spacing:.5px">'+mm+'.'+dd+'</span>'+
    (w?'<span style="font-size:10px;color:var(--color-text-auxiliary);margin-top:2px">'+esc(w)+'</span>':'')+'</div>';
  return '<a data-nav="#/log/'+l.id+'" class="list-card">'+chip+
    '<div class="info" style="flex:1"><div class="meta">'+esc(meta)+'</div>'+
    '<div style="font-size:14px">'+esc(l.content)+'</div></div></a>';
}

/* ========== P8 农场介绍 / 日志列表 / 日志详情 ========== */
/* 明本·自然农法区块（数据唯一来源 = content.mingben，I19；逐字呈现定稿文案） */
function mingbenBlock(mb){
  if(!mb) return '';
  var h='';
  // 1) 明本·自然农法主卡：我们不使用 / 我们坚持
  h+='<div class="sec"><div class="mb-card">'+
     '<div class="mb-kicker">'+esc(mb.kicker||'')+'</div>'+
     '<div class="mb-title">'+esc(mb.title||'')+'</div>'+
     '<div class="mb-cap">我们不使用</div>'+
     '<div class="mb-pills">'+(mb.noUse||[]).map(function(x){return '<span class="mb-pill">'+esc(x)+'</span>';}).join('')+'</div>'+
     '<div class="mb-cap">我们坚持</div>'+
     '<div class="mb-insist">'+(mb.insist||[]).map(function(x){
       return '<div class="mb-blk"><b>'+esc(x.t)+'</b><span>'+esc(x.l1)+'</span><span>'+esc(x.l2)+'</span></div>';
     }).join('')+'</div>'+
     (C.allReports().length?'<a class="mb-entry" data-nav="#/reports">查看检测报告 ›</a>':'')+
     '</div></div>';
  // 2) 关于听湖农场：敬天敬地爱人 + 企业介绍原文
  h+='<div class="sec"><div class="ti-card">'+
     '<div><span class="ti-kicker">'+esc(mb.aboutKicker||'')+'</span><span class="ti-label">'+esc(mb.aboutLabel||'')+'</span></div>'+
     '<div class="ti-slogan">'+esc(mb.slogan||'')+'</div>'+
     '<div class="ti-group">'+esc(mb.group||'')+'</div>'+
     '<div class="ti-rule"></div>'+
     '<div class="ti-intro">'+String(mb.about||'').split(/(?<=。)/).filter(Boolean).map(function(p){return '<p>'+esc(p)+'</p>';}).join('')+'</div>'+
     '<div class="ti-hr"></div>'+
     '<div class="ti-cap">三用 · 以生态治生态</div>'+
     '<div class="ti-grid3">'+(mb.threeUse||[]).map(function(x){return '<div class="ti-chip dark">'+esc(x)+'</div>';}).join('')+'</div>'+
     '<div class="ti-cap">六不用 · 种植过程零添加</div>'+
     '<div class="ti-grid3">'+(mb.sixNo||[]).map(function(x){return '<div class="ti-chip">'+esc(x)+'</div>';}).join('')+'</div>'+
     '<div class="ti-grid2">'+
       '<div class="ti-col"><h4>生态种植技术体系</h4>'+(mb.tech||[]).map(function(x){return '<div class="ti-mini">'+esc(x)+'</div>';}).join('')+'</div>'+
       '<div class="ti-col"><h4>生态农业管养站服务</h4>'+(mb.svc||[]).map(function(x){return '<div class="ti-mini">'+esc(x)+'</div>';}).join('')+'</div>'+
     '</div></div></div>';
  // 3) 生态农业核心系统（五大系统）
  if((mb.fiveSystems||[]).length){
    h+='<div class="sec"><div class="cs-card">'+
       '<div class="cs-kicker">'+esc(mb.systemKicker||'')+'</div>'+
       '<div class="cs-title">'+esc(mb.systemTitle||'')+'</div>'+
       '<div class="cs-sub">'+esc(mb.systemSub||'')+'</div>'+
       '<div class="cs-rule"></div>'+
       mb.fiveSystems.map(function(s){
         return '<div class="cs-row"><div class="cs-no">'+esc(s.no)+'</div><div><b>'+esc(s.title)+'</b><p>'+esc(s.desc)+'</p></div></div>';
       }).join('')+'</div></div>';
  }
  // 4) 三个根本
  if((mb.threeGood||[]).length){
    h+='<div class="sec"><div class="tg-card">'+
       '<div><span class="tg-kicker">THREE FOUNDATIONS</span><span class="tg-label">'+esc(mb.threeGoodTitle||'')+'</span></div>'+
       '<div class="tg-grid">'+mb.threeGood.map(function(x){return '<div><b>'+esc(x[0])+'</b><span>'+esc(x[1])+'</span></div>';}).join('')+'</div>'+
       '</div></div>';
  }
  return h;
}
V.farmAbout=function(){
  var ct=S().content||C.defaultContent(), mb=C.getMingben();
  var h=U.topbar('农场介绍')+'<div class="page">';
  h+=U.img(ct.farmAboutImg,ct.farmAboutImgAlt,'16/10');
  h+='<div class="sec"><h2>'+esc(ct.farmAboutTitle)+'</h2><p>'+esc(ct.farmAbout1)+'</p>'+
     '<p>'+esc(ct.farmAbout2)+'</p></div>';
  // 明本·自然农法定稿内容（替换原「我们的种植方式」列表）
  h+=mingbenBlock(mb);
  h+='<div class="sec card" style="padding:12px"><div class="status-line">'+esc((mb&&mb.sgsNote)||'农残检测报告由第三方机构出具，编号与日期以原件为准。')+'</div><a class="btn btn-sm" style="margin-top:8px" data-nav="#/reports">查看检测报告（'+C.allReports().length+' 份）›</a></div>';
  h+='</div>'; return h;
};

/* ========== V2-P4.6 检测报告中心（#/reports、#/report/[id]） ==========
   报告元数据唯一来源 = content.reports（I19），页面不写死编号/机构/日期 */
function reportCard(r){
  return '<a class="list-card report-card" data-nav="#/report/'+esc(r.id)+'">'+
    '<span class="report-thumb" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h8"/></svg></span>'+
    '<span class="info"><h3>'+esc(r.sample)+' · '+esc(r.type)+'</h3>'+
    '<span class="meta">'+esc(r.org)+'</span>'+
    '<span class="rp-no">'+esc(r.reportNo)+' · '+esc(r.date)+'</span>'+
    '<span class="rp-result">'+esc(r.result)+'</span></span>'+
    '<span class="report-arrow" aria-hidden="true">›</span></a>';
}
V.reports=function(){
  var all=C.allReports();
  // 报告清单只计真实报告；运营说明条目单独呈现，不虚增数量（2026-11-26）
  var list=all.filter(function(r){ return r.type!=='检测说明'; });
  var notes=all.filter(function(r){ return r.type==='检测说明'; });
  var h=U.topbar('检测报告')+'<div class="page">';
   h+='<div class="rp-intro"><h2>596 项农残检测 · 均未检出</h2>'+
      '<p class="status-line">我们委托华测检测（CTI）对农场样品进行 596 项农残检测，报告结论为「所列项目均未检出（ND）」；辣椒另经 SGS 农残（GB 23200.113-2026）与重金属检测。以下为报告原件，编号、机构与日期均可核验；未列入本清单的品种即未做该项检测，页面不作检测宣称。</p></div>';
  if(!list.length) h+=U.empty('暂无检测报告');
  else{
    h+='<div class="sec-title"><h2>报告清单（'+list.length+' 份）</h2></div>';
    list.forEach(function(r){ h+=reportCard(r); });
  }
  notes.forEach(function(n){
    h+='<div class="sec card" style="padding:12px"><div class="status-line">'+esc(n.items||'')+'。检测结果以报告原件为准，报告仅对被检测样品负责。</div></div>';
  });
  h+='<div class="sec card" style="padding:12px"><div class="status-line">说明：报告由第三方检测机构出具，仅对被检测样品负责；完整检测方法与结果以 PDF 原件为准。</div></div>';
  return h+'</div>'+U.tabbar('farm');
};
V.report=function(id){
  var r=C.findReport(id); if(!r) return V.notFound();
  var h=U.topbar(r.type)+'<div class="page">';
  h+='<div class="sec rp-detail-head"><h2>'+esc(r.sample)+'</h2><span class="rp-badge">'+esc(r.type)+'</span></div>';
  h+='<div class="sec card" style="padding:12px">'+
     '<div class="row"><span class="k">报告编号</span><span class="v">'+esc(r.reportNo)+'</span></div>'+
     '<div class="row"><span class="k">检测机构</span><span class="v">'+esc(r.org)+'</span></div>'+
     '<div class="row"><span class="k">报告日期</span><span class="v">'+esc(r.date)+'</span></div>'+
     '<div class="row"><span class="k">检测项目</span><span class="v">'+esc(r.items)+'</span></div>'+
     '<div class="row"><span class="k">检测结果</span><span class="v">'+esc(r.result)+'</span></div>'+
     '<div class="row"><span class="k">报告页数</span><span class="v">共 '+esc(r.pages)+' 页</span></div>'+
     '</div>';
  h+='<div class="sec"><a class="btn primary block" target="_blank" rel="noopener" href="'+esc(r.file)+'">打开报告原件（PDF）›</a>'+
     '<a class="btn block" style="margin-top:8px" href="'+esc(r.file)+'" download>下载报告</a></div>';
  h+='<div class="sec"><div class="rp-preview-title">报告封面预览</div>'+
     '<a class="rp-cover" href="'+esc(r.file)+'" target="_blank" rel="noopener" aria-label="打开报告原件">'+
     U.img(r.cover||'',esc(r.sample)+' 检测报告封面','auto')+
     '<span class="rp-cover-hint">点击封面查看完整 PDF 原件 ›</span></a>'+
     '<div class="status-line">此处仅展示报告封面，完整检测方法与结果请打开原件查看。</div></div>';
  return h+'</div>';
};
V.logs=function(){
  var st=S(), h=U.topbar('生产日志')+'<div class="page">';
  if(!st.logs.length) h+=U.empty('暂无日志');
  else st.logs.slice().sort(function(a,b){return C.parseISO(b.date)-C.parseISO(a.date);}).forEach(function(l){ h+=logRow(l); });
  h+='</div>'; return h;
};
V.log=function(id){
  var st=S(), l=st.logs.find(function(x){return x.id===id;});
  if(!l) return V.notFound();
  var h=U.topbar('生产日志')+'<div class="page">';
  h+='<div class="sec"><div class="status-line">'+C.fmtFullHM(C.parseISO(l.date))+(l.weather?' · 天气 '+esc(l.weather):'')+'</div>'+
    '<h2 style="margin:8px 0">'+esc(l.content)+'</h2>';
  if(l.plan) h+='<p class="status-line">计划 · 尚未开工</p>';
  if(l.works&&l.works.length){
    h+='<h3 style="margin:16px 0 6px">今日工作</h3><ol style="margin:0;padding-left:20px">'+
      l.works.map(function(w){return '<li style="margin:6px 0;font-size:14px;line-height:1.75">'+esc(w)+'</li>';}).join('')+'</ol>';
  }
  if(l.inputs&&l.inputs.length){
    h+='<h3 style="margin:16px 0 6px">农资使用</h3><div style="display:flex;flex-wrap:wrap;gap:6px">'+
      l.inputs.map(function(t){return '<span style="padding:4px 10px;border:1px solid var(--color-border);border-radius:999px;background:var(--color-surface);font-size:13px">'+esc(t)+'</span>';}).join('')+'</div>';
  }
  if(l.plot||l.labor){
    h+='<p class="status-line" style="margin-top:12px">'+(l.plot?esc(l.plot):'')+(l.labor?' · 用工 '+l.labor+' 人':'')+'</p>';
  }
  if(l.next) h+='<h3 style="margin:16px 0 6px">明日计划</h3><p style="font-size:14px;line-height:1.7">'+esc(l.next)+'</p>';
  if(l.note) h+='<blockquote style="margin:14px 0;padding:10px 12px;border-left:3px solid var(--color-action-primary);background:var(--color-surface);font-size:13px;line-height:1.75">'+esc(l.note)+'</blockquote>';
  if(l.photos&&l.photos.length){
    h+='<h3 style="margin:16px 0 6px">田间实拍</h3><div class="menu-gallery">'+
      l.photos.map(function(p,i){return U.galleryImg(p.src,p.alt||('田间实拍 '+(i+1)));}).join('')+'</div>';
  }
  if(l.keeper) h+='<p class="status-line" style="margin-top:14px">记录人 '+esc(l.keeper)+'</p>';
  if(!(l.works&&l.works.length)){
    h+='<p style="margin-top:12px">这一天，我们在田里记录下这件事。天气与管养内容由现场工人当日上传，日期随当天工作更新。</p>';
  }
  h+='</div></div>';
  return h;
};

/* ========== P9 菜箱详情 ========== */
V.box=function(id){
  var st=S(), bx=C.findBox(st,id); if(!bx) return V.notFound();
  var ab=C.activeBatch(st);
  var lim=ab?boxLimitInfo(bx,ab):{stockRem:0,max:0};
  var me=curUser(), cart=me?(st.carts[me.id]||[]):(st.carts.guest||[]);
  var cartN=cart.reduce(function(a,i){return a+i.qty;},0);
  var h=U.topbar('菜箱详情')+'<div class="page">'+(bx.cover?U.coverFit(bx.cover,bx.coverAlt||bx.name):'<div class="ph-block" role="img" aria-label="'+esc(bx.coverAlt||bx.name)+'" style="aspect-ratio:16/10"><span>'+esc(bx.coverAlt||bx.name)+'</span></div>');
  h+='<div class="photo-note">'+esc(C.REAL_PHOTO_NOTE)+'</div>';
  // v54：后台「详情简介」在封面下展示
  var _bxm0=C.getSkuMedia(bx.id)||{};
  if(_bxm0.intro) h+='<div class="sec card" style="padding:12px"><p class="status-line" style="margin:0">'+esc(_bxm0.intro)+'</p></div>';
  // v52：菜箱通用实拍图集（后台「详情图库」最多 9 张，按 src 去重、跳过封面）
  var bxm=C.getSkuMedia(bx.id)||{}, bximgs=Array.isArray(bxm.images)?bxm.images.filter(function(im,j,arr){ return !!im && im!==bx.cover && arr.indexOf(im)===j; }):[];
  if(bximgs.length){
    h+='<div class="sec"><h3 style="margin:0 0 8px">实拍图集</h3><div class="menu-gallery">'+
       bximgs.map(function(im,ix){ return U.galleryImg(im,bx.name+' · 实拍 '+(ix+1)); }).join('')+'</div></div>';
  }
  // 统一结构：封面 → 一个主信息区 → 本周节奏信任条 → 内容可视化 → 交易信息
  h+='<div class="sec"><h2 style="margin:0 0 6px">'+esc(bx.name)+'</h2><div class="price" style="font-size:20px">'+U.money(bx.pricePerBox)+'/箱</div>'+
     '<div class="status-line">适合 '+esc(boxServingLine(bx))+'</div>'+
     '<div class="status-line">规格：'+esc(boxSpecLine(bx))+'</div>'+
     '<div class="status-line" style="margin-top:6px"><a data-act="weightNotice" style="color:var(--color-action-primary);text-decoration:underline">为什么按菜单配、不按斤卖？›</a></div></div>';
  // 延续首页的时序信任信息（本周箱含作物 + 备菜家庭数），不重复提货/截单
  h+=trustStrip(ab,st);
  // 本期内容：图文卡片网格（图来自内容项 img，未配置则纯文字；图为占位示意，可后台替换）
  h+='<div class="sec"><h3 style="margin:0 0 8px">'+(bx.contents.length?'本期内容':'箱内容')+'</h3>';
  if(bx.contents.length){
    h+='<div class="box-content-grid">'+bx.contents.map(function(c){
      var im=c.img||({当季叶菜:'assets/v46-box-leaf.webp',绿叶:'assets/v46-box-leaf.webp',根茎:'assets/v46-box-root.webp',瓜果:'assets/v46-box-fruit.webp',菌菇:'assets/v46-box-fruit.webp'})[c.name]||'assets/v46-box-leaf.webp';
      return '<div class="box-content-card">'+U.img(im,c.name,'1/1')+
        '<div class="bc-meta"><span class="bc-name">'+esc(c.name)+'</span><span class="bc-weight">'+esc(c.weight)+'</span></div></div>';
    }).join('')+'</div>';
    h+='<div class="status-line" style="margin-top:8px">配图为当季示意，实际品类随每周采收更新；如遇缺货，将以同价值当季蔬菜替换并提前告知。</div>';
  }else{
    h+='<div class="card" style="padding:12px"><div class="status-line">箱内容确认中，上架后公示；每周随采收更新。</div></div>';
  }
  h+='</div>';
  if(bx.deliveryIncluded) h+=infoFold('配送说明','<div class="status-line" style="margin:0">标准箱配送至'+esc(C.DELIVERY_RULE.areaText)+'；满 ¥199 免配送费，不满收 ¥'+(C.DELIVERY_RULE.feeFen/100)+'。超出范围可到'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'自提。</div>');
  h+='<div class="sec card" style="padding:12px"><h3 style="margin:0 0 8px">本期信息</h3>';
  if(ab){
    h+='<div class="status-line">提货：'+C.fmtMDW(C.parseISO(ab.pickupDate))+' 09:00–18:00 · '+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'</div>'+
       '<div class="status-line">截单：'+C.fmtMDW(C.parseISO(ab.cutoffAt))+' 20:00</div>'+
       '<div class="status-line">'+U.stockText(lim.stockRem)+' · 每人每期每款限 2 箱</div>';
  }else h+='<div class="status-line">本期已截单，下期开放后可预订</div>';
  h+='</div></div>';
  // 订阅更划算对比卡（I23：所有数字来自价格表/SUB_PLANS/benefitMatrix，页面零硬编码）
  var _freq=(parseInt((location.hash.split('freq=')[1]||'2').split('&')[0],10)||2);
  h+=subCompareCard(bx,_freq);
  // 底栏：购物车 + 加入本周 + 立即购买。立即购买不经过购物车，直接进结算页付款。
  var canBuy=(lim.stockRem>0&&lim.max>0)&&!(curUser()&&C.isSkipped(st,curUser().id,ab&&ab.id));
  h+='<div class="bottom-bar buy-trio"><a data-nav="#/cart" class="btn cart-ico" style="position:relative">购物车'+cartBadge()+'</a>'+
     '<div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center">'+boxMainBtn(bx,ab,lim)+'</div>'+
     (canBuy?'<button type="button" class="btn primary" data-act="buyBoxNow" data-id="'+esc(bx.id)+'" style="flex:1">立即购买</button>':'')+
     '</div>';
  return h;
};

/* 订阅对比卡：v777 口径统一——标题/数据/CTA 全部对齐季付尝鲜档，杜绝"标题说订一季、数据却是年付¥14,400、CTA跳年付"的量纲错乱。
   仍不展示"省¥X"（¥199 未真实成交，做锚有价格欺诈风险）；单买按当期价、订阅含权益，约3天配送口径（I23 零硬编码）。 */
function subCompareCard(bx,freq){
  var st=S();
  var planA=C.findSubPlan('season','A'), subSeason=planA?C.subTotalFen('season','A',3):0;
  var matrix=st.benefitMatrix||C.buildBenefitMatrix();
  // 权益摘要取矩阵中"食材配送/礼盒"相关行的描述，避免页面写死次数
  var perks=matrix.filter(function(r){ return /配送|礼盒|茶空间|餐食|茶/.test(String(r.group||'')+String(r.item||'')); }).slice(0,3)
    .map(function(r){ return String(r.item||'').slice(0,22); }).filter(Boolean);
  if(!perks.length) perks=['当季蔬菜箱权益','玩场茶席权益','餐食权益'];
  var h='<div class="sec sub-compare"><div class="sc-head"><h3 style="margin:0">按需买，或订一整季</h3><span class="sc-note">约 3 天配送一次 · 以实际配送为准</span></div>';
  h+='<div class="sc-grid"><div class="sc-col"><div class="sc-label">单买 · 当季菜箱</div>'+
     '<div class="sc-amt">'+U.money(bx.pricePerBox)+'</div><div class="sc-sub">按周下单 · 当期价格为准</div></div>'+
     '<div class="sc-vs">VS</div><div class="sc-col hi"><div class="sc-label">订阅 · 季付尝鲜档</div>'+
     '<div class="sc-amt">'+(subSeason?U.money(subSeason):'—')+'</div><div class="sc-sub">约 3 天配送一次 · 含玩场权益</div></div></div>';
  h+='<div class="sc-perks">'+perks.map(function(p){return '<span>✓ '+esc(p)+'</span>';}).join('')+'</div>';
  h+='<a class="btn block sub-compare-cta" data-nav="#/subscribe?mode=season">了解季付尝鲜订阅 ›</a></div>';
  return h;
}

/* ========== V2-P1 商品详情（#/goods/[id]）：单品/礼盒/酱品 ========== */
var SAUCE_SAFETY='食品安全提示：野生菌酱制品请充分加热后食用；对菌类过敏者慎食；开封后请冷藏并尽快食用。';
/* 合规（2026-11-24）：玩场阳光厨房现制现售酱品，经营主体=大理玩场（食品经营许可·餐饮制售），
   证照不含预包装食品/外送。凡含酱品的订单一律玩场自提、不提供配送到家。此处为统一判断入口。 */
function cartHasSauce(st,goodsItems){
  if(!goodsItems||!goodsItems.length) return false;
  return goodsItems.some(function(it){
    var g=C.findGoods(st,it.goodsId);
    return g&&g.kind==='sauce';
  });
}
global.cartHasSauce=cartHasSauce;
V.goods=function(id){
  var st=S(), g=C.findGoods(st,id); if(!g) return V.notFound();
  var uid=cartKey(), stock=C.goodsStock(st,uid,g.id), cartN=(st.carts[uid]||[]).reduce(function(a,i){return a+i.qty;},0);
  var h=U.topbar(g.kind==='gift'?'礼盒详情':g.kind==='sauce'?'酱品详情':'单品详情')+'<div class="page">';
  var gmd=(g.kind==='gift')?(C.getGiftMedia(g.id)||{}):(C.getSkuMedia(g.id)||{});
  // v813：礼盒头图用纯实拍（海报版式在手机端字太小，仅用于列表缩略与对外传播）
  var ghead=gmd.head||gmd.cover||g.cover||'';
  h+=(ghead?U.coverFit(ghead,gmd.headAlt||gmd.coverAlt||g.coverAlt||g.name):'<div class="ph-block" role="img" aria-label="'+esc(g.name)+'" style="aspect-ratio:16/10"><span>'+esc(g.name)+'</span></div>');
  h+='<div class="photo-note">'+esc(C.REAL_PHOTO_NOTE)+'</div>';
  // v52：通用实拍多图画廊——礼盒读 giftMedia，其它单品/酱品读 skuMedia（按 src 去重、跳过封面）
  var gGallery=(g.kind==='gift')?gmd:(C.getSkuMedia(g.id)||{});
  var gallImgs=Array.isArray(gGallery.images)?gGallery.images.filter(function(im,j,arr){ return !!im && im!==ghead && im!==(gGallery.cover||'') && arr.indexOf(im)===j; }):[];
  if(gallImgs.length){
    h+='<div class="sec"><h3 style="margin:0 0 8px">实拍图集</h3><div class="menu-gallery">'+
       gallImgs.map(function(im,ix){ return U.galleryImg(im,g.name+' · 实拍 '+(ix+1)); }).join('')+
       '</div></div>';
  }
  if(gmd.intro) h+='<div class="sec card" style="padding:12px"><p class="status-line" style="margin:0">'+esc(gmd.intro)+'</p></div>';
  h+='<div class="sec"><h2 style="margin:0 0 6px">'+esc(g.name)+'</h2>'+
     '<div class="price-line"><span class="price" style="font-size:20px">'+U.money(g.priceFen)+'</span>'+
     // 划线价已删除（2026-11-26 主理人授权）：无真实历史成交价即不展示对比价，避免价格欺诈风险
     '<span class="price-unit">/'+esc(g.unit||'份')+'</span></div>'+
     '<div class="status-line">'+esc(g.spec)+' · 本周剩余 '+stock.stockRem+' 份（每周随采收更新）</div></div>';
  // v54：后台「商品描述/品质说明/数量说明」在详情页可见（此前填了不显示）
  var _gDesc=[];
  if(g.desc) _gDesc.push(['商品说明',g.desc]);
  if(g.kind!=='gift'&&g.qualityNote) _gDesc.push(['品质说明',g.qualityNote]);
  if(g.countNote) _gDesc.push(['数量说明',g.countNote]);
  if(_gDesc.length){
    h+=infoFold('商品说明 / 品质 / 数量',_gDesc.map(function(p){
      return '<div style="margin-bottom:8px"><div style="font-weight:600;font-size:13px;margin-bottom:2px">'+esc(p[0])+'</div><div class="status-line" style="margin:0">'+esc(p[1])+'</div></div>';
    }).join(''));
  }
  // 礼盒：双品质线对比卡（黄线↔黑线）
  if(g.kind==='gift'){
    var pair=st.goods.find(function(x){ return x.kind==='gift'&&x.line!==g.line&&x.name.split('（')[0]===g.name.split('（')[0]; });
    h+='<div class="sec card line-compare" style="padding:12px"><h3 style="margin:0 0 8px">双品质线对比</h3>'+
       '<div class="row"><span class="k">'+(g.line==='yellow'?'本盒 · 黄线':'黄线')+'</span><span class="v">'+esc(g.qualityNote)+' · '+U.money(g.priceFen)+'</span></div>'+
       '<div class="row"><span class="k">'+(g.line==='black'?'本盒 · 黑线':'黑线')+'</span><span class="v">'+(g.line==='black'?esc(g.qualityNote)+' · '+U.money(g.priceFen):'优选规格 · '+U.money(g.priceFen))+'</span></div>'+
       (pair?'<a class="btn btn-sm" style="margin-top:8px" data-nav="#/goods/'+esc(pair.id)+'">看'+(g.line==='yellow'?'黑':'黄')+'线同款 ›</a>':'')+
       '</div>';
    // 关联检测报告（按样品名匹配，数据来自 content.reports）
    var _reps=C.reportsFor(g.name);
    if(_reps.length){
      h+='<div class="sec rp-goods"><div class="rp-goods-head"><h3 style="margin:0">检测报告</h3><a class="more" data-nav="#/reports">全部 ›</a></div>'+
         _reps.map(function(r){ return '<a class="rp-goods-row" data-nav="#/report/'+esc(r.id)+'"><span>'+esc(r.type)+' · '+esc(r.reportNo)+'</span><span class="v">'+esc(r.result)+' ›</span></a>'; }).join('')+
         '</div>';
    }
  }
  if(g.kind==='sauce'){
    h+='<div class="sec" style="padding:12px;border:1px solid var(--warn);border-radius:var(--r-card)"><p class="status-line" style="margin:0">'+esc(SAUCE_SAFETY)+'</p></div>';
    // 合规：酱品为玩场现制现售食品（主体大理玩场，餐饮制售许可），仅自提、不配送
    h+=infoFold('配送与自提', '<div class="status-line" style="margin:0">本品为'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'阳光厨房现制现售食品，<b>仅支持到店自提，不提供配送到家</b>。请于'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'提货。</div>');
  }else{
    h+=infoFold('配送与自提', '<div class="status-line" style="margin:0 0 4px">配送范围：'+esc(C.DELIVERY_RULE.areaText)+'。满 ¥199 免配送费，不满 ¥199 收 ¥'+(C.DELIVERY_RULE.feeFen/100)+'；范围外可在'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'自提。</div>'+
       '');
  }
  // v60 底部三按钮：购物车 / 加入购物车 / 立即购买（价格已在上方信息区，底栏不再重复）
  h+='</div><div class="bottom-bar buy-trio"><a data-nav="#/cart" class="btn cart-ico" style="position:relative;flex:0 0 auto;min-width:54px">购物车'+(cartN?'<span class="badge">'+cartN+'</span>':'')+'</a>'+
     (stock.stockRem<=0
      ?'<button type="button" class="btn secondary" disabled style="flex:1">本周已售罄</button>'
      :'<button type="button" class="btn secondary" data-act="addGoods" data-id="'+esc(g.id)+'" style="flex:1">加入购物车</button>'+
       '<button type="button" class="btn primary" data-act="buyNow" data-id="'+esc(g.id)+'" style="flex:1">立即购买</button>')+
     '</div>';
  return h;
};

/* ========== P10 购物车（V2-P1：菜箱+单品分区 · 凑单进度条 I22） ========== */
function fillerChips(st,uid){
  // 凑单推荐：单价最高的前 3 款在售单品（把差价补齐最自然）
  var t=C.DELIVERY_RULE.thresholdFen, tot=C.cartTotals(st,uid);
  var gap=t-tot.subtotal; if(gap<=0) return '';
  var cand=st.goods.filter(function(g){ return g.kind==='fresh'&&C.goodsStock(st,uid,g.id).stockRem>0; })
    .sort(function(a,b){ return b.priceFen-a.priceFen; }).slice(0,3);
  if(!cand.length) return '';
  return '<div class="filler"><span class="filler-label">凑单推荐</span>'+cand.map(function(g){
    return '<a class="crop-chip" data-nav="#/goods/'+esc(g.id)+'">'+esc(g.name)+' '+U.money(g.priceFen)+'</a>';
  }).join('')+'</div>';
}
V.cart=function(){
  var st=S(), me=curUser(), uid=cartKey();
  var notices=global.VSTATE.cartNotice||[];
  var h=U.topbar('购物车')+'<div class="page">';
  notices.forEach(function(n){ h+='<div class="card" style="padding:10px;border-color:var(--gold);margin-bottom:10px">'+esc(n)+'</div>'; });
  var tot=C.cartTotals(st,uid);
  if(!tot.validBox.length&&!tot.validGoods.length){
    if(tot.invalid.length){
      h+='<div class="sec-title"><h2 style="font-size:15px">已失效</h2><button class="btn btn-sm" data-act="clearInvalid">清空失效商品</button></div>';
      tot.invalid.forEach(function(it){ var nm=it.boxId?(C.findBox(st,it.boxId)||{}).name:(C.findGoods(st,it.goodsId)||{}).name; h+='<div class="list-card"><div class="info"><h3>'+esc(nm||'商品')+'</h3><div class="status-line">已失效</div></div></div>'; });
    }
    h+=U.empty('购物车是空的','去选菜箱',{act:'go',v:'farm',section:'boxes'});
    h+='</div>'+U.tabbar(); return h;
  }
  // v790：购物车清空入口——需二次确认，只清当前用户购物车，不碰订单/支付/库存内核。
  h+='<div style="display:flex;justify-content:flex-end;margin:-2px 0 8px">'+
     '<button type="button" class="btn btn-sm" data-act="cartClear">清空购物车</button></div>';
  // 凑单进度条（I22）：实时翻转——满 ¥199 可配送，未满常驻差价 + 凑单推荐
  // 合规：含酱品时提示"仅玩场自提、不参与配送凑单"，避免误导凑单配送
  var thr=C.DELIVERY_RULE.thresholdFen;
  var pct=Math.min(100,Math.round(tot.subtotal/thr*100));
  var cartSauce=cartHasSauce(st,tot.validGoods);
  h+='<div class="sec cart-threshold'+(!cartSauce&&tot.subtotal>=thr?' ok':'')+'">'+
    '<div class="progress"><i style="width:'+(cartSauce?100:pct)+'%"></i></div>'+
    '<div class="status-line">'+(cartSauce
      ?'订单含'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'现制酱品 · 仅支持到店自提，不提供配送到家'
      :(tot.subtotal>=thr
        ?'已满 '+U.money(thr)+' · 已免配送费'
        :'还差 <b>'+U.money(thr-tot.subtotal)+'</b> 免配送费；现在下单收 ¥'+(C.DELIVERY_RULE.feeFen/100)+' 配送费'))+'</div>'+
    (!cartSauce&&tot.subtotal>=thr?'':fillerChips(st,uid))+'</div>';
  if(tot.validBox.length){
    var ab=C.findBatch(st,tot.validBox[0].batchId);
    h+='<div class="sec-title"><h2 style="font-size:15px">蔬菜箱 · 本期 '+C.fmtMDW(C.parseISO(ab.pickupDate))+' 提货</h2></div>';
    tot.validBox.forEach(function(it){
      var bx=C.findBox(st,it.boxId), lim=C.boxLimit(st,me?me.id:null,it.boxId,it.batchId);
      var max=Math.min(Math.max(0,2-(me?C.userBoxQty(st,me.id,it.boxId,it.batchId):0)),Math.max(0,lim.stockRem));
      var reason=lim.limitRem<=lim.stockAvail?'每人每期每款限购 2 箱':'本期 '+lim.stockRem+' 箱可订';
      // v790：菜箱图补 .imgbox 包裹——裸 <img> 无 flex:none/固定宽，364px 原图会把
      // #app-scroll 撑到 scrollWidth 512 > clientWidth 430，导致卡片溢出、按钮点不到。
      h+='<div class="list-card"><div class="imgbox">'+imgInner(bx.cover,bx.coverAlt)+'</div><div class="info">'+
        '<h3>'+esc(bx.name)+'</h3><div class="price">'+U.money(bx.pricePerBox)+'/箱</div>'+
        '<div style="display:flex;align-items:center;gap:8px;margin-top:6px">'+U.stepper('cart:'+it.boxId+':'+it.batchId,it.qty,1,Math.max(1,max))+
        '<span class="status-line">'+U.money(bx.pricePerBox*it.qty)+'</span>'+
        '<button type="button" class="btn btn-sm" data-act="cartDel" data-key="'+it.boxId+':'+it.batchId+'">删除</button></div>'+
        (it.qty>=max?'<div class="btn-reason">'+esc(reason)+'</div>':'')+'</div></div>';
    });
  }
  if(tot.validGoods.length){
    h+='<div class="sec-title"><h2 style="font-size:15px">单品 · 礼盒 · 酱品</h2></div>';
    tot.validGoods.forEach(function(it){
      var g=C.findGoods(st,it.goodsId), gs=C.goodsStock(st,uid,it.goodsId);
      var max=Math.max(1,it.qty+gs.max);
      h+='<div class="list-card"><div class="imgbox" style="width:64px;flex:none;border-radius:var(--r-tag)"><div class="img-fail-txt" style="display:flex"><span style="font-size:11px">'+esc(g.name.slice(0,6))+'</span></div></div><div class="info">'+
        '<h3>'+esc(g.name)+'</h3><div class="meta">'+esc(g.spec)+'</div><div class="price">'+U.money(g.priceFen)+'/'+esc(g.unit||'份')+'</div>'+
        '<div style="display:flex;align-items:center;gap:8px;margin-top:6px">'+U.stepper('cartg:'+it.goodsId,it.qty,1,max)+
        '<span class="status-line">'+U.money(g.priceFen*it.qty)+'</span>'+
        '<button type="button" class="btn btn-sm" data-act="cartDel" data-key="g:'+it.goodsId+'">删除</button></div></div></div>';
    });
  }
  if(tot.invalid.length){
    h+='<div class="sec-title"><h2 style="font-size:15px">已失效</h2><button class="btn btn-sm" data-act="clearInvalid">清空失效商品</button></div>';
    tot.invalid.forEach(function(it){ var nm=it.boxId?(C.findBox(st,it.boxId)||{}).name:(C.findGoods(st,it.goodsId)||{}).name; h+='<div class="list-card"><div class="info"><h3>'+esc(nm||'商品')+'</h3><div class="status-line">已失效</div></div></div>'; });
  }
  var totalTxt=tot.hasBox&&!tot.hasGoods?('合计 '+U.money(tot.subtotal)+'（'+tot.boxes+' 箱）')
    :(!tot.hasBox&&tot.hasGoods)?('合计 '+U.money(tot.subtotal)+'（'+tot.goods+' 件）')
    :('合计 '+U.money(tot.subtotal)+'（'+tot.boxes+' 箱 + '+tot.goods+' 件）');
  var pp=me?st.orders.filter(function(o){return o.userId===me.id&&(o.type==='box'||o.type==='retail')&&o.status==='pending_pay';})[0]:null;
  /* 合规（2026-11-24）：混主体购物车提前提示需分别下单 */
  if(C.checkoutSellerKeys(st,{items:tot.validBox,goodsItems:tot.validGoods}).length>1)
    h+='<div class="sec card" style="padding:10px 12px"><div class="status-line" style="color:#c1462b">提示：车内商品分属不同经营主体（听湖农业 / 大理玩场），按合规要求需分别下单，不能合并为一笔订单。</div></div>';
  h+='</div><div class="bottom-bar"><div class="amt">'+totalTxt+'</div>'+
    (pp?'<button class="btn primary" data-act="goOrder" data-id="'+pp.id+'">先处理待支付订单</button>'
       :'<button class="btn primary" data-act="toCheckoutBox"'+((!tot.validBox.length&&!tot.validGoods.length)?' disabled':'')+'>去结算</button>')+'</div>';
  h+='</div>'+U.tabbar();
  return h;
};

/* ========== P11 菜箱/混合确认订单（V2-P1：履约方式 自提/配送，I20） ========== */
function fulfillSection(st,d,uid,subtotal){
  var thr=C.DELIVERY_RULE.thresholdFen;
  var fulfill=d.fulfillment||'pickup';
  if(fulfill==='delivery'&&subtotal<thr) fulfill='pickup';
  // 合规：含玩场现制酱品的订单一律玩场自提、不提供配送到家（证照为餐饮制售，不含外送）
  var hasSauce=cartHasSauce(st,d.goodsItems);
  if(hasSauce) fulfill='pickup';
  var h='<div class="sec"><h3 style="margin:0 0 8px">履约方式</h3>';
  if(hasSauce){
    h+='<div class="status-line">订单含'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'现制酱品，<b>仅支持到店自提，不提供配送到家</b>；请于'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'提货。</div>';
    h+='</div>';
    return h;
  }
  if(subtotal>=thr){
    h+='<div class="filters">'+
      '<button type="button" class="chip'+(fulfill==='pickup'?' on':'')+'" data-act="setFulfill" data-v="pickup">自提 · 免费</button>'+
      '<button type="button" class="chip'+(fulfill==='delivery'?' on':'')+'" data-act="setFulfill" data-v="delivery">配送到家</button>'+
      '</div>';
  }else{
    h+='<div class="status-line">订单合计 '+U.money(subtotal)+'，未满 '+U.money(thr)+'，仅支持'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'自提。</div>';
  }
  // 逃生按钮：地址有问题时，用户一键切回自提，不必被困在配送态
  var toPickup='<button type="button" class="btn btn-sm" style="margin-top:8px" data-act="setFulfill" data-v="pickup">改用自提，到店取</button>';
  if(fulfill==='delivery'){
    var addr=d.addressId?C.findAddress(st,uid,d.addressId):C.defaultAddress(st,uid);
    if(!addr){
      h+='<div class="card" style="padding:12px"><div class="status-line">还没有收货地址，请先添加并完成定位。</div>'+
        '<a class="btn btn-sm" style="margin-top:8px" data-nav="#/address/edit?back=checkout">新增收货地址</a>'+toPickup+'</div>';
    }else if(typeof addr.lat!=='number'||addr.lat===null){
      h+='<div class="card" style="padding:12px"><div class="addr-head"><b>'+esc(addr.name)+' '+esc(maskPhone(addr.phone))+'</b></div>'+
        '<div class="status-line">'+esc(addr.detail)+'</div>'+
        '<div class="status-line" style="color:var(--color-warning)">该地址未定位，无法计算配送费；请编辑地址完成定位。</div>'+
        '<a class="btn btn-sm" style="margin-top:8px" data-nav="#/address/edit?id='+esc(addr.id)+'&amp;back=checkout">去定位</a>'+toPickup+'</div>';
    }else{
      var q=C.deliveryQuote(subtotal,addr);
      if(q.pickupOnly){
        // 超区：地址已定位但不在配送半径内，配送按钮应视为无效，直接给出自提出路
        h+='<div class="card" style="padding:12px"><div class="addr-head"><b>'+esc(addr.name)+' '+esc(maskPhone(addr.phone))+'</b>'+
          '<button type="button" class="btn btn-sm" data-act="pickAddrSheet" style="margin-left:auto">更换</button></div>'+
          '<div class="status-line">'+esc(addr.detail)+'</div>'+
          '<div class="status-line" style="color:var(--color-warning)">'+esc(q.reason)+'，无法配送到家。</div>'+toPickup+'</div>';
      }else{
        h+='<div class="card" style="padding:12px"><div class="addr-head"><b>'+esc(addr.name)+' '+esc(maskPhone(addr.phone))+'</b>'+(addr.isDefault?'<span class="tag">默认</span>':'')+
          '<button type="button" class="btn btn-sm" data-act="pickAddrSheet" style="margin-left:auto">更换</button></div>'+
          '<div class="status-line">'+esc(addr.detail)+'</div>'+
          '<div class="status-line">'+esc(q.reason)+'</div>'+
          '<div class="row" style="margin-top:6px"><span class="k">配送费</span><span class="v price">'+U.money(q.feeFen)+'</span></div></div>';
      }
    }
  }
  h+='</div>';
  return h;
}
function fulfillFee(d,uid,subtotal){
  // 与 createOrder 同口径的运费计算（视图预览用；提交时以 createOrder 为准）
  if((d.fulfillment||'pickup')!=='delivery') return 0;
  var st=S();
  // 合规：含酱品订单强制自提，不计配送费
  if(cartHasSauce(st,d.goodsItems)) return 0;
  if(subtotal<C.DELIVERY_RULE.thresholdFen) return 0;
  var addr=d.addressId?C.findAddress(st,uid,d.addressId):C.defaultAddress(st,uid);
  if(!addr||typeof addr.lat!=='number'||addr.lat===null) return null; // 未定位：提交前阻断
  return C.deliveryQuote(subtotal,addr).feeFen;
}
V.checkoutBox=function(){
  var st=S(), d=global.VSTATE.checkout;
  if(!d||d.type!=='box') return V.notFound();
  var ab=C.findBatch(st,d.batchId); if(!ab) return V.notFound();
  var me=curUser(), uid=me.id;
  var name=d.contactName!==undefined?d.contactName:(me.lastContactName||'');
  var phone=d.contactPhone!==undefined?d.contactPhone:(me.phone||'');
  var remark=d.remark||'';
  var total=0;
  (d.items||[]).forEach(function(it){ total+=C.findBox(st,it.boxId).pricePerBox*it.qty; });
  (d.goodsItems||[]).forEach(function(it){ var g=C.findGoods(st,it.goodsId); if(g) total+=g.priceFen*it.qty; });
  var feeFen=fulfillFee(d,uid,total);
  var h=U.topbar('确认订单')+'<div class="page">';
  h+='<div class="card" style="padding:12px"><div class="row"><span class="k">提货日</span><span class="v">'+C.fmtMDW(C.parseISO(ab.pickupDate))+' 09:00–18:00</span></div>'+
     '<div class="row"><span class="k">自提点</span><span class="v">'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'</span></div>'+
     '<div class="status-line">'+esc(C.findVenue(C.DELIVERY_RULE.pickupVenueId).address)+' <button class="btn btn-sm" data-act="copyaddr">复制地址</button></div></div>';
  h+=fulfillSection(st,d,uid,total);
  h+='<div class="sec" style="margin-top:14px">'+field('contactName','联系人姓名',name,'text','如林小满')+
     field('contactPhone','手机号',phone,'tel','11 位手机号')+'</div>';
  h+='<div class="sec card" style="padding:8px 12px">'+
     (d.items||[]).map(function(it){var bx=C.findBox(st,it.boxId);return '<div class="row"><span class="k">'+esc(bx.name)+' ×'+it.qty+'</span><span class="v">'+U.money(bx.pricePerBox*it.qty)+'</span></div>';}).join('')+
     (d.goodsItems||[]).map(function(it){var g=C.findGoods(st,it.goodsId);return g?'<div class="row"><span class="k">'+esc(g.name)+' ×'+it.qty+'</span><span class="v">'+U.money(g.priceFen*it.qty)+'</span></div>':'';}).join('')+
     (feeFen?'<div class="row"><span class="k">配送费</span><span class="v">'+U.money(feeFen)+'</span></div>':'')+
     '<div class="row"><span class="k">合计</span><span class="v price">'+U.money(total+(feeFen||0))+'</span></div></div>';
  h+='<div class="sec">'+fieldRemark('remark','备注',remark)+'</div>';
  h+='<div class="sec card" style="padding:12px"><div class="status-line">截单前可申请全额退款，截单后不可退款；提货日 18:00 后未提货视为放弃，不退款。</div></div>';
  h+='</div><div class="bottom-bar"><div class="amt">合计 '+U.money(total+(feeFen||0))+'</div><button class="btn primary" data-act="submitOrder">提交订单并支付</button></div>';
  return h;
};

/* ========== V2-P1 零售确认订单（#/checkout/retail，纯单品/礼盒/酱品） ========== */
V.checkoutRetail=function(){
  var st=S(), d=global.VSTATE.checkout;
  if(!d||d.type!=='retail') return V.notFound();
  var me=curUser(), uid=me.id;
  var name=d.contactName!==undefined?d.contactName:(me.lastContactName||'');
  var phone=d.contactPhone!==undefined?d.contactPhone:(me.phone||'');
  var remark=d.remark||'';
  var total=0;
  (d.goodsItems||[]).forEach(function(it){ var g=C.findGoods(st,it.goodsId); if(g) total+=g.priceFen*it.qty; });
  // 自提日：明天 09:00–18:00 起，有效期 3 天
  var pickDay=C.addDays(C.beijingMidnight(C.now()),1);
  var pickEndISO=C.toISO(C.atClock(C.addDays(pickDay,2),18,0));
  var feeFen=fulfillFee(d,uid,total);
  var h=U.topbar('确认订单')+'<div class="page">';
  h+='<div class="card" style="padding:12px"><div class="row"><span class="k">自提</span><span class="v">'+C.fmtMDW(pickDay)+' 起 09:00–18:00</span></div>'+
     '<div class="row"><span class="k">自提点</span><span class="v">'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'</span></div>'+
     '<div class="status-line">'+esc(C.findVenue(C.DELIVERY_RULE.pickupVenueId).address)+' <button class="btn btn-sm" data-act="copyaddr">复制地址</button></div></div>';
  h+=fulfillSection(st,d,uid,total);
  h+='<div class="sec" style="margin-top:14px">'+field('contactName','联系人姓名',name,'text','如林小满')+
     field('contactPhone','手机号',phone,'tel','11 位手机号')+'</div>';
  h+='<div class="sec card" style="padding:8px 12px">'+
     (d.goodsItems||[]).map(function(it){var g=C.findGoods(st,it.goodsId);return g?'<div class="row"><span class="k">'+esc(g.name)+' ×'+it.qty+'</span><span class="v">'+U.money(g.priceFen*it.qty)+'</span></div>':'';}).join('')+
     (feeFen?'<div class="row"><span class="k">配送费</span><span class="v">'+U.money(feeFen)+'</span></div>':'')+
     '<div class="row"><span class="k">合计</span><span class="v price">'+U.money(total+(feeFen||0))+'</span></div></div>';
  h+='<div class="sec">'+fieldRemark('remark','备注',remark)+'</div>';
  h+='<div class="sec card" style="padding:12px"><div class="status-line">自提/收货有效期 3 天，逾期未提货视为放弃，不退款。</div></div>';
  h+='<input type="hidden" id="pickupEndISO" value="'+esc(pickEndISO)+'">';
  h+='</div><div class="bottom-bar"><div class="amt">合计 '+U.money(total+(feeFen||0))+'</div><button class="btn primary" data-act="submitOrder">提交订单并支付</button></div>';
  return h;
};

/* ========== P12 我的 ========== */
/* v814：二维码从「我的」「联系客服」两处撤下（微信审核判为站外导流），
   仅以静态缩略图形式留在「关于我们」页脚，不作任何关注/添加引导。 */
function qrContactCard(){
  var items=[
    {src:'assets/qr-official.png',alt:'微信公众号二维码',label:'公众号'},
    {src:'assets/qr-kefu.png',alt:'客服号二维码',label:'客服号'}
  ];
  var h='<div class="sec"><div class="card qr-contact"><div class="qr-grid">';
  items.forEach(function(it){
    h+='<div class="qr-item">'+
       '<img src="'+esc(it.src)+'" alt="'+esc(it.alt)+'" loading="lazy" decoding="async">'+
       '<span>'+esc(it.label)+'</span></div>';
  });
  h+='</div></div></div>';
  return h;
}
V.qrContactCard=qrContactCard;
V.me=function(){
  var st=S(), me=curUser();
  var h=U.topbar('我的',{back:false})+'<div class="page">';
  if(!me){
    h+='<div class="hero"><h1>登录后查看订单与次卡</h1></div><div class="sec"><button class="btn primary block" data-act="openLogin">登录</button></div>';
    h+='<div class="sec card" style="padding:14px">订单与次卡区：<div class="status-line" style="margin-top:6px">登录后查看</div></div>';
  }else{
    h+='<div class="hero"><h1>'+esc(me.nickname)+'</h1><p>'+maskPhone(me.phone)+'</p></div>';
    var g=groupCounts(st,me.id);
    h+='<div class="sec"><div class="sec-title"><h2>我的订单</h2></div><div style="display:flex;gap:8px">'+
      '<a class="btn" style="flex:1" data-nav="#/orders?tab=pending">待支付 '+g.pending+'</a>'+
      '<a class="btn" style="flex:1" data-nav="#/orders?tab=touse">待使用 '+g.touse+'</a>'+
      '<a class="btn" style="flex:1" data-nav="#/orders?tab=all">全部订单 ›</a></div></div>';
    var card=C.activeCardOf(st,me.id);
    h+='<div class="sec"><div class="sec-title"><h2>我的订阅</h2></div>';
    var sub=C.findSubscription(st,me.id);
    if(sub){
      var tierN=({A:'乐享',B:'优享',C:'尊享',D:'玩家'}[sub.tier])||sub.tier;
      h+='<a class="card" style="display:block;padding:14px" data-nav="#/subscription"><b>美好生活订阅 · '+esc(({A:'乐享',B:'优享',C:'尊享',D:'玩家'}[sub.tier])||'')+'</b><div class="status-line">'+(sub.mode==='year'?'年付创始会员':'季付尝鲜会员')+' '+tierN+' · 剩余 '+Math.max(0,Math.ceil((C.parseISO(sub.endAt)-C.now())/86400000))+' 天 · 点入查看升级与退订测算</div></a>';
    }else{
      h+='<div class="card" style="padding:14px"><div>美好生活订阅 · 约 3 天配送一次的四季餐桌</div><button class="btn primary btn-sm" style="margin-top:8px" data-act="go" data-v="subscribe">了解并订阅</button></div>';
    }
    h+='</div>';
    h+='<div class="sec"><div class="sec-title"><h2>我的次卡</h2></div>';
    if(card){ h+='<a class="card" style="display:block;padding:14px" data-nav="#/card/'+card.id+'"><b>'+esc(card.name)+'</b><div class="status-line">剩余 '+C.cardRemaining(st,card.id)+'/10 次 · 有效期至 '+C.fmtMD(C.parseISO(card.validUntil))+'</div></a>'; }
    else h+='<div class="card" style="padding:14px"><div>'+esc(C.CARD_NAME)+' '+U.money(C.CARD_PRICE_FEN)+'</div><button class="btn primary btn-sm" style="margin-top:8px" data-act="go" data-v="card-product">了解并购买</button></div>';
    h+='</div>';
  }
  // v17：购物车统一在「我的」页体现（各 Tab 顶部购物车图标已移除）；游客也有临时购物车
  h+='<div class="sec"><a class="card me-cart-entry" data-nav="#/cart"><div class="mce-ico" aria-hidden="true">购</div>'+
     '<div class="mce-body"><b>我的购物车</b><span>菜箱 · 单品 · 手作，一并结算</span></div>'+
     '<span class="mce-arrow" aria-hidden="true">›</span>'+cartBadge()+'</a></div>';
  h+='<div class="sec"><div class="sec-title"><h2>客服与设置</h2></div>'+
     '<div class="card">'+
     (me?'<a class="list-card" style="margin:0;border:0" data-nav="#/addresses"><div class="info"><h3>收货地址</h3><div class="meta">满 ¥199 免配送费 · '+C.DELIVERY_RULE.areaText+'</div></div></a>'+
     '<a class="list-card" style="margin:0;border:0;border-top:1px solid var(--line)" data-nav="#/orders"><div class="info"><h3>我的订单</h3></div></a>':'')+
     '<a class="list-card" style="margin:0;border:0;'+(me?'border-top:1px solid var(--line)':'')+'" data-nav="#/service"><div class="info"><h3>联系客服</h3><div class="meta">'+esc(C.SERVICE.phone)+' · '+esc(C.SERVICE.hours)+'</div></div></a>'+
     '<a class="list-card" style="margin:0;border:0;border-top:1px solid var(--line)" data-nav="#/settings"><div class="info"><h3>设置</h3></div></a></div></div>';
  h+='</div>'+U.tabbar('me');
  return h;
};
function maskPhone(p){ return p?p.slice(0,3)+'****'+p.slice(7):''; }
V.maskPhone=maskPhone;
function groupCounts(st,uid){
  var g={pending:0,touse:0,done:0,closed:0};
  st.orders.forEach(function(o){ if(o.userId===uid) g[C.groupOf(o.status)]++; });
  return g;
}

/* ========== P14 订单列表 ========== */
V.orders=function(q){
  var me=curUser(); if(!me) return V.needLogin();
  var st=S(), tab=q.tab||'all';
  var all=st.orders.filter(function(o){return o.userId===me.id;}).sort(function(a,b){return C.parseISO(b.createdAt)-C.parseISO(a.createdAt);});
  var g=groupCounts(st,me.id);
  var h=U.topbar('我的订单')+'<div class="page">';
  var tabs=[['all','全部'],['pending','待支付'],['touse','待使用'],['done','已完成'],['closed','已关闭']];
  h+='<div class="tabs-sub">'+tabs.map(function(t){
    var n=t[0]==='all'?all.length:g[t[0]];
    return '<a data-nav="#/orders?tab='+t[0]+'" class="'+(tab===t[0]?'on':'')+'">'+t[1]+' '+n+'</a>';
  }).join('')+'</div>';
  // v63 开票入口：用户端不展示入账公司/开票信息，需开票统一走此处或客服
  h+='<a data-nav="#/service" class="card" style="display:flex;align-items:center;justify-content:space-between;padding:12px;margin:0 0 12px">'+
     '<span><b>需要开具发票？</b><span class="status-line" style="display:block;margin-top:2px">提供订单号，联系客服办理</span></span>'+
     '<span class="btn btn-sm">申请开票 ›</span></a>';
  var list=tab==='all'?all:all.filter(function(o){return C.groupOf(o.status)===tab;});
  if(!list.length) h+=U.empty('暂无订单','去逛逛',{act:'go',v:'home'});
  else list.forEach(function(o){ h+=orderCard(o); });
  h+='</div>'; return h;
};
function orderCard(o){
  var st=S();
  var h='<a data-nav="#/order/'+o.id+'" class="card" style="display:block;padding:12px;margin-bottom:10px">';
  h+='<div><span class="tag">'+({activity:'活动',box:'菜箱',card:'次卡',retail:'鲜选',space:'场地',dining:'餐饮',drink:'饮品',subscription:'订阅'}[o.type])+'</span><b>'+esc(o.snapshot.title)+'</b></div>';
  h+='<div class="status-line" style="margin:4px 0">'+esc(o.snapshot.when||o.snapshot.pickupText||'')+'</div>';
  h+='<div style="display:flex;justify-content:space-between;align-items:center"><span class="price">'+U.money(o.amount)+'</span><span class="status-line">'+statusText(o)+'</span></div>';
  if(o.status==='pending_pay'||o.status==='pending_use'||o.status==='pending_pick'){
    h+='<div style="margin-top:8px">';
    if(o.status==='pending_pay') h+='<button class="btn btn-sm primary" data-act="goPay" data-id="'+o.id+'">去支付</button>';
    else h+='<button class="btn btn-sm" data-act="goCode" data-id="'+o.id+'">查看码</button>';
    h+='</div>';
  }
  h+='</a>'; return h;
}
V.orderCard=orderCard;
function statusText(o){
  var m={pending_pay:'待支付',pending_use:'待使用',pending_pick:'待提货',done:'已完成',cancelled:'已取消',refunded:'已退款',expired:'已过期'};
  if(o.status==='pending_pick'&&o.snapshot&&o.snapshot.fulfillment==='delivery') return '待收货';
  if(o.status==='pending_use'&&o.type==='drink'&&o.snapshot.make==='ready') return '可取餐';
  if(o.status==='pending_use'&&o.type==='drink'&&o.snapshot.make==='making') return '制作中';
  if(o.type==='subscription') return o.status==='pending_use'?'配送中（'+C.fmtMD(C.parseISO(o.snapshot.firstDeliveryMs))+' 首配）':(m[o.status]||o.status);
  if(o.status==='expired'&&o.type==='space') return '预约已过期';
  return m[o.status]||o.status;
}
V.statusText=statusText;

/* ========== P15 订单详情 ========== */
V.order=function(id){
  var me=curUser(); if(!me) return V.needLogin();
  var st=S(), o=st.orders.find(function(x){return x.id===id&&x.userId===me.id;});
  if(!o) return V.notFound();
  var h=U.topbar('订单详情')+'<div class="page">';
  h+='<div class="sec card" style="padding:14px"><h2 style="margin:0 0 6px">'+statusText(o)+'</h2><div class="status-line">'+orderStatusLine(st,o)+'</div></div>';
  if(o.status==='pending_use'||o.status==='pending_pick'){
    h+='<div class="sec"><div class="code-num">'+fmtCode6(o.code)+'</div>'+
       (o.status==='pending_use'?'<p class="status-line" style="text-align:center">到场后向工作人员出示核销码</p>':'<p class="status-line" style="text-align:center">到店出示提货码</p>')+'</div>';
  }
  h+='<div class="sec card" style="padding:8px 12px"><h3 style="margin:8px">'+esc(o.snapshot.title)+'</h3>'+
     (o.snapshot.items||[]).map(function(it){return '<div class="row"><span class="k">'+esc(it.name)+(it.spec?'<span class="status-line">'+esc(it.spec)+'</span>':'')+'</span><span class="v">'+U.money(it.unitPrice)+' ×'+it.qty+'</span></div>';}).join('')+
     (o.snapshot.qty?'<div class="row"><span class="k">'+(o.type==='drink'?'杯数':'人数')+'</span><span class="v">'+o.snapshot.qty+(o.type==='drink'?' 杯':' 人')+'</span></div>':'')+
     (o.type==='drink'&&o.snapshot.servicePointLabel?'<div class="row"><span class="k">履约地点</span><span class="v">'+esc(o.snapshot.servicePointLabel)+'</span></div>':'')+
     (o.type==='drink'&&o.snapshot.cardUses>0?'<div class="row"><span class="k">次卡抵扣</span><span class="v">'+o.snapshot.cardUses+' 次</span></div>':'')+
     (o.type==='drink'&&o.status==='pending_use'?'<div class="row"><span class="k">制作进度</span><span class="v">'+({queued:'待制作',making:'制作中',ready:'可取餐'}[o.snapshot.make]||'待制作')+'</span></div>':'')+
     (o.type==='space'&&o.snapshot.memberSaved>0?'<div class="row"><span class="k">'+esc(o.snapshot.memberLabel||'会员价')+'</span><span class="v">已省 '+U.money(o.snapshot.memberSaved)+'</span></div>':'')+
     '</div>';
  h+='<div class="sec card" style="padding:8px 12px">'+
     '<div class="row"><span class="k">联系人</span><span class="v">'+esc(o.contact.name)+' '+maskPhone(o.contact.phone)+'</span></div>'+
     (o.snapshot.fulfillment==='delivery'&&o.snapshot.address?'<div class="row"><span class="k">收货地址</span><span class="v">'+esc(o.snapshot.address.detail)+'</span></div>':'')+
     (o.remark?'<div class="row"><span class="k">备注</span><span class="v">'+esc(o.remark)+'</span></div>':'')+
     '<div class="row"><span class="k">订单号</span><span class="v">'+o.orderNo+' <button class="btn btn-sm" data-act="copyOrder" data-no="'+o.orderNo+'">复制</button></span></div>'+
     '<div class="row"><span class="k">下单时间</span><span class="v">'+C.fmtOrderTime(C.parseISO(o.createdAt))+'</span></div></div>';
  h+='</div><div class="bottom-bar">'+orderActions(o)+'</div>';
  return h;
};
function orderStatusLine(st,o){
  var t=C.now();
  if(o.status==='pending_pay'){ var left=Math.max(0,C.parseISO(o.expiresAt)-t); return '请在 <b data-countdown="'+o.orderNo+'">'+fmtCount(left)+'</b> 内完成支付，超时自动取消'; }
  if(o.status==='pending_use'){
    if(o.type==='space') return C.fmtMDW(C.parseISO(o.snapshot.date))+' '+esc(o.snapshot.slotLabel)+' 到场出示核销码';
    if(o.type==='dining') return C.fmtMDW(C.parseISO(o.snapshot.date))+' '+(o.snapshot.mealLabel||'全场预留')+' 到店出示核销码';
    if(o.type==='drink'){
      var mk={queued:'待制作',making:'制作中',ready:'可取餐'}[o.snapshot.make]||'待制作';
      return esc(o.snapshot.servicePointLabel||'')+' · '+mk+' · '+esc(o.snapshot.readyHint||'约 10 分钟后可取');
    }
    return '到场后向工作人员出示核销码';
  }
  if(o.status==='pending_pick'){
    var isDel=o.snapshot&&o.snapshot.fulfillment==='delivery';
    if(isDel){
      var a2=o.snapshot.address||{};
      return '将配送到家 · '+esc(a2.name||'')+' '+esc(maskPhone(a2.phone||''))+' · '+esc(a2.detail||'');
    }
    return C.fmtMDW(C.parseISO(o.snapshot.pickupDate))+' 09:00–18:00 到店出示提货码';
  }
  if(o.status==='done') return o.type==='card'?'次卡已放入卡包':'已于 '+C.fmtMMDDHHmm(C.parseISO(o.verifiedAt||o.paidAt))+' 核销';
  if(o.status==='cancelled') return esc(o.cancelReason||'你已取消');
  if(o.status==='refunded') return '已退款 '+U.money(o.refundAmount)+'（模拟原路退回）';
  if(o.status==='expired') return o.type==='activity'?'活动已结束，未到场':'提货日已过，未提货';
  return '';
}
function fmtCount(ms){ var s=Math.floor(ms/1000); var p=function(n){return String(n).padStart(2,'0');}; return p(Math.floor(s/60))+':'+p(s%60); }
function orderActions(o){
  if(o.status==='pending_pay') return '<button class="btn" data-act="cancelOrder" data-id="'+o.id+'">取消订单</button><button class="btn primary" data-act="goPay" data-id="'+o.id+'">去支付</button>';
  if(o.status==='pending_use'){
    // V2-P2：场地/餐饮 D9 口径（使用前 48h 全退）；饮品未出杯可退（次卡回补）
    if(o.type==='space'||o.type==='dining'){
      if(C.now()<C.parseISO(o.snapshot.startISO)-48*3600000) return '<button class="btn" data-act="refundOrder" data-id="'+o.id+'">申请退款</button>';
      return '<div class="status-line">距使用不足 48 小时，不支持退款</div>';
    }
    if(o.type==='drink') return '<button class="btn" data-act="refundOrder" data-id="'+o.id+'">申请退款</button>';
    var s=C.findSession(S(),o.sessionId);
    if(s && C.now()<parseISO(s.startAt)-48*3600000) return '<button class="btn" data-act="refundOrder" data-id="'+o.id+'">申请退款</button>';
    return '<div class="status-line">开始前 48 小时内不支持退款</div>';
  }
  if(o.status==='pending_pick'){
    if(o.type==='retail') return '<button class="btn" data-act="refundOrder" data-id="'+o.id+'">申请退款</button>';
    var b=C.findBatch(S(),o.batchId);
    if(b && C.now()<C.parseISO(b.cutoffAt)) return '<button class="btn" data-act="refundOrder" data-id="'+o.id+'">申请退款</button>';
    return '<div class="status-line">已截单，不支持退款</div>';
  }
  if(o.status==='done'&&o.type==='card'){
    var canRefund=C.now()-C.parseISO(o.paidAt)<=7*86400000;
    var card=S().cards.find(function(c){return c.orderId===o.id;});
    if(canRefund&&card&&C.cardUsed(S(),card.id)===0) return '<button class="btn" data-act="refundOrder" data-id="'+o.id+'">申请退款</button>';
    return '<div class="status-line">'+(card&&C.cardUsed(S(),card.id)>0?'次卡已使用，不支持退款':'购买已超过 7 天，不支持退款')+'</div>';
  }
  return '<div class="status-line">暂无可用操作</div>';
}
function parseISO(s){ return C.parseISO(s); }
V.orderStatusLine=orderStatusLine;

/* ========== P5 收银台（叠在订单详情上） ========== */
V.checkoutSheet=function(o){
  var left=Math.max(0,C.parseISO(o.expiresAt)-C.now());
  return {
    title:'模拟支付', bodyRender:true,
    body:'<div class="status-line" style="margin-bottom:10px">演示环境，不产生真实扣款</div>'+
      '<div class="status-line">乡建 DAO 合作商家 · 支持稻米支付</div>'+
      '<div class="row"><span class="k">金额</span><span class="v price">'+U.money(o.amount)+'</span></div>'+
       '<div class="row"><span class="k">订单号</span><span class="v">'+o.orderNo+'</span></div>'+
      '<div class="row"><span class="k">剩余支付时间</span><span class="v"><b data-countdown="'+o.orderNo+'">'+fmtCount(left)+'</b></span></div>'+
      '<button class="btn primary block" style="margin-top:12px" data-act="confirmPay" data-id="'+o.id+'">稻米支付 · '+Math.max(1,Math.round(o.amount/100))+' 稻米</button>'+
      '<div style="display:flex;gap:10px;margin-top:16px"><button class="btn" style="flex:1" data-act="cancelPay">取消支付</button>'+
      '<button class="btn" style="flex:1" data-act="confirmPay" data-id="'+o.id+'">确认支付</button></div>',
    destructive:true, closeable:true
  };
};

/* ========== P16 次卡介绍 / 确认订单 ========== */
V.cardProduct=function(){
  var st=S(), me=curUser();
  var h=U.topbar('次卡介绍')+'<div class="page">';
  h+='<div class="hero"><h1>'+esc(C.CARD_NAME)+'</h1><p>'+U.money(C.CARD_PRICE_FEN)+' · 10 次</p></div>';
  h+='<div class="sec card" style="padding:12px">'+
     '<div class="row"><span class="k">售价</span><span class="v price">'+U.money(C.CARD_PRICE_FEN)+'</span></div>'+
     '<div class="row"><span class="k">次数</span><span class="v">10 次</span></div>'+
     '<div class="row"><span class="k">有效期</span><span class="v">支付日期后第 365 天 23:59:59</span></div>'+
     '<div class="row"><span class="k">适用范围</span><span class="v">大理玩场吧台饮品</span></div></div>';
  h+='<div class="sec"><h3>使用方式</h3><p>可在「玩场 → 点单」线上点单并勾选次卡抵扣（每杯 1 次，支付成功自动扣次，退款自动回补）；也可在大理玩场吧台选好饮品后出示次卡码，由店员核销 1 次。每个账号同时最多持有 1 张生效中次卡。</p>'+
     '<h3>退款规则</h3><p>购买后 7 天内且未使用可全额退款，使用过不可退款。</p></div>';
  h+='</div><div class="bottom-bar">';
  var card=me?C.activeCardOf(st,me.id):null;
  var pp=me?st.orders.filter(function(o){return o.userId===me.id&&o.type==='card'&&o.status==='pending_pay';})[0]:null;
  if(card) h+=U.primaryBtn('已持有次卡','noop',{disabled:true})+'<div class="btn-reason">你已持有生效中的次卡，用完或到期后可再次购买</div>';
  else if(pp) h+='<a class="btn primary block" data-nav="#/order/'+pp.id+'/pay">继续支付</a>';
  else h+='<button class="btn primary block" data-act="buyCard">立即购买</button>';
  h+='</div>'; return h;
};
V.checkoutCard=function(){
  var h=U.topbar('确认订单')+'<div class="page">'+
    '<div class="card" style="padding:12px"><h3 style="margin:0 0 8px">'+esc(C.CARD_NAME)+'</h3>'+
    '<div class="row"><span class="k">次数</span><span class="v">10 次</span></div>'+
    '<div class="row"><span class="k">有效期</span><span class="v">支付后 365 天</span></div>'+
    '<div class="row"><span class="k">金额</span><span class="v price">'+U.money(C.CARD_PRICE_FEN)+'</span></div></div></div>'+
    '<div class="bottom-bar"><div class="amt">合计 '+U.money(C.CARD_PRICE_FEN)+'</div><button class="btn primary" data-act="submitOrder">提交订单并支付</button></div>';
  return h;
};

/* ========== P17 次卡详情 / 次卡码 ========== */
V.card=function(id){
  var me=curUser(); if(!me) return V.needLogin();
  var st=S(), c=st.cards.find(function(x){return x.id===id&&x.userId===me.id;});
  if(!c) return V.notFound();
  var status=({active:'生效中',usedup:'已用完',expired:'已过期',refunded:'已退款'})[C.cardStatus(st,c)];
  var uses=st.usages.filter(function(u){return u.cardId===c.id;}).sort(function(a,b){return C.parseISO(b.usedAt)-C.parseISO(a.usedAt);});
  var h=U.topbar('我的次卡')+'<div class="page">';
  h+='<div class="hero"><h1>'+esc(c.name)+'</h1><p>剩余 '+C.cardRemaining(st,c.id)+'/10 次 · '+status+'</p><div class="value-sub">有效期至 '+C.fmtMD(C.parseISO(c.validUntil))+'</div></div>';
  if(C.cardStatus(st,c)==='active') h+='<div class="sec"><button class="btn primary block" data-act="showCardCode" data-id="'+c.id+'">出示次卡码</button></div>';
  h+='<div class="sec"><h3>使用规则</h3><p>限大理玩场吧台饮品，每次核销扣 1 次；每个账号同时最多持有 1 张生效中次卡。</p></div>';
  h+='<div class="sec"><h3>使用记录</h3>';
  if(!uses.length) h+='<div class="status-line">暂无使用记录</div>';
  else uses.forEach(function(u){ h+='<div class="row"><span class="k">'+C.fmtMMDDHHmm(C.parseISO(u.usedAt))+' · 扣 1 次</span><span class="v">剩 '+u.remainingAfter+' 次 · 大理玩场吧台</span></div>'; });
  h+='</div><div class="sec"><a class="btn block" data-nav="#/order/'+c.orderId+'">查看订单</a></div></div>';
  return h;
};
V.cardCode=function(id){
  var me=curUser(); if(!me) return V.needLogin();
  var st=S(), c=st.cards.find(function(x){return x.id===id&&x.userId===me.id;});
  if(!c) return V.notFound();
  var status=C.cardStatus(st,c);
  var h=U.topbar('次卡码')+'<div class="page"><div style="text-align:center;padding:20px 0">';
  if(status!=='active'){
    h+='<h2>'+({usedup:'次卡已用完',expired:'次卡已过期',refunded:'次卡已退款'})[status]+'</h2><a class="btn primary block" style="margin-top:16px" data-nav="#/card/'+id+'">返回详情</a>';
  }else{
    h+='<div class="code-num" id="dyncode" data-card="'+c.id+'">'+fmtCode8(C.dynamicCode(st,c.id))+'</div>'+
       '<div class="status-line" style="margin-top:10px">向吧台店员出示，每次核销扣 1 次</div>'+
       '<div class="progress" style="margin-top:14px"><i id="codeprog" style="width:100%"></i></div>'+
       '<div class="status-line" style="margin-top:6px"><span id="codesec">30</span> 秒后刷新</div>'+
       '<div id="codemsg"></div>';
  }
  h+='</div></div>'; return h;
};

/* ========== P18 客服 / 设置 / 协议 ========== */
V.service=function(){
  var h=U.topbar('联系客服')+'<div class="page"><div class="card" style="padding:14px">'+
    '<div class="row"><span class="k">客服电话</span><span class="v"><a href="tel:'+C.SERVICE.phone.replace(/\s/g,'')+'">'+esc(C.SERVICE.phone)+'</a></span></div>'+
    '<div class="row"><span class="k">服务时间</span><span class="v">'+esc(C.SERVICE.hours)+'</span></div></div>'+
    '<div class="sec card" style="padding:12px"><div class="status-line" style="margin:0">需要开具发票？请提供订单号，致电客服或在「我的订单 → 申请开票」中联系办理，我们会为您对接处理。</div></div></div>';
  return h;
};
V.settings=function(){
  var me=curUser();
  var legal=[['user','用户协议'],['privacy','隐私政策'],['collect','个人信息收集清单'],['refund','活动退改规则'],['cardrule','次卡使用规则'],['subscription','美好生活订阅服务协议']];
  var h=U.topbar('设置')+'<div class="page"><div class="card">';
  h+='<a class="list-card" style="margin:0;border:0;border-bottom:1px solid var(--line)" data-nav="#/about"><div class="info"><h3>项目简介</h3><div class="meta">品牌与主体 · 服务理念</div></div></a>';
  legal.forEach(function(l){ h+='<a class="list-card" style="margin:0;border:0;border-bottom:1px solid var(--line)" data-nav="#/legal/'+l[0]+'"><div class="info"><h3>《'+l[1]+'》</h3></div></a>'; });
  h+='<a class="list-card" style="margin:0;border:0;border-bottom:1px solid var(--line)" data-nav="#/nav"><div class="info"><h3>地图导航</h3><div class="meta">'+esc(C.venuesOfCity(C.activeCity().id).map(function(v){return v.name;}).join(' · '))+'</div></div></a>';
  if(me){ h+='<button class="list-card" style="width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line)" data-act="logout"><div class="info"><h3>退出登录</h3></div></button>'+
    '<button class="list-card" style="width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line)" data-act="deleteAccount"><div class="info"><h3>注销账号</h3></div></button>'; }
  // 店员模式（确认书功能⑨）：六台运营台，与顾客端隔离
  h+='<button class="list-card" style="width:100%;text-align:left;background:none;border:0" data-act="staffEntry"><div class="info"><h3>店员模式</h3><div class="meta">核销 / 接单 / 场地 / 库存 / 订阅 / 日结</div></div></button>';
  h+='</div>';
  // 外观：跟随系统 / 浅色 / 深色（听湖的夜晚）。三态互斥，写入 localStorage，启动时应用。
  var curTheme=global.getTheme?global.getTheme():'auto';
  h+='<div class="sec" style="margin-top:14px"><div class="sec-title"><h2>外观</h2></div>'+
     '<div class="card" style="padding:12px"><div class="theme-sw">'+
       [['auto','跟随系统'],['light','浅色'],['dark','深色 · 夜间模式']].map(function(t){
         return '<button type="button" class="theme-opt'+(curTheme===t[0]?' on':'')+'" data-act="setTheme" data-v="'+t[0]+'">'+t[1]+'</button>';
       }).join('')+
     '</div><p class="status-line" style="margin:10px 0 0">深色模式下农场实拍与食物图片保持原有亮度。</p></div></div>';
  h+='<div class="status-line" style="text-align:center;margin-top:18px">版本号 '+C.POLICY_VERSION+'</div></div>';
  return h;
};
var LEGAL_TITLES={user:'用户协议',privacy:'隐私政策',collect:'个人信息收集清单',refund:'活动退改规则',cardrule:'次卡使用规则',subscription:'美好生活订阅服务协议'};
V.legal=function(key){
  var title=LEGAL_TITLES[key]||'协议';
  var text=(global.LEGAL&&global.LEGAL[key])||'（协议内容加载中）';
  return U.topbar(title)+'<div class="page"><div class="card" style="padding:14px;white-space:pre-wrap;font-size:14px;line-height:1.8">'+esc(text)+'</div></div>';
};
V.needLogin=function(){
  return U.topbar('禾安四季',{back:false})+'<div class="page">'+U.empty('请先登录','登录',{act:'openLogin'})+'</div>'+U.tabbar();
};

/* ============================================================
   V2-P0 新增页面：项目简介长页 / 地图导航 / 地址簿
   主体与场所名称一律取自 Core.OPERATOR/CITIES/VENUES/MERCHANTS（I19）
   ============================================================ */

/* ========== V2 项目简介长页（#/about） ========== */
V.about=function(){
  var st=S(), ct=st.content||C.defaultContent(), ab=ct.about||{};
  var city=C.activeCity();
  var h=U.topbar('项目简介')+'<div class="page about">';
  h+='<div class="hero editorial" style="background-image:url(assets/farm-sunset.webp)"><h1>'+esc(ab.hero||C.OPERATOR.name)+'</h1><p>'+esc(ab.intro||'')+'</p></div>';
  // v63：主体架构/收款公司信息不在用户端展示，仅后台可查；用户端仅保留场所与品牌概览
  h+='<div class="sec"><h3>一个品牌，本城两处场所</h3>';
  h+='<div class="status-line" style="margin:0 0 10px">禾安四季是统领本地生活服务的品牌；听湖农场与大理玩场，是它在大理的两处场所——一处种菜，一处待客。</div>';
  city.undertakers.forEach(function(u){
    var vs=(u.venueIds||[]).map(function(v){ return C.findVenue(v); }).filter(Boolean);
    vs.forEach(function(v){
      h+='<div class="card entity-card"><div class="status-line">场所：'+esc(v.name)+' · '+esc(v.address)+'</div></div>';
    });
  });
  h+='</div>';
  // 产品体系总览
  h+='<div class="sec"><h3>产品体系</h3><div class="prod-grid">';
  (ab.produce||[]).forEach(function(p){
    h+='<div class="card prod-card"><div class="prod-head"><b>'+esc(p.name)+'</b><span class="tag'+(String(p.status).indexOf('已上线')===0?'':' muted')+'">'+esc(p.status)+'</span></div>'+
       '<div class="status-line">'+esc(p.desc)+'</div></div>';
  });
  h+='</div></div>';
  // 两个场所
  var venues=C.venuesOfCity(city.id);
  venues.forEach(function(v){
    h+='<div class="sec"><h3>'+esc(v.name)+'</h3>';
    if(v.id==='farm-tinghu') h+='<p>'+esc(ct.farmIntro||'')+'</p>';
    else h+='<p>'+esc(ab.playIntro||'')+'</p>';
    h+='<a class="btn btn-sm" data-nav="#/nav">地图导航 ›</a></div>';
  });
  // v63：运营主体/入账公司信息不在用户端展示，仅后台可查；用户端改为客服/开票指引
  h+='<div class="sec card" style="padding:12px"><div class="status-line">如需了解服务主体信息或申请开票，请通过「我的订单 → 申请开票」或联系客服办理。</div></div>';
  // v814：二维码仅作静态展示，位于页面最底部，不作关注/添加引导
  h+=qrContactCard();
  h+='</div>';
  return h;
};

/* ========== V2-P4.7 项目简介全屏图文长页（#/intro/play、#/intro/farm） ==========
   文案唯一来源 = content.intros（I19），逐字呈现，仅 **重点** 做加粗 */
function inlineMd(s){ return esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>'); }
V.intro=function(key){
  var d=C.getIntro(key);
  if(!d) return V.notFound();
  var h=U.topbar(d.title||'项目简介')+'<div class="page intro-page">';
  h+='<div class="intro-hero"><div class="intro-kicker">'+esc(key==='play'?'PLAYGROUND':'FARM')+' · 禾安四季</div>'+
     '<h1>'+esc(d.title||'')+'</h1><p class="intro-lead">'+inlineMd(d.lead||'')+'</p></div>';
  h+=(d.sections||[]).map(function(sec,i){
    return '<div class="intro-sec"><div class="intro-sec-h"><span>'+C.pad(i+1,2)+'</span>'+esc(sec.h)+'</div>'+
      (sec.ps||[]).map(function(t){ return '<p class="intro-p">'+inlineMd(t)+'</p>'; }).join('')+'</div>';
  }).join('');
  if(d.end) h+='<div class="intro-end">'+inlineMd(d.end)+'</div>';
  h+='<div class="intro-back"><a class="btn block" data-nav="#/'+(key==='play'?'play':'farm')+'">返回'+(key==='play'?'玩场':'农场')+' ›</a></div>';
  return h+'</div>';
};

/* ========== V2 地图导航（#/nav） ========== */
V.navPage=function(){
  var city=C.activeCity();
  var venues=C.venuesOfCity(city.id);
  var h=U.topbar('地图导航')+'<div class="page">';
  h+='<p class="status-line">坐标来自腾讯地图收录（'+esc(city.name)+'）；打开后由地图 App 接管路线规划。</p>';
  venues.forEach(function(v){ h+=U.venueCard(v,{copy:true}); });
  h+='<div class="sec card" style="padding:12px"><div class="status-line">找不到入口？联系客服 '+esc(C.SERVICE.phone)+'（'+esc(C.SERVICE.hours)+'）。</div></div>';
  h+='</div>';
  return h;
};

/* ========== V2 地址簿（#/addresses，登录可见） ========== */
// 配送范围自查：deliveryQuote 为唯一判定函数（I20），页面不自行计算
function addrRangeBadge(addr){
  var st=S(), anchor=C.VENUES[C.DELIVERY_RULE.anchorVenueId];
  if(!addr.lat||!addr.lng) return '<span class="tag muted">未定位 · 结算时按地址计算</span>';
  var q=C.deliveryQuote(C.DELIVERY_RULE.thresholdFen, {lat:addr.lat,lng:addr.lng});
  var km=C.haversineKm(addr.lat,addr.lng,anchor.lat,anchor.lng);
  if(km<=C.DELIVERY_RULE.radiusKm) return '<span class="tag">在配送范围内 · 约 '+km.toFixed(1)+'km</span>';
  return '<span class="tag warn">不在配送范围 · 约 '+km.toFixed(1)+'km，仅支持自提</span>';
}
V.addresses=function(){
  var me=curUser(); if(!me) return V.needLogin();
  var st=S();
  var mine=st.addresses.filter(function(a){ return a.userId===me.id; });
  var h=U.topbar('收货地址')+'<div class="page">';
  h+='<p class="status-line">蔬菜箱与单品可配送至'+esc(C.DELIVERY_RULE.areaText)+'：订单满 ¥199 免配送费，不满收 ¥'+(C.DELIVERY_RULE.feeFen/100)+'；超出该区域请到'+esc(C.venueName(C.DELIVERY_RULE.pickupVenueId))+'自提。</p>';
  if(!mine.length) h+=U.empty('还没有收货地址','新增地址',{act:'go',v:'address/edit'});
  else{
    mine.slice().sort(function(a,b){ return (b.isDefault?1:0)-(a.isDefault?1:0); }).forEach(function(a){
      h+='<div class="card addr-card'+(a.isDefault?' default':'')+'">'+
        '<div class="addr-head"><b>'+esc(a.name)+'</b><span class="meta">'+maskPhone(a.phone)+(a.isDefault?'<span class="tag">默认</span>':'')+(a.tag?'<span class="tag muted">'+esc(a.tag)+'</span>':'')+'</span></div>'+
        '<div class="status-line">'+esc(a.detail)+'</div>'+
        '<div class="addr-range">'+addrRangeBadge(a)+'</div>'+
        '<div class="addr-actions">'+
        '<button type="button" class="btn btn-sm" data-act="go" data-v="address/edit" data-id="'+esc(a.id)+'">编辑</button>'+
        (a.isDefault?'':'<button type="button" class="btn btn-sm" data-act="addrDefault" data-id="'+esc(a.id)+'">设为默认</button>')+
        '<button type="button" class="btn btn-sm danger-text" data-act="addrDel" data-id="'+esc(a.id)+'">删除</button>'+
        '</div></div>';
    });
  }
  h+='<div class="sec"><button type="button" class="btn primary block" data-act="go" data-v="address/edit">新增地址</button></div>';
  h+='</div>';
  return h;
};

/* ========== V2 地址编辑（#/address/edit?id=xx） ========== */
V.addressEdit=function(q){
  var me=curUser(); if(!me) return V.needLogin();
  // 从结算页点「去定位/新增地址」进来时记住来源，保存后回到结算页而不是地址列表
  global.VSTATE.addrBack=(q&&q.back==='checkout')?'checkout':null;
  var st=S(), editing=q&&q.id?C.findAddress(st,me.id,q.id):null;
  // 草稿优先（定位/选标签触发的重渲染不丢输入）；无草稿时用编辑值或个人资料兜底
  var draft=(typeof global.VSTATE.addrDraft==='object'&&global.VSTATE.addrDraft)||{};
  var loc=global.VSTATE.addrLoc||(editing&&editing.lat?{lat:editing.lat,lng:editing.lng}:null);
  var h=U.topbar(editing?'编辑地址':'新增地址')+'<div class="page">';
  var name=draft.addrName!==undefined?draft.addrName:(editing?editing.name:(me.lastContactName||''));
  var phone=draft.addrPhone!==undefined?draft.addrPhone:(editing?editing.phone:(me.phone||''));
  var detail=draft.addrDetail!==undefined?draft.addrDetail:(editing?editing.detail:'');
  var tag=draft.tag!==undefined?draft.tag:(editing?editing.tag:'');
  var isDefault=draft.default!==undefined?!!draft.default:(editing?editing.isDefault:true);
  h+='<div class="sec">'+V.field('addrName','联系人',name,'text','如林小满')+
     V.field('addrPhone','手机号',phone,'tel','11 位手机号')+
     '<div class="field"><label>地址标签</label><div class="filters">'+
       ['','家','公司'].map(function(t){
         var lab=t||'无';
         return '<button type="button" class="chip'+(tag===t?' on':'')+'" data-act="addrTag" data-v="'+esc(t)+'">'+esc(lab)+'</button>';
       }).join('')+'</div></div>'+
     '<div class="field"><label for="f-addrDetail">详细地址</label><textarea id="f-addrDetail" data-field="addrDetail" maxlength="80" placeholder="道路、门牌、楼栋单元">'+esc(detail)+'</textarea><span class="err" data-err="addrDetail"></span></div>'+
     '</div>';
  // 定位与配送范围自查（I21 前置能力）
  h+='<div class="sec card" style="padding:12px"><h3 style="margin:0 0 8px">配送范围自查</h3>';
  if(loc){
    var anchor=C.VENUES[C.DELIVERY_RULE.anchorVenueId];
    var km=C.haversineKm(loc.lat,loc.lng,anchor.lat,anchor.lng);
    var q=C.deliveryQuote(C.DELIVERY_RULE.thresholdFen,loc);
    h+='<div class="status-line">已定位：'+loc.lat.toFixed(5)+', '+loc.lng.toFixed(5)+'（距'+esc(C.venueName(C.DELIVERY_RULE.anchorVenueId))+'约 '+km.toFixed(1)+'km）</div>';
    h+='<div class="status-line">'+(km<=C.DELIVERY_RULE.radiusKm?'在配送范围内（满 ¥'+(C.DELIVERY_RULE.thresholdFen/100)+' 免运费，不满 ¥'+(C.DELIVERY_RULE.feeFen/100)+'）':q.reason)+'</div>';
    h+='<button type="button" class="btn btn-sm" data-act="addrLocate" style="margin-top:8px">重新定位</button>';
  }else{
    h+='<div class="status-line">定位用于判断是否在配送范围内（'+esc(C.DELIVERY_RULE.areaText)+'），不影响下单。</div>';
    h+='<button type="button" class="btn btn-sm" data-act="addrLocate" style="margin-top:8px">使用当前位置定位</button>';
  }
  h+='<div class="status-line" id="locErr" style="color:var(--color-warning)"></div></div>';
  h+='<div class="sec"><label class="checkline"><input type="checkbox" id="addrDefault"'+(isDefault?' checked':'')+'><span>设为默认地址</span></label></div>';
  h+='</div><div class="bottom-bar"><button type="button" class="btn primary" data-act="addrSave" data-id="'+esc(editing?editing.id:'')+'">保存地址</button></div>';
  return h;
};

/* ============================================================
   V2-P2：时段服务页面（场地租赁 / 玩场餐饮 / 禾露饮集点单）
   主体/场所名一律取自 Core 配置（I19）；价格/折扣由 Core 单一函数给出
   ============================================================ */
function fmtAhead(min){
  if(!min||min<=0) return '当天';
  if(min%1440===0) return min/1440+' 天';
  return Math.round(min/60)+' 小时';
}
function spacePriceLine(st,uid,sp){
  var pr=C.spacePriceFor(st,uid,sp);
  var h='<div class="price-line"><span class="price" style="font-size:20px">'+U.money(pr.priceFen)+'</span><span class="price-unit">/'+esc(sp.unitLabel)+'</span>';
  if(pr.savedFen>0) h+='<span class="price-market">'+U.money(sp.priceFen)+'</span><span class="tag">'+esc(pr.label)+' · 会员价</span>';
  h+='</div>';
  return h;
}
function memberHint(){
  var st=S(), me=curUser(), b=me?C.memberBenefit(st,me.id):null;
  if(b&&b.spaceDisc<1) return '<div class="status-line" style="color:var(--color-action-primary)">会员权益已生效：'+esc(b.label)+' · 预约空间自动 '+Math.round(b.spaceDisc*10)+' 折'+(b.diningDisc<1?' · 全系餐食饮品 '+Math.round(b.diningDisc*10)+' 折':'')+(b.drinkFree?' · 茶饮 365 天畅饮':'')+'</div>';
  return '<div class="status-line">美好生活订阅会员享空间 '+Math.round(C.benefitForMode('season').spaceDisc*10)+' 折（季付）/ '+Math.round(C.benefitForMode('year').spaceDisc*100)/10+' 折（年付）——<a data-nav="#/subscribe" style="text-decoration:underline">了解并订阅 ›</a></div>';
}
function spacesListSection(st){
  var me=curUser(), uid=me?me.id:null, h='';
  st.spaces.filter(function(s){ return s.enabled!==false; }).forEach(function(sp){
    var d7=0, occ=0; // 未来 7 天占用数（占用可视化摘要）
    for(var i=0;i<7;i++){ var ds=C.bjDateStr(C.addDays(C.beijingMidnight(C.now()),i));
      sp.slots.forEach(function(_,si){ if(C.spaceSlotState(st,sp,ds,si)==='occupied') occ++; else if(C.spaceSlotState(st,sp,ds,si)==='open') d7++; }); }
    h+='<a class="list-card space-card" data-nav="#/space/'+esc(sp.id)+'"><div class="info">'+
      '<h3>'+esc(sp.name)+'</h3><div class="meta">'+esc(sp.pos)+' · 可容 '+sp.cap+' 人'+(sp.audit?' · 预约需商家确认':'')+'</div>'+
      '<div class="meta">'+sp.facilities.map(function(f){return '<span class="crop-chip">'+esc(f)+'</span>';}).join('')+'</div>'+
      '<div class="price-line"><span class="price">'+U.money(sp.priceFen)+'</span><span class="price-unit">/'+esc(sp.unitLabel)+'</span>'+
      '<span class="stock-note">未来 7 天可约 '+d7+' 个时段</span></div></div></a>';
  });
  h+='<div class="sec card" style="padding:12px">'+memberHint()+'<div class="status-line">押金不收；清洁费 ¥200 可退（如产生额外清洁）。取消规则：使用前 48 小时以上可全额退款。</div></div>';
  return h;
}
/* 场地详情：实拍图占位 → 价格 → 容量/设施 → 30 天日历 → 时段胶囊 → 人数 → 须知 → 立即预约 */
V.space=function(id){
  var st=S(), sp=C.findSpace(st,id); if(!sp) return V.notFound();
  var me=curUser(), uid=me?me.id:null;
  var draft=global.VSTATE.spaceDraft||{};
  var qty=Math.min(global.VSTATE.qty||1,sp.cap);
  global.VSTATE.qty=qty; // 同步步进初值（人数≤容量，提交与显示同源）
  var h=U.topbar('场地详情')+'<div class="page">';
  h+=(sp.cover?U.coverFit(sp.cover,sp.coverAlt||sp.name):'<div class="ph-block" role="img" aria-label="'+esc(sp.name)+'" style="aspect-ratio:16/10"><span>'+esc(sp.name)+'</span></div>');
  h+='<div class="photo-note">'+esc(C.REAL_PHOTO_NOTE)+'</div>';
  // v54：后台「详情简介」在封面下展示
  var _smin=C.getSpaceMedia(sp.id)||{};
  if(_smin.intro) h+='<div class="sec card" style="padding:12px"><p class="status-line" style="margin:0">'+esc(_smin.intro)+'</p></div>';
  // 统一结构：封面 → 一个主信息区 → 图集 → 交易控件
  h+='<div class="sec"><h2 style="margin:0 0 6px">'+esc(sp.name)+'</h2><div class="meta">'+esc(sp.pos)+'</div>'+
     spacePriceLine(st,uid,sp)+
     '<div class="meta" style="margin-top:6px">可容 '+sp.cap+' 人 · '+(sp.audit?'预约提交后需商家确认':'即订即用')+' · 提前 '+fmtAhead(sp.aheadMin)+' 可约</div>'+
     (sp.note?'<div class="status-line">'+esc(sp.note)+'</div>':'')+
     '<div class="dim-chips" aria-label="场地设施">'+sp.facilities.map(function(f){return '<span class="dim-chip">'+esc(f)+'</span>';}).join('')+'</div></div>';
  // 图集按 src 去重：跳过与封面相同的首图，主信息区之后展示
  var sm=C.getSpaceMedia(sp.id)||{}, coverSrc=sp.cover||'';
  var simgs=(Array.isArray(sm.images)?sm.images:[]).filter(function(im){ return !!im && im!==coverSrc; });
  if(simgs.length){
    h+='<div class="sec"><h3 style="margin:0 0 8px">场地实拍图集</h3><div class="menu-gallery">'+
       simgs.map(function(im,i){ return U.galleryImg(im,sp.name+' · 实拍 '+(i+1)); }).join('')+
       '</div></div>';
  }
  // 日历默认 14 天，可展开全部 30 天（核心交易控件，不折叠）
  var calAll=!!global.VSTATE.spaceCalAll, calN=calAll?30:14;
  h+='<div class="sec"><h3 style="margin:0 0 8px">选择日期（'+(calAll?'30':'14')+' 天内）</h3><div class="cal-grid" role="listbox" aria-label="未来 '+calN+' 天可约情况">';
  for(var i=0;i<calN;i++){
    var dayMs=C.addDays(C.beijingMidnight(C.now()),i), ds=C.bjDateStr(dayMs);
    var dstate=C.spaceDayState(st,sp,ds);
    var on=draft.date===ds;
    var cls='cal-cell'+(on?' on':'')+' st-'+dstate;
    var label=i===0?'今天':(i===1?'明天':(new Date(dayMs+8*3600*1000).getUTCDate()+'日'));
    h+='<button type="button" class="'+cls+'" data-act="pickDate" data-date="'+ds+'" aria-label="'+ds+' '+(dstate==='occupied'?'已占用':dstate==='open'?'可约':dstate==='partial'?'部分可约':'不可约')+'">'+label+'</button>';
  }
  h+='</div><div class="status-line">图例：<span class="cal-cell st-open" style="display:inline-block;width:auto;padding:0 6px">可约</span> <span class="cal-cell st-partial" style="display:inline-block;width:auto;padding:0 6px">部分可约</span> <span class="cal-cell st-occupied" style="display:inline-block;width:auto;padding:0 6px">已占用</span></div>'+
     '<button type="button" class="btn-link" data-act="toggleSpaceCal">'+(calAll?'收起日历（仅看 14 天）':'展开查看全部 30 天 ›')+'</button></div>';
  // 时段胶囊
  h+='<div class="sec"><h3 style="margin:0 0 8px">选择时段</h3>';
  if(!draft.date) h+='<div class="status-line">先选择日期，再选时段</div>';
  else{
    h+='<div class="filters">';
    sp.slots.forEach(function(s,i){
      var stt=C.spaceSlotState(st,sp,draft.date,i);
      var lab={open:'可约',occupied:'已占用',closed:'未开放（提前 '+fmtAhead(sp.aheadMin)+'）',past:'已过期'}[stt];
      h+='<button type="button" class="chip chip-2l'+(draft.slotIdx===i?' on':'')+'" '+(stt==='open'?'data-act="pickSlot" data-idx="'+i+'"':'disabled')+'>'+
        '<span class="chip-main">'+esc(s)+'</span><span class="chip-sub">'+lab+'</span></button>';
    });
    h+='</div>';
  }
  h+='</div>';
  // 人数步进
  h+='<div class="sec"><h3 style="margin:0 0 8px">使用人数</h3>'+
     '<div style="display:flex;align-items:center;gap:12px">'+U.stepper('actqty',qty,1,sp.cap)+'<span class="status-line">最多 '+sp.cap+' 人</span></div></div>';
  // 会员价提示
  if(!me||!C.memberBenefit(st,uid)) h+='<div class="sec card" style="padding:12px">'+memberHint()+'</div>';
  // 场地须知（超时补费硬编码 + 勾选已读）
  h+='<div class="sec card notice-card" style="padding:12px"><h3 style="margin:0 0 8px">场地须知</h3>';
  if(sp.overtimeNote) h+='<div class="status-line" style="color:var(--color-warning)">· '+esc(sp.overtimeNote)+'</div>';
  h+='<div class="status-line">· 押金不收；清洁费 ¥200 可退（仅额外清洁产生时收取）</div>'+
     '<div class="status-line">· 取消规则：使用前 48 小时以上可全额退款；不足 48 小时不退</div>'+
     (sp.audit?'<div class="status-line">· 本场地预约需商家确认，确认结果将以订单状态呈现</div>':'')+
     '<div class="status-line">· 场所：'+esc(C.venueName('play-meishi'))+'</div>'+
     '<label class="checkline" style="margin-top:8px"><input type="checkbox" id="noticeAgree" data-act-check="agreeNotice"'+(draft.agree?' checked':'')+'><span>我已阅读并同意场地须知'+(sp.overtimeNote?'（含超时补费规则）':'')+'</span></label></div>';
  h+=feeTicketFold('meishi',[
    ['空间包含', '基础场地布置、水电基础配套；20 人以上团建可联系客服定制配套餐饮与课程，另行计价']
  ]);
  var ready=draft.date&&draft.slotIdx!==undefined&&draft.agree;
  h+='</div><div class="bottom-bar"><div class="amt">'+spacePriceLine(st,uid,sp)+'</div>'+
     (ready?'<button type="button" class="btn primary" data-act="bookSpace" data-id="'+esc(sp.id)+'">立即预约</button>'
      :'<button type="button" class="btn primary" disabled>立即预约</button>')+
     (ready?'':'<div class="btn-reason">↑ '+(!draft.date?'向上选择日期与时段':(draft.slotIdx===undefined?'向上选择时段':'向上勾选场地须知'))+'</div>')+'</div>';
  return h;
};
/* 餐饮列表（8 款，起订人数即卡片规则） */
function diningListSection(st){
  var h='';
  st.dining.filter(function(d){ return d.enabled!==false; }).forEach(function(d){
    h+='<a class="list-card" data-nav="#/dining/'+esc(d.id)+'"><div class="info">'+
      '<h3>'+esc(d.name)+'</h3><div class="meta">'+esc(d.note)+'</div>'+
      '<div class="price-line"><span class="price">'+U.money(d.priceFen)+'</span><span class="price-unit">/'+esc(d.unit)+'</span>'+
      (d.min>1?'<span class="tag warn">'+d.min+' 人起订</span>':'')+'</div></div></a>';
  });
  h+='<div class="sec card" style="padding:12px"><div class="status-line">餐次型（午市 11:30–13:30 / 晚市 17:30–19:30）每餐次限量 '+C.MEAL_LIMIT+' 份，提前 3 小时截单；酒会/晚会/露天烧按预约日期整场预留。'+memberHint()+'</div></div>';
  return h;
}
/* 餐饮详情：日期 + 餐次（或整场日期）+ 人数步进（起订硬规则） */
V.dining=function(id){
  var st=S(), dn=C.findDining(st,id); if(!dn) return V.notFound();
  var me=curUser(), draft=global.VSTATE.diningDraft||{};
  var qty=Math.max(global.VSTATE.qty||1,1);
  if(qty<dn.min) qty=dn.min;
  global.VSTATE.qty=qty; // 起订人数钳制：步进显示与提交同源
  var h=U.topbar('餐饮详情')+'<div class="page">';
  var md=C.getDiningMedia(dn.id)||{}, cover=md.cover||dn.cover||'';
  h+=(cover?U.coverFit(cover,dn.coverAlt||dn.name+' · 菜单实拍'):'<div class="ph-block" role="img" aria-label="'+esc(dn.name)+'" style="aspect-ratio:16/10"><span>'+esc(dn.name)+'</span></div>');
  h+='<div class="photo-note">'+esc(C.REAL_PHOTO_NOTE)+'</div>';
  // 统一结构：封面 → 一个主信息区 → 图集 → 交易控件（dn.note 已在主信息区，不再单列 venueNote 卡）
  h+='<div class="sec"><h2 style="margin:0 0 6px">'+esc(dn.name)+'</h2>'+
     '<div class="price-line"><span class="price" style="font-size:20px">'+U.money(dn.priceFen)+'</span><span class="price-unit">/'+esc(dn.unit)+'</span>'+(dn.min>1?'<span class="tag warn">'+dn.min+' 人起订</span>':'')+'</div>'+
     '<div class="status-line">'+esc(dn.note)+(dn.venueNote?' · '+esc(dn.venueNote):'')+'</div>'+
     (md.intro?'<p class="menu-intro">'+esc(md.intro)+'</p>':'')+'</div>';
  // 菜单图集按 src 去重：跳过与封面相同的首图
  var dimgs=(Array.isArray(md.images)?md.images:[]).filter(function(im){ return !!im && im!==cover; });
  if(dimgs.length){
    h+='<div class="sec"><h3 style="margin:0 0 8px">菜单实拍</h3><div class="menu-gallery">'+
       dimgs.map(function(im,i){ return U.galleryImg(im,dn.name+' · 实拍 '+(i+1)); }).join('')+
       '</div><div class="status-line">图片为现场实拍，菜品随节气与当日食材微调，以实际出品为准。</div></div>';
  }
  // 日期选择（未来 14 天）
  h+='<div class="sec"><h3 style="margin:0 0 8px">选择日期</h3><div class="cal-grid">';
  for(var i=0;i<14;i++){
    var dayMs=C.addDays(C.beijingMidnight(C.now()),i), ds=C.bjDateStr(dayMs);
    var dstate=dn.meal?'open':C.eventState(st,ds);
    var on=draft.date===ds;
    h+='<button type="button" class="cal-cell'+(on?' on':'')+' st-'+(dstate==='occupied'?'occupied':'open')+'" '+(dstate==='open'?'data-act="diningPick" data-f="date" data-v="'+ds+'"':'disabled')+' aria-label="'+ds+'">'+(i===0?'今天':(i===1?'明天':(new Date(dayMs+8*3600*1000).getUTCDate()+'日')))+'</button>';
  }
  h+='</div></div>';
  // 餐次（meal 型）
  if(dn.meal){
    h+='<div class="sec"><h3 style="margin:0 0 8px">选择餐次</h3><div class="filters">';
    if(!draft.date) h+='<div class="status-line">先选择日期</div>';
    else C.MEAL_SLOTS.forEach(function(m){
      var stt=C.mealState(st,draft.date,m.id), u=C.mealUsage(st,draft.date,m.id);
      var lab={open:'余 '+(C.MEAL_LIMIT-u.used)+' 份',cutoff:'已截单（提前 3 小时）',full:'已订满',past:'已过期'}[stt];
      h+='<button type="button" class="chip chip-2l'+(draft.meal===m.id?' on':'')+'" '+(stt==='open'?'data-act="diningPick" data-f="meal" data-v="'+m.id+'"':'disabled')+'>'+
        '<span class="chip-main">'+esc(m.label)+' '+esc(m.from)+'–'+esc(m.to)+'</span><span class="chip-sub">'+lab+'</span></button>';
    });
    h+='</div></div>';
  }else{
    h+='<div class="sec card" style="padding:12px"><div class="status-line">本款为活动型：按预约日期整场预留（含场地与布置），每日仅一组。</div></div>';
  }
  // 人数步进（不足起订人数按钮禁用并提示差几人——I15 硬规则）
  var lack=dn.min-qty;
  h+='<div class="sec"><h3 style="margin:0 0 8px">人数</h3>'+
     '<div style="display:flex;align-items:center;gap:12px">'+U.stepper('actqty',qty,1,60)+
     (lack>0?'<span class="status-line" style="color:var(--color-warning)">未达起订人数，还差 '+lack+' 人</span>':'<span class="status-line">'+dn.min+' 人起订</span>')+'</div></div>';
  // 预订须知 + 费用票据（v61 详情信息要素）
  h+=infoFold('预订须知','<div class="status-line" style="margin:0 0 4px">'+
     (dn.meal?'餐次型午市 11:30–13:30 / 晚市 17:30–19:30，每餐次限量 '+C.MEAL_LIMIT+' 份，提前 3 小时截单。':'本款按预约日期整场预留，含场地与基础布置。')+'</div>'+
     '<div class="status-line" style="margin:0 0 4px">食材优先取自自有农场，遵循明本自然农法标准；具体菜单随节气调整。</div>'+
     (dn.venueNote?'<div class="status-line" style="margin:0">如需单独预约其他场地，请前往「玩场 → 场地」。</div>':''));
  h+=feeTicketFold('meishi',[
    ['起订规则', dn.min+' '+esc(dn.unit)+' 起订'],
    ['退改规则', '开始前 48 小时以上可全额退款或免费改期，48 小时内不退款']
  ]);
  if(!me||!C.memberBenefit(st,me.id)) h+='<div class="sec card" style="padding:12px">'+memberHint()+'</div>';
  var ready=draft.date&&(dn.meal?draft.meal:true)&&qty>=dn.min;
  h+='</div><div class="bottom-bar"><div class="amt">合计 '+U.money(dn.priceFen*qty)+'（'+qty+' '+esc(dn.unit)+'）</div>'+
     (ready?'<button type="button" class="btn primary" data-act="bookDining" data-id="'+esc(dn.id)+'">预订到店</button>'
      :'<button type="button" class="btn primary" disabled>预订到店</button>')+
     (ready?'':'<div class="btn-reason">↑ '+(!draft.date?'向上选择日期':(dn.meal&&!draft.meal?'向上选择餐次':'未达 '+dn.min+' 人起订'))+'</div>')+'</div>';
  return h;
};
/* v47：饮品不再设单品详情页——选购统一并入禾露饮集清单页。
   保留此路由仅为兼容旧收藏/旧链接，自动重定向回清单页，避免白屏或死链。 */
V.drink=function(id){
  setTimeout(function(){ location.replace('#/play/drink'); },30);
  return U.topbar('禾露饮集')+'<div class="page"><div class="empty"><p>饮品选购已移至清单页，正在返回…</p>'+
    '<a class="btn primary" data-nav="#/play/drink">返回禾露饮集</a></div></div>'+U.tabbar('play');
};
/* v48：饮品方形商品卡——上方形实拍图、下名称/价格/温度三选/数量，一行两个。
   只留「冷 / 热 / 常温」三选 + 杯数，删糖度与杯型；清单页直接购买，次卡/会员内核不变。 */
var DRINK_TEMPS=['冷','热','常温'];
function drinkLineCard(d,it){
  var md=C.getDrinkMedia(d.id)||{}, cover=md.cover||'', alt=(cover?d.name+' · 实拍':(d.coverAlt||d.name));
  var temp=(it&&it.temp)||'冷';
  var h='<div class="card drink-buy-card">'+
    U.img(cover,alt,'1/1')+
    '<div class="dbc-body">'+
      '<h3>'+esc(d.name)+'</h3>'+
      (d.nameEn?'<div class="drink-en">'+esc(d.nameEn)+'</div>':'')+
      '<div class="price-line"><span class="price">'+U.money(d.priceFen)+'</span><span class="price-unit">/'+esc(drinkUnit(d))+'</span></div>'+
      '<div class="dbc-controls">'+
        '<div class="dbc-temps">'+
          DRINK_TEMPS.map(function(t){
            return '<button type="button" class="chip'+(temp===t?' on':'')+'" data-act="drinkSet" data-id="'+esc(d.id)+'" data-f="temp" data-v="'+t+'">'+t+'</button>';
          }).join('')+
        '</div>'+
        '<div class="dbc-step">'+U.stepper('drinkstep:'+d.id,(it&&it.qty)||0,0,9)+'</div>'+
      '</div>'+
    '</div></div>';
  return h;
}
/* v47：禾露饮集「清单即购买页」——按咖啡/茶/甜品分组，每款直接选温度+杯数，
   无需进子页面；履约地点/次卡抵扣/结算栏同页完成。交易/次卡内核不变。 */
function drinkUnit(dr){ return (dr&&dr.unit)||'杯'; }
function drinkListSection(st){
  var me=curUser(), d=global.VSTATE.drinkDraft||{}; d.items=d.items||{};
  var card=me?C.activeCardOf(st,me.id):null;
  var benefit=me?C.memberBenefit(st,me.id):null;
  var h='<div class="sec card" style="padding:10px 12px"><div class="status-line">'+esc(C.DRINK_PLACEHOLDER_NOTE)+'</div></div>';
  var rows=st.drinks.filter(function(x){ return x.enabled!==false; });
  if(!rows.length) return h+U.empty('近期暂无上架饮品','返回玩场',{act:'go',v:'play'});
  var cates=C.DRINK_CATES||[];
  cates.forEach(function(cat){
    var list=rows.filter(function(dr){ return (dr.cate||'coffee')===cat.key; });
    if(!list.length) return;
    h+='<div class="drink-cate-title"><b>'+esc(cat.label)+'</b><span>'+esc(cat.labelEn)+'</span></div>';
    h+='<div class="drink-grid">';
    list.forEach(function(dr){ h+=drinkLineCard(dr,d.items[dr.id]); });
    h+='</div>';
  });
  // 取餐方式：全部禾露饮集吧台自取（无堂食/茶席）；单一方式不再用选择器，静态说明即可
  h+='<div class="sec card" style="padding:12px"><div class="status-line">取餐方式：禾露饮集吧台自取，下单后约 10 分钟可取。</div></div>';
  // 次卡抵扣（D11：核销扣次逻辑不变）
  if(benefit&&benefit.drinkFree) h+='<div class="sec card" style="padding:12px;border-color:var(--gold)"><div class="status-line">'+esc(benefit.label)+' · 茶饮 365 天畅饮：下单自动免单，不扣次卡</div></div>';
  else if(card) h+='<div class="sec card" style="padding:12px"><label class="checkline"><input type="checkbox" data-act-check="toggleCard"'+(d.useCard?' checked':'')+(C.cardRemaining(st,card.id)>0?'':' disabled')+'><span>用次卡抵扣（'+esc(card.name)+' · 剩 '+C.cardRemaining(st,card.id)+' 次，每杯抵 1 次）</span></label></div>';
  else h+='<div class="sec card" style="padding:12px"><div class="status-line">持有「'+esc(C.CARD_NAME)+'」可在线上点单时抵扣（每杯 1 次）。<a data-nav="#/card-product">了解次卡 ›</a></div></div>';
  h+='<div class="faint-note">饮品为现制商品，价格以到店为准；统一在禾露饮集吧台自取。</div>';
  // 清单页带 tabbar：结算栏抬升到导航之上，避免被盖住
  var total=0,cups=0;
  st.drinks.forEach(function(dr){ var it=d.items[dr.id]; if(it&&it.qty>0){ total+=dr.priceFen*it.qty; cups+=it.qty; } });
  h+='<div class="bottom-bar above-tab"><div class="amt">'+(cups?('合计约 '+U.money(total)+' · '+cups+' 杯'):'未选饮品')+'</div>'+
     '<button type="button" class="btn primary" data-act="toCheckoutDrink"'+(cups?'':' disabled')+'>去结算</button></div>';
  return h;
}

/* ========== V2-P2 确认订单：场地 / 餐饮 / 饮品 ========== */
V.checkoutSpace=function(){
  var st=S(), d=global.VSTATE.checkout;
  if(!d||d.type!=='space') return V.notFound();
  var sp=C.findSpace(st,d.spId); if(!sp) return V.notFound();
  var me=curUser(), pr=C.spacePriceFor(st,me.id,sp);
  var name=d.contactName!==undefined?d.contactName:(me.lastContactName||'');
  var phone=d.contactPhone!==undefined?d.contactPhone:(me.phone||'');
  var h=U.topbar('确认预约')+'<div class="page">';
  h+='<div class="card" style="padding:12px"><h3 style="margin:0 0 8px">'+esc(sp.name)+'</h3>'+
     '<div class="row"><span class="k">时段</span><span class="v">'+C.fmtMDW(C.parseISO(d.date))+' '+esc(sp.slots[d.slotIdx])+'</span></div>'+
     '<div class="row"><span class="k">地点</span><span class="v">'+esc(C.venueName('play-meishi'))+' · '+esc(sp.pos)+'</span></div>'+
     '<div class="row"><span class="k">人数</span><span class="v">'+(d.qty||1)+' 人</span></div>'+
     '<div class="row"><span class="k">原价</span><span class="v">'+U.money(sp.priceFen)+'</span></div>';
  if(pr.savedFen>0) h+='<div class="row"><span class="k">'+esc(pr.label)+' · 会员价</span><span class="v price">'+U.money(pr.priceFen)+'（省 '+U.money(pr.savedFen)+'）</span></div>';
  h+='<div class="row"><span class="k">合计</span><span class="v price">'+U.money(pr.priceFen)+'</span></div></div>';
  if(pr.savedFen>0) h+='<div class="sec card" style="padding:12px"><div class="status-line">订阅会员权益已生效：空间 '+Math.round(pr.disc*10)/10+' 折（'+esc(pr.label)+'）。订阅购买功能上线后，所有权益自动按档位生效。</div></div>';
  h+='<div class="sec" style="margin-top:14px">'+field('contactName','联系人姓名',name,'text','如林小满')+
     field('contactPhone','手机号',phone,'tel','11 位手机号')+'</div>';
  h+='<div class="sec card" style="padding:12px"><div class="status-line"'+(sp.overtimeNote?' style="color:var(--color-warning)"':'')+'>'+esc(sp.overtimeNote||'场地须知已确认（详情见场地页）')+'</div>'+
     '<div class="status-line">取消规则：使用前 48 小时以上可全额退款；不足 48 小时不退。</div>'+
     (sp.audit?'<div class="status-line">本场地预约需商家确认；未通过将全额退款。</div>':'')+
     '</div>';
  h+='</div><div class="bottom-bar"><div class="amt">合计 '+U.money(pr.priceFen)+'</div><button class="btn primary" data-act="submitOrder">提交预约并支付</button></div>';
  return h;
};
V.checkoutDining=function(){
  var st=S(), d=global.VSTATE.checkout;
  if(!d||d.type!=='dining') return V.notFound();
  var dn=C.findDining(st,d.dId); if(!dn) return V.notFound();
  var me=curUser();
  var name=d.contactName!==undefined?d.contactName:(me.lastContactName||'');
  var phone=d.contactPhone!==undefined?d.contactPhone:(me.phone||'');
  var total=dn.priceFen*(d.qty||1);
  var h=U.topbar('确认预订')+'<div class="page">';
  h+='<div class="card" style="padding:12px"><h3 style="margin:0 0 8px">'+esc(dn.name)+'</h3>'+
     '<div class="row"><span class="k">日期</span><span class="v">'+C.fmtMDW(C.parseISO(d.date))+(d.meal?' · '+({lunch:'午市',dinner:'晚市'}[d.meal]||d.meal):' · 整场预留')+'</span></div>'+
     '<div class="row"><span class="k">地点</span><span class="v">'+esc(C.venueName('play-meishi'))+'</span></div>'+
     '<div class="row"><span class="k">人数</span><span class="v">'+(d.qty||1)+' '+esc(dn.unit)+'（'+dn.min+' 人起订）</span></div>'+
     '<div class="row"><span class="k">合计</span><span class="v price">'+U.money(total)+'</span></div></div>';
  if(dn.venueNote) h+='<div class="sec card" style="padding:12px;border-color:var(--gold)"><div class="status-line">'+esc(dn.venueNote)+'</div></div>';
  h+='<div class="sec" style="margin-top:14px">'+field('contactName','联系人姓名',name,'text','如林小满')+
     field('contactPhone','手机号',phone,'tel','11 位手机号')+fieldRemark('remark','备注',d.remark||'')+'</div>';
  h+='<div class="sec card" style="padding:12px"><div class="status-line">餐次型提前 3 小时截单；使用前 48 小时以上可全额退款。到店出示核销码。</div></div>';
  h+='</div><div class="bottom-bar"><div class="amt">合计 '+U.money(total)+'</div><button class="btn primary" data-act="submitOrder">提交预订并支付</button></div>';
  return h;
};
V.checkoutDrink=function(){
  var st=S(), d=global.VSTATE.checkout;
  if(!d||d.type!=='drink') return V.notFound();
  var me=curUser(), benefit=C.memberBenefit(st,me.id);
  var cups=0; d.lines.forEach(function(l){ cups+=l.qty; });
  var total=0, discFen=0, freeCups=benefit&&benefit.drinkFree?cups:0;
  var card=(d.useCard&&!freeCups)?C.activeCardOf(st,me.id):null;
  var remain=freeCups+(card?C.cardRemaining(st,card.id):0);
  var rows=d.lines.map(function(l){
    var dr=C.findDrink(st,l.drId); if(!dr) return '';
    var raw=dr.priceFen; // v47：饮品单一价
    total+=raw*l.qty;
    var disc=Math.min(l.qty,remain); remain-=disc; discFen+=raw*disc;
    return '<div class="row"><span class="k">'+esc(dr.name)+'<span class="status-line">'+esc(l.temp||'冷')+'</span></span><span class="v">'+U.money(raw)+' ×'+l.qty+'</span></div>';
  }).join('');
  var payTotal=total-discFen;
  var svc=C.SERVICE_POINTS.find(function(p){return p.id===d.servicePoint;})||C.SERVICE_POINTS[0];
  var cardUses=Math.max(0,Math.min(cups-freeCups,card?C.cardRemaining(st,card.id):0));
  var h=U.topbar('确认点单')+'<div class="page">';
  h+='<div class="card" style="padding:12px"><h3 style="margin:0 0 8px">禾露饮集 · '+cups+' 杯</h3>'+rows+
     (discFen>0?'<div class="row"><span class="k">'+(freeCups>0?esc(benefit.label)+' · 畅饮抵扣':'次卡抵扣 · '+(cups-freeCups>cardUses?cardUses:cups-freeCups)+' 杯')+'</span><span class="v price">-'+U.money(discFen)+'</span></div>':'')+
     '<div class="row"><span class="k">合计</span><span class="v price">'+U.money(payTotal)+'</span></div>'+
     '<div class="row"><span class="k">履约地点</span><span class="v">'+esc(svc.label)+'</span></div>'+
     '<div class="row"><span class="k">可取时间</span><span class="v">约 10 分钟</span></div></div>';
  if(cardUses>0) h+='<div class="sec card" style="padding:12px"><div class="status-line">支付成功将自动扣减次卡 '+cardUses+' 次（核销扣次逻辑不变）；退款时次数自动回补。</div></div>';
  if(freeCups>0) h+='<div class="sec card" style="padding:12px"><div class="status-line">'+esc(benefit.label)+' · 茶饮 365 天畅饮：本单免单，不扣次卡。</div></div>';
  h+='<div class="sec card" style="padding:12px"><div class="status-line">饮品为现制商品，出杯后不支持退款；未出杯前可申请退款（次卡次数自动回补）。</div></div>';
  h+='</div><div class="bottom-bar"><div class="amt">合计 '+U.money(payTotal)+'</div><button class="btn primary" data-act="submitOrder">提交点单并支付</button></div>';
  return h;
};

/* ============================================================
   V2-P3：美好生活订阅（权益矩阵驱动，与附件 1-A/1-B 逐项一致；I13）
   ============================================================ */
var SUB_TIER_LABEL={A:'乐享',B:'优享',C:'尊享',D:'玩家'};
function subMatrixSection(st,mode){
  var groups=[];
  (st.benefitMatrix||[]).forEach(function(row){
    if(!row[mode]) return;
    var g=groups.find(function(x){ return x.name===row.group; });
    if(!g){ g={name:row.group,rows:[]}; groups.push(g); }
    g.rows.push(row);
  });
  var cols=mode==='season'?['A','B','C']:['A','B','C','D'];
  var head=mode==='season'?['尝鲜乐享','尝鲜优享','尝鲜尊享']:['乐享','优享','尊享','玩家'];
  var h='<div class="sub-matrix">';
  groups.forEach(function(g){
    h+='<div class="matrix-group"><h4>'+esc(g.name)+'</h4><div class="matrix-table"><div class="matrix-row matrix-head"><span class="mc-item">权益项目</span>'+head.map(function(x){ return '<span class="mc">'+x+'</span>'; }).join('')+'</div>';
    g.rows.forEach(function(r){
      h+='<div class="matrix-row"><span class="mc-item">'+esc(r.item)+(r.note?'<div class="matrix-note">'+esc(r.note)+'</div>':'')+'</span>';
      cols.forEach(function(c){ h+='<span class="mc">'+esc(String(r[mode][c]))+'</span>'; });
      h+='</div>';
    });
    h+='</div></div>';
  });
  h+='</div>';
  return h;
}
/* 订阅落地页（#/subscribe?mode=season|year） */
/* ===== v775 转化展示组件（纯展示，不碰价格/SKU/协议）===== */
/* ① 家庭分摊账本卡：按人数动态测算。
   v790：家庭人数上限由 12 收至 5（协议口径 5 人以内）；且人均按「三口之家基准 + 协议加人加价」重算——
   总价直接复用 C.subTotalFen(mode,tier,n)（交易内核同一函数，不新增价格口径），人均=总价÷3个月÷N人。
   人数变化走 data-act="budgetCalc"，由 actions.js 纯 DOM 更新，不重渲染整页、不碰交易状态。 */
function ledgerCardHtml(mode,tierId,baseFen,n){
  n=Math.max(1,Math.min(5,n));
  var totalFen=C.subTotalFen(mode,tierId,n);  // 三口之家基准 + 每增1人按协议加价（季付300/400/500、年付1000）
  var perMonth=totalFen/3/n/100;           // 人均每月（元）= 加价后总价÷3月÷人数÷100
  var perDay=perMonth/30;
  var fmt=function(x){ return x>=100?Math.round(x).toLocaleString('zh-CN'):x.toFixed(1); };
  var h='<div class="ledger-card" data-ledger data-mode="'+mode+'" data-tier="'+tierId+'" data-base="'+baseFen+'">';
  h+='<div class="lc-h"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3 20c0-3 2.7-5 6-5s6 2 6 5M16 15c2.4.2 5 1.8 5 5"/></svg>一家人算笔账（按人数动态测算）</div>';
  h+='<div class="ledger-steps">';
  h+='<div class="ledger-step"><div class="lv" data-role="bd-total">'+(totalFen/100).toLocaleString('zh-CN')+'</div><div class="lcap">每季总价</div></div>';
  h+='<div class="ledger-step"><div class="lv">÷ 3 月 ÷ <span data-role="bd-n">'+n+'</span> 人</div><div class="lcap">按家庭分摊</div></div>';
  h+='<div class="ledger-step"><div class="lv big" data-role="bd-month">¥'+fmt(perMonth)+'<small>/月</small></div><div class="lcap">人均<span class="ledger-amber">测算</span></div></div>';
  h+='</div>';
  h+='<div class="ledger-ctrl"><label>家庭人数（1–5 人）</label><input type="range" min="1" max="5" step="1" value="'+n+'" data-act="budgetCalc" data-role="bd-range" aria-label="家庭人数，1到5人"><span class="lc-people" data-role="bd-people">'+n+' 人</span></div>';
  h+='<div class="lc-note">人均约 <b data-role="bd-day">¥'+perDay.toFixed(1)+'</b>/人/天。按 <span data-role="bd-note-n">'+n+'</span> 人分摊测算；总价含协议约定的「三口之家为基准、每增 1 人加价」。实际人口与费用以《美好生活订阅服务协议》及账单为准；此为测算口径，非协议承诺。</div>';
  return h+'</div>';
}
/* ② 权益价值参考（v789）：只列权益项目与预约次数，不标金额不合计（合规去价格锚点） */
function perkBillHtml(){
  // v789（全专家定稿·口径3）：取消金额展示——折现金额属价格性表示，无兑现保障有价格欺诈风险。
  // 改为"权益价值参考"：只列权益项目与次数，不标金额、不合计，合规去锚点。
  var rows=[
    {label:'全息营养餐',note:'本档位约定可预约 5 次'},
    {label:'花间小火锅',note:'本档位约定可预约 1 次'},
    {label:'一日一生 · 节气生活营',note:'本档位约定可预约 1 次'}
  ];
  var h='<div class="perk-bill"><span class="pb-tag">非可兑现金额 · 不构成价格承诺</span><h4>权益价值参考</h4>';
  rows.forEach(function(r){ h+='<div class="pb-row"><span class="pb-ck">✓</span><span>'+esc(r.label)+'</span><span class="pb-amt">'+esc(r.note)+'</span></div>'; });
  h+='<div class="pb-foot">次数型权益为预约名额，需提前预约、以农场实际记录为准，非即时核销凭证，不折现、不可提现、不抵扣费用；资格型以实际抽签/认养结果为准。实际权益以《美好生活订阅服务协议》及附件权益表为准。</div></div>';
  return h;
}
/* ③ 90天升级时间轴：v790 口径统一——季付升级年付按「未履行服务期线性折算」抵扣，
   不再说"白吃/全额抵"。抵扣＝季付实付×（90−已用天数）÷90，越早升级抵得越多。 */
function timeline90Html(){
  var h='<div class="timeline90"><h4>90 天 · 先尝一季，满意再升级</h4>';
  h+='<div class="tl-track"><span class="tl-node">0</span><span class="tl-node">30</span><span class="tl-node">60</span><span class="tl-node hi">90</span></div>';
  h+='<div class="tl-caps"><span>尝鲜开始</span><span>季付到期</span></div>';
  h+='<div class="tl-note">升级年付按未履行服务期线性折算抵扣季费：抵扣 ＝ 季付实付 ×（90 − 已用天数）÷ 90，补差 ＝ 目标年费 − 抵扣。越早升级抵扣越多，按实际签约档位与已用天数计算（协议第三条）。</div></div>';
  return h;
}
/* v775：人均账本计算器页 #/budget——选档位→人数滑块→动态人均→复制话术。
   档位用 URL 参数驱动（data-nav），人数用 budgetCalc 纯DOM更新，复制走 copyBudget。 */
V.budget=function(q){
  var tier=(q.tier&&['A','B','C'].indexOf(q.tier)>=0)?q.tier:'A';
  var base=C.subTotalFen('season',tier,3);
  var n=3;
  var perMonth=base/3/n/100, perDay=perMonth/30;
  var fmt=function(x){ return x>=100?Math.round(x).toLocaleString('zh-CN'):x.toFixed(1); };
  var h=U.topbar('人均账本')+'<div class="page">';
  h+='<div class="hero"><h1>一家人，算笔账</h1><p>把一季的食材订阅，摊到每人每天看</p></div>';
  // 档位切换（URL驱动）
  h+='<div class="segbar">'+['A','B','C'].map(function(t){
    var f=C.findSubPlan('season',t);
    return '<a data-nav="#/budget?tier='+t+'" class="seg'+(t===tier?' on':'')+'">'+SUB_TIER_LABEL[t]+' · ¥'+(f.priceFen/100).toLocaleString('zh-CN')+'</a>';
  }).join('')+'</div>';
  h+=ledgerCardHtml('season',tier,base,n);
  // 复制话术
  h+='<div class="sec card" style="padding:12px"><div class="status-line">复制这段账本分享给家人。数字随人数实时变化，均为测算口径、非协议承诺，实际费用以《美好生活订阅服务协议》及账单为准。</div>'+
     '<button class="btn primary block" style="margin-top:10px" data-act="copyBudget">复制这段账本</button></div>';
  h+='<a class="btn block" style="margin-top:10px" data-nav="#/subscribe?mode=season">了解本季尝鲜会员 ›</a>';
  h+='<div class="sec card" style="padding:12px"><div class="status-line">本项目为家庭食材订阅服务，不按斤售卖蔬菜、不承诺固定单次重量，按菜单配比与家庭人口动态供给，以实际配送为准。</div></div>';
  return h+'</div>'+U.tabbar('farm');
};
V.subscribe=function(q){
  var st=S(), mode=q.mode==='year'?'year':'season';
  var plan=C.SUB_PLANS[mode];
  var h=U.topbar('美好生活订阅')+'<div class="page">';
  h+='<div class="hero"><h1>把一日三餐，交还给四季</h1><p>苍山脚下五十亩 · 约 3 天配送一次 · 596 项农残检测对标</p></div>';
  // v786 P0-E：把散落在农场/报告/协议页的硬信任状前置到订阅决策页，全部复用已有入口，不加数据
  h+='<div class="trust-proof"><a data-nav="#/reports" class="tp-item"><b>596 项 · 均未检出</b><span>华测 CTI 附报告 ›</span></a>'+
     '<a data-nav="#/logs" class="tp-item"><b>农事日志可查</b><span>每批菜怎么长出来 ›</span></a>'+
     '<a data-nav="#/farm/about" class="tp-item"><b>看得见的农场</b><span>产地与种植方式 ›</span></a></div>';
  // 模式切换
  h+='<div class="segbar"><a data-nav="#/subscribe?mode=season" class="seg'+(mode==='season'?' on':'')+'">季付 · 尝鲜会员</a><a data-nav="#/subscribe?mode=year" class="seg'+(mode==='year'?' on':'')+'">年付 · 创始会员</a></div>';
  if(mode==='year'){
    var cfg=st.config||{}, joined=cfg.foundingJoined||0, cap=cfg.foundingCap||100;
    var pct=Math.min(100,Math.round(joined/cap*100));
    h+='<div class="sec card founding-card" style="padding:14px"><h3 style="margin:0 0 6px">创始会员名额 · 首批 '+cap+' 户</h3>'+
       '<div class="progress"><i style="width:'+pct+'%"></i></div>'+
       '<div class="status-line">已加入 '+joined+'/'+cap+'（总量上限 '+(cfg.foundingTotal||1001)+' 户 · 季付尝鲜会员不占用名额）。名额进度由运营后台更新。</div></div>';
  }
  // 档位卡
  h+='<div class="sec">';
  plan.tiers.forEach(function(t){
    var total=C.subTotalFen(mode,t.id,3), add=Array.isArray(plan.memberAddFen)?plan.memberAddFen[plan.tiers.findIndex(function(x){return x.id===t.id;})]:plan.memberAddFen;
    // V2-P6：年付 D 玩家档（¥120,000）为高定制式会员，不走线上支付，改为「详情咨询」（话术+顾问联系方式）
    var isConsult=(mode==='year'&&t.id==='D');
    var extra=isConsult?'<div class="matrix-note">596 项检测优选（玩家专属）· 黑盒系列 + 60 盒礼盒装</div>':'';
    h+='<div class="card plan-card" style="padding:14px;margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3 style="margin:0">'+t.id+' · '+SUB_TIER_LABEL[t.id]+'</h3><span class="price">'+U.money(total)+'<span class="price-unit">/'+(mode==='season'?'季':'年')+'</span></span></div>'+
       (extra||'')+'<div class="status-line">三口之家为基准 · 每增 1 名家庭成员 '+(mode==='season'?'+¥'+Math.round(add/100)+'/季':'+¥1,000')+'/年'.replace('/年',mode==='season'?'':'')+'</div>'+
       (isConsult
         ? '<div class="consult-note">本档为限量定制会员，需顾问一对一对接方案、名额与对公签约，不通过线上自助支付。</div>'+
           '<button class="btn primary block" style="margin-top:10px" data-act="subConsult" data-tier="D">详情咨询 ›</button>'
         : '<button class="btn primary block" style="margin-top:10px" data-act="joinSub" data-mode="'+mode+'" data-tier="'+t.id+'" data-members="3">选择'+SUB_TIER_LABEL[t.id]+'并订阅</button>')+
       '</div>';
  });
  h+='</div>';
  if(mode==='season'){
    // v777 合规：季付"100席"仅作当季体验规模表述，删除原错绑年付 foundingJoined 的进度条——
    // 季付不占创始会员名额、无真实限售，进度条既数据错绑又制造虚假稀缺。
    h+='<div class="sec">';
    h+='<div class="seat-season"><div><b>本季尝鲜 · 当季体验席位</b><div style="font-size:var(--fs-micro);opacity:.8;margin-top:3px">当季体验规模约 100 席 · 季付不占用创始会员名额</div></div><span class="seat-pill">尝鲜</span></div>';
    h+='<div class="seat-divider">先尝鲜 → 满 90 天可抵年费升级 ↓</div>';
    h+='<div class="seat-founder"><div><b>创始会员 100 户（年付）</b><div style="font-size:var(--fs-micro);opacity:.85;margin-top:3px">季付不占名额 · 升级可优先申请</div></div><span class="seat-pill">创始</span></div>';
    h+='</div>';
    // 账本卡（乐享档基准，3人起步，动态测算）
    var baseA=C.subTotalFen('season','A',3);
    h+=ledgerCardHtml('season','A',baseA,3);
    // 权益价值参考 + 90天时间轴
    h+=perkBillHtml();
    h+=timeline90Html();
    h+='<div class="sec card" style="padding:12px"><div class="status-line">季付月等价高于年付，系短期订阅的种植统筹与配送成本差异所致（协议第一条 10）。支持升级年付：<b>按未履行服务期线性折算抵扣（季付实付×（90−已用天数）÷90），越早升级抵扣越多</b>。</div></div>';
  }
  // 权益矩阵
  h+='<div class="sec"><div class="sec-title"><h2>权益明细（附件 1-'+(mode==='season'?'A':'B')+'）</h2></div><div class="status-line">● 本档位约定可预约（需提前预约，以农场实际记录为准） · ○ 可选付费 · — 未配备 · 口头承诺无效（协议第一条 7）</div>'+subMatrixSection(st,mode)+'</div>';
  // 服务说明（权益表原文）
  h+='<div class="sec card" style="padding:12px"><h3 style="margin:0 0 8px">服务说明</h3><div class="status-line" style="line-height:1.8">'+
     '· 12:00 前下单当日配送；12:00 后次日优先。约 3 天配送一次，可备注忌口'+(mode==='year'?'、定制频次与净菜':'')+'<br>'+
     '· 当日鲜采，会员订单优先派送；损坏、缺斤少两、错发支持退换补发<br>'+
     '· 权益仅限登记家庭成员本人使用，不得外借转租<br>'+
     '· 家庭宴会加急：'+(mode==='season'?'每服务季 1 次免费':'每服务年度 6 次免费')+'，超出 ¥100/次<br>'+
     '· 服务起算：自收到第一批食材、开始连续配送之日起算；种植筹备周期不计入服务期<br>'+
     (mode==='season'?'· 季付不支持顺延；支持升级年付（详见协议第三条）':'· 服务周期顺延：单次最长 6 个月，一服务年度最多 1 次，需提前 15 个工作日书面申请')+'</div></div>';
  h+='<div class="sec card" style="padding:12px"><div class="status-line">本协议项下全部权益档位、数量及用法以附件 1 为准。膳食、食育、食养内容仅作科普参考，不属于医疗建议（协议第二条 4）。'+C.COURSE_REFUND_NOTE.replace('营期退款规则（Q26 建议口径）：','')+'</div></div>';
  h+='</div>'+U.tabbar('farm');
  return h;
};
/* V2-P6：D 玩家创始会员详情咨询弹窗——限量定制档不走线上支付，转顾问一对一对接。
   话术为专业咨询口径；电话/时段取自 C.SERVICE 配置（I19 零硬编码），收款主体为实际服务方。 */
V.subConsult=function(){
  var phone=C.SERVICE.phone, hours=C.SERVICE.hours;
  var body='<p style="margin:0 0 10px">D · 玩家创始会员（'+U.money(C.findSubPlan('year','D').priceFen)+'/年）为本年度限量定制席位，享 596 项检测符合国家标准、黑盒系列及 60 盒礼盒装专属权益，并覆盖全年约 3 天一次的配送到家，以及玩场空间、餐桌与课程的全套会员权益。</p>'+
    '<p style="margin:0 0 10px">因涉及专属权益配置、创始会员名额核定与对公签约，本档暂不开放线上自助支付。敬请与订阅顾问一对一对接：确认权益方案与配送安排、核验创始会员名额、签署<a data-nav="#/legal/subscription" style="color:var(--color-action-primary);text-decoration:underline">《美好生活订阅服务协议》</a>后，按顾问指引完成付款事宜。</p>'+
    '<p style="margin:0 0 6px">订阅顾问热线：<a href="tel:'+esc(phone.replace(/\s/g,''))+'" style="color:var(--color-action-primary);font-weight:700;text-decoration:underline">'+esc(phone)+'</a>（'+esc(hours)+'）</p>'+
    '<p style="margin:0;color:var(--color-text-auxiliary)">我们将在核验名额后，于一个工作日内与您确认签约事宜与首期配送安排。</p>';
  U.dialog({ title:'D · 玩家创始会员 · 详情咨询', body:body, bodyRender:true, actions:[
    {label:'稍后再说'},
    {label:'拨打顾问热线',kind:'primary',onClick:function(){ location.href='tel:'+phone.replace(/\s/g,''); }}
  ]});
};
/* 订阅确认订单页（#/checkout/subscription，由 joinSub 建草稿） */
V.checkoutSubscription=function(){
  var st=S(), d=global.VSTATE.checkout;
  if(!d||d.type!=='subscription') return V.notFound();
  var plan=C.SUB_PLANS[d.mode], tier=C.findSubPlan(d.mode,d.tier);
  var me=curUser();
  var amount=C.subTotalFen(d.mode,d.tier,d.members);
  var firstDelivery=nextDeliveryDayClient(C.now());
  var name=me?me.lastContactName||'':'', phone=me?me.phone:'';
  var h=U.topbar('确认订单')+'<div class="page">';
  h+='<div class="card" style="padding:12px"><h3 style="margin:0 0 8px">美好生活订阅 · '+plan.name+' '+tier.name+'</h3>'+
     '<div class="row"><span class="k">家庭成员</span><span class="v">'+d.members+' 人</span></div>'+
     '<div class="row"><span class="k">服务期</span><span class="v">'+plan.days+' 天（自首次配送日起算）</span></div>'+
     '<div class="row"><span class="k">首次配送</span><span class="v">'+C.fmtMDW(firstDelivery)+'（周一/周五，具体以农场通知为准）</span></div>'+
     '<div class="row"><span class="k">合计</span><span class="v price">'+U.money(amount)+'</span></div></div>';
  h+='<div class="sec" style="margin-top:14px">'+field('contactName','联系人姓名',name,'text','如林小满')+
     field('contactPhone','手机号',phone,'tel','11 位手机号')+fieldRemark('remark','备注（忌口 / 净菜需求）','')+'</div>';
  // V2-P6：D 玩家档（¥120,000）为定制会员，不走线上支付；残留草稿直达本页也只给咨询入口
  var isConsult=(d.mode==='year'&&d.tier==='D');
  if(isConsult){
    h+='<div class="sec card notice-card" style="padding:12px"><div class="status-line">本档为限量定制会员，由订阅顾问一对一对接方案、名额与对公签约，不通过线上自助支付。请以订阅页「详情咨询」获取顾问联系方式。</div></div>';
    h+='<div class="sec card" style="padding:12px"><div class="status-line">服务起算：自收到第一批食材、开始连续配送之日起算（协议第一条 4）。退订规则见<a data-nav="#/legal/subscription" style="color:var(--color-action-primary);text-decoration:underline">《美好生活订阅服务协议》</a>第三条。</div></div>';
    h+='</div><div class="bottom-bar"><div class="amt">合计 '+U.money(amount)+'</div>'+
       '<button type="button" class="btn primary" data-act="subConsult">详情咨询 ›</button></div>';
    return h;
  }
  if(amount>=1000000){
    h+='<div class="sec card notice-card" style="padding:12px"><div class="status-line">本单金额超过 ¥10,000：提交后由订阅顾问与你对接签约与对公结算事宜；款项进入实际服务主体账户，平台不经手资金。</div></div>';
  }
  h+='<div class="sec card" style="padding:12px"><div class="status-line">服务起算：自收到第一批食材、开始连续配送之日起算（协议第一条 4）。退订规则见<a data-nav="#/legal/subscription" style="color:var(--color-action-primary);text-decoration:underline">《美好生活订阅服务协议》</a>第三条，可在「我的订阅 → 退订测算」按日期实时测算。</div></div>';
  h+='<div class="sec" style="margin-top:6px;text-align:center"><a data-nav="#/legal/subscription" style="color:var(--color-action-primary);font-size:13px;text-decoration:underline">阅读《美好生活订阅服务协议》全文</a></div>';
  h+='</div><div class="bottom-bar"><div class="amt">合计 '+U.money(amount)+'</div>'+
     '<button type="button" class="btn primary" data-act="submitOrder">提交订单</button></div>';
  return h;
};
function nextDeliveryDayClient(fromMs){
  var d=new Date(fromMs+2*86400000), day=d.getDay();
  var dMon=(1-day+7)%7||7, dFri=(5-day+7)%7||7;
  var first=dMon<=dFri?new Date(d.getTime()+dMon*86400000):new Date(d.getTime()+dFri*86400000);
  return first.getTime();
}
/* 我的订阅（#/subscription）：订阅卡 + 升级入口（按钮含抵扣比例，I23）+ 退订测算入口 */
V.mySub=function(){
  var st=S(), me=curUser();
  if(!me) return V.needLogin();
  var h=U.topbar('我的订阅')+'<div class="page">';
  var sub=C.findSubscription(st,me.id);
  if(!sub){
    h+='<div class="hero"><h1>还没有订阅</h1><p>美好生活订阅：约 3 天配送一次的四季餐桌</p></div>';
    h+='<div class="sec"><a class="btn primary block" data-nav="#/subscribe">了解并订阅</a></div>';
    h+='<div class="sec card" style="padding:12px"><div class="status-line">订阅后这里将显示：档位与服务期、剩余天数、会员权益（空间 '+Math.round(C.benefitForMode('season').spaceDisc*10)+' 折（季付）/ '+Math.round(C.benefitForMode('year').spaceDisc*100)/10+' 折（年付））、升级与退订测算入口。</div></div>';
    h+='</div>'+U.tabbar('me'); return h;
  }
  var plan=C.SUB_PLANS[sub.mode], tier=C.findSubPlan(sub.mode,sub.tier);
  var startMs=C.parseISO(sub.startAt), endMs=C.parseISO(sub.endAt);
  var remainDays=Math.max(0,Math.ceil((endMs-C.now())/86400000));
  var b=C.memberBenefit(st,me.id);
  h+='<div class="card sub-hero-card" style="padding:16px"><div class="status-line">'+(sub.mode==='year'?'年付 · 创始会员':'季付 · 尝鲜会员')+'</div>'+
     '<h1 style="margin:6px 0">'+esc(tier.name)+'</h1>'+
     '<div class="meta">'+C.fmtMD(startMs)+' – '+C.fmtMD(endMs)+'（'+new Date(startMs).getFullYear()+'–'+new Date(endMs).getFullYear()+'） · 剩余 '+remainDays+' 天</div>'+
     '<div class="meta">登记家庭成员 '+sub.members+' 人 · 已缴 '+U.money(sub.priceFen)+'</div>'+
     '<div class="status-line" style="margin-top:8px">会员权益：'+esc(b.label)+' · 空间 '+Math.round(b.spaceDisc*10)+' 折'+(b.diningDisc<1?' · 全系餐食饮品 '+Math.round(b.diningDisc*10)+' 折':'')+(b.drinkFree?' · 会员茶饮 365 天畅饮':'')+'</div></div>';
  // ===== V2-P5（v789）：权益中心 =====
  var L=C.ledgerOf(sub);
  var qKeys=Object.keys(L.quota||{}), autoN=1+(b.diningDisc<1?1:0)+(b.drinkFree?1:0);
  var usedTotal=0; qKeys.forEach(function(k){ usedTotal+=(L.quota[k].used||0); });
  h+='<div class="bf-demo-banner">演示数据 · 本页为展示示例，不代表实际权益余额；次数型权益为预约名额，以农场实际记录为准</div>';
  h+='<div class="bf-anchor"><span><b>自动生效 '+autoN+' 项</b></span><span><b>需预约 '+qKeys.length+' 项</b></span><span>已用 '+usedTotal+' 次</span></div>';
  // ① 自动生效权益
  h+='<div class="sec"><div class="sec-title"><h2>自动生效</h2><span class="bf-badge ok">下单即享 · 无需核销</span></div><div class="card" style="padding:6px 12px">'+
    '<div class="bf-auto-row"><span>空间会员价</span><b>'+Math.round(b.spaceDisc*10)+' 折</b><span class="bf-badge ok">生效中</span></div>';
  if(b.diningDisc<1) h+='<div class="bf-auto-row"><span>全系餐食饮品</span><b>'+Math.round(b.diningDisc*10)+' 折</b><span class="bf-badge ok">生效中</span></div>';
  if(b.drinkFree) h+='<div class="bf-auto-row"><span>会员茶饮畅饮</span><b>365 天</b><span class="bf-badge ok">生效中</span></div>';
  h+='</div></div>';
  // ② 权益余额（次数型进度条 + 资格型徽标）
  h+='<div class="sec"><div class="sec-title"><h2>权益余额</h2><span class="subtle">需提前预约 · 以农场记录为准</span></div>';
  if(qKeys.length){
    qKeys.forEach(function(k){
      var q=L.quota[k], rem=C.benefitRemain(L,k), pct=q.total?Math.round((q.used||0)/q.total*100):0;
      h+='<div class="bf-balance-card"><div class="bf-bal-top"><span class="bf-name">'+esc(C.benefitQuotaLabel(k))+'</span>'+
        '<span class="bf-count">剩余 <b>'+rem+'</b> 次 <span class="subtle">/ 共 '+q.total+' 次</span></span></div>'+
        '<div class="bf-bar"><i style="width:'+pct+'%"></i></div>'+
        '<div class="bf-bal-foot"><span>已用 '+(q.used||0)+' 次 · 已预约 '+(q.booked||0)+' 次</span>'+
        (rem>0?'<button class="btn btn-sm" data-act="bookBenefit" data-key="'+k+'">提前预约使用</button>':'<span class="bf-off">已用完</span>')+'</div></div>';
    });
  }else{
    h+='<div class="card" style="padding:12px"><div class="status-line">当前档位不含次数型权益，仅享上方自动生效权益。</div></div>';
  }
  var eKeys=Object.keys(L.eligibility||{});
  if(eKeys.length){
    h+='<div class="card" style="padding:6px 12px;margin-top:10px">';
    eKeys.forEach(function(k){
      h+='<div class="bf-auto-row"><span>'+esc(C.benefitQuotaLabel(k))+'</span><b class="subtle">资格权益</b><span class="bf-badge ok">生效中</span></div>';
    });
    h+='</div>';
  }
  h+='</div>';
  // ③ 我的核销码
  var bfCode=C.benefitCode(sub);
  h+='<div class="sec"><div class="sec-title"><h2>我的会员权益码</h2></div><div class="bf-code-card">'+
    '<div class="bf-code-label">出示此码给店员核销次数权益</div>'+
    '<div class="bf-code" data-act="zoomBenefitCode" data-code="'+bfCode+'">'+bfCode+'</div>'+
    '<div class="subtle" style="text-align:center;margin-top:6px">点击放大 · 长期有效</div>'+
    '<div class="bf-code-foot">演示核销码，仅供展示，不可用于实际核销</div></div></div>';
  // ④ 使用记录
  h+='<div class="sec"><div class="sec-title"><h2>使用记录</h2></div><div class="card" style="padding:6px 12px">';
  var logs=(L.logs||[]).slice().reverse();
  if(logs.length){
    logs.slice(0,20).forEach(function(g){
      var nm=C.benefitQuotaLabel(g.key), kind=g.act==='booked'?'预约':'核销';
      h+='<div class="bf-log-row"><span>'+esc(nm)+' · <b>'+kind+'</b></span><span class="subtle">'+C.fmtMMDDHHmm(C.parseISO(g.at))+'</span></div>';
    });
  }else{
    h+='<div class="status-line">暂无使用记录。预约或核销次数权益后将在此显示。</div>';
  }
  h+='</div></div>';
  // ⑤ 家庭成员（C档暂缓：仅展示名单与授权口径，不做管理）
  h+='<div class="sec"><div class="sec-title"><h2>家庭成员</h2></div><div class="card" style="padding:12px">'+
    '<div class="status-line">登记家庭成员 '+sub.members+' 人 · 限登记成员本人使用，不得外借转租。成员预约与核销记录计入本权益台账。</div></div></div>';
  // 升单区（v788 专家组定稿）：线性测算 + 并列差异卡 + 窗口期 + 老友礼遇 + 次数清零提示
  if(sub.mode==='season'){
    var dq=C.subUpgradeQuote(sub,'A',C.now());
    var used=dq?dq.usedDays:0;
    var windowPhase=used<30?'early':(used<=60?'prime':'late'); // 1-29体验期/30-60黄金窗/60+末段
    var phaseBadge=windowPhase==='prime'?'<span class="up-phase prime">推荐 · 体验正浓</span>'
      :(windowPhase==='early'?'<span class="up-phase">体验期 · 先好好享用</span>':'<span class="up-phase late">服务期末段</span>');
    h+='<div class="sec"><div class="sec-title"><h2>升级年付创始会员</h2>'+phaseBadge+'</div>';
    if(windowPhase==='prime') h+='<div class="up-window-tip">现在正是升级好时机：已体验 '+used+' 天，抵扣仍充足，升级后可优先申请创始会员名额。</div>';
    else if(windowPhase==='late') h+='<div class="up-window-tip">服务期已进入末段，抵扣逐日递减至零；若暂不升级，到期后可按年付公开价重新购买创始会员。</div>';
    // 线性测算公式（透明展示）
    if(dq) h+='<div class="up-calc"><div class="up-calc-row"><span>季付实付</span><b>'+U.money(sub.priceFen)+'</b></div>'+
      '<div class="up-calc-row"><span>已用 / 剩余</span><b>'+dq.usedDays+' 天 / '+dq.remainDays+' 天</b></div>'+
      '<div class="up-calc-row"><span>当前抵扣</span><b class="up-hl">'+U.money(dq.creditFen)+'（'+dq.label+'）</b></div>'+
      '<div class="up-calc-formula">抵扣 = 季付实付 ×（90 − 已用天数）÷ 90　·　每天减少约 '+U.money(dq.dailyFen)+'</div></div>';
    // 并列差异卡：当前季付 vs 升级年付
    var yA=C.findSubPlan('year','A');
    h+='<div class="up-compare"><div class="up-col"><div class="up-col-h">当前 · 季付尝鲜</div>'+
      '<div class="up-row"><span>服务期</span><b>90 天</b></div>'+
      '<div class="up-row"><span>日均价</span><b>'+U.money(Math.round(sub.priceFen/90))+'</b></div>'+
      '<div class="up-row"><span>创始名额</span><b>不占</b></div>'+
      '<div class="up-row"><span>续约价锁定</span><b>—</b></div></div>'+
      '<div class="up-col hl"><div class="up-col-h">升级后 · 年付创始</div>'+
      '<div class="up-row"><span>服务期</span><b>365 天</b></div>'+
      '<div class="up-row"><span>日均价</span><b>'+U.money(Math.round(yA.priceFen/365))+' 起</b></div>'+
      '<div class="up-row"><span>创始名额</span><b>可申请</b></div>'+
      '<div class="up-row"><span>续约价锁定</span><b>最长 3 年</b></div></div></div>';
    h+='<div class="up-gift">老友礼遇：编号铭牌 · 每季专享隐藏礼盒 · 2 张可转赠「亲友尝鲜券」</div>';
    C.SUB_PLANS.year.tiers.forEach(function(t){
      var q=C.subUpgradeQuote(sub,t.id,C.now());
      if(!q) return;
      h+='<div class="card up-tier" style="padding:12px;margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:center"><div><b>年付 '+SUB_TIER_LABEL[t.id]+'</b><div class="status-line">年费 '+U.money(t.priceFen)+' − 抵扣 '+U.money(q.creditFen)+'（'+q.label+'）</div></div>'+
         '<button class="btn '+(windowPhase==='prime'&&q.ratio>0?'primary':'')+'" data-act="upgradeSub" data-tier="'+t.id+'">补差价 '+U.money(q.payFen)+'</button></div></div>';
    });
    h+='<div class="up-clear-note">升级后原季付未使用次数权益清零、不折现、不结转；已核销不追回；已预约且未履约的权益将保留安排、不计入清零。服务期重新计算 365 天，原剩余天数不叠加。</div>';
    h+='</div>';
  }
  // 退订入口
  h+='<div class="sec"><a class="btn block" data-nav="#/subscription/refund">退订测算（按协议第三条实时测算）</a><div class="btn-reason">未首次配送全额退；首配后 7 日内退 50%；更晚按未履行整月比例扣 20% 补偿金</div></div>';
  h+='</div>'+U.tabbar('me');
  return h;
};
/* 退订测算器（#/subscription/refund）：逐条展示协议第三条计算过程 */
V.subRefund=function(){
  var st=S(), me=curUser();
  if(!me) return V.needLogin();
  var sub=C.findSubscription(st,me.id);
  var h=U.topbar('退订测算')+'<div class="page">';
  if(!sub){
    h+='<div class="sec card" style="padding:12px"><div class="status-line">暂无生效中的订阅。退订测算按<a data-nav="#/legal/subscription" style="color:var(--color-action-primary);text-decoration:underline">《美好生活订阅服务协议》</a>第三条执行，订阅生效后可在此按日期实时测算可退金额。</div>'+
       '<div class="row" style="gap:8px;margin-top:12px"><a class="btn primary" style="flex:1" data-nav="#/subscribe">去订阅</a><a class="btn" style="flex:1" data-nav="#/me">返回我的</a></div></div>';
    h+='</div>'; return h;
  }
  var order=st.orders.find(function(o){ return o.id===sub.orderId; });
  var q=C.subRefundQuote(sub.mode,sub.priceFen,C.parseISO(sub.startAt),C.parseISO(sub.endAt),C.now());
  h+='<div class="card" style="padding:14px"><h3 style="margin:0 0 6px">'+esc(C.SUB_PLANS[sub.mode].name+' '+tierLabelOf(sub.tier))+'</h3>'+
     '<div class="row"><span class="k">已缴</span><span class="v">'+U.money(sub.priceFen)+'</span></div>'+
     '<div class="row"><span class="k">服务期</span><span class="v">'+C.fmtMD(C.parseISO(sub.startAt))+' – '+C.fmtMD(C.parseISO(sub.endAt))+'（'+new Date(C.parseISO(sub.startAt)).getFullYear()+'–'+new Date(C.parseISO(sub.endAt)).getFullYear()+'）</span></div></div>';
  h+='<div class="sec card" style="padding:14px"><h3 style="margin:0 0 8px">测算结果（今日申请）</h3>'+
     '<div class="status-line">'+esc(q.rule)+'</div>'+
     (q.detail.length?'<div class="status-line" style="margin-top:8px">'+q.detail.map(function(x){ return '· '+esc(x); }).join('<br>')+'</div>':'')+
     '<div class="price" style="font-size:22px;margin-top:12px">可退 '+U.money(q.refundFen)+'</div></div>';
  h+='<div class="sec card" style="padding:12px"><div class="status-line">测算口径：<a data-nav="#/legal/subscription" style="color:var(--color-action-primary);text-decoration:underline">《美好生活订阅服务协议》</a>第三条。因乙方原因（连续断供超 15 日、食材不符合食品安全标准、停止经营等）致协议无法履行的，按未履行服务期比例退还剩余费用，不受上述比例限制。</div></div>';
  if(order&&order.status==='pending_use'){
    h+='<div class="bottom-bar"><button class="btn danger" data-act="refundSubscription" data-id="'+esc(order.id)+'">确认退订（退 '+U.money(q.refundFen)+'）</button></div>';
  }
  h+='</div>';
  return h;
};
function tierLabelOf(t){ return SUB_TIER_LABEL[t]||t; }

/* ============================================================
   S1/S2 店员端（V2-P2：六台 核销/接单/场地/库存/订阅/日结） ========== */
V.staffLogin=function(){
  var st=S();
  var locked=st.staff&&st.staff.lockedUntil&&C.now()<st.staff.lockedUntil;
  var h=U.topbar('店员登录',{back:false})+'<div class="page">';
  h+='<div class="sec" style="margin-top:30px"><div class="field"><label for="spin">6 位店员密码</label>'+
     '<input id="spin" type="password" inputmode="numeric" maxlength="6" placeholder="请输入店员密码">'+
     '<span class="err" id="spinerr">'+(locked?'':(st.staff&&st.staff.failedAttempts?'密码错误，还可尝试 '+(5-st.staff.failedAttempts)+' 次':''))+'</span></div>'+
     '<button class="btn primary block" data-act="staffLogin">进入店员台</button></div></div>';
  return h;
};
var STAFF_TABS=[['verify','核销'],['orders','接单'],['spaces','场地'],['stock','库存'],['subs','订阅'],['daily','日结']];
V.staff=function(q){
  var tab=q.tab||'verify';
  var h='<div class="page"><header class="topbar"><span style="font-weight:600">店员模式 · 店员 01</span>'+
    '<button class="btn btn-sm" data-act="staffLogout" style="margin-left:auto">退出</button></header>';
  h+='<div class="segbar" role="tablist">'+STAFF_TABS.map(function(t){
    return '<a data-nav="#/staff?tab='+t[0]+'" class="seg'+(tab===t[0]?' on':'')+'"'+(tab===t[0]?' aria-current="true"':'')+'>'+t[1]+'</a>';
  }).join('')+'</div>';
  if(tab==='verify'){
    h+='<div class="sec"><div class="field"><label for="vcode">输入顾客出示的码</label>'+
       '<input id="vcode" type="text" placeholder="6 位订单码 / 8 位次卡码 / B 开头会员权益码">'+
       '<span class="err" id="vcodeerr"></span></div>'+
       '<div style="display:flex;gap:10px"><button class="btn primary" style="flex:1" data-act="verifyCode">查询</button></div></div>';
    h+='<div id="verifyResult"></div>';
    h+='<div class="sec"><div class="sec-title"><h2>今日概览</h2><a class="more" data-nav="#/staff/records">核销记录 ›</a></div>'+V.staffOverview()+'</div>';
  }else if(tab==='orders'){ h+=V.staffOrders(); }
  else if(tab==='spaces'){ h+=V.staffSpaces(); }
  else if(tab==='stock'){ h+=V.staffStock(); }
  else if(tab==='subs'){ h+=V.staffSubs(); }
  else if(tab==='daily'){ h+=V.staffDaily(); }
  h+='</div>'; return h;
};
/* 接单台：饮品/餐饮订单 待制作→制作中→可取餐→核销（I15 取餐码核销即失效） */
V.staffOrders=function(){
  var st=S();
  var list=st.orders.filter(function(o){ return (o.type==='drink'||o.type==='dining')&&o.status==='pending_use'; })
    .sort(function(a,b){ return C.parseISO(a.createdAt)-C.parseISO(b.createdAt); });
  var h='<div class="sec"><h2 style="font-size:15px;margin:0 0 10px">制作队列（'+list.length+'）</h2>';
  if(!list.length) h+='<div class="status-line">暂无待制作的订单</div>';
  list.forEach(function(o){
    var mk=o.snapshot.make||'queued';
    var mkLabel={queued:'待制作',making:'制作中',ready:'可取餐'}[mk];
    h+='<div class="card" style="padding:12px;margin-bottom:10px">'+
      '<div class="row"><span class="k"><span class="tag">'+({drink:'饮品',dining:'餐饮'}[o.type])+'</span> '+esc(o.snapshot.title)+'</span><span class="v">'+fmtCode6(o.code)+'</span></div>'+
      '<div class="row"><span class="k">'+esc(o.snapshot.when||'')+'</span><span class="v">'+U.money(o.amount)+'</span></div>'+
      (o.snapshot.servicePointLabel?'<div class="row"><span class="k">履约地点</span><span class="v">'+esc(o.snapshot.servicePointLabel)+'</span></div>':'')+
      (o.snapshot.cardUses>0?'<div class="row"><span class="k">次卡抵扣</span><span class="v">'+o.snapshot.cardUses+' 次</span></div>':'')+
      '<div class="row"><span class="k">联系人</span><span class="v">'+esc(o.contact.name)+' '+maskPhone(o.contact.phone)+'</span></div>'+
      '<div style="display:flex;gap:8px;margin-top:8px;align-items:center"><span class="tag'+(mk==='ready'?'':' muted')+'">'+mkLabel+'</span>'+
      (mk==='queued'?'<button class="btn btn-sm primary" data-act="staffMake" data-id="'+o.id+'" data-phase="making">开始制作</button>':'')+
      (mk==='making'?'<button class="btn btn-sm primary" data-act="staffMake" data-id="'+o.id+'" data-phase="ready">可取餐</button>':'')+
      (mk==='ready'?'<button class="btn btn-sm primary" data-act="staffServe" data-id="'+o.id+'">核销出杯</button>':'')+
      '</div></div>';
  });
  h+='</div>'; return h;
};
/* 场地台：未来 7 天占用表（可标记/释放线下占用，I11 同源） */
V.staffSpaces=function(){
  var st=S(), h='<div class="sec"><h2 style="font-size:15px;margin:0 0 10px">未来 7 天占用</h2>';
  h+='<div class="occ-table">';
  st.spaces.forEach(function(sp){
    h+='<div class="occ-row occ-head">'+esc(sp.name)+'（'+sp.slots.join(' / ')+'）</div>';
    for(var i=0;i<7;i++){
      var dayMs=C.addDays(C.beijingMidnight(C.now()),i), ds=C.bjDateStr(dayMs);
      h+='<div class="occ-row"><span class="k">'+(i===0?'今天':C.fmtMD(dayMs))+'</span><span class="v">';
      sp.slots.forEach(function(_,si){
        var u=C.spaceUsage(st,sp.id,ds,si), stt=C.spaceSlotState(st,sp,ds,si);
        var key=sp.id+'|'+ds+'|'+si;
        var occupied=u.used>=1;
        h+='<button type="button" class="occ-cell'+(occupied?' occ':'')+'" data-act="staffSpaceToggle" data-key="'+esc(key)+'" title="点击标记/释放线下占用">'+
          sp.slots[si].split('–')[0]+' '+(occupied?'已占':stt==='open'?'可约':'—')+'</button>';
      });
      h+='</span></div>';
    }
  });
  h+='</div><div class="status-line">占位规则：线上订单与线下标记共用同一套占用校验（I11），点击单元格可标记/释放线下占用。</div></div>';
  var spOrders=st.orders.filter(function(o){ return (o.type==='space'||(o.type==='dining'&&o.snapshot.isEvent))&&['pending_pay','pending_use','done'].indexOf(o.status)>=0; })
    .sort(function(a,b){ return C.parseISO(a.snapshot.date)-C.parseISO(b.snapshot.date); });
  h+='<div class="sec"><h2 style="font-size:15px;margin:0 0 10px">场地预约单（'+spOrders.length+'）</h2>';
  if(!spOrders.length) h+='<div class="status-line">暂无场地预约</div>';
  spOrders.forEach(function(o){
    h+='<div class="row"><span class="k">'+esc(o.snapshot.title)+'</span><span class="v">'+esc(o.snapshot.when)+' · '+esc(o.contact.name)+' '+maskPhone(o.contact.phone)+'</span></div>';
  });
  h+='</div>'; return h;
};
/* 库存台：鲜选一键售罄/恢复 + 餐次余量 + 菜箱库存 */
V.staffStock=function(){
  var st=S(), h='<div class="sec"><h2 style="font-size:15px;margin:0 0 10px">鲜选单品（一键售罄）</h2>';
  st.goods.filter(function(g){ return g.kind==='fresh'; }).forEach(function(g){
    var gs=C.goodsStock(st,'guest',g.id);
    h+='<div class="row"><span class="k">'+esc(g.name)+' <span class="status-line">本周剩 '+gs.stockRem+' 份</span></span><span class="v">'+
      (gs.stockRem<=0?'<button class="btn btn-sm" data-act="staffUnsellout" data-id="'+esc(g.id)+'">恢复上架</button>'
        :'<button class="btn btn-sm" data-act="staffSellout" data-id="'+esc(g.id)+'">一键售罄</button>')+'</span></div>';
  });
  h+='</div>';
  h+='<div class="sec"><h2 style="font-size:15px;margin:0 0 10px">餐次余量（每餐次限 '+C.MEAL_LIMIT+' 份）</h2>';
  [0,1].forEach(function(i){
    var ds=C.bjDateStr(C.addDays(C.beijingMidnight(C.now()),i));
    C.MEAL_SLOTS.forEach(function(m){
      var u=C.mealUsage(st,ds,m.id);
      h+='<div class="row"><span class="k">'+(i===0?'今天':C.fmtMD(C.addDays(C.beijingMidnight(C.now()),i)))+' '+esc(m.label)+'</span><span class="v">已售/占 '+u.used+' · 余 '+Math.max(0,C.MEAL_LIMIT-u.used)+'</span></div>';
    });
  });
  h+='</div>';
  h+='<div class="sec"><h2 style="font-size:15px;margin:0 0 10px">礼盒与酱品库存</h2>';
  st.goods.filter(function(g){ return g.kind!=='fresh'; }).slice(0,6).forEach(function(g){
    var gs=C.goodsStock(st,'guest',g.id);
    h+='<div class="row"><span class="k">'+esc(g.name)+'</span><span class="v">本周剩 '+gs.stockRem+'</span></div>';
  });
  h+='</div>'; return h;
};
/* 订阅台：今日配送清单（按地址 → 菜单 → 忌口备注 → 登记成员排序口径；送达/拒收一键标记） */
V.staffSubs=function(){
  var st=S(), h='';
  // v789：会员权益核销入口（输 B 开头会员权益码，复用统一核销引擎）
  h+='<div class="sec"><h2 style="font-size:15px;margin:0 0 10px">会员权益核销</h2>'+
     '<div class="field"><label for="vcode">会员出示的权益码</label>'+
     '<input id="vcode" type="text" placeholder="B 开头的 6 位会员权益码">'+
     '<span class="err" id="vcodeerr"></span></div>'+
     '<button class="btn primary block" data-act="verifyCode">查询权益并核销</button>'+
     '<div id="verifyResult"></div>'+
     '<div class="status-line" style="margin-top:8px">演示核销码 · 次数权益核销后记入会员使用记录，不可撤销</div></div>';
  h+='<div class="sec"><h2 style="font-size:15px;margin:0 0 10px">今日配送清单</h2>';
  var subs=(st.subscriptions||[]).filter(function(s){ return s.status==='active'&&C.parseISO(s.endAt)>C.now(); });
  if(!subs.length){
    h+='<div class="card" style="padding:14px"><div class="status-line">暂无生效中的订阅。</div></div>';
  }else{
    var today=C.fmtMD(C.now());
    subs.forEach(function(s){
      var u=st.users.find(function(x){ return x.id===s.userId; });
      var pname=(C.SUB_PLANS[s.mode]||{}).name||(s.plan==='year'?'年付 · 创始会员':'季付 · 尝鲜会员');
      var tname=SUB_TIER_LABEL[s.tier]||s.tier||'';
      var addr=null, uid=s.userId;
      var mine=(st.addresses||[]).filter(function(a){ return a.userId===uid; });
      addr=mine.find(function(a){ return a.isDefault; })||mine[0]||null;
      var delivered=(st.deliveries||[]).find(function(dv){ return dv.subId===s.id&&C.fmtMD(C.parseISO(dv.date))===today; });
      var rejects=(st.deliveries||[]).filter(function(dv){ return dv.subId===s.id&&dv.status==='rejected'; });
      var consec=0; for(var i=rejects.length-1;i>=0;i--){ if(rejects[i].status==='rejected') consec++; else break; }
      var order=(st.orders||[]).find(function(o){ return o.id===s.orderId; });
      var remark=order?order.remark:'';
      h+='<div class="card" style="padding:12px;margin-bottom:10px"><b>'+esc(u?u.nickname:s.userId)+'</b> · '+esc(pname)+(tname?' '+esc(tname):'')+
         '<div class="status-line">地址：'+(addr?esc(addr.name+' '+addr.phone+' '+addr.detail):'未登记地址（请客户补录）')+'</div>'+
         '<div class="status-line">登记成员 '+s.members+' 人'+(remark?' · 忌口/备注：'+esc(remark):'')+'</div>'+
         (consec>=2?'<div class="status-line" style="color:var(--color-danger, #C0392B)">⚠ 连续拒收 '+consec+' 次——已触发协议暂停流程，请通知店长处理</div>':'')+
         '<div style="display:flex;gap:8px;margin-top:8px">'+
         (delivered?'<span class="tag">'+(delivered.status==='delivered'?'今日已送达':'今日拒收（已记录）')+'</span>'
          :'<button class="btn primary btn-sm" data-act="staffDelivered" data-id="'+esc(s.id)+'">标记送达</button><button class="btn btn-sm" data-act="staffRejected" data-id="'+esc(s.id)+'">标记拒收</button>')+
         '</div></div>';
    });
  }
  h+='</div>'; return h;
};
/* 日结：今日支付/核销/扣次汇总 */
V.staffDaily=function(){
  var st=S(), t=C.now();
  var today=function(iso){ return C.fmtMD(C.parseISO(iso))===C.fmtMD(t); };
  var paid=st.orders.filter(function(o){ return o.paidAt&&today(o.paidAt); });
  var byType={};
  paid.forEach(function(o){ var k=({activity:'活动',box:'菜箱',card:'次卡',retail:'鲜选',space:'场地',dining:'餐饮',drink:'饮品',subscription:'订阅'}[o.type]); byType[k]=byType[k]||{n:0,sum:0}; byType[k].n++; byType[k].sum+=o.amount; });
  var verified=st.orders.filter(function(o){ return o.verifiedAt&&today(o.verifiedAt); });
  var uses=st.usages.filter(function(u){ return today(u.usedAt); });
  var total=paid.reduce(function(a,o){ return a+o.amount; },0);
  var h='<div class="sec"><h2 style="font-size:15px;margin:0 0 10px">今日收入</h2>';
  h+='<div class="row"><span class="k">支付笔数</span><span class="v">'+paid.length+'</span></div>';
  h+='<div class="row"><span class="k">支付金额</span><span class="v price">'+U.money(total)+'</span></div>';
  Object.keys(byType).forEach(function(k){ h+='<div class="row"><span class="k">'+esc(k)+'</span><span class="v">'+byType[k].n+' 笔 · '+U.money(byType[k].sum)+'</span></div>'; });
  h+='</div><div class="sec"><h2 style="font-size:15px;margin:0 0 10px">今日核销与扣次</h2>';
  h+='<div class="row"><span class="k">核销订单</span><span class="v">'+verified.length+' 单</span></div>';
  h+='<div class="row"><span class="k">次卡扣次</span><span class="v">'+uses.length+' 次</span></div></div>';
  return h;
};
V.staffOverview=function(){
  var st=S(), t=C.now();
  var todayOpen=st.sessions.filter(function(s){ var d=new Date(C.parseISO(s.startAt)+8*3600*1000); return C.fmtMD(C.parseISO(s.startAt))===C.fmtMD(t); });
  var verified=st.orders.filter(function(o){return o.verifiedAt&&C.fmtMD(C.parseISO(o.verifiedAt))===C.fmtMD(t);});
  var uses=st.usages.filter(function(u){return C.fmtMD(C.parseISO(u.usedAt))===C.fmtMD(t);});
  var h='<div class="card" style="padding:12px"><div class="status-line">今日场次 '+todayOpen.length+' · 已核销 '+verified.length+' 单 · 今日扣次 '+uses.length+' 次</div></div>';
  return h;
};
V.staffRecords=function(){
  var st=S();
  var recs=[];
  st.orders.forEach(function(o){ if(o.verifiedAt) recs.push({at:o.verifiedAt,type:'核销',title:o.snapshot.title,phone:o.contact.phone,by:o.verifiedBy}); });
  st.usages.forEach(function(u){ var c=st.cards.find(function(x){return x.id===u.cardId;}); recs.push({at:u.usedAt,type:'扣次',title:c?c.name:'次卡',phone:(curUser()?curUser().phone:''),by:u.staffId}); });
  recs.sort(function(a,b){return C.parseISO(b.at)-C.parseISO(a.at);});
  var h=V.staff({}).replace('<div id="verifyResult"></div>','').replace(/<div class="sec"><div class="field">[\s\S]*?<\/div><\/div>/,'');
  h+='<div class="page"><div class="sec-title"><h2>今日核销与扣次记录</h2></div>';
  if(!recs.length) h+='<div class="status-line">暂无记录</div>';
  else recs.forEach(function(r){ h+='<div class="row"><span class="k">'+C.fmtMMDDHHmm(C.parseISO(r.at))+' · '+r.type+'</span><span class="v">'+esc(r.title)+' · '+maskPhone(r.phone)+' · '+esc(r.by)+'</span></div>'; });
  h+='</div>'; return h;
};

global.Views=V;
})(window);
