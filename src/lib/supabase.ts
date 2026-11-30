// src/lib/supabase.ts
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
        '❌ Faltan variables de entorno.\n' +
        'Asegurate de tener EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en tu .env'
    );
}

const ExpoSecureStoreAdapter = {
    getItem: (key: string) => SecureStore.getItemAsync(key),
    setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
    removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
        storage: Platform.OS === 'web' ? undefined : ExpoSecureStoreAdapter,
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