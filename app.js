{
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const SITE = 'https://wolfactive.vn', DATA_DAY = '30/12/2026', CDN = 'https://bizweb.dktcdn.net/100/572/250/products/';
  const LABEL = { done: 'Đã chụp', redo: 'Chụp lại', skip: 'Bỏ qua' }, CLIP = { done: 'Đã quay', redo: 'Cần quay lại', skip: 'Bỏ qua' };
  const VIEWS = ['sp', 'mau', 'quy-uoc', 'quan-ly'];
  const SEX = ['Nam', 'Nữ', 'Phụ kiện'];
  // dlg: hộp thoại đang mở {kind: 'sp' | 'goc' | 'loai', ...}; vw: đang xem từng tấm; lb: đang xem full ảnh; clip: 1 là checklist quay; sex: tab Nam 0, Nữ 1, Phụ kiện 2; drag: loại đồ đang kéo
  const S = { view: 'mau', cur: null, color: null, tmpl: '', clip: 0, mode: 'wait', items: new Map(), cat: [], me: '', ro: false, urls: {}, up: 0, flt: 'all', sex: '0', dlg: null, vw: null, lb: null, drag: null, openMa: 0, k: 1, team: null, busy: false };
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
  const write = (code, fn, fail, again, data, taken) => { let base = srv(code); const off = data ? hold(code, data) : () => { };
    queue[code] = (queue[code] || Promise.resolve()).then(() => { base = srv(code); return fn(); }).catch(async e => { if (e && e.code !== 'unavailable') throw e; await new Promise(r => setTimeout(r, 700 + Math.random() * 600)); return fn(); }).then(() => { off(); if (again) failed.delete(code); if (data && code[1] === ':') { const c = code[0] === 'a' ? 'angles' : 'types', now = (SNAP[c].find(e => e[0] === code.slice(2)) || [])[1]; if (now && data.doc && JSON.stringify(now) !== JSON.stringify(data.doc)) { LOAD[c](); refreshAll(); } } }, e => {
      off(); if (e && e.code === 'taken' && taken) { resync(); return taken(); } if (fail) fail(); resync(); const full = e && e.code === 'quota_exceeded', now = Date.now();
      if (again && !S.ro && !full && !(e && e.code === 'not_allowed')) failed.set(code, [now, () => base && srv(code) !== base || !base && code[1] === ':' && srv(code) ? toast('Người khác vừa sửa mục này nên không lưu lại đè lên. Mở lại để xem bản mới.') : again()]); for (const [k, [t]] of failed) if (now - t > 12000) failed.delete(k);
      toast(S.ro || e && e.code === 'not_allowed' ? 'Không lưu được: tài khoản này chưa có quyền sửa.' : full ? 'Không lưu được: bộ nhớ của trang đã đầy.' : `Chưa lưu được thay đổi vừa rồi. Kiểm tra mạng rồi ${failed.size ? 'thử lại' : 'bấm lại'}.`, failed.size ? 'Thử lại' : '', () => { const l = [...failed.values()]; failed.clear(); l.forEach(([, f]) => f()); refreshAll(); });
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
  const dropItem = code => { const it = S.items.get(code); if (it) sweep([it.img, ...it.k.map(k => k.i)]); S.items.delete(code); fresh.delete(code); if (db) write(code, () => db.doc('products/' + code).delete(), null, () => dropItem(code), { gone: 1 }); else local.save(); };
  // Hai người cùng sửa một góc hay một loại đồ: chỉ áp phần mình vừa đổi lên bản mới nhất. was: bản lúc bắt đầu sửa, mine: bản của mình, now: bản trên máy chủ
  const same = (x, y) => JSON.stringify(x ?? '') === JSON.stringify(y ?? '');
  const mixImgs = (was, mine, now) => { const add = mine.filter(x => !was.includes(x)), del = was.filter(x => !mine.includes(x)), l = now.filter(x => !del.includes(x)); return add.length || del.length ? [...add.filter(x => !l.includes(x)), ...l] : [...mine.filter(x => l.includes(x)), ...l.filter(x => !mine.includes(x))]; };
  function mix(was, mine, now) {
    const o = { ...now }, b = was || {}; for (const k of new Set([...Object.keys(b), ...Object.keys(mine)])) if (k === 'imgs' ? Array.isArray(mine.imgs) : !same(b[k], mine[k])) {
      if (k === 'imgs') { const t = TYPE[mine.sc], w = t && ANGLES.get(angleKey(wideOf(t.id), mine.id)), own = b.imgs || w && w.imgs || (t && (baseOf(demoOf(t.id), '', true, isClip(mine.id)).find(x => x.id === mine.id) || {}).imgs) || []; o.imgs = mixImgs(own, mine.imgs, now.imgs || own); } else if (mine[k] === undefined) delete o[k]; else o[k] = mine[k];
    } return o;
  }
  const putDoc = (c, id, doc, taken) => { const ref = db.doc(c + '/' + id); if (!doc) return () => ref.delete(); if (!ref.put) return () => ref.set(doc); const x = (SNAP[c].find(e => e[0] === id) || [])[1], was = x ? structuredClone(x) : null, rev = ref.rev(); return () => ref.put(doc, rev, now => { if (!now || now.at === doc.at && now.by === doc.by) return doc; if (taken) throw { code: 'taken' }; return mix(was, doc, now); }); };
  const setAngle = (key, doc, taken) => { const run = db && putDoc('angles', key, doc, taken); if (doc) ANGLES.set(key, doc); else ANGLES.delete(key); ver++; if (db) write('a:' + key, run, null, () => setAngle(key, doc, taken), { doc }, taken); else local.save(); };
  const setType = (id, doc) => { const run = db && putDoc('types', id, doc); if (doc) TDOC.set(id, doc); else TDOC.delete(id); registerTypes([...TDOC.values()]); ver++; if (db) write('t:' + id, run, null, () => { setType(id, doc); if (S.at === pre() + id) S.tmpl = id; }, { doc }); else local.save(); };
  const waiting = () => { if (S.mode !== 'wait') return false; toast('Đang kết nối dữ liệu, chờ một chút rồi bấm lại.'); return true; };

  // ---------- tiện ích ----------
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const norm = raw => { const s = raw.trim().toUpperCase().replace(/\s+/g, ''), m = s.match(/^W?0*(\d{1,4})[A-Z]?$/); return m ? 'W' + m[1].padStart(2, '0') : /^V\d$/.test(s) ? s : null; };
  const codeOf = raw => norm(raw) || slug(raw).slice(0, 14);
  const colorsOf = p => { const seen = new Set(); return p.k.map(k => { const b = slug(k.n) || 'MAU'; let s = b; for (let i = 2; seen.has(s); i++) s = b + i; seen.add(s); return { ...k, slug: s }; }); };
  const mainOf = (p, cs) => (cs.find(c => c.slug === p.main) || cs[0]).slug;
  const val = (p, c, s) => { const v = (p.shots || {})[c.slug + '_' + s.id]; return typeof v === 'string' && Object.hasOwn(LABEL, v) ? v : ''; };
  const lab = v => (S.clip ? CLIP : LABEL)[v] || '', unit = () => S.clip ? 'cảnh' : 'tấm', pre = () => S.clip ? 'quay-' : 'mau-', sp = () => S.clip ? 'spq-' : 'sp-';
  const stat = (p, c, main, clip = S.clip) => { const l = shotsFor(p, c.n, c.slug === main, false, !!clip); return { ok: l.filter(s => /done|skip/.test(val(p, c, s))).length, all: l.length }; };
  const total = (p, clip = S.clip) => { const cs = colorsOf(p), m = mainOf(p, cs); return cs.reduce((a, c) => { const s = stat(p, c, m, clip); return { ok: a.ok + s.ok, all: a.all + s.all }; }, { ok: 0, all: 0 }); };
  const tipFor = n => /neon|cam(?!o)|đỏ|hồng/i.test(n) ? 'Màu gắt dễ cháy: giảm sáng khoảng 1/3 khẩu và kiểm tra kênh màu đỏ, xanh trên máy.' : /trắng|be\b|pastel/i.test(n) ? 'Đồ sáng dễ chìm vào nền trắng: đặt hai tấm đen sát hai bên khung để có viền, giảm đèn nền một khẩu.' : /đen|navy|navi|than|đậm/i.test(n) ? 'Đồ tối dễ mất chi tiết: tăng sáng khoảng 2/3 khẩu, thêm một đèn viền phía sau.' : '';
  const topDlg = () => ['#lb', '#tm-box', '#dlg', '#vw'].map(s => $(s)).find(d => d && d.open) || document.body;
  let tt; function toast(msg, act, fn) { const t = $('#toast'), host = topDlg(); if (t.parentNode !== host) host.append(t); t.textContent = msg; if (act) { const b = document.createElement('button'); b.textContent = act; b.onclick = () => { t.hidden = true; fn(); }; t.append(b); } t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, act ? 9000 : 4200); }
  async function copy(text, msg) { try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast('Trình duyệt không cho sao chép. Hãy bôi đen để chép.'); } }
  const keepFocus = fn => {
    const el = document.activeElement, k = el && (el.id ? '#' + el.id : el.dataset && el.dataset.k ? `[data-k="${el.dataset.k}"]` : ''), txt = el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && /^(text|textarea)$/.test(el.type) ? [el.value, el.selectionStart, el.selectionEnd] : null;
    fn(); const e = k && $(k); if (!e) return;
    if (e !== document.activeElement) e.focus({ preventScroll: true });
    if (txt && e.tagName === el.tagName) { if (e.value !== txt[0]) e.value = txt[0]; try { e.setSelectionRange(txt[1], txt[2]); } catch { } }
  };
  let mauT = 0; const saveMau = (code, v) => { clearTimeout(mauT); const p = product(code); if (!p) return; v = v.trim().slice(0, 120); if ((p.mau || '') === v) return; const it = S.items.get(code); if (it) { it.mau = v; sigNow = sig(); patchItem(code, { mau: v }); } else saveItem(solid({ ...p, mau: v })); };
  const typeOk = t => t && !t.off;
  const typesOf = w => TYPES.filter(t => typeOk(t) && (t.w || 0) === w).sort((a, b) => a.o - b.o);
  const low = tid => TYPE[tid].custom ? fullName(TYPE[tid]) : fullName(TYPE[tid]).toLowerCase(); // tên team tự đặt thì giữ nguyên chữ hoa
  const featName = id => (Object.values(FEATS).flat().find(f => f[0] === id) || [])[1] || '';
  const allFeats = t => t.p === 1 ? FEATS[1].map(f => f[0]) : t.p === 2 ? [] : ['phanQuang', ...(/^(jacket|polo)$/.test(t.kind) ? ['khoa'] : [])];
  const demoOf = tid => ({ t: tid, f: allFeats(TYPE[tid]) });
  const allName = tid => ['mọi loại áo', 'mọi loại quần, váy', 'mọi loại phụ kiện'][TYPE[tid].p];
  const day = ms => { const d = new Date(ms); return `${d.getDate()}/${d.getMonth() + 1}`; };

  // ---------- ảnh ----------
  // Mã ảnh "s:tên" là ảnh mẫu có sẵn trong thư mục s/, còn lại là ảnh team tải lên
  // Ảnh có sẵn nằm trong tấm ghép: pic trả "s:tên" hoặc "p:tên", img() cắt đúng ô bằng background-position
  const CELL = {}; for (const k in ATLAS) ATLAS[k].names.forEach((n, i) => { const g = ATLAS[k].n, j = i % (g * g); CELL[k + ':' + n] = { f: `a/${k}${Math.floor(i / (g * g))}.webp`, g, x: j % g, y: Math.floor(j / g) }; });
  const src = id => /^[sp]:/.test(id) ? id : S.urls[id] || (window.claude && claude.photo ? claude.photo(id) : '/_blob/' + id);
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
        const lo = Math.min(bm.width, bm.height), hi = Math.max(bm.width, bm.height), k = Math.min(1, Math.max(2000 / hi, 1000 / lo), 12000 / hi, Math.sqrt(12e6 / (lo * hi))), c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height);
        let b; for (const q of [.86, .7, .5]) { b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', q)); if (b && b.size < 4.8e6) break; } /* kho nhận tối đa 5 MB một ảnh */ const r = await assets.upload(b); S.urls[r.id] = r.url; ids.push(r.id);
      } catch (e) { err = e && e.code === 'unsupported_type' && e.message ? e.message : `Chưa tải được ${f.name || 'ảnh'} lên. Thử lại, hoặc kiểm tra quyền sửa của tài khoản này.`; }
    }
    sweep(ids); return { ids, err }; // chưa lưu vào đâu thì một ngày sau tự dọn
  }
  const FILE = 'type="file" accept="image/jpeg,image/png,image/webp"';
  // Ảnh team tải lên mà một ngày sau không còn chỗ nào dùng thì xoá hẳn khỏi kho. Để lâu như vậy để Hoàn tác, form đang mở hay người khác khôi phục đều còn ảnh
  const BIN = 'wa-don', KEEP = window.WA_KEEP || 864e5, bin = f => { let o = {}; try { o = JSON.parse(localStorage.getItem(BIN) || '{}'); f(o); localStorage.setItem(BIN, JSON.stringify(o)); } catch { } return o; };
  const sweep = ids => { ids = ids.filter(x => okImg(x) && !x.startsWith('s:')); if (ids.length && db) bin(o => ids.forEach(x => o[x] = Date.now())); };
  function empty() {
    const all = bin(() => { }), due = Object.keys(all).filter(x => Date.now() - all[x] > KEEP), ok = () => S.mode === 'db' && !S.ro && assets && assets.remove && !pend.size && !S.up && !quick; if (!due.length || !ok()) return;
    const free = l => { const used = JSON.stringify([SNAP, [...ANGLES.values()], [...TDOC.values()], [...S.items.values()], S.dlg]); return l.filter(x => !used.includes(x)); }, gone = free(due); bin(o => due.forEach(x => { if (!gone.includes(x)) delete o[x]; }));
    if (gone.length) setTimeout(() => { if (!ok()) return; const l = free(gone); if (!l.length) return; bin(o => l.forEach(x => delete o[x])); assets.remove(l).catch(() => bin(o => l.forEach(x => o[x] = Date.now()))); }, Math.min(60000, KEEP)); // xem lại lần nữa cho chắc
  }
  const noUp = () => { toast('Đăng nhập bằng tài khoản đã được duyệt thì mới tải ảnh lên được.'); };

  // ---------- sản phẩm ----------
  const known = p => TYPE[p.t] ? p : { ...p, t: 'tn' }; // loại đồ chưa tải xong hoặc đã mất
  const list = () => [...S.items.values()].map(known).sort((a, b) => (b.at || 0) - (a.at || 0));
  const fromCat = x => ({ c: x.c, n: x.n, t: x.t, k: x.k.map(([s, n]) => ({ s, n })), f: [...x.f], u: x.u, main: '', mau: '', shots: {}, ghost: 1, guess: x.g || 0 });
  const product = code => { const p = S.items.get(code); if (p) return known(p); const x = catOf(code); return x ? fromCat(x) : null; };
  const solid = ({ ghost, guess, ...p }) => ({ ...p, at: p.at || Date.now() });
  const pdCard = p => { const on = S.items.has(p.c), a = on && total(p, 0), b = on && total(p, 1), pc = t => 100 * t.ok / Math.max(1, t.all); return `<div class="pd"><button class="go" data-go="${sp()}${esc(p.c)}" data-k="pd-${esc(p.c)}"><span class="im">${img(coverPic(p), '')}${on ? '<span class="tag">Đang làm</span>' : ''}</span><b>${esc(p.c)}</b><span class="nm">${esc(p.n)}</span><small>${on ? `Chụp ${a.ok}/${a.all} tấm, quay ${b.ok}/${b.all} cảnh` : `${p.k.length} màu`}</small>${on ? `<span class="pg"><i style="width:${pc(S.clip ? b : a)}%"></i></span>` : ''}</button>${zm(coverPic(p), `${p.c} ${p.n}`)}</div>`; };
  const ICON = { zoom: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21M10.5 8v5M8 10.5h5', cam: 'M4 7h3l2-2.5h6L17 7h3v12H4zM12 10v6M9 13h6', pen: 'M5 19l.8-4L16 4.8a1.8 1.8 0 0 1 2.6 0l.6.6a1.8 1.8 0 0 1 0 2.6L9 18.2z M14 7l3 3', bin: 'M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7M10.5 10.5v5.5M13.5 10.5v5.5' };
  const ico = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  const zm = (u, cap) => u ? `<button class="zm" data-a="zoom" data-u="${esc(u)}" data-cap="${esc(cap)}" title="Xem full ảnh" aria-label="Xem full ảnh ${esc(cap)}">${ico('zoom')}</button>` : '';
  const sizeCtl = () => `<div class="size" role="group" aria-label="Cỡ ảnh"><button data-a="size" data-d="-1" data-k="sz-a" aria-label="Thu nhỏ ảnh">−</button><input type="range" data-k="sz-r" min="0.55" max="2.4" step="0.05" value="${S.k}" aria-label="Cỡ ảnh"><button data-a="size" data-d="1" data-k="sz-b" aria-label="Phóng to ảnh">+</button></div>`;
  const setSize = v => { S.k = Math.round(Math.min(2.4, Math.max(.55, v || 1)) * 100) / 100; document.documentElement.style.setProperty('--k', S.k); $$('.size input').forEach(e => e.value = S.k); try { localStorage.setItem('wa-co-anh', S.k); } catch { } arrows(); };

  // ---------- trang một mã ----------
  const CK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const HINT = { A: 'Nền trắng, không lấy mặt, giữ giống nhau giữa các mã', CT: 'Chừa trống một góc để chèn chữ', V: 'Nền trắng, được lấy mặt', O: 'Chỉ chụp ở màu chính', QM: 'Chỉ quay ở màu chính. Ba giây đầu quyết định người ta có xem tiếp không', QT: 'Nền trắng, máy dọc 9:16', QC: 'Mỗi cảnh một chi tiết, quay cận', QV: 'Quay 100 hình/giây để chiếu chậm được', QO: 'Chỉ quay ở màu chính' };
  const hint = (g, tid) => { const p = TYPE[tid].p; return g === 'A' ? ['Nền trắng, áo phải lấy cả mặt, giữ giống nhau giữa các mã', HINT.A, 'Nền trắng, chụp rời, giữ giống nhau giữa các mã'][p] : g === 'QT' && !p ? HINT.QT + ', áo phải lấy cả mặt' : HINT[g]; };
  const imBox = s => { const im = imgsOf(s); return im.length ? img(src(im[0]), 'Ảnh mẫu: ' + s.n) : '<span>Chưa có ảnh mẫu</span>'; };
  function shotTile(p, s, c, web) {
    const v = val(p, c, s);
    return `<article class="shot" data-id="${esc(s.id)}" data-s="${v}"><button class="im" data-a="view" data-id="${esc(s.id)}" data-k="vw-${esc(s.id)}" aria-label="Xem cách ${S.clip ? 'quay' : 'chụp'} ${esc(s.n)}">${imBox(s)}</button>
      <span class="lb" ${/redo|skip/.test(v) ? '' : 'hidden'}></span>${S.ro ? '' : `<button class="ck" data-a="tick" data-id="${esc(s.id)}" data-to="done" data-k="ck-${esc(s.id)}" aria-pressed="${v === 'done'}" aria-label="${S.clip ? CLIP.done : LABEL.done} ${esc(s.n)}">${CK}</button>`}
      <h4>${esc(s.n)}</h4><p class="m">${esc(s.id)}${web ? `, ảnh ${web} trên web` : ''}</p></article>`;
  }
  const ctx = () => { const p = product(S.cur); if (!p) return null; const cs = colorsOf(p), main = mainOf(p, cs); if (!cs.some(c => c.slug === S.color)) S.color = main; const c = cs.find(x => x.slug === S.color), isMain = c.slug === main; return { p, cs, main, c, isMain, shots: shotsFor(p, c.n, isMain, false, !!S.clip) }; };
  function renderSp() {
    const x = ctx(), el = $('#v-sp'); if (!x) { el.innerHTML = S.cat.length ? `<h2>Không có mã ${esc(S.cur || '')}</h2><p class="tip" style="margin:8px 0 20px">Mã này chưa có trong dữ liệu ngày ${DATA_DAY}.</p><div class="row">${S.ro ? '' : `<button class="pri" data-a="newsp" data-c="${esc(S.cur || '')}">Thêm ${esc(S.cur || 'sản phẩm')}</button>`}<button ${S.ro ? 'class="pri"' : ''} data-go="${S.clip ? 'quay' : 'mau'}">Về danh sách</button></div>` : ''; sigNow = ''; return; }
    const { p, cs, main, c, isMain, shots } = x, web = S.clip ? [] : webOrder(p, shots, isMain), pic = colorPic(p, c) || (isMain ? coverPic(p) : '') || coverPic(p);
    const files = [...cs].sort((a, b) => (b.slug === main) - (a.slug === main)).flatMap(k => { const m = k.slug === main, sh = shotsFor(p, k.n, m); return webOrder(p, sh, m).map(id => fileName(p.c, k.slug, id)); });
    const mc = cs.find(k => k.slug === main), over = webOrder(p, shotsFor(p, mc.n, true), true).length - WEB_MAX;
    el.innerHTML = `<div class="top"><button class="lk" data-go="${pre()}${esc(p.t)}" data-k="back">← ${esc(fullName(TYPE[p.t]))}</button><div class="tabs sm" role="group" aria-label="Checklist">${['Chụp', 'Quay'].map((n, i) => `<button data-a="clip" data-v="${i}" data-k="clip-${i}" aria-pressed="${S.clip === i}">${n}</button>`).join('')}</div>${sizeCtl()}</div>
      <div class="pdp"><aside class="side"><button class="big" data-a="bigpic" data-k="bigpic" aria-label="Xem full ảnh ${esc(p.c)} màu ${esc(c.n)}">${img(pic, p.n + ' màu ' + c.n, 0)}</button>
      <div class="ttl"><span class="code${p.c.length > 6 ? ' lg' : ''}">${esc(p.c)}</span><h2>${esc(p.n)}</h2><p class="st1">${esc(fullName(TYPE[p.t]))}</p><button class="pri" data-a="start" data-k="start" id="go"></button></div>
      <div><div class="sw" role="group" aria-label="Màu">${cs.map(k => { const u = colorPic(p, k), t = stat(p, k, main); return `<button data-a="color" data-c="${k.slug}" data-k="col-${k.slug}" class="${t.all && t.ok === t.all ? 'ok' : ''}" aria-pressed="${k.slug === c.slug}" title="${esc(k.n)}" aria-label="Màu ${esc(k.n)}">${u ? img(u) : `<span class="hx" style="background:${hexOf(k.n)}"></span>`}</button>`; }).join('')}</div>
      <p><b style="font-weight:600">${esc(c.n)}</b>${isMain ? ', màu chính' : ''}${isMain || S.ro ? '' : ` <button class="lk" style="min-height:32px" data-a="main" data-k="main">Đặt làm màu chính</button>`}</p>
      <span class="pg"><i id="bar"></i></span><p class="st1" id="sum"></p>
      <div class="row">${S.ro ? '' : '<button class="lk" data-a="editsp" data-k="editsp">Sửa sản phẩm</button>'}<button class="lk" data-a="totype" data-k="totype">${S.ro ? 'Xem' : 'Sửa'} ${S.clip ? 'cảnh quay' : 'góc chụp'}</button>${p.u && /^\/[\w\-/]*$/.test(p.u) ? `<a class="lk" href="${SITE}${esc(p.u)}" target="_blank" rel="noopener">Xem trên web</a>` : ''}${S.ro ? '' : '<button class="lk" data-a="del" data-k="del" hidden>Xoá</button>'}</div>
      ${tipFor(c.n) ? `<p class="tip" style="margin-top:14px;font-size:15px">${esc(tipFor(c.n))}</p>` : ''}
      <label class="f" style="margin-top:18px">Người mẫu<input id="mau" data-c="${esc(p.c)}" type="text" ${S.ro ? 'readonly' : ''} value="${esc(p.mau || '')}" placeholder="1m65, 52 kg, size M"></label></div></aside>
      <div><div class="stick"><b id="cnt"></b><div class="row" role="group" aria-label="Lọc">${[['all', 'Tất cả'], ['todo', 'Còn thiếu'], ['redo', lab('redo')]].map(([k, n]) => `<button class="pill" data-a="flt" data-f="${k}" data-n="${n}" data-k="flt-${k}"></button>`).join('')}</div></div>
      ${Object.entries(S.clip ? VGRPS : GRPS).map(([g, n]) => { const l = shots.filter(s => s.grp === g); return l.length ? `<section class="g"><div class="hd"><div><h3>${n}</h3><p>${hint(g, p.t)}</p></div></div><div class="shots">${l.map(s => shotTile(p, s, c, web.indexOf(s.id) + 1)).join('')}</div></section>` : ''; }).join('')}
      ${shots.length ? '' : `<p class="nil">${S.clip && !isMain ? 'Màu này không cần quay thêm.' : `Loại đồ này chưa có ${S.clip ? 'cảnh quay' : 'góc chụp'} nào.`}</p>`}<p class="nil" id="nil" hidden></p>
      ${S.clip ? '' : `<details><summary>Tên file đưa lên web, ${files.length} ảnh theo thứ tự</summary>${over > 0 ? `<p class="note">Màu chính đang có ${WEB_MAX + over} ảnh lên web, nhiều hơn mức ${WEB_MAX}. Bỏ chọn bớt ở mục Góc chụp.</p>` : ''}<ol class="files" style="margin-top:10px">${files.map((f, i) => `<li><b>${i + 1}</b><code>${esc(f)}</code></li>`).join('')}</ol><button data-a="copyall" data-k="copyall">Chép cả danh sách</button></details>`}</div></div>`;
    el.dataset.files = files.join('\n'); sigNow = sig(); paint();
  }
  const sig = () => JSON.stringify([ver, S.ro, S.clip, S.cur, S.color, S.cat.length, { ...product(S.cur), shots: 0, at: 0 }]);
  const shown = v => S.flt === 'all' || (S.flt === 'redo' ? v === 'redo' : v !== 'done' && v !== 'skip');
  function paint() {
    const x = ctx(); if (!x || !$('#cnt')) return; const { p, cs, main, c, shots } = x, vs = shots.map(s => val(p, c, s)), left = vs.filter(v => v !== 'done' && v !== 'skip').length, redo = vs.filter(v => v === 'redo').length, all = vs.length, t = total(p);
    for (const a of $$('#v-sp .shot')) { const s = shots.find(k => k.id === a.dataset.id); if (!s) continue; const v = val(p, c, s); a.dataset.s = v; a.hidden = !shown(v); const l = a.querySelector('.lb'); l.hidden = !/redo|skip/.test(v); l.className = 'lb ' + v; l.textContent = lab(v); const b = a.querySelector('.ck'); if (b) b.setAttribute('aria-pressed', v === 'done'); }
    for (const g of $$('#v-sp .g')) g.hidden = !g.querySelector('.shot:not([hidden])');
    for (const b of $$('#v-sp [data-a=flt]')) { b.textContent = `${b.dataset.n} ${{ all, todo: left, redo }[b.dataset.f]}`; b.setAttribute('aria-pressed', b.dataset.f === S.flt); }
    for (const b of $$('.sw button')) { const k = cs.find(q => q.slug === b.dataset.c); if (k) { const q = stat(p, k, main); b.classList.toggle('ok', q.all > 0 && q.ok === q.all); } }
    const word = unit(); $('#cnt').textContent = `${c.n}: ${all - left} trên ${all} ${word}`; $('#bar').style.width = 100 * t.ok / Math.max(1, t.all) + '%'; $('#sum').textContent = `Cả ${cs.length} màu: xong ${t.ok} trên ${t.all} ${word}`;
    $('#go').textContent = !left ? `Xem lại các ${word}` : left === all ? `Bắt đầu ${S.clip ? 'quay' : 'chụp'}` : `${S.clip ? 'Quay' : 'Chụp'} tiếp ${left} ${word}`; $('#go').hidden = !all; const dl = $('#v-sp [data-k=del]'); if (dl) dl.hidden = !S.items.has(p.c);
    const e = $('#nil'); e.hidden = !all || vs.some(shown); e.textContent = S.flt === 'redo' ? `Không có ${word} nào cần ${S.clip ? 'quay' : 'chụp'} lại.` : `Màu này đã ${S.clip ? 'quay' : 'chụp'} đủ.`;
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
    keepFocus(() => { $('#vwc').innerHTML = `<div class="v"><div class="pic"><button class="x" data-a="vclose" data-k="vclose">Đóng</button>${im.length ? `<button class="zi" data-a="vzoom" data-k="vzoom" aria-label="Xem full ảnh mẫu ${esc(s.n)}">${img(src(im[k]), 'Ảnh mẫu: ' + s.n, 0)}</button>` : '<p class="tip">Chưa có ảnh mẫu, làm theo hướng dẫn</p>'}${S.clip && im.length && im.every(x => x.startsWith('s:')) ? '<span class="nr">Ảnh để hình dung khung hình. Quay theo hướng dẫn.</span>' : nearOnly(s) === 1 ? '<span class="nr">Ảnh chỉ gần đúng góc. Làm theo hướng dẫn.</span>' : ''}${im.length > 1 ? `<div class="th">${im.map((u, j) => `<button data-a="vpic" data-i="${j}" data-k="vpic-${j}" aria-pressed="${j === k}" aria-label="Ảnh mẫu ${j + 1}">${img(src(u))}</button>`).join('')}</div>` : ''}</div>
      <div class="info"><div class="body"><div class="cnt"><span>${esc(p.c)} ${esc(c.n)}, ${unit()} ${i + 1} trên ${shots.length}</span><span class="nv"><button data-a="vgo" data-d="-1" data-k="vprev" aria-label="Trước" ${i ? '' : 'disabled'}>←</button><button data-a="vgo" data-d="1" data-k="vnext" aria-label="Sau" ${i < shots.length - 1 ? '' : 'disabled'}>→</button></span></div>
        <h2>${esc(s.n)}</h2>${s.see ? `<p class="must"><span>Phải thấy</span>${esc(s.see)}</p>` : ''}<dl>${GUIDE().map(([k, n]) => k === 'see' ? '' : row(n, k === 'so' ? s.so || SET[s.set] : s[k])).join('')}${linkOf(s) ? `<div><dt>Clip mẫu</dt><dd>${linkOf(s)}</dd></div>` : ''}<div><dt>Tên file</dt><dd><code>${esc(file)}</code> <button class="lk" style="margin-inline-start:10px" data-a="copy" data-t="${esc(file)}" data-k="vcopy">Chép</button></dd></div></dl></div>
        ${S.ro ? '' : `<div class="do">${[['done', 'd', v === 'done' ? lab('done') : S.clip ? 'Quay xong' : 'Chụp xong'], ['redo', 'r', lab('redo')], ['skip', 's', 'Bỏ qua']].map(([to, cl, n]) => `<button class="${cl}" data-a="tick" data-id="${esc(s.id)}" data-to="${to}" data-k="v-${to}" aria-pressed="${v === to}">${n}</button>`).join('')}</div>`}</div></div>`; });
    $('.v .body').scrollTop = top; const n = shots[i + 1] && imgsOf(shots[i + 1])[0]; if (n) new Image().src = CELL[n] ? CELL[n].f : src(n);
  }
  const GUIDE = (clip = S.clip) => clip ? [['see', 'Phải thấy gì trong cảnh'], ['khung', 'Khung hình'], ['may', 'Đặt và chuyển máy'], ['dang', 'Động tác của mẫu'], ['chu', 'Chữ chèn lên video'], ['so', 'Thông số quay']] : [['see', 'Phải thấy gì trong ảnh'], ['khung', 'Khung cắt'], ['may', 'Góc máy'], ['dang', 'Dáng mẫu'], ['chu', 'Chữ chèn lên ảnh'], ['so', 'Thông số máy']];
  const okLink = u => /^https?:\/\/[^\s"'<>]+$/i.test(u || ''), linkOf = s => okLink(s.link) ? `<a class="lk" href="${esc(s.link)}" target="_blank" rel="noopener noreferrer">Xem clip mẫu</a>` : '';
  const openVw = id => { S.vw = { id, pic: 0 }; openTop('#vw'); renderVw(); };
  const vgo = d => { const x = ctx(); if (!x || !S.vw) return; const i = x.shots.findIndex(s => s.id === S.vw.id) + d; if (x.shots[i]) { S.vw = { id: x.shots[i].id, pic: 0 }; renderVw(); } };

  // ---------- xem full ảnh, phóng to nhỏ ----------
  let GOC = null; const goc = () => GOC ||= fetch('goc.json?v=4').then(r => r.json()).catch(() => { GOC = null; return {}; }); // tên ảnh có sẵn -> file gốc đầy đủ trên wolfactive.vn
  const Z = { k: 1, x: 0, y: 0, w: 0, h: 0, W: 0, H: 0, r: 1, at: new Map(), tap: 0 }, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const zput = () => { const mx = Math.max(0, (Z.w * Z.k - Z.W) / 2), my = Math.max(0, (Z.h * Z.k - Z.H) / 2); Z.x = clamp(Z.x, -mx, mx); Z.y = clamp(Z.y, -my, my); $('#lbz').style.transform = `translate(calc(-50% + ${Z.x}px),calc(-50% + ${Z.y}px)) scale(${Z.k})`; $('#lbs').classList.toggle('big', Z.k > 1); const p = $('#lbp'); if (p) p.textContent = Math.round(Z.k * 100) + '%'; };
  const zfit = () => { const s = $('#lbs').getBoundingClientRect(); Z.W = s.width; Z.H = s.height; Z.w = Math.min(Z.W, Z.H * Z.r); Z.h = Z.w / Z.r; $('#lbz').style.width = Z.w + 'px'; $('#lbz').style.height = Z.h + 'px'; zput(); };
  const zoomAt = (k, cx, cy) => { k = clamp(k, .5, 8); const s = $('#lbs').getBoundingClientRect(), dx = (cx ?? s.left + s.width / 2) - s.left - s.width / 2 - Z.x, dy = (cy ?? s.top + s.height / 2) - s.top - s.height / 2 - Z.y, f = k / Z.k; Z.x -= dx * (f - 1); Z.y -= dy * (f - 1); Z.k = k; zput(); };
  const zreset = () => { Z.k = 1; Z.x = Z.y = 0; zput(); };
  function lbLoad(u, alt) {
    const z = $('#lbz'); Z.k = 1; Z.x = Z.y = 0; Z.r = 1; z.innerHTML = img(u, alt, 0) || '<span class="bad">Chưa có ảnh</span>';
    const e = z.querySelector('img'), ok = i => { if (S.lb && S.lb.u === u && i.naturalWidth) { Z.r = i.naturalWidth / i.naturalHeight; zfit(); } };
    if (e) { e.draggable = false; if (e.complete) ok(e); else e.onload = () => ok(e); } zfit();
    if (CELL[u]) goc().then(g => { const f = (g[u[0]] || {})[u.slice(2)]; if (!f) return; const i = new Image(); i.alt = alt; i.draggable = false; i.onload = () => { if (S.lb && S.lb.u === u) { z.replaceChildren(i); ok(i); } }; i.src = CDN + f; });
  }
  // lb.tid: duyệt hết ảnh mẫu của một loại đồ; không có tid thì duyệt danh sách ảnh có sẵn trong lb.list
  const lbItems = b => !b.tid ? b.list : !typeOk(TYPE[b.tid]) ? [] : shotsFor(demoOf(b.tid), '', true, false, !!b.clip).flatMap(x => imgsOf(x).map((im, j, l) => ({ im, u: src(im), id: x.id, j, cap: `${x.id} ${x.n}`, sub: l.length > 1 ? `ảnh ${j + 1} trên ${l.length}` : '' })));
  function renderLb() {
    const b = S.lb; if (!b) return; const l = lbItems(b); if (!l.length) { $('#lb').close(); return b.tid && !typeOk(TYPE[b.tid]) ? toast('Loại đồ này vừa bị xoá.') : undefined; }
    let i = b.i || 0; if (b.tid) { i = l.findIndex(x => x.id === b.id && x.im === b.im); if (i < 0) i = l.findIndex(x => x.id === b.id); if (i < 0) i = Math.min(b.i || 0, l.length - 1); }
    const x = l[i]; Object.assign(b, { i, id: x.id, im: x.im }); if (b.u !== x.u) { b.u = x.u; lbLoad(x.u, x.cap); }
    keepFocus(() => {
      $('#lbt').innerHTML = `<p><b>${esc(x.cap)}</b>${x.sub ? ` <span>${esc(x.sub)}</span>` : ''}</p><button data-a="lbclose" data-k="lbclose">Đóng</button>`;
      $('#lbn').innerHTML = l.length > 1 ? `<button data-a="lbgo" data-d="-1" data-k="lb-p" aria-label="Ảnh trước" ${i ? '' : 'disabled'}>←</button><button data-a="lbgo" data-d="1" data-k="lb-n" aria-label="Ảnh sau" ${i < l.length - 1 ? '' : 'disabled'}>→</button>` : '';
      $('#lbb').innerHTML = `<div class="row"><button data-a="lbz" data-d="-1" data-k="lb-a" aria-label="Thu nhỏ">−</button><output id="lbp">${Math.round(Z.k * 100)}%</output><button data-a="lbz" data-d="1" data-k="lb-b" aria-label="Phóng to">+</button><button data-a="lbz" data-d="0" data-k="lb-0">Vừa khung</button></div>${b.tid && !S.ro ? `<div class="row">${assets ? `<label class="btn">Thêm ảnh<input ${FILE} multiple data-addp="${esc(x.id)}"></label>` : ''}${x.j ? '<button data-a="mainimg" data-k="lb-m">Đặt làm ảnh chính</button>' : ''}<button data-a="lbedit" data-k="lb-e">Sửa ${S.clip ? 'cảnh' : 'góc'}</button><button class="red" data-a="delimg" data-k="lb-x">Xoá ảnh này</button></div>` : ''}`;
    }); const h = $('#lbs').getBoundingClientRect(); if (Math.abs(h.height - Z.H) > 1 || Math.abs(h.width - Z.W) > 1) zfit();
  }
  // Nút lùi, hay vuốt lùi trên điện thoại, đóng ảnh full và khung chụp trước, chưa rời trang
  const openTop = s => { if (!$(s).open) { $(s).showModal(); history.pushState({ lop: s }, '', location.href); } }, leaveTop = s => { if (history.state && history.state.lop === s) history.back(); };
  addEventListener('popstate', () => { const l = history.state && history.state.lop; for (const s of ['#lb', '#vw']) if ($(s).open && l !== s && !(s === '#vw' && l === '#lb')) $(s).close(); });
  const openLb = b => { S.lb = b; Z.open = Date.now(); openTop('#lb'); renderLb(); };
  const lbGo = d => { const b = S.lb; if (!b) return; const l = lbItems(b), x = l[b.i + d]; if (!x) return; b.i += d; b.id = x.id; b.im = x.im; renderLb(); };
  const editImgs = (fn, msg) => { if (waiting()) return; const { tid, id } = S.lb, k = angleKey(tid, id), cur = imgsOf(findShot(tid, id) || {}); applyAngles([[k, { ...(ANGLES.get(k) || { id, sc: tid }), ...who(), imgs: fn(cur) }]], msg); };

  // ---------- góc chụp và cảnh quay: nơi team thêm loại đồ, góc và ảnh ----------
  const maOf = t => { const own = list().filter(p => p.t === t.id); return [...own, ...S.cat.filter(x => x.t === t.id && !S.items.has(x.c)).map(x => product(x.c))]; };
  function renderMau() {
    if (S.drag) { S.late = 1; return; }
    let t = TYPE[S.tmpl]; if (typeOk(t)) S.sex = String(t.w || 0); else t = typesOf(+S.sex)[0]; S.tmpl = t ? t.id : '';
    const clip = !!S.clip, goc = clip ? 'cảnh' : 'góc', l = typesOf(+S.sex), sl = $('.types') && S.shownS === S.sex ? $('.types').scrollLeft : -1;
    const s = t ? shotsFor(demoOf(t.id), '', true, true, clip) : [], on = s.filter(x => !x.off), need = clip ? 0 : on.filter(nearOnly).length, off = s.filter(x => x.off);
    const tile = x => { const d = ANGLES.get(angleKey(t.id, x.id)) || ANGLES.get(angleKey(wideOf(t.id), x.id)), n = imgsOf(x).length, id = esc(x.id), nm = esc(x.n);
      return `<article class="shot${x.off ? ' hid' : ''}" ${x.off ? '' : `data-drop="${id}"`}><button class="im" data-a="full" data-id="${id}" data-k="im-${id}" aria-label="${n ? 'Xem full ảnh' : 'Chưa có ảnh mẫu,'} ${nm}">${imBox(x)}</button>${S.ro || x.off ? '' : `<div class="tl">${assets ? `<label title="Thêm ảnh">${ico('cam')}<input aria-label="Thêm ảnh cho ${nm}" ${FILE} multiple data-addp="${id}"></label>` : ''}<button data-a="editshot" data-id="${id}" data-k="es-${id}" title="Sửa ${goc}" aria-label="Sửa ${goc} ${nm}">${ico('pen')}</button><button data-a="delshot" data-id="${id}" data-k="dl-${id}" title="Xoá ${goc}" aria-label="Xoá ${goc} ${nm}">${ico('bin')}</button></div>`}
        <h4>${nm}</h4><p class="m">${id}${n > 1 ? `, ${n} ảnh` : ''}${x.need ? `. Chỉ hiện khi có ${esc(featName(x.need).toLowerCase())}` : ''}</p>${x.see && clip ? `<p class="m">${esc(x.see)}</p>` : ''}${nearOnly(x) && !x.off && !S.ro && !clip ? `<p class="m need">${nearOnly(x) === 2 ? 'Chưa có ảnh mẫu' : 'Cần ảnh đúng góc hơn'}</p>` : ''}${linkOf(x)}${d && d.at && !moved(d) ? `<p class="m">${d.neu ? 'Thêm' : 'Sửa'} ${day(d.at)}<span data-by="${esc(d.by || '')}"></span></p>` : ''}
        ${x.off && !S.ro ? `<div class="row"><button class="lk" data-a="unhide" data-w="0" data-id="${id}" data-k="uh-${id}">Khôi phục</button>${(ANGLES.get(angleKey(wideOf(t.id), x.id)) || {}).off ? `<button class="lk" data-a="unhide" data-w="1" data-id="${id}" data-k="uw-${id}">Khôi phục ở ${allName(t.id)}</button>` : ''}${x.neu && x.sc === t.id ? `<button class="lk red" data-a="killshot" data-id="${id}" data-k="ks-${id}">Xoá hẳn</button>` : ''}</div>` : ''}</article>`; };
    const ms = t ? maOf(t) : [], run = ms.filter(p => S.items.has(p.c)).length, G = clip ? VGRPS : GRPS;
    $('#v-mau').innerHTML = `<div class="top"><div class="tabs" role="group" aria-label="Nhóm đồ">${SEX.map((n, i) => `<button data-a="sex" data-v="${i}" data-k="sex-${i}" aria-pressed="${+S.sex === i}">${n}</button>`).join('')}</div>${sizeCtl()}</div>
      <div class="strip"><button class="ar" data-a="slide" data-d="-1" data-k="ar-a" aria-label="Cuộn sang trái" hidden>←</button><div class="types" role="group" aria-label="Loại đồ">${l.map(x => { const u = typePic(x.id); return `<div class="ty" data-ty="${esc(x.id)}" data-drop="ty:${esc(x.id)}"><button data-go="${pre()}${esc(x.id)}" data-k="ty-${esc(x.id)}" aria-pressed="${x === t}" ${S.ro ? '' : 'title="Kéo để đổi chỗ. Thả ảnh vào để đổi ảnh bìa."'}><span class="im">${img(u)}</span>${esc(x.n)}</button>${zm(u, fullName(x))}</div>`; }).join('')}${S.ro ? '' : `<div class="ty new" data-drop="ty+"><button data-a="newtype" data-k="newtype"><span class="im"><span class="plus" aria-hidden="true">+</span></span>Thêm loại đồ</button></div>`}</div><button class="ar" data-a="slide" data-d="1" data-k="ar-b" aria-label="Cuộn sang phải" hidden>→</button></div>
      ${t ? `<div class="hd"><div><h2>${esc(fullName(t))}</h2><p>${S.ro ? `Ảnh mẫu và hướng dẫn cho từng ${goc}. Bấm vào ảnh để xem full.` : 'Bấm vào ảnh để xem full. Nút trên ảnh để thêm ảnh, sửa hoặc xoá. ' + (window.matchMedia && matchMedia('(hover:none)').matches ? 'Nhấn giữ ảnh rồi kéo để đổi chỗ.' : 'Kéo ảnh để đổi chỗ.')}${need ? ` ${need} góc cần thêm ảnh mẫu đúng góc.` : ''}</p></div>${S.ro ? '' : `<div class="row"><button data-a="edittype" data-k="edittype">Sửa loại đồ</button><button class="red" data-a="deltype" data-k="deltype">Xoá loại đồ</button></div>`}</div>
      ${Object.entries(G).map(([g, n]) => { const l = on.filter(x => x.grp === g); return l.length || !S.ro ? `<section class="g"><div class="hd"><div><h3>${n}</h3><p>${hint(g, t.id)}</p></div></div><div class="shots">${l.map(tile).join('')}${S.ro ? '' : `<article class="shot add" data-drop="+${g}"><button class="im" data-a="addshot" data-g="${g}" data-k="add-${g}"><span><span class="plus" aria-hidden="true">+</span>Thêm ${goc}</span></button></article>`}</div></section>` : ''; }).join('')}
      <details class="ma" id="ma" ${S.openMa ? 'open' : ''}><summary data-k="ma">Tick theo từng mã: ${ms.length} mã ${esc(low(t.id))}${run ? `, ${run} mã đang làm` : ''}</summary>${S.openMa ? `<div class="shop">${S.ro ? '' : `<div class="pd new"><button class="go" data-a="newsp" data-k="newsp"><span class="im"><span class="plus" aria-hidden="true">+</span></span><b>Thêm mã</b><span class="nm">Mã mới chưa có trên web</span></button></div>`}${ms.map(pdCard).join('')}</div>` : ''}</details>
      ${off.length ? `<section class="g"><div class="hd"><div><h3>${clip ? 'Cảnh' : 'Góc'} đã xoá</h3><p>Không hiện trong danh sách ${clip ? 'quay' : 'chụp'}, khôi phục lại lúc nào cũng được</p></div></div><div class="shots">${off.map(tile).join('')}</div></section>` : ''}
      ${refs(t)}` : `<p class="nil">Mục ${SEX[+S.sex]} chưa có loại đồ nào.</p>`}`;
    const r = $('.types'), o = r.querySelector('[aria-pressed=true]'); r.scrollLeft = Math.max(0, sl); if (o && (sl < 0 || S.shownT !== S.tmpl)) { const x = o.getBoundingClientRect().left - r.getBoundingClientRect().left + r.scrollLeft; if (sl < 0 || x < r.scrollLeft || x + o.offsetWidth > r.scrollLeft + r.clientWidth) r.scrollLeft = x - 60; } S.shownT = S.tmpl; S.shownS = S.sex; r.addEventListener('scroll', arrows, { passive: true }); arrows(); showNames();
  }
  const tMark = id => { const d = TDOC.get(id); return d ? d.at + '|' + d.by : ''; }, LATE = 'Người khác vừa sửa loại đồ này nên không hoàn tác được.';
  function arrows() { const r = $('.types'), a = $$('.strip .ar'); if (!r || a.length < 2) return; a[0].hidden = r.scrollLeft < 4; a[1].hidden = r.scrollLeft + r.clientWidth > r.scrollWidth - 4; }

  // ---------- kéo thả: loại đồ trên thanh, và các góc trong từng nhóm hình ----------
  // Chuột thì kéo ngay, màn hình cảm ứng thì nhấn giữ một chút rồi kéo để vẫn vuốt cuộn được
  let dg = null, eat = 0;
  const TY = '.types .ty[data-ty]', TILE = '#v-mau .shots .shot[data-drop]:not(.add)', keyOf = e => e.dataset.ty || e.dataset.drop, cells = d => [...d.box.children].filter(x => x.matches(d.goc ? TILE : TY)), keysOf = d => cells(d).map(keyOf);
  const grab = e => { if (!e.target.closest) return null; const it = e.target.closest(TY + ',' + TILE); if (!it || e.target.closest('.zm,.tl,a,.lk')) return null; return { it, id: keyOf(it), box: it.parentNode, goc: it.matches(TILE) }; };
  function lift() { const r = dg.it.querySelector('.im'), b = r.getBoundingClientRect(), g = r.cloneNode(true); S.drag = dg.id; Object.assign(g.style, { width: b.width + 'px', height: b.height + 'px' }); g.classList.add('ghost'); document.body.append(g); dg.g = g; dg.lx = dg.px; dg.ly = dg.py; dg.dx = b.width / 2; dg.dy = b.height / 2; dg.was = keysOf(dg).join(); dg.it.classList.add('lift'); document.body.classList.add('dragging'); if (dg.touch && navigator.vibrate) navigator.vibrate(12); place(); edge(); }
  function place() {
    dg.g.style.transform = `translate(${dg.px - dg.dx}px,${dg.py - dg.dy}px)`; const it = dg.it, box = dg.box, l = cells(dg).filter(x => x !== it), end = [...box.children].find(x => x.matches('.new,.add')) || null;
    if (!dg.goc) { const nx = l.find(x => { const b = x.getBoundingClientRect(); return dg.px < b.left + b.width / 2; }) || end; if (nx !== it.nextElementSibling) box.insertBefore(it, nx); return; }
    const hit = x => { const b = x.getBoundingClientRect(); return dg.px >= b.left && dg.px <= b.right && dg.py >= b.top && dg.py <= b.bottom; }; // lưới: đi vào ô nào thì chiếm chỗ ô đó, ra khỏi nhóm thì đứng yên
    if (end && hit(end)) { if (it.nextElementSibling !== end) box.insertBefore(it, end); return; } const x = l.find(hit); if (x) box.insertBefore(it, it.compareDocumentPosition(x) & 4 ? x.nextElementSibling : x);
  }
  function edge() { // tới gần mép thì tự cuộn: thanh loại đồ cuộn ngang, lưới góc cuộn cả trang
    if (!dg || !dg.g) return; dg.far ||= !dg.touch || Math.hypot(dg.px - dg.lx, dg.py - dg.ly) > 10; const near = (p, a, b) => !dg.far ? 0 : p < a + 70 ? p - a - 70 : p > b - 70 ? p - b + 70 : 0;
    if (dg.goc) { const v = near(dg.py, 40, innerHeight), y = scrollY; if (v) { scrollBy(0, clamp(v / 5, -16, 16)); if (scrollY !== y) place(); } }
    else { const r = dg.box, b = r.getBoundingClientRect(), v = near(dg.px, b.left, b.right), x = r.scrollLeft; if (v) { r.scrollLeft += clamp(v / 5, -16, 16); if (r.scrollLeft !== x) place(); } } requestAnimationFrame(edge);
  }
  function dropType(keep) {
    if (!dg) return; clearTimeout(dg.t); const d = dg; if (!d.g) { dg = null; return; }
    d.g.remove(); d.it.classList.remove('lift'); document.body.classList.remove('dragging'); eat = 1; setTimeout(() => eat = 0, 60); const now = keysOf(d); dg = null; S.drag = null;
    if (keep && now.join() !== d.was) (d.goc ? placeShot : placeType)(d.id, now); else if (S.late || !keep) renderMau(); S.late = 0;
  }
  // Đổi chỗ một góc trong nhóm của nó, chỉ ở loại đồ đang mở. Trang tick theo mã và khung chụp cũng theo thứ tự này
  function placeShot(id, ids) {
    if (waiting()) return renderMau(); const tid = S.tmpl, at = Object.fromEntries(shotsFor(demoOf(tid), '', true, true, !!S.clip).map(x => [x.id, x])), i = ids.indexOf(id), a = at[ids[i - 1]], b = at[ids[i + 1]]; if (ids.some(x => !at[x])) return renderMau();
    const o = a && b ? (a.o + b.o) / 2 : a ? a.o + 1000 : b ? b.o - 1000 : 0, put = (x, v) => { const k = angleKey(tid, x); return [k, { ...(ANGLES.get(k) || { id: x, sc: tid }), ...who(), o: v }]; };
    applyAngles(a && b && !(o > a.o + 1e-6 && o < b.o - 1e-6) ? ids.map((x, n) => put(x, (n + 1) * 1000)) : [put(id, o)], `Đã đổi chỗ ${at[id].n}.`);
  }
  // Chỉ ghi vị trí của loại vừa kéo, nên hai người cùng sắp xếp không đè nhau. Hết khe giữa hai loại thì đánh số lại cả thanh
  function placeType(id, ids) {
    if (waiting()) return renderMau(); const i = ids.indexOf(id), a = TYPE[ids[i - 1]], b = TYPE[ids[i + 1]], old = new Map(ids.map(x => [x, TDOC.has(x) ? structuredClone(TDOC.get(x)) : null]));
    const o = a && b ? (a.o + b.o) / 2 : a ? a.o + 1000 : b ? b.o - 1000 : 0, put = (x, v) => setType(x, { ...(TDOC.get(x) || { id: x }), o: v, ...who() }), done = [id];
    if (a && b && !(o > a.o + 1e-6 && o < b.o - 1e-6)) ids.forEach((x, n) => { put(x, (n + 1) * 1000); done.push(x); }); else put(id, o);
    refreshAll(); const mark = tMark(id); toast(`Đã đổi chỗ ${low(id)}.`, 'Hoàn tác', () => { if (tMark(id) !== mark) return toast(LATE); for (const x of new Set(done)) { const was = old.get(x), now = TDOC.get(x); if (now) { const n = { ...now, ...who() }; if (was && Number.isFinite(was.o)) n.o = was.o; else delete n.o; setType(x, n); } } refreshAll(); });
  }
  document.addEventListener('pointerdown', e => { if (dg || S.ro || e.button) return; const it = grab(e); if (!it) return; dg = { ...it, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, pid: e.pointerId, touch: e.pointerType !== 'mouse' }; if (dg.touch) dg.t = setTimeout(() => dg && !dg.g && lift(), 350); });
  document.addEventListener('pointermove', e => { if (!dg || e.pointerId !== dg.pid) return; dg.px = e.clientX; dg.py = e.clientY; if (dg.g) return place(); const far = Math.hypot(e.clientX - dg.x, e.clientY - dg.y); if (dg.touch) { if (far > 10) dropType(0); } else if (far > 6) lift(); });
  document.addEventListener('pointerup', e => { if (dg && e.pointerId === dg.pid) dropType(1); }); document.addEventListener('pointercancel', e => { if (dg && e.pointerId === dg.pid) dropType(0); });
  document.addEventListener('touchmove', e => { if (dg && dg.g) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', e => { if (dg && dg.touch) e.preventDefault(); }); document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('.types,.shots,#lb')) e.preventDefault(); });
  document.addEventListener('click', e => { if (eat) { eat = 0; e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && dg && dg.g) { e.preventDefault(); return dropType(0); } const it = e.altKey && /^Arrow(Left|Right)$/.test(e.key) && !S.ro && e.target.closest && e.target.closest(TY + ',' + TILE); if (!it || dg) return; e.preventDefault(); const d = { box: it.parentNode, goc: it.matches(TILE) }, ids = keysOf(d), i = ids.indexOf(keyOf(it)), j = i + (e.key === 'ArrowRight' ? 1 : -1); if (!ids[j]) return; [ids[i], ids[j]] = [ids[j], ids[i]]; (d.goc ? placeShot : placeType)(keyOf(it), ids); });

  const EN = { short: 'running shorts', two: '2 in 1 running shorts', belt: 'running shorts belt', tight: 'running tights', jog: 'training joggers', skirt: 'running skirt', tee: 'running t-shirt', tank: 'running singlet', polo: 'golf polo', long: 'long sleeve running top', jacket: 'running jacket', bra: 'sports bra' };
  function refs(t) { if (S.clip) { const v = encodeURIComponent(((t.w === 1 ? "women's " : t.w === 2 ? '' : "men's ") + (EN[t.kind] || 'running accessories')) + ' commercial'); return `<section class="g"><div class="hd"><div><h3>Xem clip của hãng khác</h3><p>Mở trang tìm kiếm để tham khảo cách mở đầu, góc máy và nhịp dựng</p></div></div><div class="row">${[['TikTok', 'https://www.tiktok.com/search?q='], ['YouTube', 'https://www.youtube.com/results?search_query=']].map(([n, u]) => `<a class="lk" style="margin-inline-end:18px" href="${u}${v}" target="_blank" rel="noopener">${n}</a>`).join('')}</div></section>`; } const q = encodeURIComponent(((t.w === 1 ? "women's " : t.w === 2 ? '' : "men's ") + (EN[t.kind] || 'running accessories'))); return `<section class="g"><div class="hd"><div><h3>Xem cách chụp của hãng khác</h3><p>Mở trang tìm kiếm của hãng để tham khảo góc máy và bố cục</p></div></div><div class="row">${[['Nike', 'https://www.nike.com/w?q='], ['Adidas', 'https://www.adidas.com/us/search?q='], ['Under Armour', 'https://www.underarmour.com/en-us/search/?q='], ['Gymshark', 'https://www.gymshark.com/search?q=']].map(([n, u]) => `<a class="lk" style="margin-inline-end:18px" href="${u}${q}" target="_blank" rel="noopener">${n}</a>`).join('')}</div></section>`; }
  async function showNames() {
    const el = $$('[data-by]').filter(e => e.dataset.by); if (!user || !el.length) return;
    try { const ps = await user.profiles([...new Set(el.map(e => e.dataset.by))]); for (const e of el) { const n = ps[e.dataset.by] && ps[e.dataset.by].name; if (n) e.textContent = ' bởi ' + n; } } catch { }
  }

  // lớp chỉnh sửa góc chụp
  const FLD = ['n', 'khung', 'may', 'dang', 'see', 'chu', 'so', 'link'];
  const pickVals = s => ({ ...Object.fromEntries(FLD.map(k => [k, k === 'so' ? s.so || SET[s.set] || '' : s[k] || ''])), imgs: [...imgsOf(s)], wb: s.wb, off: s.off || 0 });
  const findShot = (tid, id) => shotsFor(demoOf(tid), '', true, true, isClip(id)).find(x => x.id === id);
  const sameP = tid => TYPES.filter(t => t.p === TYPE[tid].p);
  const canWide = (tid, id) => new Set(sameP(tid).map(t => (baseOf(demoOf(t.id), '', true, isClip(id)).find(x => x.id === id) || {}).n).filter(Boolean)).size <= 1;
  const autoWeb = (tid, id) => !isClip(id) && webOrder(demoOf(tid), shotsFor(demoOf(tid), '', true, true).map(x => x.id === id ? { ...x, wb: undefined } : x), true).includes(id);
  const stamp = (tid, id) => [tid, wideOf(tid)].map(sc => (ANGLES.get(angleKey(sc, id)) || {}).at || 0).join();
  const META = ['id', 'sc', 'at', 'by'];
  const moved = d => d && !d.neu && Object.keys(d).every(k => k === 'o' || META.includes(k)); // tài liệu chỉ ghi vị trí
  const tidy = d => d && (d.neu || Object.keys(d).some(k => !META.includes(k))) ? d : null;
  const who = () => ({ at: Date.now(), by: S.me || '' });
  function applyAngles(changes, msg, taken) {
    const prev = changes.map(([k]) => [k, ANGLES.has(k) ? structuredClone(ANGLES.get(k)) : null]);
    changes.forEach(([k, d]) => setAngle(k, d, taken)); refreshAll(); sweep(prev.flatMap(([, d], i) => (d && d.imgs || []).filter(x => !(changes[i][1] && changes[i][1].imgs || []).includes(x)))); const mark = d => d ? d.at + '|' + d.by : '', mine = new Map(changes.map(([k, d]) => [k, mark(d)]));
    toast(msg, 'Hoàn tác', () => { if (prev.some(([k]) => mark(ANGLES.get(k)) !== mine.get(k))) return toast('Người khác vừa sửa góc này nên không hoàn tác được.'); prev.forEach(([k, d]) => setAngle(k, d)); refreshAll(); });
  }
  const withOff = (key, id, sc, off) => { const d = { ...(ANGLES.get(key) || { id, sc }), ...who() }; if (off === null) delete d.off; else d.off = off; return tidy(d); };
  function setOff(tid, id, wide, off) { // ẩn hoặc hiện: chỉ đổi cờ off, không đụng nội dung người khác đã sửa
    if (waiting()) return; const wk = angleKey(wideOf(tid), id), tk = angleKey(tid, id), ch = [], own = ANGLES.get(tk);
    if (!wide) { const base = own && own.neu ? 0 : (ANGLES.get(wk) || {}).off || 0; ch.push([tk, withOff(tk, id, tid, off === base ? (own && own.neu ? off : null) : off)]); }
    else { if (own && own.neu) return setOff(tid, id, 0, off); ch.push([wk, withOff(wk, id, wideOf(tid), off || null)]); for (const t of sameP(tid)) { const k = angleKey(t.id, id), d = ANGLES.get(k); if (d && !d.neu && d.off !== undefined) ch.push([k, withOff(k, id, t.id, null)]); } }
    closeDlg(); applyAngles(ch, `Đã ${off ? 'xoá' : 'khôi phục'} ${id} ở ${wide ? allName(tid) : low(tid)}.`);
  }
  let quick = 0;
  async function quickPhotos(id, files) { // thêm ảnh thẳng vào một ô, không mở form
    if (!assets) return noUp(); if (waiting()) return; if (quick) return toast('Ảnh trước còn đang tải lên, chờ xong rồi thêm tiếp.'); const tid = S.lb && S.lb.tid || S.tmpl, now = imgsOf(findShot(tid, id) || {}); const room = 8 - now.filter(x => !x.startsWith('s:')).length; if (room < 1) return toast('Góc này đã đủ 8 ảnh tải lên. Mở ra gỡ bớt trước.');
    quick = 1; toast('Đang tải ảnh lên…'); const { ids, err } = await upload(files, room); quick = 0; if (!ids.length) return toast(err || 'Không có ảnh nào để thêm.');
    const k = angleKey(tid, id), at = TYPE[tid] && findShot(tid, id); if (!at) return toast('Góc này vừa bị xoá nên ảnh chưa được thêm.'); const cur = imgsOf(at); if (S.lb && S.lb.tid === tid && S.lb.id === id) S.lb.im = ids[0]; applyAngles([[k, { ...(ANGLES.get(k) || { id, sc: tid }), ...who(), imgs: [...ids, ...cur] }]], err || `Đã thêm ${ids.length} ảnh vào ${id}.`);
  }

  async function coverDrop(id, files) { // thả ảnh vào một loại đồ trên thanh: đổi ảnh bìa
    if (!assets) return noUp(); if (waiting()) return; if (quick) return toast('Ảnh trước còn đang tải lên, chờ xong rồi thêm tiếp.'); quick = 1; toast('Đang tải ảnh lên…'); const { ids, err } = await upload(files.slice(0, 1), 1); quick = 0; if (!ids.length || !TYPE[id]) return toast(err || 'Loại đồ này vừa bị xoá.');
    const was = TDOC.has(id) ? structuredClone(TDOC.get(id)) : null; setType(id, { ...(was || { id }), img: ids[0], ...who() }); refreshAll(); sweep([was && was.img]); const mark = tMark(id); toast(`Đã đổi ảnh bìa ${low(id)}.`, 'Hoàn tác', () => { if (tMark(id) !== mark) return toast(LATE); setType(id, { ...(TDOC.get(id) || { id }), img: was && was.img || '', ...who() }); sweep(ids); refreshAll(); });
  }

  // ---------- hộp thoại: góc chụp, sản phẩm, loại đồ ----------
  const picsField = (l, legend) => `<fieldset><legend>${legend}</legend><div class="pics">${l.map((id, i) => `<figure><button type="button" class="zi" data-a="dzoom" data-i="${i}" aria-label="Xem full ảnh ${i + 1}">${img(src(id), 'Ảnh ' + (i + 1))}</button><button type="button" class="rm" data-a="rmimg" data-i="${i}">Gỡ</button>${i ? `<button type="button" class="up1" data-a="topimg" data-i="${i}">Đưa lên đầu</button>` : '<span class="fst">Ảnh chính</span>'}</figure>`).join('')}${assets ? `<label class="drop" data-drop="dlg"><input id="d-file" ${FILE} multiple>${S.up ? 'Đang tải…' : 'Thêm ảnh<small>Chọn, kéo thả hoặc dán</small>'}</label>` : ''}</div>${assets ? '' : '<p class="tip" style="margin-top:8px">Đăng nhập bằng tài khoản đã được duyệt thì mới tải ảnh lên được.</p>'}</fieldset>`;
  const inp = (id, n, v, ph = '', x = '') => `<label class="f">${n}<input id="${id}" type="text" value="${esc(v)}" placeholder="${esc(ph)}" ${x}></label>`;
  const foot = (err, main, extra = '', force = 0) => `<div class="foot"><p class="err" id="d-err" role="alert" ${err ? '' : 'hidden'}>${esc(err)}</p><button class="pri" data-force="${force}" ${S.up || S.mode === 'wait' ? 'disabled' : ''}>${S.mode === 'wait' ? 'Đang kết nối…' : main}</button><button type="button" data-a="dclose">Huỷ</button>${extra}</div>`;
  const snapDlg = () => { const { was, adv, ...d } = S.dlg; return JSON.stringify(d); };
  const openDlg = d => { S.dlg = d; d.was = snapDlg(); renderDlg(); if (!$('#dlg').open) $('#dlg').showModal(); $('#dlg').scrollTop = 0; };
  const closeDlg = () => { S.dlg = null; if ($('#dlg').open) $('#dlg').close(); };
  function renderDlg(err = '', force = 0) { const d = S.dlg; if (!d) return; const top = $('#dlg').scrollTop; keepFocus(() => { $('#dlgc').innerHTML = `<form id="dform" autocomplete="off">${{ goc: dlgGoc, sp: dlgSp, loai: dlgLoai }[d.kind](d, err, force)}</form>`; }); $('#dlg').scrollTop = top; if (d.kind === 'sp') countSp(); }

  // Số kế tiếp cho góc mới, tránh cả số còn dấu tick cũ trên các mã, để góc mới không hiện sẵn là đã chụp
  function nextId(grp) { const p = { A: 'A', CT: 'CT', V: 'VD', O: 'BC' }[grp] || grp, re = new RegExp('^' + p + '(\\d+)$'), used = [...[...ANGLES.values()].map(d => d.id), ...baseShots(demoOf('sn'), '', true).map(x => x.id), 'CT09', ...[...clipList('two', 1), ...clipList('tee', 0), ...clipList('item', 2)].map(x => x.id), ...[...S.items.values()].flatMap(q => Object.keys(q.shots || {}).map(k => k.split('_').pop()))]; return p + String(Math.max(0, ...used.map(x => (String(x).match(re) || [])[1] | 0)) + 1).padStart(2, '0'); }
  function openShot(id, grp) {
    const tid = S.tmpl; let a;
    if (id) {
      const x = findShot(tid, id); if (!x || S.ro) return; const hasT = ANGLES.has(angleKey(tid, id)) && !moved(ANGLES.get(angleKey(tid, id))), hasW = ANGLES.has(angleKey(wideOf(tid), id));
      a = { kind: 'goc', tid, id, neu: x.neu ? 1 : 0, src: x.sc || '', grp: x.grp, need: x.need, wide: 0, wideOk: x.neu || canWide(tid, id) ? 1 : 0, hasT: hasT && (!x.neu || x.sc !== tid) ? 1 : 0, hasW: !x.neu && hasW ? 1 : 0, at: stamp(tid, id), v: pickVals(x) }; if (a.v.wb === undefined) a.v.wb = autoWeb(tid, id) ? 1 : 0;
    } else {
            a = { kind: 'goc', tid, id: nextId(grp), neu: 1, fresh: 1, src: '', grp, need: '', wide: 0, wideOk: 1, at: '0,0', v: { n: '', khung: '', may: '', dang: '', see: '', chu: '', so: SET[{ A: ['fullA', 'fullQ', 'crop'][TYPE[tid].p], CT: 'det', V: 'move', O: 'run' }[grp] || NEW_SET[grp]], link: '', imgs: [], wb: 0, off: 0 } };
    }
    openDlg(a);
  }
  function dlgGoc(a, err, force) {
    const t = TYPE[a.tid], v = a.v, clip = isClip(a.id), goc = clip ? 'cảnh' : 'góc', one = low(a.tid), all = allName(a.tid), G = Object.fromEntries(GUIDE(clip)), area = (k, ph) => `<label class="f">${G[k]}<textarea id="d-${k}" data-d="${k}" maxlength="400" placeholder="${ph}">${esc(v[k])}</textarea></label>`, line = (k, n, ph, max = 160) => inp('d-' + k, n, v[k], ph, `data-d="${k}" maxlength="${max}"`);
    return `<h2 id="d-h">${a.fresh ? `Thêm ${goc} cho ${esc(one)}` : `Sửa ${esc(a.id)}`}</h2>${picsField(v.imgs, 'Ảnh mẫu')}${line('n', clip ? 'Tên cảnh quay' : 'Tên góc chụp', clip ? 'Ví dụ: Cất gel vào túi sau' : 'Ví dụ: Cận túi khoá')}${clip ? line('link', 'Link clip mẫu', 'Dán link TikTok, YouTube hoặc Facebook', 400) : ''}
      <div class="g2">${area('see', `Điều kiện để ${clip ? 'cảnh' : 'tấm'} này đạt`)}${area('khung', 'Lấy từ đâu tới đâu')}${area('may', clip ? 'Đứng yên, trượt, lia hay đi theo' : 'Hướng máy, độ cao ống kính')}${area('dang', clip ? 'Làm gì, mấy nhịp, bao lâu' : 'Tay, chân, hướng xoay, đạo cụ')}</div>
      <details ${a.adv ? 'open' : ''} id="d-adv"><summary>${G.so}, chữ và cách hiển thị</summary><div style="display:grid;gap:16px;padding-top:8px"><div class="g2">${line('so', G.so, clip ? 'Độ phân giải, số hình/giây, số giây' : 'Tiêu cự, khoảng cách, khẩu độ')}${a.grp === 'CT' || clip ? line('chu', G.chu, 'Để trống nếu không chèn') : ''}${a.neu && allFeats(t).length ? `<label class="f">Chỉ hiện khi sản phẩm có<select id="d-need" ${a.src && !a.wide && a.src !== a.tid ? 'disabled' : ''}><option value="">Luôn hiện</option>${allFeats(t).map(f => `<option value="${f}" ${a.need === f ? 'selected' : ''}>${featName(f)}</option>`).join('')}</select></label>` : ''}</div>
      ${clip ? '' : a.id === 'A01' ? '<p class="tip">A01 luôn là ảnh đại diện trên web.</p>' : `<div><label class="chk"><input id="d-wb" type="checkbox" ${v.wb ? 'checked' : ''}>Đưa lên web ở màu chính</label></div>`}
      ${a.fresh ? '' : `<fieldset><legend>Làm ngay, không lưu phần đang sửa</legend><div class="row"><button type="button" class="red" data-a="hide" data-w="0">Xoá ở ${esc(one)}</button>${a.wideOk && !(a.neu && a.src === a.tid) ? `<button type="button" class="red" data-a="hide" data-w="1">Xoá ở ${all}</button>` : ''}${a.hasT ? `<button type="button" data-a="reset" data-w="0">Về bản gốc ở ${esc(one)}</button>` : ''}${a.hasW ? `<button type="button" data-a="reset" data-w="1">Về bản gốc ở ${all}</button>` : ''}</div></fieldset>`}</div></details>
      <fieldset><legend>Áp dụng cho</legend><div class="row"><label class="chk"><input type="radio" name="sc" id="d-one" value="0" ${a.wide ? '' : 'checked'}>Chỉ ${esc(one)}</label>${a.wideOk ? `<label class="chk"><input type="radio" name="sc" id="d-all" value="1" ${a.wide ? 'checked' : ''}>${all[0].toUpperCase() + all.slice(1)}</label>` : ''}</div></fieldset>${foot(err, force ? 'Vẫn lưu đè' : clip ? 'Lưu cảnh quay' : 'Lưu góc chụp', '', force)}`;
  }
  function saveShot(force) {
    const a = S.dlg, v = { ...a.v, imgs: [...a.v.imgs] }; for (const k of FLD) v[k] = v[k].trim(); if (a.grp !== 'CT' && !isClip(a.id)) v.chu = '';
    if (!v.n) return renderDlg(isClip(a.id) ? 'Điền tên cảnh quay.' : 'Điền tên góc chụp.'); if (v.link && !okLink(v.link)) return renderDlg('Link clip mẫu phải bắt đầu bằng http:// hoặc https://.'); if (!v.khung && !v.imgs.length) return renderDlg('Thêm ít nhất một ảnh mẫu hoặc điền khung cắt.');
    if (!a.fresh && !force && stamp(a.tid, a.id) !== a.at) return renderDlg('Người khác vừa sửa góc này trong lúc bạn đang mở. Huỷ rồi mở lại để xem bản mới, hoặc lưu đè.', 1);
    const W2 = wideOf(a.tid), sc = a.wide ? W2 : a.tid, meta = { id: a.id, sc, ...who() }, ch = [], own = ANGLES.get(angleKey(a.tid, a.id)), wOff = (ANGLES.get(angleKey(W2, a.id)) || {}).off || 0; if (a.wide) v.off = wOff; // ẩn riêng ở một loại không lan sang loại khác
    if (a.fresh) { // hai người cùng thêm một lúc thì người sau tự lấy số kế tiếp
      const add = () => { const id = nextId(a.grp); applyAngles([[angleKey(sc, id), { ...meta, id, neu: 1, grp: a.grp, need: a.need, ...v }]], `Đã lưu ${id} cho ${a.wide ? allName(a.tid) : low(a.tid)}.`, add); }; closeDlg(); return add();
    }
    const pos = own && own.o !== undefined ? { o: own.o } : {}; // sửa nội dung không làm góc nhảy khỏi chỗ đã kéo
    const keep = own && own.off !== undefined && !own.off !== !wOff ? { ...meta, sc: a.tid, off: own.off, ...pos } : own && own.o !== undefined ? { ...meta, sc: a.tid, ...pos } : null; // và loại đang xem giữ lựa chọn riêng, chỗ đứng riêng của nó
    if (a.neu && (a.wide || a.src === a.tid)) { ch.push([angleKey(sc, a.id), { ...meta, neu: 1, grp: a.grp, need: a.need, ...v, ...pos }]); if (a.wide) ch.push([angleKey(a.tid, a.id), keep]); }
    else { // chỉ lưu phần khác bản gốc
      const b0 = a.neu ? { ...ANGLES.get(angleKey(W2, a.id)) } : baseOf(demoOf(a.tid), '', true, isClip(a.id)).find(x => x.id === a.id), ref = pickVals(a.wide || a.neu ? b0 : layer(b0, ANGLES.get(angleKey(W2, a.id)))); if (ref.wb === undefined) ref.wb = autoWeb(a.tid, a.id) ? 1 : 0;
      const d = {}; for (const k of EDITABLE) if (JSON.stringify(v[k] ?? '') !== JSON.stringify(ref[k] ?? '')) d[k] = v[k];
      if (a.wide && wOff) d.off = 1;
      if (!a.wide) Object.assign(d, pos); ch.push([angleKey(sc, a.id), Object.keys(d).length ? { ...meta, ...d } : null]); if (a.wide) ch.push([angleKey(a.tid, a.id), keep]);
    }
    closeDlg(); applyAngles(ch.filter(([k, d]) => d || ANGLES.has(k)), `Đã lưu ${a.id} cho ${a.wide ? allName(a.tid) : low(a.tid)}.`);
  }

  const typeSelect = v => `<select id="p-t">${SEX.map((g, i) => { const l = TYPES.filter(t => (t.w || 0) === i && (typeOk(t) || t.id === v)).sort((a, b) => a.o - b.o); return l.length ? `<optgroup label="${g}">${l.map(t => `<option value="${esc(t.id)}" ${t.id === v ? 'selected' : ''}>${esc(fullName(t))}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`;
  const core = p => JSON.stringify([p.n, p.t, p.k.map(k => [k.s || '', k.n, k.i || '']), p.f || [], p.img || '']);
  function openSp(code, isNew) {
    if (S.ro) return toast('Bạn đang ở chế độ xem nên không sửa được.'); const p = isNew ? null : product(code), raw = S.items.get(code), x = catOf(code || ''), have = p && new Set(p.k.map(k => k.n));
    openDlg(p ? { kind: 'sp', c: p.c, n: p.n, t: p.t, k: [...p.k.map(k => ({ ...k })), ...(x ? x.k.filter(k => !have.has(k[1])).map(([s, n]) => ({ s, n, off: 1 })) : [])], f: [...p.f || []], u: p.u || '', img: p.img || '', guess: p.guess, edit: 1, base: core(p), had: raw ? 1 : 0, lost: raw && !TYPE[raw.t] ? raw.t : '' } : { kind: 'sp', c: code || '', n: '', t: typeOk(TYPE[S.tmpl]) ? S.tmpl : (TYPES.find(typeOk) || TYPES[0]).id, k: [], f: [], u: '', img: '', fresh: 1, add: '' });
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
    const p = { c: code, n: d.n.trim().slice(0, 120), t: same ? d.lost : d.t, k: ks, f: same ? d.f : d.f.filter(x => ok.has(x)), u: d.u || '', img: okImg(d.img) ? d.img : '', mau: old.mau || '', main: d.reord ? '' : old.main || '', at: old.at || Date.now(), shots: old.shots || {} }; sweep([old.img, ...(old.k || []).map(k => k.i)].filter(x => x && x !== p.img && !ks.some(k => k.i === x)));
    if (d.edit && S.items.has(code)) { // chỉ ghi phần đã đổi, không đụng dấu tick
      const cur = product(code); if (!force && core(cur) !== d.base) return renderDlg('Người khác vừa sửa sản phẩm này trong lúc bạn đang mở. Huỷ rồi mở lại để xem bản mới, hoặc lưu đè.', 1);
      const ch = {}; for (const k of ['n', 't', 'k', 'f', 'img', 'main']) if (JSON.stringify(p[k]) !== JSON.stringify(cur[k] ?? (k === 'f' ? [] : ''))) ch[k] = p[k];
      const put = () => { const it = S.items.get(code); if (it) { Object.assign(it, ch); patchItem(code, ch, put); } }; if (Object.keys(ch).length) put();
    } else saveItem(p, ownPart(p));
    closeDlg(); S.color = null; toast(d.edit ? `Đã lưu ${code}.` : `Đã thêm ${code}.`); if (S.cur === code && S.view === 'sp') renderSp(); else go(sp() + code);
  }
  async function askClaude() {
    const d = S.dlg; if (!d || S.busy) return; const code = codeOf(d.c); if (!code) return renderDlg('Điền mã trước, rồi nhờ Claude tìm.'); S.busy = true; renderDlg(); let err = '';
    try {
      const T = TYPES.filter(t => typeOk(t) && !t.custom);
      const r = await sample.json(`Tìm trên web sản phẩm quần áo thể thao mã ${code} (có thể ghi là ${code.replace(/^W0*/, '')}) của thương hiệu Việt Nam Wolf Active, ưu tiên trang wolfactive.vn, sau đó tới gian hàng chính thức trên Shopee. Chỉ dùng thông tin đọc được, không đoán. Nếu không thấy đúng mã này thì trả {"found":false}.
Trả về đúng một JSON: {"found":true,"name":"tên ngắn bằng tiếng Việt","type":"một id","colors":["tên màu"],"features":["id chi tiết"],"url":"link trang sản phẩm"}.
Các id loại: ${T.map(t => t.id + '=' + fullName(t)).join(', ')}. Các id chi tiết: ${Object.values(FEATS).flat().map(f => f.join('=')).join(', ')}.`, { webSearch: true });
      if (S.dlg !== d) return;
      if (r && r.found && r.name) {
        d.n = String(r.name).slice(0, 120); if (TYPE[r.type]) d.t = r.type; for (const n of (Array.isArray(r.colors) ? r.colors : []).slice(0, 12).map(n => String(n).slice(0, 40))) if (slug(n) && !d.k.some(k => slug(k.n) === slug(n))) d.k.push({ s: '', n }); d.f = [...new Set([...d.f, ...(Array.isArray(r.features) ? r.features : []).filter(x => featName(x))])];
        try { const u = new URL(r.url); if (/(^|\.)wolfactive\.vn$/.test(u.hostname)) d.u = u.pathname; } catch { } d.msg = 'Claude tìm trên web. Kiểm tra lại tên, màu và chi tiết trước khi lưu.';
      } else err = `Claude không tìm thấy ${code} trên web. Có thể mã chưa đăng bán, hãy nhập tay.`;
    } catch (e) { err = e && e.code === 'rate_limited' ? 'Đã hỏi quá nhiều lần, thử lại sau ít phút hoặc nhập tay.' : e && e.code === 'not_granted' ? 'Trang chưa được phép hỏi Claude. Hãy nhập tay.' : 'Claude chưa trả lời được. Thử lại hoặc nhập tay.'; }
    finally { S.busy = false; if (S.dlg === d) renderDlg(err); else if (S.dlg && S.dlg.kind === 'sp' && S.dlg.fresh) renderDlg(); }
  }

  const openType = id => { if (S.ro) return; const t = id && TYPE[id]; openDlg(t ? { kind: 'loai', id, n: t.n, w: t.w || 0, img: t.img || '', custom: t.custom ? 1 : 0, from: '', o: { n: t.n, w: t.w || 0, img: t.img || '' } } : { kind: 'loai', id: '', n: '', w: +S.sex, img: '', from: S.sex === '2' || !S.tmpl ? 'phukien' : S.tmpl, custom: 1, fresh: 1 }); };
  function dlgLoai(d, err, force) {
    const gone = d.fresh ? TYPES.filter(t => t.off) : [];
    return `<h2 id="d-h">${d.fresh ? 'Thêm loại đồ' : 'Sửa loại đồ'}</h2><div class="g2" style="grid-template-columns:148px minmax(0,1fr)"><div class="pics" style="grid-template-columns:1fr">${okImg(d.img) ? `<figure>${img(src(d.img), 'Ảnh bìa')}<button type="button" class="rm" data-a="pcover">Gỡ</button></figure>` : assets ? `<label class="drop${!d.fresh && typePic(d.id) ? ' has' : ''}" data-drop="cover">${d.fresh ? '' : img(typePic(d.id))}<input ${FILE} data-one="cover"><span>${S.up ? 'Đang tải…' : `${!d.fresh && typePic(d.id) ? 'Đổi ảnh bìa' : 'Ảnh bìa'}<small>Chọn hoặc kéo thả</small>`}</span></label>` : ''}</div><div style="display:grid;gap:14px;align-content:start">${inp('t-n', 'Tên loại đồ', d.n, 'Ví dụ: Nón chạy bộ', 'maxlength="60"')}
      ${d.custom ? `<fieldset><legend>Nhóm</legend><div class="row">${SEX.map((n, i) => `<label class="chk"><input type="radio" name="tw" value="${i}" ${d.w === i ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset>` : ''}</div></div>
      ${d.fresh ? `<label class="f">Bắt đầu với danh sách góc chụp và cảnh quay<select id="t-from"><option value="phukien" ${d.from === 'phukien' ? 'selected' : ''}>Phụ kiện cơ bản, 10 góc</option>${[0, 1, 2].flatMap(typesOf).map(t => `<option value="${esc(t.id)}" ${d.from === t.id ? 'selected' : ''}>Giống ${esc(low(t.id))}</option>`).join('')}<option value="trong" ${d.from === 'trong' ? 'selected' : ''}>Trống, tự thêm từng góc</option></select></label><p class="tip">Tạo xong vẫn thêm, sửa, xoá từng góc và đổi ảnh mẫu được.</p>${gone.length ? `<fieldset><legend>Loại đồ đã xoá, bấm để khôi phục</legend><div class="row">${gone.map(t => `<button type="button" data-a="untype" data-id="${esc(t.id)}">${esc(fullName(t))}</button>`).join('')}</div></fieldset>` : ''}` : ''}
      ${foot(err, d.fresh ? 'Tạo loại đồ' : force ? 'Vẫn lưu đè' : 'Lưu', d.fresh ? '' : '<button type="button" class="lk red" data-a="deltype">Xoá loại đồ</button>', force)}`;
  }
  function saveType(force) {
    const d = S.dlg, n = d.n.trim(); if (!n) return renderDlg('Điền tên loại đồ.'); if (TYPES.some(t => typeOk(t) && t.id !== d.id && (t.w || 0) === d.w && plain(t.n) === plain(n))) return renderDlg('Đã có loại đồ tên này.');
    if (!d.fresh) { // chỉ ghi phần vừa đổi, không trả lại tên hay ảnh bìa cũ của người khác
      const t = TYPE[d.id], now = t && { n: t.n, w: t.w || 0, img: t.img || '' }, me = { n, w: d.w, img: d.img }, ch = Object.fromEntries(Object.entries(me).filter(([k, v]) => v !== d.o[k] && (k !== 'w' || d.custom)));
      if (!typeOk(t)) return renderDlg('Người khác vừa xoá loại đồ này. Huỷ rồi khôi phục ở nút Thêm loại đồ.'); if (!force && Object.keys(ch).some(k => now[k] !== d.o[k])) return renderDlg('Người khác vừa sửa loại đồ này trong lúc bạn đang mở. Huỷ rồi mở lại để xem bản mới, hoặc lưu đè.', 1);
      if (Object.keys(ch).length) setType(d.id, { ...(TDOC.get(d.id) || { id: d.id }), ...ch, ...who() }); if (ch.img !== undefined) sweep([now.img]); S.sex = String(d.custom ? d.w : t.w || 0); closeDlg(); refreshAll(); return toast(`Đã lưu ${n}.`);
    }
    const src0 = TYPE[d.from], id = 'x' + Date.now().toString(36) + Math.floor(Math.random() * 36).toString(36);
    setType(id, { id, n, w: d.w, o: Math.max(0, ...TYPES.map(t => t.o)) + 1000, from: src0 && src0.custom ? src0.from || (src0.kind === 'blank' ? 'trong' : 'phukien') : d.from, img: d.img, off: 0, ...who() });
    if (src0) for (const x of [...ANGLES.values()]) if (x.sc === d.from) setAngle(angleKey(id, x.id), { ...structuredClone(x), sc: id }); // chép cả phần team đã sửa của loại gốc
    closeDlg(); go(pre() + id); toast(`Đã tạo ${n}.`);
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
  function suggest() {
    const v = $('#q').value, q = plain(v.trim()), l = match(v).slice(0, 6), el = $('#sug'); on = -1;
    const ty = q ? [0, 1, 2].flatMap(typesOf).filter(t => q.split(/\s+/).every(w => plain(fullName(t)).includes(w))).slice(0, 5) : [];
    el.innerHTML = ty.map(t => `<button type="button" data-go="${pre()}${esc(t.id)}">${img(typePic(t.id), '', 0) || '<span></span>'}<span class="wide">${esc(fullName(t))}</span></button>`).join('') + l.map(x => `<button type="button" data-go="${sp()}${esc(x.c)}">${img(coverPic({ ...x, k: x.k.map(k => Array.isArray(k) ? { s: k[0], n: k[1] } : k) }), '', 0) || '<span></span>'}<b>${esc(x.c)}</b><span>${esc(x.n)}</span></button>`).join('') || (q && !S.ro ? `<button type="button" style="display:block" data-a="newsp" data-c="${esc(codeOf(v))}">Chưa có “${esc(v.trim())}”. Thêm mã này</button>` : ''); el.hidden = !el.innerHTML;
  }

  // ---------- điều hướng ----------
  const render = () => { if (S.view === 'sp') renderSp(); else if (S.view === 'mau') renderMau(); else if (S.view === 'quan-ly') renderTeam(); };
  let TM = null; function renderTeam() { const el = $('#v-quan-ly'); if (!S.team) { el.innerHTML = `<p class="nil">${S.mode === 'wait' ? 'Đang mở…' : 'Trang này chỉ dành cho admin.'}</p>`; } else if (!TM) TM = window.WA_TEAM(el, S.team, toast); }
  function route(first) {
    if (!first && dlg.open && dirty()) { history.pushState(null, '', '#' + S.at); return renderDlg(UNSAVED); } if (S.drag) dropType(0);
    let h = location.hash.slice(1); if (!h || h === 'ma') h = 'mau'; const m = h.match(/^(spq?|mau|quay)-(.+)$/), v0 = m ? m[1] : h, v = v0 === 'quay' ? 'mau' : v0 === 'spq' && m ? 'sp' : VIEWS.includes(v0) && (v0 !== 'sp' || m) ? v0 : 'mau', same = v === S.view;
    for (const d of first ? [] : ['#lb', '#vw', '#tm-box', '#acc-box']) if ($(d) && $(d).open) $(d).close(); if (!first && $('#dlg').open) closeDlg();
    S.view = v; S.at = h; if (v === 'mau') { S.clip = v0 === 'quay' ? 1 : 0; if (m && TYPE[m[2]]) S.tmpl = m[2]; } else if (v === 'sp') { S.clip = v0 === 'spq' ? 1 : 0; let c = m[2]; try { c = decodeURIComponent(c); } catch { } if (c !== S.cur) { S.cur = c; if (!first) { S.color = null; S.flt = 'all'; } } }
    for (const x of VIEWS) { const e = $('#v-' + x); e.hidden = x !== v; if (x !== v && /^(sp|mau)$/.test(x) && e.innerHTML) { e.innerHTML = ''; if (x === 'sp') sigNow = ''; else S.shownS = null; } } navOn();
    render(); if (v === 'quan-ly' && TM && !first) TM(); if (v === 'mau' && !m && S.tmpl) { S.at = pre() + S.tmpl; history.replaceState(null, '', '#' + S.at); } if (!first) scrollTo(0, v === 'mau' && same ? Math.min(scrollY, $('#v-mau').offsetTop) : 0);
  }
  const navOn = () => $$('#nav button').forEach(b => b.setAttribute('aria-current', b.dataset.go === (S.view === 'sp' || S.view === 'mau' ? S.clip ? 'quay' : 'mau' : S.view)));
  const go = h => { $('#sug').hidden = true; if (location.hash.slice(1) === h) route(); else location.hash = h; };
  // Đang nhấn chuột hay chạm thì khoan vẽ lại, kẻo nút dưới tay biến mất và cú bấm bị nuốt
  let press = 0; const letGo = () => { press = 0; if (S.wait) { S.wait = 0; setTimeout(refresh); } }; addEventListener('pointerdown', () => { press = Date.now(); }, true); addEventListener('pointerup', letGo, true); addEventListener('pointercancel', letGo, true);
  const refresh = () => { if (press && Date.now() - press < 8000) { S.wait = 1; return; } if (S.view === 'sp' && sigNow && sig() === sigNow) paint(); else keepFocus(render); if (S.vw) renderVw(); if (S.lb) renderLb(); };
  const refreshAll = () => { sigNow = ''; refresh(); };

  const ACT = {
    sex: b => { S.sex = b.dataset.v; const t = typesOf(+S.sex)[0]; S.tmpl = t ? t.id : ''; const h = t ? pre() + t.id : S.clip ? 'quay' : 'mau'; if (S.at === h) keepFocus(renderMau); else { history.pushState(null, '', '#' + h); S.at = h; keepFocus(renderMau); } },
    size: b => setSize(S.k * (b.dataset.d > 0 ? 1.2 : 1 / 1.2)), slide: b => { const r = $('.types'); r.scrollBy({ left: b.dataset.d * r.clientWidth * .8, behavior: 'smooth' }); },
    clip: b => { S.clip = +b.dataset.v; S.flt = 'all'; S.at = sp() + S.cur; history.replaceState(null, '', '#' + S.at); keepFocus(renderSp); navOn(); },
    // xem full ảnh
    full: b => { const id = b.dataset.id, x = findShot(S.tmpl, id), im = x && imgsOf(x)[0]; if (im && x.off) openLb({ list: imgsOf(x).map((i, j, l) => ({ u: src(i), cap: `${id} ${x.n}`, sub: l.length > 1 ? `ảnh ${j + 1} trên ${l.length}` : '' })), i: 0 }); else if (im) openLb({ tid: S.tmpl, clip: S.clip, id, im }); else if (S.ro || !x || x.off) toast('Chưa có ảnh mẫu.'); else openShot(id); },
    zoom: b => openLb({ list: [{ u: b.dataset.u, cap: b.dataset.cap }], i: 0 }),
    bigpic: () => { const x = ctx(); if (!x) return; const l = x.cs.map(k => ({ u: colorPic(x.p, k) || (k.slug === x.main ? coverPic(x.p) : ''), cap: `${x.p.c} ${k.n}` })), at = l[x.cs.indexOf(x.c)], ok = l.filter(k => k.u); if (at.u) openLb({ list: ok, i: ok.indexOf(at) }); else { const u = coverPic(x.p); if (u) openLb({ list: [{ u, cap: x.p.c }], i: 0 }); } },
    vzoom: () => { const x = ctx(), s = x && S.vw && x.shots.find(k => k.id === S.vw.id), im = s ? imgsOf(s) : []; if (im.length) openLb({ list: im.map((u, j) => ({ u: src(u), cap: `${s.id} ${s.n}`, sub: im.length > 1 ? `ảnh ${j + 1} trên ${im.length}` : '' })), i: Math.min(S.vw.pic || 0, im.length - 1) }); },
    dzoom: b => { const d = S.dlg; openLb({ list: d.v.imgs.map((u, j, l) => ({ u: src(u), cap: `${d.id} ${d.v.n}`, sub: `ảnh ${j + 1} trên ${l.length}` })), i: +b.dataset.i }); },
    lbclose: () => $('#lb').close(), lbgo: b => lbGo(+b.dataset.d), lbz: b => +b.dataset.d ? zoomAt(Z.k * (b.dataset.d > 0 ? 1.35 : 1 / 1.35)) : zreset(), lbedit: () => { const id = S.lb.id; $('#lb').close(); openShot(id); },
    delimg: () => { const { im, id } = S.lb; editImgs(l => l.filter(x => x !== im), `Đã xoá ảnh khỏi ${id}.`); }, mainimg: () => { const { im, id } = S.lb; editImgs(l => [im, ...l.filter(x => x !== im)], `Đã đặt ảnh chính cho ${id}.`); },
    // xoá, khôi phục góc và loại đồ
    delshot: b => setOff(S.tmpl, b.dataset.id, 0, 1), killshot: b => applyAngles([[angleKey(S.tmpl, b.dataset.id), null]], `Đã xoá hẳn ${b.dataset.id}.`),
    deltype: () => { if (waiting()) return; const id = S.dlg ? S.dlg.id : S.tmpl, used = list().filter(p => p.t === id).length, n = low(id); if (used) { const m = `Đang có ${used} mã chụp dở thuộc ${n}. Xoá hoặc đổi loại các mã đó trước.`; return S.dlg ? renderDlg(m) : toast(m); } const o = TDOC.has(id) ? structuredClone(TDOC.get(id)) : null; closeDlg(); setType(id, { ...(o || { id }), off: 1, ...who() }); S.tmpl = ''; go(S.clip ? 'quay' : 'mau'); toast(`Đã xoá ${n}.`, 'Hoàn tác', () => { setType(id, { ...(TDOC.get(id) || o || { id }), off: 0, ...who() }); go(pre() + id); refreshAll(); }); },
    untype: b => { if (waiting()) return; const id = b.dataset.id; closeDlg(); setType(id, { ...(TDOC.get(id) || { id }), off: 0, ...who() }); go(pre() + id); refreshAll(); toast(`Đã khôi phục ${low(id)}.`); },
    color: b => { S.color = b.dataset.c; keepFocus(renderSp); },
    main: () => { const p = product(S.cur); if (!p || waiting()) return; const it = S.items.get(p.c); if (it) { it.main = S.color; patchItem(p.c, { main: S.color }); } else saveItem({ ...solid(p), main: S.color }, { main: S.color }); renderSp(); },
    start: () => { const x = ctx(), n = x.shots.find(s => !/done|skip/.test(val(x.p, x.c, s))) || x.shots[0]; if (n) openVw(n.id); },
    view: b => openVw(b.dataset.id), vclose: () => $('#vw').close(), vgo: b => vgo(+b.dataset.d), vpic: b => { S.vw.pic = +b.dataset.i; renderVw(); },
    tick: b => {
      if (waiting() || S.vw && Date.now() - S.vwAt < 450) return; /* bấm đúp: cú thứ hai rơi vào tấm kế tiếp */ const x = ctx(), s = x && x.shots.find(k => k.id === b.dataset.id); if (!s) return refreshAll(); const old = val(x.p, x.c, s), v = old === b.dataset.to ? '' : b.dataset.to, key = x.c.slug + '_' + s.id, inV = !!S.vw;
      let nx = null; if (inV && v) { const i = x.shots.indexOf(s), rest = [...x.shots.slice(i + 1), ...x.shots.slice(0, i)]; nx = rest.find(k => !/done|skip/.test(val(x.p, x.c, k)) && !(v === 'redo' && val(x.p, x.c, k) === 'redo')); if (nx && v !== 'redo') { S.vw = { id: nx.id, pic: 0 }; S.vwAt = Date.now(); } }
      setShot(x.p, key, v); const undo = () => { const y = product(x.p.c); if (!y || ((y.shots || {})[key] || '') !== v) return toast('Người khác vừa đổi mục này nên không hoàn tác được.'); setShot(x.p, key, old); if (S.vw) { S.vw = { id: s.id, pic: 0 }; renderVw(); } };
      if (inV && v && !nx && v !== 'redo') toast(`Màu ${x.c.n} đã ${S.clip ? 'quay' : 'chụp'} đủ.`, 'Hoàn tác', undo); else if (inV && v || !inV && S.flt !== 'all' && !shown(v)) toast(`${s.n}: ${(lab(v) || 'bỏ đánh dấu').toLowerCase()}.`, 'Hoàn tác', undo);
    },
    flt: b => { S.flt = b.dataset.f; paint(); }, copy: b => copy(b.dataset.t, 'Đã chép tên file.'), copyall: () => copy($('#v-sp').dataset.files, 'Đã chép danh sách tên file.'),
    del: () => { const keep = structuredClone(S.items.get(S.cur)); if (!keep || waiting()) return; const t = known(keep).t; dropItem(keep.c); go(pre() + t); toast(`Đã xoá ${keep.c} khỏi danh sách đang làm.`, 'Hoàn tác', () => { saveItem(keep, { ...ownPart(keep), main: keep.main || '' }); refreshAll(); }); },
    editsp: () => openSp(S.cur), newsp: b => openSp(b.dataset.c || '', 1), totype: () => { const t = product(S.cur).t; if (!typeOk(TYPE[t])) return toast('Loại đồ của sản phẩm này đã bị xoá. Bấm Sửa sản phẩm để chọn loại khác.'); go(pre() + t); },
    editshot: b => openShot(b.dataset.id), addshot: b => openShot('', b.dataset.g), newtype: () => openType(), edittype: () => openType(S.tmpl),
    hide: b => { const a = S.dlg; setOff(a.tid, a.id, +b.dataset.w, 1); }, unhide: b => setOff(S.tmpl, b.dataset.id, +b.dataset.w, 0),
    reset: b => { const a = S.dlg, w = +b.dataset.w, keep = w && sameP(a.tid).some(t => { const d = ANGLES.get(angleKey(t.id, a.id)); return d && !d.neu; }); const own = !w && ANGLES.get(angleKey(a.tid, a.id)); closeDlg(); applyAngles([[angleKey(w ? wideOf(a.tid) : a.tid, a.id), own && own.o !== undefined ? { id: a.id, sc: a.tid, ...who(), o: own.o } : null]], `${a.id} đã về bản gốc ở ${w ? allName(a.tid) : low(a.tid)}.${keep ? ' Loại nào có bản sửa riêng thì vẫn giữ.' : ''}`); },
    rmimg: b => { S.dlg.v.imgs.splice(+b.dataset.i, 1); renderDlg(); }, topimg: b => { const l = S.dlg.v.imgs; l.unshift(...l.splice(+b.dataset.i, 1)); renderDlg(); }, pcover: () => { S.dlg.img = ''; renderDlg(); },
    dclose: closeDlg, ai: askClaude, addc: () => { const d = S.dlg, n = (d.add || '').trim().slice(0, 40); if (!slug(n)) return; if (d.k.some(k => slug(k.n) === slug(n))) return renderDlg('Màu này đã có trong danh sách.'); d.k.push({ s: '', n }); d.add = ''; $('#p-add').value = ''; renderDlg(); $('#p-add').focus(); }, kup: b => { const l = S.dlg.k; l.unshift(...l.splice(+b.dataset.i, 1)); S.dlg.reord = 1; renderDlg(); },
  };
  const RISK = /^(delimg|delshot|deltype|killshot|mainimg|rmimg)$/; let risk = ['', 0]; // bấm đúp không được xoá hai thứ
  document.addEventListener('keydown', e => { if (e.repeat && /^(Enter| )$/.test(e.key) && e.target.closest && e.target.closest('button')) e.preventDefault(); });
  document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) { if (g.getAttribute('aria-pressed') === 'true' && e.target.closest('.ty .im') && typePic(S.tmpl)) return openLb({ list: [{ u: typePic(S.tmpl), cap: fullName(TYPE[S.tmpl]) }], i: 0 }); // bấm lần nữa vào loại đang mở thì xem full ảnh
      if (g.closest('#find')) $('#q').value = ''; return go(g.dataset.go); } const b = e.target.closest('[data-a]'); if (b) { if (b.closest('#find')) { $('#q').value = ''; $('#sug').hidden = true; } const act = b.dataset.a; if (RISK.test(act)) { const now = Date.now(), fast = risk[0] === act && now - risk[1] < 500; risk = [act, now]; if (fast || e.detail > 1) return; } return ACT[act](b); } if (!e.target.closest('#find')) $('#sug').hidden = true; });
  document.addEventListener('submit', e => {
    e.preventDefault();
    if (e.target.id === 'find') { const hi = !$('#sug').hidden && $('#sug .on'); if (hi) return hi.click(); const pick = $('#sug button'), code = norm($('#q').value); if (code && product(code)) { $('#q').value = ''; return go(sp() + code); } if ($('#sug').hidden) return suggest(); if (pick) pick.click(); return; }
    if (S.dlg && !S.up && S.mode !== 'wait') ({ goc: () => saveShot(+e.submitter?.dataset.force || 0), sp: () => saveSp(+e.submitter?.dataset.force || 0), loai: () => saveType(+e.submitter?.dataset.force || 0) })[S.dlg.kind]();
  });
  const dlg = $('#dlg');
  const dirty = () => S.dlg && (S.up || snapDlg() !== S.dlg.was), UNSAVED = 'Có thay đổi chưa lưu. Bấm nút lưu hoặc Huỷ.';
  dlg.addEventListener('keydown', e => { if (e.key !== 'Escape' || e.target.tagName === 'SELECT') return; e.preventDefault(); if (dirty()) renderDlg(UNSAVED); else closeDlg(); });
  dlg.addEventListener('cancel', e => { if (e.target === dlg && dirty()) { e.preventDefault(); renderDlg(UNSAVED); } });
  dlg.addEventListener('close', () => { home(); if (dlg.open) return; if (dirty()) { renderDlg(UNSAVED); dlg.showModal(); } else S.dlg = null; });
  const home = () => { const t = $('#toast'), h = topDlg(); if (t.parentNode !== h) h.append(t); };
  $('#lb').addEventListener('close', () => { if ($('#lb').open) return; leaveTop('#lb'); const b = S.lb; S.lb = null; $('#lbz').innerHTML = ''; Z.at.clear(); home(); const e = b && b.tid && $(`#v-mau [data-k="im-${b.id}"]`); if (e && !$('#dlg').open) { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest' }); } });
  $('#vw').addEventListener('close', () => { if ($('#vw').open) return; leaveTop('#vw'); const id = S.vw && S.vw.id; S.vw = null; home(); paint(); const b = id && $(`#v-sp [data-k="vw-${id}"]`); if (b && b.offsetParent) { b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); } });
  document.addEventListener('input', e => {
    const t = e.target, d = S.dlg;
    if (t.id === 'q') suggest(); else if (t.closest('.size')) setSize(+t.value); else if (t.id === 'mau') { const c = t.dataset.c, v = t.value; clearTimeout(mauT); mauT = setTimeout(() => saveMau(c, v), 700); }
    else if (d && t.dataset.d) d.v[t.dataset.d] = t.value; else if (d && t.id === 'p-c') d.c = t.value; else if (d && (t.id === 'p-n' || t.id === 't-n')) d.n = t.value; else if (d && t.id === 'p-add') d.add = t.value;
  });
  document.addEventListener('change', e => {
    const t = e.target, d = S.dlg;
    if (t.type === 'file') { const f = [...t.files]; t.value = ''; if (!f.length) return; return t.dataset.addp ? quickPhotos(t.dataset.addp, f) : dlgPhotos(f, t.dataset.one); }
    if (t.id === 'mau') saveMau(t.dataset.c, t.value);
    else if (!d) return; else if (t.id === 'd-need') d.need = t.value; else if (t.id === 'd-wb') d.v.wb = t.checked ? 1 : 0; else if (t.name === 'sc') { d.wide = +t.value; renderDlg(); }
    else if (t.id === 'p-t') { d.t = t.value; renderDlg(); } else if (t.dataset.f) { d.f = t.checked ? [...new Set([...d.f, t.dataset.f])] : d.f.filter(x => x !== t.dataset.f); countSp(); } else if (t.dataset.ki) d.k[t.dataset.ki].off = t.checked ? 0 : 1;
    else if (t.name === 'tw') d.w = +t.value; else if (t.id === 't-from') d.from = t.value;
  });
  document.addEventListener('toggle', e => { if (e.target.id === 'd-adv' && S.dlg) S.dlg.adv = e.target.open ? 1 : 0; if (e.target.id === 'ma' && !!S.openMa !== e.target.open) { S.openMa = e.target.open ? 1 : 0; keepFocus(renderMau); } }, true);
  document.addEventListener('error', e => { if (e.target.tagName === 'IMG') { const s = document.createElement('span'); s.className = 'bad'; s.textContent = 'Không mở được ảnh'; e.target.replaceWith(s); } }, true);
  // kéo thả và dán ảnh
  const zone = e => [...(e.dataTransfer ? e.dataTransfer.types : [])].includes('Files') && e.target.closest ? e.target.closest('[data-drop]') : null; let over = null;
  const mark = z => { if (over !== z) { if (over) over.classList.remove('over'); over = z; if (z) z.classList.add('over'); } };
  document.addEventListener('dragover', e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); const z = zone(e); e.dataTransfer.dropEffect = z && !S.ro ? 'copy' : 'none'; mark(S.ro ? null : z); });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) mark(null); });
  document.addEventListener('drop', e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); const z = zone(e), f = [...e.dataTransfer.files]; mark(null); if (!z || S.ro || !f.length) return; const d = z.dataset.drop;
    if (z.closest('#dlg')) dlgPhotos(f, d === 'dlg' ? undefined : d); else if (d === 'ty+') { openType(); dlgPhotos(f, 'cover'); } else if (d.startsWith('ty:')) coverDrop(d.slice(3), f); else if (d[0] === '+') { openShot('', d.slice(1)); dlgPhotos(f); } else quickPhotos(d, f); });
  document.addEventListener('paste', e => { if (e.target.matches?.('input,textarea') && [...(e.clipboardData?.types || [])].includes('text/plain')) return; const f = [...(e.clipboardData?.files || [])].filter(x => /^image\//.test(x.type)); if (S.dlg && f.length) { e.preventDefault(); dlgPhotos(f, S.dlg.kind === 'goc' ? undefined : 'cover'); } });
  $('#find').addEventListener('focusout', e => { if (e.relatedTarget && !e.relatedTarget.closest('#find')) $('#sug').hidden = true; }); $('#find').addEventListener('keydown', e => { if (e.key === 'Escape') { $('#sug').hidden = true; on = -1; $$('#sug .on').forEach(x => x.classList.remove('on')); $('#q').focus(); } });
  $('#q').addEventListener('keydown', e => { const b = $$('#sug button'); if ($('#sug').hidden) return; if (!b.length || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length; b.forEach((x, i) => x.classList.toggle('on', i === on)); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'p-add') { e.preventDefault(); ACT.addc(); } if (S.lb) { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key], z = { '+': 1.35, '=': 1.35, '-': 1 / 1.35 }[e.key]; if (n && !e.altKey) { e.preventDefault(); lbGo(n); } else if (z) { e.preventDefault(); zoomAt(Z.k * z); } else if (e.key === '0') zreset(); return; } if (S.vw && !$('#dlg').open && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); vgo(e.key === 'ArrowRight' ? 1 : -1); } });
  let tx = null; $('#vw').addEventListener('touchstart', e => { tx = e.touches.length === 1 && e.target.closest('.pic') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  $('#vw').addEventListener('touchend', e => { if (!tx || e.touches.length || window.visualViewport && visualViewport.scale > 1.05) { tx = null; return; } const dx = e.changedTouches[0].clientX - tx[0], dy = e.changedTouches[0].clientY - tx[1]; tx = null; if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) vgo(dx < 0 ? 1 : -1); }, { passive: true });
  // phóng to nhỏ: lăn chuột, chụm hai ngón, bấm hoặc chạm hai lần vào ảnh; kéo để xem chỗ khác; vuốt ngang để sang ảnh khác
  { const st = $('#lbs'), P = Z.at, two = () => { const [a, b] = [...P.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }; let g = null;
    st.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1); zoomAt(Z.k * Math.exp(-clamp(d, -240, 240) * (e.ctrlKey ? .01 : .0022)), e.clientX, e.clientY); }, { passive: false });
    st.addEventListener('pointerdown', e => { if (e.button) return; try { st.setPointerCapture(e.pointerId); } catch { } P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (P.size === 1) g = { x: e.clientX, y: e.clientY, ox: Z.x, oy: Z.y, one: 1 }; else g = { ...two(), k: Z.k, one: 0 }; });
    st.addEventListener('pointermove', e => { const p = P.get(e.pointerId); if (!p || !g) return; p.x = e.clientX; p.y = e.clientY; if (P.size > 1) { const t = two(); Z.x += t.x - (g.lx ?? g.x); Z.y += t.y - (g.ly ?? g.y); g.lx = t.x; g.ly = t.y; zoomAt(g.k * t.d / g.d, t.x, t.y); } else if (g.one && Z.k > 1) { Z.x = g.ox + e.clientX - g.x; Z.y = g.oy + e.clientY - g.y; zput(); } });
    const up = e => { if (!P.delete(e.pointerId) || !g) return; if (P.size > 1) { g = { ...two(), k: Z.k, one: 0 }; return; } if (P.size) { const [a] = P.values(); g = { x: a.x, y: a.y, ox: Z.x, oy: Z.y, one: 1, late: 1 }; return; } const G = g; g = null; if (!G.one || e.type === 'pointercancel' || Date.now() - Z.open < 400) return; // cú bấm thứ hai của bấm đúp mở ảnh
      const dx = e.clientX - G.x, dy = e.clientY - G.y, mouse = e.pointerType === 'mouse'; if (!G.late && Z.k <= 1 && !mouse && Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) return lbGo(dx < 0 ? 1 : -1); if (G.late || Math.hypot(dx, dy) > 8) return;
      const b = $('#lbz').getBoundingClientRect(), inside = e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom; if (!inside) return mouse ? $('#lb').close() : undefined; const now = Date.now(); if (!mouse && now - Z.tap > 320) return Z.tap = now; Z.tap = 0; if (Z.k > 1.01) zreset(); else zoomAt(2.5, e.clientX, e.clientY); };
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up); addEventListener('resize', () => { if (S.lb) zfit(); arrows(); }); }
  addEventListener('hashchange', () => route());

  window.WA_BUSY = () => pend.size || fresh.size || S.up || quick; // cloud.js hỏi trước khi tự tải lại trang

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
      waitingDocs('t:', TDOC); registerTypes([...TDOC.values()]); ver++; if (S.view === 'mau' && !S.drag) { const m = location.hash.match(/^#(?:mau|quay)-(.+)$/); if (m && typeOk(TYPE[m[1]])) S.tmpl = m[1]; }
    },
    angles() { ANGLES.clear(); for (const [id, x] of SNAP.angles) { const d = structuredClone(x); if (d && typeof d.id === 'string' && /^[A-Z]{1,3}\d{2,3}$/.test(d.id) && (!d.neu || (isClip(d.id) ? VGRPS : GRPS)[d.grp]) && id === angleKey(d.sc, d.id)) ANGLES.set(id, d); } waitingDocs('a:', ANGLES); ver++; },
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
      if (!u) return; user = u; try { S.me = await u.id() || ''; } catch { } S.team = u.team || null; $('#nav [data-go=quan-ly]').hidden = !S.team; if (S.view === 'quan-ly') renderTeam();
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
      refresh(); if (firstOk) { if (S.dlg) renderDlg(); setTimeout(empty, 6000); setInterval(empty, Math.min(36e5, KEEP)); }
    }), () => { clearTimeout(slow); note('Mất kết nối dữ liệu. Tải lại trang để tiếp tục.'); S.mode = 'wait'; });
  }
  const hot = window.claude && claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ cur: S.cur, color: S.color, tmpl: S.tmpl, clip: S.clip, flt: S.flt, dlg: S.dlg, vw: S.vw }));
  const start = (d = {}) => {
    if (history.state && history.state.lop) history.replaceState(null, '', location.href); // tải lại lúc đang xem full
    S.color = d.color || null; S.cur = d.cur || null; if (d.flt) S.flt = d.flt; if (d.tmpl) S.tmpl = d.tmpl; S.clip = d.clip || 0; try { setSize(+localStorage.getItem('wa-co-anh')); } catch { } route(1);
    fetch('catalog.json?v=4').then(r => r.json()).then(j => { S.cat = j; refreshAll(); if (d.vw && S.view === 'sp' && ctx()) { S.vw = d.vw; $('#vw').showModal(); renderVw(); } }).catch(() => toast('Không tải được danh mục mã, vẫn thêm tay được.'));
    connect(); setTimeout(goc, 3000); if (d.dlg && (d.dlg.kind !== 'goc' || TYPE[d.dlg.tid]) && (d.dlg.kind !== 'sp' || TYPE[d.dlg.t])) { S.dlg = d.dlg; renderDlg(); dlg.showModal(); }
  };
  hot && hot.ready ? hot.ready(start) : start((hot && hot.data) || {});
}
