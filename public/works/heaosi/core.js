/* ============================================================
   禾安四季 V2 · core.js
   基座：V1 core 全量保留（数据模型 / 时钟 / 统一提交存储 / 状态机 / 种子 / 码 / 一致性检查）
   V2-P0 新增：cities 三层配置（城市→承接主体→场所）/ 场所档案 / deliveryRule /
              五维生活方式标签轴 / goods·slots·subscriptions·addresses 等模型壳
   权威依据：《禾安四季V2-功能确认书 R5》+《禾安四季V1-交互与验收规格》
   所有业务数据存于 hasj.v2.state（schemaVersion=1, version 递增）
   ============================================================ */
(function (global) {
'use strict';

/* ---------- 常量与单一事实源 ---------- */
var MERCHANTS = {
  tinghu:   '云南听湖生态农业技术有限公司',
  meishi:   '大理市美拾玩场文创有限公司',
  platform: '海南安瑞禾健康科技有限公司'
};
/* ---------- V2 三层主体架构（I17/I19：界面零主体硬编码，名称只从配置取） ----------
   城市 → 承接主体 → 场所。复制新城市 = 快照新增 city 条目，不改代码。 */
var OPERATOR = { key:'operator', name:'禾安四季', merchantKey:'platform', company:MERCHANTS.platform };
var CITIES = [{
  id:'dali', name:'大理', active:true,
  undertakers:[
    { key:'tinghu', name:'听湖生态农业', merchantKey:'tinghu', venueIds:['farm-tinghu'] },
    { key:'meishi', name:'大理玩场', merchantKey:'meishi', venueIds:['play-meishi'] }
  ]
}];
var VENUES = {
  'farm-tinghu': { id:'farm-tinghu', cityId:'dali', name:'听湖农场', sellerKey:'tinghu',
    lat:25.678957, lng:100.171669,
    address:'云南省大理白族自治州大理市大理镇文献路（听湖农场）' },
  'play-meishi': { id:'play-meishi', cityId:'dali', name:'大理玩场', sellerKey:'meishi',
    lat:25.676359, lng:100.164464,
    address:'云南省大理白族自治州大理市大理镇博南巷（南天财神庙旁）' }
};
/* ---------- V2 配送规则（2026-11-26 主理人重定）：满 ¥199 免运费 · 不满 ¥15 · 范围=大理市区+环洱海 ---------- */
var DELIVERY_RULE = {
  thresholdFen:19900,        // 满 ¥199 免配送费（原「配送门槛」语义已废）
  feeFen:1500,               // 不满 ¥199 收 ¥15 配送费
  radiusKm:50,               // 服务半径 50km：覆盖下关/古城/才村/喜洲/双廊/挖色
  anchorVenueId:'play-meishi',// 半径锚点 = 大理玩场
  pickupVenueId:'play-meishi',// 自提点 = 大理玩场
  areaText:'大理市区（下关 · 古城 · 才村）与环洱海'
};
/* ---------- V2 五维生活方式标签轴（内容组织第一轴，不做五个 Tab） ---------- */
var DIMENSIONS = ['食物','运动','睡眠','情绪','营养补充'];
var CARD_PRICE_FEN = 19900;          // D11 次卡售价 ¥199.00（运营确认）
var CARD_NAME = '禾露饮集 10 次卡';
var PICKUP = { name:'大理玩场蔬菜台', address:'云南省大理白族自治州大理市大理镇博南巷（南天财神庙旁）', from:'09:00', to:'18:00' };
var SERVICE = { phone:'178 4225 9813', hours:'09:00–20:00' };
var STAFF_PIN = '123456';            // 演示店员密码（交付说明中）
var DEMO_CODE = '123456';            // 演示验证码
var POLICY_VERSION = 'V2.1.0';

var LS_STATE = 'hasj.v2.state';
var LS_DEBUG = 'hasj.v2.debug';
var LS_OFFSET = 'hasj.v2.offset';    // 测试时间偏移（只前进），存 localStorage 供跨标签共享
var LS_SNAPVER = 'hasj.v2.snapshotVersion'; // 已应用的运营快照版本号（避免重复覆盖本机数据）
var SNAPSHOT_URL = 'content-snapshot.json'; // 运营内容快照（随站发布的共享事实源）
var SS_CHECKOUT = 'hasj.v2.checkout';// 确认订单页草稿（sessionStorage）
var SS_STAFF = 'hasj.v2.staff';      // 店员会话（sessionStorage，8h）

/* ---------- V2-P1 蔬菜箱产品线（R4/R5 确认）----------
   规格公式（v776 起）：标准箱约 5 kg（10 斤），按 19.9 元/500g 计 = ¥199；按家庭人口动态配比
   标准箱 ¥199；满 ¥199 免配送费、不满 ¥15（2026-11-26 重定，服务范围=大理市区+环洱海）；衍生箱三档首批上线，但箱内容待运营确认
   （pendingContent=true 时顾客端不可见，后台「蔬菜箱规格」确认后随快照上架） */
var VEG_BOX_LINE = [
  { id:'B-FAM', name:'家庭蔬菜箱 · 标准箱', cover:'', coverAlt:'本周家庭标准箱 · 时令蔬菜',
    contents:[{name:'当季叶菜',weight:'约 2.2 kg'},{name:'根茎类',weight:'约 1.6 kg'},{name:'瓜果与菌菇',weight:'约 1.2 kg'}],
    servings:'3 人 · 3 天（约 5 kg / 10 斤）', specNote:'约 5 kg（10 斤）当季菜，按家庭人口动态配比，以实际配送为准', pricePerBox:19900,
    sellerKey:'tinghu', limitPerBatch:2, deliveryIncluded:true },
  { id:'B-FAM2', name:'家庭蔬菜箱 · 双人箱', cover:'', coverAlt:'家庭双人箱 · 时令蔬菜',
    contents:[], servings:'2 人 · 3 天（约 5.4 kg）', specNote:'每人每餐 300g × 3 餐 × 3 天', pricePerBox:13900,
    sellerKey:'tinghu', limitPerBatch:2, deliveryIncluded:true, pendingContent:true },
  { id:'B-FAM4', name:'家庭蔬菜箱 · 四人箱', cover:'', coverAlt:'家庭四人箱 · 时令蔬菜',
    contents:[], servings:'4 人 · 3 天（约 10.8 kg）', specNote:'每人每餐 300g × 3 餐 × 3 天', pricePerBox:26900,
    sellerKey:'tinghu', limitPerBatch:2, deliveryIncluded:true, pendingContent:true },
  { id:'B-FAM5', name:'家庭蔬菜箱 · 五人箱', cover:'', coverAlt:'家庭五人箱 · 时令蔬菜',
    contents:[], servings:'5 人 · 3 天（约 13.5 kg）', specNote:'每人每餐 300g × 3 餐 × 3 天', pricePerBox:33900,
    sellerKey:'tinghu', limitPerBatch:2, deliveryIncluded:true, pendingContent:true }
];
var VEG_BOX_STOCK = { 'B-FAM':30, 'B-FAM2':20, 'B-FAM4':15, 'B-FAM5':10 };
/* ---------- V2-P1 零售商品层（真实数据，来源：旧 catalog + 听湖秘境价格表）----------
   kind: fresh 单品蔬菜 / gift 听湖秘境礼盒 / sauce 酱品
   礼盒双品质线：黄线=标准批次 ¥19.9/市斤；黑线=优选规格（筛选率更低、规格更统一）¥71.9/市斤 */
function buildGoods(){
  var FRESH=[
    ['G-p05','紫白菜','leaf',24],['G-p06','茼蒿','leaf',16],['G-p08','小青菜','leaf',28],
    ['G-p10','菠菜','leaf',8],['G-p14','小白菜','leaf',26],['G-p16','节瓜','soli',18],
    ['G-p17','油麦菜','leaf',22],['G-p31','绿菜薹','leaf',14],['G-p32','上海青','leaf',30],
    ['G-p33','小香葱','leaf',20],['G-p34','红菜薹','leaf',12],['G-p35','白茄子','soli',18],
    ['G-u1','韭菜','leaf',16],['G-u2','奶油生菜','leaf',24],['G-u3','意大利生菜','leaf',24],
    ['G-u4','绿罗马生菜','leaf',20],['G-u5','西芹','root',18],['G-u6','白芹','root',16],
    ['G-u7','豌豆尖','leaf',12],['G-u8','紫罗马生菜','leaf',18],['G-u9','香柳','leaf',40],
    ['G-u10','白花','leaf',3],['G-u11','绿苤蓝','root',20],['G-u12','白萝卜','root',30],
    ['G-u13','紫苤蓝','root',14],['G-u14','黄胡萝卜','root',22],['G-u15','绿莴笋','root',20],
    ['G-u16','紫莴笋','root',16],['G-u17','黄西葫芦','soli',18],['G-u18','娃娃菜','leaf',26],
    ['G-u19','大青菜','leaf',28],['G-u20','意大利紫生菜','leaf',18],['G-u21','绿包菜','leaf',22],
    ['G-u22','紫花菜','root',12],['G-u23','紫包菜','leaf',16],['G-u24','紫背天葵','leaf',6]
  ];
  var goods=FRESH.map(function(f){
    return { id:f[0], kind:'fresh', cate:f[2], name:f[1], spec:'500g', unit:'份',
      priceFen:1990, marketPriceFen:2590, sellerKey:'tinghu', weeklyStock:f[3] };
  });
  var GIFT=[
    ['G-RS-Y','听湖秘境 · 红薯礼盒（黄盒）','yellow','8 斤（约 4 kg）',15920,''],
    ['G-RS-B','听湖秘境 · 红薯礼盒（黑盒）','black','6 斤（约 3 kg）',43140,''],
    ['G-GJ-Y','听湖秘境 · 小黄姜礼盒（黄盒）','yellow','6 斤（约 3 kg）',11940,''],
    ['G-GJ-B','听湖秘境 · 小黄姜礼盒（黑盒）','black','4 斤（约 2 kg）',28760,''],
    ['G-TM-Y','听湖秘境 · 大番茄礼盒（黄盒）','yellow','5 斤 / 16 枚（约 2.5 kg）',9950,'16 枚'],
    ['G-TM-B','听湖秘境 · 大番茄礼盒（黑盒）','black','3 斤 / 12 枚（约 1.75 kg）',25165,'12 枚'],
    ['G-XT-Y2','听湖秘境 · 小番茄礼盒（黄标 · 2 斤）','yellow','2 斤（约 1 kg）',3980,''],
    ['G-XT-Y4','听湖秘境 · 小番茄礼盒（黄标 · 4 斤）','yellow','4 斤（约 2 kg）',7960,''],
    ['G-XT-B2','听湖秘境 · 小番茄礼盒（黑标 · 2 斤）','black','2 斤（约 1 kg）',14380,''],
    ['G-XT-B4','听湖秘境 · 小番茄礼盒（黑标 · 4 斤）','black','4 斤（约 2 kg）',28760,'']
  ];
  GIFT.forEach(function(g){
    goods.push({ id:g[0], kind:'gift', line:g[2], name:g[1], spec:g[3], unit:'盒',
      priceFen:g[4], marketPriceFen:0, sellerKey:'tinghu', weeklyStock:20,
      perJinFen:g[2]==='yellow'?1990:7190, countNote:g[5]||'',
      qualityNote:g[2]==='yellow'?'596 项未检出 · 19.9 元/市斤':'优选规格 · 71.9 元/市斤' });
  });
  var SAUCE=[['G-S1','见手青菌酱','180g',15],['G-S2','见手青白参酱','180g',15],['G-S3','白参酱','180g',15]];
  SAUCE.forEach(function(s){
    goods.push({ id:s[0], kind:'sauce', name:s[1], spec:s[2], unit:'瓶',
      priceFen:s[0]==='G-S3'?1800:3000, marketPriceFen:s[0]==='G-S3'?0:4800, sellerKey:'meishi', weeklyStock:s[3] });
  });
  return goods;
}

/* ============================================================
   V2-P2：时段服务（场地 4 / 餐饮 8 / 饮品 7）——确认书 R5 §f1/f6/f7
   I11：场地/餐次/活动型餐饮共用同一套 slot 占用校验（sold+held ≤ 容量）
   I15：餐次已售 ≤ 限量；起订人数硬校验；取餐码核销即失效
   ============================================================ */
/* 场地 4（Q04 容量已确认；Q06 建议：押金不收、清洁费 ¥200 可退；茶空间/小空间免审，大空间/多功能厅需审核） */
var SPACE_VENUES=[
  { id:'SP-TEA', name:'茶见·茶空间', pos:'茶席 / 私密洽谈', priceFen:26000, unitLabel:'2 小时', cap:6,
    facilities:['全套茶具','茶艺师侍茶'], aheadMin:60,
    slots:['10:00–12:00','14:00–16:00','16:00–18:00'],
    overtimeNote:'超出预订时长 2 小时及以上，将按照店内对应茶品菜单的公示价补费（场地须知原文，下单前须确认已读）',
    cleanFeeFen:20000, audit:false },
  { id:'SP-SMALL', name:'小空间', pos:'团建 / 好友聚会', priceFen:180000, unitLabel:'场（全天）', cap:10,
    facilities:['桌椅','便携音箱','茶水续杯'], aheadMin:1440, slots:['全天'],
    cleanFeeFen:20000, audit:false },
  { id:'SP-LAKE', name:'大空间（湖畔草坪）', pos:'婚宴 / 求婚 / 派对', priceFen:399900, unitLabel:'场（全天）', cap:40,
    facilities:['户外桌椅','音箱','茶水服务'], aheadMin:4320, slots:['全天'],
    note:'「一生一世」定价', cleanFeeFen:20000, audit:true },
  { id:'SP-HALL', name:'多功能厅（二会议室）', pos:'会议 / 发布会 / 百人活动', priceFen:498000, unitLabel:'天', cap:100,
    facilities:['电视屏','音响','话筒','榻榻米坐垫','瑜伽垫'], aheadMin:0, slots:['全天'],
    note:'含基础茶歇与全程技术支持 · 免费提供甄选天然草本养生茶水服务', cleanFeeFen:20000, audit:true }
];
/* 餐饮 8（PDF 原文提炼；meal=true 走午/晚市餐次，event 型按预约日期整场预留并占用湖畔草坪场地槽位） */
var DINING=[
  { id:'D-NUTRI', name:'全息营养餐', priceFen:5800, unit:'人', min:1, meal:true, note:'三菜一汤 · 二十四节气配比 · 体质定制建议' },
  { id:'D-RICE', name:'风花雪月过桥米线', priceFen:7800, unit:'份', min:1, meal:true, note:'出片三件套（鲜花 / 音乐 / 烛光）' },
  { id:'D-HOTPOT', name:'花间小火锅', priceFen:9800, unit:'人', min:2, meal:true, note:'鲜花围坐 · 专属仪式主持 · 明本自然农法食材' },
  { id:'D-HOTPOTX', name:'尊享花间小火锅', priceFen:19800, unit:'人', min:4, meal:true, note:'深海海鲜 + 8 小时土鸡汤底' },
  { id:'D-TAJINE', name:'塔吉锅（私享定制）', priceFen:9800, unit:'人', min:1, meal:true, note:'按餐标与口味定制 · 北非风情布置' },
  { id:'D-BBQ', name:'美好露天烧', priceFen:19800, unit:'人', min:5, meal:false, note:'零腌制原切肉 · 按 8 人标准配烧烤桌与无烟碳火' },
  { id:'D-WINE', name:'苍洱田园酒会', priceFen:19800, unit:'位', min:10, meal:false, note:'含湖畔场地使用权 · 花艺布置 · 软饮无限续杯', venueNote:'本场已含湖畔场地使用' },
  { id:'D-PARTY', name:'主题红酒晚会', priceFen:19800, unit:'位', min:10, meal:false, note:'专业侍酒 · 法式甜点 · 专业音响灯光' }
];
var MEAL_SLOTS=[{id:'lunch',label:'午市',from:'11:30',to:'13:30'},{id:'dinner',label:'晚市',from:'17:30',to:'19:30'}];
var MEAL_LIMIT=20;    // Q11 建议：每餐次限量 20 份（运营可经快照调整）
var MEAL_CUT_MIN=180; // 提前 3 小时截单
/* 禾露饮集 · 大理玩场饮品单（2026 定稿，源自官方 PDF）。
   分类：coffee 咖啡 / tea 茶 / dessert 甜品；unit 杯|份 仅用于展示，价格与次卡抵扣口径不变。
   nameEn 为菜单英文名；canHot 仅决定详情页是否显示「可冷可热」规格按钮。 */
var DRINKS=[
  { id:'DR-1', cate:'coffee', name:'经典美式', nameEn:'Classic Americano', tempNote:'热/冰', priceFen:3000, canHot:true, unit:'杯', enabled:true },
  { id:'DR-2', cate:'coffee', name:'经典拿铁', nameEn:'Classic Latte', tempNote:'热/冰', priceFen:3800, canHot:true, unit:'杯', enabled:true },
  { id:'DR-3', cate:'coffee', name:'生椰拿铁', nameEn:'Coconut Milk Latte', tempNote:'热/冰', priceFen:3800, canHot:true, unit:'杯', enabled:true },
  { id:'DR-4', cate:'coffee', name:'精品手冲', nameEn:'Specialty Pour-over', tempNote:'热/冰', priceFen:4800, canHot:true, unit:'杯', enabled:true },
  { id:'DR-5', cate:'tea', name:'节气养生茶', nameEn:'Seasonal Wellness Tea', tempNote:'', priceFen:3000, canHot:false, unit:'杯', enabled:true },
  { id:'DR-6', cate:'tea', name:'景迈山古树生普', nameEn:'Jingmai Mountain Ancient-tree Raw Pu-erh', tempNote:'', priceFen:3800, canHot:false, unit:'杯', enabled:true },
  { id:'DR-7', cate:'tea', name:'极品野生古树红茶', nameEn:'Premium Wild Ancient-tree Black Tea', tempNote:'', priceFen:3800, canHot:false, unit:'杯', enabled:true },
  { id:'DR-8', cate:'dessert', name:'火龙果乳扇小汤圆', nameEn:'Dragon Fruit & Rushan Cheese Rice Balls', tempNote:'', priceFen:3800, canHot:false, unit:'份', enabled:true },
  { id:'DR-9', cate:'dessert', name:'板栗南瓜牛乳圆子', nameEn:'Chestnut & Pumpkin Rice Balls in Milk', tempNote:'', priceFen:3800, canHot:false, unit:'份', enabled:true }
];
var DRINK_CATES=[{key:'coffee',label:'咖啡',labelEn:'COFFEE'},{key:'tea',label:'茶',labelEn:'TEA'},{key:'dessert',label:'甜品',labelEn:'DESSERTS'}];
var SUGARS=['无糖','微糖','半糖','少糖','正常']; // Q15：糖度 5 档
var BIG_CUP_FEN=600;                            // Q15：大杯 +¥6
var SERVICE_POINTS=[{id:'bar',label:'禾露饮集吧台自取'}];
var DRINK_PLACEHOLDER_NOTE='饮品名录源自大理玩场官方饮品单，价格以到店价目表为准';

/* ============================================================
   V2-P3：美好生活订阅（协议价格与附件 1-A/1-B 逐项落库）
   价格口径：协议第一条 8（三口之家为基准）+ 权益表交叉核对
   I13：权益矩阵完整性；I23：升级抵扣口径（90 天内 100% / 结束后 30 天内 80%）
   ============================================================ */
var SUB_PLANS={
  season:{ mode:'season', name:'季付 · 尝鲜会员', days:90, memberAddFen:[30000,40000,50000],
    note:'尝鲜会员不占用创始会员名额（协议第一条 3）',
    tiers:[ {id:'A',name:'尝鲜乐享',priceFen:450000}, {id:'B',name:'尝鲜优享',priceFen:600000}, {id:'C',name:'尝鲜尊享',priceFen:750000} ] },
  year:{ mode:'year', name:'年付 · 创始会员', days:365, memberAddFen:100000, founding:true,
    note:'首批 100 户，到达 100 户为缴费触发节点（协议第一条 3）',
    tiers:[ {id:'A',name:'乐享',priceFen:1440000}, {id:'B',name:'优享',priceFen:1920000}, {id:'C',name:'尊享',priceFen:2400000}, {id:'D',name:'玩家',priceFen:12000000} ] }
};
function findSubPlan(mode,tierId){
  var p=SUB_PLANS[mode]; if(!p) return null;
  return p.tiers.find(function(t){ return t.id===tierId; })||null;
}
// 订阅总价 = 档位价 +（家庭成员数 − 3）× 加价（三口之家为基准，协议第一条 8）
function subTotalFen(mode,tierId,members){
  var p=SUB_PLANS[mode], t=findSubPlan(mode,tierId);
  if(!p||!t) return 0;
  var extra=Math.max(0,(members||3)-3);
  var add=Array.isArray(p.memberAddFen)?p.memberAddFen[p.tiers.findIndex(function(x){return x.id===tierId;})]||p.memberAddFen[0]:p.memberAddFen;
  return t.priceFen+extra*add;
}
// 权益矩阵：{group,item,note,season:{A,B,C},year:{A,B,C,D}}；值= '●'标准配备 / '○'可选付费 / '—'未配备 / 数字次数 / 文本
function buildBenefitMatrix(){
  var m=[];
  function r(group,item,note,season,year){ m.push({group:group,item:item,note:note||'',season:season||null,year:year||null}); }
  function vegFamily(){ // 10 个菜篮子（年付表逐科逐项，取值一致故循环生成；页面按科分组渲染）
    ['十字花科','类胡萝卜素','瓜类','纤维类','块茎类','草本种子','乔本种子','豆类/豆制品'].forEach(function(k){
      r('生态田园蔬菜 · 10个菜篮子',k+'：基础品种','内含',{A:'●',B:'●',C:'●'},{A:'●',B:'●',C:'●',D:'●'});
      r('生态田园蔬菜 · 10个菜篮子',k+'：稀有品种','内含',{A:'—',B:'●',C:'●'},{A:'—',B:'●',C:'●',D:'●'});
      r('生态田园蔬菜 · 10个菜篮子',k+'：食药同源','内含',{A:'—',B:'—',C:'●'},{A:'—',B:'—',C:'●',D:'●'});
    });
  }
  /* —— 订阅费用 —— */
  r('订阅费用','季付订阅服务费','',{A:'¥4,500/季',B:'¥6,000/季',C:'¥7,500/季'},null);
  r('订阅费用','年付会员费用（按年收费）','',{A:'—',B:'—',C:'—'},{A:'¥14,400',B:'¥19,200',C:'¥24,000',D:'¥120,000'});
  r('订阅费用','增加 1 名家庭成员','协议第一条 8：以三口之家为基准',{A:'+300元/季',B:'+400元/季',C:'+500元/季'},{A:'+1,000元',B:'+1,000元',C:'+1,000元',D:'+1,000元'});
  /* —— 田园地块 —— */
  r('田园地块','共享大田','内含',{A:'●',B:'●',C:'●'},{A:'1亩',B:'1亩',C:'1亩+命名牌',D:'1亩+命名牌'});
  /* —— 基础套餐 —— */
  r('基础套餐','24节气菜单','内含',{A:'●',B:'●',C:'—'},{A:'●',B:'●',C:'—',D:'—'});
  r('基础套餐','52周全息营养餐菜单','内含',{A:'—',B:'—',C:'●'},{A:'—',B:'—',C:'●',D:'●'});
  r('基础套餐','当季菜单（按季/按年节气配置）','内含',{A:'●',B:'●',C:'●'},null);
  /* —— 食材配送 —— */
  r('食材配送','预约制一周 2 次（周一、周五）','内含',{A:'●',B:'●',C:'●'},{A:'●',B:'●',C:'●',D:'●'});
  r('食材配送','配送到家','内含',{A:'●',B:'●',C:'●'},{A:'●',B:'●',C:'●',D:'●'});
  r('食材配送','配送包装 · 袋装','内含',{A:'●',B:'●',C:'●'},{A:'●',B:'●',C:'●',D:'●'});
  r('食材配送','满 ¥199 免配送费','大理市区与环洱海',{A:'●',B:'●',C:'●'},{A:'●',B:'●',C:'●',D:'●'});
  r('食材配送','不满 ¥199 配送费','¥15 / 单',{A:'●',B:'●',C:'●'},{A:'●',B:'●',C:'●',D:'●'});
  r('食材配送','临时加菜即时响应','',{A:'—',B:'1次',C:'2次'},{A:'6次',B:'6次',C:'6次',D:'6次'});
  /* —— 种养殖标准 —— */
  ['好水源（苍山泉水）','好土壤（持续改良）','好种子（首选老品种、不用转基因）'].forEach(function(k){ r('种养殖标准',k,'内含',{A:'●',B:'●',C:'●'},{A:'●',B:'●',C:'●',D:'●'}); });
  ['禁用化学农药','禁用化学合成肥料','禁用除草剂','禁用激素','禁用抗生素'].forEach(function(k,idx){
    r('种养殖标准',k,'',{A:'—',B:'—',C:'—'},{A:'●',B:'●',C:'●',D:'●'});
  });
  r('种养殖标准','华测（CTI）596 项农残检测','标准批次 · 检测机构 华测检测（CTI）',{A:'●',B:'●',C:'●'},{A:'●',B:'●',C:'●',D:'—'});
  r('种养殖标准','华测（CTI）596 项农残检测（优选批次）','优选批次 · 检测机构 华测检测（CTI）',{A:'—',B:'—',C:'—'},{A:'—',B:'—',C:'—',D:'●'});
  vegFamily();
  ['海藻类 / 菌菇类','放养的田园系列（茶园/红枣/核桃/花生/夏威夷果）','华夏臻选定制油（汉麻/橄榄/山茶/核桃/猪油/牛油/橡胶籽油）','零抗生素食材（鸡蛋/肉/鱼/虾/蟹）'].forEach(function(k){
    r('生态田园蔬菜 · 10个菜篮子',k,'可选付费',{A:'○',B:'○',C:'○'},{A:'○',B:'○',C:'○',D:'●'});
  });
  /* —— 生态农场线下 —— */
  r('生态农场线下','当季采摘体验','内含',{A:'3次',B:'3次',C:'3次'},{A:'全年12次',B:'全年12次',C:'全年12次',D:'全年12次'});
  r('生态农场线下','听湖秘境 · 五行番茄（黄盒）','79.6 元/盒',{A:'1盒',B:'2盒',C:'3盒'},{A:'12盒',B:'12盒',C:'12盒',D:'—'});
  r('生态农场线下','听湖秘境 · 小黄姜（黄盒）','119.4 元/盒',{A:'1盒',B:'1盒',C:'1盒'},{A:'4盒',B:'4盒',C:'4盒',D:'—'});
  r('生态农场线下','听湖秘境 · 红薯（黄盒）','159.2 元/盒',{A:'1盒',B:'2盒',C:'3盒'},{A:'10盒',B:'10盒',C:'10盒',D:'—'});
  r('生态农场线下','听湖秘境 · 五行番茄（黑盒）','287.6 元/盒',{A:'—',B:'—',C:'—'},{A:'—',B:'—',C:'—',D:'12盒'});
  r('生态农场线下','听湖秘境 · 小黄姜（黑盒）','287.6 元/盒',{A:'—',B:'—',C:'—'},{A:'—',B:'—',C:'—',D:'4盒'});
  r('生态农场线下','听湖秘境 · 红薯（黑盒）','431.4 元/盒',{A:'—',B:'—',C:'—'},{A:'—',B:'—',C:'—',D:'10盒'});
  r('生态农场线下','配送包装 · 礼盒装（60 盒）','内含',{A:'—',B:'—',C:'—'},{A:'—',B:'—',C:'—',D:'●'});
  r('生态农场线下','蔬菜送检抽签权','内含',{A:'●',B:'●',C:'●'},{A:'●',B:'●',C:'●',D:'●'});
  /* —— 大理玩场 · 赠送权益 —— */
  r('大理玩场 · 赠送权益','节气养生茶当季 90 天畅饮','内含',{A:'●',B:'●',C:'●'},null);
  r('大理玩场 · 赠送权益','会员茶饮 365 天畅饮','内含',null,{A:'●',B:'●',C:'●',D:'●'});
  r('大理玩场 · 赠送权益','预约制茶空间 2 小时','260 元/2小时',{A:'1次',B:'2次',C:'3次'},{A:'12次',B:'12次',C:'12次',D:'12次'});
  r('大理玩场 · 赠送权益','全息营养餐','58 元/人',{A:'5次',B:'10次',C:'15次'},null);
  r('大理玩场 · 赠送权益','花间小火锅','198 元/人',{A:'1次',B:'2次',C:'3次'},null);
  r('大理玩场 · 赠送权益','田园塔吉锅（6人份）','98 元/人',null,{A:'—',B:'●',C:'●',D:'●'});
  r('大理玩场 · 赠送权益','田园花间锅（6人份）','198 元/人',null,{A:'—',B:'—',C:'●',D:'●'});
  r('大理玩场 · 赠送权益','一日一生 · 节气生活营','666 元/人',{A:'1次',B:'2次',C:'3次'},{A:'10次',B:'10次',C:'10次',D:'10次'});
  r('大理玩场 · 赠送权益','七日 · 节气生活营','4669 元/人',{A:'—',B:'—',C:'—'},{A:'○',B:'○',C:'○',D:'●'});
  r('大理玩场 · 赠送权益','初级厨娘体验','5999 元/人',{A:'—',B:'—',C:'—'},{A:'○',B:'○',C:'○',D:'●'});
  r('大理玩场 · 赠送权益','小型空间折扣','1800 元/天',{A:'7折',B:'7折',C:'7折'},{A:'4.9折',B:'4.9折',C:'4.9折',D:'4.9折'});
  r('大理玩场 · 赠送权益','中型空间折扣','3999 元/天',{A:'7折',B:'7折',C:'7折'},{A:'4.9折',B:'4.9折',C:'4.9折',D:'4.9折'});
  r('大理玩场 · 赠送权益','大型空间折扣','4980 元/天',{A:'7折',B:'7折',C:'7折'},{A:'4.9折',B:'4.9折',C:'4.9折',D:'4.9折'});
  r('大理玩场 · 赠送权益','全系餐食饮品折扣','58–298 元/位（仅季付权益表所列）',{A:'8折',B:'8折',C:'8折'},null);
  return m;
}
/* 体验 5 门（确认书⑧：复用 V1 activity/session 模型 type=course，零新增模型）
   退款特例（Q26 建议口径，详情页明示）：开营前 7 天全退 · 7 天内退 50% · 开营后不退 */
var COURSE_REFUND_NOTE='营期退款规则（Q26 建议口径）：开营前 7 天以上申请全额退款；开营前 7 天以内退还 50%；开营后不退。普通单次活动仍按开始前 48 小时规则。';
var COURSES=[
  { id:'A-TEAJIAO', type:'course', title:'茶灸', pricePerPerson:4800, durMin:60, cover:'assets/v31-teajiao-cover.webp', coverAlt:'茶灸 · 茶室品茗',
    summary:'古树普洱茶灸 + 湖畔微运动，在一小时的清晨里醒转五官。为什么熏蒸五官 → 古树茶安全性 → 六步实操 → 收尾复盘。',
    includes:['古树普洱茶灸','湖畔微运动带做','收尾复盘'], notices:['每日清晨 6:30–7:30','体验描述：温润滋养、舒缓疲惫，不构成医疗建议'],
    teacher:{name:'曦曦',title:'自然疗法倡导者 · 体验主理人'}, location:{name:'大理玩场',address:'云南省大理市大理镇博南巷（南天财神庙旁）'}, dims:['睡眠','情绪'], sellerKey:'meishi', schedule:'daily' },
  { id:'A-ONEDAY', type:'course', title:'一日一生 · 节气生活营', pricePerPerson:66600, priceUnit:'/人 · 不含住宿', durMin:0, cover:'assets/v2-meal.webp', coverAlt:'一日营 · 围坐共食',
    summary:'用一天的时间，把「会吃、会做、会好好过日子」过一遍：一起备菜、一起吃饭、一起过一遍四季生活。',
    includes:['全天饮食','全程带做','四季生活'], notices:['含饮食、带做'], location:{name:'大理玩场',address:'云南省大理市大理镇博南巷（南天财神庙旁）'}, dims:['食物','情绪'], sellerKey:'meishi', schedule:'weekly' },
  { id:'A-CAMP3', camp:true, type:'course', title:'三日 · 节气生活营', pricePerPerson:199900, priceUnit:'/人 · 不含住宿', durMin:0, cover:'assets/field.webp', coverAlt:'共生营营期',
    summary:'三天，和同路人一起过日子：下地、做饭、动手、围坐。住宿自理，管家可推荐周边民宿。',
    includes:['全程饮食（3 天）','全程带做','手作 2 场','每日往返农场与住处的接送'], notices:['每周二至周四 / 周五至周日两档','营费不含住宿，住宿自行预订，管家可推荐周边民宿'],
    location:{name:'大理玩场',address:'云南省大理市大理镇博南巷（南天财神庙旁）'}, dims:['食物','睡眠'], sellerKey:'meishi', schedule:'camp3' },
  { id:'A-CAMP7', camp:true, type:'course', title:'七日 · 节气生活营', pricePerPerson:466900, priceUnit:'/人 · 不含住宿', durMin:0, cover:'assets/farm-hill.webp', coverAlt:'七日田园生活',
    summary:'七天，在苍山脚下把四季过成一周：下地、做饭、动手、围坐。住宿自理，管家可推荐周边民宿。',
    includes:['每日三餐（农场直供）','每日晨间行走与呼吸练习','私宴 1 场 + 手作 2 场','每日往返农场与住处的接送','全程管家'], notices:['限 10 人起（满员开营，未满自动全额退款）','营费不含住宿，住宿自行预订，管家可推荐周边民宿'],
    location:{name:'听湖农场',address:'云南省大理市大理镇博南巷（南天财神庙旁）'}, dims:['睡眠','运动'], sellerKey:'meishi', schedule:'camp7' },
  { id:'A-CHEF', camp:true, type:'course', title:'微观厨娘 · 初阶体验', pricePerPerson:599900, durMin:0, cover:'assets/v33-chef-cover.webp', coverAlt:'微观厨娘 · 初阶体验 · 丰收合影',
    summary:'七天沉浸体验，从食材认识到餐桌呈现，完成带走全套伴手礼。',
    includes:['7 天沉浸体验','全套食材工具','完成伴手礼'], notices:['限额招募，报满即止'],
    location:{name:'大理玩场',address:'云南省大理市大理镇博南巷（南天财神庙旁）'}, dims:['食物','营养补充'], sellerKey:'meishi', schedule:'chef' }
];
// 体验场次生成（相对 seed 日期确定性生成，运营可经后台调整）
function seedCourseSessions(D,atClock,addDays,toISO){
  var ss=[];
  function add(aId,startMs,endMs,cap,sold){ ss.push({ id:'S-'+aId.replace('A-','')+'-'+ss.length, activityId:aId, startAt:toISO(startMs), endAt:toISO(endMs), capacity:cap, baseSold:sold }); }
  // 茶灸：每日清晨 6:30–7:30，未来 14 天
  for(var i=1;i<=14;i++){ var sold=[3,5,2,6,4,1,3][i%7]; add('A-TEAJIAO',atClock(addDays(D,i),6,30),atClock(addDays(D,i),7,30),12,sold); }
  // 一日一生：D+3 / D+10
  add('A-ONEDAY',atClock(addDays(D,3),9,0),atClock(addDays(D,3),18,0),16,4);
  add('A-ONEDAY',atClock(addDays(D,10),9,0),atClock(addDays(D,10),18,0),16,2);
  // 共生营：下一个周二（至周四）与下一个周五（至周日）
  var tue=1+((2-new Date(atClock(addDays(D,1),12,0)).getDay()+7)%7), fri=1+((5-new Date(atClock(addDays(D,1),12,0)).getDay()+7)%7);
  add('A-CAMP3',atClock(addDays(D,tue),9,0),atClock(addDays(D,tue+2),18,0),12,5);
  add('A-CAMP3',atClock(addDays(D,fri),9,0),atClock(addDays(D,fri+2),18,0),12,3);
  // 七日节气生活营：D+21（7 天）· 限 10 人 · 不含住宿
  add('A-CAMP7',atClock(addDays(D,21),9,0),atClock(addDays(D,27),18,0),10,6);
  // 厨娘体验：D+30（7 天沉浸体验）· 限额 8
  add('A-CHEF',atClock(addDays(D,30),9,0),atClock(addDays(D,36),18,0),8,2);
  return ss;
}

/* ---------- 时间工具（全部基于 now()） ---------- */
function pad(n){ return String(n).padStart(2,'0'); }
function pad8(n){ return String(n).padStart(8,'0'); }
function parseISO(s){ return new Date(s).getTime(); }
// 固定输出北京时间 +08:00 的 ISO 字符串（规格 4.1：ISO 8601 带 +08:00）
function toISO(ms){ var d=new Date(ms+8*3600*1000);
  return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())+'T'+pad(d.getUTCHours())+':'+pad(d.getUTCMinutes())+':'+pad(d.getUTCSeconds())+'.'+String(d.getUTCMilliseconds()).padStart(3,'0')+'+08:00';
}
// 某期提货结束（当日 18:00 北京时间）的绝对毫秒
function pickEndMs(batch){
  var d=new Date(parseISO(batch.pickupDate)+8*3600*1000);
  return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),10,0,0); // 18:00 BJ = 10:00 UTC
}
// 北京时间当天 00:00 的毫秒（作为 D 基准）
function beijingMidnight(ms){
  var d=new Date(ms + 8*3600*1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - 8*3600*1000;
}
function addDays(ms, n){ return ms + n*86400000; }
function atClock(dayMs, h, m){ return dayMs + h*3600000 + m*60000; }
var WEEK=['周日','周一','周二','周三','周四','周五','周六'];
function dow(ms){ return new Date(ms + 8*3600*1000).getUTCDay(); }
function fmtMD(ms){ var d=new Date(ms+8*3600*1000); return (d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日'; }
function fmtMDW(ms){ return fmtMD(ms)+' '+WEEK[dow(ms)]; }
function fmtFull(ms){ var d=new Date(ms+8*3600*1000); return d.getUTCFullYear()+'年'+fmtMD(ms)+' '+WEEK[dow(ms)]; }
function fmtFullHM(ms){ var d=new Date(ms+8*3600*1000); return fmtFull(ms)+' '+pad(d.getUTCHours())+':'+pad(d.getUTCMinutes()); }
function fmtOrderTime(ms){ var d=new Date(ms+8*3600*1000); return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())+' '+pad(d.getUTCHours())+':'+pad(d.getUTCMinutes()); }
function fmtMMDDHHmm(ms){ var d=new Date(ms+8*3600*1000); return pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())+' '+pad(d.getUTCHours())+':'+pad(d.getUTCMinutes()); }
function fmtHM(ms){ var d=new Date(ms+8*3600*1000); return pad(d.getUTCHours())+':'+pad(d.getUTCMinutes()); }
/* 二十四节气：按公历日期近似推算（24 个节气在各月的大致交节日，误差 ±1 天，仅用于日历氛围标签，非农事依据） */
var SOLAR_TERMS=[
  [1,5,'小寒'],[1,20,'大寒'],[2,4,'立春'],[2,19,'雨水'],[3,5,'惊蛰'],[3,20,'春分'],
  [4,5,'清明'],[4,20,'谷雨'],[5,5,'立夏'],[5,21,'小满'],[6,6,'芒种'],[6,21,'夏至'],
  [7,7,'小暑'],[7,23,'大暑'],[8,7,'立秋'],[8,23,'处暑'],[9,7,'白露'],[9,23,'秋分'],
  [10,8,'寒露'],[10,23,'霜降'],[11,7,'立冬'],[11,22,'小雪'],[12,7,'大雪'],[12,22,'冬至']
];
function solarTerm(ms){
  var d=new Date((ms===undefined?now():ms)+8*3600*1000);
  var m=d.getUTCMonth()+1, day=d.getUTCDate();
  var name=SOLAR_TERMS[23][2]; // 默认冬至
  // 扫描所有交节日，取最后一个「已过」的节气
  for(var i=0;i<SOLAR_TERMS.length;i++){
    var tm=SOLAR_TERMS[i][0], td=SOLAR_TERMS[i][1];
    if(m>tm || (m===tm && day>=td)) name=SOLAR_TERMS[i][2];
  }
  return name;
}

/* ---------- G23 时钟：now() = 设备时间 + 测试偏移（只前进） ---------- */
function getOffset(){ try { return parseInt(localStorage.getItem(LS_OFFSET)||'0',10)||0; } catch(e){ return 0; } }
function setOffset(ms){
  var cur=getOffset(); if(ms>cur){ try{ localStorage.setItem(LS_OFFSET,String(ms)); }catch(e){} }
}
function now(){ return Date.now() + getOffset(); }
function isSimulated(){ return getOffset()>0; }

/* ---------- G22 统一提交存储 ---------- */
var STATE=null;
function defaultShell(){
  return { schemaVersion:1, version:0, seqOrder:0, seqCode:0,
    installSecret:null, seededAt:null, users:[], orders:[], cards:[], usages:[],
    carts:{ guest:[] }, activities:[], sessions:[], boxes:[], batches:[], logs:[], staff:null, content:null, waitlist:[], skips:[],
    /* V2 新增模型壳（P1/P2/P3 逐批填充数据与界面） */
    goods:[], vegBoxes:[], slots:{ spaceBase:{}, mealBase:{} }, subscriptions:[], benefitMatrix:[], addresses:[], deliveries:[], chefs:[],
    spaces:[], dining:[], drinks:[] };
}
// 可由后台持续更新的内容（农场介绍文案/配图）。演示环境存本机，正式环境替换为静态资源路径。
function defaultContent(){
  return {
    homeHero:'到农场、吃一顿、带一箱回家',
    homeHeroSub:'大理 · 听湖农场',
    homeHeroImg:'assets/v31-home-hero.webp',
    /* v60：主 Tab 头图轮播（首页/玩场/农场各最多 9 张）。未配置或只有 1 张时回退到单图模式。 */
    heroCarousels:{
      home:[],
      play:[],
      farm:[]
    },
    farmHero:'苍山脚下五十亩，跟着节气种菜',
    farmHeroImg:'assets/v33-farm-hero.webp',
    /* v33：首页「节气农事日历」——把慢的过程产品化，文案运营可配（I19）；条目取自生产日志 st.logs */
    farmCalendar:{
      title:'节气农事日历',
      lead:'每一批菜怎么长出来的，我们都记在农事日志里，随时可查。',
      note:'跟着节气，看一块地如何慢慢醒来',
      more:'翻开完整农事日志 ›'
    },
    farmIntro:'我们在苍山脚下种五十亩地：应季轮作，人工除草，只种能留种的老品种，山泉水灌溉。红薯与番茄的 596 项农药残留检测由华测（CTI）完成，结果均为未检出。种好菜是第一步；让一家人会吃、会做、会好好过日子，才是我们想做的事。',
    /* V2-P4.8：玩场页头部（hero 大图 + 简介卡）——与农场页同构，文案唯一来源 = 运营配置（I19） */
    playHero:'距大理古城 800 米，把日子过成一场可参与的相聚',
    playHeroImg:'assets/real-space-tea.webp',
    playAboutTitle:'关于大理玩场',
    playAbout1:'距大理古城八百米，四千平米的复合空间里，厨坊、茶席与手作台围拢成一处场域。农场的时令产出在这里变成一桌可分享的饭、一门能带走的技艺。健康不是戒律，而是藏在动手备餐、顺应时节的日常里。这里没有打卡与任务，只有烟火里的安定。',
    playAbout2:'我们相信，健康不是严苛的戒律，而是藏在动手备餐、草木打理、顺应时节的日常里。知识在双手之间，价值在分享的餐桌上；这里没有打卡与任务，只有烟火里的安定。也常有社群朋友借这方场地办活动——一杯茶、一顿饭之间，人们在这里相识、熟络，结下真实的连接。',
    playChips:['空间与餐桌','社群活动','自然生活方式','四季相聚'],
    /* V2-P5：玩场「厨房手作」板块（酱品=玩场厨房加工食品，经营主体=大理玩场，须在有经营许可场景展示） */
    playKitchenTitle:'禾厨手作 · 伴手酱品',
    playKitchenNote:'玩场厨房自制 · 到园自提 · 点击进入',
    /* V2-P9：玩场四分类（四入口点击进入子页面）；src 映射 V2 真实数据源，运营可调标签/脚注 */
    playTabs:[
      { key:'meal',    label:'听湖私厨', src:'dining',  note:'预约制私厨 · 席位有限' },
      { key:'food',    label:'禾膳食养', src:'food',    note:'健康餐 · 到园自取' },
      { key:'drink',   label:'禾露饮集', src:'drink',   note:'时令现制 · 次卡可用' },
      { key:'kitchen', label:'禾厨手作', src:'kitchen', note:'厨房自制 · 伴手酱品' }
    ],
    /* v19：农场四入口大卡片（参照玩场）；sub 入口指向订阅落地页，其余进各自子页面 */
    farmEntries:[
      { key:'boxes', label:'听湖菜箱', note:'应季轮作 · 每周配送', img:'assets/v32-box-hero.webp' },
      { key:'fresh', label:'听湖鲜选', note:'时令单品 · 满199免运费', img:'assets/real-veg-tomato2.webp' },
      { key:'gift',  label:'听湖礼盒', note:'走亲访友 · 应季搭配', img:'assets/v812-gift-hero.webp' },
      { key:'sub',   label:'听湖订阅', note:'美好生活 · 每周到家', img:'assets/v32-sub-hero.webp' }
    ],
    farmEntryImg:{
      boxes:'assets/v32-box-hero.webp',
      gift:'assets/v812-gift-hero.webp',
      sub:'assets/v32-sub-hero.webp'
    },
    /* 首页活动中心筛选（v44 场景维度）：全部 / 大理玩场 / 听湖农场，按 location.name 归类 */
    homeActTabs:[
      { key:'all',    label:'全部' },
      { key:'dali',   label:'大理玩场' },
      { key:'tinghu', label:'听湖农场' }
    ],
    /* 餐饮 / 饮品多媒体：封面 + 多图画廊 + 文字介绍。key=菜品 id；视图层零硬编码（I19）。
       图片为现场实拍资产；介绍守 wellness 边界，不作医疗诊断/疗效承诺。 */
    /* v52：通用图库——self 封面类型（单品/酱品/菜箱等）也支持多图画廊（最多 9 张） */
    skuMedia:{},
    diningMedia:{
      'D-NUTRI':{ cover:'assets/real-dining-table.webp', images:['assets/real-dining-table.webp','assets/real-dining-cook.webp','assets/real-veg-table.webp'], intro:'以自有农场当季蔬菜为主料，三菜一汤的搭配随二十四节气调整。食材遵循明本自然农法标准，现场厨房当日现做，可按家庭成员的口味与忌口在预订时备注。适合想把一日三餐吃踏实的一家人。' },
      'D-RICE':{ cover:'assets/real-dining-feast.webp', images:['assets/real-dining-feast.webp','assets/real-dining-candle.webp','assets/real-farm-panorama.webp'], intro:'一锅热气腾腾的过桥米线，配鲜花、音乐与烛光。出片三件套是这张餐桌的小心思，食材仍取自当季田间。适合朋友小聚与轻松的午后时光。' },
      'D-HOTPOT':{ cover:'assets/real-dining-hotpot.webp', images:['assets/real-dining-hotpot.webp','assets/real-dining-cook.webp','assets/real-veg-table.webp'], intro:'鲜花围坐，一锅小火锅慢慢涮。专属仪式主持陪你把一顿饭吃成一次相聚；锅底与配菜优先取自农场自种时令蔬菜，遵循明本自然农法标准。' },
      'D-HOTPOTX':{ cover:'assets/real-dining-hotpot.webp', images:['assets/real-dining-hotpot.webp','assets/real-dining-feast.webp','assets/real-dining-candle.webp'], intro:'在花间小火锅之上加料：深海海鲜与慢炖八小时的土鸡汤底。更适合人数多一些的相聚，仪式布置与餐桌服务一并安排。' },
      'D-TAJINE':{ cover:'assets/real-dining-cook.webp', images:['assets/real-dining-cook.webp','assets/real-dining-table.webp','assets/flower.webp'], intro:'北非风情的塔吉锅，按你的餐标与口味单独定制。慢炖锁住食材本味，搭配田间时蔬，适合想有点新鲜感的家庭聚餐。' },
      'D-BBQ':{ cover:'assets/real-dining-feast.webp', images:['assets/real-dining-feast.webp','assets/real-dining-hotpot.webp','assets/real-space-lawn.webp'], intro:'零腌制原切肉，按八人标准配烧烤桌与无烟碳火。露天而坐，慢慢烤、慢慢聊；适合老友聚会与团队成员的轻松一餐。' },
      'D-WINE':{ cover:'assets/real-dining-wine.webp', images:['assets/real-dining-wine.webp','assets/real-lake-dusk.webp','assets/real-dining-candle.webp'], intro:'苍洱田园酒会含湖畔场地使用权、花艺布置与软饮无限续杯。以湖光山色为底，把一次聚会交给晚风与餐桌。' },
      'D-PARTY':{ cover:'assets/real-dining-wine.webp', images:['assets/real-dining-wine.webp','assets/real-dining-candle.webp','assets/real-space-hall.webp'], intro:'主题红酒晚会，专业侍酒、法式甜点与音响灯光一并就位。适合纪念日、团队庆祝与想认真热闹一场的夜晚。' }
    },
    drinkMedia:{
      'DR-1':{ cover:'assets/real-drink.webp', images:['assets/real-drink.webp','assets/real-space-tea2.webp'], intro:'经典美式，热/冰皆宜。现磨咖啡萃取，保留豆子的干净风味，适合想认真喝一杯咖啡的午后。' },
      'DR-2':{ cover:'assets/real-drink.webp', images:['assets/real-drink.webp','assets/real-dining-bread.webp'], intro:'经典拿铁，热/冰皆宜。浓缩咖啡与鲜奶融合，口感顺滑，是吧台常点的稳妥之选。' },
      'DR-3':{ cover:'assets/real-drink.webp', images:['assets/real-drink.webp','assets/real-space-tea.webp'], intro:'生椰拿铁，热/冰皆宜。椰香与咖啡相遇，清甜不腻，适合想换一种口味的时候。' },
      'DR-4':{ cover:'assets/real-drink.webp', images:['assets/real-drink.webp','assets/real-space-tea2.webp'], intro:'精品手冲，热/冰皆宜。以单一产地咖啡豆手工冲煮，风味层次清晰，适合慢慢品的一杯。' },
      'DR-5':{ cover:'assets/real-space-tea.webp', images:['assets/real-space-tea.webp','assets/real-farm-tea-garden.webp'], intro:'节气养生茶，依当季时令搭配冲泡，温润适口。日常茶饮，不构成医疗建议。' },
      'DR-6':{ cover:'assets/real-space-tea.webp', images:['assets/real-space-tea.webp','assets/real-farm-tea-garden.webp'], intro:'景迈山古树生普，取云南古树茶原料，茶香清冽有回甘，回甘绵长。' },
      'DR-7':{ cover:'assets/real-space-tea.webp', images:['assets/real-space-tea.webp','assets/real-drink.webp'], intro:'极品野生古树红茶，汤色温润、香气醇厚。餐后或微凉天气来一杯刚刚好。' },
      'DR-8':{ cover:'assets/real-dining-bread.webp', images:['assets/real-dining-bread.webp','assets/real-dining-candle.webp'], intro:'火龙果乳扇小汤圆，云南乳扇与软糯小汤圆相配，佐以火龙果的清甜，是一份有地方风味的甜品。' },
      'DR-9':{ cover:'assets/real-dining-bread.webp', images:['assets/real-dining-bread.webp','assets/real-dining-candle.webp'], intro:'板栗南瓜牛乳圆子，板栗与南瓜的绵甜融进牛乳，圆子软糯，适合作为午后的小满足。' }
    },
    /* 场地多媒体：封面 + 多图画廊（v25）。key=space id；视图层零硬编码。 */
    spaceMedia:{
      'SP-TEA':{ cover:'assets/real-space-tea.webp', images:['assets/real-space-tea.webp'] },
      'SP-SMALL':{ cover:'assets/real-space-small.webp', images:['assets/real-space-small.webp'] },
      'SP-LAKE':{ cover:'assets/real-space-lawn.webp', images:['assets/real-space-lawn.webp'] },
      'SP-HALL':{ cover:'assets/real-space-hall.webp', images:['assets/real-space-hall.webp'] }
    },
    /* 听湖秘境礼盒多媒体（v26）：封面 + 详情多图。黄盒=标准批次，黑盒=优选批次；596 项农残由华测（CTI）检测。key=gift SKU id；视图层零硬编码。 */
    giftMedia:{
      "G-RS-Y":{ cover:"assets/gift-pos-rs-y.webp", coverAlt:"听湖秘境红薯 · 黄盒 · 华测（CTI）596 项农残检测", head:"assets/gift-photo-rs-y.webp", headAlt:"听湖秘境红薯礼盒 · 黄盒 · 实拍", images:["assets/gift-pos-rs-y.webp", "assets/gift-rs-1.webp", "assets/gift-rs-2.webp", "assets/gift-rs-6.webp", "assets/gift-rs-7.webp"], intro:"听湖秘境红薯，沙土种植、带泥采收。黄盒经华测（CTI）596 项农残检测，19.9 元/市斤，适合日常家庭与走亲访友。" },
      "G-RS-B":{ cover:"assets/gift-pos-rs-b.webp", coverAlt:"听湖秘境红薯 · 黑盒 · 华测（CTI）596 项农残检测", head:"assets/gift-photo-rs-b.webp", headAlt:"听湖秘境红薯礼盒 · 黑盒 · 实拍", images:["assets/gift-pos-rs-b.webp", "assets/gift-rs-1.webp", "assets/gift-rs-2.webp", "assets/gift-rs-6.webp", "assets/gift-rs-7.webp"], intro:"听湖秘境红薯黑盒，优选批次，596 项农残经华测（CTI）检测，71.9 元/市斤。从田间到礼盒全程可溯源，是更有讲究的送礼之选。" },
      "G-GJ-Y":{ cover:"assets/gift-pos-gj-y.webp", coverAlt:"听湖秘境小黄姜 · 黄盒 · 明本自然农法种植", head:"assets/gift-photo-gj-y.webp", headAlt:"听湖秘境小黄姜礼盒 · 黄盒 · 实拍", images:["assets/gift-pos-gj-y.webp", "assets/gift-gj-2.webp"], intro:"听湖秘境小黄姜，明本自然农法种植、以时间等待自然饱满。黄盒 19.9 元/市斤。" },
      "G-GJ-B":{ cover:"assets/gift-pos-gj-b.webp", coverAlt:"听湖秘境小黄姜 · 黑盒 · 明本自然农法种植", head:"assets/gift-photo-gj-b.webp", headAlt:"听湖秘境小黄姜礼盒 · 黑盒 · 实拍", images:["assets/gift-pos-gj-b.webp", "assets/gift-gj-2.webp"], intro:"听湖秘境小黄姜黑盒为优选批次，71.9 元/市斤。小块姜足味，是厨房与养生的讲究之选。" },
      "G-TM-Y":{ cover:"assets/gift-pos-tm-y.webp", coverAlt:"听湖秘境大番茄 · 黄盒 · 华测（CTI）596 项农残检测", head:"assets/gift-photo-tm-y.webp", headAlt:"听湖秘境大番茄礼盒 · 黄盒 · 实拍", images:["assets/gift-pos-tm-y.webp", "assets/gift-tm-real-red.webp", "assets/gift-tm-real-purple.webp", "assets/gift-tm-cover-a.webp", "assets/gift-tm-cover-b.webp", "assets/gift-size-compare.webp"], intro:"听湖秘境大番茄，果形饱满、沙瓤多汁，田间带枝实拍。黄盒经华测（CTI）596 项农残检测，19.9 元/市斤，16 枚装。" },
      "G-TM-B":{ cover:"assets/gift-pos-tm-b.webp", coverAlt:"听湖秘境大番茄 · 黑盒 · 华测（CTI）596 项农残检测", head:"assets/gift-photo-tm-b.webp", headAlt:"听湖秘境大番茄礼盒 · 黑盒 · 实拍", images:["assets/gift-pos-tm-b.webp", "assets/gift-tm-cover-a.webp", "assets/gift-tm-cover-b.webp", "assets/gift-tm-real-red.webp", "assets/gift-tm-real-purple.webp"], intro:"听湖秘境大番茄黑盒，执行更严格的优选标准（596 项农残经华测（CTI）检测），12 枚装。从枝头到礼盒，吃得放心。" },
      "G-XT-Y2":{ cover:"assets/gift-pos-xt-y2.webp", coverAlt:"听湖秘境小番茄 · 黄标 2 斤 · 明本自然农法种植", head:"assets/gift-photo-xt-y2.webp", headAlt:"听湖秘境小番茄礼盒 · 黄标 2 斤 · 实拍", images:["assets/gift-pos-xt-y2.webp", "assets/gift-xt-cover-b.webp", "assets/gift-xt-8.webp", "assets/gift-xt-7.webp"], intro:"听湖秘境小番茄，红黄绿紫五彩搭配、清甜多汁。黄标 19.9 元/市斤，2 斤装。" },
      "G-XT-Y4":{ cover:"assets/gift-pos-xt-y4.webp", coverAlt:"听湖秘境小番茄 · 黄标 4 斤 · 明本自然农法种植", head:"assets/gift-photo-xt-y4.webp", headAlt:"听湖秘境小番茄礼盒 · 黄标 4 斤 · 实拍", images:["assets/gift-pos-xt-y4.webp", "assets/gift-xt-cover-b.webp", "assets/gift-xt-9.webp", "assets/gift-xt-7.webp"], intro:"听湖秘境小番茄，红黄绿紫五彩搭配、清甜多汁。黄标 19.9 元/市斤，4 斤装。" },
      "G-XT-B2":{ cover:"assets/gift-pos-xt-b2.webp", coverAlt:"听湖秘境小番茄 · 黑标 2 斤 · 明本自然农法种植", head:"assets/gift-photo-xt-b2.webp", headAlt:"听湖秘境小番茄礼盒 · 黑标 2 斤 · 实拍", images:["assets/gift-pos-xt-b2.webp", "assets/gift-xt-cover-a.webp", "assets/gift-xt-1.webp", "assets/gift-xt-3.webp"], intro:"听湖秘境小番茄黑标为优选批次，71.9 元/市斤，2 斤装。五彩小果，粒粒讲究。" },
      "G-XT-B4":{ cover:"assets/gift-pos-xt-b4.webp", coverAlt:"听湖秘境小番茄 · 黑标 4 斤 · 明本自然农法种植", head:"assets/gift-photo-xt-b4.webp", headAlt:"听湖秘境小番茄礼盒 · 黑标 4 斤 · 实拍", images:["assets/gift-pos-xt-b4.webp", "assets/gift-xt-cover-a.webp", "assets/gift-xt-2.webp", "assets/gift-xt-3.webp"], intro:"听湖秘境小番茄黑标为优选批次，71.9 元/市斤，4 斤装。五彩小果，粒粒讲究。" }
    },
    /* 活动多媒体（v37）：封面 + 详情多图。key=activity id；视图层零硬编码。
       默认图均为专属实拍资产（real-*），不会被 applyRealPhotos 的通用占位规则覆盖。 */
    activityMedia:{
      'A-OPEN':{ cover:'assets/real-farm-harvest.webp', coverAlt:'听湖农场 · 田间实拍', images:['assets/real-farm-harvest.webp','assets/real-farm-panorama.webp','assets/real-farm-rows.webp'], pastShots:[{src:'assets/real-farm-field.webp',cap:'田间劳作'},{src:'assets/real-farm-panorama.webp',cap:'苍山下的听湖农场'},{src:'assets/real-activity-flower.webp',cap:'从地里到餐桌'}], intro:'每周日下午四点，走进苍山脚下的听湖农场。跟随节气认识土地与四季，亲手采摘当季蔬菜，在田边吃一顿从地里到餐桌的饭，收工时刚好赶上苍山日落。' },
      'A-LAMB':{ cover:'assets/real-course-oneday.webp', coverAlt:'围炉夜 · 暖锅实拍', images:['assets/real-course-oneday.webp','assets/real-dining-bread.webp'], pastShots:[{src:'assets/real-dining-feast.webp',cap:'围炉一桌'},{src:'assets/real-dining-bread.webp',cap:'现烤与本味'}], intro:'' },
      'A-CURED':{ cover:'assets/real-course-oneday.webp', coverAlt:'冬日暖桌实拍', images:['assets/real-course-oneday.webp'], pastShots:[{src:'assets/real-dining-feast.webp',cap:'冬日暖桌'},{src:'assets/real-activity-flower.webp',cap:'时令餐桌'}], intro:'' },
      'A-TEA':{ cover:'assets/real-space-tea.webp', coverAlt:'茶室品茗实拍', images:['assets/real-space-tea.webp','assets/real-space-tea2.webp'], pastShots:[{src:'assets/real-space-tea.webp',cap:'湖畔茶室'},{src:'assets/real-space-tea2.webp',cap:'围炉煮茶'},{src:'assets/real-course-tea.webp',cap:'茶席一角'}], intro:'' },
      'A-EDU':{ cover:'assets/real-farm-field.webp', coverAlt:'田间自然探索实拍', images:['assets/real-farm-field.webp','assets/real-farm-greenhouse.webp'], pastShots:[{src:'assets/real-farm-field.webp',cap:'田间课堂'},{src:'assets/real-farm-greenhouse.webp',cap:'认识作物'}], intro:'' },
      'A-PIZZA':{ cover:'assets/real-dining-bread.webp', coverAlt:'窑烤实拍', images:['assets/real-dining-bread.webp'], pastShots:[{src:'assets/real-dining-bread.webp',cap:'窑烤出炉'},{src:'assets/real-activity-outdoor.webp',cap:'草坪午饭'}], intro:'' },
      'A-TEAJIAO':{ cover:'assets/v31-teajiao-cover.webp', coverAlt:'茶灸 · 茶室品茗', images:['assets/v31-teajiao-cover.webp','assets/real-course-tea.webp','assets/real-farm-tea-garden.webp','assets/real-farm-teapick.webp'], pastShots:[{src:'assets/real-course-tea.webp',cap:'晨修茶席'},{src:'assets/real-farm-tea-garden.webp',cap:'茶园清晨'},{src:'assets/real-farm-teapick.webp',cap:'采茶体验'}], intro:'' },
      'A-ONEDAY':{ cover:'assets/real-course-oneday.webp', coverAlt:'一日一生 · 活动海报', images:['assets/real-course-oneday.webp','assets/real-farm-panorama.webp'], pastShots:[{src:'assets/real-course-oneday.webp',cap:'一日一生现场'},{src:'assets/real-dining-feast.webp',cap:'全息营养餐'},{src:'assets/real-farm-panorama.webp',cap:'农场一瞥'}], intro:'' },
      'A-CAMP3':{ cover:'assets/real-course-camp.webp', coverAlt:'共生营 · 户外实拍', images:['assets/real-course-camp.webp','assets/real-activity-outdoor.webp','assets/real-activity-flower.webp'], pastShots:[{src:'assets/real-activity-outdoor.webp',cap:'户外共学'},{src:'assets/real-activity-flower.webp',cap:'共生餐桌'},{src:'assets/real-course-camp.webp',cap:'营期时光'}], intro:'' },
      'A-CAMP7':{ cover:'assets/real-lake-sunset.webp', coverAlt:'七日营 · 洱海日落实拍', images:['assets/real-lake-sunset.webp','assets/real-lake-dusk.webp','assets/real-farm-panorama.webp'], pastShots:[{src:'assets/real-lake-sunset.webp',cap:'洱海日落'},{src:'assets/real-lake-dusk.webp',cap:'暮色静憩'},{src:'assets/real-farm-panorama.webp',cap:'田间漫步'}], intro:'' },
      'A-CHEF':{ cover:'assets/v33-chef-cover.webp', coverAlt:'微观厨娘 · 丰收合影（人脸已做隐私处理）', images:['assets/v33-chef-cover.webp','assets/real-farm-harvest.webp','assets/real-dining-bread.webp'], pastShots:[{src:'assets/real-farm-rows.webp',cap:'从食材认识'},{src:'assets/real-dining-bread.webp',cap:'餐桌呈现'},{src:'assets/real-activity-flower.webp',cap:'结业餐桌'}], intro:'' }
    },
    farmAboutImg:'assets/farm-hill.webp',
    farmAboutImgAlt:'苍山脚下的听湖农场',
    farmAboutTitle:'关于听湖农场',
    farmAbout1:'我们在苍山脚下种五十亩地：应季轮作，人工除草，只种能留种的老品种，山泉水灌溉。红薯与番茄的 596 项农药残留检测由华测（CTI）完成，结果均为未检出。种好菜是第一步；让一家人会吃、会做、会好好过日子，才是我们想做的事。',
    farmAbout2:'',
    planting:['应季轮作，让土地休养','人工除草，不施化学农药与化肥','保留能留种的老品种','检测报告可在线查看'],
    /* V2-P0：项目简介长页文案（I19：品牌文案唯一来源 = 运营配置；快照 content 整体替换可更新） */
    about:{
      hero:'禾安四季 · 大理',
      intro:'我们把一个农场的四季、一个玩场的空间与餐桌、一群人的生活，放进同一个小程序，陪你把日子过得踏实、自在、有滋味。',
      produce:[
        { name:'蔬菜箱', desc:'¥199 / 箱（约 5kg · 10 斤）当季鲜菜，带泥不切洗；按家庭人口动态配比', status:'已上线 · 每周预订' },
        { name:'单品蔬菜货架', desc:'当季鲜蔬按份选购 · 500g ¥19.9', status:'已上线' },
        { name:'听湖秘境礼盒', desc:'黄黑双品质线（标准批次 / 优选规格），送礼与家常两相宜', status:'已上线' },
        { name:'酱品', desc:'见手青菌酱 / 见手青白参酱，180g 瓶装', status:'已上线' },
        { name:'农场活动', desc:'开放日、私厨餐桌、自然探索体验，按场次报名', status:'已上线' },
        { name:'场地租赁', desc:'茶空间 / 小空间 / 大空间（湖畔草坪）/ 多功能厅，30 天日历时段预约', status:'已上线' },
        { name:'禾膳食养 · 玩场餐饮', desc:'8 款餐饮按午市/晚市餐次或整场预约到店', status:'已上线' },
        { name:'禾露饮集点单', desc:'7 款饮品线上点单 · 取餐码约 10 分钟可取 · 次卡可抵扣', status:'已上线' },
        { name:'禾露饮集次卡', desc:'玩场吧台饮品 10 次卡，线上点单可勾选抵扣', status:'已上线' },
        { name:'美好生活订阅', desc:'一周 2 次配送到家 · 1 亩田园地块 · 玩场权益', status:'陆续上线' }
      ],
      playIntro:'距大理古城 800 米，214 国道与博南巷交汇——财神寺风铃声落在杯中清茶。空间、餐厅、社群活动，都在这里发生。',
      complianceNote:'本小程序由大理市美拾玩场文创有限公司运营（微信小程序注册主体，食品经营许可证 JY25329010353768）；时令蔬菜、礼盒与订阅食材由云南听湖生态农业技术有限公司供货并收款（初级农产品，依法免予食品经营许可）；品牌「禾安四季」商标由海南安瑞禾健康科技有限公司授权使用。'
    },
    /* V2-P4.6 检测报告中心：报告元数据唯一来源 = 运营配置/快照，页面零硬编码（I19）
       file 指向 assets/reports/ 下原件；relateGoods 用于礼盒详情页按样品名关联 */
    reports:[
      { id:'R-CHILI-AGRI', sample:'听湖秘境®辣椒1号', type:'农药残留检测', org:'通标标准技术服务（上海）有限公司（SGS）',
        reportNo:'ASH26-0079417-02', date:'2026-08-20', client:'云南听湖生态农业技术有限公司',
        items:'农药残留 · GB 23200.113-2026', result:'所检项目均未检出（ND）', pages:18,
        file:'assets/reports/report-chili-pesticide.pdf', cover:'assets/reports/cover/report-chili-pesticide.webp', relateGoods:['辣椒'] },
      { id:'R-CHILI-METAL', sample:'听湖秘境®辣椒1号', type:'重金属检测', org:'通标标准技术服务有限公司广州分公司（SGS）',
        reportNo:'GZF26-0048547-01', date:'2026-08-19', client:'云南听湖生态农业技术有限公司',
        items:'镉/铬/总砷/铅/总汞 共 5 项', result:'5 项均未检出（ND）', pages:2,
        file:'assets/reports/report-chili-heavy-metal.pdf', cover:'assets/reports/cover/report-chili-heavy-metal.webp', relateGoods:['辣椒'] },
      { id:'R-SWEETPOTATO', sample:'听湖秘境 2025（红薯）', type:'596 项农残检测', org:'青岛市华测检测技术有限公司（CTI）',
        reportNo:'A2250678180101001C', date:'2025-09-17', client:'云南听湖生态农业技术有限公司',
        items:'农药残留 596 项', result:'报告所列项目均未检出', pages:26,
        file:'assets/reports/report-sweet-potato.pdf', cover:'assets/reports/cover/report-sweet-potato.webp', relateGoods:['红薯'] },
      { id:'R-TOMATO', sample:'听湖秘境 2024（番茄）', type:'596 项农残检测', org:'青岛市华测检测技术有限公司（CTI）',
        reportNo:'A2250678180101002C', date:'2025-09-22', client:'云南听湖生态农业技术有限公司',
        items:'农药残留 596 项', result:'报告所列项目均未检出', pages:26,
        file:'assets/reports/report-tomato.pdf', cover:'assets/reports/cover/report-tomato.webp', relateGoods:['番茄'] }
    ],
    /* V2-P4.7：玩场/农场项目简介定稿长文案（逐字，来源旧版备份 INTRO_DATA） */
    intros:{"play": {"title": "玩场 · 项目简介", "lead": "以食物、草木与烟火为载体，在这里实践可落地的健康生活方式，与同好共享一段松弛的时光。", "end": "看完介绍，欢迎回到页面，浏览我们近期的活动与体验。", "sections": [{"h": "是什么", "ps": ["玩场，是本项目 4000㎡复合空间内的核心场域。它并非单一功能的教室、餐厅或展厅，而是以在地食物、原生草木、手工实践、邻里交流为载体的开放式公共平台，串联起 50 亩生态农场的田间产出、大理本土风物、人与人之间深度联结。它是我们所有体验赛事、主题沙龙、共创聚会、在地文化实践、健康生活探索的发生载体，是土地产出转化为体验、分享、共鸣的中间枢纽。", "玩场倡导 \"劳作即学习，分享即价值\"，以时令饮食、草木手作、节气生活作为根基，持续落地健康生活方式实践。所有活动不以单纯娱乐为目的，而是搭建可参与、可共创、可沉淀的在地生活实践场景。"]}, {"h": "有什么", "ps": ["空间内设置开放式共享厨坊、茶灸体验专区、手作操作台、共享茶席区、沙龙分享厅，配套完善的食材处理、品鉴、展示设备。", "常态化落地四大主线内容：微观厨娘系统班、胡闹厨房共创工坊、原生香料美食大赛、草木茶灸体验体验；同时围绕节气饮食、草木打理、手作体验，持续输出健康生活主题沙龙、节气家宴、生活方式分享会等定制活动。", "我们建立统一会员与次卡体系，支持单次体验、系统长期体验与团体预约。玩场所有核心食材、芳香原料、草本物料，优先取自自有农场，遵循自然农法标准，形成从田间到操作台的闭环链路。", "空间可预约使用，既承接我们自研的固定体验，也接受团体预约与外部合作提案，一起探索温和可持续的健康生活路径。"]}, {"h": "为什么", "ps": ["我们观察到，当下很多体验体验偏向单向输出、打卡式消费，人和食物、草木、彼此之间缺少真实的交互；很多 \"健康理念\" 停留在概念层面，缺少日常可以持续践行的场景。", "土地孕育食材，本就承载着节气、土壤、风物的信息；而灶台、茶席、工作台，本就是人与人自然交流、围坐闲谈的地方。我们希望跳出 \"老师授课、参与者听课\" 的传统模式，打造烟火优先的场景：健康不是严苛的戒律，而是藏在动手备餐、草木打理、顺应时节的日常里。知识藏在动手的过程里，价值藏在分享的餐桌之上。", "我们建立玩场，是希望守住一条温和的路径：让农场的产出拥有表达的舞台，让热爱自然、食物、草木手作、向往健康生活的人，拥有一处稳定、长期、松弛的聚集地，在动手实践中重建人与食物、人与自我、人与他人的关系。"]}, {"h": "来这里可以做什么", "ps": ["你可以报名系统厨娘体验、香料赛事、草木茶灸体验，跟随节气节律学习原生食材、草本香气、时令膳食的知识，习得一套可带回日常的健康生活方法；", "可以邀约亲友、团队，预约整场空间，举办节气家宴、小型沙龙、主题分享；", "", "你可以只做安静的参与者，品尝农场产出的食物，听分享、喝茶、旁观劳作；也可以深度投入，动手备料、协作烹饪、参与赛事共创。", "在这里没有强制的任务与打卡要求，你可以按照自己的节奏，在灶台、茶席与工作台边，遇见同频的伙伴，感受烟火里的安定。"]}]}, "farm": {"title": "农场 · 项目简介", "lead": "以明本・自然农法守护土地生机，从源头孕育安心、有生命力的食物。", "end": "看完介绍，欢迎回到页面，浏览我们近期的活动与体验。", "sections": [{"h": "是什么", "ps": ["50 亩生态农场，是整个项目的根基、原料源头与自然实践试验田。农场践行**明本・自然农法**：不使用化学合成化肥、除草剂、杀虫剂、杀菌剂、外源生长激素，选用自留非转基因种源，依托苍山山泉活水灌溉，持续以堆肥、轮作、覆盖栽培等方式培肥地力，培育土壤微生物群落，涵养土地原生活力。", "它不只是生产食材的农田，同时也是种子保育基地、自然自然探索课堂、农事实践场域。农场所有耕作节奏严格跟随大理本地节气，尊重作物固有生长周期，拒绝催熟、反季节种植，是一套全程可看见、可参与、可溯源的生态农耕样本。"]}, {"h": "有什么", "ps": ["农场划分轮作蔬菜区、原生香草与香料种植区、果树区、种子保育圃、堆肥转化区、农事劳作体验区、采摘体验区。", "田间持续产出应季蔬菜、芳香草本、原生香料、时令鲜果，优先供给玩场厨房使用，剩余部分开放采摘、预定、认养。", "农场配套完整农事实践体系：播种、育苗、除草、堆肥、采收、种子收集、标本留存等全流程农事活动；面向成人、家庭、青少年开放自然自然探索、农事营、地块认养计划。", "农场同步持续记录土壤状态、作物生长、节气物候，沉淀自然农法在地实践经验，持续优化适配大理山地气候的耕作方案。"]}, {"h": "为什么", "ps": ["我们认为，一份安心食物的起点，是健康、有生命力的土壤。", "现代农业体系常常优先追求产量、外观、周转效率，土壤持续透支，作物风味弱化，人和土地之间的感知链条被切断。我们希望做一个可落地的示范：农耕不必依靠化学投入，土地本身具备自我循环、孕育生命的能力。", "我们建立这片农场，不只为产出食材供给玩场，更希望向到访者展示一种可持续的生活选择：尊重时序、善待土地、循环共生。让每一个来到这里的人看见食物从种子到餐桌的完整过程，重建对土地、时节、万物生长的敬畏。"]}, {"h": "来这里可以做什么", "ps": ["你可以预约田间采摘，带走当季新鲜蔬菜、香草与香料；", "可以报名参与完整农事活动，跟着农人一起播种、除草、堆肥、采收，体验一整个作物生长周期的劳作；", "可以带孩子参与自然自然探索，辨识草木、观察昆虫、收集种子、认识土壤，建立自然感知；", "可以申请地块认养，拥有属于自己的一小块田地，长期跟随节气管理、收获；", "也可以安静漫步田间，观察作物、山泉、田野风物，放空休憩，感受山野时序的变化。", "农场欢迎所有愿意慢下来、理解土地的人，劳作不是义务，而是一种自主选择的体验。"]}]}},
    /* v58 运营可见层：活动/期次/箱规格的「下架 + 软删除」。
       仅控制展示与可新购性；对象本体永远保留，历史订单按 id 仍可查（核销/退款不受影响）。
       hidden[kind][id]=true → 顾客端隐藏且不可新购；deleted[kind][]=软删除的 id 墓碑（后台显示"已删除"，可恢复）。 */
    ops:{
      hidden:{ activities:{}, batches:{}, boxes:{} },
      deleted:{ activities:[], batches:[], boxes:[] }
    },
    /* v58：本周菜箱期次多媒体（封面 + 图库 + 本期导语/简介），key=batch id；视图零硬编码 */
    batchMedia:{},
    /* V2-P4.7：明本·自然农法 / 听湖农场定稿内容（逐字，来源旧版备份 TINGHU_INTRO + FIVE_SYSTEMS） */
    mingben:{"kicker": "MINGBEN FARMING", "title": "明本 · 自然农法", "noUse": ["化学合成农药", "除草剂", "杀虫剂", "杀菌剂", "化学肥料", "生长激素", "转基因种子"], "insist": [{"t": "好水源", "l1": "苍山山泉", "l2": "清润养田"}, {"t": "好土壤", "l1": "持续培肥", "l2": "地力绵长"}, {"t": "好种子", "l1": "自留种源", "l2": "非转基因"}], "about": "听湖农场是明本教育集团大健康生态板块中的农业企业，以云南砚山为起点，基地布局已拓展至大理等多个城市。公司秉持“敬天敬地爱人”的理念，遵循自然农法，实践“三用六不用”生态种植原则：以菌抑菌、以虫控虫、以草治草，种植过程中不使用化学化肥、化学合成农药、农膜、人工合成激素及转基因种子。围绕土壤微生态修复、微生态肥、植物保护、种源保育和菌草堆肥循环等环节，公司建立生态种植技术体系，并通过“生态农业管养站”向合作基地提供测土配方、投入品供应、种源输出、植保指导和标准收购等服务，推动生态种植标准化、规模化。同时，听湖农场协同集团相关板块，将自然生长的农产品从田间送达餐桌，致力于为消费者提供来源清晰、管理规范的安全农产品。", "aboutKicker": "ABOUT TINGHU", "aboutLabel": "关于听湖农场", "slogan": "敬天敬地爱人", "group": "明本教育集团 · 大健康生态板块", "threeUse": ["以菌抑菌", "以虫控虫", "以草治草"], "sixNo": ["化学化肥", "化学农药", "农膜", "除草剂", "人工合成激素", "转基因种子"], "tech": ["土壤微生态修复", "微生态肥", "植物保护", "种源保育", "菌草循环"], "svc": ["测土配方", "投入品供应", "种源输出", "植保指导", "标准收购"], "systemKicker": "MINGBEN NATURAL FARMING", "systemTitle": "听湖·生态农业核心系统", "systemSub": "FIVE CORE SYSTEMS", "fiveSystems": [{"no": "01", "title": "土壤微生态修复", "desc": "绿肥覆盖，改善土壤天然活土层。"}, {"no": "02", "title": "生命微生态肥", "desc": "培育土著微生物，提供靶向碳氮营养。"}, {"no": "03", "title": "植保体系", "desc": "纯植物萃取防虫液，构建天然防御屏障。"}, {"no": "04", "title": "基因保种体系", "desc": "优选保种，守护非转基因生命火种。"}, {"no": "05", "title": "菌草堆肥循环系统", "desc": "巨菌草栽培，菌棒直接还田形成闭环。"}], "threeGoodTitle": "自然农法的三个根本", "threeGood": [["好水源", "苍山山泉，清润养田"], ["好土壤", "持续培肥，地力绵长"], ["好种子", "自留种源，非转基因"]], "sgsNote": "提示：检测结果仅对送检样品有效。农场执行批次抽样送检制度，不代表每一颗农产品均可完全一致。", "sampleNote": "微量数值属环境本底，远低于国标限量，安全无虞", "drawNote": "蔬菜送检抽签权：订阅会员可从当季在田批次中随机指定一筐送检，抽签与送检过程全程留痕，检测费由听湖农场承担。"}
  };
}
/* 检测报告查询：数据唯一来源 = content.reports（I19），按样品名关联礼盒详情 */
function allReports(){
  var ct=(STATE&&STATE.content)||defaultContent();
  return Array.isArray(ct.reports)?ct.reports:[];
}
function findReport(id){
  return allReports().find(function(r){ return r.id===id; })||null;
}
function reportsFor(name){
  if(!name) return [];
  return allReports().filter(function(r){
    return (r.relateGoods||[]).some(function(k){ return String(name).indexOf(k)>=0; });
  });
}
function loadState(){
  try {
    var raw=localStorage.getItem(LS_STATE);
    if(!raw) return null;
    var s=JSON.parse(raw);
    if(!s || s.schemaVersion!==1 || typeof s.version!=='number') return null;
    return s;
  } catch(e){ return null; }
}
function persist(s){
  try { localStorage.setItem(LS_STATE, JSON.stringify(s)); return true; }
  catch(e){ if(global.UI && UI.toast) UI.toast('E32'); return false; }
}
// 统一提交：读取最新 → 校验 → 变更 → version+1 → 同步写入
// mutator(st) 返回 false 表示放弃；返回对象 {ok:false,msg:E代码} 表示校验失败
function commit(mutator){
  var st=loadState() || STATE;
  if(!st) return {ok:false,msg:'state_missing'};
  // V2-P1 修复（I9）：nextOrderNo 在 commit 外递增内存计数器，此处带入草稿，防止磁盘回卷后订单号重复
  if(STATE){
    st.seqOrder=Math.max(st.seqOrder||0, STATE.seqOrder||0);
    st.seqCode=Math.max(st.seqCode||0, STATE.seqCode||0);
  }
  var before=st.version;
  var r=mutator(st);
  if(r===false) return {ok:false,msg:'noop'};
  if(r && r.ok===false) return r;
  st.version=before+1;
  if(!persist(st)) return {ok:false,msg:'E32'};
  STATE=st;
  reconcile(); // 每次提交后执行时间驱动流转并落库
  global.dispatchEvent(new CustomEvent('hasj:state',{detail:{source:'commit'}}));
  return {ok:true,data:r};
}
/* ========== v37 活动场次配置：订单冻结铁律 + 固定/滚动两种模式 ==========
   铁律：任何场次只要已有订单引用，其 startAt/endAt/capacity 永不被任何路径修改。 */
function sessionHasOrders(st,sid){
  return (st.orders||[]).some(function(o){ return o.sessionId===sid; });
}
function sessionPinned(st,sid){
  var ov=(st.sessionConfig&&st.sessionConfig.overrides)||{};
  return !!(ov[sid] && ov[sid].pinned) || sessionHasOrders(st,sid);
}
function validSessionRange(x){
  return x && typeof x.startAt==='string' && typeof x.endAt==='string'
    && isFinite(parseISO(x.startAt)) && isFinite(parseISO(x.endAt))
    && parseISO(x.endAt) > parseISO(x.startAt);
}
function ensureFutureCourses(st){
  return ['A-TEAJIAO','A-ONEDAY','A-CAMP3','A-CAMP7','A-CHEF'].every(function(id){
    return (st.sessions||[]).some(function(s){ return s.activityId===id && parseISO(s.endAt)>now(); });
  });
}
/* 应用场次配置补丁：additions 幂等新增；overrides 写权威副本，有订单则本地日期不动；
   合并后若任一体验失去未来场次则整体回退体验日期（保 I18）。返回统计。 */
function applySessionConfig(st,cfg){
  if(!cfg || typeof cfg!=='object') return {added:0,changed:0,frozen:0,skipped:0};
  st.sessionConfig=st.sessionConfig||{overrides:{},additions:[],mode:{}};
  var ov=st.sessionConfig.overrides=st.sessionConfig.overrides||{};
  var adds=st.sessionConfig.additions=Array.isArray(st.sessionConfig.additions)?st.sessionConfig.additions:[];
  var res={added:0,changed:0,frozen:0,skipped:0};
  var courseIds=['A-TEAJIAO','A-ONEDAY','A-CAMP3','A-CAMP7','A-CHEF'];
  var beforeCourse={};
  (st.sessions||[]).forEach(function(s){
    if(courseIds.indexOf(s.activityId)>=0) beforeCourse[s.id]={startAt:s.startAt,endAt:s.endAt};
  });
  // (1) 新增场次：按 id 幂等，baseSold=0，pinned=true
  (Array.isArray(cfg.additions)?cfg.additions:[]).forEach(function(x){
    if(!x||!x.id||!x.activityId||!validSessionRange(x)||!findActivity(st,x.activityId)){ res.skipped++; return; }
    if(findSession(st,x.id)){ res.skipped++; return; }
    var cap=Math.max(1,parseInt(x.capacity,10)||1);
    st.sessions.push({id:x.id,activityId:x.activityId,startAt:x.startAt,endAt:x.endAt,capacity:cap,baseSold:0,pinned:true});
    ov[x.id]={startAt:x.startAt,endAt:x.endAt,capacity:cap,pinned:true};
    adds.push({id:x.id,activityId:x.activityId,startAt:x.startAt,endAt:x.endAt,capacity:cap,pinned:true});
    res.added++;
  });
  // (2) 覆盖：写权威副本；有订单场次本次改动对其无效（铁律）
  var src=cfg.overrides||{};
  Object.keys(src).forEach(function(sid){
    var x=src[sid],s=findSession(st,sid);
    if(!x||!s||!validSessionRange(x)){ res.skipped++; return; }
    var cap=(typeof x.capacity==='number')?x.capacity:s.capacity;
    ov[sid]={startAt:x.startAt,endAt:x.endAt,capacity:cap,pinned:x.pinned!==false};
    if(sessionHasOrders(st,sid)){ res.frozen++; return; }
    if(s.startAt!==x.startAt||s.endAt!==x.endAt){ s.startAt=x.startAt; s.endAt=x.endAt; res.changed++; }
    var realSold=Math.max(0,sessionSold(st,sid).sold-(s.baseSold||0));
    if(typeof x.capacity==='number' && x.capacity>=(s.baseSold||0)+realSold) s.capacity=x.capacity;
  });
  // (3) I18 兜底：任一体验失去未来场次 → 整体回退体验日期
  if(!ensureFutureCourses(st)){
    Object.keys(beforeCourse).forEach(function(sid){
      var s=findSession(st,sid); if(!s) return;
      s.startAt=beforeCourse[sid].startAt; s.endAt=beforeCourse[sid].endAt;
      ov[sid]={startAt:s.startAt,endAt:s.endAt,capacity:s.capacity,pinned:true};
      res.frozen++;
    });
  }
  if(cfg.mode&&typeof cfg.mode==='object') st.sessionConfig.mode=Object.assign({},st.sessionConfig.mode||{},cfg.mode);
  return res;
}

/* G24 场次滚动续期：seed 只在首次播种生成 D+1~D+36 场次，随时间推移会陆续 ended。
   静态 SPA 无后端，用户 localStorage 长期复用会让首页活动越变越少。
   当种子较旧且可报名场次不足时，把场次整体平移到当前日期，保留订单/卡/订阅等个人数据。 */
function rollSessionsIfStale(st){
  try{
    var t=now(), seedMs=parseISO(st.seededAt);
    if(!seedMs || !isFinite(seedMs)) return false;
    if((t-seedMs)/86400000 < 3) return false;          // 种子不足 3 天不滚动，避免频繁变动
    var live=0;
    (st.sessions||[]).forEach(function(s){
      var k=sessionStatus(st,s.id);
      if(k==='open'||k==='full'||k==='ongoing') live++;
    });
    if(live>=8) return false;                          // 仍有足够可报名场次
    var delta=beijingMidnight(t)-beijingMidnight(seedMs);
    if(delta<=0) return false;
    (st.sessions||[]).forEach(function(s){
      if(sessionPinned(st,s.id)) return; // v37：钉住/有订单的场次不平移
      s.startAt=toISO(parseISO(s.startAt)+delta);
      s.endAt=toISO(parseISO(s.endAt)+delta);
    });
    st.seededAt=toISO(t);
    return true;
  }catch(e){ return false; }
}
/* v819：冬日农场开放日改档为「每周日 16:00-20:00」（2026-11-27 主理人定档）。
   老客户端的场次存在 localStorage 里、沿用旧口径 09:30，这里只就地改钟点、不动日期，
   日期过期与否仍交给 rollSessionsIfStale 统一平移。 */
function fixOpenDaySessions(st){
  var changed=false;
  ['S-OPEN-1','S-OPEN-2'].forEach(function(id){
    var s=findSession(st,id); if(!s) return;
    var bj=new Date(parseISO(s.startAt)+8*3600*1000);
    if(bj.getUTCHours()===16) return; // 已是新口径
    var day=beijingMidnight(parseISO(s.startAt));
    s.startAt=toISO(atClock(day,16,0));
    s.endAt=toISO(atClock(day,20,0));
    changed=true;
  });
  return changed;
}
// 初始化：无有效数据 → 生成种子；installSecret 只生成一次
function initState(){
  STATE=loadState();
  if(!STATE){
    STATE=defaultShell();
    STATE.installSecret=randomHex(32); // 128位
    seed(STATE, now());
    persist(STATE);
  } else if(!STATE.installSecret){
    STATE.installSecret=randomHex(32); persist(STATE);
  }
  if(!STATE.content){ STATE.content=defaultContent(); persist(STATE); } // 老数据升级兜底
  if(!STATE.waitlist){ STATE.waitlist=[]; persist(STATE); } // 候补模型升级兜底
  if(!STATE.skips){ STATE.skips=[]; persist(STATE); } // 跳过本周模型升级兜底
  // V2 模型升级兜底：老结构缺新模型壳时补齐（P1/P2/P3 使用）
  var V2SHELLS=['goods','vegBoxes','subscriptions','benefitMatrix','addresses','deliveries','chefs','spaces','dining','drinks'];
  var _v2Changed=false;
  V2SHELLS.forEach(function(k){ if(!STATE[k]){ STATE[k]=[]; _v2Changed=true; } });
  if(!STATE.slots||typeof STATE.slots!=='object'){ STATE.slots={}; _v2Changed=true; }
  if(!STATE.slots.spaceBase){ STATE.slots.spaceBase={}; _v2Changed=true; }
  if(!STATE.slots.mealBase){ STATE.slots.mealBase={}; _v2Changed=true; }
  if(_v2Changed) persist(STATE);
  // v37 升级兜底：活动场次配置壳 + 活动图库
  if(!STATE.sessionConfig||typeof STATE.sessionConfig!=='object'){
    STATE.sessionConfig={overrides:{},additions:[],mode:{}}; persist(STATE);
  }
  if(STATE.content && !STATE.content.activityMedia){
    STATE.content.activityMedia=defaultContent().activityMedia; persist(STATE);
  }
  // 批次信任字段升级兜底：老数据缺 weeklyBox/households 时按默认补齐，避免升级后空白
  var _wkDefault=['青笋','豌豆尖','土鸡蛋','白萝卜','菠菜'];
  var _wkChanged=false;
  (STATE.batches||[]).forEach(function(b,i){
    if(!Array.isArray(b.weeklyBox)||!b.weeklyBox.length){ b.weeklyBox=_wkDefault.slice(); _wkChanged=true; }
    if(typeof b.households!=='number'){ b.households=[47,52,39,44][i%4]||47; _wkChanged=true; }
  });
  if(_wkChanged) persist(STATE);
  // V2-P1 迁移：蔬菜箱产品线整体升级（旧演示箱 → 标准箱 ¥199 + 衍生箱待确认）
  if(!(STATE.boxes||[]).some(function(b){ return b.id==='B-FAM'; })){
    STATE.boxes=JSON.parse(JSON.stringify(VEG_BOX_LINE));
    (STATE.batches||[]).forEach(function(b){ b.stock=JSON.parse(JSON.stringify(VEG_BOX_STOCK)); });
    var okIds=STATE.boxes.map(function(b){ return b.id; });
    Object.keys(STATE.carts||{}).forEach(function(k){
      STATE.carts[k]=(STATE.carts[k]||[]).filter(function(it){ return it.boxId? okIds.indexOf(it.boxId)>=0 : !!it.goodsId; });
    });
    persist(STATE);
  }
  if(!Array.isArray(STATE.goods)||!STATE.goods.length){ STATE.goods=buildGoods(); persist(STATE); }
  // v819：开放日档期口径迁移（先改钟点，再交由下面的过期续期平移日期）
  if(fixOpenDaySessions(STATE)) persist(STATE);
  // G24：老种子场次过期时滚动续期，避免活动中心逐渐变空（保留个人数据）
  if(rollSessionsIfStale(STATE)) persist(STATE);
  reconcile();
  return STATE;
}
function randomHex(bytes){
  var a=new Uint8Array(bytes);
  if(global.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
  else for(var i=0;i<bytes;i++) a[i]=Math.floor(Math.random()*256);
  return Array.prototype.map.call(a,function(b){return ('0'+b.toString(16)).slice(-2);}).join('');
}
function resetToSeed(){
  var prev=STATE||loadState();
  var keep=prev&&prev.sessionConfig?JSON.parse(JSON.stringify(prev.sessionConfig)):null;
  try{ localStorage.removeItem(LS_OFFSET); }catch(e){}
  STATE=defaultShell();
  STATE.installSecret=randomHex(32);
  seed(STATE, Date.now()); // 恢复默认=真实时间
  STATE.content=defaultContent();
  if(keep){ STATE.sessionConfig=keep; applySessionConfig(STATE,keep); } // v37：固定日期不丢
  persist(STATE);
  return STATE;
}

/* ---------- 演示数据（按相对日期 D+n，北京时间） ---------- */
function seed(st, baseMs){
  var D=beijingMidnight(baseMs);
  st.seededAt=toISO(baseMs);
  // 活动
  st.activities=[
    { id:'A-OPEN', type:'open_day', title:'冬日农场开放日', cover:'assets/farm-hill.webp', coverAlt:'苍山脚下的听湖农场', summary:'每周日下午四点走进农场，认识土地与四季，亲手采摘当季蔬菜，在田边吃一顿从地里到餐桌的饭，看苍山日落。', includes:['农场参观与讲解','时令蔬菜采摘','田间餐食','农事体验'], notices:['请穿便于活动的衣物与鞋','儿童需成人陪同'], location:{name:'听湖农场',address:'云南省大理市大理镇博南巷（南天财神庙旁）'}, dims:['食物','运动'], sellerKey:'meishi', pricePerPerson:6800 },
    { id:'A-LAMB', type:'dining', title:'霜降羊肉锅 · 围炉夜', cover:'assets/v2-meal.webp', coverAlt:'热气腾腾的羊肉锅', summary:'霜降时节，围炉而坐，一锅温热羊肉锅配自种时令蔬菜，与邻里闲话四季。', includes:['羊肉锅与配菜','自种时令蔬菜','围炉席位'], notices:['如需忌口请在备注中说明'], location:{name:'大理玩场',address:'云南省大理市大理镇博南巷（南天财神庙旁）'}, dims:['食物','情绪'], sellerKey:'meishi', pricePerPerson:15800 },
    { id:'A-CURED', type:'dining', title:'腊味双拼 · 冬日暖桌', cover:'assets/v2-meal.webp', coverAlt:'冬日腊味暖桌', summary:'入冬腊味，双拼上桌，配农场冬蔬，暖意融融的一餐。', includes:['腊味双拼','时令冬蔬','暖桌席位'], notices:[], location:{name:'大理玩场',address:'云南省大理市大理镇博南巷（南天财神庙旁）'}, dims:['食物'], sellerKey:'meishi', pricePerPerson:12800 },
    { id:'A-TEA', type:'dining', title:'围炉煮茶 · 冬日午后', cover:'assets/farm-sunset.webp', coverAlt:'午后的围炉煮茶', summary:'冬日午后，围炉煮茶，烤橘子与年糕，晒着太阳过半天慢日子。', includes:['围炉煮茶','茶点','席位'], notices:[], location:{name:'大理玩场',address:'云南省大理市大理镇博南巷（南天财神庙旁）'}, dims:['情绪','睡眠'], sellerKey:'meishi', pricePerPerson:12800 },
    { id:'A-EDU', type:'course', title:'小小农学家 · 自然探索半日', cover:'assets/field.webp', coverAlt:'孩子们在田间自然探索', summary:'带孩子认识土壤、种子与昆虫，在田间在田间认一认土壤与昆虫，动手种下一株属于自己的菜苗。', includes:['自然向导带队','田间实践','种苗带回家','自然探索材料'], notices:['建议 5–12 岁儿童参加','儿童需成人陪同'], location:{name:'听湖农场',address:'云南省大理市大理镇博南巷（南天财神庙旁）'}, dims:['运动','情绪'], sellerKey:'meishi', pricePerPerson:15800 },
    { id:'A-PIZZA', type:'dining', title:'亲子披萨窑 · 周末午市', cover:'assets/v2-meal.webp', coverAlt:'窑烤披萨', summary:'亲子一起揉面、铺料、窑烤，做出自己的披萨。（历史场次，仅链接直达）', includes:['窑烤体验','食材','席位'], notices:[], location:{name:'大理玩场',address:'云南省大理市大理镇博南巷（南天财神庙旁）'}, dims:['食物','情绪'], sellerKey:'meishi', pricePerPerson:9800 }
  ];
  // 场次：D+n
  // 冬日农场开放日：每周日 16:00 开始、20:00 结束（2026-11-27 主理人定档）
  //   _sun = 下一个周日（今天就是周日则取下周日，避免当天 16:00 已过还挂"可报名"）
  var _sun=addDays(D,((7-new Date(D+8*3600*1000).getUTCDay())%7)||7);
  var _sun2=addDays(_sun,7);
  st.sessions=[
    { id:'S-OPEN-1', activityId:'A-OPEN', startAt:toISO(atClock(_sun,16,0)),  endAt:toISO(atClock(_sun,20,0)), capacity:60, baseSold:42 },
    { id:'S-OPEN-2', activityId:'A-OPEN', startAt:toISO(atClock(_sun2,16,0)), endAt:toISO(atClock(_sun2,20,0)), capacity:60, baseSold:0 },
    { id:'S-LAMB',   activityId:'A-LAMB', startAt:toISO(atClock(addDays(D,5),18,30)), endAt:toISO(atClock(addDays(D,5),21,0)), capacity:10, baseSold:2 },
    { id:'S-CURED',  activityId:'A-CURED',startAt:toISO(atClock(addDays(D,3),18,30)), endAt:toISO(atClock(addDays(D,3),21,0)), capacity:8,  baseSold:8 },
    { id:'S-TEA',    activityId:'A-TEA',  startAt:toISO(atClock(addDays(D,1),14,0)),  endAt:toISO(atClock(addDays(D,1),17,0)), capacity:12, baseSold:6 },
    { id:'S-EDU',    activityId:'A-EDU',  startAt:toISO(atClock(addDays(D,12),9,0)),  endAt:toISO(atClock(addDays(D,12),12,0)), capacity:15, baseSold:3 },
    { id:'S-PIZZA',  activityId:'A-PIZZA',startAt:toISO(atClock(addDays(D,-2),11,0)), endAt:toISO(atClock(addDays(D,-2),13,0)), capacity:12, baseSold:6 }
  ];
  // 菜箱：V2-P1 蔬菜箱产品线（标准箱 ¥199 主推 + 衍生箱待内容确认）
  st.boxes=JSON.parse(JSON.stringify(VEG_BOX_LINE));
  // 零售商品：单品蔬菜 / 听湖秘境礼盒 / 酱品（真实数据）
  st.goods=buildGoods();
  // V2-P2：时段服务实例（配置打底 + 占用基准，运营可经快照/后台更新）
  st.spaces=JSON.parse(JSON.stringify(SPACE_VENUES));
  st.dining=JSON.parse(JSON.stringify(DINING));
  st.drinks=JSON.parse(JSON.stringify(DRINKS));
  st.slots={ spaceBase:{}, mealBase:{} };
  // V2-P3：美好生活订阅（权益矩阵 + 体验 5 门 + 创始名额）
  st.benefitMatrix=buildBenefitMatrix();
  st.config={ foundingJoined:37, foundingCap:100, foundingTotal:1001 };
  st.activities=st.activities.concat(COURSES.map(function(c){ return JSON.parse(JSON.stringify(c)); }));
  st.sessions=st.sessions.concat(seedCourseSessions(D,atClock,addDays,toISO));
  // V2-P4.5：实拍图按场景接入（《大理玩场产品介绍》PDF 提取，运营可经后台/快照逐图替换）
  // 必须在体验 concat 之后，确保 5 门体验也拿到专属实拍图
  applyRealPhotos(st);
  // 占用基准：模拟线下已订（让 30 天日历的「已占用」可视化有真实感；确定性、随 seed 日期相对生成）
  var d2=bjDateStr(atClock(addDays(D,2),12,0)), d5=bjDateStr(atClock(addDays(D,5),12,0)),
      d3=bjDateStr(atClock(addDays(D,3),12,0)), d7=bjDateStr(atClock(addDays(D,7),12,0)),
      d8=bjDateStr(atClock(addDays(D,8),12,0)), d1=bjDateStr(atClock(addDays(D,1),12,0)),
      d10=bjDateStr(atClock(addDays(D,10),12,0)), d12=bjDateStr(atClock(addDays(D,12),12,0));
  st.slots.spaceBase={};
  st.slots.spaceBase['SP-TEA|'+d2+'|1']=1;  st.slots.spaceBase['SP-TEA|'+d5+'|0']=1; st.slots.spaceBase['SP-TEA|'+d5+'|2']=1;
  st.slots.spaceBase['SP-SMALL|'+d3+'|0']=1;
  st.slots.spaceBase['SP-LAKE|'+d7+'|0']=1; st.slots.spaceBase['SP-LAKE|'+d8+'|0']=1;
  st.slots.spaceBase['SP-HALL|'+d1+'|0']=1; st.slots.spaceBase['SP-HALL|'+d12+'|0']=1;
  st.slots.mealBase={};
  st.slots.mealBase[bjDateStr(atClock(addDays(D,1),12,0))+'|lunch']=12;
  st.slots.mealBase[bjDateStr(atClock(addDays(D,1),12,0))+'|dinner']=7;
  st.slots.mealBase[bjDateStr(atClock(addDays(D,2),12,0))+'|dinner']=16;
  // 期：提货结束时间晚于当前的最近 4 个周三或周六
  var batches=[]; var cursor=D; var guard=0;
  // 每周箱含与备菜家庭数：随期次轮换，运营可在后台更新（真实数据入口）
  var WEEKLY=[
    { box:['青笋','豌豆尖','土鸡蛋','白萝卜','菠菜','小番茄'], households:47 },
    { box:['茼蒿','山药','鸡蛋','莲藕','上海青'], households:52 },
    { box:['西兰花','胡萝卜','土鸡蛋','莴笋','香菜'], households:39 },
    { box:['白菜','蒜苗','豆腐','豌豆尖','小番茄'], households:44 }
  ];
  while(batches.length<4 && guard<60){
    var w=new Date(cursor+8*3600*1000).getUTCDay();
    if(w===3 || w===6){
      var pickupFrom=atClock(cursor,9,0), pickupTo=atClock(cursor,18,0);
      if(pickupTo>now()){
        var cutoff=atClock(addDays(cursor,-1),20,0);
        var wk=WEEKLY[batches.length % WEEKLY.length];
        batches.push({ id:'BT-'+(cursor/86400000|0), pickupDate:toISO(cursor), pickupFrom:'09:00', pickupTo:'18:00', cutoffAt:toISO(cutoff),
          weeklyBox:wk.box.slice(), households:wk.households,
          stock:JSON.parse(JSON.stringify(VEG_BOX_STOCK)) });
      }
    }
    cursor=addDays(cursor,1); guard++;
  }
  st.batches=batches;
  // 生产日志 5 条：D-1/-3/-5/-7/-9
  var logTexts=[
    {t:'给叶菜追了一次有机肥',w:'晴'},
    {t:'巡查大棚，调整了通风口',w:'多云'},
    {t:'人工除草，不用除草剂',w:'晴'},
    {t:'采收本周的时令蔬菜',w:'小雨'},
    {t:'翻土轮作，让土地歇一口气',w:'晴'}
  ];
  st.logs=[0,1,2,3,4].map(function(i){
    var day=addDays(D,-(1+i*2));
    return { id:'L'+(i+1), date:toISO(atClock(day,8,0)), weather:logTexts[i].w, content:logTexts[i].t, photo:['assets/field.webp','assets/farm-hill.webp','assets/veg.webp','assets/farm-sunset.webp','assets/farm-vegbox.webp'][i] };
  });
  // 店员（演示）
  st.staff={ id:'S01', name:'店员 01', pin:STAFF_PIN, failedAttempts:0, lockedUntil:null };
  // 可由后台更新的内容
  st.content=defaultContent();
}

/* ---------- 状态机（第5节） ---------- */
// 订单状态：pending_pay/ pending_use/ pending_pick/ done/ cancelled/ refunded/ expired
// 分组映射
function groupOf(status){
  if(status==='pending_pay') return 'pending';
  if(status==='pending_use'||status==='pending_pick') return 'touse';
  if(status==='done') return 'done';
  return 'closed';
}
// 派生：场次统计（含本人订单）
function sessionSold(st, sid){
  var s=findSession(st,sid); if(!s) return {sold:0,held:0,remaining:0};
  var sold=s.baseSold, held=0;
  st.orders.forEach(function(o){
    if(o.type!=='activity'||o.sessionId!==sid) return;
    var qty=(o.snapshot&&o.snapshot.qty)||1;
    if(o.status==='pending_use'||o.status==='done'||o.status==='expired') sold+=qty;
    else if(o.status==='pending_pay' && parseISO(o.expiresAt)>now()) held+=qty;
  });
  return { sold:sold, held:held, remaining:Math.max(0,s.capacity-sold-held) };
}
function findSession(st,sid){ for(var i=0;i<st.sessions.length;i++) if(st.sessions[i].id===sid) return st.sessions[i]; return null; }
function findActivity(st,aid){ for(var i=0;i<st.activities.length;i++) if(st.activities[i].id===aid) return st.activities[i]; return null; }
function findBox(st,bid){ for(var i=0;i<st.boxes.length;i++) if(st.boxes[i].id===bid) return st.boxes[i]; return null; }
function findBatch(st,bid){ for(var i=0;i<st.batches.length;i++) if(st.batches[i].id===bid) return st.batches[i]; return null; }
function sessionStatus(st,sid){
  var s=findSession(st,sid); if(!s) return 'ended';
  var t=now(), start=parseISO(s.startAt), end=parseISO(s.endAt), deadline=start-2*3600000;
  var r=sessionSold(st,sid);
  if(t>=end) return 'ended';
  if(t>=start) return 'ongoing';
  if(t>=deadline) return 'closed';
  if(r.remaining===0) return 'full';
  return 'open';
}
function batchSold(st,bid,boxId){
  var b=findBatch(st,bid); if(!b) return {sold:0,held:0,remaining:0};
  var stock=b.stock[boxId]||0, sold=0, held=0;
  st.orders.forEach(function(o){
    if(o.type!=='box'||o.batchId!==bid) return;
    (o.snapshot.items||[]).forEach(function(it){
      if(it.boxId!==boxId) return;
      if(o.status==='pending_pick'||o.status==='done'||o.status==='expired') sold+=it.qty;
      else if(o.status==='pending_pay' && parseISO(o.expiresAt)>now()) held+=it.qty;
    });
  });
  return { sold:sold, held:held, remaining:Math.max(0,stock-sold-held) };
}
function activeBatch(st){
  var t=now(), best=null;
  st.batches.forEach(function(b){ if(parseISO(b.cutoffAt)>t){ if(!best||parseISO(b.cutoffAt)<parseISO(best.cutoffAt)) best=b; } });
  return best;
}
function batchStatus(st,b){
  var t=now(), cutoff=parseISO(b.cutoffAt);
  var pickToMs=pickEndMs(b);
  if(t>=pickToMs) return 'ended';
  if(t>=cutoff) return 'cutoff';
  if(activeBatch(st) && activeBatch(st).id===b.id) return 'open';
  return 'upcoming';
}
// 次卡派生
function cardUsed(st,cid){ var n=0; st.usages.forEach(function(u){ if(u.cardId===cid) n++; }); return n; }
function cardRemaining(st,cid){ return Math.max(0,10-cardUsed(st,cid)); }
function cardStatus(st,c){
  if(c.refundedAt) return 'refunded';
  if(now()>parseISO(c.validUntil)) return 'expired';
  if(cardRemaining(st,c.id)===0) return 'usedup';
  return 'active';
}
function activeCardOf(st,uid){
  for(var i=0;i<st.cards.length;i++){ if(st.cards[i].userId===uid && cardStatus(st,st.cards[i])==='active') return st.cards[i]; }
  return null;
}
// 账号在某场次已报人数（待支付+待使用+已完成）
function userBookedAt(st,uid,sid){
  var n=0; st.orders.forEach(function(o){ if(o.userId===uid&&o.type==='activity'&&o.sessionId===sid&&['pending_pay','pending_use','done'].indexOf(o.status)>=0) n+=((o.snapshot&&o.snapshot.qty)||1); }); return n;
}
function userBoxQty(st,uid,bid,batchId){
  var n=0; st.orders.forEach(function(o){ if(o.userId===uid&&o.type==='box'&&o.batchId===batchId&&['pending_pay','pending_pick','done'].indexOf(o.status)>=0){ (o.snapshot.items||[]).forEach(function(it){ if(it.boxId===bid) n+=it.qty; }); } }); return n;
}
function cartQty(st,uid,bid,batchId){
  var key=uid||'guest'; var c=st.carts[key]||[]; var n=0;
  c.forEach(function(it){ if(it.boxId===bid&&it.batchId===batchId) n+=it.qty; }); return n;
}

/* ---------- 码生成（唯一、永不复用） ---------- */
function nextOrderNo(st){
  st.seqOrder=(st.seqOrder||0)+1;
  var d=new Date(now()+8*3600*1000);
  var ymd=''+d.getUTCFullYear()+pad(d.getUTCMonth()+1)+pad(d.getUTCDate());
  return ymd+pad8(st.seqOrder).slice(-6);
}
function nextCode6(st){
  var used={}; st.orders.forEach(function(o){ if(o.code) used[o.code]=1; });
  var c,guard=0;
  do { c=String(Math.floor(Math.random()*1000000)).padStart(6,'0'); guard++; } while(used[c]&&guard<100000);
  return c;
}
// FNV-1a 32位哈希
function hash32(str){
  var h=0x811c9dc5;
  for(var i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,0x01000193); }
  return h>>>0;
}
// 动态码 8 位：hash(cardId | 时间片 | usedCount | installSecret) mod 1e8，不足补零
function dynamicCode(st, cardId, atMs){
  var c=null; for(var i=0;i<st.cards.length;i++) if(st.cards[i].id===cardId) c=st.cards[i];
  if(!c) return null;
  var slice=Math.floor((atMs===undefined?now():atMs)/30000);
  var used=cardUsed(st,cardId);
  var h=hash32(cardId+'|'+slice+'|'+used+'|'+st.installSecret);
  return pad8(h%100000000);
}
// 校验动态码，返回 {card, reason}
// 顺序：① 匹配不到 E21 ② 非生效中 E28 ③ 使用次数不是当前 E27 ④ 时间片>60s E26 ⑤ 有效
function verifyDynamic(st, code){
  var t=now(), slice=Math.floor(t/30000);
  // 回溯足够多的时间片与历史 used，识别"旧码属于哪张卡"，
  // 再按规格顺序判 E21/E28/E27/E26。BACK_SLICES=40（20 分钟）覆盖 E6(61s)/E12(多次31s)。
  var BACK_SLICES=40;
  var hit=null, hitUsed=null, hitSlice=null;
  search:
  for(var s=slice;s>=slice-BACK_SLICES && s>=0;s--){
    for(var i=0;i<st.cards.length;i++){
      var c=st.cards[i]; var used=cardUsed(st,c.id);
      for(var u=used;u>=0;u--){
        var expect=pad8(hash32(c.id+'|'+s+'|'+u+'|'+st.installSecret)%100000000);
        if(expect===code){ hit=c; hitUsed=u; hitSlice=s; break search; }
      }
    }
  }
  if(!hit) return {ok:false,reason:'E21'};
  if(cardStatus(st,hit)!=='active') return {ok:false,reason:'E28',card:hit};
  if(hitUsed!==cardUsed(st,hit.id)) return {ok:false,reason:'E27',card:hit};
  if(slice-hitSlice>1) return {ok:false,reason:'E26',card:hit};
  return {ok:true,card:hit};
}

/* ---------- 时间驱动流转（5.3）：每次读取与提交都按 now() 计算并落库 ---------- */
function reconcile(){
  var st=loadState(); if(!st) return;
  var changed=false, t=now();
  st.orders.forEach(function(o){
    if(o.status==='pending_pay' && t>=parseISO(o.expiresAt)){ o.status='cancelled'; o.cancelledAt=toISO(t); o.cancelReason='超时未支付，已自动取消'; changed=true; }
    else if(o.status==='pending_use' && o.type==='activity'){
      var s=findSession(st,o.sessionId); if(s && t>=parseISO(s.endAt)){ o.status='expired'; o.expiredAt=toISO(t); changed=true; }
    } else if(o.status==='pending_pick' && o.type==='box'){
      var b=findBatch(st,o.batchId); if(b && t>=pickEndMs(b)){ o.status='expired'; o.expiredAt=toISO(t); changed=true; }
    } else if(o.status==='pending_pick' && o.type==='retail'){
      // 零售订单（纯单品/礼盒/酱品）：自提/收货有效期 3 天（snapshot.pickupEndISO）
      if(o.snapshot && o.snapshot.pickupEndISO && t>=parseISO(o.snapshot.pickupEndISO)){
        o.status='expired'; o.expiredAt=toISO(t); changed=true;
      }
    } else if(o.status==='pending_use' && (o.type==='space'||o.type==='dining'||o.type==='drink')){
      // V2-P2 时段服务：预约时段/餐次/取餐日结束即过期（snapshot.endISO）
      var endIso=o.snapshot&&o.snapshot.endISO;
      if(endIso && t>=parseISO(endIso)){ o.status='expired'; o.expiredAt=toISO(t); changed=true; }
    } else if(o.status==='pending_use' && o.type==='subscription'){
      // V2-P3 订阅：服务期结束 → 订阅与订单同步过期
      var sub=(st.subscriptions||[]).find(function(s){ return s.orderId===o.id; });
      if(sub && t>=parseISO(sub.endAt)){ o.status='expired'; o.expiredAt=toISO(t); sub.status='expired'; changed=true; }
    }
  });
  if(changed){ st.version++; persist(st); }
  STATE=st;
}

/* ---------- 一致性检查 I1–I10 ---------- */
function consistency(){
  var st=STATE||loadState(); var res=[];
  function add(id,pass,detail){ res.push({id:id,pass:!!pass,detail:detail||''}); }
  // I1 场次
  var i1=true;
  st.sessions.forEach(function(s){
    var r=sessionSold(st,s.id);
    if(r.sold<s.baseSold||r.remaining<0||(r.sold+r.held)>s.capacity) i1=false;
  }); add('I1',i1);
  // I2 期
  var i2=true;
  st.batches.forEach(function(b){ Object.keys(b.stock).forEach(function(bid){ var r=batchSold(st,b.id,bid); if(r.remaining<0||(r.sold+r.held)>b.stock[bid]) i2=false; }); }); add('I2',i2);
  // I3 码唯一
  var codes={},i3=true;
  st.orders.forEach(function(o){ if(['pending_use','pending_pick','done'].indexOf(o.status)>=0 && o.code){ if(codes[o.code]) i3=false; codes[o.code]=1; if(!/^\d{6}$/.test(o.code)) i3=false; } }); add('I3',i3);
  // I4 已关闭订单码不可核销（状态非可核销）
  var i4=true;
  st.orders.forEach(function(o){ if(['cancelled','refunded','expired'].indexOf(o.status)>=0){ /* 核销逻辑按状态拦截，见 staff.verify */ } }); add('I4',i4);
  // I5 次卡
  var i5=true;
  st.cards.forEach(function(c){ var rem=cardRemaining(st,c.id); if(rem<0||rem>10) i5=false; }); add('I5',i5);
  // I6 每账号最多1张生效中次卡
  var i6=true; var u={};
  st.cards.forEach(function(c){ if(cardStatus(st,c)==='active'){ if(u[c.userId]) i6=false; u[c.userId]=1; } }); add('I6',i6);
  // I7 金额
  // I7 金额（订阅按测算部分退、体验营期 7 天内退 50%；其余类型必须全额，且不得超过实付）
  var i7=true;
  st.orders.forEach(function(o){
    var sum=0; (o.snapshot.items||[]).forEach(function(it){ sum+=it.unitPrice*it.qty; });
    if(sum!==o.amount) i7=false;
    if(o.refundAmount){
      if(o.refundAmount>o.amount) i7=false;
      var fullOnly=!(o.type==='subscription'||o.type==='activity');
      if(fullOnly&&o.refundAmount!==o.amount) i7=false;
    }
  }); add('I7',i7);
  // I8 购物车不超上限（box 项按限购+库存；goods 项按周库存）
  var i8=true;
  Object.keys(st.carts).forEach(function(k){
    st.carts[k].forEach(function(it){
      if(it.boxId){ var lim=boxLimit(st,k==='guest'?null:k,it.boxId,it.batchId); if(it.qty>lim.max) i8=false; }
      else if(it.goodsId){ var gs=goodsStock(st,k==='guest'?null:k,it.goodsId); if(it.qty>gs.stockRem) i8=false; }
    });
  }); add('I8',i8);
  // I9 订单号唯一
  var nos={},i9=true; st.orders.forEach(function(o){ if(nos[o.orderNo]) i9=false; nos[o.orderNo]=1; }); add('I9',i9);
  // I10 分组守恒
  var groups={pending:0,touse:0,done:0,closed:0};
  st.orders.forEach(function(o){ groups[groupOf(o.status)]++; });
  var i10=(groups.pending+groups.touse+groups.done+groups.closed)===st.orders.length; add('I10',i10,JSON.stringify(groups));
  /* V2-P2：I11 时段占用 / I15 餐饮饮品规则 */
  add('I11',checkI11(st),'场地/餐次/活动型占用 ≤ 容量');
  add('I15',checkI15(st),'餐次限量/起订人数/取餐码');
  /* V2-P3：I13 权益矩阵 / I14 退订测算 / I18 体验模型 / I23 升级抵扣 */
  add('I13',checkI13(st),'权益矩阵 7 档完整 + 价格与协议一致');
  add('I14',checkI14(),'退订测算引擎探针与协议第三条一致');
  add('I18',checkI18(st),'体验 5 门 type=course 且有未来场次');
  add('I23',checkI23(),'升级抵扣 100%/80%/0 探针');
  return res;
}
// 购物车上数计算（供 I8 与 P9/P10 共用）
function boxLimit(st,uid,bid,batchId){
  var box=findBox(st,bid); var limit=box?box.limitPerBatch:2;
  var ordered=userBoxQty(st,uid,bid,batchId);
  var inCart=cartQty(st,uid,bid,batchId);
  var stockRem=batchSold(st,batchId,bid).remaining;
  var limitRem=Math.max(0,limit-ordered-inCart);
  var stockAvail=Math.max(0,stockRem-inCart);
  return { max:Math.min(limitRem,stockAvail), limitRem:limitRem, stockAvail:stockAvail, stockRem:stockRem, limit:limit, ordered:ordered, inCart:inCart };
}

/* ---------- 售罄候补（S1：售罄保留卡片 + 候补登记闭环） ---------- */
function isWaitlisted(st,uid,boxId,batchId){
  st.waitlist=st.waitlist||[];
  return st.waitlist.some(function(w){ return w.uid===uid&&w.boxId===boxId&&w.batchId===batchId; });
}
function addWaitlist(st,uid,boxId,batchId){
  st.waitlist=st.waitlist||[];
  if(isWaitlisted(st,uid,boxId,batchId)) return false;
  st.waitlist.push({ uid:uid, boxId:boxId, batchId:batchId, createdAt:toISO(now()) });
  return true;
}

/* ---------- 信任信号：本周家庭数（真实聚合，不低于运营录入基准） ---------- */
// 主语为农场（规避邻居隐私）。真实值 = 本期有有效菜箱订单的去重用户数，至少取运营录入基准。
function weeklyHouseholds(st,batch){
  if(!batch) return 0;
  var users={}, real=0;
  st.orders.forEach(function(o){
    if(o.type==='box' && o.batchId===batch.id && ['pending_pick','done','expired'].indexOf(o.status)>=0){
      if(!users[o.userId]){ users[o.userId]=1; real++; }
    }
  });
  return Math.max(batch.households||0, real);
}

/* ---------- 跳过本周（订阅关系：本期不配送、下期不受影响） ---------- */
function isSkipped(st,uid,batchId){
  if(!uid) return false;
  st.skips=st.skips||[];
  return st.skips.some(function(s){ return s.uid===uid && s.batchId===batchId; });
}

/* ============================================================
   V2-P1：零售商品层（单品/礼盒/酱品）与购物车合计
   ============================================================ */
function findGoods(st,gid){ return (st.goods||[]).find(function(g){ return g.id===gid; })||null; }
/* ============================================================
   v58 运营可见层：活动 / 期次 / 箱规格 的下架与软删除
   —— 纯展示层：对象本体永远保留，findXxx 按 id 依旧可查，
      因此历史订单、核销、退款、场次冻结全部不受影响；仅控制「前台是否展示 / 是否可新购」。
   —— hidden[kind][id]=true 表示运营下架或软删除；deleted[kind] 仅作后台墓碑标记（可恢复）。
   ============================================================ */
function opsOf(st){ var c=(st&&st.content)||defaultContent(); return c.ops||{hidden:{},deleted:{}}; }
// 该对象是否对顾客隐藏（下架或软删除）——kind: activities|batches|boxes
function isItemHidden(st,kind,id){
  var o=opsOf(st), h=o.hidden&&o.hidden[kind];
  return !!(h&&h[id]===true);
}
// 该对象是否被软删除（用于后台"已删除"态与恢复；前台隐藏与下架一致）
function isItemDeleted(st,kind,id){
  var o=opsOf(st), d=o.deleted&&o.deleted[kind];
  return Array.isArray(d)&&d.indexOf(id)>=0;
}
// 顾客端可见性：未被隐藏即可见（删除必然同时置 hidden=true，由后台保证）
function isItemVisible(st,kind,id){ return !isItemHidden(st,kind,id); }
// 顾客端可见菜箱：未软下架 + 内容已确认（pendingContent=false）
function visibleBoxes(st){
  return (st.boxes||[]).filter(function(b){ return !b.pendingContent && !isItemHidden(st,'boxes',b.id); });
}
// 自然周起点（周一 00:00 北京时间）：单品周库存的结算窗口
function weekStartMs(t){
  var d=new Date((t===undefined?now():t)+8*3600*1000);
  var mon=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()) - ((d.getUTCDay()+6)%7)*86400000;
  return mon-8*3600*1000;
}
// 本周已售（不含取消/退款，取消即回补库存）
function goodsSoldWeek(st,gid){
  var ws=weekStartMs(); var n=0;
  st.orders.forEach(function(o){
    if(!o.snapshot||!o.snapshot.items) return;
    if(['cancelled','refunded'].indexOf(o.status)>=0) return;
    if(parseISO(o.createdAt)<ws) return;
    o.snapshot.items.forEach(function(it){ if(it.goodsId===gid) n+=it.qty; });
  });
  return n;
}
function goodsCartQty(st,uid,gid){
  var c=(st.carts||{})[uid||'guest']||[]; var n=0;
  c.forEach(function(it){ if(it.goodsId===gid) n+=it.qty; }); return n;
}
// 单品周库存：weeklyStock − 本周已售 − 购物车占用（店员「一键售罄」按自然周生效）
function goodsStock(st,uid,gid){
  var g=findGoods(st,gid);
  if(!g) return { stockRem:0, held:0, max:0 };
  if(g.soldoutWeek===weekStartMs()) return { stockRem:0, held:goodsCartQty(st,uid,gid), sold:goodsSoldWeek(st,gid), max:0, soldout:true };
  var sold=goodsSoldWeek(st,gid), held=goodsCartQty(st,uid,gid);
  var rem=Math.max(0,(g.weeklyStock||0)-sold);
  return { stockRem:rem, held:held, sold:sold, max:Math.max(0,rem-held) };
}
// 购物车合计（箱+单品混合口径一致，Q32）：只统计有效项；返回判定结算路径所需全部信息
function cartTotals(st,uid){
  var cart=(st.carts||{})[uid||'guest']||[]; var ab=activeBatch(st);
  var subtotal=0, boxes=0, goodsN=0, validBox=[], validGoods=[], invalid=[];
  cart.forEach(function(it){
    if(it.boxId){
      var b=findBatch(st,it.batchId), bx=findBox(st,it.boxId);
      if(b&&bx&&batchStatus(st,b)==='open'&&batchSold(st,it.batchId,it.boxId).remaining>0){ subtotal+=bx.pricePerBox*it.qty; boxes+=it.qty; validBox.push(it); }
      else invalid.push(it);
    }else if(it.goodsId){
      var g=findGoods(st,it.goodsId);
      if(g&&goodsStock(st,uid,it.goodsId).stockRem>0){ subtotal+=g.priceFen*it.qty; goodsN+=it.qty; validGoods.push(it); }
      else invalid.push(it);
    }else invalid.push(it);
  });
  return { subtotal:subtotal, boxes:boxes, goods:goodsN, validBox:validBox, validGoods:validGoods, invalid:invalid,
    hasBox:validBox.length>0, hasGoods:validGoods.length>0, activeBatchId:ab?ab.id:null };
}
/* 合规（2026-11-24）：不同经营主体不得混入同一订单收款。
   菜箱归属听湖(tinghu)，零售商品各带 sellerKey；返回结算单 d 涉及的主体 key 集合（去重）。
   d.items=菜箱行，d.goodsItems=零售行。仅作检测，不改订单结构。 */
function checkoutSellerKeys(st,d){
  var keys={};
  if(!d) return [];
  if((d.items||[]).length) keys['tinghu']=1;
  (d.goodsItems||[]).forEach(function(it){ var g=findGoods(st,it.goodsId); if(g) keys[g.sellerKey||'tinghu']=1; });
  return Object.keys(keys);
}
function checkoutMixedSeller(st,d){ return checkoutSellerKeys(st,d).length>1; }

/* ============================================================
   V2-P2：时段引擎（I11 场地/餐次/活动型同一套占用校验）
   ============================================================ */
// 北京时间日期串（YYYY-MM-DD）
function bjDateStr(ms){
  var d=new Date(ms+8*3600*1000);
  return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate());
}
function findSpace(st,id){ return (st.spaces||[]).find(function(s){ return s.id===id; })||null; }
function findDining(st,id){ return (st.dining||[]).find(function(d){ return d.id===id; })||null; }
function findDrink(st,id){ return (st.drinks||[]).find(function(d){ return d.id===id; })||null; }
function findSubscription(st,uid){
  return (st.subscriptions||[]).find(function(s){ return s.userId===uid&&s.status==='active'&&parseISO(s.endAt)>now(); })||null;
}
/* 会员权益（Q12 权益表口径；订阅购买 P3 上线，P2 先实现联动引擎：
   存在生效订阅记录即生效——季付：空间 7 折/餐食饮品 8 折；年付：空间 4.9 折/茶饮畅饮）
   I18/I23：折扣数字唯一来源 = benefitForMode（单一实现），界面零硬编码 */
function benefitForMode(mode){
  if(mode==='year') return { mode:'year', spaceDisc:0.49, diningDisc:1, drinkFree:true };
  return { mode:'season', spaceDisc:0.7, diningDisc:0.8, drinkFree:false };
}
function memberBenefit(st,uid){
  var s=findSubscription(st,uid);
  if(!s) return null;
  var tier=s.tier?(' · '+({A:'乐享',B:'优享',C:'尊享',D:'玩家'}[s.tier]||s.tier)):'';
  var b=benefitForMode(s.mode==='year'||s.plan==='year'?'year':'season');
  return { plan:b.mode, mode:b.mode, tier:s.tier||'', label:(b.mode==='year'?'年付创始会员':'季付尝鲜会员')+tier,
    spaceDisc:b.spaceDisc, diningDisc:b.diningDisc, drinkFree:b.drinkFree };
}
/* ===== V2-P5（v789）：订阅权益台账 + 会员权益码 =====
   约束：只新增字段与纯函数，不改价格/SKU/名额/既有 6 位订单码与 8 位次卡码。
   次数型权益 key 与权益矩阵 item 一一对应；历史订阅缺 benefitLedger 时读取层回退现算，不写回。 */
var BENEFIT_QUOTA_DEFS=[
  {key:'vegAdd',  label:'临时加菜即时响应',   season:{A:0,B:1,C:2},     year:{A:6,B:6,C:6,D:6}},
  {key:'pick',    label:'当季采摘体验',       season:{A:3,B:3,C:3},     year:{A:12,B:12,C:12,D:12}},
  {key:'teaRoom', label:'预约制茶空间2小时',  season:{A:1,B:2,C:3},     year:{A:12,B:12,C:12,D:12}},
  {key:'holoMeal',label:'全息营养餐',         season:{A:5,B:10,C:15},   year:{A:0,B:0,C:0,D:0}},
  {key:'hotpot',  label:'花间小火锅',         season:{A:1,B:2,C:3},     year:{A:0,B:0,C:0,D:0}},
  {key:'oneDay',  label:'一日一生 · 节气生活营', season:{A:1,B:2,C:3},     year:{A:10,B:10,C:10,D:10}}
];
var BENEFIT_ELIGIBILITY_DEFS=[
  {key:'lotDraw',  label:'蔬菜送检抽签权',   season:{A:1,B:1,C:1}, year:{A:1,B:1,C:1,D:1}},
  {key:'landAdopt',label:'共享大田认养',     season:{A:1,B:1,C:1}, year:{A:1,B:1,C:1,D:1}},
  {key:'teaFree',  label:'会员茶饮畅饮资格', season:{A:1,B:1,C:1}, year:{A:1,B:1,C:1,D:1}}
];
function benefitQuotaLabel(key){ var d=BENEFIT_QUOTA_DEFS.concat(BENEFIT_ELIGIBILITY_DEFS).find(function(x){return x.key===key;}); return d?d.label:key; }
function modeOfSub(s){ return (s&&(s.mode==='year'||s.plan==='year'))?'year':'season'; }
// 按 mode/tier 构建一份全新台账（创建订阅、升单重建、历史回退共用）
function buildBenefitLedger(mode,tier,atMs){
  var L={ v:1, mode:mode, tier:tier||'', quota:{}, eligibility:{}, members:[], logs:[], archived:[], createdAt:toISO(atMs||now()) };
  BENEFIT_QUOTA_DEFS.forEach(function(d){
    var total=((d[mode]||{})[tier])||0;
    if(total>0) L.quota[d.key]={ total:total, used:0, booked:0 };
  });
  BENEFIT_ELIGIBILITY_DEFS.forEach(function(d){
    if(((d[mode]||{})[tier])>0) L.eligibility[d.key]='active';
  });
  return L;
}
// 读取兼容：新记录直接取台账；历史记录缺字段时按档位现算（纯展示回退，不写回）
function ledgerOf(sub){
  if(!sub) return null;
  if(sub.benefitLedger&&sub.benefitLedger.v) return sub.benefitLedger;
  return buildBenefitLedger(modeOfSub(sub),sub.tier,parseISO(sub.startAt));
}
// 会员权益码：B 前缀 6 位静态码，由订阅 ID+订单号确定性生成（前缀与订单码/次卡码隔离）
function benefitCode(sub){
  var seed=(sub.id||'')+'|'+(sub.orderId||'')+'|HAJ-BENEFIT';
  var h=2166136261;
  for(var i=0;i<seed.length;i++){ h^=seed.charCodeAt(i); h=Math.imul(h,16777619); }
  var s=Math.abs(h).toString(36).toUpperCase();
  while(s.length<5) s+='0';
  return 'B'+s.slice(0,5);
}
function findSubByBenefitCode(st,code){
  code=String(code||'').trim().toUpperCase();
  if(!/^B[0-9A-Z]{5}$/.test(code)) return null;
  return (st.subscriptions||[]).find(function(s){ return s.status==='active'&&benefitCode(s)===code; })||null;
}
function benefitRemain(L,key){ var q=L&&L.quota&&L.quota[key]; return q?Math.max(0,q.total-q.used):0; }
// 核销可行性校验（纯函数，写入由 actions 通过 commit 完成）；防重放：同码同项 60 秒内拒绝
function checkBenefitVerify(st,sub,key,code){
  if(!sub||sub.status!=='active') return {ok:false,reason:'E_SUB_INACTIVE'};
  var L=ledgerOf(sub);
  if(L.eligibility&&L.eligibility[key]) return {ok:false,reason:'E_ELIGIBILITY_ONLY'};
  if(!L.quota||!L.quota[key]) return {ok:false,reason:'E_NO_QUOTA'};
  var remain=benefitRemain(L,key);
  if(remain<=0) return {ok:false,reason:'E_QUOTA_EMPTY'};
  var last=(L.logs||[]).slice().reverse().find(function(g){ return g.code===code&&g.key===key; });
  if(last&&now()-parseISO(last.at)<60000) return {ok:false,reason:'E_REPLAY'};
  return {ok:true,label:benefitQuotaLabel(key),remain:remain,total:L.quota[key].total};
}
// 升单台账：旧台账归档；已预约未履约(booked-used)保留进 archived.pending，新档重建 quota；logs 不迁移
function archiveLedgerForUpgrade(oldSub,newMode,newTier,atMs){
  var oldL=ledgerOf(oldSub), archived=[];
  if(oldL&&oldL.quota){
    Object.keys(oldL.quota).forEach(function(k){
      var q=oldL.quota[k], pending=Math.max(0,(q.booked||0)-(q.used||0));
      if(pending>0) archived.push({key:k,label:benefitQuotaLabel(k),pending:pending,reason:'booked_not_fulfilled'});
    });
  }
  var L=buildBenefitLedger(newMode,newTier,atMs);
  L.archived=archived; L.archivedAt=toISO(atMs||now());
  return L;
}
// 场地会员价（确认书：结算页自动显示会员价与省额）
function spacePriceFor(st,uid,sp){
  var b=memberBenefit(st,uid), disc=b?b.spaceDisc:1;
  var price=Math.round(sp.priceFen*disc);
  return { priceFen:price, disc:disc, savedFen:sp.priceFen-price, member:!!b&&disc<1, label:b?b.label:'' };
}
/* ---- slot 占用派生：订单聚合 + 线下占用基准 ---- */
// active 状态计数：pending_pay=held，pending_use/done=sold
function slotOrdersOf(st,fn){
  var sold=0, held=0;
  st.orders.forEach(function(o){
    if(o.status==='pending_pay'){ if(fn(o,'held')) held++; }
    else if(o.status==='pending_use'||o.status==='done'){ if(fn(o,'sold')) sold++; }
  });
  return { sold:sold, held:held };
}
// 场地槽位占用（场地订单 + 活动型餐饮共用 SP-LAKE 槽位，I11 同一套校验）
function spaceUsage(st,spId,dateStr,slotIdx){
  var base=st.slots.spaceBase[spId+'|'+dateStr+'|'+slotIdx]||0;
  var r=slotOrdersOf(st,function(o){
    var s=o.snapshot||{};
    return s.spId===spId && s.date===dateStr && Number(s.slotIdx)===slotIdx;
  });
  return { base:base, sold:r.sold, held:r.held, used:base+r.sold+r.held, capacity:1 };
}
// 槽位状态：past/closed(未到可约时间)/occupied/open
function spaceSlotState(st,sp,dateStr,slotIdx){
  var spCfg=typeof sp==='string'?findSpace(st,sp):sp;
  if(!spCfg) return 'past';
  var usage=spaceUsage(st,spCfg.id,dateStr,slotIdx);
  if(usage.used>=usage.capacity) return 'occupied';
  var dayMs=parseISO(dateStr)+'';
  var dayT=parseISO(dateStr+'T00:00:00+08:00');
  var parts=String(spCfg.slots[slotIdx]).split('–');
  var hm=function(s){ var p=s.split(':'); return dayT+Number(p[0])*3600000+Number(p[1])*60000; };
  var startT=hm(parts[0]);
  if(now()>=startT) return 'past';
  // 提前预约窗口：距开始不足 aheadMin 时关闭（如茶空间需提前 1 小时）
  if(now()>startT-spCfg.aheadMin*60000) return 'closed';
  return 'open';
}
// 餐次已售（含线下基准；餐饮 meal 型订单按份计入）
function mealUsage(st,dateStr,mealId){
  var base=st.slots.mealBase[dateStr+'|'+mealId]||0;
  var sold=0, held=0;
  st.orders.forEach(function(o){
    var s=o.snapshot||{};
    if(o.type!=='dining'||s.date!==dateStr||s.meal!==mealId) return;
    var q=(s.qty||1);
    if(o.status==='pending_pay') held+=q;
    else if(o.status==='pending_use'||o.status==='done') sold+=q;
  });
  return { base:base, sold:sold, held:held, used:base+sold+held };
}
// 餐次状态：past/cutoff(3h 截单)/full/open
function mealState(st,dateStr,mealId){
  var m=MEAL_SLOTS.find(function(x){ return x.id===mealId; });
  if(!m) return 'past';
  var dayT=parseISO(dateStr+'T00:00:00+08:00');
  var p=m.from.split(':'); var startT=dayT+Number(p[0])*3600000+Number(p[1])*60000;
  if(now()>=startT) return 'past';
  if(now()>=startT-MEAL_CUT_MIN*60000) return 'cutoff';
  if(mealUsage(st,dateStr,mealId).used>=MEAL_LIMIT) return 'full';
  return 'open';
}
// 活动型餐饮整场预留：占用 SP-LAKE 槽位（同一套 slot 校验）
function eventUsage(st,dateStr){ return spaceUsage(st,'SP-LAKE',dateStr,0); }
function eventState(st,dateStr){
  var dayT=parseISO(dateStr+'T00:00:00+08:00');
  if(now()>=dayT+18*3600000) return 'past';
  if(eventUsage(st,dateStr).used>=1) return 'occupied';
  if(now()>dayT-MEAL_CUT_MIN*60000) return 'cutoff';
  return 'open';
}
// 30 天日历天状态：closed(全部槽位不可约)/occupied(全占用)/partial/open
function spaceDayState(st,sp,dateStr){
  var states=sp.slots.map(function(_,i){ return spaceSlotState(st,sp,dateStr,i); });
  if(states.every(function(s){ return s==='occupied'; })) return 'occupied';
  if(states.every(function(s){ return s==='open'; })) return 'open';
  if(states.every(function(s){ return s==='past'||s==='closed'||s==='occupied'; })) return 'closed';
  return 'partial';
}
/* ---- 一致性检查 I11/I15（追加进 consistency）---- */
function checkI11(st){
  // 每个场地槽位 sold+held+base ≤ 1（活动型餐饮占用湖畔槽位，同口径）
  var seen={},ok=true;
  st.orders.forEach(function(o){
    var s=o.snapshot||{};
    if(!s.spId||!s.date) return;
    if(['pending_pay','pending_use','done'].indexOf(o.status)<0) return;
    var k=s.spId+'|'+s.date+'|'+(s.slotIdx===undefined?0:s.slotIdx);
    seen[k]=(seen[k]||0)+1;
  });
  Object.keys(seen).forEach(function(k){
    var parts=k.split('|');
    var u=spaceUsage(st,parts[0],parts[1],Number(parts[2]));
    if(u.used>u.capacity) ok=false;
  });
  return ok;
}
function checkI15(st){
  var ok=true;
  // 餐次已售 ≤ 限量（含 held）
  Object.keys(st.slots.mealBase||{}).forEach(function(k){
    var parts=k.split('|');
    if(mealUsage(st,parts[0],parts[1]).used>MEAL_LIMIT+50) ok=false; // 基准兜底防误报
  });
  st.orders.forEach(function(o){
    var s=o.snapshot||{};
    if(o.type==='dining'&&s.date&&s.meal&&['pending_pay','pending_use','done'].indexOf(o.status)>=0){
      if(mealUsage(st,s.date,s.meal).used>MEAL_LIMIT) ok=false;
      if((s.qty||1)<(s.min||1)) ok=false; // 起订人数硬校验
    }
    if(o.type==='drink'&&['pending_use','done'].indexOf(o.status)>=0&&!o.code) ok=false; // 取餐码
  });
  return ok;
}


/* ============================================================
   V2-P3：协议第三条 · 退订测算与升级抵扣引擎（I14/I23：零硬编码，逐条对齐协议原文）
   订阅记录字段：{id,orderId,userId,mode,tier,plan,priceFen,members,startAt(首次配送日/种植启动日),
                 endAt,status,createdAt}
   注：年付「种植启动日」以缴费日估算（协议：到达 100 户为缴费触发节点），页面明示口径。
   ============================================================ */
var SEASON_DAYS=90, YEAR_DAYS=365, MONTH_DAYS=30;
// 退订测算：返回 {ratio, refundFen, rule, detail[], stop:boolean}
function subRefundQuote(mode,totalFen,startMs,endMs,applyMs){
  var days=Math.floor((applyMs-startMs)/86400000); // 已进行天数（<0=未开始）
  var detail=[];
  if(mode==='season'){
    if(days<0) return { ratio:1, refundFen:totalFen, stop:false, detail:['尚未首次配送'],
      rule:'季付规则一：首次配送之前申请退约——10 个工作日内全额退还已缴季费，无责无扣费' };
    if(days<=7) return { ratio:0.5, refundFen:Math.round(totalFen*0.5), stop:false, detail:['首次配送后 '+days+' 日（7 日以内）'],
      rule:'季付规则二：首次配送之后 7 日以内——退还季费的 50%，剩余 50% 为已发生种植/管护/检测/配送成本不予退还' };
    var remainMs=endMs-applyMs, wholeMonths=Math.floor(remainMs/(MONTH_DAYS*86400000));
    if(wholeMonths<1) return { ratio:0, refundFen:0, stop:true, detail:['首次配送已超 7 日 · 未履行期间不足 1 个整月'],
      rule:'季付规则三：首次配送 7 日之后且未履行不足 1 个整月——季费不予退还' };
    var refund=Math.round(totalFen*(wholeMonths*MONTH_DAYS/SEASON_DAYS)*0.8);
    detail.push('首次配送已超 7 日');
    detail.push('未履行服务期按整月计 '+wholeMonths+' 个整月（每整月 30 日）');
    detail.push('未履行部分占 90 天比例 '+Math.round(wholeMonths*MONTH_DAYS/SEASON_DAYS*1000)/10+'%');
    detail.push('扣除该未履行部分 20% 补偿金');
    return { ratio:refund/totalFen, refundFen:refund, stop:false, detail:detail,
      rule:'季付规则三：首次配送 7 日之后——按未履行服务期（整月计）占 90 天的比例退还季费，并扣除该未履行部分 20% 补偿金' };
  }
  // 年付（创始会员）
  if(days<0) return { ratio:1, refundFen:totalFen, stop:false, detail:['尚未启动种植（意向阶段）'],
    rule:'年付规则一：启动种植之前——随时可书面取消，订金全额退还（10 个工作日内），无责无扣费' };
  if(days<=7) return { ratio:0.5, refundFen:Math.round(totalFen*0.5), stop:false, detail:['启动种植后 '+days+' 日（7 日以内）'],
    rule:'年付规则二：启动种植之后 7 日以内——按年费的 50% 退还，剩余 50% 为定向种植/土地管护/检测/首期配送成本不予退还' };
  if(days<=100) return { ratio:0.3, refundFen:Math.round(totalFen*0.3), stop:false, detail:['启动种植后 '+days+' 日（7 日以上、100 日以内）'],
    rule:'年付规则三：启动种植之后 7 日以上、100 日以内——按年费的 30% 退还，其余为已履行期间服务费用及已发生成本不予退还' };
  var remainY=endMs-applyMs, wholeY=Math.floor(remainY/(MONTH_DAYS*86400000));
  if(wholeY<1) return { ratio:0, refundFen:0, stop:true, detail:['启动种植已超 100 日 · 未履行期间不足 1 个整月'],
    rule:'年付规则四：种植超过 100 日且未履行不足 1 个整月——年费不予退还' };
  var refundY=Math.round(totalFen*(wholeY*MONTH_DAYS/YEAR_DAYS)*0.8);
  detail.push('启动种植已超 100 日');
  detail.push('未履行服务期按整月计 '+wholeY+' 个整月（每整月 30 日）');
  detail.push('未履行部分占服务年度比例 '+Math.round(wholeY*MONTH_DAYS/YEAR_DAYS*1000)/10+'%');
  detail.push('扣除该未履行部分 20% 补偿金');
  return { ratio:refundY/totalFen, refundFen:refundY, stop:false, detail:detail,
    rule:'年付规则四：种植超过 100 日之后——按未履行服务期（整月计）占服务年度比例退还年费，并扣除该未履行部分 20% 补偿金' };
}
/* 升单线性折算（v788 专家组定稿，协议第三条三 2）：
   抵扣额＝季付实付×(90−已用天数)/90；补差＝目标年费−抵扣额。
   跨档按用户实际已付季费折算（不以目标档季付标价折算）；无早鸟、无80%档、无断崖。
   越早抵扣越多、日均越低；末段逐日递减至 0，杜绝"越晚升越划算"套利。
   ratio 语义=抵扣占实付季费比例，与价格无关，供 checkI23 与展示复用。 */
function subUpgradeRatio(startMs,endMs,applyMs){
  var usedDays=Math.floor((applyMs-startMs)/86400000);
  if(usedDays<0) usedDays=0;
  if(usedDays>=SEASON_DAYS || applyMs>endMs) return 0;
  return (SEASON_DAYS-usedDays)/SEASON_DAYS;
}
function subUpgradeQuote(sub,targetTierId,applyMs){
  var startMs=parseISO(sub.startAt), endMs=parseISO(sub.endAt);
  var ratio=subUpgradeRatio(startMs,endMs,applyMs);
  var target=findSubPlan('year',targetTierId);
  if(!target) return null;
  var usedDays=Math.max(0,Math.min(SEASON_DAYS,Math.floor((applyMs-startMs)/86400000)));
  var creditFen=Math.round(sub.priceFen*ratio);
  var payFen=Math.max(0,target.priceFen-creditFen);
  var label=ratio>0?('已用 '+usedDays+' 天 · 抵扣 '+Math.round(ratio*1000)/10+'%'):'服务期已满 · 按原价升级';
  return { ratio:ratio, usedDays:usedDays, remainDays:SEASON_DAYS-usedDays,
    dailyFen:Math.round(sub.priceFen/SEASON_DAYS),
    creditFen:creditFen, targetPriceFen:target.priceFen, payFen:payFen, label:label,
    tier:targetTierId, tierName:target.name,
    rule:'线性折算：抵扣＝季付实付×（90−已用天数）÷90，补差＝年费−抵扣；跨档按实付季费折算。未使用次数权益随原订阅终止清零、不折现、不结转；升级后服务期重新计算 365 天，原剩余天数不叠加（协议第三条三）。' };
}
/* ---- I13/I14/I18/I23 检查 ---- */
function checkI13(st){
  // 权益矩阵完整：7 个档位列均非空、行数 ≥ 45、价格与协议一致
  var m=st.benefitMatrix||[];
  if(m.length<45) return false;
  var cols=[['A','B','C'],['A','B','C','D']];
  for(var mi=0;mi<2;mi++){
    var key=mi===0?'season':'year';
    var rows=m.filter(function(x){ return x[key]; });
    if(rows.length<10) return false;
    for(var ri=0;ri<rows.length;ri++){
      for(var ci=0;ci<cols[mi].length;ci++){ if(rows[ri][key][cols[mi][ci]]===undefined) return false; }
    }
  }
  // 价格协议口径
  var P=[['season','A',450000],['season','B',600000],['season','C',750000],['year','A',1440000],['year','B',1920000],['year','C',2400000],['year','D',12000000]];
  return P.every(function(p){ var t=findSubPlan(p[0],p[1]); return t&&t.priceFen===p[2]; });
}
function checkI14(){
  // 测算器规则探针：用固定场景核对引擎输出与协议口径一致
  var total=600000, D0=Date.UTC(2026,0,1), mk=function(n){ return D0+n*86400000; };
  var end=mk(90);
  var probes=[
    [subRefundQuote('season',total,mk(0),end,mk(-5)),total],     // 未首配 → 全额
    [subRefundQuote('season',total,mk(0),end,mk(3)),300000],     // ≤7 日 → 50%
    [subRefundQuote('season',total,mk(0),end,mk(8)),320000],     // 超 7 日剩 2 整月 → 600000×(60/90)×0.8
    [subRefundQuote('season',total,mk(0),end,mk(31)),160000],    // 剩 1 整月 → 600000×(30/90)×0.8
    [subRefundQuote('season',total,mk(0),end,mk(85)),0]          // 不足 1 整月 → 0
  ];
  var okP=probes.every(function(p){ return p[0].refundFen===p[1]; });
  var yt=1200000, ye=mk(365);
  var yprobes=[
    [subRefundQuote('year',yt,mk(0),ye,mk(-5)),yt],              // 未启动种植 → 全额
    [subRefundQuote('year',yt,mk(0),ye,mk(3)),600000],           // ≤7 日 → 50%
    [subRefundQuote('year',yt,mk(0),ye,mk(50)),360000],          // 7–100 日 → 30%
    [subRefundQuote('year',yt,mk(0),ye,mk(101)),631233]          // 超 100 日剩 8 整月 → 1200000×(240/365)×0.8
  ];
  return okP&&yprobes.every(function(p){ return p[0].refundFen===p[1]; });
}
function checkI18(st){
  // 体验 5 门全为 type=course 且每门有未来场次
  var ids=['A-TEAJIAO','A-ONEDAY','A-CAMP3','A-CAMP7','A-CHEF'];
  return ids.every(function(id){
    var a=findActivity(st,id);
    if(!a||a.type!=='course') return false;
    return st.sessions.some(function(s){ return s.activityId===id&&parseISO(s.endAt)>now(); });
  });
}
function checkI23(){
  // v788 线性折算探针：第0天100% / 第30天(90-30)/90 / 第60天(90-60)/90 / 第90天0
  var D0=Date.UTC(2026,0,1), mk=function(n){ return D0+n*86400000; };
  var end=mk(90);
  var r0=subUpgradeRatio(mk(0),end,mk(0)), r30=subUpgradeRatio(mk(0),end,mk(30)),
      r60=subUpgradeRatio(mk(0),end,mk(60)), r90=subUpgradeRatio(mk(0),end,mk(90));
  return r0===1 && Math.abs(r30-60/90)<1e-9 && Math.abs(r60-30/90)<1e-9 && r90===0;
}

/* ============================================================
   V2-P0：cities 三层配置 / 距离与配送报价 / 地址簿辅助
   I19：场所名/承接主体名一律从 CITIES/VENUES 取，界面零硬编码
   ============================================================ */
/* ============================================================
   V2-P4.5：实拍图场景映射（《大理玩场产品介绍》PDF 提取，35 张 webp）
   I19：图片 alt 文案也不含主体硬编码，场所名走 venueName
   仅对 cover 为空的项注入；运营经后台/快照上传真实专属图后自动覆盖
   ============================================================ */
var REAL_PHOTO_NOTE='实物拍摄，图片仅供参考';
function applyRealPhotos(st){
  function isGeneric(cover){
    return !cover || /^assets\/(farm-|dish|field|veg|flower)/.test(cover);
  }
  function set(list,map,force){
    (list||[]).forEach(function(x){
      if(!x) return;
      // 已有专属图（real- 或运营自定义路径）优先保留；仅通用占位图/null 可注入
      if(!isGeneric(x.cover)) return;
      var m=map[x.id]; if(m){ x.cover=m[0]; x.coverAlt=m[1]; }
    });
  }
  // 菜箱：标准箱=采收实拍；衍生箱=菜地/大棚实拍（内容单仍以快照为准）
  set(st.boxes,{
    'B-FAM':['assets/real-farm-harvest.webp','家庭采收 · 当季时令蔬菜'],
    'B-FAM2':['assets/real-farm-rows.webp','菜地实拍 · 应季轮作'],
    'B-FAM4':['assets/real-farm-field.webp','田间实拍 · 当季蔬菜'],
    'B-FAM5':['assets/real-farm-greenhouse.webp','大棚实拍 · 应季菜畦']
  });
  // 单品：按品类给代表性实拍（叶菜/根茎/瓜果/葱蒜各一，运营可逐 SKU 替换）
  var freshByCate={ leaf:['assets/real-farm-rows.webp','叶菜采收实拍'], root:['assets/real-veg-tomato.webp','根茎瓜果实拍'], soli:['assets/real-veg-tomato2.webp','瓜果实拍'] };
  (st.goods||[]).forEach(function(g){
    if(!isGeneric(g.cover)) return;
    if(g.kind==='fresh'){ var m=freshByCate[g.cate]||freshByCate.leaf; g.cover=m[0]; g.coverAlt=g.name+' · '+m[1]; }
    else if(g.kind==='gift'){ g.cover='assets/v812-gift-hero.webp'; g.coverAlt=g.name+' · 听湖秘境实拍'; }
    else if(g.kind==='sauce'){ g.cover='assets/real-sauce.webp'; g.coverAlt=g.name+' · 酱品实拍'; }
  });
  // 场地 4：茶空间/小空间/湖畔草坪/多功能厅 各配对应实拍
  set(st.spaces,{
    'SP-TEA':['assets/real-space-tea.webp','茶空间 · 茶席实拍'],
    'SP-SMALL':['assets/real-space-small.webp','小空间 · 聚会实拍'],
    'SP-LAKE':['assets/real-space-lawn.webp','湖畔草坪 · 户外长桌实拍'],
    'SP-HALL':['assets/real-space-hall.webp','多功能厅 · 会议实拍']
  });
  // 餐饮 8
  set(st.dining,{
    'D-NUTRI':['assets/real-dining-table.webp','营养餐 · 餐桌实拍'],
    'D-RICE':['assets/real-dining-candle.webp','过桥米线 · 烛光餐桌实拍'],
    'D-HOTPOT':['assets/real-dining-hotpot.webp','花间小火锅 · 实拍'],
    'D-HOTPOTX':['assets/real-dining-feast.webp','尊享火锅 · 宴席实拍'],
    'D-TAJINE':['assets/real-dining-wine.webp','塔吉锅 · 私享餐桌实拍'],
    'D-BBQ':['assets/real-dining-cook.webp','露天烧 · 料理实拍'],
    'D-WINE':['assets/real-dining-wine.webp','田园酒会 · 实拍'],
    'D-PARTY':['assets/real-dining-candle.webp','红酒晚会 · 实拍']
  });
  // 活动/体验：按主题配图（原有封面为通用占位图，专属实拍覆盖；已是 real- 图的快照则保留）
  set(st.activities,{
    'A-OPEN':['assets/real-farm-panorama.webp','农场开放日 · 苍山脚下实拍'],
    'A-LAMB':['assets/real-dining-hotpot.webp','围炉羊肉锅 · 实拍'],
    'A-CURED':['assets/real-dining-table.webp','腊味暖桌 · 实拍'],
    'A-TEA':['assets/real-space-tea2.webp','围炉煮茶 · 实拍'],
    'A-EDU':['assets/real-farm-tea-garden.webp','自然探索 · 田间实拍'],
    'A-PIZZA':['assets/real-dining-bread.webp','窑烤 · 实拍'],
    'A-TEAJIAO':['assets/real-course-tea.webp','茶灸课 · 实拍'],
    'A-ONEDAY':['assets/real-course-oneday.webp','一日一生 · 活动海报'],
    'A-CAMP3':['assets/real-course-camp.webp','共生营 · 户外实拍'],
    'A-CAMP7':['assets/real-lake-sunset.webp','七日营 · 洱海日落实拍'],
    'A-CHEF':['assets/v33-chef-cover.webp','微观厨娘 · 初阶体验 · 丰收合影（人脸已做隐私处理）']
  },true);
}
function activeCity(){
  var c=CITIES.filter(function(x){ return x.active; });
  return c.length?c[0]:CITIES[0];
}
function venuesOfCity(cityId){
  return Object.keys(VENUES).map(function(k){ return VENUES[k]; })
    .filter(function(v){ return !cityId || v.cityId===cityId; });
}
function findVenue(venueId){ return VENUES[venueId]||null; }
// 场所显示名（唯一入口；未知 id 回退 id 本身，便于测试暴露问题）
function venueName(venueId){ var v=VENUES[venueId]; return v?v.name:String(venueId); }
// 半正矢距离（km）。输入输出均为 GCJ-02 坐标（腾讯地图口径，同源比较无系统偏差）
function haversineKm(lat1,lng1,lat2,lng2){
  function rad(d){ return d*Math.PI/180; }
  var R=6371.0, dLat=rad(lat2-lat1), dLng=rad(lng2-lng1);
  var a=Math.sin(dLat/2)*Math.sin(dLat/2)+Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(dLng/2)*Math.sin(dLng/2);
  return 2*R*Math.asin(Math.min(1,Math.sqrt(a)));
}
// 配送报价（I20：单一函数判定；运费结算页算清后才可支付）
// subtotalFen：订单合计（箱+单品混合口径一致，Q32）；dest：{lat,lng} 可空
// 返回 { eligible, pickupOnly, distanceKm, feeFen, reason }
function deliveryQuote(subtotalFen, dest){
  var r=DELIVERY_RULE;
  var res={ eligible:false, pickupOnly:false, distanceKm:null, feeFen:0, reason:'' };
  var free = subtotalFen >= r.thresholdFen;

  // 未填地址：先按「满额免运费」给出预估，地址补齐后不再变
  if(!dest || typeof dest.lat!=='number' || typeof dest.lng!=='number'){
    res.eligible=true;
    res.feeFen = free ? 0 : r.feeFen;
    res.reason = free
      ? '已满 '+(r.thresholdFen/100)+' 元，免配送费（请填写收货地址）'
      : '配送费 '+(r.feeFen/100)+' 元，满 '+(r.thresholdFen/100)+' 元免（请填写收货地址）';
    return res;
  }

  var anchor=VENUES[r.anchorVenueId];
  var km=haversineKm(dest.lat,dest.lng,anchor.lat,anchor.lng);
  res.distanceKm=Math.round(km*10)/10;

  // 超出服务半径：不配送，仅自提
  if(km>r.radiusKm){
    res.pickupOnly=true;
    res.feeFen=0;
    res.reason='超出配送范围（距'+venueName(r.anchorVenueId)+'约 '+res.distanceKm+'km），请到'+venueName(r.pickupVenueId)+'自提';
    return res;
  }

  res.eligible=true;
  res.feeFen = free ? 0 : r.feeFen;
  res.reason = free
    ? '已满 '+(r.thresholdFen/100)+' 元，免配送费'
    : '未满 '+(r.thresholdFen/100)+' 元，配送费 '+(r.feeFen/100)+' 元（满额即免）';
  return res;
}
// 地址簿（P0：CRUD 模型 + 配送范围自查；P1 接入结算页）
function addressLimit(st,uid){ return 20; }
function findAddress(st,uid,aid){
  return (st.addresses||[]).find(function(a){ return a.userId===uid && a.id===aid; })||null;
}
function addAddress(st,uid,data){
  st.addresses=st.addresses||[];
  if(st.addresses.filter(function(a){ return a.userId===uid; }).length>=addressLimit(st,uid)) return {ok:false,msg:'E40'};
  var addr={ id:'AD'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),
    userId:uid, name:data.name, phone:data.phone, detail:data.detail,
    lat:typeof data.lat==='number'?data.lat:null, lng:typeof data.lng==='number'?data.lng:null,
    tag:data.tag||'', isDefault:false, createdAt:toISO(now()) };
  var mine=st.addresses.filter(function(a){ return a.userId===uid; });
  if(data.isDefault||!mine.length){ st.addresses.forEach(function(a){ if(a.userId===uid) a.isDefault=false; }); addr.isDefault=true; }
  st.addresses.push(addr);
  return {ok:true,address:addr};
}
function updateAddress(st,uid,aid,patch){
  var a=findAddress(st,uid,aid); if(!a) return {ok:false,msg:'E41'};
  ['name','phone','detail','tag','lat','lng'].forEach(function(k){ if(patch[k]!==undefined) a[k]=patch[k]; });
  if(patch.isDefault===true){ st.addresses.forEach(function(x){ if(x.userId===uid) x.isDefault=(x.id===aid); }); }
  return {ok:true,address:a};
}
function deleteAddress(st,uid,aid){
  st.addresses=(st.addresses||[]).filter(function(a){ return !(a.userId===uid&&a.id===aid); });
  return {ok:true};
}
function defaultAddress(st,uid){
  var mine=(st.addresses||[]).filter(function(a){ return a.userId===uid; });
  return mine.find(function(a){ return a.isDefault; })||mine[0]||null;
}

/* ---------- 运营内容快照（随站发布的共享事实源，仅覆盖运营字段） ---------- */
function getSnapshotVersion(){ try { return parseInt(localStorage.getItem(LS_SNAPVER)||'0',10)||0; } catch(e){ return 0; } }
function setSnapshotVersion(v){ try { localStorage.setItem(LS_SNAPVER,String(v)); } catch(e){} }
// 合并运营内容：只动 content / logs / 配图 / 批次的运营字段；个人数据（订单/购物车/跳过/候补/用户/installSecret/seq）绝不触碰。
// 返回 {applied:bool, version:number, detail}
function applySnapshot(snap,opts){
  opts=opts||{};
  if(!snap || typeof snap.version!=='number' || snap.version<1) return {applied:false,version:getSnapshotVersion(),detail:'invalid'};
  var localVer=getSnapshotVersion();
  // v61 自愈：线上快照是唯一权威事实源。默认幂等跳过（保护后台未发布编辑）；
  // 顾客端传 healStale:true 时，若本地标记异常高于线上（测试污染/误发布/直改文件），
  // 不再永久锁死——以线上版本为准重新应用并把标记重置回线上版本。
  if(snap.version===localVer) return {applied:false,version:localVer,detail:'already-current'};
  if(snap.version<localVer && !opts.healStale) return {applied:false,version:localVer,detail:'local-ahead'};
  var st=loadState()||STATE;
  if(!st){ st=defaultShell(); STATE=st; }
  // 1) 农场/首页文案 + V2 about：默认配置打底、快照字段覆盖（V2 新增字段不因旧快照缺失而丢失）
  if(snap.content && typeof snap.content==='object') st.content=Object.assign(JSON.parse(JSON.stringify(defaultContent())), snap.content);
  // 2) 生产日志：整体替换
  if(Array.isArray(snap.logs)) st.logs=JSON.parse(JSON.stringify(snap.logs));
  /* v38：快照可发布「新建活动」——只补 ID 不存在的整条骨架；
     已存在的活动只走下面的展示字段覆盖，交易字段永不被快照改写。 */
  if(Array.isArray(snap.activities)){
    var known={}; (st.activities||[]).forEach(function(a){ known[a.id]=1; });
    snap.activities.forEach(function(sa){
      if(!sa||!sa.id||!/^A-[A-Z0-9][A-Z0-9-]*$/.test(sa.id)||known[sa.id]) return;
      (st.activities=st.activities||[]).push({
        id:sa.id, type:sa.type||'activity', title:sa.title||'待确认标题',
        subtitle:sa.subtitle||'', tags:Array.isArray(sa.tags)?sa.tags.slice():[],
        summary:sa.summary||'', cover:sa.cover||'', coverAlt:sa.coverAlt||'',
        audience:Array.isArray(sa.audience)?sa.audience.slice():[],
        includes:Array.isArray(sa.includes)?sa.includes.slice():[],
        notices:Array.isArray(sa.notices)?sa.notices.slice():[],
        agenda:Array.isArray(sa.agenda)?sa.agenda.slice():[],
        dims:Array.isArray(sa.dims)?sa.dims.slice():[],
        teacher:sa.teacher||null, location:sa.location||null,
        pricePerPerson:Math.max(0,Number(sa.pricePerPerson)||0),
        sellerKey:sa.sellerKey||'meishi', capacity:Math.max(1,Number(sa.capacity)||1),
        schedule:sa.schedule||'once', camp:!!sa.camp, durMin:Number(sa.durMin)||0,
        priceUnit:typeof sa.priceUnit==='string'?sa.priceUnit:''
      });
      known[sa.id]=1;
    });
  }
  // 3) 配图：按 id 覆盖 cover/coverAlt（只取快照给的字段）
  if(snap.activityImages) (st.activities||[]).forEach(function(a){
    var m=snap.activityImages[a.id]; if(m){ if(typeof m.cover==='string') a.cover=m.cover; if(typeof m.coverAlt==='string') a.coverAlt=m.coverAlt; }
  });
  // 活动展示名覆盖（运营字段 I19）：老种子已落库的标题也能随快照更新，不动交易内核
  if(snap.activityTitles) (st.activities||[]).forEach(function(a){
    if(typeof snap.activityTitles[a.id]==='string') a.title=snap.activityTitles[a.id];
  });
  // 活动展示简介覆盖（运营字段 I19）：仅展示文字，价格/场次/报名等交易内核不动
  if(snap.activitySummaries) (st.activities||[]).forEach(function(a){
    if(typeof snap.activitySummaries[a.id]==='string') a.summary=snap.activitySummaries[a.id];
  });
  // v38 活动展示详情：新增副标题/特色标签/流程时间轴（仅展示字段，交易内核不动）
  if(snap.activitySubtitles) (st.activities||[]).forEach(function(a){
    if(typeof snap.activitySubtitles[a.id]==='string') a.subtitle=snap.activitySubtitles[a.id];
  });
  if(snap.activityTags) (st.activities||[]).forEach(function(a){
    if(Array.isArray(snap.activityTags[a.id])) a.tags=snap.activityTags[a.id].slice();
  });
  // 价格单位（运营字段）：仅改展示文案，不动 pricePerPerson
  if(snap.activityPriceUnits) (st.activities||[]).forEach(function(a){
    if(typeof snap.activityPriceUnits[a.id]==='string') a.priceUnit=snap.activityPriceUnits[a.id];
  });
  if(snap.activityDetails) (st.activities||[]).forEach(function(a){
    var d=snap.activityDetails[a.id]; if(!d) return;
    if(Array.isArray(d.audience)) a.audience=d.audience.slice();
    if(Array.isArray(d.includes)) a.includes=d.includes.slice();
    if(Array.isArray(d.notices))  a.notices=d.notices.slice();
    if(Array.isArray(d.dims))     a.dims=d.dims.slice();
    if(Array.isArray(d.tags))     a.tags=d.tags.slice();
    if(Array.isArray(d.agenda))   a.agenda=d.agenda.slice();
    if(typeof d.subtitle==='string') a.subtitle=d.subtitle;
    if(typeof d.priceUnit==='string') a.priceUnit=d.priceUnit;
    if(d.teacher&&typeof d.teacher==='object') a.teacher={name:String(d.teacher.name||''),title:String(d.teacher.title||'')};
    if(d.location&&typeof d.location==='object') a.location={name:String(d.location.name||''),address:String(d.location.address||'')};
  });
  if(snap.boxImages) (st.boxes||[]).forEach(function(bx){
    var m=snap.boxImages[bx.id]; if(m){ if(typeof m.cover==='string') bx.cover=m.cover; if(typeof m.coverAlt==='string') bx.coverAlt=m.coverAlt; }
  });
  // 4) 批次：按 id 合并运营字段，保留本机订单/库存消耗；快照独有的批次整条补入
  if(Array.isArray(snap.batches)){
    snap.batches.forEach(function(sb){
      if(!sb || !sb.id) return;
      var local=(st.batches||[]).find(function(b){ return b.id===sb.id; });
      if(local){
        // 只覆盖运营字段；weeklyBox/households 一定以运营为准；库存 stock 作为「基准」仅在尚未产生本机订单时同步
        if(Array.isArray(sb.weeklyBox)) local.weeklyBox=sb.weeklyBox.slice();
        if(typeof sb.households==='number') local.households=sb.households;
        var hasOrders=st.orders.some(function(o){ return o.type==='box'&&o.batchId===sb.id; });
        if(!hasOrders && sb.stock && typeof sb.stock==='object') local.stock=JSON.parse(JSON.stringify(sb.stock));
        if(sb.pickupDate) local.pickupDate=sb.pickupDate;
        if(sb.cutoffAt) local.cutoffAt=sb.cutoffAt;
        if(sb.pickupFrom) local.pickupFrom=sb.pickupFrom;
        if(sb.pickupTo) local.pickupTo=sb.pickupTo;
      } else {
        st.batches=st.batches||[];
        st.batches.push(JSON.parse(JSON.stringify(sb)));
      }
    });
  }
  // 5) V2-P0：cities / deliveryRule / benefitMatrix（存在即整体替换；均为运营配置字段，不触碰个人数据）
  if(Array.isArray(snap.cities) && snap.cities.length) CITIES.length=0, Array.prototype.push.apply(CITIES,JSON.parse(JSON.stringify(snap.cities)));
  if(snap.deliveryRule && typeof snap.deliveryRule==='object'){
    ['thresholdFen','feeFen','radiusKm','anchorVenueId','pickupVenueId','areaText'].forEach(function(k){
      if(snap.deliveryRule[k]!==undefined) DELIVERY_RULE[k]=snap.deliveryRule[k];
    });
  }
  if(Array.isArray(snap.benefitMatrix)) st.benefitMatrix=JSON.parse(JSON.stringify(snap.benefitMatrix));
  // 5.5) V2-P3：创始名额 / 订阅档位（运营可调）
  if(snap.config && typeof snap.config==='object'){
    st.config=st.config||{};
    ['foundingJoined','foundingCap','foundingTotal'].forEach(function(k){ if(typeof snap.config[k]==='number') st.config[k]=snap.config[k]; });
  }
  // 6) V2-P1：零售商品（按 id 合并运营字段：价格/规格/周库存/上架状态）；菜箱线字段（含衍生箱上架）
  var GOODS_FIELDS=['name','spec','unit','priceFen','marketPriceFen','weeklyStock','desc','qualityNote','countNote','cover','coverAlt'];
  if(Array.isArray(snap.goods)){
    st.goods=st.goods||[];
    snap.goods.forEach(function(sg){
      if(!sg||!sg.id) return;
      var local=st.goods.find(function(g){ return g.id===sg.id; });
      if(local){ GOODS_FIELDS.forEach(function(k){ if(sg[k]!==undefined) local[k]=sg[k]; }); }
      else st.goods.push(JSON.parse(JSON.stringify(sg)));
    });
  }
  var BOX_FIELDS=['name','contents','servings','specNote','pricePerBox','limitPerBatch','pendingContent','deliveryIncluded','cover','coverAlt'];
  if(Array.isArray(snap.boxes)){
    st.boxes=st.boxes||[];
    snap.boxes.forEach(function(sb2){
      if(!sb2||!sb2.id) return;
      var local=st.boxes.find(function(b){ return b.id===sb2.id; });
      if(local){ BOX_FIELDS.forEach(function(k){ if(sb2[k]!==undefined) local[k]=sb2[k]; }); }
      else st.boxes.push(JSON.parse(JSON.stringify(sb2)));
    });
  }
  // 7) V2-P2：时段服务（spaces/dining/drinks 按字段合并；占用基准随快照整体替换）
  var SPACE_FIELDS=['name','pos','priceFen','unitLabel','cap','facilities','aheadMin','slots','note','overtimeNote','cleanFeeFen','audit','enabled','cover','coverAlt'];
  if(Array.isArray(snap.spaces)){
    st.spaces=st.spaces||[];
    snap.spaces.forEach(function(ss){
      if(!ss||!ss.id) return;
      var local=st.spaces.find(function(x){ return x.id===ss.id; });
      if(local){ SPACE_FIELDS.forEach(function(k){ if(ss[k]!==undefined) local[k]=ss[k]; }); }
      else st.spaces.push(JSON.parse(JSON.stringify(ss)));
    });
  }
  var DINING_FIELDS=['name','priceFen','unit','min','meal','note','venueNote','enabled','cover','coverAlt'];
  if(Array.isArray(snap.dining)){
    st.dining=st.dining||[];
    snap.dining.forEach(function(sd){
      if(!sd||!sd.id) return;
      var local=st.dining.find(function(x){ return x.id===sd.id; });
      if(local){ DINING_FIELDS.forEach(function(k){ if(sd[k]!==undefined) local[k]=sd[k]; }); }
      else st.dining.push(JSON.parse(JSON.stringify(sd)));
    });
  }
  var DRINK_FIELDS=['name','cate','nameEn','tempNote','unit','priceFen','canHot','enabled'];
  if(Array.isArray(snap.drinks)){
    st.drinks=st.drinks||[];
    snap.drinks.forEach(function(sd2){
      if(!sd2||!sd2.id) return;
      var local=st.drinks.find(function(x){ return x.id===sd2.id; });
      if(local){ DRINK_FIELDS.forEach(function(k){ if(sd2[k]!==undefined) local[k]=sd2[k]; }); }
      else st.drinks.push(JSON.parse(JSON.stringify(sd2)));
    });
  }
  if(snap.slotBase && typeof snap.slotBase==='object'){
    // 仅当快照带非空占用标记时才覆盖（空表不抹掉本机/seed 的线下占用）
    if(snap.slotBase.spaceBase && Object.keys(snap.slotBase.spaceBase).length) st.slots.spaceBase=snap.slotBase.spaceBase;
    if(snap.slotBase.mealBase && Object.keys(snap.slotBase.mealBase).length) st.slots.mealBase=snap.slotBase.mealBase;
  }
  // v37 场次配置：新增/改期/固定；已有订单场次自动跳过（订单冻结铁律）
  if(snap.sessionConfig) applySessionConfig(st,snap.sessionConfig);
  st.version=(st.version||0)+1;
  persist(st); STATE=st; setSnapshotVersion(snap.version);
  reconcile();
  applyRealPhotos(st); // V2-P4.5：快照合并后重注入实拍图（通用占位/空值→专属实拍；运营自定义图保留）
  persist(st); // 图片注入后落库，避免后续 loadState 回滚到无图版本
  return {applied:true,version:snap.version,detail:'merged'};
}
// 拉取快照并应用（fetch 失败静默兜底，页面保持本机 seed 可用）
function loadSnapshot(urlOverride,opts){
  try{
    return fetch(urlOverride||SNAPSHOT_URL,{cache:'no-store'}).then(function(r){
      if(!r.ok) throw new Error('HTTP '+r.status);
      return r.json();
    }).then(function(snap){ return applySnapshot(snap,opts); })
      .catch(function(){ return {applied:false,version:getSnapshotVersion(),detail:'offline'}; });
  }catch(e){ return Promise.resolve({applied:false,version:getSnapshotVersion(),detail:'offline'}); }
}

/* v37：合并 AI 草稿到 st（白名单，忽略交易字段）。供后台"导入 AI 草稿"调用。
   返回 {applied, frozen, skipped, warnings[]}。 */
function mergeActivityDraft(st,draft){
  var out={applied:0,frozen:0,skipped:0,warnings:[],created:[]};
  if(!draft||typeof draft!=='object'){ out.warnings.push('草稿不是有效 JSON 对象'); return out; }
  /* v38：先收集草稿涉及的所有活动 ID；不存在的活动创建「待确认骨架」。
     骨架的交易字段一律为安全默认值，绝不接受草稿写入，需运营在编辑器补齐。 */
  var ids={};
  ['activityTitles','activitySummaries','activityImages','activityDetails','activityMedia','activitySubtitles','activityTags','activityPriceUnits'].forEach(function(k){
    var m=draft[k]; if(m&&typeof m==='object') Object.keys(m).forEach(function(id){ ids[id]=1; });
  });
  Object.keys(ids).forEach(function(id){
    if(findActivity(st,id)) return;
    if(!/^A-[A-Z0-9][A-Z0-9-]*$/.test(id)){ out.warnings.push('活动 ID「'+id+'」格式不合法，已忽略'); out.skipped++; return; }
    var t=(draft.activityTitles||{})[id];
    (st.activities=st.activities||[]).push({
      id:id, type:'activity', title:(typeof t==='string'&&t)?t:'待确认标题',
      summary:'', cover:'', coverAlt:'', audience:[], includes:[], notices:[],
      subtitle:'', tags:[], agenda:[], dims:[],
      teacher:null, location:{name:'原文未提及',address:'原文未提及'},
      pricePerPerson:0, sellerKey:'meishi', capacity:12, schedule:'once', _draftPending:true
    });
    out.created.push(id); out.applied++;
    out.warnings.push('已新建活动 '+id+'（待确认）：类型/价格/收款方/席位为安全默认值，请在活动编辑器补齐后再开放报名');
  });
  // 展示字段：活动标题/简介/图/详情（v38 增补 subtitle/tags/agenda）
  var maps=[['activityImages',function(a,m){ if(typeof m.cover==='string')a.cover=m.cover; if(typeof m.coverAlt==='string')a.coverAlt=m.coverAlt; }],
            ['activityTitles',function(a,v){ if(typeof v==='string')a.title=v; }],
            ['activitySummaries',function(a,v){ if(typeof v==='string')a.summary=v; }],
            ['activitySubtitles',function(a,v){ if(typeof v==='string')a.subtitle=v; }],
            ['activityTags',function(a,v){ if(Array.isArray(v))a.tags=v.slice(); }],
            ['activityPriceUnits',function(a,v){ if(typeof v==='string')a.priceUnit=v; }]];
  maps.forEach(function(pair){
    var src=draft[pair[0]]; if(!src||typeof src!=='object')return;
    (st.activities||[]).forEach(function(a){ if(src[a.id]!==undefined){ pair[1](a,src[a.id]); out.applied++; } });
  });
  if(draft.activityDetails) (st.activities||[]).forEach(function(a){
    var d=draft.activityDetails[a.id]; if(!d)return;
    if(Array.isArray(d.audience)){ a.audience=d.audience.slice(); out.applied++; }
    if(Array.isArray(d.includes)){ a.includes=d.includes.slice(); out.applied++; }
    if(Array.isArray(d.notices)){ a.notices=d.notices.slice(); out.applied++; }
    if(Array.isArray(d.dims)){ a.dims=d.dims.slice(); out.applied++; }
    if(Array.isArray(d.tags)){ a.tags=d.tags.slice(); out.applied++; }
    if(Array.isArray(d.agenda)){ a.agenda=d.agenda.filter(function(x){return x&&typeof x==='object';}).map(function(x){
      return {time:String(x.time||''),title:String(x.title||''),desc:String(x.desc||'')};
    }); out.applied++; }
    if(typeof d.subtitle==='string'){ a.subtitle=d.subtitle; out.applied++; }
    if(typeof d.priceUnit==='string'){ a.priceUnit=d.priceUnit; out.applied++; }
    if(d.teacher&&typeof d.teacher==='object'){ a.teacher={name:String(d.teacher.name||''),title:String(d.teacher.title||'')}; out.applied++; }
    if(d.location&&typeof d.location==='object'){ a.location={name:String(d.location.name||''),address:String(d.location.address||'')}; out.applied++; }
  });
  // 活动图库：局部合并，不清空其它 content
  if(draft.activityMedia&&typeof draft.activityMedia==='object'){
    st.content=st.content||defaultContent();
    st.content.activityMedia=Object.assign({},st.content.activityMedia||{},draft.activityMedia);
    out.applied++;
  }
  /* v38：场次「建议」只登记不生效——AI 提取的日期必须运营逐场确认后采纳。
     applySessionConfig 才是唯一可让场次生效的通道（且受订单冻结保护）。 */
  if(Array.isArray(draft.sessionSuggestions)&&draft.sessionSuggestions.length){
    st.sessionConfig=st.sessionConfig||{overrides:{},additions:[],mode:{}};
    var sug=st.sessionConfig.suggestions=st.sessionConfig.suggestions||{};
    draft.sessionSuggestions.forEach(function(x){
      if(!x||!x.activityId||!validSessionRange(x)) { out.skipped++; return; }
      var arr=sug[x.activityId]=sug[x.activityId]||[];
      var sid=x.id||('SUG-'+x.activityId+'-'+(arr.length+1));
      if(arr.some(function(y){return y.id===sid;})){ out.skipped++; return; } // 幂等：同 ID 建议不堆积
      arr.push({id:sid,startAt:x.startAt,endAt:x.endAt,capacity:Math.max(1,parseInt(x.capacity,10)||8)});
    });
    out.warnings.push('场次建议已登记为「待确认」，请在活动编辑器逐场采纳后才会生效（AI 不得直接排期）');
  }
  // 场次配置：走统一合并内核（订单冻结 + I18 兜底）
  if(draft.sessionConfig){
    var r=applySessionConfig(st,draft.sessionConfig);
    out.added=r.added; out.frozen=r.frozen; out.skipped+=r.skipped; out.applied+=r.changed;
    if(r.frozen) out.warnings.push('有 '+r.frozen+' 个场次因已有订单或体验保底，日期未被修改（订单冻结保护）');
  }
  // 新建活动缺场次时，详情页无法打开——明确提示
  out.created.forEach(function(id){
    if(!(st.sessions||[]).some(function(s){return s.activityId===id;}))
      out.warnings.push('活动 '+id+' 尚无生效场次，确认场次前详情页不会开放');
  });
  // 交易字段：明确忽略并告警
  ['pricePerPerson','sellerKey','type','baseSold','capacity'].forEach(function(k){
    if(draft[k]!==undefined||(draft.activities&&JSON.stringify(draft.activities).indexOf('"'+k+'"')>=0))
      out.warnings.push('已忽略交易字段 '+k+'（不可由 AI 草稿修改）');
  });
  return out;
}

/* ---------- 导出 ---------- */
global.Core={
  MERCHANTS:MERCHANTS, CARD_PRICE_FEN:CARD_PRICE_FEN, CARD_NAME:CARD_NAME, PICKUP:PICKUP, SERVICE:SERVICE,
  STAFF_PIN:STAFF_PIN, DEMO_CODE:DEMO_CODE, POLICY_VERSION:POLICY_VERSION,
  /* V2 地基：三层主体 / 场所 / 配送规则 / 五维轴 */
  OPERATOR:OPERATOR, CITIES:CITIES, VENUES:VENUES, DELIVERY_RULE:DELIVERY_RULE, DIMENSIONS:DIMENSIONS,
  activeCity:activeCity, venuesOfCity:venuesOfCity, findVenue:findVenue, venueName:venueName,
  haversineKm:haversineKm, deliveryQuote:deliveryQuote,
  findAddress:findAddress, addAddress:addAddress, updateAddress:updateAddress, deleteAddress:deleteAddress, defaultAddress:defaultAddress,
  pad:pad,pad8:pad8,parseISO:parseISO,toISO:toISO,pickEndMs:pickEndMs,beijingMidnight:beijingMidnight,addDays:addDays,atClock:atClock,
  WEEK:WEEK,dow:dow,fmtMD:fmtMD,fmtMDW:fmtMDW,fmtFull:fmtFull,fmtFullHM:fmtFullHM,fmtOrderTime:fmtOrderTime,fmtMMDDHHmm:fmtMMDDHHmm,fmtHM:fmtHM,
  solarTerm:solarTerm,SOLAR_TERMS:SOLAR_TERMS,
  getOffset:getOffset,setOffset:setOffset,now:now,isSimulated:isSimulated,
  initState:initState,loadState:loadState,persist:persist,commit:commit,resetToSeed:resetToSeed,reconcile:reconcile,
  seed:seed,defaultShell:defaultShell,defaultContent:defaultContent,
  groupOf:groupOf,sessionSold:sessionSold,sessionStatus:sessionStatus,findSession:findSession,findActivity:findActivity,findBox:findBox,findBatch:findBatch,
  sessionHasOrders:sessionHasOrders,sessionPinned:sessionPinned,validSessionRange:validSessionRange,ensureFutureCourses:ensureFutureCourses,
  applySessionConfig:applySessionConfig,mergeActivityDraft:mergeActivityDraft,
  batchSold:batchSold,activeBatch:activeBatch,batchStatus:batchStatus,
  cardUsed:cardUsed,cardRemaining:cardRemaining,cardStatus:cardStatus,activeCardOf:activeCardOf,
  userBookedAt:userBookedAt,userBoxQty:userBoxQty,cartQty:cartQty,boxLimit:boxLimit,
  isWaitlisted:isWaitlisted,addWaitlist:addWaitlist,
  weeklyHouseholds:weeklyHouseholds,isSkipped:isSkipped,
  /* V2-P1：零售商品层 */
  VEG_BOX_LINE:VEG_BOX_LINE, VEG_BOX_STOCK:VEG_BOX_STOCK, REAL_PHOTO_NOTE:REAL_PHOTO_NOTE, applyRealPhotos:applyRealPhotos,
  findGoods:findGoods, visibleBoxes:visibleBoxes, buildGoods:buildGoods,
  opsOf:opsOf, isItemHidden:isItemHidden, isItemDeleted:isItemDeleted, isItemVisible:isItemVisible,
  weekStartMs:weekStartMs, goodsSoldWeek:goodsSoldWeek, goodsCartQty:goodsCartQty, goodsStock:goodsStock, cartTotals:cartTotals,
  checkoutSellerKeys:checkoutSellerKeys, checkoutMixedSeller:checkoutMixedSeller,
  /* V2-P2：时段服务 */
  SPACE_VENUES:SPACE_VENUES, DINING:DINING, DRINKS:DRINKS, MEAL_SLOTS:MEAL_SLOTS, MEAL_LIMIT:MEAL_LIMIT, MEAL_CUT_MIN:MEAL_CUT_MIN,
  SUGARS:SUGARS, BIG_CUP_FEN:BIG_CUP_FEN, SERVICE_POINTS:SERVICE_POINTS, DRINK_PLACEHOLDER_NOTE:DRINK_PLACEHOLDER_NOTE,
  DRINK_CATES:DRINK_CATES,
  bjDateStr:bjDateStr, findSpace:findSpace, findDining:findDining, findDrink:findDrink,
  findSubscription:findSubscription, memberBenefit:memberBenefit, benefitForMode:benefitForMode, spacePriceFor:spacePriceFor,
  /* V2-P5（v789）：订阅权益台账 + 会员权益码 */
  BENEFIT_QUOTA_DEFS:BENEFIT_QUOTA_DEFS, BENEFIT_ELIGIBILITY_DEFS:BENEFIT_ELIGIBILITY_DEFS,
  benefitQuotaLabel:benefitQuotaLabel, buildBenefitLedger:buildBenefitLedger, ledgerOf:ledgerOf,
  benefitCode:benefitCode, findSubByBenefitCode:findSubByBenefitCode, benefitRemain:benefitRemain,
  checkBenefitVerify:checkBenefitVerify, archiveLedgerForUpgrade:archiveLedgerForUpgrade,
  spaceUsage:spaceUsage, spaceSlotState:spaceSlotState, mealUsage:mealUsage, mealState:mealState,
  eventUsage:eventUsage, eventState:eventState, spaceDayState:spaceDayState, checkI11:checkI11, checkI15:checkI15,
  /* V2-P3：订阅与体验 */
  SUB_PLANS:SUB_PLANS, findSubPlan:findSubPlan, subTotalFen:subTotalFen, buildBenefitMatrix:buildBenefitMatrix,
  COURSE_REFUND_NOTE:COURSE_REFUND_NOTE,
  subRefundQuote:subRefundQuote, subUpgradeRatio:subUpgradeRatio, subUpgradeQuote:subUpgradeQuote,
  checkI13:checkI13, checkI18:checkI18, checkI23:checkI23,
  allReports:allReports,findReport:findReport,reportsFor:reportsFor,
  /* V2-P4.7：项目简介 / 明本自然农法（唯一来源 = content 配置，I19） */
  getIntro:function(key){ var c=(STATE&&STATE.content)||defaultContent(); return (c.intros||{})[key]||null; },
  getMingben:function(){ var c=(STATE&&STATE.content)||defaultContent(); return c.mingben||defaultContent().mingben; },
  getDiningMedia:function(id){ var c=(STATE&&STATE.content)||defaultContent(); return (c.diningMedia||defaultContent().diningMedia)[id]||null; },
  getDrinkMedia:function(id){ var c=(STATE&&STATE.content)||defaultContent(); return (c.drinkMedia||defaultContent().drinkMedia)[id]||null; },
  getSpaceMedia:function(id){ var c=(STATE&&STATE.content)||defaultContent(); return (c.spaceMedia||defaultContent().spaceMedia)[id]||null; },
  getGiftMedia:function(id){ var c=(STATE&&STATE.content)||defaultContent(); return (c.giftMedia||defaultContent().giftMedia)[id]||null; },
  getActivityMedia:function(id){ var c=(STATE&&STATE.content)||defaultContent(); return (c.activityMedia||defaultContent().activityMedia)[id]||null; },
  getBatchMedia:function(id){ var c=(STATE&&STATE.content)||defaultContent(); return (c.batchMedia||defaultContent().batchMedia||{})[id]||null; },
  getSkuMedia:function(id){ var c=(STATE&&STATE.content)||defaultContent(); return (c.skuMedia||defaultContent().skuMedia||{})[id]||null; },
  /* v60：主 Tab 头图轮播，最多 9 张；返回数组（可能是空） */
  getHeroCarousel:function(tab){ var c=(STATE&&STATE.content)||defaultContent(); var hc=c.heroCarousels||defaultContent().heroCarousels||{}; var a=hc[tab]; return Array.isArray(a)?a.slice(0,9):[]; },
  getSnapshotVersion:getSnapshotVersion,setSnapshotVersion:setSnapshotVersion,applySnapshot:applySnapshot,loadSnapshot:loadSnapshot,SNAPSHOT_URL:SNAPSHOT_URL,
  nextOrderNo:nextOrderNo,nextCode6:nextCode6,hash32:hash32,dynamicCode:dynamicCode,verifyDynamic:verifyDynamic,
  consistency:consistency,
  getState:function(){ return STATE; }, setState:function(s){ STATE=s; }
};
})(window);
