<template>
<div>
  <!-- KPI Ringkasan Pesanan -->
  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Total Pesanan</div>
          <div class="kpi-value">{{ totalOrdersCount }}</div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">shopping_bag</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        Total <span class="kpi-highlight">{{ totalPcsCount }} pcs</span> tercatat
      </div>
    </div>

    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Sedang Diproses</div>
          <div class="kpi-value">{{ activeOrdersCount }}</div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">pending_actions</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        Pesanan aktif menunggu selesai
      </div>
    </div>

    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Pesanan Selesai</div>
          <div class="kpi-value">{{ doneOrdersCount }}</div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">task_alt</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        <span class="kpi-highlight">Siap kirim</span> / selesai dikerjakan
      </div>
    </div>
  </div>

  <!-- Kartu Utama Pesanan Ala Shopee Seller Centre -->
  <div class="card">
    <div class="panel-toolbar">
      <div class="panel-heading">
        <h2>Pesanan Saya</h2>
        <p>Kelola pesanan pelanggan, variasi produk, status Shopee, file desain, dan expedisi secara terpusat.</p>
      </div>

      <div class="panel-actions">
        <button
          v-if="isSuperadmin"
          type="button"
          class="btn btn-secondary"
          :disabled="syncingShopee"
          title="Tarik semua pesanan Pesanan Belum Diproses & Telah Diproses (All Time) dari Shopee melalui code.gs"
          @click="$emit('sync-shopee')"
        >
          <span v-if="syncingShopee" class="spinner spinner-sm"></span>
          <span v-else class="material-symbols-rounded" style="font-size: 18px;">sync</span>
          <span>{{ syncingShopee ? 'Menyinkronkan...' : 'Sync Shopee' }}</span>
        </button>

        <button v-if="!isReadOnly" type="button" class="btn btn-primary" @click="openAddModal">
          <span class="material-symbols-rounded" style="font-size: 19px;">add</span>
          <span>Tambah Pesanan</span>
        </button>
      </div>
    </div>

    <!-- Bar Sinkronisasi Shopee (Superadmin) -->
    <div
      v-if="isSuperadmin && (shopeeAutoSyncActive || (shopeeSyncState && (shopeeSyncState.lastSyncSummary || shopeeSyncState.lastError)))"
      class="shopee-sync-bar"
    >
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span class="shopee-status-badge">
          <span class="material-symbols-rounded" style="font-size: 14px;">bolt</span>
          <span>{{ shopeeAutoSyncActive ? 'Shopee Auto-Sync Aktif' : 'Shopee Sync Siap' }}</span>
        </span>
        <span v-if="shopeeSyncState && shopeeSyncState.lastSyncSummary" class="form-hint" style="margin: 0;">
          {{ shopeeSyncState.lastSyncSummary }}
          <template v-if="shopeeSyncState.lastSyncAt">
            &bull; {{ formatSyncTimestamp(shopeeSyncState.lastSyncAt) }}
          </template>
        </span>
        <span
          v-if="shopeeSyncState && shopeeSyncState.lastError"
          style="color: var(--accent-danger); font-size: 12px; font-weight: 600;"
        >
          Error terakhir: {{ shopeeSyncState.lastError }}
        </span>
      </div>
      <button
        type="button"
        class="link-btn"
        style="font-size: 12px; font-weight: 700;"
        @click="$emit('open-profit-shopee')"
      >
        Lihat Total Profit Shopee &rarr;
      </button>
    </div>

    <!-- Order Status Tabs ala Shopee Seller Centre -->
    <div class="shopee-tabs-bar" role="tablist" aria-label="Filter tab status pesanan Shopee">
      <button
        v-for="tab in statusTabs"
        :key="tab.value || '__all__'"
        type="button"
        role="tab"
        class="shopee-tab-btn"
        :class="{ active: statusShopeeFilter === tab.value }"
        :aria-selected="statusShopeeFilter === tab.value"
        @click="selectStatusTab(tab.value)"
      >
        <span>{{ tab.label }}</span>
        <span v-if="getStatusTabCount(tab.value) !== null" class="shopee-tab-count">
          {{ getStatusTabCount(tab.value) }}
        </span>
      </button>
    </div>

    <!-- Filter & Search Toolbar (Server-Side Firestore Query) -->
    <div class="shopee-filter-bar">
      <div class="shopee-search-row">
        <div class="shopee-search-input-wrap">
          <span class="material-symbols-rounded input-icon">search</span>
          <input
            v-model="searchQuery"
            type="text"
            class="form-control"
            placeholder="Cari No. Pesanan, nama pemesan, produk, variasi, SKU..."
            aria-label="Cari pesanan di server"
            @input="onSearchInput"
            @keyup.enter="triggerImmediateQuery"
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

        <span v-if="searching" class="shopee-server-indicator" role="status">
          <span class="spinner spinner-sm"></span>
          <span>Memuat dari server...</span>
        </span>

        <button
          v-if="hasActiveFilters"
          type="button"
          class="shopee-reset-btn"
          @click="resetAllFilters"
        >
          <span class="material-symbols-rounded" style="font-size: 16px;">restart_alt</span>
          <span>Reset Filter</span>
        </button>
      </div>

      <div class="shopee-filter-selects">
        <select
          v-model="statusFilter"
          class="filter-select"
          aria-label="Filter status internal"
          @change="emitServerQuery"
        >
          <option value="all">Semua Status Produksi</option>
          <option value="active">Diproses</option>
          <option value="done">Selesai</option>
        </select>

        <select
          v-model="asalFilter"
          class="filter-select"
          aria-label="Filter asal pesanan"
          @change="emitServerQuery"
        >
          <option value="">Semua Asal</option>
          <option v-for="aName in asalFilterOptions" :key="aName" :value="aName">
            {{ aName }}
          </option>
        </select>

        <select
          v-model="kategoriFilter"
          class="filter-select"
          aria-label="Filter kategori"
          @change="emitServerQuery"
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
          @change="emitServerQuery"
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
          @change="emitServerQuery"
        >
          <option value="newest">Urutkan: Terbaru</option>
          <option value="oldest">Urutkan: Terlama</option>
        </select>
      </div>
    </div>

    <!-- Loading / Skeleton State -->
    <div v-if="loading || searching" class="shopee-skeleton-list" aria-busy="true">
      <div v-for="n in 3" :key="n" class="shopee-skeleton-card">
        <div style="display: flex; justify-content: space-between; gap: 12px;">
          <div class="shopee-skeleton-bar" style="width: 34%;"></div>
          <div class="shopee-skeleton-bar" style="width: 24%;"></div>
        </div>
        <div style="display: flex; gap: 12px; align-items: center;">
          <div class="shopee-skeleton-bar" style="width: 64px; height: 64px; flex-shrink: 0;"></div>
          <div style="flex: 1; display: flex; flex-direction: column; gap: 8px;">
            <div class="shopee-skeleton-bar" style="width: 62%;"></div>
            <div class="shopee-skeleton-bar" style="width: 42%;"></div>
          </div>
          <div class="shopee-skeleton-bar" style="width: 96px; height: 28px;"></div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else-if="!displayedList.length" class="empty-state">
      <div class="empty-state-icon">
        <span class="material-symbols-rounded">shopping_bag</span>
      </div>
      <h3>{{ hasActiveFilters ? 'Pesanan tidak ditemukan' : 'Belum ada data pesanan' }}</h3>
      <p>
        {{
          hasActiveFilters
            ? 'Tidak ada pesanan yang cocok dengan pencarian atau filter server saat ini.'
            : (isReadOnly ? 'Belum ada data pesanan yang tercatat.' : 'Tambahkan pesanan pertama atau klik Sync Shopee untuk menarik pesanan baru.')
        }}
      </p>
      <div class="action-group" style="justify-content: center; margin-top: 8px;">
        <button
          v-if="hasActiveFilters"
          type="button"
          class="btn btn-secondary"
          @click="resetAllFilters"
        >
          <span class="material-symbols-rounded" style="font-size: 18px;">restart_alt</span>
          <span>Reset Filter</span>
        </button>
        <button
          v-if="!isReadOnly && !hasActiveFilters"
          type="button"
          class="btn btn-primary"
          @click="openAddModal"
        >
          <span class="material-symbols-rounded" style="font-size: 19px;">add</span>
          <span>Tambah Pesanan Pertama</span>
        </button>
      </div>
    </div>

    <!-- Shopee Seller Centre Order Cards Feed -->
    <template v-else>
      <div class="shopee-list-header" aria-hidden="true">
        <div>Produk</div>
        <div>Jumlah &amp; Nilai</div>
        <div>Status &amp; Jasa Kirim</div>
        <div>Aksi</div>
      </div>

      <div class="shopee-orders-container">
        <article
          v-for="order in displayedList"
          :key="order.id"
          class="shopee-order-card"
          :class="{ 'is-done': order.statusSelesai }"
        >
          <!-- Card Header Strip -->
          <div class="shopee-card-header">
            <div class="shopee-card-header-left">
              <span class="shopee-buyer-chip">
                <span class="material-symbols-rounded">person</span>
                <span>{{ order.namaPemesan }}</span>
                <span
                  v-if="showBuyerUsername(order)"
                  class="shopee-buyer-username"
                >
                  (@{{ order.shopeeBuyerUsername }})
                </span>
              </span>

              <span v-if="order.namaAsalPesanan" class="asal-badge">
                <span class="material-symbols-rounded" style="font-size: 13px;">storefront</span>
                <span>{{ order.namaAsalPesanan }}</span>
              </span>

              <span
                v-for="grp in getOrderGroups(order.id)"
                :key="grp.id"
                class="template-badge"
                title="Group Sablon"
              >
                <span class="material-symbols-rounded" style="font-size: 12px; vertical-align: middle; margin-right: 3px;">workspaces</span>{{ grp.namaGroup }}
              </span>
            </div>

            <div class="shopee-card-header-right">
              <span v-if="order.shopeeOrderSn" class="shopee-order-sn-badge">
                <span>No. Pesanan: {{ order.shopeeOrderSn }}</span>
                <button
                  type="button"
                  class="shopee-copy-btn"
                  title="Salin No. Pesanan Shopee"
                  aria-label="Salin No. Pesanan Shopee"
                  @click="copyShopeeSn(order.shopeeOrderSn)"
                >
                  <span class="material-symbols-rounded" style="font-size: 14px;">content_copy</span>
                </button>
              </span>

              <span class="form-hint" style="white-space: nowrap;">
                {{ formatDate(order.createdAt) }}
              </span>

              <span
                v-if="resolveOrderStatusShopeeName(order)"
                class="shopee-status-pill"
                :class="getShopeeStatusPillClass(resolveOrderStatusShopeeName(order))"
              >
                <span class="material-symbols-rounded" style="font-size: 13px;">local_mall</span>
                <span>{{ resolveOrderStatusShopeeName(order) }}</span>
              </span>

              <span class="status-badge" :class="order.statusSelesai ? 'done' : 'active'">
                <span class="material-symbols-rounded" style="font-size: 14px;">
                  {{ order.statusSelesai ? 'check_circle' : 'schedule' }}
                </span>
                <span>{{ order.statusSelesai ? 'Selesai' : 'Diproses' }}</span>
              </span>
            </div>
          </div>

          <!-- Card Body (4 Columns Desktop, Responsive Stack Mobile) -->
          <div class="shopee-card-body">
            <!-- Col 1: Produk & Variasi -->
            <div class="shopee-col-produk">
              <div class="shopee-item-list">
                <div
                  v-for="(item, pIdx) in getOrderProdukItems(order)"
                  :key="item.itemId || pIdx"
                  class="shopee-item-row"
                >
                  <button
                    v-if="resolveItemImage(item)"
                    type="button"
                    class="shopee-item-thumb is-clickable"
                    :title="'Perbesar foto ' + (item.namaProduk || 'produk')"
                    @click="openImageLightbox(resolveItemImage(item), item.namaProduk + (getItemVariantDisplay(item) ? ' — ' + getItemVariantDisplay(item) : ''))"
                  >
                    <img
                      :src="resolveItemImage(item)"
                      :alt="item.namaProduk || 'Produk'"
                      loading="lazy"
                      referrerpolicy="no-referrer"
                      @error="markImageBroken(resolveItemImage(item))"
                    />
                  </button>
                  <div v-else class="shopee-item-thumb" aria-hidden="true">
                    <span class="material-symbols-rounded" style="font-size: 24px;">inventory_2</span>
                  </div>

                  <div class="shopee-item-meta">
                    <div class="shopee-item-title">
                      <span v-if="getOrderProdukItems(order).length > 1" class="pesanan-produk-index">
                        #{{ pIdx + 1 }}
                      </span>
                      <span>{{ item.namaProduk }}</span>
                      <span v-if="resolveItemKategoriName(item, order)" class="kategori-badge">
                        {{ resolveItemKategoriName(item, order) }}
                      </span>
                    </div>

                    <div
                      v-if="getItemVariantDisplay(item) || hasVariantAttributes(item) || item.modelSku"
                      class="shopee-item-variant-line"
                    >
                      <span v-if="getItemVariantDisplay(item)">
                        Variasi: <strong>{{ getItemVariantDisplay(item) }}</strong>
                      </span>
                      <span
                        v-for="attr in getVariantAttributeList(item)"
                        :key="attr.key"
                        class="shopee-attr-chip"
                      >
                        {{ attr.key }}: {{ attr.value }}
                      </span>
                      <span v-if="item.modelSku" class="shopee-item-sku">
                        SKU: {{ item.modelSku }}
                      </span>
                    </div>

                    <div class="shopee-item-side-row">
                      <template v-if="getResolvedItemSides(item).length">
                        <span
                          v-for="(sisi, sIdx) in getResolvedItemSides(item)"
                          :key="sIdx"
                          class="chip"
                        >
                          {{ sisi }}
                        </span>
                      </template>
                      <span v-else class="shopee-item-no-side-badge">Tanpa Sisi</span>
                    </div>
                  </div>

                  <div class="shopee-item-qty">
                    <span>x{{ item.jumlahProduk }}</span>
                    <span v-if="Number(item.hargaSatuan) > 0" class="shopee-item-price">
                      {{ formatRupiah(item.hargaSatuan) }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- File Design & Catatan -->
              <div
                v-if="(order.fileDesigns && order.fileDesigns.length) || order.catatan"
                class="shopee-order-extras"
              >
                <div v-if="order.fileDesigns && order.fileDesigns.length" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    @click="openPreviewModal(order)"
                  >
                    <span class="material-symbols-rounded" style="font-size: 16px;">attach_file</span>
                    <span>File Desain ({{ order.fileDesigns.length }})</span>
                  </button>
                </div>

                <div v-if="order.catatan" class="shopee-order-note-box">
                  <span class="material-symbols-rounded">sticky_note_2</span>
                  <span>{{ order.catatan }}</span>
                </div>
              </div>
            </div>

            <!-- Col 2: Jumlah & Nilai -->
            <div class="shopee-col-total">
              <div v-if="getOrderDisplayAmount(order) > 0" class="shopee-total-amount">
                {{ formatRupiah(getOrderDisplayAmount(order)) }}
              </div>
              <div class="shopee-total-pcs">
                <span class="badge-count">{{ getOrderTotalQty(order) }} pcs</span>
              </div>
              <div v-if="getOrderProdukItems(order).length > 1" class="form-hint">
                {{ getOrderProdukItems(order).length }} item produk
              </div>
              <div v-if="order.shopeePaymentMethod" class="form-hint" style="font-size: 11.5px;">
                {{ order.shopeePaymentMethod }}
              </div>

              <!-- Superadmin ONLY Profit Pill -->
              <button
                v-if="isSuperadmin && order.profitSummary"
                type="button"
                class="profit-pill"
                :class="order.profitSummary.hasMissingHpp ? 'is-warning' : (order.profitSummary.totalProfit >= 0 ? 'is-positive' : 'is-negative')"
                title="Klik untuk melihat rincian potongan & Total Profit Shopee"
                @click="$emit('open-profit-shopee')"
              >
                <span>
                  Profit: {{ order.profitSummary.totalProfit >= 0 ? '+' : '' }}{{ formatRupiah(order.profitSummary.totalProfit) }}
                </span>
                <span v-if="order.profitSummary.hasMissingHpp" style="font-size: 10px;">(HPP 0)</span>
              </button>
            </div>

            <!-- Col 3: Status & Jasa Kirim -->
            <div class="shopee-col-status">
              <div class="shopee-carrier-box" title="Jasa Kirim / Expedisi">
                <span class="material-symbols-rounded" style="font-size: 15px;">local_shipping</span>
                <span>{{ order.namaExpedisi || '-' }}</span>
              </div>

              <div v-if="order.shopeePackageNumber" class="shopee-package-no">
                Paket: {{ order.shopeePackageNumber }}
              </div>

              <select
                v-if="!isReadOnly"
                class="shopee-inline-select"
                :value="getOrderStatusShopeeSelectValue(order)"
                :disabled="Boolean(updatingStatusShopeeMap[order.id])"
                aria-label="Ubah status pesanan Shopee"
                title="Ubah status pesanan Shopee"
                @change="onChangeOrderStatusShopee(order, $event.target.value)"
              >
                <option value="">-- Status Shopee --</option>
                <option
                  v-if="getOrderStatusShopeeSelectValue(order) === '__snapshot__'"
                  value="__snapshot__"
                >
                  {{ order.namaStatusShopee }} (Master dihapus)
                </option>
                <option
                  v-for="st in statusShopeeList"
                  :key="st.id"
                  :value="st.id"
                >
                  {{ st.namaStatus }}
                </option>
              </select>

              <button
                v-if="!isReadOnly"
                type="button"
                class="toggle-switch-inline"
                :class="{ 'is-on': order.anggapSablonSelesai }"
                role="switch"
                :aria-checked="Boolean(order.anggapSablonSelesai)"
                :disabled="Boolean(togglingSablonMap[order.id])"
                title="Jika ON, progres seluruh sisi sablon pada pesanan ini dianggap 100% selesai di Operasional"
                @click="onToggleAnggapSablonSelesai(order)"
              >
                <span class="toggle-switch-track">
                  <span class="toggle-switch-thumb"></span>
                </span>
                <span class="toggle-switch-label">
                  Sablon Selesai: {{ order.anggapSablonSelesai ? 'ON' : 'OFF' }}
                </span>
              </button>
              <span
                v-else-if="order.anggapSablonSelesai"
                class="status-badge done"
                style="font-size: 11px;"
              >
                Sablon Dianggap Selesai
              </span>
            </div>

            <!-- Col 4: Aksi -->
            <div class="shopee-col-actions">
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                @click="openDetailModal(order)"
              >
                <span class="material-symbols-rounded" style="font-size: 16px;">visibility</span>
                <span>Detail</span>
              </button>

              <button
                v-if="order.fileDesigns && order.fileDesigns.length"
                type="button"
                class="btn btn-secondary btn-sm"
                @click="openPreviewModal(order)"
              >
                <span class="material-symbols-rounded" style="font-size: 16px;">draft</span>
                <span>Buka File Desain</span>
              </button>

              <button
                v-if="!isReadOnly"
                type="button"
                class="btn btn-secondary btn-sm"
                @click="openGroupModal(order)"
              >
                <span class="material-symbols-rounded" style="font-size: 16px;">workspaces</span>
                <span>Atur Group</span>
              </button>

              <div v-if="!isReadOnly" class="pesanan-actions-row">
                <button
                  type="button"
                  class="btn btn-secondary btn-sm"
                  @click="openEditModal(order)"
                >
                  <span class="material-symbols-rounded" style="font-size: 15px;">edit</span>
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  class="btn btn-danger btn-sm"
                  @click="confirmDelete(order)"
                >
                  <span class="material-symbols-rounded" style="font-size: 15px;">delete</span>
                  <span>Hapus</span>
                </button>
              </div>
            </div>
          </div>
        </article>
      </div>
    </template>

    <div
      v-if="!loading && !searching && (displayedList.length || currentServerPage > 1)"
      class="server-pagination-bar"
    >
      <div class="server-pagination-info">
        <span>
          Menampilkan <strong>{{ displayedList.length }}</strong> pesanan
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

  <!-- Modal Detail Pesanan -->
  <div
    v-if="detailOrder"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    @click.self="closeDetailModal"
  >
    <div class="modal-card modal-lg">
      <div class="modal-header">
        <div>
          <h3 class="modal-title">Detail Pesanan</h3>
          <p class="modal-subtitle">
            {{ detailOrder.namaPemesan }}
            <template v-if="detailOrder.shopeeOrderSn"> &bull; {{ detailOrder.shopeeOrderSn }}</template>
          </p>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          aria-label="Tutup modal detail"
          @click="closeDetailModal"
        >
          <span class="material-symbols-rounded">close</span>
        </button>
      </div>

      <div class="modal-body">
        <div class="shopee-detail-grid">
          <div class="shopee-detail-section">
            <div class="shopee-detail-section-title">Informasi Pembeli &amp; Pesanan</div>
            <div class="shopee-detail-kv">
              <span>Nama Pemesan</span>
              <strong>{{ detailOrder.namaPemesan || '-' }}</strong>
            </div>
            <div v-if="detailOrder.shopeeBuyerUsername" class="shopee-detail-kv">
              <span>Username Shopee</span>
              <strong>@{{ detailOrder.shopeeBuyerUsername }}</strong>
            </div>
            <div v-if="detailOrder.shopeeOrderSn" class="shopee-detail-kv">
              <span>No. Pesanan Shopee</span>
              <strong style="display: inline-flex; align-items: center; gap: 4px;">
                <span>{{ detailOrder.shopeeOrderSn }}</span>
                <button
                  type="button"
                  class="shopee-copy-btn"
                  title="Salin No. Pesanan"
                  @click="copyShopeeSn(detailOrder.shopeeOrderSn)"
                >
                  <span class="material-symbols-rounded" style="font-size: 14px;">content_copy</span>
                </button>
              </strong>
            </div>
            <div class="shopee-detail-kv">
              <span>Asal Pesanan</span>
              <strong>{{ detailOrder.namaAsalPesanan || '-' }}</strong>
            </div>
            <div class="shopee-detail-kv">
              <span>Tanggal Dibuat</span>
              <strong>{{ formatDate(detailOrder.createdAt) }}</strong>
            </div>
          </div>

          <div class="shopee-detail-section">
            <div class="shopee-detail-section-title">Status &amp; Pengiriman</div>
            <div class="shopee-detail-kv">
              <span>Status Produksi</span>
              <strong>{{ detailOrder.statusSelesai ? 'Selesai' : 'Diproses' }}</strong>
            </div>
            <div class="shopee-detail-kv">
              <span>Status Shopee</span>
              <strong>{{ resolveOrderStatusShopeeName(detailOrder) || 'Tanpa Status' }}</strong>
            </div>
            <div class="shopee-detail-kv">
              <span>Jasa Kirim / Expedisi</span>
              <strong>{{ detailOrder.namaExpedisi || '-' }}</strong>
            </div>
            <div v-if="detailOrder.shopeePackageNumber" class="shopee-detail-kv">
              <span>No. Paket</span>
              <strong>{{ detailOrder.shopeePackageNumber }}</strong>
            </div>
            <div v-if="detailOrder.shopeePaymentMethod" class="shopee-detail-kv">
              <span>Metode Bayar</span>
              <strong>{{ detailOrder.shopeePaymentMethod }}</strong>
            </div>
            <div v-if="detailOrder.tanggalDeadline" class="shopee-detail-kv">
              <span>Deadline Operasional</span>
              <strong>{{ formatDateString(detailOrder.tanggalDeadline) }}</strong>
            </div>
          </div>
        </div>

        <div class="shopee-detail-section" style="margin-bottom: 14px;">
          <div class="shopee-detail-section-title">
            Daftar Produk ({{ getOrderProdukItems(detailOrder).length }} item &bull; {{ getOrderTotalQty(detailOrder) }} pcs)
          </div>
          <div class="shopee-item-list" style="margin-top: 6px;">
            <div
              v-for="(item, idx) in getOrderProdukItems(detailOrder)"
              :key="item.itemId || idx"
              class="shopee-item-row"
            >
              <button
                v-if="resolveItemImage(item)"
                type="button"
                class="shopee-item-thumb is-clickable"
                @click="openImageLightbox(resolveItemImage(item), item.namaProduk)"
              >
                <img
                  :src="resolveItemImage(item)"
                  :alt="item.namaProduk"
                  referrerpolicy="no-referrer"
                  @error="markImageBroken(resolveItemImage(item))"
                />
              </button>
              <div v-else class="shopee-item-thumb">
                <span class="material-symbols-rounded" style="font-size: 24px;">inventory_2</span>
              </div>
              <div class="shopee-item-meta">
                <div class="shopee-item-title">
                  <span>{{ item.namaProduk }}</span>
                  <span v-if="resolveItemKategoriName(item, detailOrder)" class="kategori-badge">
                    {{ resolveItemKategoriName(item, detailOrder) }}
                  </span>
                </div>
                <div class="shopee-item-variant-line">
                  <span v-if="getItemVariantDisplay(item)">
                    Variasi: <strong>{{ getItemVariantDisplay(item) }}</strong>
                  </span>
                  <span
                    v-for="attr in getVariantAttributeList(item)"
                    :key="attr.key"
                    class="shopee-attr-chip"
                  >
                    {{ attr.key }}: {{ attr.value }}
                  </span>
                  <span v-if="item.modelSku" class="shopee-item-sku">SKU: {{ item.modelSku }}</span>
                </div>
                <div class="shopee-item-side-row">
                  <template v-if="getResolvedItemSides(item).length">
                    <span v-for="(sisi, sIdx) in getResolvedItemSides(item)" :key="sIdx" class="chip">{{ sisi }}</span>
                  </template>
                  <span v-else class="shopee-item-no-side-badge">Tanpa Sisi</span>
                </div>
              </div>
              <div class="shopee-item-qty">
                <span>x{{ item.jumlahProduk }}</span>
                <span v-if="Number(item.hargaSatuan) > 0" class="shopee-item-price">
                  @ {{ formatRupiah(item.hargaSatuan) }}
                </span>
                <span v-if="Number(item.totalHargaItem) > 0" class="shopee-item-price" style="font-weight: 700; color: var(--text-primary);">
                  {{ formatRupiah(item.totalHargaItem) }}
                </span>
              </div>
            </div>
          </div>
          <div
            v-if="getOrderDisplayAmount(detailOrder) > 0"
            style="display: flex; justify-content: flex-end; gap: 10px; align-items: baseline; padding-top: 10px; border-top: 1px dashed var(--border-color); margin-top: 8px;"
          >
            <span class="form-hint">Total Pesanan:</span>
            <span class="shopee-total-amount">{{ formatRupiah(getOrderDisplayAmount(detailOrder)) }}</span>
          </div>
        </div>

        <div
          v-if="isSuperadmin && detailOrder.profitSummary"
          class="shopee-detail-section"
          style="margin-bottom: 14px;"
        >
          <div class="shopee-detail-section-title">Ringkasan Profit Shopee (Superadmin)</div>
          <div class="shopee-detail-kv">
            <span>Estimasi Profit Bersih</span>
            <strong :style="{ color: detailOrder.profitSummary.totalProfit >= 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }">
              {{ detailOrder.profitSummary.totalProfit >= 0 ? '+' : '' }}{{ formatRupiah(detailOrder.profitSummary.totalProfit) }}
            </strong>
          </div>
          <div v-if="detailOrder.profitSummary.totalHpp !== undefined" class="shopee-detail-kv">
            <span>Total HPP</span>
            <strong>{{ formatRupiah(detailOrder.profitSummary.totalHpp) }}</strong>
          </div>
          <div v-if="detailOrder.shopeeFinancial && detailOrder.shopeeFinancial.escrowAmount !== undefined" class="shopee-detail-kv">
            <span>Dana Diterima (Escrow)</span>
            <strong>{{ formatRupiah(detailOrder.shopeeFinancial.escrowAmount) }}</strong>
          </div>
          <div style="margin-top: 6px;">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              @click="closeDetailModal(); $emit('open-profit-shopee');"
            >
              <span>Buka Laporan Profit Shopee</span>
            </button>
          </div>
        </div>

        <div v-if="detailOrder.catatan" class="shopee-order-note-box" style="margin-bottom: 14px;">
          <span class="material-symbols-rounded">sticky_note_2</span>
          <span>{{ detailOrder.catatan }}</span>
        </div>

        <div v-if="detailOrder.fileDesigns && detailOrder.fileDesigns.length" style="display: flex; gap: 8px; flex-wrap: wrap;">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            @click="openPreviewModal(detailOrder)"
          >
            <span class="material-symbols-rounded" style="font-size: 16px;">attach_file</span>
            <span>Buka File Desain ({{ detailOrder.fileDesigns.length }})</span>
          </button>
        </div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" @click="closeDetailModal">
          Tutup
        </button>
        <button
          v-if="!isReadOnly"
          type="button"
          class="btn btn-secondary"
          @click="openGroupFromDetail"
        >
          <span class="material-symbols-rounded" style="font-size: 16px;">workspaces</span>
          <span>Atur Group</span>
        </button>
        <button
          v-if="!isReadOnly"
          type="button"
          class="btn btn-primary"
          @click="openEditFromDetail"
        >
          <span class="material-symbols-rounded" style="font-size: 16px;">edit</span>
          <span>Edit Pesanan</span>
        </button>
      </div>
    </div>
  </div>

  <!-- Lightbox Preview Foto Produk / Variasi -->
  <div
    v-if="lightboxImage"
    class="shopee-lightbox-overlay"
    role="dialog"
    aria-modal="true"
    @click.self="closeImageLightbox"
  >
    <div class="shopee-lightbox-card">
      <button
        type="button"
        class="shopee-lightbox-close"
        aria-label="Tutup pratinjau gambar"
        @click="closeImageLightbox"
      >
        <span class="material-symbols-rounded" style="font-size: 20px;">close</span>
      </button>
      <img :src="lightboxImage.url" :alt="lightboxImage.caption || 'Preview Produk'" class="shopee-lightbox-img" />
      <div v-if="lightboxImage.caption" class="shopee-lightbox-caption">
        {{ lightboxImage.caption }}
      </div>
    </div>
  </div>

  <!-- Modal Tambah / Edit Pesanan -->
  <div
    v-if="modalOpen"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    @click.self="closeModal"
  >
    <div class="modal-card modal-lg">
      <div class="modal-header">
        <h3 class="modal-title">
          {{ editingOrder ? 'Edit Pesanan' : 'Tambah Pesanan Baru' }}
        </h3>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          :disabled="saving"
          aria-label="Tutup modal"
          @click="closeModal"
        >
          <span class="material-symbols-rounded">close</span>
        </button>
      </div>

      <form @submit.prevent="savePesanan">
        <div class="modal-body">
          <div v-if="masterMissingWarning && !editingOrder" class="alert alert-warning" role="alert">
            <span class="material-symbols-rounded">warning</span>
            <div style="flex: 1;">
              <strong>Master Data belum lengkap.</strong>
              <div>
                Pastikan Master Produk, Master Expedisi, dan Master Asal Pesanan sudah terisi sebelum membuat pesanan.
              </div>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                style="margin-top: 8px;"
                @click="closeModal(); $emit('go-master');"
              >
                Buka Master Data
              </button>
            </div>
          </div>

          <div v-if="formError" class="alert alert-danger" role="alert">
            <span class="material-symbols-rounded">error</span>
            <div>{{ formError }}</div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="pesanan-pemesan">
                Nama Pemesan <span class="required">*</span>
              </label>
              <input
                id="pesanan-pemesan"
                ref="pemesanInput"
                v-model="form.namaPemesan"
                type="text"
                class="form-control"
                placeholder="Contoh: Budi / Komunitas XYZ"
                :disabled="saving"
                required
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="pesanan-asal">
                Asal Pesanan <span class="required">*</span>
              </label>
              <select
                id="pesanan-asal"
                v-model="form.selectedAsalKey"
                class="form-select"
                :disabled="saving"
                required
              >
                <option value="" disabled>-- Pilih Asal Pesanan --</option>
                <option
                  v-if="form.selectedAsalKey === '__snapshot__'"
                  value="__snapshot__"
                >
                  {{ form.snapshotAsalName }} (Master dihapus)
                </option>
                <option
                  v-for="asal in asalPesananList"
                  :key="asal.id"
                  :value="asal.id"
                >
                  {{ asal.namaAsal }}
                </option>
              </select>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="pesanan-expedisi">
                Expedisi <span class="required">*</span>
              </label>
              <select
                id="pesanan-expedisi"
                v-model="form.selectedExpedisiKey"
                class="form-select"
                :disabled="saving"
                required
              >
                <option value="" disabled>-- Pilih Expedisi --</option>
                <option
                  v-if="form.selectedExpedisiKey === '__snapshot__'"
                  value="__snapshot__"
                >
                  {{ form.snapshotExpedisiName }} (Master dihapus)
                </option>
                <option
                  v-for="exp in expedisiList"
                  :key="exp.id"
                  :value="exp.id"
                >
                  {{ exp.namaExpedisi }}
                </option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label" for="pesanan-status-shopee">
                Status Pesanan Shopee (Opsional)
              </label>
              <select
                id="pesanan-status-shopee"
                v-model="form.selectedStatusShopeeKey"
                class="form-select"
                :disabled="saving"
              >
                <option value="">-- Tidak Ada / Belum Diatur --</option>
                <option
                  v-if="form.selectedStatusShopeeKey === '__snapshot__'"
                  value="__snapshot__"
                >
                  {{ form.snapshotStatusShopeeName }} (Master dihapus)
                </option>
                <option
                  v-for="st in statusShopeeList"
                  :key="st.id"
                  :value="st.id"
                >
                  {{ st.namaStatus }}
                </option>
              </select>
            </div>
          </div>

          <!-- Daftar Produk Dinamis (Bisa tambah & kurang secara fleksibel) -->
          <div class="pesanan-produk-section">
            <div class="pesanan-produk-section-head">
              <div>
                <div class="form-label" style="margin-bottom: 2px;">
                  Daftar Produk Pesanan <span class="required">*</span>
                </div>
                <div class="form-hint">
                  {{ form.produkItems.length }} produk &bull; Total keseluruhan:
                  <strong>{{ formTotalPcs }} pcs</strong>
                </div>
              </div>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                :disabled="saving"
                @click="addProdukRow"
              >
                <span class="material-symbols-rounded" style="font-size: 17px;">add</span>
                <span>Tambah Produk</span>
              </button>
            </div>

            <div class="pesanan-produk-list">
              <div
                v-for="(row, rIdx) in form.produkItems"
                :key="row.localId"
                class="pesanan-produk-block"
              >
                <div class="pesanan-produk-block-head">
                  <div class="pesanan-produk-block-title">
                    <span class="pesanan-produk-index">#{{ rIdx + 1 }}</span>
                    <span>
                      {{
                        getProdukObjForRow(row)
                          ? getProdukObjForRow(row).namaProduk
                          : (row.selectedProdukKey === '__snapshot__' && row.snapshotProdukName)
                            ? row.snapshotProdukName
                            : 'Produk Baru'
                      }}
                    </span>
                    <span class="badge-count" style="font-size: 11px;">
                      {{ Math.max(0, parseInt(row.jumlahProduk, 10) || 0) }} pcs
                    </span>
                  </div>
                  <button
                    v-if="form.produkItems.length > 1"
                    type="button"
                    class="btn btn-danger btn-sm"
                    :disabled="saving"
                    @click="removeProdukRow(rIdx)"
                  >
                    <span class="material-symbols-rounded" style="font-size: 15px;">delete</span>
                    <span>Hapus</span>
                  </button>
                </div>

                <div class="form-row-2">
                  <div class="form-group">
                    <label class="form-label" :for="'pesanan-produk-' + row.localId">
                      Nama Produk <span class="required">*</span>
                    </label>
                    <select
                      :id="'pesanan-produk-' + row.localId"
                      v-model="row.selectedProdukKey"
                      class="form-select"
                      :disabled="saving"
                      required
                      @change="onProdukItemChange(row)"
                    >
                      <option value="" disabled>-- Pilih Produk --</option>
                      <option
                        v-if="row.selectedProdukKey === '__snapshot__'"
                        value="__snapshot__"
                      >
                        {{ row.snapshotProdukName }} (Master dihapus)
                      </option>
                      <option
                        v-for="p in produkList"
                        :key="p.id"
                        :value="p.id"
                      >
                        {{ p.namaProduk }} ({{ getProductTemplateCount(p) }} template)
                      </option>
                    </select>
                  </div>

                  <div class="form-group">
                    <label class="form-label" :for="'pesanan-jumlah-' + row.localId">
                      Jumlah Produk (pcs) <span class="required">*</span>
                    </label>
                    <input
                      :id="'pesanan-jumlah-' + row.localId"
                      v-model.number="row.jumlahProduk"
                      type="number"
                      min="1"
                      step="1"
                      class="form-control"
                      placeholder="Contoh: 20"
                      :disabled="saving"
                      required
                    />
                  </div>
                </div>

                <div v-if="isRowDenganSisiRequired(row)" class="form-group" style="margin-bottom: 0;">
                  <label class="form-label" :for="'pesanan-template-' + row.localId">
                    Pilih Varian / Template Sisi <span class="required">*</span>
                  </label>
                  <select
                    :id="'pesanan-template-' + row.localId"
                    v-model="row.selectedTemplateKey"
                    class="form-select"
                    :disabled="saving || !row.selectedProdukKey"
                    required
                  >
                    <option value="" disabled>
                      {{ row.selectedProdukKey ? '-- Pilih 1 Varian / Template Sisi --' : '-- Pilih produk dulu --' }}
                    </option>
                    <option
                      v-if="row.selectedTemplateKey === '__snapshot_tpl__' && row.snapshotTemplate"
                      value="__snapshot_tpl__"
                    >
                      {{ row.snapshotTemplate.namaTemplate }} (Tersimpan)
                    </option>
                    <option
                      v-for="tpl in getAvailableTemplatesForRow(row)"
                      :key="tpl.id"
                      :value="tpl.id"
                    >
                      {{ tpl.namaTemplate }} ({{ tpl.denganSisi === false || !tpl.sisiList.length ? 'Tanpa sisi' : tpl.sisiList.length + ' sisi' }})
                    </option>
                  </select>
                </div>
                <div v-else class="form-hint" style="margin-top: 4px;">
                  Produk ini bertipe <strong>Tanpa Sisi Sablon</strong> (tidak memerlukan template sisi).
                </div>

                <!-- Preview Sisi dari Template Terpilih pada Item Ini -->
                <div
                  v-if="getSelectedTemplateForRow(row) && getSelectedTemplateForRow(row).sisiList.length > 0"
                  class="template-preview-box"
                  style="margin-top: 10px; margin-bottom: 0;"
                >
                  <div class="template-preview-head">
                    <strong>Sisi pada Template "{{ getSelectedTemplateForRow(row).namaTemplate }}"</strong>
                    <span class="badge-count">{{ getSelectedTemplateForRow(row).sisiList.length }} sisi</span>
                  </div>
                  <div class="chips-wrap" style="margin-top: 6px;">
                    <span
                      v-for="(sisi, sIdx) in getSelectedTemplateForRow(row).sisiList"
                      :key="sIdx"
                      class="chip"
                    >
                      {{ sisi }}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div style="margin-top: 10px; display: flex; justify-content: flex-end;">
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                :disabled="saving"
                @click="addProdukRow"
              >
                <span class="material-symbols-rounded" style="font-size: 16px;">add_circle</span>
                <span>Tambah Produk Lain</span>
              </button>
            </div>
          </div>

          <!-- Multi Upload File Design (Google Drive) -->
          <div class="form-group">
            <label class="form-label">File Design (Opsional, bisa lebih dari 1)</label>

            <div v-if="!driveReady" class="alert alert-warning" style="margin-bottom: 10px;">
              <span class="material-symbols-rounded">cloud_off</span>
              <div>
                Konfigurasi Google Drive API belum diisi di menu <strong>Pengaturan</strong>.
                Pesanan tetap dapat disimpan tanpa upload file desain.
              </div>
            </div>

            <input
              ref="fileInput"
              type="file"
              multiple
              accept=".png,.jpg,.jpeg,.pdf"
              style="display: none;"
              @change="onFileInputChange"
            />

            <div
              class="upload-dropzone"
              :class="{ dragging: isDragging }"
              @click="triggerFilePicker"
              @dragover.prevent="isDragging = true"
              @dragleave.prevent="isDragging = false"
              @drop.prevent="onFileDrop"
            >
              <span class="material-symbols-rounded">cloud_upload</span>
              <div class="upload-dropzone-title">
                Klik atau seret file desain ke sini
              </div>
              <div class="upload-dropzone-sub">
                Mendukung PNG, JPG/JPEG, PDF (maks. 100 MB per file) — disimpan ke Google Drive
              </div>
            </div>

            <!-- File yang sudah tersimpan (mode edit) -->
            <div v-if="form.existingFiles.length" class="file-preview-list">
              <div
                v-for="ef in form.existingFiles"
                :key="ef.fileId"
                class="file-preview-item"
                :class="{ 'marked-remove': isMarkedForRemoval(ef.fileId) }"
              >
                <div class="file-preview-left">
                  <img
                    v-if="ef.mimeType !== 'application/pdf' && ef.previewUrl"
                    :src="ef.previewUrl"
                    :alt="ef.originalName"
                    class="file-thumb"
                  />
                  <div v-else class="file-thumb">
                    <span class="material-symbols-rounded">picture_as_pdf</span>
                  </div>
                  <div class="file-meta">
                    <div class="file-name">{{ ef.originalName || ef.fileName }}</div>
                    <div class="file-size">
                      Tersimpan di Drive &bull; {{ formatFileSize(ef.size) }}
                    </div>
                  </div>
                </div>
                <div class="action-group">
                  <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    @click="previewSingleExistingFile(ef)"
                  >
                    Lihat
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm"
                    :class="isMarkedForRemoval(ef.fileId) ? 'btn-secondary' : 'btn-danger'"
                    :disabled="saving"
                    @click="toggleExistingFileRemoval(ef.fileId)"
                  >
                    {{ isMarkedForRemoval(ef.fileId) ? 'Batal Hapus' : 'Hapus' }}
                  </button>
                </div>
              </div>
            </div>

            <!-- File baru yang siap diupload -->
            <div v-if="form.stagedFiles.length" class="file-preview-list">
              <div
                v-for="(sf, idx) in form.stagedFiles"
                :key="sf.localId"
                class="file-preview-item"
              >
                <div class="file-preview-left">
                  <img
                    v-if="sf.previewUrl"
                    :src="sf.previewUrl"
                    :alt="sf.name"
                    class="file-thumb"
                  />
                  <div v-else class="file-thumb">
                    <span class="material-symbols-rounded">picture_as_pdf</span>
                  </div>
                  <div class="file-meta">
                    <div class="file-name">{{ sf.name }}</div>
                    <div class="file-size">
                      Siap diupload &bull; {{ formatFileSize(sf.size) }}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  class="btn btn-ghost btn-icon"
                  :disabled="saving"
                  aria-label="Hapus file"
                  @click="removeStagedFile(idx)"
                >
                  <span class="material-symbols-rounded" style="font-size: 19px;">delete</span>
                </button>
              </div>
            </div>
          </div>

          <div class="form-group">
            <label class="toggle-switch-box" :class="{ 'is-on': form.anggapSablonSelesai }">
              <input
                v-model="form.anggapSablonSelesai"
                type="checkbox"
                :disabled="saving"
                style="display: none;"
              />
              <span class="toggle-switch-track">
                <span class="toggle-switch-thumb"></span>
              </span>
              <div style="flex: 1;">
                <div style="font-size: 13.5px; font-weight: 600;">
                  Anggap Semua Sablon Selesai ({{ form.anggapSablonSelesai ? 'ON' : 'OFF' }})
                </div>
                <div class="form-hint">
                  Jika aktif, progress bar sablon untuk seluruh sisi pada pesanan ini langsung penuh 100% di menu Operasional (mis. 20/20).
                </div>
              </div>
            </label>
          </div>

          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="pesanan-catatan">Catatan (Opsional)</label>
            <textarea
              id="pesanan-catatan"
              v-model="form.catatan"
              class="form-textarea"
              placeholder="Contoh: Warna sablon putih solid, ukuran M 10 pcs & L 10 pcs..."
              :disabled="saving"
            ></textarea>
          </div>
        </div>

        <div class="modal-footer" style="justify-content: space-between; flex-wrap: wrap;">
          <span class="form-hint" style="margin-right: auto;">
            {{ uploadProgressText }}
          </span>
          <div class="action-group">
            <button
              type="button"
              class="btn btn-secondary"
              :disabled="saving"
              @click="closeModal"
            >
              Batal
            </button>
            <button type="submit" class="btn btn-primary" :disabled="saving">
              <span v-if="saving" class="spinner spinner-sm"></span>
              <span>
                {{ saving ? 'Memproses...' : (editingOrder ? 'Simpan Perubahan' : 'Simpan Pesanan') }}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  </div>

  <!-- Modal Atur Group Sablon -->
  <div
    v-if="groupModalOrder"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    @click.self="closeGroupModal"
  >
    <div class="modal-card modal-md">
      <div class="modal-header">
        <div>
          <h3 class="modal-title">Atur Group Sablon</h3>
          <p class="modal-subtitle">
            {{ groupModalOrder.namaPemesan }} &bull; {{ groupModalOrder.namaProduk }} ({{ groupModalOrder.jumlahProduk }} pcs)
          </p>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          :disabled="savingGroupModal"
          @click="closeGroupModal"
        >
          <span class="material-symbols-rounded">close</span>
        </button>
      </div>

      <div class="modal-body">
        <div v-if="groupModalError" class="alert-error">{{ groupModalError }}</div>

        <div class="form-group">
          <label class="form-label">Masukkan ke Group yang Sudah Ada</label>
          <div
            v-if="!groupSablonList.length"
            class="form-hint"
            style="padding: 10px 12px; border: 1px dashed var(--border-color); border-radius: var(--radius-md);"
          >
            Belum ada Group Sablon. Buat group baru di bawah ini.
          </div>
          <div
            v-else
            style="max-height: 210px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 6px;"
          >
            <label
              v-for="grp in groupSablonList"
              :key="grp.id"
              style="display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: var(--radius-sm); cursor: pointer;"
              :style="groupModalSelectedIds.indexOf(grp.id) !== -1 ? 'background: var(--bg-soft);' : ''"
            >
              <input
                type="checkbox"
                class="op-checkbox"
                :checked="groupModalSelectedIds.indexOf(grp.id) !== -1"
                :disabled="savingGroupModal"
                @change="toggleGroupSelection(grp.id)"
              />
              <div style="flex: 1; min-width: 0;">
                <div style="font-size: 13.5px; font-weight: 600;">
                  {{ grp.namaGroup }}
                </div>
                <div class="form-hint">
                  {{ (grp.pesananIds || []).length }} pesanan
                  <template v-if="grp.catatan"> &bull; {{ grp.catatan }}</template>
                </div>
              </div>
            </label>
          </div>
        </div>

        <div
          style="border-top: 1px solid var(--border-color); padding-top: 14px; margin-top: 14px;"
        >
          <label class="form-label">Atau Buat Group Baru</label>
          <div class="form-group" style="margin-bottom: 8px;">
            <input
              v-model="newGroupName"
              type="text"
              class="form-control"
              placeholder="Nama group baru (mis. Kloter Siang 3 Des)"
              :disabled="savingGroupModal"
            />
          </div>
          <div style="display: flex; gap: 8px; align-items: center;">
            <input
              v-model="newGroupCatatan"
              type="text"
              class="form-control"
              placeholder="Catatan group (opsional)"
              :disabled="savingGroupModal"
            />
            <button
              type="button"
              class="btn btn-secondary"
              style="white-space: nowrap;"
              :disabled="savingGroupModal || !newGroupName.trim()"
              @click="createNewGroupFromModal"
            >
              <span class="material-symbols-rounded" style="font-size: 17px;">add</span>
              <span>Buat &amp; Masukkan</span>
            </button>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="savingGroupModal"
          @click="closeGroupModal"
        >
          Tutup
        </button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="savingGroupModal"
          @click="saveOrderGroupMembership"
        >
          <span v-if="savingGroupModal" class="spinner spinner-sm"></span>
          <span>{{ savingGroupModal ? 'Menyimpan...' : 'Simpan Pilihan Group' }}</span>
        </button>
      </div>
    </div>
  </div>

  <!-- File Preview Modal -->
  <file-preview-modal
    :visible="Boolean(previewOrder)"
    :title="'File Design — ' + (previewOrder ? previewOrder.namaPemesan : '')"
    :subtitle="previewOrder ? (previewOrder.namaProduk + ' • ' + (previewOrder.fileDesigns || []).length + ' file') : ''"
    :files="previewOrder ? previewOrder.fileDesigns : []"
    @close="closePreviewModal"
  ></file-preview-modal>
</div>
</template>

<script>
import { ZcpMasterService } from '../services/masterService.js';
import { ZcpDriveService } from '../services/driveService.js';
import { ZcpPesananService } from '../services/pesananService.js';

var stagedFileSeq = 1;
var produkRowSeq = 1;

var SHOPEE_TAB_PRIORITY = {
  'belum bayar': 1,
  'perlu dikirim': 2,
  'diproses': 3,
  'telah diproses': 4,
  'dikirim': 5,
  'selesai': 6,
  'pengembalian': 7,
  'dibatalkan': 8
};

function makeProdukRow(overrides) {
  var o = overrides && typeof overrides === 'object' ? overrides : {};
  return {
    localId: ++produkRowSeq,
    itemId: o.itemId || '',
    selectedProdukKey: o.selectedProdukKey || '',
    snapshotProdukId: o.snapshotProdukId || '',
    snapshotProdukName: o.snapshotProdukName || '',
    snapshotKategoriId: o.snapshotKategoriId || '',
    snapshotKategoriName: o.snapshotKategoriName || '',
    selectedTemplateKey: o.selectedTemplateKey || '',
    snapshotTemplate: o.snapshotTemplate || null,
    jumlahProduk: Math.max(1, parseInt(o.jumlahProduk, 10) || 1)
  };
}

export default {
  name: 'PesananView',
  props: {
    pesananList: {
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
    expedisiList: {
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
    groupSablonList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    loading: { type: Boolean, default: false },
    searching: { type: Boolean, default: false },
    driveReady: { type: Boolean, default: false },
    userRole: { type: String, default: 'superadmin' },
    hasMore: { type: Boolean, default: false },
    defaultPageSize: {
      type: [Number, String],
      default: 10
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
    },
    shopeeSyncState: {
      type: Object,
      default: null
    },
    syncingShopee: { type: Boolean, default: false },
    shopeeAutoSyncActive: { type: Boolean, default: false }
  },
  emits: [
    'notify',
    'request-confirm',
    'go-master',
    'refresh-group-sablon',
    'prev-page',
    'next-page',
    'change-page-size',
    'query-orders',
    'refresh-orders',
    'sync-shopee',
    'open-profit-shopee'
  ],
  data: function () {
    return {
      searchQuery: '',
      statusFilter: 'all',
      kategoriFilter: '',
      produkFilter: '',
      asalFilter: '',
      statusShopeeFilter: '',
      sortOrder: 'newest',
      searchDebounceTimer: null,
      currentPage: 1,
      localPageSize: this.defaultPageSize,
      detailOrder: null,
      lightboxImage: null,
      brokenImages: {},
      modalOpen: false,
      editingOrder: null,
      saving: false,
      togglingSablonMap: {},
      updatingStatusShopeeMap: {},
      uploadProgressText: '',
      formError: '',
      isDragging: false,
      form: {
        namaPemesan: '',
        selectedAsalKey: '',
        snapshotAsalId: '',
        snapshotAsalName: '',
        produkItems: [makeProdukRow()],
        selectedExpedisiKey: '',
        snapshotExpedisiId: '',
        snapshotExpedisiName: '',
        selectedStatusShopeeKey: '',
        snapshotStatusShopeeId: '',
        snapshotStatusShopeeName: '',
        catatan: '',
        anggapSablonSelesai: false,
        existingFiles: [],
        removedFileIds: [],
        stagedFiles: []
      },
      previewOrder: null,
      groupModalOrder: null,
      groupModalSelectedIds: [],
      newGroupName: '',
      newGroupCatatan: '',
      groupModalError: '',
      savingGroupModal: false
    };
  },
  watch: {
    defaultPageSize: function (val) {
      this.localPageSize = val;
      this.currentPage = 1;
    },
    pesananList: function () {
      if (this.localPageSize !== 'all') {
        var size = Number(this.localPageSize) || 10;
        var maxPage = Math.max(1, Math.ceil(this.displayedList.length / size));
        if (this.currentPage > maxPage) {
          this.currentPage = 1;
        }
      }
    }
  },
  computed: {
    isSuperadmin: function () {
      return this.userRole === 'superadmin';
    },
    isReadOnly: function () {
      return this.userRole === 'karyawan';
    },
    hasActiveFilters: function () {
      return Boolean(
        (this.searchQuery || '').trim() ||
          this.statusFilter !== 'all' ||
          this.kategoriFilter ||
          this.produkFilter ||
          this.asalFilter ||
          this.statusShopeeFilter ||
          this.sortOrder !== 'newest'
      );
    },
    statusTabs: function () {
      var tabs = [{ label: 'Semua', value: '' }];
      var seen = {};
      var names = [];
      (this.statusShopeeList || []).forEach(function (st) {
        var nm = st && st.namaStatus ? String(st.namaStatus).trim() : '';
        if (nm && !seen[nm.toLowerCase()]) {
          seen[nm.toLowerCase()] = true;
          names.push(nm);
        }
      });
      names.sort(function (a, b) {
        var pa = SHOPEE_TAB_PRIORITY[a.toLowerCase()] || 50;
        var pb = SHOPEE_TAB_PRIORITY[b.toLowerCase()] || 50;
        if (pa !== pb) return pa - pb;
        return a.localeCompare(b, 'id-ID');
      });
      names.forEach(function (nm) {
        tabs.push({ label: nm, value: nm });
      });
      tabs.push({ label: 'Tanpa Status', value: '__empty__' });
      return tabs;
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
    produkFilterOptions: function () {
      var map = {};
      var names = [];
      this.produkList.forEach(function (p) {
        if (p.namaProduk && !map[p.namaProduk]) {
          map[p.namaProduk] = true;
          names.push(p.namaProduk);
        }
      });
      var self = this;
      this.pesananList.forEach(function (o) {
        self.getOrderProdukItems(o).forEach(function (item) {
          if (item.namaProduk && !map[item.namaProduk]) {
            map[item.namaProduk] = true;
            names.push(item.namaProduk);
          }
        });
      });
      return names.sort();
    },
    asalFilterOptions: function () {
      var map = {};
      var names = [];
      this.asalPesananList.forEach(function (a) {
        if (a.namaAsal && !map[a.namaAsal]) {
          map[a.namaAsal] = true;
          names.push(a.namaAsal);
        }
      });
      this.pesananList.forEach(function (o) {
        if (o.namaAsalPesanan && !map[o.namaAsalPesanan]) {
          map[o.namaAsalPesanan] = true;
          names.push(o.namaAsalPesanan);
        }
      });
      return names.sort();
    },
    // Display server-returned pesananList directly without client-side slicing
    displayedList: function () {
      return Array.isArray(this.pesananList) ? this.pesananList : [];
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
          this.statusFilter !== 'all' ||
          this.kategoriFilter ||
          this.produkFilter ||
          this.asalFilter
      );
      if (hasNonTabFilter) return null;
      if (this.statusShopeeFilter) {
        var tabCnt = this.getStatusTabCount(this.statusShopeeFilter);
        return typeof tabCnt === 'number' ? tabCnt : null;
      }
      if (this.stats && typeof this.stats.totalPesanan === 'number') {
        return this.stats.totalPesanan;
      }
      var allCnt = this.getStatusTabCount('');
      return typeof allCnt === 'number' ? allCnt : null;
    },
    formTotalPcs: function () {
      return (this.form.produkItems || []).reduce(function (sum, row) {
        return sum + Math.max(0, parseInt(row.jumlahProduk, 10) || 0);
      }, 0);
    },
    selectedExpedisiObj: function () {
      var key = this.form.selectedExpedisiKey;
      if (!key || key === '__snapshot__') return null;
      for (var i = 0; i < this.expedisiList.length; i++) {
        if (this.expedisiList[i].id === key) {
          return this.expedisiList[i];
        }
      }
      return null;
    },
    selectedAsalObj: function () {
      var key = this.form.selectedAsalKey;
      if (!key || key === '__snapshot__') return null;
      for (var i = 0; i < this.asalPesananList.length; i++) {
        if (this.asalPesananList[i].id === key) {
          return this.asalPesananList[i];
        }
      }
      return null;
    },
    selectedStatusShopeeObj: function () {
      var key = this.form.selectedStatusShopeeKey;
      if (!key || key === '__snapshot__') return null;
      for (var i = 0; i < this.statusShopeeList.length; i++) {
        if (this.statusShopeeList[i].id === key) {
          return this.statusShopeeList[i];
        }
      }
      return null;
    },
    masterMissingWarning: function () {
      return !this.produkList.length || !this.expedisiList.length || !this.asalPesananList.length;
    },
    totalOrdersCount: function () {
      if (this.stats && typeof this.stats.totalPesanan === 'number') {
        return this.stats.totalPesanan;
      }
      return this.stats && this.stats.totalPesanan === null && this.loading ? '…' : 0;
    },
    totalPcsCount: function () {
      if (this.stats && typeof this.stats.totalPcs === 'number') {
        return this.stats.totalPcs;
      }
      return this.stats && this.stats.totalPcs === null && this.loading ? '…' : 0;
    },
    activeOrdersCount: function () {
      if (this.stats && typeof this.stats.activePesanan === 'number') {
        return this.stats.activePesanan;
      }
      return this.stats && this.stats.activePesanan === null && this.loading ? '…' : 0;
    },
    doneOrdersCount: function () {
      if (this.stats && typeof this.stats.donePesanan === 'number') {
        return this.stats.donePesanan;
      }
      return this.stats && this.stats.donePesanan === null && this.loading ? '…' : 0;
    }
  },
  mounted: function () {
    window.addEventListener('keydown', this.onKeydown);
  },
  beforeUnmount: function () {
    window.removeEventListener('keydown', this.onKeydown);
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
    this.revokeAllStagedPreviews();
  },
  methods: {
    onKeydown: function (e) {
      if (e && e.key === 'Escape') {
        if (this.lightboxImage) {
          this.closeImageLightbox();
        } else if (this.detailOrder) {
          this.closeDetailModal();
        }
      }
    },
    buildServerFiltersPayload: function () {
      return {
        search: (this.searchQuery || '').trim(),
        statusFilter: this.statusFilter || 'all',
        showCompleted: true,
        asal: this.asalFilter || '',
        kategori: this.kategoriFilter || '',
        produk: this.produkFilter || '',
        statusShopee: this.statusShopeeFilter || '',
        deadlineFilter: 'all',
        sortOrder: this.sortOrder || 'newest'
      };
    },
    emitServerQuery: function () {
      if (this.searchDebounceTimer) {
        clearTimeout(this.searchDebounceTimer);
        this.searchDebounceTimer = null;
      }
      this.currentPage = 1;
      this.$emit('query-orders', this.buildServerFiltersPayload());
    },
    onSearchInput: function () {
      var self = this;
      if (this.searchDebounceTimer) {
        clearTimeout(this.searchDebounceTimer);
      }
      this.searchDebounceTimer = setTimeout(function () {
        self.searchDebounceTimer = null;
        self.currentPage = 1;
        self.$emit('query-orders', self.buildServerFiltersPayload());
      }, 350);
    },
    triggerImmediateQuery: function () {
      this.emitServerQuery();
    },
    clearSearch: function () {
      this.searchQuery = '';
      this.emitServerQuery();
    },
    selectStatusTab: function (val) {
      this.statusShopeeFilter = val;
      this.emitServerQuery();
    },
    resetAllFilters: function () {
      this.searchQuery = '';
      this.statusFilter = 'all';
      this.kategoriFilter = '';
      this.produkFilter = '';
      this.asalFilter = '';
      this.statusShopeeFilter = '';
      this.sortOrder = 'newest';
      this.emitServerQuery();
    },
    onServerPageSizeChange: function (val) {
      var n = Number(val) || 10;
      this.localPageSize = n;
      this.$emit('change-page-size', n);
    },
    formatDate: function (ts) {
      return ZcpPesananService.formatDate(ts);
    },
    formatDateString: function (ymd) {
      return ZcpPesananService && ZcpPesananService.formatDateString
        ? ZcpPesananService.formatDateString(ymd)
        : ymd || '-';
    },
    formatRupiah: function (val) {
      var n = Math.round(Number(val) || 0);
      var sign = n < 0 ? '-' : '';
      return sign + 'Rp ' + Math.abs(n).toLocaleString('id-ID');
    },
    formatSyncTimestamp: function (ts) {
      if (!ts) return '';
      try {
        var d = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
        if (isNaN(d.getTime())) return '';
        return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      } catch (e) {
        return '';
      }
    },
    copyShopeeSn: async function (sn) {
      if (!sn) return;
      try {
        if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(sn);
          this.$emit('notify', {
            type: 'success',
            message: 'No. Pesanan Shopee "' + sn + '" disalin.'
          });
        }
      } catch (e) {}
    },
    formatFileSize: function (bytes) {
      return ZcpPesananService.formatFileSize(bytes);
    },
    showBuyerUsername: function (order) {
      if (!order || !order.shopeeBuyerUsername) return false;
      var uname = String(order.shopeeBuyerUsername).trim().toLowerCase();
      var pname = String(order.namaPemesan || '').trim().toLowerCase();
      return Boolean(uname && uname !== pname);
    },
    getShopeeStatusPillClass: function (statusName) {
      var s = String(statusName || '').trim().toLowerCase();
      if (!s) return 'is-default';
      if (s.indexOf('perlu dikirim') !== -1 || s.indexOf('ready') !== -1) return 'is-perlu-dikirim';
      if (s.indexOf('proses') !== -1 || s.indexOf('belum bayar') !== -1) return 'is-diproses';
      if (s.indexOf('dikirim') !== -1 || s.indexOf('kirim') !== -1) return 'is-dikirim';
      if (s.indexOf('selesai') !== -1) return 'is-selesai';
      if (s.indexOf('batal') !== -1 || s.indexOf('kembali') !== -1 || s.indexOf('return') !== -1) {
        return 'is-dibatalkan';
      }
      return 'is-default';
    },
    getStatusTabCount: function (tabValue) {
      var counts = this.statusTabCounts || {};
      if (tabValue === '') {
        if (typeof counts.all === 'number') return counts.all;
        if (this.stats && typeof this.stats.totalPesanan === 'number') {
          return this.stats.totalPesanan;
        }
        return null;
      }
      if (tabValue === '__empty__') {
        return typeof counts.empty === 'number' ? counts.empty : null;
      }
      var byStatus = counts.byStatus && typeof counts.byStatus === 'object' ? counts.byStatus : {};
      return typeof byStatus[tabValue] === 'number' ? byStatus[tabValue] : null;
    },
    markImageBroken: function (url) {
      var clean = String(url || '').trim();
      if (!clean || this.brokenImages[clean]) return;
      this.brokenImages = Object.assign({}, this.brokenImages, (function () {
        var o = {};
        o[clean] = true;
        return o;
      })());
    },
    resolveItemImage: function (item) {
      if (!item) return '';
      var candidates = [];
      if (item.imageUrl && String(item.imageUrl).trim()) {
        candidates.push(String(item.imageUrl).trim());
      }
      var matchedProd = null;
      for (var i = 0; i < this.produkList.length; i++) {
        var p = this.produkList[i];
        if (
          (item.produkId && p.id === item.produkId) ||
          (item.namaProduk && p.namaProduk && p.namaProduk.toLowerCase() === String(item.namaProduk).toLowerCase())
        ) {
          matchedProd = p;
          break;
        }
      }
      if (matchedProd) {
        var tpls =
          ZcpMasterService && ZcpMasterService.normalizeTemplateSisiList
            ? ZcpMasterService.normalizeTemplateSisiList(
                matchedProd.templateSisi,
                matchedProd.namaSisi,
                matchedProd.denganSisi
              )
            : Array.isArray(matchedProd.templateSisi)
              ? matchedProd.templateSisi
              : [];
        for (var t = 0; t < tpls.length; t++) {
          var tpl = tpls[t];
          var matchTplId = item.templateSisiId && tpl.id === item.templateSisiId;
          var matchTplName =
            item.namaTemplateSisi &&
            tpl.namaTemplate &&
            tpl.namaTemplate.toLowerCase() === String(item.namaTemplateSisi).toLowerCase();
          var matchModelId =
            item.shopeeModelId &&
            Array.isArray(tpl.shopeeModelIds) &&
            tpl.shopeeModelIds.indexOf(String(item.shopeeModelId)) !== -1;
          if ((matchTplId || matchTplName || matchModelId) && tpl.imageUrl) {
            candidates.push(String(tpl.imageUrl).trim());
          }
        }
        if (Array.isArray(matchedProd.images) && matchedProd.images.length && matchedProd.images[0]) {
          candidates.push(String(matchedProd.images[0]).trim());
        }
        if (matchedProd.imageUrl && String(matchedProd.imageUrl).trim()) {
          candidates.push(String(matchedProd.imageUrl).trim());
        }
      }
      for (var c = 0; c < candidates.length; c++) {
        var u = candidates[c];
        if (
          u.indexOf('http://') === 0 &&
          (u.indexOf('shopee') !== -1 || u.indexOf('susercontent') !== -1)
        ) {
          u = 'https://' + u.slice(7);
        }
        if (u && !this.brokenImages[u]) return u;
      }
      return '';
    },
    findMatchedMasterProdukForItem: function (item) {
      if (!item || !Array.isArray(this.produkList)) return null;
      var pid = String(item.produkId || '').trim();
      var shopeeItemId = String(item.shopeeItemId || '').trim();
      var normName = String(item.namaProduk || '').trim().toLowerCase();
      for (var i = 0; i < this.produkList.length; i++) {
        var p = this.produkList[i];
        if (p && pid && p.id === pid) return p;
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
          if (p3 && String(p3.namaProduk || '').trim().toLowerCase() === normName) return p3;
        }
      }
      return null;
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
    getResolvedItemSides: function (item) {
      if (!item) return [];
      if (
        ZcpPesananService &&
        typeof ZcpPesananService.resolveOrderItemSidesFromMaster === 'function'
      ) {
        return ZcpPesananService.resolveOrderItemSidesFromMaster(item, this.produkList);
      }
      return item.denganSisi !== false && Array.isArray(item.namaSisi) ? item.namaSisi : [];
    },
    hasVariantAttributes: function (item) {
      return this.getVariantAttributeList(item).length > 0;
    },
    getVariantAttributeList: function (item) {
      if (!item) return [];
      var attrs =
        item.variantAttributes && typeof item.variantAttributes === 'object'
          ? item.variantAttributes
          : null;
      if (!attrs || !Object.keys(attrs).length) {
        var prod = this.findMatchedMasterProdukForItem(item);
        if (prod) {
          var tpls = Array.isArray(prod.templateSisi) ? prod.templateSisi : [];
          var matchedTpl = null;
          var mid = String(item.shopeeModelId || '').trim();
          var tid = String(item.templateSisiId || '').trim();
          for (var t = 0; t < tpls.length; t++) {
            var tpl = tpls[t];
            if (!tpl) continue;
            if (mid && Array.isArray(tpl.shopeeModelIds) && tpl.shopeeModelIds.indexOf(mid) !== -1) {
              matchedTpl = tpl;
              break;
            }
            if (tid && tpl.id === tid) {
              matchedTpl = tpl;
              break;
            }
          }
          if (matchedTpl && matchedTpl.variantAttributes && Object.keys(matchedTpl.variantAttributes).length) {
            attrs = matchedTpl.variantAttributes;
          } else if (
            Array.isArray(prod.variantGroups) &&
            prod.variantGroups.length &&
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
      }
      if (!attrs) return [];
      var out = [];
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        var k = String(keys[i] || '').trim();
        var v = String(attrs[keys[i]] || '').trim();
        if (k && v) {
          out.push({ key: k, value: v });
        }
      }
      return out;
    },
    getOrderDisplayAmount: function (order) {
      if (!order) return 0;
      if (Number(order.totalAmount) > 0) return Math.round(Number(order.totalAmount));
      if (order.shopeeFinancial && Number(order.shopeeFinancial.grossSales) > 0) {
        return Math.round(Number(order.shopeeFinancial.grossSales));
      }
      var items = this.getOrderProdukItems(order);
      var sum = items.reduce(function (acc, it) {
        var line =
          Number(it.totalHargaItem) > 0
            ? Number(it.totalHargaItem)
            : (Number(it.hargaSatuan) || 0) * (Number(it.jumlahProduk) || 0);
        return acc + line;
      }, 0);
      return Math.round(sum);
    },
    openImageLightbox: function (url, caption) {
      if (!url) return;
      this.lightboxImage = {
        url: url,
        caption: caption || ''
      };
    },
    closeImageLightbox: function () {
      this.lightboxImage = null;
    },
    openDetailModal: function (order) {
      if (!order) return;
      this.detailOrder = order;
    },
    closeDetailModal: function () {
      this.detailOrder = null;
    },
    openGroupFromDetail: function () {
      var order = this.detailOrder;
      this.closeDetailModal();
      if (order) this.openGroupModal(order);
    },
    openEditFromDetail: function () {
      var order = this.detailOrder;
      this.closeDetailModal();
      if (order) this.openEditModal(order);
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
              namaSisi: Array.isArray(order.namaSisi) ? order.namaSisi : [],
              jumlahProduk: Number(order.jumlahProduk) || 0
            }
          ]
        : [];
    },
    getOrderTotalQty: function (order) {
      if (ZcpPesananService && ZcpPesananService.getOrderTotalQty) {
        return ZcpPesananService.getOrderTotalQty(order);
      }
      return Number(order && order.jumlahProduk) || 0;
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
    resolveItemKategoriName: function (item, order) {
      if (!item) return '';
      var matchedProd = null;
      for (var i = 0; i < this.produkList.length; i++) {
        var p = this.produkList[i];
        if ((item.produkId && p.id === item.produkId) || (item.namaProduk && p.namaProduk === item.namaProduk)) {
          matchedProd = p;
          break;
        }
      }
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
    resolveOrderKategoriName: function (order) {
      return this.getOrderKategoriNames(order)[0] || '';
    },
    getProdukObjForRow: function (row) {
      var key = row && row.selectedProdukKey;
      if (!key || key === '__snapshot__') return null;
      for (var i = 0; i < this.produkList.length; i++) {
        if (this.produkList[i].id === key) {
          return this.produkList[i];
        }
      }
      return null;
    },
    getAvailableTemplatesForRow: function (row) {
      var prod = this.getProdukObjForRow(row);
      if (!prod) return [];
      if (ZcpMasterService && ZcpMasterService.normalizeTemplateSisiList) {
        return ZcpMasterService.normalizeTemplateSisiList(
          prod.templateSisi,
          prod.namaSisi,
          prod.denganSisi
        );
      }
      return Array.isArray(prod.templateSisi) ? prod.templateSisi : [];
    },
    isRowDenganSisiRequired: function (row) {
      var prod = this.getProdukObjForRow(row);
      if (!prod) return true;
      var tpls = this.getAvailableTemplatesForRow(row);
      if (prod.denganSisi === false && tpls.length === 0) return false;
      return true;
    },
    getSelectedTemplateForRow: function (row) {
      var key = row && row.selectedTemplateKey;
      if (!key) return null;
      if (key === '__snapshot_tpl__') {
        return row.snapshotTemplate || null;
      }
      var tpls = this.getAvailableTemplatesForRow(row);
      for (var i = 0; i < tpls.length; i++) {
        if (tpls[i].id === key) {
          return tpls[i];
        }
      }
      return null;
    },
    addProdukRow: function () {
      if (this.saving) return;
      this.form.produkItems.push(makeProdukRow());
    },
    removeProdukRow: function (idx) {
      if (this.saving || this.form.produkItems.length <= 1) return;
      this.form.produkItems.splice(idx, 1);
    },
    onProdukItemChange: function (row) {
      if (!row) return;
      var tpls = this.getAvailableTemplatesForRow(row);
      row.selectedTemplateKey = tpls.length === 1 ? tpls[0].id : '';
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
    getOrderStatusShopeeSelectValue: function (order) {
      if (!order) return '';
      if (order.statusShopeeId) {
        var byId = this.statusShopeeList.find(function (st) {
          return st.id === order.statusShopeeId;
        });
        if (byId) return byId.id;
      }
      if (order.namaStatusShopee) {
        var byName = this.statusShopeeList.find(function (st) {
          return st.namaStatus === order.namaStatusShopee;
        });
        if (byName) return byName.id;
        return '__snapshot__';
      }
      return '';
    },
    getProductTemplateCount: function (produk) {
      if (ZcpMasterService && ZcpMasterService.normalizeTemplateSisiList) {
        return ZcpMasterService.normalizeTemplateSisiList(
          produk.templateSisi,
          produk.namaSisi,
          produk.denganSisi
        ).length;
      }
      return Array.isArray(produk.templateSisi) ? produk.templateSisi.length : 0;
    },
    revokeAllStagedPreviews: function () {
      var staged = this.form.stagedFiles || [];
      for (var i = 0; i < staged.length; i++) {
        if (staged[i].previewUrl) {
          URL.revokeObjectURL(staged[i].previewUrl);
        }
      }
    },
    resetForm: function () {
      this.revokeAllStagedPreviews();
      this.editingOrder = null;
      this.formError = '';
      this.uploadProgressText = '';
      this.isDragging = false;
      this.form = {
        namaPemesan: '',
        selectedAsalKey: '',
        snapshotAsalId: '',
        snapshotAsalName: '',
        produkItems: [makeProdukRow()],
        selectedExpedisiKey: '',
        snapshotExpedisiId: '',
        snapshotExpedisiName: '',
        selectedStatusShopeeKey: '',
        snapshotStatusShopeeId: '',
        snapshotStatusShopeeName: '',
        catatan: '',
        anggapSablonSelesai: false,
        existingFiles: [],
        removedFileIds: [],
        stagedFiles: []
      };
    },
    openAddModal: function () {
      if (this.isReadOnly) return;
      this.resetForm();
      this.modalOpen = true;
      this.$nextTick(function () {
        if (this.$refs.pemesanInput) {
          this.$refs.pemesanInput.focus();
        }
      });
    },
    openEditModal: function (order) {
      if (this.isReadOnly) return;
      this.resetForm();
      this.editingOrder = order;

      var self = this;
      var matchedExpedisi = this.expedisiList.find(function (e) {
        return e.id === order.expedisiId || e.namaExpedisi === order.namaExpedisi;
      });
      var matchedAsal = this.asalPesananList.find(function (a) {
        return a.id === order.asalPesananId || a.namaAsal === order.namaAsalPesanan;
      });
      var matchedShopee = this.statusShopeeList.find(function (st) {
        return (
          (order.statusShopeeId && st.id === order.statusShopeeId) ||
          (order.namaStatusShopee && st.namaStatus === order.namaStatusShopee)
        );
      });

      var existingItems = this.getOrderProdukItems(order);
      var mappedRows = existingItems.map(function (it, idx) {
        var matchedProd = self.produkList.find(function (p) {
          return (it.produkId && p.id === it.produkId) || (it.namaProduk && p.namaProduk === it.namaProduk);
        });
        var snapshotTpl = {
          id: it.templateSisiId || '__snapshot_tpl__',
          namaTemplate: it.namaTemplateSisi || 'Template Tersimpan',
          denganSisi: it.denganSisi,
          sisiList: Array.isArray(it.namaSisi) ? it.namaSisi.slice() : [],
          groupings: Array.isArray(it.sisiGroupings) ? it.sisiGroupings.slice() : [],
          imageUrl: it.imageUrl || ''
        };
        var tplKey = '__snapshot_tpl__';
        if (matchedProd) {
          var tpls =
            ZcpMasterService && ZcpMasterService.normalizeTemplateSisiList
              ? ZcpMasterService.normalizeTemplateSisiList(
                  matchedProd.templateSisi,
                  matchedProd.namaSisi,
                  matchedProd.denganSisi
                )
              : [];
          var matchedTpl = tpls.find(function (t) {
            return (
              (it.templateSisiId && t.id === it.templateSisiId) ||
              (it.namaTemplateSisi && t.namaTemplate === it.namaTemplateSisi)
            );
          });
          tplKey = matchedTpl ? matchedTpl.id : '__snapshot_tpl__';
        }
        return makeProdukRow({
          itemId: it.itemId || 'item_' + (idx + 1),
          selectedProdukKey: matchedProd ? matchedProd.id : '__snapshot__',
          snapshotProdukId: it.produkId || '',
          snapshotProdukName: it.namaProduk || '',
          snapshotKategoriId: it.kategoriId || '',
          snapshotKategoriName: it.namaKategori || '',
          selectedTemplateKey: tplKey,
          snapshotTemplate: snapshotTpl,
          jumlahProduk: Number(it.jumlahProduk) || 1
        });
      });

      this.form = {
        namaPemesan: order.namaPemesan || '',
        selectedAsalKey: matchedAsal
          ? matchedAsal.id
          : order.namaAsalPesanan
            ? '__snapshot__'
            : '',
        snapshotAsalId: order.asalPesananId || '',
        snapshotAsalName: order.namaAsalPesanan || '',
        produkItems: mappedRows.length ? mappedRows : [makeProdukRow()],
        selectedExpedisiKey: matchedExpedisi ? matchedExpedisi.id : '__snapshot__',
        snapshotExpedisiId: order.expedisiId || '',
        snapshotExpedisiName: order.namaExpedisi || '',
        selectedStatusShopeeKey: matchedShopee
          ? matchedShopee.id
          : order.namaStatusShopee
            ? '__snapshot__'
            : '',
        snapshotStatusShopeeId: order.statusShopeeId || '',
        snapshotStatusShopeeName: order.namaStatusShopee || '',
        catatan: order.catatan || '',
        anggapSablonSelesai: Boolean(order.anggapSablonSelesai),
        existingFiles: Array.isArray(order.fileDesigns)
          ? order.fileDesigns.map(function (f) {
              return Object.assign({}, f);
            })
          : [],
        removedFileIds: [],
        stagedFiles: []
      };

      this.modalOpen = true;
      this.$nextTick(function () {
        if (this.$refs.pemesanInput) {
          this.$refs.pemesanInput.focus();
        }
      });
    },
    closeModal: function () {
      if (this.saving) return;
      this.revokeAllStagedPreviews();
      this.modalOpen = false;
    },
    triggerFilePicker: function () {
      if (this.saving) return;
      if (this.$refs.fileInput) {
        this.$refs.fileInput.click();
      }
    },
    onFileInputChange: function (event) {
      var files = event && event.target && event.target.files ? event.target.files : [];
      this.stageFiles(files);
      if (event && event.target) {
        event.target.value = '';
      }
    },
    onFileDrop: function (event) {
      this.isDragging = false;
      if (this.saving) return;
      var files = event && event.dataTransfer && event.dataTransfer.files ? event.dataTransfer.files : [];
      this.stageFiles(files);
    },
    stageFiles: function (fileList) {
      var files = Array.prototype.slice.call(fileList || []);
      if (!files.length) return;

      for (var i = 0; i < files.length; i++) {
        var file = files[i];
        try {
          ZcpDriveService.validateFile(file);
          var isImage = file.type === 'image/png' || file.type === 'image/jpeg';
          this.form.stagedFiles.push({
            localId: ++stagedFileSeq,
            file: file,
            name: file.name,
            size: file.size,
            mimeType: file.type,
            previewUrl: isImage ? URL.createObjectURL(file) : ''
          });
        } catch (err) {
          this.$emit('notify', {
            type: 'error',
            message: err && err.message ? err.message : 'File tidak valid.'
          });
        }
      }
    },
    removeStagedFile: function (idx) {
      var item = this.form.stagedFiles[idx];
      if (item && item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
      this.form.stagedFiles.splice(idx, 1);
    },
    isMarkedForRemoval: function (fileId) {
      return this.form.removedFileIds.indexOf(fileId) !== -1;
    },
    toggleExistingFileRemoval: function (fileId) {
      var idx = this.form.removedFileIds.indexOf(fileId);
      if (idx === -1) {
        this.form.removedFileIds.push(fileId);
      } else {
        this.form.removedFileIds.splice(idx, 1);
      }
    },
    openPreviewModal: function (order) {
      this.previewOrder = order;
    },
    previewSingleExistingFile: function (file) {
      if (!file) return;
      this.previewOrder = {
        namaPemesan: this.form.namaPemesan || 'Preview File',
        namaProduk: 'File Design',
        fileDesigns: [file]
      };
    },
    closePreviewModal: function () {
      this.previewOrder = null;
    },
    savePesanan: async function () {
      this.formError = '';
      this.uploadProgressText = '';

      var namaPemesan = (this.form.namaPemesan || '').trim();
      if (!namaPemesan) {
        this.formError = 'Nama pemesan wajib diisi.';
        return;
      }

      var asalPesananId = '';
      var namaAsalPesanan = '';
      if (this.selectedAsalObj) {
        asalPesananId = this.selectedAsalObj.id;
        namaAsalPesanan = this.selectedAsalObj.namaAsal;
      } else if (this.form.selectedAsalKey === '__snapshot__') {
        asalPesananId = this.form.snapshotAsalId;
        namaAsalPesanan = this.form.snapshotAsalName;
      }
      if (!namaAsalPesanan && (!this.editingOrder || this.asalPesananList.length > 0)) {
        this.formError = 'Silakan pilih asal pesanan terlebih dahulu.';
        return;
      }

      var rows = Array.isArray(this.form.produkItems) ? this.form.produkItems : [];
      if (!rows.length) {
        this.formError = 'Tambahkan minimal 1 produk pada pesanan ini.';
        return;
      }

      var builtItems = [];
      for (var rIdx = 0; rIdx < rows.length; rIdx++) {
        var row = rows[rIdx];
        var rowLabel = rows.length > 1 ? 'Produk #' + (rIdx + 1) + ': ' : '';
        var prodObj = this.getProdukObjForRow(row);
        var pId = '';
        var pName = '';
        var katId = '';
        var katName = '';

        if (prodObj) {
          pId = prodObj.id;
          pName = prodObj.namaProduk;
          katId = prodObj.kategoriId || '';
          katName = this.resolveKategoriByIdOrName(prodObj.kategoriId, prodObj.namaKategori);
        } else if (row.selectedProdukKey === '__snapshot__') {
          pId = row.snapshotProdukId;
          pName = row.snapshotProdukName;
          katId = row.snapshotKategoriId || '';
          katName = this.resolveKategoriByIdOrName(row.snapshotKategoriId, row.snapshotKategoriName);
        }

        if (!pName) {
          this.formError = rowLabel + 'Silakan pilih produk terlebih dahulu.';
          return;
        }

        var tpl = this.getSelectedTemplateForRow(row);
        var prodHasNoSides =
          prodObj && prodObj.denganSisi === false && this.getAvailableTemplatesForRow(row).length === 0;

        if (!prodHasNoSides && !tpl) {
          this.formError = rowLabel + 'Silakan pilih 1 varian / template sisi.';
          return;
        }
        if (
          tpl &&
          tpl.denganSisi !== false &&
          prodObj &&
          prodObj.denganSisi !== false &&
          (!Array.isArray(tpl.sisiList) || !tpl.sisiList.length)
        ) {
          this.formError = rowLabel + 'Template sisi yang dipilih tidak memiliki sisi.';
          return;
        }

        var qty = parseInt(row.jumlahProduk, 10);
        if (!qty || qty < 1) {
          this.formError = rowLabel + 'Jumlah produk minimal 1 pcs.';
          return;
        }

        var prevItems =
          this.editingOrder && Array.isArray(this.editingOrder.produkItems)
            ? this.editingOrder.produkItems
            : [];
        var prevItem = prevItems[rIdx] || {};
        var resolvedHpp = Number(prevItem.hppPerPcs) || 0;
        if (prodObj) {
          resolvedHpp =
            tpl && tpl.hppPerPcs !== null && tpl.hppPerPcs !== undefined
              ? Number(tpl.hppPerPcs) || 0
              : Number(prodObj.hppDefault) || 0;
        }
        var resolvedImage =
          (tpl && tpl.imageUrl) ||
          (prodObj && Array.isArray(prodObj.images) && prodObj.images[0]) ||
          (prodObj && prodObj.imageUrl) ||
          prevItem.imageUrl ||
          '';
        var resolvedPrice =
          Number(prevItem.hargaSatuan) > 0
            ? Number(prevItem.hargaSatuan)
            : tpl && Number(tpl.price) > 0
              ? Number(tpl.price)
              : 0;

        builtItems.push({
          itemId: row.itemId || 'item_' + (rIdx + 1),
          produkId: pId,
          namaProduk: pName,
          imageUrl: resolvedImage,
          kategoriId: katId,
          namaKategori: katName,
          templateSisiId: tpl ? (tpl.id === '__snapshot_tpl__' ? '' : tpl.id) : '',
          namaTemplateSisi: tpl ? tpl.namaTemplate : 'Tanpa Sisi',
          denganSisi: Boolean(
            !prodHasNoSides &&
              tpl &&
              tpl.denganSisi !== false &&
              Array.isArray(tpl.sisiList) &&
              tpl.sisiList.length > 0
          ),
          namaSisi:
            !prodHasNoSides && tpl && tpl.denganSisi !== false && Array.isArray(tpl.sisiList)
              ? tpl.sisiList.slice()
              : [],
          sisiGroupings: [],
          jumlahProduk: qty,
          hppPerPcs: resolvedHpp,
          variantAttributes:
            (tpl && tpl.variantAttributes && Object.keys(tpl.variantAttributes).length
              ? tpl.variantAttributes
              : prevItem.variantAttributes) || {},
          tierValues:
            (tpl && Array.isArray(tpl.tierValues) && tpl.tierValues.length
              ? tpl.tierValues
              : prevItem.tierValues) || [],
          modelSku: (tpl && tpl.modelSku) || prevItem.modelSku || '',
          hargaSatuan: resolvedPrice,
          hargaAsli: Number(prevItem.hargaAsli) || resolvedPrice,
          totalHargaItem: resolvedPrice * qty,
          shopeeItemId: prevItem.shopeeItemId || '',
          shopeeModelId: prevItem.shopeeModelId || '',
          shopeeModelName: prevItem.shopeeModelName || ''
        });
      }

      var expedisiId = '';
      var namaExpedisi = '';
      if (this.selectedExpedisiObj) {
        expedisiId = this.selectedExpedisiObj.id;
        namaExpedisi = this.selectedExpedisiObj.namaExpedisi;
      } else if (this.form.selectedExpedisiKey === '__snapshot__') {
        expedisiId = this.form.snapshotExpedisiId;
        namaExpedisi = this.form.snapshotExpedisiName;
      }
      if (!namaExpedisi) {
        this.formError = 'Silakan pilih expedisi pengiriman.';
        return;
      }

      if (this.form.stagedFiles.length > 0 && !this.driveReady) {
        this.formError =
          'Konfigurasi Google Drive API belum diisi di menu Pengaturan, sehingga file desain tidak bisa diupload. Hapus file terpilih jika ingin menyimpan tanpa file.';
        return;
      }

      this.saving = true;
      var self = this;
      try {
        var uploadedFiles = [];
        if (this.form.stagedFiles.length > 0) {
          var rawFiles = this.form.stagedFiles.map(function (s) {
            return s.file;
          });
          uploadedFiles = await ZcpDriveService.uploadMultipleFiles(
            rawFiles,
            'designs',
            function (prog) {
              var pct = typeof prog.percent === 'number' ? ' (' + prog.percent + '%)' : '';
              self.uploadProgressText =
                'Mengupload file ' +
                prog.current +
                '/' +
                prog.total +
                ': ' +
                prog.fileName +
                pct +
                '...';
            }
          );
        }

        this.uploadProgressText = 'Menyimpan pesanan ke database...';

        var keptExisting = this.form.existingFiles.filter(function (f) {
          return self.form.removedFileIds.indexOf(f.fileId) === -1;
        });
        var mergedFiles = keptExisting.concat(uploadedFiles);

        var statusShopeeId = '';
        var namaStatusShopee = '';
        if (this.selectedStatusShopeeObj) {
          statusShopeeId = this.selectedStatusShopeeObj.id;
          namaStatusShopee = this.selectedStatusShopeeObj.namaStatus;
        } else if (this.form.selectedStatusShopeeKey === '__snapshot__') {
          statusShopeeId = this.form.snapshotStatusShopeeId;
          namaStatusShopee = this.form.snapshotStatusShopeeName;
        }

        var payload = {
          namaPemesan: namaPemesan,
          asalPesananId: asalPesananId,
          namaAsalPesanan: namaAsalPesanan,
          produkItems: builtItems,
          fileDesigns: mergedFiles,
          expedisiId: expedisiId,
          namaExpedisi: namaExpedisi,
          statusShopeeId: statusShopeeId,
          namaStatusShopee: namaStatusShopee,
          catatan: this.form.catatan,
          anggapSablonSelesai: Boolean(this.form.anggapSablonSelesai)
        };

        if (this.editingOrder) {
          await ZcpPesananService.updatePesanan(
            this.editingOrder.id,
            payload,
            this.editingOrder.sisiProgress
          );

          if (this.driveReady && this.form.removedFileIds.length > 0) {
            for (var i = 0; i < this.form.removedFileIds.length; i++) {
              try {
                await ZcpDriveService.deleteFile(this.form.removedFileIds[i]);
              } catch (driveErr) {
                // Abaikan kegagalan hapus file Drive
              }
            }
          }

          this.$emit('notify', {
            type: 'success',
            message: 'Pesanan "' + namaPemesan + '" berhasil diperbarui.'
          });
        } else {
          await ZcpPesananService.addPesanan(payload);
          this.$emit('notify', {
            type: 'success',
            message: 'Pesanan "' + namaPemesan + '" berhasil ditambahkan.'
          });
        }

        this.revokeAllStagedPreviews();
        this.modalOpen = false;
        this.$emit('refresh-orders');
      } catch (err) {
        this.formError = err && err.message ? err.message : 'Gagal menyimpan pesanan.';
      } finally {
        this.saving = false;
        this.uploadProgressText = '';
      }
    },
    onToggleAnggapSablonSelesai: async function (order) {
      if (this.isReadOnly || !order || this.togglingSablonMap[order.id]) return;
      var nextVal = !order.anggapSablonSelesai;
      this.togglingSablonMap[order.id] = true;
      try {
        await ZcpPesananService.toggleAnggapSablonSelesai(order.id, nextVal, order);
        this.$emit('notify', {
          type: nextVal ? 'success' : 'info',
          message: nextVal
            ? 'Semua sablon "' + order.namaPemesan + '" dianggap selesai (100% di Operasional).'
            : 'Mode anggap sablon selesai untuk "' + order.namaPemesan + '" dinonaktifkan.'
        });
        this.$emit('refresh-orders');
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal mengubah status anggap sablon selesai.'
        });
      } finally {
        this.togglingSablonMap[order.id] = false;
      }
    },
    onChangeOrderStatusShopee: async function (order, rawKey) {
      if (this.isReadOnly || !order || this.updatingStatusShopeeMap[order.id]) return;
      if (rawKey === '__snapshot__') return;

      var statusShopeeId = '';
      var namaStatusShopee = '';
      if (rawKey) {
        var found = this.statusShopeeList.find(function (st) {
          return st.id === rawKey;
        });
        if (!found) return;
        statusShopeeId = found.id;
        namaStatusShopee = found.namaStatus;
      }

      this.updatingStatusShopeeMap[order.id] = true;
      try {
        await ZcpPesananService.updateStatusShopee(
          order.id,
          {
            statusShopeeId: statusShopeeId,
            namaStatusShopee: namaStatusShopee
          },
          order
        );
        this.$emit('notify', {
          type: 'success',
          message: namaStatusShopee
            ? 'Status Shopee "' + order.namaPemesan + '" diubah ke "' + namaStatusShopee + '".'
            : 'Status Shopee "' + order.namaPemesan + '" dikosongkan.'
        });
        this.$emit('refresh-orders');
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal mengubah status pesanan Shopee.'
        });
      } finally {
        this.updatingStatusShopeeMap[order.id] = false;
      }
    },
    confirmDelete: function (order) {
      if (this.isReadOnly) return;
      var self = this;
      var hasFiles = Array.isArray(order.fileDesigns) && order.fileDesigns.length > 0;
      this.$emit('request-confirm', {
        title: 'Hapus Pesanan',
        message:
          'Hapus pesanan atas nama "' +
          order.namaPemesan +
          '" (' +
          order.namaProduk +
          ' - ' +
          order.jumlahProduk +
          ' pcs)?' +
          (hasFiles && this.driveReady ? ' File desain terkait di Google Drive juga akan dipindahkan ke Trash.' : ''),
        confirmText: 'Hapus Pesanan',
        variant: 'danger',
        onConfirm: async function () {
          await ZcpPesananService.deletePesanan(order.id, order.namaPemesan);
          if (hasFiles && self.driveReady) {
            for (var i = 0; i < order.fileDesigns.length; i++) {
              var fid = order.fileDesigns[i] && order.fileDesigns[i].fileId;
              if (fid) {
                try {
                  await ZcpDriveService.deleteFile(fid);
                } catch (e) {
                  // Best-effort cleanup
                }
              }
            }
          }
          self.$emit('notify', {
            type: 'success',
            message: 'Pesanan "' + order.namaPemesan + '" berhasil dihapus.'
          });
          self.$emit('refresh-orders');
        }
      });
    },
    getOrderGroups: function (pesananId) {
      if (!pesananId || !Array.isArray(this.groupSablonList)) return [];
      return this.groupSablonList.filter(function (g) {
        return Array.isArray(g.pesananIds) && g.pesananIds.indexOf(pesananId) !== -1;
      });
    },
    openGroupModal: function (order) {
      if (this.isReadOnly || !order) return;
      this.groupModalOrder = order;
      this.groupModalSelectedIds = this.getOrderGroups(order.id).map(function (g) {
        return g.id;
      });
      this.newGroupName = '';
      this.newGroupCatatan = '';
      this.groupModalError = '';
      this.savingGroupModal = false;
    },
    closeGroupModal: function () {
      if (this.savingGroupModal) return;
      this.groupModalOrder = null;
    },
    toggleGroupSelection: function (groupId) {
      if (this.savingGroupModal) return;
      var idx = this.groupModalSelectedIds.indexOf(groupId);
      if (idx === -1) {
        this.groupModalSelectedIds.push(groupId);
      } else {
        this.groupModalSelectedIds.splice(idx, 1);
      }
    },
    createNewGroupFromModal: async function () {
      if (!this.groupModalOrder || this.savingGroupModal) return;
      this.groupModalError = '';
      var cleanName = this.newGroupName.trim();
      if (!cleanName) {
        this.groupModalError = 'Nama group baru wajib diisi.';
        return;
      }
      var duplicate = (this.groupSablonList || []).some(function (g) {
        return (g.namaGroup || '').trim().toLowerCase() === cleanName.toLowerCase();
      });
      if (duplicate) {
        this.groupModalError = 'Group sablon "' + cleanName + '" sudah ada. Silakan centang dari daftar di atas.';
        return;
      }

      this.savingGroupModal = true;
      try {
        var res = await ZcpMasterService.addGroupSablon({
          namaGroup: cleanName,
          pesananIds: [this.groupModalOrder.id],
          catatan: this.newGroupCatatan.trim()
        });
        if (res && res.id && this.groupModalSelectedIds.indexOf(res.id) === -1) {
          this.groupModalSelectedIds.push(res.id);
        }
        this.newGroupName = '';
        this.newGroupCatatan = '';
        this.$emit('refresh-group-sablon');
        this.$emit('notify', {
          type: 'success',
          message:
            'Group "' +
            cleanName +
            '" dibuat dan pesanan "' +
            this.groupModalOrder.namaPemesan +
            '" langsung dimasukkan.'
        });
      } catch (err) {
        this.groupModalError = (err && err.message) || 'Gagal membuat group baru.';
      } finally {
        this.savingGroupModal = false;
      }
    },
    saveOrderGroupMembership: async function () {
      if (!this.groupModalOrder || this.savingGroupModal) return;
      this.groupModalError = '';
      this.savingGroupModal = true;
      try {
        await ZcpMasterService.setPesananMembershipInGroups(
          this.groupModalOrder.id,
          this.groupModalSelectedIds,
          this.groupSablonList
        );
        this.$emit('refresh-group-sablon');
        this.$emit('notify', {
          type: 'success',
          message:
            'Pengaturan group untuk pesanan "' +
            this.groupModalOrder.namaPemesan +
            '" disimpan.'
        });
        this.groupModalOrder = null;
      } catch (err) {
        this.groupModalError = (err && err.message) || 'Gagal menyimpan pengaturan group.';
      } finally {
        this.savingGroupModal = false;
      }
    }
  }
};
</script>
