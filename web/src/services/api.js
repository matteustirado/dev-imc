import axios from 'axios';

function resolveApiBaseUrl() {
  const explicit = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');
  if (explicit) {
    return explicit.endsWith('/api') ? explicit : `${explicit}/api`;
  }
  return import.meta.env.DEV ? 'http://localhost:3000/api' : '/api';
}

export const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true
});