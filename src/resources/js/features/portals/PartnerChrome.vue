<script setup lang="ts">
import ProfessionalShell from '../../layouts/ProfessionalShell.vue';
import PortalShell from '../../layouts/PortalShell.vue';
import WorkspaceNotice from '../../components/WorkspaceNotice.vue';
import { useWorkspaceExperience } from '../../composables/useWorkspaceExperience';
import { computed } from 'vue';
import { router } from '@inertiajs/vue3';

const { professional } = useWorkspaceExperience();
const props = defineProps<{
    accountName: string;
    accountEmail?: string;
    fixture?: boolean;
}>();
const fixture = computed(() => import.meta.env.DEV && props.fixture === true);
const initials = computed(() =>
    fixture.value
        ? 'BS'
        : props.accountName
              .split(' ')
              .map((part) => part[0])
              .slice(0, 2)
              .join(''),
);
</script>

<template>
    <ProfessionalShell
        v-if="professional"
        :account-name="accountName"
        :account-email="accountEmail"
        :contain-main="false"
        @logout="router.post('/logout')"
        ><slot
    /></ProfessionalShell>
    <PortalShell
        v-else
        experience="partner"
        root-class="portal-ui font-sans leading-[normal]"
        :account-name="accountName"
        :account-email="accountEmail"
        :initials="initials"
        :fixture="fixture"
        :workspace-name="fixture ? 'Bea Santos Studio' : undefined"
        :contain-main="false"
        @logout="router.post('/logout')"
    >
        <template #notice><WorkspaceNotice /></template>
        <slot />
    </PortalShell>
</template>
