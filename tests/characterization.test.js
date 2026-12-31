import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {startTestServer} from './support/app-server.js';

let app;
before(async () => { app = await startTestServer(); });
after(async () => { await app.stop(); });

const localDateOffset = (days) => {
  const now = new Date();
  now.setDate(now.getDate() + days);
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

test('GET /api/rooms?date=... trả đủ phòng kèm bookedSlots tăng dần theo startTime và loại trừ lịch đã hủy', async () => {
  const targetDate = '2099-07-01';
  assert.equal((await app.book({roomId: 1, owner: 'Lan', title: 'Chiều', date: targetDate, startTime: '14:00', endTime: '15:00'})).status, 201);
  assert.equal((await app.book({roomId: 1, owner: 'Lan', title: 'Sáng', date: targetDate, startTime: '09:00', endTime: '10:00'})).status, 201);
  assert.equal((await app.book({roomId: 1, owner: 'Lan', title: 'Trưa sẽ hủy', date: targetDate, startTime: '11:00', endTime: '12:00'})).status, 201);
  assert.equal((await app.book({roomId: 1, owner: 'Lan', title: 'Ngày khác', date: '2099-07-02', startTime: '08:00', endTime: '09:00'})).status, 201);
  assert.equal((await app.book({roomId: 2, owner: 'Lan', title: 'Phòng 2', date: targetDate, startTime: '10:30', endTime: '11:30'})).status, 201);

  const toCancel = (await app.listBookings()).find((item) => item.title === 'Trưa sẽ hủy');
  assert.equal((await app.api(`/api/bookings/${toCancel.id}/cancel`, 'PATCH', {scope: 'single'})).status, 200);

  const response = await app.api(`/api/rooms?date=${targetDate}`);
  assert.equal(response.status, 200);
  assert.deepEqual(
    response.body.map(({id, name, capacity}) => ({id, name, capacity})),
    [
      {id: 1, name: 'Phòng Sen', capacity: 6},
      {id: 2, name: 'Phòng Trúc', capacity: 10},
      {id: 3, name: 'Phòng Mai', capacity: 20},
    ],
  );
  assert.deepEqual(response.body[0].bookedSlots, [
    {startTime: '09:00', endTime: '10:00'},
    {startTime: '14:00', endTime: '15:00'},
  ]);
  assert.deepEqual(response.body[1].bookedSlots, [
    {startTime: '10:30', endTime: '11:30'},
  ]);
  assert.deepEqual(response.body[2].bookedSlots, []);
});

test('GET /api/bookings?owner=... lọc đúng chủ sở hữu, trả đủ trường và sắp xếp theo date, startTime, id', async () => {
  assert.equal((await app.book({roomId: 2, owner: 'Linh', title: 'Lịch ngày sau', date: '2099-08-05', startTime: '14:00', endTime: '15:00'})).status, 201);
  assert.equal((await app.book({roomId: 1, owner: 'Linh', title: 'Lịch trưa', date: '2099-08-02', startTime: '11:00', endTime: '12:00'})).status, 201);
  assert.equal((await app.book({roomId: 3, owner: 'Linh', title: 'Lịch sáng phòng 3', date: '2099-08-02', startTime: '09:00', endTime: '10:00'})).status, 201);
  assert.equal((await app.book({roomId: 2, owner: 'Linh', title: 'Lịch sáng phòng 2', date: '2099-08-02', startTime: '09:00', endTime: '10:00'})).status, 201);
  assert.equal((await app.book({roomId: 1, owner: 'Minh', title: 'Lịch người khác', date: '2099-08-02', startTime: '09:00', endTime: '10:00'})).status, 201);
  const seriesRes = await app.book({
    roomId: 1, owner: 'Linh', title: 'Chuỗi của Linh', date: '2099-08-10', startTime: '15:00', endTime: '16:00', repeatWeekly: true, weeks: 2,
  });
  assert.equal(seriesRes.status, 201);

  const response = await app.api('/api/bookings?owner=Linh');
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 6);
  assert.ok(response.body.every((item) => item.owner === 'Linh'));
  assert.deepEqual(
    response.body.map((item) => item.title),
    ['Lịch sáng phòng 3', 'Lịch sáng phòng 2', 'Lịch trưa', 'Lịch ngày sau', 'Chuỗi của Linh', 'Chuỗi của Linh'],
  );

  const [first, , , , firstSeries] = response.body;
  assert.equal(typeof first.id, 'number');
  assert.deepEqual(
    {
      roomId: first.roomId,
      roomName: first.roomName,
      owner: first.owner,
      title: first.title,
      date: first.date,
      startTime: first.startTime,
      endTime: first.endTime,
      status: first.status,
      seriesId: first.seriesId,
    },
    {
      roomId: 3,
      roomName: 'Phòng Mai',
      owner: 'Linh',
      title: 'Lịch sáng phòng 3',
      date: '2099-08-02',
      startTime: '09:00',
      endTime: '10:00',
      status: 'booked',
      seriesId: null,
    },
  );
  assert.equal(firstSeries.seriesId, seriesRes.body.seriesId);
  assert.equal(firstSeries.roomName, 'Phòng Sen');
});

test('POST /api/bookings với repeatWeekly và skipConflicts bỏ qua tuần trùng và tạo các tuần trống', async () => {
  assert.equal((await app.book({
    roomId: 1, owner: 'Bình', title: 'Lịch chặn tuần 2', date: '2099-09-10', startTime: '09:30', endTime: '10:30',
  })).status, 201);

  const response = await app.book({
    roomId: 1,
    owner: 'An',
    title: 'Họp định kỳ bỏ trùng',
    date: '2099-09-03',
    startTime: '09:00',
    endTime: '10:00',
    repeatWeekly: true,
    weeks: 4,
    skipConflicts: true,
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.ok, true);
  assert.equal(response.body.createdCount, 3);
  assert.equal(typeof response.body.seriesId, 'string');
  assert.ok(response.body.seriesId.length > 0);
  assert.deepEqual(response.body.dates, ['2099-09-03', '2099-09-17', '2099-09-24']);

  const saved = (await app.api('/api/bookings?owner=An')).body;
  assert.deepEqual(saved.map((item) => item.date), ['2099-09-03', '2099-09-17', '2099-09-24']);
  assert.ok(saved.every((item) => item.status === 'booked' && item.seriesId === response.body.seriesId));
});

test('PATCH /api/bookings/:id/cancel scope following trên chuỗi hỗn hợp chỉ hủy buổi booked chưa bắt đầu từ ngày chọn trở đi', async () => {
  const createRes = await app.book({
    roomId: 1,
    owner: 'Chi',
    title: 'Chuỗi hỗn hợp',
    date: localDateOffset(-13),
    startTime: '09:00',
    endTime: '10:00',
    repeatWeekly: true,
    weeks: 6,
  });
  assert.equal(createRes.status, 201);

  const initial = (await app.api('/api/bookings?owner=Chi')).body;
  assert.equal(initial.length, 6);

  // Hủy trước buổi thứ 5 (+15 ngày) để chuỗi có sẵn buổi đã hủy xen giữa các buổi tương lai
  assert.equal((await app.api(`/api/bookings/${initial[4].id}/cancel`, 'PATCH', {scope: 'single'})).status, 200);

  // Chọn buổi thứ 2 (-6 ngày, đã qua) với scope following:
  // - buổi 0 (-13d, trước ngày chọn): giữ nguyên booked
  // - buổi 1 (-6d, ngày chọn nhưng đã qua): giữ nguyên booked
  // - buổi 2 (+1d), buổi 3 (+8d), buổi 5 (+22d): hủy thành cancelled và có mặt trong cancelledIds
  // - buổi 4 (+15d, đã cancelled trước đó): không nằm trong cancelledIds
  const cancelRes = await app.api(`/api/bookings/${initial[1].id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.ok, true);
  assert.equal(cancelRes.body.id, initial[1].id);
  assert.equal(cancelRes.body.status, 'cancelled');
  assert.deepEqual(cancelRes.body.cancelledIds, [initial[2].id, initial[3].id, initial[5].id]);

  const afterCancel = (await app.api('/api/bookings?owner=Chi')).body;
  assert.deepEqual(
    afterCancel.map((item) => item.status),
    ['booked', 'booked', 'cancelled', 'cancelled', 'cancelled', 'cancelled'],
  );
});

test('PATCH /api/bookings/:id/cancel scope following giữ nguyên các buổi tương lai trước ngày được chọn', async () => {
  const createRes = await app.book({
    roomId: 2,
    owner: 'Dũng',
    title: 'Chuỗi giữ buổi trước',
    date: localDateOffset(1),
    startTime: '10:00',
    endTime: '11:00',
    repeatWeekly: true,
    weeks: 4,
  });
  assert.equal(createRes.status, 201);

  const initial = (await app.api('/api/bookings?owner=Dũng')).body;
  assert.equal((await app.api(`/api/bookings/${initial[2].id}/cancel`, 'PATCH', {scope: 'single'})).status, 200);

  const cancelRes = await app.api(`/api/bookings/${initial[1].id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(cancelRes.status, 200);
  assert.deepEqual(cancelRes.body.cancelledIds, [initial[1].id, initial[3].id]);

  const afterCancel = (await app.api('/api/bookings?owner=Dũng')).body;
  assert.deepEqual(
    afterCancel.map((item) => item.status),
    ['booked', 'cancelled', 'cancelled', 'cancelled'],
  );
});

test('PATCH /api/bookings/:id/cancel scope following từ chối 409 nếu các buổi trong phạm vi đều đã qua', async () => {
  const createRes = await app.book({
    roomId: 3,
    owner: 'Giang',
    title: 'Chuỗi đã qua',
    date: '2020-02-03',
    startTime: '09:00',
    endTime: '10:00',
    repeatWeekly: true,
    weeks: 3,
  });
  assert.equal(createRes.status, 201);

  const initial = (await app.api('/api/bookings?owner=Giang')).body;
  const cancelRes = await app.api(`/api/bookings/${initial[1].id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(cancelRes.status, 409);

  const afterAttempt = (await app.api('/api/bookings?owner=Giang')).body;
  assert.deepEqual(afterAttempt.map((item) => item.status), ['booked', 'booked', 'booked']);
});
