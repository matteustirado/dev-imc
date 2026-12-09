import axios from 'axios';

export const api = axios.create({
  // Aponta para a porta do nosso backend
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  // ISSO É A MÁGICA: Diz ao navegador para sempre enviar os cookies HttpOnly
  withCredentials: true, 
});