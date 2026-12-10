<template>
<div class="produk-form-page">
  <!-- Top Action Bar -->
  <div class="card sablon-form-topbar">
    <div class="sablon-form-topbar-left">
      <button
        type="button"
        class="btn btn-secondary btn-sm"
        :disabled="saving"
        @click="$emit('back')"
      >
        <span class="material-symbols-rounded" style="font-size: 18px;">arrow_back</span>
        <span>Kembali</span>
      </button>

      <div>
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <h2 style="margin: 0; font-size: 17px; font-weight: 700;">
            {{ isEditMode ? 'Edit Master Produk' : 'Tambah Master Produk' }}
          </h2>
          <span
            v-if="autoCreatedFromShopee"
            class="auto-shopee-badge"
            title="Produk ini terhubung otomatis dari Shopee"
          >
            Auto Shopee
          </span>
        </div>
        <div class="form-hint">
          {{
            isEditMode
              ? 'Kelola informasi produk, galeri foto, variasi ala Shopee Seller Centre, HPP, dan template sisi sablon.'
              : 'Lengkapi informasi produk, foto galeri, variasi (hingga 2 tingkat), dan pengaturan sisi sablon.'
          }}
        </div>
      </div>
    </div>

    <div class="sablon-form-topbar-actions">
      <span
        class="status-badge"
        :class="denganSisi ? 'done' : 'neutral'"
      >
        {{ denganSisi ? 'Dengan Sisi Sablon' : 'Tanpa Sisi' }}
      </span>
      <span class="badge-count">
        {{ templateRows.length }} varian
      </span>
    </div>
  </div>

  <!-- Global Error Alert -->
  <div
    v-if="formError"
    ref="errorBanner"
    class="alert alert-danger"
    role="alert"
  >
    <span class="material-symbols-rounded">error</span>
    <div style="flex: 1;">{{ formError }}</div>
    <button
      type="button"
      class="btn btn-ghost btn-icon"
      style="min-height: 28px; width: 28px;"
      aria-label="Tutup pesan error"
      @click="formError = ''"
    >
      <span class="material-symbols-rounded" style="font-size: 17px;">close</span>
    </button>
  </div>

  <form @submit.prevent="saveProduk" class="produk-form-stack">
    <!-- =====================================================
         CARD 1: INFORMASI PRODUK
         ===================================================== -->
    <section class="card produk-form-card">
      <div class="produk-form-card-head">
        <div class="produk-form-card-title">
          <span class="produk-form-step-icon">
            <span class="material-symbols-rounded" style="font-size: 19px;">inventory_2</span>
          </span>
          <div>
            <h3>Informasi Produk</h3>
            <p>Foto galeri produk, nama, kategori, HPP default, dan mode sisi sablon.</p>
          </div>
        </div>
      </div>

      <div class="produk-form-card-body">
        <!-- Foto Produk (URL Galeri ala Shopee) -->
        <div class="form-group">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 6px;">
            <label class="form-label" style="margin-bottom: 0;">
              Foto Produk ({{ galleryImages.length }}/12 foto)
            </label>
            <span class="form-hint">
              Foto pertama menjadi <strong>Foto Utama</strong>. Klik foto lain untuk menjadikannya Foto Utama.
            </span>
          </div>

          <div class="shopee-gallery-grid">
            <div
              v-for="(imgUrl, imgIdx) in galleryImages"
              :key="imgUrl + '_' + imgIdx"
              class="shopee-gallery-tile"
              :class="{ 'is-main': imgIdx === 0 }"
              :title="imgIdx === 0 ? 'Foto Utama Produk' : 'Klik untuk jadikan Foto Utama'"
              @click="setMainImage(imgIdx)"
            >
              <img :src="imgUrl" :alt="'Foto produk ' + (imgIdx + 1)" referrerpolicy="no-referrer" />
              <span v-if="imgIdx === 0" class="shopee-gallery-main-badge">
                Foto Utama
              </span>
              <div class="shopee-gallery-actions" @click.stop>
                <button
                  v-if="imgIdx > 0"
                  type="button"
                  class="shopee-gallery-action-btn"
                  title="Jadikan Foto Utama"
                  :disabled="saving"
                  @click="setMainImage(imgIdx)"
                >
                  <span class="material-symbols-rounded" style="font-size: 15px;">star</span>
                </button>
                <button
                  type="button"
                  class="shopee-gallery-action-btn is-danger"
                  title="Hapus foto ini"
                  :disabled="saving"
                  @click="removeGalleryImage(imgIdx)"
                >
                  <span class="material-symbols-rounded" style="font-size: 15px;">delete</span>
                </button>
              </div>
            </div>

            <div v-if="!galleryImages.length" class="shopee-gallery-empty-slot">
              <span class="material-symbols-rounded" style="font-size: 26px; opacity: 0.55;">add_photo_alternate</span>
              <span>Belum ada foto</span>
            </div>
          </div>

          <div class="shopee-gallery-add-row">
            <input
              v-model="newImageUrl"
              type="url"
              class="form-control"
              placeholder="Tempel URL foto produk (https://...) lalu klik Tambah Foto"
              :disabled="saving"
              @keydown.enter.prevent="addGalleryImage"
            />
            <button
              type="button"
              class="btn btn-secondary"
              :disabled="saving || !newImageUrl.trim()"
              @click="addGalleryImage"
            >
              <span class="material-symbols-rounded" style="font-size: 18px;">add_photo_alternate</span>
              <span>Tambah Foto</span>
            </button>
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="mpf-nama-produk">
              Nama Produk <span class="required">*</span>
            </label>
            <input
              id="mpf-nama-produk"
              ref="produkNameInput"
              v-model="namaProduk"
              type="text"
              class="form-control"
              placeholder="Contoh: Kaos Combed 30s Custom, Payung Lipat, Rompi"
              :disabled="saving"
              required
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="mpf-kategori">
              Kategori Produk
            </label>
            <select
              id="mpf-kategori"
              v-model="selectedKategoriKey"
              class="form-select"
              :disabled="saving"
            >
              <option value="">-- Pilih Kategori Produk (Opsional) --</option>
              <option
                v-if="selectedKategoriKey === '__snapshot__'"
                value="__snapshot__"
              >
                {{ snapshotKategoriName }} (Master dihapus)
              </option>
              <option
                v-for="kat in kategoriProdukList"
                :key="kat.id"
                :value="kat.id"
              >
                {{ kat.namaKategori }}
              </option>
            </select>
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="mpf-hpp-default">
              HPP / Modal Default per pcs (Rp)
            </label>
            <div class="input-prefix-wrap">
              <span class="input-prefix-label">Rp</span>
              <input
                id="mpf-hpp-default"
                v-model.number="hppDefault"
                type="number"
                min="0"
                step="100"
                class="form-control"
                placeholder="Contoh: 25000 (opsional)"
                :disabled="saving"
              />
            </div>
            <div class="form-hint">
              Digunakan otomatis untuk hitung profit Shopee jika varian tidak punya HPP khusus.
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Pengaturan Sisi Sablon</label>
            <label class="toggle-switch-box" :class="{ 'is-on': denganSisi }">
              <input
                v-model="denganSisi"
                type="checkbox"
                :disabled="saving"
                style="display: none;"
              />
              <span class="toggle-switch-track" aria-hidden="true">
                <span class="toggle-switch-thumb"></span>
              </span>
              <div style="flex: 1;">
                <div style="font-size: 13.5px; font-weight: 700;">
                  Dengan Sisi Sablon ({{ denganSisi ? 'ON' : 'OFF' }})
                </div>
                <div class="form-hint">
                  {{
                    denganSisi
                      ? 'Aktif: setiap varian dapat mengatur toggle sisi & daftar template sisi sablon.'
                      : 'Nonaktif: input sisi disembunyikan dan seluruh varian disimpan bersih tanpa sisi.'
                  }}
                </div>
              </div>
            </label>
          </div>
        </div>
      </div>
    </section>

    <!-- =====================================================
         CARD 2: INFORMASI VARIASI (SHOPEE SELLER CENTRE STYLE)
         ===================================================== -->
    <section class="card produk-form-card">
      <div class="produk-form-card-head">
        <div class="produk-form-card-title">
          <span class="produk-form-step-icon">
            <span class="material-symbols-rounded" style="font-size: 19px;">tune</span>
          </span>
          <div>
            <h3>Informasi Variasi</h3>
            <p>
              Atur hingga 2 tingkat variasi (mis. Warna &amp; Ukuran) ala Shopee Seller Centre, atau kelola daftar varian manual.
            </p>
          </div>
        </div>

        <div class="action-group" style="flex-wrap: wrap;">
          <button
            v-if="variantGroups.length === 0"
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="saving"
            @click="enableVariations"
          >
            <span class="material-symbols-rounded" style="font-size: 17px;">add_circle</span>
            <span>Aktifkan Variasi (Warna / Ukuran)</span>
          </button>
          <span v-else class="badge-count">
            {{ variantGroups.length }} / 2 Variasi Aktif
          </span>
        </div>
      </div>

      <div class="produk-form-card-body">
        <!-- Builder Variasi 1 & Variasi 2 ala Shopee -->
        <div v-if="variantGroups.length > 0" class="shopee-var-builder">
          <div
            v-for="(group, gIdx) in variantGroups"
            :key="group.localId"
            class="shopee-var-group-card"
          >
            <div class="shopee-var-group-head">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="shopee-var-tier-pill">Variasi {{ gIdx + 1 }}</span>
                <span v-if="gIdx === 0" class="form-hint">
                  Klik kotak foto di kiri tiap pilihan untuk menambah foto varian (seperti Shopee).
                </span>
              </div>
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                style="color: var(--accent-danger);"
                :disabled="saving"
                title="Hapus variasi ini"
                @click="removeVariantGroup(gIdx)"
              >
                <span class="material-symbols-rounded" style="font-size: 17px;">close</span>
                <span>Hapus</span>
              </button>
            </div>

            <div class="shopee-var-row">
              <label class="shopee-var-label">
                Nama Variasi <span class="required">*</span>
              </label>
              <div class="shopee-var-field">
                <input
                  v-model="group.name"
                  type="text"
                  class="form-control"
                  style="max-width: 320px;"
                  :placeholder="gIdx === 0 ? 'Contoh: Warna / Tipe' : 'Contoh: Ukuran / Size'"
                  :disabled="saving"
                  @input="syncMatrixFromGroups"
                />
              </div>
            </div>

            <div class="shopee-var-row">
              <label class="shopee-var-label">
                Pilihan <span class="required">*</span>
              </label>
              <div class="shopee-var-field">
                <div class="shopee-var-options-grid">
                  <div
                    v-for="(opt, oIdx) in group.options"
                    :key="opt.localId"
                    class="shopee-var-option-wrap"
                  >
                    <div class="shopee-var-option-item">
                      <!-- Photo Box for Variasi 1 -->
                      <button
                        v-if="gIdx === 0"
                        type="button"
                        class="shopee-var-photo-btn"
                        :class="{ 'has-photo': Boolean(opt.imageUrl && opt.imageUrl.trim()), 'is-open': opt.editingPhoto }"
                        :title="opt.imageUrl ? 'Ubah URL foto pilihan ' + (opt.label || '#' + (oIdx + 1)) : 'Tambah URL foto pilihan ini'"
                        :disabled="saving"
                        @click="toggleOptionPhotoEditor(opt)"
                      >
                        <img
                          v-if="opt.imageUrl && opt.imageUrl.trim()"
                          :src="opt.imageUrl.trim()"
                          :alt="opt.label || 'Foto varian'"
                          referrerpolicy="no-referrer"
                        />
                        <span v-else class="material-symbols-rounded" style="font-size: 18px;">add_photo_alternate</span>
                      </button>

                      <input
                        v-model="opt.label"
                        type="text"
                        class="form-control shopee-var-option-input"
                        :placeholder="gIdx === 0 ? 'Mis: Hitam, Putih' : 'Mis: M, L, XL'"
                        :disabled="saving"
                        @input="syncMatrixFromGroups"
                        @keydown.enter.prevent="addOption(gIdx)"
                      />

                      <button
                        type="button"
                        class="btn btn-ghost btn-icon shopee-var-option-del"
                        :disabled="saving || group.options.length <= 1"
                        title="Hapus pilihan"
                        aria-label="Hapus pilihan"
                        @click="removeOption(gIdx, oIdx)"
                      >
                        <span class="material-symbols-rounded" style="font-size: 17px;">delete</span>
                      </button>
                    </div>

                    <!-- Inline URL Input for Variasi 1 option photo -->
                    <div v-if="gIdx === 0 && opt.editingPhoto" class="shopee-var-photo-popover">
                      <input
                        v-model="opt.imageUrl"
                        type="url"
                        class="form-control"
                        style="font-size: 12px; padding: 6px 8px; min-height: 32px;"
                        placeholder="Tempel URL foto varian (https://...)"
                        :disabled="saving"
                        @input="syncMatrixFromGroups"
                        @keydown.enter.prevent="opt.editingPhoto = false"
                      />
                      <button
                        v-if="opt.imageUrl"
                        type="button"
                        class="btn btn-ghost btn-sm"
                        style="color: var(--accent-danger); padding: 0 6px; min-height: 30px;"
                        title="Hapus foto pilihan"
                        @click="clearOptionPhoto(opt)"
                      >
                        <span class="material-symbols-rounded" style="font-size: 16px;">close</span>
                      </button>
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        style="padding: 0 8px; min-height: 30px;"
                        @click="opt.editingPhoto = false"
                      >
                        OK
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    class="shopee-var-add-opt-btn"
                    :disabled="saving"
                    @click="addOption(gIdx)"
                  >
                    <span class="material-symbols-rounded" style="font-size: 17px;">add</span>
                    <span>Tambah Pilihan</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Tombol Tambah Variasi 2 (Maks 2 grup, persis Shopee) -->
          <div v-if="variantGroups.length === 1" class="shopee-var-add-second-wrap">
            <button
              type="button"
              class="shopee-var-add-second-btn"
              :disabled="saving"
              @click="addSecondVariantGroup"
            >
              <span class="material-symbols-rounded" style="font-size: 18px;">add</span>
              <span>Tambah Variasi 2 (Opsional — mis. Ukuran / Size)</span>
            </button>
          </div>
        </div>

        <!-- Header Daftar Variasi + Tombol Manual saat tanpa variasi 2-tier -->
        <div class="shopee-matrix-header">
          <div>
            <h4 style="margin: 0; font-size: 14.5px; font-weight: 700;">
              {{
                activeGroups.length > 0
                  ? 'Daftar Variasi (' + templateRows.length + ' kombinasi)'
                  : denganSisi
                    ? 'Daftar Varian & Template Sisi (' + templateRows.length + ')'
                    : 'Daftar Varian Produk (' + templateRows.length + ')'
              }}
            </h4>
            <div class="form-hint" style="margin-top: 2px;">
              {{
                activeGroups.length > 0
                  ? 'Perubahan nama atau pilihan variasi otomatis memperbarui tabel tanpa menghapus HPP, SKU, Model ID, maupun sisi yang sudah diisi.'
                  : denganSisi
                    ? 'Tambahkan template sisi manual (mis. "2 Logo + A6", "4 Sisi Semua Design Sama") atau klik "Aktifkan Variasi" di atas.'
                    : 'Mode Tanpa Sisi aktif. Daftar varian bersifat opsional untuk HPP/SKU per varian.'
              }}
            </div>
          </div>

          <button
            v-if="variantGroups.length === 0"
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="saving"
            @click="addManualTemplateRow"
          >
            <span class="material-symbols-rounded" style="font-size: 17px;">add</span>
            <span>Tambah Varian / Template</span>
          </button>
        </div>

        <!-- Bar "Terapkan ke Semua" (Bulk Apply ala Shopee!) -->
        <div v-if="templateRows.length > 0" class="shopee-bulk-bar">
          <div class="shopee-bulk-bar-label">
            <span class="material-symbols-rounded" style="font-size: 17px; color: var(--accent-info);">auto_awesome</span>
            <span>Terapkan Massal</span>
          </div>

          <div class="shopee-bulk-controls">
            <select
              v-if="bulkFilterOptions.length > 0"
              v-model="bulkFilterKey"
              class="form-select shopee-bulk-select"
              :disabled="saving"
              aria-label="Filter target varian untuk terapkan massal"
            >
              <option value="__all__">Semua Varian ({{ templateRows.length }})</option>
              <option
                v-for="fOpt in bulkFilterOptions"
                :key="fOpt.key"
                :value="fOpt.key"
              >
                {{ fOpt.label }} ({{ fOpt.count }})
              </option>
            </select>

            <div class="input-prefix-wrap shopee-bulk-hpp">
              <span class="input-prefix-label">Rp</span>
              <input
                v-model="bulkHpp"
                type="number"
                min="0"
                step="100"
                class="form-control"
                placeholder="HPP (Rp)"
                :disabled="saving"
              />
            </div>

            <template v-if="denganSisi">
              <select
                v-model="bulkDenganSisi"
                class="form-select shopee-bulk-sisi-select"
                :disabled="saving"
                aria-label="Atur status sisi massal"
              >
                <option value="">Status Sisi: Jangan ubah</option>
                <option value="on">Sisi: ON</option>
                <option value="off">Sisi: OFF</option>
              </select>

              <input
                v-model="bulkSidesText"
                type="text"
                class="form-control shopee-bulk-sides-input"
                placeholder="Sisi (pisah koma, mis. Depan, Belakang)"
                :disabled="saving || bulkDenganSisi === 'off'"
              />
            </template>

            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="saving || !canApplyBulk"
              @click="applyBulkToMatrix"
            >
              <span class="material-symbols-rounded" style="font-size: 16px;">done_all</span>
              <span>{{ bulkFilterKey === '__all__' ? 'Terapkan ke Semua' : 'Terapkan ke Terpilih' }}</span>
            </button>
          </div>
        </div>

        <!-- Tabel Matrix Daftar Variasi (Shopee-style table) -->
        <div v-if="templateRows.length > 0" class="shopee-matrix-wrap">
          <table class="shopee-matrix-table">
            <thead>
              <tr>
                <template v-if="activeGroups.length > 0">
                  <th style="min-width: 155px;">{{ activeGroups[0].name }}</th>
                  <th v-if="activeGroups.length > 1" style="min-width: 120px;">{{ activeGroups[1].name }}</th>
                </template>
                <th v-else style="min-width: 200px;">Nama Varian / Template <span class="required">*</span></th>

                <th style="min-width: 140px;">HPP (Rp)</th>
                <th style="min-width: 175px;">SKU / Info Shopee</th>
                <th v-if="denganSisi" style="min-width: 112px;">Dengan Sisi</th>
                <th v-if="denganSisi" style="min-width: 240px;">Template Sisi</th>
                <th v-if="variantGroups.length === 0" style="width: 52px; text-align: center;">Aksi</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, rIdx) in templateRows"
                :key="row.localId"
                :class="{ 'is-bulk-highlight': bulkFilterKey !== '__all__' && matchesBulkFilter(row) }"
              >
                <!-- Kolom Variasi 1 & 2 (Mode Variasi Aktif) -->
                <template v-if="activeGroups.length > 0">
                  <td>
                    <div class="shopee-matrix-var1-cell">
                      <img
                        v-if="row.imageUrl"
                        :src="row.imageUrl"
                        :alt="row.tierValues[0] || row.namaTemplate"
                        class="shopee-matrix-thumb"
                        referrerpolicy="no-referrer"
                      />
                      <span v-else class="shopee-matrix-thumb-placeholder">
                        <span class="material-symbols-rounded" style="font-size: 16px;">image</span>
                      </span>
                      <div>
                        <div class="shopee-matrix-var-name">{{ row.tierValues[0] || row.namaTemplate }}</div>
                        <div v-if="activeGroups.length === 1 && row.modelSku" class="form-hint" style="font-size: 11px;">
                          SKU: {{ row.modelSku }}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td v-if="activeGroups.length > 1">
                    <span class="shopee-matrix-var2-pill">{{ row.tierValues[1] || '-' }}</span>
                  </td>
                </template>

                <!-- Kolom Nama Varian Manual (Mode Tanpa Group Variasi) -->
                <td v-else>
                  <input
                    v-model="row.namaTemplate"
                    type="text"
                    class="form-control shopee-matrix-input"
                    placeholder="Contoh: 2 Logo + A6, 4 Sisi Sama"
                    :disabled="saving"
                    required
                  />
                </td>

                <!-- Kolom HPP (Rp) -->
                <td>
                  <div class="input-prefix-wrap shopee-matrix-hpp-wrap">
                    <span class="input-prefix-label">Rp</span>
                    <input
                      v-model="row.hppPerPcs"
                      type="number"
                      min="0"
                      step="100"
                      class="form-control shopee-matrix-input"
                      placeholder="Default"
                      :disabled="saving"
                    />
                  </div>
                </td>

                <!-- Kolom SKU / Harga Shopee / Model ID -->
                <td>
                  <input
                    v-model="row.modelSku"
                    type="text"
                    class="form-control shopee-matrix-input"
                    placeholder="SKU varian (opsional)"
                    :disabled="saving"
                  />
                  <div class="shopee-matrix-meta-row">
                    <span v-if="row.price > 0" class="shopee-meta-chip is-price" title="Harga dari Shopee">
                      {{ formatRupiah(row.price) }}
                    </span>
                    <span v-if="row.stock > 0" class="shopee-meta-chip" title="Stok Shopee">
                      Stok: {{ row.stock }}
                    </span>
                    <span
                      v-for="(mId, mIdx) in (row.shopeeModelIds || [])"
                      :key="mId"
                      class="shopee-meta-chip is-model"
                    >
                      <span>ID: {{ mId }}</span>
                      <button
                        type="button"
                        class="shopee-meta-chip-x"
                        title="Lepas ikatan Model ID ini"
                        :disabled="saving"
                        @click="row.shopeeModelIds.splice(mIdx, 1)"
                      >
                        &times;
                      </button>
                    </span>
                  </div>
                  <input
                    v-model="row.shopeeKeywordsText"
                    type="text"
                    class="form-control shopee-matrix-kw-input"
                    placeholder="Alias Shopee (pisah koma)"
                    :disabled="saving"
                  />
                </td>

                <!-- Kolom Toggle Dengan Sisi per Varian -->
                <td v-if="denganSisi">
                  <label class="toggle-switch-inline" :class="{ 'is-on': row.denganSisi }">
                    <input
                      v-model="row.denganSisi"
                      type="checkbox"
                      :disabled="saving"
                      style="display: none;"
                    />
                    <span class="toggle-switch-track">
                      <span class="toggle-switch-thumb"></span>
                    </span>
                    <span class="toggle-switch-label">{{ row.denganSisi ? 'ON' : 'OFF' }}</span>
                  </label>
                </td>

                <!-- Kolom Template Sisi (Dynamic Chips + Inline Add) -->
                <td v-if="denganSisi">
                  <div v-if="row.denganSisi" class="shopee-side-cell">
                    <div class="shopee-side-chips-wrap">
                      <span
                        v-for="(side, sIdx) in row.sisiList"
                        :key="side + '_' + sIdx"
                        class="shopee-side-chip"
                      >
                        <span>{{ side }}</span>
                        <button
                          type="button"
                          class="shopee-side-chip-del"
                          title="Hapus sisi"
                          :disabled="saving"
                          @click="removeSideChip(row, sIdx)"
                        >
                          &times;
                        </button>
                      </span>
                      <span v-if="!row.sisiList.length" class="form-hint" style="color: var(--accent-danger); font-size: 11.5px;">
                        Minimal 1 sisi wajib diisi
                      </span>
                    </div>

                    <div class="shopee-side-add-row">
                      <input
                        v-model="row.newSideInput"
                        type="text"
                        class="form-control shopee-side-input"
                        placeholder="Tambah sisi (Enter), mis. Depan, Belakang"
                        :disabled="saving"
                        @keydown.enter.prevent="addSideChip(row)"
                      />
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm shopee-side-add-btn"
                        :disabled="saving || !(row.newSideInput || '').trim()"
                        title="Tambah sisi ke varian ini"
                        @click="addSideChip(row)"
                      >
                        <span class="material-symbols-rounded" style="font-size: 16px;">add</span>
                      </button>
                    </div>
                  </div>
                  <span v-else class="form-hint" style="font-size: 12px;">
                    Tanpa sisi sablon
                  </span>
                </td>

                <!-- Kolom Hapus (hanya di mode manual) -->
                <td v-if="variantGroups.length === 0" style="text-align: center;">
                  <button
                    type="button"
                    class="btn btn-ghost btn-icon"
                    style="color: var(--accent-danger);"
                    :disabled="saving || (denganSisi && templateRows.length <= 1)"
                    title="Hapus varian"
                    @click="removeManualTemplateRow(rIdx)"
                  >
                    <span class="material-symbols-rounded" style="font-size: 18px;">delete</span>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-else class="shopee-matrix-empty">
          <span class="material-symbols-rounded" style="font-size: 24px; opacity: 0.6;">layers</span>
          <div>
            {{
              variantGroups.length > 0
                ? 'Isi Nama Variasi dan minimal 1 Pilihan di atas untuk menampilkan Tabel Daftar Variasi.'
                : 'Belum ada varian terdaftar. Klik "Aktifkan Variasi" atau "Tambah Varian / Template" jika diperlukan.'
            }}
          </div>
        </div>
      </div>
    </section>

    <!-- =====================================================
         CARD 3: INTEGRASI & MAPPING SHOPEE (COLLAPSIBLE)
         ===================================================== -->
    <section class="card produk-form-card">
      <button
        type="button"
        class="produk-form-collapsible-head"
        :aria-expanded="shopeeSectionOpen"
        @click="shopeeSectionOpen = !shopeeSectionOpen"
      >
        <div class="produk-form-card-title">
          <span class="produk-form-step-icon is-shopee">
            <span class="material-symbols-rounded" style="font-size: 19px;">storefront</span>
          </span>
          <div style="text-align: left;">
            <h3>Integrasi &amp; Mapping Shopee (Opsional)</h3>
            <p>
              Hubungkan produk ini dengan Shopee Item ID atau kata kunci judul agar sinkronisasi pesanan &amp; profit otomatis cocok.
            </p>
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <span v-if="parsedShopeeItemIds.length" class="shopee-sn-badge" style="cursor: default;">
            {{ parsedShopeeItemIds.length }} Item ID
          </span>
          <span class="material-symbols-rounded" style="font-size: 22px; color: var(--text-muted);">
            {{ shopeeSectionOpen ? 'expand_less' : 'expand_more' }}
          </span>
        </div>
      </button>

      <div v-if="shopeeSectionOpen" class="produk-form-card-body" style="border-top: 1px solid var(--border-color);">
        <div class="form-row-2">
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="mpf-shopee-ids">Shopee Item ID Terhubung</label>
            <input
              id="mpf-shopee-ids"
              v-model="shopeeItemIdsText"
              type="text"
              class="form-control"
              placeholder="Pisahkan koma, mis: 2345678901, 2345678902"
              :disabled="saving"
            />
            <div class="form-hint">Otomatis terisi saat export/import katalog atau sync Shopee.</div>
          </div>

          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="mpf-shopee-keywords">Kata Kunci Judul Shopee</label>
            <input
              id="mpf-shopee-keywords"
              v-model="shopeeKeywordsText"
              type="text"
              class="form-control"
              placeholder="Pisahkan koma, mis: kaos combed 30s, kaos custom"
              :disabled="saving"
            />
            <div class="form-hint">Jika judul produk di Shopee mengandung kata ini, otomatis terhubung.</div>
          </div>
        </div>
      </div>
    </section>

    <!-- =====================================================
         STICKY BOTTOM ACTION BAR (SHOPEE SELLER CENTRE STYLE)
         ===================================================== -->
    <div class="card produk-form-sticky-footer">
      <div class="produk-form-sticky-summary">
        <strong>{{ namaProduk.trim() || 'Produk Baru' }}</strong>
        <span class="form-hint">
          {{ galleryImages.length }} foto &bull;
          {{ templateRows.length }} varian &bull;
          {{ denganSisi ? 'Dengan Sisi Sablon' : 'Tanpa Sisi' }}
        </span>
      </div>

      <div class="action-group" style="flex-wrap: wrap;">
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="saving"
          @click="$emit('back')"
        >
          Batal
        </button>
        <button type="submit" class="btn btn-primary" :disabled="saving">
          <span v-if="saving" class="spinner spinner-sm"></span>
          <span v-else class="material-symbols-rounded" style="font-size: 18px;">save</span>
          <span>
            {{
              saving
                ? 'Menyimpan...'
                : isEditMode
                  ? 'Simpan Perubahan'
                  : 'Simpan Produk'
            }}
          </span>
        </button>
      </div>
    </div>
  </form>
</div>
</template>

<script>
import { ZcpMasterService } from '../services/masterService.js';

var uidSeq = 1;
function nextUid(prefix) {
  uidSeq += 1;
  return (prefix || 'id') + '_' + uidSeq;
}

function normalizeGroupOption(rawOpt) {
  if (rawOpt && typeof rawOpt === 'object') {
    return {
      localId: nextUid('opt'),
      label: String(rawOpt.label || rawOpt.name || rawOpt.value || '').trim(),
      imageUrl: String(rawOpt.imageUrl || rawOpt.image || '').trim(),
      editingPhoto: false
    };
  }
  return {
    localId: nextUid('opt'),
    label: String(rawOpt || '').trim(),
    imageUrl: '',
    editingPhoto: false
  };
}

function makeVariantGroup(name, rawOptions) {
  var opts = Array.isArray(rawOptions) && rawOptions.length
    ? rawOptions.map(normalizeGroupOption).filter(function (o) {
        return Boolean(o.label);
      })
    : [];
  if (!opts.length) {
    opts = [
      { localId: nextUid('opt'), label: '', imageUrl: '', editingPhoto: false }
    ];
  }
  return {
    localId: nextUid('vg'),
    name: String(name || ''),
    options: opts
  };
}

function makeMatrixRow(namaTemplate, sideValues, persistentId, extra) {
  var ex = extra && typeof extra === 'object' ? extra : {};
  var sides = Array.isArray(sideValues)
    ? sideValues
        .map(function (s) {
          return String(s || '').trim();
        })
        .filter(Boolean)
    : [];
  return {
    localId: nextUid('row'),
    id: persistentId || 'tpl_' + Date.now() + '_' + uidSeq,
    comboKey: ex.comboKey || '',
    namaTemplate: String(namaTemplate || ''),
    denganSisi: typeof ex.denganSisi === 'boolean' ? ex.denganSisi : true,
    sisiList: sides,
    newSideInput: '',
    imageUrl: String(ex.imageUrl || '').trim(),
    variantAttributes:
      ex.variantAttributes && typeof ex.variantAttributes === 'object'
        ? Object.assign({}, ex.variantAttributes)
        : {},
    tierValues: Array.isArray(ex.tierValues) ? ex.tierValues.slice() : [],
    modelSku: String(ex.modelSku || ''),
    price: Number(ex.price) > 0 ? Math.round(Number(ex.price)) : 0,
    stock: Number(ex.stock) > 0 ? Math.round(Number(ex.stock)) : 0,
    hppPerPcs:
      ex.hppPerPcs !== undefined && ex.hppPerPcs !== null && ex.hppPerPcs !== ''
        ? Number(ex.hppPerPcs)
        : '',
    shopeeModelIds: Array.isArray(ex.shopeeModelIds) ? ex.shopeeModelIds.slice() : [],
    shopeeKeywordsText: Array.isArray(ex.shopeeKeywords) ? ex.shopeeKeywords.join(', ') : '',
    autoCreatedFromShopee: Boolean(ex.autoCreatedFromShopee)
  };
}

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

export default {
  name: 'MasterProdukFormView',
  props: {
    mode: {
      type: String,
      default: 'create'
    },
    produk: {
      type: Object,
      default: null
    },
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
    userRole: {
      type: String,
      default: 'superadmin'
    }
  },
  emits: ['back', 'saved', 'notify'],
  data: function () {
    return {
      editingId: null,
      namaProduk: '',
      selectedKategoriKey: '',
      snapshotKategoriId: '',
      snapshotKategoriName: '',
      hppDefault: 0,
      galleryImages: [],
      newImageUrl: '',
      denganSisi: true,
      variantGroups: [],
      templateRows: [],
      shopeeItemIdsText: '',
      shopeeKeywordsText: '',
      autoCreatedFromShopee: false,
      shopeeSectionOpen: false,
      bulkFilterKey: '__all__',
      bulkHpp: '',
      bulkDenganSisi: '',
      bulkSidesText: '',
      formError: '',
      saving: false
    };
  },
  computed: {
    isEditMode: function () {
      return this.mode === 'edit' && Boolean(this.editingId);
    },
    selectedKategoriObj: function () {
      var key = this.selectedKategoriKey;
      if (!key || key === '__snapshot__') return null;
      for (var i = 0; i < this.kategoriProdukList.length; i++) {
        if (this.kategoriProdukList[i].id === key) {
          return this.kategoriProdukList[i];
        }
      }
      return null;
    },
    activeGroups: function () {
      var out = [];
      for (var i = 0; i < this.variantGroups.length; i++) {
        var g = this.variantGroups[i];
        var gName = (g.name || '').trim();
        var cleanOpts = (g.options || []).filter(function (o) {
          return Boolean((o.label || '').trim());
        });
        if (gName && cleanOpts.length) {
          out.push({
            localId: g.localId,
            name: gName,
            options: cleanOpts
          });
        }
      }
      return out;
    },
    parsedShopeeItemIds: function () {
      return parseCommaList(this.shopeeItemIdsText);
    },
    bulkFilterOptions: function () {
      var opts = [];
      var rows = this.templateRows || [];
      this.activeGroups.forEach(function (g) {
        g.options.forEach(function (o) {
          var labelText = (o.label || '').trim();
          if (!labelText) return;
          var key = g.name + '::' + labelText;
          var count = rows.filter(function (r) {
            return r.variantAttributes && r.variantAttributes[g.name] === labelText;
          }).length;
          if (count > 0) {
            opts.push({
              key: key,
              label: g.name + ': ' + labelText,
              count: count
            });
          }
        });
      });
      return opts;
    },
    canApplyBulk: function () {
      var hasHpp = this.bulkHpp !== '' && this.bulkHpp !== null && this.bulkHpp !== undefined;
      var hasSisiToggle = this.denganSisi && Boolean(this.bulkDenganSisi);
      var hasSides = this.denganSisi && this.bulkDenganSisi !== 'off' && Boolean((this.bulkSidesText || '').trim());
      return hasHpp || hasSisiToggle || hasSides;
    }
  },
  watch: {
    mode: {
      immediate: false,
      handler: function () {
        this.hydrateForm();
      }
    },
    produk: {
      immediate: true,
      handler: function () {
        this.hydrateForm();
      }
    }
  },
  methods: {
    formatRupiah: function (val) {
      return 'Rp ' + Math.round(Number(val) || 0).toLocaleString('id-ID');
    },
    hydrateForm: function () {
      this.formError = '';
      this.newImageUrl = '';
      this.bulkFilterKey = '__all__';
      this.bulkHpp = '';
      this.bulkDenganSisi = '';
      this.bulkSidesText = '';

      if (this.mode === 'edit' && this.produk && this.produk.id) {
        var item = this.produk;
        this.editingId = item.id;
        this.namaProduk = item.namaProduk || '';

        var matchedKat = this.kategoriProdukList.find(function (k) {
          return (
            (item.kategoriId && k.id === item.kategoriId) ||
            (item.namaKategori && k.namaKategori === item.namaKategori)
          );
        });
        this.selectedKategoriKey = matchedKat
          ? matchedKat.id
          : item.namaKategori
            ? '__snapshot__'
            : '';
        this.snapshotKategoriId = item.kategoriId || '';
        this.snapshotKategoriName = item.namaKategori || '';
        this.hppDefault = Number(item.hppDefault) || 0;

        // Build gallery images deduplicated, keeping imageUrl first
        var imgs = [];
        var seenImg = {};
        var pushImg = function (u) {
          var clean = String(u || '').trim();
          if (clean && !seenImg[clean]) {
            seenImg[clean] = true;
            imgs.push(clean);
          }
        };
        if (item.imageUrl) pushImg(item.imageUrl);
        if (Array.isArray(item.images)) {
          item.images.forEach(pushImg);
        }
        this.galleryImages = imgs;

        this.denganSisi = typeof item.denganSisi === 'boolean' ? item.denganSisi : true;
        this.shopeeItemIdsText = Array.isArray(item.shopeeItemIds)
          ? item.shopeeItemIds.join(', ')
          : '';
        this.shopeeKeywordsText = Array.isArray(item.shopeeKeywords)
          ? item.shopeeKeywords.join(', ')
          : '';
        this.autoCreatedFromShopee = Boolean(item.autoCreatedFromShopee);
        this.shopeeSectionOpen = Boolean(
          this.shopeeItemIdsText || this.shopeeKeywordsText
        );

        var normalizedGroups = Array.isArray(item.variantGroups)
          ? item.variantGroups.slice(0, 2).map(function (vg) {
              return makeVariantGroup(vg.name || vg.namaGroup, vg.options);
            })
          : [];
        this.variantGroups = normalizedGroups;

        var normalizedTpls =
          ZcpMasterService && ZcpMasterService.normalizeTemplateSisiList
            ? ZcpMasterService.normalizeTemplateSisiList(
                item.templateSisi,
                item.namaSisi,
                item.denganSisi
              )
            : Array.isArray(item.templateSisi)
              ? item.templateSisi
              : [];

        // Map option photo lookup from tier 1 group and backfill option photos from template rows if missing
        var optPhotoMap = {};
        if (normalizedGroups[0]) {
          normalizedGroups[0].options.forEach(function (o) {
            if (o.label && o.imageUrl) {
              optPhotoMap[o.label.toLowerCase()] = o.imageUrl;
            }
          });
          normalizedTpls.forEach(function (tpl) {
            if (!tpl || !tpl.imageUrl) return;
            var t0 =
              (Array.isArray(tpl.tierValues) && tpl.tierValues[0]) ||
              (tpl.variantAttributes && tpl.variantAttributes[normalizedGroups[0].name]) ||
              '';
            var t0Low = String(t0 || '').trim().toLowerCase();
            if (t0Low && !optPhotoMap[t0Low]) {
              var matchedOpt = normalizedGroups[0].options.find(function (o) {
                return (o.label || '').trim().toLowerCase() === t0Low;
              });
              if (matchedOpt && !matchedOpt.imageUrl) {
                matchedOpt.imageUrl = String(tpl.imageUrl).trim();
                optPhotoMap[t0Low] = matchedOpt.imageUrl;
              }
            }
          });
        }

        var self = this;
        this.templateRows = normalizedTpls.length
          ? normalizedTpls.map(function (tpl) {
              var tv = Array.isArray(tpl.tierValues) ? tpl.tierValues : [];
              var fallbackImg =
                tpl.imageUrl ||
                (tv[0] && optPhotoMap[String(tv[0]).toLowerCase()]) ||
                '';
              return makeMatrixRow(tpl.namaTemplate, tpl.sisiList, tpl.id, {
                denganSisi: tpl.denganSisi,
                imageUrl: fallbackImg,
                variantAttributes: tpl.variantAttributes,
                tierValues: tv,
                modelSku: tpl.modelSku,
                price: tpl.price,
                stock: tpl.stock,
                hppPerPcs: tpl.hppPerPcs,
                shopeeModelIds: tpl.shopeeModelIds,
                shopeeKeywords: tpl.shopeeKeywords,
                autoCreatedFromShopee: tpl.autoCreatedFromShopee
              });
            })
          : this.denganSisi && !normalizedGroups.length
            ? [makeMatrixRow('', ['Depan', 'Belakang'], '', { denganSisi: true })]
            : [];

        // Bind comboKeys if variant groups exist so renaming options preserves row state
        if (normalizedGroups.length > 0) {
          this.bindComboKeysToExistingRows();
          this.syncMatrixFromGroups();
        }
      } else {
        this.editingId = null;
        this.namaProduk = '';
        this.selectedKategoriKey = '';
        this.snapshotKategoriId = '';
        this.snapshotKategoriName = '';
        this.hppDefault = 0;
        this.galleryImages = [];
        this.denganSisi = true;
        this.variantGroups = [];
        this.templateRows = [
          makeMatrixRow('', ['Depan', 'Belakang'], '', { denganSisi: true })
        ];
        this.shopeeItemIdsText = '';
        this.shopeeKeywordsText = '';
        this.autoCreatedFromShopee = false;
        this.shopeeSectionOpen = false;
      }

      this.$nextTick(function () {
        if (this.$refs.produkNameInput) {
          this.$refs.produkNameInput.focus();
        }
      });
    },
    bindComboKeysToExistingRows: function () {
      var groups = this.activeGroups;
      if (!groups.length) return;
      this.templateRows.forEach(function (row) {
        var ids = [];
        for (var i = 0; i < groups.length; i++) {
          var g = groups[i];
          var val =
            (row.variantAttributes && row.variantAttributes[g.name]) ||
            (Array.isArray(row.tierValues) && row.tierValues[i]) ||
            '';
          var matchedOpt = g.options.find(function (o) {
            return (o.label || '').trim().toLowerCase() === String(val || '').trim().toLowerCase();
          });
          if (matchedOpt) {
            ids.push(matchedOpt.localId);
          }
        }
        if (ids.length === groups.length) {
          row.comboKey = ids.join('::');
        }
      });
    },

    /* ---------- Gallery Photo Handlers ---------- */
    addGalleryImage: function () {
      var url = (this.newImageUrl || '').trim();
      if (!url) return;
      if (this.galleryImages.length >= 12) {
        this.$emit('notify', {
          type: 'warning',
          message: 'Maksimal 12 foto produk per galeri.'
        });
        return;
      }
      if (this.galleryImages.indexOf(url) !== -1) {
        this.$emit('notify', {
          type: 'info',
          message: 'URL foto tersebut sudah ada di galeri produk.'
        });
        this.newImageUrl = '';
        return;
      }
      this.galleryImages.push(url);
      this.newImageUrl = '';
    },
    setMainImage: function (idx) {
      if (idx <= 0 || idx >= this.galleryImages.length || this.saving) return;
      var chosen = this.galleryImages.splice(idx, 1)[0];
      this.galleryImages.unshift(chosen);
    },
    removeGalleryImage: function (idx) {
      if (this.saving) return;
      this.galleryImages.splice(idx, 1);
    },

    /* ---------- Shopee Variation Builder Handlers ---------- */
    enableVariations: function () {
      if (this.variantGroups.length >= 2) return;
      this.variantGroups.push(makeVariantGroup('Warna', []));
    },
    addSecondVariantGroup: function () {
      if (this.variantGroups.length >= 2) return;
      this.variantGroups.push(makeVariantGroup('Ukuran', []));
    },
    removeVariantGroup: function (gIdx) {
      this.variantGroups.splice(gIdx, 1);
      if (this.variantGroups.length > 0) {
        this.syncMatrixFromGroups();
      } else {
        // Returning to manual mode: keep existing rows editable or seed 1 if denganSisi ON
        if (!this.templateRows.length && this.denganSisi) {
          this.templateRows.push(
            makeMatrixRow('', ['Depan', 'Belakang'], '', { denganSisi: true })
          );
        }
      }
      this.bulkFilterKey = '__all__';
    },
    addOption: function (gIdx) {
      var group = this.variantGroups[gIdx];
      if (!group) return;
      group.options.push({
        localId: nextUid('opt'),
        label: '',
        imageUrl: '',
        editingPhoto: false
      });
    },
    removeOption: function (gIdx, oIdx) {
      var group = this.variantGroups[gIdx];
      if (!group || group.options.length <= 1) return;
      group.options.splice(oIdx, 1);
      this.syncMatrixFromGroups();
    },
    toggleOptionPhotoEditor: function (opt) {
      if (!opt) return;
      var nextState = !opt.editingPhoto;
      if (this.variantGroups[0]) {
        this.variantGroups[0].options.forEach(function (o) {
          o.editingPhoto = false;
        });
      }
      opt.editingPhoto = nextState;
    },
    clearOptionPhoto: function (opt) {
      if (!opt) return;
      opt.imageUrl = '';
      this.syncMatrixFromGroups();
    },
    syncMatrixFromGroups: function () {
      var groups = this.activeGroups;
      if (!groups.length) {
        return;
      }

      // Build cartesian product of active variation groups
      var combos = [{ optIds: [], values: [], attrs: {}, imageUrl: '' }];
      groups.forEach(function (grp, gIdx) {
        var next = [];
        combos.forEach(function (c) {
          grp.options.forEach(function (opt) {
            var labelText = (opt.label || '').trim();
            if (!labelText) return;
            var nextAttrs = Object.assign({}, c.attrs);
            nextAttrs[grp.name] = labelText;
            next.push({
              optIds: c.optIds.concat([opt.localId]),
              values: c.values.concat([labelText]),
              attrs: nextAttrs,
              imageUrl: gIdx === 0 ? (opt.imageUrl || '').trim() : c.imageUrl
            });
          });
        });
        combos = next;
      });

      if (combos.length > 200) {
        this.formError = 'Kombinasi variasi melebihi batas maksimal 200 varian.';
        return;
      }

      // Index existing rows by comboKey, tierValues key, and namaTemplate (case-insensitive)
      var byComboKey = {};
      var byTierKey = {};
      var byNameKey = {};
      this.templateRows.forEach(function (row) {
        if (row.comboKey) byComboKey[row.comboKey] = row;
        if (Array.isArray(row.tierValues) && row.tierValues.length) {
          byTierKey[row.tierValues.join('|').toLowerCase()] = row;
        }
        var nKey = (row.namaTemplate || '').trim().toLowerCase();
        if (nKey) byNameKey[nKey] = row;
      });

      var usedRows = {};
      var self = this;
      this.templateRows = combos.map(function (c) {
        var comboKey = c.optIds.join('::');
        var tierKey = c.values.join('|').toLowerCase();
        var comboName = c.values.join(', ');
        var nameKey = comboName.toLowerCase();

        var existing =
          (byComboKey[comboKey] && !usedRows[byComboKey[comboKey].localId] ? byComboKey[comboKey] : null) ||
          (byTierKey[tierKey] && !usedRows[byTierKey[tierKey].localId] ? byTierKey[tierKey] : null) ||
          (byNameKey[nameKey] && !usedRows[byNameKey[nameKey].localId] ? byNameKey[nameKey] : null);

        if (existing) {
          usedRows[existing.localId] = true;
          existing.comboKey = comboKey;
          existing.namaTemplate = comboName;
          existing.variantAttributes = c.attrs;
          existing.tierValues = c.values;
          // Sync tier-1 option image if set on option, or clear if option cleared while keeping explicit non-matching fallback only when option has none?
          // Best UX: Variasi 1 option image always reflects onto its rows.
          existing.imageUrl = c.imageUrl || '';
          return existing;
        }

        return makeMatrixRow(
          comboName,
          self.denganSisi ? ['Depan', 'Belakang'] : [],
          '',
          {
            comboKey: comboKey,
            denganSisi: self.denganSisi,
            imageUrl: c.imageUrl || '',
            variantAttributes: c.attrs,
            tierValues: c.values
          }
        );
      });

      // Reset bulk filter if selected option no longer exists
      if (this.bulkFilterKey !== '__all__') {
        var stillExists = this.bulkFilterOptions.some(function (f) {
          return f.key === self.bulkFilterKey;
        });
        if (!stillExists) {
          this.bulkFilterKey = '__all__';
        }
      }
    },

    /* ---------- Manual Rows & Side Chips ---------- */
    addManualTemplateRow: function () {
      this.templateRows.push(
        makeMatrixRow(
          '',
          this.denganSisi ? ['Depan', 'Belakang'] : [],
          '',
          { denganSisi: this.denganSisi }
        )
      );
    },
    removeManualTemplateRow: function (idx) {
      if (this.denganSisi && this.templateRows.length <= 1) return;
      this.templateRows.splice(idx, 1);
    },
    addSideChip: function (row) {
      if (!row) return;
      var additions = parseCommaList(row.newSideInput);
      if (!additions.length) return;
      var existingLower = {};
      (row.sisiList || []).forEach(function (s) {
        existingLower[s.toLowerCase()] = true;
      });
      additions.forEach(function (s) {
        if (!existingLower[s.toLowerCase()]) {
          existingLower[s.toLowerCase()] = true;
          row.sisiList.push(s);
        }
      });
      row.newSideInput = '';
    },
    removeSideChip: function (row, sIdx) {
      if (!row || !Array.isArray(row.sisiList)) return;
      row.sisiList.splice(sIdx, 1);
    },

    /* ---------- Bulk Apply ("Terapkan ke Semua") ---------- */
    matchesBulkFilter: function (row) {
      if (this.bulkFilterKey === '__all__') return true;
      var parts = this.bulkFilterKey.split('::');
      if (parts.length < 2) return true;
      var gName = parts[0];
      var optLabel = parts.slice(1).join('::');
      return Boolean(row.variantAttributes && row.variantAttributes[gName] === optLabel);
    },
    applyBulkToMatrix: function () {
      if (!this.canApplyBulk) return;
      var hasHpp = this.bulkHpp !== '' && this.bulkHpp !== null && this.bulkHpp !== undefined;
      var cleanHpp = hasHpp ? Math.max(0, Math.round(Number(this.bulkHpp) || 0)) : null;
      var parsedSides =
        this.denganSisi && this.bulkDenganSisi !== 'off'
          ? parseCommaList(this.bulkSidesText)
          : [];

      var affected = 0;
      var self = this;
      this.templateRows.forEach(function (row) {
        if (!self.matchesBulkFilter(row)) return;
        affected += 1;
        if (hasHpp) {
          row.hppPerPcs = cleanHpp;
        }
        if (self.denganSisi) {
          if (self.bulkDenganSisi === 'on') {
            row.denganSisi = true;
          } else if (self.bulkDenganSisi === 'off') {
            row.denganSisi = false;
          }
          if (parsedSides.length && row.denganSisi) {
            row.sisiList = parsedSides.slice();
          }
        }
      });

      this.$emit('notify', {
        type: 'success',
        message: 'Pengaturan massal diterapkan ke ' + affected + ' varian.'
      });
    },

    /* ---------- Validation & Save ---------- */
    scrollToError: function () {
      this.$nextTick(function () {
        if (this.$refs.errorBanner && typeof this.$refs.errorBanner.scrollIntoView === 'function') {
          this.$refs.errorBanner.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    },
    saveProduk: async function () {
      this.formError = '';

      // Flush pending side input typed without pressing Enter
      var self = this;
      this.templateRows.forEach(function (row) {
        if ((row.newSideInput || '').trim()) {
          self.addSideChip(row);
        }
      });

      // Flush pending gallery image URL if user pasted without clicking button
      if ((this.newImageUrl || '').trim()) {
        this.addGalleryImage();
      }

      var cleanProduk = (this.namaProduk || '').trim();
      if (!cleanProduk) {
        this.formError = 'Nama produk wajib diisi.';
        this.scrollToError();
        return;
      }

      var duplicateProduk = this.produkList.some(function (item) {
        return (
          item.id !== self.editingId &&
          (item.namaProduk || '').trim().toLowerCase() === cleanProduk.toLowerCase()
        );
      });
      if (duplicateProduk) {
        this.formError = 'Nama produk "' + cleanProduk + '" sudah terdaftar.';
        this.scrollToError();
        return;
      }

      // Build clean variantGroups with { name, options: [{ label, imageUrl }] }
      var cleanVariantGroups = [];
      var seenGroupNames = {};
      for (var g = 0; g < this.variantGroups.length; g++) {
        var grp = this.variantGroups[g];
        var gName = (grp.name || '').trim();
        var seenOpt = {};
        var cleanOpts = [];
        for (var o = 0; o < (grp.options || []).length; o++) {
          var opt = grp.options[o];
          var oLabel = (opt.label || '').trim();
          if (!oLabel) continue;
          var oLow = oLabel.toLowerCase();
          if (seenOpt[oLow]) {
            this.formError =
              'Pilihan "' + oLabel + '" duplikat pada Variasi "' + (gName || '#' + (g + 1)) + '".';
            this.scrollToError();
            return;
          }
          seenOpt[oLow] = true;
          cleanOpts.push({
            label: oLabel,
            imageUrl: g === 0 ? (opt.imageUrl || '').trim() : ''
          });
        }

        if (gName && !cleanOpts.length) {
          this.formError = 'Variasi "' + gName + '" wajib memiliki minimal 1 pilihan.';
          this.scrollToError();
          return;
        }
        if (!gName && cleanOpts.length) {
          this.formError = 'Nama Variasi #' + (g + 1) + ' wajib diisi.';
          this.scrollToError();
          return;
        }
        if (gName && cleanOpts.length) {
          var gLow = gName.toLowerCase();
          if (seenGroupNames[gLow]) {
            this.formError = 'Nama Variasi "' + gName + '" tidak boleh duplikat.';
            this.scrollToError();
            return;
          }
          seenGroupNames[gLow] = true;
          cleanVariantGroups.push({
            name: gName,
            options: cleanOpts
          });
        }
      }

      var seenTemplates = {};
      var cleanTemplates = [];
      for (var t = 0; t < this.templateRows.length; t++) {
        var tpl = this.templateRows[t];
        var tplName = (tpl.namaTemplate || '').trim();
        if (!tplName) {
          this.formError = 'Nama varian / template ke-' + (t + 1) + ' wajib diisi.';
          this.scrollToError();
          return;
        }
        var tplLower = tplName.toLowerCase();
        if (seenTemplates[tplLower]) {
          this.formError = 'Nama varian / template "' + tplName + '" tidak boleh duplikat.';
          this.scrollToError();
          return;
        }
        seenTemplates[tplLower] = true;

        var tplDenganSisi = Boolean(this.denganSisi && tpl.denganSisi);
        var rawSides = [];
        if (tplDenganSisi) {
          var seenSides = {};
          for (var s = 0; s < (tpl.sisiList || []).length; s++) {
            var sideVal = String(tpl.sisiList[s] || '').trim();
            if (!sideVal) continue;
            var sideLower = sideVal.toLowerCase();
            if (!seenSides[sideLower]) {
              seenSides[sideLower] = true;
              rawSides.push(sideVal);
            }
          }
          if (!rawSides.length) {
            this.formError =
              'Varian "' +
              tplName +
              '" wajib memiliki minimal 1 sisi (atau matikan toggle Dengan Sisi varian ini).';
            this.scrollToError();
            return;
          }
        }

        cleanTemplates.push({
          id: tpl.id,
          namaTemplate: tplName,
          denganSisi: tplDenganSisi,
          sisiList: rawSides,
          imageUrl: (tpl.imageUrl || '').trim(),
          variantAttributes: tpl.variantAttributes || {},
          tierValues: Array.isArray(tpl.tierValues) ? tpl.tierValues : [],
          modelSku: (tpl.modelSku || '').trim(),
          price: Number(tpl.price) > 0 ? Math.round(Number(tpl.price)) : 0,
          stock: Number(tpl.stock) > 0 ? Math.round(Number(tpl.stock)) : 0,
          hppPerPcs:
            tpl.hppPerPcs !== '' && tpl.hppPerPcs !== null && tpl.hppPerPcs !== undefined
              ? Math.max(0, Math.round(Number(tpl.hppPerPcs) || 0))
              : null,
          shopeeModelIds: Array.isArray(tpl.shopeeModelIds) ? tpl.shopeeModelIds : [],
          shopeeKeywords: parseCommaList(tpl.shopeeKeywordsText),
          autoCreatedFromShopee: Boolean(tpl.autoCreatedFromShopee)
        });
      }

      if (cleanTemplates.length > 200) {
        this.formError = 'Maksimal 200 varian/template per produk.';
        this.scrollToError();
        return;
      }

      if (this.denganSisi && !cleanTemplates.length) {
        this.formError =
          'Tambahkan minimal 1 varian/template sisi atau matikan toggle "Dengan Sisi Sablon".';
        this.scrollToError();
        return;
      }

      var kategoriId = '';
      var namaKategori = '';
      if (this.selectedKategoriObj) {
        kategoriId = this.selectedKategoriObj.id;
        namaKategori = this.selectedKategoriObj.namaKategori;
      } else if (this.selectedKategoriKey === '__snapshot__') {
        kategoriId = this.snapshotKategoriId;
        namaKategori = this.snapshotKategoriName;
      }

      var cleanPayload = {
        namaProduk: cleanProduk,
        kategoriId: kategoriId,
        namaKategori: namaKategori,
        imageUrl: this.galleryImages[0] || '',
        images: this.galleryImages.slice(),
        denganSisi: Boolean(this.denganSisi),
        variantGroups: cleanVariantGroups,
        hppDefault: Math.max(0, Math.round(Number(this.hppDefault) || 0)),
        shopeeItemIds: parseCommaList(this.shopeeItemIdsText),
        shopeeKeywords: parseCommaList(this.shopeeKeywordsText),
        autoCreatedFromShopee: Boolean(this.isEditMode && this.autoCreatedFromShopee),
        templateSisi: cleanTemplates
      };

      this.saving = true;
      try {
        if (this.isEditMode) {
          await ZcpMasterService.updateProduk(this.editingId, cleanPayload);
          this.$emit('notify', {
            type: 'success',
            message: 'Produk "' + cleanProduk + '" berhasil diperbarui.'
          });
        } else {
          await ZcpMasterService.addProduk(cleanPayload);
          this.$emit('notify', {
            type: 'success',
            message: 'Produk "' + cleanProduk + '" berhasil ditambahkan.'
          });
        }
        this.$emit('saved');
      } catch (err) {
        this.formError = (err && err.message) || 'Gagal menyimpan data produk.';
        this.scrollToError();
      } finally {
        this.saving = false;
      }
    }
  }
};
</script>
