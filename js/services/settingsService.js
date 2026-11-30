/**
 * Service Firestore untuk Pengaturan Aplikasi (Default Pagination, dll.)
 */
(function (global) {
  'use strict';

  var SETTINGS_COLLECTION = 'app_settings';
  var GENERAL_DOC_ID = 'general';
  var AI_CONFIG_DOC_ID = 'ai_config';
  var DRIVE_CONFIG_DOC_ID = 'drive_config';
  var DEFAULT_GEMINI_URL =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
  var DEFAULT_DRIVE_ROOT_FOLDER = 'ZCP_STORE_FILES';
  var ALLOWED_PAGE_SIZES = [10, 20, 50, 'all'];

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
    var db = global.ZcpFirebase && global.ZcpFirebase.getDb();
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

  global.ZcpSettingsService = {
    ALLOWED_PAGE_SIZES: ALLOWED_PAGE_SIZES,
    DEFAULT_GEMINI_URL: DEFAULT_GEMINI_URL,
    DEFAULT_DRIVE_ROOT_FOLDER: DEFAULT_DRIVE_ROOT_FOLDER,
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
        (global.ZcpActivityLogService && global.ZcpActivityLogService.getCurrentActor()) || {};

      var updateData = {
        updatedByUid: actor.uid || '',
        updatedByName: actor.nama || actor.email || 'Superadmin',
        updatedAt: global.ZcpFirebase.serverTimestamp()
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

      if (global.ZcpActivityLogService && logDetails.length) {
        await global.ZcpActivityLogService.logActivity({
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
        (global.ZcpActivityLogService && global.ZcpActivityLogService.getCurrentActor()) || {};

      await db
        .collection(SETTINGS_COLLECTION)
        .doc(AI_CONFIG_DOC_ID)
        .set(
          {
            geminiApiUrl: url,
            geminiApiKey: key,
            updatedByUid: actor.uid || '',
            updatedByName: actor.nama || actor.email || 'Superadmin',
            updatedAt: global.ZcpFirebase.serverTimestamp()
          },
          { merge: true }
        );

      if (global.ZcpActivityLogService) {
        await global.ZcpActivityLogService.logActivity({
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
        (global.ZcpActivityLogService && global.ZcpActivityLogService.getCurrentActor()) || {};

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
            updatedAt: global.ZcpFirebase.serverTimestamp()
          },
          { merge: true }
        );

      if (global.ZcpActivityLogService) {
        await global.ZcpActivityLogService.logActivity({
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
    }
  };
})(window);
