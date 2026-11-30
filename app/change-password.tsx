import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator, Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { showAlert } from '../src/services/appAlert';
import { Colors, Typography, Spacing } from '../src/theme/index';
import { Button, InputField } from '../src/components/ui/index';
import { authErrorMessage, supabase } from '../src/lib/supabase';

type RawParams = Record<string, string | string[] | undefined>;

function pick(value: string | string[] | undefined): string | undefined {
    return Array.isArray(value) ? value[0] : value;
}

function cleanToken(value: string | undefined): string | undefined {
    return value?.replace(/\*+$/, '');
}

function readParams(params: RawParams) {
    const normalized: RawParams = {};
    Object.entries(params).forEach(([key, value]) => {
        normalized[key.replace(/\*+$/, '')] = value;
    });

    const get = (key: string) => cleanToken(pick(normalized[key]));

    return {
        code: get('code'),
        tokenHash: get('token_hash'),
        recovery: get('recovery'),
        type: pick(normalized.type),
        error: pick(normalized.error_description) ?? pick(normalized.error),
    };
}

type ScreenState = 'loading' | 'recovery' | 'session';
type InvalidState = { message: string; action: 'forgot' | 'login' } | null;

export default function ChangePasswordScreen() {
    const router = useRouter();
    const url = Linking.useURL();
    const searchParams = useLocalSearchParams<{
        code?: string;
        token_hash?: string;
        recovery?: string;
        type?: string;
        error?: string;
        error_description?: string;
    }>();
    const handled = useRef(false);
    const [state, setState] = useState<ScreenState>('loading');
    const [invalid, setInvalid] = useState<InvalidState>(null);
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [nonce, setNonce] = useState('');
    const [needsNonce, setNeedsNonce] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (handled.current) return;

        const parsed = url ? Linking.parse(url) : { queryParams: {} };
        const values = readParams({
            ...(parsed.queryParams ?? {}),
            ...searchParams,
        } as RawParams);

        const hash = url?.includes('#') ? url.split('#')[1] ?? '' : '';
        const hashParams = new URLSearchParams(hash);
        const accessToken = cleanToken(hashParams.get('access_token') ?? undefined);
        const refreshToken = cleanToken(hashParams.get('refresh_token') ?? undefined);
        const error =
            values.error ??
            hashParams.get('error_description') ??
            hashParams.get('error');
        const hasRecoveryTokens = Boolean(values.code || values.tokenHash || (accessToken && refreshToken));
        const isRecovery = values.recovery === '1' || values.type === 'recovery';

        if (error) {
            handled.current = true;
            setInvalid({ message: 'El enlace es inválido o venció. Pedí uno nuevo.', action: 'forgot' });
            return;
        }

        if (!hasRecoveryTokens) {
            const checkSession = async () => {
                if (handled.current) return;
                handled.current = true;
                const { data } = await supabase.auth.getSession();
                if (!data.session) {
                    setInvalid({ message: 'Necesitás iniciar sesión para cambiar tu contraseña.', action: 'login' });
                    return;
                }
                setState(isRecovery ? 'recovery' : 'session');
            };

            if (!url) {
                const timer = setTimeout(checkSession, 250);
                return () => clearTimeout(timer);
            }

            checkSession();
            return;
        }

        handled.current = true;

        const run = async () => {
            try {
                if (values.code) {
                    const { error: exchangeError } =
                        await supabase.auth.exchangeCodeForSession(values.code);
                    if (exchangeError) {
                        const { data } = await supabase.auth.getSession();
                        if (!data.session) throw exchangeError;
                    }
                } else if (values.tokenHash) {
                    const { error: verifyError } = await supabase.auth.verifyOtp({
                        token_hash: values.tokenHash,
                        type: 'recovery',
                    });
                    if (verifyError) throw verifyError;
                } else if (accessToken && refreshToken) {
                    const { error: sessionError } = await supabase.auth.setSession({
                        access_token: accessToken,
                        refresh_token: refreshToken,
                    });
                    if (sessionError) throw sessionError;
                }

                setState('recovery');
            } catch {
                setInvalid({ message: 'El enlace es inválido o venció. Pedí uno nuevo.', action: 'forgot' });
            }
        };

        run();
    }, [url, searchParams]);

    const isRecovery = state === 'recovery';

    const handleSubmit = async () => {
        if (next.length < 6) {
            showAlert('Error', 'La contraseña nueva debe tener al menos 6 caracteres');
            return;
        }
        if (next !== confirm) {
            showAlert('Error', 'Las contraseñas nuevas no coinciden');
            return;
        }
        if (!isRecovery && current && current === next) {
            showAlert('Error', 'La contraseña nueva debe ser diferente de la actual');
            return;
        }
        if (needsNonce && !nonce.trim()) {
            showAlert('Error', 'Ingresá el código que enviamos a tu email');
            return;
        }

        setLoading(true);
        try {
            const { error } = await supabase.auth.updateUser({
                password: next,
                ...(state === 'session' && current ? { current_password: current } : {}),
                ...(nonce.trim() ? { nonce: nonce.trim() } : {}),
            });

            if (error) {
                if (error.code === 'reauthentication_needed' && !needsNonce) {
                    setNeedsNonce(true);
                    const { error: reauthError } = await supabase.auth.reauthenticate();
                    if (reauthError) throw reauthError;
                    showAlert('Verificá tu identidad', 'Te enviamos un código a tu email. Ingresalo para continuar.');
                    return;
                }
                throw error;
            }

            showAlert('Listo', 'Tu contraseña fue actualizada');
            if (isRecovery) router.replace('/');
            else router.back();
        } catch (e: any) {
            showAlert('Error', authErrorMessage(e, 'No se pudo actualizar la contraseña'));
        } finally {
            setLoading(false);
        }
    };

    if (state === 'loading') {
        return (
            <SafeAreaView style={styles.center}>
                <ActivityIndicator color={Colors.primary} />
                <Text style={styles.subtitle}>Procesando el enlace...</Text>
            </SafeAreaView>
        );
    }

    if (invalid) {
        return (
            <SafeAreaView style={styles.center}>
                <Text style={styles.subtitle}>{invalid.message}</Text>
                <Button
                    label={invalid.action === 'login' ? 'IR A LOGIN' : 'PEDIR OTRO LINK'}
                    onPress={() => router.replace(invalid.action === 'login' ? '/login' : '/forgot-password')}
                />
            </SafeAreaView>
        );
    }

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <SafeAreaView style={styles.safe} edges={['top']}>
                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    {!isRecovery && (
                        <Text style={styles.back} onPress={() => router.back()}>← Volver</Text>
                    )}

                    <Text style={styles.title}>CAMBIAR{'\n'}CONTRASEÑA.</Text>
                    <Text style={styles.subtitle}>
                        {isRecovery
                            ? 'Elegí una contraseña nueva para tu cuenta.'
                            : 'Ingresá tu contraseña actual si ya tenés una y elegí una nueva.'}
                    </Text>

                    {!isRecovery && (
                        <>
                            <InputField
                                label="Contraseña actual"
                                value={current}
                                onChangeText={setCurrent}
                                secureTextEntry
                                autoCapitalize="none"
                                autoComplete="current-password"
                                textContentType="password"
                                placeholder="Solo si ya tenés contraseña"
                                style={{ marginTop: Spacing.xxl }}
                            />
                            <Text style={styles.hint}>
                                Si ingresás con Google o Apple, dejá este campo vacío.
                            </Text>
                        </>
                    )}

                    <InputField
                        label="Nueva contraseña"
                        value={next}
                        onChangeText={setNext}
                        secureTextEntry
                        autoCapitalize="none"
                        autoComplete="new-password"
                        textContentType="newPassword"
                        placeholder="Mínimo 6 caracteres"
                        style={{ marginTop: isRecovery ? Spacing.xxl : Spacing.lg }}
                    />
                    <InputField
                        label="Repetir contraseña"
                        value={confirm}
                        onChangeText={setConfirm}
                        secureTextEntry
                        autoCapitalize="none"
                        autoComplete="new-password"
                        textContentType="newPassword"
                        placeholder="Repetí la contraseña nueva"
                        style={{ marginTop: Spacing.lg }}
                    />

                    {needsNonce && (
                        <InputField
                            label="Código de verificación"
                            value={nonce}
                            onChangeText={setNonce}
                            keyboardType="numeric"
                            autoCapitalize="none"
                            autoComplete="one-time-code"
                            textContentType="oneTimeCode"
                            placeholder="Revisá tu email"
                            maxLength={8}
                            style={{ marginTop: Spacing.lg }}
                        />
                    )}

                    <Button
                        label="GUARDAR CONTRASEÑA"
                        onPress={handleSubmit}
                        loading={loading}
                        style={{ marginTop: Spacing.xl }}
                    />
                </ScrollView>
            </SafeAreaView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: Colors.surface },
    center: {
        flex: 1,
        backgroundColor: Colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        padding: Spacing.xxl,
        gap: Spacing.xl,
    },
    content: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.xxl, paddingBottom: Spacing.xxxl },
    back: {
        ...Typography.bodyMd,
        color: Colors.primary,
        fontFamily: 'PlusJakartaSans_600SemiBold',
        marginBottom: Spacing.xxl,
    },
    title: {
        fontFamily: 'Lexend_800ExtraBold',
        fontSize: 40,
        lineHeight: 44,
        color: Colors.primary,
        letterSpacing: -1.5,
        marginBottom: Spacing.md,
    },
    subtitle: { ...Typography.bodyLg, color: Colors.onSurfaceVariant, lineHeight: 24 },
    hint: {
        ...Typography.bodySm,
        color: Colors.onSurfaceVariant,
        marginTop: Spacing.sm,
    },
});
