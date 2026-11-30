import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Colors } from '../../theme';

const THRESHOLD = 72;
const MAX_PULL = 120;

function isAtTop(target: EventTarget | null): boolean {
    let el = target instanceof HTMLElement ? target : null;
    while (el) {
        const style = window.getComputedStyle(el);
        const overflowY = style.overflowY;
        const scrollable = overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
        if (scrollable) return el.scrollTop <= 0;
        el = el.parentElement;
    }
    return (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0) <= 0;
}

export default function PullToRefresh() {
    const [pull, setPull] = useState(0);
    const [refreshing, setRefreshing] = useState(false);
    const startY = useRef<number | null>(null);
    const pulling = useRef(false);
    const pullRef = useRef(0);
    const refreshingRef = useRef(false);

    useEffect(() => {
        pullRef.current = pull;
    }, [pull]);

    useEffect(() => {
        refreshingRef.current = refreshing;
    }, [refreshing]);

    useEffect(() => {
        const onStart = (e: TouchEvent) => {
            if (refreshingRef.current || e.touches.length !== 1) return;
            if (!isAtTop(e.target)) return;
            startY.current = e.touches[0].clientY;
            pulling.current = false;
        };

        const onMove = (e: TouchEvent) => {
            if (refreshingRef.current || startY.current == null || e.touches.length !== 1) return;
            const dy = e.touches[0].clientY - startY.current;
            if (!pulling.current) {
                if (dy <= 6) return;
                if (!isAtTop(e.target)) {
                    startY.current = null;
                    return;
                }
                pulling.current = true;
            }
            if (dy <= 0) {
                setPull(0);
                return;
            }
            const next = Math.min(MAX_PULL, dy * 0.45);
            setPull(next);
            if (e.cancelable) e.preventDefault();
        };

        const finish = () => {
            if (startY.current == null) return;
            const shouldRefresh = pulling.current && pullRef.current >= THRESHOLD;
            startY.current = null;
            pulling.current = false;
            if (shouldRefresh) {
                setPull(THRESHOLD);
                setRefreshing(true);
                window.location.reload();
                return;
            }
            setPull(0);
        };

        document.addEventListener('touchstart', onStart, { passive: true });
        document.addEventListener('touchmove', onMove, { passive: false });
        document.addEventListener('touchend', finish, { passive: true });
        document.addEventListener('touchcancel', finish, { passive: true });
        return () => {
            document.removeEventListener('touchstart', onStart);
            document.removeEventListener('touchmove', onMove);
            document.removeEventListener('touchend', finish);
            document.removeEventListener('touchcancel', finish);
        };
    }, []);

    const visible = pull > 0 || refreshing;
    const progress = Math.min(pull / THRESHOLD, 1);
    const translateY = (refreshing ? THRESHOLD : pull) - 48;

    return (
        <View pointerEvents="none" style={styles.host}>
            <View
                style={[
                    styles.spinnerWrap,
                    {
                        opacity: visible ? Math.max(0.35, progress) : 0,
                        transform: [{ translateY: visible ? translateY : -48 }, { scale: 0.85 + progress * 0.15 }],
                    },
                ]}
            >
                <ActivityIndicator animating={visible} size="small" color={Colors.primary} />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    host: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        alignItems: 'center',
        zIndex: 9999,
    },
    spinnerWrap: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.surfaceContainerLowest,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
        elevation: 4,
    },
});
