import React, { useEffect, useRef, useState } from 'react';
import StateBanner from '../../components/ui/StateBanner.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import ClickableImage from '../../components/ui/ClickableImage.jsx';
import CameraCaptureModal from '../../components/ui/CameraCaptureModal.jsx';
import { resolveImageUrl } from '../../utils/imageUrl.js';
import { uploadImage } from '../../services/upload.service.js';
import { getInvoicePhotosByDate, createInvoicePhoto, deleteInvoicePhoto } from '../../services/invoicePhoto.service.js';
import { FolderIcon, CameraIcon, TrashIcon } from '../../components/ui/Icons.jsx';

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function InvoicePhotoPanel({ onToast }) {
  const [date, setDate] = useState(todayStr());
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [uploading, setUploading] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [deletingPhoto, setDeletingPhoto] = useState(null);
  const galleryInputRef = useRef(null);

  const load = () => {
    setLoading(true);
    getInvoicePhotosByDate(date)
      .then(setPhotos)
      .catch(() => onToast({ type: 'error', message: 'Không thể tải ảnh hóa đơn' }))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [date]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUploadFile = async (file) => {
    if (!file.type.startsWith('image/')) {
      onToast({ type: 'error', message: 'Vui lòng chọn file ảnh' });
      return;
    }
    setUploading(true);
    try {
      const imageUrl = await uploadImage(file, 'invoices');
      await createInvoicePhoto({ photoDate: date, imageUrl, note: note || undefined });
      setNote('');
      onToast({ type: 'success', message: 'Đã thêm ảnh hóa đơn' });
      load();
    } catch (err) {
      onToast({ type: 'error', message: err?.response?.data?.message || 'Tải ảnh lên thất bại' });
    } finally {
      setUploading(false);
    }
  };

  const handleGalleryFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) handleUploadFile(file);
  };

  const handleCameraCapture = (file) => {
    setShowCamera(false);
    handleUploadFile(file);
  };

  const handleDelete = async () => {
    try {
      await deleteInvoicePhoto(deletingPhoto.PhotoID);
      setDeletingPhoto(null);
      onToast({ type: 'success', message: 'Đã xóa ảnh' });
      load();
    } catch (err) {
      setDeletingPhoto(null);
      onToast({ type: 'error', message: err?.response?.data?.message || 'Có lỗi xảy ra' });
    }
  };

  return (
    <div>
      <p style={{ fontSize: 13, color: 'var(--color-muted)', marginTop: 0, marginBottom: 14 }}>
        Chụp hoặc tải ảnh hóa đơn nhập hàng theo ngày để đối chiếu nhanh. Số lượng tồn kho cập nhật riêng ở tab Nhập kho.
      </p>

      <div className="entity-form">
        <div className="form-row" style={{ alignItems: 'flex-end' }}>
          <label style={{ flex: '0 0 185px' }}>
            Ngày hóa đơn
            <input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label style={{ flex: 1 }}>
            Ghi chú (tùy chọn)
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: Hóa đơn phụ tùng xe máy ABC" />
          </label>
        </div>

        <div className="form-actions" style={{ justifyContent: 'flex-start', marginTop: 0 }}>
          <button type="button" className="btn-secondary btn-sm" disabled={uploading} onClick={() => galleryInputRef.current?.click()}>
            <FolderIcon size={15} />
            <span>Chọn từ thư viện</span>
          </button>
          <button type="button" className="btn-primary btn-sm" disabled={uploading} onClick={() => setShowCamera(true)}>
            <CameraIcon size={15} />
            <span>Chụp ảnh hóa đơn</span>
          </button>
          {uploading && <span style={{ fontSize: 13, color: 'var(--color-muted)', alignSelf: 'center' }}>Đang tải ảnh lên...</span>}
        </div>
      </div>

      <input ref={galleryInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleGalleryFile} />
      {showCamera && <CameraCaptureModal onCapture={handleCameraCapture} onClose={() => setShowCamera(false)} />}

      <h3 className="order-section-title" style={{ marginTop: 20 }}>
        Ảnh hóa đơn ngày {new Date(date).toLocaleDateString('vi-VN')}
        <span className="order-count">{photos.length}</span>
      </h3>

      {loading && <StateBanner type="loading" />}
      {!loading && photos.length === 0 && <StateBanner type="empty" message="Chưa có ảnh hóa đơn nào cho ngày này" />}
      {!loading && photos.length > 0 && (
        <div className="invoice-photo-grid">
          {photos.map((p) => (
            <div key={p.PhotoID} className="invoice-photo-card">
              <ClickableImage src={resolveImageUrl(p.ImageURL)} alt={p.Note || 'Hóa đơn'} className="invoice-photo-thumb" />
              {p.Note && <p className="invoice-photo-note">{p.Note}</p>}
              <p className="invoice-photo-meta">{p.UploadedByName} · {new Date(p.CreatedAt).toLocaleTimeString('vi-VN')}</p>
              <button type="button" className="btn-link btn-link-danger" onClick={() => setDeletingPhoto(p)}>
                <TrashIcon size={13} /> Xóa
              </button>
            </div>
          ))}
        </div>
      )}

      {deletingPhoto && (
        <ConfirmDialog
          message="Bạn có chắc muốn xóa ảnh hóa đơn này?"
          onConfirm={handleDelete}
          onCancel={() => setDeletingPhoto(null)}
        />
      )}
    </div>
  );
}

export default InvoicePhotoPanel;
