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
        return { id: 'p' + (i + 1), name: p[0], cat: p[1], price: p[2], cost: p[3], stock: p[4], min: p[5] };
      }),
      customers: C.map(function (c, i) { return { id: 'c' + (i + 1), name: c[0], phone: c[1], addr: c[2] }; }),
      invoices: [],
      counter: 1001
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
    else if (view === 'reports') v.innerHTML = reportsHTML(), wireReports();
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
      '<div class="searchrow"><input id="posq" type="search" placeholder="ابحث باسم المنتج…" aria-label="بحث في المنتجات">' +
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
        return (!term || p.name.toLowerCase().indexOf(term) >= 0) && (!c || p.cat === c);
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
      '<div class="tw"><table><thead><tr><th>المنتج</th><th>التصنيف</th><th class="num">سعر البيع</th><th class="num">التكلفة</th><th class="num">المخزون</th><th class="num">قيمة المخزون</th><th></th></tr></thead>' +
      '<tbody id="pBody"></tbody></table></div></div>';
  }
  function drawProducts(term) {
    term = (term || '').toLowerCase();
    var list = db.products.filter(function (p) { return !term || p.name.toLowerCase().indexOf(term) >= 0 || p.cat.toLowerCase().indexOf(term) >= 0; });
    $('#pBody').innerHTML = list.length ? list.map(function (p) {
      var badge = p.stock <= 0 ? '<span class="badge danger">خلص</span>' : (p.stock <= p.min ? '<span class="badge warn">' + p.stock + ' — قارب</span>' : '<span class="badge mute">' + p.stock + '</span>');
      return '<tr><td><b>' + esc(p.name) + '</b></td><td>' + esc(p.cat) + '</td>' +
        '<td class="num">' + money(p.price) + '</td><td class="num">' + money(p.cost) + '</td>' +
        '<td class="num">' + badge + '</td><td class="num">' + money(p.cost * p.stock) + '</td>' +
        '<td class="num" style="white-space:nowrap"><button class="btn ghost sm" type="button" data-edit="' + p.id + '">تعديل</button> ' +
        '<button class="btn ghost sm" type="button" data-del="' + p.id + '">مسح</button></td></tr>';
    }).join('') : '<tr><td colspan="7"><div class="empty">مفيش نتايج</div></td></tr>';
  }
  function wireProducts() {
    drawProducts('');
    $('#pq').addEventListener('input', function (e) { drawProducts(e.target.value); });
    $('#pAdd').addEventListener('click', function () { productForm(null); });
    $('#pBody').addEventListener('click', function (e) {
      var ed = e.target.closest('[data-edit]'), dl = e.target.closest('[data-del]');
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
    p = p || { name: '', cat: '', price: '', cost: '', stock: 0, min: 5 };
    modal({
      title: isNew ? 'منتج جديد' : 'تعديل منتج',
      body: '<div class="field"><label for="fName">اسم المنتج</label><input id="fName" value="' + esc(p.name) + '" placeholder="مثال: لبن جهينة 1 لتر"></div>' +
        '<div class="f2"><div class="field"><label for="fCat">التصنيف</label><input id="fCat" value="' + esc(p.cat) + '" placeholder="ألبان"></div>' +
        '<div class="field"><label for="fStock">المخزون</label><input id="fStock" type="number" min="0" value="' + p.stock + '"></div></div>' +
        '<div class="f2"><div class="field"><label for="fPrice">سعر البيع (' + CUR + ')</label><input id="fPrice" type="number" min="0" step="0.5" value="' + p.price + '"></div>' +
        '<div class="field"><label for="fCost">التكلفة (' + CUR + ')</label><input id="fCost" type="number" min="0" step="0.5" value="' + p.cost + '"></div></div>' +
        '<div class="field"><label for="fMin">حد التنبيه (أقل كام يظهر تحذير)</label><input id="fMin" type="number" min="0" value="' + p.min + '"></div>',
      footer: '<button class="btn" type="button" id="fSave">حفظ</button><button class="btn ghost" type="button" data-close>إلغاء</button>',
      onOpen: function (ov) {
        $('#fSave', ov).addEventListener('click', function () {
          var name = $('#fName', ov).value.trim();
          var price = Number($('#fPrice', ov).value), cost = Number($('#fCost', ov).value);
          if (!name) { toast('اكتب اسم المنتج', 'err'); return; }
          if (!(price > 0)) { toast('سعر البيع لازم يكون أكبر من صفر', 'err'); return; }
          var data = {
            name: name, cat: $('#fCat', ov).value.trim() || 'عام', price: price,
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
      footer: '<button class="btn" type="button" id="invPrint">طباعة</button>' +
        '<button class="btn ghost" type="button" id="invDel">مسح الفاتورة</button>' +
        '<button class="btn ghost" type="button" data-close>إغلاق</button>',
      onOpen: function (ov) {
        $('#invPrint', ov).addEventListener('click', function () { window.print(); });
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

  /* ---------- تشغيل ---------- */
  db = load() || seed();
  if (!load()) save();

  document.addEventListener('click', function (e) {
    var n = e.target.closest('.navitem');
    if (n && n.dataset.view) { view = n.dataset.view; render(); window.scrollTo(0, 0); }
  });
  $('#btnReset').addEventListener('click', function () {
    if (!confirm('هترجع كل البيانات التجريبية الأصلية وتمسح أي تعديل عملته. تمام؟')) return;
    db = seed(); save(); cart = []; render(); toast('رجعت البيانات التجريبية');
  });
  render();
})();
