// Lưu chung cho bản web bằng Supabase. Chỉ chạy khi trang nằm ngoài Claude và đã điền CFG.
// Cung cấp đúng các hàm claude.use('db' | 'assets' | 'user') mà app.js đang dùng, nên app.js không cần biết đang lưu ở đâu.
// Khoá publishable được phép để công khai: quyền đọc và ghi do luật trong supabase.sql quyết định. Không bao giờ dán khoá secret vào đây.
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
      return { sb, me };
    });

    // ---------- lỗi: app.js chỉ phân biệt mạng chập chờn, kho đầy và không được phép ----------
    const fail = (e, status) => { const m = String(e && e.message || ''), c = String(e && e.code || ''); throw { code: c === 'P0002' ? 'invalid_argument' : /^(53100|25006)$/.test(c) || /quota|exceeded/i.test(m) ? 'quota_exceeded' : status === 0 || status >= 500 || /fetch|network|timed? ?out|abort|load failed/i.test(m) ? 'unavailable' : 'invalid_argument', message: m }; };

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
        const [col, id] = one(path), call = async (fn, d) => { const { data, error, status } = await sb.rpc(fn, { p_col: col, p_id: id, p_data: d }); if (error) fail(error, status); apply(Array.isArray(data) ? data[0] : data); };
        return {
          id, path,
          async get() { const { data, error, status } = await sb.from('docs').select('col,id,data,rev').eq('col', col).eq('id', id).maybeSingle(); if (error) fail(error, status); return { id, exists: !!data, data: () => data ? data.data : undefined, metadata: META }; },
          set: d => call('doc_set', d), update: d => call('doc_update', d),
          async delete() { const { error, status } = await sb.from('docs').delete().eq('col', col).eq('id', id); if (error) fail(error, status); apply({ gone: 1, col, id }); },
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
    });
    const makeUser = (sb, me) => ({
      id: async () => me ? me.id : null, can: async () => !!me,
      profiles: async ids => { const l = ids.filter(x => /^[0-9a-f-]{36}$/.test(x)); if (!me || !l.length) return {}; const { data } = await sb.from('people').select('id,name').in('id', l); return Object.fromEntries((data || []).map(p => [p.id, { name: p.name }])); },
    });

    let started = null;
    window.claude = {
      photo, viewNote: 'Bạn đang xem danh sách góc chụp. Đăng nhập để tick, thêm ảnh và làm chung với team.',
      use: async k => {
        const { sb, me } = await boot; if (k === 'user') return makeUser(sb, me);
        if (k === 'db') { if (!me) { ready = true; return makeDb(sb, me); } started ||= keep(() => reload(sb)).then(() => listen(sb)); await started; return makeDb(sb, me); }
        return k === 'assets' && me ? makeAssets(sb) : null;
      },
    };

    // ---------- nút và hộp đăng nhập ----------
    const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
    const field = (name, o) => { const i = el('input', { required: true, ...o }); return [i, el('label', { className: 'f' }, name, i)]; };
    const err = el('p', { className: 'err', hidden: true }); err.setAttribute('role', 'alert');
    const box = el('dialog', { id: 'acc-box' }), btn = el('button', { id: 'acc', className: 'pill', type: 'button', textContent: 'Đăng nhập', hidden: true }); box.setAttribute('aria-labelledby', 'acc-h');
    const say = (t, ok) => { err.textContent = t; err.hidden = !t; err.className = ok ? 'tip' : 'err'; };
    const why = e => { const m = String(e.message || ''); return /invalid login/i.test(m) ? 'Sai email hoặc mật khẩu.' : /not confirmed/i.test(m) ? 'Tài khoản chưa được xác nhận. Nhờ chủ trang bật Auto Confirm khi tạo.' : /rate|too many/i.test(m) || e.status === 429 ? 'Thử quá nhiều lần. Chờ vài phút rồi đăng nhập lại.' : /fetch|network/i.test(m) ? 'Không kết nối được. Kiểm tra mạng rồi thử lại.' : /at least|weak|characters/i.test(m) ? 'Mật khẩu quá ngắn hoặc quá dễ đoán.' : /different from/i.test(m) ? 'Mật khẩu mới phải khác mật khẩu cũ.' : 'Chưa thực hiện được. ' + m; };
    const close = el('button', { type: 'button', textContent: 'Đóng', onclick: () => box.close() });
    function loginForm(sb) {
      const [mail, a] = field('Email', { type: 'email', id: 'acc-mail', autocomplete: 'username' }), [pass, b] = field('Mật khẩu', { type: 'password', id: 'acc-pass', autocomplete: 'current-password' }), go = el('button', { className: 'pri', textContent: 'Đăng nhập' });
      return el('form', { onsubmit: async e => { e.preventDefault(); say(''); go.disabled = true; const { error } = await sb.auth.signInWithPassword({ email: mail.value.trim(), password: pass.value }); go.disabled = false; if (error) return say(why(error)); location.reload(); } }, el('h2', { id: 'acc-h', textContent: 'Đăng nhập' }), el('p', { className: 'tip', textContent: 'Tài khoản do chủ trang cấp. Chưa có thì nhắn người quản lý checklist.' }), a, b, err, el('div', { className: 'row' }, go, close));
    }
    function accountForm(sb, me) {
      const [pass, a] = field('Mật khẩu mới', { type: 'password', id: 'acc-new', autocomplete: 'new-password', minLength: 8 }), go = el('button', { className: 'pri', textContent: 'Đổi mật khẩu' });
      return el('form', { onsubmit: async e => { e.preventDefault(); say(''); go.disabled = true; const { error } = await sb.auth.updateUser({ password: pass.value }); go.disabled = false; if (error) return say(why(error)); pass.value = ''; say('Đã đổi mật khẩu.', 1); } }, el('h2', { id: 'acc-h', textContent: 'Tài khoản' }), el('p', { className: 'tip', textContent: me.email || '' }), a, err, el('div', { className: 'row' }, go, el('button', { type: 'button', textContent: 'Đăng xuất', onclick: async () => { await sb.auth.signOut({ scope: 'local' }); location.reload(); } }), close));
    }
    btn.onclick = () => { say(''); box.showModal(); };
    document.querySelector('.bar').append(btn); document.body.append(box);
    boot.then(({ sb, me }) => {
      box.append(me ? accountForm(sb, me) : loginForm(sb)); btn.textContent = me ? 'Tài khoản' : 'Đăng nhập'; btn.hidden = false;
      sb.auth.onAuthStateChange(ev => { if (ev !== 'SIGNED_OUT' || !me) return; if (box.open) box.addEventListener('close', () => location.reload(), { once: true }); else location.reload(); });
    });
  }
}
