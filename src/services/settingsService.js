/**
 * Service Firestore untuk Pengaturan Aplikasi (Default Pagination, dll.)
 */
import { ZcpFirebase, GAS_URL } from '../firebase-config.js';
import { ZcpActivityLogService } from './activityLogService.js';
import {
  DEFAULT_PRICING_CONFIG,
  normalizePricingConfig
} from './pricingCalculatorUtils.js';

var SETTINGS_COLLECTION = 'app_settings';
var GENERAL_DOC_ID = 'general';
var AI_CONFIG_DOC_ID = 'ai_config';
var DRIVE_CONFIG_DOC_ID = 'drive_config';
var SHOPEE_CONFIG_DOC_ID = 'shopee_config';
var SHOPEE_SYNC_STATE_DOC_ID = 'shopee_sync_state';
var SHOPEE_PRICING_CONFIG_DOC_ID = 'shopee_pricing_config';
var DEFAULT_GEMINI_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
var DEFAULT_DRIVE_ROOT_FOLDER = 'ZCP_STORE_FILES';
var ALLOWED_PAGE_SIZES = [10, 20, 50, 'all'];
var DEFAULT_SHOPEE_CONFIG = {
  gasUrl: GAS_URL || '',
  apiSecret: '',
  autoSyncEnabled: true,
  autoSyncIntervalSec: 120,
  syncDaysBack: 7,
  includeUnpaid: false,
  autoSetDeadlineFromShipByDate: false
};

function extractDriveFolderId(raw) {
  var val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return '';
  var folderMatch = val.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch && folderMatch[1]) {
    return folderMatch[1];
  }
  var idMatch = val.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch && idMatch[1]) {
    return idMatch[1];
  }
  return val.replace(/\/+$/, '');
}

function getDbOrThrow() {
  var db = ZcpFirebase && ZcpFirebase.getDb();
  if (!db) {
    throw new Error('Firebase belum dikonfigurasi.');
  }
  return db;
}

function normalizePageSize(val) {
  if (val === 'all') return 'all';
  var num = Number(val);
  if (num === 10 || num === 20 || num === 50) return num;
  return 10;
}

function normalizeShowCompletedInOperasional(val) {
  return val !== false;
}
export const ZcpSettingsService = {
  ALLOWED_PAGE_SIZES: ALLOWED_PAGE_SIZES,
  DEFAULT_GEMINI_URL: DEFAULT_GEMINI_URL,
  DEFAULT_DRIVE_ROOT_FOLDER: DEFAULT_DRIVE_ROOT_FOLDER,
  DEFAULT_SHOPEE_CONFIG: Object.assign({}, DEFAULT_SHOPEE_CONFIG),
  DEFAULT_SHOPEE_PRICING_CONFIG: Object.assign({}, DEFAULT_PRICING_CONFIG),
  normalizePageSize: normalizePageSize,
  normalizeShowCompletedInOperasional: normalizeShowCompletedInOperasional,
  extractDriveFolderId: extractDriveFolderId,

  fetchSettings: async function () {
    var db = getDbOrThrow();
    var doc = await db.collection(SETTINGS_COLLECTION).doc(GENERAL_DOC_ID).get();
    var data = doc.exists ? doc.data() || {} : {};
    return {
      defaultPageSize: normalizePageSize(data.defaultPageSize),
      showCompletedInOperasional: normalizeShowCompletedInOperasional(
        data.showCompletedInOperasional
      )
    };
  },

  subscribeSettings: function (onData, onError) {
    var db = getDbOrThrow();
    return db
      .collection(SETTINGS_COLLECTION)
      .doc(GENERAL_DOC_ID)
      .onSnapshot(
        function (doc) {
          var data = doc.exists ? doc.data() || {} : {};
          onData({
            defaultPageSize: normalizePageSize(data.defaultPageSize),
            showCompletedInOperasional: normalizeShowCompletedInOperasional(
              data.showCompletedInOperasional
            )
          });
        },
        function (error) {
          if (typeof onError === 'function') {
            onError(error);
          }
        }
      );
  },

  updateSettings: async function (payload) {
    var db = getDbOrThrow();
    var p = payload && typeof payload === 'object' ? payload : {};
    var actor =
      (ZcpActivityLogService && ZcpActivityLogService.getCurrentActor()) || {};

    var updateData = {
      updatedByUid: actor.uid || '',
      updatedByName: actor.nama || actor.email || 'Superadmin',
      updatedAt: ZcpFirebase.serverTimestamp()
    };

    var logTargets = [];
    var logDetails = [];

    if (p.defaultPageSize !== undefined) {
      var defaultPageSize = normalizePageSize(p.defaultPageSize);
      updateData.defaultPageSize = defaultPageSize;
      logTargets.push('Default Pagination');
      logDetails.push(
        'Default pagination: ' + (defaultPageSize === 'all' ? 'Semua' : defaultPageSize + ' baris')
      );
    }

    if (p.showCompletedInOperasional !== undefined) {
      var showCompleted = normalizeShowCompletedInOperasional(p.showCompletedInOperasional);
      updateData.showCompletedInOperasional = showCompleted;
      logTargets.push('Tampilan Operasional');
      logDetails.push(
        'Tampilkan pesanan selesai di Operasional: ' + (showCompleted ? 'Aktif' : 'Nonaktif')
      );
    }

    await db
      .collection(SETTINGS_COLLECTION)
      .doc(GENERAL_DOC_ID)
      .set(updateData, { merge: true });

    if (ZcpActivityLogService && logDetails.length) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Pengaturan',
        targetName: logTargets.join(' & '),
        details: logDetails.join('; ')
      });
    }
  },

  fetchAiConfig: async function () {
    var db = getDbOrThrow();
    var doc = await db.collection(SETTINGS_COLLECTION).doc(AI_CONFIG_DOC_ID).get();
    var data = doc.exists ? doc.data() || {} : {};
    var url = typeof data.geminiApiUrl === 'string' ? data.geminiApiUrl.trim() : '';
    var key = typeof data.geminiApiKey === 'string' ? data.geminiApiKey.trim() : '';
    return {
      geminiApiUrl: url || DEFAULT_GEMINI_URL,
      geminiApiKey: key
    };
  },

  updateAiConfig: async function (payload) {
    var db = getDbOrThrow();
    var url =
      payload && typeof payload.geminiApiUrl === 'string' ? payload.geminiApiUrl.trim() : '';
    var key =
      payload && typeof payload.geminiApiKey === 'string' ? payload.geminiApiKey.trim() : '';

    if (!url) {
      url = DEFAULT_GEMINI_URL;
    }

    var actor =
      (ZcpActivityLogService && ZcpActivityLogService.getCurrentActor()) || {};

    await db
      .collection(SETTINGS_COLLECTION)
      .doc(AI_CONFIG_DOC_ID)
      .set(
        {
          geminiApiUrl: url,
          geminiApiKey: key,
          updatedByUid: actor.uid || '',
          updatedByName: actor.nama || actor.email || 'Superadmin',
          updatedAt: ZcpFirebase.serverTimestamp()
        },
        { merge: true }
      );

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Pengaturan',
        targetName: 'Konfigurasi AI Gemini',
        details:
          'Memperbarui endpoint API Gemini (' +
          url +
          ') & API Key ' +
          (key ? 'terisi' : 'dikosongkan')
      });
    }

    return {
      geminiApiUrl: url,
      geminiApiKey: key
    };
  },

  fetchDriveConfig: async function () {
    var db = getDbOrThrow();
    var doc = await db.collection(SETTINGS_COLLECTION).doc(DRIVE_CONFIG_DOC_ID).get();
    var data = doc.exists ? doc.data() || {} : {};
    var rootFolderName =
      typeof data.rootFolderName === 'string' && data.rootFolderName.trim()
        ? data.rootFolderName.trim()
        : DEFAULT_DRIVE_ROOT_FOLDER;
    return {
      clientId: typeof data.clientId === 'string' ? data.clientId.trim() : '',
      clientSecret: typeof data.clientSecret === 'string' ? data.clientSecret.trim() : '',
      refreshToken: typeof data.refreshToken === 'string' ? data.refreshToken.trim() : '',
      accessToken: typeof data.accessToken === 'string' ? data.accessToken.trim() : '',
      rootFolderId: extractDriveFolderId(data.rootFolderId),
      rootFolderName: rootFolderName
    };
  },

  updateDriveConfig: async function (payload) {
    var db = getDbOrThrow();
    var p = payload && typeof payload === 'object' ? payload : {};
    var clientId = typeof p.clientId === 'string' ? p.clientId.trim() : '';
    var clientSecret = typeof p.clientSecret === 'string' ? p.clientSecret.trim() : '';
    var refreshToken = typeof p.refreshToken === 'string' ? p.refreshToken.trim() : '';
    var accessToken = typeof p.accessToken === 'string' ? p.accessToken.trim() : '';
    var rootFolderId = extractDriveFolderId(p.rootFolderId);
    var rootFolderName =
      typeof p.rootFolderName === 'string' && p.rootFolderName.trim()
        ? p.rootFolderName.trim()
        : DEFAULT_DRIVE_ROOT_FOLDER;

    var actor =
      (ZcpActivityLogService && ZcpActivityLogService.getCurrentActor()) || {};

    await db
      .collection(SETTINGS_COLLECTION)
      .doc(DRIVE_CONFIG_DOC_ID)
      .set(
        {
          clientId: clientId,
          clientSecret: clientSecret,
          refreshToken: refreshToken,
          accessToken: accessToken,
          rootFolderId: rootFolderId,
          rootFolderName: rootFolderName,
          updatedByUid: actor.uid || '',
          updatedByName: actor.nama || actor.email || 'Superadmin',
          updatedAt: ZcpFirebase.serverTimestamp()
        },
        { merge: true }
      );

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Pengaturan',
        targetName: 'Konfigurasi Google Drive API',
        details:
          'Memperbarui kredensial Google Drive API (OAuth Refresh: ' +
          (clientId && clientSecret && refreshToken ? 'terisi' : 'kosong') +
          ', Access Token manual: ' +
          (accessToken ? 'terisi' : 'kosong') +
          ', Folder Root ID: ' +
          (rootFolderId || 'otomatis (' + rootFolderName + ')') +
          ')'
      });
    }

    return {
      clientId: clientId,
      clientSecret: clientSecret,
      refreshToken: refreshToken,
      accessToken: accessToken,
      rootFolderId: rootFolderId,
      rootFolderName: rootFolderName
    };
  },

  fetchShopeeConfig: async function () {
    var db = getDbOrThrow();
    var doc = await db.collection(SETTINGS_COLLECTION).doc(SHOPEE_CONFIG_DOC_ID).get();
    var data = doc.exists ? doc.data() || {} : {};
    var intervalSec = Number(data.autoSyncIntervalSec);
    if ([60, 120, 300].indexOf(intervalSec) === -1) intervalSec = 120;
    var daysBack = Number(data.syncDaysBack);
    if (!isFinite(daysBack) || daysBack < 1 || daysBack > 15) daysBack = 7;

    return {
      gasUrl:
        typeof data.gasUrl === 'string' && data.gasUrl.trim()
          ? data.gasUrl.trim()
          : DEFAULT_SHOPEE_CONFIG.gasUrl,
      apiSecret: typeof data.apiSecret === 'string' ? data.apiSecret.trim() : '',
      autoSyncEnabled:
        typeof data.autoSyncEnabled === 'boolean'
          ? data.autoSyncEnabled
          : DEFAULT_SHOPEE_CONFIG.autoSyncEnabled,
      autoSyncIntervalSec: intervalSec,
      syncDaysBack: daysBack,
      includeUnpaid: Boolean(data.includeUnpaid),
      autoSetDeadlineFromShipByDate: Boolean(data.autoSetDeadlineFromShipByDate)
    };
  },

  updateShopeeConfig: async function (payload) {
    var db = getDbOrThrow();
    var p = payload && typeof payload === 'object' ? payload : {};
    var gasUrl =
      typeof p.gasUrl === 'string' && p.gasUrl.trim()
        ? p.gasUrl.trim()
        : DEFAULT_SHOPEE_CONFIG.gasUrl;
    var apiSecret = typeof p.apiSecret === 'string' ? p.apiSecret.trim() : '';
    var autoSyncEnabled = Boolean(p.autoSyncEnabled);
    var intervalSec = Number(p.autoSyncIntervalSec);
    if ([60, 120, 300].indexOf(intervalSec) === -1) intervalSec = 120;
    var syncDaysBack = Math.min(15, Math.max(1, Number(p.syncDaysBack) || 7));
    var includeUnpaid = Boolean(p.includeUnpaid);
    var autoSetDeadlineFromShipByDate = Boolean(p.autoSetDeadlineFromShipByDate);

    var actor =
      (ZcpActivityLogService && ZcpActivityLogService.getCurrentActor()) || {};

    await db
      .collection(SETTINGS_COLLECTION)
      .doc(SHOPEE_CONFIG_DOC_ID)
      .set(
        {
          gasUrl: gasUrl,
          apiSecret: apiSecret,
          autoSyncEnabled: autoSyncEnabled,
          autoSyncIntervalSec: intervalSec,
          syncDaysBack: syncDaysBack,
          includeUnpaid: includeUnpaid,
          autoSetDeadlineFromShipByDate: autoSetDeadlineFromShipByDate,
          updatedByUid: actor.uid || '',
          updatedByName: actor.nama || actor.email || 'Superadmin',
          updatedAt: ZcpFirebase.serverTimestamp()
        },
        { merge: true }
      );

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Pengaturan',
        targetName: 'Konfigurasi Shopee API',
        details:
          'Auto-Sync: ' +
          (autoSyncEnabled ? 'Aktif (' + intervalSec + 's)' : 'Nonaktif') +
          ' • Tarik ' +
          syncDaysBack +
          ' hari • UNPAID: ' +
          (includeUnpaid ? 'Ikut' : 'Abaikan')
      });
    }

    return {
      gasUrl: gasUrl,
      apiSecret: apiSecret,
      autoSyncEnabled: autoSyncEnabled,
      autoSyncIntervalSec: intervalSec,
      syncDaysBack: syncDaysBack,
      includeUnpaid: includeUnpaid,
      autoSetDeadlineFromShipByDate: autoSetDeadlineFromShipByDate
    };
  },

  fetchShopeeSyncState: async function () {
    var db = getDbOrThrow();
    var doc = await db.collection(SETTINGS_COLLECTION).doc(SHOPEE_SYNC_STATE_DOC_ID).get();
    var data = doc.exists ? doc.data() || {} : {};
    return {
      lastSyncTimeSec: Number(data.lastSyncTimeSec) || 0,
      lastSyncAt: data.lastSyncAt || null,
      lastSyncSummary: data.lastSyncSummary || '',
      lastError: data.lastError || '',
      lastSyncSource: data.lastSyncSource || '',
      syncingLockUntil: Number(data.syncingLockUntil) || 0
    };
  },

  subscribeShopeeSyncState: function (onData, onError) {
    var db = getDbOrThrow();
    return db
      .collection(SETTINGS_COLLECTION)
      .doc(SHOPEE_SYNC_STATE_DOC_ID)
      .onSnapshot(
        function (doc) {
          var data = doc.exists ? doc.data() || {} : {};
          onData({
            lastSyncTimeSec: Number(data.lastSyncTimeSec) || 0,
            lastSyncAt: data.lastSyncAt || null,
            lastSyncSummary: data.lastSyncSummary || '',
            lastError: data.lastError || '',
            lastSyncSource: data.lastSyncSource || '',
            syncingLockUntil: Number(data.syncingLockUntil) || 0
          });
        },
        function (error) {
          if (typeof onError === 'function') {
            onError(error);
          }
        }
      );
  },

  updateShopeeSyncState: async function (patch) {
    var db = getDbOrThrow();
    var data = Object.assign({}, patch || {}, {
      updatedAt: ZcpFirebase.serverTimestamp()
    });
    await db
      .collection(SETTINGS_COLLECTION)
      .doc(SHOPEE_SYNC_STATE_DOC_ID)
      .set(data, { merge: true });
  },

  fetchShopeePricingConfig: async function () {
    var db = getDbOrThrow();
    var doc = await db.collection(SETTINGS_COLLECTION).doc(SHOPEE_PRICING_CONFIG_DOC_ID).get();
    var data = doc.exists ? doc.data() || {} : {};
    return normalizePricingConfig(data, DEFAULT_PRICING_CONFIG);
  },

  updateShopeePricingConfig: async function (payload) {
    var db = getDbOrThrow();
    var clean = normalizePricingConfig(payload, DEFAULT_PRICING_CONFIG);
    var actor =
      (ZcpActivityLogService && ZcpActivityLogService.getCurrentActor()) || {};
    if (actor.role && actor.role !== 'superadmin') {
      throw new Error('Hanya Superadmin yang dapat mengubah Profil Tarif Potongan Shopee Global.');
    }

    await db
      .collection(SETTINGS_COLLECTION)
      .doc(SHOPEE_PRICING_CONFIG_DOC_ID)
      .set(
        Object.assign({}, clean, {
          updatedByUid: actor.uid || '',
          updatedByName: actor.nama || actor.email || 'Superadmin',
          updatedAt: ZcpFirebase.serverTimestamp()
        }),
        { merge: true }
      );

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Manajemen Harga',
        targetName: 'Profil Tarif Potongan Shopee Global',
        details:
          'Admin ' +
          clean.adminFeePercent +
          '% • GOX ' +
          (clean.goxEnabled ? clean.goxPercent + '% (cap Rp ' + clean.goxCapRp.toLocaleString('id-ID') + ')' : 'OFF') +
          ' • Promo XTRA ' +
          (clean.promoXtraEnabled ? clean.promoXtraPercent + '% (cap Rp ' + clean.promoXtraCapRp.toLocaleString('id-ID') + ')' : 'OFF') +
          ' • Proses Rp ' +
          clean.fixedFeeRp.toLocaleString('id-ID')
      });
    }

    return clean;
  }
};

export default ZcpSettingsService;
