<template>
<div>
  <div class="kpi-grid kpi-grid-4">
    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Total Produk</div>
          <div class="kpi-value">{{ produkTotalCount }}</div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">checkroom</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        <span class="kpi-highlight">{{ kategoriTotalCount }} kategori</span> produk terdaftar
      </div>
    </div>

    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Template Sisi</div>
          <div class="kpi-value">{{ totalTemplateCount }}</div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">layers</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        {{
          produkTotalCount > produkList.length
            ? 'Varian pada ' + produkList.length + ' produk halaman ini'
            : 'Template sisi siap dipilih pada pesanan'
        }}
      </div>
    </div>

    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Total Expedisi</div>
          <div class="kpi-value">{{ expedisiTotalCount }}</div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">local_shipping</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        <span class="kpi-highlight">Siap pakai</span> untuk pengiriman order
      </div>
    </div>

    <div class="kpi-card">
      <div class="kpi-top">
        <div>
          <div class="kpi-label">Asal Pesanan</div>
          <div class="kpi-value">{{ asalPesananTotalCount }}</div>
        </div>
        <div class="kpi-icon-box">
          <span class="material-symbols-rounded">storefront</span>
        </div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-footer">
        Saluran masuk pesanan (Offline/Marketplace)
      </div>
    </div>
  </div>

  <div class="tabs-bar" role="tablist" aria-label="Kategori Master Data">
    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'produk'"
      class="tab-btn"
      :class="{ active: activeTab === 'produk' }"
      @click="activeTab = 'produk'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">checkroom</span>
      <span>Master Produk</span>
      <span class="tab-count">{{ produkTotalCount }}</span>
    </button>

    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'kategori-produk'"
      class="tab-btn"
      :class="{ active: activeTab === 'kategori-produk' }"
      @click="activeTab = 'kategori-produk'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">category</span>
      <span>Master Kategori Produk</span>
      <span class="tab-count">{{ kategoriTotalCount }}</span>
    </button>

    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'expedisi'"
      class="tab-btn"
      :class="{ active: activeTab === 'expedisi' }"
      @click="activeTab = 'expedisi'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">local_shipping</span>
      <span>Master Expedisi</span>
      <span class="tab-count">{{ expedisiTotalCount }}</span>
    </button>

    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'asal-pesanan'"
      class="tab-btn"
      :class="{ active: activeTab === 'asal-pesanan' }"
      @click="activeTab = 'asal-pesanan'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">storefront</span>
      <span>Master Asal Pesanan</span>
      <span class="tab-count">{{ asalPesananTotalCount }}</span>
    </button>

    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'status-shopee'"
      class="tab-btn"
      :class="{ active: activeTab === 'status-shopee' }"
      @click="activeTab = 'status-shopee'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">local_mall</span>
      <span>Status Pesanan Shopee</span>
      <span class="tab-count">{{ statusShopeeTotalCount }}</span>
    </button>

    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'group-sablon'"
      class="tab-btn"
      :class="{ active: activeTab === 'group-sablon' }"
      @click="activeTab = 'group-sablon'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">workspaces</span>
      <span>Group Sablon</span>
      <span class="tab-count">{{ groupSablonTotalCount }}</span>
    </button>

    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'helper'"
      class="tab-btn"
      :class="{ active: activeTab === 'helper' }"
      @click="activeTab = 'helper'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">support_agent</span>
      <span>Master Helper</span>
      <span class="tab-count">{{ helperTotalCount }}</span>
    </button>

    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'tugas-helper'"
      class="tab-btn"
      :class="{ active: activeTab === 'tugas-helper' }"
      @click="activeTab = 'tugas-helper'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">assignment</span>
      <span>Master Tugas Helper</span>
      <span class="tab-count">{{ tugasHelperTotalCount }}</span>
    </button>
  </div>

  <master-produk-panel
    v-if="activeTab === 'produk'"
    :produk-list="produkList"
    :kategori-produk-list="kategoriProdukList"
    :pesanan-list="pesananList"
    :loading="loadingProduk"
    :searching="searchingProduk"
    :page-info="produkPageInfo"
    :total-produk-count="produkTotalCount"
    :default-page-size="defaultPageSize"
    :user-role="userRole"
    @notify="$emit('notify', $event)"
    @request-confirm="$emit('request-confirm', $event)"
    @changed="$emit('refresh-produk')"
    @open-create-produk="$emit('open-create-produk')"
    @open-edit-produk="$emit('open-edit-produk', $event)"
    @query-produk="$emit('query-produk', $event)"
    @next-page="$emit('next-produk-page')"
    @prev-page="$emit('prev-produk-page')"
    @change-page-size="$emit('change-produk-page-size', $event)"
  ></master-produk-panel>

  <master-kategori-produk-panel
    v-else-if="activeTab === 'kategori-produk'"
    :kategori-list="kategoriProdukList"
    :loading="loadingKategoriProduk"
    :default-page-size="defaultPageSize"
    @notify="$emit('notify', $event)"
    @request-confirm="$emit('request-confirm', $event)"
    @changed="$emit('refresh-kategori-produk')"
  ></master-kategori-produk-panel>

  <master-expedisi-panel
    v-else-if="activeTab === 'expedisi'"
    :expedisi-list="expedisiList"
    :loading="loadingExpedisi"
    :default-page-size="defaultPageSize"
    @notify="$emit('notify', $event)"
    @request-confirm="$emit('request-confirm', $event)"
    @changed="$emit('refresh-expedisi')"
  ></master-expedisi-panel>

  <master-asal-pesanan-panel
    v-else-if="activeTab === 'asal-pesanan'"
    :asal-pesanan-list="asalPesananList"
    :loading="loadingAsalPesanan"
    :default-page-size="defaultPageSize"
    @notify="$emit('notify', $event)"
    @request-confirm="$emit('request-confirm', $event)"
    @changed="$emit('refresh-asal-pesanan')"
  ></master-asal-pesanan-panel>

  <master-status-shopee-panel
    v-else-if="activeTab === 'status-shopee'"
    :status-shopee-list="statusShopeeList"
    :loading="loadingStatusShopee"
    :default-page-size="defaultPageSize"
    @notify="$emit('notify', $event)"
    @request-confirm="$emit('request-confirm', $event)"
    @changed="$emit('refresh-status-shopee')"
  ></master-status-shopee-panel>

  <master-group-sablon-panel
    v-else-if="activeTab === 'group-sablon'"
    :group-sablon-list="groupSablonList"
    :pesanan-list="pesananList"
    :loading="loadingGroupSablon"
    :default-page-size="defaultPageSize"
    @notify="$emit('notify', $event)"
    @request-confirm="$emit('request-confirm', $event)"
    @changed="$emit('refresh-group-sablon')"
  ></master-group-sablon-panel>

  <master-helper-panel
    v-else-if="activeTab === 'helper'"
    :helper-list="helperList"
    :loading="loadingHelper"
    :default-page-size="defaultPageSize"
    @notify="$emit('notify', $event)"
    @request-confirm="$emit('request-confirm', $event)"
    @changed="$emit('refresh-helper')"
  ></master-helper-panel>

  <master-tugas-helper-panel
    v-else
    :tugas-helper-list="tugasHelperList"
    :loading="loadingTugasHelper"
    :default-page-size="defaultPageSize"
    @notify="$emit('notify', $event)"
    @request-confirm="$emit('request-confirm', $event)"
    @changed="$emit('refresh-tugas-helper')"
  ></master-tugas-helper-panel>
</div>
</template>

<script>
import MasterProdukPanel from './MasterProdukPanel.vue';
import MasterKategoriProdukPanel from './MasterKategoriProdukPanel.vue';
import MasterExpedisiPanel from './MasterExpedisiPanel.vue';
import MasterAsalPesananPanel from './MasterAsalPesananPanel.vue';
import MasterStatusShopeePanel from './MasterStatusShopeePanel.vue';
import MasterGroupSablonPanel from './MasterGroupSablonPanel.vue';
import MasterHelperPanel from './MasterHelperPanel.vue';
import MasterTugasHelperPanel from './MasterTugasHelperPanel.vue';
import { ZcpMasterService } from '../services/masterService.js';

export default {
  name: 'MasterDataView',
  components: {
    MasterProdukPanel: MasterProdukPanel,
    MasterKategoriProdukPanel: MasterKategoriProdukPanel,
    MasterExpedisiPanel: MasterExpedisiPanel,
    MasterAsalPesananPanel: MasterAsalPesananPanel,
    MasterStatusShopeePanel: MasterStatusShopeePanel,
    MasterGroupSablonPanel: MasterGroupSablonPanel,
    MasterHelperPanel: MasterHelperPanel,
    MasterTugasHelperPanel: MasterTugasHelperPanel
  },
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
    pesananList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    helperList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    tugasHelperList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    loadingProduk: { type: Boolean, default: false },
    searchingProduk: { type: Boolean, default: false },
    masterCounts: {
      type: Object,
      default: function () {
        return {};
      }
    },
    produkPageInfo: {
      type: Object,
      default: function () {
        return null;
      }
    },
    loadingKategoriProduk: { type: Boolean, default: false },
    loadingExpedisi: { type: Boolean, default: false },
    loadingAsalPesanan: { type: Boolean, default: false },
    loadingStatusShopee: { type: Boolean, default: false },
    loadingGroupSablon: { type: Boolean, default: false },
    loadingHelper: { type: Boolean, default: false },
    loadingTugasHelper: { type: Boolean, default: false },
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
    'refresh-produk',
    'refresh-kategori-produk',
    'refresh-expedisi',
    'refresh-asal-pesanan',
    'refresh-status-shopee',
    'refresh-group-sablon',
    'refresh-helper',
    'refresh-tugas-helper',
    'open-create-produk',
    'open-edit-produk',
    'query-produk',
    'next-produk-page',
    'prev-produk-page',
    'change-produk-page-size',
    'need-pesanan-for-group'
  ],
  data: function () {
    return {
      activeTab: 'produk'
    };
  },
  watch: {
    activeTab: function (val) {
      if (val === 'group-sablon') {
        this.$emit('need-pesanan-for-group');
      }
    }
  },
  computed: {
    produkTotalCount: function () {
      if (this.masterCounts && typeof this.masterCounts.produkCount === 'number') {
        return this.masterCounts.produkCount;
      }
      if (this.produkPageInfo && typeof this.produkPageInfo.totalCount === 'number') {
        return this.produkPageInfo.totalCount;
      }
      return this.produkList.length;
    },
    kategoriTotalCount: function () {
      if (this.masterCounts && typeof this.masterCounts.kategoriCount === 'number') {
        return this.masterCounts.kategoriCount;
      }
      return this.kategoriProdukList.length;
    },
    expedisiTotalCount: function () {
      if (this.masterCounts && typeof this.masterCounts.expedisiCount === 'number') {
        return this.masterCounts.expedisiCount;
      }
      return this.expedisiList.length;
    },
    asalPesananTotalCount: function () {
      if (this.masterCounts && typeof this.masterCounts.asalPesananCount === 'number') {
        return this.masterCounts.asalPesananCount;
      }
      return this.asalPesananList.length;
    },
    statusShopeeTotalCount: function () {
      if (this.masterCounts && typeof this.masterCounts.statusShopeeCount === 'number') {
        return this.masterCounts.statusShopeeCount;
      }
      return this.statusShopeeList.length;
    },
    groupSablonTotalCount: function () {
      if (this.masterCounts && typeof this.masterCounts.groupSablonCount === 'number') {
        return this.masterCounts.groupSablonCount;
      }
      return this.groupSablonList.length;
    },
    helperTotalCount: function () {
      if (this.masterCounts && typeof this.masterCounts.helperCount === 'number') {
        return this.masterCounts.helperCount;
      }
      return this.helperList.length;
    },
    tugasHelperTotalCount: function () {
      if (this.masterCounts && typeof this.masterCounts.tugasHelperCount === 'number') {
        return this.masterCounts.tugasHelperCount;
      }
      return this.tugasHelperList.length;
    },
    totalTemplateCount: function () {
      return this.produkList.reduce(function (sum, item) {
        var tpls =
          ZcpMasterService && ZcpMasterService.normalizeTemplateSisiList
            ? ZcpMasterService.normalizeTemplateSisiList(
                item.templateSisi,
                item.namaSisi,
                item.denganSisi
              )
            : Array.isArray(item.templateSisi)
            ? item.templateSisi
            : [];
        return sum + tpls.length;
      }, 0);
    }
  }
};
</script>
