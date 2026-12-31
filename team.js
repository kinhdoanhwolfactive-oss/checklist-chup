// Trang Quản lý, chỉ admin thấy: mã team, duyệt, tạo, đặt lại mật khẩu, kick. Dữ liệu đi qua api do cloud.js cung cấp
window.WA_TEAM = (root, api, toast) => {
  const el = (tag, o = {}, ...kids) => { const { data, ...p } = o, e = Object.assign(document.createElement(tag), p); Object.assign(e.dataset, data); e.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return e; };
  const btn = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, onclick, className });
  const site = location.origin + location.pathname, ROLE = { cho: 'Chờ duyệt', team: 'Đã duyệt', khoa: 'Đang khoá', admin: 'Admin' };
  const rnd = () => { const c = 'abcdefghjkmnpqrstuvwxyz23456789', b = crypto.getRandomValues(new Uint8Array(10)); return [...b].map(x => c[x % c.length]).join(''); };
  const when = t => { if (!t) return 'Chưa đăng nhập lần nào'; const d = new Date(t); return `Đăng nhập gần nhất ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };
  const copy = async (t, ok) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch { if (box.open) toast('Trình duyệt không cho sao chép. Bôi đen phần trên để chép.'); else { ask('Chép phần này', 'Trình duyệt không cho sao chép tự động. Bôi đen rồi chép.', [el('pre', { textContent: t })], 'Xong', async () => box.close()); } } };

  // ---------- hộp thoại chung ----------
  const box = el('dialog', { id: 'tm-box' }); box.setAttribute('aria-labelledby', 'tm-h'); document.body.append(box); box.addEventListener('close', () => document.body.append(document.querySelector('#toast')));
  const field = (n, o) => { const i = el('input', { required: true, type: 'text', autocomplete: 'off', ...o }); return [i, el('label', { className: 'f' }, n, i)]; };
  function ask(title, tip, kids, main, run, red, out = 'Huỷ') {
    const err = el('p', { className: 'err', hidden: true }), go = el('button', { className: 'pri' + (red ? ' red' : ''), textContent: main }); err.setAttribute('role', 'alert');
    const f = el('form', { onsubmit: async e => { e.preventDefault(); e.stopPropagation(); if (go.disabled) return; err.hidden = true; go.disabled = true; try { await run(); } catch (x) { err.textContent = api.why(x); err.hidden = false; } go.disabled = false; } }, el('h2', { id: 'tm-h', textContent: title }), tip && el('p', { className: 'tip', textContent: tip }), ...kids, err, el('div', { className: 'row' }, go, btn(out, () => box.close())));
    box.replaceChildren(f); if (!box.open) box.showModal();
  }
  const passField = () => { const [i, l] = field('Mật khẩu', { minLength: 8, maxLength: 72, value: rnd() }); i.id = 'tm-pw'; return [i, el('div', { className: 'pwr' }, l, btn('Tạo mật khẩu khác', () => { i.value = rnd(); }))]; };
  const handOver = (title, name, pw) => { const t = `Checklist Wolf Active: ${site}\nTên đăng nhập: ${name}\nMật khẩu: ${pw}\nVào rồi thì bấm Tài khoản để đổi mật khẩu.`; ask(title, 'Gửi phần này cho người đó. Mật khẩu chỉ hiện một lần ở đây.', [el('pre', { textContent: t })], 'Chép để gửi', async () => { await copy(t, 'Đã chép thông tin đăng nhập.'); }, 0, 'Đóng'); };

  // ---------- việc của admin ----------
  let rows = [], code = '';
  const done = async (p, msg) => { await p; box.close(); toast(msg); await load(); };
  function add() {
    const [name, a] = field('Họ tên', { id: 'tm-name', maxLength: 60, placeholder: 'Nguyễn Văn An' }), [job, b] = field('Vị trí tại Wolf Active', { id: 'tm-job', maxLength: 60, placeholder: 'Designer' }), [pw, c] = passField(); job.setAttribute('list', 'tm-jobs');
    const r = (v, n, on) => el('label', { className: 'chk' }, el('input', { type: 'radio', name: 'tm-role', value: v, checked: on }), n), roles = el('fieldset', {}, el('legend', { textContent: 'Quyền' }), el('div', { className: 'row' }, r('team', 'Thêm, sửa, xoá', true), r('admin', 'Admin', false)));
    ask('Thêm tài khoản', 'Tài khoản admin tạo thì được duyệt sẵn.', [a, b, el('datalist', { id: 'tm-jobs' }, ...['Designer', 'Chụp ảnh', 'Quay dựng video', 'Người mẫu', 'Marketing', 'Content', 'Bán hàng', 'Quản lý'].map(value => el('option', { value }))), c, roles], 'Tạo tài khoản', async () => { const n = name.value.trim(), p = pw.value; await api.add({ name: n, job: job.value, pw: p, role: box.querySelector('[name=tm-role]:checked').value }); await load(); handOver(`Đã tạo tài khoản ${n}`, n, p); });
  }
  const reset = p => { const [pw, c] = passField(); ask(`Đặt lại mật khẩu cho ${p.name}`, 'Mật khẩu cũ hết dùng ngay.', [c], 'Đặt lại', async () => { const v = pw.value; await api.pass(p.id, v); handOver(`Đã đặt lại mật khẩu cho ${p.name}`, api.login(p.email) || p.name, v); }); };
  // Đổi mã trước rồi mới kick hay khoá: hỏng giữa chừng thì bấm lại là xong, không sót bước nào
  const out = (p, title, tip, main, run, msg) => { const i = el('input', { type: 'checkbox', checked: true, id: 'tm-newcode' }); ask(title, tip, [el('label', { className: 'chk' }, i, 'Đổi luôn mã team để người này không tự tạo tài khoản khác được')], main, () => done((async () => { if (i.checked) await api.code(rnd().slice(0, 8)); await run(); })(), i.checked ? `${msg} Mã team đã đổi, lời mời cũ hết dùng.` : msg), 1); };
  const kick = p => p.role === 'cho' ? ask(`Xoá yêu cầu của ${p.name}?`, 'Tài khoản này chưa được duyệt nên chưa thêm gì vào trang.', [], 'Xoá', () => done(api.kick(p.id), `Đã xoá yêu cầu của ${p.name}.`), 1) : out(p, `Kick ${p.name} khỏi team?`, 'Người này bị đăng xuất và mất quyền ngay. Ảnh và góc chụp họ đã thêm vẫn còn. Muốn vào lại thì phải tạo tài khoản mới.', 'Kick khỏi team', () => api.kick(p.id), `Đã kick ${p.name}.`);
  const lock = p => out(p, `Tạm khoá ${p.name}?`, 'Người này chỉ còn xem được danh sách có sẵn. Mở khoá lại lúc nào cũng được.', 'Tạm khoá', () => api.role(p.id, 'khoa'), `Đã khoá ${p.name}.`);
  const clear = l => ask(`Xoá cả ${l.length} yêu cầu đang chờ?`, 'Dùng khi có người lạ tạo hàng loạt. Người của team cần thì tạo lại.', [], 'Xoá hết', async () => { const q = [...l]; await Promise.all([1, 2, 3, 4].map(async () => { for (let p; p = q.pop();) await api.kick(p.id).catch(e => { if (e.code !== 'not_found') throw e; }); })); box.close(); toast('Đã xoá các yêu cầu đang chờ.'); await load(); }, 1);
  const change = () => { const [c, l] = field('Mã team mới, 6 ký tự trở lên, chỉ chữ không dấu và số', { id: 'tm-code', pattern: '[A-Za-z0-9 ]+', title: 'Chỉ dùng chữ không dấu và số', minLength: 6, maxLength: 40, value: rnd().slice(0, 8).toUpperCase(), autocapitalize: 'characters' }); ask('Đổi mã team', 'Người đã có tài khoản không bị ảnh hưởng. Mã cũ hết dùng ngay.', [l], 'Đổi mã', () => done(api.code(c.value), 'Đã đổi mã team.')); };
  const act = async (b, p, msg) => { b.disabled = true; try { await p; toast(msg); } catch (x) { toast(api.why(x)); } await load(); };
  const makeAdmin = p => ask(`Cho ${p.name} làm admin?`, 'Admin duyệt, tạo và kick được tài khoản khác, kể cả thu quyền admin của người khác.', [], 'Cho làm admin', () => done(api.role(p.id, 'admin'), `${p.name} đã là admin.`));

  function card(p) {
    const mine = p.id === api.me, set = (r, t, msg, cl) => { const b = btn(t, () => act(b, api.role(p.id, r), msg), cl); return b; };
    return el('li', { data: { id: p.id } }, el('div', {}, el('b', { textContent: p.name || 'Chưa có tên' }), el('span', { textContent: [p.job, api.login(p.email)].filter(Boolean).join(', ') }), el('small', { textContent: when(p.seen) })), el('span', { className: 'rl ' + p.role, textContent: mine ? 'Admin, là bạn' : ROLE[p.role] }),
      el('div', { className: 'row' }, ...(mine ? [] : p.role === 'admin' ? [set('team', 'Thu quyền admin', `Đã thu quyền admin của ${p.name}.`)] : p.role === 'cho' ? [set('team', 'Duyệt', `Đã duyệt ${p.name}.`, 'pri sm'), btn('Xoá', () => kick(p), 'red')] : [btn('Đặt lại mật khẩu', () => reset(p)), p.role === 'team' && btn('Cho làm admin', () => makeAdmin(p)), p.role === 'khoa' ? set('team', 'Mở khoá', `Đã mở khoá ${p.name}.`) : btn('Tạm khoá', () => lock(p)), btn('Kick', () => kick(p), 'red')])));
  }
  function draw() {
    const wait = rows.filter(p => p.role === 'cho'), team = rows.filter(p => p.role !== 'cho'), list = l => el('ul', { className: 'ppl' }, ...l.map(card));
    root.replaceChildren(
      el('div', { className: 'hd' }, el('div', {}, el('h2', { textContent: 'Quản lý tài khoản' }), el('p', { textContent: 'Ai tạo tài khoản mà điền đúng mã team thì được duyệt ngay. Không có mã thì chờ bạn duyệt ở đây.' })), btn('Thêm tài khoản', add, 'pri')),
      el('div', { className: 'gate' }, el('div', {}, el('span', { textContent: 'Mã team' }), el('code', { id: 'tm-gate', textContent: code })), el('div', { className: 'row' }, btn('Chép lời mời', () => copy(`Vào ${site}, bấm Đăng nhập rồi Tạo tài khoản. Điền họ tên, vị trí, mật khẩu tự đặt và mã team: ${code}`, 'Đã chép lời mời, dán gửi cho team.')), btn('Đổi mã', change))),
      ...(wait.length ? [el('div', { className: 'hd' }, el('h3', { textContent: `Chờ duyệt, ${wait.length} người` }), wait.length > 2 && btn('Xoá hết yêu cầu chờ', () => clear(wait), 'red')), list(wait)] : []), el('h3', { textContent: `Trong team, ${team.length} người` }), list(team));
  }
  let busy = 0, again = 0;
  async function load() { if (busy) { again = 1; return; } busy = 1; try { [rows, code] = await Promise.all([api.list(), api.code()]); draw(); } catch (x) { if (!rows.length) root.replaceChildren(el('p', { className: 'nil', textContent: api.why(x) }), btn('Thử lại', load)); else toast(api.why(x)); } busy = 0; if (again) { again = 0; return load(); } }
  let t = 0; api.onChange(() => { clearTimeout(t); t = setTimeout(() => { if (!root.hidden) load(); }, 400); }); root.replaceChildren(el('p', { className: 'nil', textContent: 'Đang mở…' })); load();
  return load; // gọi lại mỗi lần mở trang Quản lý
};
