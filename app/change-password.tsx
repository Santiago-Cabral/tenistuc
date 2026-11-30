import React, { useState } from 'react';
import {
    Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { showAlert } from '../src/services/appAlert';
import { Colors, Typography, Spacing } from '../src/theme/index';
import { Button, InputField } from '../src/components/ui/index';
import { supabase } from '../src/lib/supabase';

export default function ChangePasswordScreen() {
    const router = useRouter();
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [nonce, setNonce] = useState('');
    const [needsNonce, setNeedsNonce] = useState(false);
    const [loading, setLoading] = useState(false);

    const handleSubmit = async () => {
        if (next.length < 6) {
            showAlert('Error', 'La contraseña nueva debe tener al menos 6 caracteres');
            return;
        }
        if (next !== confirm) {
            showAlert('Error', 'Las contraseñas nuevas no coinciden');
            return;
        }
        if (current && current === next) {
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
                ...(current ? { current_password: current } : {}),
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
            router.back();
        } catch (e: any) {
            showAlert('Error', e?.message ?? 'No se pudo actualizar la contraseña');
        } finally {
            setLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <SafeAreaView style={styles.safe} edges={['top']}>
                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <Text style={styles.back} onPress={() => router.back()}>← Volver</Text>

                    <Text style={styles.title}>CAMBIAR{'\n'}CONTRASEÑA.</Text>
                    <Text style={styles.subtitle}>
                        Ingresá tu contraseña actual si ya tenés una y elegí una nueva.
                    </Text>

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

                    <InputField
                        label="Nueva contraseña"
                        value={next}
                        onChangeText={setNext}
                        secureTextEntry
                        autoCapitalize="none"
                        autoComplete="new-password"
                        textContentType="newPassword"
                        placeholder="Mínimo 6 caracteres"
                        style={{ marginTop: Spacing.lg }}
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
