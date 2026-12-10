<template>
<div class="card">
  <div class="panel-toolbar">
    <div class="panel-heading">
      <h2>Master Data Produk</h2>
      <p>Atur daftar produk, foto galeri, variasi ala Shopee, HPP, dan template sisi sablon.</p>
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
        />
        <button
          v-if="searchQuery"
          type="button"
          class="input-action-btn"
          aria-label="Hapus pencarian"
          @click="searchQuery = ''"
        >
          <span class="material-symbols-rounded" style="font-size: 18px;">close</span>
        </button>
      </div>

      <select v-model="kategoriFilter" class="filter-select" aria-label="Filter kategori produk">
        <option value="">Semua Kategori</option>
        <option v-for="kName in kategoriFilterOptions" :key="kName" :value="kName">
          {{ kName }}
        </option>
      </select>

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

  <div v-if="loading" class="empty-state">
    <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
    <p>Memuat data produk...</p>
  </div>

  <div v-else-if="!filteredList.length" class="empty-state">
    <div class="empty-state-icon">
      <span class="material-symbols-rounded">checkroom</span>
    </div>
    <h3>{{ (searchQuery || kategoriFilter) ? 'Produk tidak ditemukan' : 'Belum ada Master Produk' }}</h3>
    <p>
      {{
        (searchQuery || kategoriFilter)
          ? 'Coba kata kunci pencarian lain atau bersihkan filter.'
          : 'Tambahkan produk pertama (misalnya Kaos, Payung, Hoodie) beserta variasi dan template sisinya.'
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
  </div>

  <div v-else class="table-container">
    <table class="data-table responsive-table">
      <thead>
        <tr>
          <th class="col-no">No</th>
          <th>Nama Produk</th>
          <th>Kategori</th>
          <th>HPP Default</th>
          <th>Varian &amp; Sisi</th>
          <th>Jumlah Varian</th>
          <th>Dibuat</th>
          <th class="col-actions">Aksi</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(item, index) in paginatedList" :key="item.id">
          <td class="col-no" data-label="No">
            {{ (localPageSize === 'all' ? 0 : (currentPage - 1) * Number(localPageSize)) + index + 1 }}
          </td>
          <td data-label="Nama Produk">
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
                    :class="item.denganSisi !== false ? 'done' : 'neutral'"
                    style="font-size: 10.5px; padding: 1px 7px;"
                  >
                    {{ item.denganSisi !== false ? 'Dengan Sisi' : 'Tanpa Sisi' }}
                  </span>
                </div>
                <div
                  v-if="item.variantGroups && item.variantGroups.length"
                  class="chips-wrap"
                  style="margin-top: 4px;"
                >
                  <span
                    v-for="vg in item.variantGroups"
                    :key="vg.name"
                    class="variant-group-badge"
                  >
                    {{ vg.name }} ({{ normalizeGroupOptions(vg.options).length }})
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
          <td data-label="Varian & Sisi">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              @click="openDetailModal(item)"
            >
              <span class="material-symbols-rounded" style="font-size: 16px;">layers</span>
              <span>Lihat Detail ({{ getNormalizedTemplates(item).length }})</span>
            </button>
          </td>
          <td data-label="Jumlah Varian">
            <span class="badge-count">{{ getNormalizedTemplates(item).length }} varian</span>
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

  <table-pagination
    v-if="!loading && filteredList.length"
    :total-items="filteredList.length"
    :current-page="currentPage"
    :page-size="localPageSize"
    @update:current-page="currentPage = $event"
    @update:page-size="localPageSize = $event"
  ></table-pagination>

  <!-- Modal Detail Lengkap Produk, Galeri Foto, Variasi & Sisi -->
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
              {{ detailProduk.denganSisi !== false ? 'Dengan Sisi' : 'Tanpa Sisi' }} &bull;
              HPP Default: {{ detailProduk.hppDefault > 0 ? formatRupiah(detailProduk.hppDefault) : 'Belum diisi' }} &bull;
              {{ getNormalizedTemplates(detailProduk).length }} varian terdaftar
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

        <!-- Group Variasi & Foto Pilihan -->
        <div
          v-if="detailProduk.variantGroups && detailProduk.variantGroups.length"
          style="margin-bottom: 16px;"
        >
          <div class="form-hint" style="margin-bottom: 6px; font-weight: 600;">
            Variasi Produk:
          </div>
          <div style="display: flex; flex-direction: column; gap: 8px;">
            <div
              v-for="vg in detailProduk.variantGroups"
              :key="vg.name"
              class="detail-var-group-row"
            >
              <strong style="font-size: 12.5px; min-width: 82px;">{{ vg.name }}:</strong>
              <div class="chips-wrap">
                <span
                  v-for="(opt, oIdx) in normalizeGroupOptions(vg.options)"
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
            </div>
          </div>
        </div>

        <div v-if="!getNormalizedTemplates(detailProduk).length" class="form-hint">
          Produk ini belum memiliki daftar varian / template sisi.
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

  <!-- Modal Tarik & Preview Katalog Produk, Galeri Foto & Variasi Persis dari Shopee -->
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
            Default <strong>Dengan Sisi = OFF</strong>. Foto galeri, foto per variasi, dan model Shopee akan diimpor otomatis.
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
                    &bull; {{ cItem.models.length }} varian Shopee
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

                  <!-- Group Variasi beserta foto pilihan -->
                  <div v-if="cItem.variantGroups.length" class="chips-wrap" style="margin-top: 6px;">
                    <div
                      v-for="vg in cItem.variantGroups"
                      :key="vg.name"
                      class="catalog-vg-line"
                    >
                      <span class="variant-group-badge">
                        <strong>{{ vg.name }}:</strong>
                      </span>
                      <span
                        v-for="(opt, oIdx) in normalizeGroupOptions(vg.options)"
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
                  </div>
                </div>
              </label>

              <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 6px;">
                <label
                  class="toggle-switch-inline"
                  :class="{ 'is-on': cItem.denganSisi }"
                  title="Aktifkan jika produk ini memiliki sisi sablon"
                >
                  <input
                    v-model="cItem.denganSisi"
                    type="checkbox"
                    :disabled="catalogImporting"
                    style="display: none;"
                    @change="onCatalogProductToggleSisi(cItem)"
                  />
                  <span class="toggle-switch-track">
                    <span class="toggle-switch-thumb"></span>
                  </span>
                  <span class="toggle-switch-label">
                    Dengan Sisi: {{ cItem.denganSisi ? 'ON' : 'OFF' }}
                  </span>
                </label>

                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  style="font-size: 11.5px; min-height: 28px; padding: 0 8px;"
                  @click="cItem.showModels = !cItem.showModels"
                >
                  <span class="material-symbols-rounded" style="font-size: 16px;">
                    {{ (cItem.denganSisi || cItem.showModels) ? 'expand_less' : 'expand_more' }}
                  </span>
                  <span>
                    {{ (cItem.denganSisi || cItem.showModels) ? 'Sembunyikan Varian' : 'Lihat ' + cItem.models.length + ' Varian' }}
                  </span>
                </button>
              </div>
            </div>

            <!-- Daftar Varian Shopee (tampil otomatis saat Dengan Sisi ON atau saat user klik Lihat Varian) -->
            <div v-if="cItem.denganSisi || cItem.showModels" class="catalog-variant-mini-list">
              <div
                v-for="md in cItem.models"
                :key="md.modelId || md.modelName"
                class="catalog-variant-mini-row"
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
                    <div v-if="md.tierValues && md.tierValues.length" class="chips-wrap" style="margin-top: 3px;">
                      <span
                        v-for="(val, key) in (md.variantAttributes || {})"
                        :key="key"
                        class="variant-group-badge"
                      >
                        {{ key }}: {{ val }}
                      </span>
                    </div>
                  </div>
                </div>

                <label
                  v-if="cItem.denganSisi"
                  class="toggle-switch-inline"
                  :class="{ 'is-on': md.denganSisi }"
                >
                  <input
                    v-model="md.denganSisi"
                    type="checkbox"
                    :disabled="catalogImporting"
                    style="display: none;"
                  />
                  <span class="toggle-switch-track">
                    <span class="toggle-switch-thumb"></span>
                  </span>
                  <span class="toggle-switch-label">{{ md.denganSisi ? 'Pakai Sisi' : 'OFF' }}</span>
                </label>
                <span v-else class="form-hint" style="font-size: 11.5px;">Tanpa sisi</span>

                <div v-if="cItem.denganSisi && md.denganSisi" style="display: flex; gap: 6px; align-items: center;">
                  <input
                    v-model="md.sisiInputText"
                    type="text"
                    class="form-control"
                    style="font-size: 12px; padding: 5px 8px;"
                    placeholder="Pisahkan koma, mis: Depan, Belakang"
                    :disabled="catalogImporting"
                  />
                  <button
                    v-if="cItem.models.length > 1"
                    type="button"
                    class="btn btn-secondary btn-sm"
                    style="white-space: nowrap; font-size: 11px;"
                    title="Salin sisi ini ke semua varian aktif produk ini"
                    :disabled="catalogImporting"
                    @click="applyCatalogSidesToItem(cItem, md.sisiInputText)"
                  >
                    Semua
                  </button>
                </div>
                <div v-else class="form-hint" style="font-size: 11.5px;">
                  Varian ini disimpan tanpa sisi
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

function normalizeOptionItem(rawOpt) {
  if (rawOpt && typeof rawOpt === 'object') {
    return {
      label: String(rawOpt.label || rawOpt.name || rawOpt.value || '').trim(),
      imageUrl: String(rawOpt.imageUrl || rawOpt.image || '').trim()
    };
  }
  return {
    label: String(rawOpt || '').trim(),
    imageUrl: ''
  };
}

function normalizeVariantGroupsForDisplay(rawGroups) {
  if (!Array.isArray(rawGroups)) return [];
  return rawGroups
    .map(function (vg) {
      var opts = Array.isArray(vg && vg.options)
        ? vg.options.map(normalizeOptionItem).filter(function (o) {
            return Boolean(o.label);
          })
        : [];
      return {
        name: String((vg && (vg.name || vg.namaGroup)) || '').trim(),
        options: opts
      };
    })
    .filter(function (g) {
      return Boolean(g.name && g.options.length);
    });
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
    'open-edit-produk'
  ],
  data: function () {
    return {
      searchQuery: '',
      kategoriFilter: '',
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
  watch: {
    defaultPageSize: function (val) {
      this.localPageSize = val;
      this.currentPage = 1;
    },
    searchQuery: function () {
      this.currentPage = 1;
    },
    kategoriFilter: function () {
      this.currentPage = 1;
    }
  },
  computed: {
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
      if (produk && Array.isArray(produk.variantGroups) && produk.variantGroups[0] && tpl) {
        var opts = this.normalizeGroupOptions(produk.variantGroups[0].options);
        var tier0 = Array.isArray(tpl.tierValues) ? tpl.tierValues[0] : '';
        if (tier0) {
          var matched = opts.find(function (o) {
            return o.label.toLowerCase() === String(tier0).toLowerCase();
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
          '" beserta seluruh varian dan template sisinya? Pesanan lama yang sudah tersimpan tetap aman.',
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

    /* ---------- Tarik & Preview Katalog Shopee (Modal) ---------- */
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

          var normGroups = normalizeVariantGroupsForDisplay(it.variantGroups);
          var tier1PhotoMap = {};
          if (normGroups[0]) {
            normGroups[0].options.forEach(function (opt) {
              if (opt.label && opt.imageUrl) {
                tier1PhotoMap[opt.label.toLowerCase()] = opt.imageUrl;
              }
            });
          }

          var gallery = extractImagesList(it);
          var models = Array.isArray(it.models) && it.models.length
            ? it.models.map(function (md) {
                var tv = Array.isArray(md.tierValues) ? md.tierValues : [];
                var mdImg =
                  String(md.imageUrl || '').trim() ||
                  (tv[0] && tier1PhotoMap[String(tv[0]).toLowerCase()]) ||
                  '';
                return {
                  modelId: String(md.modelId || ''),
                  modelName: String(md.modelName || 'Standar'),
                  modelSku: String(md.modelSku || ''),
                  imageUrl: mdImg,
                  price: Number(md.price) > 0 ? Math.round(Number(md.price)) : 0,
                  stock: Number(md.stock) > 0 ? Math.round(Number(md.stock)) : 0,
                  tierValues: tv,
                  variantAttributes:
                    md.variantAttributes && typeof md.variantAttributes === 'object'
                      ? md.variantAttributes
                      : {},
                  denganSisi: false,
                  sisiInputText: 'Depan, Belakang'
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
                  tierValues: [],
                  variantAttributes: {},
                  denganSisi: false,
                  sisiInputText: 'Depan, Belakang'
                }
              ];

          return {
            itemId: String(it.itemId || ''),
            itemName: String(it.itemName || ''),
            itemSku: String(it.itemSku || ''),
            imageUrl: gallery[0] || String(it.imageUrl || ''),
            images: gallery,
            variantGroups: normGroups,
            models: models,
            alreadyInMaster: Boolean(existingProd),
            existingProdId: existingProd ? existingProd.id : '',
            selected: !existingProd,
            denganSisi: false,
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
    onCatalogProductToggleSisi: function (cItem) {
      if (!cItem) return;
      var flag = Boolean(cItem.denganSisi);
      if (flag) {
        cItem.showModels = true;
      }
      (cItem.models || []).forEach(function (md) {
        md.denganSisi = flag;
      });
    },
    applyCatalogSidesToItem: function (cItem, rawText) {
      if (!cItem) return;
      (cItem.models || []).forEach(function (md) {
        if (md.denganSisi) {
          md.sisiInputText = rawText;
        }
      });
    },
    importSelectedCatalog: async function () {
      if (this.catalogImporting) return;
      var targets = this.catalogItems.filter(function (c) {
        return c.selected;
      });
      if (!targets.length) return;

      this.catalogError = '';
      for (var i = 0; i < targets.length; i++) {
        var tItem = targets[i];
        if (tItem.denganSisi) {
          for (var m = 0; m < tItem.models.length; m++) {
            var md = tItem.models[m];
            if (md.denganSisi) {
              var sides = (md.sisiInputText || '')
                .split(',')
                .map(function (s) {
                  return s.trim();
                })
                .filter(Boolean);
              if (!sides.length) {
                this.catalogError =
                  'Produk "' +
                  tItem.itemName +
                  '" varian "' +
                  md.modelName +
                  '" wajib memiliki minimal 1 sisi (atau matikan toggle sisinya).';
                return;
              }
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
          var builtTpls = item.models.map(function (md, idx) {
            var useSide = Boolean(item.denganSisi && md.denganSisi);
            var sideList = useSide
              ? (md.sisiInputText || '')
                  .split(',')
                  .map(function (s) {
                    return s.trim();
                  })
                  .filter(Boolean)
              : [];
            return {
              id: 'tpl_sp_' + Date.now() + '_' + j + '_' + idx,
              namaTemplate: md.modelName || 'Standar',
              denganSisi: useSide,
              sisiList: sideList,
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

            await ZcpMasterService.updateProduk(existingProd.id, {
              namaProduk: existingProd.namaProduk,
              kategoriId: existingProd.kategoriId || '',
              namaKategori: existingProd.namaKategori || '',
              imageUrl: existingProd.imageUrl || item.imageUrl || mergedImages[0] || '',
              images: mergedImages,
              denganSisi:
                typeof existingProd.denganSisi === 'boolean'
                  ? existingProd.denganSisi || item.denganSisi
                  : item.denganSisi,
              variantGroups:
                Array.isArray(existingProd.variantGroups) && existingProd.variantGroups.length
                  ? existingProd.variantGroups
                  : item.variantGroups,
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
              denganSisi: Boolean(item.denganSisi),
              variantGroups: item.variantGroups || [],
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
