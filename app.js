/* ==========================================================
   سهلي سيلز — سيستم إدارة المبيعات (نسخة تجريبية)
   البيانات كلها محفوظة في localStorage على المتصفح
   ========================================================== */
(function () {
  'use strict';

  var KEY = 'sahly_sales_v2';
  var CUR = 'ج.م';
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var PAY = { cash: 'كاش', card: 'كارت', wallet: 'محفظة' };

  var db = null;
  var cart = [];
  var view = 'pos';

  /* ---------- أدوات ---------- */
  function uid(p) { return (p || 'x') + Math.random().toString(36).slice(2, 8); }
  function money(n) { return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ' + CUR; }
  function num(n) { return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function dayKey(d) {
    var x = new Date(d);
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  }
  function todayKey() { return dayKey(new Date()); }
  function fmtDate(iso) {
    var d = new Date(iso);
    return d.getDate() + ' ' + ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][d.getMonth()] + ' ' + d.getFullYear();
  }
  function fmtTime(iso) {
    var d = new Date(iso);
    var h = d.getHours(), m = String(d.getMinutes()).padStart(2, '0');
    var ap = h < 12 ? 'ص' : 'م';
    h = h % 12; if (h === 0) h = 12;
    return h + ':' + m + ' ' + ap;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  function toast(msg, kind) {
    var t = document.createElement('div');
    t.className = 'toast ' + (kind || 'ok');
    t.textContent = msg;
    $('#toastRoot').appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; t.style.transform = 'translateY(6px)'; t.style.transition = '.25s'; }, 2200);
    setTimeout(function () { t.remove(); }, 2600);
  }

  /* ---------- تخزين ---------- */
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('مش قادر أحفظ في المتصفح', 'err'); } }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var d = JSON.parse(raw); if (d && d.products && d.invoices) return d; }
    } catch (e) {}
    return null;
  }

  /* ---------- بيانات تجريبية ---------- */
  function seed() {
    var P = [
      ['لبن جهينة 1 لتر', 'ألبان', 18, 14, 60, 12],
      ['جبنة رومي (كيلو)', 'ألبان', 210, 175, 24, 6],
      ['زبادي المراعي 170 جم', 'ألبان', 12, 9, 80, 15],
      ['أرز مصري 1 كجم', 'بقالة جافة', 28, 22, 70, 12],
      ['مكرونة إيطالية 400 جم', 'بقالة جافة', 16, 12, 90, 15],
      ['زيت عافية 1 لتر', 'بقالة جافة', 92, 79, 35, 8],
      ['سكر 1 كجم', 'بقالة جافة', 32, 27, 55, 10],
      ['شاي العروسة 250 جم', 'مشروبات', 45, 38, 40, 8],
      ['نسكافيه جولد 100 جم', 'مشروبات', 120, 104, 18, 5],
      ['بيبسي 1 لتر', 'مشروبات', 20, 15, 48, 12],
      ['مياه معدنية 1.5 لتر', 'مشروبات', 7, 5, 120, 24],
      ['شيبسي كبير', 'سناكس', 10, 7, 100, 20],
      ['شوكولاتة جالاكسي', 'سناكس', 25, 19, 60, 12],
      ['صابون سائل 500 مل', 'عناية', 55, 44, 26, 6],
      ['معجون أسنان سيجنال', 'عناية', 38, 30, 32, 8],
      ['مناديل ورقية 200', 'منزل', 25, 19, 44, 10]
    ];
    var C = [
      ['عميل نقدي', '', ''],
      ['أحمد محمود', '01012345678', 'شارع 30 - المعمورة'],
      ['منى سعيد', '01198765432', 'سيدي بشر'],
      ['شركة النور للتوريدات', '01555123456', 'المنطقة الصناعية'],
      ['محمد عبد الله', '01276543210', 'العجمي'],
      ['سارة علي', '01099887766', 'المنتزه']
    ];
    var d = {
      products: P.map(function (p, i) {
        return { id: 'p' + (i + 1), code: '100' + String(i + 1).padStart(3, '0'), name: p[0], cat: p[1], price: p[2], cost: p[3], stock: p[4], min: p[5] };
      }),
      customers: C.map(function (c, i) { return { id: 'c' + (i + 1), name: c[0], phone: c[1], addr: c[2] }; }),
      invoices: [],
      counter: 1001,
      suppliers: [
        { id: 'sup1', name: 'شركة جهينة للتوزيع', phone: '01001234567', note: 'توريد كل يوم أحد' },
        { id: 'sup2', name: 'المراعي مصر', phone: '01112345678', note: '' },
        { id: 'sup3', name: 'يونيليفر مشرق', phone: '01223456789', note: 'دفع 30 يوم' },
        { id: 'sup4', name: 'شركة النور للبقالة الجافة', phone: '01534567890', note: '' }
      ],
      purchases: [],
      returns: [],
      shifts: [],
      counters: { ret: 5000, pur: 7000, sh: 101 }
    };

    // فواتير على آخر 7 أيام
    var sold = {};
    for (var back = 6; back >= 0; back--) {
      var count = 2 + Math.floor(Math.random() * 3);
      for (var k = 0; k < count; k++) {
        var when = new Date();
        when.setDate(when.getDate() - back);
        when.setHours(10 + Math.floor(Math.random() * 11), Math.floor(Math.random() * 60), 0, 0);
        if (back === 0 && when > new Date()) { when = new Date(Date.now() - Math.floor(Math.random() * 3600 * 1000)); }
        var nItems = 1 + Math.floor(Math.random() * 4);
        var items = [], sub = 0, picked = {};
        for (var j = 0; j < nItems; j++) {
          var prod = d.products[Math.floor(Math.random() * d.products.length)];
          if (picked[prod.id]) continue;
          picked[prod.id] = 1;
          var qty = 1 + Math.floor(Math.random() * 3);
          items.push({ pid: prod.id, name: prod.name, price: prod.price, cost: prod.cost, qty: qty });
          sub += prod.price * qty;
          sold[prod.id] = (sold[prod.id] || 0) + qty;
        }
        if (!items.length) continue;
        var disc = Math.random() < 0.25 ? Math.round(sub * 0.05) : 0;
        var cust = d.customers[Math.floor(Math.random() * d.customers.length)];
        var pays = ['cash', 'cash', 'cash', 'card', 'wallet'];
        d.invoices.push({
          id: uid('inv'), no: 'INV-' + (d.counter++), at: when.toISOString(),
          items: items, sub: sub, disc: disc, total: sub - disc,
          pay: pays[Math.floor(Math.random() * pays.length)],
          cid: cust.id, cname: cust.name
        });
      }
    }
    Object.keys(sold).forEach(function (pid) {
      var p = d.products.filter(function (x) { return x.id === pid; })[0];
      if (p) p.stock = Math.max(p.stock - sold[pid], 0);
    });
    // بضاعة قاربت على النفاد + واحدة خلصت (للديمو)
    d.products[8].stock = 3;
    d.products[12].stock = 0;
    d.invoices.sort(function (a, b) { return new Date(b.at) - new Date(a.at); });

    // مشتريات للديمو (بتبان على الموردين وعلى المخزون)
    var purSeed = [
      { sid: 'sup1', days: 6, items: [['p1', 60, 14], ['p3', 80, 9]], ratio: 1 },
      { sid: 'sup4', days: 4, items: [['p4', 70, 22], ['p5', 90, 12], ['p7', 55, 27]], ratio: 0.4 },
      { sid: 'sup3', days: 2, items: [['p14', 26, 44], ['p15', 32, 30]], ratio: 0 }
    ];
    purSeed.forEach(function (ps) {
      var sup = d.suppliers.filter(function (x) { return x.id === ps.sid; })[0];
      var items = [], total = 0;
      ps.items.forEach(function (it) {
        var pr = d.products.filter(function (x) { return x.id === it[0]; })[0];
        items.push({ pid: pr.id, name: pr.name, qty: it[1], cost: it[2] });
        total += it[1] * it[2];
      });
      var pw = new Date(); pw.setDate(pw.getDate() - ps.days); pw.setHours(9, 30, 0, 0);
      d.purchases.push({
        id: uid('pur'), no: 'PUR-' + (d.counters.pur++), at: pw.toISOString(),
        sid: ps.sid, sname: sup.name, items: items, total: total, paid: Math.round(total * ps.ratio)
      });
    });
    // وردية أمس اتقفلت (للتاريخ)
    var ys = new Date(); ys.setDate(ys.getDate() - 1); ys.setHours(9, 0, 0, 0);
    var ye = new Date(ys); ye.setHours(21, 15, 0, 0);
    d.shifts.push({
      id: uid('sh'), no: 'SH-101', openAt: ys.toISOString(), closeAt: ye.toISOString(),
      cashStart: 500, closed: true, sales: 4321, refunds: 0, expected: 4821, counted: 4810, diff: -11
    });
    return d;
  }

  /* ---------- حسابات ---------- */
  function inRange(inv, fromKey) { return dayKey(inv.at) >= fromKey; }
  function sum(list, f) { return list.reduce(function (a, x) { return a + (f ? f(x) : 0); }, 0); }
  function rangeInvoices(range) {
    if (range === 'all') return db.invoices.slice();
    var days = range === 'today' ? 0 : (range === '7' ? 6 : 29);
    var from = new Date(); from.setDate(from.getDate() - days);
    return db.invoices.filter(function (i) { return inRange(i, dayKey(from)); });
  }
  function stockValue() { return sum(db.products, function (p) { return p.cost * p.stock; }); }
  function lowStock() { return db.products.filter(function (p) { return p.stock <= p.min; }); }

  /* ---------- مودال ---------- */
  function modal(opts) {
    closeModal();
    var ov = document.createElement('div');
    ov.className = 'ov';
    ov.innerHTML = '<div class="dlg ' + (opts.wide ? 'wide' : '') + '" role="dialog" aria-modal="true">' +
      '<div class="dlg-h"><b>' + esc(opts.title) + '</b><button type="button" data-close aria-label="إغلاق">✕</button></div>' +
      '<div class="dlg-b">' + opts.body + '</div>' +
      (opts.footer ? '<div class="dlg-f">' + opts.footer + '</div>' : '') + '</div>';
    $('#modalRoot').appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov || e.target.hasAttribute('data-close')) closeModal(); });
    document.addEventListener('keydown', escClose);
    if (opts.onOpen) opts.onOpen(ov);
    return ov;
  }
  function escClose(e) { if (e.key === 'Escape') closeModal(); }
  function closeModal() {
    $('#modalRoot').innerHTML = '';
    document.removeEventListener('keydown', escClose);
  }

  /* ---------- عرض ---------- */
  function render() {
    $$('#nav .navitem').forEach(function (b) { b.classList.toggle('on', b.dataset.view === view); });
    var v = $('#view');
    if (view === 'pos') v.innerHTML = posHTML(), wirePos();
    else if (view === 'dash') v.innerHTML = dashHTML(), wireDash();
    else if (view === 'products') v.innerHTML = productsHTML(), wireProducts();
    else if (view === 'customers') v.innerHTML = customersHTML(), wireCustomers();
    else if (view === 'invoices') v.innerHTML = invoicesHTML(), wireInvoices();
    else if (view === 'returns') v.innerHTML = returnsHTML(), wireReturns();
    else if (view === 'purchases') v.innerHTML = purchasesHTML(), wirePurchases();
    else if (view === 'shift') v.innerHTML = shiftHTML(), wireShift();
    else if (view === 'stocktake') v.innerHTML = stocktakeHTML(), wireStocktake();
    else if (view === 'reports') v.innerHTML = reportsHTML(), wireReports();
    else if (view === 'labels') v.innerHTML = labelsHTML(), wireLabels();
  }

  function pageHead(title, sub, acts) {
    return '<div class="page-h"><div class="ttl"><h1>' + title + '</h1><p>' + sub + '</p></div><div class="acts">' + (acts || '') + '</div></div>';
  }

  /* ===================== نقطة البيع ===================== */
  function posHTML() {
    var cats = [];
    db.products.forEach(function (p) { if (cats.indexOf(p.cat) < 0) cats.push(p.cat); });
    return pageHead('نقطة البيع', 'دوس على المنتج يتحط في الفاتورة، وبعدين إتمام البيع.',
      '<span class="badge mute">' + DAYS[new Date().getDay()] + ' — ' + fmtDate(new Date().toISOString()) + '</span>') +
      '<div class="pos"><div>' +
      '<div class="scanrow"><input id="posScan" type="text" autocomplete="off" spellcheck="false" placeholder="امسح الباركود أو اكتب الكود ثم Enter" aria-label="قارئ الباركود"><span class="sh"><i></i>القارئ جاهز</span></div>' +
      '<div class="searchrow"><input id="posq" type="search" placeholder="ابحث بالاسم أو الكود…" aria-label="بحث في المنتجات">' +
      '<select id="poscat" aria-label="التصنيف" style="max-width:180px"><option value="">كل التصنيفات</option>' +
      cats.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('') + '</select></div>' +
      '<div class="prodgrid" id="prodgrid"></div></div>' +
      '<div class="cart"><div class="cart-h"><b>الفاتورة الحالية</b><span class="badge" id="cartCount">0 صنف</span></div>' +
      '<div class="cart-b" id="cartBody"></div>' +
      '<div class="cart-f">' +
      '<div class="row"><span>العميل</span><select id="posCust" style="max-width:190px">' +
      db.customers.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="row"><span>خصم</span><input id="posDisc" type="number" min="0" step="1" value="0" style="max-width:110px;text-align:center" aria-label="خصم"></div>' +
      '<div class="seg" id="posPay" role="group" aria-label="طريقة الدفع"><button type="button" class="on" data-pay="cash">كاش</button><button type="button" data-pay="card">كارت</button><button type="button" data-pay="wallet">محفظة</button></div>' +
      '<div class="row"><span>الإجمالي</span><span id="posSub" style="font-weight:700">0 ' + CUR + '</span></div>' +
      '<div class="row total"><b>المطلوب</b><b id="posTotal">0 ' + CUR + '</b></div>' +
      '<button class="btn" id="posDone" type="button" style="min-height:48px">إتمام البيع</button>' +
      '<button class="btn ghost sm" id="posClear" type="button">تفريغ الفاتورة</button>' +
      '</div></div></div>';
  }

  function wirePos() {
    var q = $('#posq'), cat = $('#poscat');
    function drawGrid() {
      var term = (q.value || '').trim().toLowerCase();
      var c = cat.value;
      var list = db.products.filter(function (p) {
        return (!term || p.name.toLowerCase().indexOf(term) >= 0 || String(p.code || '').indexOf(term) >= 0) && (!c || p.cat === c);
      });
      $('#prodgrid').innerHTML = list.length ? list.map(function (p) {
        var out = p.stock <= 0;
        return '<button type="button" class="prod" data-add="' + p.id + '"' + (out ? ' disabled' : '') + '>' +
          '<b>' + esc(p.name) + '</b><i>' + esc(p.cat) + '</i>' +
          '<span class="p">' + money(p.price) + '</span>' +
          (out ? '<span class="badge danger">خلص من المخزن</span>' : (p.stock <= p.min ? '<span class="badge warn">باقي ' + p.stock + '</span>' : '<span class="badge mute">متاح ' + p.stock + '</span>')) +
          '</button>';
      }).join('') : '<div class="empty">مفيش منتج بالاسم ده. تقدر تضيفه من صفحة المنتجات.</div>';
    }
    q.addEventListener('input', drawGrid);
    cat.addEventListener('change', drawGrid);
    drawGrid();

    $('#prodgrid').addEventListener('click', function (e) {
      var b = e.target.closest('[data-add]');
      if (!b) return;
      addToCart(b.dataset.add);
    });
    $('#posDisc').addEventListener('input', drawCart);
    $('#posPay').addEventListener('click', function (e) {
      var b = e.target.closest('[data-pay]'); if (!b) return;
      $$('#posPay button').forEach(function (x) { x.classList.toggle('on', x === b); });
    });
    $('#posClear').addEventListener('click', function () { cart = []; drawCart(); });
    $('#posDone').addEventListener('click', completeSale);
    $('#cartBody').addEventListener('click', function (e) {
      var inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]'), del = e.target.closest('[data-del]');
      if (inc) { changeQty(inc.dataset.inc, 1); }
      else if (dec) { changeQty(dec.dataset.dec, -1); }
      else if (del) { cart = cart.filter(function (l) { return l.pid !== del.dataset.del; }); drawCart(); }
    });
    var scan = $('#posScan');
    if (scan) {
      scan.focus();
      scan.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.keyCode === 13) {
          e.preventDefault();
          var v = scan.value.trim();
          scan.value = '';
          if (!v) { scan.focus(); return; }
          var p = prodByCode(v);
          if (p) { addToCart(p.id); toast('✓ ' + p.name); }
          else { toast('مفيش منتج بالكود: ' + v, 'err'); }
          scan.focus();
        }
      });
    }
    drawCart();
  }

  function addToCart(pid) {
    var p = db.products.filter(function (x) { return x.id === pid; })[0];
    if (!p) return;
    var line = cart.filter(function (l) { return l.pid === pid; })[0];
    var inCart = line ? line.qty : 0;
    if (inCart + 1 > p.stock) { toast('المخزون خلص: ' + p.name, 'err'); return; }
    if (line) line.qty++; else cart.push({ pid: p.id, name: p.name, price: p.price, cost: p.cost, qty: 1 });
    drawCart();
  }
  function changeQty(pid, d) {
    var line = cart.filter(function (l) { return l.pid === pid; })[0];
    if (!line) return;
    var p = db.products.filter(function (x) { return x.id === pid; })[0];
    var nq = line.qty + d;
    if (nq <= 0) { cart = cart.filter(function (l) { return l.pid !== pid; }); }
    else if (p && nq > p.stock) { toast('المتاح في المخزن ' + p.stock + ' بس', 'err'); return; }
    else line.qty = nq;
    drawCart();
  }
  function cartTotals() {
    var sub = sum(cart, function (l) { return l.price * l.qty; });
    var dEl = $('#posDisc');
    var disc = Math.min(Math.max(Number(dEl && dEl.value) || 0, 0), sub);
    return { sub: sub, disc: disc, total: sub - disc };
  }
  function drawCart() {
    var body = $('#cartBody');
    if (!body) return;
    body.innerHTML = cart.length ? cart.map(function (l) {
      return '<div class="line"><div><div class="nm">' + esc(l.name) + '</div>' +
        '<div class="mt">' + money(l.price) + ' × ' + l.qty + '</div></div>' +
        '<div style="display:flex;align-items:center;gap:8px"><div class="qty">' +
        '<button type="button" data-dec="' + l.pid + '" aria-label="تقليل">−</button><span>' + l.qty + '</span>' +
        '<button type="button" data-inc="' + l.pid + '" aria-label="زيادة">+</button></div>' +
        '<div style="text-align:left"><div class="sum">' + money(l.price * l.qty) + '</div>' +
        '<button type="button" class="del" data-del="' + l.pid + '">مسح</button></div></div></div>';
    }).join('') : '<div class="empty">الفاتورة فاضية.<br>اختار منتج من القايمة يتحط هنا.</div>';
    var t = cartTotals();
    var n = sum(cart, function (l) { return l.qty; });
    $('#cartCount').textContent = n + ' صنف';
    $('#posSub').textContent = money(t.sub);
    $('#posTotal').textContent = money(t.total);
    $('#posDone').disabled = cart.length === 0;
  }

  function completeSale() {
    if (!cart.length) return;
    var t = cartTotals();
    // تأكيد المخزون
    for (var i = 0; i < cart.length; i++) {
      var p = db.products.filter(function (x) { return x.id === cart[i].pid; })[0];
      if (!p || cart[i].qty > p.stock) { toast('المخزون اتغير، راجع الكميات', 'err'); return; }
    }
    var payBtn = $('#posPay .on');
    var cid = $('#posCust').value;
    var cust = db.customers.filter(function (c) { return c.id === cid; })[0] || db.customers[0];
    var inv = {
      id: uid('inv'), no: 'INV-' + (db.counter++), at: new Date().toISOString(),
      items: cart.map(function (l) { return { pid: l.pid, name: l.name, price: l.price, cost: l.cost, qty: l.qty }; }),
      sub: t.sub, disc: t.disc, total: t.total,
      pay: payBtn ? payBtn.dataset.pay : 'cash', cid: cust.id, cname: cust.name
    };
    cart.forEach(function (l) {
      var p = db.products.filter(function (x) { return x.id === l.pid; })[0];
      if (p) p.stock -= l.qty;
    });
    db.invoices.unshift(inv);
    save();
    cart = [];
    $('#posDisc').value = 0;
    drawCart();
    var g = $('#prodgrid'); if (g) { var q = $('#posq'); q.value = ''; $('#poscat').value = ''; }
    render();
    toast('تم البيع — ' + inv.no);
    showInvoice(inv);
  }

  /* ===================== لوحة التحكم ===================== */
  function dashHTML() {
    var todays = db.invoices.filter(function (i) { return dayKey(i.at) === todayKey(); });
    var tTotal = sum(todays, function (i) { return i.total; });
    var week = rangeInvoices('7');
    var wTotal = sum(week, function (i) { return i.total; });
    var low = lowStock();
    var days = [], max = 1;
    for (var b = 6; b >= 0; b--) {
      var d = new Date(); d.setDate(d.getDate() - b);
      var k = dayKey(d);
      var t = sum(db.invoices.filter(function (i) { return dayKey(i.at) === k; }), function (i) { return i.total; });
      days.push({ k: k, d: d, t: t }); if (t > max) max = t;
    }
    var topP = {};
    week.forEach(function (i) { i.items.forEach(function (it) { topP[it.name] = (topP[it.name] || 0) + it.qty; }); });
    var top = Object.keys(topP).map(function (n) { return { n: n, q: topP[n] }; }).sort(function (a, b) { return b.q - a.q; }).slice(0, 5);
    var maxQ = top.length ? top[0].q : 1;

    return pageHead('لوحة التحكم', 'نظرة سريعة على شغل النهاردة والأسبوع.', '<button class="btn sm" type="button" data-go="pos">فاتورة جديدة</button>') +
      '<div class="kpis">' +
      kpi('مبيعات النهاردة', money(tTotal), todays.length + ' فاتورة', true) +
      kpi('مبيعات آخر 7 أيام', money(wTotal), week.length + ' فاتورة') +
      kpi('متوسط الفاتورة', money(todays.length ? tTotal / todays.length : 0), 'النهاردة') +
      kpi('بضاعة قاربت على النفاد', low.length + ' منتج', 'قيمة المخزن ' + money(stockValue())) +
      '</div>' +
      '<div class="two"><div class="card"><h3>مبيعات آخر 7 أيام</h3>' +
      '<div class="bars">' + days.map(function (x) {
        return '<div class="bar"><span class="val">' + (x.t ? num(Math.round(x.t)) : '') + '</span>' +
          '<div class="col" style="height:' + Math.max(3, Math.round(x.t / max * 118)) + 'px"></div>' +
          '<span class="lbl">' + DAYS[x.d.getDay()].replace('ال', '') + '</span></div>';
      }).join('') + '</div></div>' +
      '<div class="card"><h3>الأكثر مبيعًا (7 أيام)</h3><div class="toplist">' +
      (top.length ? top.map(function (x) {
        return '<div class="toprow"><span>' + esc(x.n) + '</span><b>' + x.q + ' قطعة</b>' +
          '<span class="track"><span class="fill" style="width:' + Math.round(x.q / maxQ * 100) + '%"></span></span></div>';
      }).join('') : '<div class="empty">لسه مفيش مبيعات</div>') +
      '</div></div></div>' +
      '<div class="card" style="margin-top:16px"><h3>آخر الفواتير <a href="#" data-go="invoices" class="badge">كل الفواتير</a></h3>' +
      invoiceTable(db.invoices.slice(0, 6)) + '</div>';
  }
  function kpi(label, val, sub, hl) {
    return '<div class="kpi' + (hl ? ' hl' : '') + '"><span>' + label + '</span><b>' + val + '</b><small>' + sub + '</small></div>';
  }
  function wireDash() {
    $$('#view [data-go]').forEach(function (b) {
      b.addEventListener('click', function (e) { e.preventDefault(); view = b.dataset.go; render(); window.scrollTo(0, 0); });
    });
  }

  /* ===================== المنتجات ===================== */
  function productsHTML() {
    return pageHead('المنتجات والمخزون', db.products.length + ' منتج — التكلفة والقيمة بتتحدث مع كل بيعة.',
      '<button class="btn sm" type="button" id="pAdd">+ منتج جديد</button>') +
      '<div class="card"><div class="searchrow"><input id="pq" type="search" placeholder="ابحث باسم المنتج أو التصنيف…"></div>' +
      '<div class="tw"><table><thead><tr><th>المنتج</th><th>الكود</th><th>التصنيف</th><th class="num">سعر البيع</th><th class="num">التكلفة</th><th class="num">المخزون</th><th class="num">قيمة المخزون</th><th></th></tr></thead>' +
      '<tbody id="pBody"></tbody></table></div></div>';
  }
  function drawProducts(term) {
    term = (term || '').toLowerCase();
    var list = db.products.filter(function (p) { return !term || p.name.toLowerCase().indexOf(term) >= 0 || p.cat.toLowerCase().indexOf(term) >= 0 || String(p.code || '').indexOf(term) >= 0; });
    $('#pBody').innerHTML = list.length ? list.map(function (p) {
      var badge = p.stock <= 0 ? '<span class="badge danger">خلص</span>' : (p.stock <= p.min ? '<span class="badge warn">' + p.stock + ' — قارب</span>' : '<span class="badge mute">' + p.stock + '</span>');
      return '<tr><td><b>' + esc(p.name) + '</b></td><td><span class="cd">' + esc(p.code || '—') + '</span></td><td>' + esc(p.cat) + '</td>' +
        '<td class="num">' + money(p.price) + '</td><td class="num">' + money(p.cost) + '</td>' +
        '<td class="num">' + badge + '</td><td class="num">' + money(p.cost * p.stock) + '</td>' +
        '<td class="num" style="white-space:nowrap"><button class="btn ghost sm" type="button" data-bc="' + p.id + '">باركود</button> ' +
        '<button class="btn ghost sm" type="button" data-edit="' + p.id + '">تعديل</button> ' +
        '<button class="btn ghost sm" type="button" data-del="' + p.id + '">مسح</button></td></tr>';
    }).join('') : '<tr><td colspan="8"><div class="empty">مفيش نتايج</div></td></tr>';
  }
  function wireProducts() {
    drawProducts('');
    $('#pq').addEventListener('input', function (e) { drawProducts(e.target.value); });
    $('#pAdd').addEventListener('click', function () { productForm(null); });
    $('#pBody').addEventListener('click', function (e) {
      var ed = e.target.closest('[data-edit]'), dl = e.target.closest('[data-del]'), bc = e.target.closest('[data-bc]');
      if (bc) { var bp = prodById(bc.dataset.bc); if (bp) barcodeModal(bp); return; }
      if (ed) productForm(db.products.filter(function (p) { return p.id === ed.dataset.edit; })[0]);
      if (dl) {
        var p = db.products.filter(function (x) { return x.id === dl.dataset.del; })[0];
        if (confirm('تمسح "' + p.name + '" من المنتجات؟')) {
          db.products = db.products.filter(function (x) { return x.id !== p.id; });
          save(); render(); toast('تم المسح');
        }
      }
    });
  }
  function productForm(p) {
    var isNew = !p;
    p = p || { name: '', cat: '', price: '', cost: '', stock: 0, min: 5, code: nextCode() };
    modal({
      title: isNew ? 'منتج جديد' : 'تعديل منتج',
      body: '<div class="field"><label for="fName">اسم المنتج</label><input id="fName" value="' + esc(p.name) + '" placeholder="مثال: لبن جهينة 1 لتر"></div>' +
        '<div class="field"><label for="fCode">كود المنتج (الباركود بيتولد منه)</label>' +
        '<div style="display:flex;gap:8px"><input id="fCode" class="cd" value="' + esc(p.code || '') + '" placeholder="' + nextCode() + '" style="flex:1;letter-spacing:1px">' +
        '<button class="btn ghost sm" type="button" id="fCodeGen">توليد</button></div>' +
        '<div id="fBcPrev" style="margin-top:8px;max-width:260px"></div></div>' +
        '<div class="f2"><div class="field"><label for="fCat">التصنيف</label><input id="fCat" value="' + esc(p.cat) + '" placeholder="ألبان"></div>' +
        '<div class="field"><label for="fStock">المخزون</label><input id="fStock" type="number" min="0" value="' + p.stock + '"></div></div>' +
        '<div class="f2"><div class="field"><label for="fPrice">سعر البيع (' + CUR + ')</label><input id="fPrice" type="number" min="0" step="0.5" value="' + p.price + '"></div>' +
        '<div class="field"><label for="fCost">التكلفة (' + CUR + ')</label><input id="fCost" type="number" min="0" step="0.5" value="' + p.cost + '"></div></div>' +
        '<div class="field"><label for="fMin">حد التنبيه (أقل كام يظهر تحذير)</label><input id="fMin" type="number" min="0" value="' + p.min + '"></div>',
      footer: '<button class="btn" type="button" id="fSave">حفظ</button><button class="btn ghost" type="button" data-close>إلغاء</button>',
      onOpen: function (ov) {
        function drawPrev() {
          var cv = $('#fCode', ov).value.trim();
          $('#fBcPrev', ov).innerHTML = cv ? bcSVG(cv, 12) : '';
        }
        drawPrev();
        $('#fCode', ov).addEventListener('input', drawPrev);
        $('#fCodeGen', ov).addEventListener('click', function () { $('#fCode', ov).value = nextCode(); drawPrev(); });
        $('#fSave', ov).addEventListener('click', function () {
          var name = $('#fName', ov).value.trim();
          var code = $('#fCode', ov).value.trim() || nextCode();
          var price = Number($('#fPrice', ov).value), cost = Number($('#fCost', ov).value);
          if (!name) { toast('اكتب اسم المنتج', 'err'); return; }
          if (!(price > 0)) { toast('سعر البيع لازم يكون أكبر من صفر', 'err'); return; }
          if (codeTaken(code, isNew ? null : p.id)) { toast('الكود ' + code + ' مستخدم في منتج تاني', 'err'); return; }
          var data = {
            name: name, code: code, cat: $('#fCat', ov).value.trim() || 'عام', price: price,
            cost: cost >= 0 ? cost : 0, stock: Math.max(0, parseInt($('#fStock', ov).value, 10) || 0),
            min: Math.max(0, parseInt($('#fMin', ov).value, 10) || 0)
          };
          if (isNew) db.products.unshift(Object.assign({ id: uid('p') }, data));
          else Object.assign(p, data);
          save(); closeModal(); render(); toast(isNew ? 'تم إضافة المنتج' : 'تم تعديل المنتج');
        });
        $('#fName', ov).focus();
      }
    });
  }

  /* ===================== العملاء ===================== */
  function customersHTML() {
    return pageHead('العملاء', db.customers.length + ' عميل مسجل.',
      '<button class="btn sm" type="button" id="cAdd">+ عميل جديد</button>') +
      '<div class="card"><div class="searchrow"><input id="cq" type="search" placeholder="ابحث بالاسم أو رقم الموبايل…"></div>' +
      '<div class="tw"><table><thead><tr><th>العميل</th><th>الموبايل</th><th>العنوان</th><th class="num">فواتير</th><th class="num">إجمالي الشراء</th><th></th></tr></thead><tbody id="cBody"></tbody></table></div></div>';
  }
  function drawCustomers(term) {
    term = (term || '').toLowerCase();
    var list = db.customers.filter(function (c) { return !term || c.name.toLowerCase().indexOf(term) >= 0 || (c.phone || '').indexOf(term) >= 0; });
    $('#cBody').innerHTML = list.map(function (c) {
      var invs = db.invoices.filter(function (i) { return i.cid === c.id; });
      return '<tr><td><b>' + esc(c.name) + '</b></td><td>' + (c.phone ? '<a href="tel:' + esc(c.phone) + '">' + esc(c.phone) + '</a>' : '<span class="badge mute">—</span>') + '</td>' +
        '<td>' + esc(c.addr || '—') + '</td><td class="num">' + invs.length + '</td>' +
        '<td class="num"><b>' + money(sum(invs, function (i) { return i.total; })) + '</b></td>' +
        '<td class="num" style="white-space:nowrap"><button class="btn ghost sm" type="button" data-edit="' + c.id + '">تعديل</button> ' +
        '<button class="btn ghost sm" type="button" data-del="' + c.id + '">مسح</button></td></tr>';
    }).join('') || '<tr><td colspan="6"><div class="empty">مفيش عملاء</div></td></tr>';
  }
  function wireCustomers() {
    drawCustomers('');
    $('#cq').addEventListener('input', function (e) { drawCustomers(e.target.value); });
    $('#cAdd').addEventListener('click', function () { customerForm(null); });
    $('#cBody').addEventListener('click', function (e) {
      var ed = e.target.closest('[data-edit]'), dl = e.target.closest('[data-del]');
      if (ed) customerForm(db.customers.filter(function (c) { return c.id === ed.dataset.edit; })[0]);
      if (dl) {
        var c = db.customers.filter(function (x) { return x.id === dl.dataset.del; })[0];
        var n = db.invoices.filter(function (i) { return i.cid === c.id; }).length;
        if (n) { toast('عنده ' + n + ' فاتورة، مش هينفع يتمسح', 'err'); return; }
        if (confirm('تمسح العميل "' + c.name + '"؟')) {
          db.customers = db.customers.filter(function (x) { return x.id !== c.id; });
          save(); render(); toast('تم المسح');
        }
      }
    });
  }
  function customerForm(c) {
    var isNew = !c;
    c = c || { name: '', phone: '', addr: '' };
    modal({
      title: isNew ? 'عميل جديد' : 'تعديل عميل',
      body: '<div class="field"><label for="gName">الاسم</label><input id="gName" value="' + esc(c.name) + '"></div>' +
        '<div class="field"><label for="gPhone">الموبايل</label><input id="gPhone" inputmode="tel" value="' + esc(c.phone || '') + '" placeholder="01xxxxxxxxx"></div>' +
        '<div class="field"><label for="gAddr">العنوان</label><input id="gAddr" value="' + esc(c.addr || '') + '"></div>',
      footer: '<button class="btn" type="button" id="gSave">حفظ</button><button class="btn ghost" type="button" data-close>إلغاء</button>',
      onOpen: function (ov) {
        $('#gSave', ov).addEventListener('click', function () {
          var name = $('#gName', ov).value.trim();
          if (!name) { toast('اكتب اسم العميل', 'err'); return; }
          var data = { name: name, phone: $('#gPhone', ov).value.trim(), addr: $('#gAddr', ov).value.trim() };
          if (isNew) db.customers.unshift(Object.assign({ id: uid('c') }, data));
          else Object.assign(c, data);
          save(); closeModal(); render(); toast('تم الحفظ');
        });
        $('#gName', ov).focus();
      }
    });
  }

  /* ===================== الفواتير ===================== */
  function invoicesHTML() {
    return pageHead('الفواتير', db.invoices.length + ' فاتورة مسجلة.',
      '<button class="btn sm" type="button" data-go="pos">فاتورة جديدة</button>') +
      '<div class="card"><div class="searchrow"><input id="iq" type="search" placeholder="ابحث برقم الفاتورة أو اسم العميل…">' +
      '<select id="ifilter" style="max-width:190px"><option value="all">كل الفواتير</option><option value="today">النهاردة</option><option value="7">آخر 7 أيام</option><option value="30">آخر 30 يوم</option></select></div>' +
      '<div class="tw"><table><thead><tr><th>الفاتورة</th><th>التاريخ</th><th>العميل</th><th>الدفع</th><th class="num">الأصناف</th><th class="num">الإجمالي</th><th></th></tr></thead><tbody id="iBody"></tbody></table></div></div>';
  }
  function invoiceTable(list) {
    return '<div class="tw"><table><thead><tr><th>الفاتورة</th><th>التاريخ</th><th>العميل</th><th>الدفع</th><th class="num">الأصناف</th><th class="num">الإجمالي</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map(invRow).join('') : '<tr><td colspan="7"><div class="empty">مفيش فواتير</div></td></tr>') + '</tbody></table></div>';
  }
  function invRow(i) {
    var q = sum(i.items, function (x) { return x.qty; });
    return '<tr><td><b>' + esc(i.no) + '</b></td><td>' + fmtDate(i.at) + '<br><small style="color:var(--ink2)">' + fmtTime(i.at) + '</small></td>' +
      '<td>' + esc(i.cname) + '</td><td><span class="badge mute">' + PAY[i.pay] + '</span></td>' +
      '<td class="num">' + q + '</td><td class="num"><b>' + money(i.total) + '</b></td>' +
      '<td class="num"><button class="btn ghost sm" type="button" data-inv="' + i.id + '">عرض</button></td></tr>';
  }
  function drawInvoices() {
    var term = ($('#iq').value || '').trim().toLowerCase();
    var range = $('#ifilter').value;
    var list = rangeInvoices(range).filter(function (i) {
      return !term || i.no.toLowerCase().indexOf(term) >= 0 || i.cname.toLowerCase().indexOf(term) >= 0;
    });
    $('#iBody').innerHTML = list.length ? list.map(invRow).join('') : '<tr><td colspan="7"><div class="empty">مفيش فواتير في الفترة دي</div></td></tr>';
  }
  function wireInvoices() {
    drawInvoices();
    $('#iq').addEventListener('input', drawInvoices);
    $('#ifilter').addEventListener('change', drawInvoices);
    $('#view').addEventListener('click', function (e) {
      var b = e.target.closest('[data-inv]');
      if (b) { var inv = db.invoices.filter(function (x) { return x.id === b.dataset.inv; })[0]; if (inv) showInvoice(inv); }
      var g = e.target.closest('[data-go]');
      if (g) { view = g.dataset.go; render(); }
    });
  }

  function showInvoice(inv) {
    var rows = inv.items.map(function (it) {
      return '<tr><td>' + esc(it.name) + '</td><td class="num">' + money(it.price) + '</td><td class="num">' + it.qty + '</td><td class="num"><b>' + money(it.price * it.qty) + '</b></td></tr>';
    }).join('');
    modal({
      title: 'فاتورة ' + esc(inv.no),
      wide: true,
      body: '<div class="inv"><div class="inv-h"><div><div class="b1">سهلي ماركت</div><div style="font-size:12px;color:var(--ink2)">فرع المعمورة — الإسكندرية<br>0100 000 0000</div></div>' +
        '<div class="b2"><b style="color:var(--navy);font-size:14px">' + esc(inv.no) + '</b><br>' + fmtDate(inv.at) + ' — ' + fmtTime(inv.at) + '</div></div>' +
        '<div class="inv-meta"><div>العميل: <b>' + esc(inv.cname) + '</b></div><div>طريقة الدفع: <b>' + PAY[inv.pay] + '</b></div></div>' +
        '<div class="tw"><table><thead><tr><th>الصنف</th><th class="num">السعر</th><th class="num">الكمية</th><th class="num">الإجمالي</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="inv-tot"><div class="r"><span>الإجمالي قبل الخصم</span><b>' + money(inv.sub) + '</b></div>' +
        (inv.disc ? '<div class="r"><span>الخصم</span><b>− ' + money(inv.disc) + '</b></div>' : '') +
        '<div class="r big"><span>المدفوع</span><span>' + money(inv.total) + '</span></div></div>' +
        '<div class="inv-foot">شكرًا لتعاملكم مع سهلي ماركت — الفاتورة دي تجريبية من سيستم سهلي سيلز</div></div>',
      footer: '<button class="btn" type="button" id="invPrint">طباعة الفاتورة</button>' +
        '<button class="btn ghost" type="button" id="invDel">مسح الفاتورة</button>' +
        '<button class="btn ghost" type="button" data-close>إغلاق</button>',
      onOpen: function (ov) {
        $('#invPrint', ov).addEventListener('click', function () { printInvoice(inv); });
        $('#invDel', ov).addEventListener('click', function () {
          if (!confirm('تمسح الفاتورة ' + inv.no + '؟ المخزون هيرجع زي ما كان.')) return;
          inv.items.forEach(function (it) {
            var p = db.products.filter(function (x) { return x.id === it.pid; })[0];
            if (p) p.stock += it.qty;
          });
          db.invoices = db.invoices.filter(function (x) { return x.id !== inv.id; });
          save(); closeModal(); render(); toast('تم مسح الفاتورة ورجوع المخزون');
        });
      }
    });
  }

  /* ===================== التقارير ===================== */
  var repRange = '7';
  function reportsHTML() {
    return pageHead('التقارير', 'أرقام الفترة اللي تختارها، مبيعات وأرباح وأكثر الأصناف.',
      '<select id="repRange" style="max-width:200px"><option value="today">النهاردة</option><option value="7" selected>آخر 7 أيام</option><option value="30">آخر 30 يوم</option><option value="all">كل الفترة</option></select>') +
      '<div id="repBody"></div>';
  }
  function drawReports() {
    var list = rangeInvoices(repRange);
    var total = sum(list, function (i) { return i.total; });
    var profit = sum(list, function (i) {
      return sum(i.items, function (it) { return (it.price - (it.cost || 0)) * it.qty; }) - i.disc;
    });
    var avg = list.length ? total / list.length : 0;
    var byDay = {}, byProd = {}, byPay = { cash: 0, card: 0, wallet: 0 }, byCust = {};
    list.forEach(function (i) {
      byDay[dayKey(i.at)] = (byDay[dayKey(i.at)] || 0) + i.total;
      byPay[i.pay] = (byPay[i.pay] || 0) + i.total;
      byCust[i.cname] = (byCust[i.cname] || 0) + i.total;
      i.items.forEach(function (it) {
        if (!byProd[it.name]) byProd[it.name] = { q: 0, v: 0 };
        byProd[it.name].q += it.qty; byProd[it.name].v += it.price * it.qty;
      });
    });
    var dayKeys = Object.keys(byDay).sort();
    var maxDay = Math.max.apply(null, dayKeys.map(function (k) { return byDay[k]; }).concat([1]));
    var prods = Object.keys(byProd).map(function (n) { return { n: n, q: byProd[n].q, v: byProd[n].v }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 8);
    var maxV = prods.length ? prods[0].v : 1;
    var custs = Object.keys(byCust).map(function (n) { return { n: n, v: byCust[n] }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 5);

    $('#repBody').innerHTML =
      '<div class="kpis">' +
      kpi('إجمالي المبيعات', money(total), list.length + ' فاتورة', true) +
      kpi('عدد الفواتير', num(list.length), 'في الفترة') +
      kpi('متوسط الفاتورة', money(avg), 'لكل فاتورة') +
      kpi('الربح التقديري', money(profit), 'بعد خصم التكلفة') +
      '</div>' +
      '<div class="two"><div class="card"><h3>المبيعات يوم بيوم</h3>' +
      (dayKeys.length ? '<div class="bars">' + dayKeys.map(function (k) {
        var d = new Date(k + 'T12:00:00');
        return '<div class="bar"><span class="val">' + num(Math.round(byDay[k])) + '</span>' +
          '<div class="col" style="height:' + Math.max(3, Math.round(byDay[k] / maxDay * 118)) + 'px"></div>' +
          '<span class="lbl">' + d.getDate() + '/' + (d.getMonth() + 1) + '</span></div>';
      }).join('') + '</div>' : '<div class="empty">مفيش مبيعات في الفترة دي</div>') + '</div>' +
      '<div class="card"><h3>طرق الدفع</h3><div class="toplist">' +
      ['cash', 'card', 'wallet'].map(function (k) {
        var pct = total ? Math.round((byPay[k] || 0) / total * 100) : 0;
        return '<div class="toprow"><span>' + PAY[k] + '</span><b>' + money(byPay[k] || 0) + '</b>' +
          '<span class="track"><span class="fill" style="width:' + pct + '%"></span></span></div>';
      }).join('') + '</div><h3 style="margin-top:18px">أكبر العملاء</h3><div class="toplist">' +
      (custs.length ? custs.map(function (c) {
        return '<div class="toprow"><span>' + esc(c.n) + '</span><b>' + money(c.v) + '</b></div>';
      }).join('') : '<div class="empty">—</div>') + '</div></div></div>' +
      '<div class="card" style="margin-top:16px"><h3>أفضل الأصناف</h3><div class="tw"><table><thead><tr><th>الصنف</th><th class="num">الكمية</th><th class="num">قيمة البيع</th><th class="num">النسبة</th></tr></thead><tbody>' +
      (prods.length ? prods.map(function (p) {
        return '<tr><td>' + esc(p.n) + '</td><td class="num">' + p.q + '</td><td class="num"><b>' + money(p.v) + '</b></td>' +
          '<td class="num">' + Math.round(p.v / maxV * 100) + '%</td></tr>';
      }).join('') : '<tr><td colspan="4"><div class="empty">—</div></td></tr>') + '</tbody></table></div></div>';
  }
  function wireReports() {
    drawReports();
    $('#repRange').addEventListener('change', function (e) { repRange = e.target.value; drawReports(); });
  }

  /* ===================== المرتجعات ===================== */
  function returnedQty(invId, pid) {
    return sum(db.returns.filter(function (r) { return r.invId === invId; }), function (r) {
      return sum(r.items.filter(function (it) { return it.pid === pid; }), function (it) { return it.qty; });
    });
  }
  function returnsHTML() {
    return pageHead('المرتجعات', 'اختار الفاتورة الأصلية، حدد الكمية اللي رجعت، والبضاعة ترجع للمخزن والمبلغ يتحسب مرتجع.',
      '<button class="btn sm" type="button" data-go="pos">فاتورة جديدة</button>') +
      '<div class="two"><div class="card"><h3>فواتير تعمل عليها مرتجع</h3>' +
      '<div class="searchrow"><input id="retq" type="search" placeholder="رقم الفاتورة أو اسم العميل…" aria-label="بحث في الفواتير"></div>' +
      '<div class="tw"><table><thead><tr><th>الفاتورة</th><th>التاريخ</th><th>العميل</th><th class="num">الإجمالي</th><th></th></tr></thead><tbody id="retBody"></tbody></table></div></div>' +
      '<div class="card"><h3>المرتجعات المسجلة</h3><div class="tw"><table><thead><tr><th>المرتجع</th><th>الفاتورة</th><th>العميل</th><th class="num">المبلغ</th><th></th></tr></thead><tbody id="retList"></tbody></table></div></div></div>';
  }
  function drawReturns() {
    var term = (($('#retq') && $('#retq').value) || '').trim().toLowerCase();
    var list = db.invoices.filter(function (i) {
      if (!term) return true;
      return i.no.toLowerCase().indexOf(term) >= 0 || (i.cname || '').toLowerCase().indexOf(term) >= 0;
    }).slice(0, 40);
    $('#retBody').innerHTML = list.length ? list.map(function (i) {
      var full = sum(i.items, function (it) { return it.qty; }) <= returnedQty(i.id, null) ;
      var anyLeft = i.items.some(function (it) { return returnedQty(i.id, it.pid) < it.qty; });
      return '<tr><td><b>' + esc(i.no) + '</b></td><td>' + fmtDate(i.at) + '</td><td>' + esc(i.cname) + '</td>' +
        '<td class="num">' + money(i.total) + '</td><td class="num">' +
        (anyLeft ? '<button class="btn ghost sm" type="button" data-ret="' + i.id + '">مرتجع</button>' : '<span class="badge mute">مرتجع بالكامل</span>') +
        '</td></tr>';
    }).join('') : '<tr><td colspan="5"><div class="empty">مفيش فواتير بالبحث ده</div></td></tr>';
    var rl = db.returns.slice().sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
    $('#retList').innerHTML = rl.length ? rl.map(function (r) {
      return '<tr><td><b>' + esc(r.no) + '</b><br><small style="color:var(--ink2)">' + fmtTime(r.at) + '</small></td>' +
        '<td>' + esc(r.invNo) + '</td><td>' + esc(r.cname) + '</td><td class="num"><b>' + money(r.total) + '</b></td>' +
        '<td class="num"><button class="btn ghost sm" type="button" data-delret="' + r.id + '">مسح</button></td></tr>';
    }).join('') : '<tr><td colspan="5"><div class="empty">مفيش مرتجعات لسه</div></td></tr>';
  }
  function wireReturns() {
    drawReturns();
    $('#retq').addEventListener('input', drawReturns);
    $('#view').addEventListener('click', function (e) {
      var b = e.target.closest('[data-ret]');
      if (b) { var inv = db.invoices.filter(function (x) { return x.id === b.dataset.ret; })[0]; if (inv) openReturn(inv); }
      var d = e.target.closest('[data-delret]');
      if (d) {
        var r = db.returns.filter(function (x) { return x.id === d.dataset.delret; })[0];
        if (!r) return;
        if (!confirm('تمسح المرتجع ' + r.no + '؟ البضاعة هتتشال من المخزن تاني.')) return;
        var ok = r.items.every(function (it) {
          var p = db.products.filter(function (x) { return x.id === it.pid; })[0];
          return !p || p.stock >= it.qty;
        });
        if (!ok) { toast('مش قادر: البضاعة دي اتباعت تاني', 'err'); return; }
        r.items.forEach(function (it) {
          var p = db.products.filter(function (x) { return x.id === it.pid; })[0];
          if (p) p.stock -= it.qty;
        });
        db.returns = db.returns.filter(function (x) { return x.id !== r.id; });
        save(); drawReturns(); toast('تم مسح المرتجع');
      }
      var g = e.target.closest('[data-go]');
      if (g) { view = g.dataset.go; render(); }
    });
  }
  function openReturn(inv) {
    var ratio = inv.sub ? (inv.total / inv.sub) : 1;
    var rows = inv.items.map(function (it, ix) {
      var left = it.qty - returnedQty(inv.id, it.pid);
      return '<tr><td>' + esc(it.name) + '</td><td class="num">' + money(it.price) + '</td>' +
        '<td class="num">' + it.qty + '</td><td class="num">' + Math.max(left, 0) + '</td>' +
        '<td class="num" style="width:110px"><input type="number" min="0" max="' + Math.max(left, 0) + '" value="0" data-rq="' + it.pid + '" aria-label="كمية المرتجع" style="text-align:center"></td></tr>';
    }).join('');
    modal({
      title: 'مرتجع على فاتورة ' + esc(inv.no),
      wide: true,
      body: '<div class="inv-meta"><div>العميل: <b>' + esc(inv.cname) + '</b></div><div>التاريخ: <b>' + fmtDate(inv.at) + '</b></div>' +
        '<div>الإجمالي: <b>' + money(inv.total) + '</b></div></div>' +
        '<div class="tw"><table><thead><tr><th>الصنف</th><th class="num">السعر</th><th class="num">اتبيع</th><th class="num">متاح للمرتجع</th><th class="num">كمية المرتجع</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="hint" style="margin-top:10px">لو الفاتورة كان عليها خصم، المبلغ بيرجع بنفس نسبة الخصم.</div>' +
        '<div class="inv-tot"><div class="r big"><span>قيمة المرتجع</span><span id="retSum">' + money(0) + '</span></div></div>',
      footer: '<button class="btn" type="button" id="retSave">تأكيد المرتجع</button><button class="btn ghost" type="button" data-close>إلغاء</button>',
      onOpen: function (ov) {
        function calc() {
          var t = 0;
          $$('[data-rq]', ov).forEach(function (el) {
            var pid = el.dataset.rq;
            var line = inv.items.filter(function (x) { return x.pid === pid; })[0];
            var q = Math.min(Math.max(Number(el.value) || 0, 0), Math.max(line.qty - returnedQty(inv.id, pid), 0));
            t += line.price * q * ratio;
          });
          $('#retSum', ov).textContent = money(Math.round(t));
          return Math.round(t);
        }
        $$('[data-rq]', ov).forEach(function (el) { el.addEventListener('input', calc); });
        $('#retSave', ov).addEventListener('click', function () {
          var items = [], total = 0;
          $$('[data-rq]', ov).forEach(function (el) {
            var pid = el.dataset.rq;
            var line = inv.items.filter(function (x) { return x.pid === pid; })[0];
            var left = Math.max(line.qty - returnedQty(inv.id, pid), 0);
            var q = Math.min(Math.max(Number(el.value) || 0, 0), left);
            if (q > 0) {
              items.push({ pid: pid, name: line.name, price: line.price, qty: q });
              total += line.price * q * ratio;
            }
          });
          if (!items.length) { toast('حدد كمية واحدة على الأقل', 'err'); return; }
          items.forEach(function (it) {
            var p = db.products.filter(function (x) { return x.id === it.pid; })[0];
            if (p) p.stock += it.qty;
          });
          var rec = {
            id: uid('ret'), no: 'RET-' + (db.counters.ret = (db.counters.ret || 5001) + 1),
            at: new Date().toISOString(), invId: inv.id, invNo: inv.no, cname: inv.cname,
            items: items, total: Math.round(total), pay: inv.pay
          };
          db.returns.unshift(rec);
          save(); closeModal(); render();
          toast('تم المرتجع — ' + rec.no + ' بمبلغ ' + money(rec.total));
        });
      }
    });
  }

  /* ===================== الموردين والمشتريات ===================== */
  function supBalance(sid) {
    return sum(db.purchases.filter(function (p) { return p.sid === sid; }), function (p) { return p.total - (p.paid || 0); });
  }
  function supTotal(sid) {
    return sum(db.purchases.filter(function (p) { return p.sid === sid; }), function (p) { return p.total; });
  }
  function purchasesHTML() {
    var unpaid = sum(db.purchases, function (p) { return p.total - (p.paid || 0); });
    return pageHead('الموردين والمشتريات', 'كل فاتورة مشتريات بتزود المخزون وبتتسجل على المورد، والباقي عليه يبان في نفس الشاشة.',
      '<button class="btn sm" type="button" id="newPur">فاتورة مشتريات</button><button class="btn ghost sm" type="button" id="newSup">مورد جديد</button>') +
      '<div class="kpis">' +
      kpi('عدد الموردين', num(db.suppliers.length), 'مورد مسجل') +
      kpi('إجمالي المشتريات', money(sum(db.purchases, function (p) { return p.total; })), db.purchases.length + ' فاتورة') +
      kpi('مستحق للموردين', money(unpaid), 'لسه ما اتدفعش', true) +
      '</div>' +
      '<div class="two"><div class="card"><h3>الموردين</h3><div class="tw"><table><thead><tr><th>المورد</th><th>التليفون</th><th class="num">إجمالي المشتريات</th><th class="num">الباقي عليه</th><th></th></tr></thead><tbody id="supBody"></tbody></table></div></div>' +
      '<div class="card"><h3>فواتير المشتريات</h3><div class="tw"><table><thead><tr><th>الفاتورة</th><th>المورد</th><th>التاريخ</th><th class="num">الإجمالي</th><th class="num">المدفوع</th><th></th></tr></thead><tbody id="purBody"></tbody></table></div></div></div>';
  }
  function drawPurchases() {
    $('#supBody').innerHTML = db.suppliers.length ? db.suppliers.map(function (s) {
      return '<tr><td><b>' + esc(s.name) + '</b></td><td>' + esc(s.phone || '—') + '</td>' +
        '<td class="num">' + money(supTotal(s.id)) + '</td><td class="num"><b>' + money(supBalance(s.id)) + '</b></td>' +
        '<td class="num"><button class="btn ghost sm" type="button" data-sup="' + s.id + '">تعديل</button></td></tr>';
    }).join('') : '<tr><td colspan="5"><div class="empty">مفيش موردين</div></td></tr>';
    var pl = db.purchases.slice().sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
    $('#purBody').innerHTML = pl.length ? pl.map(function (p) {
      var rest = p.total - (p.paid || 0);
      return '<tr><td><b>' + esc(p.no) + '</b></td><td>' + esc(p.sname) + '</td><td>' + fmtDate(p.at) + '</td>' +
        '<td class="num">' + money(p.total) + '</td><td class="num">' + money(p.paid || 0) + '</td>' +
        '<td class="num">' + (rest > 0 ? '<button class="btn ghost sm" type="button" data-paypur="' + p.id + '">سداد ' + money(rest) + '</button>' : '<span class="badge mute">مسددة</span>') + '</td></tr>';
    }).join('') : '<tr><td colspan="6"><div class="empty">مفيش فواتير مشتريات</div></td></tr>';
  }
  function wirePurchases() {
    drawPurchases();
    $('#newSup').addEventListener('click', function () { supplierForm(null); });
    $('#newPur').addEventListener('click', function () { purchaseForm(); });
    $('#view').addEventListener('click', function (e) {
      var s = e.target.closest('[data-sup]');
      if (s) { supplierForm(db.suppliers.filter(function (x) { return x.id === s.dataset.sup; })[0]); }
      var p = e.target.closest('[data-paypur]');
      if (p) {
        var pur = db.purchases.filter(function (x) { return x.id === p.dataset.paypur; })[0];
        if (!pur) return;
        var rest = pur.total - (pur.paid || 0);
        var v = prompt('المبلغ اللي هيتدفع للمورد ' + pur.sname + ' (الباقي ' + num(rest) + ')', String(rest));
        if (v === null) return;
        var amt = Math.min(Math.max(Number(v) || 0, 0), rest);
        pur.paid = (pur.paid || 0) + amt;
        save(); drawPurchases(); toast('تم تسجيل دفعة ' + money(amt));
      }
    });
  }
  function supplierForm(sup) {
    var s = sup || { id: '', name: '', phone: '', note: '' };
    modal({
      title: sup ? 'تعديل مورد' : 'مورد جديد',
      body: '<div class="field"><label for="supName">اسم المورد</label><input id="supName" value="' + esc(s.name) + '" placeholder="مثال: شركة جهينة للتوزيع"></div>' +
        '<div class="field"><label for="supPhone">التليفون</label><input id="supPhone" value="' + esc(s.phone || '') + '" inputmode="tel" placeholder="01xxxxxxxxx"></div>' +
        '<div class="field"><label for="supNote">ملاحظات</label><input id="supNote" value="' + esc(s.note || '') + '" placeholder="ميعاد التوريد، شروط الدفع…"></div>',
      footer: '<button class="btn" type="button" id="supSave">حفظ</button><button class="btn ghost" type="button" data-close>إلغاء</button>',
      onOpen: function (ov) {
        $('#supSave', ov).addEventListener('click', function () {
          var name = $('#supName', ov).value.trim();
          if (!name) { toast('اكتب اسم المورد', 'err'); return; }
          if (sup) { sup.name = name; sup.phone = $('#supPhone', ov).value.trim(); sup.note = $('#supNote', ov).value.trim(); }
          else db.suppliers.push({ id: uid('sup'), name: name, phone: $('#supPhone', ov).value.trim(), note: $('#supNote', ov).value.trim() });
          save(); closeModal(); render(); toast('تم حفظ المورد');
        });
      }
    });
  }
  function purchaseForm() {
    if (!db.suppliers.length) { toast('اعمل مورد الأول', 'err'); return; }
    var rowHTML = function () {
      return '<div class="row" data-prow><select data-pp>' + db.products.map(function (p) {
        return '<option value="' + p.id + '">' + esc(p.name) + '</option>';
      }).join('') + '</select><input type="number" min="1" value="1" data-pq style="max-width:80px" aria-label="الكمية">' +
        '<input type="number" min="0" step="0.01" value="0" data-pc style="max-width:110px" aria-label="سعر الشراء"><button class="del" type="button" data-pdel>مسح</button></div>';
    };
    modal({
      title: 'فاتورة مشتريات جديدة',
      wide: true,
      body: '<div class="field"><label for="purSup">المورد</label><select id="purSup">' + db.suppliers.map(function (s) {
        return '<option value="' + s.id + '">' + esc(s.name) + '</option>';
      }).join('') + '</select></div>' +
        '<div class="field"><label>الأصناف</label><div id="purRows">' + rowHTML() + '</div>' +
        '<button class="btn ghost sm" type="button" id="purAdd" style="margin-top:8px">أضف صنف</button></div>' +
        '<div class="field"><label for="purPaid">المدفوع للمورد دلوقتي</label><input id="purPaid" type="number" min="0" step="0.01" value="0"></div>' +
        '<div class="inv-tot"><div class="r big"><span>إجمالي الفاتورة</span><span id="purTot">' + money(0) + '</span></div></div>',
      footer: '<button class="btn" type="button" id="purSave">حفظ الفاتورة</button><button class="btn ghost" type="button" data-close>إلغاء</button>',
      onOpen: function (ov) {
        function fillCost(sel) {
          var p = db.products.filter(function (x) { return x.id === sel.value; })[0];
          var row = sel.closest('[data-prow]');
          if (p && row) { $('[data-pc]', row).value = p.cost; }
        }
        function calc() {
          var t = 0;
          $$('[data-prow]', ov).forEach(function (r) {
            t += (Number($('[data-pq]', r).value) || 0) * (Number($('[data-pc]', r).value) || 0);
          });
          $('#purTot', ov).textContent = money(Math.round(t));
        }
        $$('[data-prow]', ov).forEach(function (r) {
          fillCost($('[data-pp]', r)); calc();
          $('[data-pp]', r).addEventListener('change', function () { fillCost(this); calc(); });
          $('[data-pq]', r).addEventListener('input', calc);
          $('[data-pc]', r).addEventListener('input', calc);
        });
        $('#purRows', ov).addEventListener('click', function (e) {
          var d = e.target.closest('[data-pdel]');
          if (!d) return;
          if ($$('[data-prow]', ov).length === 1) { toast('لازم صنف واحد على الأقل', 'err'); return; }
          d.closest('[data-prow]').remove(); calc();
        });
        $('#purAdd', ov).addEventListener('click', function () {
          var wrap = $('#purRows', ov);
          wrap.insertAdjacentHTML('beforeend', rowHTML());
          var r = wrap.lastElementChild;
          fillCost($('[data-pp]', r)); calc();
          $('[data-pp]', r).addEventListener('change', function () { fillCost(this); calc(); });
          $('[data-pq]', r).addEventListener('input', calc);
          $('[data-pc]', r).addEventListener('input', calc);
        });
        $('#purSave', ov).addEventListener('click', function () {
          var sid = $('#purSup', ov).value;
          var sup = db.suppliers.filter(function (x) { return x.id === sid; })[0];
          var items = [], total = 0;
          $$('[data-prow]', ov).forEach(function (r) {
            var pid = $('[data-pp]', r).value;
            var p = db.products.filter(function (x) { return x.id === pid; })[0];
            var q = Number($('[data-pq]', r).value) || 0;
            var c = Number($('[data-pc]', r).value) || 0;
            if (!p || q <= 0) return;
            items.push({ pid: pid, name: p.name, qty: q, cost: c });
            total += q * c;
          });
          if (!items.length) { toast('مفيش أصناف بكميات', 'err'); return; }
          items.forEach(function (it) {
            var p = db.products.filter(function (x) { return x.id === it.pid; })[0];
            if (p) { p.stock += it.qty; if (it.cost > 0) p.cost = it.cost; }
          });
          var paid = Math.min(Math.max(Number($('#purPaid', ov).value) || 0, 0), total);
          db.purchases.unshift({
            id: uid('pur'), no: 'PUR-' + (db.counters.pur = (db.counters.pur || 7001) + 1),
            at: new Date().toISOString(), sid: sid, sname: sup.name, items: items, total: total, paid: paid
          });
          save(); closeModal(); render();
          toast('تم حفظ فاتورة المشتريات — المخزون اتزود');
        });
      }
    });
  }

  /* ===================== الوردية وتقفيل الكاش ===================== */
  function curShift() {
    return db.shifts.filter(function (s) { return !s.closed; })[0] || null;
  }
  function shiftTotals(s) {
    var from = new Date(s.openAt);
    var invs = db.invoices.filter(function (i) { return new Date(i.at) >= from; });
    var rets = db.returns.filter(function (r) { return new Date(r.at) >= from; });
    var byPay = { cash: 0, card: 0, wallet: 0 };
    invs.forEach(function (i) { byPay[i.pay] = (byPay[i.pay] || 0) + i.total; });
    var refunds = sum(rets, function (r) { return r.total; });
    var refundCash = sum(rets.filter(function (r) { return r.pay === 'cash'; }), function (r) { return r.total; });
    var expected = (s.cashStart || 0) + (byPay.cash || 0) - refundCash;
    return { invs: invs, rets: rets, byPay: byPay, refunds: refunds, expected: expected };
  }
  function shiftHTML() {
    var s = curShift();
    var head = pageHead('الوردية وتقفيل الكاش', 'افتح وردية في أول اليوم، وفي الآخر اكتب الكاش اللي في الدرج وشوف الفرق.',
      s ? '<span class="badge mute">وردية مفتوحة من ' + fmtTime(s.openAt) + '</span>' : '<span class="badge mute">مفيش وردية مفتوحة</span>');
    var body;
    if (!s) {
      body = '<div class="card"><h3>افتح وردية</h3><p style="color:var(--ink2);margin:0 0 12px">اكتب الكاش اللي بدأت بيه في الدرج. السيستم هيتابع معاك المبيعات والمرتجعات لحد ما تقفل.</p>' +
        '<div class="row"><div class="field" style="flex:1;margin:0"><label for="cashStart">كاش بداية الوردية</label><input id="cashStart" type="number" min="0" step="0.01" value="0"></div>' +
        '<button class="btn" type="button" id="shiftOpen" style="align-self:flex-end">ابدأ الوردية</button></div></div>';
    } else {
      var t = shiftTotals(s);
      body = '<div class="kpis">' +
        kpi('كاش بداية الوردية', money(s.cashStart || 0), 'من الدرج') +
        kpi('مبيعات الوردية', money(sum(t.invs, function (i) { return i.total; })), t.invs.length + ' فاتورة', true) +
        kpi('مرتجعات الوردية', money(t.refunds), t.rets.length + ' مرتجع') +
        kpi('المتوقع في الدرج', money(t.expected), 'كاش + بداية − مرتجعات كاش') +
        '</div>' +
        '<div class="two"><div class="card"><h3>مبيعات الوردية حسب طريقة الدفع</h3><div class="toplist">' +
        ['cash', 'card', 'wallet'].map(function (k) {
          return '<div class="toprow"><span>' + PAY[k] + '</span><b>' + money(t.byPay[k] || 0) + '</b></div>';
        }).join('') + '</div></div>' +
        '<div class="card"><h3>تقفيل الوردية</h3>' +
        '<div class="field"><label for="cashCount">الكاش اللي عدته في الدرج</label><input id="cashCount" type="number" min="0" step="0.01" value="' + Math.round(t.expected) + '"></div>' +
        '<div class="hint">المتوقع ' + money(t.expected) + '. الفرق بينهم هو العجز أو الزيادة.</div>' +
        '<button class="btn" type="button" id="shiftClose" style="margin-top:12px">اقفل الوردية</button></div></div>';
    }
    var hist = db.shifts.filter(function (x) { return x.closed; }).sort(function (a, b) { return new Date(b.closeAt) - new Date(a.closeAt); });
    var histCard = '<div class="card" style="margin-top:16px"><h3>ورديات اتقفلت</h3><div class="tw"><table><thead><tr><th>الوردية</th><th>فتحت</th><th>قفلت</th><th class="num">مبيعات</th><th class="num">المتوقع</th><th class="num">المعدود</th><th class="num">الفرق</th></tr></thead><tbody>' +
      (hist.length ? hist.map(function (h) {
        var diff = (h.counted || 0) - (h.expected || 0);
        return '<tr><td><b>' + esc(h.no) + '</b></td><td>' + fmtDate(h.openAt) + ' ' + fmtTime(h.openAt) + '</td>' +
          '<td>' + fmtTime(h.closeAt) + '</td><td class="num">' + money(h.sales) + '</td>' +
          '<td class="num">' + money(h.expected) + '</td><td class="num">' + money(h.counted) + '</td>' +
          '<td class="num"><b style="color:' + (Math.abs(diff) < 0.5 ? 'var(--ink)' : (diff < 0 ? '#b3261e' : '#1b7f4b')) + '">' + (diff > 0 ? '+' : '') + money(diff) + '</b></td></tr>';
      }).join('') : '<tr><td colspan="7"><div class="empty">مفيش ورديات مقفولة لسه</div></td></tr>') + '</tbody></table></div></div>';
    return head + body + histCard;
  }
  function wireShift() {
    var s = curShift();
    if (!s) {
      $('#shiftOpen').addEventListener('click', function () {
        var v = Number($('#cashStart').value) || 0;
        db.shifts.push({
          id: uid('sh'), no: 'SH-' + (db.counters.sh = (db.counters.sh || 101) + 1),
          openAt: new Date().toISOString(), cashStart: v, closed: false
        });
        save(); render(); toast('الوردية اتفتحت');
      });
    } else {
      $('#shiftClose').addEventListener('click', function () {
        var t = shiftTotals(s);
        var counted = Number($('#cashCount').value) || 0;
        var diff = counted - t.expected;
        if (!confirm('تقفل الوردية؟\nالمتوقع في الدرج ' + num(Math.round(t.expected)) + ' والمعدود ' + num(counted) + '\nالفرق ' + num(Math.round(diff)))) return;
        s.closed = true;
        s.closeAt = new Date().toISOString();
        s.sales = sum(t.invs, function (i) { return i.total; });
        s.refunds = t.refunds;
        s.expected = t.expected;
        s.counted = counted;
        s.diff = diff;
        save(); render();
        modal({
          title: 'تقفيل وردية ' + esc(s.no),
          body: '<div class="inv-tot"><div class="r"><span>مبيعات الوردية</span><b>' + money(s.sales) + '</b></div>' +
            '<div class="r"><span>مرتجعات</span><b>' + money(s.refunds) + '</b></div>' +
            '<div class="r"><span>المتوقع في الدرج</span><b>' + money(s.expected) + '</b></div>' +
            '<div class="r"><span>المعدود</span><b>' + money(s.counted) + '</b></div>' +
            '<div class="r big"><span>الفرق</span><span>' + (diff > 0 ? '+' : '') + money(diff) + '</span></div></div>',
          footer: '<button class="btn ghost" type="button" data-close>تمام</button>'
        });
      });
    }
  }

  /* ===================== جرد المخزون ===================== */
  var countDraft = {};
  function stocktakeHTML() {
    var low = lowStock();
    return pageHead('جرد المخزون', 'اكتب الكمية اللي عددتها على الرف، والسيستم يقولك الفرق ويظبط المخزون بعد ما تعتمد الجرد.',
      '<button class="btn sm" type="button" id="stSave">اعتماد الجرد</button>') +
      '<div class="kpis">' +
      kpi('عدد الأصناف', num(db.products.length), 'في المخزن') +
      kpi('أصناف تحت الحد', num(low.length), 'محتاجة طلب', true) +
      kpi('قيمة المخزون بالتكلفة', money(stockValue()), 'بسعر الشراء') +
      '</div>' +
      '<div class="card"><div class="searchrow"><input id="stq" type="search" placeholder="ابحث باسم الصنف…" aria-label="بحث"></div>' +
      '<div class="tw"><table><thead><tr><th>الصنف</th><th>القسم</th><th class="num">في السيستم</th><th class="num">اللي عددته</th><th class="num">الفرق</th><th class="num">قيمة الفرق</th></tr></thead><tbody id="stBody"></tbody></table></div>' +
      '<div class="hint" style="margin-top:10px">سيب الخانة فاضية لو الصنف مش موجود في الرف اللي بتعده، والسيستم هيحسبه زي ما هو.</div></div>' +
      '<div class="card" style="margin-top:16px"><h3>جردات اتعملت</h3><div class="tw"><table><thead><tr><th>الجرد</th><th>التاريخ</th><th class="num">أصناف اتظبطت</th><th class="num">فرق القيمة</th></tr></thead><tbody id="stHist"></tbody></table></div></div>';
  }
  function drawStocktake() {
    var term = (($('#stq') && $('#stq').value) || '').trim().toLowerCase();
    var list = db.products.filter(function (p) {
      return !term || p.name.toLowerCase().indexOf(term) >= 0 || (p.cat || '').toLowerCase().indexOf(term) >= 0;
    });
    $('#stBody').innerHTML = list.length ? list.map(function (p) {
      var c = countDraft[p.id];
      var has = c !== undefined && c !== '';
      var diff = has ? (Number(c) - p.stock) : 0;
      return '<tr><td><b>' + esc(p.name) + '</b></td><td>' + esc(p.cat) + '</td>' +
        '<td class="num">' + p.stock + '</td>' +
        '<td class="num" style="width:120px"><input type="number" min="0" data-count="' + p.id + '" value="' + (has ? esc(c) : '') + '" style="text-align:center" aria-label="الكمية المعدودة"></td>' +
        '<td class="num"><b style="color:' + (diff === 0 ? 'var(--ink)' : (diff > 0 ? '#1b7f4b' : '#b3261e')) + '">' + (has ? (diff > 0 ? '+' : '') + diff : '—') + '</b></td>' +
        '<td class="num">' + (has && diff !== 0 ? money(Math.abs(diff) * (p.cost || 0)) : '—') + '</td></tr>';
    }).join('') : '<tr><td colspan="6"><div class="empty">مفيش أصناف بالبحث ده</div></td></tr>';
    var hist = (db.stocktakes || []).slice().sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
    $('#stHist').innerHTML = hist.length ? hist.map(function (h) {
      return '<tr><td><b>' + esc(h.no) + '</b></td><td>' + fmtDate(h.at) + ' ' + fmtTime(h.at) + '</td>' +
        '<td class="num">' + h.items.length + '</td><td class="num"><b>' + money(h.value) + '</b></td></tr>';
    }).join('') : '<tr><td colspan="4"><div class="empty">مفيش جردات لسه</div></td></tr>';
  }
  function wireStocktake() {
    drawStocktake();
    $('#stq').addEventListener('input', drawStocktake);
    $('#stBody').addEventListener('input', function (e) {
      var t = e.target.closest('[data-count]');
      if (!t) return;
      countDraft[t.dataset.count] = t.value;
      var p = db.products.filter(function (x) { return x.id === t.dataset.count; })[0];
      var tr = t.closest('tr');
      var has = t.value !== '';
      var diff = has ? (Number(t.value) - p.stock) : 0;
      tr.children[4].innerHTML = '<b style="color:' + (diff === 0 ? 'var(--ink)' : (diff > 0 ? '#1b7f4b' : '#b3261e')) + '">' + (has ? (diff > 0 ? '+' : '') + diff : '—') + '</b>';
      tr.children[5].textContent = (has && diff !== 0) ? money(Math.abs(diff) * (p.cost || 0)) : '—';
    });
    $('#stSave').addEventListener('click', function () {
      var items = [], value = 0;
      Object.keys(countDraft).forEach(function (pid) {
        var p = db.products.filter(function (x) { return x.id === pid; })[0];
        var raw = countDraft[pid];
        if (!p || raw === '' || raw === undefined) return;
        var after = Math.max(Number(raw) || 0, 0);
        if (after === p.stock) return;
        items.push({ pid: pid, name: p.name, before: p.stock, after: after, diff: after - p.stock });
        value += Math.abs(after - p.stock) * (p.cost || 0);
      });
      if (!items.length) { toast('مفيش فروق تتسجل — اكتب الكميات اللي عددتها', 'err'); return; }
      var msg = 'تعتمد الجرد؟\n' + items.length + ' صنف هيتظبط على الكمية اللي عددتها.';
      if (!confirm(msg)) return;
      items.forEach(function (it) {
        var p = db.products.filter(function (x) { return x.id === it.pid; })[0];
        if (p) p.stock = it.after;
      });
      db.stocktakes = db.stocktakes || [];
      db.stocktakes.unshift({
        id: uid('stk'), no: 'STK-' + (db.counters.stk = (db.counters.stk || 3001) + 1),
        at: new Date().toISOString(), items: items, value: Math.round(value)
      });
      countDraft = {};
      save(); render();
      toast('تم اعتماد الجرد — المخزون اتظبط');
    });
  }

  /* ---------- ترحيل بيانات قديمة ---------- */
  function ensure() {
    db.returns = db.returns || [];
    db.purchases = db.purchases || [];
    db.shifts = db.shifts || [];
    db.counters = db.counters || { ret: 5000, pur: 7000, sh: 100, stk: 3000 };
    db.stocktakes = db.stocktakes || [];
    ensureCodes();
    if (!db.suppliers || !db.suppliers.length) db.suppliers = [
      { id: 'sup1', name: 'شركة جهينة للتوزيع', phone: '01001234567', note: 'توريد كل يوم أحد' },
      { id: 'sup2', name: 'المراعي مصر', phone: '01112345678', note: '' },
      { id: 'sup3', name: 'يونيليفر مشرق', phone: '01223456789', note: 'دفع 30 يوم' },
      { id: 'sup4', name: 'شركة النور للبقالة الجافة', phone: '01534567890', note: '' }
    ];
  }


  /* ===================== أكواد المنتجات ===================== */
  function ensureCodes() {
    var used = {}, n = 100001;
    db.products.forEach(function (p) { if (p.code) used[String(p.code)] = 1; });
    db.products.forEach(function (p) {
      if (!p.code) { while (used[String(n)]) n++; p.code = String(n); used[String(n)] = 1; }
    });
  }
  function nextCode() {
    var used = {}, n = 100001;
    db.products.forEach(function (p) { if (p.code) used[String(p.code)] = 1; });
    while (used[String(n)]) n++;
    return String(n);
  }
  function prodById(id) { return db.products.filter(function (p) { return p.id === id; })[0]; }
  function prodByCode(v) {
    v = String(v == null ? '' : v).trim();
    if (!v) return null;
    var up = v.toUpperCase();
    var hit = db.products.filter(function (p) { return String(p.code || '').toUpperCase() === up; });
    if (hit.length) return hit[0];
    var bare = up.replace(/^0+/, '');
    hit = db.products.filter(function (p) { return String(p.code || '').toUpperCase().replace(/^0+/, '') === bare; });
    return hit.length ? hit[0] : null;
  }
  function codeTaken(code, exceptId) {
    var up = String(code || '').toUpperCase();
    return db.products.some(function (p) { return p.id !== exceptId && String(p.code || '').toUpperCase() === up; });
  }

  /* ===================== طباعة الفاتورة — كل المقاسات ===================== */
  function invoiceDoc(inv) {
    var rows = inv.items.map(function (it) {
      var p = prodById(it.pid);
      return [
        [esc(it.name) + (p && p.code ? '<br><small class="cd">' + esc(p.code) + '</small>' : ''), 'k-nm'],
        [money(it.price), 'k-price num'],
        [it.qty, 'k-qty num'],
        [money(it.price * it.qty), 'k-line num']
      ];
    });
    var totals = [['الإجمالي قبل الخصم', money(inv.sub)]];
    if (inv.disc) totals.push(['الخصم', '− ' + money(inv.disc)]);
    totals.push(['المدفوع', money(inv.total), true]);
    return pfDoc({
      brand: 'سهلي ماركت',
      sub: 'فرع المعمورة — الإسكندرية<br>0100 000 0000',
      no: inv.no,
      date: fmtDate(inv.at) + ' — ' + fmtTime(inv.at),
      meta: [
        ['العميل', inv.cname],
        ['طريقة الدفع', PAY[inv.pay] || '—'],
        ['عدد القطع', String(sum(inv.items, function (x) { return x.qty; }))]
      ],
      cols: [['الصنف'], ['السعر', 'num'], ['الكمية', 'num'], ['الإجمالي', 'num']],
      rows: rows,
      totals: totals,
      barcode: bcBlock(inv.no, 12),
      foot: 'شكرًا لتعاملكم مع سهلي ماركت — فاتورة تجريبية من سيستم سهلي سيلز'
    });
  }
  function printInvoice(inv) {
    pfOpen('فاتورة ' + inv.no, invoiceDoc(inv));
  }

  /* ===================== باركود المنتج ===================== */
  function barcodeModal(p) {
    modal({
      title: 'باركود ' + p.name,
      body: '<div style="text-align:center">' +
        '<div class="cd" style="font-size:15px;font-weight:800">' + esc(p.code) + '</div>' +
        '<div style="max-width:360px;margin:14px auto">' + bcSVG(p.code, 20) + '</div>' +
        '<div style="font-size:13px;color:var(--ink2)">Code 128 — ' + esc(p.name) + '</div></div>',
      footer: '<button class="btn" type="button" id="bcPrint">طباعة ملصق 50×30</button>' +
        '<button class="btn ghost" type="button" data-close>إغلاق</button>',
      onOpen: function (ov) {
        $('#bcPrint', ov).addEventListener('click', function () {
          pfOpen('ملصق', '<div class="rollpage">' + labelBox(p, { w: 50, h: 30 }) + '</div>',
            [{ k: 'roll', label: 'ملصق 50×30 مم', w: 50, h: 30, m: 0, t: 'label' }]);
        });
      }
    });
  }

  /* ===================== صفحة الملصقات ===================== */
  var lblSel = {}, lblCopies = {}, lblSize = '50x30';

  function labelsHTML() {
    var sizes = [['50x30', '50 × 30 مم'], ['40x25', '40 × 25 مم'], ['38x25', '38 × 25 مم'], ['60x40', '60 × 40 مم'], ['100x50', '100 × 50 مم']];
    return pageHead('الباركود والملصقات', 'كل منتج باركود Code 128 متولّد من الكود بتاعه. اختار المنتجات وعدد النسخ واطبع ملصقات بمقاسها الحقيقي.',
      '<button class="btn sm" type="button" id="lblPrint">معاينة وطباعة الملصقات</button>') +
      '<div class="card"><div class="lblcfg">' +
      '<div class="field"><label for="lblSize">مقاس الملصق</label><select id="lblSize">' +
      sizes.map(function (s) { return '<option value="' + s[0] + '"' + (s[0] === lblSize ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="field"><label for="lblMode">الورق</label><select id="lblMode"><option value="sheet">شيت A4 — ملصقات متعددة في الصفحة</option><option value="roll">رول ملصقات حرارية — ملصق في صفحة</option></select></div>' +
      '<div class="field"><label>تحديد سريع</label><button class="btn ghost sm" type="button" id="lblAll">تحديد كل المنتجات</button> <button class="btn ghost sm" type="button" id="lblNone">مسح التحديد</button></div>' +
      '</div>' +
      '<div class="tw"><table><thead><tr><th>#</th><th>المنتج</th><th>الكود</th><th>الباركود</th><th class="num">نسخ</th></tr></thead><tbody id="lblBody"></tbody></table></div></div>';
  }
  function drawLabels() {
    $('#lblBody').innerHTML = db.products.map(function (p) {
      return '<tr><td><input type="checkbox" data-lp="' + p.id + '"' + (lblSel[p.id] ? ' checked' : '') + ' aria-label="اختار ' + esc(p.name) + '"></td>' +
        '<td><b>' + esc(p.name) + '</b></td><td><span class="cd">' + esc(p.code || '—') + '</span></td>' +
        '<td style="max-width:200px">' + bcSVG(p.code, 9) + '</td>' +
        '<td class="num"><input type="number" min="0" max="200" value="' + (lblCopies[p.id] || 1) + '" data-lc="' + p.id + '" style="max-width:78px;text-align:center" aria-label="عدد النسخ"></td></tr>';
    }).join('');
  }
  function wireLabels() {
    drawLabels();
    $('#lblBody').addEventListener('change', function (e) {
      var c = e.target.closest('[data-lp]'), n = e.target.closest('[data-lc]');
      if (c) lblSel[c.dataset.lp] = c.checked;
      if (n) lblCopies[n.dataset.lc] = Math.max(0, Math.min(200, parseInt(n.value, 10) || 0));
    });
    $('#lblSize').addEventListener('change', function (e) { lblSize = e.target.value; });
    $('#lblAll').addEventListener('click', function () { db.products.forEach(function (p) { lblSel[p.id] = true; }); drawLabels(); });
    $('#lblNone').addEventListener('click', function () { lblSel = {}; drawLabels(); });
    $('#lblPrint').addEventListener('click', buildLabels);
  }
  function lblDim() {
    var m = lblSize.split('x');
    return { w: Number(m[0]), h: Number(m[1]) };
  }
  function labelBox(p, dim) {
    var bcH = Math.max(6, Math.min(13, Math.round(dim.h * 0.42)));
    return '<div class="lbl" style="width:' + dim.w + 'mm;height:' + dim.h + 'mm">' +
      '<div class="ln">' + esc(p.name) + '</div>' +
      bcSVG(p.code, bcH) +
      '<div class="lc">' + esc(p.code) + '</div>' +
      '<div class="lp">' + money(p.price) + '</div></div>';
  }
  function buildLabels() {
    var dim = lblDim(), items = [];
    db.products.forEach(function (p) {
      if (!lblSel[p.id]) return;
      if (lblCopies[p.id] === undefined) lblCopies[p.id] = 1;
      var n = Math.max(0, Math.min(200, Number(lblCopies[p.id]) || 0));
      for (var i = 0; i < n; i++) items.push(p);
    });
    if (!items.length) { toast('اختار منتج واحد على الأقل وحدد عدد النسخ', 'err'); return; }
    if (items.length > 600) { toast('عدد الملصقات كبير — قلل عدد النسخ', 'err'); return; }
    if ($('#lblMode').value === 'roll') {
      pfOpen('ملصقات', items.map(function (p) { return '<div class="rollpage">' + labelBox(p, dim) + '</div>'; }).join(''),
        [{ k: 'roll', label: 'رول ' + dim.w + '×' + dim.h + ' مم', w: dim.w, h: dim.h, m: 0, t: 'label' }]);
      return;
    }
    var perRow = Math.floor(190 / (dim.w + 2)) || 1;
    var perCol = Math.floor(287 / (dim.h + 2)) || 1;
    var perPage = perRow * perCol;
    var pages = [];
    for (var i = 0; i < items.length; i += perPage) pages.push(items.slice(i, i + perPage));
    pfOpen('ملصقات', pages.map(function (pg) {
      return '<div class="lsheet">' + pg.map(function (p) { return labelBox(p, dim); }).join('') + '</div>';
    }).join(''), [{ k: 'sheet', label: 'شيت A4', w: 210, h: 297, m: 0, t: 'label' }]);
  }

  /* قارئ الباركود: أي كتابة على الشاشة وهي مش في خانة تروح لخانة المسح */
  document.addEventListener('keydown', function (e) {
    if (view !== 'pos' || $('#printRoot')) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    var t = e.target;
    if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
    if (e.key && e.key.length === 1) { var s = $('#posScan'); if (s) s.focus(); }
  });

  /* ---------- تشغيل ---------- */
  db = load() || seed();
  ensure();
  save();

  document.addEventListener('click', function (e) {
    var n = e.target.closest('.navitem');
    if (n && n.dataset.view) { view = n.dataset.view; render(); window.scrollTo(0, 0); }
  });
  $('#btnReset').addEventListener('click', function () {
    if (!confirm('هترجع كل البيانات التجريبية الأصلية وتمسح أي تعديل عملته. تمام؟')) return;
    db = seed(); save(); cart = []; render(); toast('رجعت البيانات التجريبية');
  });
  render();

  /* ==========================================================
     وحدة الباركود (Code 128) + الطباعة على كل مقاسات الورق
     A4 / A5 / حراري 80mm / حراري 58mm — بدون أي مكتبة خارجية
     ========================================================== */
  var BCTAB = [
    '11011001100',
    '11001101100',
    '11001100110',
    '10010011000',
    '10010001100',
    '10001001100',
    '10011001000',
    '10011000100',
    '10001100100',
    '11001001000',
    '11001000100',
    '11000100100',
    '10110011100',
    '10011011100',
    '10011001110',
    '10111001100',
    '10011101100',
    '10011100110',
    '11001110010',
    '11001011100',
    '11001001110',
    '11011100100',
    '11001110100',
    '11101101110',
    '11101001100',
    '11100101100',
    '11100100110',
    '11101100100',
    '11100110100',
    '11100110010',
    '11011011000',
    '11011000110',
    '11000110110',
    '10100011000',
    '10001011000',
    '10001000110',
    '10110001000',
    '10001101000',
    '10001100010',
    '11010001000',
    '11000101000',
    '11000100010',
    '10110111000',
    '10110001110',
    '10001101110',
    '10111011000',
    '10111000110',
    '10001110110',
    '11101110110',
    '11010001110',
    '11000101110',
    '11011101000',
    '11011100010',
    '11011101110',
    '11101011000',
    '11101000110',
    '11100010110',
    '11101101000',
    '11101100010',
    '11100011010',
    '11101111010',
    '11001000010',
    '11110001010',
    '10100110000',
    '10100001100',
    '10010110000',
    '10010000110',
    '10000101100',
    '10000100110',
    '10110010000',
    '10110000100',
    '10011010000',
    '10011000010',
    '10000110100',
    '10000110010',
    '11000010010',
    '11001010000',
    '11110111010',
    '11000010100',
    '10001111010',
    '10100111100',
    '10010111100',
    '10010011110',
    '10111100100',
    '10011110100',
    '10011110010',
    '11110100100',
    '11110010100',
    '11110010010',
    '11011011110',
    '11011110110',
    '11110110110',
    '10101111000',
    '10100011110',
    '10001011110',
    '10111101000',
    '10111100010',
    '11110101000',
    '11110100010',
    '10111011110',
    '10111101110',
    '11101011110',
    '11110101110',
    '11010000100',
    '11010010000',
    '11010011100',
    '1100011101011'
  ];

  function bcBits(v) {
    v = String(v == null ? '' : v).replace(/[^\x20-\x7E]/g, '');
    if (!v) return '';
    var codes = [104], i, chk;
    for (i = 0; i < v.length; i++) codes.push(v.charCodeAt(i) - 32);
    chk = codes[0];
    for (i = 1; i < codes.length; i++) chk += codes[i] * i;
    codes.push(chk % 103);
    codes.push(106);
    var bits = '0000000000';
    for (i = 0; i < codes.length; i++) bits += BCTAB[codes[i]];
    return bits + '0000000000';
  }

  function bcSVG(v, hMm, cls) {
    var bits = bcBits(v);
    if (!bits) return '';
    var n = bits.length, out = [], i, j;
    for (i = 0; i < n; i++) {
      if (bits.charAt(i) === '1') {
        j = i;
        while (j < n && bits.charAt(j) === '1') j++;
        out.push('<rect x="' + i + '" y="0" width="' + (j - i) + '" height="100"/>');
        i = j - 1;
      }
    }
    return '<svg class="bcsvg ' + (cls || '') + '" viewBox="0 0 ' + n + ' 100" preserveAspectRatio="none" role="img" ' +
      'aria-label="باركود ' + esc(v) + '" shape-rendering="crispEdges" style="height:' + (hMm || 12) + 'mm">' + out.join('') + '</svg>';
  }

  function bcBlock(v, hMm) {
    if (!v) return '';
    return '<div class="dbc">' + bcSVG(v, hMm || 12) + '<div class="cd">' + esc(v) + '</div></div>';
  }

  /* ---------- مستند طباعة عام ---------- */
  function pfDoc(o) {
    var head = '<div class="dhead"><div class="biz"><div class="nm">' + esc(o.brand) + '</div>' +
      (o.sub ? '<div class="sm">' + o.sub + '</div>' : '') + '</div>' +
      '<div class="dno"><b>' + esc(o.no) + '</b><div class="sm">' + esc(o.date) + '</div></div></div>';
    var meta = (o.meta && o.meta.length) ? '<div class="dmeta">' + o.meta.map(function (m) {
      return '<div><span>' + esc(m[0]) + ':</span> <b>' + esc(m[1]) + '</b></div>';
    }).join('') + '</div>' : '';
    var table = '<table class="dt"><thead><tr>' + o.cols.map(function (c) {
      return '<th class="' + (c[1] || '') + '">' + esc(c[0]) + '</th>';
    }).join('') + '</tr></thead><tbody>' + o.rows.map(function (r) {
      return '<tr>' + r.map(function (c) { return '<td class="' + (c[1] || '') + '">' + c[0] + '</td>'; }).join('') + '</tr>';
    }).join('') + '</tbody></table>';
    var tot = '<div class="dtot">' + o.totals.map(function (t) {
      return '<div class="r' + (t[2] ? ' big' : '') + '"><span>' + esc(t[0]) + '</span><b>' + esc(t[1]) + '</b></div>';
    }).join('') + '</div>';
    return head + meta + table + tot + (o.barcode || '') + (o.foot ? '<div class="dfoot">' + o.foot + '</div>' : '');
  }

  /* ---------- معاينة الطباعة ---------- */
  var PF_FMTS = [], PF_FMT = '', PF_TITLE = '';

  function pfStd() {
    return [
      { k: 'a4', label: 'A4 — فاتورة كاملة', w: 210, h: 297, m: 12, t: 'wide' },
      { k: 'a5', label: 'A5 — صغيرة', w: 148, h: 210, m: 8, t: 'wide' },
      { k: 't80', label: 'حراري 80mm', w: 80, h: 0, m: 3, t: 'thermal' },
      { k: 't58', label: 'حراري 58mm', w: 58, h: 0, m: 2, t: 'thermal' }
    ];
  }

  function pfKeys(e) {
    if (e.key === 'Escape') pfClose();
  }

  function pfOpen(title, docHTML, formats) {
    pfClose();
    PF_FMTS = formats || pfStd();
    PF_TITLE = title || 'طباعة';
    var root = document.createElement('div');
    root.id = 'printRoot';
    root.className = 'on';
    root.innerHTML = '<div id="printBar"><b>معاينة الطباعة</b>' +
      PF_FMTS.map(function (f) {
        return '<button type="button" class="fbtn" data-pf="' + f.k + '">' + esc(f.label) + '</button>';
      }).join('') +
      '<span class="sp"></span>' +
      '<button type="button" class="fbtn go" id="pfGo">طباعة</button>' +
      '<button type="button" class="x" id="pfX" aria-label="إغلاق">✕</button></div>' +
      '<div class="paper"><div class="doc">' + docHTML + '</div></div>';
    document.body.appendChild(root);
    root.addEventListener('click', function (e) {
      var f = e.target.closest('[data-pf]');
      if (f) { pfSet(f.dataset.pf); return; }
      if (e.target.closest('#pfGo')) { pfPrint(); return; }
      if (e.target.closest('#pfX')) { pfClose(); }
    });
    document.addEventListener('keydown', pfKeys);
    pfSet(PF_FMTS[0].k);
    return root;
  }

  function pfSet(k) {
    var f = null, i;
    for (i = 0; i < PF_FMTS.length; i++) { if (PF_FMTS[i].k === k) f = PF_FMTS[i]; }
    if (!f) f = PF_FMTS[0];
    PF_FMT = f.k;
    var root = $('#printRoot');
    if (!root) return;
    var paper = $('.paper', root);
    root.setAttribute('data-t', f.t || 'wide');
    $$('#printBar .fbtn[data-pf]').forEach(function (b) { b.classList.toggle('on', b.dataset.pf === f.k); });
    paper.style.width = f.w + 'mm';
    paper.style.padding = f.m + 'mm';
    paper.style.minHeight = f.h ? f.h + 'mm' : '0';
    var h = f.h;
    if (!h) {
      var padPx = f.m * 2 * 96 / 25.4;
      var inner = paper.scrollHeight - padPx;
      h = Math.max(40, Math.ceil(inner * 25.4 / 96) + f.m * 2 + 3);
      paper.style.minHeight = h + 'mm';
    }
    var st = $('#pfPage');
    if (!st) { st = document.createElement('style'); st.id = 'pfPage'; document.head.appendChild(st); }
    st.textContent = '@page{size:' + f.w + 'mm ' + h + 'mm;margin:' + f.m + 'mm}';
    return { w: f.w, h: h, m: f.m };
  }

  function pfPrint() {
    if (!PF_FMT) pfSet(PF_FMTS[0].k);
    var old = document.title;
    document.title = PF_TITLE;
    document.body.classList.add('pf-on');
    var back = function () {
      document.body.classList.remove('pf-on');
      document.title = old;
      window.removeEventListener('afterprint', back);
    };
    window.addEventListener('afterprint', back);
    window.print();
    setTimeout(back, 1200);
  }

  function pfClose() {
    var r = $('#printRoot');
    if (r && r.parentNode) r.parentNode.removeChild(r);
    var st = $('#pfPage');
    if (st && st.parentNode) st.parentNode.removeChild(st);
    document.body.classList.remove('pf-on');
    document.removeEventListener('keydown', pfKeys);
    document.documentElement.removeAttribute('data-pf');
    PF_FMT = '';
  }

})();
