<template>
<div>
  <!-- 3 KPI Operasional -->
  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Belum Selesai</div>
          <div class="kpi-value">{{ activeTotalCount }}</div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">pending_actions</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        <span v-if="overdueTotalCount" style="color: var(--accent-danger); font-weight: 600;">
          {{ overdueTotalCount }} pesanan lewat deadline
        </span>
        <span v-else>Semua masih dalam batas waktu</span>
      </div>
    </div>

    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Perlu Prioritas (&le; 3 Hari)</div>
          <div class="kpi-value">{{ urgentTotalCount }}</div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">schedule</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        Diurutkan paling atas berdasarkan deadline terdekat
      </div>
    </div>

    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Pesanan Selesai</div>
          <div class="kpi-value">{{ doneTotalCount }}</div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">task_alt</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        <template v-if="showCompletedInOperasional">
          <span class="kpi-highlight">Border hijau</span> dan dipindah ke bagian bawah
        </template>
        <span v-else>Disembunyikan dari daftar (Pengaturan Superadmin)</span>
      </div>
    </div>
  </div>

  <!-- Bulk Update Bar (hanya Admin/Superadmin) -->
  <div v-if="!isKaryawan && selectedIds.length > 0" class="card bulk-bar">
    <div class="bulk-bar-info">
      <span class="badge-count">{{ selectedIds.length }} pesanan dipilih</span>
      <span class="form-hint">
        {{
          isSuperadmin
            ? 'Atur jadwal mulai/deadline atau ubah status pesanan Shopee sekaligus.'
            : 'Atur tanggal mulai &amp; deadline sekaligus ke semua pesanan terpilih.'
        }}
      </span>
    </div>

    <div class="bulk-bar-controls">
      <div class="bulk-date-field">
        <label>Mulai Kerjakan</label>
        <input v-model="bulkMulai" type="date" class="form-control" :disabled="bulkSaving || bulkStatusShopeeSaving" />
      </div>
      <div class="bulk-date-field">
        <label>Selesai Sebelum</label>
        <input v-model="bulkDeadline" type="date" class="form-control" :disabled="bulkSaving || bulkStatusShopeeSaving" />
      </div>
      <div class="action-group">
        <button
          type="button"
          class="btn btn-primary"
          :disabled="bulkSaving || bulkStatusShopeeSaving"
          @click="applyBulkSchedule"
        >
          <span v-if="bulkSaving" class="spinner spinner-sm"></span>
          <span v-else class="material-symbols-rounded" style="font-size: 18px;">event_available</span>
          <span>Terapkan ke {{ selectedIds.length }} Pesanan</span>
        </button>
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="bulkSaving || bulkStatusShopeeSaving"
          @click="clearSelection"
        >
          Batal
        </button>
      </div>
    </div>

    <div v-if="isSuperadmin" class="bulk-bar-divider"></div>

    <div v-if="isSuperadmin" class="bulk-bar-controls">
      <div class="bulk-date-field">
        <label>Status Pesanan Shopee (Superadmin)</label>
        <select
          v-model="bulkStatusShopeeKey"
          class="form-select"
          :disabled="bulkSaving || bulkStatusShopeeSaving"
          aria-label="Pilih status pesanan Shopee untuk bulk update"
        >
          <option value="" disabled>-- Pilih Status Pesanan Shopee --</option>
          <option
            v-for="st in statusShopeeList"
            :key="st.id"
            :value="st.id"
          >
            {{ st.namaStatus }}
          </option>
          <option value="__clear__">Kosongkan Status Shopee</option>
        </select>
      </div>
      <div class="action-group">
        <button
          type="button"
          class="btn btn-info-solid"
          :disabled="bulkSaving || bulkStatusShopeeSaving || !bulkStatusShopeeKey"
          @click="applyBulkStatusShopee"
        >
          <span v-if="bulkStatusShopeeSaving" class="spinner spinner-sm"></span>
          <span v-else class="material-symbols-rounded" style="font-size: 18px;">local_mall</span>
          <span>Ubah Status Shopee ({{ selectedIds.length }})</span>
        </button>
      </div>
    </div>
  </div>

  <!-- Main Operasional Card -->
  <div class="card">
    <!-- Header Judul & Aksi Seleksi Massal -->
    <div class="panel-toolbar">
      <div class="panel-heading">
        <h2>Jadwal &amp; Progres Operasional</h2>
        <p>Pantau deadline, detail produk, progres sablon tiap sisi, serta atur kontribusi karyawan sebelum menyelesaikan pesanan.</p>
      </div>

      <div class="panel-actions">
        <button
          v-if="!isKaryawan && combinedOrderedList.length"
          type="button"
          class="btn btn-secondary btn-sm"
          @click="toggleSelectAll"
        >
          <span class="material-symbols-rounded" style="font-size: 17px;">
            {{ allSelected ? 'deselect' : 'select_all' }}
          </span>
          <span>{{ allSelected ? 'Batal Pilih Semua' : 'Pilih Semua' }}</span>
        </button>

        <button
          v-if="!isKaryawan && activeOrderedList.length"
          type="button"
          class="btn btn-secondary btn-sm"
          @click="selectAllActiveOnly"
        >
          <span>Pilih Aktif ({{ activeOrderedList.length }})</span>
        </button>
      </div>
    </div>

    <!-- Shopee-style Order Status Tabs -->
    <div class="shopee-tabs-bar" role="tablist" aria-label="Filter tab status pesanan Shopee">
      <button
        type="button"
        role="tab"
        class="shopee-tab-btn"
        :class="{ active: statusShopeeFilter === '' }"
        :aria-selected="statusShopeeFilter === ''"
        @click="selectStatusTab('')"
      >
        <span>Semua</span>
        <span v-if="getStatusTabCount('') !== null" class="shopee-tab-count">
          {{ getStatusTabCount('') }}
        </span>
      </button>

      <button
        v-for="sName in statusShopeeTabOptions"
        :key="sName"
        type="button"
        role="tab"
        class="shopee-tab-btn"
        :class="{ active: statusShopeeFilter === sName }"
        :aria-selected="statusShopeeFilter === sName"
        @click="selectStatusTab(sName)"
      >
        <span>{{ sName }}</span>
        <span v-if="getStatusTabCount(sName) !== null" class="shopee-tab-count">
          {{ getStatusTabCount(sName) }}
        </span>
      </button>

      <button
        type="button"
        role="tab"
        class="shopee-tab-btn"
        :class="{ active: statusShopeeFilter === '__empty__' }"
        :aria-selected="statusShopeeFilter === '__empty__'"
        @click="selectStatusTab('__empty__')"
      >
        <span>Tanpa Status</span>
        <span v-if="getStatusTabCount('__empty__') !== null" class="shopee-tab-count">
          {{ getStatusTabCount('__empty__') }}
        </span>
      </button>
    </div>

    <!-- Server-side Search & Filter Bar -->
    <div class="shopee-filter-bar">
      <div class="shopee-search-row">
        <div class="shopee-search-input-wrap">
          <span class="material-symbols-rounded input-icon">search</span>
          <input
            v-model="searchQuery"
            type="text"
            class="form-control"
            placeholder="Cari pemesan, Order SN, produk, variasi, SKU, asal..."
            aria-label="Cari operasional di server"
            @input="onSearchInput"
            @keyup.enter="onSearchEnter"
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

        <span v-if="searching" class="shopee-server-indicator" role="status" aria-live="polite">
          <span class="spinner spinner-sm"></span>
          <span>Mencari di server...</span>
        </span>

        <button
          v-if="hasActiveFilters"
          type="button"
          class="shopee-reset-btn"
          @click="resetFilters"
        >
          <span class="material-symbols-rounded" style="font-size: 16px;">restart_alt</span>
          <span>Reset Filter</span>
        </button>
      </div>

      <div class="shopee-filter-selects">
        <select
          v-model="deadlineFilter"
          class="filter-select"
          aria-label="Filter status dan deadline operasional"
          @change="onFilterChange"
        >
          <option value="all">Semua Deadline &amp; Status</option>
          <option value="active">Belum Selesai</option>
          <option value="overdue">Lewat Deadline</option>
          <option value="soon">Prioritas (&le; 3 Hari)</option>
          <option value="normal">Terjadwal (Normal)</option>
          <option value="unscheduled">Belum Dijadwalkan</option>
          <option v-if="showCompletedInOperasional" value="done">Sudah Selesai</option>
        </select>

        <select
          v-model="asalFilter"
          class="filter-select"
          aria-label="Filter asal pesanan"
          @change="onFilterChange"
        >
          <option value="">Semua Asal Pesanan</option>
          <option v-for="asal in asalFilterOptions" :key="asal" :value="asal">
            {{ asal }}
          </option>
        </select>

        <select
          v-model="kategoriFilter"
          class="filter-select"
          aria-label="Filter kategori produk"
          @change="onFilterChange"
        >
          <option value="">Semua Kategori</option>
          <option v-for="kName in kategoriFilterOptions" :key="kName" :value="kName">
            {{ kName }}
          </option>
        </select>

        <select
          v-model="produkFilter"
          class="filter-select"
          aria-label="Filter produk"
          @change="onFilterChange"
        >
          <option value="">Semua Produk</option>
          <option v-for="pName in produkFilterOptions" :key="pName" :value="pName">
            {{ pName }}
          </option>
        </select>

        <select
          v-model="sortOrder"
          class="filter-select"
          aria-label="Urutkan pesanan"
          @change="onFilterChange"
        >
          <option value="newest">Urutkan: Terbaru</option>
          <option value="oldest">Urutkan: Terlama</option>
        </select>
      </div>
    </div>

    <!-- Loading / Server Search Skeleton -->
    <div v-if="loading || searching" class="shopee-skeleton-list" aria-busy="true">
      <div v-for="n in 3" :key="'ops-skel-' + n" class="shopee-skeleton-card">
        <div class="shopee-skeleton-bar" style="width: 42%; height: 16px;"></div>
        <div class="shopee-skeleton-bar" style="width: 78%; height: 52px;"></div>
        <div class="shopee-skeleton-bar" style="width: 100%; height: 34px;"></div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else-if="!combinedOrderedList.length" class="empty-state">
      <div class="empty-state-icon">
        <span class="material-symbols-rounded">event_note</span>
      </div>
      <h3>{{ hasActiveFilters ? 'Tidak ada pesanan yang cocok' : 'Belum ada data pesanan' }}</h3>
      <p>
        {{
          hasActiveFilters
            ? 'Coba ubah tab status, filter, atau kata kunci pencarian di atas.'
            : 'Tambahkan pesanan terlebih dahulu di menu Pesanan.'
        }}
      </p>
      <div style="display: inline-flex; gap: 8px; flex-wrap: wrap; justify-content: center;">
        <button
          v-if="hasActiveFilters"
          type="button"
          class="btn btn-secondary"
          @click="resetFilters"
        >
          <span class="material-symbols-rounded" style="font-size: 17px;">restart_alt</span>
          <span>Reset Filter</span>
        </button>
        <button
          v-else
          type="button"
          class="btn btn-primary"
          @click="$emit('go-pesanan')"
        >
          Buka Menu Pesanan
        </button>
      </div>
    </div>

    <!-- Hybrid Shopee + Operasional Feed -->
    <div v-else class="shopee-orders-container">
      <!-- Bagian Atas: Pesanan Belum Selesai (diurutkan deadline terdekat) -->
      <div
        v-for="order in paginatedActiveOrders"
        :key="order.id"
        class="shopee-order-card"
        :class="{
          'is-overdue': !order.statusSelesai && deadlineBadgeMeta(order).cls === 'danger',
          'is-selected': !isKaryawan && isSelected(order.id)
        }"
      >
        <!-- TOP SECTION: Shopee-style Header Strip -->
        <div class="shopee-card-header">
          <div class="shopee-card-header-left">
            <input
              v-if="!isKaryawan"
              type="checkbox"
              class="op-checkbox"
              :checked="isSelected(order.id)"
              :aria-label="'Pilih pesanan ' + order.namaPemesan"
              @change="toggleSelect(order.id)"
            />

            <span class="shopee-buyer-chip">
              <span class="material-symbols-rounded">person</span>
              <span>{{ order.namaPemesan }}</span>
              <span
                v-if="order.shopeeBuyerUsername && order.shopeeBuyerUsername !== order.namaPemesan"
                class="shopee-buyer-username"
              >
                (@{{ order.shopeeBuyerUsername }})
              </span>
            </span>

            <span class="badge-count">{{ getOrderTotalQty(order) }} pcs</span>

            <span v-if="getOrderProdukItems(order).length > 1" class="asal-badge">
              <span class="material-symbols-rounded" style="font-size: 13px;">layers</span>
              <span>{{ getOrderProdukItems(order).length }} Produk</span>
            </span>

            <span v-if="order.namaAsalPesanan" class="asal-badge">
              <span class="material-symbols-rounded" style="font-size: 13px;">storefront</span>
              <span>{{ order.namaAsalPesanan }}</span>
            </span>

            <span v-if="order.namaExpedisi" class="shopee-carrier-box">
              <span class="material-symbols-rounded" style="font-size: 14px;">local_shipping</span>
              <span>{{ order.namaExpedisi }}</span>
            </span>

            <span v-if="order.shopeePackageNumber" class="shopee-package-no">
              Resi/Paket: {{ order.shopeePackageNumber }}
            </span>
          </div>

          <div class="shopee-card-header-right">
            <span v-if="order.shopeeOrderSn" class="shopee-order-sn-badge">
              <span>{{ order.shopeeOrderSn }}</span>
              <button
                type="button"
                class="shopee-copy-btn"
                title="Salin No. Pesanan"
                aria-label="Salin nomor pesanan"
                @click="copyOrderSn(order.shopeeOrderSn)"
              >
                <span class="material-symbols-rounded" style="font-size: 14px;">content_copy</span>
              </button>
            </span>

            <span
              v-if="resolveOrderStatusShopeeName(order)"
              class="shopee-status-pill"
              :class="getShopeeStatusPillClass(resolveOrderStatusShopeeName(order))"
            >
              <span class="material-symbols-rounded" style="font-size: 13px;">local_mall</span>
              <span>{{ resolveOrderStatusShopeeName(order) }}</span>
            </span>

            <span class="status-badge" :class="deadlineBadgeMeta(order).cls">
              <span class="material-symbols-rounded" style="font-size: 14px;">
                {{ deadlineBadgeMeta(order).icon }}
              </span>
              <span>{{ deadlineBadgeMeta(order).text }}</span>
            </span>

            <span v-if="order.anggapSablonSelesai" class="status-badge done">
              <span class="material-symbols-rounded" style="font-size: 14px;">done_all</span>
              <span>Sablon Selesai (100%)</span>
            </span>
          </div>
        </div>

        <!-- TOP SECTION: Shopee-style Product Rows -->
        <div class="shopee-card-body-ops">
          <div class="shopee-item-list">
            <div
              v-for="(pItem, pIdx) in getOrderProdukItems(order)"
              :key="pItem.itemId || pIdx"
              class="shopee-item-row"
            >
              <button
                v-if="resolveItemImage(pItem)"
                type="button"
                class="shopee-item-thumb is-clickable"
                title="Klik untuk memperbesar foto produk"
                @click="openImageLightbox(resolveItemImage(pItem), pItem.namaProduk)"
              >
                <img
                  :src="resolveItemImage(pItem)"
                  :alt="pItem.namaProduk"
                  loading="lazy"
                  referrerpolicy="no-referrer"
                  @error="markImageBroken(resolveItemImage(pItem))"
                />
              </button>
              <div v-else class="shopee-item-thumb" aria-hidden="true">
                <span class="material-symbols-rounded" style="font-size: 24px;">inventory_2</span>
              </div>

              <div class="shopee-item-meta">
                <div class="shopee-item-title">
                  <span v-if="getOrderProdukItems(order).length > 1" class="pesanan-produk-index">#{{ pIdx + 1 }}</span>
                  <span>{{ pItem.namaProduk }}</span>
                  <span v-if="resolveItemKategoriName(pItem, order)" class="kategori-badge">
                    {{ resolveItemKategoriName(pItem, order) }}
                  </span>
                </div>

                <div
                  v-if="getItemVariantDisplay(pItem) || getItemVariantAttributesList(pItem).length || pItem.modelSku"
                  class="shopee-item-variant-line"
                >
                  <span v-if="getItemVariantDisplay(pItem)">
                    Variasi: <strong>{{ getItemVariantDisplay(pItem) }}</strong>
                  </span>
                  <span
                    v-for="attr in getItemVariantAttributesList(pItem)"
                    :key="attr.key"
                    class="shopee-attr-chip"
                  >
                    {{ attr.key }}: {{ attr.value }}
                  </span>
                  <span v-if="pItem.modelSku" class="shopee-item-sku">
                    SKU: {{ pItem.modelSku }}
                  </span>
                </div>

                <div class="shopee-item-side-row">
                  <template v-if="getResolvedItemSides(pItem).length">
                    <span
                      v-for="sideChip in getResolvedItemSides(pItem)"
                      :key="(pItem.itemId || pIdx) + '_chip_' + sideChip"
                      class="chip"
                      style="padding: 1px 8px; font-size: 11px;"
                    >
                      {{ sideChip }}
                    </span>
                  </template>
                  <span v-else class="shopee-item-no-side-badge">
                    <span class="material-symbols-rounded" style="font-size: 12px;">block</span>
                    <span>Tanpa Sisi Sablon</span>
                  </span>
                </div>
              </div>

              <div class="shopee-item-qty">
                <span>&times;{{ pItem.jumlahProduk }}</span>
                <span v-if="pItem.hargaSatuan > 0" class="shopee-item-price">
                  {{ formatRupiah(pItem.hargaSatuan) }}
                </span>
              </div>
            </div>
          </div>

          <div v-if="(order.fileDesigns && order.fileDesigns.length) || order.catatan" class="shopee-order-extras">
            <div v-if="order.fileDesigns && order.fileDesigns.length">
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                @click="openFilePreview(order)"
              >
                <span class="material-symbols-rounded" style="font-size: 15px;">attach_file</span>
                <span>Preview File Desain ({{ order.fileDesigns.length }} File)</span>
              </button>
            </div>
            <div v-if="order.catatan" class="shopee-order-note-box">
              <span class="material-symbols-rounded">sticky_note_2</span>
              <span><strong>Catatan:</strong> {{ order.catatan }}</span>
            </div>
          </div>
        </div>

        <!-- BOTTOM SECTION: 100% Preserved Sablon & Operasional Controls -->
        <div class="ops-sablon-section">
          <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; flex-wrap: wrap;">
            <!-- Ringkasan Kontribusi Karyawan -->
            <div style="flex: 1 1 250px; min-width: 0;">
              <div class="kontribusi-inline-row" style="margin-top: 0;">
                <span
                  class="status-badge"
                  :class="isKontribusiComplete(order) ? 'done' : 'warn'"
                >
                  <span class="material-symbols-rounded" style="font-size: 14px;">group</span>
                  <span>
                    Kontribusi: {{ getKontribusiTotal(order) }}/{{ getOrderTotalQty(order) }} pcs
                    <template v-if="getOrderTotalSisi(order) > 0">
                      ({{ getKontribusiTotalSisi(order) }}/{{ getOrderTotalSisi(order) }} sisi)
                    </template>
                  </span>
                </span>
                <span
                  v-for="k in order.kontribusi"
                  :key="k.uid"
                  class="chip"
                >
                  {{ k.nama }}: <strong>{{ k.qty }} pcs</strong>
                  <span v-if="getKontribusiEntrySisi(order, k) > 0" class="chip-sisi-sub">
                    ({{ getKontribusiEntrySisi(order, k) }} sisi)
                  </span>
                </span>
              </div>
            </div>

            <!-- Jadwal Mulai & Deadline -->
            <div class="op-schedule-col" style="flex: 1 1 270px; max-width: 380px;">
              <template v-if="!isKaryawan">
                <div class="op-date-pair">
                  <div class="op-date-field">
                    <label>Mulai Kerjakan</label>
                    <input
                      type="date"
                      class="form-control"
                      :value="getDraftDate(order.id, 'tanggalMulai')"
                      :disabled="Boolean(savingIdMap[order.id])"
                      @input="onDateInput(order, 'tanggalMulai', $event.target.value)"
                    />
                  </div>
                  <div class="op-date-field">
                    <label>Selesai Sebelum</label>
                    <input
                      type="date"
                      class="form-control"
                      :value="getDraftDate(order.id, 'tanggalDeadline')"
                      :disabled="Boolean(savingIdMap[order.id])"
                      @input="onDateInput(order, 'tanggalDeadline', $event.target.value)"
                    />
                  </div>
                </div>
                <button
                  v-if="dirtyMap[order.id]"
                  type="button"
                  class="btn btn-primary btn-sm"
                  :disabled="Boolean(savingIdMap[order.id])"
                  @click="saveSingleSchedule(order)"
                >
                  <span v-if="savingIdMap[order.id]" class="spinner spinner-sm"></span>
                  <span>Simpan Jadwal</span>
                </button>
              </template>
              <div v-else class="readonly-schedule-box">
                <span class="chip">Mulai: {{ formatDateString(order.tanggalMulai) }}</span>
                <span class="chip">Deadline: {{ formatDateString(order.tanggalDeadline) }}</span>
              </div>
            </div>

            <!-- Aksi Kontribusi & Tandai Selesai (Sejajar Horizontal / X) -->
            <div class="op-action-col op-action-wrap">
              <div class="op-action-row">
                <button
                  type="button"
                  class="btn btn-secondary"
                  :disabled="Boolean(savingIdMap[order.id])"
                  @click="openKontribusiModal(order)"
                >
                  <span class="material-symbols-rounded" style="font-size: 18px;">group</span>
                  <span>Atur Kontribusi</span>
                </button>
                <button
                  type="button"
                  class="btn btn-success"
                  :disabled="Boolean(savingIdMap[order.id]) || !canMarkOrderSelesai(order)"
                  :title="getSelesaiButtonTooltip(order)"
                  @click="handleToggleSelesai(order)"
                >
                  <span class="material-symbols-rounded" style="font-size: 18px;">
                    {{ isShopeeShippedOrClosed(order) ? 'lock' : 'check_circle' }}
                  </span>
                  <span>Pesanan Selesai</span>
                </button>
              </div>
              <span v-if="isShopeeShippedOrClosed(order)" class="op-action-hint is-locked">
                <span class="material-symbols-rounded" style="font-size: 14px;">lock</span>
                <span>Status Shopee sudah dikirim/selesai — tombol Pesanan Selesai dikunci</span>
              </span>
              <span v-else-if="!isKontribusiComplete(order)" class="op-action-hint">
                Kontribusi {{ getKontribusiTotal(order) }}/{{ getOrderTotalQty(order) }} pcs
              </span>
            </div>
          </div>

          <!-- Indikator Progres Sablon Per Sisi + Toggle Anggap Sablon Selesai -->
          <div class="op-sisi-section" style="border: 1px solid var(--border-color); border-radius: var(--radius-sm); background: var(--bg-surface);">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="form-hint" style="font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; font-size: 11px;">
                  Progres Sablon Per Sisi
                </span>
                <span v-if="getOrderLinkedSablonCount(order) > 0" class="badge-count" style="font-size: 11px; padding: 2px 8px;">
                  {{ getOrderLinkedSablonCount(order) }} jadwal sablon
                </span>
              </div>

              <button
                v-if="!isKaryawan && hasOrderAnySide(order)"
                type="button"
                class="toggle-switch-inline"
                :class="{ 'is-on': order.anggapSablonSelesai }"
                role="switch"
                :aria-checked="Boolean(order.anggapSablonSelesai)"
                :disabled="Boolean(togglingSablonMap[order.id])"
                title="Jika ON, progres seluruh sisi sablon pada pesanan ini dianggap 100% selesai"
                @click="onToggleAnggapSablonSelesai(order)"
              >
                <span class="toggle-switch-track">
                  <span class="toggle-switch-thumb"></span>
                </span>
                <span class="toggle-switch-label">
                  Anggap Semua Sablon Selesai: {{ order.anggapSablonSelesai ? 'ON' : 'OFF' }}
                </span>
              </button>
            </div>

            <div
              v-for="(pItem, pIdx) in getOrderProdukItems(order)"
              :key="(pItem.itemId || pIdx) + '_sisi_grp'"
              class="op-produk-sisi-group"
            >
              <div v-if="getOrderProdukItems(order).length > 1" class="op-produk-sisi-head">
                <span class="pesanan-produk-index">#{{ pIdx + 1 }}</span>
                <strong>{{ pItem.namaProduk }}</strong>
                <span class="badge-count" style="font-size: 11px;">{{ pItem.jumlahProduk }} pcs</span>
                <span v-if="getItemVariantDisplay(pItem)" class="form-hint">({{ getItemVariantDisplay(pItem) }})</span>
              </div>

              <template v-if="getResolvedItemSides(pItem).length">
                <div
                  v-for="sisi in getResolvedItemSides(pItem)"
                  :key="(pItem.itemId || pIdx) + '_' + sisi"
                  class="op-sisi-row"
                >
                  <div class="op-sisi-label">
                    <span class="chip">{{ sisi }}</span>
                  </div>
                  <div class="op-progress-wrap">
                    <div class="op-progress-track">
                      <div
                        class="op-progress-fill"
                        :class="{ complete: getItemSideDoneCount(order, pItem, pIdx, sisi) >= pItem.jumlahProduk }"
                        :style="{ width: getSidePercent(getItemSideDoneCount(order, pItem, pIdx, sisi), pItem.jumlahProduk) + '%' }"
                      ></div>
                    </div>
                  </div>
                  <div class="op-sisi-count">
                    <strong>{{ getItemSideDoneCount(order, pItem, pIdx, sisi) }}/{{ pItem.jumlahProduk }}</strong> selesai
                  </div>
                </div>
              </template>
              <div v-else class="form-hint" style="display: flex; align-items: center; gap: 6px; padding: 2px 0;">
                <span class="shopee-item-no-side-badge">Tanpa Sisi</span>
                <span>Tidak memerlukan progres sablon per sisi.</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Bagian Bawah: Pesanan Selesai (Border Hijau & Divider) -->
      <template v-if="showCompletedInOperasional && paginatedDoneOrders.length">
        <div class="op-section-divider">
          <span>Pesanan Selesai ({{ paginatedDoneOrders.length }})</span>
        </div>

        <div
          v-for="order in paginatedDoneOrders"
          :key="order.id"
          class="shopee-order-card is-done"
          :class="{ 'is-selected': !isKaryawan && isSelected(order.id) }"
        >
          <!-- TOP SECTION: Shopee-style Header Strip (Done) -->
          <div class="shopee-card-header">
            <div class="shopee-card-header-left">
              <input
                v-if="!isKaryawan"
                type="checkbox"
                class="op-checkbox"
                :checked="isSelected(order.id)"
                :aria-label="'Pilih pesanan ' + order.namaPemesan"
                @change="toggleSelect(order.id)"
              />

              <span class="shopee-buyer-chip">
                <span class="material-symbols-rounded">person</span>
                <span>{{ order.namaPemesan }}</span>
                <span
                  v-if="order.shopeeBuyerUsername && order.shopeeBuyerUsername !== order.namaPemesan"
                  class="shopee-buyer-username"
                >
                  (@{{ order.shopeeBuyerUsername }})
                </span>
              </span>

              <span class="badge-count">{{ getOrderTotalQty(order) }} pcs</span>

              <span v-if="getOrderProdukItems(order).length > 1" class="asal-badge">
                <span class="material-symbols-rounded" style="font-size: 13px;">layers</span>
                <span>{{ getOrderProdukItems(order).length }} Produk</span>
              </span>

              <span v-if="order.namaAsalPesanan" class="asal-badge">
                <span class="material-symbols-rounded" style="font-size: 13px;">storefront</span>
                <span>{{ order.namaAsalPesanan }}</span>
              </span>

              <span v-if="order.namaExpedisi" class="shopee-carrier-box">
                <span class="material-symbols-rounded" style="font-size: 14px;">local_shipping</span>
                <span>{{ order.namaExpedisi }}</span>
              </span>

              <span v-if="order.shopeePackageNumber" class="shopee-package-no">
                Resi/Paket: {{ order.shopeePackageNumber }}
              </span>
            </div>

            <div class="shopee-card-header-right">
              <span v-if="order.shopeeOrderSn" class="shopee-order-sn-badge">
                <span>{{ order.shopeeOrderSn }}</span>
                <button
                  type="button"
                  class="shopee-copy-btn"
                  title="Salin No. Pesanan"
                  aria-label="Salin nomor pesanan"
                  @click="copyOrderSn(order.shopeeOrderSn)"
                >
                  <span class="material-symbols-rounded" style="font-size: 14px;">content_copy</span>
                </button>
              </span>

              <span
                v-if="resolveOrderStatusShopeeName(order)"
                class="shopee-status-pill"
                :class="getShopeeStatusPillClass(resolveOrderStatusShopeeName(order))"
              >
                <span class="material-symbols-rounded" style="font-size: 13px;">local_mall</span>
                <span>{{ resolveOrderStatusShopeeName(order) }}</span>
              </span>

              <span class="status-badge done">
                <span class="material-symbols-rounded" style="font-size: 14px;">check_circle</span>
                <span>Selesai</span>
              </span>

              <span v-if="order.anggapSablonSelesai" class="status-badge done">
                <span class="material-symbols-rounded" style="font-size: 14px;">done_all</span>
                <span>Sablon Selesai (100%)</span>
              </span>

              <span class="completed-by-tag">
                <span class="material-symbols-rounded" style="font-size: 14px;">person</span>
                <span>Selesai oleh: {{ order.completedByName || 'Admin' }}</span>
              </span>
            </div>
          </div>

          <!-- TOP SECTION: Shopee-style Product Rows (Done) -->
          <div class="shopee-card-body-ops">
            <div class="shopee-item-list">
              <div
                v-for="(pItem, pIdx) in getOrderProdukItems(order)"
                :key="pItem.itemId || pIdx"
                class="shopee-item-row"
              >
                <button
                  v-if="resolveItemImage(pItem)"
                  type="button"
                  class="shopee-item-thumb is-clickable"
                  title="Klik untuk memperbesar foto produk"
                  @click="openImageLightbox(resolveItemImage(pItem), pItem.namaProduk)"
                >
                  <img
                    :src="resolveItemImage(pItem)"
                    :alt="pItem.namaProduk"
                    loading="lazy"
                    referrerpolicy="no-referrer"
                    @error="markImageBroken(resolveItemImage(pItem))"
                  />
                </button>
                <div v-else class="shopee-item-thumb" aria-hidden="true">
                  <span class="material-symbols-rounded" style="font-size: 24px;">inventory_2</span>
                </div>

                <div class="shopee-item-meta">
                  <div class="shopee-item-title">
                    <span v-if="getOrderProdukItems(order).length > 1" class="pesanan-produk-index">#{{ pIdx + 1 }}</span>
                    <span>{{ pItem.namaProduk }}</span>
                    <span v-if="resolveItemKategoriName(pItem, order)" class="kategori-badge">
                      {{ resolveItemKategoriName(pItem, order) }}
                    </span>
                  </div>

                  <div
                    v-if="getItemVariantDisplay(pItem) || getItemVariantAttributesList(pItem).length || pItem.modelSku"
                    class="shopee-item-variant-line"
                  >
                    <span v-if="getItemVariantDisplay(pItem)">
                      Variasi: <strong>{{ getItemVariantDisplay(pItem) }}</strong>
                    </span>
                    <span
                      v-for="attr in getItemVariantAttributesList(pItem)"
                      :key="attr.key"
                      class="shopee-attr-chip"
                    >
                      {{ attr.key }}: {{ attr.value }}
                    </span>
                    <span v-if="pItem.modelSku" class="shopee-item-sku">
                      SKU: {{ pItem.modelSku }}
                    </span>
                  </div>

                  <div class="shopee-item-side-row">
                    <template v-if="getResolvedItemSides(pItem).length">
                      <span
                        v-for="sideChip in getResolvedItemSides(pItem)"
                        :key="(pItem.itemId || pIdx) + '_dchip_' + sideChip"
                        class="chip"
                        style="padding: 1px 8px; font-size: 11px;"
                      >
                        {{ sideChip }}
                      </span>
                    </template>
                    <span v-else class="shopee-item-no-side-badge">
                      <span class="material-symbols-rounded" style="font-size: 12px;">block</span>
                      <span>Tanpa Sisi Sablon</span>
                    </span>
                  </div>
                </div>

                <div class="shopee-item-qty">
                  <span>&times;{{ pItem.jumlahProduk }}</span>
                  <span v-if="pItem.hargaSatuan > 0" class="shopee-item-price">
                    {{ formatRupiah(pItem.hargaSatuan) }}
                  </span>
                </div>
              </div>
            </div>

            <div v-if="(order.fileDesigns && order.fileDesigns.length) || order.catatan" class="shopee-order-extras">
              <div v-if="order.fileDesigns && order.fileDesigns.length">
                <button
                  type="button"
                  class="btn btn-secondary btn-sm"
                  @click="openFilePreview(order)"
                >
                  <span class="material-symbols-rounded" style="font-size: 15px;">attach_file</span>
                  <span>Preview File Desain ({{ order.fileDesigns.length }} File)</span>
                </button>
              </div>
              <div v-if="order.catatan" class="shopee-order-note-box">
                <span class="material-symbols-rounded">sticky_note_2</span>
                <span><strong>Catatan:</strong> {{ order.catatan }}</span>
              </div>
            </div>
          </div>

          <!-- BOTTOM SECTION: Preserved Operasional Controls (Done) -->
          <div class="ops-sablon-section">
            <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; flex-wrap: wrap;">
              <div style="flex: 1 1 250px; min-width: 0;">
                <div v-if="order.kontribusi && order.kontribusi.length" class="kontribusi-inline-row" style="margin-top: 0;">
                  <span class="form-hint" style="font-weight: 600;">Kontribusi:</span>
                  <span
                    v-for="k in order.kontribusi"
                    :key="k.uid"
                    class="chip"
                  >
                    {{ k.nama }}: <strong>{{ k.qty }} pcs</strong>
                    <span v-if="getKontribusiEntrySisi(order, k) > 0" class="chip-sisi-sub">
                      ({{ getKontribusiEntrySisi(order, k) }} sisi)
                    </span>
                  </span>
                </div>
              </div>

              <div class="op-schedule-col" style="flex: 1 1 270px; max-width: 380px;">
                <template v-if="!isKaryawan">
                  <div class="op-date-pair">
                    <div class="op-date-field">
                      <label>Mulai Kerjakan</label>
                      <input
                        type="date"
                        class="form-control"
                        :value="getDraftDate(order.id, 'tanggalMulai')"
                        :disabled="Boolean(savingIdMap[order.id])"
                        @input="onDateInput(order, 'tanggalMulai', $event.target.value)"
                      />
                    </div>
                    <div class="op-date-field">
                      <label>Selesai Sebelum</label>
                      <input
                        type="date"
                        class="form-control"
                        :value="getDraftDate(order.id, 'tanggalDeadline')"
                        :disabled="Boolean(savingIdMap[order.id])"
                        @input="onDateInput(order, 'tanggalDeadline', $event.target.value)"
                      />
                    </div>
                  </div>
                  <button
                    v-if="dirtyMap[order.id]"
                    type="button"
                    class="btn btn-primary btn-sm"
                    :disabled="Boolean(savingIdMap[order.id])"
                    @click="saveSingleSchedule(order)"
                  >
                    <span v-if="savingIdMap[order.id]" class="spinner spinner-sm"></span>
                    <span>Simpan Jadwal</span>
                  </button>
                </template>
                <div v-else class="readonly-schedule-box">
                  <span class="chip">Mulai: {{ formatDateString(order.tanggalMulai) }}</span>
                  <span class="chip">Deadline: {{ formatDateString(order.tanggalDeadline) }}</span>
                </div>
              </div>

              <div class="op-action-col op-action-wrap">
                <div class="op-action-row">
                  <button
                    v-if="canUndoSelesai(order)"
                    type="button"
                    class="btn btn-secondary"
                    :disabled="Boolean(savingIdMap[order.id])"
                    @click="handleToggleSelesai(order)"
                  >
                    <span class="material-symbols-rounded" style="font-size: 18px;">undo</span>
                    <span>Batal Selesai</span>
                  </button>
                </div>
                <span v-if="!canUndoSelesai(order)" class="op-action-hint">
                  Selesai oleh {{ order.completedByName || 'Admin' }}. Hanya Superadmin yang dapat membatalkan.
                </span>
              </div>
            </div>

            <!-- Progres Sablon Per Sisi (Done) -->
            <div class="op-sisi-section" style="border: 1px solid var(--border-color); border-radius: var(--radius-sm); background: var(--bg-surface);">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
                <span class="form-hint" style="font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; font-size: 11px;">
                  Progres Sablon Per Sisi
                </span>
                <span v-if="getOrderLinkedSablonCount(order) > 0" class="badge-count" style="font-size: 11px; padding: 2px 8px;">
                  {{ getOrderLinkedSablonCount(order) }} jadwal sablon
                </span>
              </div>

              <div
                v-for="(pItem, pIdx) in getOrderProdukItems(order)"
                :key="(pItem.itemId || pIdx) + '_done_sisi_grp'"
                class="op-produk-sisi-group"
              >
                <div v-if="getOrderProdukItems(order).length > 1" class="op-produk-sisi-head">
                  <span class="pesanan-produk-index">#{{ pIdx + 1 }}</span>
                  <strong>{{ pItem.namaProduk }}</strong>
                  <span class="badge-count" style="font-size: 11px;">{{ pItem.jumlahProduk }} pcs</span>
                  <span v-if="getItemVariantDisplay(pItem)" class="form-hint">({{ getItemVariantDisplay(pItem) }})</span>
                </div>

                <template v-if="getResolvedItemSides(pItem).length">
                  <div
                    v-for="sisi in getResolvedItemSides(pItem)"
                    :key="(pItem.itemId || pIdx) + '_' + sisi"
                    class="op-sisi-row"
                  >
                    <div class="op-sisi-label">
                      <span class="chip">{{ sisi }}</span>
                    </div>
                    <div class="op-progress-wrap">
                      <div class="op-progress-track">
                        <div
                          class="op-progress-fill complete"
                          :style="{ width: getSidePercent(getItemSideDoneCount(order, pItem, pIdx, sisi), pItem.jumlahProduk) + '%' }"
                        ></div>
                      </div>
                    </div>
                    <div class="op-sisi-count">
                      <strong>{{ getItemSideDoneCount(order, pItem, pIdx, sisi) }}/{{ pItem.jumlahProduk }}</strong> selesai
                    </div>
                  </div>
                </template>
                <div v-else class="form-hint" style="display: flex; align-items: center; gap: 6px; padding: 2px 0;">
                  <span class="shopee-item-no-side-badge">Tanpa Sisi</span>
                  <span>Tidak memerlukan progres sablon per sisi.</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <div
      v-if="!loading && !searching && (combinedOrderedList.length || currentServerPage > 1)"
      class="server-pagination-bar"
    >
      <div class="server-pagination-info">
        <span>
          Menampilkan <strong>{{ combinedOrderedList.length }}</strong> pesanan
          <template v-if="serverPaginationTotalCount !== null">
            &bull; Total <strong>{{ serverPaginationTotalCount }}</strong> pesanan
          </template>
        </span>
        <label class="server-pagination-size">
          <span>Tampilkan:</span>
          <select
            class="filter-select"
            :value="String(currentServerPageSize)"
            aria-label="Jumlah pesanan per halaman"
            @change="onServerPageSizeChange($event.target.value)"
          >
            <option value="10">10</option>
            <option value="25">25</option>
            <option value="50">50</option>
          </select>
        </label>
      </div>

      <div class="server-pagination-controls">
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          :disabled="loading || searching || !serverHasPrev"
          @click="$emit('prev-page')"
        >
          <span class="material-symbols-rounded" style="font-size: 17px;">chevron_left</span>
          <span>Sebelumnya</span>
        </button>

        <span class="server-pagination-page-pill">Halaman {{ currentServerPage }}</span>

        <button
          type="button"
          class="btn btn-secondary btn-sm"
          :disabled="loading || searching || !serverHasMore"
          @click="$emit('next-page')"
        >
          <span>Berikutnya</span>
          <span class="material-symbols-rounded" style="font-size: 17px;">chevron_right</span>
        </button>
      </div>
    </div>
  </div>

  <!-- Modal Atur Kontribusi Karyawan -->
  <div
    v-if="kontribusiModal.visible && kontribusiModal.order"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    @click.self="closeKontribusiModal"
  >
    <div class="modal-card">
      <div class="modal-header">
        <div>
          <h3 class="modal-title">Atur Kontribusi Produksi</h3>
          <div class="form-hint">
            {{ kontribusiModal.order.namaPemesan }} — {{ kontribusiModal.order.namaProduk }}
            <template v-if="!kontribusiModalIsMulti">
              (Target: {{ getOrderTotalQty(kontribusiModal.order) }} pcs &times; {{ kontribusiModalSisiCount }} sisi = <strong>{{ kontribusiModalTargetSisi }} sisi</strong>)
            </template>
            <template v-else>
              (Total Target: {{ getOrderTotalQty(kontribusiModal.order) }} pcs &bull; <strong>{{ kontribusiModalTargetSisi }} sisi</strong> dari {{ kontribusiModalItems.length }} produk)
            </template>
          </div>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          :disabled="kontribusiModal.saving"
          aria-label="Tutup modal"
          @click="closeKontribusiModal"
        >
          <span class="material-symbols-rounded">close</span>
        </button>
      </div>

      <form @submit.prevent="saveKontribusiModal">
        <div class="modal-body">
          <div v-if="kontribusiModal.error" class="alert alert-danger" role="alert">
            <span class="material-symbols-rounded">error</span>
            <div>{{ kontribusiModal.error }}</div>
          </div>

          <div
            class="kontribusi-summary-bar"
            :class="{
              over: kontribusiModalExceeds,
              complete: !kontribusiModalExceeds && kontribusiDraftTotal === getOrderTotalQty(kontribusiModal.order)
            }"
          >
            <div class="kontribusi-summary-metrics">
              <div>
                <div style="font-size: 11.5px; opacity: 0.85;">Total Qty Kontribusi</div>
                <div style="font-size: 16px; font-weight: 700;">
                  {{ kontribusiDraftTotal }} / {{ getOrderTotalQty(kontribusiModal.order) }} pcs
                </div>
              </div>
              <div class="kontribusi-summary-divider"></div>
              <div>
                <div style="font-size: 11.5px; opacity: 0.85;">
                  <template v-if="!kontribusiModalIsMulti">
                    Total Sisi Diselesaikan ({{ kontribusiModalSisiCount }} sisi / pcs)
                  </template>
                  <template v-else>
                    Total Sisi Diselesaikan
                  </template>
                </div>
                <div style="font-size: 18px; font-weight: 800;">
                  {{ kontribusiDraftTotalSisi }} / {{ kontribusiModalTargetSisi }} sisi
                </div>
              </div>
            </div>
            <div style="text-align: right; font-size: 12.5px; font-weight: 600;">
              <span v-if="kontribusiModalExceeds">
                Melebihi target kontribusi!
              </span>
              <span v-else-if="kontribusiDraftTotal === getOrderTotalQty(kontribusiModal.order)">
                Lengkap! {{ kontribusiDraftTotalSisi }} sisi siap ditandai Selesai
              </span>
              <span v-else>
                Sisa: {{ getOrderTotalQty(kontribusiModal.order) - kontribusiDraftTotal }} pcs
                ({{ kontribusiModalTargetSisi - kontribusiDraftTotalSisi }} sisi)
              </span>
            </div>
          </div>

          <!-- Ringkasan target per produk jika pesanan memiliki > 1 produk -->
          <div v-if="kontribusiModalIsMulti" class="kontribusi-multi-summary-chips">
            <span
              v-for="(itSum, sIdx) in kontribusiPerItemSummary"
              :key="itSum.itemId"
              class="chip"
              :class="{
                'is-done-chip': !itSum.exceeds && itSum.draft === itSum.target,
                'is-over-chip': itSum.exceeds
              }"
            >
              #{{ sIdx + 1 }} {{ itSum.namaProduk }}:
              <strong>{{ itSum.draft }}/{{ itSum.target }} pcs</strong>
              <span class="chip-sisi-sub">({{ itSum.sisiCount }} sisi)</span>
            </span>
          </div>

          <div class="form-hint" style="margin-bottom: 10px;">
            <template v-if="!kontribusiModalIsMulti">
              Total sisi dihitung otomatis dari <strong>qty &times; {{ kontribusiModalSisiCount }} sisi</strong>. Anda dapat menyimpan kontribusi bertahap; tombol "Pesanan Selesai" aktif jika total qty sama dengan jumlah pesanan.
            </template>
            <template v-else>
              Isi kontribusi pcs per produk untuk setiap karyawan. Total sisi otomatis dihitung sesuai jumlah sisi masing-masing produk.
            </template>
          </div>

          <div v-if="!kontribusiModal.rows.length" class="empty-state" style="padding: 24px 12px;">
            <p style="margin: 0;">Belum ada akun Admin atau Karyawan aktif. Superadmin dapat menambahkannya di menu Akun Karyawan.</p>
          </div>

          <div v-else class="kontribusi-list">
            <div
              v-for="row in kontribusiModal.rows"
              :key="row.uid"
              class="kontribusi-row"
              :class="{ 'kontribusi-multi-row': kontribusiModalIsMulti }"
            >
              <div class="kontribusi-staff-info" :style="kontribusiModalIsMulti ? 'width: 100%; justify-content: space-between;' : ''">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <strong>{{ row.nama }}</strong>
                  <span class="role-badge" :class="row.role">{{ row.role }}</span>
                  <span v-if="row.uid === currentUserUid" class="badge-count">Saya</span>
                </div>
                <div v-if="kontribusiModalIsMulti" class="kontribusi-qty-wrap">
                  <span class="badge-count">{{ getModalRowQty(row) }} pcs</span>
                  <span
                    class="kontribusi-sisi-calc"
                    :class="{ 'is-active': getModalRowSisi(row) > 0 }"
                  >
                    <strong>{{ getModalRowSisi(row) }} sisi</strong>
                  </span>
                </div>
              </div>

              <div v-if="!kontribusiModalIsMulti" class="kontribusi-qty-wrap">
                <span
                  class="kontribusi-sisi-calc"
                  :class="{ 'is-active': (parseInt(row.qty, 10) || 0) > 0 }"
                  :title="(Math.max(0, parseInt(row.qty, 10) || 0)) + ' qty × ' + kontribusiModalSisiCount + ' sisi'"
                >
                  <template v-if="(parseInt(row.qty, 10) || 0) > 0">
                    {{ Math.max(0, parseInt(row.qty, 10) || 0) }} &times; {{ kontribusiModalSisiCount }} = <strong>{{ getRowSisiCount(row.qty) }} sisi</strong>
                  </template>
                  <template v-else>0 sisi</template>
                </span>
                <input
                  v-model.number="row.qty"
                  type="number"
                  min="0"
                  :max="getOrderTotalQty(kontribusiModal.order)"
                  step="1"
                  class="form-control kontribusi-qty-input"
                  :disabled="kontribusiModal.saving"
                />
                <span class="form-hint">pcs</span>
              </div>

              <div v-else class="kontribusi-multi-items">
                <div
                  v-for="(it, iIdx) in kontribusiModalItems"
                  :key="it.itemId || iIdx"
                  class="kontribusi-item-input-box"
                >
                  <div class="kontribusi-item-label">
                    <span>#{{ iIdx + 1 }} {{ it.namaProduk }}</span>
                    <span class="form-hint">{{ getResolvedItemSides(it).length }} sisi • maks {{ it.jumlahProduk }}</span>
                  </div>
                  <div class="kontribusi-qty-wrap">
                    <span
                      class="kontribusi-sisi-calc"
                      :class="{ 'is-active': (parseInt(row.itemQtys[it.itemId || ('item_' + (iIdx + 1))], 10) || 0) > 0 }"
                    >
                      {{ (Math.max(0, parseInt(row.itemQtys[it.itemId || ('item_' + (iIdx + 1))], 10) || 0)) * getResolvedItemSides(it).length }} sisi
                    </span>
                    <input
                      v-model.number="row.itemQtys[it.itemId || ('item_' + (iIdx + 1))]"
                      type="number"
                      min="0"
                      :max="it.jumlahProduk"
                      step="1"
                      class="form-control kontribusi-qty-input"
                      style="width: 78px;"
                      :disabled="kontribusiModal.saving"
                    />
                    <span class="form-hint">pcs</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="modal-footer">
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="kontribusiModal.saving"
            @click="closeKontribusiModal"
          >
            Batal
          </button>
          <button
            type="submit"
            class="btn btn-primary"
            :disabled="kontribusiModal.saving || kontribusiModalExceeds || !kontribusiModal.rows.length"
          >
            <span v-if="kontribusiModal.saving" class="spinner spinner-sm"></span>
            <span>{{ kontribusiModal.saving ? 'Menyimpan...' : 'Simpan Kontribusi' }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>

  <!-- Image Preview Lightbox -->
  <div
    v-if="lightbox.visible"
    class="shopee-lightbox-overlay"
    role="dialog"
    aria-modal="true"
    @click.self="closeImageLightbox"
  >
    <div class="shopee-lightbox-card">
      <button
        type="button"
        class="shopee-lightbox-close"
        aria-label="Tutup preview gambar"
        @click="closeImageLightbox"
      >
        <span class="material-symbols-rounded" style="font-size: 20px;">close</span>
      </button>
      <img :src="lightbox.url" :alt="lightbox.caption || 'Preview produk'" class="shopee-lightbox-img" referrerpolicy="no-referrer" />
      <div v-if="lightbox.caption" class="shopee-lightbox-caption">{{ lightbox.caption }}</div>
    </div>
  </div>

  <file-preview-modal
    :visible="Boolean(filePreviewOrder)"
    :title="'File Design — ' + (filePreviewOrder ? filePreviewOrder.namaPemesan : '')"
    :subtitle="filePreviewOrder ? (filePreviewOrder.namaProduk + ' • ' + (filePreviewOrder.fileDesigns || []).length + ' file') : ''"
    :files="filePreviewOrder ? filePreviewOrder.fileDesigns : []"
    @close="closeFilePreview"
  ></file-preview-modal>
</div>
</template>

<script>
import { ZcpAlert } from '../services/alertService.js';
import { ZcpPesananService } from '../services/pesananService.js';
import { ZcpSablonService } from '../services/sablonService.js';

function getOrderTimestampMs(order) {
  if (!order || !order.createdAt) return 0;
  if (typeof order.createdAt.toMillis === 'function') return order.createdAt.toMillis();
  if (typeof order.createdAt.toDate === 'function') return order.createdAt.toDate().getTime();
  if (typeof order.createdAt.seconds === 'number') return order.createdAt.seconds * 1000;
  var parsed = Date.parse(order.createdAt);
  return isNaN(parsed) ? 0 : parsed;
}

export default {
  name: 'OperasionalView',
  props: {
    pesananList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    sablonList: {
      type: Array,
      default: function () {
        return [];
      }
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
    asalPesananList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    statusShopeeList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    staffList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    loading: { type: Boolean, default: false },
    searching: { type: Boolean, default: false },
    userRole: { type: String, default: 'superadmin' },
    currentUserUid: { type: String, default: '' },
    hasMore: { type: Boolean, default: false },
    defaultPageSize: {
      type: [Number, String],
      default: 10
    },
    showCompletedInOperasional: {
      type: Boolean,
      default: true
    },
    stats: {
      type: Object,
      default: null
    },
    statusTabCounts: {
      type: Object,
      default: function () {
        return { all: null, empty: null, byStatus: {} };
      }
    },
    pageInfo: {
      type: Object,
      default: function () {
        return { page: 1, pageSize: 10, hasMore: false, hasPrev: false, serverMode: true };
      }
    }
  },
  emits: [
    'notify',
    'request-confirm',
    'go-pesanan',
    'prev-page',
    'next-page',
    'change-page-size',
    'query-orders',
    'refresh-orders'
  ],
  data: function () {
    return {
      searchQuery: '',
      deadlineFilter: 'all',
      kategoriFilter: '',
      asalFilter: '',
      produkFilter: '',
      statusShopeeFilter: '',
      sortOrder: 'newest',
      searchDebounceTimer: null,
      currentPage: 1,
      localPageSize: this.defaultPageSize,
      selectedIds: [],
      bulkMulai: '',
      bulkDeadline: '',
      bulkSaving: false,
      bulkStatusShopeeKey: '',
      bulkStatusShopeeSaving: false,
      draftDates: {},
      dirtyMap: {},
      savingIdMap: {},
      togglingSablonMap: {},
      brokenImages: {},
      filePreviewOrder: null,
      lightbox: {
        visible: false,
        url: '',
        caption: ''
      },
      kontribusiModal: {
        visible: false,
        order: null,
        rows: [],
        saving: false,
        error: ''
      }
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
    showCompletedInOperasional: function (val) {
      this.currentPage = 1;
      if (!val && this.deadlineFilter === 'done') {
        this.deadlineFilter = 'all';
      }
      if (this.hasActiveFilters) {
        this.emitQueryOrders();
      }
    },
    pesananList: {
      immediate: true,
      handler: function (list) {
        var nextDrafts = Object.assign({}, this.draftDates);
        var existingIds = {};
        for (var i = 0; i < list.length; i++) {
          var order = list[i];
          existingIds[order.id] = true;
          if (!this.dirtyMap[order.id]) {
            nextDrafts[order.id] = {
              tanggalMulai: order.tanggalMulai || '',
              tanggalDeadline: order.tanggalDeadline || ''
            };
          }
        }
        this.draftDates = nextDrafts;
        this.selectedIds = this.selectedIds.filter(function (id) {
          return Boolean(existingIds[id]);
        });
      }
    }
  },
  computed: {
    hasActiveFilters: function () {
      return Boolean(
        (this.searchQuery || '').trim() ||
          (this.deadlineFilter && this.deadlineFilter !== 'all') ||
          this.asalFilter ||
          this.kategoriFilter ||
          this.produkFilter ||
          this.statusShopeeFilter ||
          (this.sortOrder && this.sortOrder !== 'newest')
      );
    },
    /**
     * Agregasi cadangan langsung dari daftar sablon yang sudah di-print
     * (memperhitungkan pembagian rata otomatis pada sisi ter-grouping).
     */
    completedSablonTotals: function () {
      var totals = {};
      for (var i = 0; i < this.sablonList.length; i++) {
        var s = this.sablonList[i];
        var checkedCount = Array.isArray(s.perulanganChecks)
          ? s.perulanganChecks.filter(Boolean).length
          : s.statusSelesai
          ? Math.max(1, parseInt(s.jumlahPerulangan, 10) || 1)
          : 0;
        if (checkedCount <= 0) continue;
        var items = Array.isArray(s.pesananItems) ? s.pesananItems : [];
        for (var j = 0; j < items.length; j++) {
          var item = items[j];
          var pid = item && item.pesananId;
          if (!pid) continue;
          if (!totals[pid]) totals[pid] = {};
          var expanded = ZcpSablonService.expandItemToSideTotals(item, checkedCount);
          Object.keys(expanded).forEach(function (side) {
            totals[pid][side] = ZcpSablonService.roundQty(
              (totals[pid][side] || 0) + (Number(expanded[side]) || 0)
            );
          });
        }
      }
      return totals;
    },
    linkedSablonCountMap: function () {
      var map = {};
      for (var i = 0; i < this.sablonList.length; i++) {
        var s = this.sablonList[i];
        var items = Array.isArray(s.pesananItems) ? s.pesananItems : [];
        var seenInRecord = {};
        for (var j = 0; j < items.length; j++) {
          var pid = items[j] && items[j].pesananId;
          if (pid && !seenInRecord[pid]) {
            seenInRecord[pid] = true;
            map[pid] = (map[pid] || 0) + 1;
          }
        }
      }
      return map;
    },
    activeTotalCount: function () {
      if (this.stats && typeof this.stats.activePesanan === 'number') {
        return this.stats.activePesanan;
      }
      return this.stats && this.stats.activePesanan === null && this.loading ? '…' : 0;
    },
    doneTotalCount: function () {
      if (this.stats && typeof this.stats.donePesanan === 'number') {
        return this.stats.donePesanan;
      }
      return this.stats && this.stats.donePesanan === null && this.loading ? '…' : 0;
    },
    overdueTotalCount: function () {
      if (this.stats && typeof this.stats.overduePesanan === 'number') {
        return this.stats.overduePesanan;
      }
      return 0;
    },
    urgentTotalCount: function () {
      if (this.stats && typeof this.stats.urgentPesanan === 'number') {
        return this.stats.urgentPesanan;
      }
      return this.stats && this.stats.urgentPesanan === null && this.loading ? '…' : 0;
    },
    statusShopeeTabOptions: function () {
      var map = {};
      var names = [];
      (this.statusShopeeList || []).forEach(function (st) {
        if (st && st.namaStatus && !map[st.namaStatus]) {
          map[st.namaStatus] = true;
          names.push(st.namaStatus);
        }
      });
      return names;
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
      this.pesananList.forEach(function (o) {
        self.getOrderKategoriNames(o).forEach(function (kName) {
          if (kName && !map[kName]) {
            map[kName] = true;
            names.push(kName);
          }
        });
      });
      return names.sort();
    },
    asalFilterOptions: function () {
      var map = {};
      var names = [];
      this.asalPesananList.forEach(function (a) {
        if (a && a.namaAsal && !map[a.namaAsal]) {
          map[a.namaAsal] = true;
          names.push(a.namaAsal);
        }
      });
      this.pesananList.forEach(function (o) {
        if (o && o.namaAsalPesanan && !map[o.namaAsalPesanan]) {
          map[o.namaAsalPesanan] = true;
          names.push(o.namaAsalPesanan);
        }
      });
      return names.sort();
    },
    produkFilterOptions: function () {
      var map = {};
      var names = [];
      (this.produkList || []).forEach(function (p) {
        if (p && p.namaProduk && !map[p.namaProduk]) {
          map[p.namaProduk] = true;
          names.push(p.namaProduk);
        }
      });
      var self = this;
      this.pesananList.forEach(function (o) {
        self.getOrderProdukItems(o).forEach(function (it) {
          if (it && it.namaProduk && !map[it.namaProduk]) {
            map[it.namaProduk] = true;
            names.push(it.namaProduk);
          }
        });
      });
      return names.sort();
    },
    /**
     * Daftar langsung dari hasil server query (tanpa double-filtering client-side
     * yang bertentangan), hanya menyaring completed jika pengaturan Superadmin menyembunyikannya.
     */
    visibleServerOrders: function () {
      var showDone = this.showCompletedInOperasional;
      return (this.pesananList || []).filter(function (order) {
        if (!showDone && order.statusSelesai) return false;
        return true;
      });
    },
    /**
     * Pesanan aktif diurutkan paling atas berdasarkan deadline terdekat/lewat deadline,
     * diikuti pesanan belum dijadwalkan sesuai sortOrder.
     */
    activeOrderedList: function () {
      var active = this.visibleServerOrders.filter(function (o) {
        return !o.statusSelesai;
      });
      var sortDir = this.sortOrder === 'oldest' ? 1 : -1;
      return active.slice().sort(function (a, b) {
        var daysA = ZcpPesananService.getDaysUntilDeadline(a.tanggalDeadline);
        var daysB = ZcpPesananService.getDaysUntilDeadline(b.tanggalDeadline);
        var hasA = daysA !== null;
        var hasB = daysB !== null;
        if (hasA && hasB && daysA !== daysB) {
          return daysA - daysB;
        }
        if (hasA !== hasB) {
          return hasA ? -1 : 1;
        }
        return (getOrderTimestampMs(a) - getOrderTimestampMs(b)) * sortDir;
      });
    },
    doneOrderedList: function () {
      if (!this.showCompletedInOperasional) return [];
      var done = this.visibleServerOrders.filter(function (o) {
        return Boolean(o.statusSelesai);
      });
      return ZcpPesananService && ZcpPesananService.sortOrdersByCreatedAt
        ? ZcpPesananService.sortOrdersByCreatedAt(done, this.sortOrder)
        : done;
    },
    isKaryawan: function () {
      return this.userRole === 'karyawan';
    },
    isSuperadmin: function () {
      return this.userRole === 'superadmin';
    },
    combinedOrderedList: function () {
      return this.activeOrderedList.concat(this.doneOrderedList);
    },
    currentServerPage: function () {
      return this.pageInfo && Number(this.pageInfo.page) > 0 ? Number(this.pageInfo.page) : 1;
    },
    currentServerPageSize: function () {
      var n = this.pageInfo && Number(this.pageInfo.pageSize);
      if (n === 10 || n === 25 || n === 50) return n;
      var def = Number(this.defaultPageSize);
      if (def === 10 || def === 25 || def === 50) return def;
      return 10;
    },
    serverHasMore: function () {
      if (this.pageInfo && typeof this.pageInfo.hasMore === 'boolean') {
        return this.pageInfo.hasMore;
      }
      return Boolean(this.hasMore);
    },
    serverHasPrev: function () {
      if (this.pageInfo && typeof this.pageInfo.hasPrev === 'boolean') {
        return this.pageInfo.hasPrev;
      }
      return this.currentServerPage > 1;
    },
    serverPaginationTotalCount: function () {
      var hasNonTabFilter = Boolean(
        (this.searchQuery || '').trim() ||
          (this.deadlineFilter && this.deadlineFilter !== 'all') ||
          this.asalFilter ||
          this.kategoriFilter ||
          this.produkFilter
      );
      if (hasNonTabFilter) return null;
      if (this.statusShopeeFilter) {
        var tabCnt = this.getStatusTabCount(this.statusShopeeFilter);
        return typeof tabCnt === 'number' ? tabCnt : null;
      }
      var allCnt = this.getStatusTabCount('');
      return typeof allCnt === 'number' ? allCnt : null;
    },
    paginatedCombinedList: function () {
      return this.combinedOrderedList;
    },
    paginatedActiveOrders: function () {
      return this.activeOrderedList;
    },
    paginatedDoneOrders: function () {
      return this.doneOrderedList;
    },
    allVisibleIds: function () {
      return this.combinedOrderedList.map(function (o) {
        return o.id;
      });
    },
    allSelected: function () {
      if (!this.combinedOrderedList.length) return false;
      var selectedMap = {};
      this.selectedIds.forEach(function (id) {
        selectedMap[id] = true;
      });
      return this.combinedOrderedList.every(function (o) {
        return Boolean(selectedMap[o.id]);
      });
    },
    kontribusiModalItems: function () {
      return this.getOrderProdukItems(this.kontribusiModal.order);
    },
    kontribusiModalIsMulti: function () {
      return this.kontribusiModalItems.length > 1;
    },
    kontribusiDraftTotal: function () {
      var self = this;
      return (this.kontribusiModal.rows || []).reduce(function (sum, r) {
        return sum + self.getModalRowQty(r);
      }, 0);
    },
    kontribusiPerItemSummary: function () {
      var self = this;
      return this.kontribusiModalItems.map(function (it, idx) {
        var key = it.itemId || 'item_' + (idx + 1);
        var sum = (self.kontribusiModal.rows || []).reduce(function (acc, r) {
          return acc + Math.max(0, parseInt(r.itemQtys && r.itemQtys[key], 10) || 0);
        }, 0);
        var target = Number(it.jumlahProduk) || 0;
        return {
          itemId: key,
          namaProduk: it.namaProduk,
          namaTemplateSisi: it.namaTemplateSisi,
          sisiCount: self.getResolvedItemSides(it).length,
          draft: sum,
          target: target,
          exceeds: sum > target
        };
      });
    },
    kontribusiModalExceeds: function () {
      var target = this.getOrderTotalQty(this.kontribusiModal.order);
      if (this.kontribusiDraftTotal > target) return true;
      if (this.kontribusiModalIsMulti) {
        return this.kontribusiPerItemSummary.some(function (it) {
          return it.exceeds;
        });
      }
      return false;
    },
    kontribusiModalSisiCount: function () {
      return this.getOrderSisiCount(this.kontribusiModal.order);
    },
    kontribusiModalTargetSisi: function () {
      return this.getOrderTotalSisi(this.kontribusiModal.order);
    },
    kontribusiDraftTotalSisi: function () {
      var self = this;
      return (this.kontribusiModal.rows || []).reduce(function (sum, r) {
        return sum + self.getModalRowSisi(r);
      }, 0);
    }
  },
  methods: {
    buildServerQueryFilters: function () {
      var df = this.deadlineFilter || 'all';
      var mappedStatusFilter = 'all';
      var mappedDeadlineFilter = 'all';
      if (df === 'active') {
        mappedStatusFilter = 'active';
        mappedDeadlineFilter = 'all';
      } else if (df === 'done') {
        mappedStatusFilter = 'done';
        mappedDeadlineFilter = 'done';
      } else if (df === 'overdue' || df === 'soon' || df === 'normal' || df === 'unscheduled') {
        mappedStatusFilter = 'active';
        mappedDeadlineFilter = df;
      }
      return {
        search: (this.searchQuery || '').trim(),
        statusFilter: mappedStatusFilter,
        showCompleted: Boolean(this.showCompletedInOperasional),
        asal: this.asalFilter || '',
        kategori: this.kategoriFilter || '',
        produk: this.produkFilter || '',
        statusShopee: this.statusShopeeFilter || '',
        deadlineFilter: mappedDeadlineFilter,
        sortOrder: this.sortOrder || 'newest'
      };
    },
    emitQueryOrders: function () {
      this.currentPage = 1;
      this.$emit('query-orders', this.buildServerQueryFilters());
    },
    getStatusTabCount: function (tabValue) {
      var counts = this.statusTabCounts || {};
      if (tabValue === '') {
        if (typeof counts.all === 'number') return counts.all;
        if (this.stats) {
          if (this.showCompletedInOperasional && typeof this.stats.totalPesanan === 'number') {
            return this.stats.totalPesanan;
          }
          if (!this.showCompletedInOperasional && typeof this.stats.activePesanan === 'number') {
            return this.stats.activePesanan;
          }
        }
        return null;
      }
      if (tabValue === '__empty__') {
        return typeof counts.empty === 'number' ? counts.empty : null;
      }
      var byStatus = counts.byStatus && typeof counts.byStatus === 'object' ? counts.byStatus : {};
      return typeof byStatus[tabValue] === 'number' ? byStatus[tabValue] : null;
    },
    refreshAfterMutation: function () {
      this.$emit('refresh-orders');
    },
    selectStatusTab: function (statusVal) {
      if (this.statusShopeeFilter === statusVal) return;
      this.statusShopeeFilter = statusVal;
      this.emitQueryOrders();
    },
    onFilterChange: function () {
      this.emitQueryOrders();
    },
    onSearchInput: function () {
      var self = this;
      if (this.searchDebounceTimer) {
        clearTimeout(this.searchDebounceTimer);
      }
      this.searchDebounceTimer = setTimeout(function () {
        self.searchDebounceTimer = null;
        self.emitQueryOrders();
      }, 350);
    },
    onSearchEnter: function () {
      if (this.searchDebounceTimer) {
        clearTimeout(this.searchDebounceTimer);
        this.searchDebounceTimer = null;
      }
      this.emitQueryOrders();
    },
    clearSearch: function () {
      this.searchQuery = '';
      if (this.searchDebounceTimer) {
        clearTimeout(this.searchDebounceTimer);
        this.searchDebounceTimer = null;
      }
      this.emitQueryOrders();
    },
    resetFilters: function () {
      if (this.searchDebounceTimer) {
        clearTimeout(this.searchDebounceTimer);
        this.searchDebounceTimer = null;
      }
      this.searchQuery = '';
      this.deadlineFilter = 'all';
      this.asalFilter = '';
      this.kategoriFilter = '';
      this.produkFilter = '';
      this.statusShopeeFilter = '';
      this.sortOrder = 'newest';
      this.emitQueryOrders();
    },
    findMatchedMasterProduk: function (item) {
      if (!item || !Array.isArray(this.produkList)) return null;
      var pid = String(item.produkId || '').trim();
      var shopeeItemId = String(item.shopeeItemId || '').trim();
      var normName = String(item.namaProduk || '').trim().toLowerCase();
      for (var i = 0; i < this.produkList.length; i++) {
        var p = this.produkList[i];
        if (!p) continue;
        if (pid && p.id === pid) return p;
      }
      if (shopeeItemId) {
        for (var j = 0; j < this.produkList.length; j++) {
          var p2 = this.produkList[j];
          if (p2 && Array.isArray(p2.shopeeItemIds) && p2.shopeeItemIds.indexOf(shopeeItemId) !== -1) {
            return p2;
          }
        }
      }
      if (normName) {
        for (var k = 0; k < this.produkList.length; k++) {
          var p3 = this.produkList[k];
          if (p3 && String(p3.namaProduk || '').trim().toLowerCase() === normName) {
            return p3;
          }
        }
      }
      return null;
    },
    findMatchedMasterTemplate: function (prod, item) {
      if (!prod || !Array.isArray(prod.templateSisi) || !item) return null;
      var tid = String(item.templateSisiId || '').trim();
      var modelId = String(item.shopeeModelId || '').trim();
      var normTpl = String(item.namaTemplateSisi || '').trim().toLowerCase();
      var normModel = String(item.shopeeModelName || '').trim().toLowerCase();
      for (var i = 0; i < prod.templateSisi.length; i++) {
        var tpl = prod.templateSisi[i];
        if (!tpl) continue;
        if (tid && tpl.id === tid) return tpl;
      }
      if (modelId) {
        for (var j = 0; j < prod.templateSisi.length; j++) {
          var tpl2 = prod.templateSisi[j];
          if (tpl2 && Array.isArray(tpl2.shopeeModelIds) && tpl2.shopeeModelIds.indexOf(modelId) !== -1) {
            return tpl2;
          }
        }
      }
      for (var k = 0; k < prod.templateSisi.length; k++) {
        var tpl3 = prod.templateSisi[k];
        if (!tpl3) continue;
        var tplName = String(tpl3.namaTemplate || '').trim().toLowerCase();
        if (tplName && (tplName === normTpl || tplName === normModel)) {
          return tpl3;
        }
      }
      return null;
    },
    resolveItemImage: function (item) {
      if (!item) return '';
      var candidates = [];
      if (typeof item.imageUrl === 'string' && item.imageUrl.trim()) {
        candidates.push(item.imageUrl.trim());
      }
      var prod = this.findMatchedMasterProduk(item);
      if (prod) {
        var tpl = this.findMatchedMasterTemplate(prod, item);
        if (tpl && typeof tpl.imageUrl === 'string' && tpl.imageUrl.trim()) {
          candidates.push(tpl.imageUrl.trim());
        }
        if (Array.isArray(prod.images) && prod.images.length && typeof prod.images[0] === 'string' && prod.images[0].trim()) {
          candidates.push(prod.images[0].trim());
        }
        if (typeof prod.imageUrl === 'string' && prod.imageUrl.trim()) {
          candidates.push(prod.imageUrl.trim());
        }
      }
      for (var i = 0; i < candidates.length; i++) {
        var url = candidates[i];
        if (url && !this.brokenImages[url]) {
          return url;
        }
      }
      return '';
    },
    markImageBroken: function (url) {
      if (!url) return;
      this.brokenImages = Object.assign({}, this.brokenImages, (function () {
        var obj = {};
        obj[url] = true;
        return obj;
      })());
    },
    openImageLightbox: function (url, caption) {
      if (!url) return;
      this.lightbox = {
        visible: true,
        url: url,
        caption: caption || ''
      };
    },
    closeImageLightbox: function () {
      this.lightbox.visible = false;
      this.lightbox.url = '';
      this.lightbox.caption = '';
    },
    getItemVariantDisplay: function (item) {
      if (!item) return '';
      var modelName = String(item.shopeeModelName || '').trim();
      if (modelName) return modelName;
      if (Array.isArray(item.tierValues) && item.tierValues.length) {
        var joined = item.tierValues
          .map(function (v) {
            return String(v || '').trim();
          })
          .filter(Boolean)
          .join(', ');
        if (joined) return joined;
      }
      return String(item.namaTemplateSisi || '').trim();
    },
    getResolvedItemSides: function (pItem) {
      if (!pItem) return [];
      if (
        ZcpPesananService &&
        typeof ZcpPesananService.resolveOrderItemSidesFromMaster === 'function'
      ) {
        return ZcpPesananService.resolveOrderItemSidesFromMaster(pItem, this.produkList);
      }
      return pItem.denganSisi !== false && Array.isArray(pItem.namaSisi) ? pItem.namaSisi : [];
    },
    getOrderSideTargets: function (order) {
      if (ZcpPesananService && typeof ZcpPesananService.getOrderSideTargets === 'function') {
        return ZcpPesananService.getOrderSideTargets(order, this.produkList);
      }
      return {};
    },
    isShopeeShippedOrClosed: function (order) {
      if (!order) return false;
      var resolvedStatusName = this.resolveOrderStatusShopeeName(order);
      var checkOrder =
        resolvedStatusName && resolvedStatusName !== order.namaStatusShopee
          ? Object.assign({}, order, { namaStatusShopee: resolvedStatusName })
          : order;
      if (
        ZcpPesananService &&
        typeof ZcpPesananService.isShopeeOrderShippedOrClosed === 'function'
      ) {
        return Boolean(ZcpPesananService.isShopeeOrderShippedOrClosed(checkOrder));
      }
      var rawStatus = String(checkOrder.shopeeOrderStatus || '').trim().toUpperCase();
      var closedCodes = ['SHIPPED', 'TO_CONFIRM_RECEIVE', 'COMPLETED', 'CANCELLED', 'IN_CANCEL', 'TO_RETURN'];
      if (rawStatus && closedCodes.indexOf(rawStatus) !== -1) return true;
      var label = String(checkOrder.namaStatusShopee || '').trim().toLowerCase();
      var closedLabels = ['dikirim', 'menunggu konfirmasi', 'selesai', 'dibatalkan', 'pengajuan batal', 'pengembalian'];
      return Boolean(label && closedLabels.indexOf(label) !== -1);
    },
    canMarkOrderSelesai: function (order) {
      return this.isKontribusiComplete(order) && !this.isShopeeShippedOrClosed(order);
    },
    getSelesaiButtonTooltip: function (order) {
      if (this.isShopeeShippedOrClosed(order)) {
        return 'Status Shopee sudah dikirim/selesai — tombol Pesanan Selesai dikunci';
      }
      if (!this.isKontribusiComplete(order)) {
        return (
          'Total kontribusi harus sama dengan qty pesanan (' +
          this.getOrderTotalQty(order) +
          ' pcs)'
        );
      }
      return 'Tandai pesanan selesai';
    },
    getItemVariantAttributesList: function (item) {
      var attrs =
        item && item.variantAttributes && typeof item.variantAttributes === 'object'
          ? item.variantAttributes
          : null;
      if (!attrs || !Object.keys(attrs).length) {
        var prod = this.findMatchedMasterProduk(item);
        var tpl = this.findMatchedMasterTemplate(prod, item);
        if (tpl && tpl.variantAttributes && typeof tpl.variantAttributes === 'object' && Object.keys(tpl.variantAttributes).length) {
          attrs = tpl.variantAttributes;
        } else if (
          prod &&
          Array.isArray(prod.variantGroups) &&
          prod.variantGroups.length &&
          item &&
          Array.isArray(item.tierValues) &&
          item.tierValues.length
        ) {
          attrs = {};
          for (var g = 0; g < prod.variantGroups.length && g < item.tierValues.length; g++) {
            var gName = String((prod.variantGroups[g] && prod.variantGroups[g].name) || '').trim();
            var tVal = String(item.tierValues[g] || '').trim();
            if (gName && tVal) attrs[gName] = tVal;
          }
        }
      }
      if (!attrs) return [];
      var out = [];
      Object.keys(attrs).forEach(function (k) {
        var cleanKey = String(k || '').trim();
        var cleanVal = String(attrs[k] || '').trim();
        if (cleanKey && cleanVal) {
          out.push({ key: cleanKey, value: cleanVal });
        }
      });
      return out;
    },
    getShopeeStatusPillClass: function (statusName) {
      var s = String(statusName || '').trim().toLowerCase();
      if (!s) return 'is-default';
      if (s.indexOf('perlu dikirim') !== -1 || s.indexOf('ready_to_ship') !== -1) {
        return 'is-perlu-dikirim';
      }
      if (s.indexOf('diproses') !== -1 || s.indexOf('proses') !== -1 || s.indexOf('processed') !== -1) {
        return 'is-diproses';
      }
      if (s.indexOf('dikirim') !== -1 || s.indexOf('shipped') !== -1 || s.indexOf('kirim') !== -1) {
        return 'is-dikirim';
      }
      if (s.indexOf('selesai') !== -1 || s.indexOf('completed') !== -1) {
        return 'is-selesai';
      }
      if (s.indexOf('batal') !== -1 || s.indexOf('cancel') !== -1 || s.indexOf('retur') !== -1) {
        return 'is-dibatalkan';
      }
      return 'is-default';
    },
    copyOrderSn: async function (sn) {
      var text = String(sn || '').trim();
      if (!text) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        this.$emit('notify', {
          type: 'success',
          message: 'No. Pesanan ' + text + ' disalin.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: 'Gagal menyalin No. Pesanan.'
        });
      }
    },
    formatRupiah: function (val) {
      var num = Number(val) || 0;
      return 'Rp' + Math.round(num).toLocaleString('id-ID');
    },
    getOrderLinkedSablonCount: function (order) {
      if (!order || !order.id) return 0;
      return this.linkedSablonCountMap[order.id] || 0;
    },
    hasOrderAnySide: function (order) {
      var self = this;
      return this.getOrderProdukItems(order).some(function (it) {
        return self.getResolvedItemSides(it).length > 0;
      });
    },
    onToggleAnggapSablonSelesai: async function (order) {
      if (this.isKaryawan || !order || order.statusSelesai || this.togglingSablonMap[order.id]) return;
      var nextVal = !order.anggapSablonSelesai;
      this.togglingSablonMap[order.id] = true;
      try {
        await ZcpPesananService.toggleAnggapSablonSelesai(order.id, nextVal, order);
        this.$emit('notify', {
          type: nextVal ? 'success' : 'info',
          message: nextVal
            ? 'Semua sablon "' + order.namaPemesan + '" dianggap selesai (100%).'
            : 'Mode anggap sablon selesai untuk "' + order.namaPemesan + '" dinonaktifkan.'
        });
        this.refreshAfterMutation();
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal mengubah status anggap sablon selesai.'
        });
      } finally {
        this.togglingSablonMap[order.id] = false;
      }
    },
    onServerPageSizeChange: function (val) {
      var n = Number(val) || 10;
      this.localPageSize = n;
      this.$emit('change-page-size', n);
    },
    isSelected: function (id) {
      return this.selectedIds.indexOf(id) !== -1;
    },
    toggleSelect: function (id) {
      var idx = this.selectedIds.indexOf(id);
      if (idx === -1) {
        this.selectedIds.push(id);
      } else {
        this.selectedIds.splice(idx, 1);
      }
    },
    toggleSelectAll: function () {
      if (this.allSelected) {
        this.selectedIds = [];
      } else {
        this.selectedIds = this.allVisibleIds.slice();
      }
    },
    selectAllActiveOnly: function () {
      this.selectedIds = this.activeOrderedList.map(function (o) {
        return o.id;
      });
    },
    clearSelection: function () {
      this.selectedIds = [];
    },
    getDraftDate: function (orderId, field) {
      return this.draftDates[orderId] ? this.draftDates[orderId][field] || '' : '';
    },
    onDateInput: function (order, field, val) {
      if (!this.draftDates[order.id]) {
        this.draftDates[order.id] = {
          tanggalMulai: order.tanggalMulai || '',
          tanggalDeadline: order.tanggalDeadline || ''
        };
      }
      this.draftDates[order.id][field] = val;
      this.dirtyMap[order.id] =
        this.draftDates[order.id].tanggalMulai !== (order.tanggalMulai || '') ||
        this.draftDates[order.id].tanggalDeadline !== (order.tanggalDeadline || '');
    },
    saveSingleSchedule: async function (order) {
      if (this.isKaryawan) return;
      var draft = this.draftDates[order.id] || {};
      var mulai = draft.tanggalMulai || '';
      var deadline = draft.tanggalDeadline || '';

      if (mulai && deadline && deadline < mulai) {
        this.$emit('notify', {
          type: 'error',
          message: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.'
        });
        return;
      }

      this.savingIdMap[order.id] = true;
      try {
        await ZcpPesananService.updateJadwal(
          order.id,
          {
            tanggalMulai: mulai,
            tanggalDeadline: deadline
          },
          order.namaPemesan
        );
        this.dirtyMap[order.id] = false;
        this.$emit('notify', {
          type: 'success',
          message: 'Jadwal pesanan "' + order.namaPemesan + '" berhasil disimpan.'
        });
        this.refreshAfterMutation();
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal menyimpan jadwal.'
        });
      } finally {
        this.savingIdMap[order.id] = false;
      }
    },
    applyBulkSchedule: async function () {
      if (!this.selectedIds.length) return;
      if (!this.bulkMulai && !this.bulkDeadline) {
        this.$emit('notify', {
          type: 'error',
          message: 'Isi minimal satu tanggal (Mulai atau Deadline) untuk bulk update.'
        });
        return;
      }
      if (this.bulkMulai && this.bulkDeadline && this.bulkDeadline < this.bulkMulai) {
        this.$emit('notify', {
          type: 'error',
          message: 'Tanggal deadline tidak boleh lebih awal dari tanggal mulai.'
        });
        return;
      }

      this.bulkSaving = true;
      try {
        var targetCount = this.selectedIds.length;
        var idsCopy = this.selectedIds.slice();
        await ZcpPesananService.bulkUpdateJadwal(idsCopy, {
          tanggalMulai: this.bulkMulai,
          tanggalDeadline: this.bulkDeadline
        });

        var self = this;
        idsCopy.forEach(function (id) {
          self.dirtyMap[id] = false;
        });

        this.selectedIds = [];
        this.bulkMulai = '';
        this.bulkDeadline = '';
        this.$emit('notify', {
          type: 'success',
          message: 'Jadwal ' + targetCount + ' pesanan berhasil diperbarui sekaligus.'
        });
        this.refreshAfterMutation();
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal melakukan bulk update jadwal.'
        });
      } finally {
        this.bulkSaving = false;
      }
    },
    applyBulkStatusShopee: async function () {
      if (!this.isSuperadmin || !this.selectedIds.length) return;
      if (!this.bulkStatusShopeeKey) {
        this.$emit('notify', {
          type: 'error',
          message: 'Pilih status pesanan Shopee terlebih dahulu.'
        });
        return;
      }

      var statusShopeeId = '';
      var namaStatusShopee = '';
      if (this.bulkStatusShopeeKey !== '__clear__') {
        var matched = this.statusShopeeList.find(
          function (s) {
            return s.id === this.bulkStatusShopeeKey;
          }.bind(this)
        );
        if (!matched) {
          this.$emit('notify', {
            type: 'error',
            message: 'Status pesanan Shopee tidak ditemukan.'
          });
          return;
        }
        statusShopeeId = matched.id;
        namaStatusShopee = matched.namaStatus;
      }

      this.bulkStatusShopeeSaving = true;
      try {
        var targetCount = this.selectedIds.length;
        var idsCopy = this.selectedIds.slice();
        await ZcpPesananService.bulkUpdateStatusShopee(idsCopy, {
          statusShopeeId: statusShopeeId,
          namaStatusShopee: namaStatusShopee
        });
        this.selectedIds = [];
        this.bulkStatusShopeeKey = '';
        this.$emit('notify', {
          type: 'success',
          message: namaStatusShopee
            ? 'Status Shopee ' + targetCount + ' pesanan diubah ke "' + namaStatusShopee + '".'
            : 'Status Shopee ' + targetCount + ' pesanan berhasil dikosongkan.'
        });
        this.refreshAfterMutation();
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal melakukan bulk ubah status pesanan Shopee.'
        });
      } finally {
        this.bulkStatusShopeeSaving = false;
      }
    },
    resolveOrderStatusShopeeName: function (order) {
      if (!order) return '';
      if (order.statusShopeeId) {
        for (var i = 0; i < this.statusShopeeList.length; i++) {
          if (this.statusShopeeList[i].id === order.statusShopeeId) {
            return this.statusShopeeList[i].namaStatus || order.namaStatusShopee || '';
          }
        }
      }
      return order.namaStatusShopee || '';
    },
    resolveKategoriByIdOrName: function (kategoriId, fallbackName) {
      if (kategoriId) {
        for (var i = 0; i < this.kategoriProdukList.length; i++) {
          if (this.kategoriProdukList[i].id === kategoriId) {
            return this.kategoriProdukList[i].namaKategori || fallbackName || '';
          }
        }
      }
      return fallbackName || '';
    },
    resolveOrderKategoriName: function (order) {
      return this.getOrderKategoriNames(order)[0] || '';
    },
    getOrderProdukItems: function (order) {
      if (ZcpPesananService && ZcpPesananService.getOrderProdukItems) {
        return ZcpPesananService.getOrderProdukItems(order);
      }
      return order && order.namaProduk
        ? [
            {
              itemId: 'item_1',
              produkId: order.produkId || '',
              namaProduk: order.namaProduk || '',
              imageUrl: order.imageUrl || '',
              kategoriId: order.kategoriId || '',
              namaKategori: order.namaKategori || '',
              templateSisiId: order.templateSisiId || '',
              namaTemplateSisi: order.namaTemplateSisi || '',
              denganSisi: Array.isArray(order.namaSisi) ? order.namaSisi.length > 0 : false,
              namaSisi: Array.isArray(order.namaSisi) ? order.namaSisi : [],
              jumlahProduk: Number(order.jumlahProduk) || 0,
              variantAttributes: {},
              modelSku: '',
              hargaSatuan: 0
            }
          ]
        : [];
    },
    resolveItemKategoriName: function (item, order) {
      if (!item) return '';
      var matchedProd = this.findMatchedMasterProduk(item);
      if (matchedProd) {
        var fromProd = this.resolveKategoriByIdOrName(matchedProd.kategoriId, matchedProd.namaKategori);
        if (fromProd) return fromProd;
      }
      return this.resolveKategoriByIdOrName(
        item.kategoriId || (order && order.kategoriId),
        item.namaKategori || (order && order.namaKategori)
      );
    },
    getOrderKategoriNames: function (order) {
      var self = this;
      var seen = {};
      var list = [];
      this.getOrderProdukItems(order).forEach(function (item) {
        var kName = self.resolveItemKategoriName(item, order);
        if (kName && !seen[kName]) {
          seen[kName] = true;
          list.push(kName);
        }
      });
      return list;
    },
    getOrderTotalQty: function (order) {
      if (ZcpPesananService && ZcpPesananService.getOrderTotalQty) {
        return ZcpPesananService.getOrderTotalQty(order);
      }
      return Number(order && order.jumlahProduk) || 0;
    },
    getOrderTotalSisi: function (order) {
      if (ZcpPesananService && ZcpPesananService.getOrderTotalSisi) {
        return ZcpPesananService.getOrderTotalSisi(order, this.produkList);
      }
      var self = this;
      return this.getOrderProdukItems(order).reduce(function (sum, it) {
        return sum + (Number(it.jumlahProduk) || 0) * self.getResolvedItemSides(it).length;
      }, 0);
    },
    getKontribusiEntrySisi: function (order, entry) {
      if (ZcpPesananService && ZcpPesananService.getKontribusiEntrySisi) {
        return ZcpPesananService.getKontribusiEntrySisi(order, entry, this.produkList);
      }
      return (Number(entry && entry.qty) || 0) * this.getOrderSisiCount(order);
    },
    getItemSideProgressKey: function (order, item, itemIdx, sisi) {
      if (ZcpPesananService && ZcpPesananService.getItemSideProgressKey) {
        return ZcpPesananService.getItemSideProgressKey(order, item, itemIdx, sisi);
      }
      return sisi;
    },
    getItemSideDoneCount: function (order, item, itemIdx, sisi) {
      var target = Number(item && item.jumlahProduk) || 0;
      if (order && order.anggapSablonSelesai) {
        return target;
      }
      var items = this.getOrderProdukItems(order);
      var key = this.getItemSideProgressKey(items, item, itemIdx, sisi);
      if (this.sablonList && this.sablonList.length > 0) {
        var fromSablon = this.completedSablonTotals[order.id];
        if (fromSablon) {
          if (fromSablon[key] !== undefined) return Number(fromSablon[key]) || 0;
          if (items.length <= 1 && fromSablon[sisi] !== undefined) return Number(fromSablon[sisi]) || 0;
        }
        return 0;
      }
      var prog = order && order.sisiProgress ? order.sisiProgress : {};
      if (prog[key] !== undefined) return Number(prog[key]) || 0;
      if (items.length <= 1 && prog[sisi] !== undefined) return Number(prog[sisi]) || 0;
      return 0;
    },
    getSideDoneCount: function (order, sisi) {
      if (order && order.anggapSablonSelesai) {
        return Number(order.jumlahProduk) || 0;
      }
      if (this.sablonList && this.sablonList.length > 0) {
        return (
          (this.completedSablonTotals[order.id] &&
            Number(this.completedSablonTotals[order.id][sisi])) ||
          0
        );
      }
      return Number(order.sisiProgress && order.sisiProgress[sisi]) || 0;
    },
    getSidePercent: function (done, target) {
      if (!target || target <= 0) return 0;
      return Math.min(100, Math.round((done / target) * 100));
    },
    getKontribusiTotal: function (order) {
      return Number(order && order.kontribusiTotal) || 0;
    },
    getKontribusiTotalSisi: function (order) {
      var self = this;
      return (Array.isArray(order && order.kontribusi) ? order.kontribusi : []).reduce(function (
        sum,
        k
      ) {
        return sum + self.getKontribusiEntrySisi(order, k);
      }, 0);
    },
    isKontribusiComplete: function (order) {
      return this.getKontribusiTotal(order) === this.getOrderTotalQty(order);
    },
    getOrderSisiCount: function (order) {
      var items = this.getOrderProdukItems(order);
      if (items.length === 1) {
        return this.getResolvedItemSides(items[0]).length;
      }
      return Array.isArray(order && order.namaSisi) ? order.namaSisi.length : 0;
    },
    getModalRowQty: function (row) {
      if (!row) return 0;
      if (this.kontribusiModalIsMulti) {
        return this.kontribusiModalItems.reduce(function (sum, it, idx) {
          var k = it.itemId || 'item_' + (idx + 1);
          return sum + Math.max(0, parseInt(row.itemQtys && row.itemQtys[k], 10) || 0);
        }, 0);
      }
      return Math.max(0, parseInt(row.qty, 10) || 0);
    },
    getModalRowSisi: function (row) {
      if (!row) return 0;
      var self = this;
      if (this.kontribusiModalIsMulti) {
        return this.kontribusiModalItems.reduce(function (sum, it, idx) {
          var k = it.itemId || 'item_' + (idx + 1);
          var q = Math.max(0, parseInt(row.itemQtys && row.itemQtys[k], 10) || 0);
          var sc = self.getResolvedItemSides(it).length;
          return sum + q * sc;
        }, 0);
      }
      return Math.max(0, parseInt(row.qty, 10) || 0) * this.kontribusiModalSisiCount;
    },
    getRowSisiCount: function (qty) {
      return Math.max(0, parseInt(qty, 10) || 0) * this.kontribusiModalSisiCount;
    },
    deadlineBadgeMeta: function (order) {
      if (order.statusSelesai) {
        return { cls: 'done', icon: 'check_circle', text: 'Pesanan Selesai' };
      }
      var st = ZcpPesananService.getDeadlineStatus(order);
      var days = ZcpPesananService.getDaysUntilDeadline(order.tanggalDeadline);
      if (st === 'overdue') {
        return {
          cls: 'danger',
          icon: 'warning',
          text: 'Lewat ' + Math.abs(days) + ' hari'
        };
      }
      if (st === 'soon') {
        return {
          cls: 'warn',
          icon: 'schedule',
          text: days === 0 ? 'Deadline Hari Ini' : 'Sisa ' + days + ' hari'
        };
      }
      if (st === 'normal') {
        return {
          cls: 'active',
          icon: 'event',
          text: ZcpPesananService.formatDateString(order.tanggalDeadline)
        };
      }
      return { cls: 'neutral', icon: 'event_busy', text: 'Belum Dijadwalkan' };
    },
    canUndoSelesai: function () {
      // Setelah pesanan selesai, HANYA Superadmin yang dapat membatalkannya
      return this.isSuperadmin;
    },
    formatDateString: function (ymd) {
      return ZcpPesananService.formatDateString(ymd);
    },
    openFilePreview: function (order) {
      this.filePreviewOrder = order;
    },
    closeFilePreview: function () {
      this.filePreviewOrder = null;
    },
    openKontribusiModal: function (order) {
      if (!order || order.statusSelesai) return;
      var items = this.getOrderProdukItems(order);
      var existingByUid = {};
      (Array.isArray(order.kontribusi) ? order.kontribusi : []).forEach(function (k) {
        existingByUid[k.uid] = k;
      });

      function buildItemQtys(entry) {
        var map = {};
        var rawMap = entry && entry.itemQtys && typeof entry.itemQtys === 'object' ? entry.itemQtys : null;
        items.forEach(function (it, idx) {
          var key = it.itemId || 'item_' + (idx + 1);
          map[key] = rawMap ? Math.max(0, parseInt(rawMap[key], 10) || 0) : 0;
        });
        return map;
      }

      var rows = [];
      var seenUid = {};
      (this.staffList || []).forEach(function (u) {
        var uid = u.uid || u.id;
        if (!uid || seenUid[uid]) return;
        seenUid[uid] = true;
        var existing = existingByUid[uid] || null;
        rows.push({
          uid: uid,
          nama: u.nama || u.email || 'Karyawan',
          role: u.role || 'karyawan',
          qty: existing ? Number(existing.qty) || 0 : 0,
          itemQtys: buildItemQtys(existing)
        });
      });

      // Sertakan juga akun historis di pesanan ini apabila akun tersebut sudah dinonaktifkan
      Object.keys(existingByUid).forEach(function (uid) {
        if (!seenUid[uid]) {
          var item = existingByUid[uid];
          rows.push({
            uid: uid,
            nama: item.nama || 'Karyawan',
            role: item.role || 'karyawan',
            qty: Number(item.qty) || 0,
            itemQtys: buildItemQtys(item)
          });
        }
      });

      var myUid = this.currentUserUid;
      if (myUid) {
        rows.sort(function (a, b) {
          var aIsMe = a.uid === myUid ? 0 : 1;
          var bIsMe = b.uid === myUid ? 0 : 1;
          return aIsMe - bIsMe;
        });
      }

      this.kontribusiModal = {
        visible: true,
        order: order,
        rows: rows,
        saving: false,
        error: ''
      };
    },
    closeKontribusiModal: function () {
      if (this.kontribusiModal.saving) return;
      this.kontribusiModal.visible = false;
      this.kontribusiModal.order = null;
      this.kontribusiModal.rows = [];
      this.kontribusiModal.error = '';
    },
    saveKontribusiModal: async function () {
      var order = this.kontribusiModal.order;
      if (!order || this.kontribusiModal.saving) return;

      this.kontribusiModal.error = '';
      var target = this.getOrderTotalQty(order);
      var total = this.kontribusiDraftTotal;

      if (this.kontribusiModalIsMulti) {
        var badItem = this.kontribusiPerItemSummary.find(function (it) {
          return it.exceeds;
        });
        if (badItem) {
          var itemErrMsg =
            'Kontribusi produk "' +
            badItem.namaProduk +
            '" (' +
            badItem.draft +
            ' pcs) melebihi target (' +
            badItem.target +
            ' pcs).';
          this.kontribusiModal.error = itemErrMsg;
          if (ZcpAlert) {
            ZcpAlert.error(itemErrMsg, 'Jumlah Kontribusi Melebihi Target');
          }
          return;
        }
      }

      if (total > target) {
        var errMsg =
          'Total kontribusi karyawan (' +
          total +
          ' pcs) melebihi jumlah pesanan (' +
          target +
          ' pcs). Kurangi input terlebih dahulu.';
        this.kontribusiModal.error = errMsg;
        if (ZcpAlert) {
          ZcpAlert.error(errMsg, 'Jumlah Kontribusi Melebihi Target');
        }
        return;
      }

      var self = this;
      var payloadEntries = (this.kontribusiModal.rows || []).map(function (r) {
        var entry = {
          uid: r.uid,
          nama: r.nama,
          role: r.role,
          qty: self.getModalRowQty(r)
        };
        if (self.kontribusiModalIsMulti) {
          entry.itemQtys = Object.assign({}, r.itemQtys || {});
        }
        return entry;
      });

      this.kontribusiModal.saving = true;
      try {
        var res = await ZcpPesananService.updateKontribusi(order.id, payloadEntries, order);
        var totalSisiSaved = this.kontribusiDraftTotalSisi;
        var targetSisi = this.kontribusiModalTargetSisi;
        this.kontribusiModal.visible = false;
        this.$emit('notify', {
          type: 'success',
          message:
            'Kontribusi "' +
            order.namaPemesan +
            '" tersimpan (' +
            res.kontribusiTotal +
            '/' +
            target +
            ' pcs' +
            (targetSisi > 0 ? ' • ' + totalSisiSaved + '/' + targetSisi + ' sisi' : '') +
            ').'
        });
        this.refreshAfterMutation();
      } catch (err) {
        var msg = (err && err.message) || 'Gagal menyimpan kontribusi.';
        this.kontribusiModal.error = msg;
        if (ZcpAlert) {
          ZcpAlert.error(msg);
        }
      } finally {
        this.kontribusiModal.saving = false;
      }
    },
    handleToggleSelesai: async function (order) {
      var self = this;
      var totalQty = this.getOrderTotalQty(order);

      if (order.statusSelesai) {
        if (!this.canUndoSelesai()) {
          this.$emit('notify', {
            type: 'error',
            message: 'Hanya Superadmin yang dapat membatalkan pesanan yang sudah ditandai selesai.'
          });
          return;
        }
        this.$emit('request-confirm', {
          title: 'Batalkan Status Selesai',
          message:
            'Kembalikan pesanan "' +
            order.namaPemesan +
            '" ke daftar aktif? Data kontribusi tetap tersimpan dan masih dapat diubah.',
          confirmText: 'Ya, Kembalikan ke Aktif',
          variant: 'danger',
          onConfirm: async function () {
            await ZcpPesananService.toggleStatusSelesai(order.id, false, order);
            self.$emit('notify', {
              type: 'info',
              message: 'Pesanan "' + order.namaPemesan + '" dikembalikan ke daftar aktif.'
            });
            self.refreshAfterMutation();
          }
        });
        return;
      }

      if (this.isShopeeShippedOrClosed(order)) {
        var lockMsg = 'Status Shopee sudah dikirim/selesai — tombol Pesanan Selesai dikunci';
        if (ZcpAlert) {
          ZcpAlert.warning(lockMsg, 'Pesanan Selesai Dikunci');
        } else {
          this.$emit('notify', {
            type: 'error',
            message: lockMsg
          });
        }
        return;
      }

      if (!this.isKontribusiComplete(order)) {
        var cur = this.getKontribusiTotal(order);
        if (ZcpAlert) {
          ZcpAlert.warning(
            'Total kontribusi karyawan baru ' +
              cur +
              ' dari ' +
              totalQty +
              ' pcs. Klik tombol "Atur Kontribusi" dan pastikan jumlahnya sama dengan qty pesanan sebelum menandai Selesai.',
            'Kontribusi Belum Lengkap'
          );
        } else {
          this.$emit('notify', {
            type: 'error',
            message:
              'Atur kontribusi karyawan hingga total = ' +
              totalQty +
              ' pcs terlebih dahulu.'
          });
        }
        return;
      }

      // Bangun ringkasan kontribusi & cek sisi sablon belum 100%
      var incompleteSides = [];
      var orderItems = this.getOrderProdukItems(order);
      for (var idx = 0; idx < orderItems.length; idx++) {
        var oItem = orderItems[idx];
        var oSides = this.getResolvedItemSides(oItem);
        for (var j = 0; j < oSides.length; j++) {
          var sideName = oSides[j];
          var done = this.getItemSideDoneCount(order, oItem, idx, sideName);
          if (done < oItem.jumlahProduk) {
            var labelSide = orderItems.length > 1 ? oItem.namaProduk + ' - ' + sideName : sideName;
            incompleteSides.push(labelSide + ' (' + done + '/' + oItem.jumlahProduk + ')');
          }
        }
      }

      var kontribText = (order.kontribusi || [])
        .map(function (k) {
          var kSisi = self.getKontribusiEntrySisi(order, k);
          return k.nama + ': ' + k.qty + ' pcs' + (kSisi > 0 ? ' (' + kSisi + ' sisi)' : '');
        })
        .join(', ');

      var confirmMsg =
        'Tandai pesanan "' +
        order.namaPemesan +
        '" (' +
        order.namaProduk +
        ' - ' +
        totalQty +
        ' pcs) sebagai Selesai?\n\nKontribusi tercatat: ' +
        kontribText +
        '.' +
        (incompleteSides.length > 0
          ? '\n\nCatatan: Progres sablon belum 100% pada sisi: ' + incompleteSides.join(', ') + '.'
          : '') +
        '\n\nPerhatian: Setelah ditandai Selesai, hanya Superadmin yang dapat membatalkannya.';

      this.$emit('request-confirm', {
        title: 'Konfirmasi Pesanan Selesai',
        message: confirmMsg,
        confirmText: 'Ya, Tandai Selesai',
        variant: 'success',
        icon: 'question',
        onConfirm: async function () {
          await ZcpPesananService.toggleStatusSelesai(order.id, true, order);
          self.$emit('notify', {
            type: 'success',
            message: 'Pesanan "' + order.namaPemesan + '" ditandai selesai & masuk ke Gaji / Borongan.'
          });
          self.refreshAfterMutation();
        }
      });
    }
  }
};
</script>
