<template>
    <div class="page">

        <Breadcrumbs
            :title="pageTitle"
        />

        <div class="edit-copy-page">

            <!-- =================================================
                 LOADING
                 ================================================= -->

            <div
                v-if="loading"
                class="loading"
            >
                Loading copy...
            </div>


            <!-- =================================================
                 ERROR
                 ================================================= -->

            <div
                v-else-if="error"
                class="error-panel"
            >
                <h2>Unable to load copy</h2>

                <p>
                    {{ error }}
                </p>

                <button
                    type="button"
                    class="secondary-button"
                    @click="goBack"
                >
                    Back
                </button>
            </div>


            <!-- =================================================
                 FORM
                 ================================================= -->

            <div
                v-else-if="copy"
                class="edit-copy"
            >

                <!-- Header -->

                <div class="page-header">

                    <div>
                        <h1>
                            Edit Copy
                        </h1>

                        <p class="page-subtitle">
                            Copy #{{ copy.id }}
                        </p>
                    </div>

                    <details class="settings-menu">
                        <summary>Settings</summary>
                        <div class="settings-options">
                            <button type="button" class="settings-action" :disabled="saving" @click="startEditing(); $event.currentTarget.closest('details').open = false">Edit details</button>
                            <button v-if="!hasBoxSet" type="button" class="settings-delete" :disabled="saving" @click="deleteCopy">Delete copy</button>
                        </div>
                    </details>

                </div>


                <!-- =================================================
                     MEDIA REFERENCE
                     ================================================= -->

                <div class="media-reference">

                    <PhysicalMediaVisual
                        class="media-reference-visual"
                        type="COPY"
                        :format="copy.edition"
                        :category="copy.media?.category"
                        :cover-image="posterSource(copy.media?.poster, copy.media?.category)"
                        :cover-alt="copy.media?.title || 'Media cover'"
                    />

                    <div class="media-reference-title">

                        <RouterLink
                            v-if="copy.media?.id"
                            class="media-reference-link"
                            :to="{ name: 'media', params: { id: copy.media.id }, query: { from: 'collection' } }"
                        >
                            <strong>{{ copy.media?.title || "Unknown media" }}</strong>
                        </RouterLink>
                        <strong v-else>
                            {{ copy.media?.title || "Unknown media" }}
                        </strong>

                        <span
                            v-if="copy.media?.releaseYear"
                        >
                            {{ copy.media.releaseYear }}
                        </span>

                    </div>

                    <span class="copy-id">
                        Copy #{{ copy.id }}
                    </span>

                </div>


                <section class="sale-section">
                    <div class="section-title"><h3>Sale</h3></div>
                    <button type="button" class="sale-trigger" @click="openSaleEditor">
                        {{ copy.canSell ? `Selling: €${copy.sellPrice}` : 'Offer for sale' }}
                    </button>
                    <p v-if="saleError" class="form-error">{{ saleError }}</p>
                </section>

                <!-- =================================================
                     COPY DETAILS
                     ================================================= -->

                <section class="edit-section">

                    <div class="section-title">
                        <h3>
                            Copy details
                        </h3>
                    </div>


                    <div class="contains">

                        <div class="detail-row" :class="{ 'is-editing': editingDetails }">
                            <span class="detail-label">Edition</span>
                            <select v-if="editingDetails" id="edition" v-model="form.edition" :disabled="saving">
                                <template v-if="['MOVIE', 'TV_SHOW'].includes(copy.media?.category)">
                                    <option value="DVD">DVD</option>
                                    <option value="BLURAY">Blu-ray</option>
                                    <option value="UHD_4K">4K UHD</option>
                                </template>
                                <template v-else-if="copy.media?.category === 'MUSIC'">
                                    <option value="CD">CD</option>
                                    <option value="VINYL">Vinyl</option>
                                </template>
                                <template v-else>
                                    <option value="SOFT_COVER">Soft cover</option>
                                    <option value="HARD_COVER">Hard cover</option>
                                </template>
                            </select>
                            <span v-else class="detail-value">{{ editionLabel(copy.edition) }}</span>
                        </div>


                        <!-- Includes Blu-ray -->

                        <div
                            v-if="copy.includesBluRay"
                            class="included-item"
                        >

                            <span>
                                Includes Blu-ray
                            </span>

                            <button
                                type="button"
                                class="small-button"
                                :disabled="saving"
                                @click="splitCopy"
                            >
                                Split
                            </button>

                        </div>


                        <!-- Box Set -->

                        <div
                            v-if="hasBoxSet"
                            class="included-item"
                        >

                            <span>
                                Part of
                            </span>

                            <RouterLink
                                :to="{
                                    name: 'boxset',
                                    params: {
                                        id: copy.boxSet.id
                                    },
                                    query: {
                                        from: 'collection-edit'
                                    }
                                }"
                            >
                                Box Set #{{ copy.boxSet.id }}
                            </RouterLink>

                        </div>

                    </div>

                    <div v-if="copy.media?.category === 'COMIC'" class="detail-row" :class="{ 'is-editing': editingDetails }">
                        <span class="detail-label">Volumes</span>
                        <ComicVolumesField
                            v-if="editingDetails"
                            v-model="form.volumes"
                            label=""
                            hint="Numbers sort numerically; text stays safe."
                            placeholder="Add volumes like 1, 2, 2.5, Special"
                            :disabled="saving"
                        />
                        <span v-else class="detail-value">{{ form.volumes.length ? form.volumes.join(', ') : 'None' }}</span>
                    </div>

                    <!-- Condition -->

                    <div class="detail-row" :class="{ 'is-editing': editingDetails }">
                        <label class="detail-label" for="condition">Condition</label>
                        <select v-if="editingDetails" id="condition" v-model="form.condition" :disabled="saving">
                            <option value="MINT">
                                Mint
                            </option>

                            <option value="VERY_GOOD">
                                Very Good
                            </option>

                            <option value="GOOD">
                                Good
                            </option>

                            <option value="FAIR">
                                Fair
                            </option>

                            <option value="POOR">
                                Poor
                            </option>
                        </select>
                        <span v-else class="detail-value">{{ conditionLabel(copy.condition) }}</span>
                    </div>

                    <div v-if="editingDetails" class="form-actions">
                        <button type="button" class="primary-button" :disabled="saving || (copy.media?.category === 'COMIC' && form.volumes.length === 0)" @click="saveCopy">
                            {{ saving ? 'Saving...' : 'Save' }}
                        </button>
                        <button type="button" class="secondary-button" :disabled="saving" @click="cancelEditing">Cancel</button>
                    </div>
                    <p v-if="saveError" class="form-error">{{ saveError }}</p>
                </section>


                <Teleport to="body">
                    <div v-if="saleEditorOpen" class="sale-overlay" @click.self="closeSaleEditor">
                        <section class="sale-editor" role="dialog" aria-modal="true" aria-labelledby="sale-editor-title">
                            <header class="sale-editor-header">
                                <h2 id="sale-editor-title">{{ copy.canSell ? 'Edit listing' : 'Offer for sale' }}</h2>
                                <button type="button" class="sale-close" aria-label="Close" @click="closeSaleEditor">×</button>
                            </header>
                            <label for="sell-price">Set price</label>
                            <div class="price-input">
                                <input id="sell-price" v-model.number="saleForm.sellPrice" type="number" min="0.01" step="0.01" inputmode="decimal">
                                <span>€</span>
                            </div>
                            <div class="field-header">
                                <label for="listing-note">Listing note</label>
                                <span class="char-counter">{{ saleForm.listingNote.length }}/50</span>
                            </div>
                            <textarea id="listing-note" v-model="saleForm.listingNote" maxlength="50" rows="3" placeholder="Add a note for potential buyers"></textarea>
                            <p v-if="saleError" class="form-error">{{ saleError }}</p>
                            <div class="sale-editor-actions">
                                <button type="button" class="primary-button" :disabled="saleSaving" @click="saveSaleListing">{{ saleSaving ? 'Saving…' : copy.canSell ? 'Edit listing' : 'Start selling' }}</button>
                                <button v-if="copy.canSell" type="button" class="stop-selling-button" :disabled="saleSaving" @click="stopSelling">Stop selling</button>
                                <button type="button" class="secondary-button" :disabled="saleSaving" @click="closeSaleEditor">Cancel</button>
                            </div>
                        </section>
                    </div>
                </Teleport>

            </div>

        </div>

    </div>
</template>


<script setup>
import {
    computed,
    onMounted,
    reactive,
    ref,
} from "vue";

import {
    RouterLink,
    useRoute,
    useRouter,
} from "vue-router";

import Breadcrumbs from "../layout/Breadcrumbs.vue";
import ComicVolumesField from "./ComicVolumesField.vue";
import PhysicalMediaVisual from "./PhysicalMediaVisual.vue";

import {
    getCopyById,
    updateCopy,
    deleteCopyById,
    splitCopyById,
} from "../../api/copyAPI.js";
const route = useRoute();
const router = useRouter();


/* ============================================================
   STATE
   ============================================================ */

const copy = ref(null);

const loading = ref(true);
const saving = ref(false);
const editingDetails = ref(false);

const error = ref("");
const saveError = ref("");
const saleEditorOpen = ref(false);
const saleSaving = ref(false);
const saleError = ref("");
const saleForm = reactive({ sellPrice: null, listingNote: "" });


/* ============================================================
   FORM
   ============================================================ */

const form = reactive({
    edition: "BLURAY",
    canSell: false,
    sellPrice: null,

    listingNote: "",
    condition: "GOOD",

    canRent: false,
    volumes: [],
});


/* ============================================================
   COMPUTED
   ============================================================ */

const pageTitle = computed(() => {

    if (!copy.value) {
        return "Edit Copy";
    }

    return copy.value.media?.title
        ? `Edit ${copy.value.media.title}`
        : "Edit Copy";
});


const hasBoxSet = computed(() => {
    return copy.value?.boxSet != null;
});

function posterSource(poster, category) {
    if (!poster) return ["BOOK", "COMIC", "MUSIC"].includes(category) ? "/posters/book-placeholder.png" : "/posters/movie-placeholder.png";
    return poster.startsWith("http") ? poster : `/posters/${poster}`;
}

function editionLabel(edition) {
    return ({ BLURAY: "Blu-ray", UHD_4K: "4K UHD", SOFT_COVER: "Soft cover", HARD_COVER: "Hard cover", VINYL: "Vinyl", CD: "CD", DVD: "DVD" })[edition] || edition || "—";
}

function conditionLabel(condition) {
    return ({ MINT: "Mint", VERY_GOOD: "Very Good", GOOD: "Good", FAIR: "Fair", POOR: "Poor" })[condition] || condition || "Not specified";
}

function startEditing() {
    mapCopyToForm(copy.value);
    saveError.value = "";
    editingDetails.value = true;
}

function cancelEditing() {
    if (saving.value) return;
    mapCopyToForm(copy.value);
    saveError.value = "";
    editingDetails.value = false;
}

function openSaleEditor() {
    saleForm.sellPrice = copy.value.sellPrice ?? null;
    saleForm.listingNote = copy.value.listingNote ?? "";
    saleError.value = "";
    saleEditorOpen.value = true;
}

function closeSaleEditor() {
    if (!saleSaving.value) saleEditorOpen.value = false;
}

async function saveSaleListing() {
    const price = Number(saleForm.sellPrice);
    if (!Number.isFinite(price) || price <= 0) {
        saleError.value = "Enter a price greater than 0.";
        return;
    }
    saleSaving.value = true;
    saleError.value = "";
    try {
        const updated = await updateCopy(copy.value.id, {
            canSell: true,
            sellPrice: price,
            listingNote: saleForm.listingNote.trim() || null,
            canRent: Boolean(copy.value.canRent),
        });
        copy.value = { ...copy.value, ...updated, canSell: true, sellPrice: price, listingNote: saleForm.listingNote.trim() };
        form.canSell = true;
        form.sellPrice = price;
        form.listingNote = saleForm.listingNote.trim();
        saleEditorOpen.value = false;
    } catch (err) {
        saleError.value = err.message || "Unable to save this listing.";
    } finally {
        saleSaving.value = false;
    }
}

async function stopSelling() {
    saleSaving.value = true;
    saleError.value = "";
    try {
        const updated = await updateCopy(copy.value.id, {
            canSell: false,
            sellPrice: null,
            listingNote: copy.value.listingNote || null,
            canRent: Boolean(copy.value.canRent),
        });
        copy.value = { ...copy.value, ...updated, canSell: false, sellPrice: null };
        form.canSell = false;
        form.sellPrice = null;
        saleEditorOpen.value = false;
    } catch (err) {
        saleError.value = err.message || "Unable to stop this listing.";
    } finally {
        saleSaving.value = false;
    }
}


/* ============================================================
   MAP COPY → FORM
   ============================================================ */

function mapCopyToForm(data) {

    form.edition = data.edition ?? "BLURAY";

    form.canSell =
        data.canSell ?? false;

    form.sellPrice =
        data.sellPrice ?? null;

    form.listingNote =
        data.listingNote ?? "";

    form.condition =
        data.condition ?? "GOOD";

    form.canRent =
        data.canRent ?? false;

    form.volumes =
        Array.isArray(data.volumes)
            ? [...data.volumes]
            : [];

}


/* ============================================================
   LOAD COPY
   ============================================================ */

async function loadCopy() {

    loading.value = true;
    error.value = "";

    const id = Number(route.params.id);

    if (!Number.isInteger(id)) {

        error.value =
            "Invalid copy ID.";

        loading.value = false;

        return;
    }

    try {

        const data =
            await getCopyById(id);

        copy.value = data;

        mapCopyToForm(data);

        document.title =
            `Komu - Edit ${data.media?.title || "Copy"}`;

    } catch (err) {

        console.error(
            "Failed to load copy:",
            err
        );

        error.value =
            err.message ||
            "Unable to load this copy.";

    } finally {

        loading.value = false;
    }
}


/* ============================================================
   SAVE
   ============================================================ */

async function saveCopy() {

    if (!copy.value) {
        return;
    }

    saving.value = true;
    saveError.value = "";

    const payload = {

        canSell:
            copy.value.canSell,

        edition:
            form.edition,

        sellPrice:
            copy.value.canSell
                ? copy.value.sellPrice
                : null,

        listingNote:
            copy.value.listingNote,

        condition:
            form.condition,

        canRent:
            form.canRent,

        volumes:
            copy.value.media?.category === "COMIC"
                ? form.volumes
                : undefined,

    };


    try {

        const updated = await updateCopy(
            copy.value.id,
            payload
        );

        copy.value = { ...copy.value, ...(updated || {}), ...payload };
        mapCopyToForm(copy.value);
        editingDetails.value = false;

    } catch (err) {

        console.error(
            "Failed to save copy:",
            err
        );

        saveError.value =
            err.message ||
            "Unable to save copy.";

    } finally {

        saving.value = false;
    }
}


/* ============================================================
   DELETE
   ============================================================ */

async function deleteCopy() {

    if (!copy.value) {
        return;
    }

    const confirmed =
        window.confirm(
            "Delete this copy?"
        );

    if (!confirmed) {
        return;
    }

    saving.value = true;
    saveError.value = "";

    try {

        await deleteCopyById(
            copy.value.id
        );

        router.back();

    } catch (err) {

        console.error(
            "Failed to delete copy:",
            err
        );

        saveError.value =
            err.message ||
            "Unable to delete copy.";

        saving.value = false;
    }
}


/* ============================================================
   SPLIT
   ============================================================ */

async function splitCopy() {

    if (!copy.value) {
        return;
    }

    const confirmed =
        window.confirm(
            "Split the included Blu-ray into a separate copy?"
        );

    if (!confirmed) {
        return;
    }

    saving.value = true;
    saveError.value = "";

    try {

        await splitCopyById(
            copy.value.id
        );

        /*
         * Reload rather than navigating away.
         * This lets the user see the resulting copy
         * state immediately.
         */

        await loadCopy();

    } catch (err) {

        console.error(
            "Failed to split copy:",
            err
        );

        saveError.value =
            err.message ||
            "Unable to split copy.";

    } finally {

        saving.value = false;
    }
}


/* ============================================================
   NAVIGATION
   ============================================================ */

function goBack() {
    router.back();
}


/* ============================================================
   INITIAL LOAD
   ============================================================ */

onMounted(loadCopy);

</script>


<style scoped>

.edit-copy-page {
    width: 100%;
    max-width: 700px;

    margin: 0 auto;

    overscroll-behavior: contain;
}


.edit-copy {
    width: 100%;

    padding: 20px;

    color: var(--text);
    background: var(--bg-secondary);

    border: 1px solid var(--border);
    border-radius: var(--radius);

    box-shadow: var(--shadow);

    box-sizing: border-box;
}


/* =========================================================
   HEADER
   ========================================================= */

.page-header {
    display: flex;
    align-items: center;
    justify-content: space-between;

    gap: 16px;

    margin-bottom: 20px;
}

.page-header h1 {
    margin: 0;

    color: var(--text-h);
}

.page-subtitle {
    margin: 4px 0 0;

    color: var(--text-muted);

    font-size: 13px;
}


/* =========================================================
   MEDIA REFERENCE
   ========================================================= */

.media-reference {
    display: flex;
    align-items: center;
    justify-content: space-between;

    gap: 12px;

    margin-bottom: 20px;
    padding: 11px 12px;

    background: var(--bg);

    border: 1px solid var(--border);
    border-radius: var(--radius-small);
}

.media-reference-title {
    display: flex;
    align-items: baseline;
    flex: 1 1 auto;

    gap: 8px;

    min-width: 0;
}

.media-reference-link {
    flex: 1 1 auto;
    min-width: 0;
    color: inherit;
    text-decoration: none;
}

.media-reference-link:hover strong,
.media-reference-link:focus-visible strong {
    text-decoration: underline;
}

.media-reference strong {
    color: var(--text-h);

    font-size: 15px;
    overflow-wrap: anywhere;
    white-space: normal;
}

.media-reference-title span,
.copy-id {
    color: var(--text-muted);

    font-size: 13px;

    white-space: nowrap;
}


/* =========================================================
   SECTIONS
   ========================================================= */

.edit-section {
    display: flex;
    flex-direction: column;

    gap: 14px;

    padding-top: 18px;

    border-top: 1px solid var(--border);
}

.edit-section + .edit-section {
    margin-top: 20px;
}

.section-title h3 {
    margin: 0;

    color: var(--text-h);

    font-size: 16px;
}


/* =========================================================
   COPY DETAILS
   ========================================================= */

.contains {
    display: flex;
    flex-direction: column;

    gap: 7px;
}

.detail-row {
    display: grid;
    grid-template-columns: minmax(110px, 150px) minmax(0, 1fr);
    align-items: center;
    gap: 8px 14px;
    max-width: 560px;
}

.detail-label {
    color: var(--text-muted);

    font-size: 12px;
}

.detail-value {
    color: var(--text-h);

    font-weight: 600;
}

.detail-row.is-editing select {
    width: min(100%, 220px);
    height: 36px;
    padding: 6px 9px;
}

.detail-row.is-editing .comic-volumes-field {
    min-width: 0;
}

.included-item {
    display: flex;
    align-items: center;

    gap: 8px;

    padding: 7px 9px;

    color: var(--text-secondary);
    background: var(--bg-secondary);

    border: 1px solid var(--border);
    border-radius: var(--radius-small);

    font-size: 13px;
}

.included-item a {
    color: var(--accent);
}

.small-button {
    margin-left: auto;

    padding: 4px 8px;

    color: var(--text-h);
    background: var(--accent);

    border: 1px solid var(--border);
    border-radius: 4px;

    font-size: 11px;

    cursor: pointer;
}

.small-button:hover {
    background: var(--bg-hover);
}

.small-button:disabled {
    opacity: 0.5;

    cursor: not-allowed;
}


/* =========================================================
   FIELDS
   ========================================================= */

.field {
    display: flex;
    flex-direction: column;

    gap: 6px;
}

.field-header {
    display: flex;
    justify-content: space-between;

    gap: 10px;
}

.field label,
.price-field label {
    color: var(--text-secondary);

    font-size: 13px;
    font-weight: 500;
}

.field select,
.field textarea,
.price-input input,
.detail-row select {
    width: 100%;

    padding: 8px 10px;

    color: var(--field-text);
    background: var(--field-bg);

    border: 1px solid #b8c0ca;
    border-radius: var(--radius-small);

    font: inherit;

    box-sizing: border-box;
}

.field select {
    height: 40px;
}

.field textarea {
    resize: vertical;

    min-height: 60px;
}

.field select:focus,
.field textarea:focus,
.price-input input:focus {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
}

.char-counter {
    color: var(--text-muted);

    font-size: 11px;
}


/* =========================================================
   SALE / LENDING
   ========================================================= */

.option-card {
    display: flex;
    flex-direction: column;

    gap: 12px;

    padding: 12px;

    background: var(--bg-secondary);

    border: 1px solid var(--border);
    border-radius: var(--radius-small);
}

.checkbox-label {
    display: flex;
    align-items: center;

    gap: 9px;

    color: var(--text);

    cursor: pointer;
}

.checkbox-label input {
    width: 16px;
    height: 16px;

    accent-color: var(--accent);
}

.price-field {
    display: flex;
    flex-direction: column;

    gap: 6px;
}

.price-input {
    display: flex;
    align-items: center;

    gap: 7px;
}

.price-input input {
    max-width: 150px;
}

.price-input span {
    color: var(--text-secondary);

    font-size: 13px;
}

.rent-fields {
    display: grid;

    grid-template-columns:
        1fr 1fr;

    gap: 12px;
}


/* =========================================================
   ACTIONS
   ========================================================= */

.form-actions {
    display: flex;
    align-items: center;

    gap: 8px;

    margin-top: 24px;
    padding-top: 16px;

    border-top: 1px solid var(--border);
}

.primary-button,
.secondary-button,
.delete-button {
    min-height: 40px;

    padding: 8px 14px;

    border-radius: var(--radius-small);

    font: inherit;

    cursor: pointer;
}

.primary-button {
    color: #fff;
    background: var(--accent);

    border: 1px solid var(--accent);
}

.primary-button:hover {
    background: var(--accent-hover);
}

.secondary-button {
    color: var(--text);
    background: var(--bg-secondary);

    border: 1px solid var(--border);
}

.secondary-button:hover {
    color: var(--text-h);
    background: var(--bg-hover);
}

.delete-button {
    margin-left: auto;

    color: var(--danger);
    background: var(--danger-bg);

    border: 1px solid var(--danger-bg);
}

.delete-button:hover {
    background: var(--danger-bg);
}

.primary-button:disabled,
.secondary-button:disabled,
.delete-button:disabled {
    opacity: 0.5;

    cursor: not-allowed;
}


/* =========================================================
   ERROR
   ========================================================= */

.error-panel {
    padding: 20px;

    background: var(--bg-secondary);

    border: 1px solid var(--border);
    border-radius: var(--radius);
}

.error-panel h2 {
    margin-top: 0;

    color: var(--text-h);
}

.error-panel p,
.form-error {
    color: var(--danger);

    font-size: 13px;
}

.form-error {
    margin-top: 12px;
}

/* Compact layout aligned with Media Details */
.edit-copy-page { max-width: 820px; }
.edit-copy { padding: 8px 0 24px; background: transparent; border: 0; box-shadow: none; }
.page-header { margin-bottom: 18px; }
.page-header h1 { flex: 1; font-size: clamp(24px, 3vw, 32px); }
.page-subtitle { display: none; }
.back-button { padding: 0; color: var(--text-secondary); background: transparent; border: 0; font: inherit; cursor: pointer; }
.settings-menu { position: relative; }
.settings-menu summary { padding: 8px 12px; color: var(--text); background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-small); cursor: pointer; list-style: none; }
.settings-menu summary::-webkit-details-marker { display: none; }
.settings-options { position: absolute; z-index: 5; top: calc(100% + 6px); right: 0; min-width: 150px; padding: 5px; background: var(--bg-card); border: 1px solid var(--border); border-radius: var(--radius-small); box-shadow: var(--shadow); }
.settings-delete { width: 100%; padding: 9px; color: var(--danger); text-align: left; background: transparent; border: 0; border-radius: var(--radius-small); cursor: pointer; }
.settings-action { width: 100%; padding: 9px; color: var(--text); text-align: left; background: transparent; border: 0; border-radius: var(--radius-small); cursor: pointer; }
.settings-action:hover { background: var(--bg-hover); }
.settings-delete:hover { background: var(--bg-hover); }
.media-reference { justify-content: flex-start; gap: 14px; min-height: 92px; margin: 0 0 22px; padding: 0; background: transparent; border: 0; }
.media-reference .media-reference-visual.physical-media-visual { --case-width: 58px; --case-height: 75px; flex: 0 0 58px; width: 58px; height: 75px; }
.media-reference-title { flex: 1 1 auto; min-width: 0; flex-direction: column; align-items: flex-start; gap: 3px; }
.media-reference-link { flex: 1 1 auto; width: 100%; min-width: 0; }
.media-reference strong { font-size: 18px; line-height: 1.2; }
.media-release-year, .copy-id { color: var(--text-muted); font-size: 13px; }
.section-title { margin-bottom: 10px; }
.section-title h3 { margin: 0; color: var(--text-h); font-size: 18px; }
.edit-section { padding-top: 14px; border-top: 1px solid var(--border); }
.copy-information { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px 24px; }
.information-field { display: grid; gap: 6px; }
.information-field label { color: var(--text-muted); font-size: 12px; }
.information-value { color: var(--text-h); font-weight: 600; }
.sale-section { display: flex; align-items: center; gap: 14px; margin: 0 0 20px; padding-top: 14px; border-top: 1px solid var(--border); }
.sale-section .section-title { margin: 0 auto 0 0; }
.sale-trigger { min-height: 40px; padding: 8px 14px; color: var(--text-h); background: var(--accent-bg); border: 1px solid var(--accent-border); border-radius: var(--radius-small); font: inherit; font-weight: 600; cursor: pointer; }
.sale-trigger:hover { background: var(--bg-hover); }
.sale-overlay { position: fixed; inset: 0; z-index: 3000; display: grid; place-items: center; overflow-y: auto; padding: 16px; background: rgb(0 0 0 / 60%); }
.sale-editor { display: grid; gap: 10px; width: min(100%, 420px); max-height: calc(100vh - 32px); overflow-y: auto; padding: 20px; color: var(--text); background: var(--bg-card); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow); }
.sale-editor-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.sale-editor-header h2 { margin: 0; color: var(--text-h); font-size: 20px; }
.sale-close { padding: 0 4px; color: var(--text-muted); background: transparent; border: 0; font-size: 24px; cursor: pointer; }
.sale-editor label { color: var(--text-secondary); font-size: 13px; font-weight: 500; }
.sale-editor input, .sale-editor textarea { width: 100%; padding: 9px 10px; color: var(--field-text); background: var(--field-bg); border: 1px solid var(--border); border-radius: var(--radius-small); font: inherit; box-sizing: border-box; }
.sale-editor .price-input input { max-width: none; }
.sale-editor textarea { resize: vertical; }
.sale-editor-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
.stop-selling-button { min-height: 40px; padding: 8px 12px; color: var(--danger); background: transparent; border: 1px solid var(--border); border-radius: var(--radius-small); font: inherit; cursor: pointer; }
.form-actions { border: 0; }


/* =========================================================
   MOBILE
   ========================================================= */

@media (max-width: 600px) {

    .edit-copy-page {
        max-width: none;
    }

    .edit-copy {
        padding: 12px 8px;
        margin-left: -4px;
        margin-right: -4px;
    }

    .page-header {
        align-items: flex-start;
    }

    .page-header .secondary-button {
        white-space: nowrap;
    }

    .media-reference {
        align-items: flex-start;
        flex-direction: column;
    }

    .media-reference { flex-direction: row; }

    .media-reference-title {
        flex-wrap: wrap;
    }

    .field select,
    .field textarea,
    .price-input input {
        padding: 6px 8px;
        font-size: 14px;
    }

    .field select {
        height: 36px;
    }

    .field textarea {
        min-height: 54px;
    }

    .rent-fields {
        grid-template-columns: 1fr;
    }

    .form-actions {
        flex-direction: column-reverse;
        align-items: stretch;
    }

    .form-actions button {
        width: 100%;
    }

    .copy-information { grid-template-columns: 1fr; gap: 12px; }
    .sale-section { align-items: flex-start; flex-direction: column; }
    .sale-section .section-title { margin: 0; }
    .sale-trigger { width: 100%; }
    .sale-editor-actions { flex-direction: column; }
    .sale-editor-actions button { width: 100%; }

    .delete-button {
        margin-left: 0;
    }
}

</style>
