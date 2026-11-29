/* ============================================================
   禾安四季 V2 · version.js（v66 · H5 版本更新策略）
   ------------------------------------------------------------
   每 30 分钟静默检测一次 version.json；发现新版本时在页面顶部展示
   “有新版本，点击刷新”的非阻断提示条，用户点击后才 location.reload()。
   绝不静默强制刷新，避免打断正在填写的表单/正在浏览的详情页。
   检测失败完全静默（离线不影响使用），自然不阻断任何操作。
   ============================================================ */
(function (global) {
  'use strict';
  var CHECK_MS = 30 * 60 * 1000; // 30 分钟
  var KEY = 'hasj.v2.bundleVersion';
  var shown = false;
  var timer = null;

  // 当前前端 bundle 版本：取 index.html 中 app.css?v=N 的 N（与服务端 version.json.bundle 对齐）
  function localVersion() {
    try {
      var links = document.querySelectorAll('link[href*="app.css"]');
      for (var i = 0; i < links.length; i++) {
        var m = /[?&]v=(\d+)/.exec(links[i].getAttribute('href') || '');
        if (m) return m[1];
      }
      var scripts = document.querySelectorAll('script[src*="boot.js"]');
      for (var j = 0; j < scripts.length; j++) {
        var m2 = /[?&]v=(\d+)/.exec(scripts[j].getAttribute('src') || '');
        if (m2) return m2[1];
      }
    } catch (e) {}
    return '';
  }

  function showBanner() {
    if (shown) return;
    shown = true;
    var b = document.createElement('div');
    b.className = 'ver-tip';
    b.setAttribute('role', 'status');
    b.innerHTML = '<span>有新版本，点击刷新体验最新内容</span>' +
      '<button type="button" id="verRefresh">立即刷新</button>';
    document.body.insertBefore(b, document.body.firstChild);
    // v790：提示条为 fixed、脱离文档流；给 body 标记，让滚动容器让出条高，底部按钮不再被挤出视口
    try { document.body.classList.add('has-ver-tip'); } catch (e) {}
    var btn = document.getElementById('verRefresh');
    if (btn) btn.addEventListener('click', function () {
      try { localStorage.setItem(KEY, remoteVer); } catch (e) {}
      global.location.reload();
    });
  }

  var remoteVer = '';
  function check() {
    try {
      var url = 'version.json?t=' + Date.now();
      if (global.fetch) {
        global.fetch(url, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
          .then(function (j) { apply(j); }).catch(function () {});
      } else {
        var x = new XMLHttpRequest();
        x.open('GET', url, true);
        x.onreadystatechange = function () {
          if (x.readyState === 4 && x.status === 200) {
            try { apply(JSON.parse(x.responseText)); } catch (e) {}
          }
        };
        x.send();
      }
    } catch (e) {}
  }
  function apply(j) {
    if (!j || !j.ok) return;
    remoteVer = String(j.bundle || j.version || '');
    var local = localVersion();
    var prev = '';
    try { prev = localStorage.getItem(KEY) || ''; } catch (e) {}
    // v790 修复：三项条件缺一不可——
    //   ①服务端版本与本地资源串确有差异；
    //   ②用户此前确认过的版本不是这个远端版本（已确认则不再打扰）；
    //   ③本次会话未弹过。
    // 旧版读了 prev 却不用，导致每次刷新都弹、点了"立即刷新"也无效。
    var acknowledged = (prev === remoteVer);
    if (remoteVer && local && remoteVer !== local && !acknowledged && !shown) showBanner();
  }

  global.VersionWatch = { check: check, localVersion: localVersion };
  // 延迟首次检测：不占用首屏关键渲染；此后每 30 分钟静默检测
  setTimeout(function () {
    check();
    if (timer) clearInterval(timer);
    timer = setInterval(check, CHECK_MS);
  }, 8000);
})(window);
