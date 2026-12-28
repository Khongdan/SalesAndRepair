import axios from 'axios';

// Instance axios dùng chung cho toàn bộ frontend (không cần JWT token).
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api',
  headers: { 'Content-Type': 'application/json' },
});

export default api;
