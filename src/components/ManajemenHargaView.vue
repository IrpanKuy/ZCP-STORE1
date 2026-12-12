<template>
  <section class="pricing-view">
    <!-- Guard Superadmin -->
    <div v-if="userRole !== 'superadmin'" class="card empty-state">
      <div class="empty-state-icon">
        <span class="material-symbols-rounded" style="font-size: 32px; color: var(--accent-danger);">lock</span>
      </div>
      <h3>Akses Dibatasi</h3>
      <p>Halaman Manajemen Harga hanya tersedia untuk Superadmin.</p>
    </div>

    <!-- ================================================================
         MODE 2: DETAIL EDITOR PRODUK & SIMULASI HARGA PER VARIAN
         ================================================================ -->
    <template v-else-if="selectedProduct && draft">
      <div class="card">
        <div class="card-body pricing-editor-topbar-body">
          <div class="pricing-editor-head-left">
            <button type="button" class="btn btn-secondary btn-sm" @click="closeEditor">
              <span class="material-symbols-rounded" style="font-size: 18px;">arrow_back</span>
              <span>Kembali ke Daftar</span>
            </button>

            <div class="pricing-editor-product-chip">
              <img
                v-if="selectedProduct.imageUrl"
                :src="selectedProduct.imageUrl"
                :alt="draft.namaProduk"
                class="pricing-thumb-md"
                loading="lazy"
              />
              <div v-else class="pricing-thumb-md pricing-thumb-placeholder">
                <span class="material-symbols-rounded" style="font-size: 24px;">inventory_2</span>
              </div>
              <div class="pricing-editor-product-meta">
                <div class="pricing-editor-title">{{ draft.namaProduk || selectedProduct.namaProduk }}</div>
                <div class="pricing-badges-row">
                  <span v-if="selectedShopeeItemId" class="pricing-badge pricing-badge-shopee">
                    Shopee ID: {{ selectedShopeeItemId }}
                  </span>
                  <span v-else class="pricing-badge pricing-badge-neutral">Produk Lokal</span>
                  <span v-if="selectedProduct.namaKategori" class="pricing-badge pricing-badge-info">
                    {{ selectedProduct.namaKategori }}
                  </span>
                  <span
                    class="pricing-badge"
                    :class="draft.override.useCustom ? 'pricing-badge-warning' : 'pricing-badge-neutral'"
                  >
                    {{ draft.override.useCustom ? 'Tarif Override Produk' : 'Tarif Global' }}
                  </span>
                  <span class="pricing-badge pricing-badge-neutral">
                    {{ draft.variants.length }} Varian
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div class="pricing-editor-head-right">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="!hasAnyDraftChanges || savingLocal || savingShopee"
              @click="resetDraftToOriginal"
            >
              <span class="material-symbols-rounded" style="font-size: 18px;">restart_alt</span>
              <span>Reset Perubahan</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Card A: Info Dasar, SKU & Dimensi Shopee -->
      <div class="card">
        <div class="pricing-card-head">
          <div class="pricing-card-head-text">
            <h3>Info Dasar &amp; Dimensi Produk</h3>
            <p>
              Edit judul produk, SKU induk, serta HPP default sebagai acuan simulasi untung per varian.
            </p>
          </div>
        </div>
        <div class="card-body">
          <div class="pricing-info-grid">
            <div class="form-group pricing-col-span-2">
              <label class="form-label">Nama Produk (Sinkron ke Judul Shopee saat Update Toko)</label>
              <input
                v-model="draft.namaProduk"
                type="text"
                class="form-control"
                placeholder="Nama produk di Shopee / Master"
              />
            </div>

            <div class="form-group">
              <label class="form-label">SKU Induk (Item SKU)</label>
              <input
                v-model="draft.itemSku"
                type="text"
                class="form-control"
                placeholder="Mis: ZCP-ROMPI-01"
              />
            </div>

            <div class="form-group">
              <label class="form-label">HPP Default per pcs (Rp)</label>
              <div class="pricing-inline-input-btn">
                <input
                  v-model.number="draft.hppDefault"
                  type="number"
                  min="0"
                  step="100"
                  class="form-control"
                  placeholder="0"
                />
                <button
                  type="button"
                  class="btn btn-secondary btn-sm"
                  title="Isi HPP semua varian yang masih kosong/0 dengan HPP Default"
                  @click="applyDefaultHppToEmptyVariants"
                >
                  Isi ke Kosong
                </button>
              </div>
            </div>
          </div>

          <div class="pricing-spec-strip">
            <div class="pricing-spec-pill">
              <span class="material-symbols-rounded">scale</span>
              <span>Berat: <strong>{{ formatWeight(selectedProduct.weight) }}</strong></span>
            </div>
            <div class="pricing-spec-pill">
              <span class="material-symbols-rounded">straighten</span>
              <span>Dimensi (P×L×T): <strong>{{ formatDimension(selectedProduct.dimension) }}</strong></span>
            </div>
            <div class="pricing-spec-pill">
              <span class="material-symbols-rounded">category</span>
              <span>Category ID Shopee: <strong>{{ selectedProduct.shopeeCategoryId || '-' }}</strong></span>
            </div>
            <span
              v-if="!selectedProduct.weight && !hasValidDimension(selectedProduct.dimension)"
              class="pricing-spec-hint"
            >
              <span class="material-symbols-rounded">info</span>
              Ambil ulang Data Produk Shopee di Master Data / Code.gs agar berat &amp; dimensi terbaru terisi.
            </span>
          </div>
        </div>
      </div>

      <!-- Card B: Prediksi Potongan Shopee Produk Ini -->
      <div class="card">
        <div class="pricing-card-head">
          <div class="pricing-card-head-text">
            <h3>Prediksi Potongan Shopee Produk Ini</h3>
            <p>
              Gunakan Tarif Global toko atau atur override khusus (mis. dari histori escrow Shopee aktual).
            </p>
          </div>
          <div class="pricing-card-head-actions">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="escrowLoading"
              @click="autoFillFromShopeeEscrow"
            >
              <span
                v-if="escrowLoading"
                class="spinner spinner-sm"
                style="border-color: var(--border-strong); border-top-color: var(--accent-info);"
              ></span>
              <span v-else class="material-symbols-rounded" style="font-size: 17px;">auto_fix_high</span>
              <span>{{ escrowLoading ? 'Memuat Histori...' : 'Isi Otomatis dari Histori Escrow Shopee' }}</span>
            </button>

            <label class="pricing-toggle-chip">
              <input v-model="draft.override.useCustom" type="checkbox" />
              <span>{{ draft.override.useCustom ? 'Override Khusus Aktif' : 'Ikut Tarif Global' }}</span>
            </label>
          </div>
        </div>

        <div class="card-body">
          <div v-if="escrowHint" class="pricing-escrow-banner" :class="escrowHint.type">
            <span class="material-symbols-rounded" style="font-size: 18px;">
              {{ escrowHint.type === 'success' ? 'check_circle' : 'info' }}
            </span>
            <span>{{ escrowHint.message }}</span>
          </div>

          <div v-if="!draft.override.useCustom" class="pricing-global-summary-box">
            <div class="pricing-fee-chips">
              <span class="pricing-fee-chip">Admin: <strong>{{ normalizedGlobalConfig.adminFeePercent }}%</strong></span>
              <span class="pricing-fee-chip">
                Gratis Ongkir XTRA:
                <strong>
                  {{
                    normalizedGlobalConfig.goxEnabled
                      ? normalizedGlobalConfig.goxPercent + '% (Max ' + formatRp(normalizedGlobalConfig.goxCapRp) + ')'
                      : 'OFF'
                  }}
                </strong>
              </span>
              <span class="pricing-fee-chip">
                Promo XTRA:
                <strong>
                  {{
                    normalizedGlobalConfig.promoXtraEnabled
                      ? normalizedGlobalConfig.promoXtraPercent + '% (Max ' + formatRp(normalizedGlobalConfig.promoXtraCapRp) + ')'
                      : 'OFF'
                  }}
                </strong>
              </span>
              <span class="pricing-fee-chip">Layanan Lain: <strong>{{ normalizedGlobalConfig.otherFeePercent }}%</strong></span>
              <span class="pricing-fee-chip">Biaya Proses Tetap: <strong>{{ formatRp(normalizedGlobalConfig.fixedOrderFeeRp) }}</strong></span>
              <span class="pricing-fee-chip">Pembulatan: <strong>{{ formatRp(normalizedGlobalConfig.roundingStep) }}</strong></span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" @click="enableProductOverrideFromGlobal">
              Sesuaikan Khusus Produk Ini
            </button>
          </div>

          <div v-else class="pricing-fee-form-grid">
            <div class="form-group">
              <label class="form-label">Biaya Admin Shopee (%)</label>
              <input v-model.number="draft.override.adminFeePercent" type="number" min="0" max="50" step="0.1" class="form-control" />
            </div>

            <div class="form-group">
              <label class="form-label pricing-checkbox-label">
                <input v-model="draft.override.goxEnabled" type="checkbox" />
                <span>Gratis Ongkir XTRA (%)</span>
              </label>
              <input
                v-model.number="draft.override.goxPercent"
                type="number"
                min="0"
                max="30"
                step="0.1"
                class="form-control"
                :disabled="!draft.override.goxEnabled"
              />
            </div>

            <div class="form-group">
              <label class="form-label">Cap Max GOX (Rp/pcs)</label>
              <input
                v-model.number="draft.override.goxCapRp"
                type="number"
                min="0"
                step="500"
                class="form-control"
                :disabled="!draft.override.goxEnabled"
              />
            </div>

            <div class="form-group">
              <label class="form-label pricing-checkbox-label">
                <input v-model="draft.override.promoXtraEnabled" type="checkbox" />
                <span>Promo XTRA / Cashback (%)</span>
              </label>
              <input
                v-model.number="draft.override.promoXtraPercent"
                type="number"
                min="0"
                max="30"
                step="0.1"
                class="form-control"
                :disabled="!draft.override.promoXtraEnabled"
              />
            </div>

            <div class="form-group">
              <label class="form-label">Cap Max Promo XTRA (Rp/pcs)</label>
              <input
                v-model.number="draft.override.promoXtraCapRp"
                type="number"
                min="0"
                step="500"
                class="form-control"
                :disabled="!draft.override.promoXtraEnabled"
              />
            </div>

            <div class="form-group">
              <label class="form-label">Biaya Layanan Lain (%)</label>
              <input v-model.number="draft.override.otherFeePercent" type="number" min="0" max="30" step="0.1" class="form-control" />
            </div>

            <div class="form-group">
              <label class="form-label">Biaya Proses Tetap (Rp)</label>
              <input v-model.number="draft.override.fixedOrderFeeRp" type="number" min="0" step="50" class="form-control" />
            </div>

            <div class="form-group">
              <label class="form-label">Pembulatan Harga</label>
              <select v-model.number="draft.override.roundingStep" class="form-select">
                <option :value="1">Tanpa Pembulatan (Rp 1)</option>
                <option :value="100">Kelipatan Rp 100</option>
                <option :value="500">Kelipatan Rp 500</option>
                <option :value="1000">Kelipatan Rp 1.000</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <!-- Card C: Terapkan Target Untung Massal -->
      <div class="card">
        <div class="card-body pricing-bulk-target-bar">
          <div class="pricing-bulk-left">
            <div class="pricing-bulk-title">
              <span class="material-symbols-rounded">calculate</span>
              <div>
                <strong>Simulasi &amp; Terapkan Target Untung Massal (Markup dari HPP)</strong>
                <div class="pricing-subtext">
                  Mis. HPP Rp 50.000 &amp; target 20% = laba bersih minimal Rp 10.000 setelah potongan Shopee, dibulatkan ke atas ke kelipatan {{ formatRp(effectiveEditorConfig.roundingStep) }}.
                </div>
              </div>
            </div>
          </div>

          <div class="pricing-bulk-controls">
            <div class="pricing-preset-group">
              <button
                v-for="pct in presetPercents"
                :key="'bulk-' + pct"
                type="button"
                class="btn btn-sm"
                :class="Number(bulkTargetPercent) === pct ? 'btn-primary' : 'btn-secondary'"
                @click="bulkTargetPercent = pct"
              >
                {{ pct }}%
              </button>
            </div>

            <div class="pricing-custom-pct-wrap">
              <label>Custom %</label>
              <input
                v-model.number="customTargetPercent"
                type="number"
                min="0"
                max="500"
                step="1"
                class="form-control pricing-pct-input"
                @input="onCustomTargetInput"
              />
              <span>%</span>
            </div>

            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="!draft.variants.length"
              @click="applyTargetToAllVariants(bulkTargetPercent)"
            >
              <span class="material-symbols-rounded" style="font-size: 17px;">done_all</span>
              <span>Terapkan {{ formatPercent(bulkTargetPercent) }} ke Semua Varian</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Card D: Tabel Varian Interaktif -->
      <div class="card">
        <div class="pricing-card-head">
          <div class="pricing-card-head-text">
            <h3>Daftar Varian &amp; Rekomendasi Harga ({{ filteredEditorVariants.length }}/{{ draft.variants.length }})</h3>
            <p>
              Ubah HPP, Harga Shopee Baru, atau Stok secara langsung, atau klik rekomendasi 5% / 10% / 15% / 20% / Custom.
            </p>
          </div>
          <div class="pricing-card-head-actions">
            <div class="search-box" style="min-width: 240px;">
              <span class="material-symbols-rounded input-icon">search</span>
              <input
                v-model="variantSearchQuery"
                type="text"
                class="form-control"
                placeholder="Cari nama varian / SKU..."
              />
              <button
                v-if="variantSearchQuery"
                type="button"
                class="input-action-btn"
                aria-label="Hapus pencarian varian"
                @click="variantSearchQuery = ''"
              >
                <span class="material-symbols-rounded" style="font-size: 17px;">close</span>
              </button>
            </div>
          </div>
        </div>

        <div class="card-body" style="padding: 0;">
          <div v-if="!draft.variants.length" class="empty-state">
            <div class="empty-state-icon">
              <span class="material-symbols-rounded">inventory_2</span>
            </div>
            <h3>Belum ada varian pada produk ini</h3>
            <p>Sinkronkan katalog Shopee atau tambahkan varian pada Master Produk terlebih dahulu.</p>
          </div>

          <div v-else class="pricing-variant-list">
            <div
              v-for="row in editorVariantRows"
              :key="row.variant.localKey"
              class="pricing-variant-row"
              :class="{ 'is-dirty': row.isDirty, 'is-loss': !row.missingHpp && row.metrics.isLoss }"
            >
              <!-- Baris Utama Varian -->
              <div class="pricing-variant-main">
                <!-- Identitas Varian -->
                <div class="pricing-var-identity">
                  <img
                    v-if="row.variant.imageUrl || selectedProduct.imageUrl"
                    :src="row.variant.imageUrl || selectedProduct.imageUrl"
                    :alt="row.variant.namaTemplate"
                    class="pricing-thumb-sm"
                    loading="lazy"
                  />
                  <div v-else class="pricing-thumb-sm pricing-thumb-placeholder">
                    <span class="material-symbols-rounded" style="font-size: 20px;">image</span>
                  </div>

                  <div class="pricing-var-meta">
                    <div class="pricing-var-name-line">
                      <strong>{{ row.variant.namaTemplate }}</strong>
                      <span v-if="row.isDirty" class="pricing-badge pricing-badge-warning">Diubah</span>
                    </div>
                    <div class="pricing-var-subchips">
                      <span v-if="row.variant.modelSku" class="pricing-mini-chip">SKU: {{ row.variant.modelSku }}</span>
                      <span v-if="row.variant.shopeeModelIds.length" class="pricing-mini-chip">
                        Model ID: {{ row.variant.shopeeModelIds.join(', ') }}
                      </span>
                      <span v-else-if="selectedShopeeItemId && draft.variants.length === 1" class="pricing-mini-chip">
                        Produk Tunggal (Model ID: 0)
                      </span>
                      <span v-else-if="selectedShopeeItemId" class="pricing-mini-chip pricing-mini-warn">
                        Tanpa Model ID Shopee
                      </span>
                    </div>
                  </div>
                </div>

                <!-- HPP Input -->
                <div class="pricing-var-field">
                  <label>HPP / pcs (Rp)</label>
                  <input
                    v-model.number="row.variant.hppPerPcs"
                    type="number"
                    min="0"
                    step="100"
                    class="form-control pricing-num-input"
                    :placeholder="draft.hppDefault ? 'Default: ' + draft.hppDefault : '0'"
                  />
                  <span v-if="row.missingHpp" class="pricing-field-hint warn">Isi HPP agar laba akurat</span>
                  <span v-else-if="!row.variant.hppPerPcs && draft.hppDefault" class="pricing-field-hint">
                    Pakai HPP Default ({{ formatRp(draft.hppDefault) }})
                  </span>
                </div>

                <!-- Harga Shopee Lama -> Baru -->
                <div class="pricing-var-field">
                  <label>
                    Harga Shopee Baru (Rp)
                    <span class="pricing-old-val">Lama: {{ formatRp(row.variant.origPrice) }}</span>
                  </label>
                  <input
                    v-model.number="row.variant.newPrice"
                    type="number"
                    min="0"
                    step="100"
                    class="form-control pricing-num-input"
                  />
                  <span
                    v-if="row.priceDelta !== 0"
                    class="pricing-field-hint"
                    :class="row.priceDelta > 0 ? 'pos' : 'neg'"
                  >
                    {{ row.priceDelta > 0 ? '+' : '' }}{{ formatRp(row.priceDelta) }} dari harga lama
                  </span>
                </div>

                <!-- Prediksi Potongan Shopee -->
                <div class="pricing-var-deduction">
                  <label>Prediksi Potongan Shopee</label>
                  <div class="pricing-deduction-total">
                    -{{ formatRp(row.metrics.totalDeduction) }}
                    <span class="pricing-deduction-pct">({{ row.metrics.effectiveDeductionPercent }}%)</span>
                  </div>
                  <div class="pricing-deduction-breakdown">
                    <span>Adm {{ formatRp(row.metrics.adminFee) }}</span>
                    <span v-if="effectiveEditorConfig.goxEnabled">
                      • GOX {{ formatRp(row.metrics.goxFee) }}<em v-if="row.metrics.goxCapped">(Cap)</em>
                    </span>
                    <span v-if="effectiveEditorConfig.promoXtraEnabled">
                      • Promo {{ formatRp(row.metrics.promoXtraFee) }}<em v-if="row.metrics.promoXtraCapped">(Cap)</em>
                    </span>
                    <span v-if="row.metrics.otherFee > 0">• Lain {{ formatRp(row.metrics.otherFee) }}</span>
                    <span v-if="row.metrics.fixedFee > 0">• Proses {{ formatRp(row.metrics.fixedFee) }}</span>
                  </div>
                </div>

                <!-- Profit Bersih & Status -->
                <div class="pricing-var-profit">
                  <label>Estimasi Profit Bersih</label>
                  <div v-if="row.missingHpp" class="pricing-profit-box muted">
                    <span class="pricing-badge pricing-badge-neutral">HPP Kosong</span>
                    <span style="font-size: 12px;">Terima bersih: {{ formatRp(row.metrics.netProceeds) }}</span>
                  </div>
                  <div v-else class="pricing-profit-box" :class="row.profitStatus.cls">
                    <div class="pricing-profit-rp">
                      <span>{{ row.metrics.profitRp >= 0 ? '+' : '' }}{{ formatRp(row.metrics.profitRp) }}</span>
                      <span class="pricing-badge" :class="row.profitStatus.badgeCls">{{ row.profitStatus.label }}</span>
                    </div>
                    <div class="pricing-profit-pcts">
                      Untung HPP: <strong>{{ formatSignedPercent(row.metrics.markupPercent) }}</strong>
                      • Margin: {{ formatSignedPercent(row.metrics.marginPercent) }}
                    </div>
                  </div>
                </div>

                <!-- Stok -->
                <div class="pricing-var-stock">
                  <label>
                    Stok
                    <span class="pricing-old-val">Lama: {{ row.variant.origStock }}</span>
                  </label>
                  <input
                    v-model.number="row.variant.newStock"
                    type="number"
                    min="0"
                    step="1"
                    class="form-control pricing-stock-input"
                  />
                </div>
              </div>

              <!-- Sub-bar Rekomendasi Harga per Target Untung -->
              <div class="pricing-rec-strip">
                <span class="pricing-rec-label">
                  <span class="material-symbols-rounded">auto_awesome</span>
                  Rekomendasi Harga Jual:
                </span>

                <div v-if="row.missingHpp" class="pricing-subtext">
                  Isi HPP pada varian atau HPP Default untuk menghitung rekomendasi untung 5%, 10%, 15%, 20% &amp; custom %.
                </div>

                <div v-else class="pricing-rec-chips">
                  <button
                    v-for="rec in row.recommendations"
                    :key="row.variant.localKey + '-rec-' + rec.targetMarkupPercent + '-' + (rec.isCustom ? 'c' : 'p')"
                    type="button"
                    class="pricing-rec-btn"
                    :class="{
                      'is-active': Number(row.variant.newPrice) === rec.recommendedPrice,
                      'is-custom': rec.isCustom,
                      'is-invalid': rec.invalid
                    }"
                    :disabled="rec.invalid"
                    :title="
                      rec.invalid
                        ? rec.reason
                        : 'Klik untuk pakai harga ' + formatRp(rec.recommendedPrice) + ' (Laba bersih ' + formatRp(rec.actualProfitRp) + ')'
                    "
                    @click="useRecommendedPrice(row.variant, rec)"
                  >
                    <span class="rec-pct">
                      {{ rec.isCustom ? 'Custom ' + rec.targetMarkupPercent + '%' : rec.targetMarkupPercent + '%' }}
                    </span>
                    <strong class="rec-price">
                      {{ rec.invalid ? 'Tarif ≥ 100%' : formatRp(rec.recommendedPrice) }}
                    </strong>
                    <span v-if="!rec.invalid" class="rec-profit">
                      Laba +{{ formatRp(rec.actualProfitRp) }}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Sticky Bottom Action Bar -->
      <div class="pricing-sticky-footer">
        <div class="pricing-sticky-summary">
          <div class="pricing-sticky-changes">
            <span class="pricing-badge" :class="hasAnyDraftChanges ? 'pricing-badge-warning' : 'pricing-badge-neutral'">
              {{ changeSummaryText }}
            </span>
            <span v-if="!selectedShopeeItemId" class="pricing-subtext">
              Produk lokal (belum terhubung Shopee Item ID — hanya simpan lokal).
            </span>
            <span v-else class="pricing-subtext">
              Mode Edit-Only: Hapus/Unlist produk Shopee tetap diblokir.
            </span>
          </div>
        </div>

        <div class="pricing-sticky-actions">
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="savingLocal || savingShopee"
            @click="saveLocalOnly"
          >
            <span
              v-if="savingLocal"
              class="spinner spinner-sm"
              style="border-color: var(--border-strong); border-top-color: var(--text-primary);"
            ></span>
            <span v-else class="material-symbols-rounded" style="font-size: 18px;">save</span>
            <span>{{ savingLocal ? 'Menyimpan...' : 'Simpan ke Master Produk (Lokal)' }}</span>
          </button>

          <button
            type="button"
            class="btn btn-primary"
            :disabled="!selectedShopeeItemId || !hasShopeePushChanges || savingLocal || savingShopee"
            @click="confirmAndPushToShopee"
          >
            <span v-if="savingShopee" class="spinner spinner-sm"></span>
            <span v-else class="material-symbols-rounded" style="font-size: 18px;">cloud_upload</span>
            <span>{{ savingShopee ? 'Mengirim ke Shopee...' : 'Simpan & Update ke Toko Shopee' }}</span>
          </button>
        </div>
      </div>
    </template>

    <!-- ================================================================
         MODE 1: DAFTAR PRODUK, KPI & PENGATURAN TARIF GLOBAL SHOPEE
         ================================================================ -->
    <template v-else>
      <div class="card">
        <div class="pricing-card-head">
          <div class="pricing-card-head-text">
            <h2>Manajemen Harga &amp; Profit Shopee</h2>
            <p>
              Hitung keuntungan bersih setelah potongan admin &amp; program Shopee, simulasikan target untung (5%, 10%, 15%, 20%, custom %), dan update harga/stok langsung ke toko Shopee.
            </p>
          </div>
          <div class="pricing-card-head-actions">
            <button type="button" class="btn btn-secondary btn-sm" :disabled="loading || searching" @click="$emit('refresh-produk')">
              <span class="material-symbols-rounded" style="font-size: 18px;">refresh</span>
              <span>Refresh Data</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 4 Kartu KPI Keuangan & Profit Produk (Native Style) -->
      <div class="kpi-grid kpi-grid-4">
        <div class="kpi-card">
          <div class="kpi-top">
            <div>
              <div class="kpi-label">Produk di Halaman Ini</div>
              <div class="kpi-value" style="font-size: 21px;">
                {{ listMetrics.linkedShopee }} / {{ produkList.length }} Shopee
              </div>
            </div>
            <div class="kpi-icon-box">
              <span class="material-symbols-rounded">storefront</span>
            </div>
          </div>
          <div class="kpi-divider"></div>
          <div class="kpi-footer">
            Total Master: {{ masterCounts && masterCounts.produkCount != null ? masterCounts.produkCount : produkList.length }} produk
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <div>
              <div class="kpi-label">Profit Sehat (≥ 10% HPP)</div>
              <div class="kpi-value" style="font-size: 21px; color: var(--accent-success);">
                {{ listMetrics.healthyCount }}
              </div>
            </div>
            <div class="kpi-icon-box">
              <span class="material-symbols-rounded">trending_up</span>
            </div>
          </div>
          <div class="kpi-divider"></div>
          <div class="kpi-footer">
            Sesuai prediksi tarif efektif
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <div>
              <div class="kpi-label">Margin Tipis / HPP Kosong</div>
              <div class="kpi-value" style="font-size: 21px; color: var(--accent-warning);">
                {{ listMetrics.lowOrMissingCount }}
              </div>
            </div>
            <div class="kpi-icon-box">
              <span class="material-symbols-rounded">warning</span>
            </div>
          </div>
          <div class="kpi-divider"></div>
          <div class="kpi-footer">
            Untung &lt; 10% atau HPP belum diisi
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <div>
              <div class="kpi-label">Produk Rugi</div>
              <div class="kpi-value" style="font-size: 21px; color: var(--accent-danger);">
                {{ listMetrics.lossCount }}
              </div>
            </div>
            <div class="kpi-icon-box">
              <span class="material-symbols-rounded">money_off</span>
            </div>
          </div>
          <div class="kpi-divider"></div>
          <div class="kpi-footer">
            Ada varian dengan laba bersih &lt; 0
          </div>
        </div>
      </div>

      <!-- Card Collapsible: Profil Tarif Potongan Shopee Global -->
      <div class="card">
        <div class="pricing-card-head pricing-collapsible-header" @click="globalPanelExpanded = !globalPanelExpanded">
          <div class="pricing-card-head-text">
            <h3>Profil Tarif Potongan Shopee Global</h3>
            <p>
              Admin {{ normalizedGlobalConfig.adminFeePercent }}%
              • GOX {{ normalizedGlobalConfig.goxEnabled ? normalizedGlobalConfig.goxPercent + '% (Max ' + formatRp(normalizedGlobalConfig.goxCapRp) + ')' : 'OFF' }}
              • Promo XTRA {{ normalizedGlobalConfig.promoXtraEnabled ? normalizedGlobalConfig.promoXtraPercent + '% (Max ' + formatRp(normalizedGlobalConfig.promoXtraCapRp) + ')' : 'OFF' }}
              • Lain {{ normalizedGlobalConfig.otherFeePercent }}%
              • Proses {{ formatRp(normalizedGlobalConfig.fixedOrderFeeRp) }}
              • Bulat {{ formatRp(normalizedGlobalConfig.roundingStep) }}
            </p>
          </div>
          <div class="pricing-card-head-actions">
            <button type="button" class="btn btn-secondary btn-sm">
              <span class="material-symbols-rounded" style="font-size: 18px;">
                {{ globalPanelExpanded ? 'expand_less' : 'tune' }}
              </span>
              <span>{{ globalPanelExpanded ? 'Tutup Pengaturan' : 'Atur Tarif Global' }}</span>
            </button>
          </div>
        </div>

        <div v-if="globalPanelExpanded" class="card-body">
          <div class="pricing-fee-form-grid">
            <div class="form-group">
              <label class="form-label">Biaya Admin Shopee (%)</label>
              <input v-model.number="globalForm.adminFeePercent" type="number" min="0" max="50" step="0.1" class="form-control" />
            </div>

            <div class="form-group">
              <label class="form-label pricing-checkbox-label">
                <input v-model="globalForm.goxEnabled" type="checkbox" />
                <span>Gratis Ongkir XTRA (%)</span>
              </label>
              <input
                v-model.number="globalForm.goxPercent"
                type="number"
                min="0"
                max="30"
                step="0.1"
                class="form-control"
                :disabled="!globalForm.goxEnabled"
              />
            </div>

            <div class="form-group">
              <label class="form-label">Cap Max GOX (Rp/pcs)</label>
              <input
                v-model.number="globalForm.goxCapRp"
                type="number"
                min="0"
                step="500"
                class="form-control"
                :disabled="!globalForm.goxEnabled"
              />
            </div>

            <div class="form-group">
              <label class="form-label pricing-checkbox-label">
                <input v-model="globalForm.promoXtraEnabled" type="checkbox" />
                <span>Promo XTRA / Cashback (%)</span>
              </label>
              <input
                v-model.number="globalForm.promoXtraPercent"
                type="number"
                min="0"
                max="30"
                step="0.1"
                class="form-control"
                :disabled="!globalForm.promoXtraEnabled"
              />
            </div>

            <div class="form-group">
              <label class="form-label">Cap Max Promo XTRA (Rp/pcs)</label>
              <input
                v-model.number="globalForm.promoXtraCapRp"
                type="number"
                min="0"
                step="500"
                class="form-control"
                :disabled="!globalForm.promoXtraEnabled"
              />
            </div>

            <div class="form-group">
              <label class="form-label">Biaya Layanan / Transaksi Lain (%)</label>
              <input v-model.number="globalForm.otherFeePercent" type="number" min="0" max="30" step="0.1" class="form-control" />
            </div>

            <div class="form-group">
              <label class="form-label">Biaya Proses Pesanan Tetap (Rp)</label>
              <input v-model.number="globalForm.fixedOrderFeeRp" type="number" min="0" step="50" class="form-control" />
            </div>

            <div class="form-group">
              <label class="form-label">Pembulatan Harga Rekomendasi</label>
              <select v-model.number="globalForm.roundingStep" class="form-select">
                <option :value="1">Tanpa Pembulatan (Rp 1)</option>
                <option :value="100">Kelipatan Rp 100</option>
                <option :value="500">Kelipatan Rp 500</option>
                <option :value="1000">Kelipatan Rp 1.000</option>
              </select>
            </div>
          </div>

          <div class="pricing-global-footer">
            <span class="pricing-subtext">
              Formula Markup dari HPP: Contoh HPP Rp 50.000, target untung 20% = laba bersih minimal Rp 10.000 setelah dipotong semua biaya Shopee.
            </span>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="savingGlobalConfig"
              @click="saveGlobalPricingConfig"
            >
              <span v-if="savingGlobalConfig" class="spinner spinner-sm"></span>
              <span v-else class="material-symbols-rounded" style="font-size: 17px;">save</span>
              <span>{{ savingGlobalConfig ? 'Menyimpan...' : 'Simpan Tarif Global' }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Toolbar Filter & Tabel Produk -->
      <div class="card">
        <div class="panel-toolbar pricing-toolbar">
          <div class="search-box" style="flex: 1 1 260px; min-width: 220px;">
            <span class="material-symbols-rounded input-icon">search</span>
            <input
              v-model="filterSearch"
              type="text"
              class="form-control"
              placeholder="Cari nama produk..."
              aria-label="Cari nama produk"
              @input="scheduleServerQuery"
              @keyup.enter="triggerImmediateServerQuery"
            />
            <button
              v-if="filterSearch"
              type="button"
              class="input-action-btn"
              title="Hapus pencarian"
              aria-label="Hapus pencarian"
              @click="clearSearch"
            >
              <span class="material-symbols-rounded" style="font-size: 18px;">close</span>
            </button>
          </div>

          <div class="panel-actions">
            <select v-model="filterKategori" class="filter-select" @change="triggerImmediateServerQuery">
              <option value="">Semua Kategori</option>
              <option v-for="kat in kategoriProdukList" :key="kat.id" :value="kat.namaKategori">
                {{ kat.namaKategori }}
              </option>
            </select>

            <select v-model="localStatusFilter" class="filter-select">
              <option value="all">Semua Status di Halaman Ini</option>
              <option value="shopee">Terhubung Shopee Saja</option>
              <option value="loss_or_low">Rugi / Margin Tipis (&lt;10%)</option>
              <option value="missing_hpp">HPP Belum Lengkap</option>
            </select>

            <div class="pricing-custom-pct-wrap" title="Target % Custom untuk pratinjau cepat di daftar produk">
              <label>Preview %</label>
              <input
                v-model.number="customTargetPercent"
                type="number"
                min="1"
                max="500"
                step="1"
                class="form-control pricing-pct-input"
              />
              <span>%</span>
            </div>

            <span v-if="searching" class="shopee-server-indicator" role="status">
              <span class="spinner spinner-sm"></span>
              <span>Memuat...</span>
            </span>
          </div>
        </div>

        <div v-if="loading || searching" class="empty-state">
          <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
          <p>Memuat data produk dari server...</p>
        </div>

        <div v-else-if="!filteredProductSummaries.length" class="empty-state">
          <div class="empty-state-icon">
            <span class="material-symbols-rounded">sell</span>
          </div>
          <h3>Tidak ada produk yang cocok</h3>
          <p>Ubah kata kunci pencarian, kategori, atau pindah ke halaman berikutnya.</p>
        </div>

        <div v-else class="pricing-product-list">
          <div
            v-for="item in filteredProductSummaries"
            :key="item.product.id"
            class="pricing-product-row"
          >
            <div class="pricing-prod-main">
              <img
                v-if="item.product.imageUrl"
                :src="item.product.imageUrl"
                :alt="item.product.namaProduk"
                class="pricing-thumb-md"
                loading="lazy"
              />
              <div v-else class="pricing-thumb-md pricing-thumb-placeholder">
                <span class="material-symbols-rounded" style="font-size: 24px;">inventory_2</span>
              </div>

              <div class="pricing-prod-info">
                <div class="pricing-prod-title">{{ item.product.namaProduk }}</div>
                <div class="pricing-badges-row">
                  <span v-if="item.shopeeItemId" class="pricing-badge pricing-badge-shopee">
                    Shopee #{{ item.shopeeItemId }}
                  </span>
                  <span v-else class="pricing-badge pricing-badge-neutral">Lokal</span>
                  <span v-if="item.product.namaKategori" class="pricing-badge pricing-badge-info">
                    {{ item.product.namaKategori }}
                  </span>
                  <span
                    class="pricing-badge"
                    :class="item.isOverride ? 'pricing-badge-warning' : 'pricing-badge-neutral'"
                  >
                    {{ item.isOverride ? 'Override Tarif' : 'Tarif Global' }}
                  </span>
                  <span v-if="item.product.itemSku" class="pricing-mini-chip">SKU: {{ item.product.itemSku }}</span>
                  <span class="pricing-mini-chip">
                    {{ formatWeight(item.product.weight) }} • {{ formatDimension(item.product.dimension) }}
                  </span>
                </div>
              </div>
            </div>

            <div class="pricing-prod-stats">
              <div class="pricing-stat-col">
                <span class="pricing-stat-label">HPP &amp; Varian</span>
                <strong>{{ item.hppSummaryText }}</strong>
                <span class="pricing-stat-sub">{{ item.variantCount }} varian</span>
              </div>

              <div class="pricing-stat-col">
                <span class="pricing-stat-label">Harga Jual Shopee</span>
                <strong>{{ item.priceSummaryText }}</strong>
                <span class="pricing-stat-sub">Est. potongan ~{{ item.avgDeductionPct }}%</span>
              </div>

              <div class="pricing-stat-col">
                <span class="pricing-stat-label">Profit Bersih Sekarang</span>
                <div class="pricing-profit-inline">
                  <strong>{{ item.profitSummaryText }}</strong>
                  <span class="pricing-badge" :class="item.statusBadgeCls">{{ item.statusLabel }}</span>
                </div>
                <span v-if="item.quickTargetsText" class="pricing-stat-sub">{{ item.quickTargetsText }}</span>
              </div>

              <div class="pricing-prod-action">
                <button type="button" class="btn btn-primary btn-sm" @click="openEditor(item.product)">
                  <span class="material-symbols-rounded" style="font-size: 17px;">tune</span>
                  <span>Atur Harga &amp; Simulasi</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Server Pagination Bar -->
        <div class="server-pagination-bar">
          <div class="server-pagination-info">
            Menampilkan <strong>{{ produkList.length }}</strong> produk
            <template v-if="!filterSearch.trim() && !filterKategori && masterCounts && masterCounts.produkCount != null">
              dari total <strong>{{ masterCounts.produkCount }}</strong> Master Produk
            </template>
          </div>

          <div class="server-pagination-controls">
            <label class="server-pagination-size">
              <span>Tampilkan:</span>
              <select
                :value="String(safePageInfo.pageSize)"
                class="filter-select pagination-select"
                :disabled="loading || searching"
                aria-label="Jumlah produk per halaman"
                @change="$emit('change-produk-page-size', Number($event.target.value))"
              >
                <option value="10">10</option>
                <option value="25">25</option>
                <option value="50">50</option>
              </select>
            </label>

            <button
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="safePageInfo.page <= 1 || loading || searching"
              @click="$emit('prev-produk-page')"
            >
              <span class="material-symbols-rounded" style="font-size: 17px;">chevron_left</span>
              <span>Sebelumnya</span>
            </button>

            <span class="server-pagination-page-pill">Halaman {{ safePageInfo.page }}</span>

            <button
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="!safePageInfo.hasMore || loading || searching"
              @click="$emit('next-produk-page')"
            >
              <span>Berikutnya</span>
              <span class="material-symbols-rounded" style="font-size: 17px;">chevron_right</span>
            </button>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<script>
import { ZcpSettingsService } from '../services/settingsService.js';
import { ZcpMasterService } from '../services/masterService.js';
import { ZcpShopeeGatewayService } from '../services/shopeeGatewayService.js';
import { ZcpPesananService } from '../services/pesananService.js';
import {
  PRESET_MARKUP_PERCENTS,
  DEFAULT_PRICING_CONFIG,
  normalizePricingConfig,
  normalizeProductPricingOverride,
  resolveEffectivePricingConfig,
  calculateVariantProfitMetrics,
  calculateRecommendedPriceForMarkup,
  buildProfitTargetTable,
  estimateFeeRateFromEscrowOrders
} from '../services/pricingCalculatorUtils.js';

function formatRupiah(num) {
  var val = Math.round(Number(num) || 0);
  var neg = val < 0;
  var abs = Math.abs(val);
  var formatted = String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '-Rp ' : 'Rp ') + formatted;
}

function formatRangeRp(minVal, maxVal) {
  if (!isFinite(minVal) || !isFinite(maxVal)) return '-';
  if (Math.round(minVal) === Math.round(maxVal)) return formatRupiah(minVal);
  return formatRupiah(minVal) + ' – ' + formatRupiah(maxVal);
}

function getProfitStatusMeta(metrics, missingHpp) {
  if (missingHpp) {
    return { label: 'HPP Kosong', cls: 'muted', badgeCls: 'pricing-badge-neutral' };
  }
  if (metrics.isLoss || metrics.profitRp < 0) {
    return { label: 'RUGI', cls: 'loss', badgeCls: 'pricing-badge-danger' };
  }
  if (metrics.markupPercent < 10) {
    return { label: 'Margin Tipis', cls: 'low', badgeCls: 'pricing-badge-warning' };
  }
  return { label: 'Sehat', cls: 'healthy', badgeCls: 'pricing-badge-success' };
}

function getEffectiveVariantHpp(variantHpp, hppDefault) {
  var v = Number(variantHpp);
  if (isFinite(v) && v > 0) return v;
  var d = Number(hppDefault);
  return isFinite(d) && d > 0 ? d : 0;
}

function collectNumericModelIds(idsArr) {
  var out = [];
  var seen = {};
  (Array.isArray(idsArr) ? idsArr : []).forEach(function (id) {
    var s = String(id || '').trim();
    var n = Number(s);
    if (s && isFinite(n) && n >= 0 && !seen[s]) {
      seen[s] = true;
      out.push(s);
    }
  });
  return out;
}

export default {
  name: 'ManajemenHargaView',
  props: {
    produkList: { type: Array, default: function () { return []; } },
    kategoriProdukList: { type: Array, default: function () { return []; } },
    pricingConfig: { type: Object, default: function () { return {}; } },
    masterCounts: { type: Object, default: function () { return {}; } },
    pageInfo: {
      type: Object,
      default: function () {
        return { page: 1, pageSize: 10, hasMore: false, totalShown: 0 };
      }
    },
    loading: { type: Boolean, default: false },
    searching: { type: Boolean, default: false },
    userRole: { type: String, default: '' }
  },
  emits: [
    'notify',
    'request-confirm',
    'pricing-config-updated',
    'query-produk',
    'next-produk-page',
    'prev-produk-page',
    'change-produk-page-size',
    'refresh-produk'
  ],
  data: function () {
    return {
      presetPercents: PRESET_MARKUP_PERCENTS.slice(),
      globalPanelExpanded: false,
      globalForm: normalizePricingConfig(this.pricingConfig, DEFAULT_PRICING_CONFIG),
      savingGlobalConfig: false,

      filterSearch: '',
      filterKategori: '',
      localStatusFilter: 'all',
      searchTimer: null,
      customTargetPercent: 25,
      bulkTargetPercent: 20,

      selectedProductId: '',
      selectedProductSnapshot: null,
      draft: null,
      variantSearchQuery: '',

      escrowOrdersCache: null,
      escrowLoading: false,
      escrowHint: null,

      savingLocal: false,
      savingShopee: false
    };
  },
  computed: {
    normalizedGlobalConfig: function () {
      return normalizePricingConfig(this.pricingConfig, DEFAULT_PRICING_CONFIG);
    },
    safePageInfo: function () {
      var p = this.pageInfo || {};
      return {
        page: Number(p.page) > 0 ? Number(p.page) : 1,
        pageSize: Number(p.pageSize) > 0 ? Number(p.pageSize) : 10,
        hasMore: Boolean(p.hasMore),
        totalShown: Number(p.totalShown) || 0
      };
    },
    selectedProduct: function () {
      if (!this.selectedProductId) return null;
      var self = this;
      var found = (this.produkList || []).find(function (p) {
        return p && p.id === self.selectedProductId;
      });
      return found || this.selectedProductSnapshot;
    },
    selectedShopeeItemId: function () {
      var p = this.selectedProduct;
      if (!p || !Array.isArray(p.shopeeItemIds) || !p.shopeeItemIds.length) return '';
      return String(p.shopeeItemIds[0] || '').trim();
    },
    effectiveEditorConfig: function () {
      if (!this.draft) return this.normalizedGlobalConfig;
      return resolveEffectivePricingConfig(this.normalizedGlobalConfig, this.draft.override);
    },
    productSummaries: function () {
      var gCfg = this.normalizedGlobalConfig;
      var customPct = Number(this.customTargetPercent);
      if (!isFinite(customPct) || customPct <= 0) customPct = 25;

      return (this.produkList || []).map(function (prod) {
        var effCfg = resolveEffectivePricingConfig(gCfg, prod.pricingConfig);
        var isOverride = Boolean(prod.pricingConfig && prod.pricingConfig.useCustom);
        var templates = Array.isArray(prod.templateSisi) ? prod.templateSisi : [];
        var shopeeItemId =
          Array.isArray(prod.shopeeItemIds) && prod.shopeeItemIds.length
            ? String(prod.shopeeItemIds[0] || '').trim()
            : '';

        var hpps = [];
        var prices = [];
        var profits = [];
        var deductionPcts = [];
        var hasLoss = false;
        var hasLow = false;
        var hasMissingHpp = templates.length === 0 && !(Number(prod.hppDefault) > 0);
        var sumHppForPreview = 0;
        var countHppForPreview = 0;

        templates.forEach(function (tpl) {
          var effHpp = getEffectiveVariantHpp(tpl.hppPerPcs, prod.hppDefault);
          var price = Number(tpl.price) || 0;
          if (effHpp > 0) {
            hpps.push(effHpp);
            sumHppForPreview += effHpp;
            countHppForPreview += 1;
          } else {
            hasMissingHpp = true;
          }
          if (price > 0) prices.push(price);

          var m = calculateVariantProfitMetrics(price, effHpp, effCfg);
          if (price > 0) deductionPcts.push(m.effectiveDeductionPercent);
          if (effHpp > 0 && price > 0) {
            profits.push(m.profitRp);
            if (m.isLoss) hasLoss = true;
            else if (m.markupPercent < 10) hasLow = true;
          }
        });

        var hppSummaryText = hpps.length
          ? formatRangeRp(Math.min.apply(null, hpps), Math.max.apply(null, hpps))
          : Number(prod.hppDefault) > 0
            ? formatRupiah(prod.hppDefault)
            : 'Belum diisi';

        var priceSummaryText = prices.length
          ? formatRangeRp(Math.min.apply(null, prices), Math.max.apply(null, prices))
          : 'Rp 0';

        var profitSummaryText = profits.length
          ? formatRangeRp(Math.min.apply(null, profits), Math.max.apply(null, profits))
          : '-';

        var avgDeductionPct = deductionPcts.length
          ? (
              deductionPcts.reduce(function (a, b) {
                return a + b;
              }, 0) / deductionPcts.length
            ).toFixed(1)
          : effCfg.adminFeePercent.toFixed(1);

        var statusLabel = 'Sehat';
        var statusBadgeCls = 'pricing-badge-success';
        if (hasLoss) {
          statusLabel = 'RUGI';
          statusBadgeCls = 'pricing-badge-danger';
        } else if (hasMissingHpp && !profits.length) {
          statusLabel = 'HPP Kosong';
          statusBadgeCls = 'pricing-badge-neutral';
        } else if (hasLow || hasMissingHpp) {
          statusLabel = 'Tipis / Sebagian HPP Kosong';
          statusBadgeCls = 'pricing-badge-warning';
        }

        var repHpp =
          countHppForPreview > 0
            ? sumHppForPreview / countHppForPreview
            : Number(prod.hppDefault) || 0;
        var quickTargetsText = '';
        if (repHpp > 0) {
          var r10 = calculateRecommendedPriceForMarkup(repHpp, 10, effCfg);
          var r20 = calculateRecommendedPriceForMarkup(repHpp, 20, effCfg);
          var rCustom = calculateRecommendedPriceForMarkup(repHpp, customPct, effCfg);
          quickTargetsText =
            'Simulasi: 10%→' +
            (r10.invalid ? '-' : formatRupiah(r10.recommendedPrice)) +
            ' • 20%→' +
            (r20.invalid ? '-' : formatRupiah(r20.recommendedPrice)) +
            ' • ' +
            customPct +
            '%→' +
            (rCustom.invalid ? '-' : formatRupiah(rCustom.recommendedPrice));
        }

        return {
          product: prod,
          shopeeItemId: shopeeItemId,
          isOverride: isOverride,
          variantCount: templates.length,
          hppSummaryText: hppSummaryText,
          priceSummaryText: priceSummaryText,
          profitSummaryText: profitSummaryText,
          avgDeductionPct: avgDeductionPct,
          statusLabel: statusLabel,
          statusBadgeCls: statusBadgeCls,
          hasLoss: hasLoss,
          hasLow: hasLow,
          hasMissingHpp: hasMissingHpp,
          quickTargetsText: quickTargetsText
        };
      });
    },
    filteredProductSummaries: function () {
      var mode = this.localStatusFilter;
      if (!mode || mode === 'all') return this.productSummaries;
      return this.productSummaries.filter(function (item) {
        if (mode === 'shopee') return Boolean(item.shopeeItemId);
        if (mode === 'loss_or_low') return item.hasLoss || item.hasLow;
        if (mode === 'missing_hpp') return item.hasMissingHpp;
        return true;
      });
    },
    listMetrics: function () {
      var list = this.productSummaries;
      var linkedShopee = 0;
      var healthyCount = 0;
      var lowOrMissingCount = 0;
      var lossCount = 0;
      list.forEach(function (item) {
        if (item.shopeeItemId) linkedShopee += 1;
        if (item.hasLoss) {
          lossCount += 1;
        } else if (item.hasLow || item.hasMissingHpp) {
          lowOrMissingCount += 1;
        } else {
          healthyCount += 1;
        }
      });
      return {
        linkedShopee: linkedShopee,
        healthyCount: healthyCount,
        lowOrMissingCount: lowOrMissingCount,
        lossCount: lossCount
      };
    },
    filteredEditorVariants: function () {
      if (!this.draft) return [];
      var q = String(this.variantSearchQuery || '').trim().toLowerCase();
      if (!q) return this.draft.variants;
      return this.draft.variants.filter(function (v) {
        var nameMatch = String(v.namaTemplate || '').toLowerCase().indexOf(q) !== -1;
        var skuMatch = String(v.modelSku || '').toLowerCase().indexOf(q) !== -1;
        return nameMatch || skuMatch;
      });
    },
    editorVariantRows: function () {
      if (!this.draft) return [];
      var cfg = this.effectiveEditorConfig;
      var hppDefault = Number(this.draft.hppDefault) || 0;
      var customPct = Number(this.customTargetPercent);
      var customList = isFinite(customPct) && customPct >= 0 ? [customPct] : [];

      return this.filteredEditorVariants.map(function (v) {
        var effHpp = getEffectiveVariantHpp(v.hppPerPcs, hppDefault);
        var missingHpp = effHpp <= 0;
        var price = Number(v.newPrice) || 0;
        var metrics = calculateVariantProfitMetrics(price, effHpp, cfg);
        var profitStatus = getProfitStatusMeta(metrics, missingHpp);
        var recommendations = missingHpp ? [] : buildProfitTargetTable(effHpp, cfg, customList);

        var isPriceDirty = Math.round(Number(v.newPrice) || 0) !== Math.round(Number(v.origPrice) || 0);
        var isStockDirty = Math.round(Number(v.newStock) || 0) !== Math.round(Number(v.origStock) || 0);
        var isHppDirty = (Number(v.hppPerPcs) || 0) !== (Number(v.origHpp) || 0);
        var isDirty = isPriceDirty || isStockDirty || isHppDirty;

        return {
          variant: v,
          effHpp: effHpp,
          missingHpp: missingHpp,
          metrics: metrics,
          profitStatus: profitStatus,
          recommendations: recommendations,
          priceDelta: Math.round((Number(v.newPrice) || 0) - (Number(v.origPrice) || 0)),
          isPriceDirty: isPriceDirty,
          isStockDirty: isStockDirty,
          isDirty: isDirty
        };
      });
    },
    draftChangeCounts: function () {
      if (!this.draft) {
        return { itemChanged: false, priceCount: 0, stockCount: 0, hppOrConfigChanged: false };
      }
      var d = this.draft;
      var itemChanged =
        String(d.namaProduk || '').trim() !== String(d.origNamaProduk || '').trim() ||
        String(d.itemSku || '').trim() !== String(d.origItemSku || '').trim();
      var priceCount = 0;
      var stockCount = 0;
      var hppChanged = Number(d.hppDefault || 0) !== Number(d.origHppDefault || 0);

      d.variants.forEach(function (v) {
        if (Math.round(Number(v.newPrice) || 0) !== Math.round(Number(v.origPrice) || 0)) priceCount += 1;
        if (Math.round(Number(v.newStock) || 0) !== Math.round(Number(v.origStock) || 0)) stockCount += 1;
        if ((Number(v.hppPerPcs) || 0) !== (Number(v.origHpp) || 0)) hppChanged = true;
      });

      var origOvJson = JSON.stringify(d.origOverride || { useCustom: false });
      var curOvNorm = d.override && d.override.useCustom
        ? normalizeProductPricingOverride(d.override)
        : null;
      var curOvJson = JSON.stringify(curOvNorm || { useCustom: false });
      var overrideChanged = origOvJson !== curOvJson;

      return {
        itemChanged: itemChanged,
        priceCount: priceCount,
        stockCount: stockCount,
        hppOrConfigChanged: hppChanged || overrideChanged
      };
    },
    hasAnyDraftChanges: function () {
      var c = this.draftChangeCounts;
      return c.itemChanged || c.priceCount > 0 || c.stockCount > 0 || c.hppOrConfigChanged;
    },
    hasShopeePushChanges: function () {
      var c = this.draftChangeCounts;
      return c.itemChanged || c.priceCount > 0 || c.stockCount > 0;
    },
    changeSummaryText: function () {
      var c = this.draftChangeCounts;
      var parts = [];
      if (c.itemChanged) parts.push('Judul/SKU');
      if (c.priceCount > 0) parts.push(c.priceCount + ' harga varian');
      if (c.stockCount > 0) parts.push(c.stockCount + ' stok varian');
      if (c.hppOrConfigChanged) parts.push('HPP/Tarif lokal');
      if (!parts.length) return 'Belum ada perubahan';
      return 'Perubahan: ' + parts.join(', ');
    }
  },
  watch: {
    pricingConfig: {
      deep: true,
      handler: function (nextVal) {
        this.globalForm = normalizePricingConfig(nextVal, DEFAULT_PRICING_CONFIG);
      }
    }
  },
  beforeUnmount: function () {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
  },
  methods: {
    formatRp: formatRupiah,
    formatPercent: function (val) {
      var n = Number(val) || 0;
      return (Math.round(n * 10) / 10) + '%';
    },
    formatSignedPercent: function (val) {
      var n = Math.round((Number(val) || 0) * 10) / 10;
      return (n > 0 ? '+' : '') + n + '%';
    },
    formatWeight: function (weightKg) {
      var w = Number(weightKg) || 0;
      return w > 0 ? w + ' kg' : 'Berat -';
    },
    hasValidDimension: function (dim) {
      return Boolean(dim && (Number(dim.packageLength) > 0 || Number(dim.packageWidth) > 0 || Number(dim.packageHeight) > 0));
    },
    formatDimension: function (dim) {
      if (!this.hasValidDimension(dim)) return 'Dimensi -';
      return (
        (Number(dim.packageLength) || 0) +
        '×' +
        (Number(dim.packageWidth) || 0) +
        '×' +
        (Number(dim.packageHeight) || 0) +
        ' cm'
      );
    },
    scheduleServerQuery: function () {
      if (this.searchTimer) clearTimeout(this.searchTimer);
      var self = this;
      this.searchTimer = setTimeout(function () {
        self.triggerImmediateServerQuery();
      }, 350);
    },
    triggerImmediateServerQuery: function () {
      if (this.searchTimer) {
        clearTimeout(this.searchTimer);
        this.searchTimer = null;
      }
      this.$emit('query-produk', {
        search: String(this.filterSearch || '').trim(),
        kategori: String(this.filterKategori || '').trim(),
        pageSize: this.safePageInfo.pageSize
      });
    },
    clearSearch: function () {
      this.filterSearch = '';
      this.triggerImmediateServerQuery();
    },
    saveGlobalPricingConfig: async function () {
      this.savingGlobalConfig = true;
      try {
        var saved = await ZcpSettingsService.updateShopeePricingConfig(this.globalForm);
        this.globalForm = normalizePricingConfig(saved, DEFAULT_PRICING_CONFIG);
        this.$emit('pricing-config-updated', saved);
        this.$emit('notify', {
          type: 'success',
          message: 'Profil Tarif Potongan Shopee Global berhasil disimpan.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: 'Gagal menyimpan tarif global: ' + ((err && err.message) || 'Terjadi kesalahan')
        });
      } finally {
        this.savingGlobalConfig = false;
      }
    },
    buildDraftFromProduct: function (prod) {
      var src = prod || {};
      var gCfg = this.normalizedGlobalConfig;
      var ov = normalizeProductPricingOverride(src.pricingConfig);
      var overrideForm = ov
        ? normalizePricingConfig(ov, gCfg)
        : Object.assign({}, gCfg);
      overrideForm.useCustom = Boolean(ov && ov.useCustom);

      var templates = Array.isArray(src.templateSisi) ? src.templateSisi : [];
      var variants = templates.map(function (tpl, idx) {
        var price = Number(tpl.price) || 0;
        var stock = Math.max(0, Math.round(Number(tpl.stock) || 0));
        var hppPerPcs =
          tpl.hppPerPcs !== null && tpl.hppPerPcs !== undefined && tpl.hppPerPcs !== ''
            ? Number(tpl.hppPerPcs)
            : 0;
        if (!isFinite(hppPerPcs) || hppPerPcs < 0) hppPerPcs = 0;

        return {
          localKey: (tpl.id || 'tpl_' + idx) + '_' + idx,
          id: tpl.id || 'tpl_' + (idx + 1),
          namaTemplate: tpl.namaTemplate || 'Varian ' + (idx + 1),
          denganSisi: Boolean(tpl.denganSisi),
          sisiList: Array.isArray(tpl.sisiList) ? tpl.sisiList.slice() : [],
          imageUrl: tpl.imageUrl || '',
          variantAttributes: Array.isArray(tpl.variantAttributes) ? tpl.variantAttributes.slice() : [],
          tierValues: Array.isArray(tpl.tierValues) ? tpl.tierValues.slice() : [],
          modelSku: tpl.modelSku || '',
          shopeeModelIds: collectNumericModelIds(tpl.shopeeModelIds),
          shopeeKeywords: Array.isArray(tpl.shopeeKeywords) ? tpl.shopeeKeywords.slice() : [],
          autoCreatedFromShopee: Boolean(tpl.autoCreatedFromShopee),
          origPrice: price,
          newPrice: price,
          origStock: stock,
          newStock: stock,
          origHpp: hppPerPcs,
          hppPerPcs: hppPerPcs
        };
      });

      return {
        namaProduk: src.namaProduk || '',
        origNamaProduk: src.namaProduk || '',
        itemSku: src.itemSku || '',
        origItemSku: src.itemSku || '',
        hppDefault: Number(src.hppDefault) || 0,
        origHppDefault: Number(src.hppDefault) || 0,
        override: overrideForm,
        origOverride: ov,
        variants: variants
      };
    },
    openEditor: function (prod) {
      if (!prod) return;
      this.selectedProductId = prod.id;
      this.selectedProductSnapshot = JSON.parse(JSON.stringify(prod));
      this.variantSearchQuery = '';
      this.escrowHint = null;
      this.draft = this.buildDraftFromProduct(prod);
    },
    closeEditor: function () {
      this.selectedProductId = '';
      this.selectedProductSnapshot = null;
      this.draft = null;
      this.escrowHint = null;
      this.variantSearchQuery = '';
    },
    resetDraftToOriginal: function () {
      if (!this.selectedProduct) return;
      this.draft = this.buildDraftFromProduct(this.selectedProduct);
      this.escrowHint = null;
    },
    enableProductOverrideFromGlobal: function () {
      if (!this.draft) return;
      var copied = normalizePricingConfig(this.normalizedGlobalConfig, DEFAULT_PRICING_CONFIG);
      copied.useCustom = true;
      this.draft.override = copied;
    },
    applyDefaultHppToEmptyVariants: function () {
      if (!this.draft) return;
      var defHpp = Number(this.draft.hppDefault) || 0;
      if (defHpp <= 0) {
        this.$emit('notify', { type: 'warning', message: 'Isi HPP Default lebih dari Rp 0 terlebih dahulu.' });
        return;
      }
      var updated = 0;
      this.draft.variants.forEach(function (v) {
        if (!v.hppPerPcs || Number(v.hppPerPcs) <= 0) {
          v.hppPerPcs = defHpp;
          updated += 1;
        }
      });
      this.$emit('notify', {
        type: 'success',
        message: updated
          ? 'HPP Default diterapkan ke ' + updated + ' varian.'
          : 'Semua varian sudah memiliki HPP tersendiri.'
      });
    },
    onCustomTargetInput: function () {
      var n = Number(this.customTargetPercent);
      if (isFinite(n) && n >= 0) {
        this.bulkTargetPercent = n;
      }
    },
    applyTargetToAllVariants: function (targetPct) {
      if (!this.draft) return;
      var pct = Number(targetPct);
      if (!isFinite(pct) || pct < 0) {
        this.$emit('notify', { type: 'warning', message: 'Persentase target untung tidak valid.' });
        return;
      }
      var cfg = this.effectiveEditorConfig;
      var hppDefault = Number(this.draft.hppDefault) || 0;
      var applied = 0;
      var skipped = 0;

      this.draft.variants.forEach(function (v) {
        var effHpp = getEffectiveVariantHpp(v.hppPerPcs, hppDefault);
        if (effHpp <= 0) {
          skipped += 1;
          return;
        }
        var rec = calculateRecommendedPriceForMarkup(effHpp, pct, cfg);
        if (rec && !rec.invalid && rec.recommendedPrice > 0) {
          v.newPrice = rec.recommendedPrice;
          applied += 1;
        } else {
          skipped += 1;
        }
      });

      this.$emit('notify', {
        type: applied > 0 ? 'success' : 'warning',
        message:
          applied > 0
            ? 'Harga baru untuk target untung ' +
              pct +
              '% diterapkan ke ' +
              applied +
              ' varian' +
              (skipped ? ' (' + skipped + ' varian dilewati karena HPP kosong / tarif invalid).' : '.')
            : 'Tidak ada varian yang dapat dihitung. Pastikan HPP varian atau HPP Default terisi.'
      });
    },
    useRecommendedPrice: function (variant, rec) {
      if (!variant || !rec || rec.invalid || !(rec.recommendedPrice > 0)) return;
      variant.newPrice = rec.recommendedPrice;
    },
    autoFillFromShopeeEscrow: async function () {
      if (!this.selectedProduct || !this.draft) return;
      this.escrowLoading = true;
      this.escrowHint = null;
      try {
        if (!Array.isArray(this.escrowOrdersCache)) {
          this.escrowOrdersCache = await ZcpPesananService.fetchShopeeOrdersForProfit(300);
        }
        var est = estimateFeeRateFromEscrowOrders(this.selectedProduct, this.escrowOrdersCache || []);
        if (!est || !est.sampleCount) {
          this.escrowHint = {
            type: 'info',
            message:
              'Belum ditemukan histori pesanan Shopee yang cocok (memiliki rincian escrow) untuk produk ini. Gunakan Tarif Global atau isi manual.'
          };
          return;
        }

        this.draft.override.useCustom = true;
        this.draft.override.adminFeePercent = est.avgCommissionPercent;
        this.draft.override.goxEnabled = est.avgServiceFeePercent > 0;
        this.draft.override.goxPercent = est.avgServiceFeePercent;
        this.draft.override.promoXtraEnabled = false;
        this.draft.override.promoXtraPercent = 0;
        this.draft.override.otherFeePercent = est.avgTransactionFeePercent;
        this.draft.override.fixedOrderFeeRp = est.avgOrderProcessingFeeRp;

        this.escrowHint = {
          type: 'success',
          message:
            'Diisi otomatis dari ' +
            est.sampleCount +
            ' pesanan Shopee cocok (total potongan rata-rata ' +
            est.avgTotalDeductionPercent +
            '%: Komisi ' +
            est.avgCommissionPercent +
            '%, Layanan ' +
            est.avgServiceFeePercent +
            '%, Transaksi ' +
            est.avgTransactionFeePercent +
            '%, Proses ' +
            formatRupiah(est.avgOrderProcessingFeeRp) +
            ').'
        };
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: 'Gagal memuat histori escrow Shopee: ' + ((err && err.message) || 'Terjadi kesalahan')
        });
      } finally {
        this.escrowLoading = false;
      }
    },
    buildPricingPayload: function (options) {
      var opts = options || {};
      var d = this.draft;
      var priceOverrides = opts.priceByModelId || null;
      var stockOverrides = opts.stockByModelId || null;
      var commitAll = Boolean(opts.commitAll);

      var templatesPayload = d.variants.map(function (v) {
        var finalPrice = Number(v.origPrice) || 0;
        var finalStock = Math.max(0, Math.round(Number(v.origStock) || 0));
        var effectiveIds = v.shopeeModelIds.length
          ? v.shopeeModelIds
          : d.variants.length === 1
            ? ['0']
            : [];

        if (commitAll) {
          finalPrice = Math.max(0, Math.round(Number(v.newPrice) || 0));
          finalStock = Math.max(0, Math.round(Number(v.newStock) || 0));
        } else {
          if (priceOverrides && effectiveIds.length) {
            var pUpdated = effectiveIds.some(function (mid) {
              return Boolean(priceOverrides[mid]);
            });
            if (pUpdated) finalPrice = Math.max(0, Math.round(Number(v.newPrice) || 0));
          }
          if (stockOverrides && effectiveIds.length) {
            var sUpdated = effectiveIds.some(function (mid) {
              return Boolean(stockOverrides[mid]);
            });
            if (sUpdated) finalStock = Math.max(0, Math.round(Number(v.newStock) || 0));
          }
        }

        return {
          id: v.id,
          namaTemplate: v.namaTemplate,
          denganSisi: v.denganSisi,
          sisiList: v.sisiList,
          imageUrl: v.imageUrl,
          variantAttributes: v.variantAttributes,
          tierValues: v.tierValues,
          modelSku: v.modelSku,
          price: finalPrice,
          stock: finalStock,
          hppPerPcs: Number(v.hppPerPcs) > 0 ? Number(v.hppPerPcs) : null,
          shopeeModelIds: v.shopeeModelIds,
          shopeeKeywords: v.shopeeKeywords,
          autoCreatedFromShopee: v.autoCreatedFromShopee
        };
      });

      var pricingCfgPayload = d.override && d.override.useCustom
        ? normalizeProductPricingOverride(d.override)
        : null;

      return {
        namaProduk: String(opts.overrideNamaProduk !== undefined ? opts.overrideNamaProduk : d.namaProduk).trim(),
        itemSku: String(opts.overrideItemSku !== undefined ? opts.overrideItemSku : d.itemSku).trim(),
        hppDefault: Math.max(0, Number(d.hppDefault) || 0),
        pricingConfig: pricingCfgPayload,
        templateSisi: templatesPayload,
        syncedToShopee: Boolean(opts.syncedToShopee)
      };
    },
    saveLocalOnly: async function () {
      if (!this.selectedProduct || !this.draft) return;
      var nama = String(this.draft.namaProduk || '').trim();
      if (!nama) {
        this.$emit('notify', { type: 'warning', message: 'Nama produk wajib diisi.' });
        return;
      }
      this.savingLocal = true;
      try {
        var payload = this.buildPricingPayload({ commitAll: true, syncedToShopee: false });
        var updatedProd = await ZcpMasterService.updateProdukPricing(this.selectedProduct.id, payload);
        this.selectedProductSnapshot = updatedProd;
        this.draft = this.buildDraftFromProduct(updatedProd);
        this.$emit('refresh-produk');
        this.$emit('notify', {
          type: 'success',
          message: 'HPP, tarif & simulasi harga berhasil disimpan ke Master Produk (lokal).'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: 'Gagal menyimpan ke Master Produk: ' + ((err && err.message) || 'Terjadi kesalahan')
        });
      } finally {
        this.savingLocal = false;
      }
    },
    confirmAndPushToShopee: function () {
      if (!this.selectedProduct || !this.draft || !this.selectedShopeeItemId) return;
      var d = this.draft;
      var nama = String(d.namaProduk || '').trim();
      if (!nama) {
        this.$emit('notify', { type: 'warning', message: 'Nama produk wajib diisi.' });
        return;
      }

      var priceList = [];
      var stockList = [];
      var invalidZeroPrices = [];

      d.variants.forEach(function (v) {
        var targetIds = v.shopeeModelIds.length
          ? v.shopeeModelIds
          : d.variants.length === 1
            ? ['0']
            : [];
        if (!targetIds.length) return;
        var newPrice = Math.round(Number(v.newPrice) || 0);
        var origPrice = Math.round(Number(v.origPrice) || 0);
        var newStock = Math.max(0, Math.round(Number(v.newStock) || 0));
        var origStock = Math.max(0, Math.round(Number(v.origStock) || 0));

        if (newPrice !== origPrice) {
          if (newPrice <= 0) {
            invalidZeroPrices.push(v.namaTemplate);
          } else {
            targetIds.forEach(function (mid) {
              priceList.push({ modelId: Number(mid), originalPrice: newPrice });
            });
          }
        }
        if (newStock !== origStock) {
          targetIds.forEach(function (mid) {
            stockList.push({ modelId: Number(mid), stock: newStock });
          });
        }
      });

      if (invalidZeroPrices.length) {
        this.$emit('notify', {
          type: 'warning',
          message: 'Harga varian tidak boleh Rp 0 saat dikirim ke Shopee: ' + invalidZeroPrices.join(', ')
        });
        return;
      }

      var titleChanged = nama !== String(d.origNamaProduk || '').trim();
      var skuChanged = String(d.itemSku || '').trim() !== String(d.origItemSku || '').trim();
      if (!titleChanged && !skuChanged && !priceList.length && !stockList.length) {
        this.$emit('notify', {
          type: 'info',
          message: 'Tidak ada perubahan judul, SKU, harga, atau stok yang perlu dikirim ke Shopee (pastikan varian memiliki Model ID Shopee).'
        });
        return;
      }

      var summaryLines = [];
      if (titleChanged) summaryLines.push('• Judul produk: "' + nama + '"');
      if (skuChanged) summaryLines.push('• SKU induk: "' + (String(d.itemSku || '').trim() || '-') + '"');
      if (priceList.length) summaryLines.push('• Update harga untuk ' + priceList.length + ' model varian Shopee');
      if (stockList.length) summaryLines.push('• Update stok untuk ' + stockList.length + ' model varian Shopee');
      summaryLines.push('• Sekaligus menyimpan HPP & konfigurasi tarif di Master Produk lokal');

      var self = this;
      this.$emit('request-confirm', {
        title: 'Update Langsung ke Toko Shopee?',
        message:
          'Perubahan berikut akan dikirim via Code.gs ke Toko Shopee (Item ID #' +
          this.selectedShopeeItemId +
          '):\n\n' +
          summaryLines.join('\n'),
        confirmText: 'Ya, Update ke Shopee',
        cancelText: 'Batal',
        type: 'warning',
        onConfirm: function () {
          self.executePushToShopee({
            titleChanged: titleChanged,
            skuChanged: skuChanged,
            namaProduk: nama,
            itemSku: String(d.itemSku || '').trim(),
            priceList: priceList,
            stockList: stockList
          });
        }
      });
    },
    executePushToShopee: async function (plan) {
      if (!this.selectedProduct || !this.draft || !this.selectedShopeeItemId) return;
      this.savingShopee = true;
      try {
        var bundlePayload = {
          itemId: this.selectedShopeeItemId
        };
        if (plan.titleChanged || plan.skuChanged) {
          bundlePayload.itemUpdate = {};
          if (plan.titleChanged) bundlePayload.itemUpdate.itemName = plan.namaProduk;
          if (plan.skuChanged) bundlePayload.itemUpdate.itemSku = plan.itemSku;
        }
        if (plan.priceList.length) {
          bundlePayload.priceList = plan.priceList;
        }
        if (plan.stockList.length) {
          bundlePayload.stockList = plan.stockList;
        }

        var res = await ZcpShopeeGatewayService.updateProductPricingBundle(bundlePayload);
        var d = this.draft;

        var itemOk = !bundlePayload.itemUpdate || (res && res.itemResult && !res.itemResult.error);
        var priceOkMap = {};
        if (bundlePayload.priceList && res && res.priceResult && !res.priceResult.error) {
          var pSucc = Array.isArray(res.priceResult.successList) ? res.priceResult.successList : [];
          if (pSucc.length) {
            pSucc.forEach(function (s) {
              priceOkMap[String(s && s.model_id !== undefined ? s.model_id : '')] = true;
            });
          } else if (!(res.priceResult.failedCount > 0)) {
            bundlePayload.priceList.forEach(function (row) {
              priceOkMap[String(row.modelId)] = true;
            });
          }
        }

        var stockOkMap = {};
        if (bundlePayload.stockList && res && res.stockResult && !res.stockResult.error) {
          var sSucc = Array.isArray(res.stockResult.successList) ? res.stockResult.successList : [];
          if (sSucc.length) {
            sSucc.forEach(function (s) {
              stockOkMap[String(s && s.model_id !== undefined ? s.model_id : '')] = true;
            });
          } else if (!(res.stockResult.failedCount > 0)) {
            bundlePayload.stockList.forEach(function (row) {
              stockOkMap[String(row.modelId)] = true;
            });
          }
        }

        var localPayload = this.buildPricingPayload({
          commitAll: false,
          syncedToShopee: true,
          overrideNamaProduk: itemOk ? plan.namaProduk : d.origNamaProduk,
          overrideItemSku: itemOk ? plan.itemSku : d.origItemSku,
          priceByModelId: priceOkMap,
          stockByModelId: stockOkMap
        });

        var updatedProd = await ZcpMasterService.updateProdukPricing(this.selectedProduct.id, localPayload);
        this.selectedProductSnapshot = updatedProd;

        // Refresh draft baseline from saved Firestore state while preserving failed user inputs for retry
        var failedNewPrices = {};
        var failedNewStocks = {};
        d.variants.forEach(function (v) {
          var effectiveIds = v.shopeeModelIds.length
            ? v.shopeeModelIds
            : d.variants.length === 1
              ? ['0']
              : [];
          var pFailed =
            Math.round(Number(v.newPrice) || 0) !== Math.round(Number(v.origPrice) || 0) &&
            !effectiveIds.some(function (mid) { return Boolean(priceOkMap[mid]); });
          var sFailed =
            Math.round(Number(v.newStock) || 0) !== Math.round(Number(v.origStock) || 0) &&
            !effectiveIds.some(function (mid) { return Boolean(stockOkMap[mid]); });
          if (pFailed) failedNewPrices[v.id] = v.newPrice;
          if (sFailed) failedNewStocks[v.id] = v.newStock;
        });

        var nextDraft = this.buildDraftFromProduct(updatedProd);
        if (!itemOk) {
          nextDraft.namaProduk = plan.namaProduk;
          nextDraft.itemSku = plan.itemSku;
        }
        nextDraft.variants.forEach(function (nv) {
          if (failedNewPrices[nv.id] !== undefined) nv.newPrice = failedNewPrices[nv.id];
          if (failedNewStocks[nv.id] !== undefined) nv.newStock = failedNewStocks[nv.id];
        });
        this.draft = nextDraft;

        this.$emit('refresh-produk');

        if (res && res.hasErrors && Array.isArray(res.errors) && res.errors.length) {
          this.$emit('notify', {
            type: 'warning',
            message:
              'Sebagian update Shopee gagal (mis. harga sedang terkunci promo). Bagian yang berhasil sudah disimpan. Detail: ' +
              res.errors.slice(0, 2).join('; ')
          });
        } else {
          this.$emit('notify', {
            type: 'success',
            message: 'Berhasil update produk langsung ke Toko Shopee & Master Produk!'
          });
        }
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: 'Gagal update ke Toko Shopee: ' + ((err && err.message) || 'Terjadi kesalahan')
        });
      } finally {
        this.savingShopee = false;
      }
    }
  }
};
</script>
