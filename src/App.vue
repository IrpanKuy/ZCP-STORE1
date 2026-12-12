<template>
<!-- Splash Loader saat mengecek sesi login -->
<div v-if="authLoading" class="app-splash">
  <div class="spinner spinner-lg"></div>
  <div>Memuat ZCP STORE...</div>
</div>

<!-- Halaman Login Admin -->
<login-view
  v-else-if="!user"
  :firebase-ready="firebaseReady"
  :theme="theme"
  @toggle-theme="toggleTheme"
  @notify="addToast"
></login-view>

<!-- Layout Utama Setelah Login -->
<div v-else class="app-shell">
  <app-sidebar
    :current-page="currentPage"
    :open="sidebarOpen"
    :user-email="user.email"
    :user-name="user.nama"
    :user-role="user.role"
    :pesanan-count="sidebarCounts.pesananCount"
    :active-pesanan-count="sidebarCounts.activePesananCount"
    :sablon-count="sidebarCounts.sablonCount"
    :produk-count="sidebarCounts.produkCount"
    :kategori-count="sidebarCounts.kategoriCount"
    :expedisi-count="sidebarCounts.expedisiCount"
    :asal-pesanan-count="sidebarCounts.asalPesananCount"
    :status-shopee-count="sidebarCounts.statusShopeeCount"
    :helper-count="sidebarCounts.helperCount"
    :tugas-helper-count="sidebarCounts.tugasHelperCount"
    :borongan-badge-count="sidebarCounts.boronganBadgeCount"
    :users-count="sidebarCounts.usersCount"
    @navigate="navigatePage"
    @close="sidebarOpen = false"
    @logout="requestLogout"
  ></app-sidebar>

  <div class="main-wrapper">
    <app-navbar
      :page-title="activePageMeta.title"
      :breadcrumb="activePageMeta.breadcrumb"
      :theme="theme"
      :user-email="user.email"
      :user-name="user.nama"
      :user-role="user.role"
      :current-page="currentPage"
      :sablon-ai-queue="sablonAiQueue"
      @toggle-sidebar="sidebarOpen = !sidebarOpen"
      @toggle-theme="toggleTheme"
      @logout="requestLogout"
      @open-sablon-form="openSablonFormFromNavbar"
      @dismiss-ai-queue="dismissSablonAiQueue"
    ></app-navbar>

    <main>
      <div
        v-if="user && user.role === 'superadmin' && currentWeekAbsensiGenerated === false && !dismissedAbsensiBanner"
        class="absensi-init-banner"
        role="status"
      >
        <div class="absensi-init-banner-info">
          <span class="material-symbols-rounded" style="font-size: 22px; color: var(--accent-info);">fact_check</span>
          <div>
            <div style="font-weight: 700; font-size: 14px;">
              Data Absensi Minggu Ini Belum Dibuat ({{ currentWeekLabel }})
            </div>
            <div class="form-hint" style="margin-top: 2px;">
              Buat data absensi mingguan (default Masuk) untuk seluruh Karyawan &amp; Admin aktif agar absensi dan gaji pokok minggu ini mulai berjalan.
            </div>
          </div>
        </div>
        <div class="action-group" style="flex-wrap: wrap;">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="generatingWeeklyAbsensi"
            @click="generateCurrentWeekAbsensi"
          >
            <span v-if="generatingWeeklyAbsensi" class="spinner spinner-sm"></span>
            <span v-else class="material-symbols-rounded" style="font-size: 17px;">playlist_add_check</span>
            <span>{{ generatingWeeklyAbsensi ? 'Membuat...' : 'Buat Data Absensi Mingguan' }}</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="generatingWeeklyAbsensi"
            @click="dismissedAbsensiBanner = true"
          >
            Nanti
          </button>
        </div>
      </div>

      <dashboard-view
        v-if="currentPage === 'dashboard'"
        :pesanan-list="pesananList"
        :produk-list="produkList"
        :expedisi-list="expedisiList"
        :sablon-list="sablonList"
        :stats="dashboardStats"
        :loading="loadingPesanan"
        :drive-ready="driveReady"
        @navigate="navigatePage"
      ></dashboard-view>

      <pesanan-view
        v-else-if="currentPage === 'pesanan'"
        :pesanan-list="pesananList"
        :produk-list="produkList"
        :kategori-produk-list="kategoriProdukList"
        :expedisi-list="expedisiList"
        :asal-pesanan-list="asalPesananList"
        :status-shopee-list="statusShopeeList"
        :group-sablon-list="groupSablonList"
        :stats="pesananStats"
        :status-tab-counts="pesananStatusTabCounts"
        :page-info="pesananPageInfo"
        :loading="loadingPesanan"
        :searching="loadingPesananQuery"
        :drive-ready="driveReady"
        :user-role="user.role"
        :has-more="hasMorePesanan"
        :default-page-size="defaultPageSize"
        :shopee-sync-state="shopeeSyncState"
        :syncing-shopee="syncingShopee"
        :shopee-auto-sync-active="Boolean(user.role === 'superadmin' && shopeeConfig.autoSyncEnabled)"
        @notify="addToast"
        @request-confirm="openConfirm"
        @go-master="navigatePage('master-data')"
        @refresh-group-sablon="loadMasterGroupSablon"
        @prev-page="onPrevPesananPage"
        @next-page="onNextPesananPage"
        @change-page-size="onChangePesananPageSize"
        @query-orders="onQueryPesananServer"
        @refresh-orders="onRefreshOrders"
        @sync-shopee="runShopeeSync({ source: 'manual_pesanan' })"
        @open-profit-shopee="navigatePage('profit-shopee')"
      ></pesanan-view>

      <operasional-view
        v-else-if="currentPage === 'operasional'"
        :pesanan-list="pesananList"
        :sablon-list="sablonList"
        :produk-list="produkList"
        :kategori-produk-list="kategoriProdukList"
        :asal-pesanan-list="asalPesananList"
        :status-shopee-list="statusShopeeList"
        :staff-list="staffList"
        :stats="pesananStats"
        :status-tab-counts="operasionalStatusTabCounts"
        :page-info="pesananPageInfo"
        :loading="loadingPesanan"
        :searching="loadingPesananQuery"
        :user-role="user.role"
        :current-user-uid="user.uid"
        :has-more="hasMorePesanan"
        :default-page-size="defaultPageSize"
        :show-completed-in-operasional="showCompletedInOperasional"
        @notify="addToast"
        @request-confirm="openConfirm"
        @go-pesanan="navigatePage('pesanan')"
        @prev-page="onPrevPesananPage"
        @next-page="onNextPesananPage"
        @change-page-size="onChangePesananPageSize"
        @query-orders="onQueryOperasionalServer"
        @refresh-orders="onRefreshOrders"
      ></operasional-view>

      <sablon-view
        v-else-if="currentPage === 'sablon'"
        :sablon-list="sablonList"
        :pesanan-list="pesananList"
        :produk-list="produkList"
        :kategori-produk-list="kategoriProdukList"
        :ai-config="aiConfig"
        :stats="sablonStats"
        :loading="loadingSablon"
        :drive-ready="driveReady"
        :user-role="user.role"
        :current-user-uid="user.uid"
        :has-more="hasMoreSablon"
        :default-page-size="defaultPageSize"
        :has-unsaved-drafts="hasUnsavedSablonDrafts"
        :ai-queue="sablonAiQueue"
        @notify="addToast"
        @request-confirm="openConfirm"
        @go-pesanan="navigatePage('pesanan')"
        @load-more="loadMoreSablon"
        @request-page-size="onRequestSablonPageSize"
        @open-sablon-form="openCreateSablonPage"
        @edit-sablon="openEditSablonPage"
      ></sablon-view>

      <sablon-form-view
        v-else-if="currentPage === 'sablon-form' && user.role !== 'karyawan'"
        :form-state="sablonFormState"
        :ai-queue="sablonAiQueue"
        :pesanan-list="pesananList"
        :sablon-list="sablonList"
        :group-sablon-list="groupSablonList"
        :ai-config="aiConfig"
        :drive-ready="driveReady"
        :user-role="user.role"
        @back="navigatePage('sablon')"
        @go-pesanan="navigatePage('pesanan')"
        @notify="addToast"
        @run-ai-single="runSablonAiSingle"
        @run-ai-all="runSablonAiAll"
        @stop-ai-queue="stopSablonAiQueue"
        @saved="onSablonFormSaved"
      ></sablon-form-view>

      <borongan-view
        v-else-if="currentPage === 'gaji'"
        :pesanan-list="pesananList"
        :requests-list="boronganRequestsList"
        :staff-list="staffList"
        :users-list="usersList"
        :user="user"
        :loading="loadingPesanan"
        :loading-requests="loadingBoronganRequests"
        :absensi-list="absensiList"
        :jam-kerja-list="jamKerjaList"
        :helper-list="helperList"
        :tugas-helper-list="tugasHelperList"
        :helper-task-logs="helperTaskLogs"
        :loading-absensi="loadingAbsensi"
        :loading-jam-kerja="loadingJamKerja"
        :loading-helper-tasks="loadingHelperTasks"
        :default-page-size="defaultPageSize"
        @notify="addToast"
        @request-confirm="openConfirm"
        @go-master="navigatePage('master-data')"
        @go-absensi="navigatePage('absensi')"
      ></borongan-view>

      <absensi-view
        v-else-if="currentPage === 'absensi'"
        :absensi-list="absensiList"
        :generated-weeks="absensiWeeksList"
        :current-week-generated="Boolean(currentWeekAbsensiGenerated)"
        :generating-week="generatingWeeklyAbsensi"
        :users-list="usersList"
        :staff-list="staffList"
        :user="user"
        :loading="loadingAbsensi"
        :default-page-size="defaultPageSize"
        @notify="addToast"
        @generate-week="generateCurrentWeekAbsensi"
      ></absensi-view>

      <master-data-view
        v-else-if="currentPage === 'master-data'"
        :produk-list="produkPageList"
        :master-counts="masterCounts"
        :produk-page-info="produkPageInfo"
        :searching-produk="loadingProdukQuery"
        :kategori-produk-list="kategoriProdukList"
        :expedisi-list="expedisiList"
        :asal-pesanan-list="asalPesananList"
        :status-shopee-list="statusShopeeList"
        :group-sablon-list="groupSablonList"
        :pesanan-list="pesananList"
        :helper-list="helperList"
        :tugas-helper-list="tugasHelperList"
        :loading-produk="loadingProduk"
        :loading-kategori-produk="loadingKategoriProduk"
        :loading-expedisi="loadingExpedisi"
        :loading-asal-pesanan="loadingAsalPesanan"
        :loading-status-shopee="loadingStatusShopee"
        :loading-group-sablon="loadingGroupSablon"
        :loading-helper="loadingHelper"
        :loading-tugas-helper="loadingTugasHelper"
        :default-page-size="defaultPageSize"
        :user-role="user.role"
        @notify="addToast"
        @request-confirm="openConfirm"
        @refresh-produk="onRefreshProdukPage"
        @query-produk="onQueryProdukServer"
        @next-produk-page="onNextProdukPage"
        @prev-produk-page="onPrevProdukPage"
        @change-produk-page-size="onChangeProdukPageSize"
        @need-pesanan-for-group="onNeedPesananForGroup"
        @refresh-kategori-produk="loadMasterKategoriProduk"
        @refresh-expedisi="loadMasterExpedisi"
        @refresh-asal-pesanan="loadMasterAsalPesanan"
        @refresh-status-shopee="loadMasterStatusShopee"
        @refresh-group-sablon="loadMasterGroupSablon"
        @refresh-helper="loadMasterHelper"
        @refresh-tugas-helper="loadMasterTugasHelper"
        @open-create-produk="openCreateProdukPage"
        @open-edit-produk="openEditProdukPage"
      ></master-data-view>

      <master-produk-form-view
        v-else-if="currentPage === 'master-produk-form'"
        :mode="produkFormState.mode"
        :produk="produkFormState.produk"
        :produk-list="produkList"
        :kategori-produk-list="kategoriProdukList"
        :user-role="user.role"
        @back="navigatePage('master-data')"
        @saved="onProdukFormSaved"
        @notify="addToast"
      ></master-produk-form-view>

      <profit-shopee-view
        v-else-if="currentPage === 'profit-shopee' && user.role === 'superadmin'"
        :orders-list="shopeeOrdersForProfit"
        :produk-list="produkList"
        :loading="loadingShopeeProfit"
        :syncing-shopee="syncingShopee"
        :shopee-sync-state="shopeeSyncState"
        :default-page-size="defaultPageSize"
        @notify="addToast"
        @sync-shopee="runShopeeSync({ source: 'manual_profit', fullSync: false })"
        @orders-updated="loadShopeeOrdersForProfit"
        @go-master="navigatePage('master-data')"
        @go-settings="navigatePage('pengaturan')"
      ></profit-shopee-view>

      <manajemen-harga-view
        v-else-if="currentPage === 'manajemen-harga' && user.role === 'superadmin'"
        :produk-list="produkPageList"
        :kategori-produk-list="kategoriProdukList"
        :pricing-config="shopeePricingConfig"
        :master-counts="masterCounts"
        :page-info="produkPageInfo"
        :loading="loadingProduk"
        :searching="loadingProdukQuery"
        :user-role="user.role"
        @notify="addToast"
        @request-confirm="openConfirm"
        @pricing-config-updated="onShopeePricingConfigUpdated"
        @query-produk="onQueryProdukServer"
        @next-produk-page="onNextProdukPage"
        @prev-produk-page="onPrevProdukPage"
        @change-produk-page-size="onChangeProdukPageSize"
        @refresh-produk="onRefreshProdukPage"
      ></manajemen-harga-view>

      <akun-karyawan-view
        v-else-if="currentPage === 'akun-karyawan' && user.role === 'superadmin'"
        :users-list="usersList"
        :current-user-uid="user.uid"
        :loading="loadingUsers"
        :default-page-size="defaultPageSize"
        @notify="addToast"
        @request-confirm="openConfirm"
        @refresh="loadUsers(true)"
      ></akun-karyawan-view>

      <activity-log-view
        v-else-if="currentPage === 'log-aktivitas' && user.role === 'superadmin'"
        :logs-list="logsList"
        :users-list="usersList"
        :loading="loadingLogs"
        :has-more="hasMoreLogs"
        :loading-more="loadingMoreLogs"
        :default-page-size="defaultPageSize"
        @refresh="loadLogs(true)"
        @load-more="loadLogs(false)"
      ></activity-log-view>

      <pengaturan-view
        v-else-if="currentPage === 'pengaturan' && user.role === 'superadmin'"
        :default-page-size="defaultPageSize"
        :show-completed-in-operasional="showCompletedInOperasional"
        :user-profile="user"
        :ai-config="aiConfig"
        :drive-config="driveConfig"
        :shopee-config="shopeeConfig"
        :shopee-sync-state="shopeeSyncState"
        :syncing-shopee="syncingShopee"
        :theme="theme"
        @notify="addToast"
        @request-confirm="openConfirm"
        @toggle-theme="toggleTheme"
        @profile-updated="onProfileUpdated"
        @settings-updated="onSettingsUpdated"
        @ai-config-updated="onAiConfigUpdated"
        @drive-config-updated="onDriveConfigUpdated"
        @shopee-config-updated="onShopeeConfigUpdated"
        @sync-shopee="runShopeeSync({ source: 'manual_settings' })"
        @pesanan-cleared="onAllPesananCleared"
        @produk-cleared="onAllProdukCleared"
      ></pengaturan-view>

      <coming-soon-view
        v-else
        :page-key="currentPage"
        @go-dashboard="navigatePage('dashboard')"
      ></coming-soon-view>
    </main>
  </div>
</div>

<!-- Komponen Global -->
<ai-chatbot
  v-if="user && (user.role === 'superadmin' || user.role === 'admin')"
  :user="user"
  :ai-config="aiConfig"
  :drive-ready="driveReady"
  :produk-list="produkList"
  :kategori-produk-list="kategoriProdukList"
  :expedisi-list="expedisiList"
  :asal-pesanan-list="asalPesananList"
  :status-shopee-list="statusShopeeList"
  :pesanan-list="pesananList"
  :sablon-list="sablonList"
  @notify="addToast"
  @data-mutated="onAiDataMutated"
  @open-settings="navigatePage('pengaturan')"
  @ensure-context="ensureAiContextLoaded"
></ai-chatbot>

<sablon-save-toast-stack
  v-if="user"
  :jobs="sablonSaveJobs"
  @dismiss="dismissSablonSaveJob"
></sablon-save-toast-stack>
</template>

<script>
import LoginView from './components/LoginView.vue';
import AppSidebar from './components/AppSidebar.vue';
import AppNavbar from './components/AppNavbar.vue';
import DashboardView from './components/DashboardView.vue';
import PesananView from './components/PesananView.vue';
import OperasionalView from './components/OperasionalView.vue';
import SablonView from './components/SablonView.vue';
import SablonFormView from './components/SablonFormView.vue';
import BoronganView from './components/BoronganView.vue';
import AbsensiView from './components/AbsensiView.vue';
import MasterDataView from './components/MasterDataView.vue';
import MasterProdukFormView from './components/MasterProdukFormView.vue';
import ProfitShopeeView from './components/ProfitShopeeView.vue';
import ManajemenHargaView from './components/ManajemenHargaView.vue';
import AkunKaryawanView from './components/AkunKaryawanView.vue';
import ActivityLogView from './components/ActivityLogView.vue';
import PengaturanView from './components/PengaturanView.vue';
import AiChatbot from './components/AiChatbot.vue';
import SablonSaveToastStack from './components/SablonSaveToastStack.vue';
import ComingSoonView from './components/ComingSoonView.vue';
import { ZcpFirebase } from './firebase-config.js';
import { ZcpAlert } from './services/alertService.js';
import { ZcpActivityLogService } from './services/activityLogService.js';
import { ZcpUserService } from './services/userService.js';
import { ZcpSettingsService } from './services/settingsService.js';
import { ZcpStatsService } from './services/statsService.js';
import { ZcpMasterService } from './services/masterService.js';
import { ZcpDriveService } from './services/driveService.js';
import { ZcpPesananService } from './services/pesananService.js';
import { ZcpSablonService } from './services/sablonService.js';
import { ZcpBoronganService } from './services/boronganService.js';
import { ZcpSablonQueueService } from './services/sablonQueueService.js';
import { ZcpAttendanceService } from './services/attendanceService.js';
import { ZcpWorkHoursService } from './services/workHoursService.js';
import { ZcpHelperTaskService } from './services/helperTaskService.js';
import { ZcpShopeeGatewayService } from './services/shopeeGatewayService.js';
import { ZcpShopeeSyncService } from './services/shopeeSyncService.js';

var SUPERADMIN_ONLY_PAGES = ['profit-shopee', 'manajemen-harga', 'akun-karyawan', 'log-aktivitas', 'pengaturan'];
var MASTER_CACHE_TTL_MS = 5 * 60 * 1000;
var SIDEBAR_COUNTS_TTL_MS = 45 * 1000;
var VALID_PAGES = [
  'dashboard',
  'pesanan',
  'operasional',
  'sablon',
  'sablon-form',
  'gaji',
  'absensi',
  'master-data',
  'master-produk-form',
  'profit-shopee',
  'manajemen-harga',
  'akun-karyawan',
  'log-aktivitas',
  'pengaturan'
];

function parseHashPage() {
  try {
    var raw = String(window.location.hash || '')
      .replace(/^#\/?/, '')
      .split('?')[0]
      .trim()
      .toLowerCase();
    if (raw === 'borongan') raw = 'gaji';
    if (VALID_PAGES.indexOf(raw) !== -1) {
      return raw;
    }
  } catch (e) {
    // Abaikan jika hash tidak tersedia
  }
  return 'dashboard';
}

function syncHashUrl(pageKey) {
  try {
    var target = '#/' + pageKey;
    if (window.location.hash !== target) {
      window.location.hash = target;
    }
  } catch (e) {
    // Abaikan jika hash tidak dapat diubah
  }
}

var PAGE_TITLES = {
  'master-data': { title: 'Master Data', breadcrumb: 'Master Data' },
  'master-produk-form': { title: 'Tambah Master Produk', breadcrumb: 'Master Data / Tambah Produk' },
  dashboard: { title: 'Dashboard', breadcrumb: 'Dashboard' },
  pesanan: { title: 'Pesanan', breadcrumb: 'Pesanan' },
  operasional: { title: 'Operasional', breadcrumb: 'Operasional' },
  sablon: { title: 'Manajemen Sablon', breadcrumb: 'Manajemen Sablon' },
  'sablon-form': { title: 'Buat Data Sablon', breadcrumb: 'Manajemen Sablon / Buat Sablon' },
  gaji: { title: 'Gaji', breadcrumb: 'Gaji' },
  absensi: { title: 'Absensi', breadcrumb: 'Absensi' },
  'profit-shopee': { title: 'Profit Shopee', breadcrumb: 'Profit Shopee' },
  'manajemen-harga': { title: 'Manajemen Harga', breadcrumb: 'Manajemen Harga' },
  'akun-karyawan': { title: 'Akun Karyawan', breadcrumb: 'Akun Karyawan' },
  'log-aktivitas': { title: 'Log Aktivitas', breadcrumb: 'Log Aktivitas' },
  pengaturan: { title: 'Pengaturan', breadcrumb: 'Pengaturan' }
};

function detectInitialTheme() {
  try {
    var saved = localStorage.getItem('zcp_theme');
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch (e) {
    // Abaikan jika storage tidak tersedia
  }
  return 'light';
}
export default {
  components: {
    LoginView: LoginView,
    AppSidebar: AppSidebar,
    AppNavbar: AppNavbar,
    DashboardView: DashboardView,
    PesananView: PesananView,
    OperasionalView: OperasionalView,
    SablonView: SablonView,
    SablonFormView: SablonFormView,
    BoronganView: BoronganView,
    AbsensiView: AbsensiView,
    MasterDataView: MasterDataView,
    MasterProdukFormView: MasterProdukFormView,
    ProfitShopeeView: ProfitShopeeView,
    ManajemenHargaView: ManajemenHargaView,
    AkunKaryawanView: AkunKaryawanView,
    ActivityLogView: ActivityLogView,
    PengaturanView: PengaturanView,
    AiChatbot: AiChatbot,
    SablonSaveToastStack: SablonSaveToastStack,
    ComingSoonView: ComingSoonView
  },
  data: function () {
    return {
      firebaseReady: Boolean(ZcpFirebase && ZcpFirebase.isConfigured()),
      authLoading: true,
      user: null,
      currentPage: 'dashboard',
      defaultPageSize: 10,
      showCompletedInOperasional: true,
      aiConfig: {
        geminiApiUrl:
          (ZcpSettingsService && ZcpSettingsService.DEFAULT_GEMINI_URL) ||
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        geminiApiKey: ''
      },
      driveConfig: {
        clientId: '',
        clientSecret: '',
        refreshToken: '',
        accessToken: '',
        rootFolderId: '',
        rootFolderName:
          (ZcpSettingsService && ZcpSettingsService.DEFAULT_DRIVE_ROOT_FOLDER) ||
          'ZCP_STORE_FILES'
      },
      shopeeConfig: Object.assign(
        {},
        (ZcpSettingsService && ZcpSettingsService.DEFAULT_SHOPEE_CONFIG) || {
          gasUrl: '',
          apiSecret: '',
          autoSyncEnabled: true,
          autoSyncIntervalSec: 120,
          syncDaysBack: 7,
          includeUnpaid: false,
          autoSetDeadlineFromShipByDate: false
        }
      ),
      shopeeSyncState: null,
      shopeePricingConfig: Object.assign(
        {},
        (ZcpSettingsService && ZcpSettingsService.DEFAULT_SHOPEE_PRICING_CONFIG) || {
          adminFeePercent: 8,
          goxEnabled: true,
          goxPercent: 5.5,
          goxCapRp: 40000,
          promoXtraEnabled: true,
          promoXtraPercent: 4.5,
          promoXtraCapRp: 20000,
          otherFeePercent: 0,
          fixedOrderFeeRp: 1250,
          roundingStep: 500
        }
      ),
      shopeeOrdersForProfit: [],
      loadingShopeeProfit: false,
      syncingShopee: false,
      shopeeAutoSyncTimer: null,
      unsubShopeeSyncState: null,
      visibilityChangeHandler: null,
      theme: detectInitialTheme(),
      sidebarOpen: false,
      produkList: [],
      kategoriProdukList: [],
      expedisiList: [],
      asalPesananList: [],
      statusShopeeList: [],
      groupSablonList: [],
      helperList: [],
      tugasHelperList: [],
      pesananList: [],
      sablonList: [],
      boronganRequestsList: [],
      absensiList: [],
      absensiWeeksList: [],
      currentWeekAbsensiGenerated: null,
      generatingWeeklyAbsensi: false,
      dismissedAbsensiBanner: false,
      jamKerjaList: [],
      helperTaskLogs: [],
      usersList: [],
      logsList: [],
      loadingProduk: false,
      loadingKategoriProduk: false,
      loadingExpedisi: false,
      loadingAsalPesanan: false,
      loadingStatusShopee: false,
      loadingGroupSablon: false,
      loadingHelper: false,
      loadingTugasHelper: false,
      loadingPesanan: false,
      loadingSablon: false,
      loadingBoronganRequests: false,
      loadingAbsensi: false,
      loadingJamKerja: false,
      loadingHelperTasks: false,
      loadingUsers: false,
      loadingLogs: false,
      loadingMoreLogs: false,
      usersLoaded: false,
      logsLoaded: false,
      lastLogDoc: null,
      hasMoreLogs: false,
      pesananLimit: 10,
      pesananPage: 1,
      pesananPageSize: 10,
      pesananCursorStack: [null],
      pesananLastDoc: null,
      hasMorePesanan: false,
      pesananQueryOptions: {},
      pesananServerFilters: null,
      operasionalServerFilters: null,
      loadingPesananQuery: false,
      pesananQuerySeq: 0,
      produkPageList: [],
      produkPage: 1,
      produkPageSize: 10,
      produkCursorStack: [null],
      produkLastDoc: null,
      hasMoreProduk: false,
      loadingProdukQuery: false,
      produkQuerySeq: 0,
      produkServerFilters: { search: '', kategori: '' },
      masterGroupPesananLoaded: false,
      masterCounts: {
        produkCount: null,
        kategoriCount: null,
        expedisiCount: null,
        asalPesananCount: null,
        statusShopeeCount: null,
        groupSablonCount: null,
        helperCount: null,
        tugasHelperCount: null
      },
      sablonLimit: 10,
      hasMoreSablon: false,
      sidebarCounts: {
        pesananCount: 0,
        activePesananCount: 0,
        sablonCount: 0,
        produkCount: 0,
        kategoriCount: 0,
        expedisiCount: 0,
        asalPesananCount: 0,
        statusShopeeCount: 0,
        helperCount: 0,
        tugasHelperCount: 0,
        usersCount: 0,
        boronganBadgeCount: 0
      },
      cacheTimestamps: {
        produk: 0,
        kategoriProduk: 0,
        expedisi: 0,
        asalPesanan: 0,
        statusShopee: 0,
        groupSablon: 0,
        helper: 0,
        tugasHelper: 0,
        users: 0,
        sidebarCounts: 0
      },
      dashboardStats: {
        totalPesanan: 0,
        activePesanan: 0,
        donePesanan: 0,
        totalPcs: null,
        activePcs: null,
        overduePesanan: null,
        urgentPesanan: null,
        unscheduledPesanan: null,
        totalSablon: 0,
        activeSablon: 0,
        doneSablon: 0,
        produkCount: 0,
        expedisiCount: 0
      },
      pesananStats: {
        totalPesanan: null,
        activePesanan: null,
        donePesanan: null,
        totalPcs: null,
        activePcs: null,
        overduePesanan: null,
        urgentPesanan: null,
        unscheduledPesanan: null
      },
      pesananStatusTabCounts: {
        all: null,
        empty: null,
        byStatus: {}
      },
      operasionalStatusTabCounts: {
        all: null,
        empty: null,
        byStatus: {}
      },
      sablonStats: {
        totalSablon: 0,
        activeSablon: 0,
        doneSablon: 0
      },
      unsubAuth: null,
      unsubSettings: null,
      unsubPesanan: null,
      unsubSablon: null,
      unsubBoronganRequests: null,
      unsubAbsensi: null,
      unsubAbsensiWeeks: null,
      unsubJamKerja: null,
      unsubHelperTaskLogs: null,
      sablonFormState: ZcpSablonQueueService.formState,
      sablonAiQueue: ZcpSablonQueueService.aiQueue,
      sablonSaveJobs: ZcpSablonQueueService.saveJobs,
      produkFormState: {
        mode: 'create',
        produk: null
      }
    };
  },
  computed: {
    driveReady: function () {
      var c = this.driveConfig || {};
      return Boolean((c.clientId && c.clientSecret && c.refreshToken) || c.accessToken);
    },
    activePageMeta: function () {
      if (this.currentPage === 'sablon-form' && this.sablonFormState.mode === 'edit') {
        return { title: 'Edit Data Sablon', breadcrumb: 'Manajemen Sablon / Edit Sablon' };
      }
      if (this.currentPage === 'master-produk-form' && this.produkFormState.mode === 'edit') {
        return { title: 'Edit Master Produk', breadcrumb: 'Master Data / Edit Produk' };
      }
      return PAGE_TITLES[this.currentPage] || PAGE_TITLES['master-data'];
    },
    currentWeekLabel: function () {
      if (!ZcpAttendanceService) return '';
      var wk = ZcpAttendanceService.toIsoWeekString(new Date());
      var range = ZcpAttendanceService.getIsoWeekRange(wk);
      if (!range) return wk;
      return (
        'Minggu ke-' +
        range.week +
        ' (' +
        ZcpAttendanceService.formatShortDate(range.start) +
        ' – ' +
        ZcpAttendanceService.formatShortDate(range.end) +
        ')'
      );
    },
    hasUnsavedSablonDrafts: function () {
      return Boolean(
        ZcpSablonQueueService && ZcpSablonQueueService.hasUnsavedCreateDrafts()
      );
    },
    activePesananCount: function () {
      return this.pesananList.filter(function (o) {
        return !o.statusSelesai;
      }).length;
    },
    activeSablonCount: function () {
      return this.sablonList.filter(function (s) {
        return !s.statusSelesai;
      }).length;
    },
    staffList: function () {
      return this.usersList.filter(function (u) {
        return u.active !== false && (u.role === 'admin' || u.role === 'karyawan');
      });
    },
    pendingBoronganCount: function () {
      var uid = this.user && this.user.uid;
      var isSuper = this.user && this.user.role === 'superadmin';
      if (!uid) return 0;
      return this.boronganRequestsList.filter(function (r) {
        if (r.status !== 'pending') return false;
        if (isSuper) return true;
        return Array.isArray(r.involvedUids) && r.involvedUids.indexOf(uid) !== -1;
      }).length;
    },
    pesananPageInfo: function () {
      return {
        page: this.pesananPage,
        pageSize: this.pesananPageSize,
        hasMore: Boolean(this.hasMorePesanan),
        hasPrev: this.pesananPage > 1,
        serverMode: true
      };
    },
    produkPageInfo: function () {
      return {
        page: this.produkPage,
        pageSize: this.produkPageSize,
        hasMore: Boolean(this.hasMoreProduk),
        hasPrev: this.produkPage > 1,
        totalCount:
          this.masterCounts && typeof this.masterCounts.produkCount === 'number'
            ? this.masterCounts.produkCount
            : null,
        serverMode: true
      };
    }
  },
  watch: {
    theme: {
      immediate: true,
      handler: function (val) {
        document.documentElement.dataset.theme = val;
        try {
          localStorage.setItem('zcp_theme', val);
        } catch (e) {
          // Abaikan jika storage diblokir
        }
      }
    }
  },
  mounted: function () {
    window.addEventListener('hashchange', this.onHashChange);
    this.initAuthListener();
  },
  beforeUnmount: function () {
    window.removeEventListener('hashchange', this.onHashChange);
    this.cleanupMasterSubscriptions();
    if (typeof this.unsubAuth === 'function') {
      this.unsubAuth();
      this.unsubAuth = null;
    }
  },
  methods: {
    onHashChange: function () {
      if (!this.user) return;
      var nextPage = parseHashPage();
      if (nextPage !== this.currentPage) {
        this.navigatePage(nextPage, { fromHash: true });
      }
    },
    toggleTheme: function () {
      this.theme = this.theme === 'dark' ? 'light' : 'dark';
    },
    addToast: function (payload) {
      if (ZcpAlert && typeof ZcpAlert.toast === 'function') {
        ZcpAlert.toast(payload);
      }
    },
    openConfirm: function (options) {
      if (ZcpAlert && typeof ZcpAlert.confirm === 'function') {
        ZcpAlert.confirm(options);
      }
    },
    navigatePage: function (pageKey, opts) {
      var normalizedKey = pageKey === 'borongan' ? 'gaji' : pageKey;
      var targetPage = VALID_PAGES.indexOf(normalizedKey) !== -1 ? normalizedKey : 'dashboard';
      if (
        SUPERADMIN_ONLY_PAGES.indexOf(targetPage) !== -1 &&
        (!this.user || this.user.role !== 'superadmin')
      ) {
        this.addToast({
          type: 'error',
          message: 'Menu ini hanya dapat diakses oleh Superadmin.'
        });
        targetPage = 'dashboard';
      }
      if (targetPage === 'sablon-form' && this.user && this.user.role === 'karyawan') {
        this.addToast({
          type: 'error',
          message: 'Karyawan tidak memiliki akses untuk membuat atau mengedit data sablon.'
        });
        targetPage = 'sablon';
      }

      this.currentPage = targetPage;
      if (!opts || !opts.skipHashSync) {
        syncHashUrl(targetPage);
      }

      if (this.user) {
        this.loadPageData(targetPage);
      }
    },
    onProfileUpdated: function (newName) {
      if (this.user) {
        this.user.nama = newName;
        if (ZcpActivityLogService) {
          ZcpActivityLogService.setCurrentActor(this.user);
        }
      }
    },
    onSettingsUpdated: function (payload) {
      if (payload && typeof payload === 'object') {
        if (payload.defaultPageSize !== undefined) {
          this.defaultPageSize = payload.defaultPageSize;
        }
        if (payload.showCompletedInOperasional !== undefined) {
          this.showCompletedInOperasional = payload.showCompletedInOperasional !== false;
        }
      } else if (payload !== undefined) {
        this.defaultPageSize = payload;
      }
    },
    onAiConfigUpdated: function (cfg) {
      var defaultUrl =
        (ZcpSettingsService && ZcpSettingsService.DEFAULT_GEMINI_URL) ||
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
      this.aiConfig = {
        geminiApiUrl: (cfg && cfg.geminiApiUrl) || defaultUrl,
        geminiApiKey: (cfg && cfg.geminiApiKey) || ''
      };
    },
    onDriveConfigUpdated: function (cfg) {
      var defaultRoot =
        (ZcpSettingsService && ZcpSettingsService.DEFAULT_DRIVE_ROOT_FOLDER) ||
        'ZCP_STORE_FILES';
      var nextCfg = {
        clientId: (cfg && cfg.clientId) || '',
        clientSecret: (cfg && cfg.clientSecret) || '',
        refreshToken: (cfg && cfg.refreshToken) || '',
        accessToken: (cfg && cfg.accessToken) || '',
        rootFolderId: (cfg && cfg.rootFolderId) || '',
        rootFolderName: (cfg && cfg.rootFolderName) || defaultRoot
      };
      this.driveConfig = nextCfg;
      if (ZcpDriveService && typeof ZcpDriveService.setConfig === 'function') {
        ZcpDriveService.setConfig(nextCfg);
      }
    },
    onAiDataMutated: function (info) {
      if (info && info.touchedMaster) {
        if (this.currentPage === 'master-data' || this.currentPage === 'manajemen-harga') {
          this.onRefreshProdukPage();
        } else {
          this.loadMasterProduk(true);
        }
        this.loadMasterKategoriProduk(true);
        this.loadMasterExpedisi(true);
        this.loadMasterAsalPesanan(true);
        this.loadMasterStatusShopee(true);
      }
      this.refreshSidebarCounts(true);
      this.onRefreshOrders();
    },
    onAllPesananCleared: function () {
      this.pesananList = [];
      this.shopeeOrdersForProfit = [];
      this.pesananPage = 1;
      this.pesananCursorStack = [null];
      this.pesananLastDoc = null;
      this.hasMorePesanan = false;
      this.pesananStatusTabCounts = { all: 0, empty: 0, byStatus: {} };
      this.operasionalStatusTabCounts = { all: 0, empty: 0, byStatus: {} };
      this.refreshSidebarCounts(true);
      this.refreshPesananStats();
      this.refreshDashboardStats();
    },
    onAllProdukCleared: function () {
      this.produkList = [];
      this.produkPageList = [];
      this.produkPage = 1;
      this.produkCursorStack = [null];
      this.produkLastDoc = null;
      this.hasMoreProduk = false;
      this.cacheTimestamps.produk = 0;
      this.refreshSidebarCounts(true);
      this.refreshMasterCounts();
      this.refreshDashboardStats();
    },
    openCreateSablonPage: function () {
      if (this.user && this.user.role === 'karyawan') return;
      if (this.sablonFormState.mode === 'edit' && !this.sablonAiQueue.running) {
        ZcpSablonQueueService.resetToCreate();
      }
      this.navigatePage('sablon-form');
    },
    openEditSablonPage: function (sablon) {
      if ((this.user && this.user.role === 'karyawan') || !sablon) return;
      if (
        ZcpSablonQueueService &&
        typeof ZcpSablonQueueService.isSablonIdInSaveQueue === 'function' &&
        ZcpSablonQueueService.isSablonIdInSaveQueue(sablon.id)
      ) {
        if (ZcpAlert) {
          ZcpAlert.warning(
            'Data sablon ini sedang dalam proses simpan di latar belakang. Tunggu hingga selesai sebelum mengedit lagi.'
          );
        }
        return;
      }
      if (this.sablonAiQueue.running) {
        if (ZcpAlert) {
          ZcpAlert.warning(
            'Tunggu atau hentikan antrian Isi Sisi Otomatis terlebih dahulu sebelum mengedit data sablon.'
          );
        }
        return;
      }
      var pMap = {};
      for (var i = 0; i < this.pesananList.length; i++) {
        pMap[this.pesananList[i].id] = this.pesananList[i];
      }
      ZcpSablonQueueService.loadForEdit(sablon, pMap);
      this.navigatePage('sablon-form');
    },
    openSablonFormFromNavbar: function () {
      this.navigatePage('sablon-form');
    },
    dismissSablonAiQueue: function () {
      if (ZcpSablonQueueService) {
        ZcpSablonQueueService.dismissNavbarStatus();
      }
    },
    dismissSablonSaveJob: function (jobId) {
      if (ZcpSablonQueueService) {
        ZcpSablonQueueService.dismissSaveJob(jobId);
      }
    },
    runSablonAiSingle: function (draftLocalId) {
      var self = this;
      ZcpSablonQueueService.runAiQueue([draftLocalId], {
        queueMode: 'single',
        getAiConfig: function () {
          return self.aiConfig;
        },
        getDriveReady: function () {
          return self.driveReady;
        },
        getPesananList: function () {
          return self.pesananList;
        },
        getSablonList: function () {
          return self.sablonList;
        },
        notify: function (payload) {
          self.addToast(payload);
        }
      });
    },
    runSablonAiAll: function () {
      var self = this;
      var ids = this.sablonFormState.drafts
        .filter(function (d) {
          return ZcpSablonQueueService.draftHasSablonFiles(d);
        })
        .map(function (d) {
          return d.localId;
        });
      ZcpSablonQueueService.runAiQueue(ids, {
        queueMode: 'all',
        getAiConfig: function () {
          return self.aiConfig;
        },
        getDriveReady: function () {
          return self.driveReady;
        },
        getPesananList: function () {
          return self.pesananList;
        },
        getSablonList: function () {
          return self.sablonList;
        },
        notify: function (payload) {
          self.addToast(payload);
        }
      });
    },
    stopSablonAiQueue: function () {
      ZcpSablonQueueService.stopAiQueue();
    },
    onSablonFormSaved: function () {
      this.navigatePage('sablon');
    },
    openCreateProdukPage: function () {
      this.produkFormState = {
        mode: 'create',
        produk: null
      };
      this.navigatePage('master-produk-form');
    },
    openEditProdukPage: function (produk) {
      if (!produk) return;
      this.produkFormState = {
        mode: 'edit',
        produk: produk
      };
      this.navigatePage('master-produk-form');
    },
    onProdukFormSaved: function () {
      this.cacheTimestamps.produk = 0;
      this.refreshSidebarCounts(true);
      this.refreshMasterCounts();
      this.produkFormState = {
        mode: 'create',
        produk: null
      };
      this.navigatePage('master-data');
    },
    initAuthListener: function () {
      if (!this.firebaseReady) {
        this.authLoading = false;
        return;
      }
      var auth = ZcpFirebase.getAuth();
      var self = this;
      this.unsubAuth = auth.onAuthStateChanged(
        async function (authUser) {
          if (!authUser) {
            self.user = null;
            if (ZcpActivityLogService) {
              ZcpActivityLogService.setCurrentActor(null);
            }
            self.cleanupMasterSubscriptions();
            self.authLoading = false;
            return;
          }

          try {
            var profile = await ZcpUserService.getUserProfile(authUser);
            if (profile && profile.active === false) {
              await auth.signOut();
              self.user = null;
              self.cleanupMasterSubscriptions();
              self.authLoading = false;
              self.addToast({
                type: 'error',
                message: 'Akun Anda telah dinonaktifkan oleh Superadmin.'
              });
              return;
            }

            self.user = profile;
            if (ZcpActivityLogService) {
              ZcpActivityLogService.setCurrentActor(profile);
            }

            var initialPage = parseHashPage();
            if (
              profile.role !== 'superadmin' &&
              SUPERADMIN_ONLY_PAGES.indexOf(initialPage) !== -1
            ) {
              initialPage = 'dashboard';
            }
            if (profile.role === 'karyawan' && initialPage === 'sablon-form') {
              initialPage = 'sablon';
            }
            self.currentPage = initialPage;
            syncHashUrl(initialPage);

            self.authLoading = false;
            await self.startBaseSubscriptions(profile.role);
            self.loadPageData(self.currentPage);
          } catch (err) {
            self.authLoading = false;
            self.addToast({
              type: 'error',
              message: (err && err.message) || 'Gagal memuat profil pengguna.'
            });
          }
        },
        function (err) {
          self.authLoading = false;
          self.addToast({
            type: 'error',
            message: (err && err.message) || 'Gagal memeriksa status login.'
          });
        }
      );
    },
    startBaseSubscriptions: async function (role) {
      this.cleanupPageDataSubscriptions();
      if (typeof this.unsubSettings === 'function') {
        this.unsubSettings();
        this.unsubSettings = null;
      }
      var self = this;

      if (
        ZcpSettingsService &&
        typeof ZcpSettingsService.subscribeSettings === 'function'
      ) {
        await new Promise(function (resolve) {
          var resolved = false;
          self.unsubSettings = ZcpSettingsService.subscribeSettings(
            function (cfg) {
              var prevShowCompleted = self.showCompletedInOperasional;
              self.defaultPageSize = cfg.defaultPageSize;
              self.showCompletedInOperasional = cfg.showCompletedInOperasional !== false;
              if (resolved && self.currentPage === 'operasional' && prevShowCompleted !== self.showCompletedInOperasional) {
                self.refreshStatusTabCounts('operasional');
                var nextFilters = Object.assign(
                  {},
                  self.operasionalServerFilters || {},
                  { showCompleted: self.showCompletedInOperasional }
                );
                self.fetchPesananPageServer('operasional', nextFilters, {
                  page: 1,
                  resetCursors: true
                });
              }
              if (!resolved) {
                resolved = true;
                resolve();
              }
            },
            function () {
              if (!resolved) {
                resolved = true;
                resolve();
              }
            }
          );
        });
      }

      if (role === 'superadmin' || role === 'admin') {
        this.loadConfigs(role);
      }
      if (role === 'superadmin') {
        this.checkCurrentWeekAbsensi();
      }
    },
    loadConfigs: function (role) {
      var self = this;
      ZcpSettingsService.fetchAiConfig()
        .then(function (aiCfg) {
          self.aiConfig = aiCfg;
        })
        .catch(function () {
          // Abaikan jika aturan AI config belum terbit atau belum diisi
        });

      ZcpSettingsService.fetchDriveConfig()
        .then(function (driveCfg) {
          self.onDriveConfigUpdated(driveCfg);
        })
        .catch(function () {
          // Abaikan jika aturan Drive config belum terbit atau belum diisi
        });

      if (role === 'superadmin') {
        ZcpSettingsService.fetchShopeeConfig()
          .then(function (spCfg) {
            self.onShopeeConfigUpdated(spCfg);
          })
          .catch(function () {});

        ZcpSettingsService.fetchShopeePricingConfig()
          .then(function (prCfg) {
            self.onShopeePricingConfigUpdated(prCfg);
          })
          .catch(function () {});

        if (typeof this.unsubShopeeSyncState === 'function') {
          this.unsubShopeeSyncState();
          this.unsubShopeeSyncState = null;
        }
        this.unsubShopeeSyncState = ZcpSettingsService.subscribeShopeeSyncState(
          function (state) {
            self.shopeeSyncState = state;
          },
          function () {}
        );
      }
    },
    onShopeePricingConfigUpdated: function (cfg) {
      var def =
        (ZcpSettingsService && ZcpSettingsService.DEFAULT_SHOPEE_PRICING_CONFIG) || {};
      this.shopeePricingConfig = Object.assign({}, def, cfg || {});
    },
    onShopeeConfigUpdated: function (cfg) {
      var def =
        (ZcpSettingsService && ZcpSettingsService.DEFAULT_SHOPEE_CONFIG) || {};
      var nextCfg = Object.assign({}, def, cfg || {});
      this.shopeeConfig = nextCfg;
      if (ZcpShopeeGatewayService && typeof ZcpShopeeGatewayService.setConfig === 'function') {
        ZcpShopeeGatewayService.setConfig(nextCfg);
      }
      this.setupShopeeAutoSyncTimer();
    },
    stopShopeeAutoSyncTimer: function () {
      if (this.shopeeAutoSyncTimer) {
        clearInterval(this.shopeeAutoSyncTimer);
        this.shopeeAutoSyncTimer = null;
      }
      if (this.visibilityChangeHandler && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.visibilityChangeHandler);
        this.visibilityChangeHandler = null;
      }
    },
    setupShopeeAutoSyncTimer: function () {
      this.stopShopeeAutoSyncTimer();
      if (!this.user || this.user.role !== 'superadmin') return;
      if (!this.shopeeConfig || !this.shopeeConfig.autoSyncEnabled) return;

      var self = this;
      var intervalMs = Math.max(60, Number(this.shopeeConfig.autoSyncIntervalSec) || 120) * 1000;

      this.shopeeAutoSyncTimer = setInterval(function () {
        if (typeof document !== 'undefined' && document.hidden) return;
        if (!self.user || self.user.role !== 'superadmin') return;
        // Req #7: Jangan pernah auto-sync pesanan saat user berada di Master Data / Master Produk / Manajemen Harga
        if (
          self.currentPage === 'master-data' ||
          self.currentPage === 'master-produk-form' ||
          self.currentPage === 'manajemen-harga'
        ) {
          return;
        }
        self.runShopeeSync({ source: 'auto_poll', silent: true });
      }, intervalMs);

      if (typeof document !== 'undefined') {
        this.visibilityChangeHandler = function () {
          if (!document.hidden && self.user && self.user.role === 'superadmin') {
            if (
              self.currentPage === 'master-data' ||
              self.currentPage === 'master-produk-form' ||
              self.currentPage === 'manajemen-harga'
            ) {
              return;
            }
            var lastAt =
              self.shopeeSyncState && self.shopeeSyncState.lastSyncTimeSec
                ? Number(self.shopeeSyncState.lastSyncTimeSec) * 1000
                : 0;
            if (!lastAt || Date.now() - lastAt > 60000) {
              self.runShopeeSync({ source: 'auto_poll', silent: true });
            }
          }
        };
        document.addEventListener('visibilitychange', this.visibilityChangeHandler);
      }
    },
    loadShopeeOrdersForProfit: async function () {
      if (!this.user || this.user.role !== 'superadmin') return;
      this.loadingShopeeProfit = true;
      try {
        this.shopeeOrdersForProfit = await ZcpPesananService.fetchShopeeOrdersForProfit(500);
      } catch (err) {
        this.addToast({
          type: 'error',
          message: 'Gagal memuat laporan Profit Shopee: ' + ((err && err.message) || 'Akses ditolak')
        });
      } finally {
        this.loadingShopeeProfit = false;
      }
    },
    runShopeeSync: async function (opts) {
      if (!this.user || this.user.role !== 'superadmin') return;
      if (this.syncingShopee) return;
      var o = opts && typeof opts === 'object' ? opts : {};
      var silent = Boolean(o.silent);
      this.syncingShopee = true;
      try {
        var srcName = o.source || 'manual_web';
        var useAllTime =
          o.allTime !== undefined
            ? Boolean(o.allTime)
            : srcName !== 'auto_poll';
        var res = await ZcpShopeeSyncService.syncShopeeOrders({
          source: srcName,
          allTime: useAllTime,
          fullSync: Boolean(o.fullSync || useAllTime),
          daysBack: o.daysBack || this.shopeeConfig.syncDaysBack,
          includeUnpaid: this.shopeeConfig.includeUnpaid,
          autoSetDeadlineFromShipByDate: this.shopeeConfig.autoSetDeadlineFromShipByDate,
          shopeeConfig: this.shopeeConfig
        });

        if (res && !res.skipped) {
          if (res.mastersCreated || res.templatesCreated) {
            this.loadMasterProduk(true);
            this.loadMasterExpedisi(true);
            this.loadMasterAsalPesanan(true);
            this.loadMasterStatusShopee(true);
          }
          if (res.createdCount || res.updatedCount) {
            this.refreshSidebarCounts(true);
            if (this.currentPage === 'pesanan' || this.currentPage === 'operasional') {
              this.refreshPesananStats();
              this.refreshStatusTabCounts(this.currentPage);
              var syncPageFilters =
                this.currentPage === 'operasional'
                  ? this.operasionalServerFilters || { showCompleted: this.showCompletedInOperasional }
                  : this.pesananServerFilters || {};
              this.fetchPesananPageServer(this.currentPage, syncPageFilters, {
                page: this.pesananPage
              });
            }
            if (this.currentPage === 'profit-shopee') {
              this.loadShopeeOrdersForProfit();
            }
          }
          if (!silent) {
            this.addToast({
              type: 'success',
              message:
                'Sync Shopee selesai: ' +
                (res.createdCount || 0) +
                ' pesanan baru, ' +
                (res.updatedCount || 0) +
                ' diperbarui' +
                (res.mastersCreated || res.templatesCreated
                  ? ' (' +
                    (res.mastersCreated || 0) +
                    ' master baru, ' +
                    (res.templatesCreated || 0) +
                    ' template baru).'
                  : '.')
            });
          }
        }
      } catch (err) {
        if (!silent) {
          this.addToast({
            type: 'error',
            message: (err && err.message) || 'Sinkronisasi Shopee gagal.'
          });
        }
      } finally {
        this.syncingShopee = false;
      }
    },
    refreshSidebarCounts: async function (force) {
      if (!this.user || !ZcpStatsService) return;
      if (
        force === false &&
        this.cacheTimestamps.sidebarCounts > 0 &&
        Date.now() - this.cacheTimestamps.sidebarCounts < SIDEBAR_COUNTS_TTL_MS
      ) {
        return;
      }
      try {
        this.sidebarCounts = await ZcpStatsService.fetchSidebarCounts(this.user);
        this.cacheTimestamps.sidebarCounts = Date.now();
        if (
          force !== false &&
          (this.currentPage === 'master-data' || this.currentPage === 'manajemen-harga')
        ) {
          this.refreshMasterCounts();
        }
      } catch (e) {
        // Abaikan jika gagal hitung agregasi
      }
    },
    refreshDashboardStats: async function () {
      if (!this.user || !ZcpStatsService) return;
      try {
        this.dashboardStats = await ZcpStatsService.fetchDashboardStats(this.user);
      } catch (e) {
        // Abaikan jika gagal hitung agregasi dashboard
      }
    },
    refreshPesananStats: async function () {
      if (!this.user || !ZcpStatsService) return;
      try {
        this.pesananStats = await ZcpStatsService.fetchPesananStats();
      } catch (e) {
        // Abaikan jika gagal hitung agregasi pesanan
      }
    },
    refreshMasterCounts: async function () {
      if (!this.user || !ZcpStatsService || typeof ZcpStatsService.fetchMasterCounts !== 'function') {
        return;
      }
      try {
        var counts = await ZcpStatsService.fetchMasterCounts();
        if (counts && typeof counts === 'object') {
          this.masterCounts = Object.assign({}, this.masterCounts, counts);
        }
      } catch (e) {
        // Abaikan jika gagal hitung agregasi master
      }
    },
    getCollectedStatusShopeeNames: function () {
      var seen = {};
      var names = [];
      (this.statusShopeeList || []).forEach(function (st) {
        var nm = st && st.namaStatus ? String(st.namaStatus).trim() : '';
        if (nm && !seen[nm]) {
          seen[nm] = true;
          names.push(nm);
        }
      });
      (this.pesananList || []).forEach(function (o) {
        var nm = o && o.namaStatusShopee ? String(o.namaStatusShopee).trim() : '';
        if (nm && !seen[nm]) {
          seen[nm] = true;
          names.push(nm);
        }
      });
      return names;
    },
    refreshStatusTabCounts: async function (targetPage) {
      if (
        !this.user ||
        !ZcpStatsService ||
        typeof ZcpStatsService.fetchStatusShopeeCounts !== 'function'
      ) {
        return;
      }
      var page = targetPage || this.currentPage;
      if (page !== 'pesanan' && page !== 'operasional') return;
      var statusNames = this.getCollectedStatusShopeeNames();
      var onlyActive = page === 'operasional' && !this.showCompletedInOperasional;
      try {
        var counts = await ZcpStatsService.fetchStatusShopeeCounts(statusNames, {
          onlyActive: onlyActive
        });
        if (page === 'pesanan') {
          this.pesananStatusTabCounts = counts;
        } else {
          this.operasionalStatusTabCounts = counts;
        }
      } catch (e) {
        // Abaikan jika gagal hitung jumlah status tab
      }
    },
    refreshSablonStats: async function () {
      if (!this.user || !ZcpStatsService) return;
      try {
        this.sablonStats = await ZcpStatsService.fetchSablonStats();
      } catch (e) {
        // Abaikan jika gagal hitung agregasi sablon
      }
    },
    loadRecentPesananForDashboard: async function (limitCount) {
      this.loadingPesanan = true;
      try {
        this.pesananList = await ZcpPesananService.fetchRecentPesanan(limitCount || 6);
        this.hasMorePesanan = false;
      } catch (err) {
        this.addToast({
          type: 'error',
          message: 'Gagal memuat pesanan terbaru: ' + ((err && err.message) || 'Akses ditolak')
        });
      } finally {
        this.loadingPesanan = false;
      }
    },
    normalizeServerPageSize: function (val) {
      var n = Number(val);
      if (n === 10 || n === 25 || n === 50) return n;
      if (n > 0 && n <= 100) return n;
      return 10;
    },
    getInitialServerLimit: function () {
      if (this.defaultPageSize === 'all') return 500;
      var n = Number(this.defaultPageSize);
      return n > 0 ? n : 10;
    },
    loadPageData: function (pageKey) {
      if (!this.user) return;
      this.cleanupPageDataSubscriptions();
      this.refreshSidebarCounts(false);

      var initialLimit = this.getInitialServerLimit();
      var serverPageSize = this.normalizeServerPageSize(this.defaultPageSize);

      if (pageKey === 'dashboard') {
        this.refreshDashboardStats();
        this.loadRecentPesananForDashboard(6);
        return;
      }

      if (pageKey === 'pesanan') {
        this.pesananPageSize = serverPageSize;
        this.pesananPage = 1;
        this.pesananCursorStack = [null];
        this.pesananLastDoc = null;
        this.pesananServerFilters = null;
        this.refreshPesananStats();
        this.fetchPesananPageServer('pesanan', {}, {
          page: 1,
          resetCursors: true,
          initialLoad: true
        });
        this.loadMasterProduk(false);
        this.loadMasterKategoriProduk(false);
        this.loadMasterExpedisi(false);
        this.loadMasterAsalPesanan(false);
        this.loadMasterStatusShopee(false).then(() => {
          if (this.currentPage === 'pesanan') {
            this.refreshStatusTabCounts('pesanan');
          }
        });
        this.loadMasterGroupSablon(false);
        return;
      }

      if (pageKey === 'operasional') {
        this.pesananPageSize = serverPageSize;
        this.pesananPage = 1;
        this.pesananCursorStack = [null];
        this.pesananLastDoc = null;
        this.operasionalServerFilters = null;
        this.refreshPesananStats();
        this.fetchPesananPageServer(
          'operasional',
          { showCompleted: this.showCompletedInOperasional },
          { page: 1, resetCursors: true, initialLoad: true }
        );
        this.loadMasterProduk(false);
        this.loadMasterKategoriProduk(false);
        this.loadMasterAsalPesanan(false);
        this.loadMasterStatusShopee(false).then(() => {
          if (this.currentPage === 'operasional') {
            this.refreshStatusTabCounts('operasional');
          }
        });
        this.loadUsers(false);
        return;
      }

      if (pageKey === 'sablon') {
        this.sablonLimit = initialLimit;
        this.refreshSablonStats();
        this.subscribeSablonList();
        this.loadMasterProduk(false);
        this.loadMasterKategoriProduk(false);
        return;
      }

      if (pageKey === 'sablon-form') {
        this.pesananLimit = 300;
        this.sablonLimit = 300;
        this.subscribePesananList({ statusSelesai: false });
        this.subscribeSablonList();
        this.loadMasterProduk(false);
        this.loadMasterKategoriProduk(false);
        this.loadMasterGroupSablon(false);
        return;
      }

      if (pageKey === 'gaji' || pageKey === 'borongan') {
        this.pesananLimit = 300;
        this.subscribePesananList({ statusSelesai: true });
        this.subscribeBoronganRequestsList();
        this.subscribeAbsensiList();
        this.subscribeAbsensiWeeksList();
        this.subscribeJamKerjaList();
        this.subscribeHelperTaskLogsList();
        this.loadUsers(false);
        this.loadMasterHelper(false);
        this.loadMasterTugasHelper(false);
        return;
      }

      if (pageKey === 'absensi') {
        this.subscribeAbsensiList();
        this.subscribeAbsensiWeeksList();
        this.loadUsers(false);
        return;
      }

      if (pageKey === 'master-data') {
        // Req #6: Gunakan server-side pagination (10 produk/halaman) + agregasi 0-read;
        // JANGAN fetch 300 pesanan atau seluruh master_produk sekaligus saat membuka Master Data!
        this.produkPageSize = serverPageSize;
        this.produkPage = 1;
        this.produkCursorStack = [null];
        this.produkLastDoc = null;
        this.produkServerFilters = { search: '', kategori: '' };
        this.masterGroupPesananLoaded = false;
        this.refreshMasterCounts();
        this.fetchProdukPageServer(this.produkServerFilters, {
          page: 1,
          resetCursors: true,
          initialLoad: true
        });
        this.loadMasterKategoriProduk(false);
        this.loadMasterExpedisi(false);
        this.loadMasterAsalPesanan(false);
        this.loadMasterStatusShopee(false);
        this.loadMasterGroupSablon(false);
        this.loadMasterHelper(false);
        this.loadMasterTugasHelper(false);
        return;
      }

      if (pageKey === 'master-produk-form') {
        this.loadMasterProduk(false);
        this.loadMasterKategoriProduk(false);
        return;
      }

      if (pageKey === 'profit-shopee') {
        this.loadMasterProduk(false);
        this.loadShopeeOrdersForProfit();
        return;
      }

      if (pageKey === 'manajemen-harga') {
        var selfPricing = this;
        this.produkPageSize = serverPageSize;
        this.produkPage = 1;
        this.produkCursorStack = [null];
        this.produkLastDoc = null;
        this.produkServerFilters = { search: '', kategori: '' };
        this.refreshMasterCounts();
        this.fetchProdukPageServer(this.produkServerFilters, {
          page: 1,
          resetCursors: true,
          initialLoad: true
        });
        this.loadMasterKategoriProduk(false);
        ZcpSettingsService.fetchShopeePricingConfig()
          .then(function (prCfg) {
            selfPricing.onShopeePricingConfigUpdated(prCfg);
          })
          .catch(function () {});
        return;
      }

      if (pageKey === 'akun-karyawan') {
        this.loadUsers(true);
        return;
      }

      if (pageKey === 'log-aktivitas') {
        this.loadUsers(false);
        this.loadLogs(true);
        return;
      }

      if (pageKey === 'pengaturan') {
        this.loadConfigs(this.user.role);
      }
    },
    ensureAiContextLoaded: function () {
      if (!this.user) return;
      this.loadMasterProduk(false);
      this.loadMasterKategoriProduk(false);
      this.loadMasterExpedisi(false);
      this.loadMasterAsalPesanan(false);
      this.loadMasterStatusShopee(false);
      if (!this.unsubPesanan) {
        this.pesananLimit = 80;
        this.subscribePesananList({});
      }
      if (!this.unsubSablon) {
        this.sablonLimit = 60;
        this.subscribeSablonList();
      }
    },
    isCacheValid: function (cacheKey, hasData) {
      if (!hasData) return false;
      var ts = this.cacheTimestamps && this.cacheTimestamps[cacheKey];
      return Boolean(ts && Date.now() - ts < MASTER_CACHE_TTL_MS);
    },
    loadMasterProduk: async function (force) {
      if (force === false && this.isCacheValid('produk', this.produkList.length > 0)) return;
      this.loadingProduk = true;
      try {
        this.produkList = await ZcpMasterService.fetchProduk();
        this.cacheTimestamps.produk = Date.now();
        if (force !== false) this.refreshSidebarCounts(true);
      } catch (err) {
        this.addToast({
          type: 'error',
          message: 'Gagal memuat Master Produk: ' + ((err && err.message) || 'Akses ditolak')
        });
      } finally {
        this.loadingProduk = false;
      }
    },
    loadMasterKategoriProduk: async function (force) {
      if (
        force === false &&
        this.isCacheValid('kategoriProduk', this.kategoriProdukList.length > 0)
      ) {
        return;
      }
      this.loadingKategoriProduk = true;
      try {
        this.kategoriProdukList = await ZcpMasterService.fetchKategoriProduk();
        this.cacheTimestamps.kategoriProduk = Date.now();
        if (force !== false) this.refreshSidebarCounts(true);
      } catch (err) {
        this.addToast({
          type: 'error',
          message:
            'Gagal memuat Master Kategori Produk: ' + ((err && err.message) || 'Akses ditolak')
        });
      } finally {
        this.loadingKategoriProduk = false;
      }
    },
    loadMasterExpedisi: async function (force) {
      if (force === false && this.isCacheValid('expedisi', this.expedisiList.length > 0)) return;
      this.loadingExpedisi = true;
      try {
        this.expedisiList = await ZcpMasterService.fetchExpedisi();
        this.cacheTimestamps.expedisi = Date.now();
        if (force !== false) this.refreshSidebarCounts(true);
      } catch (err) {
        this.addToast({
          type: 'error',
          message: 'Gagal memuat Master Expedisi: ' + ((err && err.message) || 'Akses ditolak')
        });
      } finally {
        this.loadingExpedisi = false;
      }
    },
    loadMasterAsalPesanan: async function (force) {
      if (force === false && this.isCacheValid('asalPesanan', this.asalPesananList.length > 0)) {
        return;
      }
      this.loadingAsalPesanan = true;
      try {
        this.asalPesananList = await ZcpMasterService.fetchAsalPesanan();
        this.cacheTimestamps.asalPesanan = Date.now();
        if (force !== false) this.refreshSidebarCounts(true);
      } catch (err) {
        this.addToast({
          type: 'error',
          message:
            'Gagal memuat Master Asal Pesanan: ' + ((err && err.message) || 'Akses ditolak')
        });
      } finally {
        this.loadingAsalPesanan = false;
      }
    },
    loadMasterStatusShopee: async function (force) {
      if (
        force === false &&
        this.isCacheValid('statusShopee', this.statusShopeeList.length > 0)
      ) {
        return;
      }
      this.loadingStatusShopee = true;
      try {
        this.statusShopeeList = await ZcpMasterService.fetchStatusShopee();
        this.cacheTimestamps.statusShopee = Date.now();
        if (force !== false) this.refreshSidebarCounts(true);
      } catch (err) {
        this.addToast({
          type: 'error',
          message:
            'Gagal memuat Master Status Pesanan Shopee: ' +
            ((err && err.message) || 'Akses ditolak')
        });
      } finally {
        this.loadingStatusShopee = false;
      }
    },
    loadMasterGroupSablon: async function (force) {
      if (
        force === false &&
        this.isCacheValid('groupSablon', this.groupSablonList.length > 0)
      ) {
        return;
      }
      this.loadingGroupSablon = true;
      try {
        this.groupSablonList = await ZcpMasterService.fetchGroupSablon();
        this.cacheTimestamps.groupSablon = Date.now();
      } catch (err) {
        this.addToast({
          type: 'error',
          message:
            'Gagal memuat Master Group Sablon: ' + ((err && err.message) || 'Akses ditolak')
        });
      } finally {
        this.loadingGroupSablon = false;
      }
    },
    loadMasterHelper: async function (force) {
      if (force === false && this.isCacheValid('helper', this.helperList.length > 0)) {
        return;
      }
      this.loadingHelper = true;
      try {
        this.helperList = await ZcpMasterService.fetchHelper();
        this.cacheTimestamps.helper = Date.now();
        if (force !== false) this.refreshSidebarCounts(true);
      } catch (err) {
        this.addToast({
          type: 'error',
          message: 'Gagal memuat Master Helper: ' + ((err && err.message) || 'Akses ditolak')
        });
      } finally {
        this.loadingHelper = false;
      }
    },
    loadMasterTugasHelper: async function (force) {
      if (
        force === false &&
        this.isCacheValid('tugasHelper', this.tugasHelperList.length > 0)
      ) {
        return;
      }
      this.loadingTugasHelper = true;
      try {
        this.tugasHelperList = await ZcpMasterService.fetchTugasHelper();
        this.cacheTimestamps.tugasHelper = Date.now();
        if (force !== false) this.refreshSidebarCounts(true);
      } catch (err) {
        this.addToast({
          type: 'error',
          message:
            'Gagal memuat Master Tugas Helper: ' + ((err && err.message) || 'Akses ditolak')
        });
      } finally {
        this.loadingTugasHelper = false;
      }
    },
    subscribeAbsensiWeeksList: function () {
      if (typeof this.unsubAbsensiWeeks === 'function') {
        this.unsubAbsensiWeeks();
        this.unsubAbsensiWeeks = null;
      }
      if (!this.user || !ZcpAttendanceService || !ZcpAttendanceService.subscribeGeneratedWeeks) return;
      var self = this;
      var curWk = ZcpAttendanceService.toIsoWeekString(new Date());
      this.unsubAbsensiWeeks = ZcpAttendanceService.subscribeGeneratedWeeks(
        function (list) {
          self.absensiWeeksList = list;
          self.currentWeekAbsensiGenerated = list.some(function (w) {
            return w && w.weekKey === curWk;
          });
        },
        function () {
          // Abaikan jika gagal subscribe metadata minggu
        }
      );
    },
    checkCurrentWeekAbsensi: async function () {
      if (!this.user || this.user.role !== 'superadmin' || !ZcpAttendanceService) return;
      try {
        var curWk = ZcpAttendanceService.toIsoWeekString(new Date());
        var doc = await ZcpAttendanceService.fetchGeneratedWeek(curWk);
        this.currentWeekAbsensiGenerated = Boolean(doc);
      } catch (e) {
        // Abaikan jika gagal cek awal
      }
    },
    generateCurrentWeekAbsensi: async function () {
      if (!this.user || this.user.role !== 'superadmin' || this.generatingWeeklyAbsensi) return;
      this.generatingWeeklyAbsensi = true;
      try {
        if (!this.usersLoaded) {
          await this.loadUsers(true);
        }
        var curWk = ZcpAttendanceService.toIsoWeekString(new Date());
        var res = await ZcpAttendanceService.generateWeeklyAttendance(this.staffList, curWk);
        this.currentWeekAbsensiGenerated = true;
        this.dismissedAbsensiBanner = true;
        this.addToast({
          type: 'success',
          message:
            res.createdCount > 0
              ? 'Data absensi minggu ini dibuat untuk ' +
                res.employeeCount +
                ' karyawan & admin (' +
                res.createdCount +
                ' entri baru).'
              : 'Data absensi minggu ini sudah lengkap untuk ' +
                res.employeeCount +
                ' karyawan & admin.'
        });
      } catch (err) {
        this.addToast({
          type: 'error',
          message: (err && err.message) || 'Gagal membuat data absensi mingguan.'
        });
      } finally {
        this.generatingWeeklyAbsensi = false;
      }
    },
    subscribeAbsensiList: function () {
      if (typeof this.unsubAbsensi === 'function') {
        this.unsubAbsensi();
        this.unsubAbsensi = null;
      }
      if (!this.user || !ZcpAttendanceService) return;
      var self = this;
      this.loadingAbsensi = true;
      this.unsubAbsensi = ZcpAttendanceService.subscribeAbsensi(
        this.user,
        function (list) {
          self.absensiList = list;
          self.loadingAbsensi = false;
        },
        function (err) {
          self.loadingAbsensi = false;
          self.addToast({
            type: 'error',
            message: 'Gagal memuat Absensi: ' + ((err && err.message) || 'Akses ditolak')
          });
        }
      );
    },
    subscribeJamKerjaList: function () {
      if (typeof this.unsubJamKerja === 'function') {
        this.unsubJamKerja();
        this.unsubJamKerja = null;
      }
      if (!this.user || !ZcpWorkHoursService) return;
      var self = this;
      this.loadingJamKerja = true;
      this.unsubJamKerja = ZcpWorkHoursService.subscribeJamKerja(
        this.user,
        function (list) {
          self.jamKerjaList = list;
          self.loadingJamKerja = false;
        },
        function (err) {
          self.loadingJamKerja = false;
          self.addToast({
            type: 'error',
            message: 'Gagal memuat Jam Kerja: ' + ((err && err.message) || 'Akses ditolak')
          });
        }
      );
    },
    subscribeHelperTaskLogsList: function () {
      if (typeof this.unsubHelperTaskLogs === 'function') {
        this.unsubHelperTaskLogs();
        this.unsubHelperTaskLogs = null;
      }
      if (!this.user || !ZcpHelperTaskService) return;
      var self = this;
      this.loadingHelperTasks = true;
      this.unsubHelperTaskLogs = ZcpHelperTaskService.subscribeHelperTasks(
        function (list) {
          self.helperTaskLogs = list;
          self.loadingHelperTasks = false;
        },
        function (err) {
          self.loadingHelperTasks = false;
          self.addToast({
            type: 'error',
            message: 'Gagal memuat Tugas Helper: ' + ((err && err.message) || 'Akses ditolak')
          });
        }
      );
    },
    subscribeBoronganRequestsList: function () {
      if (typeof this.unsubBoronganRequests === 'function') {
        this.unsubBoronganRequests();
        this.unsubBoronganRequests = null;
      }
      if (!this.user || !ZcpBoronganService) return;
      var self = this;
      this.loadingBoronganRequests = true;
      this.unsubBoronganRequests = ZcpBoronganService.subscribeRequests(
        this.user,
        function (list) {
          self.boronganRequestsList = list;
          self.loadingBoronganRequests = false;
        },
        function () {
          self.loadingBoronganRequests = false;
        }
      );
    },
    subscribePesananList: function (options, subMeta) {
      if (typeof this.unsubPesanan === 'function') {
        this.unsubPesanan();
        this.unsubPesanan = null;
      }
      if (options !== undefined) {
        this.pesananQueryOptions = options || {};
      }
      var self = this;
      var meta = subMeta && typeof subMeta === 'object' ? subMeta : {};
      var initialSnapshotDone = false;
      if (!meta.silentLoading) {
        this.loadingPesanan = true;
      }
      this.unsubPesanan = ZcpPesananService.subscribePesanan(
        function (list, hasMore) {
          if (
            (self.currentPage === 'pesanan' && self.pesananServerFilters) ||
            (self.currentPage === 'operasional' && self.operasionalServerFilters)
          ) {
            return;
          }
          self.pesananList = list;
          self.hasMorePesanan = Boolean(hasMore);
          self.loadingPesanan = false;
          if (!initialSnapshotDone) {
            initialSnapshotDone = true;
            return;
          }
          self.refreshSidebarCounts(true);
          if (self.currentPage === 'pesanan' || self.currentPage === 'operasional') {
            self.refreshPesananStats();
            self.refreshStatusTabCounts(self.currentPage);
          }
        },
        function (err) {
          self.loadingPesanan = false;
          self.addToast({
            type: 'error',
            message: 'Gagal memuat Pesanan: ' + ((err && err.message) || 'Akses ditolak')
          });
        },
        this.pesananLimit,
        this.pesananQueryOptions
      );
    },
    hasActiveOrderFilters: function (filters) {
      if (!filters || typeof filters !== 'object') return false;
      var search = String(filters.search || '').trim();
      var statusFilter = String(filters.statusFilter || 'all').trim();
      var asal = String(filters.asal || '').trim();
      var kategori = String(filters.kategori || '').trim();
      var produk = String(filters.produk || '').trim();
      var statusShopee = String(filters.statusShopee || '').trim();
      var deadlineFilter = String(filters.deadlineFilter || 'all').trim();
      var sortOrder = String(filters.sortOrder || 'newest').trim();
      return Boolean(
        search ||
          (statusFilter && statusFilter !== 'all') ||
          asal ||
          kategori ||
          produk ||
          statusShopee ||
          (deadlineFilter && deadlineFilter !== 'all') ||
          (sortOrder && sortOrder !== 'newest')
      );
    },
    fetchPesananPageServer: async function (targetPage, filters, options) {
      if (!this.user || !ZcpPesananService || typeof ZcpPesananService.queryPesananServer !== 'function') {
        return;
      }
      var page = targetPage === 'operasional' ? 'operasional' : 'pesanan';
      var raw = filters && typeof filters === 'object' ? filters : {};
      var opts = options && typeof options === 'object' ? options : {};
      var normalized = {
        search: String(raw.search || '').trim(),
        statusFilter: raw.statusFilter || 'all',
        showCompleted:
          page === 'operasional'
            ? raw.showCompleted !== undefined
              ? Boolean(raw.showCompleted)
              : this.showCompletedInOperasional
            : raw.showCompleted !== undefined
              ? Boolean(raw.showCompleted)
              : true,
        asal: String(raw.asal || '').trim(),
        kategori: String(raw.kategori || '').trim(),
        produk: String(raw.produk || '').trim(),
        statusShopee: String(raw.statusShopee || '').trim(),
        deadlineFilter: raw.deadlineFilter || 'all',
        sortOrder: raw.sortOrder || 'newest'
      };

      var active = this.hasActiveOrderFilters(normalized);
      if (page === 'pesanan') {
        this.pesananServerFilters = active ? normalized : null;
      } else {
        this.operasionalServerFilters = active ? normalized : null;
      }

      if (typeof this.unsubPesanan === 'function') {
        this.unsubPesanan();
        this.unsubPesanan = null;
      }

      if (opts.resetCursors) {
        this.pesananPage = 1;
        this.pesananCursorStack = [null];
        this.pesananLastDoc = null;
      }

      var targetPageNum =
        Number(opts.page) > 0 ? Math.floor(Number(opts.page)) : this.pesananPage;
      var pageSize =
        Number(opts.pageSize) > 0
          ? this.normalizeServerPageSize(opts.pageSize)
          : this.normalizeServerPageSize(this.pesananPageSize);
      var startAfterDoc =
        targetPageNum > 1 ? this.pesananCursorStack[targetPageNum - 1] || null : null;

      this.pesananQuerySeq += 1;
      var seq = this.pesananQuerySeq;
      this.loadingPesananQuery = true;
      if (opts.initialLoad) {
        this.loadingPesanan = true;
      }

      try {
        var res = await ZcpPesananService.queryPesananServer(normalized, {
          pageSize: pageSize,
          startAfterDoc: startAfterDoc
        });
        if (seq !== this.pesananQuerySeq || this.currentPage !== page) {
          return;
        }
        var items = Array.isArray(res && res.items) ? res.items : [];
        if (items.length === 0 && targetPageNum > 1) {
          // Jika halaman terakhir kosong setelah penghapusan, kembali 1 halaman
          var fallbackPage = targetPageNum - 1;
          this.pesananCursorStack = this.pesananCursorStack.slice(0, fallbackPage);
          this.loadingPesanan = false;
          this.loadingPesananQuery = false;
          this.fetchPesananPageServer(page, normalized, { page: fallbackPage });
          return;
        }
        this.pesananList = items;
        this.hasMorePesanan = Boolean(res && res.hasMore);
        this.pesananLastDoc = (res && res.lastDoc) || null;
        this.pesananPage = targetPageNum;
        this.pesananPageSize = pageSize;
        this.loadingPesanan = false;
        this.loadingPesananQuery = false;
      } catch (err) {
        if (seq !== this.pesananQuerySeq) return;
        this.loadingPesanan = false;
        this.loadingPesananQuery = false;
        this.addToast({
          type: 'error',
          message: 'Gagal memuat pesanan dari server: ' + ((err && err.message) || 'Terjadi kesalahan')
        });
      }
    },
    runServerPesananQuery: function (targetPage, filters, options) {
      return this.fetchPesananPageServer(
        targetPage,
        filters,
        Object.assign({ page: 1, resetCursors: true }, options || {})
      );
    },
    onQueryPesananServer: function (filters) {
      this.fetchPesananPageServer('pesanan', filters, { page: 1, resetCursors: true });
    },
    onQueryOperasionalServer: function (filters) {
      this.fetchPesananPageServer('operasional', filters, { page: 1, resetCursors: true });
    },
    onNextPesananPage: function () {
      if (
        (this.currentPage !== 'pesanan' && this.currentPage !== 'operasional') ||
        !this.hasMorePesanan ||
        !this.pesananLastDoc ||
        this.loadingPesananQuery
      ) {
        return;
      }
      var nextPage = this.pesananPage + 1;
      var nextStack = this.pesananCursorStack.slice(0, nextPage - 1);
      nextStack.push(this.pesananLastDoc);
      this.pesananCursorStack = nextStack;
      var filters =
        this.currentPage === 'operasional'
          ? this.operasionalServerFilters || { showCompleted: this.showCompletedInOperasional }
          : this.pesananServerFilters || {};
      this.fetchPesananPageServer(this.currentPage, filters, { page: nextPage });
    },
    onPrevPesananPage: function () {
      if (
        (this.currentPage !== 'pesanan' && this.currentPage !== 'operasional') ||
        this.pesananPage <= 1 ||
        this.loadingPesananQuery
      ) {
        return;
      }
      var prevPage = this.pesananPage - 1;
      this.pesananCursorStack = this.pesananCursorStack.slice(0, prevPage);
      var filters =
        this.currentPage === 'operasional'
          ? this.operasionalServerFilters || { showCompleted: this.showCompletedInOperasional }
          : this.pesananServerFilters || {};
      this.fetchPesananPageServer(this.currentPage, filters, { page: prevPage });
    },
    onChangePesananPageSize: function (nextSize) {
      if (this.currentPage !== 'pesanan' && this.currentPage !== 'operasional') return;
      this.pesananPageSize = this.normalizeServerPageSize(nextSize);
      var filters =
        this.currentPage === 'operasional'
          ? this.operasionalServerFilters || { showCompleted: this.showCompletedInOperasional }
          : this.pesananServerFilters || {};
      this.fetchPesananPageServer(this.currentPage, filters, {
        page: 1,
        pageSize: this.pesananPageSize,
        resetCursors: true
      });
    },
    onRefreshOrders: function () {
      if (this.currentPage === 'pesanan') {
        this.refreshPesananStats();
        this.refreshStatusTabCounts('pesanan');
        this.refreshSidebarCounts(true);
        this.fetchPesananPageServer('pesanan', this.pesananServerFilters || {}, {
          page: this.pesananPage
        });
      } else if (this.currentPage === 'operasional') {
        this.refreshPesananStats();
        this.refreshStatusTabCounts('operasional');
        this.refreshSidebarCounts(true);
        this.fetchPesananPageServer(
          'operasional',
          this.operasionalServerFilters || { showCompleted: this.showCompletedInOperasional },
          { page: this.pesananPage }
        );
      }
    },
    fetchProdukPageServer: async function (filters, options) {
      if (!this.user || !ZcpMasterService) return;
      var raw = filters && typeof filters === 'object' ? filters : {};
      var opts = options && typeof options === 'object' ? options : {};
      var normalized = {
        search: String(raw.search || '').trim(),
        kategori: String(raw.kategori || '').trim()
      };
      this.produkServerFilters = normalized;

      if (opts.resetCursors) {
        this.produkPage = 1;
        this.produkCursorStack = [null];
        this.produkLastDoc = null;
      }

      var targetPageNum =
        Number(opts.page) > 0 ? Math.floor(Number(opts.page)) : this.produkPage;
      var pageSize =
        Number(opts.pageSize) > 0
          ? this.normalizeServerPageSize(opts.pageSize)
          : this.normalizeServerPageSize(this.produkPageSize);
      var startAfterDoc =
        targetPageNum > 1 ? this.produkCursorStack[targetPageNum - 1] || null : null;

      this.produkQuerySeq += 1;
      var seq = this.produkQuerySeq;
      this.loadingProdukQuery = true;
      if (opts.initialLoad) {
        this.loadingProduk = true;
      }

      try {
        var res;
        if (typeof ZcpMasterService.queryProdukPageServer === 'function') {
          res = await ZcpMasterService.queryProdukPageServer(normalized, {
            pageSize: pageSize,
            startAfterDoc: startAfterDoc
          });
        } else {
          var all = await ZcpMasterService.fetchProduk();
          res = { items: all.slice(0, pageSize), hasMore: all.length > pageSize, lastDoc: null };
        }
        if (
          seq !== this.produkQuerySeq ||
          (this.currentPage !== 'master-data' && this.currentPage !== 'manajemen-harga')
        ) {
          return;
        }
        var items = Array.isArray(res && res.items) ? res.items : [];
        if (items.length === 0 && targetPageNum > 1) {
          var fallbackPage = targetPageNum - 1;
          this.produkCursorStack = this.produkCursorStack.slice(0, fallbackPage);
          this.loadingProduk = false;
          this.loadingProdukQuery = false;
          this.fetchProdukPageServer(normalized, { page: fallbackPage });
          return;
        }
        this.produkPageList = items;
        this.hasMoreProduk = Boolean(res && res.hasMore);
        this.produkLastDoc = (res && res.lastDoc) || null;
        this.produkPage = targetPageNum;
        this.produkPageSize = pageSize;
        this.loadingProduk = false;
        this.loadingProdukQuery = false;
      } catch (err) {
        if (seq !== this.produkQuerySeq) return;
        this.loadingProduk = false;
        this.loadingProdukQuery = false;
        this.addToast({
          type: 'error',
          message: 'Gagal memuat Master Produk dari server: ' + ((err && err.message) || 'Terjadi kesalahan')
        });
      }
    },
    onQueryProdukServer: function (filters) {
      var raw = filters && typeof filters === 'object' ? filters : {};
      if (raw.pageSize) {
        this.produkPageSize = this.normalizeServerPageSize(raw.pageSize);
      }
      this.fetchProdukPageServer(
        { search: raw.search || '', kategori: raw.kategori || '' },
        { page: 1, pageSize: this.produkPageSize, resetCursors: true }
      );
    },
    onNextProdukPage: function () {
      if (
        (this.currentPage !== 'master-data' && this.currentPage !== 'manajemen-harga') ||
        !this.hasMoreProduk ||
        !this.produkLastDoc ||
        this.loadingProdukQuery
      ) {
        return;
      }
      var nextPage = this.produkPage + 1;
      var nextStack = this.produkCursorStack.slice(0, nextPage - 1);
      nextStack.push(this.produkLastDoc);
      this.produkCursorStack = nextStack;
      this.fetchProdukPageServer(this.produkServerFilters, { page: nextPage });
    },
    onPrevProdukPage: function () {
      if (
        (this.currentPage !== 'master-data' && this.currentPage !== 'manajemen-harga') ||
        this.produkPage <= 1 ||
        this.loadingProdukQuery
      ) {
        return;
      }
      var prevPage = this.produkPage - 1;
      this.produkCursorStack = this.produkCursorStack.slice(0, prevPage);
      this.fetchProdukPageServer(this.produkServerFilters, { page: prevPage });
    },
    onChangeProdukPageSize: function (nextSize) {
      if (this.currentPage !== 'master-data' && this.currentPage !== 'manajemen-harga') return;
      this.produkPageSize = this.normalizeServerPageSize(nextSize);
      this.fetchProdukPageServer(this.produkServerFilters, {
        page: 1,
        pageSize: this.produkPageSize,
        resetCursors: true
      });
    },
    onRefreshProdukPage: function () {
      this.cacheTimestamps.produk = 0;
      this.refreshMasterCounts();
      this.refreshSidebarCounts(true);
      if (this.currentPage === 'master-data' || this.currentPage === 'manajemen-harga') {
        this.fetchProdukPageServer(this.produkServerFilters, { page: this.produkPage });
      }
    },
    onNeedPesananForGroup: async function () {
      if (!this.user || this.currentPage !== 'master-data' || this.masterGroupPesananLoaded) {
        return;
      }
      this.masterGroupPesananLoaded = true;
      try {
        this.pesananList = await ZcpPesananService.fetchRecentPesanan(60);
      } catch (err) {
        this.masterGroupPesananLoaded = false;
      }
    },
    subscribeSablonList: function () {
      if (typeof this.unsubSablon === 'function') {
        this.unsubSablon();
        this.unsubSablon = null;
      }
      var self = this;
      var initialSnapshotDone = false;
      this.loadingSablon = true;
      this.unsubSablon = ZcpSablonService.subscribeSablon(
        function (list, hasMore) {
          self.sablonList = list;
          self.hasMoreSablon = Boolean(hasMore);
          self.loadingSablon = false;
          if (!initialSnapshotDone) {
            initialSnapshotDone = true;
            return;
          }
          self.refreshSidebarCounts(true);
          if (self.currentPage === 'sablon') {
            self.refreshSablonStats();
          }
        },
        function (err) {
          self.loadingSablon = false;
          self.addToast({
            type: 'error',
            message: 'Gagal memuat Manajemen Sablon: ' + ((err && err.message) || 'Akses ditolak')
          });
        },
        this.sablonLimit
      );
    },
    onRequestPesananPageSize: function (nextSize) {
      var needed = nextSize === 'all' ? 500 : Number(nextSize) || 10;
      if (needed > this.pesananLimit) {
        this.pesananLimit = needed;
        if (this.currentPage === 'pesanan' && this.pesananServerFilters) {
          this.runServerPesananQuery('pesanan', this.pesananServerFilters);
          return;
        }
        if (this.currentPage === 'operasional' && this.operasionalServerFilters) {
          this.runServerPesananQuery('operasional', this.operasionalServerFilters);
          return;
        }
        this.subscribePesananList();
      }
    },
    onRequestSablonPageSize: function (nextSize) {
      var needed = nextSize === 'all' ? 500 : Number(nextSize) || 10;
      if (needed > this.sablonLimit) {
        this.sablonLimit = needed;
        this.subscribeSablonList();
      }
    },
    loadMorePesanan: function () {
      this.pesananLimit += 50;
      if (this.currentPage === 'pesanan' && this.pesananServerFilters) {
        this.runServerPesananQuery('pesanan', this.pesananServerFilters);
        return;
      }
      if (this.currentPage === 'operasional' && this.operasionalServerFilters) {
        this.runServerPesananQuery('operasional', this.operasionalServerFilters);
        return;
      }
      this.subscribePesananList();
    },
    loadMoreSablon: function () {
      this.sablonLimit += 50;
      this.subscribeSablonList();
    },
    loadUsers: async function (force) {
      if (!this.user) return;
      if (force === false && this.isCacheValid('users', this.usersLoaded)) return;
      if (this.loadingUsers && !force) return;
      this.loadingUsers = true;
      try {
        this.usersList = await ZcpUserService.fetchUsers();
        this.usersLoaded = true;
        this.cacheTimestamps.users = Date.now();
        if (force !== false) this.refreshSidebarCounts(true);
      } catch (err) {
        this.addToast({
          type: 'error',
          message: 'Gagal memuat Akun Karyawan: ' + ((err && err.message) || 'Akses ditolak')
        });
      } finally {
        this.loadingUsers = false;
      }
    },
    loadLogs: async function (reset) {
      if (!this.user || this.user.role !== 'superadmin') return;
      var isReset = reset !== false;
      if (isReset) {
        this.loadingLogs = true;
        this.lastLogDoc = null;
      } else {
        if (!this.hasMoreLogs || this.loadingMoreLogs) return;
        this.loadingMoreLogs = true;
      }

      try {
        var res = await ZcpActivityLogService.fetchLogs({
          limitCount: 100,
          startAfterDoc: isReset ? null : this.lastLogDoc
        });
        if (isReset) {
          this.logsList = res.items;
          this.logsLoaded = true;
        } else {
          this.logsList = this.logsList.concat(res.items);
        }
        this.lastLogDoc = res.lastDoc;
        this.hasMoreLogs = Boolean(res.hasMore);
      } catch (err) {
        this.addToast({
          type: 'error',
          message: 'Gagal memuat Log Aktivitas: ' + ((err && err.message) || 'Akses ditolak')
        });
      } finally {
        this.loadingLogs = false;
        this.loadingMoreLogs = false;
      }
    },
    cleanupPageDataSubscriptions: function () {
      if (typeof this.unsubPesanan === 'function') {
        this.unsubPesanan();
        this.unsubPesanan = null;
      }
      if (typeof this.unsubSablon === 'function') {
        this.unsubSablon();
        this.unsubSablon = null;
      }
      if (typeof this.unsubBoronganRequests === 'function') {
        this.unsubBoronganRequests();
        this.unsubBoronganRequests = null;
      }
      if (typeof this.unsubAbsensi === 'function') {
        this.unsubAbsensi();
        this.unsubAbsensi = null;
      }
      if (typeof this.unsubAbsensiWeeks === 'function') {
        this.unsubAbsensiWeeks();
        this.unsubAbsensiWeeks = null;
      }
      if (typeof this.unsubJamKerja === 'function') {
        this.unsubJamKerja();
        this.unsubJamKerja = null;
      }
      if (typeof this.unsubHelperTaskLogs === 'function') {
        this.unsubHelperTaskLogs();
        this.unsubHelperTaskLogs = null;
      }
      this.pesananList = [];
      this.sablonList = [];
      this.boronganRequestsList = [];
      this.absensiList = [];
      this.jamKerjaList = [];
      this.helperTaskLogs = [];
      this.logsList = [];
      this.logsLoaded = false;
      this.lastLogDoc = null;
      this.hasMoreLogs = false;
      this.hasMorePesanan = false;
      this.pesananPage = 1;
      this.pesananCursorStack = [null];
      this.pesananLastDoc = null;
      this.hasMoreSablon = false;
      this.pesananQueryOptions = {};
      this.pesananServerFilters = null;
      this.operasionalServerFilters = null;
      this.loadingPesananQuery = false;
      this.pesananQuerySeq += 1;
      this.produkPageList = [];
      this.produkPage = 1;
      this.produkCursorStack = [null];
      this.produkLastDoc = null;
      this.hasMoreProduk = false;
      this.loadingProdukQuery = false;
      this.produkQuerySeq += 1;
      this.masterGroupPesananLoaded = false;
      this.loadingPesanan = false;
      this.loadingSablon = false;
      this.loadingBoronganRequests = false;
      this.loadingAbsensi = false;
      this.loadingJamKerja = false;
      this.loadingHelperTasks = false;
      this.loadingLogs = false;
      this.loadingMoreLogs = false;
    },
    cleanupMasterSubscriptions: function () {
      this.stopShopeeAutoSyncTimer();
      if (typeof this.unsubShopeeSyncState === 'function') {
        this.unsubShopeeSyncState();
        this.unsubShopeeSyncState = null;
      }
      if (typeof this.unsubSettings === 'function') {
        this.unsubSettings();
        this.unsubSettings = null;
      }
      this.cleanupPageDataSubscriptions();
      this.produkList = [];
      this.produkPageList = [];
      this.produkPage = 1;
      this.produkPageSize = 10;
      this.produkCursorStack = [null];
      this.produkLastDoc = null;
      this.hasMoreProduk = false;
      this.loadingProdukQuery = false;
      this.produkServerFilters = { search: '', kategori: '' };
      this.masterGroupPesananLoaded = false;
      this.masterCounts = {
        produkCount: null,
        kategoriCount: null,
        expedisiCount: null,
        asalPesananCount: null,
        statusShopeeCount: null,
        groupSablonCount: null,
        helperCount: null,
        tugasHelperCount: null
      };
      this.pesananStats = {
        totalPesanan: null,
        activePesanan: null,
        donePesanan: null,
        totalPcs: null,
        activePcs: null,
        overduePesanan: null,
        urgentPesanan: null,
        unscheduledPesanan: null
      };
      this.kategoriProdukList = [];
      this.expedisiList = [];
      this.asalPesananList = [];
      this.statusShopeeList = [];
      this.groupSablonList = [];
      this.helperList = [];
      this.tugasHelperList = [];
      this.absensiWeeksList = [];
      this.currentWeekAbsensiGenerated = null;
      this.generatingWeeklyAbsensi = false;
      this.dismissedAbsensiBanner = false;
      this.usersList = [];
      this.usersLoaded = false;
      this.loadingProduk = false;
      this.loadingKategoriProduk = false;
      this.loadingExpedisi = false;
      this.loadingAsalPesanan = false;
      this.loadingStatusShopee = false;
      this.loadingGroupSablon = false;
      this.loadingHelper = false;
      this.loadingTugasHelper = false;
      this.loadingUsers = false;
      this.cacheTimestamps = {
        produk: 0,
        kategoriProduk: 0,
        expedisi: 0,
        asalPesanan: 0,
        statusShopee: 0,
        groupSablon: 0,
        helper: 0,
        tugasHelper: 0,
        users: 0,
        sidebarCounts: 0
      };
      if (ZcpSablonQueueService) {
        ZcpSablonQueueService.cleanupOnLogout();
      }
      this.produkFormState = {
        mode: 'create',
        produk: null
      };
      this.pesananLimit = 10;
      this.sablonLimit = 10;
      this.defaultPageSize = 10;
      this.showCompletedInOperasional = true;
      this.aiConfig = {
        geminiApiUrl:
          (ZcpSettingsService && ZcpSettingsService.DEFAULT_GEMINI_URL) ||
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        geminiApiKey: ''
      };
      this.driveConfig = {
        clientId: '',
        clientSecret: '',
        refreshToken: '',
        accessToken: '',
        rootFolderId: '',
        rootFolderName:
          (ZcpSettingsService && ZcpSettingsService.DEFAULT_DRIVE_ROOT_FOLDER) ||
          'ZCP_STORE_FILES'
      };
      if (ZcpDriveService && typeof ZcpDriveService.setConfig === 'function') {
        ZcpDriveService.setConfig(null);
      }
      this.shopeeOrdersForProfit = [];
      this.shopeePricingConfig = Object.assign(
        {},
        (ZcpSettingsService && ZcpSettingsService.DEFAULT_SHOPEE_PRICING_CONFIG) || {}
      );
      this.shopeeSyncState = null;
      this.loadingShopeeProfit = false;
      this.syncingShopee = false;
    },
    requestLogout: function () {
      var self = this;
      this.openConfirm({
        title: 'Keluar dari Aplikasi',
        message: 'Apakah Anda yakin ingin keluar dari sesi admin ZCP STORE?',
        confirmText: 'Keluar',
        variant: 'primary',
        onConfirm: async function () {
          var auth = ZcpFirebase && ZcpFirebase.getAuth();
          if (auth) {
            await auth.signOut();
          }
          self.sidebarOpen = false;
          self.addToast({
            type: 'info',
            message: 'Anda telah keluar dari aplikasi.'
          });
        }
      });
    }
  }
};
</script>
