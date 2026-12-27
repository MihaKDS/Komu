<template>
    <div class="search-page">

        <Breadcrumbs />

        <header class="search-header">
            <SearchBar
                @search="searchMedia"
            />
        </header>


        <section
            class="search-controls"
        >
        <FilterBar
            :category="selectedCategory === 'ALL' ? 'MOVIE' : selectedCategory"
            :category-value="selectedCategory"
            show-category-filter
            :format="selectedFormat"
            marketplaceSearch
            :collection="collectionFilter"
            :viewMode="viewMode"
            :displayMode="displayMode"
            @update:format="selectedFormat = $event"
            @update:collection="collectionFilter = $event"
            @update:viewMode="viewMode = $event"
            @update:displayMode="displayMode = $event"
            @update:category="selectedCategory = $event"
        />
        </section>


        <div
            v-if="collectionFilter !== 'ALL' && !auth.user.value"
            class="collection-note"
        >
            Login to filter by your collection.
        </div>

        <section class="search-results">

          <component
              :is="viewMode === 'list' ? MediaList : MediaGrid"
              :mediaList="displayedMedia"
              mode="search"
            :category="selectedCategory"
          />

          <div
              v-if="resultsLoaded"
              class="add-media-card"
              :class="{ 'empty-results': displayedMedia.length === 0 }"
          >
              <span>Can't find your media?</span>
              <button type="button" @click="goToAddMedia">
                  <span aria-hidden="true">＋</span>
                  Add Media
              </button>
          </div>

        </section>

    </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuth } from "../composables/useAuth";

import Breadcrumbs from "../components/layout/Breadcrumbs.vue";
import MediaGrid from "../components/media/MediaGrid.vue";
import MediaList from "../components/media/MediaList.vue";
import FilterBar from "../components/ui/FilterBar.vue";
import SearchBar from "../components/ui/SearchBar.vue";

import { getAllMedia } from "../api/mediaAPI.js";
import { getMyCopies } from "../api/copyAPI.js";

const route = useRoute();
const router = useRouter();
const auth = useAuth();

const media = ref([]);
const resultsLoaded = ref(false);
const ownedMediaIds = ref(new Set());

const searchText = ref("");

const allowedCategories = ["ALL", "MOVIE", "TV_SHOW"];
const initialCategory = String(route.query.category || "ALL").toUpperCase();
const selectedCategory = ref(allowedCategories.includes(initialCategory) ? initialCategory : "ALL");

const selectedFormat = ref("ALL");
const collectionFilter = ref("ALL");

const viewMode = ref("grid");

/*
 * New FilterBar display mode.
 *
 * "singles"      = show individual media
 * "collections"  = group movies by collection
 */
const displayMode = ref("collections");

const displayedMedia = computed(() => {
    return displayMode.value === "collections"
        ? groupedMedia.value
        : filteredMedia.value;
});

const categories = [
    "MOVIE",
    "TV_SHOW",
    "BOOK",
    "COMIC",
    "MUSIC",
];

function physicalCopyCount(mediaItem) {
    if (Array.isArray(mediaItem.copies)) {
        return mediaItem.copies.filter((copy) => copy.isArchived !== true).length;
    }

    return [
        mediaItem.dvd,
        mediaItem.bluray,
        mediaItem.fourk,
        mediaItem.softcover,
        mediaItem.hardcover,
        mediaItem.cd,
        mediaItem.vinyl,
    ].reduce((total, count) => total + (Number(count) || 0), 0);
}


/* =========================================================
   ROUTE
   ========================================================= */

watch(
    () => route.query.category,
    (category) => {
        const requested = String(category || "ALL").toUpperCase();
        selectedCategory.value = allowedCategories.includes(requested) ? requested : "ALL";

        if (selectedCategory.value !== "MOVIE") {
            collectionFilter.value = "ALL";
            displayMode.value = "singles";
        }
        selectedFormat.value = "ALL";
    }
);


/* =========================================================
   SEARCH
   ========================================================= */

function searchMedia(search) {
    searchText.value = search;
}

function goToAddMedia() {
    router.push({
        name: "AddMedia",
        query: { category: selectedCategory.value, title: searchText.value },
    });
}


/* =========================================================
   FILTERING
   ========================================================= */

function shouldShowMedia(mediaItem) {

    /*
     * Category
     */

    if (
        selectedCategory.value !== "ALL" &&
        mediaItem.category !== selectedCategory.value
    ) {
        return false;
    }


    /*
     * Format
     */

    if (selectedFormat.value === "ON_SALE" && !mediaItem.hasSell) {
        return false;
    }

    if (
        selectedFormat.value !== "ALL" &&
        selectedFormat.value !== "ON_SALE"
    ) {
        const map = {
            DVD: mediaItem.dvd,
            BLURAY: mediaItem.bluray,
            UHD_4K: mediaItem.fourk,
            SOFT_COVER: mediaItem.softcover,
            HARD_COVER: mediaItem.hardcover,
            CD: mediaItem.cd,
            VINYL: mediaItem.vinyl,
        };

        if (!map[selectedFormat.value]) {
            return false;
        }
    }


    /*
     * Collection ownership
     */

    if (
        collectionFilter.value ===
        "IN_COLLECTION"
    ) {
        return ownedMediaIds.value.has(
            mediaItem.id
        );
    }


    if (
        collectionFilter.value ===
        "NOT_IN_COLLECTION"
    ) {
        return !ownedMediaIds.value.has(
            mediaItem.id
        );
    }


    return true;
}


/* =========================================================
   FLAT FILTERED MEDIA
   ========================================================= */

const filteredMediaFlat = computed(() => {

    return media.value
        .filter((item) => item.category === "MOVIE" || item.category === "TV_SHOW")
        .filter((item) =>
            shouldShowMedia(item)
        )
        .map((item) => ({
            ...item,

            inCollection:
                ownedMediaIds.value.has(
                    item.id
                ),
        }));

});


/* =========================================================
   SEARCH FILTER
   ========================================================= */

const filteredMedia = computed(() => {

    const search =
        searchText.value
            .toLowerCase()
            .trim();

    if (!search) {
        return filteredMediaFlat.value;
    }

    return filteredMediaFlat.value.filter(
        (item) =>
            item.title
                .toLowerCase()
                .includes(search)
    );

});


/* =========================================================
   GROUP BY COLLECTION
   ========================================================= */

const groupedMedia = computed(() => {

    const search =
        searchText.value
            .toLowerCase()
            .trim();

    const groups = new Map();


    for (
        const item
        of filteredMediaFlat.value
    ) {

        const collection =
            item.mediaCollection;

        const key = collection
            ? `col-${collection.id}`
            : `single-${item.id}`;

        const title =
            collection
                ? collection.title
                : null;


        if (!groups.has(key)) {

            groups.set(key, {
                key,
                title,
                medias: [],
                matchesSearch: false,
            });

        }


        const group =
            groups.get(key);

        group.medias.push(item);


        if (
            item.title
                .toLowerCase()
                .includes(search)
        ) {
            group.matchesSearch = true;
        }

    }


    const result = [];


    for (
        const group
        of groups.values()
    ) {

        /*
         * Sort movies inside a collection
         * by collectionPosition.
         */

        group.medias.sort(
            (a, b) =>
                (
                    a.collectionPosition ?? 0
                ) -
                (
                    b.collectionPosition ?? 0
                )
        );


        /*
         * Collection
         */

        if (group.title) {

            /*
             * If searching, only show the
             * collection if one of its movies
             * matches the search.
             */

            if (
                search &&
                !group.matchesSearch
            ) {
                continue;
            }


            const representative = {

                ...group.medias[0],

                title: group.title,

                isCollectionGroup: true,

                collectionSize:
                    group.medias.length,

                collectionMedias:
                    media.value
                        .filter(
                            (mediaItem) =>
                                mediaItem.mediaCollection?.id ===
                                group.medias[0].mediaCollection?.id,
                        )
                        .sort(
                            (a, b) =>
                                (a.collectionPosition ?? 0) -
                                (b.collectionPosition ?? 0),
                        ),

                collectionCopies:
                    group.medias.reduce(
                        (total, mediaItem) => total + physicalCopyCount(mediaItem),
                        0,
                    ),

                id: group.medias[0].id,
            };


            result.push(
                representative
            );

        }

        /*
         * Individual media
         */

        else {

            result.push(
                ...group.medias.filter(
                    (item) =>
                        !search ||
                        item.title
                            .toLowerCase()
                            .includes(search)
                )
            );

        }

    }


    return result;

});


/* =========================================================
   LOAD MEDIA
   ========================================================= */

async function loadMedia() {

    try {

        media.value =
            await getAllMedia();

    } catch (error) {

        console.error(
            "Failed to load media:",
            error
        );

    }

}


/* =========================================================
   LOAD USER COLLECTION
   ========================================================= */

async function loadOwnedMedia() {

    if (!auth.token.value) {
        return;
    }

    try {

        const copies =
            await getMyCopies();

        ownedMediaIds.value =
            new Set(
                copies.map(
                    (copy) =>
                        copy.media.id
                )
            );

    } catch (error) {

        console.error(
            "Failed to load owned media:",
            error
        );

        ownedMediaIds.value =
            new Set();

    }

}


/* =========================================================
   INITIAL LOAD
   ========================================================= */

onMounted(async () => {

    await Promise.all([
        loadMedia(),
        loadOwnedMedia(),
    ]);

    resultsLoaded.value = true;

});
</script>

<style scoped>

.search-page {
    width: 100%;
    max-width: 1000px;

    margin: 0 auto;

    text-align: left;
}


/* =========================================================
   HEADER
   ========================================================= */

.search-header {
    display: flex;
    flex-direction: column;
    align-items: center;

    gap: 16px;

    margin: 20px 0 24px;

    text-align: center;
}

.search-header h1 {
    margin: 0;

    color: var(--text-h);

    font-size: 24px;
    font-weight: 600;
}


/* =========================================================
   SEARCH / FILTER AREA
   ========================================================= */

.search-controls {
    width: 100%;

    padding: 2px;

    background: var(--bg-secondary);

    border: 1px solid var(--border);
    border-radius: var(--radius);

    margin-bottom: 2px;
}


/* Group checkbox */

.search-options {
    display: flex;
    justify-content: center;

    margin-top: 14px;
}

.group-option {
    display: inline-flex;
    align-items: center;

    gap: 6px;

    color: var(--text-secondary);

    cursor: pointer;
}

.group-option input {
    width: auto;

    margin: 0;

    accent-color: var(--accent);
}

.group-option span {
    font-size: 14px;
}


/* =========================================================
   LOGIN NOTE
   ========================================================= */

.collection-note {
    margin: 0 0 20px;

    padding: 10px 14px;

    color: var(--text-secondary);

    background: var(--accent-bg);

    border: 1px solid var(--accent-border);
    border-radius: var(--radius-small);

    text-align: center;
}


/* =========================================================
   RESULTS
   ========================================================= */

.search-results {
    width: 100%;

    margin-top: 20px;
}

.add-media-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: fit-content;
    max-width: 100%;
    margin: 20px auto 0;
    padding: 12px 14px;
    color: var(--text-secondary);
    font-size: 14px;
    background: var(--bg-secondary);
    border: 1px dashed var(--border);
    border-radius: var(--radius);
}

.add-media-card.empty-results {
    margin-top: 12px;
    border-style: solid;
}

.add-media-card button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 40px;
    padding: 6px 12px;
    border: 1px solid var(--border);
    border-radius: var(--radius-small);
    background: var(--bg-card);
    color: var(--text-h);
    cursor: pointer;
}

.add-media-card button:hover {
    background: var(--bg-hover);
    border-color: var(--accent-border);
}

@media (max-width: 600px) {
    .add-media-card {
        width: 100%;
        box-sizing: border-box;
        padding: 10px 12px;
    }
}


/* =========================================================
   MOBILE
   ========================================================= */

@media (max-width: 600px) {

    .search-header {
        margin-top: 16px;
        margin-bottom: 18px;
    }

    .search-header h1 {
        font-size: 22px;
    }

    .search-controls {
        padding: 4px;
    }

}

</style>
