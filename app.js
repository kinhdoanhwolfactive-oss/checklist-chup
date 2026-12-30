{
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const SITE = 'https://wolfactive.vn', DATA_DAY = '30/12/2026';
  const LABEL = { done: 'Đã chụp', redo: 'Chụp lại', skip: 'Bỏ qua' };
  const VIEWS = ['ma', 'sp', 'mau', 'quy-uoc'];
  const SEX = ['Nam', 'Nữ', 'Phụ kiện'];
  // dlg: hộp thoại đang mở {kind: 'sp' | 'goc' | 'loai', ...}; vw: đang xem từng tấm
  const S = { view: 'ma', cur: null, color: null, tmpl: 'l2u', mode: 'wait', items: new Map(), cat: [], me: '', ro: false, urls: {}, up: 0, flt: 'all', sex: '', type: '', more: 24, dlg: null, vw: null, busy: false, homeY: 0 };
  let db = null, assets = null, user = null, sample = null, canSearch = false, sigNow = '', ver = 0;

  // ---------- lưu dữ liệu ----------
  const queue = {};
  const failed = new Map(); // thay đổi vừa lưu hỏng, để bấm Thử lại
  // Mỗi tài liệu ghi lần lượt; mạng chập chờn thì thử lại một lần, vẫn hỏng thì đưa màn hình về đúng dữ liệu trên máy chủ
  // bản trên máy chủ của mục đang ghi (bỏ dấu tick), để Thử lại không đè lên người khác
  const srv = code => { const [c, id] = code[1] === ':' ? [code[0] === 'a' ? 'angles' : 'types', code.slice(2)] : ['products', code], x = (SNAP[c].find(e => e[0] === id) || [])[1]; return x ? JSON.stringify({ ...x, shots: 0 }) : ''; };
  // Thay đổi đang chờ lưu: luôn phủ lên bản của máy chủ, để dấu tick không nhấp nháy khi mạng chậm hoặc khi người khác vừa lưu
  const pend = new Map();
  const hold = (code, d) => { const l = pend.get(code) || []; l.push(d); pend.set(code, l); return () => { l.splice(l.indexOf(d), 1); if (!l.length && pend.get(code) === l) pend.delete(code); }; };
  const write = (code, fn, fail, again, data) => { let base = srv(code); const off = data ? hold(code, data) : () => { };
    queue[code] = (queue[code] || Promise.resolve()).then(() => { base = srv(code); return fn(); }).catch(async e => { if (e && e.code !== 'unavailable') throw e; await new Promise(r => setTimeout(r, 700 + Math.random() * 600)); return fn(); }).then(() => { off(); if (again) failed.delete(code); }, e => {
      off(); if (fail) fail(); resync(); const full = e && e.code === 'quota_exceeded', now = Date.now();
      if (again && !S.ro && !full) failed.set(code, [now, () => base && srv(code) !== base || !base && code[1] === ':' && srv(code) ? toast('Người khác vừa sửa mục này nên không lưu lại đè lên. Mở lại để xem bản mới.') : again()]); for (const [k, [t]] of failed) if (now - t > 12000) failed.delete(k);
      toast(S.ro ? 'Không lưu được: tài khoản này chỉ có quyền xem.' : full ? 'Không lưu được: bộ nhớ của trang đã đầy.' : `Chưa lưu được thay đổi vừa rồi. Kiểm tra mạng rồi ${failed.size ? 'thử lại' : 'bấm lại'}.`, failed.size ? 'Thử lại' : '', () => { const l = [...failed.values()]; failed.clear(); l.forEach(([, f]) => f()); refreshAll(); });
    });
  };
  const TDOC = new Map(); // tài liệu loại đồ
  const local = {
    read(k) { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } },
    save() { try { for (const [k, m] of [['wa-shots', S.items], ['wa-angles', ANGLES], ['wa-types', TDOC]]) localStorage.setItem(k, JSON.stringify(Object.fromEntries(m))); } catch { } },
  };
  const fresh = new Set(); // mã vừa tạo, chưa chắc máy chủ đã giữ đủ
  const ownPart = p => ({ n: p.n, t: p.t, k: p.k, f: p.f || [], img: p.img || '' });
  // Lần lưu đầu của một mã. ch: phần người dùng vừa đổi, để vẫn ghi được khi người khác đã tạo mã này trước
  const saveItem = (p, ch = {}) => {
    S.items.set(p.c, p); if (!db) return local.save(); fresh.add(p.c); const ref = db.doc('products/' + p.c);
    write(p.c, async () => {
      if ((await ref.get()).exists) { await ref.update({ shots: p.shots || {}, ...(p.mau ? { mau: p.mau } : {}), ...ch }); done(p.c); return; }
      await ref.set(S.items.get(p.c) || p); for (const [t, last] of [[900, 0], [4000, 1]]) setTimeout(() => write(p.c, () => settle(p.c, ref, last), () => fresh.delete(p.c)), t);
    }, () => { fresh.delete(p.c); }, () => saveItem(p, ch));
  };
  // Hết thời gian chờ thì dựng lại đúng theo máy chủ
  const done = code => { fresh.delete(code); LOAD.products(); refresh(); };
  // Kho không có ghi gộp khi tạo mới: hai người cùng tick lần đầu thì bản sau đè bản trước, nên đọc lại và ghi bù tick bị mất
  async function settle(code, ref, last) {
    if (!fresh.has(code)) return; const x = await ref.get(), here = S.items.get(code), srv = x.exists ? x.data() : null, up = {};
    if (srv && here) { const have = srv.shots || {}, lost = Object.entries(here.shots || {}).filter(([k, v]) => v && have[k] === undefined); if (lost.length) up.shots = Object.fromEntries(lost); for (const k of ['mau', 'main']) if (here[k] && !srv[k]) up[k] = here[k]; if (Object.keys(up).length) await ref.update(up); }
    if (last || !srv) done(code);
  }
  const patchItem = (code, data, again) => { if (!db) return local.save(); write(code, () => db.doc('products/' + code).update(data).catch(e => { if (!(data.shots && fresh.has(code) && e && e.code === 'invalid_argument')) throw e; /* mã đang chờ tạo lại, lần tạo đó ghi luôn tick này */ }), () => { // tick hỏng của mã vừa tạo: bỏ khỏi màn hình để bấm lại là ghi lại
    const q = fresh.has(code) && S.items.get(code); if (q && q.shots) for (const k in data.shots || {}) if (q.shots[k] === data.shots[k]) delete q.shots[k];
  }, again, data); };
  const dropItem = code => { S.items.delete(code); fresh.delete(code); if (db) write(code, () => db.doc('products/' + code).delete(), null, () => dropItem(code), { gone: 1 }); else local.save(); };
  const setAngle = (key, doc) => { if (doc) ANGLES.set(key, doc); else ANGLES.delete(key); ver++; if (db) write('a:' + key, () => doc ? db.doc('angles/' + key).set(doc) : db.doc('angles/' + key).delete(), null, () => setAngle(key, doc), { doc }); else local.save(); };
  const setType = (id, doc) => { if (doc) TDOC.set(id, doc); else TDOC.delete(id); registerTypes([...TDOC.values()]); ver++; if (db) write('t:' + id, () => doc ? db.doc('types/' + id).set(doc) : db.doc('types/' + id).delete(), null, () => { setType(id, doc); if (S.at === 'mau-' + id) S.tmpl = id; }, { doc }); else local.save(); };
  const waiting = () => { if (S.mode !== 'wait') return false; toast('Đang kết nối dữ liệu, chờ một chút rồi bấm lại.'); return true; };

  // ---------- tiện ích ----------
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const norm = raw => { const s = raw.trim().toUpperCase().replace(/\s+/g, ''), m = s.match(/^W?0*(\d{1,4})[A-Z]?$/); return m ? 'W' + m[1].padStart(2, '0') : /^V\d$/.test(s) ? s : null; };
  const codeOf = raw => norm(raw) || slug(raw).slice(0, 14);
  const colorsOf = p => { const seen = new Set(); return p.k.map(k => { const b = slug(k.n) || 'MAU'; let s = b; for (let i = 2; seen.has(s); i++) s = b + i; seen.add(s); return { ...k, slug: s }; }); };
  const mainOf = (p, cs) => (cs.find(c => c.slug === p.main) || cs[0]).slug;
  const val = (p, c, s) => { const v = (p.shots || {})[c.slug + '_' + s.id]; return typeof v === 'string' && Object.hasOwn(LABEL, v) ? v : ''; };
  const stat = (p, c, main) => { const l = shotsFor(p, c.n, c.slug === main); return { ok: l.filter(s => /done|skip/.test(val(p, c, s))).length, all: l.length }; };
  const total = p => { const cs = colorsOf(p), m = mainOf(p, cs); return cs.reduce((a, c) => { const s = stat(p, c, m); return { ok: a.ok + s.ok, all: a.all + s.all }; }, { ok: 0, all: 0 }); };
  const tipFor = n => /neon|cam|đỏ|hồng/i.test(n) ? 'Màu gắt dễ cháy: giảm sáng khoảng 1/3 khẩu và kiểm tra kênh màu đỏ, xanh trên máy.' : /trắng|be\b|pastel/i.test(n) ? 'Đồ sáng dễ chìm vào nền trắng: đặt hai tấm đen sát hai bên khung để có viền, giảm đèn nền một khẩu.' : /đen|navy|navi|than|đậm/i.test(n) ? 'Đồ tối dễ mất chi tiết: tăng sáng khoảng 2/3 khẩu, thêm một đèn viền phía sau.' : '';
  let tt; function toast(msg, act, fn) { const t = $('#toast'), host = $('#dlg').open ? $('#dlg') : $('#vw').open ? $('#vw') : document.body; if (t.parentNode !== host) host.append(t); t.textContent = msg; if (act) { const b = document.createElement('button'); b.textContent = act; b.onclick = () => { t.hidden = true; fn(); }; t.append(b); } t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, act ? 9000 : 4200); }
  async function copy(text, msg) { try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast('Trình duyệt không cho sao chép. Hãy bôi đen để chép.'); } }
  const keepFocus = fn => {
    const el = document.activeElement, k = el && (el.id ? '#' + el.id : el.dataset && el.dataset.k ? `[data-k="${el.dataset.k}"]` : ''), txt = el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && /^(text|textarea)$/.test(el.type) ? [el.value, el.selectionStart, el.selectionEnd] : null;
    fn(); const e = k && $(k); if (!e) return;
    if (e !== document.activeElement) e.focus({ preventScroll: true });
    if (txt && e.tagName === el.tagName) { if (e.value !== txt[0]) e.value = txt[0]; try { e.setSelectionRange(txt[1], txt[2]); } catch { } }
  };
  let mauT = 0; const saveMau = (code, v) => { clearTimeout(mauT); const p = product(code); if (!p) return; v = v.trim().slice(0, 120); if ((p.mau || '') === v) return; const it = S.items.get(code); if (it) { it.mau = v; sigNow = sig(); patchItem(code, { mau: v }); } else saveItem(solid({ ...p, mau: v })); };
  const typeOk = t => t && !t.off;
  const featName = id => (Object.values(FEATS).flat().find(f => f[0] === id) || [])[1] || '';
  const allFeats = t => t.p === 1 ? FEATS[1].map(f => f[0]) : t.p === 2 ? [] : ['phanQuang', ...(/^(jacket|polo)$/.test(t.kind) ? ['khoa'] : [])];
  const demoOf = tid => ({ t: tid, f: allFeats(TYPE[tid]) });
  const allName = tid => ['mọi loại áo', 'mọi loại quần, váy', 'mọi loại phụ kiện'][TYPE[tid].p];
  const day = ms => { const d = new Date(ms); return `${d.getDate()}/${d.getMonth() + 1}`; };

  // ---------- ảnh ----------
  // Mã ảnh "s:tên" là ảnh mẫu có sẵn trong thư mục s/, còn lại là ảnh team tải lên
  // Ảnh có sẵn nằm trong tấm ghép: pic trả "s:tên" hoặc "p:tên", img() cắt đúng ô bằng background-position
  const CELL = {}; for (const k in ATLAS) ATLAS[k].names.forEach((n, i) => { const g = ATLAS[k].n, j = i % (g * g); CELL[k + ':' + n] = { f: `a/${k}${Math.floor(i / (g * g))}.webp`, g, x: j % g, y: Math.floor(j / g) }; });
  const src = id => id.startsWith('s:') ? id : S.urls[id] || (window.claude && claude.photo ? claude.photo(id) : '/_blob/' + id);
  const okImg = x => typeof x === 'string' && /^(s:)?[\w.-]+$/.test(x);
  const imgsOf = s => (Array.isArray(s.imgs) ? s.imgs : []).filter(okImg);
  const nearOnly = s => { const l = imgsOf(s); return !l.length ? 2 : s.near && l.every(x => x.startsWith('s:')) ? 1 : 0; }; // 2: chưa có ảnh, 1: ảnh có sẵn chỉ gần đúng góc
  const catOf = code => S.cat.find(x => x.c === code);
  const colorPic = (p, k) => { if (okImg(k.i)) return src(k.i); const x = catOf(p.c), i = x ? x.k.findIndex(a => a[0] === k.s && k.s) : -1; return i >= 0 && x.k[i][2] ? `p:${x.k[i][2]}` : ''; };
  const coverPic = p => okImg(p.img) ? src(p.img) : (catOf(p.c) || {}).i ? `p:${catOf(p.c).i}` : (p.k.map(k => colorPic(p, k)).find(Boolean) || typePic(p.t));
  const typePic = tid => { const t = TYPE[tid]; if (!t) return ''; if (okImg(t.img)) return src(t.img); const s = (typeof SAMPLES === 'object' && SAMPLES[t.from || t.id]) || {}; if (s.cover) return src(s.cover); const f = t.custom ? shotsFor(demoOf(tid), '', true).find(x => imgsOf(x).length) : 0; return f ? src(imgsOf(f)[0]) : ''; };
  const img = (u, alt = '', lazy = 1) => CELL[u] ? (c => `<span class="spr"${alt ? ` role="img" aria-label="${esc(alt)}"` : ''} style="background-image:url(${c.f});background-size:${c.g * 100}%;background-position:${100 * c.x / (c.g - 1)}% ${100 * c.y / (c.g - 1)}%"></span>`)(CELL[u]) : u && !/^[sp]:/.test(u) ? `<img src="${esc(u)}" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ''}>` : '';
  async function upload(files, max) {
    const ids = []; let err = '';
    for (const f of files) {
      if (ids.length >= max) { err = 'Đã đủ số ảnh tối đa, các ảnh còn lại không được thêm.'; break; }
      let bm; try { bm = await createImageBitmap(f); } catch { err = `Không đọc được ${f.name || 'ảnh vừa dán'}. Dùng ảnh JPG, PNG hoặc WebP.`; continue; }
      try {
        const k = Math.min(1, 1500 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height);
        const r = await assets.upload(await new Promise(ok => c.toBlob(ok, 'image/jpeg', .86))); S.urls[r.id] = r.url; ids.push(r.id);
      } catch (e) { err = e && e.code === 'unsupported_type' && e.message ? e.message : `Chưa tải được ${f.name || 'ảnh'} lên. Thử lại, hoặc kiểm tra quyền sửa của tài khoản này.`; }
    }
    return { ids, err };
  }
  const FILE = 'type="file" accept="image/jpeg,image/png,image/webp"';
  const noUp = () => { toast('Chỉ tải ảnh được trên trang đã đăng nhập và có quyền sửa.'); };

  // ---------- sản phẩm ----------
  const known = p => TYPE[p.t] ? p : { ...p, t: 'tn' }; // loại đồ chưa tải xong hoặc đã mất
  const list = () => [...S.items.values()].map(known).sort((a, b) => (b.at || 0) - (a.at || 0));
  const fromCat = x => ({ c: x.c, n: x.n, t: x.t, k: x.k.map(([s, n]) => ({ s, n })), f: [...x.f], u: x.u, main: '', mau: '', shots: {}, ghost: 1, guess: x.g || 0 });
  const product = code => { const p = S.items.get(code); if (p) return known(p); const x = catOf(code); return x ? fromCat(x) : null; };
  const solid = ({ ghost, guess, ...p }) => ({ ...p, at: p.at || Date.now() });
  const pdCard = (p, o = {}) => { const t = o.run ? total(p) : null, on = S.items.has(p.c); return `<button class="pd" data-go="sp-${esc(p.c)}" data-k="pd-${esc(p.c)}"><span class="im" style="display:block">${img(coverPic(p), '')}${on && !o.run ? '<span class="tag">Đang chụp</span>' : ''}</span><span><b>${esc(p.c)}</b><span class="nm">${esc(p.n)}</span><small>${t ? `${t.ok} trên ${t.all} tấm` : `${p.k.length} màu`}</small>${t ? `<span class="pg"><i style="width:${100 * t.ok / Math.max(1, t.all)}%"></i></span>` : ''}</span></button>`; };
  function shopList() {
    const own = list().filter(p => !catOf(p.c)), all = [...own, ...S.cat.map(x => product(x.c))];
    return all.filter(p => (S.sex === '' || String(TYPE[p.t].w || 0) === S.sex) && (!S.type || p.t === S.type));
  }
  function renderMa() {
    if (S.type && !typeOk(TYPE[S.type])) S.type = ''; if (S.sex === '2' && !TYPES.some(t => t.w === 2 && typeOk(t))) S.sex = '';
    const run = list(), l = shopList(), types = TYPES.filter(t => typeOk(t) && (S.sex === '' || String(t.w || 0) === S.sex));
    $('#v-ma').innerHTML = `${run.length ? `<div class="sec"><div class="hd"><h2>Đang chụp</h2></div><div class="run">${run.map(p => pdCard(p, { run: 1 })).join('')}</div></div>` : ''}
      <div class="hd"><div><h2>Chọn sản phẩm để chụp</h2><p>${S.cat.length} mã đang bán trên wolfactive.vn, cập nhật ngày ${DATA_DAY}</p></div>
        <div class="row"><div class="row" role="group" aria-label="Lọc">${[['', 'Tất cả'], ['0', 'Nam'], ['1', 'Nữ'], ...(TYPES.some(t => t.w === 2 && typeOk(t)) ? [['2', 'Phụ kiện']] : [])].map(([v, n]) => `<button class="pill" data-a="sex" data-v="${v}" data-k="sex-${v}" aria-pressed="${S.sex === v}">${n}</button>`).join('')}</div>
        <select id="ftype" aria-label="Loại sản phẩm" style="width:auto;min-height:44px;border-radius:30px"><option value="">Mọi loại</option>${types.map(t => `<option value="${esc(t.id)}" ${t.id === S.type ? 'selected' : ''}>${esc(t.n)}</option>`).join('')}</select></div></div>
      <div class="shop">${S.ro ? '' : `<button class="pd new" data-a="newsp" data-k="newsp"><span class="im"><span class="plus" aria-hidden="true">+</span></span><b>Thêm sản phẩm</b><span class="nm">Mã mới chưa có trên web</span></button>`}${l.slice(0, S.more).map(p => pdCard(p)).join('')}</div>
      ${l.length > S.more ? `<p style="text-align:center;margin-top:38px"><button data-a="more" data-k="more">Xem thêm ${l.length - S.more} sản phẩm</button></p>` : ''}`;
  }

  // ---------- trang một mã ----------
  const CK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const HINT = { A: 'Nền trắng, không lấy mặt, giữ giống nhau giữa các mã', CT: 'Chừa trống một góc để chèn chữ', V: 'Nền trắng, được lấy mặt', O: 'Chỉ chụp ở màu chính' };
  const imBox = s => { const im = imgsOf(s); return im.length ? img(src(im[0]), 'Ảnh mẫu: ' + s.n) : '<span>Chưa có ảnh mẫu</span>'; };
  function shotTile(p, s, c, web) {
    const v = val(p, c, s);
    return `<article class="shot" data-id="${esc(s.id)}" data-s="${v}"><button class="im" data-a="view" data-id="${esc(s.id)}" data-k="vw-${esc(s.id)}" aria-label="Xem cách chụp ${esc(s.n)}">${imBox(s)}</button>
      <span class="lb" ${/redo|skip/.test(v) ? '' : 'hidden'}></span>${S.ro ? '' : `<button class="ck" data-a="tick" data-id="${esc(s.id)}" data-to="done" data-k="ck-${esc(s.id)}" aria-pressed="${v === 'done'}" aria-label="Đã chụp ${esc(s.n)}">${CK}</button>`}
      <h4>${esc(s.n)}</h4><p class="m">${esc(s.id)}${web ? `, ảnh ${web} trên web` : ''}</p></article>`;
  }
  const ctx = () => { const p = product(S.cur); if (!p) return null; const cs = colorsOf(p), main = mainOf(p, cs); if (!cs.some(c => c.slug === S.color)) S.color = main; const c = cs.find(x => x.slug === S.color), isMain = c.slug === main; return { p, cs, main, c, isMain, shots: shotsFor(p, c.n, isMain) }; };
  function renderSp() {
    const x = ctx(), el = $('#v-sp'); if (!x) { el.innerHTML = S.cat.length ? `<h2>Không có mã ${esc(S.cur || '')}</h2><p class="tip" style="margin:8px 0 20px">Mã này chưa có trong dữ liệu ngày ${DATA_DAY}.</p><div class="row">${S.ro ? '' : `<button class="pri" data-a="newsp" data-c="${esc(S.cur || '')}">Thêm ${esc(S.cur || 'sản phẩm')}</button>`}<button ${S.ro ? 'class="pri"' : ''} data-go="ma">Về danh sách</button></div>` : ''; sigNow = ''; return; }
    const { p, cs, main, c, isMain, shots } = x, web = webOrder(p, shots, isMain), pic = colorPic(p, c) || (isMain ? coverPic(p) : '') || coverPic(p);
    const files = [...cs].sort((a, b) => (b.slug === main) - (a.slug === main)).flatMap(k => { const m = k.slug === main, sh = shotsFor(p, k.n, m); return webOrder(p, sh, m).map(id => fileName(p.c, k.slug, id)); });
    const mc = cs.find(k => k.slug === main), over = webOrder(p, shotsFor(p, mc.n, true), true).length - WEB_MAX;
    el.innerHTML = `<div class="pdp"><aside class="side"><div class="big">${img(pic, p.n + ' màu ' + c.n, 0)}</div>
      <div class="ttl"><span class="code${p.c.length > 6 ? ' lg' : ''}">${esc(p.c)}</span><h2>${esc(p.n)}</h2><p class="st1">${esc(TYPE[p.t].n)}</p></div>
      <div><div class="sw" role="group" aria-label="Màu">${cs.map(k => { const u = colorPic(p, k), t = stat(p, k, main); return `<button data-a="color" data-c="${k.slug}" data-k="col-${k.slug}" class="${t.all && t.ok === t.all ? 'ok' : ''}" aria-pressed="${k.slug === c.slug}" title="${esc(k.n)}" aria-label="Màu ${esc(k.n)}">${u ? img(u) : `<span class="hx" style="background:${hexOf(k.n)}"></span>`}</button>`; }).join('')}</div>
      <p><b style="font-weight:600">${esc(c.n)}</b>${isMain ? ', màu chính' : ''}${isMain || S.ro ? '' : ` <button class="lk" style="min-height:32px" data-a="main" data-k="main">Đặt làm màu chính</button>`}</p>
      <span class="pg"><i id="bar"></i></span><p class="st1" id="sum"></p>
      <button class="pri" data-a="start" data-k="start" id="go"></button>
      <div class="row">${S.ro ? '' : '<button class="lk" data-a="editsp" data-k="editsp">Sửa sản phẩm</button>'}<button class="lk" data-a="totype" data-k="totype">Sửa góc chụp</button>${p.u && /^\/[\w\-/]*$/.test(p.u) ? `<a class="lk" href="${SITE}${esc(p.u)}" target="_blank" rel="noopener">Xem trên web</a>` : ''}${S.ro ? '' : '<button class="lk" data-a="del" data-k="del" hidden>Xoá</button>'}</div>
      ${tipFor(c.n) ? `<p class="tip" style="margin-top:14px;font-size:15px">${esc(tipFor(c.n))}</p>` : ''}
      <label class="f" style="margin-top:18px">Người mẫu<input id="mau" data-c="${esc(p.c)}" type="text" ${S.ro ? 'readonly' : ''} value="${esc(p.mau || '')}" placeholder="1m65, 52 kg, size M"></label></div></aside>
      <div><div class="stick"><b id="cnt"></b><div class="row" role="group" aria-label="Lọc tấm">${[['all', 'Tất cả'], ['todo', 'Còn thiếu'], ['redo', 'Chụp lại']].map(([k, n]) => `<button class="pill" data-a="flt" data-f="${k}" data-n="${n}" data-k="flt-${k}"></button>`).join('')}</div></div>
      ${Object.entries(GRPS).map(([g, n]) => { const l = shots.filter(s => s.grp === g); return l.length ? `<section class="g"><div class="hd"><div><h3>${n}</h3><p>${HINT[g]}</p></div></div><div class="shots">${l.map(s => shotTile(p, s, c, web.indexOf(s.id) + 1)).join('')}</div></section>` : ''; }).join('')}
      ${shots.length ? '' : `<p class="nil">Loại đồ này chưa có góc chụp nào.</p>`}<p class="nil" id="nil" hidden></p>
      <details><summary>Tên file đưa lên web, ${files.length} ảnh theo thứ tự</summary>${over > 0 ? `<p class="note">Màu chính đang có ${WEB_MAX + over} ảnh lên web, nhiều hơn mức ${WEB_MAX}. Bỏ chọn bớt ở mục Góc chụp.</p>` : ''}<ol class="files" style="margin-top:10px">${files.map((f, i) => `<li><b>${i + 1}</b><code>${esc(f)}</code></li>`).join('')}</ol><button data-a="copyall" data-k="copyall">Chép cả danh sách</button></details></div></div>`;
    el.dataset.files = files.join('\n'); sigNow = sig(); paint();
  }
  const sig = () => JSON.stringify([ver, S.ro, S.cur, S.color, S.cat.length, { ...product(S.cur), shots: 0, at: 0 }]);
  const shown = v => S.flt === 'all' || (S.flt === 'redo' ? v === 'redo' : v !== 'done' && v !== 'skip');
  function paint() {
    const x = ctx(); if (!x || !$('#cnt')) return; const { p, cs, main, c, shots } = x, vs = shots.map(s => val(p, c, s)), left = vs.filter(v => v !== 'done' && v !== 'skip').length, redo = vs.filter(v => v === 'redo').length, all = vs.length, t = total(p);
    for (const a of $$('#v-sp .shot')) { const s = shots.find(k => k.id === a.dataset.id); if (!s) continue; const v = val(p, c, s); a.dataset.s = v; a.hidden = !shown(v); const l = a.querySelector('.lb'); l.hidden = !/redo|skip/.test(v); l.className = 'lb ' + v; l.textContent = LABEL[v] || ''; const b = a.querySelector('.ck'); if (b) b.setAttribute('aria-pressed', v === 'done'); }
    for (const g of $$('#v-sp .g')) g.hidden = !g.querySelector('.shot:not([hidden])');
    for (const b of $$('#v-sp [data-a=flt]')) { b.textContent = `${b.dataset.n} ${{ all, todo: left, redo }[b.dataset.f]}`; b.setAttribute('aria-pressed', b.dataset.f === S.flt); }
    for (const b of $$('.sw button')) { const k = cs.find(q => q.slug === b.dataset.c); if (k) { const q = stat(p, k, main); b.classList.toggle('ok', q.all > 0 && q.ok === q.all); } }
    $('#cnt').textContent = `${c.n}: ${all - left} trên ${all} tấm`; $('#bar').style.width = 100 * t.ok / Math.max(1, t.all) + '%'; $('#sum').textContent = `Cả ${cs.length} màu: xong ${t.ok} trên ${t.all} tấm`;
    $('#go').textContent = !left ? 'Xem lại các tấm' : left === all ? 'Bắt đầu chụp' : `Chụp tiếp ${left} tấm`; $('#go').hidden = !all; const dl = $('#v-sp [data-k=del]'); if (dl) dl.hidden = !S.items.has(p.c);
    const e = $('#nil'); e.hidden = !all || vs.some(shown); e.textContent = S.flt === 'redo' ? 'Không có tấm nào cần chụp lại.' : 'Màu này đã chụp đủ.';
  }
  function setShot(p0, key, v) {
    const p = S.items.get(p0.c);
    if (p) { (p.shots ||= {})[key] = v; patchItem(p.c, { shots: { [key]: v } }); } else { const g = product(p0.c); if (!g) return toast('Sản phẩm này vừa bị người khác xoá.'); const q = solid(g); q.shots = { [key]: v }; saveItem(q); sigNow = sig(); }
    paint(); if (S.vw) renderVw();
  }

  // ---------- xem và chụp từng tấm ----------
  function renderVw() {
    const x = ctx(), w = S.vw; if (!w) return; if (!x) { $('#vw').close(); return toast('Người khác vừa xoá sản phẩm này.'); } const { p, c, shots } = x; let i = shots.findIndex(s => s.id === w.id); if (i < 0) { if (!shots.length) return $('#vw').close(); i = 0; w.id = shots[0].id; }
    const s = shots[i], v = val(p, c, s), im = imgsOf(s), k = Math.min(w.pic || 0, Math.max(0, im.length - 1)), file = fileName(p.c, c.slug, s.id), row = (a, b) => b ? `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>` : '', top = w.last === s.id && $('.v .body') ? $('.v .body').scrollTop : 0; w.last = s.id;
    keepFocus(() => { $('#vwc').innerHTML = `<div class="v"><div class="pic"><button class="x" data-a="vclose" data-k="vclose">Đóng</button>${im.length ? img(src(im[k]), 'Ảnh mẫu: ' + s.n, 0) : '<p class="tip">Góc này chưa có ảnh mẫu, làm theo hướng dẫn</p>'}${nearOnly(s) === 1 ? '<span class="nr">Ảnh chỉ gần đúng góc. Làm theo hướng dẫn.</span>' : ''}${im.length > 1 ? `<div class="th">${im.map((u, j) => `<button data-a="vpic" data-i="${j}" data-k="vpic-${j}" aria-pressed="${j === k}" aria-label="Ảnh mẫu ${j + 1}">${img(src(u))}</button>`).join('')}</div>` : ''}</div>
      <div class="info"><div class="body"><div class="cnt"><span>${esc(p.c)} ${esc(c.n)}, tấm ${i + 1} trên ${shots.length}</span><span class="nv"><button data-a="vgo" data-d="-1" data-k="vprev" aria-label="Tấm trước" ${i ? '' : 'disabled'}>←</button><button data-a="vgo" data-d="1" data-k="vnext" aria-label="Tấm sau" ${i < shots.length - 1 ? '' : 'disabled'}>→</button></span></div>
        <h2>${esc(s.n)}</h2>${s.see ? `<p class="must"><span>Phải thấy</span>${esc(s.see)}</p>` : ''}<dl>${row('Khung cắt', s.khung)}${row('Góc máy', s.may)}${row('Dáng mẫu', s.dang)}${row('Chữ chèn lên ảnh', s.chu)}${row('Thông số máy', s.so || SET[s.set])}<div><dt>Tên file</dt><dd><code>${esc(file)}</code> <button class="lk" style="margin-inline-start:10px" data-a="copy" data-t="${esc(file)}" data-k="vcopy">Chép</button></dd></div></dl></div>
        ${S.ro ? '' : `<div class="do">${[['done', 'd', v === 'done' ? 'Đã chụp' : 'Chụp xong'], ['redo', 'r', 'Chụp lại'], ['skip', 's', 'Bỏ qua']].map(([to, cl, n]) => `<button class="${cl}" data-a="tick" data-id="${esc(s.id)}" data-to="${to}" data-k="v-${to}" aria-pressed="${v === to}">${n}</button>`).join('')}</div>`}</div></div>`; });
    $('.v .body').scrollTop = top; const n = shots[i + 1] && imgsOf(shots[i + 1])[0]; if (n) new Image().src = CELL[n] ? CELL[n].f : src(n);
  }
  const openVw = id => { S.vw = { id, pic: 0 }; if (!$('#vw').open) $('#vw').showModal(); renderVw(); };
  const vgo = d => { const x = ctx(); if (!x || !S.vw) return; const i = x.shots.findIndex(s => s.id === S.vw.id) + d; if (x.shots[i]) { S.vw = { id: x.shots[i].id, pic: 0 }; renderVw(); } };

  // ---------- góc chụp: nơi team thêm loại đồ, góc và ảnh ----------
  function renderMau() {
    if (!typeOk(TYPE[S.tmpl])) S.tmpl = 'l2u';
    const t = TYPE[S.tmpl], s = shotsFor(demoOf(t.id), '', true, true), on = s.filter(x => !x.off), need = on.filter(nearOnly).length, off = s.filter(x => x.off), sl = $('.types') ? $('.types').scrollLeft : -1;
    const tile = x => { const d = ANGLES.get(angleKey(t.id, x.id)) || ANGLES.get(angleKey(wideOf(t.id), x.id)), n = imgsOf(x).length;
      return `<article class="shot${x.off ? ' hid' : ''}" data-drop="${esc(x.id)}"><button class="im" data-a="editshot" data-id="${esc(x.id)}" data-k="es-${esc(x.id)}" aria-label="Sửa góc ${esc(x.n)}">${imBox(x)}</button>${S.ro || x.off || !assets ? '' : `<label class="addp" title="Thêm ảnh mẫu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l2-2.5h6L17 7h3v12H4zM12 10v6M9 13h6" stroke-linejoin="round" stroke-linecap="round"/></svg><input aria-label="Thêm ảnh mẫu cho ${esc(x.n)}" ${FILE} multiple data-addp="${esc(x.id)}"></label>`}
        <h4>${esc(x.n)}</h4><p class="m">${esc(x.id)}${n > 1 ? `, ${n} ảnh` : ''}${x.need ? `. Chỉ hiện khi có ${esc(featName(x.need).toLowerCase())}` : ''}</p>${nearOnly(x) && !x.off && !S.ro ? `<p class="m need">${nearOnly(x) === 2 ? 'Chưa có ảnh mẫu' : 'Cần ảnh đúng góc hơn'}</p>` : ''}${d && d.at ? `<p class="m">${d.neu ? 'Thêm' : 'Sửa'} ${day(d.at)}<span data-by="${esc(d.by || '')}"></span></p>` : ''}
        ${x.off && !S.ro ? `<button class="lk" data-a="unhide" data-w="0" data-id="${esc(x.id)}" data-k="uh-${esc(x.id)}">Hiện lại</button>${(ANGLES.get(angleKey(wideOf(t.id), x.id)) || {}).off ? `<br><button class="lk" data-a="unhide" data-w="1" data-id="${esc(x.id)}" data-k="uw-${esc(x.id)}">Hiện lại ở ${allName(t.id)}</button>` : ''}` : ''}</article>`; };
    $('#v-mau').innerHTML = `<div class="types" role="group" aria-label="Loại đồ">${TYPES.filter(typeOk).sort((a, b) => (a.w || 0) - (b.w || 0)).map(x => { const u = typePic(x.id); return `<button data-go="mau-${esc(x.id)}" data-k="ty-${esc(x.id)}" aria-pressed="${x.id === t.id}"><span class="im">${img(u)}</span>${esc(x.n)}</button>`; }).join('')}${S.ro ? '' : `<button class="new" data-a="newtype" data-k="newtype"><span class="im"><span class="plus" aria-hidden="true">+</span></span>Thêm loại đồ</button>`}</div>
      <div class="hd"><div><h2>${esc(t.n)}</h2><p>${S.ro ? 'Ảnh mẫu và hướng dẫn cho từng góc.' : 'Bấm vào ảnh để sửa góc chụp. Kéo ảnh từ máy thả vào ô nào thì thêm vào góc đó.'}${need ? ` ${need} góc cần thêm ảnh mẫu đúng góc.` : ''}</p></div>${S.ro ? '' : `<button data-a="edittype" data-k="edittype">Sửa loại đồ</button>`}</div>
      ${Object.entries(GRPS).map(([g, n]) => { const l = on.filter(x => x.grp === g); return l.length || !S.ro ? `<section class="g"><div class="hd"><div><h3>${n}</h3><p>${HINT[g]}</p></div></div><div class="shots">${l.map(tile).join('')}${S.ro ? '' : `<article class="shot add"><button class="im" data-a="addshot" data-g="${g}" data-k="add-${g}"><span><span class="plus" aria-hidden="true">+</span>Thêm góc</span></button></article>`}</div></section>` : ''; }).join('')}
      ${off.length ? `<section class="g"><div class="hd"><div><h3>Góc đang ẩn</h3><p>Không xuất hiện trong danh sách chụp</p></div></div><div class="shots">${off.map(tile).join('')}</div></section>` : ''}
      ${refs(t)}`;
    const r = $('.types'), o = r.querySelector('[aria-pressed=true]'); r.scrollLeft = Math.max(0, sl); if (o && (sl < 0 || S.shownT !== S.tmpl)) { const x = o.offsetLeft - r.offsetLeft; if (sl < 0 || x < r.scrollLeft || x + o.offsetWidth > r.scrollLeft + r.clientWidth) r.scrollLeft = x - 60; } S.shownT = S.tmpl; showNames();
  }
  const EN = { short: 'running shorts', two: '2 in 1 running shorts', belt: 'running shorts belt', tight: 'running tights', jog: 'training joggers', skirt: 'running skirt', tee: 'running t-shirt', tank: 'running singlet', polo: 'golf polo', long: 'long sleeve running top', jacket: 'running jacket', bra: 'sports bra' };
  function refs(t) { const q = encodeURIComponent(((t.w === 1 ? "women's " : t.w === 2 ? '' : "men's ") + (EN[t.kind] || 'running accessories'))); return `<section class="g"><div class="hd"><div><h3>Xem cách chụp của hãng khác</h3><p>Mở trang tìm kiếm của hãng để tham khảo góc máy và bố cục</p></div></div><div class="row">${[['Nike', 'https://www.nike.com/w?q='], ['Adidas', 'https://www.adidas.com/us/search?q='], ['Under Armour', 'https://www.underarmour.com/en-us/search/?q='], ['Gymshark', 'https://www.gymshark.com/search?q=']].map(([n, u]) => `<a class="lk" style="margin-inline-end:18px" href="${u}${q}" target="_blank" rel="noopener">${n}</a>`).join('')}</div></section>`; }
  async function showNames() {
    const el = $$('[data-by]').filter(e => e.dataset.by); if (!user || !el.length) return;
    try { const ps = await user.profiles([...new Set(el.map(e => e.dataset.by))]); for (const e of el) { const n = ps[e.dataset.by] && ps[e.dataset.by].name; if (n) e.textContent = ' bởi ' + n; } } catch { }
  }

  // lớp chỉnh sửa góc chụp
  const FLD = ['n', 'khung', 'may', 'dang', 'see', 'chu', 'so'];
  const pickVals = s => ({ ...Object.fromEntries(FLD.map(k => [k, k === 'so' ? s.so || SET[s.set] || '' : s[k] || ''])), imgs: [...imgsOf(s)], wb: s.wb, off: s.off || 0 });
  const findShot = (tid, id) => shotsFor(demoOf(tid), '', true, true).find(x => x.id === id);
  const sameP = tid => TYPES.filter(t => t.p === TYPE[tid].p);
  const canWide = (tid, id) => new Set(sameP(tid).map(t => (baseShots(demoOf(t.id), '', true).find(x => x.id === id) || {}).n).filter(Boolean)).size <= 1;
  const autoWeb = (tid, id) => webOrder(demoOf(tid), shotsFor(demoOf(tid), '', true, true).map(x => x.id === id ? { ...x, wb: undefined } : x), true).includes(id);
  const stamp = (tid, id) => [tid, wideOf(tid)].map(sc => (ANGLES.get(angleKey(sc, id)) || {}).at || 0).join();
  const META = ['id', 'sc', 'at', 'by'];
  const tidy = d => d && (d.neu || Object.keys(d).some(k => !META.includes(k))) ? d : null;
  const who = () => ({ at: Date.now(), by: S.me || '' });
  function applyAngles(changes, msg) {
    const prev = changes.map(([k]) => [k, ANGLES.has(k) ? structuredClone(ANGLES.get(k)) : null]);
    changes.forEach(([k, d]) => setAngle(k, d)); refreshAll(); const mark = d => d ? d.at + '|' + d.by : '', mine = new Map(changes.map(([k, d]) => [k, mark(d)]));
    toast(msg, 'Hoàn tác', () => { if (prev.some(([k]) => mark(ANGLES.get(k)) !== mine.get(k))) return toast('Người khác vừa sửa góc này nên không hoàn tác được.'); prev.forEach(([k, d]) => setAngle(k, d)); refreshAll(); });
  }
  const withOff = (key, id, sc, off) => { const d = { ...(ANGLES.get(key) || { id, sc }), ...who() }; if (off === null) delete d.off; else d.off = off; return tidy(d); };
  function setOff(tid, id, wide, off) { // ẩn hoặc hiện: chỉ đổi cờ off, không đụng nội dung người khác đã sửa
    if (waiting()) return; const wk = angleKey(wideOf(tid), id), tk = angleKey(tid, id), ch = [], own = ANGLES.get(tk);
    if (!wide) { const base = own && own.neu ? 0 : (ANGLES.get(wk) || {}).off || 0; ch.push([tk, withOff(tk, id, tid, off === base ? (own && own.neu ? off : null) : off)]); }
    else { if (own && own.neu) return setOff(tid, id, 0, off); ch.push([wk, withOff(wk, id, wideOf(tid), off || null)]); for (const t of sameP(tid)) { const k = angleKey(t.id, id), d = ANGLES.get(k); if (d && !d.neu && d.off !== undefined) ch.push([k, withOff(k, id, t.id, null)]); } }
    closeDlg(); applyAngles(ch, `Đã ${off ? 'ẩn' : 'hiện lại'} ${id} ở ${wide ? allName(tid) : TYPE[tid].n.toLowerCase()}.`);
  }
  let quick = 0;
  async function quickPhotos(id, files) { // thêm ảnh thẳng vào một ô, không mở form
    if (!assets) return noUp(); if (waiting()) return; if (quick) return toast('Ảnh trước còn đang tải lên, chờ xong rồi thêm tiếp.'); const tid = S.tmpl, now = imgsOf(findShot(tid, id) || {}); const room = 8 - now.filter(x => !x.startsWith('s:')).length; if (room < 1) return toast('Góc này đã đủ 8 ảnh tải lên. Mở ra gỡ bớt trước.');
    quick = 1; toast('Đang tải ảnh lên…'); const { ids, err } = await upload(files, room); quick = 0; if (!ids.length) return toast(err || 'Không có ảnh nào để thêm.');
    const k = angleKey(tid, id), cur = imgsOf(findShot(tid, id) || {}); applyAngles([[k, { ...(ANGLES.get(k) || { id, sc: tid }), ...who(), imgs: [...ids, ...cur] }]], err || `Đã thêm ${ids.length} ảnh vào ${id}.`);
  }

  // ---------- hộp thoại: góc chụp, sản phẩm, loại đồ ----------
  const picsField = (l, legend) => `<fieldset><legend>${legend}</legend><div class="pics">${l.map((id, i) => `<figure>${img(src(id), 'Ảnh ' + (i + 1))}<button type="button" class="rm" data-a="rmimg" data-i="${i}">Gỡ</button>${i ? `<button type="button" class="up1" data-a="topimg" data-i="${i}">Đưa lên đầu</button>` : '<span class="fst">Ảnh chính</span>'}</figure>`).join('')}${assets ? `<label class="drop" data-drop="dlg"><input id="d-file" ${FILE} multiple>${S.up ? 'Đang tải…' : 'Thêm ảnh<small>Chọn, kéo thả hoặc dán</small>'}</label>` : ''}</div>${assets ? '' : '<p class="tip" style="margin-top:8px">Chỉ tải ảnh được khi đăng nhập và có quyền sửa.</p>'}</fieldset>`;
  const inp = (id, n, v, ph = '', x = '') => `<label class="f">${n}<input id="${id}" type="text" value="${esc(v)}" placeholder="${esc(ph)}" ${x}></label>`;
  const foot = (err, main, extra = '', force = 0) => `<div class="foot"><p class="err" id="d-err" role="alert" ${err ? '' : 'hidden'}>${esc(err)}</p><button class="pri" data-force="${force}" ${S.up || S.mode === 'wait' ? 'disabled' : ''}>${S.mode === 'wait' ? 'Đang kết nối…' : main}</button><button type="button" data-a="dclose">Huỷ</button>${extra}</div>`;
  const snapDlg = () => { const { was, adv, ...d } = S.dlg; return JSON.stringify(d); };
  const openDlg = d => { S.dlg = d; d.was = snapDlg(); renderDlg(); if (!$('#dlg').open) $('#dlg').showModal(); $('#dlg').scrollTop = 0; };
  const closeDlg = () => { S.dlg = null; if ($('#dlg').open) $('#dlg').close(); };
  function renderDlg(err = '', force = 0) { const d = S.dlg; if (!d) return; const top = $('#dlg').scrollTop; keepFocus(() => { $('#dlgc').innerHTML = `<form id="dform" autocomplete="off">${{ goc: dlgGoc, sp: dlgSp, loai: dlgLoai }[d.kind](d, err, force)}</form>`; }); $('#dlg').scrollTop = top; if (d.kind === 'sp') countSp(); }

  function openShot(id, grp) {
    const tid = S.tmpl; let a;
    if (id) {
      const x = findShot(tid, id); if (!x || S.ro) return; const hasT = ANGLES.has(angleKey(tid, id)), hasW = ANGLES.has(angleKey(wideOf(tid), id));
      a = { kind: 'goc', tid, id, neu: x.neu ? 1 : 0, src: x.sc || '', grp: x.grp, need: x.need, wide: 0, wideOk: x.neu || canWide(tid, id) ? 1 : 0, hasT: hasT && (!x.neu || x.sc !== tid) ? 1 : 0, hasW: !x.neu && hasW ? 1 : 0, at: stamp(tid, id), v: pickVals(x) }; if (a.v.wb === undefined) a.v.wb = autoWeb(tid, id) ? 1 : 0;
    } else {
      const pre = { A: 'A', CT: 'CT', V: 'VD', O: 'BC' }[grp], used = [...ANGLES.values()].map(d => d.id).concat(baseShots(demoOf('sn'), '', true).map(x => x.id), 'CT09'), max = Math.max(0, ...used.map(x => (String(x).match(new RegExp('^' + pre + '(\\d+)$')) || [])[1] | 0));
      a = { kind: 'goc', tid, id: pre + String(max + 1).padStart(2, '0'), neu: 1, fresh: 1, src: '', grp, need: '', wide: 0, wideOk: 1, at: '0,0', v: { n: '', khung: '', may: '', dang: '', see: '', chu: '', so: SET[{ A: ['fullA', 'fullQ', 'crop'][TYPE[tid].p], CT: 'det', V: 'move', O: 'run' }[grp]], imgs: [], wb: 0, off: 0 } };
    }
    openDlg(a);
  }
  function dlgGoc(a, err, force) {
    const t = TYPE[a.tid], v = a.v, one = t.n.toLowerCase(), all = allName(a.tid), area = (k, n, ph) => `<label class="f">${n}<textarea id="d-${k}" data-d="${k}" maxlength="400" placeholder="${ph}">${esc(v[k])}</textarea></label>`, line = (k, n, ph) => inp('d-' + k, n, v[k], ph, `data-d="${k}" maxlength="160"`);
    return `<h2 id="d-h">${a.fresh ? `Thêm góc cho ${esc(one)}` : `Sửa ${esc(a.id)}`}</h2>${picsField(v.imgs, 'Ảnh mẫu')}${line('n', 'Tên góc chụp', 'Ví dụ: Cận túi khoá')}
      <div class="g2">${area('see', 'Phải thấy gì trong ảnh', 'Điều kiện để tấm này đạt')}${area('khung', 'Khung cắt', 'Lấy từ đâu tới đâu')}${area('may', 'Góc máy', 'Hướng máy, độ cao ống kính')}${area('dang', 'Dáng mẫu', 'Tay, chân, hướng xoay, đạo cụ')}</div>
      <details ${a.adv ? 'open' : ''} id="d-adv"><summary>Thông số máy, chữ và cách hiển thị</summary><div style="display:grid;gap:16px;padding-top:8px"><div class="g2">${line('so', 'Thông số máy', 'Tiêu cự, khoảng cách, khẩu độ')}${a.grp === 'CT' ? line('chu', 'Chữ chèn lên ảnh', 'Để trống nếu không chèn') : ''}${a.neu && allFeats(t).length ? `<label class="f">Chỉ hiện khi sản phẩm có<select id="d-need" ${a.src && !a.wide && a.src !== a.tid ? 'disabled' : ''}><option value="">Luôn hiện</option>${allFeats(t).map(f => `<option value="${f}" ${a.need === f ? 'selected' : ''}>${featName(f)}</option>`).join('')}</select></label>` : ''}</div>
      ${a.id === 'A01' ? '<p class="tip">A01 luôn là ảnh đại diện trên web nên không ẩn được.</p>' : `<div><label class="chk"><input id="d-wb" type="checkbox" ${v.wb ? 'checked' : ''}>Đưa lên web ở màu chính</label></div>`}
      ${a.fresh || a.id === 'A01' && !a.hasT && !a.hasW ? '' : `<fieldset><legend>Làm ngay, không lưu phần đang sửa</legend><div class="row">${a.id === 'A01' ? '' : `<button type="button" data-a="hide" data-w="0">Ẩn ở ${esc(one)}</button>${a.wideOk && !(a.neu && a.src === a.tid) ? `<button type="button" data-a="hide" data-w="1">Ẩn ở ${all}</button>` : ''}`}${a.hasT ? `<button type="button" data-a="reset" data-w="0">Về bản gốc ở ${esc(one)}</button>` : ''}${a.hasW ? `<button type="button" data-a="reset" data-w="1">Về bản gốc ở ${all}</button>` : ''}</div></fieldset>`}</div></details>
      <fieldset><legend>Áp dụng cho</legend><div class="row"><label class="chk"><input type="radio" name="sc" id="d-one" value="0" ${a.wide ? '' : 'checked'}>Chỉ ${esc(one)}</label>${a.wideOk ? `<label class="chk"><input type="radio" name="sc" id="d-all" value="1" ${a.wide ? 'checked' : ''}>${all[0].toUpperCase() + all.slice(1)}</label>` : ''}</div></fieldset>${foot(err, force ? 'Vẫn lưu đè' : 'Lưu góc chụp', '', force)}`;
  }
  function saveShot(force) {
    const a = S.dlg, v = { ...a.v, imgs: [...a.v.imgs] }; for (const k of FLD) v[k] = v[k].trim(); if (a.grp !== 'CT') v.chu = '';
    if (!v.n) return renderDlg('Điền tên góc chụp.'); if (!v.khung && !v.imgs.length) return renderDlg('Thêm ít nhất một ảnh mẫu hoặc điền khung cắt.');
    if (a.fresh) while ([...ANGLES.values()].some(d => d.id === a.id)) a.id = a.id.replace(/\d+$/, n => String(+n + 1).padStart(2, '0'));
    else if (!force && stamp(a.tid, a.id) !== a.at) return renderDlg('Người khác vừa sửa góc này trong lúc bạn đang mở. Huỷ rồi mở lại để xem bản mới, hoặc lưu đè.', 1);
    const W2 = wideOf(a.tid), sc = a.wide ? W2 : a.tid, meta = { id: a.id, sc, ...who() }, ch = [], own = ANGLES.get(angleKey(a.tid, a.id)), wOff = (ANGLES.get(angleKey(W2, a.id)) || {}).off || 0; if (a.wide) v.off = wOff; // ẩn riêng ở một loại không lan sang loại khác
    const keep = own && own.off !== undefined && !own.off !== !wOff ? { ...meta, sc: a.tid, off: own.off } : null; // và loại đang xem giữ lựa chọn riêng của nó
    if (a.neu && (a.fresh || a.wide || a.src === a.tid)) { ch.push([angleKey(sc, a.id), { ...meta, neu: 1, grp: a.grp, need: a.need, ...v }]); if (a.wide) ch.push([angleKey(a.tid, a.id), keep]); }
    else { // chỉ lưu phần khác bản gốc
      const b0 = a.neu ? { ...ANGLES.get(angleKey(W2, a.id)) } : baseShots(demoOf(a.tid), '', true).find(x => x.id === a.id), ref = pickVals(a.wide || a.neu ? b0 : layer(b0, ANGLES.get(angleKey(W2, a.id)))); if (ref.wb === undefined) ref.wb = autoWeb(a.tid, a.id) ? 1 : 0;
      const d = {}; for (const k of EDITABLE) if (JSON.stringify(v[k] ?? '') !== JSON.stringify(ref[k] ?? '')) d[k] = v[k];
      if (a.wide && wOff) d.off = 1;
      ch.push([angleKey(sc, a.id), Object.keys(d).length ? { ...meta, ...d } : null]); if (a.wide) ch.push([angleKey(a.tid, a.id), keep]);
    }
    closeDlg(); applyAngles(ch.filter(([k, d]) => d || ANGLES.has(k)), `Đã lưu ${a.id} cho ${a.wide ? allName(a.tid) : TYPE[a.tid].n.toLowerCase()}.`);
  }

  const typeSelect = v => `<select id="p-t">${SEX.map((g, i) => { const l = TYPES.filter(t => (t.w || 0) === i && (typeOk(t) || t.id === v)); return l.length ? `<optgroup label="${g}">${l.map(t => `<option value="${esc(t.id)}" ${t.id === v ? 'selected' : ''}>${esc(t.n)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`;
  const core = p => JSON.stringify([p.n, p.t, p.k.map(k => [k.s || '', k.n, k.i || '']), p.f || [], p.img || '']);
  function openSp(code, isNew) {
    if (S.ro) return toast('Bạn đang ở chế độ xem nên không sửa được.'); const p = isNew ? null : product(code), raw = S.items.get(code), x = catOf(code || ''), have = p && new Set(p.k.map(k => k.n));
    openDlg(p ? { kind: 'sp', c: p.c, n: p.n, t: p.t, k: [...p.k.map(k => ({ ...k })), ...(x ? x.k.filter(k => !have.has(k[1])).map(([s, n]) => ({ s, n, off: 1 })) : [])], f: [...p.f || []], u: p.u || '', img: p.img || '', guess: p.guess, edit: 1, base: core(p), had: raw ? 1 : 0, lost: raw && !TYPE[raw.t] ? raw.t : '' } : { kind: 'sp', c: code || '', n: '', t: typeOk(TYPE[S.type]) ? S.type : 'sn', k: [], f: [], u: '', img: '', fresh: 1, add: '' });
  }
  function dlgSp(d, err, force) {
    const fs = FEATS[TYPE[d.t].p], c = codeOf(d.c || '');
    return `<h2 id="d-h">${d.edit ? 'Sửa ' + esc(d.c) : 'Thêm sản phẩm'}</h2>${d.guess ? '<p class="note" style="margin:0">Mô tả trên web không ghi rõ túi của mã này. Soi hàng thật rồi bật hoặc tắt chi tiết cho đúng.</p>' : ''}${d.msg ? `<p class="note" style="margin:0">${esc(d.msg)}</p>` : ''}
      <div class="g2" style="grid-template-columns:148px minmax(0,1fr)"><div class="pics" style="grid-template-columns:1fr">${okImg(d.img) ? `<figure>${img(src(d.img), 'Ảnh đại diện')}<button type="button" class="rm" data-a="pcover">Gỡ</button></figure>` : assets ? `<label class="drop${d.edit && coverPic(d) ? ' has' : ''}" data-drop="cover">${d.edit ? img(coverPic(d)) : ''}<input ${FILE} data-one="cover"><span>${S.up ? 'Đang tải…' : `${d.edit && coverPic(d) ? 'Đổi ảnh' : 'Ảnh sản phẩm'}<small>Chọn hoặc kéo thả</small>`}</span></label>` : ''}</div>
      <div style="display:grid;gap:14px;align-content:start">${inp('p-c', 'Mã', d.c, 'W320', d.edit ? 'readonly' : '')}${inp('p-n', 'Tên sản phẩm', d.n, 'Quần 2 lớp chạy bộ')}</div></div>
      ${d.fresh && canSearch ? `<div><button type="button" data-a="ai" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Claude đang tìm…' : 'Nhờ Claude tìm mã này trên web'}</button></div>` : ''}
      <label class="f">Loại đồ${typeSelect(d.t)}</label>
      <fieldset><legend>Màu cần chụp. Màu đầu tiên là màu chính</legend><div class="cl">${d.k.map((k, i) => { const u = colorPic(d, k); return `<div>${assets ? `<label class="im" data-drop="${i}" title="Đổi ảnh màu ${esc(k.n)}">${u ? img(u) : `<span style="display:block;height:100%;background:${hexOf(k.n)}"></span>`}<input ${FILE} data-one="${i}"></label>` : `<span class="im">${u ? img(u) : `<span style="display:block;height:100%;background:${hexOf(k.n)}"></span>`}</span>`}<b style="font-weight:500">${esc(k.n)}</b>${i ? `<button type="button" class="lk" data-a="kup" data-i="${i}">Lên đầu</button>` : '<span></span>'}<label class="chk"><input type="checkbox" data-ki="${i}" id="p-k${i}" ${k.off ? '' : 'checked'}>Chụp</label></div>`; }).join('')}</div>
      <div class="row" style="flex-wrap:nowrap;margin-top:10px;max-width:420px"><input id="p-add" type="text" placeholder="Thêm màu, ví dụ Đen" aria-label="Thêm màu" value="${esc(d.add || '')}"><button type="button" data-a="addc" style="flex:none">Thêm màu</button></div></fieldset>
      ${fs.length ? `<fieldset><legend>Chi tiết có trên sản phẩm</legend><div class="row">${fs.map(([id, n]) => `<label class="chk"><input type="checkbox" id="p-${id}" data-f="${id}" ${d.f.includes(id) ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset>` : ''}<p class="tip" id="p-cnt"></p>${foot(err, force ? 'Vẫn lưu đè' : d.edit ? 'Lưu sản phẩm' : 'Thêm sản phẩm', '', force)}`;
  }
  function countSp() { const e = $('#p-cnt'), d = S.dlg; if (!e || !d) return; const n = shotsFor({ t: d.t, n: d.n, f: d.f }, '', false).length, few = TYPE[d.t].p < 2 && n < 11; e.textContent = `Mỗi màu ${n} tấm.${few ? ' Hơi ít, soi lại xem sản phẩm còn chi tiết nào chưa bật.' : ''}`; }
  function saveSp(force) {
    const d = S.dlg, code = d.edit ? d.c : codeOf(d.c), pend = (d.add || '').trim(); if (pend && slug(pend) && !d.k.some(k => slug(k.n) === slug(pend))) d.k.push({ s: '', n: pend.slice(0, 40) }); d.add = '';
    const ks = d.k.filter(k => !k.off).map(k => ({ s: k.s || '', n: k.n, ...(okImg(k.i) ? { i: k.i } : {}) }));
    if (!code) return renderDlg('Điền mã sản phẩm.'); if (!d.n.trim()) return renderDlg('Điền tên sản phẩm.'); if (!ks.length) return renderDlg('Thêm ít nhất một màu cần chụp.');
    if (!d.edit && (S.items.has(code) || catOf(code))) return renderDlg(`${code} đã có sẵn. Tìm mã này ở ô tìm kiếm để mở.`);
    if (!d.edit && new Set(ks.map(k => slug(k.n))).size < ks.length) return renderDlg('Có hai màu trùng tên. Bỏ bớt một màu.');
    if (d.had && !S.items.has(code) && !force) return renderDlg('Người khác vừa xoá sản phẩm này. Huỷ, hoặc bấm lưu để tạo lại từ đầu.', 1);
    const old = S.items.get(code) || {}, ok = new Set(FEATS[TYPE[d.t].p].map(x => x[0])), same = d.lost && d.t === 'tn'; // loại đồ gốc chưa tải xong thì giữ nguyên
    const p = { c: code, n: d.n.trim().slice(0, 120), t: same ? d.lost : d.t, k: ks, f: same ? d.f : d.f.filter(x => ok.has(x)), u: d.u || '', img: okImg(d.img) ? d.img : '', mau: old.mau || '', main: d.reord ? '' : old.main || '', at: old.at || Date.now(), shots: old.shots || {} };
    if (d.edit && S.items.has(code)) { // chỉ ghi phần đã đổi, không đụng dấu tick
      const cur = product(code); if (!force && core(cur) !== d.base) return renderDlg('Người khác vừa sửa sản phẩm này trong lúc bạn đang mở. Huỷ rồi mở lại để xem bản mới, hoặc lưu đè.', 1);
      const ch = {}; for (const k of ['n', 't', 'k', 'f', 'img', 'main']) if (JSON.stringify(p[k]) !== JSON.stringify(cur[k] ?? (k === 'f' ? [] : ''))) ch[k] = p[k];
      const put = () => { const it = S.items.get(code); if (it) { Object.assign(it, ch); patchItem(code, ch, put); } }; if (Object.keys(ch).length) put();
    } else saveItem(p, ownPart(p));
    closeDlg(); S.color = null; toast(d.edit ? `Đã lưu ${code}.` : `Đã thêm ${code}.`); if (S.cur === code && S.view === 'sp') renderSp(); else go('sp-' + code);
  }
  async function askClaude() {
    const d = S.dlg; if (!d || S.busy) return; const code = codeOf(d.c); if (!code) return renderDlg('Điền mã trước, rồi nhờ Claude tìm.'); S.busy = true; renderDlg(); let err = '';
    try {
      const T = TYPES.filter(t => typeOk(t) && !t.custom);
      const r = await sample.json(`Tìm trên web sản phẩm quần áo thể thao mã ${code} (có thể ghi là ${code.replace(/^W0*/, '')}) của thương hiệu Việt Nam Wolf Active, ưu tiên trang wolfactive.vn, sau đó tới gian hàng chính thức trên Shopee. Chỉ dùng thông tin đọc được, không đoán. Nếu không thấy đúng mã này thì trả {"found":false}.
Trả về đúng một JSON: {"found":true,"name":"tên ngắn bằng tiếng Việt","type":"một id","colors":["tên màu"],"features":["id chi tiết"],"url":"link trang sản phẩm"}.
Các id loại: ${T.map(t => t.id + '=' + t.n).join(', ')}. Các id chi tiết: ${Object.values(FEATS).flat().map(f => f.join('=')).join(', ')}.`, { webSearch: true });
      if (S.dlg !== d) return;
      if (r && r.found && r.name) {
        d.n = String(r.name).slice(0, 120); if (TYPE[r.type]) d.t = r.type; for (const n of (Array.isArray(r.colors) ? r.colors : []).slice(0, 12).map(n => String(n).slice(0, 40))) if (slug(n) && !d.k.some(k => slug(k.n) === slug(n))) d.k.push({ s: '', n }); d.f = [...new Set([...d.f, ...(Array.isArray(r.features) ? r.features : []).filter(x => featName(x))])];
        try { const u = new URL(r.url); if (/(^|\.)wolfactive\.vn$/.test(u.hostname)) d.u = u.pathname; } catch { } d.msg = 'Claude tìm trên web. Kiểm tra lại tên, màu và chi tiết trước khi lưu.';
      } else err = `Claude không tìm thấy ${code} trên web. Có thể mã chưa đăng bán, hãy nhập tay.`;
    } catch (e) { err = e && e.code === 'rate_limited' ? 'Đã hỏi quá nhiều lần, thử lại sau ít phút hoặc nhập tay.' : e && e.code === 'not_granted' ? 'Trang chưa được phép hỏi Claude. Hãy nhập tay.' : 'Claude chưa trả lời được. Thử lại hoặc nhập tay.'; }
    finally { S.busy = false; if (S.dlg === d) renderDlg(err); else if (S.dlg && S.dlg.kind === 'sp' && S.dlg.fresh) renderDlg(); }
  }

  const openType = id => { if (S.ro) return; const t = id && TYPE[id]; openDlg(t ? { kind: 'loai', id, n: t.n, w: t.w || 0, img: t.img || '', custom: t.custom ? 1 : 0, from: '' } : { kind: 'loai', id: '', n: '', w: 2, img: '', from: 'phukien', custom: 1, fresh: 1 }); };
  function dlgLoai(d, err) {
    const used = d.id && list().filter(p => p.t === d.id).length;
    return `<h2 id="d-h">${d.fresh ? 'Thêm loại đồ' : 'Sửa loại đồ'}</h2><div class="g2" style="grid-template-columns:148px minmax(0,1fr)"><div class="pics" style="grid-template-columns:1fr">${okImg(d.img) ? `<figure>${img(src(d.img), 'Ảnh bìa')}<button type="button" class="rm" data-a="pcover">Gỡ</button></figure>` : assets ? `<label class="drop${!d.fresh && typePic(d.id) ? ' has' : ''}" data-drop="cover">${d.fresh ? '' : img(typePic(d.id))}<input ${FILE} data-one="cover"><span>${S.up ? 'Đang tải…' : `${!d.fresh && typePic(d.id) ? 'Đổi ảnh bìa' : 'Ảnh bìa'}<small>Chọn hoặc kéo thả</small>`}</span></label>` : ''}</div><div style="display:grid;gap:14px;align-content:start">${inp('t-n', 'Tên loại đồ', d.n, 'Ví dụ: Nón chạy bộ', 'maxlength="60"')}
      ${d.custom ? `<fieldset><legend>Nhóm</legend><div class="row">${SEX.map((n, i) => `<label class="chk"><input type="radio" name="tw" value="${i}" ${d.w === i ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset>` : ''}</div></div>
      ${d.fresh ? `<label class="f">Bắt đầu với danh sách góc chụp<select id="t-from"><option value="phukien" ${d.from === 'phukien' ? 'selected' : ''}>Phụ kiện cơ bản, 10 góc</option>${TYPES.filter(typeOk).map(t => `<option value="${esc(t.id)}" ${d.from === t.id ? 'selected' : ''}>Giống ${esc(t.n.toLowerCase())}</option>`).join('')}<option value="trong" ${d.from === 'trong' ? 'selected' : ''}>Trống, tự thêm từng góc</option></select></label><p class="tip">Tạo xong vẫn thêm, sửa, ẩn từng góc và đổi ảnh mẫu được.</p>` : ''}
      ${foot(err, d.fresh ? 'Tạo loại đồ' : 'Lưu', d.custom && !d.fresh ? `<button type="button" class="lk" data-a="hidetype" ${used ? 'disabled' : ''}>${used ? `Đang có ${used} sản phẩm, chưa xoá được` : 'Xoá loại đồ'}</button>` : '')}`;
  }
  function saveType() {
    const d = S.dlg, n = d.n.trim(); if (!n) return renderDlg('Điền tên loại đồ.'); if (TYPES.some(t => typeOk(t) && t.id !== d.id && plain(t.n) === plain(n))) return renderDlg('Đã có loại đồ tên này.');
    if (!d.fresh) { const o = TDOC.get(d.id) || { id: d.id }; setType(d.id, { ...o, n, img: d.img, ...(d.custom ? { w: d.w } : {}), ...who() }); closeDlg(); refreshAll(); return toast(`Đã lưu ${n}.`); }
    const src0 = TYPE[d.from], id = 'x' + Date.now().toString(36) + Math.floor(Math.random() * 36).toString(36);
    setType(id, { id, n, w: d.w, from: src0 && src0.custom ? src0.from || (src0.kind === 'blank' ? 'trong' : 'phukien') : d.from, img: d.img, off: 0, ...who() });
    if (src0) for (const x of [...ANGLES.values()]) if (x.sc === d.from) setAngle(angleKey(id, x.id), { ...structuredClone(x), sc: id }); // chép cả phần team đã sửa của loại gốc
    closeDlg(); go('mau-' + id); toast(`Đã tạo ${n}.`);
  }
  async function dlgPhotos(files, one) { // ảnh trong hộp thoại: nhiều ảnh cho góc chụp, một ảnh cho sản phẩm, màu, loại đồ
    const d = S.dlg; if (!d) return; if (!assets) return noUp(); if (!files.length) return; if (S.up) return toast('Ảnh trước còn đang tải lên, chờ xong rồi thêm tiếp.'); const max = d.kind === 'goc' ? 12 - d.v.imgs.length : 1; if (max < 1) return renderDlg('Góc này đã đủ 12 ảnh.');
    const slot = d.k && d.k[one]; S.up++; renderDlg(); const { ids, err } = await upload(d.kind === 'goc' ? files : files.slice(0, 1), max); S.up--;
    if (d.kind === 'goc') { const n = d.v.imgs.findIndex(x => x.startsWith('s:')); d.v.imgs.splice(n < 0 ? d.v.imgs.length : n, 0, ...ids); } else if (ids[0]) { if (one === undefined || one === 'cover') d.img = ids[0]; else if (slot) slot.i = ids[0]; }
    if (S.dlg) renderDlg(S.dlg === d ? err : '');
  }

  // ---------- tìm kiếm ----------
  function match(raw) { const q = plain(raw.trim()); if (!q) return []; const all = [...list().filter(p => !catOf(p.c)), ...S.cat.map(x => S.items.get(x.c) || x)], num = q.replace(/^w0*/, ''), by = /^\d+[a-z]?$/.test(num) ? all.filter(x => x.c.replace(/^W0*/, '').startsWith(num.replace(/[a-z]$/, ''))) : []; by.sort((a, b) => a.c.length - b.c.length); return by.length ? by : all.filter(x => q.split(/\s+/).every(w => plain(x.c + ' ' + x.n).includes(w))); }
  let on = -1;
  function suggest() { const v = $('#q').value, l = match(v).slice(0, 6), el = $('#sug'); on = -1; el.innerHTML = l.map(x => `<button type="button" data-go="sp-${esc(x.c)}">${img(coverPic({ ...x, k: x.k.map(k => Array.isArray(k) ? { s: k[0], n: k[1] } : k) }), '', 0) || '<span></span>'}<b>${esc(x.c)}</b><span>${esc(x.n)}</span></button>`).join('') || (v.trim() && !S.ro ? `<button type="button" style="display:block" data-a="newsp" data-c="${esc(codeOf(v))}">Chưa có “${esc(v.trim())}”. Thêm sản phẩm này</button>` : ''); el.hidden = !el.innerHTML; }

  // ---------- điều hướng ----------
  const render = () => { if (S.view === 'ma') renderMa(); else if (S.view === 'sp') renderSp(); else if (S.view === 'mau') renderMau(); };
  function route(first) {
    if (!first && dlg.open && dirty()) { history.pushState(null, '', '#' + S.at); return renderDlg(UNSAVED); }
    const h = location.hash.slice(1) || 'ma', m = h.match(/^(sp|mau)-(.+)$/), v = m ? m[1] : VIEWS.includes(h) && h !== 'sp' ? h : 'ma', same = v === S.view;
    if (S.view === 'ma' && v !== 'ma') S.homeY = scrollY; if ($('#vw').open) $('#vw').close(); if (!first && $('#dlg').open) closeDlg();
    S.view = v; S.at = h; if (v === 'sp') { const c = decodeURIComponent(m[2]); if (c !== S.cur) { S.cur = c; if (!first) { S.color = null; S.flt = 'all'; } } } if (v === 'mau' && m && TYPE[m[2]]) S.tmpl = m[2];
    for (const x of VIEWS) $('#v-' + x).hidden = x !== v; $$('#nav button').forEach(b => b.setAttribute('aria-current', b.dataset.go === (v === 'sp' ? 'ma' : v)));
    render(); if (!first) scrollTo(0, v === 'ma' ? S.homeY : v === 'mau' && same ? Math.min(scrollY, $('.types').offsetTop) : 0);
  }
  const go = h => { $('#sug').hidden = true; if (location.hash.slice(1) === h) route(); else location.hash = h; };
  const refresh = () => { if (S.view === 'sp' && sigNow && sig() === sigNow) paint(); else keepFocus(render); if (S.vw) renderVw(); };
  const refreshAll = () => { sigNow = ''; refresh(); };

  const ACT = {
    sex: b => { S.sex = b.dataset.v; S.type = ''; S.more = 24; keepFocus(renderMa); }, more: () => { S.more += 48; renderMa(); },
    color: b => { S.color = b.dataset.c; keepFocus(renderSp); },
    main: () => { const p = product(S.cur); if (!p || waiting()) return; const it = S.items.get(p.c); if (it) { it.main = S.color; patchItem(p.c, { main: S.color }); } else saveItem({ ...solid(p), main: S.color }, { main: S.color }); renderSp(); },
    start: () => { const x = ctx(), n = x.shots.find(s => !/done|skip/.test(val(x.p, x.c, s))) || x.shots[0]; if (n) openVw(n.id); },
    view: b => openVw(b.dataset.id), vclose: () => $('#vw').close(), vgo: b => vgo(+b.dataset.d), vpic: b => { S.vw.pic = +b.dataset.i; renderVw(); },
    tick: b => {
      if (waiting()) return; const x = ctx(), s = x && x.shots.find(k => k.id === b.dataset.id); if (!s) return refreshAll(); const old = val(x.p, x.c, s), v = old === b.dataset.to ? '' : b.dataset.to, key = x.c.slug + '_' + s.id, inV = !!S.vw;
      let nx = null; if (inV && v) { const i = x.shots.indexOf(s), rest = [...x.shots.slice(i + 1), ...x.shots.slice(0, i)]; nx = rest.find(k => !/done|skip/.test(val(x.p, x.c, k)) && !(v === 'redo' && val(x.p, x.c, k) === 'redo')); if (nx && v !== 'redo') S.vw = { id: nx.id, pic: 0 }; }
      setShot(x.p, key, v); const undo = () => { setShot(x.p, key, old); if (S.vw) { S.vw = { id: s.id, pic: 0 }; renderVw(); } };
      if (inV && v && !nx && v !== 'redo') toast(`Màu ${x.c.n} đã chụp đủ.`, 'Hoàn tác', undo); else if (inV && v && v !== 'redo' || !inV && S.flt !== 'all' && !shown(v)) toast(`${s.n}: ${(LABEL[v] || 'bỏ đánh dấu').toLowerCase()}.`, 'Hoàn tác', undo);
    },
    flt: b => { S.flt = b.dataset.f; paint(); }, copy: b => copy(b.dataset.t, 'Đã chép tên file.'), copyall: () => copy($('#v-sp').dataset.files, 'Đã chép danh sách tên file.'),
    del: () => { const keep = structuredClone(S.items.get(S.cur)); if (!keep || waiting()) return; dropItem(keep.c); go('ma'); toast(`Đã xoá ${keep.c} khỏi danh sách đang chụp.`, 'Hoàn tác', () => { saveItem(keep, { ...ownPart(keep), main: keep.main || '' }); refreshAll(); }); },
    editsp: () => openSp(S.cur), newsp: b => openSp(b.dataset.c || '', 1), totype: () => { const t = product(S.cur).t; if (!typeOk(TYPE[t])) return toast('Loại đồ của sản phẩm này đã bị xoá. Bấm Sửa sản phẩm để chọn loại khác.'); go('mau-' + t); },
    editshot: b => S.ro ? toast('Bạn đang ở chế độ xem nên không sửa được góc chụp.') : openShot(b.dataset.id), addshot: b => openShot('', b.dataset.g), newtype: () => openType(), edittype: () => openType(S.tmpl),
    hidetype: () => { const id = S.dlg.id, o = TDOC.get(id); closeDlg(); setType(id, { ...o, off: 1, ...who() }); go('mau-l2u'); toast(`Đã xoá ${o.n}.`, 'Hoàn tác', () => { setType(id, { ...o, off: 0 }); refreshAll(); }); },
    hide: b => { const a = S.dlg; setOff(a.tid, a.id, +b.dataset.w, 1); }, unhide: b => setOff(S.tmpl, b.dataset.id, +b.dataset.w, 0),
    reset: b => { const a = S.dlg, w = +b.dataset.w, keep = w && sameP(a.tid).some(t => { const d = ANGLES.get(angleKey(t.id, a.id)); return d && !d.neu; }); closeDlg(); applyAngles([[angleKey(w ? wideOf(a.tid) : a.tid, a.id), null]], `${a.id} đã về bản gốc ở ${w ? allName(a.tid) : TYPE[a.tid].n.toLowerCase()}.${keep ? ' Loại nào có bản sửa riêng thì vẫn giữ.' : ''}`); },
    rmimg: b => { S.dlg.v.imgs.splice(+b.dataset.i, 1); renderDlg(); }, topimg: b => { const l = S.dlg.v.imgs; l.unshift(...l.splice(+b.dataset.i, 1)); renderDlg(); }, pcover: () => { S.dlg.img = ''; renderDlg(); },
    dclose: closeDlg, ai: askClaude, addc: () => { const d = S.dlg, n = (d.add || '').trim().slice(0, 40); if (!slug(n)) return; if (d.k.some(k => slug(k.n) === slug(n))) return renderDlg('Màu này đã có trong danh sách.'); d.k.push({ s: '', n }); d.add = ''; $('#p-add').value = ''; renderDlg(); $('#p-add').focus(); }, kup: b => { const l = S.dlg.k; l.unshift(...l.splice(+b.dataset.i, 1)); S.dlg.reord = 1; renderDlg(); },
  };
  document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) { if (g.closest('#find')) $('#q').value = ''; return go(g.dataset.go); } const b = e.target.closest('[data-a]'); if (b) { if (b.closest('#find')) { $('#q').value = ''; $('#sug').hidden = true; } return ACT[b.dataset.a](b); } if (!e.target.closest('#find')) $('#sug').hidden = true; });
  document.addEventListener('submit', e => {
    e.preventDefault();
    if (e.target.id === 'find') { const hi = $('#sug .on'); if (hi) return hi.click(); const pick = $('#sug button'), code = norm($('#q').value); if (code && product(code)) { $('#q').value = ''; return go('sp-' + code); } if (pick) pick.click(); return; }
    if (S.dlg && !S.up && S.mode !== 'wait') ({ goc: () => saveShot(+e.submitter?.dataset.force || 0), sp: () => saveSp(+e.submitter?.dataset.force || 0), loai: saveType })[S.dlg.kind]();
  });
  const dlg = $('#dlg');
  const dirty = () => S.dlg && (S.up || snapDlg() !== S.dlg.was), UNSAVED = 'Có thay đổi chưa lưu. Bấm nút lưu hoặc Huỷ.';
  dlg.addEventListener('keydown', e => { if (e.key !== 'Escape' || e.target.tagName === 'SELECT') return; e.preventDefault(); if (dirty()) renderDlg(UNSAVED); else closeDlg(); });
  dlg.addEventListener('cancel', e => { if (e.target === dlg && dirty()) { e.preventDefault(); renderDlg(UNSAVED); } });
  dlg.addEventListener('close', () => { document.body.append($('#toast')); if (dlg.open) return; if (dirty()) { renderDlg(UNSAVED); dlg.showModal(); } else S.dlg = null; });
  $('#vw').addEventListener('close', () => { if ($('#vw').open) return; const id = S.vw && S.vw.id; S.vw = null; document.body.append($('#toast')); paint(); const b = id && $(`#v-sp [data-k="vw-${id}"]`); if (b && b.offsetParent) { b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); } });
  document.addEventListener('input', e => {
    const t = e.target, d = S.dlg;
    if (t.id === 'q') suggest(); else if (t.id === 'mau') { const c = t.dataset.c, v = t.value; clearTimeout(mauT); mauT = setTimeout(() => saveMau(c, v), 700); }
    else if (d && t.dataset.d) d.v[t.dataset.d] = t.value; else if (d && t.id === 'p-c') d.c = t.value; else if (d && (t.id === 'p-n' || t.id === 't-n')) d.n = t.value; else if (d && t.id === 'p-add') d.add = t.value;
  });
  document.addEventListener('change', e => {
    const t = e.target, d = S.dlg;
    if (t.type === 'file') { const f = [...t.files]; t.value = ''; if (!f.length) return; return t.dataset.addp ? quickPhotos(t.dataset.addp, f) : dlgPhotos(f, t.dataset.one); }
    if (t.id === 'ftype') { S.type = t.value; S.more = 24; keepFocus(renderMa); } else if (t.id === 'mau') saveMau(t.dataset.c, t.value);
    else if (!d) return; else if (t.id === 'd-need') d.need = t.value; else if (t.id === 'd-wb') d.v.wb = t.checked ? 1 : 0; else if (t.name === 'sc') { d.wide = +t.value; renderDlg(); }
    else if (t.id === 'p-t') { d.t = t.value; renderDlg(); } else if (t.dataset.f) { d.f = t.checked ? [...new Set([...d.f, t.dataset.f])] : d.f.filter(x => x !== t.dataset.f); countSp(); } else if (t.dataset.ki) d.k[t.dataset.ki].off = t.checked ? 0 : 1;
    else if (t.name === 'tw') d.w = +t.value; else if (t.id === 't-from') d.from = t.value;
  });
  document.addEventListener('toggle', e => { if (e.target.id === 'd-adv' && S.dlg) S.dlg.adv = e.target.open ? 1 : 0; }, true);
  document.addEventListener('error', e => { if (e.target.tagName === 'IMG') { const s = document.createElement('span'); s.className = 'bad'; s.textContent = 'Không mở được ảnh'; e.target.replaceWith(s); } }, true);
  // kéo thả và dán ảnh
  const zone = e => [...(e.dataTransfer ? e.dataTransfer.types : [])].includes('Files') && e.target.closest ? e.target.closest('[data-drop]') : null; let over = null;
  const mark = z => { if (over !== z) { if (over) over.classList.remove('over'); over = z; if (z) z.classList.add('over'); } };
  document.addEventListener('dragover', e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); const z = zone(e); e.dataTransfer.dropEffect = z && !S.ro ? 'copy' : 'none'; mark(S.ro ? null : z); });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) mark(null); });
  document.addEventListener('drop', e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); const z = zone(e), f = [...e.dataTransfer.files]; mark(null); if (!z || S.ro || !f.length) return; if (z.closest('#dlg')) dlgPhotos(f, z.dataset.drop === 'dlg' ? undefined : z.dataset.drop); else quickPhotos(z.dataset.drop, f); });
  document.addEventListener('paste', e => { if (e.target.matches?.('input,textarea') && [...(e.clipboardData?.types || [])].includes('text/plain')) return; const f = [...(e.clipboardData?.files || [])].filter(x => /^image\//.test(x.type)); if (S.dlg && f.length) { e.preventDefault(); dlgPhotos(f, S.dlg.kind === 'goc' ? undefined : 'cover'); } });
  $('#q').addEventListener('keydown', e => { const b = $$('#sug button'); if (e.key === 'Escape') $('#sug').hidden = true; if (!b.length || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length; b.forEach((x, i) => x.classList.toggle('on', i === on)); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'p-add') { e.preventDefault(); ACT.addc(); } if (S.vw && !$('#dlg').open && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); vgo(e.key === 'ArrowRight' ? 1 : -1); } });
  let tx = null; $('#vw').addEventListener('touchstart', e => { tx = e.target.closest('.pic') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  $('#vw').addEventListener('touchend', e => { if (!tx) return; const dx = e.changedTouches[0].clientX - tx[0], dy = e.changedTouches[0].clientY - tx[1]; tx = null; if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) vgo(dx < 0 ? 1 : -1); }, { passive: true });
  addEventListener('hashchange', () => route());

  // ---------- khởi động ----------
  const note = m => { const n = $('#sync'); n.textContent = m || ''; n.hidden = !m; };
  const goodItem = p => p && typeof p.c === 'string' && typeof (p.n ??= '') === 'string' && Array.isArray(p.k) && p.k.length && p.k.every(k => k && typeof k.n === 'string');
  function useLocal(msg) { S.mode = 'local'; for (const [k, v] of Object.entries(local.read('wa-shots'))) if (goodItem(v)) S.items.set(k, v); for (const [k, v] of Object.entries(local.read('wa-angles'))) ANGLES.set(k, v); for (const [k, v] of Object.entries(local.read('wa-types'))) TDOC.set(k, v); registerTypes([...TDOC.values()]); ver++; note(msg); route(1); if (S.dlg) renderDlg(); }
  // Bản mới nhất nhận từ máy chủ, dùng để dựng màn hình và để quay về khi lưu hỏng
  const SNAP = { types: [], angles: [], products: [] };
  const waitingDocs = (p, m) => { for (const [k, l] of pend) if (k.startsWith(p)) { const { doc } = l[l.length - 1], id = k.slice(2); if (doc) m.set(id, doc); else m.delete(id); } };
  const LOAD = {
    types() {
      TDOC.clear(); for (const [id, x] of SNAP.types) { const d = structuredClone(x); if (d && d.id === id && /^[a-z0-9]{2,20}$/.test(id) && !['ao', 'quan', 'khac'].includes(id)) TDOC.set(id, { ...d, n: String(d.n || ''), w: [0, 1, 2].includes(d.w) ? d.w : 2 }); }
      waitingDocs('t:', TDOC); registerTypes([...TDOC.values()]); ver++; if (S.view === 'mau') { const m = location.hash.match(/^#mau-(.+)$/); if (m && typeOk(TYPE[m[1]])) S.tmpl = m[1]; }
    },
    angles() { ANGLES.clear(); for (const [id, x] of SNAP.angles) { const d = structuredClone(x); if (d && typeof d.id === 'string' && /^[A-Z]{1,3}\d{2,3}$/.test(d.id) && (!d.neu || GRPS[d.grp]) && id === angleKey(d.sc, d.id)) ANGLES.set(id, d); } waitingDocs('a:', ANGLES); ver++; },
    products() {
      const m = new Map(SNAP.products.map(([id, x]) => [id, structuredClone(x)]).filter(([, p]) => goodItem(p))); for (const p of m.values()) { delete p.ghost; delete p.guess; }
      for (const c of fresh) { const mine = S.items.get(c), got = m.get(c); if (mine && !got) m.set(c, mine); else if (mine) { got.shots = { ...got.shots, ...mine.shots }; for (const k of ['mau', 'main']) if (!got[k] && mine[k]) got[k] = mine[k]; } } // mã vừa tạo: giữ tick đang chờ lưu
      for (const [c, l] of pend) if (c[1] !== ':') for (const d of l) {
        if (d.gone) { if (!fresh.has(c)) m.delete(c); continue; }
        const p = m.get(c), { shots, ...rest } = d; if (p) { Object.assign(p, structuredClone(rest)); if (shots) p.shots = { ...p.shots, ...shots }; }
      }
      S.items = m;
    },
  };
  function resync() { for (const k in LOAD) LOAD[k](); refreshAll(); }
  async function connect() {
    if (!window.claude || !claude.use) return useLocal('Đang lưu trên trình duyệt này, chưa dùng chung được với máy khác.');
    claude.use('sample').then(async s => { if (!s) return; sample = s; try { canSearch = !!(await s.limits()).webSearch; } catch { } if (S.dlg && S.dlg.fresh) renderDlg(); });
    claude.use('assets').then(a => { assets = a; if (S.dlg) renderDlg(); if (a && S.view === 'mau') keepFocus(renderMau); });
    claude.use('user').then(async u => {
      if (!u) return; user = u; try { S.me = await u.id() || ''; } catch { }
      try { if (await u.can('data.write') === false) { S.ro = true; note(claude.viewNote || 'Bạn đang ở chế độ xem. Nhờ chủ trang cấp quyền Editor để tick, thêm ảnh và sửa góc chụp.'); refreshAll(); } } catch { } showNames();
    });
    const slow = setTimeout(() => note('Dữ liệu mở chậm hơn bình thường. Trang vẫn đang thử kết nối.'), 10000), got = await claude.use('db');
    if (!got) { clearTimeout(slow); return useLocal('Chưa đăng nhập hoặc không mở được dữ liệu chung. Dấu tick chỉ lưu trên trình duyệt này.'); }
    db = got;
    const take = (name, after) => snap => { SNAP[name] = snap.docs.map(x => [x.id, x.data()]); LOAD[name](); if (after) after(snap); else refresh(); };
    db.collection('types').onSnapshot(take('types'), () => { });
    db.collection('angles').onSnapshot(take('angles'), () => { });
    db.collection('products').onSnapshot(take('products', snap => {
      const firstOk = !snap.metadata.fromCache && S.mode === 'wait'; if (!snap.metadata.fromCache) { clearTimeout(slow); if (!S.ro) note(''); S.mode = 'db'; }
      refresh(); if (firstOk && S.dlg) renderDlg();
    }), () => { clearTimeout(slow); note('Mất kết nối dữ liệu. Tải lại trang để tiếp tục.'); S.mode = 'wait'; });
  }
  const hot = window.claude && claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ cur: S.cur, color: S.color, tmpl: S.tmpl, flt: S.flt, dlg: S.dlg, vw: S.vw }));
  const start = (d = {}) => {
    S.color = d.color || null; S.cur = d.cur || null; if (d.flt) S.flt = d.flt; if (d.tmpl) S.tmpl = d.tmpl; route(1);
    fetch('catalog.json').then(r => r.json()).then(j => { S.cat = j; refreshAll(); if (d.vw && S.view === 'sp' && ctx()) { S.vw = d.vw; $('#vw').showModal(); renderVw(); } }).catch(() => toast('Không tải được danh mục mã, vẫn thêm tay được.'));
    connect(); if (d.dlg && (d.dlg.kind !== 'goc' || TYPE[d.dlg.tid]) && (d.dlg.kind !== 'sp' || TYPE[d.dlg.t])) { S.dlg = d.dlg; renderDlg(); dlg.showModal(); }
  };
  hot && hot.ready ? hot.ready(start) : start((hot && hot.data) || {});
}
