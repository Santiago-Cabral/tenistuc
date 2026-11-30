import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
        '❌ Faltan variables de entorno.\n' +
        'Asegurate de tener EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en tu .env'
    );
}

const memoryStorage = new Map<string, string>();

const webStorage = {
    getItem: (key: string): string | null => {
        try {
            if (typeof window !== 'undefined') return window.localStorage.getItem(key);
        } catch { }
        return memoryStorage.get(key) ?? null;
    },
    setItem: (key: string, value: string): void => {
        memoryStorage.set(key, value);
        try {
            if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
        } catch { }
    },
    removeItem: (key: string): void => {
        memoryStorage.delete(key);
        try {
            if (typeof window !== 'undefined') window.localStorage.removeItem(key);
        } catch { }
    },
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
        storage: webStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
    },
});

export function authErrorMessage(error: unknown, fallback: string): string {
    const raw =
        typeof error === 'string'
            ? error
            : error instanceof Error
                ? error.message
                : (error as { message?: string } | null | undefined)?.message ?? '';
    const message = raw.trim();
    if (!message) return fallback;

    const normalized = message.toLowerCase();

    if (normalized.includes('new password should be different from the old password')) {
        return 'La contraseña nueva debe ser diferente de la actual';
    }
    if (normalized.includes('password should be at least')) {
        return 'La contraseña debe tener al menos 6 caracteres';
    }
    if (normalized.includes('invalid login credentials')) {
        return 'Email o contraseña incorrectos';
    }
    if (normalized.includes('email not confirmed')) {
        return 'Confirmá tu email antes de continuar';
    }
    if (normalized.includes('user already registered')) {
        return 'Ya existe una cuenta con ese email';
    }
    if (normalized.includes('signup disabled') || normalized.includes('signups not allowed')) {
        return 'Los registros están deshabilitados';
    }
    if (normalized.includes('invalid email') || normalized.includes('invalid format')) {
        return 'Ingresá un email válido';
    }
    if (normalized.includes('rate limit')) {
        return 'Hiciste demasiadas solicitudes. Esperá un momento y probá de nuevo';
    }
    if (normalized.includes('reauthentication needed')) {
        return 'Necesitás verificar tu identidad para continuar';
    }
    if (
        normalized.includes('token expired') ||
        normalized.includes('expired token') ||
        normalized.includes('invalid token') ||
        normalized.includes('nonce expired') ||
        normalized.includes('otp expired')
    ) {
        return 'El enlace o código es inválido o venció. Pedí uno nuevo';
    }
    if (normalized.includes('invalid refresh token') || normalized.includes('session not found')) {
        return 'Tu sesión venció. Iniciá sesión de nuevo';
    }

    return message;
}
