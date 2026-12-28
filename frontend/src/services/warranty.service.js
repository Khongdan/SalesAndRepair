import api from './api.js';

export const listWarranties = (limit = 50) =>
  api.get('/warranty', { params: { limit } }).then((res) => res.data.data);

export const searchWarranty = (q) =>
  api.get('/warranty/search', { params: { q } }).then((res) => res.data.data);

export const createWarranty = (payload) =>
  api.post('/warranty', payload).then((res) => res.data.data);

export const deleteWarranty = (id) =>
  api.delete(`/warranty/${id}`).then((res) => res.data);

export const getExpiringWarranties = (params) =>
  api.get('/warranty/expiring', { params }).then((res) => res.data.data);

export const downloadExpiringWarrantiesCsv = async (params) => {
  const response = await api.get('/warranty/expiring', { params: { ...params, format: 'csv' }, responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'bao-hanh-sap-het-han.csv');
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};
