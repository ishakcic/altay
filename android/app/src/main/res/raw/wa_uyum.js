// Dar ekranda WhatsApp Web: ya sohbet listesi ya da açık sohbet görünür
(function () {
  if (window.__altayUyum) return;
  window.__altayUyum = true;
  var vp = document.querySelector('meta[name=viewport]') || document.head.appendChild(document.createElement('meta'));
  vp.name = 'viewport';
  vp.content = 'width=device-width, initial-scale=1';
  var st = document.head.appendChild(document.createElement('style'));
  st.textContent = '@media (max-width:899px){html,body,#app,#app>div,#app .two,#app .three{min-width:0!important;top:0!important;width:100%!important;max-width:100%!important}'
    + '.altay-tam{flex:1 1 100%!important;width:100%!important;max-width:100%!important;min-width:0!important}.altay-gizli{display:none!important}}'
    + '#altayGeri{position:fixed;left:6px;top:10px;z-index:99999;border:0;border-radius:18px;padding:8px 12px;background:#008069;color:#fff;font-size:15px}'
    + '@media (min-width:900px){#altayGeri{display:none}}';
  var geri = document.createElement('button');
  geri.id = 'altayGeri';
  geri.textContent = '← Sohbetler';
  var liste = false;
  geri.onclick = function () { liste = true; uygula(); };
  function uygula() {
    var side = document.getElementById('side'), main = document.getElementById('main');
    var l = side && side.parentElement, s = main && main.parentElement;
    var sohbet = !!s && !liste;
    if (l) { l.classList.add('altay-tam'); l.classList.toggle('altay-gizli', sohbet); }
    if (s) { s.classList.add('altay-tam'); s.classList.toggle('altay-gizli', !sohbet); }
    if (sohbet && !geri.isConnected) document.body.appendChild(geri);
    if (!sohbet && geri.isConnected) geri.remove();
  }
  // Listeden bir sohbet seçilince sohbete dön
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('#pane-side')) { liste = false; setTimeout(uygula, 100); }
  }, true);
  setInterval(uygula, 500);
})();
