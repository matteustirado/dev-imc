import { useEffect } from 'react';
import { socket } from '../../store/connectionStore';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export async function translateLocalizedText(text) {
  const clean = String(text || '').trim();
  if (!clean) return { pt: '', en: '', es: '', partialFallback: false };
  const response = await api.post('/marketing/translate', { text: clean });
  return response.data;
}

export async function uploadMarketingImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post('/marketing/media', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return response.data;
}

export function useMarketingSiteConfig() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['marketing-site-config'],
    queryFn: async () => {
      const response = await api.get('/marketing/site-config');
      return response.data;
    },
    staleTime: 15000
  });

  useEffect(()=>{const refresh=()=>queryClient.invalidateQueries({queryKey:['marketing-site-config']});socket.on('marketing_site_config_updated',refresh);return()=>socket.off('marketing_site_config_updated',refresh);},[queryClient]);
  const saveConfigMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.put('/marketing/site-config', payload);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-site-config'] });
    }
  });

  return {
    config: query.data?.config || null,
    livePreview: query.data?.livePreview || null,
    isLoading: query.isLoading,
    saveConfigMutation
  };
}

export function useMarketingPosts() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['marketing-posts'],
    queryFn: async () => {
      const response = await api.get('/marketing/posts');
      return response.data;
    },
    staleTime: 15000
  });

  const savePostMutation = useMutation({
    mutationFn: async (postPayload) => {
      if (postPayload.id) {
        const response = await api.put(`/marketing/posts/${postPayload.id}`, postPayload);
        return response.data;
      }
      const response = await api.post('/marketing/posts', postPayload);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-posts'] });
    }
  });

  const deletePostMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.delete(`/marketing/posts/${id}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-posts'] });
    }
  });

  return {
    posts: query.data?.posts || [],
    counts: query.data?.counts || { ALL: 0, PUBLISHED: 0, DRAFT: 0, ARCHIVED: 0 },
    isLoading: query.isLoading,
    savePostMutation,
    deletePostMutation
  };
}

export function useMarketingCoupons() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['marketing-coupons'],
    queryFn: async () => {
      const response = await api.get('/marketing/coupons');
      return response.data.coupons || [];
    },
    staleTime: 15000
  });

  const updateCouponMutation = useMutation({
    mutationFn: async ({ id, payload }) => {
      const response = await api.patch(`/marketing/coupons/${id}`, payload);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-coupons'] });
      queryClient.invalidateQueries({ queryKey: ['vouchers'] });
    }
  });

  return {
    coupons: query.data || [],
    isLoading: query.isLoading,
    updateCouponMutation
  };
}

export function useMarketingContacts() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['marketing-contacts'],
    queryFn: async () => {
      const response = await api.get('/marketing/contacts');
      return response.data;
    },
    staleTime: 15000
  });

  const updateContactMutation = useMutation({
    mutationFn: async ({ id, status, internalNotes }) => {
      const response = await api.patch(`/marketing/contacts/${id}`, {
        status,
        internalNotes
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-contacts'] });
    }
  });

  const deleteContactMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.delete(`/marketing/contacts/${id}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-contacts'] });
    }
  });

  return {
    messages: query.data?.messages || [],
    counts: query.data?.counts || { ALL: 0, RECEIVED: 0, READ: 0, REPLIED: 0, ARCHIVED: 0 },
    isLoading: query.isLoading,
    updateContactMutation,
    deleteContactMutation
  };
}   