// Lưu chung cho bản web bằng Supabase. Chỉ chạy khi trang nằm ngoài Claude và đã điền CFG.
// Cung cấp đúng các hàm claude.use('db' | 'assets' | 'user') mà app.js đang dùng, nên app.js không cần biết đang lưu ở đâu.
// Khoá publishable được phép để công khai: quyền đọc và ghi do luật trong supabase.sql quyết định. Không bao giờ dán khoá secret vào đây.
// Quyền: chưa đăng nhập hoặc đang chờ duyệt thì chỉ xem danh sách có sẵn; đã duyệt (team) thì thêm, sửa, xoá; admin thì thêm trang Quản lý.
{
  const CFG = { url: 'https://itggnvzavnpxpfbwufnk.supabase.co', key: 'sb_publishable_4fNMW0O0daist-u8tduQaA_s-8pBrod' };
  const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js', SRI = 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';
  const conf = window.WA_CFG || CFG; // WA_CFG: chỉ dùng khi chạy thử trên máy

  if (!(window.claude && window.claude.use) && !/claudeusercontent\.com$/.test(location.hostname) && conf.url && conf.key) {
    const COLS = ['types', 'angles', 'products'], BUCKET = 'anh', KEEP = 'wa-dang-nhap';
    const load = () => new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.integrity = SRI; s.crossOrigin = 'anonymous'; const bad = () => { s.remove(); no(Error('lib')); }, t = setTimeout(bad, 15000); s.onload = () => { clearTimeout(t); ok(); }; s.onerror = bad; document.head.append(s); });
    // Yêu cầu nào treo quá lâu thì bỏ để thử lại, không để trang đứng chờ mãi
    const timed = (u, o = {}) => { const c = new AbortController(); setTimeout(() => c.abort(), /\/storage\//.test(String(u.url || u)) ? 60000 : 15000); if (o.signal) o.signal.addEventListener('abort', () => c.abort(), { once: true }); return fetch(u, { ...o, signal: c.signal }); };
    const pause = t => new Promise(r => setTimeout(r, t)), keep = async fn => { for (; ;) try { return await fn(); } catch { await pause(4000); } }; // mạng yếu thì thử mãi, trong lúc đó trang chưa cho tick
    const boot = keep(load).then(async () => {
      const sb = window.supabase.createClient(conf.url, conf.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: KEEP }, global: { fetch: timed } });
      // Còn phiên cũ mà chưa gia hạn được vì mạng thì thử tiếp, đừng coi là đã đăng xuất
      const again = () => location.reload(), me = await keep(async () => { const { data, error } = await sb.auth.getSession(); if (data.session) return data.session.user; if (!localStorage.getItem(KEEP)) return null; addEventListener('online', again); throw error || Error('session'); }); removeEventListener('online', again);
      // Quyền hiện tại. Tài khoản đã bị admin xoá thì trả null: thoát luôn trên máy này
      const role = me ? await keep(async () => { const { data, error } = await sb.rpc('my_role'); if (error) throw error; return data; }) : null;
      if (me && !role) { await sb.auth.signOut({ scope: 'local' }).catch(() => { }); localStorage.removeItem(KEEP); return { sb, me: null, role: null, kicked: 1 }; }
      if (me) guard(sb, me, role);
      return { sb, me, role, ok: role === 'team' || role === 'admin' };
    });
    // Admin duyệt, thu quyền hay kick thì trang tự tải lại để theo quyền mới. Được thêm quyền thì chờ đóng hộp thoại đang mở đã
    const teamSubs = new Set();
    function guard(sb, me, role) {
      const rank = { khoa: 0, cho: 1, team: 2, admin: 3 }; let going = 0;
      const check = async () => { if (going || document.visibilityState !== 'visible') return; const { data, error } = await sb.rpc('my_role'); if (error || data === role || going) return; going = 1; const idle = () => (rank[data] || 0) < rank[role] || ![...document.querySelectorAll('dialog[open]')].some(d => d.id !== 'acc-box' || role === 'team') && !(window.WA_BUSY && window.WA_BUSY()) ? location.reload() : setTimeout(idle, 800); idle(); };
      const news = () => { if (document.visibilityState === 'visible') teamSubs.forEach(f => f()); }; // mất kết nối rồi nối lại thì trang Quản lý cũng tải lại danh sách
      sb.channel('people').on('postgres_changes', { event: '*', schema: 'public', table: 'people' }, p => { if ((p.new && p.new.id || p.old && p.old.id) === me.id) check(); news(); }).subscribe(st => { if (st === 'SUBSCRIBED') { check(); news(); } });
      setInterval(() => { check(); news(); }, 30000); document.addEventListener('visibilitychange', () => { check(); news(); });
    }

    // ---------- lỗi: app.js chỉ phân biệt mạng chập chờn, kho đầy và không được phép ----------
    const fail = (e, status) => { const m = String(e && e.message || ''), c = String(e && e.code || ''); throw { code: c === 'WA409' ? 'conflict' : c === '42501' ? 'not_allowed' : c === 'P0002' ? 'invalid_argument' : /^(53100|25006)$/.test(c) || /quota|exceeded/i.test(m) ? 'quota_exceeded' : status === 0 || status >= 500 || /fetch|network|timed? ?out|abort|load failed/i.test(m) ? 'unavailable' : 'invalid_argument', message: m }; };

    // ---------- bản sao dữ liệu trên máy, luôn theo số phiên bản do máy chủ cấp ----------
    const store = Object.fromEntries(COLS.map(c => [c, { map: new Map(), subs: new Set() }]));
    const snap = c => { const docs = [...store[c].map].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([id, r]) => ({ id, exists: true, data: () => r.data, metadata: META })); return { docs, size: docs.length, empty: !docs.length, metadata: META }; };
    const META = { fromCache: false, hasPendingWrites: false };
    let ready = false, waiting = null; // waiting: thay đổi tới trong lúc đang tải lại toàn bộ
    const emit = c => { if (ready) store[c].subs.forEach(f => f(snap(c))); };
    const put = r => { const m = store[r.col] && store[r.col].map, old = m && m.get(r.id); if (!m || old && old.rev >= r.rev) return false; m.set(r.id, { data: r.data, rev: r.rev }); return true; };
    const apply = ch => { if (waiting) waiting.push(ch); if (ch.gone) { if (store[ch.col] && store[ch.col].map.delete(ch.id)) emit(ch.col); } else if (put(ch)) emit(ch.col); };

    let sync = null, last = 0;
    async function reload(sb) { // tải lại tất cả: lúc mở trang, lúc nối lại mạng, lúc quay lại tab
      if (sync) return sync; waiting = [];
      sync = (async () => {
        const rows = []; for (let from = -1; ;) { const { data, error, status } = await sb.from('docs').select('col,id,data,rev').gt('rev', from).order('rev').limit(1000); if (error) fail(error, status); rows.push(...data); if (data.length < 1000) break; from = data[data.length - 1].rev; } // lật trang theo số phiên bản nên có người xoá giữa chừng cũng không sót
        for (const c of COLS) store[c].map.clear(); rows.forEach(put); ready = true; last = Date.now();
      })().finally(() => { const l = waiting; waiting = null; sync = null; for (const ch of l) if (ch.gone) store[ch.col].map.delete(ch.id); else put(ch); COLS.forEach(emit); });
      return sync;
    }
    // Lưu mà mất phản hồi thì chưa biết máy chủ đã ghi hay chưa: có mạng lại là tải bản thật về để màn hình không nói sai
    let checking = 0; const recheck = async sb => { if (checking) return; checking = 1; await pause(3000); await keep(() => reload(sb)); checking = 0; };
    let live = false;
    function listen(sb) {
      sb.channel('docs').on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => apply(p.eventType === 'DELETE' ? { gone: 1, col: p.old.col, id: p.old.id } : p.new)).subscribe(st => { const was = live; live = st === 'SUBSCRIBED'; if (live && !was) reload(sb).catch(() => { }); });
      const again = () => { if (document.visibilityState === 'visible' && Date.now() - last > (live ? 60000 : 10000)) reload(sb).catch(() => { }); };
      setInterval(again, 10000); document.addEventListener('visibilitychange', again); addEventListener('online', () => reload(sb).catch(() => { }));
    }

    const one = p => { const s = p.split('/'); if (s.length !== 2 || !store[s[0]] || !/^[\w.-]{1,80}$/.test(s[1])) throw TypeError('path ' + p); return s; };
    const makeDb = (sb, me) => ({
      collection: c => ({ onSnapshot(next) { store[c].subs.add(next); if (ready) setTimeout(() => next(snap(c))); return () => store[c].subs.delete(next); } }),
      doc: path => {
        const [col, id] = one(path), call = async (fn, d, rev) => { const { data, error, status } = await sb.rpc(fn, { p_col: col, p_id: id, p_data: d, ...(rev === undefined ? {} : { p_rev: rev }) }); if (error) { if (!status || status >= 500) recheck(sb); fail(error, status); } apply(Array.isArray(data) ? data[0] : data); };
        const latest = async () => { const { data, error, status } = await sb.from('docs').select('col,id,data,rev').eq('col', col).eq('id', id).maybeSingle(); if (error) fail(error, status); if (data) apply(data); else apply({ gone: 1, col, id }); return data; };
        return {
          id, path,
          async get() { const data = await latest(); return { id, exists: !!data, data: () => data ? data.data : undefined, metadata: META }; },
          set: d => call('doc_set', d), update: d => call('doc_update', d),
          // Ghi cả tài liệu nhưng không đè người khác: rev là phiên bản lúc bắt đầu sửa, lệch thì lấy bản mới nhất, để merge gộp lại rồi ghi tiếp
          rev: () => (store[col].map.get(id) || { rev: 0 }).rev,
          async put(d, rev, merge) { for (let n = 0; ; n++) try { return await call('doc_set', d, rev); } catch (e) { if (e.code !== 'conflict' || n > 5) throw e; const now = await latest(); d = merge(now ? now.data : null); rev = now ? now.rev : 0; } },
          async delete() { const { error, status } = await sb.from('docs').delete().eq('col', col).eq('id', id); if (error) { if (!status || status >= 500) recheck(sb); fail(error, status); } apply({ gone: 1, col, id }); },
        };
      },
    });

    const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }, photo = id => `${conf.url}/storage/v1/object/public/${BUCKET}/${encodeURIComponent(id)}`;
    const makeAssets = sb => ({
      async upload(blob) {
        const ext = EXT[blob.type]; if (!ext) throw { code: 'unsupported_type', message: 'Chỉ nhận ảnh JPG, PNG hoặc WebP.' };
        const id = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('') + '.' + ext;
        const { error } = await sb.storage.from(BUCKET).upload(id, blob, { contentType: blob.type, cacheControl: '31536000' }); if (error) fail(error, +(error.statusCode || error.status) || (/fetch/i.test(error.message) ? 0 : 400));
        return { id, url: photo(id) };
      },
      async remove(ids) { const { error } = await sb.storage.from(BUCKET).remove(ids); if (error) fail(error, 400); },
    });
    const makeUser = (sb, me, ok, role) => ({
      id: async () => me ? me.id : null, can: async () => !!ok, team: role === 'admin' ? makeTeam(sb, me) : null,
      profiles: async ids => { const l = ids.filter(x => /^[0-9a-f-]{36}$/.test(x)); if (!ok || !l.length) return {}; const { data } = await sb.from('people').select('id,name').in('id', l); return Object.fromEntries((data || []).map(p => [p.id, { name: p.name }])); },
    });

    // ---------- tài khoản: tạo, duyệt, kick. Phần cần khoá bí mật chạy ở hàm máy chủ tai-khoan ----------
    const MAIL = '@checklist.wolfactive.vn', mailOf = s => /@/.test(s) ? s.trim() : s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, '') + MAIL; // phải giống tai-khoan.ts
    const call = async (sb, body) => { const { data, error } = await sb.functions.invoke('tai-khoan', { body }); if (!error) return data; let j = {}; try { j = await error.context.json(); } catch { } throw { code: j.code || 'unavailable' }; };
    const ask = async p => { const { data, error } = await p; if (error) throw { code: error.code === '42501' ? 'not_admin' : error.code === '22023' ? 'bad_request' : error.code === 'P0002' ? 'not_found' : 'unavailable' }; return data; };
    const WHY = { bad_name: 'Điền họ tên, ít nhất 2 chữ cái, không điền email.', bad_job: 'Điền vị trí làm việc.', bad_password: 'Mật khẩu cần ít nhất 8 ký tự và không quá dài.', weak_password: 'Mật khẩu này quá dễ đoán, chọn mật khẩu khác.', name_taken: 'Tên này đã có người dùng. Thêm họ hoặc tên đệm.', too_many_waiting: 'Vừa có quá nhiều tài khoản được tạo. Nhập đúng mã team, chờ một giờ, hoặc nhắn admin tạo giúp.', not_admin: 'Tài khoản này không còn quyền admin.', signed_out: 'Phiên đăng nhập đã hết. Tải lại trang.', not_found: 'Không còn tài khoản này.', is_admin: 'Đây là admin. Thu quyền admin trước rồi làm lại.', bad_request: 'Thông tin chưa hợp lệ.', create_failed: 'Chưa tạo được tài khoản. Thử lại sau ít phút.', failed: 'Chưa thực hiện được. Thử lại sau ít phút.', unavailable: 'Không kết nối được. Kiểm tra mạng rồi thử lại.' };
    const makeTeam = (sb, me) => ({
      me: me.id, why: e => WHY[e && e.code] || WHY.failed, login: e => e && e.endsWith(MAIL) ? '' : e,
      list: () => ask(sb.rpc('team_list')), code: next => ask(sb.rpc('gate_code', next === undefined ? {} : { p_new: next })), role: (id, r) => ask(sb.rpc('team_role', { p_id: id, p_role: r })),
      add: d => call(sb, { act: 'tao', ...d }), kick: id => call(sb, { act: 'xoa', id }), pass: (id, pw) => call(sb, { act: 'matkhau', id, pw }), onChange: f => teamSubs.add(f),
    });

    let started = null;
    window.claude = {
      photo, viewNote: 'Bạn đang xem danh sách có sẵn. Đăng nhập để tick, thêm ảnh và làm chung với team.', // đổi theo quyền sau khi mở phiên
      use: async k => {
        const { sb, me, ok, role } = await boot; if (k === 'user') return makeUser(sb, me, ok, role);
        if (k === 'db') { if (!ok) { ready = true; return makeDb(sb, me); } started ||= keep(() => reload(sb)).then(() => listen(sb)); await started; return makeDb(sb, me); }
        return k === 'assets' && ok ? makeAssets(sb) : null;
      },
    };

    // ---------- nút và hộp đăng nhập ----------
    const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
    const field = (name, o) => { const i = el('input', { required: true, ...o }); return [i, el('label', { className: 'f' }, name, i)]; };
    const err = el('p', { className: 'err', hidden: true }); err.setAttribute('role', 'alert');
    const box = el('dialog', { id: 'acc-box' }), btn = el('button', { id: 'acc', className: 'pill', type: 'button', textContent: 'Đăng nhập', hidden: true }); box.setAttribute('aria-labelledby', 'acc-h');
    const say = (t, ok) => { err.textContent = t; err.hidden = !t; err.className = ok ? 'tip' : 'err'; };
    const why = e => { const m = String(e.message || ''); if (WHY[e.code]) return WHY[e.code]; return /invalid login/i.test(m) ? 'Sai tên hoặc mật khẩu. Điền đủ họ tên như lúc tạo tài khoản. Quên mật khẩu thì nhắn admin đặt lại.' : /not confirmed/i.test(m) ? 'Tài khoản chưa được xác nhận. Nhờ chủ trang bật Auto Confirm khi tạo.' : /rate|too many/i.test(m) || e.status === 429 ? 'Thử quá nhiều lần. Chờ vài phút rồi đăng nhập lại.' : /fetch|network/i.test(m) ? 'Không kết nối được. Kiểm tra mạng rồi thử lại.' : /at least|weak|characters/i.test(m) ? 'Mật khẩu quá ngắn hoặc quá dễ đoán.' : /different from/i.test(m) ? 'Mật khẩu mới phải khác mật khẩu cũ.' : 'Chưa thực hiện được. ' + m; };
    const close = el('button', { type: 'button', textContent: 'Đóng', onclick: () => box.close() });
    const form = (title, tip, kids, main, onGo, extra = []) => { const go = el('button', { className: 'pri', textContent: main }); return el('form', { onsubmit: async e => { e.preventDefault(); e.stopPropagation(); if (go.disabled) return; say(''); go.disabled = true; try { await onGo(); } catch (x) { say(why(x)); } go.disabled = false; } }, el('h2', { id: 'acc-h', textContent: title }), ...(tip ? [el('p', { className: 'tip', textContent: tip })] : []), ...kids, err, el('div', { className: 'row' }, go, ...extra, close)); };
    const show = f => { say(''); box.replaceChildren(f); }, link = (t, f) => el('button', { type: 'button', className: 'lk', textContent: t, onclick: f });
    const signIn = async (sb, mail, pass) => { const { error } = await sb.auth.signInWithPassword({ email: mailOf(mail), password: pass }); if (error) throw error; };
    function loginForm(sb) {
      const [mail, a] = field('Họ tên lúc tạo tài khoản, hoặc email', { type: 'text', id: 'acc-mail', autocomplete: 'username', autocapitalize: 'words' }), [pass, b] = field('Mật khẩu', { type: 'password', id: 'acc-pass', autocomplete: 'current-password' });
      return form('Đăng nhập', '', [a, b], 'Đăng nhập', async () => { await signIn(sb, mail.value, pass.value); location.reload(); }, [el('button', { type: 'button', id: 'acc-new-go', textContent: 'Tạo tài khoản', onclick: () => show(signupForm(sb)) })]);
    }
    function signupForm(sb) {
      let lost = null; // tên đã gửi mà mất phản hồi: có thể máy chủ đã tạo xong
      const [name, a] = field('Họ tên', { type: 'text', id: 'su-name', autocomplete: 'name', autocapitalize: 'words', maxLength: 60, placeholder: 'Nguyễn Văn An' }), [job, b] = field('Vị trí tại Wolf Active', { type: 'text', id: 'su-job', maxLength: 60, placeholder: 'Designer' }), [pass, c] = field('Mật khẩu', { type: 'password', id: 'su-pass', autocomplete: 'new-password', minLength: 8, maxLength: 72, placeholder: 'Từ 8 ký tự' }), [code, d] = field('Mã team', { type: 'text', id: 'su-code', autocomplete: 'off', autocapitalize: 'characters', maxLength: 60, required: false, placeholder: 'Hỏi admin' });
      const jobs = el('datalist', { id: 'su-jobs' }, ...['Designer', 'Chụp ảnh', 'Quay dựng video', 'Người mẫu', 'Marketing', 'Content', 'Bán hàng', 'Quản lý'].map(value => el('option', { value }))); job.setAttribute('list', 'su-jobs');
      return form('Tạo tài khoản', 'Lần sau đăng nhập bằng họ tên này và mật khẩu. Đúng mã team thì dùng được ngay, chưa có mã thì để trống, admin sẽ duyệt.', [a, b, c, d, jobs], 'Tạo tài khoản', async () => {
        if (!pass.value.trim()) throw { code: 'bad_password' }; let r; try { r = await call(sb, { act: 'dangky', name: name.value, job: job.value, pw: pass.value, code: code.value }); } catch (x) { if (x.code === 'unavailable') lost = name.value; if (x.code !== 'name_taken' || lost !== name.value) throw x; try { await signIn(sb, name.value, pass.value); } catch { throw x; } return location.reload(); } /* lần trước đã tạo xong mà mất mạng giữa chừng */ if (r.gate === 'sai' || r.gate === 'khoa') sessionStorage.setItem('wa-ma', r.gate);
        try { await signIn(sb, name.value, pass.value); location.reload(); } catch { show(loginForm(sb)); box.querySelector('#acc-mail').value = name.value; say('Đã tạo tài khoản. Đăng nhập lại để vào.', 1); }
      }, [link('Đã có tài khoản', () => show(loginForm(sb)))]);
    }
    const ROLE = { cho: 'Chờ duyệt', team: 'Đã duyệt', khoa: 'Đang bị khoá', admin: 'Admin' }, LOCK = 'Đã có quá nhiều lần nhập sai mã team. Chờ admin duyệt, hoặc nhập lại mã sau một giờ.';
    function accountForm(sb, me, role) {
      const who = el('p', { className: 'tip', textContent: me.email.endsWith(MAIL) ? '' : me.email }), out = el('button', { type: 'button', textContent: 'Đăng xuất', onclick: async () => { await sb.auth.signOut({ scope: 'local' }); location.reload(); } });
      sb.from('people').select('name,job').eq('id', me.id).maybeSingle().then(({ data }) => { if (data) who.textContent = [data.name, data.job, ROLE[role]].filter(Boolean).join(', '); }, () => { });
      if (role === 'cho') { const [code, a] = field('Mã team', { type: 'text', id: 'acc-code', autocomplete: 'off', autocapitalize: 'characters', maxLength: 60 }); return form('Tài khoản đang chờ duyệt', '', [who, a], 'Duyệt ngay', async () => { const r = await call(sb, { act: 'ma', code: code.value }); if (r.role !== 'cho') return location.reload(); say(r.gate === 'khoa' ? LOCK : 'Mã team chưa đúng. Hỏi lại admin.'); }, [out]); }
      if (role === 'khoa') return form('Tài khoản đang bị khoá', 'Admin đã tạm khoá tài khoản này. Cần dùng tiếp thì nhắn admin mở lại.', [who], 'Tải lại trang', async () => location.reload(), [out]);
      const [pass, a] = field('Mật khẩu mới', { type: 'password', id: 'acc-new', autocomplete: 'new-password', minLength: 8, maxLength: 72 });
      return form('Tài khoản', '', [who, a], 'Đổi mật khẩu', async () => { const { error } = await sb.auth.updateUser({ password: pass.value }); if (error) throw error; pass.value = ''; say('Đã đổi mật khẩu.', 1); }, [out]);
    }
    btn.onclick = () => { say(''); box.showModal(); };
    document.querySelector('.bar').append(btn); document.body.append(box);
    boot.then(({ sb, me, role, kicked }) => {
      const ma = sessionStorage.getItem('wa-ma'); sessionStorage.removeItem('wa-ma');
      if (kicked) window.claude.viewNote = 'Tài khoản này không còn trong team nên đã được đăng xuất. Cần dùng tiếp thì nhắn admin.';
      else if (role === 'khoa') window.claude.viewNote = 'Admin đã tạm khoá tài khoản này, giờ chỉ xem được danh sách có sẵn. Cần dùng tiếp thì nhắn admin mở lại.';
      else if (role === 'cho') window.claude.viewNote = ma === 'khoa' ? `Tài khoản đang chờ admin duyệt. ${LOCK}` : `${ma === 'sai' ? 'Mã team vừa nhập chưa đúng. ' : ''}Tài khoản đang chờ admin duyệt, giờ chỉ xem được danh sách có sẵn. Có mã team thì bấm Tài khoản để nhập và được duyệt ngay.`;
      box.append(me ? accountForm(sb, me, role) : loginForm(sb)); btn.textContent = me ? 'Tài khoản' : 'Đăng nhập'; btn.hidden = false;
      sb.auth.onAuthStateChange(ev => { if (ev !== 'SIGNED_OUT' || !me) return; if (box.open) box.addEventListener('close', () => location.reload(), { once: true }); else location.reload(); });
    });
  }
}
