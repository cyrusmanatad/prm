import { computed, onMounted, onUnmounted, ref } from 'vue';

/**
 * Today's date and a time-of-day greeting in the browser's local timezone (not the server's).
 * The clock ticks every minute so the greeting turns at noon and 18:00 and the date at midnight.
 */
export function useGreeting() {
    const now = ref(new Date());
    const today = computed(() =>
        now.value.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
    );
    const greeting = computed(() => {
        const hour = now.value.getHours();
        return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    });
    let clock: ReturnType<typeof setInterval> | undefined;
    onMounted(() => {
        now.value = new Date();
        clock = setInterval(() => {
            now.value = new Date();
        }, 60_000);
    });
    onUnmounted(() => clearInterval(clock));
    return { today, greeting };
}

/** The first word of an account name, or an empty string when there is none. */
export const firstName = (name: string | null | undefined) => (name ?? '').trim().split(/\s+/)[0] ?? '';
