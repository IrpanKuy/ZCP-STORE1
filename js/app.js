(function (global) {
  'use strict';

  var SUPERADMIN_ONLY_PAGES = ['akun-karyawan', 'log-aktivitas', 'pengaturan'];
  var MASTER_CACHE_TTL_MS = 5 * 60 * 1000;
  var SIDEBAR_COUNTS_TTL_MS = 45 * 1000;
  var VALID_PAGES = [
    'dashboard',
    'pesanan',
    'operasional',
    'sablon',
    'sablon-form',
    'borongan',
    'master-data',
    'akun-karyawan',
    'log-aktivitas',
    'pengaturan'
  ];

  function parseHashPage() {
    try {
      var raw = String(global.location.hash || '')
        .replace(/^#\/?/, '')
        .split('?')[0]
        .trim()
        .toLowerCase();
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
      if (global.location.hash !== target) {
        global.location.hash = target;
      }
    } catch (e) {
      // Abaikan jika hash tidak dapat diubah
    }
  }

  var PAGE_TITLES = {
    'master-data': { title: 'Master Data', breadcrumb: 'Master Data' },
    dashboard: { title: 'Dashboard', breadcrumb: 'Dashboard' },
    pesanan: { title: 'Pesanan', breadcrumb: 'Pesanan' },
    operasional: { title: 'Operasional', breadcrumb: 'Operasional' },
    sablon: { title: 'Manajemen Sablon', breadcrumb: 'Manajemen Sablon' },
    'sablon-form': { title: 'Buat Data Sablon', breadcrumb: 'Manajemen Sablon / Buat Sablon' },
    borongan: { title: 'Borongan', breadcrumb: 'Borongan' },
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
      if (global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch (e) {
      // Abaikan jika storage tidak tersedia
    }
    return 'light';
  }

  var app = Vue.createApp({
    components: {
      LoginView: global.ZcpComponents.LoginView,
      AppSidebar: global.ZcpComponents.AppSidebar,
      AppNavbar: global.ZcpComponents.AppNavbar,
      DashboardView: global.ZcpComponents.DashboardView,
      PesananView: global.ZcpComponents.PesananView,
      OperasionalView: global.ZcpComponents.OperasionalView,
      SablonView: global.ZcpComponents.SablonView,
      SablonFormView: global.ZcpComponents.SablonFormView,
      BoronganView: global.ZcpComponents.BoronganView,
      MasterDataView: global.ZcpComponents.MasterDataView,
      AkunKaryawanView: global.ZcpComponents.AkunKaryawanView,
      ActivityLogView: global.ZcpComponents.ActivityLogView,
      PengaturanView: global.ZcpComponents.PengaturanView,
      AiChatbot: global.ZcpComponents.AiChatbot,
      SablonSaveToastStack: global.ZcpComponents.SablonSaveToastStack,
      ComingSoonView: global.ZcpComponents.ComingSoonView
    },
    data: function () {
      return {
        firebaseReady: Boolean(global.ZcpFirebase && global.ZcpFirebase.isConfigured()),
        authLoading: true,
        user: null,
        currentPage: 'dashboard',
        defaultPageSize: 10,
        showCompletedInOperasional: true,
        aiConfig: {
          geminiApiUrl:
            (global.ZcpSettingsService && global.ZcpSettingsService.DEFAULT_GEMINI_URL) ||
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
            (global.ZcpSettingsService && global.ZcpSettingsService.DEFAULT_DRIVE_ROOT_FOLDER) ||
            'ZCP_STORE_FILES'
        },
        theme: detectInitialTheme(),
        sidebarOpen: false,
        produkList: [],
        kategoriProdukList: [],
        expedisiList: [],
        asalPesananList: [],
        statusShopeeList: [],
        pesananList: [],
        sablonList: [],
        boronganRequestsList: [],
        usersList: [],
        logsList: [],
        loadingProduk: false,
        loadingKategoriProduk: false,
        loadingExpedisi: false,
        loadingAsalPesanan: false,
        loadingStatusShopee: false,
        loadingPesanan: false,
        loadingSablon: false,
        loadingBoronganRequests: false,
        loadingUsers: false,
        loadingLogs: false,
        loadingMoreLogs: false,
        usersLoaded: false,
        logsLoaded: false,
        lastLogDoc: null,
        hasMoreLogs: false,
        pesananLimit: 10,
        hasMorePesanan: false,
        pesananQueryOptions: {},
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
          usersCount: 0,
          boronganBadgeCount: 0
        },
        cacheTimestamps: {
          produk: 0,
          kategoriProduk: 0,
          expedisi: 0,
          asalPesanan: 0,
          statusShopee: 0,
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
          totalPesanan: 0,
          activePesanan: 0,
          donePesanan: 0,
          totalPcs: null,
          activePcs: null,
          overduePesanan: null,
          urgentPesanan: null,
          unscheduledPesanan: null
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
        sablonFormState: global.ZcpSablonQueueService.formState,
        sablonAiQueue: global.ZcpSablonQueueService.aiQueue,
        sablonSaveJobs: global.ZcpSablonQueueService.saveJobs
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
        return PAGE_TITLES[this.currentPage] || PAGE_TITLES['master-data'];
      },
      hasUnsavedSablonDrafts: function () {
        return Boolean(
          global.ZcpSablonQueueService && global.ZcpSablonQueueService.hasUnsavedCreateDrafts()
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
      global.addEventListener('hashchange', this.onHashChange);
      this.initAuthListener();
    },
    beforeUnmount: function () {
      global.removeEventListener('hashchange', this.onHashChange);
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
        if (global.ZcpAlert && typeof global.ZcpAlert.toast === 'function') {
          global.ZcpAlert.toast(payload);
        }
      },
      openConfirm: function (options) {
        if (global.ZcpAlert && typeof global.ZcpAlert.confirm === 'function') {
          global.ZcpAlert.confirm(options);
        }
      },
      navigatePage: function (pageKey, opts) {
        var targetPage = VALID_PAGES.indexOf(pageKey) !== -1 ? pageKey : 'dashboard';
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
          if (global.ZcpActivityLogService) {
            global.ZcpActivityLogService.setCurrentActor(this.user);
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
          (global.ZcpSettingsService && global.ZcpSettingsService.DEFAULT_GEMINI_URL) ||
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
        this.aiConfig = {
          geminiApiUrl: (cfg && cfg.geminiApiUrl) || defaultUrl,
          geminiApiKey: (cfg && cfg.geminiApiKey) || ''
        };
      },
      onDriveConfigUpdated: function (cfg) {
        var defaultRoot =
          (global.ZcpSettingsService && global.ZcpSettingsService.DEFAULT_DRIVE_ROOT_FOLDER) ||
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
        if (global.ZcpDriveService && typeof global.ZcpDriveService.setConfig === 'function') {
          global.ZcpDriveService.setConfig(nextCfg);
        }
      },
      onAiDataMutated: function (info) {
        if (info && info.touchedMaster) {
          this.loadMasterProduk(true);
          this.loadMasterKategoriProduk(true);
          this.loadMasterExpedisi(true);
          this.loadMasterAsalPesanan(true);
          this.loadMasterStatusShopee(true);
        }
        this.refreshSidebarCounts(true);
      },
      openCreateSablonPage: function () {
        if (this.user && this.user.role === 'karyawan') return;
        if (this.sablonFormState.mode === 'edit' && !this.sablonAiQueue.running) {
          global.ZcpSablonQueueService.resetToCreate();
        }
        this.navigatePage('sablon-form');
      },
      openEditSablonPage: function (sablon) {
        if ((this.user && this.user.role === 'karyawan') || !sablon) return;
        if (
          global.ZcpSablonQueueService &&
          typeof global.ZcpSablonQueueService.isSablonIdInSaveQueue === 'function' &&
          global.ZcpSablonQueueService.isSablonIdInSaveQueue(sablon.id)
        ) {
          if (global.ZcpAlert) {
            global.ZcpAlert.warning(
              'Data sablon ini sedang dalam proses simpan di latar belakang. Tunggu hingga selesai sebelum mengedit lagi.'
            );
          }
          return;
        }
        if (this.sablonAiQueue.running) {
          if (global.ZcpAlert) {
            global.ZcpAlert.warning(
              'Tunggu atau hentikan antrian Isi Sisi Otomatis terlebih dahulu sebelum mengedit data sablon.'
            );
          }
          return;
        }
        var pMap = {};
        for (var i = 0; i < this.pesananList.length; i++) {
          pMap[this.pesananList[i].id] = this.pesananList[i];
        }
        global.ZcpSablonQueueService.loadForEdit(sablon, pMap);
        this.navigatePage('sablon-form');
      },
      openSablonFormFromNavbar: function () {
        this.navigatePage('sablon-form');
      },
      dismissSablonAiQueue: function () {
        if (global.ZcpSablonQueueService) {
          global.ZcpSablonQueueService.dismissNavbarStatus();
        }
      },
      dismissSablonSaveJob: function (jobId) {
        if (global.ZcpSablonQueueService) {
          global.ZcpSablonQueueService.dismissSaveJob(jobId);
        }
      },
      runSablonAiSingle: function (draftLocalId) {
        var self = this;
        global.ZcpSablonQueueService.runAiQueue([draftLocalId], {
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
            return global.ZcpSablonQueueService.draftHasSablonFiles(d);
          })
          .map(function (d) {
            return d.localId;
          });
        global.ZcpSablonQueueService.runAiQueue(ids, {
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
        global.ZcpSablonQueueService.stopAiQueue();
      },
      onSablonFormSaved: function () {
        this.navigatePage('sablon');
      },
      initAuthListener: function () {
        if (!this.firebaseReady) {
          this.authLoading = false;
          return;
        }
        var auth = global.ZcpFirebase.getAuth();
        var self = this;
        this.unsubAuth = auth.onAuthStateChanged(
          async function (authUser) {
            if (!authUser) {
              self.user = null;
              if (global.ZcpActivityLogService) {
                global.ZcpActivityLogService.setCurrentActor(null);
              }
              self.cleanupMasterSubscriptions();
              self.authLoading = false;
              return;
            }

            try {
              var profile = await global.ZcpUserService.getUserProfile(authUser);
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
              if (global.ZcpActivityLogService) {
                global.ZcpActivityLogService.setCurrentActor(profile);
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
          global.ZcpSettingsService &&
          typeof global.ZcpSettingsService.subscribeSettings === 'function'
        ) {
          await new Promise(function (resolve) {
            var resolved = false;
            self.unsubSettings = global.ZcpSettingsService.subscribeSettings(
              function (cfg) {
                var prevShowCompleted = self.showCompletedInOperasional;
                self.defaultPageSize = cfg.defaultPageSize;
                self.showCompletedInOperasional = cfg.showCompletedInOperasional !== false;
                if (resolved && self.currentPage === 'operasional' && prevShowCompleted !== self.showCompletedInOperasional) {
                  self.loadPageData('operasional');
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
      },
      loadConfigs: function () {
        var self = this;
        global.ZcpSettingsService.fetchAiConfig()
          .then(function (aiCfg) {
            self.aiConfig = aiCfg;
          })
          .catch(function () {
            // Abaikan jika aturan AI config belum terbit atau belum diisi
          });

        global.ZcpSettingsService.fetchDriveConfig()
          .then(function (driveCfg) {
            self.onDriveConfigUpdated(driveCfg);
          })
          .catch(function () {
            // Abaikan jika aturan Drive config belum terbit atau belum diisi
          });
      },
      refreshSidebarCounts: async function (force) {
        if (!this.user || !global.ZcpStatsService) return;
        if (
          force === false &&
          this.cacheTimestamps.sidebarCounts > 0 &&
          Date.now() - this.cacheTimestamps.sidebarCounts < SIDEBAR_COUNTS_TTL_MS
        ) {
          return;
        }
        try {
          this.sidebarCounts = await global.ZcpStatsService.fetchSidebarCounts(this.user);
          this.cacheTimestamps.sidebarCounts = Date.now();
        } catch (e) {
          // Abaikan jika gagal hitung agregasi
        }
      },
      refreshDashboardStats: async function () {
        if (!this.user || !global.ZcpStatsService) return;
        try {
          this.dashboardStats = await global.ZcpStatsService.fetchDashboardStats(this.user);
        } catch (e) {
          // Abaikan jika gagal hitung agregasi dashboard
        }
      },
      refreshPesananStats: async function () {
        if (!this.user || !global.ZcpStatsService) return;
        try {
          this.pesananStats = await global.ZcpStatsService.fetchPesananStats();
        } catch (e) {
          // Abaikan jika gagal hitung agregasi pesanan
        }
      },
      refreshSablonStats: async function () {
        if (!this.user || !global.ZcpStatsService) return;
        try {
          this.sablonStats = await global.ZcpStatsService.fetchSablonStats();
        } catch (e) {
          // Abaikan jika gagal hitung agregasi sablon
        }
      },
      loadRecentPesananForDashboard: async function (limitCount) {
        this.loadingPesanan = true;
        try {
          this.pesananList = await global.ZcpPesananService.fetchRecentPesanan(limitCount || 6);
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

        if (pageKey === 'dashboard') {
          this.refreshDashboardStats();
          this.loadRecentPesananForDashboard(6);
          return;
        }

        if (pageKey === 'pesanan') {
          this.pesananLimit = initialLimit;
          this.refreshPesananStats();
          this.subscribePesananList({});
          this.loadMasterProduk(false);
          this.loadMasterKategoriProduk(false);
          this.loadMasterExpedisi(false);
          this.loadMasterAsalPesanan(false);
          this.loadMasterStatusShopee(false);
          return;
        }

        if (pageKey === 'operasional') {
          this.pesananLimit = initialLimit;
          this.refreshPesananStats();
          this.subscribePesananList(
            this.showCompletedInOperasional ? {} : { statusSelesai: false }
          );
          this.loadMasterProduk(false);
          this.loadMasterKategoriProduk(false);
          this.loadMasterAsalPesanan(false);
          this.loadMasterStatusShopee(false);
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
          return;
        }

        if (pageKey === 'borongan') {
          this.pesananLimit = 300;
          this.subscribePesananList({ statusSelesai: true });
          this.subscribeBoronganRequestsList();
          this.loadUsers(false);
          return;
        }

        if (pageKey === 'master-data') {
          this.loadMasterProduk(false);
          this.loadMasterKategoriProduk(false);
          this.loadMasterExpedisi(false);
          this.loadMasterAsalPesanan(false);
          this.loadMasterStatusShopee(false);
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
          this.produkList = await global.ZcpMasterService.fetchProduk();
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
          this.kategoriProdukList = await global.ZcpMasterService.fetchKategoriProduk();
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
          this.expedisiList = await global.ZcpMasterService.fetchExpedisi();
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
          this.asalPesananList = await global.ZcpMasterService.fetchAsalPesanan();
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
          this.statusShopeeList = await global.ZcpMasterService.fetchStatusShopee();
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
      subscribeBoronganRequestsList: function () {
        if (typeof this.unsubBoronganRequests === 'function') {
          this.unsubBoronganRequests();
          this.unsubBoronganRequests = null;
        }
        if (!this.user || !global.ZcpBoronganService) return;
        var self = this;
        this.loadingBoronganRequests = true;
        this.unsubBoronganRequests = global.ZcpBoronganService.subscribeRequests(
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
      subscribePesananList: function (options) {
        if (typeof this.unsubPesanan === 'function') {
          this.unsubPesanan();
          this.unsubPesanan = null;
        }
        if (options !== undefined) {
          this.pesananQueryOptions = options || {};
        }
        var self = this;
        var initialSnapshotDone = false;
        this.loadingPesanan = true;
        this.unsubPesanan = global.ZcpPesananService.subscribePesanan(
          function (list, hasMore) {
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
      subscribeSablonList: function () {
        if (typeof this.unsubSablon === 'function') {
          this.unsubSablon();
          this.unsubSablon = null;
        }
        var self = this;
        var initialSnapshotDone = false;
        this.loadingSablon = true;
        this.unsubSablon = global.ZcpSablonService.subscribeSablon(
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
          this.usersList = await global.ZcpUserService.fetchUsers();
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
          var res = await global.ZcpActivityLogService.fetchLogs({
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
        this.pesananList = [];
        this.sablonList = [];
        this.boronganRequestsList = [];
        this.logsList = [];
        this.logsLoaded = false;
        this.lastLogDoc = null;
        this.hasMoreLogs = false;
        this.hasMorePesanan = false;
        this.hasMoreSablon = false;
        this.pesananQueryOptions = {};
        this.loadingPesanan = false;
        this.loadingSablon = false;
        this.loadingBoronganRequests = false;
        this.loadingLogs = false;
        this.loadingMoreLogs = false;
      },
      cleanupMasterSubscriptions: function () {
        if (typeof this.unsubSettings === 'function') {
          this.unsubSettings();
          this.unsubSettings = null;
        }
        this.cleanupPageDataSubscriptions();
        this.produkList = [];
        this.kategoriProdukList = [];
        this.expedisiList = [];
        this.asalPesananList = [];
        this.statusShopeeList = [];
        this.usersList = [];
        this.usersLoaded = false;
        this.loadingProduk = false;
        this.loadingKategoriProduk = false;
        this.loadingExpedisi = false;
        this.loadingAsalPesanan = false;
        this.loadingStatusShopee = false;
        this.loadingUsers = false;
        this.cacheTimestamps = {
          produk: 0,
          kategoriProduk: 0,
          expedisi: 0,
          asalPesanan: 0,
          statusShopee: 0,
          users: 0,
          sidebarCounts: 0
        };
        if (global.ZcpSablonQueueService) {
          global.ZcpSablonQueueService.cleanupOnLogout();
        }
        this.pesananLimit = 10;
        this.sablonLimit = 10;
        this.defaultPageSize = 10;
        this.showCompletedInOperasional = true;
        this.aiConfig = {
          geminiApiUrl:
            (global.ZcpSettingsService && global.ZcpSettingsService.DEFAULT_GEMINI_URL) ||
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
            (global.ZcpSettingsService && global.ZcpSettingsService.DEFAULT_DRIVE_ROOT_FOLDER) ||
            'ZCP_STORE_FILES'
        };
        if (global.ZcpDriveService && typeof global.ZcpDriveService.setConfig === 'function') {
          global.ZcpDriveService.setConfig(null);
        }
      },
      requestLogout: function () {
        var self = this;
        this.openConfirm({
          title: 'Keluar dari Aplikasi',
          message: 'Apakah Anda yakin ingin keluar dari sesi admin ZCP STORE?',
          confirmText: 'Keluar',
          variant: 'primary',
          onConfirm: async function () {
            var auth = global.ZcpFirebase && global.ZcpFirebase.getAuth();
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
  });

  app.component('table-pagination', global.ZcpComponents.TablePagination);
  app.component('file-preview-modal', global.ZcpComponents.FilePreviewModal);
  app.mount('#app');
})(window);
