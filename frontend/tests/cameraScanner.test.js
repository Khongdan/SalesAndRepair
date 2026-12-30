import test from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyCamera,
  rankCameras,
  pickPreferredCamera,
  shouldSwitchToBetterRearCamera,
  getNextCameraIndex,
  buildVideoConstraintAttempts,
  optimizeVideoTrack,
  createScanStabilityFilter,
} from '../src/utils/cameraScanner.js';

test('rankCameras ưu tiên camera sau chính trên Android Camera2 (camera2 0 > camera2 2 > front)', () => {
  const devices = [
    { kind: 'videoinput', deviceId: 'front-1', label: 'camera2 1, facing front' },
    { kind: 'videoinput', deviceId: 'back-aux', label: 'camera2 2, facing back' },
    { kind: 'videoinput', deviceId: 'back-main', label: 'camera2 0, facing back' },
    { kind: 'audioinput', deviceId: 'mic-1', label: 'Microphone' },
  ];

  const ranked = rankCameras(devices);
  assert.equal(ranked.length, 3);
  assert.equal(ranked[0].deviceId, 'back-main');
  assert.equal(ranked[1].deviceId, 'back-aux');
  assert.equal(ranked[2].deviceId, 'front-1');
  assert.equal(ranked[0].isRear, true);
  assert.equal(ranked[2].isFront, true);
});

test('rankCameras ưu tiên Back Triple/Dual Wide/Back Camera hơn Ultra Wide, Telephoto, Front trên iPhone Safari', () => {
  const devices = [
    { kind: 'videoinput', deviceId: 'ios-front', label: 'Front Camera' },
    { kind: 'videoinput', deviceId: 'ios-ultra', label: 'Back Ultra Wide Camera' },
    { kind: 'videoinput', deviceId: 'ios-tele', label: 'Back Telephoto Camera' },
    { kind: 'videoinput', deviceId: 'ios-desk', label: 'Desk View Camera' },
    { kind: 'videoinput', deviceId: 'ios-main', label: 'Back Camera' },
    { kind: 'videoinput', deviceId: 'ios-triple', label: 'Back Triple Camera' },
  ];

  const ranked = rankCameras(devices);
  assert.equal(ranked[0].deviceId, 'ios-triple');
  assert.equal(ranked[1].deviceId, 'ios-main');
  assert.equal(ranked[ranked.length - 1].deviceId, 'ios-front');
  assert.equal(classifyCamera(devices[1]).isAuxiliary, true);
  assert.equal(classifyCamera(devices[2]).isAuxiliary, true);
  assert.equal(classifyCamera(devices[5]).isAuxiliary, false);
});

test('pickPreferredCamera nhớ camera sau đã chọn (khớp theo deviceId hoặc label trên iOS) và không tự ép về camera trước', () => {
  const ranked = rankCameras([
    { kind: 'videoinput', deviceId: 'front-1', label: 'Front Camera' },
    { kind: 'videoinput', deviceId: 'back-0', label: 'camera2 0, facing back' },
    { kind: 'videoinput', deviceId: 'back-2', label: 'camera2 2, facing back' },
  ]);

  // Khớp theo deviceId cho camera sau
  const byId = pickPreferredCamera(ranked, { deviceId: 'back-2', label: 'camera2 2, facing back' });
  assert.equal(byId.deviceId, 'back-2');

  // Khớp theo label khi deviceId bị xoay vòng trên iOS Safari
  const byLabel = pickPreferredCamera(ranked, { deviceId: 'expired-ios-id', label: 'camera2 2, facing back' });
  assert.equal(byLabel.deviceId, 'back-2');

  // Không bao giờ mở lại camera trước làm mặc định khi điện thoại có camera sau
  const frontSaved = pickPreferredCamera(ranked, { deviceId: 'front-1', label: 'Front Camera' });
  assert.equal(frontSaved.deviceId, 'back-0');
});

test('shouldSwitchToBetterRearCamera tự sửa khi mở nhầm camera trước, ống kính góc siêu rộng hoặc ống kính không lấy nét liên tục', () => {
  const ranked = rankCameras([
    { kind: 'videoinput', deviceId: 'front-1', label: 'Front Camera' },
    { kind: 'videoinput', deviceId: 'back-ultra', label: 'Back Ultra Wide Camera' },
    { kind: 'videoinput', deviceId: 'back-main', label: 'Back Camera' },
  ]);

  // Trường hợp 1: mở nhầm camera trước -> tự chuyển sang camera sau chính
  const fixFront = shouldSwitchToBetterRearCamera({
    activeSettings: { deviceId: 'front-1', facingMode: 'user' },
    activeCapabilities: {},
    activeLabel: 'Front Camera',
    rankedCameras: ranked,
  });
  assert.equal(fixFront?.deviceId, 'back-main');

  // Trường hợp 2: mở nhầm ống kính góc siêu rộng -> tự chuyển sang camera sau chính
  const fixUltra = shouldSwitchToBetterRearCamera({
    activeSettings: { deviceId: 'back-ultra', facingMode: 'environment' },
    activeCapabilities: { focusMode: ['continuous'] },
    activeLabel: 'Back Ultra Wide Camera',
    rankedCameras: ranked,
  });
  assert.equal(fixUltra?.deviceId, 'back-main');

  // Trường hợp 3: đã mở đúng camera sau chính -> không restart vô ích
  const alreadyGood = shouldSwitchToBetterRearCamera({
    activeSettings: { deviceId: 'back-main', facingMode: 'environment' },
    activeCapabilities: { focusMode: ['continuous'] },
    activeLabel: 'Back Camera',
    rankedCameras: ranked,
  });
  assert.equal(alreadyGood, null);

  // Trường hợp 4: Android mở camera2 2 (không hỗ trợ continuous AF) trong khi có camera2 0
  const androidRanked = rankCameras([
    { kind: 'videoinput', deviceId: 'c2', label: 'camera2 2, facing back' },
    { kind: 'videoinput', deviceId: 'c0', label: 'camera2 0, facing back' },
  ]);
  const fixNoAf = shouldSwitchToBetterRearCamera({
    activeSettings: { deviceId: 'c2', facingMode: 'environment' },
    activeCapabilities: { focusMode: ['manual'] },
    activeLabel: 'camera2 2, facing back',
    rankedCameras: androidRanked,
  });
  assert.equal(fixNoAf?.deviceId, 'c0');
});

test('getNextCameraIndex đổi đúng sang camera kế tiếp dựa theo deviceId đang chạy (không nhảy về 0 lặp lại)', () => {
  const ranked = rankCameras([
    { kind: 'videoinput', deviceId: 'back-0', label: 'camera2 0, facing back' },
    { kind: 'videoinput', deviceId: 'back-2', label: 'camera2 2, facing back' },
    { kind: 'videoinput', deviceId: 'front-1', label: 'camera2 1, facing front' },
  ]);

  assert.equal(getNextCameraIndex(ranked, 'back-0'), 1);
  assert.equal(getNextCameraIndex(ranked, 'back-2'), 2);
  assert.equal(getNextCameraIndex(ranked, 'front-1'), 0);
  // Nếu không tìm thấy deviceId đang chạy, nhảy sang index 1 thay vì 0 (để thật sự đổi camera)
  assert.equal(getNextCameraIndex(ranked, 'unknown-id'), 1);
});

test('buildVideoConstraintAttempts ưu tiên exact environment Full HD và có chuỗi fallback an toàn cho PC webcam', () => {
  const rearAttempts = buildVideoConstraintAttempts({ preferRear: true });
  assert.ok(rearAttempts.length >= 4);
  assert.deepEqual(rearAttempts[0].facingMode, { exact: 'environment' });
  assert.equal(rearAttempts[0].width.ideal, 1920);
  assert.equal(rearAttempts[0].height.ideal, 1080);
  assert.equal(rearAttempts[rearAttempts.length - 1], true);

  const exactDeviceAttempts = buildVideoConstraintAttempts({ deviceId: 'back-0' });
  assert.deepEqual(exactDeviceAttempts[0].deviceId, { exact: 'back-0' });
  assert.equal(exactDeviceAttempts[0].width.ideal, 1920);
});

test('optimizeVideoTrack bật continuous autofocus độc lập và đặt zoom 1.5x an toàn cho camera sau', async () => {
  const applied = [];
  const fakeTrack = {
    getCapabilities: () => ({
      focusMode: ['manual', 'single-shot', 'continuous'],
      exposureMode: ['continuous'],
      whiteBalanceMode: ['continuous'],
      torch: true,
      zoom: { min: 1, max: 6, step: 0.1 },
    }),
    getSettings: () => ({ zoom: 1 }),
    applyConstraints: async (c) => {
      // Giả lập thiết bị từ chối whiteBalanceMode nhưng vẫn phải áp dụng được focusMode và zoom
      if (c.advanced?.[0]?.whiteBalanceMode) {
        throw new Error('whiteBalanceMode not supported by driver');
      }
      applied.push(c);
    },
  };

  const info = await optimizeVideoTrack(fakeTrack, { isRear: true });
  assert.equal(info.torchSupported, true);
  assert.equal(info.currentZoom, 1.5);
  assert.deepEqual(info.zoomPresets, [1, 1.5, 2]);
  assert.ok(applied.some((c) => c.advanced?.[0]?.focusMode === 'continuous'));
  assert.ok(applied.some((c) => c.advanced?.[0]?.zoom === 1.5));
});

test('createScanStabilityFilter khóa mã đang giữ trong khung (không nhận x2 dù giữ lâu hay run tay) và chỉ mở lại khi đưa mã ra khỏi khung', () => {
  let now = 10_000;
  const filter = createScanStabilityFilter({
    releaseAbsentMs: 700,
    minAbsentFrames: 5,
    weakFormatWindowMs: 700,
    now: () => now,
  });

  // Frame 1: EAN-13 nhận ngay (chỉ tính 1)
  assert.equal(filter.accept('8936000001076', 'ean_13'), true);
  assert.equal(filter.isLocked(), true);
  assert.equal(filter.getLockedCode(), '8936000001076');

  // Giữ yên mã trong khung 10 giây (vượt xa cooldown cũ 1.5s) -> TUYỆT ĐỐI không nhận x2
  for (let i = 0; i < 40; i += 1) {
    now += 250;
    assert.equal(filter.accept('8936000001076', 'ean_13'), false);
  }
  assert.equal(filter.isLocked(), true);

  // Run tay làm mờ ảnh 3 frame liên tiếp trong 360ms rồi rõ lại cùng mã -> KHÔNG mở khóa, KHÔNG nhận x2
  for (let i = 0; i < 3; i += 1) {
    now += 120;
    assert.equal(filter.observeEmptyFrame(), false);
  }
  now += 80;
  assert.equal(filter.accept('8936000001076', 'ean_13'), false);
  assert.equal(filter.isLocked(), true);

  // Một frame trống duy nhất dù kéo dài > 1 giây (máy chậm / lag) vẫn không đủ minAbsentFrames -> KHÔNG mở khóa
  now += 1200;
  assert.equal(filter.observeEmptyFrame(), false);
  now += 100;
  assert.equal(filter.accept('8936000001076', 'ean_13'), false);

  // Run tay nhưng đọc nhanh 6 frame trống chỉ trong 400ms (< releaseAbsentMs) -> KHÔNG mở khóa
  for (let i = 0; i < 6; i += 1) {
    now += 65;
    assert.equal(filter.observeEmptyFrame(), false);
  }
  now += 65;
  assert.equal(filter.accept('8936000001076', 'ean_13'), false);

  // Người dùng ĐƯA MÃ RA KHỎI KHUNG camera (>= 5 frame trống VÀ >= 700ms liên tục) -> mở khóa
  now += 150;
  assert.equal(filter.observeEmptyFrame(), false); // frame 1 (t=0)
  now += 180;
  assert.equal(filter.observeEmptyFrame(), false); // frame 2 (180ms)
  now += 180;
  assert.equal(filter.observeEmptyFrame(), false); // frame 3 (360ms)
  now += 180;
  assert.equal(filter.observeEmptyFrame(), false); // frame 4 (540ms)
  now += 200;
  assert.equal(filter.observeEmptyFrame(), true);  // frame 5 (740ms) -> UNLOCK!
  assert.equal(filter.isLocked(), false);
  assert.equal(filter.getLockedCode(), '');

  // Đưa lại cùng sản phẩm vào khung -> tính thêm +1
  now += 100;
  assert.equal(filter.accept('8936000001076', 'ean_13'), true);
  assert.equal(filter.getLockedCode(), '8936000001076');

  // Đưa SẢN PHẨM KHÁC vào khung ngay lập tức -> nhận ngay (không cần đưa ra ngoài chờ) và khóa sang mã mới
  now += 120;
  assert.equal(filter.accept('SP002', 'qr_code'), true);
  assert.equal(filter.getLockedCode(), 'SP002');
  now += 5000;
  assert.equal(filter.accept('SP002', 'qr_code'), false);

  // Code39 (không bắt buộc checksum): cần 2 frame khớp liên tiếp và >= 4 ký tự; frame nhiễu đơn lẻ không làm mất khóa SP002
  now += 100;
  assert.equal(filter.accept('AB', 'code_39'), false);
  assert.equal(filter.getLockedCode(), 'SP002');
  assert.equal(filter.accept('SP0099', 'code_39'), false);
  assert.equal(filter.getLockedCode(), 'SP002');
  now += 200;
  assert.equal(filter.accept('SP0099', 'code_39'), true);
  assert.equal(filter.getLockedCode(), 'SP0099');

  // Giữ yên mã Code39 -> không nhận x2 và không cho phép trượt qua bước 2 frame
  for (let i = 0; i < 6; i += 1) {
    now += 200;
    assert.equal(filter.accept('SP0099', 'code_39'), false);
  }
});

test('createScanStabilityFilter hỗ trợ chế độ cooldown theo thời gian khi tắt requireAbsence', () => {
  let now = 20_000;
  const filter = createScanStabilityFilter({
    requireAbsence: false,
    cooldownMs: 1500,
    now: () => now,
  });

  assert.equal(filter.accept('8936000001076', 'ean_13'), true);
  now += 500;
  assert.equal(filter.accept('8936000001076', 'ean_13'), false);
  now += 1100;
  assert.equal(filter.accept('8936000001076', 'ean_13'), true);
});
