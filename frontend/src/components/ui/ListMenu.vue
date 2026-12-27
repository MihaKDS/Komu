<template>
    <div
        v-if="user"
        ref="root"
        :class="['list-menu', { 'is-open': isOpen }]"
        @click.stop
    >
        <button
            type="button"
            :class="['list-menu-trigger', { 'has-status': currentEntry || emptyLabel }]"
            :aria-label="currentEntry ? `Manage lists: ${statusLabel(currentEntry.status)}` : emptyLabel || 'Manage lists'"
            :aria-expanded="isOpen"
            @click="toggleMenu"
        >
            <span v-if="currentEntry">{{ statusLabel(currentEntry.status) }}</span>
            <span v-else>{{ emptyLabel || "⋮" }}</span>
        </button>

        <Teleport to="body">
            <div
                v-if="isOpen"
                ref="panel"
                class="list-menu-panel"
                role="menu"
                :style="panelStyle"
                @click.stop
            >
            <p
                v-if="currentEntry"
                class="current-status"
            >
                Current: {{ statusLabel(currentEntry.status) }}
            </p>

            <button
                v-for="status in statuses"
                :key="status"
                type="button"
                role="menuitem"
                :class="{ selected: currentEntry?.status === status }"
                @click="setStatus(status)"
            >
                <span>{{ statusLabel(status) }}</span>
                <span v-if="currentEntry?.status === status" aria-label="Current status">✓</span>
            </button>

            <button
                v-if="currentEntry"
                type="button"
                class="remove-action"
                role="menuitem"
                @click="removeFromList"
            >
                Remove from List
            </button>

            <p v-if="error" class="menu-error">{{ error }}</p>
            </div>
        </Teleport>
    </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useAuth } from "../../composables/useAuth.js";
import { listStatusLabel, openListMenuId } from "../../services/listMenuState.js";
import {
    deleteMediaList,
    loadMyLists,
    mediaListEntries,
    resetMyLists,
    updateMediaList,
} from "../../services/listsService.js";

const instanceId = Symbol("list-menu");

const props = defineProps({
    mediaId: {
        type: Number,
        required: true,
    },
    emptyLabel: {
        type: String,
        default: "",
    },
    category: {
        type: String,
        default: "",
    },
});

const { user } = useAuth();
const root = ref(null);
const panel = ref(null);
const panelStyle = ref({ left: "-10000px", top: "-10000px" });
const error = ref("");
const isOpen = computed(() => openListMenuId.value === instanceId);
const currentEntry = computed(() =>
    mediaListEntries.value.find((item) => item.mediaId === props.mediaId) ?? null,
);
const statuses = ["WISHLIST", "TO_WATCH", "WATCHING", "COMPLETED"];

function closeMenu() {
    if (isOpen.value) {
        openListMenuId.value = null;
    }
}

function handleOutsidePointer(event) {
    if (isOpen.value && !root.value?.contains(event.target) && !panel.value?.contains(event.target)) {
        closeMenu();
    }
}

async function positionPanel() {
    await nextTick();
    const trigger = root.value?.querySelector(".list-menu-trigger");
    const menu = panel.value;
    if (!trigger || !menu || !isOpen.value) return;

    const anchor = trigger.getBoundingClientRect();
    const bounds = menu.getBoundingClientRect();
    const margin = 12;
    const left = Math.max(margin, Math.min(anchor.left, window.innerWidth - bounds.width - margin));
    const below = window.innerHeight - anchor.bottom - 8;
    const above = anchor.top - 8;
    const preferredTop = below >= bounds.height || below >= above
        ? anchor.bottom + 5
        : anchor.top - bounds.height - 5;
    const top = Math.max(margin, Math.min(preferredTop, window.innerHeight - bounds.height - margin));

    panelStyle.value = { left: `${left}px`, top: `${top}px` };
}

onMounted(() => {
    document.addEventListener("pointerdown", handleOutsidePointer);
    window.addEventListener("resize", positionPanel);
    window.addEventListener("scroll", positionPanel, true);
});

onBeforeUnmount(() => {
    document.removeEventListener("pointerdown", handleOutsidePointer);
    window.removeEventListener("resize", positionPanel);
    window.removeEventListener("scroll", positionPanel, true);
    closeMenu();
});

watch(
    () => user.value?.id,
    (userId) => {
        if (!userId) {
            resetMyLists();
            return;
        }

        loadMyLists().catch((err) => {
            error.value = err.message || "Unable to load your lists.";
        });
    },
    { immediate: true },
);

function statusLabel(status) {
    return listStatusLabel(status, props.category);
}

async function toggleMenu() {
    error.value = "";
    if (isOpen.value) {
        closeMenu();
        return;
    }

    openListMenuId.value = instanceId;
    panelStyle.value = { left: "-10000px", top: "-10000px" };
    await positionPanel();
    try {
        await loadMyLists();
        await positionPanel();
    } catch (err) {
        error.value = err.message || "Unable to load your lists.";
    }
}

async function setStatus(status) {
    closeMenu();
    error.value = "";
    try {
        await updateMediaList(props.mediaId, {
            status,
        });
    } catch (err) {
        error.value = err.message || "Unable to update your list.";
    }
}

async function removeFromList() {
    closeMenu();
    error.value = "";
    try {
        await deleteMediaList(props.mediaId);
    } catch (err) {
        error.value = err.message || "Unable to remove this media from your list.";
    }
}
</script>

<style scoped>
.list-menu {
    position: relative;
    z-index: 1;
}

.list-menu.is-open {
    z-index: 1000;
}

.list-menu-trigger {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    padding: 0;
    color: #fff;
    background: rgba(20, 24, 32, 0.78);
    border: 1px solid var(--border-light);
    border-radius: var(--radius-small);
    font-size: 23px;
    line-height: 1;
    cursor: pointer;
}

.list-menu-trigger.has-status {
    width: auto;
    min-width: 38px;
    max-width: 150px;
    padding: 0 9px;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
}

.list-menu-trigger.has-status span {
    overflow: hidden;
    text-overflow: ellipsis;
}

.list-menu-panel {
    position: fixed;
    z-index: 1001;
    display: flex;
    flex-direction: column;
    width: max-content;
    min-width: min(190px, calc(100vw - 24px));
    max-width: min(260px, calc(100vw - 24px));
    padding: 5px;
    background: var(--bg-secondary);
    border: 1px solid var(--border);
    border-radius: var(--radius-small);
    box-shadow: var(--shadow);
}

.list-menu-panel button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    min-height: 38px;
    padding: 7px 9px;
    color: var(--text);
    background: transparent;
    border: 0;
    border-radius: 3px;
    text-align: left;
    cursor: pointer;
}

.list-menu-panel button:hover,
.list-menu-panel button.selected {
    color: var(--text-h);
    background: var(--bg-hover);
}

.current-status {
    margin: 4px 8px 6px;
    color: var(--text-muted);
    font-size: 12px;
}

.list-menu-panel .remove-action {
    margin-top: 4px;
    border-top: 1px solid var(--border);
    border-radius: 0;
}

.menu-error {
    margin: 5px 8px;
    color: var(--danger);
    font-size: 12px;
    white-space: normal;
}

@media (hover: hover) {
    .list-menu-trigger {
        opacity: 0.68;
    }

    .list-menu-trigger:hover,
    .list-menu-trigger:focus-visible {
        opacity: 1;
    }
}
</style>
