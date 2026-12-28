import api from './api.js';

export async function downloadImportTemplate(entity, format = 'xlsx') {
  const response = await api.get(`/imports/${entity}/template`, {
    params: { format },
    responseType: 'blob',
  });
  const disposition = response.headers['content-disposition'] || '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : `mau-nhap-${entity}.${format}`;

  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export async function previewImportData(entity, { file, text, format }) {
  if (file) {
    const fd = new FormData();
    fd.append('file', file);
    const res = await api.post(`/imports/${entity}/preview`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  }
  const res = await api.post(`/imports/${entity}/preview`, { text, format });
  return res.data.data;
}

export async function executeImportData(entity, { rows, mode }) {
  const res = await api.post(`/imports/${entity}`, { rows, mode });
  return res.data.data;
}
