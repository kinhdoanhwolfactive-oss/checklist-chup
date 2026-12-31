// Hàm máy chủ "tai-khoan" trên Supabase Edge Functions: tạo tài khoản, xoá tài khoản, đặt lại mật khẩu.
// Khoá bí mật nằm trong máy chủ Supabase, không có trong file này và không bao giờ ra tới trình duyệt.
import { withSupabase } from 'npm:@supabase/server@1.10.0'

const MAIL = '@checklist.wolfactive.vn' // team đăng nhập bằng tên, Supabase cần email nên ghép tên với đuôi này. Không gửi thư nào tới đây
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, '')
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const long = (pw) => new TextEncoder().encode(pw).length > 72 // giới hạn tính theo byte, chữ có dấu chiếm 2–3 byte
const no = (status, code) => Response.json({ code }, { status })

export default {
  fetch: withSupabase({ auth: ['user', 'publishable'] }, async (req, ctx) => {
    const db = ctx.supabaseAdmin, me = ctx.authMode === 'user' ? ctx.userClaims?.id : null
    const b = await req.json().catch(() => null)
    if (!b || typeof b !== 'object') return no(400, 'bad_request')
    const roleOf = async (id) => { const { data, error } = await db.from('people').select('role').eq('id', id).maybeSingle(); if (error) throw error; return data ? data.role : null }
    const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim()
    const gate = async (isNew) => { const { data, error } = await db.rpc('gate_try', { p_code: text(b.code, 60), p_ip: ip, p_new: isNew }); if (error) throw error; return data }

    const check = () => { // tên dùng để đăng nhập nên không nhận email ở ô này
      const name = text(b.name, 60), job = text(b.job, 60), pw = String(b.pw ?? ''), key = plain(name)
      return { name, job, pw, key, bad: key.length < 2 || name.includes('@') ? 'bad_name' : !job ? 'bad_job' : pw.length < 8 || long(pw) ? 'bad_password' : '' }
    }
    // Tạo tài khoản rồi ghi tên, vị trí, quyền. Ghi hỏng thì xoá luôn, không để lại tài khoản dở dang
    const make = async (role, extra = {}) => {
      const { name, job, pw, key, bad } = check()
      if (bad) return no(400, bad)
      const { data, error } = await db.auth.admin.createUser({ email: key + MAIL, password: pw, email_confirm: true, user_metadata: { name } })
      if (error) return /exists|registered/i.test(error.code + ' ' + error.message) ? no(409, 'name_taken') : /password/i.test(error.code + ' ' + error.message) ? no(400, 'weak_password') : no(500, 'create_failed')
      const { error: e2 } = await db.from('people').upsert({ id: data.user.id, name, job, role })
      if (e2) { await db.auth.admin.deleteUser(data.user.id); return no(500, 'create_failed') }
      return Response.json({ id: data.user.id, role, ...extra })
    }

    try {
      // Ai cũng gọi được: tự tạo tài khoản. Đúng mã team thì duyệt ngay, không thì chờ admin
      if (b.act === 'dangky') {
        const { bad } = check()
        if (bad) return no(400, bad)
        const g = await gate(true)
        if (g === 'day') return no(429, 'too_many_waiting') // chặn người lạ tạo hàng loạt
        return await make(g === 'dung' ? 'team' : 'cho', { gate: g })
      }
      const mine = me && await roleOf(me)
      if (!mine) return no(401, 'signed_out')

      // Người đang chờ nhập mã đúng thì được duyệt ngay. Người bị admin tạm khoá thì không
      if (b.act === 'ma') {
        if (mine !== 'cho') return Response.json({ role: mine, gate: 'dung' })
        const g = await gate(false)
        if (g === 'dung') { const { error } = await db.from('people').update({ role: 'team' }).eq('id', me).eq('role', 'cho'); if (error) throw error }
        return Response.json({ role: g === 'dung' ? 'team' : 'cho', gate: g })
      }

      // Còn lại chỉ admin
      if (mine !== 'admin') return no(403, 'not_admin')
      if (b.act === 'tao') return await make(b.role === 'admin' ? 'admin' : b.role === 'cho' ? 'cho' : 'team')
      const id = String(b.id ?? ''), his = /^[0-9a-f-]{36}$/.test(id) ? await roleOf(id) : null
      if (!his) return no(404, 'not_found')
      if (his === 'admin') return no(400, 'is_admin') // muốn xoá hay đổi mật khẩu một admin thì thu quyền admin trước
      if (b.act === 'xoa') {
        const { error } = await db.rpc('team_drop', { p_id: id }) // mất quyền ngay ở bước này
        if (error) throw error
        const { error: e2 } = await db.auth.admin.deleteUser(id)
        if (e2) console.error('xoa', e2.code, e2.message) // tài khoản trống không còn quyền gì, xoá tay trong Supabase được
        return Response.json({ ok: true })
      }
      if (b.act === 'matkhau') {
        const pw = String(b.pw ?? ''); if (pw.length < 8 || long(pw)) return no(400, 'bad_password')
        const { error } = await db.auth.admin.updateUserById(id, { password: pw })
        if (error) return /password/i.test(error.code + ' ' + error.message) ? no(400, 'weak_password') : no(500, 'failed')
        return Response.json({ ok: true })
      }
      return no(400, 'bad_request')
    } catch (e) {
      console.error(b.act, e?.code, e?.message)
      return no(500, 'failed')
    }
  }),
}
