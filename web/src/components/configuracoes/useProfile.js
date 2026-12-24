import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export const DEFAULT_DAY_WALLPAPER = '/assets/wallpapers/day-default.webp';
export const DEFAULT_NIGHT_WALLPAPER = '/assets/wallpapers/night-default.webp';

export const DAY_WALLPAPER_PRESETS = [
  {
    id: 'day_default',
    label: 'Padrão (Dia)',
    url: DEFAULT_DAY_WALLPAPER
  },
  {
    id: 'day_museu_do_amanha',
    label: 'Museu do Amanhã',
    url: '/assets/wallpapers/day-museu-do-amanha.webp'
  },
  {
    id: 'day_pedra_do_arpoador',
    label: 'Pedra do Arpoador',
    url: '/assets/wallpapers/day-pedra-do-arpoador.webp'
  },
  {
    id: 'day_cristo_redentor',
    label: 'Cristo Redentor',
    url: '/assets/wallpapers/day-cristo-redentor.webp'
  },
  {
    id: 'day_pao_de_acucar',
    label: 'Bondinho Pão de Açúcar',
    url: '/assets/wallpapers/day-pao-de-acucar.webp'
  },
  {
    id: 'day_jardim_botanico',
    label: 'Jardim Botânico',
    url: '/assets/wallpapers/day-jardim-botanico.webp'
  },
  {
    id: 'day_parque_lage',
    label: 'Parque Lage',
    url: '/assets/wallpapers/day-parque-lage.webp'
  },
  {
    id: 'day_real_gabinete',
    label: 'Real Gabinete Português',
    url: '/assets/wallpapers/day-real-gabinete.webp'
  },
  {
    id: 'day_escadaria_selaron',
    label: 'Escadaria Selarón',
    url: '/assets/wallpapers/day-escadaria-selaron.webp'
  }
];

export const NIGHT_WALLPAPER_PRESETS = [
  {
    id: 'night_default',
    label: 'Padrão (Noite)',
    url: DEFAULT_NIGHT_WALLPAPER
  },
  {
    id: 'night_pedra_do_sal',
    label: 'Pedra do Sal',
    url: '/assets/wallpapers/night-pedra-do-sal.webp'
  },
  {
    id: 'night_arcos_da_lapa',
    label: 'Arcos da Lapa',
    url: '/assets/wallpapers/night-arcos-da-lapa.webp'
  },
  {
    id: 'night_mureta_da_urca',
    label: 'Mureta da Urca',
    url: '/assets/wallpapers/night-mureta-da-urca.webp'
  },
  {
    id: 'night_feira_sao_cristovao',
    label: 'Feira de São Cristóvão',
    url: '/assets/wallpapers/night-feira-sao-cristovao.webp'
  },
  {
    id: 'night_praca_sao_salvador',
    label: 'Praça São Salvador',
    url: '/assets/wallpapers/night-praca-sao-salvador.webp'
  },
  {
    id: 'night_beco_das_garrafas',
    label: 'Beco das Garrafas',
    url: '/assets/wallpapers/night-beco-das-garrafas.webp'
  },
  {
    id: 'night_lagoa_rodrigo_de_freitas',
    label: 'Lagoa Rodrigo de Freitas',
    url: '/assets/wallpapers/night-lagoa-rodrigo-de-freitas.webp'
  },
  {
    id: 'night_mirante_do_leblon',
    label: 'Mirante do Leblon',
    url: '/assets/wallpapers/night-mirante-do-leblon.webp'
  }
];

export function compressImageFile(file, { maxWidth = 1920, maxHeight = 1080, quality = 0.82 } = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler a imagem selecionada.'));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido.'));
      img.onload = () => {
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(event.target.result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export function playNotificationChime(kind = 'notification') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const tones = kind === 'chat' ? [587.33, 880] : [523.25, 659.25, 783.99];

    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.24);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    return;
  }
}

export function useProfile(enabled = true) {
  const queryClient = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ['profile-me'],
    queryFn: async () => {
      const response = await api.get('/profile/me');
      return response.data;
    },
    enabled,
    staleTime: 60000
  });

  const updateProfileMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.patch('/profile/me', payload);
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['profile-me'], data);
      queryClient.invalidateQueries({ queryKey: ['chat-contacts'] });
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      queryClient.invalidateQueries({ queryKey: ['team'] });
    }
  });

  const updatePreferencesMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.patch('/profile/preferences', payload);
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['profile-me'], data);
    }
  });

  const changePasswordMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.patch('/profile/password', payload);
      return response.data;
    }
  });

  return {
    data: profileQuery.data || null,
    isLoading: profileQuery.isLoading,
    isError: profileQuery.isError,
    updateProfile: updateProfileMutation.mutateAsync,
    isSavingProfile: updateProfileMutation.isPending,
    updatePreferences: updatePreferencesMutation.mutateAsync,
    isSavingPreferences: updatePreferencesMutation.isPending,
    changePassword: changePasswordMutation.mutateAsync,
    isChangingPassword: changePasswordMutation.isPending
  };
}