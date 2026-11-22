// 2D ↔ 3D сэлгэгч. 2D кодыг өөрчлөхгүйгээр #topbtns-д товч нэмнэ.
// 2D renderTop() дахин зурах бүрт товч устдаг тул ажиглаж, дахин оруулна.
(function () {
  var btnId = 'btn3d';
  var on = false;

  function label() {
    return on ? '2D харагдац' : 'Огторгуйн харагдац 3D';
  }

  function paint(btn) {
    btn.className = 'nav-item' + (on ? ' on' : '');
    btn.title = on ? 'Энгийн 2D мод руу буцах' : 'Огторгуйн харагдац 3D (эргүүлэх, зуух, дарж дэлгэрэнгүй)';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 2 21 7v10l-9 5-9-5V7z"/><path d="M12 22V12M21 7l-9 5-9-5"/></svg><span>' + label() + '</span>';
  }

  function setMode(next) {
    on = next;
    var btn = document.getElementById(btnId);
    if (btn) paint(btn);
    var main = document.getElementById('main');
    if (main) main.style.visibility = on ? 'hidden' : '';
    var panel = document.getElementById('panel');
    if (panel && on) panel.classList.add('hidden');
    import('/tree3d.js').then(function (m) {
      if (on) m.show3D(); else m.hide3D();
    }).catch(function (e) {
      console.error('3D харагдац ачаалахад алдаа:', e);
      on = false;
      if (btn) paint(btn);
      if (main) main.style.visibility = '';
    });
  }

  function ensureButton() {
    var tb = document.getElementById('topbtns');
    if (!tb || tb.querySelector('#' + btnId)) return;
    var btn = document.createElement('button');
    btn.id = btnId;
    btn.type = 'button';
    paint(btn);
    btn.addEventListener('click', function () { setMode(!on); });
    tb.appendChild(btn);
  }

  var tb = document.getElementById('topbtns');
  ensureButton();
  if (tb) new MutationObserver(ensureButton).observe(tb, { childList: true });
})();
