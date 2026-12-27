<template>
  <div class="boxset-details">
    <Breadcrumbs :title="displayTitle" />
    <div v-if="!boxSet" class="loading">Loading box set...</div>

    <main v-else class="boxset-overview">
      <header class="page-heading">
        <button type="button" class="back-button" @click="goBack">← Back</button>
        <h1>Edit BoxSet</h1>
        <details v-if="canEdit" class="settings-menu">
          <summary>Settings</summary>
          <div class="settings-options">
            <button type="button" class="settings-delete" :disabled="deletingBoxSet" @click="removeBoxSet">Delete BoxSet</button>
          </div>
        </details>
      </header>

      <section class="boxset-identity">
        <PhysicalMediaVisual class="boxset-visual" type="BOXSET" :format="boxSet.copies?.[0]?.edition || 'BLURAY'" :category="boxSetCategory || 'MOVIE'" :cover-image="posterSource(boxSet.medias?.[0]?.poster, boxSetCategory)" :cover-alt="displayTitle" />
        <div class="identity-copy">
          <h2>{{ displayTitle }}</h2>
          <p>{{ boxSet.medias.length }} {{ boxSet.medias.length === 1 ? 'movie' : 'movies' }}</p>
          <p v-if="formatSummary">{{ formatSummary }}</p>
          <span class="boxset-id">BoxSet #{{ boxSet.id }}</span>
        </div>
      </section>

      <div v-if="canEdit" class="boxset-actions">
        <button type="button" @click="openModal('contents')">Manage contents</button>
        <button type="button" @click="openModal('add')">Add {{ categoryItemLabel }}</button>
        <button type="button" @click="openDetailsModal">Edit BoxSet details</button>
        <button type="button" class="sale-action" @click="openSaleModal">{{ boxSet.canSell ? `Selling: €${boxSet.sellPrice}` : 'Offer for sale' }}</button>
      </div>
      <p v-if="boxSet.listingNote" class="overview-note">{{ boxSet.listingNote }}</p>
      <p v-if="errorMessage" class="error-message">{{ errorMessage }}</p>

      <Teleport to="body">
        <div v-if="activeModal === 'contents'" class="modal-overlay" @click.self="closeModal">
          <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="contents-title">
            <header class="modal-heading"><h2 id="contents-title">Manage contents</h2><button type="button" class="close-button" aria-label="Close" @click="closeModal">×</button></header>
            <p v-if="!boxSet.medias.length" class="empty-state">This BoxSet has no movies yet.</p>
            <div v-else class="contents-list">
              <div v-for="media in boxSet.medias" :key="media.id" class="content-row">
                <RouterLink :to="{ name: 'media', params: { id: media.id }, query: { from: 'collection' } }">
                  <span>{{ media.collectionPosition ? `${media.collectionPosition}. ` : '' }}{{ media.title }}</span>
                  <small v-if="media.releaseYear">{{ media.releaseYear }}</small>
                </RouterLink>
                <button type="button" class="danger-btn" :disabled="removingMediaId === media.id || addingMedia" @click="removeMedia(media.id)">{{ removingMediaId === media.id ? 'Removing…' : 'Remove' }}</button>
              </div>
            </div>
            <p v-if="errorMessage" class="error-message">{{ errorMessage }}</p>
          </section>
        </div>

        <div v-if="activeModal === 'add'" class="modal-overlay" @click.self="closeModal">
          <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="add-media-title">
            <header class="modal-heading"><h2 id="add-media-title">Add {{ categoryItemLabel }}</h2><button type="button" class="close-button" aria-label="Close" @click="closeModal">×</button></header>
            <div class="form-row">
              <label>Search media</label>
              <MediaSearch :category="boxSetCategory" :exclude-ids="excludeMediaIds" @selected="addItem" />
            </div>
            <div v-if="addForm.items.length" class="selected-items">
              <div v-for="item in addForm.items" :key="item.id" class="selected-item">
                <span>{{ item.title }}<small v-if="item.releaseYear"> · {{ item.releaseYear }}</small></span>
                <button type="button" class="danger-btn" @click="removeItem(item.id)">Remove</button>
              </div>
            </div>
            <p v-else class="empty-state">Search and select one or more {{ categoryItemLabel }} to add.</p>
            <div class="form-row">
              <label for="add-edition">Format / Edition</label>
              <select id="add-edition" v-model="addForm.edition"><option value="DVD">DVD</option><option value="BLURAY">Blu-ray</option><option value="UHD_4K">4K UHD</option></select>
            </div>
            <div v-if="is4K" class="form-row checkbox-row"><label><input type="checkbox" v-model="addForm.includesBluRay"> Includes Blu-ray</label></div>
            <p v-if="errorMessage" class="error-message">{{ errorMessage }}</p>
            <footer class="modal-actions"><button type="button" class="primary-button" :disabled="addForm.items.length === 0 || addingMedia" @click="saveAddedMedia">{{ addingMedia ? 'Adding…' : `Add selected ${categoryItemLabel}` }}</button><button type="button" @click="closeModal">Cancel</button></footer>
          </section>
        </div>

        <div v-if="activeModal === 'details'" class="modal-overlay" @click.self="closeModal">
          <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="details-title">
            <header class="modal-heading"><h2 id="details-title">Edit BoxSet details</h2><button type="button" class="close-button" aria-label="Close" @click="closeModal">×</button></header>
            <div class="form-row"><label for="boxset-name">BoxSet title</label><input id="boxset-name" v-model="detailsForm.name" type="text" maxlength="100" placeholder="Optional BoxSet title"></div>
            <div class="form-row"><label for="boxset-note">Listing note</label><textarea id="boxset-note" v-model="detailsForm.listingNote" rows="3" maxlength="100" placeholder="Complete box set with slipcase" /></div>
            <p v-if="errorMessage" class="error-message">{{ errorMessage }}</p>
            <footer class="modal-actions"><button type="button" class="primary-button" :disabled="savingBoxSet" @click="saveBoxSetDetails">{{ savingBoxSet ? 'Saving…' : 'Save details' }}</button><button type="button" @click="closeModal">Cancel</button></footer>
          </section>
        </div>

        <div v-if="activeModal === 'sale'" class="modal-overlay" @click.self="closeModal">
          <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="sale-title">
            <header class="modal-heading"><h2 id="sale-title">{{ boxSet.canSell ? 'Edit sale listing' : 'Offer BoxSet for sale' }}</h2><button type="button" class="close-button" aria-label="Close" @click="closeModal">×</button></header>
            <div class="form-row"><label for="boxset-price">Set price</label><div class="price-entry"><input id="boxset-price" v-model.number="saleForm.sellPrice" type="number" min="0.01" step="0.01"><span>€</span></div></div>
            <div class="form-row"><label for="sale-note">Listing note</label><textarea id="sale-note" v-model="saleForm.listingNote" rows="3" maxlength="100" placeholder="Complete box set with slipcase" /></div>
            <p v-if="errorMessage" class="error-message">{{ errorMessage }}</p>
            <footer class="modal-actions"><button type="button" class="primary-button" :disabled="savingBoxSet" @click="saveSaleListing">{{ savingBoxSet ? 'Saving…' : boxSet.canSell ? 'Save listing' : 'Start selling' }}</button><button v-if="boxSet.canSell" type="button" class="danger-btn" :disabled="savingBoxSet" @click="stopSelling">Stop selling</button><button type="button" @click="closeModal">Cancel</button></footer>
          </section>
        </div>
      </Teleport>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuth } from '../composables/useAuth';

import Breadcrumbs from '../components/layout/Breadcrumbs.vue';
import MediaSearch from '../components/media/MediaSearch.vue';
import PhysicalMediaVisual from '../components/ui/PhysicalMediaVisual.vue';
import { addBoxSetMedia, deleteBoxSet, getBoxSetById, removeBoxSetMedia, updateBoxSet } from '../api/boxsetAPI.js';

const route = useRoute();
const router = useRouter();
const auth = useAuth();
const boxSet = ref(null);
const savingBoxSet = ref(false);
const addingMedia = ref(false);
const removingMediaId = ref(null);
const deletingBoxSet = ref(false);
const errorMessage = ref('');
const activeModal = ref(null);

const detailsForm = reactive({ name: '', listingNote: '' });
const saleForm = reactive({ listingNote: '', canSell: false, sellPrice: null, canRent: false });
const addForm = reactive({ edition: 'BLURAY', includesBluRay: false, items: [] });

const displayTitle = computed(() => boxSet.value?.name || boxSet.value?.title || (boxSet.value ? `Box Set #${boxSet.value.id}` : 'Box Set'));
const canEdit = computed(() => Boolean(boxSet.value && auth.user.value && boxSet.value.ownerId === auth.user.value.id));
const is4K = computed(() => addForm.edition === 'UHD_4K');
const excludeMediaIds = computed(() => {
  const existing = boxSet.value?.medias?.map((media) => media.id) ?? [];
  return [...existing, ...addForm.items.map((item) => item.id)];
});
const boxSetCategory = computed(() => boxSet.value?.medias?.[0]?.category || 'MOVIE');
const categoryItemLabel = computed(() => ({ MOVIE: 'movies', TV_SHOW: 'TV shows', BOOK: 'books', COMIC: 'comics', MUSIC: 'music items' })[boxSetCategory.value] || 'items');
const formatSummary = computed(() => {
  const formats = [...new Set((boxSet.value?.copies ?? []).map((copy) => editionLabel(copy.edition)).filter(Boolean))];
  return formats.length ? `Format: ${formats.join(', ')}` : '';
});

async function loadBoxSet() {
  boxSet.value = await getBoxSetById(route.params.id);
  syncForms();
}

function editionLabel(edition) {
  return ({ DVD: 'DVD', BLURAY: 'Blu-ray', UHD_4K: '4K UHD', SOFT_COVER: 'Soft cover', HARD_COVER: 'Hard cover', CD: 'CD', VINYL: 'Vinyl' })[edition] || edition;
}

function posterSource(poster, category) {
  if (!poster) return ['BOOK', 'COMIC', 'MUSIC'].includes(category) ? '/posters/book-placeholder.png' : '/posters/movie-placeholder.png';
  return poster.startsWith('http') ? poster : `/posters/${poster}`;
}

function goBack() {
  router.back();
}

function syncForms() {
  if (!boxSet.value) return;
  detailsForm.name = boxSet.value.name || boxSet.value.title || '';
  detailsForm.listingNote = boxSet.value.listingNote || '';
  saleForm.listingNote = boxSet.value.listingNote || '';
  saleForm.canSell = Boolean(boxSet.value.canSell);
  saleForm.sellPrice = boxSet.value.sellPrice;
  saleForm.canRent = Boolean(boxSet.value.canRent);
}

function openModal(name) {
  if (name === 'add') {
    addForm.items.splice(0, addForm.items.length);
    addForm.edition = boxSet.value?.copies?.[0]?.edition || 'BLURAY';
    addForm.includesBluRay = false;
  }
  errorMessage.value = '';
  activeModal.value = name;
}

function openDetailsModal() {
  syncForms();
  openModal('details');
}

function openSaleModal() {
  syncForms();
  openModal('sale');
}

function closeModal() {
  if (savingBoxSet.value || addingMedia.value || removingMediaId.value !== null) return;
  if (activeModal.value === 'add') addForm.items.splice(0, addForm.items.length);
  if (activeModal.value === 'details' || activeModal.value === 'sale') syncForms();
  errorMessage.value = '';
  activeModal.value = null;
}

function addItem(media) {
  if (!excludeMediaIds.value.includes(media.id)) addForm.items.push(media);
}

function removeItem(mediaId) {
  const index = addForm.items.findIndex((item) => item.id === mediaId);
  if (index !== -1) addForm.items.splice(index, 1);
}

async function saveAddedMedia() {
  if (!canEdit.value || addForm.items.length === 0) return;
  addingMedia.value = true;
  errorMessage.value = '';
  try {
    boxSet.value = await addBoxSetMedia(route.params.id, {
      edition: addForm.edition,
      includesBluRay: addForm.includesBluRay,
      mediaIds: addForm.items.map((item) => item.id),
    });
    addForm.items.splice(0, addForm.items.length);
    syncForms();
    activeModal.value = null;
  } catch (error) {
    errorMessage.value = error.message || 'Failed to add movies to box set';
  } finally {
    addingMedia.value = false;
  }
}

async function removeMedia(mediaId) {
  if (!canEdit.value) return;
  removingMediaId.value = mediaId;
  errorMessage.value = '';
  try {
    boxSet.value = await removeBoxSetMedia(route.params.id, mediaId);
    syncForms();
  } catch (error) {
    errorMessage.value = error.message || 'Failed to remove movie from box set';
  } finally {
    removingMediaId.value = null;
  }
}

async function saveBoxSetDetails() {
  if (!canEdit.value) return;
  savingBoxSet.value = true;
  errorMessage.value = '';
  try {
    boxSet.value = await updateBoxSet(route.params.id, {
      name: detailsForm.name.trim() || null,
      listingNote: detailsForm.listingNote.trim() || null,
      canSell: Boolean(boxSet.value.canSell),
      sellPrice: boxSet.value.canSell ? boxSet.value.sellPrice : null,
      canRent: Boolean(boxSet.value.canRent),
    });
    syncForms();
    activeModal.value = null;
  } catch (error) {
    errorMessage.value = error.message || 'Failed to update BoxSet details';
  } finally {
    savingBoxSet.value = false;
  }
}

async function saveSaleListing() {
  const price = Number(saleForm.sellPrice);
  if (!Number.isFinite(price) || price <= 0) {
    errorMessage.value = 'Sell price must be greater than 0.';
    return;
  }
  savingBoxSet.value = true;
  errorMessage.value = '';
  try {
    boxSet.value = await updateBoxSet(route.params.id, {
      name: boxSet.value.name || boxSet.value.title || null,
      listingNote: saleForm.listingNote.trim() || null,
      canSell: true,
      sellPrice: price,
      canRent: saleForm.canRent,
    });
    syncForms();
    activeModal.value = null;
  } catch (error) {
    errorMessage.value = error.message || 'Failed to save sale listing';
  } finally {
    savingBoxSet.value = false;
  }
}

async function stopSelling() {
  savingBoxSet.value = true;
  errorMessage.value = '';
  try {
    boxSet.value = await updateBoxSet(route.params.id, {
      name: boxSet.value.name || boxSet.value.title || null,
      listingNote: saleForm.listingNote.trim() || null,
      canSell: false,
      sellPrice: null,
      canRent: saleForm.canRent,
    });
    syncForms();
    activeModal.value = null;
  } catch (error) {
    errorMessage.value = error.message || 'Failed to stop selling this BoxSet';
  } finally {
    savingBoxSet.value = false;
  }
}

async function removeBoxSet() {
  if (!canEdit.value || deletingBoxSet.value) return;
  const confirmed = window.confirm('Delete this box set and all of its copies from your collection? This cannot be undone.');
  if (!confirmed) return;
  deletingBoxSet.value = true;
  errorMessage.value = '';
  try {
    await deleteBoxSet(route.params.id);
    router.push({ name: 'Collection' });
  } catch (error) {
    errorMessage.value = error.message || 'Failed to delete box set';
  } finally {
    deletingBoxSet.value = false;
  }
}

onMounted(loadBoxSet);
</script>

<style scoped>
/* =========================================================
   BOX SET DETAILS
   ========================================================= */

.boxset-details {
    width: min(100%, 900px);
    margin: 0 auto;
}


/* =========================================================
   TITLE
   ========================================================= */

.title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;

    gap: 15px;

    margin-bottom: 8px;
}

.title-row h1 {
    margin: 0;

    color: var(--text-h);

    font-size: clamp(26px, 5vw, 38px);
}

.title-row > button {
    flex-shrink: 0;
}


/* =========================================================
   GENERAL BUTTONS
   ========================================================= */

.boxset-details button {
    min-height: 34px;

    padding: 7px 12px;

    color: var(--text);
    background: var(--bg-secondary);

    border: 1px solid var(--border);
    border-radius: var(--radius-small);

    font: inherit;
    font-size: 13px;
    font-weight: 500;

    cursor: pointer;

    transition:
        background 0.15s ease,
        border-color 0.15s ease,
        color 0.15s ease;
}

.boxset-details button:hover {
    color: var(--text-h);
    background: var(--accent-bg);
    border-color: var(--accent-border);
}

.boxset-details button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}


/* =========================================================
   LISTING NOTE
   ========================================================= */

.boxset-details > div > p:first-of-type {
    color: var(--text-secondary);

    font-size: 13px;
    line-height: 1.5;
}


/* =========================================================
   SUMMARY
   ========================================================= */

.boxset-summary {
    display: flex;
    flex-wrap: wrap;

    gap: 8px;

    margin: 18px 0;
}

.boxset-summary p {
    margin: 0;

    padding: 7px 10px;

    color: var(--text-secondary);
    background: var(--bg-secondary);

    border: 1px solid var(--border);
    border-radius: var(--radius-small);

    font-size: 12px;
}

.boxset-summary p:first-child {
    color: var(--text-h);
    font-weight: 600;
}

.boxset-summary p:has(+ p) {
    /* keeps summary pills visually consistent */
}

.boxset-summary .sell-tag {
    color: #7fdc9a;
    background: rgba(45, 164, 78, 0.16);
    border-color: rgba(45, 164, 78, 0.45);
}
.inputPrice {
    width: 100px !important;
    min-width: 0 !important;
    max-width: 100px !important;

    height: 30px !important;
    min-height: 30px !important;
    max-height: 30px !important;

    padding: 4px 7px !important;
    box-sizing: border-box !important;

    font-size: 12px !important;
    line-height: 20px !important;
}
/* =========================================================
   MEDIA LIST
   ========================================================= */

.boxset-media {
    margin-top: 22px;
}

.boxset-media h2 {
    margin: 0 0 10px;

    color: var(--text-h);

    font-size: 20px;
}

.media-row {
    display: flex;
    align-items: center;

    gap: 10px;

    min-width: 0;

    padding: 9px 11px;

    background: var(--bg-card);

    border: 1px solid var(--border);
    border-bottom: 0;
}

.media-row:first-of-type {
    border-radius: var(--radius-small) var(--radius-small) 0 0;
}

.media-row:last-child {
    border-bottom: 1px solid var(--border);
    border-radius: 0 0 var(--radius-small) var(--radius-small);
}

.media-row:only-of-type {
    border-radius: var(--radius-small);
}

.media-row:hover {
    background: var(--bg-hover);
}

.media-row a {
    flex: 1;

    min-width: 0;

    overflow: hidden;

    color: var(--text);

    font-size: 13px;
    text-decoration: none;

    text-overflow: ellipsis;
    white-space: nowrap;
}

.media-row a:hover {
    color: var(--accent);
}

.media-row .danger-btn {
    flex-shrink: 0;
}


/* =========================================================
   EDIT SECTION
   ========================================================= */

.edit-section {
    display: flex;
    flex-direction: column;

    gap: 14px;

    margin-top: 24px;
    padding: 16px;

    background: var(--bg-secondary);

    border: 1px solid var(--border);
    border-radius: var(--radius-small);
}

.edit-section h2 {
    margin: 0;

    color: var(--text-h);

    font-size: 20px;
}

.edit-section h3 {
    margin: 0 0 8px;

    color: var(--text-h);

    font-size: 15px;
}


/* =========================================================
   FORM ROW
   ========================================================= */

.form-row {
    display: flex;
    flex-direction: column;

    gap: 6px;
}

.form-row > label {
    color: var(--text-secondary);

    font-size: 13px;
    font-weight: 500;
}

.form-row input[type="text"],
.form-row input[type="number"],
.form-row textarea,
.form-row select {
    width: 100%;

    min-height: 32px;

    padding: 5px 8px;

    color: var(--field-text);
    background: var(--field-bg);

    border: 1px solid #b8c0ca;
    border-radius: var(--radius-small);

    font-size: 13px;
}

.form-row textarea {
    min-height: 50px;

    resize: vertical;
}

.form-row input:focus,
.form-row textarea:focus,
.form-row select:focus {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
}


/* =========================================================
   CHECKBOX
   ========================================================= */

.form-row label:has(input[type="checkbox"]) {
    display: flex;
    align-items: center;

    gap: 8px;

    cursor: pointer;
}

.form-row input[type="checkbox"] {
    width: 14px;
    height: 14px;

    margin: 0;

    accent-color: var(--accent);
}


/* =========================================================
   NESTED FIELDS
   ========================================================= */
.nested-fields {
    display: flex;
    flex-direction: row;
    align-items: center;
    flex-wrap: nowrap;
    gap: 8px;
    padding: 8px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: var(--radius-small);
    overflow-x: auto;
}

.nested-fields > label {
    display: flex;
    align-items: center;
    width: auto !important;
    min-width: auto !important;
    margin: 0;
    white-space: nowrap;
}

.nested-fields .checkboxSell {
    flex: 0 0 auto;
    width: 18px !important;
    height: 18px !important;
    min-width: 18px !important;
    min-height: 18px !important;
    margin-right: 6px;
}

.nested-fields .inputPrice {
    flex: 0 0 120px;
    width: 120px !important;
    min-width: 120px !important;
    max-width: 120px !important;
    height: 40px !important;
    min-height: 40px !important;
    max-height: 40px !important;
    padding: 6px 10px !important;
    box-sizing: border-box !important;
}

.nested-fields > button {
    flex: 0 0 auto;
    width: auto;
}

/* =========================================================
   DIVIDERS
   ========================================================= */

.edit-section hr {
    width: 100%;

    margin: 0;

    border: 0;
    border-top: 1px solid var(--border);
}


/* =========================================================
   MEDIA SEARCH
   ========================================================= */

.form-row:has(.media-search) {
    padding-top: 4px;
}


/* =========================================================
   SELECTED ITEMS
   ========================================================= */

.selected-items {
    display: flex;
    flex-direction: column;

    gap: 6px;

    padding: 10px;

    background: var(--bg-card);

    border: 1px solid var(--border);
    border-radius: var(--radius-small);
}

.selected-item {
    display: flex;
    align-items: center;

    gap: 8px;

    min-width: 0;

    padding: 7px 8px;

    background: var(--bg-secondary);

    border: 1px solid var(--border);
    border-radius: 4px;
}

.selected-item span {
    flex: 1;

    min-width: 0;

    overflow: hidden;

    color: var(--text);

    font-size: 12px;

    text-overflow: ellipsis;
    white-space: nowrap;
}

.selected-item .danger-btn {
    flex-shrink: 0;
}


/* =========================================================
   DANGER BUTTONS
   ========================================================= */

.boxset-details .danger-btn {
    color: var(--danger);

    background: var(--social-bg);

    border-color: var(--social-bg);
}

.boxset-details .danger-btn:hover {
    color: var(--danger);

    background: var(--danger-bg);

    border-color: var(--danger);
}

.delete-boxset-btn {
    margin-top: 8px;
}


/* =========================================================
   ERROR
   ========================================================= */

.error-message {
    margin: 0;

    padding: 10px 12px;

    color: var(--danger);
    background: var(--danger-bg);

    border: 1px solid var(--danger);
    border-radius: var(--radius-small);

    font-size: 13px;
}


/* =========================================================
   LOADING
   ========================================================= */

.loading {
    padding: 40px 20px;

    color: var(--text-muted);

    text-align: center;

    font-size: 13px;
}


/* =========================================================
   READ ONLY
   ========================================================= */

.read-only-note {
    margin-top: 20px;
}


/* =========================================================
   MOBILE
   ========================================================= */

@media (max-width: 600px) {

    .title-row {
        align-items: flex-start;
        flex-wrap: wrap;
    }

    .title-row h1 {
        font-size: 26px;
    }

    .nested-fields {
        display: flex !important;
        flex-direction: row !important;
        flex-wrap: nowrap !important;
        align-items: center !important;
        gap: 8px;
        overflow-x: auto;
    }

    .nested-fields > label {
        display: flex !important;
        flex: 0 0 auto !important;
        width: auto !important;
        min-width: auto !important;
        white-space: nowrap;
    }

    .nested-fields .checkboxSell {
        flex: 0 0 auto !important;
        width: 18px !important;
        height: 18px !important;
        min-width: 18px !important;
        min-height: 18px !important;
    }

    .nested-fields .inputPrice {
        flex: 0 0 120px !important;
        width: 120px !important;
        min-width: 20px !important;
        max-width: 50px !important;
        box-sizing: border-box !important;
    }

    .nested-fields > button {
        flex: 0 0 auto !important;
        width: auto !important;
        min-width: max-content !important;
    }

    .checkboxSell {
        width: 14px !important;
        height: 14px !important;
        min-width: 14px !important;
        min-height: 14px !important;
    }

    .boxset-summary {
        gap: 6px;
    }

    .boxset-summary p {
        font-size: 11px;
    }

    .media-row {
        padding: 8px;
    }

    .media-row a {
        white-space: normal;
        line-height: 1.4;
    }

    .edit-section {
        padding: 14px;
    }

    .nested-fields {
        align-items: flex-start;
        flex-direction: column;
    }

    .nested-fields input {
        width: 100%;
    }

    .selected-item {
        align-items: flex-start;
    }

    .selected-item .danger-btn {
        padding: 5px 8px;
    }

}

/* Compact BoxSet overview and modal editors */
.boxset-details { width: min(100%, 820px); margin: 0 auto; }
.boxset-overview { padding: 8px 0 24px; }
.page-heading { display: flex; align-items: center; gap: 16px; margin-bottom: 22px; }
.page-heading h1 { flex: 1; margin: 0; color: var(--text-h); font-size: clamp(26px, 3vw, 34px); }
.back-button { padding: 0; color: var(--text-secondary) !important; background: transparent !important; border: 0 !important; font: inherit; cursor: pointer; }
.settings-menu { position: relative; }
.settings-menu summary { padding: 8px 12px; color: var(--text); background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-small); cursor: pointer; list-style: none; }
.settings-menu summary::-webkit-details-marker { display: none; }
.settings-options { position: absolute; z-index: 5; top: calc(100% + 6px); right: 0; min-width: 160px; padding: 5px; background: var(--bg-card); border: 1px solid var(--border); border-radius: var(--radius-small); box-shadow: var(--shadow); }
.settings-delete { width: 100%; color: var(--danger) !important; text-align: left; background: transparent !important; border: 0 !important; }
.boxset-identity { display: flex; align-items: center; gap: 20px; min-width: 0; margin-bottom: 22px; }
.boxset-visual.physical-media-visual { --case-width: 94px; --case-height: 122px; flex: 0 0 94px; width: 94px; height: 122px; }
.identity-copy { min-width: 0; }
.identity-copy h2 { margin: 0 0 8px; color: var(--text-h); font-size: clamp(20px, 2.6vw, 26px); line-height: 1.2; overflow-wrap: anywhere; }
.identity-copy p { margin: 4px 0; color: var(--text-secondary); }
.boxset-id { color: var(--text-muted); font-size: 13px; }
.boxset-actions { display: flex; flex-wrap: wrap; gap: 8px; padding: 16px 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
.boxset-details .boxset-actions button { min-height: 38px; }
.boxset-actions .sale-action { color: var(--text-h); background: var(--accent-bg); border-color: var(--accent-border); }
.overview-note { margin: 14px 0; color: var(--text-secondary); line-height: 1.5; }
.modal-overlay { position: fixed; inset: 0; z-index: 3000; display: grid; place-items: center; overflow-y: auto; overscroll-behavior: contain; padding: 16px; background: rgb(0 0 0 / 64%); }
.modal-card { display: flex; flex-direction: column; gap: 14px; width: min(560px, 100%); max-height: calc(100vh - 32px); overflow-y: auto; padding: 20px; color: var(--text); background: var(--bg-card); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow); }
.modal-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.modal-heading h2 { margin: 0; color: var(--text-h); font-size: 20px; }
.boxset-details .close-button { width: 36px; min-height: 36px; padding: 0; color: var(--text-muted); background: transparent; border: 0; font-size: 24px; }
.contents-list { display: flex; flex-direction: column; }
.content-row { display: flex; align-items: center; gap: 12px; min-width: 0; padding: 10px 0; border-bottom: 1px solid var(--border); }
.content-row:first-child { border-top: 1px solid var(--border); }
.content-row > a { display: flex; flex: 1; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; min-width: 0; color: var(--text); text-decoration: none; }
.content-row > a:hover { color: var(--accent); }
.content-row small, .selected-item small { color: var(--text-muted); font-size: 12px; }
.boxset-details .form-row { display: flex; flex-direction: column; gap: 6px; }
.boxset-details .form-row > label { color: var(--text-secondary); font-size: 13px; font-weight: 500; }
.boxset-details .form-row input[type="text"], .boxset-details .form-row input[type="number"], .boxset-details .form-row textarea, .boxset-details .form-row select { width: 100%; min-height: 40px; padding: 8px 10px; color: var(--field-text); background: var(--field-bg); border: 1px solid var(--border); border-radius: var(--radius-small); font: inherit; box-sizing: border-box; }
.boxset-details .form-row textarea { resize: vertical; }
.boxset-details .checkbox-row > label { display: flex; align-items: center; gap: 8px; }
.price-entry { display: flex; align-items: center; gap: 8px; }
.price-entry input { flex: 1; }
.modal-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.boxset-details .modal-actions .primary-button { color: #fff; background: var(--accent); border-color: var(--accent); }
.empty-state { margin: 0; padding: 20px; color: var(--text-muted); text-align: center; background: var(--bg-secondary); border-radius: var(--radius-small); }

@media (max-width: 600px) {
  .page-heading { gap: 10px; }
  .page-heading h1 { font-size: 24px; }
  .boxset-identity { align-items: flex-start; gap: 14px; }
  .boxset-visual.physical-media-visual { --case-width: 76px; --case-height: 98px; flex-basis: 76px; width: 76px; height: 98px; }
  .boxset-actions button { flex: 1 1 calc(50% - 8px); }
  .modal-card { padding: 16px; }
  .content-row { align-items: flex-start; }
  .modal-actions { flex-direction: column; }
  .modal-actions button { width: 100%; }
}
</style>
