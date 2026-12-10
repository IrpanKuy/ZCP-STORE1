<template>
<div>
  <!-- 4 Kartu KPI Keuangan Shopee -->
  <div class="kpi-grid kpi-grid-4">
    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Omzet Bruto Shopee</div>
          <div class="kpi-value" style="font-size: 21px;">{{ formatRupiah(summaryMetrics.totalGrossSales) }}</div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">storefront</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        {{ summaryMetrics.validOrderCount }} pesanan aktif/selesai &bull; {{ summaryMetrics.totalPcs.toLocaleString('id-ID') }} pcs
      </div>
    </div>

    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Total Potongan Shopee</div>
          <div class="kpi-value" style="font-size: 21px; color: var(--accent-danger);">
            -{{ formatRupiah(summaryMetrics.totalShopeeDeductions) }}
          </div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">receipt_long</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        Rata-rata {{ summaryMetrics.avgDeductionPercent }}% dari omzet bruto
      </div>
    </div>

    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Total HPP / Modal Produk</div>
          <div class="kpi-value" style="font-size: 21px;">{{ formatRupiah(summaryMetrics.totalHppAndExtra) }}</div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">inventory_2</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        <span v-if="summaryMetrics.missingHppCount > 0" style="color: var(--accent-warning); font-weight: 600;">
          {{ summaryMetrics.missingHppCount }} pesanan belum ada HPP
        </span>
        <span v-else>Semua pesanan memiliki HPP dari Master</span>
      </div>
    </div>

    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Total Profit Bersih</div>
          <div
            class="kpi-value"
            style="font-size: 21px;"
            :style="{ color: summaryMetrics.totalProfit >= 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }"
          >
            {{ formatRupiah(summaryMetrics.totalProfit) }}
          </div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">trending_up</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        Dana Cair {{ formatRupiah(summaryMetrics.totalEscrow) }} &bull; Margin {{ summaryMetrics.avgMarginPercent }}%
      </div>
    </div>
  </div>

  <!-- Bar Filter Waktu (Harian / Mingguan / Bulanan / Rentang / Semua) -->
  <div class="card borongan-time-bar">
    <div class="borongan-time-top">
      <div class="time-mode-pills" role="group" aria-label="Filter waktu profit Shopee">
        <button
          type="button"
          class="time-pill"
          :class="{ active: timeFilterMode === 'all' }"
          @click="timeFilterMode = 'all'"
        >
          Semua Waktu
        </button>
        <button
          type="button"
          class="time-pill"
          :class="{ active: timeFilterMode === 'day' }"
          @click="timeFilterMode = 'day'"
        >
          Harian
        </button>
        <button
          type="button"
          class="time-pill"
          :class="{ active: timeFilterMode === 'week' }"
          @click="timeFilterMode = 'week'"
        >
          Mingguan
        </button>
        <button
          type="button"
          class="time-pill"
          :class="{ active: timeFilterMode === 'month' }"
          @click="timeFilterMode = 'month'"
        >
          Bulanan
        </button>
        <button
          type="button"
          class="time-pill"
          :class="{ active: timeFilterMode === 'range' }"
          @click="timeFilterMode = 'range'"
        >
          Rentang Tanggal
        </button>
      </div>

      <div v-if="timeFilterMode !== 'all'" class="borongan-time-inputs">
        <input
          v-if="timeFilterMode === 'day'"
          v-model="filterDay"
          type="date"
          class="form-control"
          aria-label="Pilih tanggal"
        />
        <input
          v-else-if="timeFilterMode === 'week'"
          v-model="filterWeek"
          type="week"
          class="form-control"
          aria-label="Pilih minggu"
        />
        <input
          v-else-if="timeFilterMode === 'month'"
          v-model="filterMonth"
          type="month"
          class="form-control"
          aria-label="Pilih bulan"
        />
        <template v-else-if="timeFilterMode === 'range'">
          <input v-model="filterRangeStart" type="date" class="form-control" aria-label="Tanggal mulai" />
          <span style="color: var(--text-muted); font-size: 13px;">s/d</span>
          <input v-model="filterRangeEnd" type="date" class="form-control" aria-label="Tanggal akhir" />
        </template>
      </div>
    </div>

    <div class="form-hint" style="margin-top: 8px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
      <span>
        Periode aktif: <strong>{{ activeTimeLabel }}</strong> &bull;
        Rumus: <code>Profit = Dana Cair Bersih Shopee (Escrow) - HPP Produk - Biaya Tambahan</code>
      </span>
      <span v-if="shopeeSyncState && shopeeSyncState.lastSyncSummary">
        Sync terakhir: {{ shopeeSyncState.lastSyncSummary }}
      </span>
    </div>
  </div>

  <!-- Tabel Rincian Profit per Pesanan Shopee -->
  <div class="card">
    <div class="panel-toolbar">
      <div class="panel-heading">
        <h2>Laporan Total Profit Shopee</h2>
        <p>Otomatis terhitung dari potongan Shopee API (komisi, layanan, transaksi, voucher, affiliate) dikurangi HPP Master Produk.</p>
      </div>

      <div class="panel-actions">
        <div class="search-box">
          <span class="material-symbols-rounded input-icon">search</span>
          <input
            v-model="searchQuery"
            type="text"
            class="form-control"
            placeholder="Cari Order SN, pemesan, produk..."
            aria-label="Cari pesanan Shopee"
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

        <select v-model="escrowFilter" class="filter-select" aria-label="Filter status escrow">
          <option value="">Semua Status Dana</option>
          <option value="final">Escrow Final (Selesai)</option>
          <option value="estimated">Escrow Estimasi</option>
          <option value="missing_hpp">Belum Ada HPP</option>
          <option value="cancelled">Dibatalkan</option>
        </select>

        <button
          type="button"
          class="btn btn-secondary"
          :disabled="recalculatingHpp || syncingShopee || refreshingEscrow"
          title="Hitung ulang profit pesanan yang tampil menggunakan HPP terbaru di Master Produk"
          @click="handleRecalculateHpp"
        >
          <span v-if="recalculatingHpp" class="spinner spinner-sm"></span>
          <span v-else class="material-symbols-rounded" style="font-size: 18px;">calculate</span>
          <span>{{ recalculatingHpp ? 'Menghitung...' : 'Hitung Ulang HPP' }}</span>
        </button>

        <button
          type="button"
          class="btn btn-secondary"
          :disabled="refreshingEscrow || syncingShopee || recalculatingHpp"
          title="Tarik ulang rincian potongan Shopee terbaru untuk pesanan berstatus Estimasi"
          @click="handleRefreshEscrow"
        >
          <span v-if="refreshingEscrow" class="spinner spinner-sm"></span>
          <span v-else class="material-symbols-rounded" style="font-size: 18px;">currency_exchange</span>
          <span>{{ refreshingEscrow ? 'Memuat...' : 'Refresh Escrow' }}</span>
        </button>

        <button
          type="button"
          class="btn btn-primary"
          :disabled="syncingShopee || refreshingEscrow || recalculatingHpp"
          @click="$emit('sync-shopee')"
        >
          <span v-if="syncingShopee" class="spinner spinner-sm"></span>
          <span v-else class="material-symbols-rounded" style="font-size: 18px;">sync</span>
          <span>{{ syncingShopee ? 'Menyinkronkan...' : 'Sync Shopee' }}</span>
        </button>
      </div>
    </div>

    <div v-if="loading" class="empty-state">
      <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
      <p>Memuat data pesanan &amp; profit Shopee...</p>
    </div>

    <div v-else-if="!filteredOrders.length" class="empty-state">
      <div class="empty-state-icon">
        <span class="material-symbols-rounded">trending_up</span>
      </div>
      <h3>Belum ada data profit pesanan Shopee</h3>
      <p>
        Pastikan kredensial Shopee sudah terhubung di menu Pengaturan, lalu klik <strong>Sync Shopee</strong> untuk menarik pesanan dan potongan biaya secara otomatis.
      </p>
      <div class="action-group" style="justify-content: center;">
        <button
          type="button"
          class="btn btn-secondary"
          @click="$emit('go-settings')"
        >
          Buka Pengaturan Shopee
        </button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="syncingShopee"
          @click="$emit('sync-shopee')"
        >
          Sync Shopee Sekarang
        </button>
      </div>
    </div>

    <div v-else class="table-container">
      <table class="data-table responsive-table">
        <thead>
          <tr>
            <th class="col-no">No</th>
            <th>Order SN &amp; Tanggal</th>
            <th>Pemesan &amp; Produk</th>
            <th>Status &amp; Dana</th>
            <th>Omzet Bruto</th>
            <th>Potongan Shopee</th>
            <th>Dana Cair</th>
            <th>HPP + Tambahan</th>
            <th>Total Profit</th>
            <th class="col-actions">Aksi</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(order, index) in paginatedOrders" :key="order.id">
            <td class="col-no" data-label="No">
              {{ (localPageSize === 'all' ? 0 : (currentPage - 1) * Number(localPageSize)) + index + 1 }}
            </td>
            <td data-label="Order SN & Tanggal">
              <div style="font-weight: 700; font-size: 13px;">{{ order.shopeeOrderSn || '-' }}</div>
              <div class="form-hint" style="margin-top: 2px;">{{ formatOrderDateTime(order) }}</div>
            </td>
            <td data-label="Pemesan & Produk">
              <div style="font-weight: 600;">{{ order.namaPemesan }}</div>
              <div
                v-for="(it, idx) in getOrderProdukItems(order)"
                :key="it.itemId || idx"
                class="form-hint"
                style="margin-top: 2px;"
              >
                {{ it.namaProduk }}
                <template v-if="it.namaTemplateSisi">({{ it.namaTemplateSisi }})</template>
                &times; {{ it.jumlahProduk }} pcs
              </div>
            </td>
            <td data-label="Status & Dana">
              <div style="display: flex; flex-direction: column; gap: 4px; align-items: flex-start;">
                <span class="shopee-status-badge">
                  {{ order.namaStatusShopee || order.shopeeOrderStatus || 'Shopee' }}
                </span>
                <span
                  class="status-badge"
                  :class="getEscrowBadgeClass(order)"
                  style="font-size: 11px;"
                >
                  {{ getEscrowStatusLabel(order) }}
                </span>
              </div>
            </td>
            <td data-label="Omzet Bruto" style="white-space: nowrap; font-weight: 600;">
              {{ formatRupiah(getFin(order).grossSales) }}
            </td>
            <td data-label="Potongan Shopee" style="white-space: nowrap; color: var(--accent-danger); font-weight: 600;">
              -{{ formatRupiah(getFin(order).totalShopeeDeductions) }}
            </td>
            <td data-label="Dana Cair" style="white-space: nowrap; font-weight: 700;">
              {{ formatRupiah(getFin(order).escrowAmount) }}
            </td>
            <td data-label="HPP + Tambahan" style="white-space: nowrap;">
              <div>{{ formatRupiah(getTotalCost(order)) }}</div>
              <div v-if="getProfit(order).hasMissingHpp" style="color: var(--accent-warning); font-size: 11px; font-weight: 600;">
                HPP belum diisi
              </div>
            </td>
            <td data-label="Total Profit" style="white-space: nowrap;">
              <div
                style="font-weight: 800; font-size: 13.5px;"
                :style="{ color: getProfit(order).totalProfit >= 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }"
              >
                {{ formatRupiah(getProfit(order).totalProfit) }}
              </div>
              <div class="form-hint" style="margin-top: 1px;">
                Margin {{ getProfit(order).marginPercent }}%
              </div>
            </td>
            <td class="col-actions" data-label="Aksi">
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                @click="openDetailModal(order)"
              >
                <span class="material-symbols-rounded" style="font-size: 16px;">receipt_long</span>
                <span>Rincian</span>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <table-pagination
      v-if="!loading && filteredOrders.length"
      :total-items="filteredOrders.length"
      :current-page="currentPage"
      :page-size="localPageSize"
      @update:current-page="currentPage = $event"
      @update:page-size="localPageSize = $event"
    ></table-pagination>
  </div>

  <!-- Modal Rincian Potongan Shopee & Edit Biaya Tambahan -->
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
          <h3 class="modal-title">Rincian Potongan &amp; Profit — {{ detailOrder.shopeeOrderSn }}</h3>
          <p class="modal-subtitle">
            {{ detailOrder.namaPemesan }} &bull; {{ detailOrder.namaStatusShopee || detailOrder.shopeeOrderStatus }}
          </p>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          :disabled="savingBiaya"
          aria-label="Tutup rincian"
          @click="closeDetailModal"
        >
          <span class="material-symbols-rounded">close</span>
        </button>
      </div>

      <div class="modal-body">
        <div class="fee-breakdown-list">
          <div class="fee-row">
            <span>Harga Asli Produk</span>
            <strong>{{ formatRupiah(getFin(detailOrder).originalPrice) }}</strong>
          </div>
          <div v-if="getFin(detailOrder).sellerDiscount > 0" class="fee-row is-deduction">
            <span>Diskon Penjual</span>
            <span>-{{ formatRupiah(getFin(detailOrder).sellerDiscount) }}</span>
          </div>
          <div class="fee-row is-subtotal">
            <span>Omzet Bruto Produk</span>
            <strong>{{ formatRupiah(getFin(detailOrder).grossSales) }}</strong>
          </div>

          <div class="fee-row is-deduction">
            <span>Biaya Komisi / Admin Shopee</span>
            <span>-{{ formatRupiah(getFin(detailOrder).commissionFee) }}</span>
          </div>
          <div class="fee-row is-deduction">
            <span>Biaya Layanan (Gratis Ongkir XTRA / Cashback)</span>
            <span>-{{ formatRupiah(getFin(detailOrder).serviceFee) }}</span>
          </div>
          <div class="fee-row is-deduction">
            <span>Biaya Transaksi</span>
            <span>-{{ formatRupiah(getFin(detailOrder).sellerTransactionFee) }}</span>
          </div>
          <div class="fee-row is-deduction">
            <span>Biaya Proses Pesanan</span>
            <span>-{{ formatRupiah(getFin(detailOrder).orderProcessingFee) }}</span>
          </div>
          <div v-if="getFin(detailOrder).voucherFromSeller > 0" class="fee-row is-deduction">
            <span>Voucher Ditanggung Penjual</span>
            <span>-{{ formatRupiah(getFin(detailOrder).voucherFromSeller) }}</span>
          </div>
          <div v-if="getFin(detailOrder).amsCommissionFee > 0" class="fee-row is-deduction">
            <span>Komisi Shopee Affiliate (AMS)</span>
            <span>-{{ formatRupiah(getFin(detailOrder).amsCommissionFee) }}</span>
          </div>
          <div v-if="getFin(detailOrder).shippingAdjustment > 0" class="fee-row is-deduction">
            <span>Selisih Ongkir / Pengembalian</span>
            <span>-{{ formatRupiah(getFin(detailOrder).shippingAdjustment) }}</span>
          </div>
          <div v-if="getFin(detailOrder).otherShopeeFees !== 0" class="fee-row is-deduction">
            <span>Penyesuaian / Potongan Lainnya</span>
            <span>
              {{ getFin(detailOrder).otherShopeeFees > 0 ? '-' : '+' }}{{ formatRupiah(Math.abs(getFin(detailOrder).otherShopeeFees)) }}
            </span>
          </div>

          <div class="fee-row is-subtotal">
            <span>Total Potongan Shopee</span>
            <strong style="color: var(--accent-danger);">-{{ formatRupiah(getFin(detailOrder).totalShopeeDeductions) }}</strong>
          </div>
          <div class="fee-row is-subtotal">
            <span>Dana Cair Bersih Shopee ({{ getEscrowStatusLabel(detailOrder) }})</span>
            <strong>{{ formatRupiah(getFin(detailOrder).escrowAmount) }}</strong>
          </div>
        </div>

        <div style="margin-top: 16px;">
          <div class="form-label" style="margin-bottom: 6px;">Rincian HPP Produk</div>
          <div class="fee-breakdown-list">
            <div
              v-for="(it, idx) in getOrderProdukItems(detailOrder)"
              :key="it.itemId || idx"
              class="fee-row"
            >
              <span>
                {{ it.namaProduk }}
                <template v-if="it.namaTemplateSisi">({{ it.namaTemplateSisi }})</template>
                &times; {{ it.jumlahProduk }} pcs
                (@ {{ formatRupiah(it.hppPerPcs || 0) }})
              </span>
              <strong>-{{ formatRupiah((Number(it.jumlahProduk) || 0) * (Number(it.hppPerPcs) || 0)) }}</strong>
            </div>
          </div>
        </div>

        <div class="form-group" style="margin-top: 16px; margin-bottom: 0;">
          <label class="form-label" for="profit-biaya-tambahan">
            Biaya Tambahan Opsional (Packing / Lakban / Lainnya)
          </label>
          <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
            <div class="input-prefix-wrap" style="flex: 1; min-width: 200px;">
              <span class="input-prefix-label">Rp</span>
              <input
                id="profit-biaya-tambahan"
                v-model.number="modalBiayaTambahan"
                type="number"
                min="0"
                step="100"
                class="form-control"
                :disabled="savingBiaya"
              />
            </div>
            <button
              type="button"
              class="btn btn-primary"
              :disabled="savingBiaya"
              @click="saveBiayaTambahan"
            >
              <span v-if="savingBiaya" class="spinner spinner-sm"></span>
              <span>{{ savingBiaya ? 'Menyimpan...' : 'Simpan Biaya Tambahan' }}</span>
            </button>
          </div>
        </div>

        <div class="fee-breakdown-list" style="margin-top: 14px;">
          <div class="fee-row is-total">
            <span>Estimasi Total Profit Bersih</span>
            <strong
              :style="{ color: previewModalProfit >= 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }"
            >
              {{ formatRupiah(previewModalProfit) }}
            </strong>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="savingBiaya"
          @click="$emit('go-master')"
        >
          Atur HPP di Master Produk
        </button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="savingBiaya"
          @click="closeDetailModal"
        >
          Tutup
        </button>
      </div>
    </div>
  </div>
</div>
</template>

<script>
import TablePagination from './TablePagination.vue';
import { ZcpPesananService } from '../services/pesananService.js';
import { ZcpShopeeSyncService } from '../services/shopeeSyncService.js';

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toLocalYmd(date) {
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
}

function getCurrentIsoWeek() {
  var d = new Date();
  var target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  var dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  var yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  var weekNo = Math.ceil(((target - yearStart) / 86400000 + 1) / 7);
  return target.getUTCFullYear() + '-W' + pad2(weekNo);
}

function getIsoWeekBounds(weekStr) {
  var m = String(weekStr || '').match(/^(\d{4})-W(\d{2})$/);
  if (!m) return null;
  var year = parseInt(m[1], 10);
  var week = parseInt(m[2], 10);
  var jan4 = new Date(year, 0, 4);
  var day = jan4.getDay() || 7;
  var monday1 = new Date(year, 0, 4 - (day - 1));
  var start = new Date(monday1.getFullYear(), monday1.getMonth(), monday1.getDate() + (week - 1) * 7);
  var end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
  return { startMs: start.getTime(), endMs: end.getTime() };
}

export default {
  name: 'ProfitShopeeView',
  components: {
    TablePagination: TablePagination
  },
  props: {
    ordersList: {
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
    loading: { type: Boolean, default: false },
    syncingShopee: { type: Boolean, default: false },
    shopeeSyncState: {
      type: Object,
      default: null
    },
    defaultPageSize: {
      type: [Number, String],
      default: 10
    }
  },
  emits: ['notify', 'sync-shopee', 'orders-updated', 'go-master', 'go-settings'],
  data: function () {
    var today = new Date();
    var todayYmd = toLocalYmd(today);
    return {
      timeFilterMode: 'all',
      filterDay: todayYmd,
      filterWeek: getCurrentIsoWeek(),
      filterMonth: today.getFullYear() + '-' + pad2(today.getMonth() + 1),
      filterRangeStart: todayYmd,
      filterRangeEnd: todayYmd,
      searchQuery: '',
      escrowFilter: '',
      currentPage: 1,
      localPageSize: this.defaultPageSize,
      refreshingEscrow: false,
      recalculatingHpp: false,
      detailOrder: null,
      modalBiayaTambahan: 0,
      savingBiaya: false
    };
  },
  watch: {
    defaultPageSize: function (val) {
      this.localPageSize = val;
      this.currentPage = 1;
    },
    timeFilterMode: function () {
      this.currentPage = 1;
    },
    searchQuery: function () {
      this.currentPage = 1;
    },
    escrowFilter: function () {
      this.currentPage = 1;
    }
  },
  computed: {
    activeTimeBounds: function () {
      if (this.timeFilterMode === 'all') return null;
      if (this.timeFilterMode === 'day' && this.filterDay) {
        var dp = this.filterDay.split('-');
        if (dp.length === 3) {
          var s = new Date(Number(dp[0]), Number(dp[1]) - 1, Number(dp[2]), 0, 0, 0, 0);
          var e = new Date(Number(dp[0]), Number(dp[1]) - 1, Number(dp[2]), 23, 59, 59, 999);
          return { startMs: s.getTime(), endMs: e.getTime() };
        }
      }
      if (this.timeFilterMode === 'week' && this.filterWeek) {
        return getIsoWeekBounds(this.filterWeek);
      }
      if (this.timeFilterMode === 'month' && this.filterMonth) {
        var mp = this.filterMonth.split('-');
        if (mp.length === 2) {
          var ms = new Date(Number(mp[0]), Number(mp[1]) - 1, 1, 0, 0, 0, 0);
          var me = new Date(Number(mp[0]), Number(mp[1]), 0, 23, 59, 59, 999);
          return { startMs: ms.getTime(), endMs: me.getTime() };
        }
      }
      if (this.timeFilterMode === 'range') {
        var startMs = null;
        var endMs = null;
        if (this.filterRangeStart) {
          var rs = this.filterRangeStart.split('-');
          startMs = new Date(Number(rs[0]), Number(rs[1]) - 1, Number(rs[2]), 0, 0, 0, 0).getTime();
        }
        if (this.filterRangeEnd) {
          var re = this.filterRangeEnd.split('-');
          endMs = new Date(Number(re[0]), Number(re[1]) - 1, Number(re[2]), 23, 59, 59, 999).getTime();
        }
        if (startMs !== null || endMs !== null) {
          return { startMs: startMs, endMs: endMs };
        }
      }
      return null;
    },
    activeTimeLabel: function () {
      if (this.timeFilterMode === 'all') return 'Semua Waktu';
      if (this.timeFilterMode === 'day') return 'Tanggal ' + (this.filterDay || '-');
      if (this.timeFilterMode === 'week') return 'Minggu ' + (this.filterWeek || '-');
      if (this.timeFilterMode === 'month') return 'Bulan ' + (this.filterMonth || '-');
      return (this.filterRangeStart || '...') + ' s/d ' + (this.filterRangeEnd || '...');
    },
    filteredOrders: function () {
      var self = this;
      var bounds = this.activeTimeBounds;
      var q = this.searchQuery.trim().toLowerCase();
      var ef = this.escrowFilter;

      return (this.ordersList || []).filter(function (order) {
        if (!order || !order.shopeeOrderSn) return false;
        if (bounds) {
          var tsMs = self.getOrderTimestampMs(order);
          if (bounds.startMs !== null && tsMs < bounds.startMs) return false;
          if (bounds.endMs !== null && tsMs > bounds.endMs) return false;
        }
        var fin = self.getFin(order);
        var prof = self.getProfit(order);
        if (ef === 'final' && fin.escrowStatus !== 'final') return false;
        if (ef === 'estimated' && fin.escrowStatus !== 'estimated' && fin.escrowStatus !== 'unavailable') {
          return false;
        }
        if (ef === 'missing_hpp' && !prof.hasMissingHpp) return false;
        if (ef === 'cancelled' && fin.escrowStatus !== 'cancelled') return false;

        if (!q) return true;
        var matchSn = (order.shopeeOrderSn || '').toLowerCase().indexOf(q) !== -1;
        var matchBuyer = (order.namaPemesan || '').toLowerCase().indexOf(q) !== -1;
        var matchProd = (order.namaProduk || '').toLowerCase().indexOf(q) !== -1;
        var matchTpl = (order.namaTemplateSisi || '').toLowerCase().indexOf(q) !== -1;
        return matchSn || matchBuyer || matchProd || matchTpl;
      });
    },
    paginatedOrders: function () {
      if (this.localPageSize === 'all') return this.filteredOrders;
      var size = Number(this.localPageSize) || 10;
      var start = (this.currentPage - 1) * size;
      return this.filteredOrders.slice(start, start + size);
    },
    summaryMetrics: function () {
      var totalGrossSales = 0;
      var totalShopeeDeductions = 0;
      var totalEscrow = 0;
      var totalHppAndExtra = 0;
      var totalProfit = 0;
      var validOrderCount = 0;
      var totalPcs = 0;
      var missingHppCount = 0;

      var self = this;
      this.filteredOrders.forEach(function (order) {
        var fin = self.getFin(order);
        var prof = self.getProfit(order);
        if (fin.escrowStatus === 'cancelled') return;

        validOrderCount += 1;
        totalPcs += ZcpPesananService.getOrderTotalQty(order);
        totalGrossSales += Number(fin.grossSales) || 0;
        totalShopeeDeductions += Number(fin.totalShopeeDeductions) || 0;
        totalEscrow += Number(fin.escrowAmount) || 0;
        totalHppAndExtra += (Number(prof.totalHpp) || 0) + (Number(prof.biayaTambahan) || 0);
        totalProfit += Number(prof.totalProfit) || 0;
        if (prof.hasMissingHpp) missingHppCount += 1;
      });

      var avgDeductionPercent =
        totalGrossSales > 0 ? Math.round((totalShopeeDeductions / totalGrossSales) * 1000) / 10 : 0;
      var avgMarginPercent =
        totalGrossSales > 0 ? Math.round((totalProfit / totalGrossSales) * 1000) / 10 : 0;

      return {
        totalGrossSales: Math.round(totalGrossSales),
        totalShopeeDeductions: Math.round(totalShopeeDeductions),
        totalEscrow: Math.round(totalEscrow),
        totalHppAndExtra: Math.round(totalHppAndExtra),
        totalProfit: Math.round(totalProfit),
        validOrderCount: validOrderCount,
        totalPcs: totalPcs,
        missingHppCount: missingHppCount,
        avgDeductionPercent: avgDeductionPercent,
        avgMarginPercent: avgMarginPercent
      };
    },
    previewModalProfit: function () {
      if (!this.detailOrder) return 0;
      var fin = this.getFin(this.detailOrder);
      var prof = this.getProfit(this.detailOrder);
      var extra = Math.max(0, Math.round(Number(this.modalBiayaTambahan) || 0));
      return Math.round((Number(fin.escrowAmount) || 0) - (Number(prof.totalHpp) || 0) - extra);
    }
  },
  methods: {
    formatRupiah: function (val) {
      return 'Rp ' + Math.round(Number(val) || 0).toLocaleString('id-ID');
    },
    getOrderTimestampMs: function (order) {
      if (order && order.shopeeCreateTime) {
        return Number(order.shopeeCreateTime) * 1000;
      }
      return ZcpPesananService.getTimestampMs(order && order.createdAt);
    },
    formatOrderDateTime: function (order) {
      var ms = this.getOrderTimestampMs(order);
      if (!ms) return '-';
      return new Date(ms).toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    },
    getOrderProdukItems: function (order) {
      return ZcpPesananService.getOrderProdukItems(order);
    },
    getFin: function (order) {
      return (
        (order && order.shopeeFinancial) || {
          escrowStatus: 'unavailable',
          grossSales: 0,
          originalPrice: 0,
          sellerDiscount: 0,
          voucherFromSeller: 0,
          commissionFee: 0,
          serviceFee: 0,
          sellerTransactionFee: 0,
          orderProcessingFee: 0,
          amsCommissionFee: 0,
          shippingAdjustment: 0,
          otherShopeeFees: 0,
          totalShopeeDeductions: 0,
          escrowAmount: 0
        }
      );
    },
    getProfit: function (order) {
      return (
        (order && order.profitSummary) || {
          pendapatanBersihShopee: 0,
          totalHpp: 0,
          biayaTambahan: 0,
          totalProfit: 0,
          marginPercent: 0,
          hasMissingHpp: true
        }
      );
    },
    getTotalCost: function (order) {
      var p = this.getProfit(order);
      return (Number(p.totalHpp) || 0) + (Number(p.biayaTambahan) || 0);
    },
    getEscrowStatusLabel: function (order) {
      var s = this.getFin(order).escrowStatus;
      if (s === 'final') return 'Escrow Final';
      if (s === 'estimated') return 'Estimasi Shopee';
      if (s === 'cancelled') return 'Dibatalkan';
      return 'Menunggu Escrow';
    },
    getEscrowBadgeClass: function (order) {
      var s = this.getFin(order).escrowStatus;
      if (s === 'final') return 'done';
      if (s === 'cancelled') return 'neutral';
      return 'active';
    },
    openDetailModal: function (order) {
      this.detailOrder = order;
      this.modalBiayaTambahan = Number(this.getProfit(order).biayaTambahan) || 0;
    },
    closeDetailModal: function () {
      if (this.savingBiaya) return;
      this.detailOrder = null;
    },
    saveBiayaTambahan: async function () {
      if (!this.detailOrder || this.savingBiaya) return;
      this.savingBiaya = true;
      try {
        var fin = this.getFin(this.detailOrder);
        var prof = this.getProfit(this.detailOrder);
        var extra = Math.max(0, Math.round(Number(this.modalBiayaTambahan) || 0));
        var totalProfit = Math.round((Number(fin.escrowAmount) || 0) - (Number(prof.totalHpp) || 0) - extra);
        var marginPercent =
          fin.grossSales > 0 ? Math.round((totalProfit / fin.grossSales) * 1000) / 10 : 0;

        var nextProfit = Object.assign({}, prof, {
          biayaTambahan: extra,
          totalProfit: totalProfit,
          marginPercent: marginPercent
        });

        await ZcpPesananService.updateOrderBiayaTambahanAndProfit(
          this.detailOrder.id,
          extra,
          nextProfit,
          this.detailOrder.shopeeOrderSn || this.detailOrder.namaPemesan
        );

        this.detailOrder.profitSummary = nextProfit;
        this.$emit('orders-updated');
        this.$emit('notify', {
          type: 'success',
          message: 'Biaya tambahan & Total Profit berhasil diperbarui.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal menyimpan biaya tambahan.'
        });
      } finally {
        this.savingBiaya = false;
      }
    },
    handleRefreshEscrow: async function () {
      if (this.refreshingEscrow) return;
      var targets = this.filteredOrders.filter(function (o) {
        var fin = (o && o.shopeeFinancial) || {};
        return fin.escrowStatus !== 'cancelled';
      });
      if (!targets.length) {
        this.$emit('notify', {
          type: 'info',
          message: 'Tidak ada pesanan valid untuk diperbarui escrow-nya.'
        });
        return;
      }
      this.refreshingEscrow = true;
      try {
        var res = await ZcpShopeeSyncService.refreshEscrowForOrders(targets, this.produkList);
        this.$emit('orders-updated');
        this.$emit('notify', {
          type: 'success',
          message: 'Rincian escrow Shopee diperbarui untuk ' + res.updatedCount + ' pesanan.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal mengambil rincian escrow Shopee.'
        });
      } finally {
        this.refreshingEscrow = false;
      }
    },
    handleRecalculateHpp: async function () {
      if (this.recalculatingHpp) return;
      if (!this.filteredOrders.length) return;
      this.recalculatingHpp = true;
      try {
        var res = await ZcpShopeeSyncService.recalculateAllOrdersProfitFromMaster(
          this.filteredOrders,
          this.produkList
        );
        this.$emit('orders-updated');
        this.$emit('notify', {
          type: 'success',
          message: 'Total Profit berhasil dihitung ulang untuk ' + res.updatedCount + ' pesanan.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal menghitung ulang profit dari HPP Master.'
        });
      } finally {
        this.recalculatingHpp = false;
      }
    }
  }
};
</script>
