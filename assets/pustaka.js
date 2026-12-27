/* Daftar Pustaka · Baihe Book — mesin rak bersama (tanpa dependensi luar). */
(function (global) {
  "use strict";
  var PAGE_SIZE = 30;
  var SHELF = global.SHELF || {};
  var app = document.getElementById("app");
  if (!app) return;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("id-ID"); }
  function dataUrl(name) { return new URL("../data/" + name, location.href).href; }

  function inflateGzip(buf) {
    var bytes = new Uint8Array(buf);
    if (!(bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b)) {
      return Promise.resolve(new TextDecoder("utf-8").decode(bytes));
    }
    if (typeof DecompressionStream !== "undefined") {
      var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
      return new Response(stream).text();
    }
    if (global.pako && typeof global.pako.inflate === "function") {
      return Promise.resolve(new TextDecoder("utf-8").decode(global.pako.inflate(bytes)));
    }
    return Promise.reject(new Error("Peramban ini belum bisa membuka berkas gzip."));
  }
  function loadGzJson(url) {
    return fetch(url, { cache: "force-cache" }).then(function (r) {
      if (!r.ok) throw new Error("Gagal memuat " + url + " (HTTP " + r.status + ")");
      return r.arrayBuffer();
    }).then(inflateGzip).then(function (t) { return JSON.parse(t); });
  }

  function isQuickWear(title, orig, genre, tags) {
    for (var i = 0; i < tags.length; i++) {
      var t = String(tags[i] || ""), low = t.toLowerCase();
      if (t === "Cepat Lewat" || low.indexOf("quick wear") >= 0 || low.indexOf("transmigrasi cepat") >= 0 || t.indexOf("快穿") >= 0) return true;
    }
    var g = String(genre || "").toLowerCase();
    if (g.indexOf("quick wear") >= 0 || g.indexOf("lintas dunia cepat") >= 0) return true;
    var all = (title + " " + orig).toLowerCase();
    return all.indexOf("quick wear") >= 0 || all.indexOf("lintas dunia cepat") >= 0 || all.indexOf("快穿") >= 0;
  }
  function isFav(index, shelves) {
    var rows = index.shelves || [];
    for (var s = 0; s < (shelves || []).length; s++) {
      var e = shelves[s];
      var row = rows[Array.isArray(e) ? e[0] : e];
      if (row && row[2] === "fav") return true;
    }
    return false;
  }

  function decodeCatalog(index, syn, wanted) {
    var want = {};
    for (var w = 0; w < wanted.length; w++) want[wanted[w]] = w + 1;
    var byId = (syn && syn.byId) || {};
    var out = [];
    for (var i = 0; i < index.books.length; i++) {
      var r = index.books[i];
      if (!want[r[11]]) continue;
      var tags = (r[8] || []).map(function (t) { return index.tags[t]; });
      var genre = index.genres[r[3]] || "";
      var text = byId[r[11]] || "";
      out.push({
        title: r[0] || "", orig: r[1] || "", author: index.authors[r[2]] || "Tidak tercatat",
        genre: genre, pages: r[4] || 0, likes: r[5] || 0,
        status: (index.statuses || ["Tamat", "Berlanjut", "Dihentikan"])[r[7]] || "Tamat",
        tags: tags, url: r[10] || "", id: r[11], syn: text,
        fav: isFav(index, r[9]), qw: isQuickWear(r[0] || "", r[1] || "", genre, tags),
        srcLabel: /jjwxc/.test(r[10] || "") ? "JJWXC" : "52shuku"
      });
    }
    return out;
  }

  /* ---------- state ---------- */
  var S = { q: "", status: "Semua", genre: "Semua", tag: "", onlyFav: false, noFav: false, noQw: false, sort: "populer", page: 1, seed: 7 };
  var BOOKS = [];
  var MODE = SHELF.mode || "catalog";

  function statusBadge(st) {
    var cls = /tamat/i.test(st) && !/berseri/i.test(st) ? "gy-b-done" : (/henti/i.test(st) ? "gy-b-stop" : "gy-b-run");
    return '<span class="gy-b ' + cls + '">' + esc(st) + "</span>";
  }

  function cardHtml(b, n) {
    var h = '<article class="gy-card">';
    h += '<div class="gy-top"><div class="gy-num">' + n + '</div><div class="gy-h"><h3 class="gy-t">' + esc(b.title) + "</h3>";
    if (b.orig) h += '<div class="gy-o">' + esc(b.orig) + "</div>";
    h += "</div>";
    if (b.pages) h += '<span class="gy-pages">' + fmt(b.pages) + " halaman</span>";
    else if (b.chars) h += '<span class="gy-pages">' + esc(b.chars) + "</span>";
    h += "</div>";
    h += '<div class="gy-a">Penulis: <b>' + esc(b.author) + "</b></div>";
    if (b.date) h += '<div class="gy-meta">' + esc(b.dateLabel || "Mulai") + ": " + esc(b.date) + (b.extra ? " · " + esc(b.extra) : "") + (b.ending ? " · Akhir: " + esc(b.ending) : "") + "</div>";
    else if (b.likes) h += '<div class="gy-meta">♥ ' + fmt(b.likes) + " suka · ⏱ ~" + String(Math.round((b.pages || 0) / 30 * 2) / 2).replace(".", ",") + " jam baca</div>";
    h += '<div class="gy-badges">' + statusBadge(b.status);
    if (b.genre) h += '<span class="gy-b gy-b-genre">' + esc(b.genre) + "</span>";
    if (b.fav) h += '<span class="gy-b gy-b-fav">★ Favorit Baihe Link · Sudah Dibaca</span>';
    if (b.qw) h += '<span class="gy-b gy-b-qw">⚡ Quick Wear / Transmigrasi Cepat</span>';
    if (b.nonShuku) h += '<span class="gy-b gy-b-done">Baru · Non-52shuku</span>';
    h += "</div>";
    if (b.syn) h += '<p class="gy-syn">' + esc(b.syn) + "</p>";
    if (b.tags && b.tags.length) {
      h += '<div class="gy-tags">';
      for (var i = 0; i < b.tags.length; i++) {
        h += '<button type="button" class="gy-tag' + (S.tag === b.tags[i] ? " on" : "") + '" data-tag="' + esc(b.tags[i]) + '">#' + esc(b.tags[i]) + "</button>";
      }
      h += "</div>";
    }
    h += '<div class="gy-actions">';
    if (b.url) h += '<a class="gy-btn" href="' + esc(b.url) + '" target="_blank" rel="noopener noreferrer">' + (MODE === "jjwxc" ? "Buka di JJWXC ↗" : "Baca di " + esc(b.srcLabel || "52shuku") + " ↗") + "</a>";
    if (b.url) h += '<button type="button" class="gy-btn alt" data-copy="' + esc(b.url) + '" data-label="Salin Tautan">Salin Tautan</button>';
    h += '<button type="button" class="gy-btn alt" data-copy="' + esc(b.title) + '" data-label="Salin Judul">Salin Judul</button>';
    h += "</div></article>";
    return h;
  }

  function shuffle(arr, seed) {
    var a = arr.slice(), s = seed;
    function rnd() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function filtered() {
    var q = S.q.trim().toLowerCase();
    var list = BOOKS.filter(function (b) {
      if (MODE === "jjwxc") { if (S.genre !== "Semua" && b.group !== S.genre) return false; }
      else if (S.genre !== "Semua" && b.genre !== S.genre) return false;
      if (S.status !== "Semua" && (S.status === "Tamat" ? !/^tamat/i.test(b.status) : b.status.indexOf(S.status) < 0)) return false;
      if (S.tag && b.tags.indexOf(S.tag) < 0) return false;
      if (S.onlyFav && !b.fav) return false;
      if (S.noFav && b.fav) return false;
      if (S.noQw && b.qw) return false;
      if (q && b._blob.indexOf(q) < 0) return false;
      return true;
    });
    if (S.sort === "acak") return shuffle(list, S.seed);
    var cmp = {
      populer: function (a, b) { return (b.likes - a.likes) || (b.pages - a.pages); },
      tebal: function (a, b) { return (b.pages - a.pages) || (b.likes - a.likes); },
      tipis: function (a, b) { return (a.pages - b.pages) || (b.likes - a.likes); },
      judul: function (a, b) { return a.title.localeCompare(b.title, "id"); },
      asli: function (a, b) { return a._n - b._n; }
    }[S.sort];
    return cmp ? list.slice().sort(cmp) : list;
  }

  function chip(group, val, label, on) {
    return '<button type="button" class="gy-chip' + (on ? " on" : "") + '" data-g="' + group + '" data-v="' + esc(val) + '">' + esc(label) + "</button>";
  }
  function toggle(key, label, on) {
    return '<button type="button" class="gy-chip gy-toggle' + (on ? " on" : "") + '" data-t="' + key + '">' + esc(label) + "</button>";
  }

  function renderShell() {
    var genres = {}, i;
    for (i = 0; i < BOOKS.length; i++) {
      var g = MODE === "jjwxc" ? BOOKS[i].group : BOOKS[i].genre;
      if (g) genres[g] = (genres[g] || 0) + 1;
    }
    var gl = Object.keys(genres).sort(function (a, b) { return genres[b] - genres[a]; });
    if (MODE === "jjwxc" && SHELF.groups) gl = SHELF.groups.filter(function (g) { return genres[g]; });
    else gl = gl.slice(0, 10);
    var h = '<div class="gy-search"><div class="gy-searchbox"><span class="gy-ico">⌕</span>' +
      '<input class="gy-input" id="q" type="search" placeholder="Cari judul, penulis, tag, atau isi sinopsis…" autocomplete="off">' +
      '<button type="button" class="gy-clear" id="qx">Hapus</button></div></div>';
    h += '<div class="gy-filters">';
    h += '<div class="gy-frow"><span class="gy-flabel">' + (MODE === "jjwxc" ? "Rak" : "Genre") + '</span><div class="gy-chips" id="fg">' +
      chip("genre", "Semua", MODE === "jjwxc" ? "Semua " + BOOKS.length : "Semua", true);
    for (i = 0; i < gl.length; i++) h += chip("genre", gl[i], gl[i] + " · " + genres[gl[i]], false);
    h += "</div></div>";
    h += '<div class="gy-frow"><span class="gy-flabel">Status</span><div class="gy-chips">' +
      chip("status", "Semua", "Semua", true) + chip("status", "Tamat", "Tamat", false) + chip("status", "Berlanjut", "Berlanjut", false) +
      (MODE === "jjwxc" ? chip("status", "Berseri", "Berseri", false) : chip("status", "Dihentikan", "Dihentikan", false)) + "</div></div>";
    h += '<div class="gy-frow"><span class="gy-flabel">Urutan</span><div class="gy-chips">';
    var sorts = MODE === "jjwxc" ? [["asli", "Terbaru"], ["judul", "Judul A–Z"], ["acak", "Acak"]] :
      [["populer", "Paling Disukai"], ["tebal", "Paling Tebal"], ["tipis", "Paling Tipis"], ["judul", "Judul A–Z"], ["acak", "Acak"]];
    for (i = 0; i < sorts.length; i++) h += chip("sort", sorts[i][0], sorts[i][1], S.sort === sorts[i][0]);
    h += "</div></div>";
    if (MODE !== "jjwxc") {
      h += '<div class="gy-frow"><span class="gy-flabel">Saring</span><div class="gy-chips">' +
        toggle("onlyFav", "★ Hanya Favorit Baihe Link", false) +
        toggle("noFav", "⊘ Kecualikan Rak Favorit", false) +
        toggle("noQw", "⊘ Kecualikan Quick Wear / Transmigrasi Cepat", false) + "</div></div>";
    }
    h += "</div>";
    h += '<div class="gy-activetag" id="at" hidden></div>';
    h += '<p class="gy-count" id="cnt"></p><div class="gy-grid" id="grid"></div><div class="gy-pager" id="pager"></div>';
    app.innerHTML = h;
    bind();
  }

  function renderList(scroll) {
    var list = filtered();
    var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (S.page > pages) S.page = pages;
    var start = (S.page - 1) * PAGE_SIZE;
    var slice = list.slice(start, start + PAGE_SIZE);
    var grid = document.getElementById("grid");
    grid.innerHTML = slice.length ? slice.map(function (b, k) { return cardHtml(b, start + k + 1); }).join("") :
      '<div class="gy-empty">Belum ada judul yang cocok. Coba hapus pencarian atau filter.</div>';
    document.getElementById("cnt").textContent = list.length ?
      "Menampilkan " + (start + 1) + "–" + (start + slice.length) + " dari " + fmt(list.length) + " judul cocok · total rak " + fmt(BOOKS.length) + " judul" :
      "0 dari " + fmt(BOOKS.length) + " judul";
    var at = document.getElementById("at");
    if (S.tag) { at.hidden = false; at.innerHTML = "Tag aktif: <button type=\"button\" id=\"atx\">#" + esc(S.tag) + " ✕</button>"; }
    else { at.hidden = true; at.innerHTML = ""; }
    var pg = document.getElementById("pager");
    pg.innerHTML = pages > 1 ? '<button type="button" data-p="prev"' + (S.page <= 1 ? " disabled" : "") + '>← Sebelumnya</button><span>Halaman ' + S.page + " / " + pages + '</span><button type="button" data-p="next"' + (S.page >= pages ? " disabled" : "") + ">Berikutnya →</button>" : "";
    if (scroll) { var top = document.getElementById("cnt").getBoundingClientRect().top + global.scrollY - 90; global.scrollTo(0, Math.max(0, top)); }
  }

  function setChip(group, val) {
    var btns = app.querySelectorAll('.gy-chip[data-g="' + group + '"]');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle("on", btns[i].getAttribute("data-v") === val);
  }

  function copyText(text, btn) {
    var label = btn.getAttribute("data-label");
    function done(ok) { btn.textContent = ok ? "Tersalin ✓" : "Gagal menyalin"; btn.classList.toggle("ok", ok); setTimeout(function () { btn.textContent = label; btn.classList.remove("ok"); }, 1600); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallback(text)); });
    else done(fallback(text));
  }
  function fallback(text) {
    try { var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); var ok = document.execCommand("copy"); document.body.removeChild(ta); return ok; } catch (e) { return false; }
  }

  function bind() {
    var q = document.getElementById("q"), t = null;
    q.addEventListener("input", function () { clearTimeout(t); t = setTimeout(function () { S.q = q.value; S.page = 1; renderList(false); }, 160); });
    document.getElementById("qx").addEventListener("click", function () { q.value = ""; S.q = ""; S.page = 1; renderList(false); });
    app.addEventListener("click", function (ev) {
      var el = ev.target.closest("button");
      if (!el || !app.contains(el)) return;
      var g = el.getAttribute("data-g");
      if (g) {
        var v = el.getAttribute("data-v");
        if (g === "sort" && v === "acak") S.seed = (Date.now() % 2147483646) + 1;
        S[g] = v; S.page = 1; setChip(g, v); renderList(false); return;
      }
      var tk = el.getAttribute("data-t");
      if (tk) {
        S[tk] = !S[tk];
        if (tk === "onlyFav" && S.onlyFav) S.noFav = false;
        if (tk === "noFav" && S.noFav) S.onlyFav = false;
        var tg = app.querySelectorAll(".gy-toggle");
        for (var i = 0; i < tg.length; i++) tg[i].classList.toggle("on", !!S[tg[i].getAttribute("data-t")]);
        S.page = 1; renderList(false); return;
      }
      var tag = el.getAttribute("data-tag");
      if (tag) { S.tag = S.tag === tag ? "" : tag; S.page = 1; renderList(true); return; }
      if (el.id === "atx") { S.tag = ""; S.page = 1; renderList(false); return; }
      var cp = el.getAttribute("data-copy");
      if (cp != null) { copyText(cp, el); return; }
      var p = el.getAttribute("data-p");
      if (p) { S.page += p === "next" ? 1 : -1; renderList(true); }
    });
  }

  function prep(list) {
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      b._n = i;
      b._blob = (b.title + " " + (b.orig || "") + " " + (b.pinyin || "") + " " + b.author + " " + b.genre + " " + (b.tags || []).join(" ") + " " + (b.syn || "")).toLowerCase();
    }
    return list;
  }

  function start() {
    if (MODE === "jjwxc") {
      S.sort = "asli";
      BOOKS = prep((SHELF.books || []).map(function (b) {
        return { title: b.title, orig: b.pinyin, pinyin: b.pinyin, author: b.author, genre: b.genre, group: b.group, pages: 0, likes: 0,
          chars: b.chars, date: b.date, dateLabel: b.dateLabel, extra: b.extra, ending: b.ending, status: b.status, tags: b.tags || [],
          url: b.url, syn: b.syn, fav: false, qw: false, nonShuku: true };
      }));
      renderShell();
      if (SHELF.defaultGroup) { S.genre = SHELF.defaultGroup; setChip("genre", S.genre); }
      renderList(false);
      return;
    }
    app.innerHTML = '<div class="gy-loading">Memuat katalog dan sinopsis lengkap…</div>';
    Promise.all([loadGzJson(dataUrl("filter-index.json.gz")), loadGzJson(dataUrl("synopses.json.gz"))]).then(function (pair) {
      BOOKS = prep(decodeCatalog(pair[0], pair[1], SHELF.ids || []));
      renderShell();
      renderList(false);
    }).catch(function (err) {
      app.innerHTML = '<div class="gy-empty">Katalog gagal dimuat: ' + esc(err.message) + "</div>";
    });
  }
  start();
})(window);
