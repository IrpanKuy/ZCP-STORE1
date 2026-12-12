<template>
<div class="card">
  <div class="panel-toolbar">
    <div class="panel-heading">
      <h2>Master Data Produk</h2>
      <p>Atur daftar produk, foto galeri, Nama Variant &amp; Child Variants, HPP, dan sisi sablon per grup.</p>
    </div>

    <div class="panel-actions">
      <div class="search-box">
        <span class="material-symbols-rounded input-icon">search</span>
        <input
          v-model="searchQuery"
          type="text"
          class="form-control"
          placeholder="Cari produk, kategori, varian..."
          aria-label="Cari produk"
          @input="onSearchInput"
          @keydown.enter.prevent="emitServerQueryNow"
        />
        <button
          v-if="searchQuery"
          type="button"
          class="input-action-btn"
          aria-label="Hapus pencarian"
          @click="clearSearch"
        >
          <span class="material-symbols-rounded" style="font-size: 18px;">close</span>
        </button>
      </div>

      <select
        v-model="kategoriFilter"
        class="filter-select"
        aria-label="Filter kategori produk"
        @change="onKategoriChange"
      >
        <option value="">Semua Kategori</option>
        <option v-for="kName in kategoriFilterOptions" :key="kName" :value="kName">
          {{ kName }}
        </option>
      </select>

      <span v-if="searching" class="shopee-server-indicator" role="status">
        <span class="spinner spinner-sm"></span>
        <span>Memuat...</span>
      </span>

      <button
        v-if="userRole === 'superadmin'"
        type="button"
        class="btn btn-secondary"
        :disabled="exportingCatalog"
        title="Ekspor langsung seluruh katalog produk Shopee (judul, galeri foto, variasi & foto varian) ke Firebase tanpa menghapus HPP & sisi yang sudah ada"
        @click="exportCatalogToFirestore"
      >
        <span v-if="exportingCatalog" class="spinner spinner-sm" style="border-color: var(--border-strong); border-top-color: var(--text-primary);"></span>
        <span v-else class="material-symbols-rounded" style="font-size: 18px;">cloud_sync</span>
        <span>{{ exportingCatalog ? 'Mengekspor...' : 'Export Katalog Shopee ke Firebase' }}</span>
      </button>

      <button
        v-if="userRole === 'superadmin'"
        type="button"
        class="btn btn-secondary"
        :disabled="exportingCatalog"
        @click="openCatalogModal"
      >
        <span class="material-symbols-rounded" style="font-size: 18px;">cloud_download</span>
        <span>Tarik &amp; Preview Katalog Shopee</span>
      </button>

      <button
        type="button"
        class="btn btn-primary"
        @click="$emit('open-create-produk')"
      >
        <span class="material-symbols-rounded" style="font-size: 19px;">add</span>
        <span>Tambah Produk</span>
      </button>
    </div>
  </div>

  <!-- Progress Banner saat Export Katalog Shopee ke Firebase -->
  <div v-if="exportingCatalog || exportProgressText" class="catalog-export-banner" role="status">
    <div style="display: flex; align-items: center; gap: 10px;">
      <span v-if="exportingCatalog" class="spinner spinner-sm" style="border-color: var(--border-strong); border-top-color: var(--accent-info);"></span>
      <span v-else class="material-symbols-rounded" style="font-size: 18px; color: var(--accent-success);">check_circle</span>
      <span style="font-size: 13px; font-weight: 600;">{{ exportProgressText }}</span>
    </div>
    <button
      v-if="!exportingCatalog"
      type="button"
      class="btn btn-ghost btn-icon"
      style="min-height: 28px; width: 28px;"
      aria-label="Tutup status export"
      @click="exportProgressText = ''"
    >
      <span class="material-symbols-rounded" style="font-size: 16px;">close</span>
    </button>
  </div>

  <div v-if="loading && !displayedList.length" class="empty-state">
    <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
    <p>Memuat data produk...</p>
  </div>

  <div v-else-if="!displayedList.length" class="empty-state">
    <div class="empty-state-icon">
      <span class="material-symbols-rounded">checkroom</span>
    </div>
    <h3>{{ (searchQuery || kategoriFilter) ? 'Produk tidak ditemukan' : 'Belum ada Master Produk' }}</h3>
    <p>
      {{
        (searchQuery || kategoriFilter)
          ? 'Coba kata kunci pencarian lain atau bersihkan filter.'
          : 'Tambahkan produk pertama (misalnya Kaos, Payung, Hoodie) beserta Nama Variant, Child Variants, dan sisi sablonnya.'
      }}
    </p>
    <button
      v-if="!(searchQuery || kategoriFilter)"
      type="button"
      class="btn btn-primary"
      @click="$emit('open-create-produk')"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">add</span>
      <span>Tambah Produk Pertama</span>
    </button>
    <button
      v-else
      type="button"
      class="btn btn-secondary btn-sm"
      @click="resetFilters"
    >
      <span class="material-symbols-rounded" style="font-size: 17px;">filter_alt_off</span>
      <span>Reset Filter</span>
    </button>
  </div>

  <div v-else class="table-container" :style="searching ? 'opacity: 0.65; transition: opacity 0.15s;' : ''">
    <table class="data-table responsive-table">
      <thead>
        <tr>
          <th class="col-no">No</th>
          <th>Nama Produk &amp; Nama Variant</th>
          <th>Kategori</th>
          <th>HPP Default</th>
          <th>Detail Varian &amp; Sisi</th>
          <th>Kombinasi</th>
          <th>Dibuat</th>
          <th class="col-actions">Aksi</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(item, index) in displayedList" :key="item.id">
          <td class="col-no" data-label="No">
            {{ getRowNumber(index) }}
          </td>
          <td data-label="Nama Produk &amp; Nama Variant">
            <div class="item-title-cell">
              <div class="produk-thumb-wrap">
                <img
                  v-if="getProductMainImage(item)"
                  :src="getProductMainImage(item)"
                  :alt="item.namaProduk"
                  class="produk-thumb-sm"
                  referrerpolicy="no-referrer"
                  @error="markImageBroken(getProductMainImage(item))"
                />
                <span v-else class="item-mini-icon">
                  <span class="material-symbols-rounded" style="font-size: 18px;">checkroom</span>
                </span>
                <span
                  v-if="getProductGallery(item).length > 1"
                  class="produk-thumb-count"
                  :title="getProductGallery(item).length + ' foto produk'"
                >
                  {{ getProductGallery(item).length }}
                </span>
              </div>
              <div>
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <span style="font-weight: 600;">{{ item.namaProduk }}</span>
                  <span
                    v-if="item.autoCreatedFromShopee"
                    class="auto-shopee-badge"
                    title="Dibuat otomatis dari sinkronisasi Shopee"
                  >
                    Auto Shopee
                  </span>
                  <span
                    class="status-badge"
                    :class="hasActiveSisi(item) ? 'done' : 'neutral'"
                    style="font-size: 10.5px; padding: 1px 7px;"
                  >
                    {{ getProductSisiStatusLabel(item) }}
                  </span>
                </div>
                <div
                  v-if="getNormalizedVariantGroups(item).length"
                  class="chips-wrap"
                  style="margin-top: 4px;"
                >
                  <span
                    v-for="vg in getNormalizedVariantGroups(item)"
                    :key="vg.id || vg.name"
                    class="variant-group-badge"
                    :style="vg.denganSisi ? 'border-color: var(--accent-success); background: var(--accent-success-soft); color: var(--accent-success);' : ''"
                  >
                    <span>{{ vg.name }} ({{ vg.options.length }})</span>
                    <span v-if="vg.denganSisi" style="font-weight: 700; margin-left: 3px;">&bull; Dengan Sisi</span>
                  </span>
                </div>
              </div>
            </div>
          </td>
          <td data-label="Kategori">
            <span v-if="resolveKategoriName(item)" class="kategori-badge">
              <span class="material-symbols-rounded" style="font-size: 13px;">category</span>
              <span>{{ resolveKategoriName(item) }}</span>
            </span>
            <span v-else style="color: var(--text-muted); font-size: 12.5px;">-</span>
          </td>
          <td data-label="HPP Default" style="white-space: nowrap;">
            <span v-if="item.hppDefault > 0" style="font-weight: 600;">
              {{ formatRupiah(item.hppDefault) }}
            </span>
            <span v-else style="color: var(--text-muted); font-size: 12.5px;">Belum diisi</span>
          </td>
          <td data-label="Detail Varian &amp; Sisi">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              @click="openDetailModal(item)"
            >
              <span class="material-symbols-rounded" style="font-size: 16px;">layers</span>
              <span>Lihat Detail ({{ getNormalizedTemplates(item).length }})</span>
            </button>
          </td>
          <td data-label="Kombinasi">
            <span class="badge-count">{{ getNormalizedTemplates(item).length }} kombinasi</span>
          </td>
          <td data-label="Dibuat">{{ formatDate(item.createdAt) }}</td>
          <td class="col-actions" data-label="Aksi">
            <div class="action-group">
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                @click="$emit('open-edit-produk', item)"
              >
                <span class="material-symbols-rounded" style="font-size: 16px;">edit</span>
                <span>Edit</span>
              </button>
              <button
                type="button"
                class="btn btn-danger btn-sm"
                @click="confirmDelete(item)"
              >
                <span class="material-symbols-rounded" style="font-size: 16px;">delete</span>
                <span>Hapus</span>
              </button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- Server-Side Cursor Pagination Bar (Req #6) -->
  <div
    v-if="isServerPaginated && !loading && (displayedList.length > 0 || serverPage > 1)"
    class="server-pagination-bar"
  >
    <div class="server-pagination-info">
      <template v-if="displayedList.length > 0">
        Menampilkan <strong>{{ serverRangeStart }}-{{ serverRangeEnd }}</strong>
        <template v-if="!searchQuery.trim() && !kategoriFilter && effectiveServerTotal !== null">
          dari <strong>{{ effectiveServerTotal }}</strong> produk
        </template>
        <template v-else>
          produk pada halaman ini
        </template>
      </template>
      <template v-else>
        Halaman {{ serverPage }} kosong
      </template>
    </div>

    <div class="server-pagination-controls">
      <label class="server-pagination-size">
        <span>Tampilkan:</span>
        <select
          class="filter-select pagination-select"
          :value="String(serverPageSize)"
          :disabled="loading || searching"
          aria-label="Jumlah produk per halaman"
          @change="onServerPageSizeChange"
        >
          <option value="10">10</option>
          <option value="25">25</option>
          <option value="50">50</option>
        </select>
      </label>

      <button
        type="button"
        class="btn btn-secondary btn-sm"
        :disabled="!canGoPrev || loading || searching"
        @click="$emit('prev-page')"
      >
        <span class="material-symbols-rounded" style="font-size: 17px;">chevron_left</span>
        <span>Sebelumnya</span>
      </button>

      <span class="server-pagination-page-pill">
        Halaman {{ serverPage }}
      </span>

      <button
        type="button"
        class="btn btn-secondary btn-sm"
        :disabled="!canGoNext || loading || searching"
        @click="$emit('next-page')"
      >
        <span>Berikutnya</span>
        <span class="material-symbols-rounded" style="font-size: 17px;">chevron_right</span>
      </button>
    </div>
  </div>

  <!-- Fallback Client Pagination (hanya jika pageInfo tidak dikirim) -->
  <table-pagination
    v-else-if="!isServerPaginated && !loading && filteredList.length"
    :total-items="filteredList.length"
    :current-page="currentPage"
    :page-size="localPageSize"
    @update:current-page="currentPage = $event"
    @update:page-size="localPageSize = $event"
  ></table-pagination>

  <!-- =====================================================
       MODAL DETAIL LENGKAP PRODUK, GALERI, NAMA VARIANT & KOMBINASI
       ===================================================== -->
  <div
    v-if="detailModalOpen && detailProduk"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    @click.self="closeDetailModal"
  >
    <div class="modal-card modal-lg">
      <div class="modal-header">
        <div style="display: flex; align-items: center; gap: 12px;">
          <img
            v-if="detailActiveImage"
            :src="detailActiveImage"
            :alt="detailProduk.namaProduk"
            class="produk-thumb-md"
            referrerpolicy="no-referrer"
            @error="markImageBroken(detailActiveImage)"
          />
          <div>
            <h3 class="modal-title">Detail Produk — {{ detailProduk.namaProduk }}</h3>
            <div class="form-hint">
              <span v-if="resolveKategoriName(detailProduk)">Kategori: {{ resolveKategoriName(detailProduk) }} &bull; </span>
              {{ getProductSisiStatusLabel(detailProduk) }} &bull;
              HPP Default: {{ detailProduk.hppDefault > 0 ? formatRupiah(detailProduk.hppDefault) : 'Belum diisi' }} &bull;
              {{ getNormalizedTemplates(detailProduk).length }} kombinasi terdaftar
            </div>
          </div>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          aria-label="Tutup detail produk"
          @click="closeDetailModal"
        >
          <span class="material-symbols-rounded">close</span>
        </button>
      </div>

      <div class="modal-body">
        <!-- Galeri Foto Produk -->
        <div v-if="detailGalleryImages.length" style="margin-bottom: 16px;">
          <div class="form-hint" style="margin-bottom: 6px; font-weight: 600;">
            Galeri Foto Produk ({{ detailGalleryImages.length }} foto):
          </div>
          <div class="detail-gallery-strip">
            <button
              v-for="(gUrl, gIdx) in detailGalleryImages"
              :key="gUrl + '_' + gIdx"
              type="button"
              class="detail-gallery-thumb-btn"
              :class="{ 'is-active': detailActiveImage === gUrl }"
              @click="detailActiveImage = gUrl"
            >
              <img
                :src="gUrl"
                :alt="'Foto ' + (gIdx + 1)"
                referrerpolicy="no-referrer"
                @error="markImageBroken(gUrl)"
              />
              <span v-if="gIdx === 0" class="detail-gallery-main-dot">Utama</span>
            </button>
          </div>
        </div>

        <!-- Struktur Nama Variant & Child Variants (beserta badge Dengan Sisi & child sisiList) -->
        <div
          v-if="getNormalizedVariantGroups(detailProduk).length"
          style="margin-bottom: 18px;"
        >
          <div class="form-hint" style="margin-bottom: 8px; font-weight: 600;">
            Struktur Nama Variant &amp; Child Variants ({{ getNormalizedVariantGroups(detailProduk).length }} grup):
          </div>
          <div style="display: flex; flex-direction: column; gap: 10px;">
            <div
              v-for="vg in getNormalizedVariantGroups(detailProduk)"
              :key="vg.id || vg.name"
              class="vg-card"
              :class="{ 'is-sisi-active': vg.denganSisi }"
              style="padding: 12px;"
            >
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 8px;">
                <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
                  <strong style="font-size: 13.5px;">{{ vg.name }}</strong>
                  <span class="badge-count" style="font-size: 11px;">{{ vg.options.length }} child</span>
                </div>
                <span v-if="vg.denganSisi" class="vg-sisi-badge">
                  <span class="material-symbols-rounded" style="font-size: 14px;">layers</span>
                  <span>Dengan Sisi</span>
                </span>
                <span v-else class="status-badge neutral" style="font-size: 10.5px; padding: 1px 7px;">
                  Tanpa Sisi
                </span>
              </div>

              <div class="chips-wrap" style="gap: 8px;">
                <div
                  v-for="(opt, oIdx) in vg.options"
                  :key="opt.label + '_' + oIdx"
                  class="detail-variant-option-chip"
                  style="flex-wrap: wrap; gap: 6px;"
                >
                  <img
                    v-if="opt.imageUrl"
                    :src="opt.imageUrl"
                    :alt="opt.label"
                    class="detail-variant-option-thumb"
                    referrerpolicy="no-referrer"
                  />
                  <span style="font-weight: 600;">{{ opt.label }}</span>
                  <template v-if="vg.denganSisi && opt.sisiList && opt.sisiList.length">
                    <span style="opacity: 0.45;">|</span>
                    <span
                      v-for="(sd, sIdx) in opt.sisiList"
                      :key="sd + '_' + sIdx"
                      class="vg-sisi-chip shopee-side-chip"
                      style="font-size: 11px; padding: 1px 7px;"
                    >
                      {{ sd }}
                    </span>
                  </template>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="form-hint" style="margin-bottom: 8px; font-weight: 600;">
          Daftar Kombinasi Varian ({{ getNormalizedTemplates(detailProduk).length }} kombinasi):
        </div>

        <div v-if="!getNormalizedTemplates(detailProduk).length" class="form-hint">
          Produk ini belum memiliki kombinasi varian terdaftar.
        </div>

        <div class="template-builder-list">
          <div
            v-for="(tpl, tIdx) in getNormalizedTemplates(detailProduk)"
            :key="tpl.id || tIdx"
            class="template-card"
          >
            <div class="template-card-head">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <img
                  v-if="resolveTemplateImage(detailProduk, tpl)"
                  :src="resolveTemplateImage(detailProduk, tpl)"
                  :alt="tpl.namaTemplate"
                  class="produk-thumb-sm"
                  referrerpolicy="no-referrer"
                />
                <span class="badge-count">#{{ tIdx + 1 }}</span>
                <strong style="font-size: 14px;">{{ tpl.namaTemplate }}</strong>
                <span
                  v-for="(attrVal, attrKey) in (tpl.variantAttributes || {})"
                  :key="attrKey"
                  class="variant-group-badge"
                >
                  {{ attrKey }}: {{ attrVal }}
                </span>
              </div>
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                <span v-if="tpl.hppPerPcs !== null && tpl.hppPerPcs !== undefined" class="chip">
                  HPP: {{ formatRupiah(tpl.hppPerPcs) }}
                </span>
                <span v-if="tpl.price > 0" class="chip">
                  Shopee: {{ formatRupiah(tpl.price) }}
                </span>
                <span v-if="tpl.modelSku" class="chip">
                  SKU: {{ tpl.modelSku }}
                </span>
                <span class="chip">
                  {{ tpl.denganSisi === false || !tpl.sisiList.length ? 'Tanpa sisi' : tpl.sisiList.length + ' sisi' }}
                </span>
              </div>
            </div>

            <div v-if="tpl.denganSisi !== false && tpl.sisiList.length" style="margin-bottom: 4px;">
              <div class="form-hint" style="margin-bottom: 5px; font-weight: 600;">Daftar Sisi:</div>
              <div class="chips-wrap">
                <span v-for="(sisi, sIdx) in tpl.sisiList" :key="sIdx" class="chip">
                  {{ sisi }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button
          type="button"
          class="btn btn-secondary"
          @click="editFromDetailModal"
        >
          <span class="material-symbols-rounded" style="font-size: 16px;">edit</span>
          <span>Edit Produk Ini</span>
        </button>
        <button type="button" class="btn btn-primary" @click="closeDetailModal">
          Tutup
        </button>
      </div>
    </div>
  </div>

  <!-- =====================================================
       MODAL TARIK & PREVIEW KATALOG SHOPEE (PER-GROUP DENGAN SISI, MAX 1 ON)
       ===================================================== -->
  <div
    v-if="catalogModalOpen"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    @click.self="closeCatalogModal"
  >
    <div class="modal-card modal-lg">
      <div class="modal-header">
        <div>
          <h3 class="modal-title">Tarik &amp; Preview Katalog Produk Shopee</h3>
          <p class="modal-subtitle">
            Default semua Nama Variant <strong>Dengan Sisi = OFF</strong>. Aktifkan <strong>Dengan Sisi</strong> pada maksimal 1 Nama Variant per produk bila perlu.
          </p>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          :disabled="catalogImporting"
          aria-label="Tutup modal katalog"
          @click="closeCatalogModal"
        >
          <span class="material-symbols-rounded">close</span>
        </button>
      </div>

      <div class="modal-body">
        <div v-if="catalogError" class="alert alert-danger" role="alert">
          <span class="material-symbols-rounded">error</span>
          <div>{{ catalogError }}</div>
        </div>

        <div v-if="catalogLoading && !catalogItems.length" class="empty-state" style="padding: 36px 16px;">
          <div class="spinner spinner-lg" style="margin-bottom: 10px;"></div>
          <p>Mengambil daftar produk, galeri foto, dan variasi dari Shopee via code.gs...</p>
        </div>

        <div v-else-if="!catalogItems.length" class="empty-state" style="padding: 32px 16px;">
          <p>Tidak ada produk ditemukan atau koneksi Shopee belum diotorisasi.</p>
          <button type="button" class="btn btn-secondary btn-sm" @click="fetchCatalogPage(0, false)">
            Muat Ulang
          </button>
        </div>

        <div v-else class="catalog-import-list">
          <div
            v-for="cItem in catalogItems"
            :key="cItem.itemId"
            class="catalog-import-card"
            :class="{ 'is-selected': cItem.selected }"
          >
            <div class="catalog-import-head">
              <label style="display: flex; align-items: flex-start; gap: 10px; cursor: pointer; flex: 1; min-width: 240px;">
                <input
                  v-model="cItem.selected"
                  type="checkbox"
                  style="margin-top: 4px;"
                  :disabled="catalogImporting"
                />
                <div class="produk-thumb-wrap">
                  <img
                    v-if="cItem.imageUrl"
                    :src="cItem.imageUrl"
                    :alt="cItem.itemName"
                    class="produk-thumb-md"
                    referrerpolicy="no-referrer"
                  />
                  <span
                    v-if="cItem.images.length > 1"
                    class="produk-thumb-count"
                    :title="cItem.images.length + ' foto galeri'"
                  >
                    {{ cItem.images.length }} foto
                  </span>
                </div>
                <div style="flex: 1;">
                  <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                    <strong>{{ cItem.itemName }}</strong>
                    <span
                      class="status-badge"
                      :class="cItem.alreadyInMaster ? 'done' : 'active'"
                      style="font-size: 10.5px;"
                    >
                      {{ cItem.alreadyInMaster ? 'Sudah di Master (akan di-merge)' : 'Baru' }}
                    </span>
                  </div>
                  <div class="form-hint" style="margin-top: 3px;">
                    Item ID: {{ cItem.itemId }}
                    <template v-if="cItem.itemSku"> &bull; SKU: {{ cItem.itemSku }}</template>
                    &bull; {{ cItem.images.length }} foto galeri
                    &bull; {{ cItem.variantGroups.length }} Nama Variant
                    &bull; {{ cItem.models.length }} kombinasi Shopee
                  </div>

                  <!-- Galeri Mini Strip -->
                  <div v-if="cItem.images.length > 1" class="catalog-mini-gallery">
                    <img
                      v-for="(gImg, gIdx) in cItem.images.slice(0, 6)"
                      :key="gImg + '_' + gIdx"
                      :src="gImg"
                      :alt="'Galeri ' + (gIdx + 1)"
                      class="catalog-mini-gallery-img"
                      referrerpolicy="no-referrer"
                    />
                    <span v-if="cItem.images.length > 6" class="form-hint" style="font-size: 11px;">
                      +{{ cItem.images.length - 6 }}
                    </span>
                  </div>
                </div>
              </label>

              <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 6px;">
                <span
                  class="status-badge"
                  :class="getCatalogActiveSisiGroup(cItem) ? 'done' : 'neutral'"
                  style="font-size: 11px;"
                >
                  {{
                    getCatalogActiveSisiGroup(cItem)
                      ? 'Sisi Aktif: ' + getCatalogActiveSisiGroup(cItem).name
                      : 'Tanpa Sisi'
                  }}
                </span>
                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  style="font-size: 11.5px; min-height: 28px; padding: 0 8px;"
                  @click="cItem.showModels = !cItem.showModels"
                >
                  <span class="material-symbols-rounded" style="font-size: 16px;">
                    {{ cItem.showModels ? 'expand_less' : 'expand_more' }}
                  </span>
                  <span>
                    {{ cItem.showModels ? 'Sembunyikan Kombinasi' : 'Lihat ' + cItem.models.length + ' Kombinasi' }}
                  </span>
                </button>
              </div>
            </div>

            <!-- Per-Group Variant Tree & Exclusive Dengan Sisi Toggle (Max 1 Group ON) -->
            <div
              v-if="cItem.variantGroups.length"
              style="display: flex; flex-direction: column; gap: 8px; margin-top: 10px;"
            >
              <div
                v-for="(vg, vgIdx) in cItem.variantGroups"
                :key="vg.id || vg.name"
                class="vg-card"
                :class="{ 'is-sisi-active': vg.denganSisi }"
                style="padding: 10px 12px;"
              >
                <div class="vg-card-header" style="margin-bottom: 6px;">
                  <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
                    <strong style="font-size: 12.5px;">{{ vg.name }}</strong>
                    <span class="badge-count" style="font-size: 10.5px;">{{ vg.options.length }} child</span>
                    <span v-if="vg.denganSisi" class="vg-sisi-badge" style="font-size: 10.5px;">
                      Dengan Sisi
                    </span>
                  </div>

                  <label
                    class="vg-sisi-toggle toggle-switch-inline"
                    :class="{ 'is-on': vg.denganSisi }"
                    title="Maksimal 1 Nama Variant per produk yang dapat mengaktifkan Dengan Sisi"
                  >
                    <input
                      type="checkbox"
                      :checked="vg.denganSisi"
                      :disabled="catalogImporting"
                      style="display: none;"
                      @change="onCatalogGroupToggleSisi(cItem, vgIdx, $event.target.checked)"
                    />
                    <span class="toggle-switch-track">
                      <span class="toggle-switch-thumb"></span>
                    </span>
                    <span class="toggle-switch-label">
                      Dengan Sisi: {{ vg.denganSisi ? 'ON' : 'OFF' }}
                    </span>
                  </label>
                </div>

                <!-- Child Chips Preview saat Dengan Sisi = OFF -->
                <div v-if="!vg.denganSisi" class="chips-wrap">
                  <span
                    v-for="(opt, oIdx) in vg.options"
                    :key="opt.label + '_' + oIdx"
                    class="detail-variant-option-chip"
                  >
                    <img
                      v-if="opt.imageUrl"
                      :src="opt.imageUrl"
                      :alt="opt.label"
                      class="detail-variant-option-thumb"
                      referrerpolicy="no-referrer"
                    />
                    <span>{{ opt.label }}</span>
                  </span>
                </div>

                <!-- Child Variants Sisi Input saat Dengan Sisi = ON -->
                <div v-else style="display: flex; flex-direction: column; gap: 6px;">
                  <div class="vg-bulk-sisi-bar" style="padding: 6px 8px;">
                    <input
                      v-model="vg.bulkSisiText"
                      type="text"
                      class="form-control"
                      style="flex: 1; font-size: 12px; padding: 4px 8px; min-height: 30px;"
                      placeholder="Sisi massal (pisah koma), mis: Depan, Belakang"
                      :disabled="catalogImporting"
                    />
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      style="white-space: nowrap; font-size: 11px;"
                      :disabled="catalogImporting || !(vg.bulkSisiText || '').trim()"
                      @click="applyCatalogBulkSidesToGroup(vg)"
                    >
                      Terapkan ke Semua Child
                    </button>
                  </div>

                  <div
                    v-for="(opt, oIdx) in vg.options"
                    :key="opt.label + '_' + oIdx"
                    class="catalog-variant-mini-row"
                    style="grid-template-columns: minmax(140px, 1fr) minmax(200px, 1.6fr);"
                  >
                    <div style="display: flex; align-items: center; gap: 7px; min-width: 0;">
                      <img
                        v-if="opt.imageUrl"
                        :src="opt.imageUrl"
                        :alt="opt.label"
                        class="produk-thumb-sm"
                        style="width: 28px; height: 28px;"
                        referrerpolicy="no-referrer"
                      />
                      <span style="font-weight: 600; font-size: 12.5px; word-break: break-word;">
                        {{ opt.label }}
                      </span>
                    </div>

                    <input
                      v-model="opt.sisiInputText"
                      type="text"
                      class="form-control"
                      style="font-size: 12px; padding: 5px 8px;"
                      placeholder="Sisi sablon (pisah koma), mis: Logo Atas 1, A5"
                      :disabled="catalogImporting"
                    />
                  </div>
                </div>
              </div>
            </div>

            <!-- Daftar Kombinasi Shopee (expand opsional) -->
            <div v-if="cItem.showModels" class="catalog-variant-mini-list" style="margin-top: 8px;">
              <div
                v-for="md in cItem.models"
                :key="md.modelId || md.modelName"
                class="catalog-variant-mini-row"
                style="grid-template-columns: 1fr auto;"
              >
                <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
                  <img
                    v-if="md.imageUrl"
                    :src="md.imageUrl"
                    :alt="md.modelName"
                    class="produk-thumb-sm"
                    referrerpolicy="no-referrer"
                  />
                  <div style="min-width: 0;">
                    <div style="font-weight: 600; font-size: 12.5px; word-break: break-word;">
                      {{ md.modelName }}
                    </div>
                    <div class="form-hint" style="font-size: 11px;">
                      <span v-if="md.price > 0">{{ formatRupiah(md.price) }}</span>
                      <span v-if="md.modelSku"> &bull; SKU: {{ md.modelSku }}</span>
                    </div>
                    <div v-if="md.variantAttributes && Object.keys(md.variantAttributes).length" class="chips-wrap" style="margin-top: 3px;">
                      <span
                        v-for="(val, key) in md.variantAttributes"
                        :key="key"
                        class="variant-group-badge"
                      >
                        {{ key }}: {{ val }}
                      </span>
                    </div>
                  </div>
                </div>

                <div class="form-hint" style="font-size: 11.5px; white-space: nowrap;">
                  ID: {{ md.modelId || '-' }}
                </div>
              </div>
            </div>
          </div>

          <div v-if="catalogHasNext" style="text-align: center; padding-top: 4px;">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="catalogLoading || catalogImporting"
              @click="fetchCatalogPage(catalogNextOffset, true)"
            >
              <span v-if="catalogLoading" class="spinner spinner-sm"></span>
              <span>{{ catalogLoading ? 'Memuat...' : 'Muat Produk Berikutnya' }}</span>
            </button>
          </div>
        </div>
      </div>

      <div class="modal-footer" style="justify-content: space-between; flex-wrap: wrap;">
        <span class="form-hint" style="margin-right: auto;">
          {{ selectedCatalogCount }} produk terpilih untuk disimpan ke Master Produk
        </span>
        <div class="action-group">
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="catalogImporting"
            @click="closeCatalogModal"
          >
            Batal
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="catalogImporting || selectedCatalogCount === 0"
            @click="importSelectedCatalog"
          >
            <span v-if="catalogImporting" class="spinner spinner-sm"></span>
            <span>{{ catalogImporting ? 'Mengimpor...' : 'Import ke Master Produk' }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</div>
</template>

<script>
import { ZcpMasterService } from '../services/masterService.js';
import { ZcpShopeeGatewayService } from '../services/shopeeGatewayService.js';

function parseCommaList(text) {
  var parts = String(text || '').split(',');
  var seen = {};
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var val = parts[i].trim();
    if (!val) continue;
    var low = val.toLowerCase();
    if (!seen[low]) {
      seen[low] = true;
      out.push(val);
    }
  }
  return out;
}

function dedupeSides(rawList) {
  if (!Array.isArray(rawList)) return [];
  var seen = {};
  var out = [];
  for (var i = 0; i < rawList.length; i++) {
    var val = String(rawList[i] || '').trim();
    if (!val) continue;
    var low = val.toLowerCase();
    if (!seen[low]) {
      seen[low] = true;
      out.push(val);
    }
  }
  return out;
}

function normalizeProductImgUrl(u) {
  var s = String(u || '').trim();
  if (!s) return '';
  if (
    s.indexOf('http://') === 0 &&
    (s.indexOf('shopee') !== -1 || s.indexOf('susercontent') !== -1)
  ) {
    return 'https://' + s.slice(7);
  }
  return s;
}

function normalizeOptionItem(rawOpt) {
  if (rawOpt && typeof rawOpt === 'object') {
    var img = '';
    if (typeof rawOpt.imageUrl === 'string') {
      img = normalizeProductImgUrl(rawOpt.imageUrl);
    } else if (rawOpt.image && typeof rawOpt.image.image_url === 'string') {
      img = normalizeProductImgUrl(rawOpt.image.image_url);
    } else if (typeof rawOpt.image === 'string') {
      img = normalizeProductImgUrl(rawOpt.image);
    }
    return {
      label: String(rawOpt.label || rawOpt.option || rawOpt.name || rawOpt.value || '').trim(),
      imageUrl: img,
      sisiList: dedupeSides(rawOpt.sisiList)
    };
  }
  return {
    label: String(rawOpt || '').trim(),
    imageUrl: '',
    sisiList: []
  };
}

function normalizeVariantGroupsForDisplay(rawGroups) {
  if (ZcpMasterService && typeof ZcpMasterService.normalizeVariantGroups === 'function') {
    var normalized = ZcpMasterService.normalizeVariantGroups(rawGroups);
    if (Array.isArray(normalized)) {
      return normalized.map(function (g, idx) {
        return {
          id: g.id || 'vg_' + (idx + 1),
          name: g.name,
          denganSisi: Boolean(g.denganSisi),
          options: (g.options || []).map(function (o) {
            return {
              label: o.label,
              imageUrl: normalizeProductImgUrl(o.imageUrl),
              sisiList: g.denganSisi ? dedupeSides(o.sisiList) : []
            };
          })
        };
      });
    }
  }
  if (!Array.isArray(rawGroups)) return [];
  var foundActive = false;
  return rawGroups
    .map(function (vg, idx) {
      var activeFlag = Boolean(vg && vg.denganSisi) && !foundActive;
      var opts = Array.isArray(vg && vg.options)
        ? vg.options.map(normalizeOptionItem).filter(function (o) {
            return Boolean(o.label);
          })
        : [];
      var name = String((vg && (vg.name || vg.namaGroup)) || '').trim();
      if (name && opts.length && activeFlag) {
        foundActive = true;
      }
      return {
        id: String((vg && vg.id) || '').trim() || 'vg_' + (idx + 1),
        name: name,
        denganSisi: activeFlag,
        options: opts.map(function (o) {
          return {
            label: o.label,
            imageUrl: o.imageUrl,
            sisiList: activeFlag ? o.sisiList : []
          };
        })
      };
    })
    .filter(function (g) {
      return Boolean(g.name && g.options.length);
    });
}

function extractImagesList(item, pesananListFallback, brokenMap) {
  var out = [];
  var seen = {};
  var push = function (u) {
    var s = normalizeProductImgUrl(u);
    if (s && !(brokenMap && brokenMap[s]) && !seen[s]) {
      seen[s] = true;
      out.push(s);
    }
  };
  if (item && item.imageUrl) push(item.imageUrl);
  if (item && Array.isArray(item.images)) {
    item.images.forEach(push);
  }
  if (item && Array.isArray(item.variantGroups)) {
    item.variantGroups.forEach(function (vg) {
      var opts = Array.isArray(vg && vg.options) ? vg.options : [];
      opts.forEach(function (opt) {
        if (opt && typeof opt === 'object') {
          push(opt.imageUrl || (opt.image && opt.image.image_url) || '');
        }
      });
    });
  }
  if (item && Array.isArray(item.templateSisi)) {
    item.templateSisi.forEach(function (tpl) {
      if (tpl && tpl.imageUrl) {
        push(tpl.imageUrl);
      }
    });
  }
  if (!out.length && item && Array.isArray(pesananListFallback) && pesananListFallback.length) {
    var prodId = String(item.id || '').trim();
    var prodName = String(item.namaProduk || '').trim().toLowerCase();
    var shopeeIds = Array.isArray(item.shopeeItemIds) ? item.shopeeItemIds : [];
    for (var i = 0; i < pesananListFallback.length; i++) {
      var ord = pesananListFallback[i];
      var ordItems = Array.isArray(ord && ord.produkItems) ? ord.produkItems : [];
      for (var k = 0; k < ordItems.length; k++) {
        var oIt = ordItems[k];
        if (!oIt || !oIt.imageUrl) continue;
        var matchId = prodId && oIt.produkId === prodId;
        var matchShopee =
          oIt.shopeeItemId && shopeeIds.indexOf(String(oIt.shopeeItemId)) !== -1;
        var matchName =
          prodName &&
          oIt.namaProduk &&
          String(oIt.namaProduk).trim().toLowerCase() === prodName;
        if (matchId || matchShopee || matchName) {
          push(oIt.imageUrl);
          if (out.length >= 6) break;
        }
      }
      if (out.length >= 6) break;
    }
  }
  return out;
}

export default {
  name: 'MasterProdukPanel',
  props: {
    produkList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    kategoriProdukList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    pesananList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    loading: { type: Boolean, default: false },
    searching: { type: Boolean, default: false },
    pageInfo: {
      type: Object,
      default: function () {
        return null;
      }
    },
    totalProdukCount: {
      type: Number,
      default: null
    },
    defaultPageSize: {
      type: [Number, String],
      default: 10
    },
    userRole: {
      type: String,
      default: 'superadmin'
    }
  },
  emits: [
    'notify',
    'request-confirm',
    'changed',
    'open-create-produk',
    'open-edit-produk',
    'query-produk',
    'next-page',
    'prev-page',
    'change-page-size'
  ],
  data: function () {
    return {
      searchQuery: '',
      kategoriFilter: '',
      searchDebounceTimer: null,
      currentPage: 1,
      localPageSize: this.defaultPageSize,
      detailModalOpen: false,
      detailProduk: null,
      detailActiveImage: '',
      brokenImageMap: {},
      exportingCatalog: false,
      exportProgressText: '',
      catalogModalOpen: false,
      catalogLoading: false,
      catalogImporting: false,
      catalogError: '',
      catalogItems: [],
      catalogHasNext: false,
      catalogNextOffset: 0
    };
  },
  beforeUnmount: function () {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
  },
  watch: {
    defaultPageSize: function (val) {
      this.localPageSize = val;
      this.currentPage = 1;
    },
    searchQuery: function () {
      if (!this.isServerPaginated) {
        this.currentPage = 1;
      }
    },
    kategoriFilter: function () {
      if (!this.isServerPaginated) {
        this.currentPage = 1;
      }
    }
  },
  computed: {
    isServerPaginated: function () {
      return Boolean(this.pageInfo && typeof this.pageInfo === 'object');
    },
    serverPage: function () {
      return this.isServerPaginated && Number(this.pageInfo.page) > 0
        ? Number(this.pageInfo.page)
        : 1;
    },
    serverPageSize: function () {
      return this.isServerPaginated && Number(this.pageInfo.pageSize) > 0
        ? Number(this.pageInfo.pageSize)
        : 10;
    },
    canGoPrev: function () {
      if (!this.isServerPaginated) return false;
      if (typeof this.pageInfo.hasPrev === 'boolean') return this.pageInfo.hasPrev;
      return this.serverPage > 1;
    },
    canGoNext: function () {
      return Boolean(this.isServerPaginated && this.pageInfo.hasMore);
    },
    effectiveServerTotal: function () {
      if (typeof this.totalProdukCount === 'number') return this.totalProdukCount;
      if (this.isServerPaginated && typeof this.pageInfo.totalCount === 'number') {
        return this.pageInfo.totalCount;
      }
      return null;
    },
    serverRangeStart: function () {
      if (!this.displayedList.length) return 0;
      return (this.serverPage - 1) * this.serverPageSize + 1;
    },
    serverRangeEnd: function () {
      if (!this.displayedList.length) return 0;
      return (this.serverPage - 1) * this.serverPageSize + this.displayedList.length;
    },
    kategoriFilterOptions: function () {
      var map = {};
      var names = [];
      this.kategoriProdukList.forEach(function (k) {
        if (k && k.namaKategori && !map[k.namaKategori]) {
          map[k.namaKategori] = true;
          names.push(k.namaKategori);
        }
      });
      var self = this;
      this.produkList.forEach(function (p) {
        var name = self.resolveKategoriName(p);
        if (name && !map[name]) {
          map[name] = true;
          names.push(name);
        }
      });
      return names.sort();
    },
    filteredList: function () {
      var q = this.searchQuery.trim().toLowerCase();
      var katFilter = this.kategoriFilter;
      var self = this;
      return this.produkList.filter(function (item) {
        var katName = self.resolveKategoriName(item);
        if (katFilter && katName !== katFilter) return false;
        if (!q) return true;
        var matchNama = (item.namaProduk || '').toLowerCase().indexOf(q) !== -1;
        var matchKat = katName.toLowerCase().indexOf(q) !== -1;
        var matchSisi =
          Array.isArray(item.namaSisi) &&
          item.namaSisi.some(function (sisi) {
            return String(sisi).toLowerCase().indexOf(q) !== -1;
          });
        var matchTpl =
          Array.isArray(item.templateSisi) &&
          item.templateSisi.some(function (tpl) {
            return (tpl.namaTemplate || '').toLowerCase().indexOf(q) !== -1;
          });
        return matchNama || matchKat || matchSisi || matchTpl;
      });
    },
    paginatedList: function () {
      if (this.localPageSize === 'all') return this.filteredList;
      var size = Number(this.localPageSize) || 10;
      var start = (this.currentPage - 1) * size;
      return this.filteredList.slice(start, start + size);
    },
    displayedList: function () {
      return this.isServerPaginated ? this.produkList : this.paginatedList;
    },
    detailGalleryImages: function () {
      return extractImagesList(this.detailProduk, this.pesananList, this.brokenImageMap);
    },
    selectedCatalogCount: function () {
      return this.catalogItems.filter(function (it) {
        return it.selected;
      }).length;
    }
  },
  methods: {
    formatDate: function (ts) {
      return ZcpMasterService.formatDate(ts);
    },
    formatRupiah: function (val) {
      return 'Rp ' + Math.round(Number(val) || 0).toLocaleString('id-ID');
    },
    getRowNumber: function (index) {
      if (this.isServerPaginated) {
        return (this.serverPage - 1) * this.serverPageSize + index + 1;
      }
      return (this.localPageSize === 'all' ? 0 : (this.currentPage - 1) * Number(this.localPageSize)) + index + 1;
    },

    /* ---------- Server-Side Search, Filter & Pagination ---------- */
    onSearchInput: function () {
      if (!this.isServerPaginated) return;
      if (this.searchDebounceTimer) {
        clearTimeout(this.searchDebounceTimer);
      }
      var self = this;
      this.searchDebounceTimer = setTimeout(function () {
        self.searchDebounceTimer = null;
        self.emitServerQueryNow();
      }, 350);
    },
    onKategoriChange: function () {
      if (!this.isServerPaginated) return;
      this.emitServerQueryNow();
    },
    clearSearch: function () {
      this.searchQuery = '';
      if (this.isServerPaginated) {
        this.emitServerQueryNow();
      }
    },
    resetFilters: function () {
      this.searchQuery = '';
      this.kategoriFilter = '';
      if (this.isServerPaginated) {
        this.emitServerQueryNow();
      }
    },
    emitServerQueryNow: function () {
      if (this.searchDebounceTimer) {
        clearTimeout(this.searchDebounceTimer);
        this.searchDebounceTimer = null;
      }
      if (!this.isServerPaginated) return;
      this.$emit('query-produk', {
        search: (this.searchQuery || '').trim(),
        kategori: this.kategoriFilter || ''
      });
    },
    onServerPageSizeChange: function (event) {
      var val = Number(event && event.target ? event.target.value : 10) || 10;
      this.$emit('change-page-size', val);
    },

    /* ---------- Variant Tree & Image Helpers ---------- */
    getNormalizedVariantGroups: function (item) {
      return normalizeVariantGroupsForDisplay(item && item.variantGroups);
    },
    getActiveSisiGroup: function (item) {
      var groups = this.getNormalizedVariantGroups(item);
      for (var i = 0; i < groups.length; i++) {
        if (groups[i].denganSisi) return groups[i];
      }
      return null;
    },
    hasActiveSisi: function (item) {
      var active = this.getActiveSisiGroup(item);
      if (active) return true;
      var groups = this.getNormalizedVariantGroups(item);
      if (groups.length > 0) return false;
      return Boolean(item && item.denganSisi !== false);
    },
    getProductSisiStatusLabel: function (item) {
      var active = this.getActiveSisiGroup(item);
      if (active) return 'Sisi Aktif: ' + active.name;
      var groups = this.getNormalizedVariantGroups(item);
      if (groups.length > 0) return 'Tanpa Sisi';
      return item && item.denganSisi !== false ? 'Dengan Sisi' : 'Tanpa Sisi';
    },
    normalizeGroupOptions: function (rawOptions) {
      if (!Array.isArray(rawOptions)) return [];
      return rawOptions.map(normalizeOptionItem).filter(function (o) {
        return Boolean(o.label);
      });
    },
    markImageBroken: function (url) {
      var clean = normalizeProductImgUrl(url);
      if (clean && !this.brokenImageMap[clean]) {
        this.brokenImageMap = Object.assign({}, this.brokenImageMap, (function (k) {
          var o = {};
          o[k] = true;
          return o;
        })(clean));
        if (this.detailActiveImage === clean && this.detailProduk) {
          var nextImgs = extractImagesList(this.detailProduk, this.pesananList, this.brokenImageMap);
          this.detailActiveImage = nextImgs[0] || '';
        }
      }
    },
    getProductGallery: function (item) {
      return extractImagesList(item, this.pesananList, this.brokenImageMap);
    },
    getProductMainImage: function (item) {
      var list = extractImagesList(item, this.pesananList, this.brokenImageMap);
      return list[0] || '';
    },
    resolveTemplateImage: function (produk, tpl) {
      if (tpl && tpl.imageUrl) return normalizeProductImgUrl(tpl.imageUrl);
      var groups = this.getNormalizedVariantGroups(produk);
      if (groups.length && tpl) {
        for (var gi = 0; gi < groups.length; gi++) {
          var grp = groups[gi];
          var val =
            (tpl.variantAttributes && tpl.variantAttributes[grp.name]) ||
            (Array.isArray(tpl.tierValues) && tpl.tierValues[gi]) ||
            '';
          if (!val) continue;
          var matched = grp.options.find(function (o) {
            return o.label.toLowerCase() === String(val).toLowerCase();
          });
          if (matched && matched.imageUrl) return normalizeProductImgUrl(matched.imageUrl);
        }
      }
      return '';
    },
    resolveKategoriName: function (item) {
      if (!item) return '';
      if (item.kategoriId) {
        for (var i = 0; i < this.kategoriProdukList.length; i++) {
          if (this.kategoriProdukList[i].id === item.kategoriId) {
            return this.kategoriProdukList[i].namaKategori || item.namaKategori || '';
          }
        }
      }
      return item.namaKategori || '';
    },
    getNormalizedTemplates: function (item) {
      if (ZcpMasterService && ZcpMasterService.normalizeTemplateSisiList) {
        return ZcpMasterService.normalizeTemplateSisiList(
          item && item.templateSisi,
          item && item.namaSisi,
          item && item.denganSisi
        );
      }
      return Array.isArray(item && item.templateSisi) ? item.templateSisi : [];
    },
    openDetailModal: function (item) {
      this.detailProduk = item;
      var imgs = extractImagesList(item, this.pesananList, this.brokenImageMap);
      this.detailActiveImage = imgs[0] || '';
      this.detailModalOpen = true;
    },
    closeDetailModal: function () {
      this.detailModalOpen = false;
      this.detailProduk = null;
      this.detailActiveImage = '';
    },
    editFromDetailModal: function () {
      var target = this.detailProduk;
      this.closeDetailModal();
      if (target) {
        this.$emit('open-edit-produk', target);
      }
    },
    confirmDelete: function (item) {
      var self = this;
      this.$emit('request-confirm', {
        title: 'Hapus Produk',
        message:
          'Hapus produk "' +
          item.namaProduk +
          '" beserta seluruh Nama Variant, Child Variants, dan kombinasi sisinya? Pesanan lama yang sudah tersimpan tetap aman.',
        confirmText: 'Hapus Produk',
        variant: 'danger',
        onConfirm: async function () {
          await ZcpMasterService.deleteProduk(item.id, item.namaProduk);
          self.$emit('changed');
          self.$emit('notify', {
            type: 'success',
            message: 'Produk "' + item.namaProduk + '" berhasil dihapus.'
          });
        }
      });
    },

    /* ---------- Export Katalog Shopee Langsung ke Firebase (via code.gs) ---------- */
    exportCatalogToFirestore: async function () {
      if (this.exportingCatalog) return;
      if (
        !ZcpShopeeGatewayService ||
        typeof ZcpShopeeGatewayService.exportCatalogToFirestore !== 'function'
      ) {
        this.$emit('notify', {
          type: 'error',
          message: 'Fungsi export katalog Shopee belum tersedia pada gateway service.'
        });
        return;
      }

      this.exportingCatalog = true;
      this.exportProgressText = 'Memulai export katalog Shopee ke Firebase (halaman 1)...';

      var offset = 0;
      var pageNum = 0;
      var maxPages = 30;
      var totalCreated = 0;
      var totalUpdated = 0;
      var totalSkipped = 0;
      var totalProcessed = 0;
      var totalErrors = 0;

      try {
        while (pageNum < maxPages) {
          pageNum += 1;
          this.exportProgressText =
            'Mengekspor katalog Shopee halaman ' +
            pageNum +
            (totalProcessed > 0 ? ' (' + totalProcessed + ' produk sudah diproses)...' : '...');

          var res = await ZcpShopeeGatewayService.exportCatalogToFirestore({
            offset: offset,
            pageSize: 30,
            maxItems: 30,
            itemStatus: 'NORMAL'
          });

          var created = Number(res && (res.createdCount !== undefined ? res.createdCount : res.created)) || 0;
          var updated = Number(res && (res.updatedCount !== undefined ? res.updatedCount : res.updated)) || 0;
          var skipped = Number(res && res.skippedCount) || 0;
          var errs = Array.isArray(res && res.errors) ? res.errors.length : 0;
          var processed =
            Number(
              res &&
                (res.totalFetched !== undefined
                  ? res.totalFetched
                  : res.processedCount !== undefined
                    ? res.processedCount
                    : res.exportedCount !== undefined
                      ? res.exportedCount
                      : created + updated + skipped)
            ) || 0;

          totalCreated += created;
          totalUpdated += updated;
          totalSkipped += skipped;
          totalProcessed += processed;
          totalErrors += errs;

          var hasNext = Boolean(res && res.hasNextPage);
          var nextOffset = Number(res && res.nextOffset) || 0;
          if (!hasNext || nextOffset <= offset) {
            break;
          }
          offset = nextOffset;
        }

        var summary =
          'Export katalog Shopee ke Firebase selesai: ' +
          totalCreated +
          ' produk baru, ' +
          totalUpdated +
          ' diperbarui' +
          (totalSkipped > 0 ? ', ' + totalSkipped + ' dilewati' : '') +
          ' (' +
          totalProcessed +
          ' diproses' +
          (totalErrors > 0 ? ', ' + totalErrors + ' error' : '') +
          ').';

        this.exportProgressText = summary;
        this.$emit('changed');
        this.$emit('notify', {
          type: 'success',
          message: summary
        });
      } catch (err) {
        this.exportProgressText = '';
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal mengekspor katalog Shopee ke Firebase.'
        });
      } finally {
        this.exportingCatalog = false;
      }
    },

    /* ---------- Tarik & Preview Katalog Shopee (Per-Group Dengan Sisi, Max 1 ON) ---------- */
    getCatalogActiveSisiGroup: function (cItem) {
      if (!cItem || !Array.isArray(cItem.variantGroups)) return null;
      for (var i = 0; i < cItem.variantGroups.length; i++) {
        if (cItem.variantGroups[i].denganSisi) return cItem.variantGroups[i];
      }
      return null;
    },
    onCatalogGroupToggleSisi: function (cItem, vgIdx, isChecked) {
      if (!cItem || !Array.isArray(cItem.variantGroups)) return;
      var target = cItem.variantGroups[vgIdx];
      if (!target) return;
      if (isChecked) {
        var prevActive = null;
        cItem.variantGroups.forEach(function (g, idx) {
          if (idx !== vgIdx && g.denganSisi) {
            prevActive = g;
            g.denganSisi = false;
          }
        });
        target.denganSisi = true;
        if (prevActive) {
          this.$emit('notify', {
            type: 'info',
            message:
              'Hanya 1 Nama Variant yang boleh mengaktifkan Dengan Sisi — dipindahkan ke ' +
              target.name +
              '.'
          });
        }
      } else {
        target.denganSisi = false;
      }
    },
    applyCatalogBulkSidesToGroup: function (vg) {
      if (!vg || !vg.denganSisi) return;
      var raw = (vg.bulkSisiText || '').trim();
      if (!raw) return;
      (vg.options || []).forEach(function (opt) {
        opt.sisiInputText = raw;
      });
      vg.bulkSisiText = '';
    },
    openCatalogModal: function () {
      this.catalogModalOpen = true;
      this.catalogError = '';
      if (!this.catalogItems.length) {
        this.fetchCatalogPage(0, false);
      }
    },
    closeCatalogModal: function () {
      if (this.catalogImporting) return;
      this.catalogModalOpen = false;
    },
    fetchCatalogPage: async function (offset, append) {
      this.catalogLoading = true;
      this.catalogError = '';
      try {
        var res = await ZcpShopeeGatewayService.fetchCatalog({
          offset: offset || 0,
          pageSize: 20,
          itemStatus: 'NORMAL'
        });
        var self = this;
        var mapped = (Array.isArray(res && res.items) ? res.items : []).map(function (it) {
          var existingProd = self.produkList.find(function (p) {
            return (
              (Array.isArray(p.shopeeItemIds) && p.shopeeItemIds.indexOf(String(it.itemId)) !== -1) ||
              (p.namaProduk || '').trim().toLowerCase() === (it.itemName || '').trim().toLowerCase()
            );
          });
          var existingGroups = existingProd ? self.getNormalizedVariantGroups(existingProd) : [];

          var rawNormGroups = normalizeVariantGroupsForDisplay(it.variantGroups);
          var gallery = extractImagesList(it);
          var models = Array.isArray(it.models) && it.models.length
            ? it.models.map(function (md) {
                var tv = Array.isArray(md.tierValues) ? md.tierValues : [];
                var mdImg = String(md.imageUrl || '').trim();
                if (!mdImg && rawNormGroups.length) {
                  for (var gi = 0; gi < rawNormGroups.length; gi++) {
                    var val =
                      (md.variantAttributes && md.variantAttributes[rawNormGroups[gi].name]) ||
                      tv[gi] ||
                      '';
                    if (!val) continue;
                    var mo = rawNormGroups[gi].options.find(function (o) {
                      return o.label.toLowerCase() === String(val).toLowerCase();
                    });
                    if (mo && mo.imageUrl) {
                      mdImg = mo.imageUrl;
                      break;
                    }
                  }
                }
                return {
                  modelId: String(md.modelId || ''),
                  modelName: String(md.modelName || 'Standar'),
                  modelSku: String(md.modelSku || ''),
                  imageUrl: normalizeProductImgUrl(mdImg),
                  price: Number(md.price) > 0 ? Math.round(Number(md.price)) : 0,
                  stock: Number(md.stock) > 0 ? Math.round(Number(md.stock)) : 0,
                  tierValues: tv,
                  variantAttributes:
                    md.variantAttributes && typeof md.variantAttributes === 'object'
                      ? md.variantAttributes
                      : {}
                };
              })
            : [
                {
                  modelId: '',
                  modelName: 'Standar',
                  modelSku: it.itemSku || '',
                  imageUrl: gallery[0] || '',
                  price: Number(it.price) > 0 ? Math.round(Number(it.price)) : 0,
                  stock: Number(it.stock) > 0 ? Math.round(Number(it.stock)) : 0,
                  tierValues: ['Standar'],
                  variantAttributes: { Varian: 'Standar' }
                }
              ];

          // Ensure every Shopee catalog item has Nama Variant -> Child Variants
          if (!rawNormGroups.length) {
            rawNormGroups = [
              {
                id: 'vg_1',
                name: 'Varian',
                denganSisi: false,
                options: models.map(function (md) {
                  return {
                    label: md.modelName,
                    imageUrl: md.imageUrl || '',
                    sisiList: []
                  };
                })
              }
            ];
            models.forEach(function (md) {
              if (!md.tierValues.length) md.tierValues = [md.modelName];
              if (!Object.keys(md.variantAttributes).length) {
                md.variantAttributes = { Varian: md.modelName };
              }
            });
          }

          // Hydrate preview groups (default OFF, or preserve existingProd active group if matched!)
          var foundExistingSisi = false;
          var previewGroups = rawNormGroups.map(function (vg, gIdx) {
            var matchedExistingGrp = existingGroups.find(function (eg) {
              return eg.name.toLowerCase() === vg.name.toLowerCase();
            });
            var groupDenganSisi = Boolean(matchedExistingGrp && matchedExistingGrp.denganSisi) && !foundExistingSisi;
            if (groupDenganSisi) foundExistingSisi = true;

            return {
              id: vg.id || 'vg_' + (gIdx + 1),
              name: vg.name,
              denganSisi: groupDenganSisi,
              bulkSisiText: '',
              options: vg.options.map(function (o) {
                var matchedExistingOpt = matchedExistingGrp
                  ? matchedExistingGrp.options.find(function (eo) {
                      return eo.label.toLowerCase() === o.label.toLowerCase();
                    })
                  : null;
                var existingSides =
                  groupDenganSisi && matchedExistingOpt && Array.isArray(matchedExistingOpt.sisiList)
                    ? matchedExistingOpt.sisiList
                    : [];
                return {
                  label: o.label,
                  imageUrl: o.imageUrl || (matchedExistingOpt && matchedExistingOpt.imageUrl) || '',
                  sisiInputText: existingSides.join(', ')
                };
              })
            };
          });

          return {
            itemId: String(it.itemId || ''),
            itemName: String(it.itemName || ''),
            itemSku: String(it.itemSku || ''),
            imageUrl: gallery[0] || normalizeProductImgUrl(it.imageUrl || ''),
            images: gallery,
            variantGroups: previewGroups,
            models: models,
            alreadyInMaster: Boolean(existingProd),
            existingProdId: existingProd ? existingProd.id : '',
            selected: !existingProd,
            showModels: false
          };
        });

        this.catalogItems = append ? this.catalogItems.concat(mapped) : mapped;
        this.catalogHasNext = Boolean(res && res.hasNextPage);
        this.catalogNextOffset = Number(res && res.nextOffset) || 0;
      } catch (err) {
        this.catalogError =
          (err && err.message) || 'Gagal mengambil katalog produk dari Shopee.';
      } finally {
        this.catalogLoading = false;
      }
    },
    importSelectedCatalog: async function () {
      if (this.catalogImporting) return;
      var targets = this.catalogItems.filter(function (c) {
        return c.selected;
      });
      if (!targets.length) return;

      this.catalogError = '';
      // Validate per-group denganSisi (max 1 ON) & child sides
      for (var i = 0; i < targets.length; i++) {
        var tItem = targets[i];
        var activeGrp = this.getCatalogActiveSisiGroup(tItem);
        if (activeGrp) {
          for (var oi = 0; oi < activeGrp.options.length; oi++) {
            var opt = activeGrp.options[oi];
            var sides = parseCommaList(opt.sisiInputText);
            if (!sides.length) {
              this.catalogError =
                'Produk "' +
                tItem.itemName +
                '" (' +
                activeGrp.name +
                ' → ' +
                opt.label +
                ') wajib memiliki minimal 1 sisi sablon (atau matikan toggle Dengan Sisi grup tersebut).';
              return;
            }
          }
        }
      }

      this.catalogImporting = true;
      var createdCount = 0;
      var updatedCount = 0;
      try {
        for (var j = 0; j < targets.length; j++) {
          var item = targets[j];
          var foundSisi = false;
          var cleanGroups = (item.variantGroups || []).map(function (vg, gIdx) {
            var isSisi = Boolean(vg.denganSisi) && !foundSisi;
            if (isSisi) foundSisi = true;
            return {
              id: vg.id || 'vg_' + (gIdx + 1),
              name: vg.name,
              denganSisi: isSisi,
              options: (vg.options || []).map(function (opt) {
                return {
                  label: opt.label,
                  imageUrl: opt.imageUrl || '',
                  sisiList: isSisi ? parseCommaList(opt.sisiInputText) : []
                };
              })
            };
          });

          var activeGroupIdx = cleanGroups.findIndex(function (g) {
            return g.denganSisi;
          });
          var activeGroup = activeGroupIdx !== -1 ? cleanGroups[activeGroupIdx] : null;
          var prodDenganSisi = Boolean(activeGroup);

          var builtTpls = item.models.map(function (md, idx) {
            var inheritedSides = [];
            if (activeGroup) {
              var val =
                (md.variantAttributes && md.variantAttributes[activeGroup.name]) ||
                (Array.isArray(md.tierValues) && md.tierValues[activeGroupIdx]) ||
                md.modelName ||
                '';
              var matchedOpt = activeGroup.options.find(function (o) {
                return o.label.toLowerCase() === String(val || '').trim().toLowerCase();
              });
              if (matchedOpt) {
                inheritedSides = matchedOpt.sisiList.slice();
              }
            }
            return {
              id: 'tpl_sp_' + Date.now() + '_' + j + '_' + idx,
              namaTemplate: md.modelName || 'Standar',
              denganSisi: Boolean(prodDenganSisi && inheritedSides.length > 0),
              sisiList: inheritedSides,
              imageUrl: md.imageUrl || '',
              variantAttributes: md.variantAttributes || {},
              tierValues: Array.isArray(md.tierValues) ? md.tierValues : [],
              modelSku: md.modelSku || '',
              price: Number(md.price) || 0,
              stock: Number(md.stock) || 0,
              hppPerPcs: null,
              shopeeModelIds: md.modelId ? [md.modelId] : [],
              shopeeKeywords: [],
              autoCreatedFromShopee: false
            };
          });

          var existingProd = this.produkList.find(function (p) {
            return (
              (item.existingProdId && p.id === item.existingProdId) ||
              (Array.isArray(p.shopeeItemIds) && p.shopeeItemIds.indexOf(item.itemId) !== -1)
            );
          });

          if (existingProd) {
            var mergedIds = Array.isArray(existingProd.shopeeItemIds)
              ? existingProd.shopeeItemIds.slice()
              : [];
            if (item.itemId && mergedIds.indexOf(item.itemId) === -1) {
              mergedIds.push(item.itemId);
            }

            var existingGallery = extractImagesList(existingProd);
            var mergedImages = existingGallery.length ? existingGallery.slice() : [];
            (item.images || []).forEach(function (img) {
              if (img && mergedImages.indexOf(img) === -1) {
                mergedImages.push(img);
              }
            });

            var existingTpls = this.getNormalizedTemplates(existingProd);
            var mergedTpls = existingTpls.slice();
            builtTpls.forEach(function (bt) {
              var foundIdx = mergedTpls.findIndex(function (et) {
                var sameId =
                  bt.shopeeModelIds.length &&
                  Array.isArray(et.shopeeModelIds) &&
                  et.shopeeModelIds.indexOf(bt.shopeeModelIds[0]) !== -1;
                var sameName =
                  (et.namaTemplate || '').trim().toLowerCase() ===
                  (bt.namaTemplate || '').trim().toLowerCase();
                return sameId || sameName;
              });
              if (foundIdx === -1) {
                mergedTpls.push(bt);
              } else {
                var cur = mergedTpls[foundIdx];
                var nextModelIds = Array.isArray(cur.shopeeModelIds)
                  ? cur.shopeeModelIds.slice()
                  : [];
                if (bt.shopeeModelIds.length && nextModelIds.indexOf(bt.shopeeModelIds[0]) === -1) {
                  nextModelIds.push(bt.shopeeModelIds[0]);
                }
                mergedTpls[foundIdx] = Object.assign({}, cur, {
                  shopeeModelIds: nextModelIds,
                  imageUrl: cur.imageUrl || bt.imageUrl || '',
                  price: bt.price || cur.price || 0,
                  stock: bt.stock || cur.stock || 0,
                  denganSisi: prodDenganSisi ? bt.denganSisi : cur.denganSisi,
                  sisiList: prodDenganSisi ? bt.sisiList : cur.sisiList,
                  variantAttributes:
                    Object.keys(cur.variantAttributes || {}).length > 0
                      ? cur.variantAttributes
                      : bt.variantAttributes,
                  tierValues:
                    Array.isArray(cur.tierValues) && cur.tierValues.length
                      ? cur.tierValues
                      : bt.tierValues,
                  modelSku: cur.modelSku || bt.modelSku
                });
              }
            });

            var finalVariantGroups = cleanGroups.length
              ? cleanGroups
              : this.getNormalizedVariantGroups(existingProd);
            var finalDenganSisi = finalVariantGroups.some(function (g) {
              return g.denganSisi;
            });

            await ZcpMasterService.updateProduk(existingProd.id, {
              namaProduk: existingProd.namaProduk,
              kategoriId: existingProd.kategoriId || '',
              namaKategori: existingProd.namaKategori || '',
              imageUrl: existingProd.imageUrl || item.imageUrl || mergedImages[0] || '',
              images: mergedImages,
              denganSisi: finalDenganSisi,
              variantGroups: finalVariantGroups,
              hppDefault: Number(existingProd.hppDefault) || 0,
              shopeeItemIds: mergedIds,
              shopeeKeywords: existingProd.shopeeKeywords || [],
              autoCreatedFromShopee: Boolean(existingProd.autoCreatedFromShopee),
              templateSisi: mergedTpls
            });
            updatedCount += 1;
          } else {
            await ZcpMasterService.addProduk({
              namaProduk: item.itemName,
              kategoriId: '',
              namaKategori: '',
              imageUrl: item.imageUrl || '',
              images: item.images || [],
              denganSisi: prodDenganSisi,
              variantGroups: cleanGroups,
              hppDefault: 0,
              shopeeItemIds: item.itemId ? [item.itemId] : [],
              shopeeKeywords: [],
              autoCreatedFromShopee: false,
              templateSisi: builtTpls
            });
            createdCount += 1;
          }
        }

        this.catalogModalOpen = false;
        this.$emit('changed');
        this.$emit('notify', {
          type: 'success',
          message:
            'Katalog Shopee diimpor: ' +
            createdCount +
            ' produk baru, ' +
            updatedCount +
            ' produk diperbarui.'
        });
      } catch (err) {
        this.catalogError =
          (err && err.message) || 'Gagal mengimpor katalog Shopee ke Master Produk.';
      } finally {
        this.catalogImporting = false;
      }
    }
  }
};
</script>
