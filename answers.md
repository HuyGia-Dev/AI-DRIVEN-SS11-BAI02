# Bài 09 — Dọn máy chủ mà không đổi hành vi (`ex09/app`)

## 1. Liệt kê hành vi API chưa được bộ test canh và kiểm chứng làm hỏng

Trước khi tách `server/index.js`, đã giao agent đối chiếu `server/index.js` với `tests/booking-basics.test.js`. Các nhóm hành vi chưa được canh gồm:
1. `GET /api/rooms` và `GET /api/rooms?date=YYYY-MM-DD`: chưa test lần nào (danh sách phòng theo `id`, trường `bookedSlots` sắp xếp theo `start_time ASC`, loại trừ lịch `cancelled`).
2. `GET /api/bookings?owner=...`: chưa kiểm tra lọc theo `owner`, thứ tự sắp xếp `date ASC, start_time ASC, id ASC`, và đủ cấu trúc trả về (`roomName`, `seriesId`, ...).
3. `POST /api/bookings` ở các nhánh: thiếu trường/sai định dạng ngày (`400`), `repeatWeekly` với `weeks` ngoài `[2..12]` (`400`), trùng toàn bộ tuần (`409`), và đặt lặp `skipConflicts: true` chỉ tạo các tuần trống (`201` kèm `createdCount`, `seriesId`, `dates`).
4. `PATCH/POST /api/bookings/:id/cancel` nhánh `scope: 'following'`: chưa có test nào cho hủy chuỗi từ một ngày trở đi trên chuỗi hỗn hợp, giữ nguyên buổi trước ngày chọn, từ chối `409` nếu mọi buổi trong phạm vi đều đã qua, và các đường `/api/` lạ (`404`).
5. `GET /api/health` (`200 {ok: true}`) và đường dẫn API sai method/không tồn tại (`404`).

- **Kiểm chứng làm hỏng trên bộ test cũ (`9` test):**
  - Tạm sửa `GET /api/rooms` trong `server/index.js` để bỏ truy vấn `bookedSlots` (luôn trả `rooms` dù có `?date=...`).
  - Chạy `npm test`: kết quả vẫn **xanh 9/9** (`# tests 9, # pass 9, # fail 0`), chứng minh bộ test ban đầu không phát hiện được khi `GET /api/rooms?date=...` hỏng. Đã `git restore server/index.js` ngay sau đó.

## 2. Bổ sung characterization tests trước khi tách và làm hỏng từng chỗ

- Giao agent tạo tệp `tests/characterization.test.js` (không sửa `tests/booking-basics.test.js` hay `server/`) kiểm tra 4 nhóm hành vi còn thiếu (`6` test mới, tổng cộng `15` test):
  1. `GET /api/rooms?date=...` trả đủ 3 phòng kèm `bookedSlots` tăng dần theo `startTime` và loại trừ lịch `cancelled`.
  2. `GET /api/bookings?owner=...` lọc đúng `owner`, trả đủ trường (`roomName`, `seriesId`, ...) và sắp xếp theo `date, startTime, id`.
  3. `POST /api/bookings` với `repeatWeekly: true` + `skipConflicts: true` bỏ qua tuần trùng, tạo đúng các tuần trống và trả `{ok: true, createdCount: 3, seriesId, dates}`.
  4. `PATCH /api/bookings/:id/cancel` với `{scope: 'following'}`: chuỗi hỗn hợp chỉ hủy buổi `booked` chưa bắt đầu từ ngày chọn trở đi; giữ buổi tương lai trước ngày chọn; từ chối `409` nếu các buổi trong phạm vi đều đã qua.
- Chạy `npm test`: **15/15 test xanh ngay lập tức**.
- **Làm hỏng từng chỗ để thấy đỏ (rồi khôi phục `server/index.js`):**
  1. Bỏ lọc `AND status = 'booked'` ở `GET /api/rooms?date=` → `npm test` **Đỏ** (`14` pass, `1` fail tại test #10).
  2. Bỏ lọc `WHERE b.owner = ?` ở `GET /api/bookings` → `npm test` **Đỏ** (`10` pass, `5` fail tại các test #11–#15).
  3. Bỏ điều kiện `&& !skipConflicts` ở `POST /api/bookings` → `npm test` **Đỏ** (`14` pass, `1` fail tại test #12).
  4. Đổi `date >= ?` thành `date > ?` ở nhánh `cancel` `scope: 'following'` → `npm test` **Đỏ** (`14` pass, `1` fail tại test #14).
- Đã commit riêng tệp test mới tại `0400a97` (`Tests: bo sung test giu hanh vi truoc khi tach server`).

## 3. Tách phần xử lý lịch đặt ra `server/bookings.js`

- Giao agent tách `getCurrentLocalDateTime`, `isBookingNotStarted`, `listRooms`, `listBookings`, `createBooking`, `cancelBooking` từ `server/index.js` sang tệp mới `server/bookings.js`, giữ nguyên tuyệt đối mã trạng thái, JSON trả về và truy vấn SQLite; `server/index.js` chỉ còn HTTP server, `/api/health`, routing và phục vụ frontend.
- Kiểm chứng sau tách:
  - `npm test`: **15/15 test pass** (`fail 0`, lưu ở `evidence/test-results.txt`).
  - `git status`: chỉ thay đổi `server/index.js` và thêm `server/bookings.js`.
  - `git diff --stat -- tests`: **trống** (không chạm vào bất kỳ tệp test nào).
- Commit tại `3b3d98e` (`Refactor: tach xu ly lich dat ra server/bookings.js`).

## 4. Kiểm tra web qua 3 màn hình

- Chạy `npm run server` và `npm run dev` (`http://localhost:5190`), đi qua cả 3 màn hình:
  1. `Đặt phòng`: đặt thử lịch `Kiểm tra sau tách server` ngày `05/01/2027` (`09:00–10:00`) → hiện `Đã đặt phòng` (`evidence/01-screen-dat-phong.png`).
  2. `Phòng họp`: chọn `14/12/2026` → hiển thị `Phòng Sen` (`09:00–10:00 đã đặt`), `Phòng Trúc` (`13:30–14:30 đã đặt`), `Phòng Mai` (`Còn trống cả ngày`) (`evidence/02-screen-phong-hop.png`).
  3. `Lịch của tôi`: hiển thị đầy đủ lịch của `Nam` gồm cả thẻ `Kiểm tra sau tách server` (`05/01/2027 · 09:00–10:00`) mới đặt (`evidence/03-screen-lich-cua-toi.png`).
