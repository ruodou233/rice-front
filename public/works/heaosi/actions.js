/* ============================================================
   禾安四季 V1 · actions.js（业务动作与事件委托）
   ============================================================ */
(function(global){
'use strict';
var C=global.Core, U=global.UI;
var A={};
function S(){ return C.getState(); }
function me(){ return global.curUser(); }
function esc(s){ return U.esc(s); }
function pad(n){ return String(n).padStart(2,'0'); }
function maskPhone(p){ return p?p.slice(0,3)+'****'+p.slice(7):''; }

/* ---------- 导航 ---------- */
A.go=function(v,opts){
  opts=opts||{};
  var hash='#/'+v;
  // box 详情需带 id（路由白名单要求 #/box/<id>），补齐此前委托漏传的 data-id
  if(v==='box'&&opts.id) hash+='/'+opts.id;
  if(v==='play'&&opts.type) hash+='?type='+opts.type;
  // v64：修复历史 bug——原 ?section=boxes 参数名与 V.farm 读取的 q.sec 不符，导致跳不到菜箱。
  // 直接落到菜箱子页 #/farm/boxes，并设置锚点意图（boxes-sec 在该子页内）。
  if(v==='farm'&&opts.section==='boxes'){ hash='#/farm/boxes'; global.VSTATE.scrollAnchor='boxes-sec'; }
  global.VSTATE.qty=1;
  global.Router.go(hash);
};
A.back=function(){
  // 保留结算草稿：用户返回购物车改数量再进来，不必重新填联系人/备注。
  // 草稿只在下单成功（submitOrder）或主动放弃时才清空。
  if(history.length>1) history.back(); else global.Router.go('#/home');
};

/* ---------- stepper ---------- */
A.step=function(key,d){
  if(key==='actqty'){
    global.VSTATE.qty=Math.max(1,Math.min(global.VSTATE.qtyUpper||6,(global.VSTATE.qty||1)+d));
    global.render();
  }else if(key.indexOf('drinkstep:')===0){
    // 饮品杯数：复用点单草稿逻辑（drinkstep:<drId>），补齐此前漏接的数量键
    A.drinkStep(key.slice(10),d);
  }else if(key.indexOf('cartg:')===0){
    // V2-P1：零售商品购物车步进（按周库存封顶）
    var st=S(), gid=key.slice(6), uid=me()?me().id:'guest';
    var cart=(st.carts[uid]||[]).slice();
    var it=cart.find(function(x){return x.goodsId===gid;});
    if(!it) return;
    var gs=C.goodsStock(st,uid,gid);
    var max=Math.max(it.qty,it.qty+gs.max);
    var nq=it.qty+d;
    if(nq<1) cart=cart.filter(function(x){return x!==it;});
    else if(nq<=max) it.qty=nq;
    C.commit(function(draft){ draft.carts[uid]=cart; });
    global.render();
  }else if(key.indexOf('cart:')===0){
    var st=S(), parts=key.split(':'), bid=parts[1], batchId=parts[2];
    var uid=me()?me().id:'guest';
    var cart=(st.carts[uid]||[]).slice();
    var it=cart.find(function(x){return x.boxId===bid&&x.batchId===batchId;});
    if(!it) return;
    var limit=C.findBox(st,bid).limitPerBatch;
    var ordered=me()?C.userBoxQty(st,me().id,bid,batchId):0;
    var stock=C.batchSold(st,batchId,bid).remaining;
    var max=Math.max(it.qty,Math.min(limit-ordered,stock));
    var nq=it.qty+d;
    if(nq<1) cart=cart.filter(function(x){return x!==it;});
    else if(nq<=max) it.qty=nq;
    C.commit(function(draft){ draft.carts[uid]=cart; });
    global.render();
  }
};

/* ---------- 全屏无框看图（v60）：黑色全屏 + contain + 左右翻页；替代旧的外框弹窗 ---------- */
// group: [{src,alt}]，idx: 当前索引。省略 group 时单图。
A.viewImage=function(src,alt,group,idx){
  if(!src) return;
  var imgs=(Array.isArray(group)&&group.length)?group.filter(function(x){return x&&x.src;}):[{src:src,alt:alt||''}];
  var start=0;
  for(var i=0;i<imgs.length;i++){ if(imgs[i].src===src){ start=i; break; } }
  if(typeof idx==='number'&&idx>=0&&idx<imgs.length) start=idx;
  var mask=document.createElement('div'); mask.className='lb-mask';
  var slides=imgs.map(function(it){
    return '<div class="lb-slide"><img src="'+esc(it.src)+'" alt="'+esc(it.alt||'')+'" decoding="async"></div>';
  }).join('');
  mask.innerHTML='<div class="lb-stage"><div class="lb-track">'+slides+'</div>'+
    '<button type="button" class="lb-close" aria-label="关闭">×</button>'+
    (imgs.length>1?'<div class="lb-tip">左右滑动切换 · 点空白关闭</div><div class="lb-count" data-lb-count>1 / '+imgs.length+'</div>':'')+
    '</div>';
  // 点空白关闭（图片/按钮内不关）
  mask.addEventListener('click',function(e){
    if(e.target.classList&&(e.target.classList.contains('lb-close'))){ U.closeLayer(); return; }
    if(e.target.tagName!=='IMG' && !e.target.closest('.lb-close')) U.closeLayer();
  });
  U.pushLayer(mask);
  var track=mask.querySelector('.lb-track');
  // 定位到被点击的那张
  if(start>0 && track) track.scrollLeft=start*track.clientWidth;
  // 滚动同步页码 + 自动轮播指示点同步（头图轮播由 boot 全局处理）
  if(track && imgs.length>1){
    var cnt=mask.querySelector('[data-lb-count]');
    var sync=function(){ var n=Math.round(track.scrollLeft/(track.clientWidth||1)); if(cnt) cnt.textContent=(n+1)+' / '+imgs.length; };
    track.addEventListener('scroll',function(){ clearTimeout(mask._t); mask._t=setTimeout(sync,60); },{passive:true});
  }
};

/* ---------- 复制 ---------- */
A.copy=function(text,okMsg){
  function done(){ U.toast(okMsg||'地址已复制'); }
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fallback);
  else fallback();
  function fallback(){ var ta=document.createElement('textarea'); ta.value=text; document.body.appendChild(ta); ta.select(); try{document.execCommand('copy');}catch(e){} ta.remove(); done(); }
};

/* v76 P1：数量变化时合计金额高亮闪动 0.2s（纯展示反馈，不碰金额计算）。
   步进→render 全量替换后调用，给当前视图所有合计金额节点加一次性动画 class。 */
function flashAmount(){
  try{
    var nodes=document.querySelectorAll('.bottom-bar .amt,.dc-price,.row .price');
    Array.prototype.forEach.call(nodes,function(n){
      n.classList.remove('amt-flash');
      void n.offsetWidth;            // 强制回流，保证连续步进每次都重启动画
      n.classList.add('amt-flash');
      clearTimeout(n._amtTimer);
      n._amtTimer=setTimeout(function(){ n.classList.remove('amt-flash'); },220);
    });
  }catch(e){}
}

/* v76 P1：结果页闭环动作——保存凭证 / 加入日历 / 分享。只读凭证文本，不改订单。 */
A.saveReceipt=function(btn){
  var wrap=btn.closest('.result-followup'); if(!wrap) return;
  A.copy(wrap.getAttribute('data-receipt')||'', '凭证已保存，可粘贴留存');
};
A.shareReceipt=function(btn){
  var wrap=btn.closest('.result-followup'); if(!wrap) return;
  var text=wrap.getAttribute('data-receipt')||'';
  if(navigator.share){
    navigator.share({title:'禾安四季订单凭证',text:text}).catch(function(){ A.copy(text,'凭证已复制，可分享给同行的人'); });
  }else A.copy(text,'凭证已复制，可分享给同行的人');
};
A.addCalendar=function(btn){
  var wrap=btn.closest('.result-followup'); if(!wrap) return;
  var o=(S().orders||[]).find(function(x){return x.id===global.VSTATE.resultId;});
  var s=o&&o.snapshot?o.snapshot:{};
  var ms=s.pickupDate?C.parseISO(s.pickupDate):(s.date?C.parseISO(s.date):0);
  if(!ms){ U.toast('该订单无可加入日历的日期'); return; }
  var dt=new Date(ms);
  function p(n){ return n<10?'0'+n:''+n; }
  var ymd=dt.getFullYear()+p(dt.getMonth()+1)+p(dt.getDate());
  var start=ymd+'T090000', end=ymd+'T180000';
  function escIcs(x){ return String(x||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\n/g,'\\n'); }
  var ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//HeAnSiJi//Order//CN','BEGIN:VEVENT',
    'UID:'+(o.id)+'@heansiji.local','DTSTAMP:'+ymd+'T000000Z','DTSTART:'+start,'DTEND:'+end,
    'SUMMARY:'+escIcs('禾安四季 '+(s.title||'自提/到店')),
    'DESCRIPTION:'+escIcs(wrap.getAttribute('data-receipt')||''),'END:VEVENT','END:VCALENDAR'].join('\r\n');
  try{
    var blob=new Blob([ics],{type:'text/calendar;charset=utf-8'});
    var url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url; a.download='禾安四季-日历.ics'; document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); },400);
    U.toast('日历文件已生成');
  }catch(e){ U.toast('生成日历失败，请手动记录时间'); }
};

/* ---------- 售罄候补登记（S1） ---------- */
A.waitlistBox=function(bid){
  var st=S(), ab=C.activeBatch(st); if(!ab) return;
  var uid=me()?me().id:'guest';
  if(C.isWaitlisted(st,uid,bid,ab.id)){ U.toast('你已登记候补，开放时优先通知'); return; }
  var bx=C.findBox(st,bid);
  C.commit(function(d){ C.addWaitlist(d,uid,bid,ab.id); });
  U.toast(bx?('已登记「'+bx.name+'」候补'):'已登记候补');
  global.render();
};

/* ---------- 跳过本周（订阅关系：本期不配送、下期不受影响） ---------- */
// 诚实语义：当前为按周手动加购，不做「自动续费暂停」的假承诺。
// 跳过 = 记录本期跳过 + 清空本期购物车（真实生效：本期不再下单/不再提醒）；可随时恢复。
A.skipWeek=function(){
  var st=S(), ab=C.activeBatch(st); if(!ab) return;
  var uid=me()?me().id:'guest';
  if(C.isSkipped(st,uid,ab.id)){ U.toast('本周已是跳过状态'); return; }
  U.dialog({title:'本周先不配送？',body:'本期（'+C.fmtMDW(C.parseISO(ab.pickupDate))+'提货）将不安排你的菜箱，已选的菜会从购物车移除。下期照常开放，随时可恢复。',
    destructive:true,actions:[
      {label:'再想想'},
      {label:'确认跳过',kind:'danger',onClick:function(){
        C.commit(function(d){
          d.skips=d.skips||[];
          if(!C.isSkipped(d,uid,ab.id)) d.skips.push({uid:uid,batchId:ab.id,createdAt:C.toISO(C.now())});
          var cart=(d.carts[uid]||[]).filter(function(it){return it.batchId!==ab.id;});
          d.carts[uid]=cart;
        });
        U.toast('已跳过本周，下期照常开放'); global.render();
      }}
    ]});
};
A.unskipWeek=function(){
  var st=S(), ab=C.activeBatch(st); if(!ab) return;
  var uid=me()?me().id:'guest';
  C.commit(function(d){
    d.skips=(d.skips||[]).filter(function(s){return !(s.uid===uid&&s.batchId===ab.id);});
  });
  U.toast('已恢复本周配送'); global.render();
};

/* ---------- 加入购物车 ---------- */
A.addCart=function(bid){
  var st=S(), ab=C.activeBatch(st); if(!ab) return;
  var uid=me()?me().id:'guest';
  if(C.isSkipped(st,uid,ab.id)){ U.toast('本周已跳过，点「恢复」后可重新预订'); return; }
  var lim=C.boxLimit(st,me()?me().id:null,bid,ab.id);
  if(lim.max<=0) return;
  var uid=me()?me().id:'guest';
  var cart=(st.carts[uid]||[]).slice();
  var it=cart.find(function(x){return x.boxId===bid&&x.batchId===ab.id;});
  var n=1;
  if(it){ it.qty++; n=it.qty; } else cart.push({boxId:bid,batchId:ab.id,qty:1});
  C.commit(function(draft){ draft.carts[uid]=cart; });
  U.toast('已加入购物车（本款 '+n+' 箱）');
  global.render();
};
/* ---------- V2-P1：单品/礼盒/酱品加入购物车（周库存封顶） ---------- */
A.addGoods=function(gid){
  var st=S(), uid=me()?me().id:'guest';
  var g=C.findGoods(st,gid); if(!g) return;
  var gs=C.goodsStock(st,uid,gid);
  if(gs.max<=0){ U.toast('本周库存不足，下周一随新采收刷新'); return; }
  var cart=(st.carts[uid]||[]).slice();
  var it=cart.find(function(x){return x.goodsId===gid;});
  var n=1;
  if(it){ it.qty++; n=it.qty; } else cart.push({goodsId:gid,qty:1});
  C.commit(function(draft){ draft.carts[uid]=cart; });
  U.toast('已加入购物车（本款 '+n+' 件）');
  global.render();
};
A.cartDel=function(key){
  var isGoods=key.indexOf('g:')===0;
  var nm=isGoods?(C.findGoods(S(),key.slice(2))||{}).name:(C.findBox(S(),key.split(':')[0])||{}).name;
  U.dialog({title:'移除「'+(nm||'商品')+'」？',destructive:true,actions:[
    {label:'取消'},
    {label:'移除',kind:'danger',onClick:function(){
      var uid=me()?me().id:'guest';
      C.commit(function(d){ d.carts[uid]=(d.carts[uid]||[]).filter(function(x){
        if(isGoods) return x.goodsId!==key.slice(2);
        var parts=key.split(':'),bid=parts[0],batchId=parts[1];
        return !(x.boxId===bid&&x.batchId===batchId);
      }); });
      U.toast('已移除'); global.render();
    }}
  ]});
};
A.clearInvalid=function(){
  var st=S(),uid=me()?me().id:'guest';
  var cart=(st.carts[uid]||[]).filter(function(it){var b=C.findBatch(st,it.batchId);return b&&C.batchStatus(st,b)==='open'&&C.batchSold(st,it.batchId,it.boxId).remaining>0;});
  C.commit(function(d){d.carts[uid]=cart;}); global.render();
};
/* v790：清空购物车——二次确认，只清当前用户 carts[uid]，不碰订单/支付/库存/名额内核。 */
A.cartClear=function(){
  var uid=me()?me().id:'guest';
  var cart=S().carts[uid]||[];
  if(!cart.length){ U.toast('购物车已是空的'); return; }
  U.dialog({title:'清空购物车？',destructive:true,
    body:'将移除车内全部 '+cart.length+' 项商品，此操作不可撤销。',
    actions:[
      {label:'取消'},
      {label:'确认清空',kind:'danger',onClick:function(){
        C.commit(function(d){ d.carts[uid]=[]; }); U.toast('购物车已清空'); global.render();
      }}
    ]});
};
/* 合规（2026-11-24）：不同经营主体不得同单收款，命中则提示分别下单 */
function mixedSellerBlock(){
  U.dialog({title:'请分别下单',body:'购物车内含不同经营主体的商品（听湖农业 / 大理玩场），按合规要求需分别下单结算，不能合并为一笔订单。请返回购物车，移除其中一类后分别下单。',actions:[{label:'我知道了'}]});
}
/* ---------- V2-P1：结算分流（菜箱→原流程；纯零售→零售结算；混合→同一单） ---------- */
A.toCheckoutBox=function(){
  var st=S();
  var uid=me()?me().id:'guest';
  var tot=C.cartTotals(st,uid);
  if(!tot.hasBox&&!tot.hasGoods){ U.toast('购物车无有效商品'); return; }
  if(!me()){ global.VSTATE.pending=function(){ A.toCheckoutBox(); }; A.openLogin(); return; }
  var items=tot.validBox.map(function(it){
    var ordered=C.userBoxQty(st,me().id,it.boxId,it.batchId), stock=C.batchSold(st,it.batchId,it.boxId).remaining;
    var max=Math.max(0,Math.min(C.findBox(st,it.boxId).limitPerBatch-ordered,stock));
    return {boxId:it.boxId,batchId:it.batchId,qty:Math.min(it.qty,max)};
  }).filter(function(it){return it.qty>0;});
  var goodsItems=tot.validGoods.map(function(it){return {goodsId:it.goodsId,qty:it.qty};});
  if(items.length){
    var dBox={type:'box',batchId:tot.activeBatchId,items:items,goodsItems:goodsItems,idempotencyKey:global.genIdem(),fulfillment:'pickup'};
    if(C.checkoutMixedSeller(st,dBox)){ mixedSellerBlock(); return; }
    global.VSTATE.checkout=dBox;
    global.Router.go('#/checkout/box');
  }else if(goodsItems.length){
    var seller='tinghu';
    goodsItems.forEach(function(gi){ var g=C.findGoods(st,gi.goodsId); if(g) seller=g.sellerKey; });
    var dRetail={type:'retail',goodsItems:goodsItems,sellerKey:seller,idempotencyKey:global.genIdem(),fulfillment:'pickup'};
    if(C.checkoutMixedSeller(st,dRetail)){ mixedSellerBlock(); return; }
    global.VSTATE.checkout=dRetail;
    global.Router.go('#/checkout/retail');
  }else{ U.toast('商品已失效'); }
};
/* 菜箱立即购买：不经过购物车，直接带着 1 箱进菜箱结算页。
   复用 toCheckoutBox 的草稿结构与下单内核，只跳过「加入购物车」这一步。 */
A.buyBoxNow=function(bxid){
  var st=S(), bx=C.findBox(st,bxid);
  if(!bx){ U.toast('该菜箱已下架'); return; }
  var ab=C.activeBatch(st);
  if(!ab){ U.toast('本期已截单，下期开放后再订'); return; }
  if(!me()){ global.VSTATE.pending=function(){ A.buyBoxNow(bxid); }; A.openLogin(); return; }
  var ordered=C.userBoxQty(st,me().id,bxid,ab.id);
  var stock=C.batchSold(st,ab.id,bxid).remaining;
  var max=Math.max(0,Math.min(bx.limitPerBatch-ordered,stock));
  if(max<=0){ U.toast('已达限购或本周库存不足'); return; }
  var d={type:'box',batchId:ab.id,items:[{boxId:bxid,batchId:ab.id,qty:1}],goodsItems:[],
    idempotencyKey:global.genIdem(),fulfillment:'pickup'};
  if(C.checkoutMixedSeller(st,d)){ mixedSellerBlock(); return; }
  global.VSTATE.checkout=d;
  global.Router.go('#/checkout/box');
};
/* v60：立即购买——单商品直接进结算页（复用现有 retail 结算结构与支付内核，不新造交易逻辑） */
A.buyNow=function(gid){
  var st=S();
  var g=C.findGoods(st,gid); if(!g) return;
  var gs=C.goodsStock(st,me()?me().id:'guest',gid);
  if(gs.max<=0){ U.toast('本周库存不足，下周一随新采收刷新'); return; }
  if(!me()){ global.VSTATE.pending=function(){ A.buyNow(gid); }; A.openLogin(); return; }
  global.VSTATE.checkout={type:'retail',goodsItems:[{goodsId:gid,qty:1}],sellerKey:g.sellerKey||'tinghu',idempotencyKey:global.genIdem(),fulfillment:'pickup'};
  global.Router.go('#/checkout/retail');
};
/* ---------- V2-P1：履约方式与收货地址 ---------- */
/* 合规（2026-11-24）：玩场现制酱品（主体大理玩场·餐饮制售许可）仅自提、不配送。
   与 views.js 判断口径一致；下单内核在此兜底，含酱品一律强制 pickup。 */
function checkoutHasSauce(st,d){
  var items=(d&&d.goodsItems)||[];
  return items.some(function(it){ var g=C.findGoods(st,it.goodsId); return g&&g.kind==='sauce'; });
}
A.setFulfill=function(v){
  var d=global.VSTATE.checkout; if(!d) return;
  if(v==='delivery'&&checkoutHasSauce(S(),d)){ U.toast('酱品为玩场现制食品，仅支持到店自提'); return; }
  if(v==='delivery'){
    var st=S(), me0=me();
    var addr=d.addressId?C.findAddress(st,me0.id,d.addressId):C.defaultAddress(st,me0.id);
    // 已定位但超出配送半径的地址，不允许切到配送态，避免用户被困在无法提交的页面
    if(addr&&typeof addr.lat==='number'&&addr.lat!==null){
      var q=C.deliveryQuote(0,addr);
      if(q.pickupOnly){ U.toast('该地址超出配送范围，请到店自提或更换地址'); return; }
    }
  }
  d.fulfillment=v==='delivery'?'delivery':'pickup';
  global.render();
};
A.pickAddrSheet=function(){
  var st=S(), u=me(); if(!u) return;
  var mine=st.addresses.filter(function(a){ return a.userId===u.id; });
  var body=mine.length?mine.map(function(a){
    var loc=typeof a.lat==='number'&&a.lat!==null;
    var q=loc?C.deliveryQuote(C.DELIVERY_RULE.thresholdFen,a):null;
    return '<button type="button" class="list-card" style="width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line)" data-act="pickAddr" data-id="'+esc(a.id)+'">'+
      '<div class="info"><h3>'+esc(a.name)+' '+esc(maskPhone(a.phone))+(a.isDefault?' <span class="tag">默认</span>':'')+'</h3>'+
      '<div class="meta">'+esc(a.detail)+'</div>'+
      (loc&&q?'<div class="meta">'+esc(q.reason)+'</div>':'<div class="meta">未定位</div>')+'</div></button>';
  }).join(''):'<div class="status-line">还没有收货地址</div>';
  body+='<a class="btn block" style="margin-top:10px" data-nav="#/address/edit">新增收货地址</a>';
  U.sheet({title:'选择收货地址',body:body,bodyRender:true,closeable:true});
};
A.pickAddr=function(id){
  var d=global.VSTATE.checkout; if(!d) return;
  d.addressId=id;
  U.closeAllLayers();
  U.toast('已选择收货地址');
  global.render();
};

/* ---------- 报名活动 ---------- */
A.joinActivity=function(sid){
  var func=function(){
    var st=S(), s=C.findSession(st,sid); if(!s) return;
    var stat=C.sessionSold(st,sid), status=C.sessionStatus(st,sid);
    var booked=me()?C.userBookedAt(st,me().id,sid):0, q=global.VSTATE.qty||1;
    var upper=Math.min(stat.remaining,6-booked), err=null;
    if(status==='closed') err='报名已截止';
    else if(status==='full') err='该场次已满';
    else if(status==='ended'||status==='ongoing') err='活动已结束';
    else if(booked>=6) err='你在本场已报 6 人，已达上限';
    else if(q>upper) err='剩余名额不足，当前仅剩 '+stat.remaining+' 席';
    if(err){ U.dialog({title:'无法报名',body:err,actions:[{label:'我知道了'}]}); global.render(); return; }
    global.VSTATE.checkout={type:'activity',sid:sid,qty:q,idempotencyKey:global.genIdem()};
    global.VSTATE.qtyUpper=upper;
    global.Router.go('#/checkout/activity');
  };
  if(!me()){ global.VSTATE.pending=func; A.openLogin(); return; }
  func();
};

/* ---------- 表单 ---------- */
function readFields(){ var o={}; document.querySelectorAll('[data-field]').forEach(function(el){o[el.dataset.field]=el.value.trim();}); return o; }
function setErr(k,m){ var e=document.querySelector('[data-err="'+k+'"]'); if(e) e.textContent=m||''; }
function validate(f,needContact){
  var ok=true;
  // 次卡无需联系人信息（用登录手机号兜底，见 createOrder），跳过整段校验
  if(needContact){
    if(!/^[\u4e00-\u9fa5A-Za-z ·]{2,20}$/.test(f.contactName||'')){setErr('contactName','请输入 2–20 个字的姓名');ok=false;}else setErr('contactName','');
    if(!/^1[3-9]\d{9}$/.test(f.contactPhone||'')){setErr('contactPhone','请输入正确的 11 位手机号');ok=false;}else setErr('contactPhone','');
  }
  return ok;
}

/* ---------- 提交订单 ---------- */
A.submitOrder=function(btn){
  if(btn.dataset.processing) return;
  var f=readFields(), d=global.VSTATE.checkout; if(!d) return;
  var ta=document.querySelector('[data-field="remark"]');
  if(ta){ var c=document.querySelector('[data-counter="remark"]'); if(c) c.textContent=ta.value.length+'/50'; }
  if(!validate(f,['card','drink'].indexOf(d.type)<0)){
    var bad=document.querySelector('.field .err:not(:empty)');
    if(bad){ var inp=bad.closest('.field').querySelector('input,textarea'); if(inp) inp.focus(); }
    return;
  }
  btn.dataset.processing='1'; btn.textContent='处理中…';
  var r=A.createOrder(d,f);
  delete btn.dataset.processing; btn.textContent='提交订单并支付';
  if(!r.ok){ U.dialog({title:'无法提交',body:r.msg,actions:[{label:'我知道了',onClick:function(){global.render();}}]}); return; }
  global.VSTATE.checkout=null;
  global.VSTATE.payId=r.order.id;
  global.Router.go('#/order/'+r.order.id+'/pay');
};

A.createOrder=function(d,f){
  var st=S();
  if(d.idempotencyKey){ var ex=st.orders.find(function(o){return o.idempotencyKey===d.idempotencyKey;}); if(ex) return {ok:true,order:ex}; }
  if(!me()) return {ok:false,msg:'请先登录'};
  // V2-P6：D 玩家创始会员（¥120,000）为定制会员，禁止生成在线支付订单，统一转顾问详情咨询
  if(d.type==='subscription'&&d.mode==='year'&&d.tier==='D') return {ok:false,msg:'D 玩家创始会员由顾问一对一对接办理，不通过线上支付，请查看详情咨询。'};
  if(d.type==='card'&&C.activeCardOf(st,me().id)) return {ok:false,msg:'你已持有生效中的次卡'};
  var items=[],amount=0,snapshot={},sellerKey;
  /* 合规兜底（2026-11-24）：含零售/菜箱的订单，若跨经营主体则拒绝创建，防止绕过结算入口 */
  if((d.type==='box'||d.type==='retail')&&C.checkoutMixedSeller(st,d)) return {ok:false,msg:'不同经营主体的商品请分别下单，不能合并为一笔订单'};
  if(d.type==='activity'){
    var s=C.findSession(st,d.sid); if(!s) return {ok:false,msg:'场次不存在'};
    var a=C.findActivity(st,s.activityId), stat=C.sessionSold(st,s.id), status=C.sessionStatus(st,s.id), booked=C.userBookedAt(st,me().id,s.id);
    var pp=st.orders.find(function(o){return o.userId===me().id&&o.type==='activity'&&o.sessionId===s.id&&o.status==='pending_pay';});
    if(pp) return {ok:true,order:pp};
    if(!a||!C.isItemVisible(st,'activities',a.id)) return {ok:false,msg:'该活动已下架，暂不可报名'};
    if(status!=='open') return {ok:false,msg:{full:'该场次已满',closed:'报名已截止',ended:'活动已结束'}[status]||'当前不可报名'};
    if(booked>=6) return {ok:false,msg:'你在本场已报 6 人，已达上限'};
    if(d.qty>Math.min(stat.remaining,6-booked)) return {ok:false,msg:'剩余名额不足，当前仅剩 '+stat.remaining+' 席'};
    sellerKey=a.sellerKey;
    items=[{name:a.title,unitPrice:a.pricePerPerson,qty:d.qty,subtotal:a.pricePerPerson*d.qty}];
    amount=a.pricePerPerson*d.qty;
    snapshot={title:a.title,when:C.fmtFullHM(C.parseISO(s.startAt))+'–'+C.fmtHM(C.parseISO(s.endAt)),place:a.location.name+' '+a.location.address,qty:d.qty};
  }else if(d.type==='box'){
    var ab=C.findBatch(st,d.batchId); if(!ab||C.batchStatus(st,ab)!=='open') return {ok:false,msg:'本期已截单'};
    var pp2=st.orders.find(function(o){return o.userId===me().id&&o.type==='box'&&o.batchId===ab.id&&o.status==='pending_pay';});
    if(pp2) return {ok:true,order:pp2};
    if(!C.isItemVisible(st,'batches',ab.id)) return {ok:false,msg:'本期菜箱已下架，暂不可预订'};
    sellerKey='tinghu';
    d.items.forEach(function(it){var bx=C.findBox(st,it.boxId); if(!bx||!C.isItemVisible(st,'boxes',bx.id)) return; items.push({name:bx.name,boxId:it.boxId,unitPrice:bx.pricePerBox,qty:it.qty,subtotal:bx.pricePerBox*it.qty});amount+=bx.pricePerBox*it.qty;});
    if(!items.length) return {ok:false,msg:'所选箱规格已下架，请重新选择'};
    /* V2-P1：混合订单（箱+单品，Q32 合计口径） */
    var stockErr=A.validateGoodsLines(st,d.goodsItems||[],amount);
    if(stockErr) return stockErr;
    (d.goodsItems||[]).forEach(function(it){
      var g=C.findGoods(st,it.goodsId);
      items.push({name:g.name,goodsId:g.id,kind:'goods',unitPrice:g.priceFen,qty:it.qty,subtotal:g.priceFen*it.qty});
      amount+=g.priceFen*it.qty;
    });
    var fr=A.applyFulfillment(st,d,me().id,items,function(x){amount+=x;});
    if(fr.err) return fr.err;
    snapshot={title:d.items.length>1?C.findBox(st,d.items[0].boxId).name+' 等 '+d.items.length+' 款':C.findBox(st,d.items[0].boxId).name,
      items:items.map(function(i){return{name:i.name,boxId:i.boxId,goodsId:i.goodsId,kind:i.kind,qty:i.qty,unitPrice:i.unitPrice};}),
      pickupDate:ab.pickupDate,pickupText:C.fmtMDW(C.parseISO(ab.pickupDate))+' 09:00–18:00',
      fulfillment:fr.fulfillment,address:fr.address||null};
  }else if(d.type==='retail'){
    /* V2-P1：纯零售订单（单品/礼盒/酱品） */
    var pp4=st.orders.find(function(o){return o.userId===me().id&&o.type==='retail'&&o.status==='pending_pay';});
    if(pp4) return {ok:true,order:pp4};
    var stockErr2=A.validateGoodsLines(st,d.goodsItems||[],0);
    if(stockErr2) return stockErr2;
    sellerKey=d.sellerKey||'tinghu';
    var first=null;
    (d.goodsItems||[]).forEach(function(it){
      var g=C.findGoods(st,it.goodsId);
      if(!first) first=g;
      items.push({name:g.name,goodsId:g.id,kind:'goods',unitPrice:g.priceFen,qty:it.qty,subtotal:g.priceFen*it.qty});
      amount+=g.priceFen*it.qty;
    });
    var fr2=A.applyFulfillment(st,d,me().id,items,function(x){amount+=x;});
    if(fr2.err) return fr2.err;
    var pickDay=C.addDays(C.beijingMidnight(C.now()),1);
    var pickEndISO=C.toISO(C.atClock(C.addDays(pickDay,2),18,0));
    snapshot={title:items.length>1?first.name+' 等 '+items.length+' 件':first.name,
      items:items.map(function(i){return{name:i.name,goodsId:i.goodsId,kind:i.kind,qty:i.qty,unitPrice:i.unitPrice};}),
      pickupDate:C.toISO(pickDay),pickupText:C.fmtMDW(pickDay)+' 起 09:00–18:00',pickupEndISO:pickEndISO,
      fulfillment:fr2.fulfillment,address:fr2.address||null};
  }else if(d.type==='space'){
    /* V2-P2：场地预约（I11：sold+held ≤ 1；会员折扣联动） */
    var sp=C.findSpace(st,d.spId); if(!sp) return {ok:false,msg:'场地不存在'};
    var spSlot=C.spaceSlotState(st,sp,d.date,d.slotIdx);
    if(spSlot!=='open') return {ok:false,msg:{occupied:'该时段已被预订，请选择其他时段',closed:'该时段未开放预约（需提前 '+Math.round(sp.aheadMin/60)+' 小时）',past:'该时段已过期'}[spSlot]||'该时段当前不可预约'};
    if((d.qty||1)>sp.cap) return {ok:false,msg:'超出场地容量（最多 '+sp.cap+' 人）'};
    var dupSp=st.orders.find(function(o){return o.userId===me().id&&o.type==='space'&&o.status==='pending_pay'&&o.snapshot.spId===d.spId&&o.snapshot.date===d.date&&Number(o.snapshot.slotIdx)===Number(d.slotIdx);});
    if(dupSp) return {ok:true,order:dupSp};
    var spStart=C.parseISO(d.date+'T00:00:00+08:00'), hmA=String(sp.slots[d.slotIdx]).split('–')[0].split(':'), hmB=String(sp.slots[d.slotIdx]).split('–')[1].split(':');
    var startT=spStart+Number(hmA[0])*3600000+Number(hmA[1])*60000, endT=spStart+Number(hmB[0])*3600000+Number(hmB[1])*60000;
    if(d.slotIdx===0&&sp.slots.length===1){ startT=spStart+9*3600000; endT=spStart+18*3600000; } // 全天场地按营业时间 09:00–18:00
    var pr=C.spacePriceFor(st,me().id,sp);
    sellerKey='meishi'; amount=pr.priceFen;
    items=[{name:sp.name+' · '+sp.slots[d.slotIdx],unitPrice:pr.priceFen,qty:1,subtotal:pr.priceFen}];
    snapshot={title:sp.name+' · '+sp.slots[d.slotIdx],spId:sp.id,date:d.date,slotIdx:d.slotIdx,slotLabel:sp.slots[d.slotIdx],
      startISO:C.toISO(startT),endISO:C.toISO(endT),when:C.fmtMDW(C.parseISO(d.date))+' '+sp.slots[d.slotIdx],
      qty:d.qty||1,place:C.venueName('play-meishi')+' · '+sp.pos,priceFen:pr.priceFen,origPriceFen:sp.priceFen,
      memberSaved:pr.savedFen,memberLabel:pr.savedFen>0?pr.label:'',
      overtimeNote:sp.overtimeNote||'',audit:!!sp.audit,cleanFeeFen:sp.cleanFeeFen||0};
  }else if(d.type==='dining'){
    /* V2-P2：餐饮预订（I15：起订人数/餐次限量/3 小时截单；活动型整场预留占用湖畔草坪槽位） */
    var dn=C.findDining(st,d.dId); if(!dn) return {ok:false,msg:'餐饮不存在'};
    if((d.qty||1)<dn.min) return {ok:false,msg:'「'+dn.name+'」'+dn.min+' 人起订'};
    var dayT=C.parseISO(d.date+'T00:00:00+08:00'), startT2, endT2, mealLabel=null;
    if(dn.meal){
      var ms=C.MEAL_SLOTS.find(function(m){return m.id===d.meal;});
      if(!ms) return {ok:false,msg:'请选择餐次'};
      var mst=C.mealState(st,d.date,d.meal);
      if(mst!=='open') return {ok:false,msg:{full:'该餐次已订满（每餐次限 '+C.MEAL_LIMIT+' 份）',cutoff:'该餐次已截单（提前 3 小时）',past:'该餐次已过期'}[mst]};
      var u=C.mealUsage(st,d.date,d.meal);
      if(u.used+(d.qty||1)>C.MEAL_LIMIT) return {ok:false,msg:'该餐次仅剩 '+(C.MEAL_LIMIT-u.used)+' 份，请减少人数或换餐次'};
      var pA=ms.from.split(':'), pB=ms.to.split(':');
      startT2=dayT+Number(pA[0])*3600000+Number(pA[1])*60000; endT2=dayT+Number(pB[0])*3600000+Number(pB[1])*60000;
      mealLabel=ms.label;
    }else{
      var est=C.eventState(st,d.date);
      if(est!=='open') return {ok:false,msg:{occupied:'该日期已被整场预留',cutoff:'该日期已截单（提前 3 小时）',past:'该日期已过期'}[est]};
      startT2=dayT+11*3600000; endT2=dayT+21*3600000; // 活动型：按预约日期整场预留
    }
    var dupDn=st.orders.find(function(o){return o.userId===me().id&&o.type==='dining'&&o.status==='pending_pay'&&o.snapshot.dId===d.dId&&o.snapshot.date===d.date&&(dn.meal?o.snapshot.meal===d.meal:true);});
    if(dupDn) return {ok:true,order:dupDn};
    sellerKey='meishi'; amount=dn.priceFen*(d.qty||1);
    items=[{name:dn.name,unitPrice:dn.priceFen,qty:d.qty||1,subtotal:dn.priceFen*(d.qty||1)}];
    snapshot={title:dn.name+(mealLabel?' · '+mealLabel:''),dId:dn.id,date:d.date,meal:d.meal||null,mealLabel:mealLabel,
      startISO:C.toISO(startT2),endISO:C.toISO(endT2),when:C.fmtMDW(C.parseISO(d.date))+(mealLabel?' '+mealLabel+' '+C.MEAL_SLOTS.find(function(m){return m.id===d.meal;}).from+'–'+C.MEAL_SLOTS.find(function(m){return m.id===d.meal;}).to:' 全场预留'),
      qty:d.qty||1,min:dn.min,unitPrice:dn.priceFen,place:C.venueName('play-meishi'),
      venueNote:dn.venueNote||'',isEvent:!dn.meal,
      spId:dn.meal?null:'SP-LAKE',slotIdx:dn.meal?undefined:0};
  }else if(d.type==='drink'){
    /* 禾露饮集线上点单（v47：温度冷/热/常温三选、单一价；次卡抵扣/会员畅饮/核销扣次内核不变） */
    if(!d.lines||!d.lines.length) return {ok:false,msg:'请先选择饮品'};
    var uidD=me().id, cups=0, cardRem=0, card=null, benefit=C.memberBenefit(st,uidD), freeCups=0;
    d.lines.forEach(function(l){ cups+=l.qty; });
    if(benefit&&benefit.drinkFree) freeCups=cups;
    else if(d.useCard){
      card=C.activeCardOf(st,uidD);
      if(!card) return {ok:false,msg:'未找到生效中的次卡，请先购买或取消抵扣'};
      cardRem=C.cardRemaining(st,card.id);
      if(cardRem<=0) return {ok:false,msg:'次卡次数已用完'};
    }
    var cardUses=Math.max(0,Math.min(cups-freeCups,cardRem));
    for(var _di=0;_di<d.lines.length;_di++){ if(!C.findDrink(st,d.lines[_di].drId)) return {ok:false,msg:'部分饮品已下架，请重新选购'}; }
    sellerKey='meishi'; amount=0;
    var remainToDiscount=freeCups+cardUses, discountFen=0;
    d.lines.forEach(function(l){
      var dr=C.findDrink(st,l.drId);
      if(!dr) return {ok:false,msg:'部分饮品已下架，请重新选购'};
      var raw=dr.priceFen; // v47：饮品单一价，取消大杯加价与糖度分档
      items.push({name:dr.name,drId:dr.id,kind:'drink',spec:(l.temp||'冷'),
        unitPrice:raw,qty:l.qty,subtotal:raw*l.qty,origPriceFen:raw});
      amount+=raw*l.qty;
      var disc=Math.min(l.qty,remainToDiscount);
      discountFen+=raw*disc; remainToDiscount-=disc;
    });
    if(discountFen>0){
      var discLabel=freeCups>0?(benefit.label+' · 畅饮抵扣'):'次卡抵扣 · '+Math.min(cups,freeCups+cardUses)+' 杯';
      items.push({name:discLabel,kind:'discount',unitPrice:-discountFen,qty:1,subtotal:-discountFen});
      amount-=discountFen;
    }
    var svc=C.SERVICE_POINTS.find(function(p){return p.id===(d.servicePoint||'bar');})||C.SERVICE_POINTS[0];
    var dayE=C.atClock(C.beijingMidnight(C.now()),20,0); // 当日 20:00 打烊（SERVICE.hours）
    var endDr=dayE>C.now()?dayE:C.atClock(C.addDays(C.beijingMidnight(C.now()),1),20,0);
    snapshot={title:'禾露饮集 · '+cups+' 杯',items:items.map(function(i){return {name:i.name,qty:i.qty,unitPrice:i.unitPrice,spec:i.spec};}),
      servicePoint:svc.id,servicePointLabel:svc.label,when:C.fmtMDW(C.now())+' 下单 · '+svc.label,
      cardId:card?card.id:null,cardUses:cardUses,memberFree:freeCups>0?benefit.label:'',
      readyHint:'约 10 分钟后可取',make:'queued',endISO:C.toISO(endDr),qty:cups};
  }else if(d.type==='card'){
    var pp3=st.orders.find(function(o){return o.userId===me().id&&o.type==='card'&&o.status==='pending_pay';});
    if(pp3) return {ok:true,order:pp3};
    sellerKey='meishi'; items=[{name:C.CARD_NAME,unitPrice:C.CARD_PRICE_FEN,qty:1,subtotal:C.CARD_PRICE_FEN}]; amount=C.CARD_PRICE_FEN;
    snapshot={title:C.CARD_NAME,when:'购买时间 '+C.fmtOrderTime(C.now()),qty:1};
  }else if(d.type==='subscription'){
    var plan=C.SUB_PLANS[d.mode], tierObj=C.findSubPlan(d.mode,d.tier);
    if(!plan||!tierObj) return {ok:false,msg:'档位不存在'};
    if(d.mode==='year'&&st.config&&st.config.foundingJoined>=st.config.foundingCap) return {ok:false,msg:'首批创始会员 100 户已满'};
    var ppS=st.orders.find(function(o){return o.userId===me().id&&o.type==='subscription'&&o.status==='pending_pay';});
    if(ppS) return {ok:true,order:ppS};
    var sub2=st.subscriptions.find(function(s){return s.userId===me().id&&s.status==='active'&&C.parseISO(s.endAt)>C.now();});
    if(sub2) return {ok:false,msg:'你已持有生效中的订阅，可在「我的订阅」中升级或退订后再购买'};
    sellerKey='tinghu';
    amount=C.subTotalFen(d.mode,d.tier,d.members);
    var membersTxt=d.members+' 人家庭';
    items=[{name:'美好生活订阅 · '+plan.name+' '+tierObj.name+'（'+membersTxt+'）',unitPrice:amount,qty:1,subtotal:amount}];
    var firstDelivery=nextDeliveryDay(C.now());
    var endMs=firstDelivery+plan.days*86400000;
    snapshot={title:plan.name+' · '+tierObj.name,when:'首次配送 '+C.fmtMD(firstDelivery)+' 起 · 服务期 '+plan.days+' 天',qty:d.members,
      members:d.members,mode:d.mode,tier:d.tier,firstDeliveryMs:firstDelivery,endMs:endMs,
      priceNote:'三口之家为基准，超出人数按协议加价'};
  }
  var exp=C.now()+15*60000;
  if(d.type==='activity') exp=Math.min(exp,C.parseISO(C.findSession(st,d.sid).startAt)-2*3600000);
  else if(d.type==='box') exp=Math.min(exp,C.parseISO(C.findBatch(st,d.batchId).cutoffAt));
  else if((d.type==='space'||d.type==='dining')&&snapshot.startISO) exp=Math.min(exp,C.parseISO(snapshot.startISO));
  /* I7 修复（V1 遗留）：活动/场地/餐饮/次卡/订阅订单的 snapshot 此前未写入 items，
     金额守恒检查（Σ unitPrice×qty = amount）在支付后恒为 F。统一补齐行明细。 */
  if(!snapshot.items && items.length) snapshot.items=items.map(function(i){ return { name:i.name, qty:i.qty, unitPrice:i.unitPrice, spec:i.spec||'' }; });
  var order={ id:'O'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), orderNo:C.nextOrderNo(S()),
    type:d.type,userId:me().id,sellerKey:sellerKey,snapshot:snapshot,amount:amount,status:'pending_pay',code:null,
    contact:{name:(f.contactName||(d.type==='drink'?'顾客':me().phone)),phone:f.contactPhone||me().phone},remark:f.remark||'',
    idempotencyKey:d.idempotencyKey,expiresAt:C.toISO(exp),createdAt:C.toISO(C.now()),paidAt:null,cancelledAt:null,cancelReason:null,
    refundedAt:null,refundAmount:null,verifiedAt:null,verifiedBy:null,expiredAt:null,originTab:global.VSTATE.originTab||'home',
    sessionId:d.type==='activity'?d.sid:null,batchId:d.type==='box'?d.batchId:null };
  var ok=C.commit(function(draft){
    if(d.type==='box'||d.type==='retail'){
      var uid=me().id;
      var usedBox={}, usedGoods={};
      if(d.type==='box') (d.items||[]).forEach(function(x){ usedBox[x.boxId+'|'+x.batchId]=(usedBox[x.boxId+'|'+x.batchId]||0)+x.qty; });
      (d.goodsItems||[]).forEach(function(x){ usedGoods[x.goodsId]=(usedGoods[x.goodsId]||0)+x.qty; });
      draft.carts[uid]=(draft.carts[uid]||[]).reduce(function(acc,it){
        if(it.boxId&&usedBox[it.boxId+'|'+it.batchId]){ var k=it.boxId+'|'+it.batchId,take=Math.min(it.qty,usedBox[k]); usedBox[k]-=take; it.qty-=take; }
        else if(it.goodsId&&usedGoods[it.goodsId]){ var take2=Math.min(it.qty,usedGoods[it.goodsId]); usedGoods[it.goodsId]-=take2; it.qty-=take2; }
        if(it.qty>0) acc.push(it);
        return acc;
      },[]);
    }
    draft.orders.push(order);
    if(f.contactName) draft.users.forEach(function(u){if(u.id===me().id)u.lastContactName=f.contactName;});
  });
  return ok.ok?{ok:true,order:order}:{ok:false,msg:'写入失败'};
};
/* ---------- V2-P1：零售行校验与履约/运费（I20：运费在结算页算清后才可支付） ---------- */
A.validateGoodsLines=function(st,goodsLines,baseSubtotal){
  for(var i=0;i<goodsLines.length;i++){
    var it=goodsLines[i], g=C.findGoods(st,it.goodsId);
    if(!g) return {ok:false,msg:'部分商品已下架，请重新选购'};
    var gs=C.goodsStock(st,me().id,g.id);
    if(gs.stockRem<it.qty) return {ok:false,msg:'「'+g.name+'」本周库存不足（剩 '+gs.stockRem+' 份），请调整数量'};
  }
  return null;
};
// 计算履约方式与配送费；fee>0 时作为「配送费」行并入 items（保持 I7 金额守恒）
A.applyFulfillment=function(st,d,uid,items,addAmount){
  var thr=C.DELIVERY_RULE.thresholdFen;
  var subtotal=items.reduce(function(a,i){ return a+(i.subtotal||0); },0); // 商品行合计（费用行此时尚未并入）
  if((d.fulfillment||'pickup')!=='delivery') return {fulfillment:'pickup'};
  // 合规：含玩场现制酱品的订单一律自提、不配送（下单内核兜底，防绕过视图层）
  if(checkoutHasSauce(st,d)) return {fulfillment:'pickup'};
  if(subtotal<thr) return {fulfillment:'pickup'};
  var addr=d.addressId?C.findAddress(st,uid,d.addressId):C.defaultAddress(st,uid);
  if(!addr) return {err:{ok:false,msg:'请先添加收货地址后再选择配送到家；或在订单页点「改用自提，到店取」'}};
  if(typeof addr.lat!=='number'||addr.lat===null) return {err:{ok:false,msg:'收货地址未定位，无法计算配送费；请在订单页点「去定位」完成定位，或点「改用自提，到店取」'}};
  var q=C.deliveryQuote(subtotal,addr);
  // 内核兜底：超出配送半径的地址不能生成配送单，否则会创建一单送不到的订单
  if(q.pickupOnly) return {err:{ok:false,msg:q.reason+'；请在订单页点「改用自提，到店取」或更换地址'}};
  if(q.feeFen>0){ items.push({name:'配送费',kind:'fee',unitPrice:q.feeFen,qty:1,subtotal:q.feeFen}); addAmount(q.feeFen); }
  return { fulfillment:'delivery', address:{ id:addr.id,name:addr.name,phone:addr.phone,detail:addr.detail,lat:addr.lat,lng:addr.lng },
    distanceKm:q.distanceKm, feeFen:q.feeFen };
};

/* ---------- V2-P2：时段服务（场地预约 / 餐饮预订 / 饮品点单） ---------- */
// 场地详情页草稿：日期/时段/须知勾选（重渲染不丢选择）
A.pickDate=function(date){ global.VSTATE.spaceDraft=global.VSTATE.spaceDraft||{}; global.VSTATE.spaceDraft.date=date; global.VSTATE.spaceDraft.slotIdx=undefined; global.render(); };
A.toggleSpaceCal=function(){ global.VSTATE.spaceCalAll=!global.VSTATE.spaceCalAll; global.render(); };
A.pickSlot=function(idx){ var d=global.VSTATE.spaceDraft||{}; if(!d.date){ U.toast('请先选择日期'); return; } d.slotIdx=Number(idx); global.render(); };
A.agreeNotice=function(on){ var d=global.VSTATE.spaceDraft=global.VSTATE.spaceDraft||{}; d.agree=!!on; global.render(); };
A.bookSpace=function(spId){
  var func=function(){
    var st=S(), sp=C.findSpace(st,spId); if(!sp) return;
    var d=global.VSTATE.spaceDraft||{};
    if(!d.date||d.slotIdx===undefined){ U.toast('请先选择日期与时段'); return; }
    if(!d.agree){ U.dialog({title:'请确认场地须知',body:'下单前须勾选「已阅读并同意场地须知」'+(sp.overtimeNote?'（含超时补费规则）':''),actions:[{label:'我知道了'}]}); return; }
    global.VSTATE.checkout={type:'space',spId:spId,date:d.date,slotIdx:d.slotIdx,qty:global.VSTATE.qty||1,idempotencyKey:global.genIdem()};
    global.Router.go('#/checkout/space');
  };
  if(!me()){ global.VSTATE.pending=func; A.openLogin(); return; }
  func();
};
// 餐饮预订：起订人数硬校验（I15）——不足时按钮禁用并提示差几人，提交时再校验一次
A.bookDining=function(dId){
  var func=function(){
    var st=S(), dn=C.findDining(st,dId); if(!dn) return;
    var d=global.VSTATE.diningDraft||{};
    if(!d.date){ U.toast('请先选择日期'); return; }
    if(dn.meal&&!d.meal){ U.toast('请选择餐次（午市/晚市）'); return; }
    var qty=global.VSTATE.qty||1;
    if(qty<dn.min){ U.dialog({title:'未达起订人数',body:'「'+dn.name+'」'+dn.min+' 人起订，还差 '+(dn.min-qty)+' 人',actions:[{label:'我知道了'}]}); global.render(); return; }
    global.VSTATE.checkout={type:'dining',dId:dId,date:d.date,meal:d.meal||null,qty:qty,idempotencyKey:global.genIdem()};
    global.Router.go('#/checkout/dining');
  };
  if(!me()){ global.VSTATE.pending=func; A.openLogin(); return; }
  func();
};
A.diningPick=function(field,v){ global.VSTATE.diningDraft=global.VSTATE.diningDraft||{}; global.VSTATE.diningDraft[field]=v; global.render(); };
// 饮品点单草稿（v47）：{items:{drId:{qty,temp}}, servicePoint, useCard}；温度三选冷/热/常温，无糖度/杯型
function drinkDraft(){ var d=global.VSTATE.drinkDraft=global.VSTATE.drinkDraft||{}; d.items=d.items||{}; return d; }
A.drinkStep=function(drId,delta){
  var d=drinkDraft(), it=d.items[drId]=d.items[drId]||{qty:0,temp:'冷'};
  it.qty=Math.max(0,it.qty+delta);
  if(it.qty===0) delete d.items[drId];
  global.render();
};
A.drinkSet=function(drId,field,value){
  // 兼容旧草稿：清掉已废弃的 sugar/big，防止残留字段被结算/快照读取
  var d=drinkDraft(), it=d.items[drId]=d.items[drId]||{qty:1,temp:'冷'};
  delete it.sugar; delete it.big;
  it[field]=value; global.render();
};
A.setServicePoint=function(v){ drinkDraft().servicePoint=v; global.render(); };
A.toggleCard=function(){ var d=drinkDraft(); d.useCard=!d.useCard; global.render(); };
A.toCheckoutDrink=function(){
  var func=function(){
    var st=S(), d=drinkDraft();
    var ids=Object.keys(d.items).filter(function(k){ return d.items[k].qty>0; });
    if(!ids.length){ U.toast('请先选择饮品'); return; }
    global.VSTATE.checkout={type:'drink',lines:ids.map(function(k){ return {drId:k,qty:d.items[k].qty,temp:d.items[k].temp||'冷'}; }),
      servicePoint:d.servicePoint||'bar', useCard:!!d.useCard, idempotencyKey:global.genIdem()};
    global.Router.go('#/checkout/drink');
  };
  if(!me()){ global.VSTATE.pending=func; A.openLogin(); return; }
  func();
};


A.openPay=function(id){
  var st=S(), o=st.orders.find(function(x){return x.id===id;}); if(!o||o.status!=='pending_pay') return;
  var opts=global.Views.checkoutSheet(o);
  opts.onClose=function(){ var l=Math.max(0,C.parseISO(o.expiresAt)-C.now()); U.toast('订单已保留，请在 '+pad(Math.floor(l/60000))+':'+pad(Math.floor(l/1000)%60)+' 内完成支付'); };
  U.sheet(opts);
};
A.cancelPay=function(){ U.closeLayer(); };
A.confirmPay=function(btn){
  if(btn.dataset.processing) return;
  btn.dataset.processing='1'; btn.textContent='处理中…';
  var id=btn.dataset.id;
  setTimeout(function(){
    var st=S(), o=st.orders.find(function(x){return x.id===id;}); if(!o){U.closeLayer();return;}
    if(global.VSTATE.payFail){ global.VSTATE.payFail=false; delete btn.dataset.processing; btn.textContent='确认支付';
      var b=document.querySelector('.v1-sheet .sheet-body'); if(b){var p=document.createElement('div');p.className='err';p.textContent='支付失败，请重试';b.appendChild(p);} return; }
    if(o.status!=='pending_pay'){ U.closeLayer(); U.dialog({title:'提示',body:'该订单已支付，无需重复支付',actions:[{label:'我知道了',onClick:function(){global.Router.go('#/order/'+o.id);}}]}); return; }
    if(C.now()>=C.parseISO(o.expiresAt)){ U.closeLayer(); U.dialog({title:'订单已超时',body:'订单已超时取消，请重新下单',actions:[{label:'我知道了',onClick:function(){A.backToOrigin(o);}}]}); return; }
    var code=o.type==='card'?null:C.nextCode6(S()), paidAt=C.toISO(C.now());
    C.commit(function(d){
      var oo=d.orders.find(function(x){return x.id===id;});
      oo.status=o.type==='card'?'done':((o.type==='box'||o.type==='retail')?'pending_pick':'pending_use');
      oo.paidAt=paidAt; oo.code=code;
      if(o.type==='card'){
        var base=new Date(C.now()+8*3600*1000); base.setUTCDate(base.getUTCDate()+365);
        var vu=Date.UTC(base.getUTCFullYear(),base.getUTCMonth(),base.getUTCDate(),15,59,59)-8*3600000;
        d.cards.push({id:'C'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),userId:oo.userId,orderId:oo.id,name:C.CARD_NAME,totalTimes:10,purchasedAt:paidAt,validUntil:C.toISO(vu),refundedAt:null});
      }
      /* V2-P2：饮品线上点单次卡抵扣——支付成功即扣次（D11：核销扣次逻辑不变） */
      if(oo.type==='drink'&&oo.snapshot&&oo.snapshot.cardId&&oo.snapshot.cardUses>0){
        var n=oo.snapshot.cardUses;
        for(var ci=0;ci<n;ci++){
          var remAfter=C.cardRemaining(d,oo.snapshot.cardId);
          d.usages.push({id:'US'+Date.now().toString(36)+ci,cardId:oo.snapshot.cardId,usedAt:paidAt,staffId:'线上点单抵扣',remainingAfter:remAfter,orderId:oo.id});
        }
      }
      /* V2-P3：订阅支付成功 → 生成订阅记录（服务起算=首次配送日，协议第一条 4） */
      if(oo.type==='subscription'&&oo.snapshot&&oo.snapshot.mode){
        var plan=C.SUB_PLANS[oo.snapshot.mode];
        var subId='SUB'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
        var _mLedger=C.buildBenefitLedger(oo.snapshot.mode,oo.snapshot.tier,oo.snapshot.firstDeliveryMs);
        _mLedger.members=[{mid:'m1',name:'主会员',phoneTail:'',role:'owner',boundAt:paidAt}];
        d.subscriptions.push({ id:subId, orderId:oo.id, userId:oo.userId,
          mode:oo.snapshot.mode, tier:oo.snapshot.tier, plan:oo.snapshot.mode,
          priceFen:oo.amount, members:oo.snapshot.members,
          startAt:C.toISO(oo.snapshot.firstDeliveryMs), endAt:C.toISO(oo.snapshot.endMs),
          status:'active', createdAt:paidAt, benefitLedger:_mLedger });
        if(oo.snapshot.mode==='year'&&d.config&&typeof d.config.foundingJoined==='number') d.config.foundingJoined+=1;
      }
    });
    U.closeLayer(); global.VSTATE.resultId=id; global.Router.go('#/order/'+id+'/success');
  },800);
};
A.backToOrigin=function(o){ global.Router.go('#/'+(o.type==='activity'?'play':o.type==='box'?'farm':o.originTab||'home')); };

/* ---------- 取消/退款 ---------- */
A.cancelOrder=function(id){
  U.dialog({title:'取消订单',body:'取消后将释放名额或库存',destructive:true,actions:[
    {label:'再想想'},
    {label:'取消订单',kind:'danger',onClick:function(){
      C.commit(function(d){var o=d.orders.find(function(x){return x.id===id;});if(o&&o.status==='pending_pay'){o.status='cancelled';o.cancelledAt=C.toISO(C.now());o.cancelReason='你已取消';}});
      U.toast('订单已取消'); global.render();
    }}
  ]});
};
A.refundOrder=function(id){
  var st=S(), o=st.orders.find(function(x){return x.id===id;}); if(!o) return;
  /* V2-P3：课程营期退款特例（Q26 建议口径）：开营前 7 天以上全退 / 7 天内退 50% / 开营后不退 */
  var refundFen=o.amount, ruleExtra='';
  if(o.type==='activity'&&o.sessionId){
    var cs=C.findSession(st,o.sessionId), ca=cs?C.findActivity(st,cs.activityId):null;
    if(ca&&ca.type==='course'&&ca.camp){
      var startMs=C.parseISO(cs.startAt);
      if(C.now()>=startMs){ U.toast('开营后不支持退款'); return; }
      if(C.now()<startMs-7*86400000){ ruleExtra='（开营前 7 天以上——全额退款）'; }
      else { refundFen=Math.round(o.amount*0.5); ruleExtra='（开营前 7 天以内——退还 50%）'; }
    }
  }
  var msg='退款金额 '+U.money(refundFen)+ruleExtra+'。退款后核销码将失效，名额或库存将释放';
  if(o.type==='card') msg='退款金额 '+U.money(o.amount)+'。退款后次卡将失效';
  if(o.type==='drink'&&o.snapshot&&o.snapshot.cardUses>0) msg+='；本次点单抵扣的 '+o.snapshot.cardUses+' 次将退回次卡';
  U.dialog({title:'申请退款',body:msg,destructive:true,actions:[
    {label:'暂不退款'},
    {label:'确认退款',kind:'danger',onClick:function(){
      C.commit(function(d){var oo=d.orders.find(function(x){return x.id===id;});oo.status='refunded';oo.refundedAt=C.toISO(C.now());oo.refundAmount=refundFen;
        if(oo.type==='card'){var c=d.cards.find(function(x){return x.orderId===oo.id;});if(c)c.refundedAt=oo.refundedAt;}
        /* V2-P2：饮品退款回补次卡次数（remove 本单抵扣记录） */
        if(oo.type==='drink'&&oo.snapshot&&oo.snapshot.cardId){ d.usages=d.usages.filter(function(u){return u.orderId!==oo.id;}); }});
      U.toast('退款成功'); global.render();
    }}
  ]});
};

/* ---------- 登录 ---------- */
A.openLogin=function(){
  var body='<div class="field"><label for="lphone">手机号</label><input id="lphone" data-login="phone" type="tel" inputmode="numeric" maxlength="11" placeholder="11 位手机号"><span class="err" data-lerr="phone"></span></div>'+
    '<div class="field"><label for="lcode">验证码</label><div style="display:flex;gap:8px"><input id="lcode" data-login="code" type="text" inputmode="numeric" maxlength="6" placeholder="6 位验证码" style="flex:1"><button type="button" class="btn btn-sm" data-act="getCode" id="getcode">获取验证码</button></div>'+
    '<span class="status-line" style="margin-top:4px">演示环境验证码：123456</span><span class="err" data-lerr="code"></span></div>'+
    '<label class="checkline"><input type="checkbox" id="lagree" data-login="agree"><span>我已阅读并同意<a data-nav="#/legal/user" data-act="legalLink">《用户协议》</a><a data-nav="#/legal/privacy" data-act="legalLink">《隐私政策》</a></span></label>'+
    '<button type="button" class="btn primary block" style="margin-top:14px" data-act="login">登录</button>';
  U.sheet({title:'手机号登录',body:body,bodyRender:true,onMount:function(){
    var cb=document.getElementById('lagree'); if(cb){cb.checked=!!global.VSTATE.loginAgree;cb.addEventListener('change',function(){global.VSTATE.loginAgree=cb.checked;});}
    var lp=document.getElementById('lphone'),lc=document.getElementById('lcode');
    if(lp) lp.addEventListener('input',function(){this.value=this.value.replace(/\D/g,'').slice(0,11);});
    if(lc) lc.addEventListener('input',function(){this.value=this.value.replace(/\D/g,'').slice(0,6);});
  }});
};
A.getCode=function(btn){
  var phone=(document.querySelector('[data-login="phone"]')||{}).value||'';
  if(!/^1[3-9]\d{9}$/.test(phone)){ U.toast('请输入正确的 11 位手机号'); return; }
  var sec=60; btn.disabled=true; btn.textContent=sec+'s 后重发';
  var t=setInterval(function(){sec--;if(sec<=0){clearInterval(t);btn.disabled=false;btn.textContent='获取验证码';}else btn.textContent=sec+'s 后重发';},1000);
};
A.login=function(){
  var phone=(document.querySelector('[data-login="phone"]')||{}).value||'';
  var code=(document.querySelector('[data-login="code"]')||{}).value||'';
  var agree=(document.querySelector('#lagree')||{}).checked;
  function err(k,m){var e=document.querySelector('[data-lerr="'+k+'"]');if(e)e.textContent=m;}
  err('phone','');err('code','');
  if(!/^1[3-9]\d{9}$/.test(phone)){err('phone','请输入正确的 11 位手机号');return;}
  if(code!==C.DEMO_CODE){
    global.VSTATE.codeFails=(global.VSTATE.codeFails||0)+1;
    if(global.VSTATE.codeFails>=5){err('code','错误次数过多，请重新获取验证码');var ci=document.querySelector('[data-login="code"]');if(ci)ci.value='';global.VSTATE.codeFails=0;return;}
    err('code','验证码错误');return;
  }
  global.VSTATE.codeFails=0;
  var doLogin=function(user){
    sessionStorage.setItem('hasj.v2.uid',user.id);
    U.closeAllLayers(); U.toast('登录成功'); A.mergeCart(user.id);
    var p=global.VSTATE.pending; global.VSTATE.pending=null;
    if(p) setTimeout(p,60); else if(global.needLoginRoute){var r=global.needLoginRoute;global.needLoginRoute=null;global.Router.go(r);}
    global.render();
  };
  var finish=function(){
    var st=S(), uid='U'+phone.slice(-4), user=st.users.find(function(u){return u.phone===phone;});
    if(!user){
      // 新用户：首次建号写入当前协议版本
      C.commit(function(d){user={id:uid,phone:phone,nickname:'禾友'+phone.slice(-4),lastContactName:'',agreedPolicyVersion:C.POLICY_VERSION,agreedAt:C.toISO(C.now()),createdAt:C.toISO(C.now())};d.users.push(user);});
      doLogin(user); return;
    }
    if(user.agreedPolicyVersion!==C.POLICY_VERSION){
      // 老用户协议重大变更：重新授权后才建立登录态（不触碰任何交易/订单/价格/快照）
      var body='<div style="font-size:13px;line-height:1.7;color:var(--muted,#666)">'+
        '协议已升级至 '+C.POLICY_VERSION+' 正式版，本次主要变更，请重新阅读确认：'+
        '<ol style="margin:8px 0;padding-left:18px">'+
        '<li>多主体分账：农场板块由听湖农业收款，其余业务由大理玩场收款；安瑞禾为运营方与商标申请人，不作收款主体；</li>'+
        '<li>场地门头统一为「大理玩场」「听湖农场」；</li>'+
        '<li>禾厨手作现制酱品仅支持到店自提、不提供配送到家；</li>'+
        '<li>禾露饮集 10 次卡支持线上点单抵扣；</li>'+
        '<li>新增《美好生活订阅服务协议》（律师定稿版），订阅退改按其第三条执行。</li>'+
        '</ol>'+
        '请阅读 <a data-nav="#/legal/user" data-act="legalLink">《用户协议》</a>、<a data-nav="#/legal/privacy" data-act="legalLink">《隐私政策》</a> 全文后确认。'+
        '</div>';
      U.dialog({title:'协议已更新，请重新确认',body:body,bodyRender:true,actions:[
        {label:'暂不登录',onClick:function(){U.closeAllLayers();}},
        {label:'已阅读并同意',kind:'primary',onClick:function(){
          C.commit(function(d){var u=d.users.find(function(x){return x.id===user.id;});if(u){u.agreedPolicyVersion=C.POLICY_VERSION;u.agreedAt=C.toISO(C.now());}});
          doLogin(user);
        }}
      ]});
      return;
    }
    doLogin(user);
  };
  if(!agree){
    U.dialog({title:'请阅读并同意《用户协议》《隐私政策》',actions:[
      {label:'不同意',onClick:function(){U.closeAllLayers();}},
      {label:'同意并登录',kind:'primary',onClick:function(){var cb=document.getElementById('lagree');if(cb)cb.checked=true;global.VSTATE.loginAgree=true;finish();}}
    ]});
  }else finish();
};
A.mergeCart=function(uid){
  var st=S(), guest=st.carts.guest||[], acct=(st.carts[uid]||[]).slice(), notices=[];
  guest.forEach(function(g){
    if(g.goodsId){
      // V2-P1：零售商品合并（按周库存封顶）
      var gd=C.findGoods(st,g.goodsId); if(!gd) return;
      var room=Math.max(0,(gd.weeklyStock||0)-C.goodsSoldWeek(st,g.goodsId)-C.goodsCartQty(st,uid,g.goodsId));
      var exist=acct.find(function(x){return x.goodsId===g.goodsId;});
      var want=(exist?exist.qty:0)+g.qty, take=Math.min(want,room);
      if(take>0){ if(exist) exist.qty=take; else acct.push({goodsId:g.goodsId,qty:take}); }
      if(take<want) notices.push('本周库存有限，已从购物车移除：'+gd.name);
      return;
    }
    var bx=C.findBox(st,g.boxId), limit=bx?bx.limitPerBatch:2;
    var ordered=C.userBoxQty(st,uid,g.boxId,g.batchId), stock=C.batchSold(st,g.batchId,g.boxId).remaining;
    var room=Math.max(0,Math.min(limit-ordered,stock));
    var exist=acct.find(function(x){return x.boxId===g.boxId&&x.batchId===g.batchId;});
    var want=(exist?exist.qty:0)+g.qty, take=Math.min(want,room);
    if(take>0){if(exist)exist.qty=take;else acct.push({boxId:g.boxId,batchId:g.batchId,qty:take});}
    if(take<want) notices.push('已达每人限购，已从购物车移除：'+bx.name);
  });
  C.commit(function(d){d.carts[uid]=acct;d.carts.guest=[];});
  if(notices.length) global.VSTATE.cartNotice=notices;
};
A.logout=function(){
  U.dialog({title:'确认退出登录？',actions:[{label:'取消'},{label:'退出登录',kind:'primary',onClick:function(){sessionStorage.removeItem('hasj.v2.uid');U.toast('已退出登录');global.render();}}]});
};
A.deleteAccount=function(){
  var st=S(), u=me(); if(!u) return;
  var unfinished=st.orders.filter(function(o){return o.userId===u.id&&['pending_pay','pending_use','pending_pick'].indexOf(o.status)>=0;});
  if(unfinished.length){U.dialog({title:'你有未完成的订单，请先完成、取消或退款后再注销',body:unfinished.map(function(o){return o.orderNo;}).join('、'),actions:[{label:'我知道了'}]});return;}
  var card=C.activeCardOf(st,u.id);
  var doDel=function(){
    C.commit(function(d){d.users=d.users.filter(function(x){return x.id!==u.id;});delete d.carts[u.id];d.orders.forEach(function(o){if(o.userId===u.id)o.userId='ANON';});d.cards=d.cards.filter(function(c){return c.userId!==u.id;});});
    sessionStorage.removeItem('hasj.v2.uid'); U.toast('账号已注销'); global.Router.go('#/me');
  };
  if(card&&C.cardRemaining(st,card.id)>0) U.dialog({title:'注销后次卡剩余 '+C.cardRemaining(st,card.id)+' 次将作废，且不退款',destructive:true,actions:[{label:'取消'},{label:'确认注销',kind:'danger',onClick:doDel}]});
  else U.dialog({title:'确认注销账号？',destructive:true,actions:[{label:'取消'},{label:'确认注销',kind:'danger',onClick:doDel}]});
};
A.buyCard=function(){
  var func=function(){global.VSTATE.checkout={type:'card',idempotencyKey:global.genIdem()};global.Router.go('#/checkout/card');};
  if(!me()){global.VSTATE.pending=func;A.openLogin();return;} func();
};
A.showCardCode=function(id){global.Router.go('#/card/'+id+'/code');};
A.goPay=function(id){global.Router.go('#/order/'+id+'/pay');};
A.goCode=function(id){global.VSTATE.scrollCode=true;global.Router.go('#/order/'+id);}; // v64: scrollCode 现由 boot.scrollAfterRoute 消费
A.copyOrder=function(no){A.copy(no,'订单号已复制');};

/* ---------- 店员 ---------- */
A.staffLogin=function(){
  var pin=(document.getElementById('spin')||{}).value||'', st=S();
  if(st.staff.lockedUntil&&C.now()<st.staff.lockedUntil){document.getElementById('spinerr').textContent='错误次数过多，请 '+pad(Math.floor((st.staff.lockedUntil-C.now())/60000))+':'+pad(Math.floor((st.staff.lockedUntil-C.now())/1000)%60)+' 后再试';return;}
  if(pin!==st.staff.pin){
    C.commit(function(d){d.staff.failedAttempts=(d.staff.failedAttempts||0)+1;if(d.staff.failedAttempts>=5){d.staff.lockedUntil=C.toISO(C.now()+5*60000);d.staff.failedAttempts=0;}});
    var s2=S(); document.getElementById('spinerr').textContent=(s2.staff.lockedUntil&&C.now()<s2.staff.lockedUntil)?'错误次数过多，请 05:00 后再试':'密码错误，还可尝试 '+(5-s2.staff.failedAttempts)+' 次';
    return;
  }
  C.commit(function(d){d.staff.failedAttempts=0;d.staff.lockedUntil=null;});
  sessionStorage.setItem('hasj.v2.staff',C.toISO(C.now()+8*3600000));
  global.Router.go('#/staff');
};
A.staffLogout=function(){sessionStorage.removeItem('hasj.v2.staff');global.Router.go('#/staff/login');};
A.verifyCode=function(){
  var code=((document.getElementById('vcode')||{}).value||'').replace(/\s/g,''), res=document.getElementById('verifyResult'); if(!res) return;
  if(/^B[0-9A-Z]{5}$/i.test(code)){ C.reconcile(); return A.verifyBenefitCode(code.toUpperCase()); }
  if(!/^(\d{6}|\d{8})$/.test(code)){res.innerHTML='<div class="card" style="padding:14px;color:var(--danger)">请输入 6 位订单码、8 位次卡码，或 B 开头的会员权益码</div>';return;}
  C.reconcile(); var st=S();
  if(code.length===8){
    var v=C.verifyDynamic(st,code);
    if(!v.ok){res.innerHTML='<div class="card" style="padding:14px;color:var(--danger)">'+errText(v.reason)+'</div>';return;}
    var rem=C.cardRemaining(st,v.card.id), u=st.users.find(function(x){return x.id===v.card.userId;});
    res.innerHTML='<div class="card" style="padding:14px"><div class="row"><span class="k">类型</span><span class="v">次卡</span></div><div class="row"><span class="k">卡名</span><span class="v">'+esc(v.card.name)+'</span></div><div class="row"><span class="k">持卡人</span><span class="v">'+maskPhone(u?u.phone:'')+'</span></div><div class="row"><span class="k">剩余</span><span class="v">'+rem+' 次</span></div>'+
      '<button type="button" class="btn primary block" style="margin-top:12px" data-act="confirmVerify" data-type="card" data-id="'+v.card.id+'">确认扣 1 次</button><button type="button" class="btn block" style="margin-top:8px" data-act="clearVerify">取消</button></div>';
  }else{
    var o=st.orders.find(function(x){return x.code===code;});
    if(!o){res.innerHTML='<div class="card" style="padding:14px;color:var(--danger)">未找到该码，请核对后重试</div>';return;}
    var r=verifyOrder(st,o);
    if(!r.ok){res.innerHTML='<div class="card" style="padding:14px;color:var(--danger)">'+r.msg+'</div>';return;}
    var label;
    if(o.type==='drink') label='确认出杯（'+(o.snapshot.qty||1)+' 杯）';
    else if(o.type==='space') label='确认到场（'+(o.snapshot.qty||1)+' 人）';
    else if(o.type==='dining') label='确认核销（'+(o.snapshot.qty||1)+' 人）';
    else if(o.type==='box'||o.type==='retail') label='确认提货';
    else label='确认核销（'+o.snapshot.qty+' 人）';
    res.innerHTML='<div class="card" style="padding:14px"><div class="row"><span class="k">类型</span><span class="v">'+({activity:'活动',box:'菜箱',retail:'鲜选',space:'场地',dining:'餐饮',drink:'饮品'}[o.type])+'</span></div><div class="row"><span class="k">标题</span><span class="v">'+esc(o.snapshot.title)+'</span></div><div class="row"><span class="k">时间</span><span class="v">'+esc(o.snapshot.when||o.snapshot.pickupText||'')+'</span></div>'+(o.snapshot.qty?'<div class="row"><span class="k">'+(o.type==='drink'?'杯数':'人数')+'</span><span class="v">'+o.snapshot.qty+(o.type==='drink'?' 杯':' 人')+'</span></div>':'')+'<div class="row"><span class="k">联系人</span><span class="v">'+esc(o.contact.name)+' '+maskPhone(o.contact.phone)+'</span></div>'+(o.snapshot.servicePointLabel?'<div class="row"><span class="k">履约地点</span><span class="v">'+esc(o.snapshot.servicePointLabel)+'</span></div>':'')+
      '<button type="button" class="btn primary block" style="margin-top:12px" data-act="confirmVerify" data-type="order" data-id="'+o.id+'">'+label+'</button><button type="button" class="btn block" style="margin-top:8px" data-act="clearVerify">取消</button></div>';
  }
};
function errText(r){return {E21:'未找到该码，请核对后重试',E28:'该次卡已用完 / 已过期 / 已退款',E27:'该次卡码已使用，请让顾客刷新后重试',E26:'次卡码已失效，请让顾客刷新后重试'}[r]||r;}
function verifyOrder(st,o){
  if(o.status==='done') return {ok:false,msg:'该码已于 '+C.fmtMMDDHHmm(C.parseISO(o.verifiedAt))+' 核销（店员 01）'};
  if(['refunded','cancelled','expired'].indexOf(o.status)>=0) return {ok:false,msg:'该订单'+({refunded:'已退款',cancelled:'已取消',expired:'已过期'})[o.status]+'，不可核销'};
  if(o.status==='pending_use'){
    if(o.type==='activity'){
      var s=C.findSession(st,o.sessionId);
      if(C.now()<C.parseISO(s.startAt)-2*3600000) return {ok:false,msg:'未到核销时间，可于 '+C.fmtMMDDHHmm(C.parseISO(s.startAt)-2*3600000)+' 后核销'};
    }
    // V2-P2：场地/餐饮/饮品（时段服务）——服务时段内即可核销（reconcile 已按 endISO 自动过期）
    return {ok:true};
  }
  if(o.status==='pending_pick'){
    if(o.type==='retail') return {ok:true}; // 零售订单：自提/收货有效期内可核销
    var b=C.findBatch(st,o.batchId), pt=C.parseISO(b.pickupDate);
    if(C.now()<pt||C.now()>C.pickEndMs(b)) return {ok:false,msg:'提货时间为 '+C.fmtMDW(pt)+' 09:00–18:00'};
  }
  return {ok:true};
}
/* ===== V2-P5（v789）：会员权益码核销 + 权益预约 ===== */
A.verifyBenefitCode=function(code){
  var res=document.getElementById('verifyResult'); if(!res) return;
  var st=S(), sub=C.findSubByBenefitCode(st,code);
  if(!sub){ res.innerHTML='<div class="card" style="padding:14px;color:var(--danger)">未找到该会员权益码，请核对后重试</div>'; return; }
  var L=C.ledgerOf(sub), u=st.users.find(function(x){return x.id===sub.userId;});
  var b=C.memberBenefit(st,sub.userId);
  var qKeys=Object.keys(L.quota||{});
  var rows='';
  if(qKeys.length){
    qKeys.forEach(function(k){
      var q=L.quota[k], rem=C.benefitRemain(L,k);
      rows+='<div class="bf-verify-row"><span class="bf-name">'+esc(C.benefitQuotaLabel(k))+'</span>'+
        '<span class="bf-rem">剩 '+rem+' / '+q.total+' 次</span>'+
        (rem>0?'<button type="button" class="btn btn-sm" data-act="confirmBenefitVerify" data-key="'+k+'" data-code="'+code+'">核销 1 次</button>':'<span class="bf-off">已用完</span>')+'</div>';
    });
  }else{
    rows='<div class="status-line">该会员暂无次数型权益，仅享自动生效权益</div>';
  }
  var autoTxt=b?(b.label+' · 空间 '+Math.round(b.spaceDisc*10)+' 折'+(b.drinkFree?' · 茶饮畅饮':'')):'';
  res.innerHTML='<div class="card" style="padding:14px"><div class="row"><span class="k">类型</span><span class="v">订阅会员权益</span></div>'+
    '<div class="row"><span class="k">会员</span><span class="v">'+(u?C.maskPhone?C.maskPhone(u.phone):String(u.phone||'').replace(/(\d{3})\d{4}(\d{4})/,'$1****$2'):'—')+'</span></div>'+
    (autoTxt?'<div class="row"><span class="k">自动权益</span><span class="v">'+esc(autoTxt)+'</span></div>':'')+
    '<div class="bf-verify-title">次数型权益（核销后不可撤销）</div>'+(rows||'—')+
    '<div class="status-line" style="margin-top:10px">演示核销码 · 仅存本地浏览器，非真实权益凭证</div>'+
    '<button type="button" class="btn block" style="margin-top:8px" data-act="clearVerify">取消</button></div>';
};
A.confirmBenefitVerify=function(btn){
  if(btn.dataset.processing) return; btn.dataset.processing='1';
  var key=btn.dataset.key, code=btn.dataset.code, res=document.getElementById('verifyResult');
  var st=S(), sub=C.findSubByBenefitCode(st,code);
  var chk=C.checkBenefitVerify(st,sub,key,code);
  if(!chk.ok){
    var em={E_SUB_INACTIVE:'会员权益已失效',E_ELIGIBILITY_ONLY:'该项为资格权益，不按次核销',E_NO_QUOTA:'无此权益',E_QUOTA_EMPTY:'该权益已用完',E_REPLAY:'请勿重复核销（60秒内）'}[chk.reason]||'核销失败';
    if(res)res.innerHTML='<div class="card" style="padding:14px;color:var(--danger)">'+em+'</div>';
    delete btn.dataset.processing; return;
  }
  C.commit(function(d){
    var sb=d.subscriptions.find(function(x){return x.id===sub.id;}); var L=C.ledgerOf(sb);
    L.quota[key].used+=1;
    L.logs.push({lid:'LG'+Date.now().toString(36)+Math.random().toString(36).slice(2,4),mid:'m1',key:key,delta:-1,at:C.toISO(C.now()),by:'店员 01',code:code,orderId:sb.orderId});
  });
  var after=C.findSubscription(S(),sub.userId);
  var remain=after?C.benefitRemain(C.ledgerOf(after),key):0;
  if(res)res.innerHTML='<div class="card" style="padding:14px"><div style="color:var(--brand);font-weight:700">权益核销成功 · '+esc(chk.label)+'</div><div class="status-line">剩余 '+remain+' 次 · 已记入使用记录</div></div>';
};
// 用户端：预约次数权益（booked+1，不扣 used；使用记录可见）
A.bookBenefit=function(key){
  var st=S(), meId=me().id, sub=C.findSubscription(st,meId);
  if(!sub){ U.toast('尚无生效订阅'); return; }
  var L=C.ledgerOf(sub);
  if(!L.quota||!L.quota[key]){ U.toast('该权益不适用当前档位'); return; }
  if(C.benefitRemain(L,key)<=0){ U.toast('该权益次数已用完'); return; }
  C.commit(function(d){
    var sb=d.subscriptions.find(function(x){return x.id===sub.id;}); var LL=C.ledgerOf(sb);
    LL.quota[key].booked=(LL.quota[key].booked||0)+1;
    LL.logs.push({lid:'LG'+Date.now().toString(36)+Math.random().toString(36).slice(2,4),mid:'m1',key:key,delta:0,act:'booked',at:C.toISO(C.now()),by:'会员预约',code:null,orderId:sb.orderId});
  });
  U.toast('已提交预约，以农场确认安排为准'); global.render();
};
A.zoomBenefitCode=function(code){
  var h='<div style="text-align:center;padding:8px 0"><div class="bf-code big">'+esc(code)+'</div>'+
    '<div class="status-line" style="margin-top:10px">出示给店员核销次数权益 · 长期有效</div>'+
    '<div class="status-line">演示核销码，仅供展示，不可用于实际核销</div></div>';
  U.dialog({title:'我的会员权益码',body:h,bodyRender:true,actions:[{label:'关闭'}]});
};
A.clearVerify=function(){var r=document.getElementById('verifyResult');if(r)r.innerHTML='';var v=document.getElementById('vcode');if(v){v.value='';v.focus();}};
A.confirmVerify=function(btn){
  if(btn.dataset.processing) return; btn.dataset.processing='1';
  var st=S(), type=btn.dataset.type, id=btn.dataset.id;
  setTimeout(function(){
    var r=document.getElementById('verifyResult');
    if(type==='card'){
      var v=C.verifyDynamic(st,(document.getElementById('vcode').value||'').replace(/\s/g,''));
      if(!v.ok||C.cardStatus(st,v.card.id)!=='active'){if(r)r.innerHTML='<div class="card" style="padding:14px;color:var(--danger)">'+errText(v.reason||'E28')+'</div>';delete btn.dataset.processing;return;}
      C.commit(function(d){var c=d.cards.find(function(x){return x.id===v.card.id;});var after=C.cardRemaining(d,c.id);d.usages.push({id:'US'+Date.now().toString(36),cardId:c.id,usedAt:C.toISO(C.now()),staffId:'店员 01',remainingAfter:after});});
      if(r)r.innerHTML='<div class="card" style="padding:14px"><div style="color:var(--brand);font-weight:700">核销成功 · 剩余 '+C.cardRemaining(S(),v.card.id)+' 次</div></div>';
    }else{
      var o=st.orders.find(function(x){return x.id===id;}), vr=verifyOrder(st,o);
      if((o.status!=='pending_use'&&o.status!=='pending_pick')||!vr.ok){if(r)r.innerHTML='<div class="card" style="padding:14px;color:var(--danger)">订单状态已更新</div>';delete btn.dataset.processing;return;}
      C.commit(function(d){var oo=d.orders.find(function(x){return x.id===id;});oo.status='done';oo.verifiedAt=C.toISO(C.now());oo.verifiedBy='店员 01';});
      if(r)r.innerHTML='<div class="card" style="padding:14px"><div style="color:var(--brand);font-weight:700">核销成功</div><div class="status-line">'+esc(o.snapshot.title)+'</div></div>';
    }
    var vv=document.getElementById('vcode');if(vv){vv.value='';vv.focus();}
  },150);
};

/* ---------- V2-P2：店员运营台动作 ---------- */
// 接单台：饮品/餐饮制作状态流转 待制作→制作中→可取餐（I15：取餐码核销即失效，最终核销置 done）
A.staffMake=function(id,phase){
  C.commit(function(d){ var o=d.orders.find(function(x){return x.id===id;}); if(o&&o.snapshot) o.snapshot.make=phase; });
  U.toast({queued:'已标记：待制作',making:'已标记：制作中',ready:'已标记：可取餐'}[phase]||'已更新');
  global.render();
};
A.staffServe=function(id){
  C.commit(function(d){ var o=d.orders.find(function(x){return x.id===id;}); if(o&&o.status==='pending_use'){ o.status='done'; o.verifiedAt=C.toISO(C.now()); o.verifiedBy='店员 01'; } });
  U.toast('核销成功');
  global.render();
};
/* V2-P3：订阅台送达/拒收标记（拒收连续 2 次触发协议暂停流程提醒，见 staffSubs） */
A.staffDelivered=function(subId){
  C.commit(function(d){
    d.deliveries=d.deliveries||[];
    var today=C.bjDateStr(C.beijingMidnight(C.now()));
    var ex=d.deliveries.find(function(dv){ return dv.subId===subId&&dv.date===today; });
    if(ex) ex.status='delivered';
    else d.deliveries.push({ id:'DV'+Date.now().toString(36)+Math.random().toString(36).slice(2,5), subId:subId, date:today, status:'delivered', by:'店员 01', at:C.toISO(C.now()) });
  });
  U.toast('已标记送达'); global.render();
};
A.staffRejected=function(subId){
  C.commit(function(d){
    d.deliveries=d.deliveries||[];
    var today=C.bjDateStr(C.beijingMidnight(C.now()));
    var ex=d.deliveries.find(function(dv){ return dv.subId===subId&&dv.date===today; });
    if(ex) ex.status='rejected';
    else d.deliveries.push({ id:'DV'+Date.now().toString(36)+Math.random().toString(36).slice(2,5), subId:subId, date:today, status:'rejected', by:'店员 01', at:C.toISO(C.now()) });
  });
  U.toast('已记录拒收'); global.render();
};
// 库存台：鲜选一键售罄 / 恢复（按自然周生效，goodsStock 单一判定）
A.staffSellout=function(gid){
  C.commit(function(d){ var g=C.findGoods(d,gid); if(g) g.soldoutWeek=C.weekStartMs(); });
  U.toast('本周已售罄'); global.render();
};
A.staffUnsellout=function(gid){
  C.commit(function(d){ var g=C.findGoods(d,gid); if(g) delete g.soldoutWeek; });
  U.toast('已恢复上架'); global.render();
};
// 场地台：标记/释放线下占用（键格式 SP-xxx|YYYY-MM-DD|slotIdx）
A.staffSpaceToggle=function(key){
  C.commit(function(d){ if(d.slots.spaceBase[key]) delete d.slots.spaceBase[key]; else d.slots.spaceBase[key]=1; });
  global.render();
};

/* ---------- V2-P3：美好生活订阅（选档 / 退订 / 升级） ---------- */
// 下一个周一或周五（每周 2 次配送，周一/周五）——至少留 2 天备菜期
function nextDeliveryDay(fromMs){
  var d=new Date(fromMs+2*86400000);
  var day=d.getDay(); // 0 Sun..6 Sat
  var delta=(1-day+7)%7; if(delta===0) delta=7; // 周一
  var mon=new Date(d.getTime()+delta*86400000);
  var friDelta=(5-day+7)%7; if(friDelta===0) friDelta=7;
  var fri=new Date(d.getTime()+friDelta*86400000);
  var first=mon.getTime()<=fri.getTime()?mon:fri;
  return new Date(first.getFullYear(),first.getMonth(),first.getDate(),9,0,0).getTime();
}
A.joinSub=function(mode,tier,members){
  // V2-P6：年付 D 玩家档为高定制式会员，不走线上支付，统一转详情咨询（在登录判断前拦截，防任意入口绕过）
  if(mode==='year'&&tier==='D'){ global.Views.subConsult(); return {ok:false,msg:'该档位由顾问一对一办理'}; }
  var func=function(){
    var st=S(), plan=C.SUB_PLANS[mode], tierObj=C.findSubPlan(mode,tier);
    if(!plan||!tierObj) return {ok:false,msg:'档位不存在'};
    members=Math.max(3,Math.min(5,members||3));   // v790：家庭人数上限对齐协议「5 人以内」
    if(mode==='year'&&st.config&&st.config.foundingJoined>=st.config.foundingCap) return {ok:false,msg:'首批创始会员 100 户已满，可加入候补名单或选择季付尝鲜'};
    var amount=C.subTotalFen(mode,tier,members);
    global.VSTATE.checkout={type:'subscription',mode:mode,tier:tier,members:members,idempotencyKey:global.genIdem()};
    global.Router.go('#/checkout/subscription');
  };
  if(!me()){ global.VSTATE.pending=func; A.openLogin(); return; }
  func();
};
A.refundSubscription=function(orderId){
  var st=S(), o=st.orders.find(function(x){return x.id===orderId&&x.type==='subscription';});
  if(!o) return;
  var sub=st.subscriptions.find(function(s){return s.orderId===orderId&&s.status==='active';});
  if(!sub) return {ok:false,msg:'订阅状态异常'};
  var q=C.subRefundQuote(sub.mode,sub.priceFen,C.parseISO(sub.startAt),C.parseISO(sub.endAt),C.now());
  var msg='<b>'+q.rule+'</b><br><br>'+q.detail.map(function(x){return '· '+x;}).join('<br>')+'<br><br>测算可退：<b style="font-size:18px">'+U.money(q.refundFen)+'</b>（实付 '+U.money(o.amount)+'）<br><br>确认后按此金额原路退回，订阅权益即日终止。';
  U.dialog({title:'退订测算与确认',body:msg,destructive:true,actions:[
    {label:'再想想'},
    {label:'确认退订',kind:'danger',onClick:function(){
      C.commit(function(d){
        var oo=d.orders.find(function(x){return x.id===orderId;});
        oo.status='refunded'; oo.refundedAt=C.toISO(C.now()); oo.refundAmount=q.refundFen;
        var ss=d.subscriptions.find(function(s){return s.orderId===orderId;});
        if(ss) ss.status='refunded';
        if(sub.mode==='year'&&d.config&&typeof d.config.foundingJoined==='number') d.config.foundingJoined=Math.max(0,d.config.foundingJoined-1);
      });
      U.toast('已退订，退款 '+U.money(q.refundFen)); global.render();
    }}
  ]});
};
/* 季付升级年付（v788 专家组定稿）：线性折算 + 账实一致 + 逐条知情同意
   账实三修：①补差生成独立订单凭证（不再沿用旧¥4500 orderId）
             ②新订阅 priceFen=累计实收本金（旧实付+补差），退订按实收测算
             ③合同/收款/开票主体延续 tinghu（云南听湖），三流一致 */
A.upgradeSub=function(targetTier){
  var st=S(), sub=C.findSubscription(st,me().id);
  if(!sub||sub.mode!=='season') return;
  var q=C.subUpgradeQuote(sub,targetTier,C.now());
  if(!q) return;
  var doIt=function(){
    C.commit(function(d){
      var ss=d.subscriptions.find(function(s){return s.id===sub.id;});
      if(ss){ ss.status='upgraded'; ss.upgradedAt=C.toISO(C.now()); }
      var startMs=C.now(), endMs=startMs+365*86400000;
      var realPaid=sub.priceFen+q.payFen; // 累计实收本金=旧实付+补差
      // ① 补差独立订单凭证（演示环境直接标记已付，主体 tinghu）
      var upOrderId='O'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
      d.orders.push({ id:upOrderId, orderNo:C.nextOrderNo(d), type:'subscription_upgrade',
        userId:me().id, sellerKey:'tinghu', status:'pending_use',
        amount:q.payFen, paidAt:C.toISO(C.now()), createdAt:C.toISO(C.now()),
        contact:{name:(me().nickname||'会员'),phone:me().phone},
        snapshot:{ title:'升单补差 · '+q.tierName, fromSubId:sub.id, creditFen:q.creditFen,
          usedDays:q.usedDays, basePaidFen:sub.priceFen, realPaidFen:realPaid,
          items:[{name:'季付升年付补差 · '+q.tierName,qty:1,unitPrice:q.payFen,subtotal:q.payFen}] },
        code:null, remark:'季付升级年付补差（演示环境直接生效）' });
      // ② 新订阅关联补差订单，priceFen=实收本金；权益台账归档+重建（v789）
      var upLedger=C.archiveLedgerForUpgrade(ss,'year',targetTier,startMs);
      upLedger.members=(C.ledgerOf(ss).members||[]).map(function(x){return Object.assign({},x);});
      d.subscriptions.push({ id:'SUB'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),
        orderId:upOrderId, userId:me().id, mode:'year', tier:targetTier, plan:'year',
        priceFen:realPaid, members:sub.members, startAt:C.toISO(startMs), endAt:C.toISO(endMs),
        status:'active', createdAt:C.toISO(C.now()), upgradedFrom:sub.id,
        upgradeCreditFen:q.creditFen, basePaidFen:sub.priceFen, diffPaidFen:q.payFen, benefitLedger:upLedger });
      if(d.config&&typeof d.config.foundingJoined==='number') d.config.foundingJoined+=1;
    });
    U.toast('升级成功，欢迎成为创始会员'); global.render();
  };
  // 逐条知情同意（证据链：勾选后才可执行）
  var agreeHtml='<div class="up-agree">'+
    '<label><input type="checkbox" class="up-ck"><span>我已核对：<b>抵扣 = 季付实付 '+U.money(sub.priceFen)+' ×（90−'+q.usedDays+'已用）÷90 = '+U.money(q.creditFen)+'</b>，补差 <b>'+U.money(q.payFen)+'</b>（无其他优惠）</span></label>'+
    '<label><input type="checkbox" class="up-ck"><span>我已知悉：升级后<b>原季付未使用次数权益清零</b>、不折现、不结转、不叠加，已核销不追回；<b>已预约且未履约的权益保留安排</b></span></label>'+
    '<label><input type="checkbox" class="up-ck"><span>我已知悉：新服务期<b>重新计算 365 天</b>，原剩余 '+q.remainDays+' 天不作废叠加</span></label>'+
    '<label><input type="checkbox" class="up-ck"><span>我已知悉：收款与开票主体均为<b>云南听湖生态农业技术有限公司</b>，本确认自愿、可取消</span></label>'+
    '</div>';
  var msg='升级至「年付 '+q.tierName+' · 创始会员」<br><br>'+
    '年费 '+U.money(q.targetPriceFen)+' − 已用 '+q.usedDays+' 天抵扣 '+U.money(q.creditFen)+' = <b style="font-size:18px">补差 '+U.money(q.payFen)+'</b><br>'+
    '<span style="color:var(--color-text-secondary);font-size:var(--fs-micro)">按实付季费线性折算，越早抵扣越多；跨档按实付金额折算。</span><br><br>'+agreeHtml;
  U.dialog({title:'季付升级年付',body:msg,bodyRender:true,actions:[
    {label:'再想想'},
    {label:'确认升级（演示环境直接生效）',kind:'primary',keepOpen:true,onClick:function(){
      var cks=document.querySelectorAll('.v1-dialog .up-ck');
      var all=cks.length>0 && Array.prototype.every.call(cks,function(c){return c.checked;});
      if(!all){ U.toast('请先逐条勾选确认全部 4 项'); return; }
      U.closeAllLayers(); doIt();
    }}
  ]});
};

/* ---------- V2：地址簿（#/addresses） ---------- */
// 草稿持久化：定位/选标签会触发重渲染，先把已填字段收进 VSTATE，避免丢输入
function collectAddrDraft(){
  var d=global.VSTATE.addrDraft=global.VSTATE.addrDraft||{};
  ['addrName','addrPhone','addrDetail'].forEach(function(k){
    var el=document.querySelector('[data-field="'+k+'"]'); if(el) d[k]=el.value;
  });
  var cb=document.getElementById('addrDefault'); if(cb) d.default=cb.checked;
  return d;
}
A.addrTag=function(v){
  var d=collectAddrDraft(); d.tag=v; global.render();
};
A.addrLocate=function(){
  collectAddrDraft();
  if(!navigator.geolocation){
    var e0=document.getElementById('locErr'); if(e0) e0.textContent='当前设备不支持定位，可直接保存，结算时按地址计算运费';
    return;
  }
  navigator.geolocation.getCurrentPosition(function(pos){
    global.VSTATE.addrLoc={lat:pos.coords.latitude,lng:pos.coords.longitude};
    global.render();
  },function(){
    var e1=document.getElementById('locErr'); if(e1) e1.textContent='定位失败，可直接保存，结算时按地址计算运费';
  },{timeout:8000});
};
A.addrSave=function(btn){
  var id=btn.dataset.id;
  var d=collectAddrDraft();
  var name=(d.addrName||'').trim(), phone=(d.addrPhone||'').trim(), detail=(d.addrDetail||'').trim();
  function setErr(k,m){ var e=document.querySelector('[data-err="'+k+'"]'); if(e) e.textContent=m||''; }
  setErr('addrName',''); setErr('addrPhone',''); setErr('addrDetail','');
  var bad=false;
  if(!/^[\u4e00-\u9fa5A-Za-z ·]{2,20}$/.test(name)){ setErr('addrName','请输入 2–20 个字的姓名'); bad=true; }
  if(!/^1[3-9]\d{9}$/.test(phone)){ setErr('addrPhone','请输入正确的 11 位手机号'); bad=true; }
  if(detail.length<5||detail.length>80){ setErr('addrDetail','请输入 5–80 字的详细地址'); bad=true; }
  if(bad) return;
  var u=me(); if(!u){ global.VSTATE.pending=function(){ global.Router.go('#/addresses'); }; A.openLogin(); return; }
  var st=S(), loc=global.VSTATE.addrLoc;
  var old=id?C.findAddress(st,u.id,id):null;
  var patch={ name:name, phone:phone, detail:detail, tag:d.tag||'', isDefault:!!d.default,
    lat:loc?loc.lat:(old?old.lat:null), lng:loc?loc.lng:(old?old.lng:null) };
  var r=C.commit(function(draft){
    var rr=id?C.updateAddress(draft,u.id,id,patch):C.addAddress(draft,u.id,patch);
    if(!rr.ok) return rr;
  });
  if(!r.ok){ U.dialog({title:'无法保存',body:r.msg==='E40'?'地址数量已达上限':(r.msg||'保存失败'),actions:[{label:'我知道了',onClick:function(){global.render();}}]}); return; }
  global.VSTATE.addrDraft=null; global.VSTATE.addrLoc=null;
  U.toast(id?'地址已更新':'地址已保存');
  var back=global.VSTATE.addrBack; global.VSTATE.addrBack=null;
  if(back==='checkout'&&global.VSTATE.checkout){
    // 刚新增的地址自动选为本次配送地址，回到结算页继续
    var saved=id?C.findAddress(S(),u.id,id):C.defaultAddress(S(),u.id);
    var ct=global.VSTATE.checkout.type;
    if(saved&&(ct==='box'||ct==='retail')){
      global.VSTATE.checkout.addressId=saved.id;
      global.VSTATE.checkout.fulfillment='delivery';
    }
    // 编辑页是 push 上来的，back 后它自然出栈，回到结算页；再点返回才回到购物车。
    // 地址已 commit 且 addressId 已写入草稿，hashchange 触发的 render 会显示新地址。
    if(history.length>1) history.back();
    else global.Router.go(ct==='retail'?'#/checkout/retail':'#/checkout/box');
    return;
  }
  global.Router.go('#/addresses');
};
A.addrDel=function(id){
  U.dialog({title:'删除这个地址？',destructive:true,actions:[
    {label:'取消'},
    {label:'删除',kind:'danger',onClick:function(){
      C.commit(function(d){ C.deleteAddress(d,me().id,id); });
      U.toast('地址已删除'); global.render();
    }}
  ]});
};
A.addrDefault=function(id){
  C.commit(function(d){ C.updateAddress(d,me().id,id,{isDefault:true}); });
  U.toast('已设为默认地址'); global.render();
};

/* ---------- V2：场所地址复制 / 店员模式入口 ---------- */
A.copyVenue=function(vid){
  var v=C.findVenue(vid); if(v) A.copy(v.address,'地址已复制');
};
A.staffEntry=function(){
  var s=location.search||'';
  if(!/(?:^|[?&])mode=staff(?:&|$)/.test(s)) s+=(s?'&':'?')+'mode=staff';
  location.href=location.pathname+s+'#/staff/login';
};

/* v790：家庭分摊账本动态测算——纯 DOM 更新，不重渲染整页、不碰交易状态。
   人数上限 5（协议口径）；总价复用 C.subTotalFen(mode,tier,n)（三口基准+协议加人加价），
   人均/月 = 加价后总价÷3个月÷人数；人均/天 = 人均/月÷30。测算口径，非协议承诺。 */
A.budgetCalc=function(el){
  if(!el||!el.dataset) return;
  var card=el.closest('[data-ledger]'); if(!card) return;
  var n=Math.max(1,Math.min(5,Number(el.value)||1));
  var mode=card.dataset.mode||'season', tier=card.dataset.tier||'A';
  var total=C.subTotalFen(mode,tier,n);                  // 加价后总价（分）
  var perMonth=total/3/n/100, perDay=perMonth/30;
  var fmt=function(x){ return x>=100?Math.round(x).toLocaleString('zh-CN'):x.toFixed(1); };
  var set=function(role,txt){ var t=card.querySelector('[data-role="'+role+'"]'); if(t) t.textContent=txt; };
  set('bd-total',(total/100).toLocaleString('zh-CN'));
  set('bd-n',String(n));
  set('bd-people',n+' 人');
  set('bd-note-n',String(n));
  set('bd-month','¥'+fmt(perMonth)+'/月');
  set('bd-day','¥'+perDay.toFixed(1));
};
/* v775：菜箱"多少钱一斤"标准挡回话术（对齐协议第一条5款：不按斤卖、动态供给） */
A.weightNotice=function(){
  var body='<p style="margin:0 0 10px">本项目为<strong>家庭食材订阅服务</strong>，不按斤售卖蔬菜，也不承诺固定品种与固定单次重量。</p>'+
    '<p style="margin:0 0 10px">我们按<strong>当季菜单配比、家庭人口、不浪费原则</strong>动态供给——周一、周五采收什么、每家几口人，就配多少、配什么，以实际配送为准。这样菜更鲜、应季，也避免按斤囤菜吃不完。</p>'+
    '<p style="margin:0;color:var(--color-text-auxiliary)">受季节、天气、病虫害影响，个别菜品可能临时调整，属农业固有生产风险，断供天数后续统一补足（协议第一条 6）。</p>';
  U.dialog({title:'为什么按菜单配、不按斤卖',body:body,bodyRender:true,actions:[{label:'知道了',kind:'primary'}]});
};
/* v775：复制账本测算话术（数字取自当前账本卡，测算口径、非协议承诺） */
A.copyBudget=function(){
  var card=document.querySelector('[data-ledger]');
  if(!card) return;
  var nEl=card.querySelector('[data-role="bd-n"]');
  var n=Math.max(1,Math.min(5,Number(nEl&&nEl.textContent)||3));
  var mode=card.dataset.mode||'season', tier=card.dataset.tier||'A';
  var total=C.subTotalFen(mode,tier,n);                  // 加价后总价（分）
  var perMonth=total/3/n/100, perDay=perMonth/30;
  var fm=perMonth>=100?Math.round(perMonth).toLocaleString('zh-CN'):perMonth.toFixed(1);
  var txt='美好生活·季付尝鲜会员，'+n+' 人家庭一季总价 '+(total/100).toLocaleString('zh-CN')+' 元（三口之家为基准，每增 1 人按协议加价），分摊约 ¥'+fm+'/人/月（约 ¥'+perDay.toFixed(1)+'/人/天）。含约3天配送到家、玩场空间7折、餐食8折、当季采摘等权益；满意后升级年付，按未履行服务期线性折算抵扣季费（季付实付×（90−已用天数）÷90）。数字为测算口径，实际以协议及账单为准。';
  A.copy(txt,'测算话术已复制');
};

/* ---------- 事件委托 ---------- */
/* v66：P0 关键按钮防重复提交。对交易/转化动作统一加锁 + “处理中…”反馈：
   点击后立即 disabled + 文案切换，重复点击直接拦截；同步动作若触发 render 重建 DOM，
   则无需手动恢复（元素已离屏）；未重建（如弹出提示）时在 finally 恢复原状。
   不改动交易内核与各动作自身的幂等键（idempotencyKey / dataset.processing）。 */
var BUSY_ACTS={
  joinActivity:1,submitOrder:1,confirmPay:1,addCart:1,addGoods:1,buyNow:1,
  joinSub:1,upgradeSub:1,bookSpace:1,bookDining:1,toCheckoutDrink:1,toCheckoutBox:1,
  buyCard:1,waitlist:1,payNow:1
};
A.handle=function(e){
  var el=e.target.closest('[data-act]'); if(!el) return;
  var act=el.dataset.act;
  var busy=!!BUSY_ACTS[act], old, hadDis;
  if(busy){
    if(el.dataset.busy) return;
    el.dataset.busy='1'; old=el.textContent; hadDis=!!el.disabled;
    try{ el.textContent='处理中…'; el.disabled=true; }catch(_){}
  }
  try{ handleDispatch(e,el,act); }
  finally{
    if(busy && el.isConnected){ delete el.dataset.busy; el.textContent=old; el.disabled=hadDis; }
  }
};
function handleDispatch(e,el,act){
  switch(act){
    case 'go': A.go(el.dataset.v,{type:el.dataset.type,section:el.dataset.section,id:el.dataset.id}); break;
    case 'back': A.back(); break;
    case 'noop': break;
    case 'step': A.step(el.dataset.key,Number(el.dataset.d)); flashAmount(); break;
    case 'copyaddr': A.copy(C.PICKUP.address,'地址已复制'); break;
    case 'saveReceipt': A.saveReceipt(el); break;
    case 'shareReceipt': A.shareReceipt(el); break;
    case 'addCalendar': A.addCalendar(el); break;
    case 'viewImage': {
      // 收集同一图库容器内的所有图，支持全屏左右翻页；单图则退化为仅一张
      var scope=el.closest('.menu-gallery,.hc-track,.act-poster')||el.parentNode;
      var nodes=scope.querySelectorAll('[data-src]');
      var grp=[];
      Array.prototype.forEach.call(nodes,function(n){ if(n.dataset.src) grp.push({src:n.dataset.src,alt:n.dataset.alt||''}); });
      var gi=Array.prototype.indexOf.call(nodes,el);
      if(grp.length<2) grp=null;
      A.viewImage(el.dataset.src,el.dataset.alt,grp,gi>=0?gi:0);
      break;
    }
    case 'copyOrder': A.copyOrder(el.dataset.no); break;
    case 'addCart': A.addCart(el.dataset.id); break;
    case 'addGoods': A.addGoods(el.dataset.id); break;
    case 'buyNow': A.buyNow(el.dataset.id); break;
    case 'buyBoxNow': A.buyBoxNow(el.dataset.id); break;
    case 'waitlist': A.waitlistBox(el.dataset.id); break;
    case 'setTheme': global.setTheme(el.dataset.v); break;
    case 'copyBudget': A.copyBudget(); break;
    case 'weightNotice': A.weightNotice(); break;
    case 'skipWeek': A.skipWeek(); break;
    case 'unskipWeek': A.unskipWeek(); break;
    case 'cartDel': A.cartDel(el.dataset.key); break;
    case 'cartClear': A.cartClear(); break;
    case 'clearInvalid': A.clearInvalid(); break;
    case 'toCheckoutBox': A.toCheckoutBox(); break;
    case 'joinActivity': A.joinActivity(el.dataset.id); break;
    case 'submitOrder': A.submitOrder(el); break;
    case 'goPay': A.goPay(el.dataset.id); break;
    case 'goCode': A.goCode(el.dataset.id); break;
    case 'cancelPay': A.cancelPay(); break;
    case 'confirmPay': A.confirmPay(el); break;
    case 'cancelOrder': A.cancelOrder(el.dataset.id); break;
    case 'refundOrder': A.refundOrder(el.dataset.id); break;
    case 'refundSubscription': A.refundSubscription(el.dataset.id); break;
    case 'joinSub': A.joinSub(el.dataset.mode,el.dataset.tier,Number(el.dataset.members||3)); break;
    case 'subConsult': global.Views.subConsult(); break;
    case 'upgradeSub': A.upgradeSub(el.dataset.tier); break;
    case 'openLogin': A.openLogin(); break;
    case 'getCode': A.getCode(el); break;
    case 'login': A.login(); break;
    case 'logout': A.logout(); break;
    case 'deleteAccount': A.deleteAccount(); break;
    case 'buyCard': A.buyCard(); break;
    case 'showCardCode': A.showCardCode(el.dataset.id); break;
    case 'legalLink': e.preventDefault(); U.closeAllLayers(); break;
    case 'staffLogin': A.staffLogin(); break;
    case 'staffLogout': A.staffLogout(); break;
    case 'verifyCode': A.verifyCode(); break;
    case 'confirmBenefitVerify': A.confirmBenefitVerify(el); break;
    case 'bookBenefit': A.bookBenefit(el.dataset.key); break;
    case 'zoomBenefitCode': A.zoomBenefitCode(el.dataset.code); break;
    case 'confirmVerify': A.confirmVerify(el); break;
    case 'clearVerify': A.clearVerify(); break;
    /* V2-P0 */
    case 'copyVenue': A.copyVenue(el.dataset.id); break;
    case 'addrTag': A.addrTag(el.dataset.v); break;
    case 'addrLocate': A.addrLocate(); break;
    case 'addrSave': A.addrSave(el); break;
    case 'addrDel': A.addrDel(el.dataset.id); break;
    case 'addrDefault': A.addrDefault(el.dataset.id); break;
    case 'staffEntry': A.staffEntry(); break;
    /* V2-P1 */
    case 'setFulfill': A.setFulfill(el.dataset.v); break;
    case 'pickAddrSheet': A.pickAddrSheet(); break;
    case 'pickAddr': A.pickAddr(el.dataset.id); break;
    case 'goOrder': A.goPay(el.dataset.id); break;
    /* V2-P2 */
    case 'pickDate': A.pickDate(el.dataset.date); break;
    case 'toggleSpaceCal': A.toggleSpaceCal(); break;
    case 'pickSlot': A.pickSlot(el.dataset.idx); break;
    case 'agreeNotice': A.agreeNotice(el.checked); break;
    case 'bookSpace': A.bookSpace(el.dataset.id); break;
    case 'diningPick': A.diningPick(el.dataset.f,el.dataset.v); break;
    case 'bookDining': A.bookDining(el.dataset.id); break;
    case 'drinkStep': A.drinkStep(el.dataset.id,Number(el.dataset.d)); break;
    case 'drinkSet': A.drinkSet(el.dataset.id,el.dataset.f,el.dataset.v); break;
    case 'setServicePoint': A.setServicePoint(el.dataset.v); break;
    case 'toggleCard': A.toggleCard(); break;
    case 'toCheckoutDrink': A.toCheckoutDrink(); break;
    case 'staffMake': A.staffMake(el.dataset.id,el.dataset.phase); break;
    case 'staffDelivered': A.staffDelivered(el.dataset.id); break;
    case 'staffRejected': A.staffRejected(el.dataset.id); break;
    case 'staffServe': A.staffServe(el.dataset.id); break;
    case 'staffSellout': A.staffSellout(el.dataset.id); break;
    case 'staffUnsellout': A.staffUnsellout(el.dataset.id); break;
    case 'staffSpaceToggle': A.staffSpaceToggle(el.dataset.key); break;
  }
}

global.Actions=A;
})(window);
