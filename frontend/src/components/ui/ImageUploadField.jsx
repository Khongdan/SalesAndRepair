import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { uploadImage } from '../../services/upload.service.js';
import { compressImage } from '../../utils/compressImage.js';
import { resolveImageUrl } from '../../utils/imageUrl.js';
import CameraCaptureModal from './CameraCaptureModal.jsx';
import ClickableImage from './ClickableImage.jsx';
import { FolderIcon, CameraIcon, TrashIcon, ImageIcon } from './Icons.jsx';

const MAX_SIZE_MB = 5;

const canUseLiveCamera =
  typeof window !== 'undefined' && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;

const ImageUploadField = forwardRef(function ImageUploadField({ value, onChange, target, label = 'Hình ảnh' }, ref) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [showCamera, setShowCamera] = useState(false);
  const [localPreview, setLocalPreview] = useState('');
  const galleryInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  const openCamera = () => {
    if (canUseLiveCamera) setShowCamera(true);
    else cameraInputRef.current?.click();
  };

  useImperativeHandle(ref, () => ({ openCamera }));

  useEffect(() => () => { if (localPreview) URL.revokeObjectURL(localPreview); }, [localPreview]);

  const uploadFile = async (originalFile) => {
    if (!originalFile.type.startsWith('image/')) {
      setError('Vui lòng chọn file ảnh');
      return;
    }

    setError('');
    setUploading(true);
    const file = await compressImage(originalFile);
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setUploading(false);
      setError(`Ảnh quá lớn, tối đa ${MAX_SIZE_MB}MB`);
      return;
    }

    setLocalPreview(URL.createObjectURL(file));
    try {
      const url = await uploadImage(file, target);
      onChange(url);
    } catch (err) {
      setLocalPreview('');
      const status = err?.response?.status;
      let message = err?.response?.data?.message;
      if (!message) {
        if (status === 413) message = 'Ảnh vượt giới hạn dung lượng của máy chủ, hãy thử ảnh nhỏ hơn';
        else if (!err?.response) message = 'Không gửi được ảnh lên máy chủ (mạng yếu hoặc ảnh quá nặng), vui lòng thử lại';
        else message = 'Tải ảnh lên thất bại, vui lòng thử lại';
      }
      setError(message);
    } finally {
      setUploading(false);
    }
  };

  const handleGalleryFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) uploadFile(file);
  };

  const handleCameraCapture = (file) => {
    setShowCamera(false);
    uploadFile(file);
  };

  return (
    <div className="image-upload-field">
      <label className="image-upload-label">{label}</label>

      <div className="image-upload-body">
        {value || localPreview ? (
          <ClickableImage src={value ? resolveImageUrl(value) : localPreview} alt="Ảnh xem trước" className="image-upload-preview" />
        ) : (
          <div className="image-upload-placeholder">
            <ImageIcon size={22} />
          </div>
        )}

        <div className="image-upload-actions">
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={uploading}
            onClick={() => galleryInputRef.current?.click()}
          >
            <FolderIcon size={14} /> Chọn từ thư viện
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={uploading}
            onClick={openCamera}
          >
            <CameraIcon size={14} /> Chụp ảnh
          </button>
          {value && (
            <button
              type="button"
              className="btn-link btn-link-danger"
              disabled={uploading}
              onClick={() => { setLocalPreview(''); onChange(''); }}
            >
              <TrashIcon size={14} /> Xóa ảnh
            </button>
          )}
        </div>
      </div>

      {uploading && <div className="image-upload-status">Đang tải ảnh lên...</div>}
      {error && <div className="image-upload-error">{error}</div>}

      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleGalleryFile}
      />

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={handleGalleryFile}
      />

      {showCamera && (
        <CameraCaptureModal
          onCapture={handleCameraCapture}
          onClose={() => setShowCamera(false)}
        />
      )}
    </div>
  );
});

export default ImageUploadField;
