/* Daftar Pustaka · Baihe Book — akordeon & pencarian rak di beranda. */
(function () {
  "use strict";
  var secs = Array.prototype.slice.call(document.querySelectorAll(".gy-sec"));
  function setOpen(sec, open) {
    var btn = sec.querySelector(".gy-head"), list = sec.querySelector(".gy-list"), chev = sec.querySelector(".gy-chev");
    list.hidden = !open; btn.setAttribute("aria-expanded", open ? "true" : "false"); chev.classList.toggle("open", open);
  }
  secs.forEach(function (sec) {
    sec.querySelector(".gy-head").addEventListener("click", function () { setOpen(sec, sec.querySelector(".gy-list").hidden); });
  });
  var all = document.getElementById("openAll"), none = document.getElementById("closeAll");
  if (all) all.addEventListener("click", function () { secs.forEach(function (s) { setOpen(s, true); }); });
  if (none) none.addEventListener("click", function () { secs.forEach(function (s) { setOpen(s, false); }); });
  var q = document.getElementById("q"), qx = document.getElementById("qx"), empty = document.getElementById("hubEmpty");
  function apply() {
    var s = (q.value || "").trim().toLowerCase(), shown = 0;
    secs.forEach(function (sec) {
      var items = sec.querySelectorAll(".gy-list li"), n = 0;
      for (var i = 0; i < items.length; i++) {
        var ok = !s || items[i].textContent.toLowerCase().indexOf(s) >= 0 || sec.querySelector(".gy-hname").textContent.toLowerCase().indexOf(s) >= 0;
        items[i].hidden = !ok; if (ok) n++;
      }
      sec.hidden = n === 0; shown += n;
      if (s) setOpen(sec, n > 0);
    });
    if (empty) empty.hidden = shown > 0;
  }
  if (q) q.addEventListener("input", apply);
  if (qx) qx.addEventListener("click", function () { q.value = ""; apply(); });
})();
