// Loại sản phẩm, chi tiết và danh sách tấm cần chụp.
// p: 1 = quần, 0 = áo. kind: kiểu dáng dùng cho hình minh hoạ.
// Chia theo menu của wolfactive.vn: Nam, Nữ, Phụ kiện, trong đó quần trước áo sau. w: 1 nữ, 2 phụ kiện, không ghi là nam
const TYPES = [
  { id: 'l2n', n: 'Quần 2 lớp', p: 1, kind: 'two' },
  { id: 'sn', n: 'Quần short 1 lớp', p: 1, kind: 'short' },
  { id: 'bn', n: 'Quần đai belt', p: 1, kind: 'belt' },
  { id: 'jn', n: 'Quần jogger', p: 1, kind: 'jog' },
  { id: 'cn', n: 'Quần bó cơ', p: 1, kind: 'tight' },
  { id: 'on', n: 'Quần lót', p: 2, kind: 'lot' },
  { id: 'tn', n: 'Áo thun', p: 0, kind: 'tee' },
  { id: 'xn', n: 'Áo tanktop, ba lỗ', p: 0, kind: 'tank' },
  { id: 'pn', n: 'Áo polo', p: 0, kind: 'polo' },
  { id: 'kn', n: 'Áo khoác', p: 0, kind: 'jacket' },
  { id: 'dn', n: 'Áo tay dài', p: 0, kind: 'long' },
  { id: 'l2u', n: 'Quần 2 lớp', p: 1, kind: 'two', w: 1 },
  { id: 'su', n: 'Quần short 1 lớp', p: 1, kind: 'short', w: 1 },
  { id: 'bu', n: 'Quần đai belt', p: 1, kind: 'belt', w: 1 },
  { id: 'cu', n: 'Quần bó cơ, legging', p: 1, kind: 'tight', w: 1 },
  { id: 'vu', n: 'Váy, đầm', p: 1, kind: 'skirt', w: 1 },
  { id: 'ou', n: 'Quần lót', p: 2, kind: 'lot', w: 1 },
  { id: 'tu', n: 'Áo thun', p: 0, kind: 'tee', w: 1 },
  { id: 'xu', n: 'Áo tanktop, ba lỗ', p: 0, kind: 'tank', w: 1 },
  { id: 'co', n: 'Áo croptop', p: 0, kind: 'crop', w: 1 },
  { id: 'du', n: 'Áo tay dài', p: 0, kind: 'long', w: 1 },
  { id: 'ru', n: 'Áo bra', p: 0, kind: 'bra', w: 1 },
  { id: 'non', n: 'Nón', p: 2, kind: 'item', w: 2 },
  { id: 'kdn', n: 'Khăn đa năng', p: 2, kind: 'item', w: 2 },
  { id: 'btc', n: 'Bao tay chống nắng', p: 2, kind: 'item', w: 2 },
  { id: 'bib', n: 'Dây đeo bib', p: 2, kind: 'item', w: 2 },
  { id: 'vo', n: 'Vớ thể thao', p: 2, kind: 'item', w: 2 },
];
const TYPE = Object.fromEntries(TYPES.map(t => [t.id, t]));

const FEATS = {
  1: [['tuiBen', 'Túi bên'], ['tuiSau', 'Túi sau'], ['tuiTrong', 'Túi lớp trong'], ['belt', 'Túi đai belt'], ['xeTa', 'Xẻ tà'], ['dayRut', 'Dây rút'], ['phanQuang', 'Phản quang']],
  0: [['phanQuang', 'Phản quang'], ['khoa', 'Khoá kéo, túi']],
  2: [],
};
const BUILTIN = TYPES.map(t => ({ ...t })); // p: 1 quần, 0 áo, 2 phụ kiện
const fullName = t => t.w === 2 || /(^|\s)(nam|nữ)(\s|$)/i.test(t.n) ? t.n : `${t.n} ${t.w ? 'nữ' : 'nam'}`; // tên kèm nam nữ, dùng khi đứng ngoài tab

// Thông số khởi điểm cho máy full-frame
const SET = {
  fullQ: '70 mm, máy dọc, cách 3 m · f/8 · 1/160 · ISO 100',
  fullA: '70 mm, máy dọc, cách 4 m · f/8 · 1/160 · ISO 100',
  crop: '85 mm, máy dọc, cách 1,8 m · f/8 · 1/160 · ISO 100',
  det: '85 mm, cách 1,4–1,6 m · f/8 · 1/160 · ISO 100',
  logo: 'Macro 90–105 mm, hoặc 85 mm ở điểm lấy nét gần nhất · f/8 · 1/160 · ISO 100',
  mac: 'Macro 90–105 mm, hoặc 70 mm ở điểm lấy nét gần nhất · f/11 · đèn xiên 30°',
  ref: '85 mm, cách 1,8 m · f/8 · tắt đèn hai bên, một đèn flash sát ống kính',
  move: '50 mm, máy ngang, cách 5 m · f/8 · 1/200 với đèn flash · chụp liên tục',
  run: '85–135 mm · f/2,8–4 · 1/1000 trở lên · lấy nét bám theo',
  gym: '35–50 mm · f/2,8 · 1/250 · ISO 800–3200',
  vTinh: 'Máy dọc 9:16, 4K 50 hình/giây, 1/100 · chân máy hoặc gimbal · quay 5–8 giây',
  vCan: 'Máy dọc 9:16, 4K 50 hình/giây, 1/100 · 85 mm hoặc macro, đặt chân máy · quay 5 giây',
  vCham: 'Máy dọc 9:16, 100 hình/giây, 1/200, để chiếu chậm · quay 5–8 giây',
  vBelt: 'Máy dọc 9:16, 4K 50 hình/giây, 1/100 · gimbal · quay 10 giây',
  vNgoai: 'Máy dọc 9:16, 4K 50 hình/giây, 1/100, thêm kính ND nếu nắng · gimbal · quay 8–10 giây',
};

const kindOf = p => {
  const k = TYPE[p.t].kind, n = p.n || '';
  if (p.t === 'cu' && /dài/i.test(n)) return 'legging';
  return k;
};

function pantsShots(p, kind, f) {
  const two = kind === 'two', skirt = kind === 'skirt', tight = kind === 'tight' || kind === 'legging', jog = kind === 'jog';
  const it = skirt ? 'váy' : 'quần';
  const s = [
    { id: 'A01', n: 'Mặt trước toàn thân', khung: 'Từ dưới ngực tới hết giày, chừa khoảng 5% trên và dưới', may: 'Chính diện, ống kính cao ngang đùi, khoảng 70 cm', dang: `Đứng thẳng, chân rộng bằng hông, tay thả lỏng và không che ${it}`, see: skirt ? 'Logo, chân váy cân hai bên, cạp nằm ngang' : 'Logo, hai ống dài bằng nhau, cạp nằm ngang', set: 'fullQ' },
    { id: 'A02', n: 'Góc nghiêng 3/4', khung: 'Giống A01', may: 'Giữ nguyên máy, mẫu xoay 45°', dang: 'Chân gần máy bước lên nửa bàn chân, tay buông ra phía sau', see: `Độ dài ${it}, đường sườn, độ ôm ở đùi`, set: 'fullQ' },
    { id: 'A03', n: 'Mặt sau toàn thân', khung: 'Giống A01', may: 'Giữ nguyên máy, mẫu quay lưng', dang: 'Gót chân rộng bằng hông, tay để hai bên', see: 'Form phía sau, túi sau và phản quang không bị tay che', set: 'fullQ' },
    { id: 'A04', n: 'Ngang 90°', khung: 'Giống A01', may: 'Giữ nguyên máy, bên có logo hướng về máy', dang: 'Tay gần máy gập nhẹ ra trước để lộ đường sườn', see: 'Đường sườn, túi bên, độ rộng thật của ống', set: 'fullQ' },
    { id: 'A05', n: 'Cận mặt trước', khung: jog || kind === 'legging' ? `Từ rốn tới dưới gối, ${it} chiếm khoảng 2/3 khung` : `Từ rốn tới ngay trên gối, ${it} chiếm khoảng 2/3 khung`, may: 'Chính diện, ống kính ngang hông', dang: 'Giữ dáng A01, vuốt phẳng vải trước khi bấm', see: 'Logo nét, vải không nhăn gãy, màu đúng mẫu thật', set: 'crop' },
  ];
  if (f.has('tuiBen')) s.push({ id: 'CT01', n: 'Túi bên', khung: 'Từ cạp tới nửa đùi, túi nằm giữa khung', may: 'Lệch 45° về phía sườn, ngang hông', dang: 'Rút điện thoại ra nửa chừng, ngón tay không che miệng túi', see: 'Miệng túi, độ sâu, khoá kéo nếu có', chu: 'Túi hai bên', set: 'det' });
  if (f.has('tuiSau')) s.push({ id: 'CT02', n: 'Túi sau', khung: 'Từ thắt lưng tới giữa mông', may: 'Chính diện sau lưng, ngang hông', dang: 'Vén áo lên, đưa điện thoại vào nửa chừng', see: 'Miệng túi, khoá kéo, điện thoại vừa túi', chu: 'Túi sau', set: 'det' });
  if (two || (f.has('xeTa') && !tight && !jog && !skirt)) s.push({ id: 'CT03', n: two ? 'Xẻ tà và lớp trong' : 'Xẻ tà', khung: 'Từ giữa đùi tới dưới gấu quần', may: 'Lệch 45°, ngang gấu quần', dang: two ? 'Nhấc gối nhẹ, hai ngón vén lớp ngoài để lộ lớp bó' : 'Bước một chân lên để đường xẻ mở ra', see: two ? 'Đường xẻ, lớp trong, độ dài chênh giữa hai lớp' : 'Đường xẻ mở rõ, đường may không tưa chỉ', chu: two ? 'Thiết kế 2 lớp' : 'Thiết kế xẻ tà', set: 'det' });
  if (skirt) s.push({ id: 'CT03', n: 'Lớp quần trong', khung: 'Từ giữa đùi tới dưới gấu váy', may: 'Lệch 45°, ngang gấu váy', dang: 'Hai ngón vén nhẹ một bên váy, chỉ đủ thấy lớp quần', see: 'Có lớp quần bảo hộ, độ dài lớp trong', chu: 'Có lớp quần trong', set: 'det' });
  if (tight) s.push({ id: 'CT03', n: 'Gấu ống', khung: 'Một ống quần, gấu nằm giữa khung', may: 'Lệch 45°, ngang gấu ống', dang: 'Đứng yên, dồn trọng tâm vào chân gần máy', see: 'Gấu ôm sát, không cuộn mép, không hằn da', chu: 'Gấu ôm, không cuộn', set: 'det' });
  if (jog) s.push({ id: 'CT03', n: 'Gấu ống', khung: 'Từ giữa bắp chân tới hết giày', may: 'Lệch 45°, máy đặt thấp ngang cổ chân', dang: 'Gót chân gần máy nhấc nhẹ', see: 'Độ thu ống, bo hoặc khoá ở gấu', chu: 'Ống thu gọn', set: 'det' });
  if (f.has('phanQuang')) s.push({ id: 'CT04', n: 'Phản quang', khung: 'Vùng có dải phản quang, chiếm nửa khung', may: 'Chính diện dải phản quang, đèn flash sát ống kính', dang: 'Đứng yên, nền đen. Đây là tấm duy nhất không dùng nền trắng', see: 'Dải sáng trắng, vẫn đọc được form quần', chu: 'Dải phản quang', set: 'ref' });
  s.push({ id: 'CT05', n: 'Logo', khung: 'Logo rộng khoảng 1/3 khung', may: 'Vuông góc với mặt vải, không chụp xéo', dang: 'Kéo phẳng vải hai bên, tay nằm ngoài khung', see: 'Mép logo sắc, không bong, không nhăn', set: 'logo' });
  s.push({ id: 'CT06', n: f.has('dayRut') ? 'Cạp và dây rút' : 'Cạp', khung: 'Từ trên rốn tới dưới cạp khoảng 10 cm', may: 'Chính diện, ngang cạp', dang: f.has('dayRut') ? 'Vén áo, hai tay kéo nhẹ hai đầu dây rút' : 'Vén áo, hai ngón kéo nhẹ cạp ra trước', see: f.has('dayRut') ? 'Dây rút, độ co giãn, bản cạp' : 'Bản cạp, độ co giãn, không hằn bụng', chu: f.has('dayRut') ? 'Cạp chun có dây rút' : 'Cạp co giãn', set: 'det' });
  s.push({ id: 'CT07', n: 'Cận vải', khung: 'Kín mặt vải, thấy cả một đoạn đường may, một góc vải phẳng để đặt chữ', may: 'Nghiêng nhẹ để đèn xiên nổi thớ vải', dang: 'Tạo một nếp vải mềm, thêm một khung kéo giãn bằng hai ngón', see: 'Thớ vải, lỗ thoáng, đường may đều', chu: 'Tên chất vải của mã này', set: 'mac' });
  if (f.has('tuiTrong')) s.push({ id: 'CT08', n: 'Túi lớp trong', khung: 'Từ cạp tới gấu lớp trong', may: 'Lệch 45°, ngang đùi', dang: 'Một tay vén lớp ngoài, điện thoại nằm gọn trong túi', see: 'Vị trí túi, điện thoại ôm sát đùi', chu: 'Túi lớp trong', set: 'det' });
  if (f.has('belt')) s.push({ id: 'CT09', n: 'Túi đai belt', khung: 'Trọn đai cạp, từ trên rốn tới giữa đùi', may: 'Chính diện, ngang cạp', dang: 'Để điện thoại và gel lộ một nửa, thêm một khung có bình nước ở sau', see: 'Các ngăn, sức chứa, đai không xệ', chu: 'Đai belt tích hợp', set: 'crop' });
  s.push({ id: 'R01', n: 'Chạy bộ trong studio', khung: 'Trọn người, chừa trống phía trước hướng chạy', may: 'Lệch 45°, ống kính ngang hông', dang: 'Chạy tại chỗ, gối trước cao ngang hông, tay đánh ngược chân', see: `${skirt ? 'Váy' : 'Ống quần'} chuyển động tự nhiên, không hớ hênh`, set: 'move' });
  s.push({ id: 'G01', n: 'Squat trong studio', khung: 'Trọn người, chừa khoảng 10% bốn phía', may: 'Lệch 45°, ống kính ngang gối', dang: 'Xuống tới khi đùi song song sàn, ôm tạ đơn trước ngực', see: 'Vải giãn theo đùi, không xuyên thấu, không bó kẹt', set: 'move' });
  return s;
}

function topShots(p, kind, f) {
  const tank = kind === 'tank', bra = kind === 'bra', crop = kind === 'crop', polo = kind === 'polo', jk = kind === 'jacket', long = kind === 'long' || jk;
  const s = [
    { id: 'A01', n: 'Mặt trước toàn thân', khung: 'Từ đỉnh đầu tới hết giày, lấy cả mặt', may: 'Chính diện, ống kính ngang rốn, khoảng 100 cm', dang: 'Đứng thẳng, tay thả lỏng, vai cân, mặt tự nhiên', see: 'Rõ mặt mẫu, logo ngực, hoạ tiết cân, gấu áo nằm ngang', set: 'fullA' },
    { id: 'A02', n: 'Góc nghiêng 3/4', khung: 'Giống A01', may: 'Giữ nguyên máy, mẫu xoay 45°', dang: 'Tay gần máy đưa nhẹ ra sau để lộ sườn áo', see: 'Độ ôm ở ngực và eo, hoạ tiết nối ở sườn', set: 'fullA' },
    { id: 'A03', n: 'Mặt sau toàn thân', khung: 'Từ đỉnh đầu tới hết giày', may: 'Giữ nguyên máy, mẫu quay lưng', dang: 'Tóc dài buộc cao hoặc gạt trước, không che cổ áo', see: 'Chữ và hoạ tiết sau lưng đọc được trọn vẹn', set: 'fullA' },
    { id: 'A04', n: 'Ngang 90°', khung: 'Giống A01', may: 'Giữ nguyên máy, mẫu xoay hẳn sang bên', dang: 'Tay gần máy gập nhẹ ra trước', see: long ? 'Độ dài tay áo, độ dài thân trước và sau' : 'Đường sườn, độ rộng nách, độ dài thân áo', set: 'fullA' },
    { id: 'A05', n: 'Cận mặt trước', khung: bra ? 'Từ đỉnh đầu tới rốn, lấy cả mặt, áo chiếm khoảng nửa khung' : 'Từ đỉnh đầu tới hông, lấy cả mặt, áo chiếm khoảng nửa khung', may: 'Chính diện, ống kính ngang ngực', dang: 'Giữ dáng A01, vuốt phẳng thân áo trước khi bấm', see: 'Rõ mặt mẫu, logo nét, hoạ tiết đủ, màu đúng mẫu thật', set: 'crop' },
    { id: 'CT01', n: polo ? 'Cổ bẻ và nẹp áo' : jk ? 'Cổ đứng và vai' : bra ? 'Quai áo và vai' : 'Cổ và vai', khung: 'Từ cằm tới ngang ngực trên', may: 'Lệch 30°, ngang cổ áo', dang: polo ? 'Mở một nút hoặc nửa khoá, cổ áo đứng form' : jk ? 'Khoá kéo lên hai phần ba' : 'Hơi xoay vai để thấy đường ráp vai', see: polo ? 'Bản cổ, nẹp, nút hoặc khoá' : bra ? 'Bản quai, độ ôm, không hằn vai' : 'Viền cổ phẳng, đường ráp vai đều', chu: polo ? 'Cổ polo đứng form' : jk ? 'Cổ đứng chắn gió' : bra ? 'Quai áo chắc chắn' : 'Cổ áo ôm, không giãn', set: 'det' },
    { id: 'CT02', n: tank || bra ? 'Nách áo' : long ? 'Tay áo và cổ tay' : 'Tay áo', khung: tank || bra ? 'Vùng nách và sườn trên' : long ? 'Từ khuỷu tay tới bàn tay' : 'Từ vai tới khuỷu tay', may: 'Lệch 45° về phía tay áo', dang: tank || bra ? 'Tay gần máy đưa lên ngang vai' : long ? 'Tay gập ngang bụng, cổ tay hướng về máy' : 'Tay hơi rời thân để thấy bo tay', see: tank || bra ? 'Viền nách ôm, không cấn, không hở quá' : 'Bo tay, logo tay áo nếu có', chu: tank || bra ? 'Nách áo thoáng, không cấn' : long ? 'Tay dài ôm vừa' : 'Tay áo thoải mái', set: long ? 'crop' : 'det' },
    { id: 'CT03', n: 'Lưng và hoạ tiết', khung: 'Từ gáy tới thắt lưng', may: 'Chính diện sau lưng, ngang bả vai', dang: 'Hai tay hơi đưa ra trước để vải lưng phẳng', see: 'Chữ, hoạ tiết hoặc khe lưng rõ, không gãy nếp', chu: 'Tên hoạ tiết hoặc bộ sưu tập', set: 'crop' },
  ];
  if (f.has('phanQuang')) s.push({ id: 'CT04', n: 'Phản quang', khung: 'Vùng có chi tiết phản quang, chiếm nửa khung', may: 'Chính diện chi tiết, đèn flash sát ống kính', dang: 'Đứng yên, nền đen. Đây là tấm duy nhất không dùng nền trắng', see: 'Chi tiết sáng trắng, vẫn đọc được form áo', chu: 'Chi tiết phản quang', set: 'ref' });
  s.push(
    { id: 'CT05', n: 'Logo ngực', khung: 'Logo rộng khoảng 1/3 khung', may: 'Vuông góc với mặt vải, không chụp xéo', dang: 'Kéo phẳng vải từ phía sau lưng', see: 'Mép logo sắc, không bong, không nhăn', set: 'logo' },
    { id: 'CT06', n: bra ? 'Chun chân ngực' : 'Gấu áo', khung: bra ? 'Từ chân ngực tới rốn' : crop ? 'Từ chân ngực tới cạp quần' : 'Từ rốn tới dưới hông', may: 'Lệch 45°, ngang gấu áo', dang: bra ? 'Một ngón luồn nhẹ dưới chun' : 'Hai ngón cầm nhẹ mép gấu, thấy xẻ hông nếu có', see: bra ? 'Bản chun, độ co giãn' : 'Đường may gấu, xẻ hông, độ dài áo', chu: bra ? 'Chun bản to, nâng đỡ' : 'Gấu áo gọn', set: 'det' },
    { id: 'CT07', n: 'Cận vải', khung: 'Kín mặt vải, một góc vải phẳng để đặt chữ', may: 'Nghiêng nhẹ để đèn xiên nổi thớ vải', dang: 'Tạo một nếp vải mềm, thêm một khung kéo giãn bằng hai ngón', see: 'Thớ vải, lỗ thoáng, độ mỏng', chu: 'Tên chất vải của mã này', set: 'mac' },
    { id: 'CT08', n: 'Đường may', khung: 'Một đoạn đường may chạy chéo khung', may: 'Vuông góc với đường may', dang: 'Lộn trái áo nếu là flatlock hoặc seamless', see: 'Mũi may đều, phẳng, không chỉ thừa', chu: 'Đường may phẳng, chống cọ xát', set: 'mac' },
  );
  if (f.has('khoa')) s.push({ id: 'CT09', n: 'Khoá kéo và túi', khung: 'Từ ngực tới hông', may: 'Chính diện, ngang bụng', dang: 'Kéo khoá xuống nửa chừng, một tay đặt trong túi', see: 'Đầu khoá, răng khoá, lớp lót, miệng túi', chu: 'Khoá kéo và túi tiện dụng', set: 'crop' });
  s.push(
    { id: 'R01', n: 'Chạy bộ trong studio', khung: 'Trọn người, chừa trống phía trước hướng chạy', may: 'Lệch 45°, ống kính ngang ngực', dang: 'Chạy tại chỗ, gối trước cao ngang hông, tay đánh ngược chân', see: 'Vải bay nhẹ, logo và hoạ tiết vẫn đọc được', set: 'move' },
    { id: 'G01', n: 'Tập tạ trong studio', khung: 'Từ đầu tới gối', may: 'Lệch 30°, ống kính ngang ngực', dang: 'Cuốn tạ đơn, tay gần máy đang ở đỉnh động tác', see: 'Áo không kéo lên hở bụng, vai không căng', set: 'move' },
  );
  return s;
}

const OUT = {
  R02: { id: 'R02', n: 'Chạy ngoài đường chạy', khung: 'Trọn người, bối cảnh chiếm khoảng nửa khung', may: 'Máy thấp ngang gối, mẫu chạy chéo về phía máy', dang: 'Chạy thật 10–15 m, lặp lại 3 lượt', see: 'Sản phẩm nét, nền mờ, nắng xiên buổi sớm hoặc chiều', set: 'run', out: 1 },
  G02: { id: 'G02', n: 'Tập trong phòng gym', khung: 'Trọn người cùng máy tập hoặc kệ tạ', may: 'Lệch 45°, ống kính ngang hông', dang: 'Một động tác thật với tạ đơn, máy kéo hoặc rack', see: 'Màu sản phẩm không ám đèn phòng tập', set: 'gym', out: 1 },
};

// Danh sách khởi đầu cho phụ kiện: nón, vớ, túi, dây đeo
const ITEM_SHOTS = () => [
  { id: 'A01', n: 'Mặt trước', khung: 'Trọn sản phẩm, chừa khoảng 10% bốn phía', may: 'Chính diện, ống kính ngang tâm sản phẩm', dang: 'Đặt hoặc treo thẳng trên nền trắng, vuốt phẳng', see: 'Form thật, logo rõ, màu đúng mẫu thật', set: 'crop' },
  { id: 'A02', n: 'Góc nghiêng 3/4', khung: 'Giống A01', may: 'Xoay sản phẩm 45°, máy cao hơn một chút', dang: 'Giữ nguyên cách đặt của A01', see: 'Độ dày, chiều sâu, đường viền', set: 'crop' },
  { id: 'A03', n: 'Mặt sau', khung: 'Giống A01', may: 'Giữ nguyên máy, xoay sản phẩm 180°', dang: 'Giữ nguyên cách đặt của A01', see: 'Khoá, chun hoặc nút chỉnh cỡ', set: 'crop' },
  { id: 'A04', n: 'Đang đeo hoặc mang', khung: 'Vùng cơ thể mang sản phẩm, sản phẩm chiếm khoảng 1/2 khung', may: 'Lệch 45°, ngang sản phẩm', dang: 'Mẫu đứng tự nhiên, mắt không nhìn máy', see: 'Tỷ lệ thật so với người', set: 'crop' },
  { id: 'CT05', n: 'Logo', khung: 'Logo rộng khoảng 1/3 khung', may: 'Vuông góc với bề mặt', dang: 'Cố định sản phẩm, không để tay che', see: 'Mép logo sắc, không bong', set: 'logo' },
  { id: 'CT06', n: 'Khoá, quai hoặc chun', khung: 'Chi tiết chiếm khoảng 2/3 khung', may: 'Lệch 30°', dang: 'Hai ngón kéo nhẹ để thấy cách dùng', see: 'Cách chỉnh cỡ hoặc đóng mở', chu: 'Dễ điều chỉnh', set: 'logo' },
  { id: 'CT07', n: 'Cận chất liệu', khung: 'Kín bề mặt chất liệu', may: 'Nghiêng nhẹ để đèn xiên nổi thớ', dang: 'Đặt phẳng, tạo một nếp mềm nếu là vải', see: 'Thớ vải, lỗ thoáng, đường may', chu: 'Tên chất liệu', set: 'mac' },
  { id: 'R01', n: 'Đang vận động', khung: 'Nửa người trên hoặc dưới, tuỳ vị trí sản phẩm', may: 'Lệch 45°', dang: 'Chạy tại chỗ, lặp lại vài nhịp', see: 'Sản phẩm giữ đúng vị trí khi chuyển động', set: 'move' },
];

// ---------- checklist quay: cùng loại đồ, danh sách cảnh riêng ----------
// mau: lấy ảnh mẫu của góc chụp nào để hình dung khung hình. need: chỉ hiện khi sản phẩm có chi tiết đó
function clipList(kind, p) {
  if (p === 2) return [
    { id: 'QM01', n: 'Mở đầu 3 giây', khung: 'Sản phẩm lấp gần kín khung ngay từ hình đầu tiên', may: 'Máy lia nhanh vào sản phẩm rồi dừng', dang: kind === 'lot' ? 'Sản phẩm trải phẳng hoặc mặc trên ma-nơ-canh' : 'Tay đưa sản phẩm vào khung, hoặc đang đeo rồi quay lại', see: 'Nhìn 1 giây là biết đang bán món gì', set: 'vTinh', mau: ['A02', 'A01'] },
    { id: 'QT01', n: 'Xoay sản phẩm', khung: 'Trọn sản phẩm, chừa 15% phía trên và 25% phía dưới', may: 'Máy đứng yên, ngang tâm sản phẩm', dang: 'Đặt trên bàn xoay hoặc xoay tay thật đều một vòng', see: 'Đủ mặt trước, bên và sau, logo rõ', set: 'vTinh', mau: ['A01', 'A03'], moi: 1 },
    ...(kind === 'lot' ? [] : [{ id: 'QT02', n: 'Đeo vào, tháo ra', khung: 'Vùng cơ thể mang sản phẩm', may: 'Lệch 45°, ngang sản phẩm', dang: 'Đeo vào, chỉnh cho vừa rồi tháo ra, động tác chậm và gọn', see: 'Cách dùng, độ vừa vặn', set: 'vTinh', mau: ['A04', 'CT06'] }]),
    { id: 'QC01', n: 'Kéo giãn chất liệu', khung: 'Kín bề mặt chất liệu, thấy hai bàn tay', may: 'Cận, nghiêng nhẹ để thấy thớ', dang: 'Kéo giãn rồi thả cho về form', see: 'Độ co giãn, không hở sợi', chu: 'Tên chất liệu', set: 'vCan', mau: ['CT07', 'A01'] },
    { id: 'QC02', n: 'Logo và đường may', khung: 'Logo rộng khoảng 1/3 khung', may: 'Trượt chậm từ đường may tới logo', dang: 'Sản phẩm cố định', see: 'Logo nét, đường may đều', set: 'vCan', mau: ['CT05', 'A01'] },
    ...(kind === 'lot' ? [] : [{ id: 'QV01', n: 'Đang vận động', khung: 'Nửa người có sản phẩm', may: 'Máy theo sát chuyển động', dang: 'Chạy tại chỗ hoặc lắc mạnh vài nhịp', see: 'Sản phẩm giữ đúng vị trí', set: 'vCham', mau: ['R01', 'A04'] }]),
    { id: 'QM02', n: 'Cảnh kết', khung: 'Sản phẩm ở giữa, chừa trống phía trên để chèn chữ', may: 'Máy đứng yên', dang: 'Giữ yên 3 giây', see: 'Đủ chỗ cho giá và nút mua', chu: 'Tên mã, giá, lời mời mua', set: 'vTinh', mau: ['A02', 'A01'] },
  ];
  const quan = p === 1, vay = kind === 'skirt', hai = kind === 'two', it = vay ? 'váy' : quan ? 'quần' : 'áo', khung = quan ? 'Từ dưới ngực tới hết giày' : 'Từ đỉnh đầu tới giữa đùi, lấy cả mặt';
  return [
    { id: 'QM01', n: 'Mở đầu 3 giây', khung: 'Trọn người, mẫu lao vào khung ngay hình đầu tiên', may: 'Máy thấp ngang gối, lia theo mẫu', dang: 'Chạy vụt qua máy, hoặc bật nhảy rồi tiếp đất', see: `Có chuyển động ngay giây đầu, ${it} nằm giữa khung`, set: 'vCham', mau: ['R01', 'R02'] },
    { id: 'QT01', n: 'Đứng trước máy', khung, may: 'Chính diện, máy đứng yên', dang: 'Đứng thẳng, đổi trọng tâm chân một lần', see: `Form ${it} thật, màu đúng hàng thật`, set: 'vTinh', mau: ['A01', 'A05'], moi: 1 },
    { id: 'QT02', n: 'Xoay một vòng', khung, may: 'Máy đứng yên, ngang ' + (quan ? 'hông' : 'ngực'), dang: 'Xoay đều một vòng trong khoảng 5 giây, dừng ở mặt sau 1 giây', see: 'Đủ mặt trước, bên và sau', set: 'vTinh', mau: ['A03', 'A02'], moi: 1 },
    { id: 'QT03', n: 'Đi về phía máy', khung: 'Trọn người, kết thúc ở ' + (quan ? `cận ${it}` : 'cận ngực áo'), may: 'Máy lùi theo mẫu, hoặc đứng yên cho mẫu đi vào', dang: 'Đi tự nhiên 4–5 bước', see: 'Vải chuyển động tự nhiên theo bước', set: 'vTinh', mau: ['A04', 'A01'] },
    ...(quan ? [
      { id: 'QC01', n: 'Cạp co giãn', khung: `Từ trên rốn tới giữa ${it}`, may: 'Chính diện, cận dần vào cạp', dang: 'Hai tay kéo cạp ra rồi thả cho bật về', see: 'Độ đàn hồi, bản cạp, dây rút nếu có', chu: 'Cạp co giãn', set: 'vCan', mau: ['CT06'] },
      { id: 'QC02', n: 'Cất điện thoại vào túi bên', khung: 'Từ cạp tới nửa đùi', may: 'Lệch 45°, đi theo bàn tay', dang: 'Cất điện thoại vào, vỗ nhẹ rồi nhún chân 2 lần', see: 'Túi giữ chắc, không xệ', chu: 'Túi hai bên', set: 'vCan', mau: ['CT01'], need: 'tuiBen' },
      { id: 'QC03', n: 'Cất đồ vào túi sau', khung: 'Từ thắt lưng tới giữa mông', may: 'Phía sau, ngang hông', dang: 'Cất gel hoặc chìa khoá, kéo khoá lại', see: 'Miệng túi, khoá kéo chạy mượt', chu: 'Túi sau', set: 'vCan', mau: ['CT02'], need: 'tuiSau' },
      ...(hai || vay ? [{ id: 'QC04', n: vay ? 'Lớp quần trong' : 'Lộ lớp trong', khung: `Từ giữa đùi tới dưới gấu ${it}`, may: 'Lệch 45°, máy thấp ngang gấu', dang: vay ? 'Bước lên bục, lớp quần bảo hộ vừa đủ thấy' : 'Nhấc gối, một tay vén lớp ngoài', see: 'Lớp trong ôm gọn, không cuộn', chu: vay ? 'Có lớp quần trong' : 'Quần 2 lớp', set: 'vCan', mau: ['CT03'] }] : []),
      { id: 'QC06', n: 'Đồ trong đai belt', khung: 'Trọn đai cạp', may: 'Chính diện rồi đi vòng ra sau lưng', dang: 'Cất điện thoại, gel, bình nước vào từng ngăn rồi chạy tại chỗ', see: 'Đủ ngăn, đai không xệ khi chạy', chu: 'Đai belt tích hợp', set: 'vBelt', mau: ['CT09'], need: 'belt' },
    ] : [
      { id: 'QC01', n: 'Cổ, vai và tay áo', khung: 'Từ cằm tới ngực', may: 'Trượt chậm từ cổ sang vai', dang: 'Đưa tay lên cao rồi hạ xuống', see: 'Đường may phẳng, vai không kéo', set: 'vCan', mau: ['CT01', 'CT02', 'A05'] },
      { id: 'QC04', n: 'Kéo khoá', khung: 'Từ ngực tới hông', may: 'Chính diện, ngang bụng', dang: 'Kéo khoá lên xuống một lượt, cho tay vào túi', see: 'Khoá chạy mượt, miệng túi', chu: 'Khoá kéo và túi tiện dụng', set: 'vCan', mau: ['CT09'], need: 'khoa' },
    ]),
    { id: 'QC05', n: 'Kéo giãn vải', khung: 'Kín mặt vải, thấy hai bàn tay', may: 'Cận, đèn xiên để nổi thớ vải', dang: 'Kéo giãn hai chiều rồi thả ra', see: 'Vải về form ngay, lỗ thoáng', chu: 'Tên chất vải của mã này', set: 'vCan', mau: ['CT07'], moi: 1 },
    { id: 'QC07', n: 'Logo', khung: 'Logo rộng khoảng 1/3 khung', may: 'Trượt chậm ngang qua logo', dang: 'Đứng yên, thở nhẹ', see: 'Logo nét suốt cảnh, không loá', set: 'vCan', mau: ['CT05'] },
    { id: 'QC08', n: 'Phản quang', khung: 'Vùng có chi tiết phản quang', may: 'Tắt đèn, chiếu một đèn pin sát ống kính rồi lia qua', dang: 'Bước đi chậm', see: 'Chi tiết sáng lên rõ khi đèn quét tới', chu: 'Phản quang ban đêm', set: 'vCan', mau: ['CT04'], need: 'phanQuang' },
    { id: 'QV01', n: 'Chạy tại chỗ', khung: 'Trọn người, chừa phía trước hướng chạy', may: 'Lệch 45°, ngang hông', dang: 'Chạy tăng tốc dần trong 6–8 giây', see: quan ? `${vay ? 'Váy' : 'Ống quần'} chuyển động tự nhiên, không hớ hênh` : 'Áo không bị kéo lên, vải bay nhẹ', set: 'vCham', mau: ['R01'] },
    { id: 'QV02', n: quan ? 'Squat' : 'Vươn tay, nâng tạ', khung: 'Trọn người, chừa 15% phía trên và 25% phía dưới', may: quan ? 'Lệch 45°, ngang gối' : 'Lệch 45°, ngang ngực', dang: quan ? 'Squat 3 nhịp, xuống tới khi đùi song song sàn' : 'Nâng tạ đơn qua đầu 3 nhịp', see: quan ? 'Vải giãn theo đùi, không xuyên thấu' : 'Nách và vai thoải mái, áo không hở bụng', set: 'vCham', mau: ['G01'] },
    { id: 'QO01', n: 'Chạy ngoài đường', khung: 'Trọn người, bối cảnh chiếm khoảng nửa khung', may: 'Gimbal chạy song song, thêm một lượt đón đầu', dang: 'Chạy thật 15–20 m, lặp lại 3 lượt', see: 'Sản phẩm nét suốt cảnh, nắng sớm hoặc chiều', set: 'vNgoai', mau: ['R02'] },
    { id: 'QO02', n: 'Trong phòng gym', khung: 'Trọn người cùng máy tập hoặc kệ tạ', may: 'Gimbal đi vòng nửa cung quanh mẫu', dang: 'Một bài tập thật, đủ 4–5 nhịp', see: 'Màu sản phẩm không ám đèn phòng tập', set: 'vNgoai', mau: ['G02'] },
    { id: 'QM02', n: 'Cảnh kết', khung: 'Nửa người có sản phẩm, chừa trống phía trên để chèn chữ', may: 'Máy đứng yên', dang: 'Đứng tự tin, giữ yên 3 giây', see: 'Đủ chỗ cho giá và nút mua', chu: 'Tên mã, giá, lời mời mua', set: 'vTinh', mau: ['A05', 'A01'] },
  ];
}
const isClip = id => id[0] === 'Q'; // mã cảnh quay luôn bắt đầu bằng Q
const NEW_SET = { QM: 'vTinh', QT: 'vTinh', QC: 'vCan', QV: 'vCham', QO: 'vNgoai' }; // thông số sẵn cho cảnh team thêm
const MAIN_ONLY = /^(O|QM|QO)$/; // nhóm chỉ làm ở màu chính
function baseClips(p, main) {
  const t = TYPE[p.t], f = new Set(p.f || []), sm = (typeof SAMPLES === 'object' && SAMPLES[t.from || t.id]) || {};
  return (t.kind === 'blank' ? [] : clipList(kindOf(p), t.p)).filter(x => (!x.need || f.has(x.need)) && (main || x.moi))
    .map(({ mau, moi, ...x }) => ({ ...x, grp: x.id.slice(0, 2), need: x.need || '', near: 0, imgs: [...new Set(mau.flatMap(k => (sm.shots || {})[k] || []))].slice(0, 2) }))
    .map(x => x.imgs.length || t.p !== 2 || !sm.cover ? x : { ...x, imgs: [sm.cover] });
}

// Tấm nào chỉ hiện khi sản phẩm có chi tiết tương ứng
function needOf(id, t) {
  if (t.p === 2) return '';
  if (!t.p) return { CT04: 'phanQuang', CT09: 'khoa' }[id] || '';
  if (id === 'CT03') return t.kind === 'short' || t.kind === 'belt' ? 'xeTa' : '';
  return { CT01: 'tuiBen', CT02: 'tuiSau', CT04: 'phanQuang', CT08: 'tuiTrong', CT09: 'belt' }[id] || '';
}

function baseShots(p, colorName = '', main = false) {
  const f = new Set(p.f || []), t = TYPE[p.t], kind = kindOf(p);
  // vài mã có màu khác nhau về túi, web ghi ngay trong tên màu
  if (/có túi sau/i.test(colorName)) f.add('tuiSau');
  if (/không túi 2 bên/i.test(colorName)) f.delete('tuiBen');
  const s = t.kind === 'blank' ? [] : t.p === 2 ? ITEM_SHOTS().filter(x => kind !== 'lot' || !/^(A04|R01)$/.test(x.id)) : t.p ? pantsShots(p, kind, f) : topShots(p, kind, f);
  if (main && t.kind !== 'blank' && kind !== 'lot') s.push({ ...OUT.R02 }, { ...OUT.G02 });
  for (const x of s) { x.grp = /^A/.test(x.id) ? 'A' : /^CT/.test(x.id) ? 'CT' : x.out ? 'O' : 'V'; x.need = needOf(x.id, t); const sm = (typeof SAMPLES === 'object' && SAMPLES[t.from || t.id]) || {}; x.imgs = (sm.shots || {})[x.id] || []; x.near = (sm.near || []).includes(x.id) ? 1 : 0; }
  return s;
}

// Chỉnh sửa của team, mỗi mục là một tài liệu: khoá "<phạm vi>_<mã tấm>".
// Phạm vi là một loại (vd "sn"), hoặc "quan", "ao" cho mọi quần, mọi áo.
const ANGLES = new Map();
const GRPS = { A: 'Ảnh chuẩn', CT: 'Ảnh chi tiết', V: 'Vận động trong studio', O: 'Bối cảnh thật' };
const VGRPS = { QM: 'Mở đầu và kết', QT: 'Toàn thân', QC: 'Quay chi tiết', QV: 'Vận động trong studio', QO: 'Bối cảnh thật' };
const baseOf = (p, colorName, main, clip) => clip ? baseClips(p, main) : baseShots(p, colorName, main);
const EDITABLE = ['n', 'khung', 'may', 'dang', 'see', 'chu', 'so', 'link', 'imgs', 'wb', 'off', 'o'];
const wideOf = tid => ['ao', 'quan', 'khac'][TYPE[tid].p];

// Loại đồ do team thêm, đổi tên, đổi chỗ hoặc xoá. doc: {id, n, w: 0 nam | 1 nữ | 2 phụ kiện, from, img, off, o: vị trí}
function registerTypes(docs) {
  TYPES.length = 0; for (const k in TYPE) delete TYPE[k];
  const by = Object.fromEntries(docs.map(d => [d.id, d]));
  for (const b of BUILTIN) TYPES.push({ ...b, ...(by[b.id] ? { n: by[b.id].n || b.n, img: by[b.id].img || '', off: by[b.id].off ? 1 : 0, o: by[b.id].o } : {}) });
  for (const d of docs) if (!BUILTIN.some(b => b.id === d.id)) {
    const b = BUILTIN.find(x => x.id === d.from);
    TYPES.push({ id: d.id, n: d.n || 'Chưa đặt tên', w: d.w, p: b ? b.p : 2, kind: b ? b.kind : d.from === 'trong' ? 'blank' : 'item', from: b ? b.from || b.id : '', img: d.img || '', custom: 1, off: d.off ? 1 : 0, o: d.o });
  }
  TYPES.forEach((t, i) => { TYPE[t.id] = t; if (!Number.isFinite(t.o)) t.o = (i + 1) * 1000; });
}
registerTypes([]);
const angleKey = (scope, id) => scope + '_' + id;
const layer = (shot, doc) => { if (!doc) return shot; const o = { ...shot }; for (const k of EDITABLE) if (doc[k] !== undefined) o[k] = doc[k]; return o; };

// Vị trí sẵn trong nhóm, tính theo danh sách đủ chi tiết của loại đồ, nên mã ít chi tiết vẫn giữ đúng thứ tự. Góc team thêm đứng cuối nhóm.
// Kéo đổi chỗ thì ghi o vào tài liệu của góc đó ở riêng loại đồ đang mở
const RANK = {}, rankOf = (tid, id, clip) => { const t = TYPE[tid], k = `${t.kind}|${t.p}|${!!clip}`, r = RANK[k] ||= Object.fromEntries(baseOf({ t: tid, n: '', f: FEATS[t.p].map(f => f[0]) }, '', true, clip).map((x, i) => [x.id, (i + 1) * 1000])); return r[id] || 100000 + (+(String(id).match(/\d+$/) || [0])[0]) * 1000; };

// Danh sách tấm (hoặc cảnh quay nếu clip) cho một màu của một mã, đã áp chỉnh sửa. all: giữ cả tấm đã xoá.
function shotsFor(p, colorName = '', main = false, all = false, clip = false) {
  const f = new Set(p.f || []), scopes = [wideOf(p.t), p.t];
  let s = baseOf(p, colorName, main, clip).map(x => scopes.reduce((a, sc) => layer(a, ANGLES.get(angleKey(sc, x.id))), x));
  for (const d of ANGLES.values()) if (d.neu && isClip(d.id) === !!clip && scopes.includes(d.sc) && (!d.need || f.has(d.need)) && (main || !MAIN_ONLY.test(d.grp))) {
    if (d.sc !== p.t && (ANGLES.get(angleKey(p.t, d.id)) || {}).neu) continue; // loại này có bản riêng cùng mã
    let x = layer({ id: d.id, grp: d.grp, need: d.need || '', set: d.grp === 'A' ? ['fullA', 'fullQ', 'crop'][TYPE[p.t].p] : d.grp === 'CT' ? 'det' : d.grp === 'V' ? 'move' : NEW_SET[d.grp] || 'run', neu: 1, sc: d.sc }, d);
    if (d.sc !== p.t) x = layer(x, ANGLES.get(angleKey(p.t, d.id)));
    s.push(x);
  }
  if (!all) s = s.filter(x => !x.off);
  const g = Object.keys(clip ? VGRPS : GRPS); s = s.map(x => ({ ...x, o: Number.isFinite(x.o) ? x.o : rankOf(p.t, x.id, clip) })); return s.map((x, i) => [x, i]).sort((a, b) => g.indexOf(a[0].grp) - g.indexOf(b[0].grp) || a[0].o - b[0].o || a[1] - b[1]).map(x => x[0]);
}

// Thứ tự lên web: màu chính tối đa 10 tấm, màu còn lại 3 tấm. A01 luôn là ảnh đại diện.
const WEB_MAX = 10;
function webOrder(p, shots, main) {
  const by = Object.fromEntries(shots.map(s => [s.id, s]));
  if (TYPE[p.t].p === 2) { const l = shots.filter(s => s.wb !== 0).map(s => s.id); return main ? l.slice(0, WEB_MAX) : l.slice(0, 3); }
  if (!main) return ['A01', 'A05', 'A03'].filter(x => by[x]);
  const ok = x => by[x] && (x === 'A01' || by[x].wb !== 0);
  const head = ['A01', 'A05', 'A02', 'A03'].filter(ok), tail = ['CT07', 'R02', 'G02'].filter(ok);
  const more = shots.filter(s => s.wb === 1 && !head.includes(s.id) && !tail.includes(s.id)).map(s => s.id); // tấm team chọn được ưu tiên
  const pr = TYPE[p.t].p ? ['CT09', 'CT08', 'CT02', 'CT01', 'CT03', 'CT04', 'CT06'] : ['CT09', 'CT03', 'CT01', 'CT04', 'CT02', 'CT08'];
  const auto = pr.filter(x => ok(x) && !more.includes(x)).slice(0, Math.max(0, Math.min(3, WEB_MAX - head.length - tail.length) - more.length));
  const mid = shots.map(s => s.id).filter(x => more.includes(x) || auto.includes(x)).sort((a, b) => (pr.indexOf(a) + 99) % 99 - (pr.indexOf(b) + 99) % 99);
  return [...head, ...mid, ...tail];
}

const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
const fileName = (code, sl, id) => `WA_${code}_${sl}_${id}.${isClip(id) ? 'mp4' : 'jpg'}`;

// Tên màu tiếng Việt sang mã màu, dùng cho chấm màu khi chưa có ảnh
const HUES = [[/7 màu/i, '#1b1c1f'], [/cờ đỏ|đỏ đô/i, '#9c1f2e'], [/đỏ cam/i, '#e5532d'], [/đỏ pastel/i, '#e07b78'], [/^đỏ/i, '#d32b2f'], [/ruốc/i, '#8f3f5b'], [/hồng/i, '#e8638f'], [/vàng/i, '#f2c230'], [/^cam/i, '#f0762a'], [/be\b|beige/i, '#d9c7a8'], [/nâu/i, '#6d4a3a'], [/tím/i, '#7a55b8'],
  [/navy|navi|than|xanh đen/i, '#22304f'], [/neon/i, '#c6e63a'], [/mint/i, '#8fdcc4'], [/ngọc|lục/i, '#1f9e92'], [/rêu/i, '#6c7355'], [/pastel/i, '#7fc6dc'], [/xanh lá/i, '#3f9b52'], [/xanh|blue/i, '#2f7fd0'], [/xám (chì|đậm|khói)/i, '#5b5f66'], [/xám/i, '#8d9299'], [/trắng/i, '#f4f4f2'], [/camo/i, '#6f7467'], [/đen/i, '#1f2024']];
const hexOf = n => { const s = (n || '').trim(); return /^đen/i.test(s) ? '#1f2024' : /^trắng/i.test(s) ? '#f4f4f2' : (HUES.find(([r]) => r.test(s)) || [0, '#b9bcc2'])[1]; };
