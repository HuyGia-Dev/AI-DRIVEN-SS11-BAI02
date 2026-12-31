# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào và quyết gì |
|---|---|---|---|
| 1 | Đọc `server/index.js`, `server/db.js`, và `tests/booking-basics.test.js`. Hãy liệt kê đầy đủ các hành vi của các đường API (`/api/health`, `/api/rooms`, `/api/bookings`, `/api/bookings/:id/cancel` và đường `/api/` lạ) trong `server/index.js` mà bộ test hiện tại (`tests/booking-basics.test.js`) CHƯA canh. Không sửa bất kỳ tệp nào, chỉ trả về danh sách cụ thể kèm đường dẫn/dòng mã tương ứng. | Liệt kê 6 nhóm hành vi chưa có test (`GET /api/health`, `GET /api/rooms?date=`, `GET /api/bookings?owner=`, các nhánh validation/`skipConflicts` của `POST /api/bookings`, toàn bộ nhánh `scope: 'following'` khi hủy, và `/api/` lạ `404`). | Đối chiếu lại từng dòng trong `server/index.js` và `tests/booking-basics.test.js`, sau đó tự thử làm hỏng `GET /api/rooms?date=` thấy `npm test` vẫn 9/9 xanh. |
| 2 | Đọc `server/index.js`, `tests/booking-basics.test.js` và `tests/support/app-server.js`. Hãy viết thêm tệp test mới `tests/characterization.test.js` (không sửa `tests/booking-basics.test.js`, `server/`, hay `src/`) kiểm tra hành vi giữ nguyên cho 4 hành vi chưa được bộ test hiện tại canh (`GET /api/rooms?date=`, `GET /api/bookings?owner=`, `POST /api/bookings` `skipConflicts: true`, `PATCH /api/bookings/:id/cancel` `scope: 'following'`). Chạy `npm test` để xác nhận tất cả test đều xanh ngay lập tức. KHÔNG sửa `server/` hay `src/` và KHÔNG chạy `git commit`. | Tạo `tests/characterization.test.js` gồm 6 test cho 4 hành vi, chạy `npm test` đạt `15/15` pass (`9` cũ + `6` mới). | Đọc toàn bộ `tests/characterization.test.js`, tự làm hỏng lần lượt 4 chỗ tương ứng trong `server/index.js` và thấy mỗi lần đều báo Đỏ, khôi phục sạch rồi commit riêng tệp test (`0400a97`). |
| 3 | Đọc `server/index.js` và `server/db.js`. Hãy tách toàn bộ phần xử lý phòng/lịch đặt (`getCurrentLocalDateTime`, `isBookingNotStarted`, truy vấn phòng kèm `bookedSlots`, lấy danh sách lịch đặt, kiểm tra/tạo lịch đơn lẻ và lịch lặp, hủy lịch `single`/`following`) từ `server/index.js` ra tệp mới `server/bookings.js` rồi dừng lại: giữ nguyên tuyệt đối mã trạng thái HTTP, nội dung JSON trả về, thứ tự sắp xếp và dữ liệu lưu trong SQLite. Tuyệt đối KHÔNG sửa `tests/` hoặc `src/`. Chạy `npm test`, `git status --short` và `git diff --stat -- tests` rồi dừng, KHÔNG commit. | Tạo `server/bookings.js` (xuất `listRooms`, `listBookings`, `createBooking`, `cancelBooking`, ...), rút gọn `server/index.js` còn 114 dòng, chạy `npm test` đạt `15/15` pass. | Đọc kỹ `server/bookings.js` và `server/index.js`, tự chạy `npm test` (`15/15` pass), kiểm `git diff --stat -- tests` (trống), commit (`3b3d98e`), rồi mở web đi qua cả 3 màn hình để xác nhận UI không đổi. |

## 2. Kết quả test

| Mốc | Lệnh | Dòng tổng kết (tests, pass, fail) | Dòng lỗi chính | Commit |
|---|---|---|---|---|
| Trước khi làm | `npm test` | `# tests 9, # pass 9, # fail 0` | (không có) | `df1f695` |
| Sau khi thêm test giữ hành vi | `npm test` | `# tests 15, # pass 15, # fail 0` | (không có) | `0400a97` |
| Sau khi tách `server/bookings.js` | `npm test` | `# tests 15, # pass 15, # fail 0` | (không có) | `3b3d98e` |

## 3. Thử làm hỏng

| Làm hỏng chỗ nào | Test đỏ hay xanh | Mình làm gì tiếp |
|---|---|---|
| Trước khi thêm test: bỏ truy vấn `bookedSlots` ở `GET /api/rooms?date=` trong `server/index.js` | Xanh (`9/9` pass) | Xác nhận bộ test cũ chưa canh `GET /api/rooms?date=`, khôi phục `server/index.js` và giao agent viết test bổ sung. |
| Sau khi thêm test: bỏ lọc `status = 'booked'` ở `GET /api/rooms?date=` | Đỏ (`14` pass, `1` fail ở test #10) | Xác nhận test #10 bắt được lỗi lịch `cancelled` lọt vào `bookedSlots`, khôi phục `server/index.js`. |
| Sau khi thêm test: bỏ `WHERE b.owner = ?` ở `GET /api/bookings` | Đỏ (`10` pass, `5` fail ở test #11–#15) | Xác nhận test lọc theo `owner` bắt được lỗi ngay, khôi phục `server/index.js`. |
| Sau khi thêm test: bỏ `&& !skipConflicts` ở `POST /api/bookings` | Đỏ (`14` pass, `1` fail ở test #12) | Xác nhận test `skipConflicts: true` bắt được lỗi trả `409` thay vì `201`, khôi phục `server/index.js`. |
| Sau khi thêm test: đổi `date >= ?` thành `date > ?` ở nhánh `cancel` `scope: 'following'` | Đỏ (`14` pass, `1` fail ở test #14) | Xác nhận test `following` bắt được lỗi bỏ sót buổi được chọn, khôi phục `server/index.js`. |

## 4. Một chỗ agent làm lệch hoặc làm thiếu

- Lệch gì: Không có chỗ sai hành vi khi tách `server/bookings.js` (`git diff --stat -- tests` trống và `15/15` test qua ngay); khi chạy `npm install` để mở web, npm cập nhật `package-lock.json` nên cần kiểm soát để không commit nhầm.
- Phát hiện bằng cách nào: Kiểm tra `git status --short`, đọc toàn bộ `server/bookings.js` và `server/index.js`, chạy `npm test` cùng `git diff --stat -- tests`, và mở web kiểm tra đủ 3 màn hình.
- Đã xử lý và kiểm lại ra sao: Chạy `git restore package-lock.json`, lưu kết quả test và 3 ảnh chụp màn hình vào `evidence/`.

## 5. Giải thích bằng lời của mình

- **Test nào canh quy tắc, nó gửi gì và mong gì?**
  - Test `GET /api/rooms?date=`: tạo cả lịch `booked` và lịch `cancelled` rồi gọi `GET /api/rooms?date=2099-07-01`, mong `bookedSlots` chỉ chứa khung giờ đang `booked` sắp theo `startTime` tăng dần.
  - Test `GET /api/bookings?owner=Linh`: tạo lịch cho nhiều người (`Linh`, `Minh`), gọi lọc `owner=Linh`, mong chỉ trả lịch của `Linh`, đủ trường (`roomName`, `seriesId`, ...) và xếp tăng dần theo ngày/giờ/id.
  - Test `POST /api/bookings` với `skipConflicts: true`: tạo trước lịch chặn ở tuần thứ 2 rồi đặt lặp 4 tuần với `skipConflicts: true`, mong `201` với `createdCount: 3` và 3 ngày trống.
  - Các test `PATCH /api/bookings/:id/cancel` `scope: 'following'`: gửi hủy chuỗi hỗn hợp (có buổi đã qua, đã hủy, tương lai) và chuỗi đã qua hoàn toàn; mong giữ nguyên buổi trước ngày chọn và buổi đã qua, trả đúng `cancelledIds` tương lai, hoặc từ chối `409` khi toàn bộ phạm vi đều đã qua.
- **Bộ test còn chưa canh điều gì?**
  - Chưa viết test cho `GET /api/health`, các nhánh lỗi `400` khi thiếu trường bắt buộc/sai `weeks`, `roomId` không tồn tại, phương thức `POST` thay cho `PATCH` ở `/cancel`, và các đường dẫn `/api/` không tồn tại (`404`).
