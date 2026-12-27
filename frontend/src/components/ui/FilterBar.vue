<template>
    <div class="filter-wrapper">
        <!-- Filter toggle -->
        <button
            type="button"
            class="filter-toggle"
            @click="isOpen = !isOpen"
        >
            <span>⚙ Filters</span>

            <span class="filter-summary">
                {{ filterSummary }}
            </span>

            <span class="filter-arrow">
                {{ isOpen ? "▲" : "▼" }}
            </span>
        </button>


        <!-- Filter contents -->
        <div
            v-if="isOpen"
            class="filter-bar"
        >

            <div v-if="showCategoryFilter" class="group">
                <label for="category-select">Category</label>
                <select id="category-select" :value="categoryValue" @change="$emit('update:category', $event.target.value)">
                    <option value="ALL">All</option>
                    <option value="MOVIE">Movies</option>
                    <option value="TV_SHOW">TV Shows</option>
                </select>
            </div>

            <!-- Format -->
            <div class="group">
                <label for="format-select">
                    {{ props.marketplaceSearch ? "Search by" : "Available formats" }}
                </label>

                <select
                    v-if="props.category === 'MOVIE' || props.category === 'TV_SHOW'"
                    id="format-select"
                    v-model="selectedFormat"
                    @change="emitFormat"
                >
                    <option value="ALL">Show all</option>
                    <option v-if="props.marketplaceSearch || props.showOnSale" value="ON_SALE">On sale</option>
                    <option value="DVD">DVD</option>
                    <option value="BLURAY">Blu-ray</option>
                    <option value="UHD_4K">4K</option>
                </select>
                <select
                    v-else-if="props.category === 'BOOK' || props.category === 'COMIC'"
                    id="format-select"
                    v-model="selectedFormat"
                    @change="emitFormat"
                >
                    <option value="ALL">Show all</option>
                    <option v-if="props.marketplaceSearch || props.showOnSale" value="ON_SALE">On sale</option>
                    <option value="HARD_COVER">Hardcover</option>
                    <option value="SOFT_COVER">Softcover</option>
                </select>
                <select
                    v-else-if="props.category === 'MUSIC'"
                    id="format-select"
                    v-model="selectedFormat"
                    @change="emitFormat"
                >
                    <option value="ALL">Show all</option>
                    <option v-if="props.marketplaceSearch || props.showOnSale" value="ON_SALE">On sale</option>
                    <option value="CD">CD</option>
                    <option value="VINYL">Vinyl</option>
                </select>
            </div>


            <!-- Collection -->
            <div
                v-if="showCollectionFilter"
                class="group"
            >
                <label for="collection-select">
                    Collection
                </label>

                <select
                    id="collection-select"
                    v-model="selectedCollection"
                    @change="emitCollection"
                >
                    <option value="ALL">
                        All
                    </option>

                    <option value="IN_COLLECTION">
                        In collection
                    </option>

                    <option value="NOT_IN_COLLECTION">
                        Not in collection
                    </option>
                </select>
            </div>


            <!-- View -->
            <div
                v-if="showViewToggle"
                class="group"
            >
                <label>
                    View
                </label>

                <div class="button-group">

                    <button
                        type="button"
                        :class="{ active: viewMode === 'grid' }"
                        @click="setView('grid')"
                    >
                        Grid
                    </button>

                    <button
                        type="button"
                        :class="{ active: viewMode === 'list' }"
                        @click="setView('list')"
                    >
                        List
                    </button>

                </div>
            </div>


            <!-- Display -->
            <div v-if="showDisplayToggle" class="group">
                <label>
                    Display
                </label>

                <div class="button-group">

                    <button
                        type="button"
                        :class="{
                            active: displayMode === 'singles'
                        }"
                        @click="setDisplay('singles')"
                    >
                        Singles
                    </button>

                    <button
                        type="button"
                        :class="{
                            active: displayMode === 'collections'
                        }"
                        @click="setDisplay('collections')"
                    >
                        Collections
                    </button>

                </div>
            </div>

        </div>

    </div>
</template>


<script setup>
import { ref, computed, watch } from "vue";

const props = defineProps({
    format: {
        type: String,
        default: "ALL",
    },

    collection: {
        type: String,
        default: "ALL",
    },

    viewMode: {
        type: String,
        default: "list",
    },

    displayMode: {
        type: String,
        default: "collections",
    },

    showCollectionFilter: {
        type: Boolean,
        default: true,
    },

    showViewToggle: {
        type: Boolean,
        default: true,
    },
    showDisplayToggle: {
        type: Boolean,
        default: true,
    },
    category: {
        type: String,
        default: "MOVIE",
    },
    marketplaceSearch: {
        type: Boolean,
        default: false,
    },
    showOnSale: {
        type: Boolean,
        default: false,
    },
    showCategoryFilter: {
        type: Boolean,
        default: false,
    },
    categoryValue: {
        type: String,
        default: "ALL",
    },
});

const emit = defineEmits([
    "update:format",
    "update:collection",
    "update:viewMode",
    "update:displayMode",
    "update:category",
]);
const isOpen = ref(false);

const selectedFormat = ref(props.format);
const selectedCollection = ref(props.collection);
const viewMode = ref(props.viewMode);
const displayMode = ref(props.displayMode);


const filterSummary = computed(() => {
    const parts = [];

    if (selectedFormat.value !== "ALL") {
        const labels = {
            ON_SALE: "On sale",
            UHD_4K: "4K",
            SOFT_COVER: "Softcover",
            HARD_COVER: "Hardcover",
            BLURAY: "Blu-ray",
        };
        parts.push(labels[selectedFormat.value] || selectedFormat.value);
    }

    if (selectedCollection.value === "IN_COLLECTION") {
        parts.push("In collection");
    }

    if (selectedCollection.value === "NOT_IN_COLLECTION") {
        parts.push("Not in collection");
    }

    if (displayMode.value === "collections") {
        parts.push("Collections");
    }

    return parts.length
        ? parts.join(" · ")
        : "Singles";
});


watch(
    () => props.format,
    (value) => {
        selectedFormat.value = value;
    }
);

watch(
    () => props.collection,
    (value) => {
        selectedCollection.value = value;
    }
);

watch(
    () => props.viewMode,
    (value) => {
        viewMode.value = value;
    }
);

watch(
    () => props.displayMode,
    (value) => {
        displayMode.value = value;
    }
);


function emitFormat() {
    emit(
        "update:format",
        selectedFormat.value
    );
}

function emitCollection() {
    emit(
        "update:collection",
        selectedCollection.value
    );
}

function setView(mode) {
    viewMode.value = mode;

    emit(
        "update:viewMode",
        mode
    );
}

function setDisplay(mode) {
    displayMode.value = mode;

    emit(
        "update:displayMode",
        mode
    );
}
</script>


<style scoped>
.filter-wrapper {
    width: 100%;
    margin-bottom: 1px;
}


/* Toggle */

.filter-toggle {
    width: 100%;
    min-height: 34px;

    display: flex;
    align-items: center;

    padding: 6px 10px;

    color: var(--text-h);
    background: var(--bg-secondary);

    border: 1px solid var(--border);
    border-radius: var(--radius);

    box-shadow: none;

    cursor: pointer;
}

.filter-toggle:hover {
    background: var(--bg-hover);
    box-shadow: none;
}

.filter-toggle > span:first-child {
    font-weight: 600;
}

.filter-summary {
    margin-left: 12px;

    color: var(--text-muted);

    font-size: 13px;
}

.filter-arrow {
    margin-left: auto;

    font-size: 12px;
}


/* Filter contents */

.filter-bar {
    display: flex;
    align-items: flex-end;
    flex-wrap: wrap;

    gap: 8px;

    margin-top: 8px;

    padding: 9px;

    background: var(--bg-secondary);

    border: 1px solid var(--border);
    border-radius: var(--radius-small);
}

.group {
    display: flex;
    flex-direction: column;

    gap: 4px;

    min-width: 125px;
}

.group label {
    padding-left: 2px;

    color: var(--text-secondary);

    font-size: 12px;
    font-weight: 500;
}

.group select {
    width: 100%;
    height: 32px;

    padding: 5px 8px;
}


/* Buttons */

.button-group {
    display: flex;
  
    height: 32px;
}

.button-group button {
    height: 32px;

    padding: 5px 10px;

    color: var(--text-secondary);
    background: var(--bg-card);

    border: 1px solid var(--border);
    border-radius: 0;

    box-shadow: none;
}

.button-group button:first-child {
    border-radius:
        var(--radius-small)
        0
        0
        var(--radius-small);
}

.button-group button:last-child {
    border-radius:
        0
        var(--radius-small)
        var(--radius-small)
        0;
}

.button-group button + button {
    border-left: 0;
}

.button-group button:hover {
    color: var(--text-h);
    background: var(--bg-hover);
    box-shadow: none;
}

.button-group button.active {
    color: #fff;

    background: var(--accent);
    border-color: var(--accent);
}


/* Mobile */

@media (max-width: 650px) {

    .filter-bar {
        display: grid;

        grid-template-columns:
            repeat(2, minmax(0, 1fr));

        gap: 10px;
    }

    .group {
        min-width: 0;
    }

    .group select {
        min-width: 0;
    }

    .button-group {
        width: 100%;
    }

    .button-group button {
        flex: 1;
    }
}


@media (max-width: 420px) {

    .filter-bar {
        grid-template-columns: 1fr;
    }

    .filter-summary {
        max-width: 45%;

        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
}
</style>
