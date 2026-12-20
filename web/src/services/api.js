import axios from 'axios';

export const API_UNAUTHORIZED_EVENT = 'vortice:api-unauthorized';
export const API_TRANSIENT_ERROR_EVENT = 'vortice:api-transient-error';
export const API_RECOVERED_EVENT = 'vortice:api-recovered';

let hasActiveTransientError = false;

function resolveApiBaseUrl() {
  const explicit = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');
  if (explicit) {
    return explicit.endsWith('/api') ? explicit : `${explicit}/api`;
  }
  return import.meta.env.DEV ? 'http://localhost:3000/api' : '/api';
}

export function classifyApiError(error) {
  const status = error?.response?.status ?? null;
  const serverMessage = error?.response?.data?.error || error?.response?.data?.message || null;
  const isTimeout =
    error?.code === 'ECONNABORTED' ||
    error?.code === 'ETIMEDOUT' ||
    /timeout/i.test(String(error?.message || ''));

  if (isTimeout) {
    return {
      kind: 'timeout',
      status: null,
      retryable: true,
      title: 'Tempo de resposta esgotado',
      message: 'O servidor demorou para responder. Sua sessão foi preservada — tente novamente.'
    };
  }

  if (!error?.response) {
    return {
      kind: 'network',
      status: null,
      retryable: true,
      title: 'Perda de conexão',
      message: 'Não foi possível alcançar o servidor. Verifique a internet ou o Wi-Fi e tente novamente.'
    };
  }

  if (status === 401) {
    return {
      kind: 'unauthorized',
      status: 401,
      retryable: false,
      title: 'Sessão encerrada',
      message: serverMessage || 'Sessão inválida ou expirada. Faça login novamente.'
    };
  }

  if (status === 403) {
    return {
      kind: 'forbidden',
      status: 403,
      retryable: false,
      title: 'Sem permissão de acesso',
      message: serverMessage || 'Seu perfil não possui permissão para esta operação.'
    };
  }

  if (status === 502) {
    return {
      kind: 'bad_gateway',
      status: 502,
      retryable: true,
      title: 'Indisponibilidade temporária (502)',
      message: 'O servidor está se reconectando no momento. Aguarde alguns segundos e tente novamente.'
    };
  }

  if (status === 503 || status === 504) {
    return {
      kind: 'service_unavailable',
      status,
      retryable: true,
      title: `Serviço indisponível (${status})`,
      message: 'O serviço está temporariamente indisponível. Sua sessão foi preservada.'
    };
  }

  if (status >= 500) {
    return {
      kind: 'server_error',
      status,
      retryable: true,
      title: `Falha interna no servidor (${status})`,
      message: serverMessage || 'Ocorreu uma falha interna temporária. Tente novamente em instantes.'
    };
  }

  return {
    kind: 'client_error',
    status,
    retryable: false,
    title: 'Não foi possível concluir',
    message: serverMessage || 'Erro ao processar a requisição.'
  };
}

export const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true,
  timeout: 30000
});

api.interceptors.response.use(
  (response) => {
    if (hasActiveTransientError) {
      hasActiveTransientError = false;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(API_RECOVERED_EVENT));
      }
    }
    return response;
  },
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error);

    const classified = classifyApiError(error);
    error.classifiedError = classified;

    const url = String(error?.config?.url || '');
    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/me') ||
      url.includes('/auth/logout');

    if (typeof window !== 'undefined') {
      if (classified.kind === 'unauthorized' && !isAuthEndpoint) {
        window.dispatchEvent(new CustomEvent(API_UNAUTHORIZED_EVENT, { detail: classified }));
      } else if (classified.retryable && !error?.config?.skipGlobalErrorBanner && !isAuthEndpoint) {
        hasActiveTransientError = true;
        window.dispatchEvent(new CustomEvent(API_TRANSIENT_ERROR_EVENT, { detail: classified }));
      }
    }

    return Promise.reject(error);
  }
);