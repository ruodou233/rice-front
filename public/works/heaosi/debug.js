/* ============================================================
   禾安四季 V1 · debug.js（测试工具，仅 URL 含 debug=1）
   正式构建必须整体移除。存在时间偏移时所有页面显示模拟时间横幅。
   ============================================================ */
(function(global){
'use strict';
var C=global.Core, U=global.UI;
var D={};
function esc(s){return U.esc(s);}
function isDebug(){ return /(?:^|[?&])debug=1(?:&|$)/.test(location.search); }

D.setOffset=function(ms){ C.setOffset(ms); global.render(); };
D.addTime=function(ms){ C.setOffset(C.now()+ms-Date.now()); global.render(); };
D.openSetTime=function(){
  U.sheet({title:'设定模拟时间',body:'<div class="field"><label for="setdt">日期时间（北京时间，须晚于当前）</label><input id="setdt" type="datetime-local"></div><button type="button" class="btn primary block" data-act="dbgSetTime">确定</button>',bodyRender:true,onMount:function(){
    var d=new Date(C.now()+8*3600*1000);
    var v=d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0')+'T'+String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');
    document.getElementById('setdt').value=v;
  }});
};
D.applySetTime=function(){
  var v=document.getElementById('setdt').value; if(!v) return;
  var target=Date.parse(v+':00+08:00');
  if(target<=C.now()){ U.toast('只能设置为晚于当前的时间'); return; }
  C.setOffset(target-Date.now()); U.closeLayer(); global.render();
};
D.runConsistency=function(){
  var res=C.consistency();
  var body='<div>'+res.map(function(r){return '<div class="row"><span class="k">'+r.id+'</span><span class="v" style="color:'+(r.pass?'var(--brand)':'var(--danger)')+'">'+(r.pass?'通过':'未通过')+(r.detail?' · '+esc(r.detail):'')+'</span></div>';}).join('')+'</div>';
  U.dialog({title:'一致性检查 I1–I10',body:body,bodyRender:true,actions:[{label:'关闭'}]});
};
D.resetData=function(){
  U.dialog({title:'恢复默认演示数据',body:'将清空全部账号、订单、购物车、次卡、核销记录，并恢复初始演示数据与真实时间。此操作不可撤销。',destructive:true,actions:[
    {label:'取消'},
    {label:'确认恢复',kind:'danger',onClick:function(){
      C.resetToSeed();
      sessionStorage.removeItem('hasj.v2.uid');
      global.VSTATE.resultId=null;global.VSTATE.checkout=null;global.VSTATE.qty=1;global.VSTATE.cartNotice=[];
      U.toast('已恢复默认演示数据'); location.hash='#/home'; global.render();
    }}
  ]});
};
D.togglePayFail=function(){ global.VSTATE.payFail=!global.VSTATE.payFail; U.toast(global.VSTATE.payFail?'模拟支付失败：开':'模拟支付失败：关'); global.render(); };
D.openStaff=function(){ window.open(location.pathname+'?mode=staff&debug=1#/staff/login','_blank'); };

// 渲染 debug 面板（底部面板）
D.panel=function(){
  var body='<div class="status-line" style="margin-bottom:10px">当前时间：'+C.fmtFullHM(C.now())+(C.isSimulated()?'（模拟时间）':'（真实时间）')+'</div>'+
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+
    '<button class="btn btn-sm" data-act="dbgAdd" data-ms="900000">+15 分钟</button>'+
    '<button class="btn btn-sm" data-act="dbgAdd" data-ms="3600000">+1 小时</button>'+
    '<button class="btn btn-sm" data-act="dbgAdd" data-ms="86400000">+1 天</button>'+
    '<button class="btn btn-sm" data-act="dbgSetTime">设定时间…</button>'+
    '<button class="btn btn-sm" data-act="dbgConsistency">运行一致性检查</button>'+
    '<button class="btn btn-sm" data-act="dbgPayFail">模拟支付失败'+(global.VSTATE.payFail?'（开）':'')+'</button>'+
    '<button class="btn btn-sm" data-act="dbgStaff">打开店员台</button>'+
    '<button class="btn btn-sm danger" data-act="dbgReset">恢复默认演示数据</button>'+
    '</div>';
  U.sheet({title:'测试工具',body:body,bodyRender:true});
};

// 模拟时间横幅（所有页面，含店员端）
D.bannerHTML=function(){ return C.isSimulated()?'<div class="sim-banner">模拟时间：'+C.fmtMDW(C.now())+' '+C.fmtHM(C.now())+'</div>':''; };
// debug FAB
D.fabHTML=function(){ return isDebug()?'<button class="debug-fab" data-act="dbgPanel" aria-label="测试工具">测试</button>':''; };

D.handle=function(e){
  var el=e.target.closest('[data-act]'); if(!el) return;
  var a=el.dataset.act;
  if(a==='dbgPanel'){ D.panel(); }
  else if(a==='dbgAdd'){ D.addTime(Number(el.dataset.ms)); }
  else if(a==='dbgSetTime'){ D.openSetTime(); }
  else if(a==='dbgSetTimeGo'){ D.applySetTime(); }
  else if(a==='dbgConsistency'){ D.runConsistency(); }
  else if(a==='dbgPayFail'){ D.togglePayFail(); }
  else if(a==='dbgStaff'){ D.openStaff(); }
  else if(a==='dbgReset'){ D.resetData(); }
  else return;
  e.stopPropagation();
};
D.isDebug=isDebug;
global.Debug=D;
})(window);
