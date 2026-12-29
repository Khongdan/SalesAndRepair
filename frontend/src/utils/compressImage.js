/**
 * Nén và thu nhỏ ảnh phía trình duyệt trước khi upload (tối đa 1600px, JPEG 0.85)
 * để tiết kiệm băng thông trên điện thoại. Nếu trình duyệt không hỗ trợ hoặc file
 * đã nhỏ hơn ngưỡng thì giữ nguyên file gốc.
 */
export async function compressImage(file, { maxDimension = 1600, quality = 0.85, minBytesToCompress = 300 * 1024 } = {}) {
  if (!file || !file.type?.startsWith('image/') || file.size < minBytesToCompress) {
    return file;
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });

      const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, width, height);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (!blob || blob.size >= file.size) return file;

      const nextName = (file.name || 'image.jpg').replace(/\.[^.]+$/, '.jpg');
      return new File([blob], nextName, { type: 'image/jpeg' });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}
