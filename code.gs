/**
 * =====================================================================
 * ZCP STORE — Google Apps Script Backend (Google Drive & Shopee API)
 * =====================================================================
 *
 * Cara Deploy di Google Apps Script:
 * 1. Buka https://script.google.com > New project (atau buka project existing).
 * 2. Hapus kode bawaan lalu tempel seluruh isi file code.gs ini.
 * 3. Klik Deploy > New deployment (atau Manage deployments > Edit) > Type: Web app.
 *    - Description : ZCP STORE Drive Uploader & Shopee Gateway
 *    - Execute as  : Me (akun Google pemilik Drive/Script)
 *    - Who has access: Anyone (wajib agar callback OAuth Shopee masuk ke doGet)
 * 4. Klik Deploy, izinkan akses saat diminta, lalu salin Web App URL (akhiran /exec).
 * 5. Tempel URL tersebut ke gasConfig.gasUrl di file js/firebase-config.js.
 *
 * Setup Shopee Open Platform (Live):
 * 1. Di Shopee Open Platform Console, isi Live Redirect URL Domain = https://script.google.com
 * 2. Di Apps Script Editor > Project Settings (ikon gerigi) > Script Properties, tambahkan:
 *    - SHOPEE_PARTNER_ID  : Live partner_id Anda
 *    - SHOPEE_PARTNER_KEY : Live API partner_key Anda
 *    - SHOPEE_WEBAPP_URL  : URL Web App /exec hasil Deploy
 * 3. Jalankan fungsi `generateShopeeAuthUrl` 1x, buka URL dari Execution Log,
 *    login toko zcp.store, lalu klik Confirm Authorization.
 * 4. Jalankan fungsi `pasangTriggerRefreshShopeeToken` 1x agar token auto-refresh tiap 2 jam.
 * 5. Jalankan fungsi `testFetchShopeeOrders` untuk melihat data pesanan di Execution Log.
 *
 * Setup Sync Otomatis 24/7 ke Firebase Firestore (Service Account):
 * 1. Buka Firebase Console > Project Settings > Service Accounts > Generate new private key (JSON).
 * 2. Di Apps Script Editor > Project Settings > Script Properties, tambahkan:
 *    - FIREBASE_PROJECT_ID   : zcp-test-88eac (atau projectId Firebase Anda)
 *    - FIREBASE_CLIENT_EMAIL : nilai `client_email` dari file JSON Service Account
 *    - FIREBASE_PRIVATE_KEY  : nilai `private_key` dari file JSON Service Account (termasuk -----BEGIN/END PRIVATE KEY-----)
 * 3. Jalankan fungsi `testFirebaseConnection` 1x untuk memastikan akses Firestore berhasil.
 * 4. Jalankan fungsi `testSyncShopeeOrders` 1x untuk uji sinkronisasi awal ke Firestore.
 * 5. Jalankan fungsi `pasangTriggerSyncShopeeOrders` 1x agar pesanan & profit otomatis tercatat tiap 5 menit (24/7).
 *
 * Cara Mengaktifkan Penghapusan Otomatis File > 1 Bulan (30 Hari):
 * 1. Di editor Apps Script, pilih fungsi `pasangTriggerHapusOtomatis` pada dropdown toolbar atas.
 * 2. Klik Run (jalankan 1 kali saja) dan berikan izin jika diminta.
 * 3. Script otomatis berjalan setiap hari pukul 02:00 untuk membuang file yang lebih dari 30 hari.
 */

// Opsional: Isi ID folder Google Drive tujuan. Kosongkan ('') agar otomatis membuat folder ZCP_STORE_FILES.
var ROOT_FOLDER_ID = "";
var ROOT_FOLDER_NAME = "ZCP_STORE_FILES";

// Batas usia file sebelum dihapus otomatis (1 bulan = 30 hari)
var RETENTION_DAYS = 30;

// Batas ukuran maksimal file (15 MB) dan tipe MIME yang diizinkan
var MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
var ALLOWED_MIME_TYPES = ["image/png", "image/jpeg", "application/pdf"];

// Opsional: Token rahasia tambahan. Jika diisi, samakan nilainya dengan gasConfig.apiSecret di js/firebase-config.js
var API_SECRET = "";

// Konfigurasi Host API Shopee ('https://partner.shopeemobile.com' untuk Live,
// atau 'https://partner.test-stable.shopeemobile.com' untuk Sandbox)
var SHOPEE_HOST = "https://partner.shopeemobile.com";
var SHOPEE_PERLU_DIKIRIM_STATUSES = ["READY_TO_SHIP", "PROCESSED"];
var SHOPEE_DEFAULT_OPTIONAL_FIELDS =
  "buyer_user_id,buyer_username,recipient_address,item_list,total_amount,shipping_carrier,pay_time,package_list,note,message_to_seller,ship_by_date,actual_shipping_fee,estimated_shipping_fee,payment_method,currency,cancel_reason,buyer_cancel_reason";
var DEFAULT_FIREBASE_PROJECT_ID = "zcp-test-88eac";

/**
 * Helper membuat response JSON.
 */
function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

/**
 * Mencari folder root jika sudah ada (tanpa membuat baru).
 */
function findRootFolderIfExists() {
  if (ROOT_FOLDER_ID) {
    return DriveApp.getFolderById(ROOT_FOLDER_ID);
  }
  var folders = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return null;
}

/**
 * Mengambil atau membuat folder root ZCP_STORE_FILES di Google Drive.
 */
function getRootFolder() {
  var existing = findRootFolderIfExists();
  if (existing) {
    return existing;
  }
  return DriveApp.createFolder(ROOT_FOLDER_NAME);
}

/**
 * Mengambil atau membuat subfolder ('designs', 'sablon', atau 'lainnya') di dalam folder root.
 */
function getOrCreateSubfolder(parentFolder, folderKey) {
  var safeFolder =
    folderKey === "designs" || folderKey === "sablon" ? folderKey : "lainnya";
  var iter = parentFolder.getFoldersByName(safeFolder);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parentFolder.createFolder(safeFolder);
}

/**
 * Membersihkan nama file dan menambahkan prefix timestamp agar tidak bentrok.
 */
function buildSafeFileName(originalName) {
  var clean = String(originalName || "file")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .trim();
  if (!clean) {
    clean = "file";
  }
  var tz = Session.getScriptTimeZone() || "Asia/Jakarta";
  var prefix = Utilities.formatDate(new Date(), tz, "yyyyMMdd_HHmmss");
  return prefix + "_" + clean;
}

/**
 * Endpoint GET untuk cek status layanan & menangkap callback OAuth Shopee (?code=...&shop_id=...).
 */
function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.code && params.shop_id) {
    return handleShopeeAuthCallback(params.code, params.shop_id);
  }

  var cfg = getShopeeConfig();
  return jsonResponse({
    success: true,
    service: "ZCP STORE Google Drive Uploader & Shopee Gateway",
    retentionDays: RETENTION_DAYS,
    shopeeAuthorized: Boolean(cfg.shopId && cfg.refreshToken),
    shopeeShopId: cfg.shopId || null,
    timestamp: new Date().toISOString(),
  });
}

/**
 * Endpoint POST untuk handle upload dan delete file dari frontend.
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ success: false, error: "Payload request kosong." });
    }

    var payload = JSON.parse(e.postData.contents);

    if (API_SECRET && payload.apiSecret !== API_SECRET) {
      return jsonResponse({
        success: false,
        error: "Akses ditolak: apiSecret tidak valid.",
      });
    }

    var action = payload.action || "";

    if (action === "upload") {
      return handleUpload(payload);
    }

    if (action === "delete") {
      return handleDelete(payload);
    }

    if (action === "getFilesBase64" || action === "getFileBase64") {
      return handleGetFilesBase64(payload);
    }

    if (action === "shopeeAuthUrl") {
      return jsonResponse({
        success: true,
        data: { authUrl: generateShopeeAuthUrl() },
      });
    }

    if (action === "shopeeStatus") {
      return handleShopeeStatus();
    }

    if (action === "shopeeRefreshToken") {
      return handleShopeeRefreshAction();
    }

    if (action === "shopeeFetchOrders") {
      return handleShopeeFetchOrdersAction(payload);
    }

    if (action === "shopeeFetchOrdersWithEscrow") {
      return handleShopeeFetchOrdersWithEscrowAction(payload);
    }

    if (action === "shopeeFetchEscrow") {
      return handleShopeeFetchEscrowAction(payload);
    }

    if (action === "shopeeSyncNow") {
      return handleShopeeSyncNowAction(payload);
    }

    if (action === "shopeeFetchCatalog") {
      return handleShopeeFetchCatalogAction(payload);
    }

    if (action === "shopeeExportCatalogToFirestore") {
      return handleShopeeExportCatalogToFirestoreAction(payload);
    }

    if (action === "firebaseStatus") {
      return handleFirebaseStatusAction();
    }

    if (action === "shopeeRequest") {
      return handleShopeeGenericRequestAction(payload);
    }

    return jsonResponse({
      success: false,
      error: 'Action "' + action + '" tidak dikenali.',
    });
  } catch (err) {
    return jsonResponse({
      success: false,
      error:
        err && err.message
          ? err.message
          : "Terjadi kesalahan pada Google Apps Script.",
    });
  }
}

/**
 * Memproses upload file base64 ke Google Drive.
 */
function handleUpload(payload) {
  var base64Data = payload.base64Data;
  var originalName = payload.fileName || "file";
  var mimeType = payload.mimeType || "";
  var folderKey =
    payload.folder === "designs" || payload.folder === "sablon"
      ? payload.folder
      : "lainnya";

  if (!base64Data) {
    return jsonResponse({
      success: false,
      error: "Data file (base64Data) wajib diisi.",
    });
  }

  if (ALLOWED_MIME_TYPES.indexOf(mimeType) === -1) {
    return jsonResponse({
      success: false,
      error:
        "Tipe file tidak didukung. Hanya PNG, JPG/JPEG, dan PDF yang diizinkan.",
    });
  }

  var bytes = Utilities.base64Decode(base64Data);
  if (bytes.length > MAX_FILE_SIZE_BYTES) {
    return jsonResponse({
      success: false,
      error: "Ukuran file melebihi batas maksimal 15 MB.",
    });
  }

  var safeFileName = buildSafeFileName(originalName);
  var blob = Utilities.newBlob(bytes, mimeType, safeFileName);

  var rootFolder = getRootFolder();
  var targetFolder = getOrCreateSubfolder(rootFolder, folderKey);
  var file = targetFolder.createFile(blob);

  // Berikan akses lihat lewat link agar admin dapat preview/download langsung dari webapp
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  var id = file.getId();
  var viewUrl = "https://drive.google.com/file/d/" + id + "/view";
  var downloadUrl = "https://drive.google.com/uc?export=download&id=" + id;
  var previewUrl =
    mimeType === "application/pdf"
      ? "https://drive.google.com/file/d/" + id + "/preview"
      : "https://drive.google.com/thumbnail?id=" + id + "&sz=w1000";

  return jsonResponse({
    success: true,
    data: {
      fileId: id,
      fileName: safeFileName,
      originalName: originalName,
      mimeType: mimeType,
      size: bytes.length,
      folder: folderKey,
      viewUrl: viewUrl,
      downloadUrl: downloadUrl,
      previewUrl: previewUrl,
      uploadedAt: new Date().toISOString(),
    },
  });
}

/**
 * Memindahkan file ke Trash Google Drive berdasarkan fileId.
 */
function handleDelete(payload) {
  var fileId = payload.fileId;
  if (!fileId) {
    return jsonResponse({
      success: false,
      error: "fileId wajib diisi untuk menghapus file.",
    });
  }

  var file = DriveApp.getFileById(fileId);
  file.setTrashed(true);

  return jsonResponse({
    success: true,
    deletedFileId: fileId,
  });
}

/**
 * Mengambil isi file Google Drive dalam format base64 (untuk analisa gambar AI).
 * Secara default menggunakan UrlFetchApp.fetchAll() terhadap thumbnail sz=w400 agar paralel & cepat,
 * dengan fallback otomatis ke DriveApp.getFileById() jika gagal atau jika mode === 'original'.
 */
function handleGetFilesBase64(payload) {
  var rawIds = [];
  if (payload && Array.isArray(payload.fileIds)) {
    rawIds = payload.fileIds;
  } else if (payload && payload.fileId) {
    rawIds = [payload.fileId];
  }

  var seen = {};
  var fileIds = [];
  for (var i = 0; i < rawIds.length && fileIds.length < 40; i++) {
    var cleanId = String(rawIds[i] || "").trim();
    if (cleanId && !seen[cleanId]) {
      seen[cleanId] = true;
      fileIds.push(cleanId);
    }
  }

  if (!fileIds.length) {
    return jsonResponse({
      success: false,
      error: "fileIds wajib diisi untuk membaca file dari Google Drive.",
    });
  }

  var mode = payload && payload.mode === "original" ? "original" : "thumb";
  var rawThumb =
    payload && typeof payload.thumbSize === "string"
      ? payload.thumbSize.trim()
      : "";
  var thumbSize = /^w\d{2,4}$/.test(rawThumb) ? rawThumb : "w400";

  var MAX_AI_READ_BYTES = 8 * 1024 * 1024;
  var filesMap = {};
  var errorsMap = {};
  var handled = {};

  // Ambil thumbnail paralel lewat UrlFetchApp.fetchAll() agar tidak sequential ke DriveApp
  if (mode !== "original") {
    var requests = [];
    for (var r = 0; r < fileIds.length; r++) {
      requests.push({
        url:
          "https://drive.google.com/thumbnail?id=" +
          encodeURIComponent(fileIds[r]) +
          "&sz=" +
          thumbSize,
        method: "get",
        muteHttpExceptions: true,
        followRedirects: true,
      });
    }

    try {
      var responses = UrlFetchApp.fetchAll(requests);
      for (var k = 0; k < fileIds.length; k++) {
        var tfid = fileIds[k];
        var resp = responses && responses[k];
        if (!resp || resp.getResponseCode() !== 200) continue;

        var headers = resp.getHeaders() || {};
        var contentType = String(
          headers["Content-Type"] || headers["content-type"] || "",
        );
        if (contentType.toLowerCase().indexOf("image/") !== 0) continue;

        var thumbBytes = resp.getContent();
        if (
          thumbBytes &&
          thumbBytes.length > 0 &&
          thumbBytes.length <= MAX_AI_READ_BYTES
        ) {
          filesMap[tfid] = {
            fileId: tfid,
            fileName: "",
            mimeType: contentType.split(";")[0].trim(),
            size: thumbBytes.length,
            base64: Utilities.base64Encode(thumbBytes),
            mode: "thumb",
          };
          handled[tfid] = true;
        }
      }
    } catch (fetchAllErr) {
      // Abaikan error fetchAll massal; lanjutkan fallback DriveApp per file
    }
  }

  for (var j = 0; j < fileIds.length; j++) {
    var fid = fileIds[j];
    if (handled[fid]) continue;
    try {
      var file = DriveApp.getFileById(fid);
      if (file.isTrashed()) {
        errorsMap[fid] = "File sudah berada di Trash.";
        continue;
      }
      var size = file.getSize();
      if (size > MAX_AI_READ_BYTES) {
        errorsMap[fid] = "Ukuran file melebihi batas baca AI (8 MB).";
        continue;
      }
      var blob = file.getBlob();
      var bytes = blob.getBytes();
      var mimeType =
        blob.getContentType() || file.getMimeType() || "image/jpeg";
      filesMap[fid] = {
        fileId: fid,
        fileName: file.getName(),
        mimeType: mimeType,
        size: bytes.length,
        base64: Utilities.base64Encode(bytes),
        mode: "original",
      };
    } catch (err) {
      errorsMap[fid] =
        err && err.message ? err.message : "Gagal membaca file Drive.";
    }
  }

  return jsonResponse({
    success: true,
    files: filesMap,
    errors: errorsMap,
  });
}

/**
 * Menghapus (memindahkan ke Trash) semua file di folder ZCP_STORE_FILES
 * beserta seluruh subfoldernya yang dibuat lebih dari 1 bulan (RETENTION_DAYS = 30 hari) lalu.
 */
function hapusFileLebihDariSebulan() {
  var cutoffDate = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
  var rootFolder = findRootFolderIfExists();

  if (!rootFolder) {
    Logger.log(
      'Folder root "' +
        ROOT_FOLDER_NAME +
        '" belum ada. Tidak ada file yang diperiksa.',
    );
    return {
      checkedCount: 0,
      deletedCount: 0,
      cutoffDate: cutoffDate.toISOString(),
      note: "Folder root belum ada.",
    };
  }

  var stats = {
    checkedCount: 0,
    deletedCount: 0,
  };

  scanAndTrashExpiredFiles(rootFolder, cutoffDate, stats);

  var summary = {
    checkedCount: stats.checkedCount,
    deletedCount: stats.deletedCount,
    cutoffDate: cutoffDate.toISOString(),
  };

  Logger.log(
    "Ringkasan Pembersihan File (> " +
      RETENTION_DAYS +
      " hari): " +
      "Diperiksa=" +
      summary.checkedCount +
      ", Dihapus=" +
      summary.deletedCount +
      ", Batas Tanggal=" +
      summary.cutoffDate,
  );

  return summary;
}

/**
 * Rekursif memeriksa file pada folder dan seluruh subfoldernya.
 */
function scanAndTrashExpiredFiles(folder, cutoffDate, stats) {
  var files = folder.getFiles();
  while (files.hasNext()) {
    var file = files.next();
    stats.checkedCount += 1;

    if (file.getDateCreated() < cutoffDate) {
      file.setTrashed(true);
      stats.deletedCount += 1;
      Logger.log(
        "Dihapus (Trash): " +
          file.getName() +
          " | ID: " +
          file.getId() +
          " | Dibuat: " +
          file.getDateCreated().toISOString(),
      );
    }
  }

  var subFolders = folder.getFolders();
  while (subFolders.hasNext()) {
    var sub = subFolders.next();
    scanAndTrashExpiredFiles(sub, cutoffDate, stats);
  }
}

/**
 * Jalankan fungsi ini 1x secara manual di Google Apps Script Editor
 * untuk menjadwalkan penghapusan file > 30 hari otomatis setiap hari pukul 02:00.
 */
function pasangTriggerHapusOtomatis() {
  hapusTriggerOtomatis();

  ScriptApp.newTrigger("hapusFileLebihDariSebulan")
    .timeBased()
    .everyDays(1)
    .atHour(2)
    .create();

  Logger.log(
    "Trigger harian hapusFileLebihDariSebulan berhasil dipasang (berjalan tiap hari pukul 02:00).",
  );
}

/**
 * Menghapus semua trigger otomatis untuk fungsi hapusFileLebihDariSebulan.
 */
function hapusTriggerOtomatis() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "hapusFileLebihDariSebulan") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

/* =====================================================================
 * MODUL INTEGRASI SHOPEE OPEN PLATFORM API V2
 * ===================================================================== */

/**
 * Mengambil konfigurasi dan token Shopee dari Script Properties.
 */
function getShopeeConfig() {
  var props = PropertiesService.getScriptProperties();
  var serviceUrl = "";
  try {
    serviceUrl = ScriptApp.getService().getUrl() || "";
  } catch (err) {
    serviceUrl = "";
  }
  return {
    host: (props.getProperty("SHOPEE_HOST") || SHOPEE_HOST).replace(/\/+$/, ""),
    partnerId: Number(props.getProperty("SHOPEE_PARTNER_ID") || 0),
    partnerKey: props.getProperty("SHOPEE_PARTNER_KEY") || "",
    webappUrl: (
      props.getProperty("WEBAPP_URL") ||
      props.getProperty("SHOPEE_WEBAPP_URL") ||
      serviceUrl ||
      ""
    ).trim(),
    shopId: Number(props.getProperty("SHOPEE_SHOP_ID") || 0),
    accessToken: props.getProperty("SHOPEE_ACCESS_TOKEN") || "",
    refreshToken: props.getProperty("SHOPEE_REFRESH_TOKEN") || "",
    expiresAt: Number(props.getProperty("SHOPEE_TOKEN_EXPIRES_AT") || 0),
  };
}

/**
 * Menyimpan pasangan token Shopee terbaru ke Script Properties.
 */
function saveShopeeTokens(shopId, tokenData) {
  var expireInSec = Number(tokenData && tokenData.expire_in) || 14400;
  var expiresAt = Date.now() + expireInSec * 1000;
  var nextProps = {
    SHOPEE_ACCESS_TOKEN: String(tokenData.access_token || ""),
    SHOPEE_REFRESH_TOKEN: String(tokenData.refresh_token || ""),
    SHOPEE_TOKEN_EXPIRES_AT: String(expiresAt),
  };
  if (shopId) {
    nextProps.SHOPEE_SHOP_ID = String(shopId);
  }
  PropertiesService.getScriptProperties().setProperties(nextProps);
  return expiresAt;
}

/**
 * Menghitung signature HMAC-SHA256 hex lowercase sesuai standar Shopee OpenAPI v2.
 */
function shopeeHmacHex(baseString, partnerKey) {
  var rawSig = Utilities.computeHmacSha256Signature(baseString, partnerKey);
  var hex = "";
  for (var i = 0; i < rawSig.length; i++) {
    hex += ("0" + (rawSig[i] & 0xff).toString(16)).slice(-2);
  }
  return hex;
}

/**
 * Menyusun query string dari objek parameter.
 */
function buildQueryString(params) {
  var parts = [];
  var keys = Object.keys(params || {});
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var v = params[k];
    if (v === undefined || v === null || v === "") continue;
    parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)));
  }
  return parts.join("&");
}

/**
 * Helper terpusat untuk memanggil endpoint Shopee OpenAPI v2 (Auth maupun Shop API).
 */
function shopeeRequestRaw(path, options) {
  var opts = options || {};
  var cfg = getShopeeConfig();
  if (!cfg.partnerId || !cfg.partnerKey) {
    throw new Error(
      "SHOPEE_PARTNER_ID dan SHOPEE_PARTNER_KEY wajib diisi di Script Properties.",
    );
  }

  var cleanPath = String(path || "").trim();
  if (cleanPath.charAt(0) !== "/") {
    cleanPath = "/" + cleanPath;
  }

  var timestamp = Math.floor(Date.now() / 1000);
  var isAuthEndpoint = Boolean(opts.isAuthEndpoint);
  var queryParams = {
    partner_id: cfg.partnerId,
    timestamp: timestamp,
  };

  var baseString = String(cfg.partnerId) + cleanPath + String(timestamp);
  if (!isAuthEndpoint) {
    var accessToken = opts.accessToken || getValidShopeeAccessToken();
    if (!cfg.shopId) {
      throw new Error(
        "SHOPEE_SHOP_ID belum tersedia. Lakukan otorisasi toko terlebih dahulu.",
      );
    }
    baseString += String(accessToken) + String(cfg.shopId);
    queryParams.access_token = accessToken;
    queryParams.shop_id = cfg.shopId;
  }

  queryParams.sign = shopeeHmacHex(baseString, cfg.partnerKey);

  if (opts.query && typeof opts.query === "object") {
    var extraKeys = Object.keys(opts.query);
    for (var i = 0; i < extraKeys.length; i++) {
      var ek = extraKeys[i];
      queryParams[ek] = opts.query[ek];
    }
  }

  var url = cfg.host + cleanPath + "?" + buildQueryString(queryParams);
  var method = String(opts.method || "get").toLowerCase();
  var fetchOptions = {
    method: method,
    muteHttpExceptions: true,
  };
  if (method !== "get" && opts.body !== undefined) {
    fetchOptions.contentType = "application/json";
    fetchOptions.payload = JSON.stringify(opts.body);
  }

  var response = UrlFetchApp.fetch(url, fetchOptions);
  var statusCode = response.getResponseCode();
  var rawText = response.getContentText() || "{}";
  var parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (parseErr) {
    throw new Error(
      "Respons Shopee tidak valid (HTTP " + statusCode + "): " + rawText,
    );
  }

  if (parsed && parsed.error) {
    throw new Error(
      "Shopee API Error [" + parsed.error + "]: " + (parsed.message || rawText),
    );
  }

  return parsed;
}

/**
 * Menghasilkan URL otorisasi toko Shopee Live. Jalankan 1x lalu buka link dari Execution Log.
 */
function generateShopeeAuthUrl() {
  var cfg = getShopeeConfig();
  if (!cfg.partnerId || !cfg.partnerKey) {
    throw new Error(
      "Isi SHOPEE_PARTNER_ID dan SHOPEE_PARTNER_KEY di Script Properties terlebih dahulu.",
    );
  }
  if (!cfg.webappUrl) {
    throw new Error(
      "Isi SHOPEE_WEBAPP_URL (URL Web App /exec) di Script Properties terlebih dahulu.",
    );
  }

  var path = "/api/v2/shop/auth_partner";
  var timestamp = Math.floor(Date.now() / 1000);
  var sign = shopeeHmacHex(
    String(cfg.partnerId) + path + String(timestamp),
    cfg.partnerKey,
  );
  var authUrl =
    cfg.host +
    path +
    "?" +
    buildQueryString({
      partner_id: cfg.partnerId,
      timestamp: timestamp,
      sign: sign,
      redirect: cfg.webappUrl,
    });

  Logger.log(
    "Buka URL otorisasi ini di browser (login akun toko zcp.store):\n" +
      authUrl,
  );
  return authUrl;
}

/**
 * Menangani redirect OAuth dari Shopee (?code=...&shop_id=...) dan menukarnya dengan token pertama.
 */
function handleShopeeAuthCallback(code, rawShopId) {
  var shopId = Number(rawShopId || 0);
  var cfg = getShopeeConfig();
  try {
    if (!code || !shopId) {
      throw new Error("Parameter code atau shop_id tidak lengkap.");
    }
    var data = shopeeRequestRaw("/api/v2/auth/token/get", {
      isAuthEndpoint: true,
      method: "post",
      body: {
        code: String(code).trim(),
        shop_id: shopId,
        partner_id: cfg.partnerId,
      },
    });

    if (!data.access_token || !data.refresh_token) {
      throw new Error("Token Shopee tidak ditemukan pada respons.");
    }

    var expiresAt = saveShopeeTokens(shopId, data);
    return HtmlService.createHtmlOutput(
      "<h3>Otorisasi Shopee Berhasil</h3>" +
        "<p>Shop ID: <b>" +
        shopId +
        "</b></p>" +
        "<p>Token aktif hingga: <b>" +
        new Date(expiresAt).toLocaleString("id-ID") +
        "</b></p>" +
        "<p>Jangan lupa jalankan <code>pasangTriggerRefreshShopeeToken</code> agar token selalu diperpanjang otomatis.</p>",
    );
  } catch (err) {
    return HtmlService.createHtmlOutput(
      "<h3>Otorisasi Shopee Gagal</h3><pre>" +
        String((err && err.message) || err) +
        "</pre>",
    );
  }
}

/**
 * Memperbarui access_token & refresh_token Shopee menggunakan LockService agar bebas race condition.
 */
function refreshShopeeToken() {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var cfg = getShopeeConfig();
    if (!cfg.refreshToken || !cfg.shopId) {
      throw new Error(
        "Belum ada refresh_token atau SHOPEE_SHOP_ID. Jalankan otorisasi toko dulu.",
      );
    }

    var data = shopeeRequestRaw("/api/v2/auth/access_token/get", {
      isAuthEndpoint: true,
      method: "post",
      body: {
        refresh_token: cfg.refreshToken,
        partner_id: cfg.partnerId,
        shop_id: cfg.shopId,
      },
    });

    if (!data.access_token || !data.refresh_token) {
      throw new Error("Respons refresh token tidak lengkap.");
    }

    var expiresAt = saveShopeeTokens(cfg.shopId, data);
    Logger.log(
      "Refresh token Shopee sukses. Berlaku s/d: " +
        new Date(expiresAt).toISOString(),
    );
    return data.access_token;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Mengembalikan access_token yang masih valid; otomatis refresh jika sisa masa aktif < 5 menit.
 */
function getValidShopeeAccessToken() {
  var cfg = getShopeeConfig();
  if (!cfg.accessToken || Date.now() >= cfg.expiresAt - 5 * 60 * 1000) {
    return refreshShopeeToken();
  }
  return cfg.accessToken;
}

/**
 * Pasang trigger otomatis setiap 2 jam untuk memperpanjang token Shopee.
 */
function pasangTriggerRefreshShopeeToken() {
  hapusTriggerRefreshShopeeToken();

  ScriptApp.newTrigger("refreshShopeeToken").timeBased().everyHours(2).create();

  Logger.log(
    "Trigger refreshShopeeToken berhasil dipasang (berjalan tiap 2 jam).",
  );
}

/**
 * Menghapus trigger refreshShopeeToken.
 */
function hapusTriggerRefreshShopeeToken() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "refreshShopeeToken") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

/**
 * Menentukan daftar status pesanan Shopee yang akan ditarik.
 * Default selalu hanya "Perlu Dikirim": ["READY_TO_SHIP", "PROCESSED"].
 */
function spResolveTargetOrderStatuses(options) {
  var opts = options || {};
  var list = [];
  if (Array.isArray(opts.orderStatuses) && opts.orderStatuses.length) {
    for (var i = 0; i < opts.orderStatuses.length; i++) {
      var st = String(opts.orderStatuses[i] || "").toUpperCase().trim();
      if (st && list.indexOf(st) === -1) {
        list.push(st);
      }
    }
  } else if (typeof opts.orderStatus === "string" && opts.orderStatus.trim()) {
    var single = opts.orderStatus.toUpperCase().trim();
    if (single) {
      list.push(single);
    }
  }
  if (!list.length) {
    return SHOPEE_PERLU_DIKIRIM_STATUSES.slice();
  }
  return list;
}

/**
 * Mengambil daftar dan detail pesanan Shopee.
 * Bisa menerima orderSnList langsung, atau rentang waktu (maks 15 hari per request).
 * Default hanya menarik pesanan "Perlu Dikirim" (READY_TO_SHIP, PROCESSED).
 */
function fetchShopeeOrders(options) {
  var opts = options || {};
  var accessToken = getValidShopeeAccessToken();
  var optionalFields = opts.optionalFields || SHOPEE_DEFAULT_OPTIONAL_FIELDS;
  var targetStatuses = spResolveTargetOrderStatuses(opts);

  var orderSns = [];
  var seenSn = {};
  var listMeta = {
    more: false,
    nextCursor: "",
  };

  if (Array.isArray(opts.orderSnList) && opts.orderSnList.length) {
    for (var s = 0; s < opts.orderSnList.length; s++) {
      var cleanSn = String(opts.orderSnList[s] || "").trim();
      if (cleanSn && !seenSn[cleanSn]) {
        seenSn[cleanSn] = true;
        orderSns.push(cleanSn);
      }
    }
  } else {
    var nowSec = Math.floor(Date.now() / 1000);
    var daysBack = Math.min(15, Math.max(1, Number(opts.daysBack) || 7));
    var timeTo = Number(opts.timeTo) || nowSec;
    var timeFrom = Number(opts.timeFrom) || timeTo - daysBack * 24 * 60 * 60;
    var pageSize = Math.min(100, Math.max(1, Number(opts.pageSize) || 20));

    for (var stIdx = 0; stIdx < targetStatuses.length; stIdx++) {
      var statusCode = targetStatuses[stIdx];
      var listRes = shopeeRequestRaw("/api/v2/order/get_order_list", {
        method: "get",
        accessToken: accessToken,
        query: {
          time_range_field: opts.timeRangeField || "create_time",
          time_from: timeFrom,
          time_to: timeTo,
          page_size: pageSize,
          cursor: targetStatuses.length === 1 && opts.cursor ? opts.cursor : "",
          order_status: statusCode,
        },
      });

      var respObj = (listRes && listRes.response) || {};
      var rawOrders = Array.isArray(respObj.order_list) ? respObj.order_list : [];
      for (var i = 0; i < rawOrders.length; i++) {
        var rSn =
          rawOrders[i] && rawOrders[i].order_sn
            ? String(rawOrders[i].order_sn).trim()
            : "";
        if (rSn && !seenSn[rSn]) {
          seenSn[rSn] = true;
          orderSns.push(rSn);
        }
      }
      if (Boolean(respObj.more)) {
        listMeta.more = true;
      }
      if (respObj.next_cursor) {
        listMeta.nextCursor = respObj.next_cursor;
      }
    }
  }

  var detailedOrders = [];
  // Batas maksimal Shopee get_order_detail adalah 50 order_sn per panggilan
  for (var start = 0; start < orderSns.length; start += 50) {
    var chunk = orderSns.slice(start, start + 50);
    var detailRes = shopeeRequestRaw("/api/v2/order/get_order_detail", {
      method: "get",
      accessToken: accessToken,
      query: {
        order_sn_list: chunk.join(","),
        response_optional_fields: optionalFields,
      },
    });
    var chunkOrders =
      (detailRes && detailRes.response && detailRes.response.order_list) || [];
    detailedOrders = detailedOrders.concat(chunkOrders);
  }

  if (targetStatuses.length > 0) {
    var allowedStatusMap = {};
    for (var ts = 0; ts < targetStatuses.length; ts++) {
      allowedStatusMap[targetStatuses[ts]] = true;
    }
    var filteredOrders = [];
    for (var fo = 0; fo < detailedOrders.length; fo++) {
      var ord = detailedOrders[fo];
      var ordStatus = String((ord && ord.order_status) || "")
        .toUpperCase()
        .trim();
      if (ord && allowedStatusMap[ordStatus]) {
        filteredOrders.push(ord);
      }
    }
    detailedOrders = filteredOrders;
  }

  return {
    totalFetched: detailedOrders.length,
    more: listMeta.more,
    nextCursor: listMeta.nextCursor,
    orderStatuses: targetStatuses,
    orders: detailedOrders,
  };
}

/**
 * Mengambil detail escrow/potongan Shopee secara batch (maks 50 order_sn per panggilan)
 * dengan fallback otomatis ke get_escrow_detail per order jika endpoint batch gagal.
 */
function fetchShopeeEscrowBatch(orderSnList, accessToken) {
  var list = Array.isArray(orderSnList)
    ? orderSnList
        .map(function (sn) {
          return String(sn || "").trim();
        })
        .filter(Boolean)
    : [];

  var escrowMap = {};
  var escrowErrors = {};
  if (!list.length) {
    return { escrowMap: escrowMap, escrowErrors: escrowErrors };
  }

  var token = accessToken || getValidShopeeAccessToken();

  for (var start = 0; start < list.length; start += 50) {
    var chunk = list.slice(start, start + 50);
    var batchSucceeded = false;
    try {
      var batchRes = shopeeRequestRaw("/api/v2/payment/get_escrow_detail_batch", {
        method: "post",
        accessToken: token,
        body: {
          order_sn_list: chunk,
        },
      });
      var items =
        (batchRes && Array.isArray(batchRes.response)
          ? batchRes.response
          : batchRes &&
              batchRes.response &&
              Array.isArray(batchRes.response.escrow_detail_list)
            ? batchRes.response.escrow_detail_list
            : []) || [];

      for (var i = 0; i < items.length; i++) {
        var entry = items[i] || {};
        var detail = entry.escrow_detail || entry;
        var sn = String(detail.order_sn || entry.order_sn || "").trim();
        if (sn) {
          escrowMap[sn] = detail;
        }
      }
      batchSucceeded = true;
    } catch (batchErr) {
      batchSucceeded = false;
    }

    if (!batchSucceeded) {
      for (var j = 0; j < chunk.length; j++) {
        var singleSn = chunk[j];
        try {
          var singleRes = shopeeRequestRaw("/api/v2/payment/get_escrow_detail", {
            method: "get",
            accessToken: token,
            query: {
              order_sn: singleSn,
            },
          });
          if (singleRes && singleRes.response) {
            escrowMap[singleSn] = singleRes.response;
          }
        } catch (singleErr) {
          escrowErrors[singleSn] =
            singleErr && singleErr.message
              ? singleErr.message
              : "Gagal mengambil detail escrow.";
        }
      }
    }
  }

  return {
    escrowMap: escrowMap,
    escrowErrors: escrowErrors,
  };
}

/**
 * Mengambil daftar pesanan (mendukung pagination multi-halaman per status), detail pesanan,
 * dan rincian potongan escrow Shopee dalam satu panggilan terpadu.
 * Default hanya menarik pesanan "Perlu Dikirim" (READY_TO_SHIP, PROCESSED).
 */
function fetchShopeeOrdersWithEscrow(options) {
  var opts = options || {};
  var accessToken = getValidShopeeAccessToken();
  var optionalFields = opts.optionalFields || SHOPEE_DEFAULT_OPTIONAL_FIELDS;
  var includeEscrow = opts.includeEscrow !== false;
  var targetStatuses = spResolveTargetOrderStatuses(opts);

  var orderSns = [];
  var seenSn = {};
  var listMeta = {
    more: false,
    nextCursor: "",
    pagesFetched: 0,
  };
  var serverTimeSec = Math.floor(Date.now() / 1000);

  if (Array.isArray(opts.orderSnList) && opts.orderSnList.length) {
    for (var s = 0; s < opts.orderSnList.length; s++) {
      var cleanSn = String(opts.orderSnList[s] || "").trim();
      if (cleanSn && !seenSn[cleanSn]) {
        seenSn[cleanSn] = true;
        orderSns.push(cleanSn);
      }
    }
  } else {
    var daysBack = Math.min(15, Math.max(1, Number(opts.daysBack) || 7));
    var timeTo = Number(opts.timeTo) || serverTimeSec;
    var timeFrom = Number(opts.timeFrom) || timeTo - daysBack * 24 * 60 * 60;
    if (timeTo - timeFrom > 15 * 24 * 60 * 60) {
      timeFrom = timeTo - 15 * 24 * 60 * 60 + 60;
    }
    var pageSize = Math.min(100, Math.max(1, Number(opts.pageSize) || 50));
    var maxPages = Math.min(10, Math.max(1, Number(opts.maxPages) || 5));

    for (var stIdx = 0; stIdx < targetStatuses.length; stIdx++) {
      var statusCode = targetStatuses[stIdx];
      var cursor = targetStatuses.length === 1 && opts.cursor ? opts.cursor : "";
      var statusMore = false;
      var statusNextCursor = "";

      for (var page = 0; page < maxPages; page++) {
        var listRes = shopeeRequestRaw("/api/v2/order/get_order_list", {
          method: "get",
          accessToken: accessToken,
          query: {
            time_range_field: opts.timeRangeField || "update_time",
            time_from: timeFrom,
            time_to: timeTo,
            page_size: pageSize,
            cursor: cursor,
            order_status: statusCode,
          },
        });

        var respObj = (listRes && listRes.response) || {};
        var rawOrders = Array.isArray(respObj.order_list)
          ? respObj.order_list
          : [];
        for (var i = 0; i < rawOrders.length; i++) {
          var rSn =
            rawOrders[i] && rawOrders[i].order_sn
              ? String(rawOrders[i].order_sn).trim()
              : "";
          if (rSn && !seenSn[rSn]) {
            seenSn[rSn] = true;
            orderSns.push(rSn);
          }
        }
        listMeta.pagesFetched += 1;
        statusMore = Boolean(respObj.more);
        statusNextCursor = respObj.next_cursor || "";
        if (!statusMore || !statusNextCursor) {
          break;
        }
        cursor = statusNextCursor;
      }

      if (statusMore) {
        listMeta.more = true;
        listMeta.nextCursor = statusNextCursor;
      }
    }
  }

  var detailedOrders = [];
  for (var start = 0; start < orderSns.length; start += 50) {
    var chunk = orderSns.slice(start, start + 50);
    var detailRes = shopeeRequestRaw("/api/v2/order/get_order_detail", {
      method: "get",
      accessToken: accessToken,
      query: {
        order_sn_list: chunk.join(","),
        response_optional_fields: optionalFields,
      },
    });
    var chunkOrders =
      (detailRes && detailRes.response && detailRes.response.order_list) || [];
    detailedOrders = detailedOrders.concat(chunkOrders);
  }

  if (targetStatuses.length > 0) {
    var allowedStatusMap = {};
    for (var ts = 0; ts < targetStatuses.length; ts++) {
      allowedStatusMap[targetStatuses[ts]] = true;
    }
    var filteredOrders = [];
    for (var fo = 0; fo < detailedOrders.length; fo++) {
      var ord = detailedOrders[fo];
      var ordStatus = String((ord && ord.order_status) || "")
        .toUpperCase()
        .trim();
      if (ord && allowedStatusMap[ordStatus]) {
        filteredOrders.push(ord);
      }
    }
    detailedOrders = filteredOrders;
  }

  var escrowResult = { escrowMap: {}, escrowErrors: {} };
  if (includeEscrow && detailedOrders.length) {
    var escrowTargetSns = [];
    for (var k = 0; k < detailedOrders.length; k++) {
      var o = detailedOrders[k];
      if (o && o.order_sn && String(o.order_status || "").toUpperCase() !== "CANCELLED") {
        escrowTargetSns.push(String(o.order_sn));
      }
    }
    if (escrowTargetSns.length) {
      escrowResult = fetchShopeeEscrowBatch(escrowTargetSns, accessToken);
    }
  }

  return {
    totalFetched: detailedOrders.length,
    more: listMeta.more,
    nextCursor: listMeta.nextCursor,
    pagesFetched: listMeta.pagesFetched,
    orderStatuses: targetStatuses,
    serverTimeSec: serverTimeSec,
    orders: detailedOrders,
    escrowMap: escrowResult.escrowMap,
    escrowErrors: escrowResult.escrowErrors,
  };
}

/**
 * Fungsi uji coba langsung dari Apps Script Editor (tarik pesanan 7 hari terakhir).
 */
function testFetchShopeeOrders() {
  var result = fetchShopeeOrders({ daysBack: 7, pageSize: 20 });
  Logger.log(
    "Total pesanan ditemukan (7 hari terakhir): " + result.totalFetched,
  );
  Logger.log(JSON.stringify(result, null, 2));
  return result;
}

/**
 * Mengecek apakah trigger sync 24/7 Shopee ke Firestore sudah terpasang.
 */
function hasShopeeSyncTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "syncShopeeOrdersTrigger") {
      return true;
    }
  }
  return false;
}

/**
 * Handler action POST: cek status koneksi token Shopee + status Service Account Firebase.
 */
function handleShopeeStatus() {
  var cfg = getShopeeConfig();
  var fbCfg = getFirebaseServiceConfig();
  return jsonResponse({
    success: true,
    data: {
      configured: Boolean(cfg.partnerId && cfg.partnerKey),
      authorized: Boolean(cfg.shopId && cfg.refreshToken),
      shopId: cfg.shopId || null,
      expiresAt: cfg.expiresAt || null,
      isAccessTokenValid: Boolean(
        cfg.accessToken && cfg.expiresAt > Date.now() + 60000,
      ),
      firebaseConfigured: fbCfg.configured,
      firebaseProjectId: fbCfg.projectId || null,
      hasSyncTrigger: hasShopeeSyncTrigger(),
    },
  });
}

/**
 * Handler action POST: paksa refresh token Shopee.
 */
function handleShopeeRefreshAction() {
  refreshShopeeToken();
  return handleShopeeStatus();
}

/**
 * Handler action POST: tarik daftar + detail pesanan Shopee.
 */
function handleShopeeFetchOrdersAction(payload) {
  var result = fetchShopeeOrders({
    daysBack: payload.daysBack,
    timeFrom: payload.timeFrom,
    timeTo: payload.timeTo,
    timeRangeField: payload.timeRangeField,
    orderStatuses: payload.orderStatuses,
    orderStatus: payload.orderStatus,
    pageSize: payload.pageSize,
    cursor: payload.cursor,
    orderSnList: payload.orderSnList,
    optionalFields: payload.optionalFields,
  });
  return jsonResponse({
    success: true,
    data: result,
  });
}

/**
 * Handler action POST: tarik pesanan + detail + rincian potongan escrow Shopee.
 */
function handleShopeeFetchOrdersWithEscrowAction(payload) {
  var result = fetchShopeeOrdersWithEscrow({
    daysBack: payload.daysBack,
    timeFrom: payload.timeFrom,
    timeTo: payload.timeTo,
    timeRangeField: payload.timeRangeField,
    orderStatuses: payload.orderStatuses,
    orderStatus: payload.orderStatus,
    pageSize: payload.pageSize,
    maxPages: payload.maxPages,
    cursor: payload.cursor,
    orderSnList: payload.orderSnList,
    optionalFields: payload.optionalFields,
    includeEscrow: payload.includeEscrow !== false,
  });
  return jsonResponse({
    success: true,
    data: result,
  });
}

/**
 * Handler action POST: tarik rincian escrow Shopee batch.
 */
function handleShopeeFetchEscrowAction(payload) {
  var sns = Array.isArray(payload && payload.orderSnList)
    ? payload.orderSnList
    : [];
  if (!sns.length) {
    return jsonResponse({
      success: false,
      error: "orderSnList wajib diisi untuk mengambil rincian escrow Shopee.",
    });
  }
  var result = fetchShopeeEscrowBatch(sns);
  return jsonResponse({
    success: true,
    data: result,
  });
}

/**
 * Handler action POST: cek koneksi Firebase Service Account.
 */
function handleFirebaseStatusAction() {
  var fbCfg = getFirebaseServiceConfig();
  if (!fbCfg.configured) {
    return jsonResponse({
      success: true,
      data: {
        configured: false,
        connected: false,
        projectId: fbCfg.projectId || null,
        hasSyncTrigger: hasShopeeSyncTrigger(),
      },
    });
  }
  getFirebaseAccessToken();
  return jsonResponse({
    success: true,
    data: {
      configured: true,
      connected: true,
      projectId: fbCfg.projectId,
      hasSyncTrigger: hasShopeeSyncTrigger(),
    },
  });
}

/**
 * Handler action POST: jalankan sinkronisasi penuh Shopee -> Firestore dari server GAS.
 */
function handleShopeeSyncNowAction(payload) {
  var fbCfg = getFirebaseServiceConfig();
  if (!fbCfg.configured) {
    return jsonResponse({
      success: false,
      code: "FIREBASE_SERVICE_ACCOUNT_MISSING",
      error:
        "Service Account Firebase belum diisi di Script Properties code.gs (FIREBASE_CLIENT_EMAIL & FIREBASE_PRIVATE_KEY).",
    });
  }
  var summary = syncShopeeOrdersToFirestore({
    source: (payload && payload.source) || "manual_web",
    fullSync: Boolean(payload && payload.fullSync),
    daysBack: payload && payload.daysBack,
    orderStatuses: payload && payload.orderStatuses,
    orderStatus: payload && payload.orderStatus,
    includeUnpaid:
      payload && typeof payload.includeUnpaid === "boolean"
        ? payload.includeUnpaid
        : undefined,
    autoSetDeadlineFromShipByDate:
      payload && typeof payload.autoSetDeadlineFromShipByDate === "boolean"
        ? payload.autoSetDeadlineFromShipByDate
        : undefined,
  });
  return jsonResponse({
    success: true,
    data: summary,
  });
}

/**
 * Helper: normalisasi URL gambar Shopee ke HTTPS jika perlu.
 */
function spNormalizeImageUrl(rawUrl) {
  var s = String(rawUrl || "").trim();
  if (!s) return "";
  if (
    s.indexOf("http://") === 0 &&
    (s.indexOf("shopee") !== -1 || s.indexOf("susercontent") !== -1)
  ) {
    return "https://" + s.slice(7);
  }
  return s;
}

/**
 * Helper: normalisasi array URL gambar produk (unik, trim, maksimal 12 foto).
 */
function spNormalizeImagesArray(rawImages, fallbackImageUrl) {
  var list = Array.isArray(rawImages) ? rawImages.slice() : [];
  if (fallbackImageUrl && typeof fallbackImageUrl === "string") {
    list.push(fallbackImageUrl);
  }
  var out = [];
  var seen = {};
  for (var i = 0; i < list.length && out.length < 12; i++) {
    var entry = list[i];
    var raw =
      entry && typeof entry === "object"
        ? entry.imageUrl || entry.image_url || entry.url || ""
        : entry;
    var url = spNormalizeImageUrl(raw);
    if (url && !seen[url]) {
      seen[url] = true;
      out.push(url);
    }
  }
  return out;
}

/**
 * Helper: mengekstrak URL gambar produk dari get_item_base_info Shopee
 * (mendukung image_url_list, image_id_list, dan promotion_image).
 */
function spExtractShopeeBaseImages(info) {
  var urls = [];
  if (!info || typeof info !== "object") return urls;
  var imgObj = info.image && typeof info.image === "object" ? info.image : null;
  if (imgObj) {
    if (Array.isArray(imgObj.image_url_list)) {
      urls = urls.concat(imgObj.image_url_list);
    }
    if (!urls.length && Array.isArray(imgObj.image_id_list)) {
      for (var i = 0; i < imgObj.image_id_list.length; i++) {
        var imgId = String(imgObj.image_id_list[i] || "").trim();
        if (imgId) {
          urls.push(
            imgId.indexOf("http") === 0
              ? imgId
              : "https://cf.shopee.co.id/file/" + imgId,
          );
        }
      }
    }
  }
  var promoImg =
    info.promotion_image && typeof info.promotion_image === "object"
      ? info.promotion_image
      : null;
  if (!urls.length && promoImg) {
    if (Array.isArray(promoImg.image_url_list)) {
      urls = urls.concat(promoImg.image_url_list);
    } else if (Array.isArray(promoImg.image_id_list)) {
      for (var p = 0; p < promoImg.image_id_list.length; p++) {
        var pId = String(promoImg.image_id_list[p] || "").trim();
        if (pId) {
          urls.push(
            pId.indexOf("http") === 0
              ? pId
              : "https://cf.shopee.co.id/file/" + pId,
          );
        }
      }
    }
  }
  return spNormalizeImagesArray(urls, "");
}

/**
 * Helper: normalisasi variantGroups menjadi [{ name, options: [{ label, imageUrl }] }].
 * Mendukung format lama (options berupa string[]) maupun format baru ({ label, imageUrl }).
 */
function spNormalizeVariantGroups(rawGroups) {
  if (!Array.isArray(rawGroups)) return [];
  var out = [];
  for (var g = 0; g < rawGroups.length; g++) {
    var grp = rawGroups[g];
    if (!grp || typeof grp !== "object") continue;
    var name = spCleanName(grp.name || "Varian " + (g + 1), 80);
    if (!name) continue;
    var rawOpts = Array.isArray(grp.options) ? grp.options : [];
    var normOpts = [];
    var seenOpt = {};
    for (var o = 0; o < rawOpts.length; o++) {
      var opt = rawOpts[o];
      var label = "";
      var imgUrl = "";
      if (typeof opt === "string") {
        label = spCleanName(opt, 80);
      } else if (opt && typeof opt === "object") {
        label = spCleanName(opt.label || opt.option || opt.name || "", 80);
        imgUrl = String(
          opt.imageUrl || (opt.image && opt.image.image_url) || "",
        ).trim();
      }
      if (!label) continue;
      var key = label.toLowerCase();
      if (seenOpt[key] !== undefined) {
        if (imgUrl && !normOpts[seenOpt[key]].imageUrl) {
          normOpts[seenOpt[key]].imageUrl = imgUrl;
        }
        continue;
      }
      seenOpt[key] = normOpts.length;
      normOpts.push({
        label: label,
        imageUrl: imgUrl,
      });
    }
    if (normOpts.length) {
      out.push({
        name: name,
        options: normOpts,
      });
    }
  }
  return out;
}

/**
 * Helper: mengekstrak harga produk/model Shopee dari price_info.
 */
function spExtractShopeePrice(priceInfoArr, fallbackPrice) {
  var arr = Array.isArray(priceInfoArr) ? priceInfoArr : [];
  if (arr.length && arr[0]) {
    var p = Number(
      arr[0].current_price !== undefined && arr[0].current_price !== null
        ? arr[0].current_price
        : arr[0].original_price || 0,
    );
    if (isFinite(p) && p >= 0) return p;
  }
  var fb = Number(fallbackPrice || 0);
  return isFinite(fb) && fb >= 0 ? fb : 0;
}

/**
 * Helper: mengekstrak stok produk/model Shopee dari stock_info_v2 atau stock_info.
 */
function spExtractShopeeStock(obj) {
  if (!obj || typeof obj !== "object") return 0;
  var v2 = obj.stock_info_v2;
  if (v2 && typeof v2 === "object") {
    if (v2.summary_info && typeof v2.summary_info === "object") {
      var totalAvail = Number(v2.summary_info.total_available_stock);
      if (isFinite(totalAvail) && totalAvail >= 0) return totalAvail;
    }
    if (Array.isArray(v2.seller_stock) && v2.seller_stock.length) {
      var sumStock = 0;
      for (var s = 0; s < v2.seller_stock.length; s++) {
        var st = Number(v2.seller_stock[s] && v2.seller_stock[s].stock);
        if (isFinite(st) && st > 0) sumStock += st;
      }
      return sumStock;
    }
  }
  if (Array.isArray(obj.stock_info) && obj.stock_info.length && obj.stock_info[0]) {
    var si = obj.stock_info[0];
    var val = Number(
      si.total_available_stock !== undefined
        ? si.total_available_stock
        : si.current_stock !== undefined
          ? si.current_stock
          : si.normal_stock || 0,
    );
    if (isFinite(val) && val >= 0) return val;
  }
  return 0;
}

/**
 * Mengambil katalog produk toko Shopee beserta galeri foto, foto utama,
 * group varian (tier_variation beserta foto opsi), & semua model varian.
 * Mendukung pagination multi-halaman via maxItems / fetchAll.
 */
function fetchShopeeCatalog(options) {
  var opts = options || {};
  var accessToken = getValidShopeeAccessToken();
  var startOffset = Math.max(0, Number(opts.offset) || 0);
  var rawPageSize = Number(opts.pageSize);
  var hasMaxItems =
    opts.maxItems !== undefined && opts.maxItems !== null && opts.maxItems !== "";
  var fetchAll = Boolean(opts.fetchAll);
  var pageSize = Math.min(
    100,
    Math.max(1, rawPageSize || (hasMaxItems || fetchAll ? 50 : 20)),
  );
  var maxItems = fetchAll
    ? 10000
    : hasMaxItems
      ? Math.max(1, Number(opts.maxItems) || 200)
      : pageSize;
  var itemStatus = String(opts.itemStatus || "NORMAL").trim();

  var curOffset = startOffset;
  var itemIds = [];
  var seenItemIds = {};
  var totalCount = 0;
  var hasNextPage = false;
  var nextOffset = startOffset;
  var maxLoopPages = Math.min(200, Math.ceil(maxItems / pageSize) + 2);

  for (var p = 0; p < maxLoopPages; p++) {
    var remaining = maxItems - itemIds.length;
    if (remaining <= 0) break;
    var reqPageSize = Math.min(pageSize, remaining);

    var listRes = shopeeRequestRaw("/api/v2/product/get_item_list", {
      method: "get",
      accessToken: accessToken,
      query: {
        offset: curOffset,
        page_size: reqPageSize,
        item_status: itemStatus,
      },
    });

    var listResp = (listRes && listRes.response) || {};
    if (listResp.total_count !== undefined && listResp.total_count !== null) {
      totalCount = Number(listResp.total_count) || totalCount;
    }
    var rawItemList = Array.isArray(listResp.item) ? listResp.item : [];
    for (var i = 0; i < rawItemList.length; i++) {
      if (rawItemList[i] && rawItemList[i].item_id) {
        var nid = Number(rawItemList[i].item_id);
        var idKey = String(nid);
        if (!seenItemIds[idKey]) {
          seenItemIds[idKey] = true;
          itemIds.push(nid);
        }
      }
    }

    hasNextPage = Boolean(listResp.has_next_page);
    nextOffset =
      listResp.next_offset !== undefined && listResp.next_offset !== null
        ? Number(listResp.next_offset)
        : curOffset + rawItemList.length;

    if (!hasNextPage || !rawItemList.length || nextOffset <= curOffset) {
      break;
    }
    if (itemIds.length >= maxItems) {
      break;
    }
    curOffset = nextOffset;
  }

  var catalogItems = [];
  var itemErrors = [];

  // Batas maksimal Shopee get_item_base_info adalah 50 item_id per panggilan
  for (var start = 0; start < itemIds.length; start += 50) {
    var chunkIds = itemIds.slice(start, start + 50);
    var baseRes = shopeeRequestRaw("/api/v2/product/get_item_base_info", {
      method: "get",
      accessToken: accessToken,
      query: {
        item_id_list: chunkIds.join(","),
      },
    });
    var baseList =
      (baseRes && baseRes.response && baseRes.response.item_list) || [];

    for (var b = 0; b < baseList.length; b++) {
      var info = baseList[b] || {};
      var idStr = info.item_id ? String(info.item_id).trim() : "";
      var images = spExtractShopeeBaseImages(info);
      var imageUrl = images.length ? images[0] : "";
      var basePrice = spExtractShopeePrice(info.price_info, 0);
      var baseStock = spExtractShopeeStock(info);

      var variantGroups = [];
      var models = [];
      if (info.has_model && idStr) {
        try {
          var modelRes = shopeeRequestRaw("/api/v2/product/get_model_list", {
            method: "get",
            accessToken: accessToken,
            query: {
              item_id: Number(idStr),
            },
          });
          var mResp = (modelRes && modelRes.response) || {};
          var rawTiers = Array.isArray(mResp.tier_variation)
            ? mResp.tier_variation
            : [];
          var tierLookup = [];

          for (var t = 0; t < rawTiers.length; t++) {
            var tv = rawTiers[t] || {};
            var tierName = spCleanName(tv.name || "Varian " + (t + 1), 80);
            var optList = Array.isArray(tv.option_list) ? tv.option_list : [];
            var optsArr = [];
            var indexedOpts = [];
            for (var o = 0; o < optList.length; o++) {
              var rawOpt = optList[o] || {};
              var optLabel = spCleanName(rawOpt.option || "", 80);
              var rawOptImgUrl =
                rawOpt.image && rawOpt.image.image_url
                  ? String(rawOpt.image.image_url).trim()
                  : "";
              if (!rawOptImgUrl && rawOpt.image && rawOpt.image.image_id) {
                var rawOptImgId = String(rawOpt.image.image_id).trim();
                if (rawOptImgId) {
                  rawOptImgUrl =
                    rawOptImgId.indexOf("http") === 0
                      ? rawOptImgId
                      : "https://cf.shopee.co.id/file/" + rawOptImgId;
                }
              }
              var optImg = spNormalizeImageUrl(rawOptImgUrl);
              indexedOpts.push({
                label: optLabel,
                imageUrl: optImg,
              });
              if (optLabel) {
                optsArr.push({
                  label: optLabel,
                  imageUrl: optImg,
                });
              }
            }
            tierLookup.push({
              name: tierName,
              indexedOpts: indexedOpts,
            });
            variantGroups.push({
              name: tierName,
              options: optsArr,
            });
          }

          var rawModels = Array.isArray(mResp.model) ? mResp.model : [];
          for (var m = 0; m < rawModels.length; m++) {
            var md = rawModels[m] || {};
            var tIdxArr = Array.isArray(md.tier_index) ? md.tier_index : [];
            var tierValues = [];
            var variantAttributes = {};
            var variantImageUrl = "";
            for (var ti = 0; ti < tIdxArr.length; ti++) {
              var lk = tierLookup[ti];
              var optIdx = Number(tIdxArr[ti]);
              if (lk && lk.indexedOpts[optIdx]) {
                var optEntry = lk.indexedOpts[optIdx];
                if (optEntry.label) {
                  tierValues.push(optEntry.label);
                  variantAttributes[lk.name] = optEntry.label;
                }
                if (!variantImageUrl && optEntry.imageUrl) {
                  variantImageUrl = optEntry.imageUrl;
                }
              }
            }
            if (!variantImageUrl) {
              variantImageUrl = imageUrl;
            }
            var mdName = spCleanName(md.model_name || "", 120);
            if (!mdName && tierValues.length) {
              mdName = spCleanName(tierValues.join(", "), 120);
            }
            var mPrice = spExtractShopeePrice(md.price_info, basePrice);
            var mStock = spExtractShopeeStock(md);

            models.push({
              modelId: md.model_id ? String(md.model_id).trim() : "",
              modelName: mdName || "Standar",
              modelSku: String(md.model_sku || "").trim(),
              imageUrl: variantImageUrl,
              tierIndex: tIdxArr,
              tierValues: tierValues,
              variantAttributes: variantAttributes,
              price: mPrice,
              stock: mStock,
            });
          }
        } catch (modelErr) {
          itemErrors.push(
            "Gagal ambil model item " +
              idStr +
              ": " +
              ((modelErr && modelErr.message) || String(modelErr)),
          );
        }
      }

      if (!images.length) {
        var variantFallbackUrls = [];
        for (var vgIdx = 0; vgIdx < variantGroups.length; vgIdx++) {
          var vgOpts = variantGroups[vgIdx].options || [];
          for (var voIdx = 0; voIdx < vgOpts.length; voIdx++) {
            if (vgOpts[voIdx] && vgOpts[voIdx].imageUrl) {
              variantFallbackUrls.push(vgOpts[voIdx].imageUrl);
            }
          }
        }
        for (var mdIdx = 0; mdIdx < models.length; mdIdx++) {
          if (models[mdIdx] && models[mdIdx].imageUrl) {
            variantFallbackUrls.push(models[mdIdx].imageUrl);
          }
        }
        images = spNormalizeImagesArray(variantFallbackUrls, "");
        imageUrl = images.length ? images[0] : "";
      }

      catalogItems.push({
        itemId: idStr,
        itemName: spCleanName(info.item_name || "", 200),
        itemSku: String(info.item_sku || "").trim(),
        hasModel: Boolean(info.has_model),
        images: images,
        imageUrl: imageUrl,
        price: basePrice,
        stock: baseStock,
        variantGroups: variantGroups,
        models: models,
      });
    }
  }

  return {
    items: catalogItems,
    totalCount: totalCount || catalogItems.length,
    hasNextPage: hasNextPage,
    nextOffset: nextOffset,
    errors: itemErrors,
  };
}

function handleShopeeFetchCatalogAction(payload) {
  var result = fetchShopeeCatalog({
    offset: payload && payload.offset,
    pageSize: payload && payload.pageSize,
    maxItems: payload && payload.maxItems,
    fetchAll: Boolean(payload && payload.fetchAll),
    itemStatus: payload && payload.itemStatus,
  });
  return jsonResponse({
    success: true,
    data: result,
  });
}

/**
 * Handler action POST: export katalog produk Shopee langsung ke Firestore (master_produk).
 */
function handleShopeeExportCatalogToFirestoreAction(payload) {
  var fbCfg = getFirebaseServiceConfig();
  if (!fbCfg.configured) {
    return jsonResponse({
      success: false,
      code: "FIREBASE_SERVICE_ACCOUNT_MISSING",
      error:
        "Service Account Firebase belum diisi di Script Properties code.gs (FIREBASE_CLIENT_EMAIL & FIREBASE_PRIVATE_KEY).",
    });
  }
  var result = exportShopeeCatalogToFirestore({
    offset: payload && payload.offset,
    pageSize: payload && payload.pageSize,
    maxItems: payload && payload.maxItems,
    fetchAll: Boolean(payload && payload.fetchAll),
    itemStatus: payload && payload.itemStatus,
    overwriteTitle: Boolean(payload && payload.overwriteTitle),
  });
  return jsonResponse({
    success: true,
    data: result,
  });
}

/**
 * Handler action POST: meneruskan request bertanda tangan HMAC-SHA256 ke endpoint Shopee v2 mana pun.
 */
function handleShopeeGenericRequestAction(payload) {
  if (!payload || !payload.path) {
    return jsonResponse({
      success: false,
      error: "Parameter path endpoint Shopee wajib diisi.",
    });
  }
  var res = shopeeRequestRaw(payload.path, {
    method: payload.method || "get",
    query: payload.query || null,
    body: payload.body,
    isAuthEndpoint: Boolean(payload.isAuthEndpoint),
  });
  return jsonResponse({
    success: true,
    data: res,
  });
}

/* =====================================================================
 * MODUL FIREBASE SERVICE ACCOUNT & FIRESTORE REST API V1
 * ===================================================================== */

function getFirebaseServiceConfig() {
  var props = PropertiesService.getScriptProperties();
  var projectId = String(
    props.getProperty("FIREBASE_PROJECT_ID") || DEFAULT_FIREBASE_PROJECT_ID,
  ).trim();
  var clientEmail = String(
    props.getProperty("FIREBASE_CLIENT_EMAIL") || "",
  ).trim();
  var rawKey = String(props.getProperty("FIREBASE_PRIVATE_KEY") || "").trim();
  var privateKey = rawKey.replace(/\\n/g, "\n");
  return {
    projectId: projectId,
    clientEmail: clientEmail,
    privateKey: privateKey,
    configured: Boolean(projectId && clientEmail && privateKey),
  };
}

function base64UrlEncodeBytes(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, "");
}

function base64UrlEncodeString(str) {
  return Utilities.base64EncodeWebSafe(str, Utilities.Charset.UTF_8).replace(
    /=+$/,
    "",
  );
}

function getFirebaseAccessToken(forceRefresh) {
  var cache = CacheService.getScriptCache();
  if (!forceRefresh) {
    var cached = cache.get("ZCP_FS_ACCESS_TOKEN");
    if (cached) return cached;
  }

  var cfg = getFirebaseServiceConfig();
  if (!cfg.configured) {
    throw new Error(
      "Script Properties FIREBASE_CLIENT_EMAIL dan FIREBASE_PRIVATE_KEY wajib diisi.",
    );
  }

  var nowSec = Math.floor(Date.now() / 1000);
  var headerB64 = base64UrlEncodeString(
    JSON.stringify({ alg: "RS256", typ: "JWT" }),
  );
  var claimB64 = base64UrlEncodeString(
    JSON.stringify({
      iss: cfg.clientEmail,
      scope: "https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );
  var unsignedJwt = headerB64 + "." + claimB64;
  var sigBytes = Utilities.computeRsaSha256Signature(
    unsignedJwt,
    cfg.privateKey,
  );
  var jwt = unsignedJwt + "." + base64UrlEncodeBytes(sigBytes);

  var tokenRes = UrlFetchApp.fetch("https://oauth2.googleapis.com/token", {
    method: "post",
    payload: {
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    },
    muteHttpExceptions: true,
  });

  var status = tokenRes.getResponseCode();
  var text = tokenRes.getContentText() || "{}";
  var parsed = JSON.parse(text);
  if (status < 200 || status >= 300 || !parsed.access_token) {
    throw new Error(
      "Gagal mendapatkan token Firebase Service Account (HTTP " +
        status +
        "): " +
        (parsed.error_description || parsed.error || text),
    );
  }

  cache.put("ZCP_FS_ACCESS_TOKEN", parsed.access_token, 3000);
  return parsed.access_token;
}

function fsTimestamp(dateOrIso) {
  var iso = "";
  if (dateOrIso instanceof Date) {
    iso = dateOrIso.toISOString();
  } else if (typeof dateOrIso === "number" && isFinite(dateOrIso)) {
    iso = new Date(dateOrIso).toISOString();
  } else if (typeof dateOrIso === "string" && dateOrIso.trim()) {
    iso = dateOrIso.trim();
  } else {
    iso = new Date().toISOString();
  }
  return { __fsTimestamp: iso };
}

function fsToValue(val) {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === "object" && val.__fsTimestamp) {
    return { timestampValue: String(val.__fsTimestamp) };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (typeof val === "boolean") {
    return { booleanValue: val };
  }
  if (typeof val === "number") {
    if (!isFinite(val)) return { integerValue: "0" };
    if (Math.floor(val) === val) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === "string") {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    var arrValues = [];
    for (var i = 0; i < val.length; i++) {
      arrValues.push(fsToValue(val[i]));
    }
    return { arrayValue: { values: arrValues } };
  }
  if (typeof val === "object") {
    return { mapValue: { fields: fsToFields(val) } };
  }
  return { stringValue: String(val) };
}

function fsToFields(obj) {
  var fields = {};
  var keys = Object.keys(obj || {});
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (obj[k] === undefined) continue;
    fields[k] = fsToValue(obj[k]);
  }
  return fields;
}

function fsFromValue(v) {
  if (!v || typeof v !== "object") return null;
  if (v.nullValue !== undefined) return null;
  if (v.booleanValue !== undefined) return Boolean(v.booleanValue);
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (v.doubleValue !== undefined) return Number(v.doubleValue);
  if (v.stringValue !== undefined) return String(v.stringValue);
  if (v.timestampValue !== undefined) return String(v.timestampValue);
  if (v.arrayValue) {
    var rawArr = Array.isArray(v.arrayValue.values) ? v.arrayValue.values : [];
    var outArr = [];
    for (var i = 0; i < rawArr.length; i++) {
      outArr.push(fsFromValue(rawArr[i]));
    }
    return outArr;
  }
  if (v.mapValue) {
    var outMap = {};
    var mf = v.mapValue.fields || {};
    var mKeys = Object.keys(mf);
    for (var j = 0; j < mKeys.length; j++) {
      outMap[mKeys[j]] = fsFromValue(mf[mKeys[j]]);
    }
    return outMap;
  }
  return null;
}

function fsFromDoc(doc) {
  if (!doc || !doc.name) return null;
  var parts = String(doc.name).split("/");
  var out = { id: parts[parts.length - 1] };
  var fields = doc.fields || {};
  var keys = Object.keys(fields);
  for (var i = 0; i < keys.length; i++) {
    out[keys[i]] = fsFromValue(fields[keys[i]]);
  }
  return out;
}

function fsRequest(method, relPath, bodyObj, queryPairs) {
  var cfg = getFirebaseServiceConfig();
  var token = getFirebaseAccessToken(false);
  var cleanRel = String(relPath || "");
  if (cleanRel && cleanRel.charAt(0) !== "/" && cleanRel.charAt(0) !== ":") {
    cleanRel = "/" + cleanRel;
  }
  var baseUrl =
    "https://firestore.googleapis.com/v1/projects/" +
    encodeURIComponent(cfg.projectId) +
    "/databases/(default)/documents" +
    cleanRel;

  var qs = "";
  if (Array.isArray(queryPairs) && queryPairs.length) {
    var qParts = [];
    for (var i = 0; i < queryPairs.length; i++) {
      qParts.push(
        encodeURIComponent(queryPairs[i][0]) +
          "=" +
          encodeURIComponent(String(queryPairs[i][1])),
      );
    }
    qs = "?" + qParts.join("&");
  }

  var fetchOpts = {
    method: String(method || "get").toLowerCase(),
    headers: {
      Authorization: "Bearer " + token,
    },
    muteHttpExceptions: true,
  };
  if (bodyObj !== undefined && bodyObj !== null) {
    fetchOpts.contentType = "application/json";
    fetchOpts.payload = JSON.stringify(bodyObj);
  }

  var resp = UrlFetchApp.fetch(baseUrl + qs, fetchOpts);
  if (resp.getResponseCode() === 401) {
    token = getFirebaseAccessToken(true);
    fetchOpts.headers.Authorization = "Bearer " + token;
    resp = UrlFetchApp.fetch(baseUrl + qs, fetchOpts);
  }

  var code = resp.getResponseCode();
  var text = resp.getContentText() || "{}";
  var parsed = {};
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    parsed = { raw: text };
  }

  return {
    status: code,
    data: parsed,
    rawText: text,
  };
}

function fsGetDoc(docPath) {
  var res = fsRequest("get", "/" + String(docPath).replace(/^\/+/, ""));
  if (res.status === 404) return null;
  if (res.status < 200 || res.status >= 300) {
    throw new Error(
      "Firestore GET gagal (" + res.status + "): " + res.rawText,
    );
  }
  return fsFromDoc(res.data);
}

function fsSetDoc(docPath, dataObj, updateMaskFields) {
  var queryPairs = [];
  if (Array.isArray(updateMaskFields) && updateMaskFields.length) {
    for (var i = 0; i < updateMaskFields.length; i++) {
      queryPairs.push(["updateMask.fieldPaths", updateMaskFields[i]]);
    }
  }
  var res = fsRequest(
    "patch",
    "/" + String(docPath).replace(/^\/+/, ""),
    { fields: fsToFields(dataObj) },
    queryPairs,
  );
  if (res.status < 200 || res.status >= 300) {
    throw new Error(
      "Firestore PATCH gagal (" + res.status + "): " + res.rawText,
    );
  }
  return fsFromDoc(res.data);
}

function fsCreateDoc(collectionPath, dataObj) {
  var res = fsRequest(
    "post",
    "/" + String(collectionPath).replace(/^\/+/, ""),
    { fields: fsToFields(dataObj) },
  );
  if (res.status < 200 || res.status >= 300) {
    throw new Error(
      "Firestore CREATE gagal (" + res.status + "): " + res.rawText,
    );
  }
  return fsFromDoc(res.data);
}

function fsListCollection(collectionPath) {
  var out = [];
  var pageToken = "";
  var cleanCol = "/" + String(collectionPath).replace(/^\/+/, "");
  for (var page = 0; page < 20; page++) {
    var q = [["pageSize", "300"]];
    if (pageToken) {
      q.push(["pageToken", pageToken]);
    }
    var res = fsRequest("get", cleanCol, null, q);
    if (res.status < 200 || res.status >= 300) {
      throw new Error(
        "Firestore LIST " + collectionPath + " gagal (" + res.status + "): " + res.rawText,
      );
    }
    var docs = Array.isArray(res.data.documents) ? res.data.documents : [];
    for (var i = 0; i < docs.length; i++) {
      var mapped = fsFromDoc(docs[i]);
      if (mapped) out.push(mapped);
    }
    pageToken = res.data.nextPageToken || "";
    if (!pageToken) break;
  }
  return out;
}

function fsFindPesananByShopeeSns(orderSns) {
  var map = {};
  var cleanSns = [];
  var seen = {};
  for (var i = 0; i < (orderSns || []).length; i++) {
    var sn = String(orderSns[i] || "").trim();
    if (sn && !seen[sn]) {
      seen[sn] = true;
      cleanSns.push(sn);
    }
  }
  if (!cleanSns.length) return map;

  for (var start = 0; start < cleanSns.length; start += 30) {
    var chunk = cleanSns.slice(start, start + 30);
    var values = [];
    for (var j = 0; j < chunk.length; j++) {
      values.push({ stringValue: chunk[j] });
    }
    var res = fsRequest("post", ":runQuery", {
      structuredQuery: {
        from: [{ collectionId: "pesanan" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "shopeeOrderSn" },
            op: "IN",
            value: { arrayValue: { values: values } },
          },
        },
        limit: 100,
      },
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(
        "Firestore query pesanan gagal (" + res.status + "): " + res.rawText,
      );
    }
    var rows = Array.isArray(res.data) ? res.data : [];
    for (var r = 0; r < rows.length; r++) {
      if (rows[r] && rows[r].document) {
        var docObj = fsFromDoc(rows[r].document);
        if (docObj && docObj.shopeeOrderSn) {
          map[String(docObj.shopeeOrderSn).trim()] = docObj;
        }
      }
    }
  }
  return map;
}

/* =====================================================================
 * ENGINE SINKRONISASI SHOPEE -> FIRESTORE (4-TIER AUTO-MATCH & PROFIT)
 * ===================================================================== */

function spNormalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[/\-_|.,()+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function spCleanName(str, maxLen) {
  var limit = maxLen || 150;
  var clean = String(str || "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length > limit) {
    clean = clean.slice(0, limit).trim();
  }
  return clean;
}

function spSplitVariantSegments(modelName) {
  var raw = spCleanName(modelName, 150);
  if (!raw) return [];
  var parts = raw
    .split(/[,;|]/)
    .map(function (p) {
      return p.replace(/\s+/g, " ").trim();
    })
    .filter(Boolean);

  var priorityRegex =
    /\b(sisi|logo|depan|belakang|lengan|polos|a3|a4|a5|a6|dada|punggung|full|design|desain|cetak|sablon|custom|gambar)\b/i;
  var prioritySegs = [];
  var otherSegs = [];
  for (var i = 0; i < parts.length; i++) {
    if (priorityRegex.test(parts[i])) {
      prioritySegs.push(parts[i]);
    } else {
      otherSegs.push(parts[i]);
    }
  }

  var candidates = [];
  var seen = {};
  function pushCand(val) {
    var k = spNormalizeText(val);
    if (k && !seen[k]) {
      seen[k] = true;
      candidates.push(val);
    }
  }
  for (var a = 0; a < prioritySegs.length; a++) pushCand(prioritySegs[a]);
  pushCand(raw);
  for (var b = 0; b < otherSegs.length; b++) pushCand(otherSegs[b]);
  return candidates;
}

function spInferSidesFromVariant(variantName) {
  var clean = spCleanName(variantName, 150);
  if (!clean) return ["Sisi 1"];

  var sisiNumMatch = clean.match(/(\d+)\s*sisi/i);
  if (sisiNumMatch) {
    var count = parseInt(sisiNumMatch[1], 10);
    if (count >= 1 && count <= 20) {
      var numSides = [];
      for (var i = 1; i <= count; i++) {
        numSides.push("Sisi " + i);
      }
      return numSides;
    }
  }

  var lower = spNormalizeText(clean);
  var dirDefs = [
    ["depan kanan", "Depan Kanan"],
    ["depan kiri", "Depan Kiri"],
    ["depan", "Depan"],
    ["belakang", "Belakang"],
    ["lengan kanan", "Lengan Kanan"],
    ["lengan kiri", "Lengan Kiri"],
    ["dada kanan", "Dada Kanan"],
    ["dada kiri", "Dada Kiri"],
    ["dada", "Dada"],
    ["punggung", "Punggung"],
  ];
  var matchedDirs = [];
  var coveredWords = {};
  for (var d = 0; d < dirDefs.length; d++) {
    var kw = dirDefs[d][0];
    if (lower.indexOf(kw) !== -1) {
      if (kw === "depan" && (coveredWords["depan kanan"] || coveredWords["depan kiri"])) continue;
      if (kw === "dada" && (coveredWords["dada kanan"] || coveredWords["dada kiri"])) continue;
      coveredWords[kw] = true;
      matchedDirs.push(dirDefs[d][1]);
    }
  }
  if (matchedDirs.length > 0 && (matchedDirs.length > 1 || lower.indexOf("+") !== -1 || lower.indexOf("&") !== -1 || lower.indexOf("dan") !== -1)) {
    return matchedDirs;
  }

  if (clean.indexOf("+") !== -1) {
    var plusParts = clean.split("+");
    var expanded = [];
    var seenExp = {};
    for (var p = 0; p < plusParts.length; p++) {
      var part = plusParts[p].replace(/\s+/g, " ").trim();
      if (!part) continue;
      var cntMatch = part.match(/^(\d+)\s+(.+)$/);
      if (cntMatch) {
        var n = parseInt(cntMatch[1], 10);
        var label = spCleanName(cntMatch[2], 60);
        if (n >= 2 && n <= 10 && label) {
          for (var c = 1; c <= n; c++) {
            var itemLabel = label + " " + c;
            if (!seenExp[itemLabel.toLowerCase()]) {
              seenExp[itemLabel.toLowerCase()] = true;
              expanded.push(itemLabel);
            }
          }
          continue;
        }
      }
      if (!seenExp[part.toLowerCase()]) {
        seenExp[part.toLowerCase()] = true;
        expanded.push(spCleanName(part, 80));
      }
    }
    if (expanded.length) return expanded.slice(0, 20);
  }

  return [clean];
}

function spMapShopeeStatusLabel(code) {
  var c = String(code || "").toUpperCase().trim();
  var map = {
    UNPAID: "Belum Bayar",
    READY_TO_SHIP: "Pesanan Belum Diproses",
    PROCESSED: "Telah Diproses",
    RETRY_SHIP: "Perlu Kirim Ulang",
    SHIPPED: "Dikirim",
    TO_CONFIRM_RECEIVE: "Menunggu Konfirmasi",
    COMPLETED: "Selesai",
    IN_CANCEL: "Pengajuan Batal",
    CANCELLED: "Dibatalkan",
    TO_RETURN: "Pengembalian",
  };
  return map[c] || c || "Shopee";
}

function spNormalizeExpedisiAlias(carrier) {
  var raw = spCleanName(carrier, 120);
  if (!raw) return "Shopee Express";
  var low = spNormalizeText(raw);
  if (low.indexOf("spx") !== -1 || low.indexOf("shopee xpress") !== -1 || low.indexOf("shopee express") !== -1) {
    return "SPX Express";
  }
  if (low.indexOf("j t") !== -1 || low.indexOf("j&t") !== -1 || low.indexOf("jnt") !== -1) {
    return "J&T Express";
  }
  if (low.indexOf("jne") !== -1) return "JNE";
  if (low.indexOf("sicepat") !== -1) return "SiCepat";
  if (low.indexOf("anteraja") !== -1) return "AnterAja";
  if (low.indexOf("id express") !== -1 || low === "ide") return "ID Express";
  if (low.indexOf("ninja") !== -1) return "Ninja Xpress";
  if (low.indexOf("gosend") !== -1 || low.indexOf("go send") !== -1) return "GoSend";
  if (low.indexOf("grab") !== -1) return "GrabExpress";
  if (low.indexOf("pos ") !== -1 || low === "pos") return "Pos Indonesia";
  return raw;
}

function spUniqueStrings(arr) {
  var out = [];
  var seen = {};
  for (var i = 0; i < (arr || []).length; i++) {
    var v = String(arr[i] || "").trim();
    if (v && !seen[v.toLowerCase()]) {
      seen[v.toLowerCase()] = true;
      out.push(v);
    }
  }
  return out;
}

function spNormalizeProdukTemplates(produk) {
  var rawTpls = Array.isArray(produk && produk.templateSisi)
    ? produk.templateSisi
    : [];
  var productDenganSisi =
    produk && typeof produk.denganSisi === "boolean" ? produk.denganSisi : true;
  var out = [];
  for (var i = 0; i < rawTpls.length; i++) {
    var t = rawTpls[i] || {};
    var name = spCleanName(t.namaTemplate, 120);
    if (!name) continue;
    var rawSides = spUniqueStrings(Array.isArray(t.sisiList) ? t.sisiList : []);
    var tplDenganSisi = !productDenganSisi
      ? false
      : typeof t.denganSisi === "boolean"
        ? t.denganSisi
        : rawSides.length > 0;
    var sides = tplDenganSisi ? rawSides : [];
    var attrObj = {};
    if (t.variantAttributes && typeof t.variantAttributes === "object") {
      var aKeys = Object.keys(t.variantAttributes);
      for (var ak = 0; ak < aKeys.length; ak++) {
        var kName = String(aKeys[ak] || "").trim();
        var vName = String(t.variantAttributes[aKeys[ak]] || "").trim();
        if (kName && vName) attrObj[kName] = vName;
      }
    }
    var tierVals = [];
    if (Array.isArray(t.tierValues)) {
      for (var tv = 0; tv < t.tierValues.length; tv++) {
        var tvStr = String(t.tierValues[tv] || "").trim();
        if (tvStr) tierVals.push(tvStr);
      }
    }
    out.push({
      id: String(t.id || "").trim() || "tpl_" + (i + 1),
      namaTemplate: name,
      denganSisi: tplDenganSisi,
      sisiList: sides,
      imageUrl: String(t.imageUrl || "").trim(),
      variantAttributes: attrObj,
      tierValues: tierVals,
      modelSku: String(t.modelSku || "").trim(),
      price:
        t.price !== undefined && t.price !== null && t.price !== ""
          ? Math.max(0, Number(t.price) || 0)
          : 0,
      stock:
        t.stock !== undefined && t.stock !== null && t.stock !== ""
          ? Math.max(0, Number(t.stock) || 0)
          : 0,
      hppPerPcs:
        t.hppPerPcs !== undefined && t.hppPerPcs !== null && t.hppPerPcs !== ""
          ? Math.max(0, Number(t.hppPerPcs) || 0)
          : null,
      shopeeModelIds: spUniqueStrings(t.shopeeModelIds || []),
      shopeeKeywords: spUniqueStrings(t.shopeeKeywords || []),
      autoCreatedFromShopee: Boolean(t.autoCreatedFromShopee),
    });
  }
  if (!out.length && productDenganSisi) {
    var fallbackSides = spUniqueStrings(
      Array.isArray(produk && produk.namaSisi) ? produk.namaSisi : [],
    );
    if (fallbackSides.length) {
      out.push({
        id: "tpl_legacy",
        namaTemplate: "Default",
        denganSisi: true,
        sisiList: fallbackSides,
        imageUrl: String((produk && produk.imageUrl) || "").trim(),
        variantAttributes: {},
        tierValues: [],
        modelSku: "",
        price: 0,
        stock: 0,
        hppPerPcs: null,
        shopeeModelIds: [],
        shopeeKeywords: [],
        autoCreatedFromShopee: false,
      });
    }
  }
  return out;
}

function spFlattenTemplateSides(templates) {
  var all = [];
  for (var i = 0; i < (templates || []).length; i++) {
    if (!templates[i] || templates[i].denganSisi === false) continue;
    all = all.concat(templates[i].sisiList || []);
  }
  return spUniqueStrings(all);
}

function spMatchProdukFromList(item, produkList) {
  var itemId = item && item.item_id ? String(item.item_id).trim() : "";
  var normTitle = spNormalizeText(item && item.item_name);

  if (itemId) {
    for (var i = 0; i < produkList.length; i++) {
      var ids = Array.isArray(produkList[i].shopeeItemIds)
        ? produkList[i].shopeeItemIds
        : [];
      for (var k = 0; k < ids.length; k++) {
        if (String(ids[k]).trim() === itemId) return produkList[i];
      }
    }
  }

  if (normTitle) {
    for (var j = 0; j < produkList.length; j++) {
      if (spNormalizeText(produkList[j].namaProduk) === normTitle) {
        return produkList[j];
      }
    }

    var bestProd = null;
    var bestScore = 0;
    for (var m = 0; m < produkList.length; m++) {
      var p = produkList[m];
      var candidates = [p.namaProduk].concat(
        Array.isArray(p.shopeeKeywords) ? p.shopeeKeywords : [],
      );
      for (var c = 0; c < candidates.length; c++) {
        var normCand = spNormalizeText(candidates[c]);
        if (normCand.length < 3) continue;
        if (
          normTitle.indexOf(normCand) !== -1 ||
          normCand.indexOf(normTitle) !== -1
        ) {
          var score = normCand.length;
          if (score > bestScore) {
            bestScore = score;
            bestProd = p;
          }
        }
      }
    }
    if (bestProd) return bestProd;
  }

  return null;
}

function spMatchTemplateFromProduk(produk, item) {
  var templates = spNormalizeProdukTemplates(produk);
  var modelId =
    item && item.model_id && Number(item.model_id) > 0
      ? String(item.model_id).trim()
      : "";
  var rawModel = spCleanName(item && item.model_name, 150);
  var segments = spSplitVariantSegments(rawModel);
  if (!segments.length) segments = ["Standar"];

  if (modelId) {
    for (var i = 0; i < templates.length; i++) {
      var mIds = templates[i].shopeeModelIds || [];
      for (var k = 0; k < mIds.length; k++) {
        if (String(mIds[k]).trim() === modelId) return templates[i];
      }
    }
  }

  for (var s = 0; s < segments.length; s++) {
    var normSeg = spNormalizeText(segments[s]);
    if (!normSeg) continue;
    for (var j = 0; j < templates.length; j++) {
      if (spNormalizeText(templates[j].namaTemplate) === normSeg) {
        return templates[j];
      }
    }
  }

  var bestTpl = null;
  var bestScore = 0;
  var normFull = spNormalizeText(rawModel);
  var sideNumMatch = normFull.match(/\b(\d+)\s*sisi\b/);
  var targetSideNum = sideNumMatch ? parseInt(sideNumMatch[1], 10) : 0;

  for (var t = 0; t < templates.length; t++) {
    var tpl = templates[t];
    var keys = [tpl.namaTemplate].concat(tpl.shopeeKeywords || []);
    for (var x = 0; x < keys.length; x++) {
      var nk = spNormalizeText(keys[x]);
      if (nk.length < 2) continue;
      for (var y = 0; y < segments.length; y++) {
        var ns = spNormalizeText(segments[y]);
        if (!ns) continue;
        if (ns.indexOf(nk) !== -1 || nk.indexOf(ns) !== -1) {
          var score = Math.min(ns.length, nk.length) + 10;
          if (score > bestScore) {
            bestScore = score;
            bestTpl = tpl;
          }
        }
      }
    }
    if (
      !bestTpl &&
      targetSideNum > 0 &&
      tpl.sisiList &&
      tpl.sisiList.length === targetSideNum
    ) {
      bestTpl = tpl;
      bestScore = 5;
    }
  }

  return bestTpl;
}

function spSplitRawTierValues(modelName) {
  var raw = spCleanName(modelName, 150);
  if (!raw) return [];
  var parts = raw.split(/[,;|]/);
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var seg = parts[i].replace(/\s+/g, " ").trim();
    if (seg) out.push(seg);
  }
  return out;
}

function spResolveVariantAttributes(tpl, prod, rawModelName, tierVals) {
  var attrs = {};
  if (tpl && tpl.variantAttributes && typeof tpl.variantAttributes === "object") {
    var keys = Object.keys(tpl.variantAttributes);
    for (var i = 0; i < keys.length; i++) {
      var k = String(keys[i] || "").trim();
      var v = String(tpl.variantAttributes[keys[i]] || "").trim();
      if (k && v) attrs[k] = v;
    }
  }
  if (Object.keys(attrs).length > 0) {
    return attrs;
  }

  var vals =
    Array.isArray(tierVals) && tierVals.length
      ? tierVals
      : spSplitRawTierValues(rawModelName);
  var groups =
    prod && Array.isArray(prod.variantGroups) ? prod.variantGroups : [];
  if (groups.length && vals.length) {
    var limit = Math.min(groups.length, vals.length);
    for (var g = 0; g < limit; g++) {
      var grp = groups[g] || {};
      var gName = spCleanName(grp.name || "", 80);
      var gVal = String(vals[g] || "").trim();
      if (gName && gVal) {
        attrs[gName] = gVal;
      }
    }
  }
  return attrs;
}

function spBuildOrderSearchIndexFields(orderData) {
  var data = orderData || {};
  var buyerName = String(data.namaPemesan || "").trim();
  var namaPemesanLower = buyerName.toLowerCase();

  var items = Array.isArray(data.produkItems) ? data.produkItems : [];
  var produkNames = [];
  var seenProd = {};
  var kategoriNames = [];
  var seenKat = {};

  var sourceTexts = [
    buyerName,
    data.shopeeOrderSn,
    data.shopeeBuyerUsername,
  ];

  for (var i = 0; i < items.length; i++) {
    var it = items[i] || {};
    var pName = String(it.namaProduk || "").trim();
    if (pName && !seenProd[pName]) {
      seenProd[pName] = true;
      produkNames.push(pName);
    }
    var kName = String(it.namaKategori || "").trim();
    if (kName && !seenKat[kName]) {
      seenKat[kName] = true;
      kategoriNames.push(kName);
    }
    sourceTexts.push(
      pName,
      it.modelSku,
      it.shopeeModelName,
      it.namaTemplateSisi,
      kName,
    );
    if (Array.isArray(it.namaSisi)) {
      for (var s = 0; s < it.namaSisi.length; s++) {
        sourceTexts.push(it.namaSisi[s]);
      }
    }
    if (it.variantAttributes && typeof it.variantAttributes === "object") {
      var attrKeys = Object.keys(it.variantAttributes);
      for (var ak = 0; ak < attrKeys.length; ak++) {
        sourceTexts.push(it.variantAttributes[attrKeys[ak]]);
      }
    }
  }

  sourceTexts.push(
    data.namaExpedisi,
    data.namaAsalPesanan,
    data.namaStatusShopee,
    data.catatan,
  );

  var words = [];
  var seenWords = {};
  for (var t = 0; t < sourceTexts.length; t++) {
    var rawStr = String(sourceTexts[t] || "").toLowerCase().trim();
    if (!rawStr) continue;
    var parts = rawStr.split(/[^a-z0-9]+/);
    for (var p = 0; p < parts.length; p++) {
      var w = parts[p];
      if (w.length >= 2 && !seenWords[w]) {
        seenWords[w] = true;
        words.push(w);
      }
    }
  }

  var searchTokens = [];
  var seenTokens = {};
  function addToken(tok) {
    if (!tok || tok.length < 2 || seenTokens[tok] || searchTokens.length >= 60) {
      return;
    }
    seenTokens[tok] = true;
    searchTokens.push(tok);
  }

  for (var wIdx = 0; wIdx < words.length && searchTokens.length < 60; wIdx++) {
    addToken(words[wIdx]);
  }
  for (var pIdx = 0; pIdx < words.length && searchTokens.length < 60; pIdx++) {
    var word = words[pIdx];
    var maxLen = Math.min(word.length, 12);
    for (var len = 2; len <= maxLen && searchTokens.length < 60; len++) {
      addToken(word.slice(0, len));
    }
  }

  return {
    namaPemesanLower: namaPemesanLower,
    produkNames: produkNames,
    kategoriNames: kategoriNames,
    searchTokens: searchTokens,
  };
}

function spResolveOrCreateMasterProdukAndTemplate(item, masterCache, stats) {
  var itemId = item && item.item_id ? String(item.item_id).trim() : "";
  var modelId =
    item && item.model_id && Number(item.model_id) > 0
      ? String(item.model_id).trim()
      : "";
  var rawModelName = String((item && item.model_name) || "").trim();
  var segs = spSplitVariantSegments(rawModelName);
  var preferredTplName = spCleanName(
    segs.length ? segs[0] : rawModelName ? rawModelName : "Standar",
    120,
  );
  if (!preferredTplName) preferredTplName = "Standar";

  var itemImgUrl = spNormalizeImageUrl(
    (item && item.image_info && item.image_info.image_url) || "",
  );
  var itemImages = spNormalizeImagesArray([], itemImgUrl);
  var itemModelSku = String(
    (item && (item.model_sku || item.item_sku)) || "",
  ).trim();
  var itemPrice = Math.max(
    0,
    Math.round(
      Number(
        (item && (item.model_discounted_price || item.model_original_price)) ||
          0,
      ),
    ),
  );
  var itemTierValues = spSplitRawTierValues(rawModelName);

  var produk = spMatchProdukFromList(item, masterCache.produkList);
  if (!produk) {
    var newProdName = spCleanName(
      (item && item.item_name) || "Produk Shopee " + (itemId || "Baru"),
      150,
    );
    var initSides = spInferSidesFromVariant(preferredTplName);
    var initDenganSisi = initSides.length > 0;
    var initTpl = {
      id: "tpl_sp_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      namaTemplate: preferredTplName,
      denganSisi: initDenganSisi,
      sisiList: initSides,
      imageUrl: itemImgUrl,
      variantAttributes: {},
      tierValues: itemTierValues,
      modelSku: itemModelSku,
      price: itemPrice,
      stock: 0,
      hppPerPcs: null,
      shopeeModelIds: modelId ? [modelId] : [],
      shopeeKeywords: [],
      autoCreatedFromShopee: true,
    };
    var createdProd = fsCreateDoc("master_produk", {
      namaProduk: newProdName,
      kategoriId: "",
      namaKategori: "",
      hppDefault: 0,
      denganSisi: initDenganSisi,
      imageUrl: itemImgUrl,
      images: itemImages,
      variantGroups: [],
      shopeeItemIds: itemId ? [itemId] : [],
      shopeeKeywords: [],
      autoCreatedFromShopee: true,
      templateSisi: [initTpl],
      namaSisi: initTpl.sisiList,
      createdAt: fsTimestamp(),
      updatedAt: fsTimestamp(),
    });
    masterCache.produkList.unshift(createdProd);
    stats.mastersCreated += 1;
    stats.templatesCreated += 1;
    return { produk: createdProd, template: initTpl };
  }

  var prodDenganSisi =
    typeof produk.denganSisi === "boolean" ? produk.denganSisi : true;
  var templates = spNormalizeProdukTemplates(produk);
  var matchedTpl = spMatchTemplateFromProduk(produk, item);
  var prodDirty = false;
  var nextItemIds = spUniqueStrings(produk.shopeeItemIds || []);
  if (itemId && nextItemIds.indexOf(itemId) === -1) {
    nextItemIds.push(itemId);
    prodDirty = true;
  }

  var nextProdImageUrl = String(produk.imageUrl || "").trim();
  var nextProdImages = spNormalizeImagesArray(
    Array.isArray(produk.images) ? produk.images : [],
    nextProdImageUrl,
  );
  var prodImageDirty = false;
  if (!nextProdImageUrl && itemImgUrl) {
    nextProdImageUrl = itemImgUrl;
    nextProdImages = spNormalizeImagesArray(nextProdImages, itemImgUrl);
    prodImageDirty = true;
    prodDirty = true;
  }

  if (!matchedTpl) {
    var newSides = prodDenganSisi ? spInferSidesFromVariant(preferredTplName) : [];
    var newTplDenganSisi = prodDenganSisi && newSides.length > 0;
    var safeTplName = preferredTplName;
    var existingNames = {};
    for (var e = 0; e < templates.length; e++) {
      existingNames[templates[e].namaTemplate.toLowerCase()] = true;
    }
    if (existingNames[safeTplName.toLowerCase()]) {
      safeTplName = spCleanName(
        safeTplName + " (" + (modelId || "Shopee") + ")",
        120,
      );
    }
    var newTplAttrs = spResolveVariantAttributes(
      null,
      produk,
      rawModelName,
      itemTierValues,
    );
    var newTpl = {
      id: "tpl_sp_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      namaTemplate: safeTplName,
      denganSisi: newTplDenganSisi,
      sisiList: newSides,
      imageUrl: itemImgUrl || nextProdImageUrl,
      variantAttributes: newTplAttrs,
      tierValues: itemTierValues,
      modelSku: itemModelSku,
      price: itemPrice,
      stock: 0,
      hppPerPcs: null,
      shopeeModelIds: modelId ? [modelId] : [],
      shopeeKeywords: [],
      autoCreatedFromShopee: true,
    };
    var candidateTpls = templates.concat([newTpl]);
    var candidateSides = spFlattenTemplateSides(candidateTpls);

    if (candidateTpls.length <= 200 && candidateSides.length <= 200) {
      var prodUpdatePayload = {
        shopeeItemIds: nextItemIds,
        templateSisi: candidateTpls,
        namaSisi: candidateSides,
        updatedAt: fsTimestamp(),
      };
      var prodUpdateMask = [
        "shopeeItemIds",
        "templateSisi",
        "namaSisi",
        "updatedAt",
      ];
      if (prodImageDirty) {
        prodUpdatePayload.imageUrl = nextProdImageUrl;
        prodUpdatePayload.images = nextProdImages;
        prodUpdateMask.push("imageUrl", "images");
      }
      fsSetDoc("master_produk/" + produk.id, prodUpdatePayload, prodUpdateMask);
      produk.shopeeItemIds = nextItemIds;
      produk.templateSisi = candidateTpls;
      produk.namaSisi = candidateSides;
      if (prodImageDirty) {
        produk.imageUrl = nextProdImageUrl;
        produk.images = nextProdImages;
      }
      stats.templatesCreated += 1;
      return { produk: produk, template: newTpl };
    }

    var overflowName = spCleanName(produk.namaProduk + " - " + safeTplName, 150);
    var overflowProd = fsCreateDoc("master_produk", {
      namaProduk: overflowName,
      kategoriId: produk.kategoriId || "",
      namaKategori: produk.namaKategori || "",
      hppDefault: Number(produk.hppDefault) || 0,
      denganSisi: prodDenganSisi,
      imageUrl: itemImgUrl || nextProdImageUrl,
      images: spNormalizeImagesArray(nextProdImages, itemImgUrl),
      variantGroups: Array.isArray(produk.variantGroups)
        ? produk.variantGroups
        : [],
      shopeeItemIds: itemId ? [itemId] : [],
      shopeeKeywords: [],
      autoCreatedFromShopee: true,
      templateSisi: [newTpl],
      namaSisi: newTpl.sisiList,
      createdAt: fsTimestamp(),
      updatedAt: fsTimestamp(),
    });
    masterCache.produkList.unshift(overflowProd);
    stats.mastersCreated += 1;
    stats.templatesCreated += 1;
    return { produk: overflowProd, template: newTpl };
  }

  if (modelId && matchedTpl.shopeeModelIds.indexOf(modelId) === -1) {
    matchedTpl.shopeeModelIds.push(modelId);
    prodDirty = true;
  }
  if (!matchedTpl.imageUrl && itemImgUrl) {
    matchedTpl.imageUrl = itemImgUrl;
    prodDirty = true;
  }
  if (!matchedTpl.modelSku && itemModelSku) {
    matchedTpl.modelSku = itemModelSku;
    prodDirty = true;
  }
  if ((!matchedTpl.tierValues || !matchedTpl.tierValues.length) && itemTierValues.length) {
    matchedTpl.tierValues = itemTierValues;
    prodDirty = true;
  }
  if (
    !matchedTpl.variantAttributes ||
    Object.keys(matchedTpl.variantAttributes).length === 0
  ) {
    var filledAttrs = spResolveVariantAttributes(
      null,
      produk,
      rawModelName,
      matchedTpl.tierValues && matchedTpl.tierValues.length
        ? matchedTpl.tierValues
        : itemTierValues,
    );
    if (Object.keys(filledAttrs).length > 0) {
      matchedTpl.variantAttributes = filledAttrs;
      prodDirty = true;
    }
  }
  if (!matchedTpl.price && itemPrice > 0) {
    matchedTpl.price = itemPrice;
    prodDirty = true;
  }

  if (prodDirty) {
    var updatedTpls = templates.map(function (t) {
      return t.id === matchedTpl.id ? matchedTpl : t;
    });
    var patchProdPayload = {
      shopeeItemIds: nextItemIds,
      templateSisi: updatedTpls,
      updatedAt: fsTimestamp(),
    };
    var patchProdMask = ["shopeeItemIds", "templateSisi", "updatedAt"];
    if (prodImageDirty) {
      patchProdPayload.imageUrl = nextProdImageUrl;
      patchProdPayload.images = nextProdImages;
      patchProdMask.push("imageUrl", "images");
    }
    fsSetDoc("master_produk/" + produk.id, patchProdPayload, patchProdMask);
    produk.shopeeItemIds = nextItemIds;
    produk.templateSisi = updatedTpls;
    if (prodImageDirty) {
      produk.imageUrl = nextProdImageUrl;
      produk.images = nextProdImages;
    }
  }

  return { produk: produk, template: matchedTpl };
}

function spResolveOrCreateAsalShopee(masterCache, stats) {
  for (var i = 0; i < masterCache.asalList.length; i++) {
    if (spNormalizeText(masterCache.asalList[i].namaAsal) === "shopee") {
      return masterCache.asalList[i];
    }
  }
  var created = fsCreateDoc("master_asal_pesanan", {
    namaAsal: "Shopee",
    createdAt: fsTimestamp(),
    updatedAt: fsTimestamp(),
  });
  masterCache.asalList.unshift(created);
  stats.mastersCreated += 1;
  return created;
}

function spResolveOrCreateExpedisi(carrier, masterCache, stats) {
  var targetName = spNormalizeExpedisiAlias(carrier);
  var normTarget = spNormalizeText(targetName);
  for (var i = 0; i < masterCache.expedisiList.length; i++) {
    var exp = masterCache.expedisiList[i];
    var normExp = spNormalizeText(exp.namaExpedisi);
    if (normExp === normTarget || normExp.indexOf(normTarget) !== -1 || normTarget.indexOf(normExp) !== -1) {
      return exp;
    }
  }
  var created = fsCreateDoc("master_expedisi", {
    namaExpedisi: targetName,
    createdAt: fsTimestamp(),
    updatedAt: fsTimestamp(),
  });
  masterCache.expedisiList.unshift(created);
  stats.mastersCreated += 1;
  return created;
}

function spResolveOrCreateStatusShopee(shopeeStatusCode, masterCache, stats) {
  var label = spMapShopeeStatusLabel(shopeeStatusCode);
  var normLabel = spNormalizeText(label);
  for (var i = 0; i < masterCache.statusShopeeList.length; i++) {
    if (spNormalizeText(masterCache.statusShopeeList[i].namaStatus) === normLabel) {
      return masterCache.statusShopeeList[i];
    }
  }
  var created = fsCreateDoc("master_status_shopee", {
    namaStatus: label,
    createdAt: fsTimestamp(),
    updatedAt: fsTimestamp(),
  });
  masterCache.statusShopeeList.unshift(created);
  stats.mastersCreated += 1;
  return created;
}

function spCalculateFinancialAndProfit(order, escrowRaw, resolvedItems, existingBiayaTambahan) {
  var status = String((order && order.order_status) || "").toUpperCase();
  var biayaTambahan = Math.max(0, Number(existingBiayaTambahan) || 0);

  if (status === "CANCELLED") {
    return {
      shopeeFinancial: {
        currency: String((order && order.currency) || "IDR"),
        escrowStatus: "cancelled",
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
        escrowAmount: 0,
      },
      profitSummary: {
        pendapatanBersihShopee: 0,
        totalHpp: 0,
        biayaTambahan: 0,
        totalProfit: 0,
        marginPercent: 0,
        hasMissingHpp: false,
      },
    };
  }

  var totalHpp = 0;
  var hasMissingHpp = false;
  for (var i = 0; i < resolvedItems.length; i++) {
    var it = resolvedItems[i];
    var qty = Math.max(0, Number(it.jumlahProduk) || 0);
    var hpp = Math.max(0, Number(it.hppPerPcs) || 0);
    if (hpp <= 0) hasMissingHpp = true;
    totalHpp += qty * hpp;
  }
  totalHpp = Math.round(totalHpp);

  var inc = escrowRaw && escrowRaw.order_income ? escrowRaw.order_income : null;
  var totalOrderAmount = Number((order && order.total_amount) || 0);

  var shopeeFinancial;
  if (!inc) {
    shopeeFinancial = {
      currency: String((order && order.currency) || "IDR"),
      escrowStatus: "unavailable",
      grossSales: Math.round(totalOrderAmount),
      originalPrice: Math.round(totalOrderAmount),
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
      escrowAmount: Math.round(totalOrderAmount),
    };
  } else {
    var originalPrice = Math.round(
      Number(inc.original_price || inc.cost_of_goods_sold || totalOrderAmount || 0),
    );
    var sellerDiscount = Math.round(Math.abs(Number(inc.seller_discount || 0)));
    var grossSales = Math.round(
      Number(
        inc.cost_of_goods_sold !== undefined && inc.cost_of_goods_sold !== null
          ? inc.cost_of_goods_sold
          : originalPrice - sellerDiscount || totalOrderAmount || 0,
      ),
    );
    var voucherFromSeller = Math.round(Math.abs(Number(inc.voucher_from_seller || 0)));
    var commissionFee = Math.round(Math.abs(Number(inc.commission_fee || 0)));
    var serviceFee = Math.round(Math.abs(Number(inc.service_fee || 0)));
    var sellerTransactionFee = Math.round(Math.abs(Number(inc.seller_transaction_fee || 0)));
    var orderProcessingFee = Math.round(
      Math.abs(Number(inc.seller_order_processing_fee || inc.order_processing_fee || 0)),
    );
    var amsCommissionFee = Math.round(
      Math.abs(Number(inc.order_ams_commission_fee || 0)),
    );

    var rawFinalShip = Number(inc.final_shipping_fee || 0);
    var reverseShip = Math.abs(Number(inc.reverse_shipping_fee || 0));
    var returnShip = Math.abs(Number(inc.final_return_to_seller_shipping_fee || 0));
    var shippingAdjustment = Math.round(
      (rawFinalShip < 0 ? Math.abs(rawFinalShip) : 0) + reverseShip + returnShip,
    );

    var rawEscrow =
      inc.escrow_amount_after_adjustment !== undefined &&
      inc.escrow_amount_after_adjustment !== null
        ? Number(inc.escrow_amount_after_adjustment)
        : Number(inc.escrow_amount || 0);
    var escrowAmount = Math.round(rawEscrow);
    var totalShopeeDeductions = Math.max(0, Math.round(grossSales - escrowAmount));
    var knownFees =
      voucherFromSeller +
      commissionFee +
      serviceFee +
      sellerTransactionFee +
      orderProcessingFee +
      amsCommissionFee +
      shippingAdjustment;
    var otherShopeeFees = Math.round(totalShopeeDeductions - knownFees);

    shopeeFinancial = {
      currency: String((order && order.currency) || "IDR"),
      escrowStatus: status === "COMPLETED" ? "final" : "estimated",
      grossSales: grossSales,
      originalPrice: originalPrice,
      sellerDiscount: sellerDiscount,
      voucherFromSeller: voucherFromSeller,
      commissionFee: commissionFee,
      serviceFee: serviceFee,
      sellerTransactionFee: sellerTransactionFee,
      orderProcessingFee: orderProcessingFee,
      amsCommissionFee: amsCommissionFee,
      shippingAdjustment: shippingAdjustment,
      otherShopeeFees: otherShopeeFees,
      totalShopeeDeductions: totalShopeeDeductions,
      escrowAmount: escrowAmount,
    };
  }

  var pendapatanBersih = shopeeFinancial.escrowAmount;
  var totalProfit = Math.round(pendapatanBersih - totalHpp - biayaTambahan);
  var marginPercent =
    shopeeFinancial.grossSales > 0
      ? Math.round((totalProfit / shopeeFinancial.grossSales) * 1000) / 10
      : 0;

  return {
    shopeeFinancial: shopeeFinancial,
    profitSummary: {
      pendapatanBersihShopee: pendapatanBersih,
      totalHpp: totalHpp,
      biayaTambahan: biayaTambahan,
      totalProfit: totalProfit,
      marginPercent: marginPercent,
      hasMissingHpp: hasMissingHpp,
    },
  };
}

function spFormatYmdJakarta(unixSec) {
  if (!unixSec) return "";
  return Utilities.formatDate(
    new Date(Number(unixSec) * 1000),
    "Asia/Jakarta",
    "yyyy-MM-dd",
  );
}

function spBuildOrderSideProgress(namaSisi) {
  var map = {};
  for (var i = 0; i < (namaSisi || []).length; i++) {
    map[namaSisi[i]] = 0;
  }
  return map;
}

function spBuildFlattenedSides(cleanItems) {
  if (cleanItems.length <= 1) {
    return cleanItems.length === 1 ? cleanItems[0].namaSisi.slice() : [];
  }
  var counts = {};
  for (var i = 0; i < cleanItems.length; i++) {
    var k = String(cleanItems[i].namaProduk || "").trim().toLowerCase();
    if (k) counts[k] = (counts[k] || 0) + 1;
  }
  var out = [];
  for (var j = 0; j < cleanItems.length; j++) {
    var it = cleanItems[j];
    var baseName = String(it.namaProduk || "").trim() || "Produk #" + (j + 1);
    var prefix =
      (counts[baseName.toLowerCase()] || 0) > 1
        ? baseName + " #" + (j + 1)
        : baseName;
    for (var s = 0; s < (it.namaSisi || []).length; s++) {
      out.push(prefix + " — " + it.namaSisi[s]);
    }
  }
  return out;
}

/**
 * Sinkronisasi pesanan Shopee ke Firestore menggunakan Service Account (bisa dipanggil Trigger 24/7 maupun Web App).
 */
function syncShopeeOrdersToFirestore(options) {
  var opts = options || {};
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    return {
      skipped: true,
      reason: "sync_in_progress",
      createdCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      mastersCreated: 0,
      templatesCreated: 0,
      totalFetched: 0,
    };
  }

  try {
    var shopeeCfgDoc = fsGetDoc("app_settings/shopee_config") || {};
    var syncStateDoc = fsGetDoc("app_settings/shopee_sync_state") || {};

    var includeUnpaid =
      opts.includeUnpaid !== undefined
        ? Boolean(opts.includeUnpaid)
        : Boolean(shopeeCfgDoc.includeUnpaid);
    var autoSetDeadline =
      opts.autoSetDeadlineFromShipByDate !== undefined
        ? Boolean(opts.autoSetDeadlineFromShipByDate)
        : Boolean(shopeeCfgDoc.autoSetDeadlineFromShipByDate);
    var daysBack = Math.min(
      15,
      Math.max(1, Number(opts.daysBack || shopeeCfgDoc.syncDaysBack) || 7),
    );

    var nowSec = Math.floor(Date.now() / 1000);
    var lastSyncTimeSec = Number(syncStateDoc.lastSyncTimeSec) || 0;
    var timeFrom;
    if (!opts.fullSync && !opts.daysBack && lastSyncTimeSec > 0) {
      timeFrom = Math.max(nowSec - 15 * 24 * 60 * 60 + 60, lastSyncTimeSec - 300);
    } else {
      timeFrom = nowSec - daysBack * 24 * 60 * 60;
    }

    var targetStatuses = spResolveTargetOrderStatuses(opts);

    var fetched = fetchShopeeOrdersWithEscrow({
      timeRangeField: "update_time",
      timeFrom: timeFrom,
      timeTo: nowSec,
      orderStatuses: targetStatuses,
      pageSize: 50,
      maxPages: 5,
      includeEscrow: true,
    });

    var orders = fetched.orders || [];
    var escrowMap = fetched.escrowMap || {};
    var stats = {
      createdCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      mastersCreated: 0,
      templatesCreated: 0,
      totalFetched: orders.length,
      syncedAt: new Date().toISOString(),
    };

    if (orders.length > 0) {
      var orderSns = [];
      for (var i = 0; i < orders.length; i++) {
        if (orders[i] && orders[i].order_sn) {
          orderSns.push(String(orders[i].order_sn).trim());
        }
      }

      var existingMap = fsFindPesananByShopeeSns(orderSns);

      // Optimasi kuota & aturan penting: pesanan yang sudah ada di Firestore TIDAK PERNAH di-update statusnya.
      // Jika seluruh pesanan yang ditarik sudah ada, lewati pembacaan seluruh koleksi master_*.
      var newOrders = [];
      var seenNewSn = {};
      for (var nIdx = 0; nIdx < orders.length; nIdx++) {
        var candOrder = orders[nIdx];
        if (!candOrder || !candOrder.order_sn) continue;
        var candSn = String(candOrder.order_sn).trim();
        if (!candSn) continue;
        if (existingMap[candSn] || seenNewSn[candSn]) {
          stats.skippedCount += 1;
          continue;
        }
        var candStatus = String(candOrder.order_status || "")
          .toUpperCase()
          .trim();
        if (!includeUnpaid && candStatus === "UNPAID") {
          stats.skippedCount += 1;
          continue;
        }
        seenNewSn[candSn] = true;
        newOrders.push(candOrder);
      }

      if (newOrders.length > 0) {
        var masterCache = {
          produkList: fsListCollection("master_produk"),
          expedisiList: fsListCollection("master_expedisi"),
          asalList: fsListCollection("master_asal_pesanan"),
          statusShopeeList: fsListCollection("master_status_shopee"),
        };

        var asalShopee = spResolveOrCreateAsalShopee(masterCache, stats);

        for (var j = 0; j < newOrders.length; j++) {
          var order = newOrders[j];
          var sn = String(order.order_sn).trim();
          if (existingMap[sn]) {
            stats.skippedCount += 1;
            continue;
          }
          var orderStatus = String(order.order_status || "")
            .toUpperCase()
            .trim();

          var rawItems = Array.isArray(order.item_list) ? order.item_list : [];
          var cleanItems = [];
          var sumOfTotalHargaItem = 0;

          for (var m = 0; m < rawItems.length; m++) {
            var rItem = rawItems[m] || {};
            var matched = spResolveOrCreateMasterProdukAndTemplate(
              rItem,
              masterCache,
              stats,
            );
            var prod = matched.produk;
            var tpl = matched.template;
            var qty = Math.max(
              1,
              parseInt(rItem.model_quantity_purchased || rItem.quantity || 1, 10) || 1,
            );
            var hppVal =
              tpl.hppPerPcs !== null && tpl.hppPerPcs !== undefined
                ? Number(tpl.hppPerPcs) || 0
                : Number(prod.hppDefault) || 0;
            var itemImgUrl = String(
              (rItem.image_info && rItem.image_info.image_url) ||
                tpl.imageUrl ||
                (Array.isArray(prod.images) && prod.images[0]) ||
                prod.imageUrl ||
                "",
            ).trim();
            var shopeeModelName = String(rItem.model_name || "").trim();
            var itemTierValues =
              Array.isArray(tpl.tierValues) && tpl.tierValues.length
                ? tpl.tierValues.slice()
                : spSplitRawTierValues(shopeeModelName);
            var itemVariantAttributes = spResolveVariantAttributes(
              tpl,
              prod,
              shopeeModelName,
              itemTierValues,
            );
            var itemModelSku = String(
              rItem.model_sku || rItem.item_sku || tpl.modelSku || "",
            ).trim();
            var hargaSatuan = Math.max(
              0,
              Math.round(
                Number(
                  rItem.model_discounted_price ||
                    rItem.model_original_price ||
                    tpl.price ||
                    0,
                ),
              ),
            );
            var hargaAsli = Math.max(
              0,
              Math.round(
                Number(
                  rItem.model_original_price ||
                    rItem.model_discounted_price ||
                    tpl.price ||
                    0,
                ),
              ),
            );
            var totalHargaItem = hargaSatuan * qty;
            sumOfTotalHargaItem += totalHargaItem;

            var tplSides =
              tpl.denganSisi !== false && Array.isArray(tpl.sisiList)
                ? tpl.sisiList.slice()
                : [];
            var itemDenganSisi = tpl.denganSisi !== false && tplSides.length > 0;

            cleanItems.push({
              itemId: "item_" + (m + 1),
              produkId: prod.id,
              namaProduk: prod.namaProduk,
              kategoriId: prod.kategoriId || "",
              namaKategori: prod.namaKategori || "",
              templateSisiId: tpl.id,
              namaTemplateSisi: tpl.namaTemplate,
              denganSisi: itemDenganSisi,
              namaSisi: itemDenganSisi ? tplSides : [],
              sisiGroupings: [],
              imageUrl: itemImgUrl,
              variantAttributes: itemVariantAttributes,
              tierValues: itemTierValues,
              modelSku: itemModelSku,
              hargaSatuan: hargaSatuan,
              hargaAsli: hargaAsli,
              totalHargaItem: totalHargaItem,
              jumlahProduk: qty,
              hppPerPcs: hppVal,
              shopeeItemId: rItem.item_id ? String(rItem.item_id) : "",
              shopeeModelId: rItem.model_id ? String(rItem.model_id) : "",
              shopeeModelName: shopeeModelName,
            });
          }

          if (!cleanItems.length) {
            stats.skippedCount += 1;
            continue;
          }

          var statusMaster = spResolveOrCreateStatusShopee(
            orderStatus,
            masterCache,
            stats,
          );
          var expedisiMaster = spResolveOrCreateExpedisi(
            order.shipping_carrier,
            masterCache,
            stats,
          );

          var calc = spCalculateFinancialAndProfit(
            order,
            escrowMap[sn] || null,
            cleanItems,
            0,
          );

          var firstItem = cleanItems[0];
          var totalQty = 0;
          var uniqueKat = [];
          var seenKat = {};
          var uniqueProdNames = [];
          var uniqueTplNames = [];
          var seenTpl = {};
          for (var q = 0; q < cleanItems.length; q++) {
            totalQty += cleanItems[q].jumlahProduk;
            uniqueProdNames.push(cleanItems[q].namaProduk);
            if (cleanItems[q].namaKategori && !seenKat[cleanItems[q].namaKategori]) {
              seenKat[cleanItems[q].namaKategori] = true;
              uniqueKat.push(cleanItems[q].namaKategori);
            }
            if (
              cleanItems[q].namaTemplateSisi &&
              !seenTpl[cleanItems[q].namaTemplateSisi]
            ) {
              seenTpl[cleanItems[q].namaTemplateSisi] = true;
              uniqueTplNames.push(cleanItems[q].namaTemplateSisi);
            }
          }
          var flattenedSisi = spBuildFlattenedSides(cleanItems);
          var buyerName = spCleanName(
            order.buyer_username ||
              (order.recipient_address && order.recipient_address.name) ||
              "Pembeli Shopee",
            150,
          );
          var deadlineYmd =
            autoSetDeadline && order.ship_by_date
              ? spFormatYmdJakarta(order.ship_by_date)
              : "";
          var totalAmountVal = Math.max(
            0,
            Math.round(Number(order.total_amount) || sumOfTotalHargaItem),
          );
          var shopeePackageNumber = String(
            (Array.isArray(order.package_list) &&
              order.package_list[0] &&
              order.package_list[0].package_number) ||
              "",
          ).trim();
          var shopeePaymentMethod = String(order.payment_method || "").trim();

          var newOrderDoc = {
            namaPemesan: buyerName,
            asalPesananId: asalShopee.id,
            namaAsalPesanan: asalShopee.namaAsal,
            produkItems: cleanItems,
            produkId: firstItem.produkId,
            namaProduk:
              cleanItems.length === 1
                ? firstItem.namaProduk
                : uniqueProdNames.join(" + "),
            kategoriId: firstItem.kategoriId,
            namaKategori: uniqueKat.join(", "),
            templateSisiId: cleanItems.length === 1 ? firstItem.templateSisiId : "",
            namaTemplateSisi:
              cleanItems.length === 1
                ? firstItem.namaTemplateSisi
                : uniqueTplNames.join(", "),
            namaSisi: flattenedSisi,
            sisiGroupings: [],
            jumlahProduk: totalQty,
            totalAmount: totalAmountVal,
            sisiProgress: spBuildOrderSideProgress(flattenedSisi),
            fileDesigns: [],
            expedisiId: expedisiMaster.id,
            namaExpedisi: expedisiMaster.namaExpedisi,
            statusShopeeId: statusMaster.id,
            namaStatusShopee: statusMaster.namaStatus,
            catatan: spCleanName(order.note || order.message_to_seller || "", 500),
            anggapSablonSelesai: false,
            tanggalMulai: "",
            tanggalDeadline: deadlineYmd,
            statusSelesai: false,
            completedAt: null,
            completedByUid: "",
            completedByName: "",
            kontribusi: [],
            kontribusiUids: [],
            kontribusiTotal: 0,
            sourceType: "shopee",
            shopeeOrderSn: sn,
            shopeeOrderStatus: orderStatus,
            shopeePackageNumber: shopeePackageNumber,
            shopeePaymentMethod: shopeePaymentMethod,
            shopeeCreateTime: Number(order.create_time) || nowSec,
            shopeeUpdateTime: Number(order.update_time) || nowSec,
            shopeeShipByDate: Number(order.ship_by_date) || 0,
            shopeeBuyerUsername: String(order.buyer_username || ""),
            shopeeFinancial: calc.shopeeFinancial,
            profitSummary: calc.profitSummary,
            shopeeSyncedAt: fsTimestamp(),
            createdAt: fsTimestamp(
              new Date((Number(order.create_time) || nowSec) * 1000),
            ),
            updatedAt: fsTimestamp(),
          };

          var searchIdx = spBuildOrderSearchIndexFields(newOrderDoc);
          newOrderDoc.namaPemesanLower = searchIdx.namaPemesanLower;
          newOrderDoc.produkNames = searchIdx.produkNames;
          newOrderDoc.kategoriNames = searchIdx.kategoriNames;
          newOrderDoc.searchTokens = searchIdx.searchTokens;

          var createdDoc = fsCreateDoc("pesanan", newOrderDoc);
          existingMap[sn] = createdDoc || { id: sn };
          stats.createdCount += 1;
        }
      }
    }

    var summaryText =
      "Selesai: " +
      stats.createdCount +
      " baru, " +
      stats.skippedCount +
      " dilewati (sudah ada)" +
      (stats.mastersCreated || stats.templatesCreated
        ? " (" +
          stats.mastersCreated +
          " produk baru, " +
          stats.templatesCreated +
          " template sisi baru)"
        : "");
    stats.summaryText = summaryText;

    var sourceStr = String(opts.source || "gas");
    var isManualSource = sourceStr.indexOf("manual") === 0;
    var hasChanges =
      stats.createdCount > 0 ||
      stats.mastersCreated > 0 ||
      stats.templatesCreated > 0;
    var shouldWriteSyncState =
      isManualSource ||
      hasChanges ||
      !lastSyncTimeSec ||
      nowSec - lastSyncTimeSec >= 600 ||
      Boolean(syncStateDoc.lastError);

    if (shouldWriteSyncState) {
      fsSetDoc(
        "app_settings/shopee_sync_state",
        {
          lastSyncTimeSec: fetched.serverTimeSec || nowSec,
          lastSyncAt: fsTimestamp(),
          lastSyncSummary: summaryText,
          lastError: "",
          lastSyncSource: sourceStr,
          updatedAt: fsTimestamp(),
        },
        [
          "lastSyncTimeSec",
          "lastSyncAt",
          "lastSyncSummary",
          "lastError",
          "lastSyncSource",
          "updatedAt",
        ],
      );
    }

    return stats;
  } catch (err) {
    try {
      fsSetDoc(
        "app_settings/shopee_sync_state",
        {
          lastError: (err && err.message) || String(err),
          updatedAt: fsTimestamp(),
        },
        ["lastError", "updatedAt"],
      );
    } catch (ignored) {}
    throw err;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Fungsi yang dipanggil oleh Trigger 5 menit sekali di Google Apps Script (24/7).
 */
function syncShopeeOrdersTrigger() {
  var fbCfg = getFirebaseServiceConfig();
  if (!fbCfg.configured) {
    Logger.log("Lewati trigger sync: Service Account Firebase belum diisi.");
    return;
  }
  var cfg = getShopeeConfig();
  if (!cfg.shopId || !cfg.refreshToken) {
    Logger.log("Lewati trigger sync: Toko Shopee belum diotorisasi.");
    return;
  }
  var summary = syncShopeeOrdersToFirestore({ source: "gas_trigger" });
  Logger.log("Sync Shopee Trigger selesai: " + JSON.stringify(summary));
  return summary;
}

/**
 * Uji coba koneksi Firebase Service Account dari Apps Script Editor.
 */
function testFirebaseConnection() {
  var fbCfg = getFirebaseServiceConfig();
  if (!fbCfg.configured) {
    throw new Error(
      "Isi FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, dan FIREBASE_PRIVATE_KEY di Script Properties.",
    );
  }
  getFirebaseAccessToken(true);
  var prods = fsListCollection("master_produk");
  Logger.log(
    "Koneksi Firebase Firestore berhasil! Project: " +
      fbCfg.projectId +
      " | Jumlah Master Produk: " +
      prods.length,
  );
  return { ok: true, projectId: fbCfg.projectId, produkCount: prods.length };
}

/**
 * Uji coba sinkronisasi penuh Shopee -> Firestore dari Apps Script Editor.
 */
function testSyncShopeeOrders() {
  var res = syncShopeeOrdersToFirestore({
    source: "manual_editor",
    fullSync: true,
    daysBack: 7,
  });
  Logger.log("Hasil Test Sync Shopee: " + JSON.stringify(res, null, 2));
  return res;
}

/**
 * Pasang trigger otomatis tiap 5 menit untuk sinkronisasi 24/7 Shopee -> Firestore.
 */
function pasangTriggerSyncShopeeOrders() {
  hapusTriggerSyncShopeeOrders();
  ScriptApp.newTrigger("syncShopeeOrdersTrigger")
    .timeBased()
    .everyMinutes(5)
    .create();
  Logger.log(
    "Trigger syncShopeeOrdersTrigger berhasil dipasang (berjalan tiap 5 menit, 24/7).",
  );
}

/**
 * Hapus trigger sinkronisasi otomatis Shopee.
 */
function hapusTriggerSyncShopeeOrders() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "syncShopeeOrdersTrigger") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

/* =====================================================================
 * EXPORT KATALOG PRODUK SHOPEE LANGSUNG KE FIREBASE FIRESTORE
 * ===================================================================== */

/**
 * Membangun array templateSisi dari item katalog Shopee (model-model atau 1 varian "Standar").
 */
function spBuildShopeeCatalogTemplates(item) {
  var itemMainImage = String((item && item.imageUrl) || "").trim();
  var rawModels = Array.isArray(item && item.models) ? item.models : [];
  var templates = [];
  var usedNames = {};

  if (item && item.hasModel && rawModels.length) {
    for (var i = 0; i < rawModels.length && templates.length < 200; i++) {
      var md = rawModels[i] || {};
      var modelId = md.modelId ? String(md.modelId).trim() : "";
      var tierValues = Array.isArray(md.tierValues) ? md.tierValues.slice() : [];
      var baseName = spCleanName(
        md.modelName || (tierValues.length ? tierValues.join(", ") : "Varian " + (i + 1)),
        120,
      );
      if (!baseName) baseName = "Varian " + (i + 1);

      var finalName = baseName;
      var lowerKey = finalName.toLowerCase();
      if (usedNames[lowerKey]) {
        finalName = spCleanName(
          baseName + " (" + (modelId || i + 1) + ")",
          120,
        );
        lowerKey = finalName.toLowerCase();
      }
      usedNames[lowerKey] = true;

      var variantAttrs = {};
      if (md.variantAttributes && typeof md.variantAttributes === "object") {
        var aKeys = Object.keys(md.variantAttributes);
        for (var ak = 0; ak < aKeys.length; ak++) {
          var kStr = String(aKeys[ak] || "").trim();
          var vStr = String(md.variantAttributes[aKeys[ak]] || "").trim();
          if (kStr && vStr) variantAttrs[kStr] = vStr;
        }
      }

      templates.push({
        id: "tpl_sp_" + (modelId || (item.itemId || "item") + "_" + (i + 1)),
        namaTemplate: finalName,
        denganSisi: false,
        sisiList: [],
        imageUrl: String(md.imageUrl || itemMainImage || "").trim(),
        variantAttributes: variantAttrs,
        tierValues: tierValues,
        modelSku: String(md.modelSku || "").trim(),
        price: Math.max(0, Number(md.price) || 0),
        stock: Math.max(0, Number(md.stock) || 0),
        hppPerPcs: null,
        shopeeModelIds: modelId ? [modelId] : [],
        shopeeKeywords: [],
        autoCreatedFromShopee: true,
      });
    }
    return templates;
  }

  templates.push({
    id: "tpl_sp_std_" + ((item && item.itemId) || Date.now()),
    namaTemplate: "Standar",
    denganSisi: false,
    sisiList: [],
    imageUrl: itemMainImage,
    variantAttributes: {},
    tierValues: [],
    modelSku: String((item && item.itemSku) || "").trim(),
    price: Math.max(0, Number(item && item.price) || 0),
    stock: Math.max(0, Number(item && item.stock) || 0),
    hppPerPcs: null,
    shopeeModelIds: [],
    shopeeKeywords: [],
    autoCreatedFromShopee: true,
  });
  return templates;
}

/**
 * Mencari dokumen master_produk yang cocok berdasarkan shopeeItemIds lalu exact normalized namaProduk.
 */
function spFindExistingCatalogProduk(item, produkList) {
  var itemId = item && item.itemId ? String(item.itemId).trim() : "";
  var normTitle = spNormalizeText(item && item.itemName);

  if (itemId) {
    for (var i = 0; i < produkList.length; i++) {
      var ids = Array.isArray(produkList[i].shopeeItemIds)
        ? produkList[i].shopeeItemIds
        : [];
      for (var k = 0; k < ids.length; k++) {
        if (String(ids[k]).trim() === itemId) {
          return produkList[i];
        }
      }
    }
  }

  if (normTitle) {
    for (var j = 0; j < produkList.length; j++) {
      if (spNormalizeText(produkList[j].namaProduk) === normTitle) {
        return produkList[j];
      }
    }
  }

  return null;
}

/**
 * Menggabungkan templateSisi existing dengan varian terbaru dari Shopee.
 * Mempertahankan denganSisi, sisiList, hppPerPcs, dan shopeeKeywords milik varian existing.
 */
function spMergeShopeeCatalogTemplates(existingTpls, shopeeTpls, overwriteTitle) {
  var merged = [];
  for (var i = 0; i < existingTpls.length; i++) {
    var et = existingTpls[i];
    merged.push({
      id: et.id,
      namaTemplate: et.namaTemplate,
      denganSisi: Boolean(et.denganSisi),
      sisiList: Array.isArray(et.sisiList) ? et.sisiList.slice() : [],
      imageUrl: String(et.imageUrl || "").trim(),
      variantAttributes: et.variantAttributes || {},
      tierValues: Array.isArray(et.tierValues) ? et.tierValues.slice() : [],
      modelSku: String(et.modelSku || "").trim(),
      price: Math.max(0, Number(et.price) || 0),
      stock: Math.max(0, Number(et.stock) || 0),
      hppPerPcs: et.hppPerPcs,
      shopeeModelIds: Array.isArray(et.shopeeModelIds)
        ? et.shopeeModelIds.slice()
        : [],
      shopeeKeywords: Array.isArray(et.shopeeKeywords)
        ? et.shopeeKeywords.slice()
        : [],
      autoCreatedFromShopee: Boolean(et.autoCreatedFromShopee),
    });
  }

  for (var s = 0; s < shopeeTpls.length; s++) {
    var spTpl = shopeeTpls[s];
    var spModelIds = Array.isArray(spTpl.shopeeModelIds)
      ? spTpl.shopeeModelIds
      : [];
    var normSpName = spNormalizeText(spTpl.namaTemplate);
    var matchIdx = -1;

    if (spModelIds.length) {
      for (var m = 0; m < merged.length && matchIdx === -1; m++) {
        var mIds = merged[m].shopeeModelIds || [];
        for (var a = 0; a < spModelIds.length; a++) {
          if (mIds.indexOf(spModelIds[a]) !== -1) {
            matchIdx = m;
            break;
          }
        }
      }
    }

    if (matchIdx === -1 && normSpName) {
      for (var n = 0; n < merged.length; n++) {
        if (spNormalizeText(merged[n].namaTemplate) === normSpName) {
          matchIdx = n;
          break;
        }
      }
    }

    if (matchIdx !== -1) {
      var target = merged[matchIdx];
      var hasSpAttrs =
        spTpl.variantAttributes &&
        typeof spTpl.variantAttributes === "object" &&
        Object.keys(spTpl.variantAttributes).length > 0;
      target.namaTemplate =
        overwriteTitle || !target.namaTemplate
          ? spTpl.namaTemplate
          : target.namaTemplate;
      target.imageUrl = spTpl.imageUrl || target.imageUrl || "";
      target.variantAttributes = hasSpAttrs
        ? spTpl.variantAttributes
        : target.variantAttributes;
      target.tierValues =
        spTpl.tierValues && spTpl.tierValues.length
          ? spTpl.tierValues.slice()
          : target.tierValues;
      target.modelSku = spTpl.modelSku || target.modelSku || "";
      target.price = Math.max(0, Number(spTpl.price) || 0);
      target.stock = Math.max(0, Number(spTpl.stock) || 0);
      target.shopeeModelIds = spUniqueStrings(
        (target.shopeeModelIds || []).concat(spModelIds),
      );
    } else if (merged.length < 200) {
      merged.push(spTpl);
    }
  }

  return merged.slice(0, 200);
}

/**
 * Mengekspor produk & varian dari Shopee OpenAPI langsung ke koleksi Firestore `master_produk`.
 * Mendukung pagination via offset/pageSize/maxItems/fetchAll dan aman terhadap data existing.
 */
function exportShopeeCatalogToFirestore(options) {
  var opts = options || {};
  var fbCfg = getFirebaseServiceConfig();
  if (!fbCfg.configured) {
    throw new Error(
      "Service Account Firebase belum diisi di Script Properties (FIREBASE_CLIENT_EMAIL & FIREBASE_PRIVATE_KEY).",
    );
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return {
      skipped: true,
      reason: "export_in_progress",
      totalFetched: 0,
      createdCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      hasNextPage: false,
      nextOffset: Math.max(0, Number(opts.offset) || 0),
      errors: ["Proses export katalog Shopee sedang berjalan."],
    };
  }

  try {
    var pageSize = Math.min(100, Math.max(1, Number(opts.pageSize) || 50));
    var fetchAll = Boolean(opts.fetchAll);
    var maxItems = fetchAll
      ? 10000
      : Math.max(1, Number(opts.maxItems) || 200);

    var catalog = fetchShopeeCatalog({
      offset: Math.max(0, Number(opts.offset) || 0),
      pageSize: pageSize,
      maxItems: maxItems,
      fetchAll: fetchAll,
      itemStatus: String(opts.itemStatus || "NORMAL").trim(),
    });

    var catalogItems = Array.isArray(catalog.items) ? catalog.items : [];
    var errors = Array.isArray(catalog.errors) ? catalog.errors.slice() : [];
    var createdCount = 0;
    var updatedCount = 0;
    var skippedCount = 0;

    if (catalogItems.length > 0) {
      var existingProdukList = fsListCollection("master_produk");

      for (var i = 0; i < catalogItems.length; i++) {
        var item = catalogItems[i];
        if (!item || (!item.itemId && !item.itemName)) {
          skippedCount += 1;
          continue;
        }

        try {
          var prodTitle = spCleanName(
            item.itemName || "Produk Shopee " + (item.itemId || i + 1),
            200,
          );
          var normalizedGroups = spNormalizeVariantGroups(item.variantGroups);
          var shopeeTemplates = spBuildShopeeCatalogTemplates(item).slice(0, 200);
          var rawCatalogImgs = Array.isArray(item.images) ? item.images.slice() : [];
          if (!rawCatalogImgs.length && !item.imageUrl) {
            for (var gg = 0; gg < normalizedGroups.length; gg++) {
              var gOpts = normalizedGroups[gg].options || [];
              for (var go = 0; go < gOpts.length; go++) {
                if (gOpts[go] && gOpts[go].imageUrl) {
                  rawCatalogImgs.push(gOpts[go].imageUrl);
                }
              }
            }
            for (var st = 0; st < shopeeTemplates.length; st++) {
              if (shopeeTemplates[st] && shopeeTemplates[st].imageUrl) {
                rawCatalogImgs.push(shopeeTemplates[st].imageUrl);
              }
            }
          }
          var itemImages = spNormalizeImagesArray(rawCatalogImgs, item.imageUrl);
          var itemMainImage = itemImages.length ? itemImages[0] : "";

          var existing = spFindExistingCatalogProduk(item, existingProdukList);

          if (!existing) {
            var createPayload = {
              namaProduk: prodTitle,
              kategoriId: "",
              namaKategori: "",
              denganSisi: false,
              namaSisi: [],
              images: itemImages,
              imageUrl: itemMainImage,
              variantGroups: normalizedGroups,
              hppDefault: 0,
              shopeeItemIds: item.itemId ? [item.itemId] : [],
              shopeeKeywords: [],
              autoCreatedFromShopee: true,
              templateSisi: shopeeTemplates,
              createdAt: fsTimestamp(),
              updatedAt: fsTimestamp(),
            };
            var createdDoc = fsCreateDoc("master_produk", createPayload);
            if (createdDoc) {
              existingProdukList.unshift(createdDoc);
            }
            createdCount += 1;
          } else {
            var existingTpls = spNormalizeProdukTemplates(existing);
            var mergedTpls = spMergeShopeeCatalogTemplates(
              existingTpls,
              shopeeTemplates,
              Boolean(opts.overwriteTitle),
            );
            var existingDenganSisi =
              typeof existing.denganSisi === "boolean"
                ? existing.denganSisi
                : true;
            var mergedNamaSisi = existingDenganSisi
              ? spFlattenTemplateSides(mergedTpls).slice(0, 200)
              : [];

            var existingImages = spNormalizeImagesArray(
              existing.images,
              existing.imageUrl,
            );
            var nextImages = itemImages.length ? itemImages : existingImages;
            var nextMainImage = nextImages.length ? nextImages[0] : "";
            var nextGroups = normalizedGroups.length
              ? normalizedGroups
              : spNormalizeVariantGroups(existing.variantGroups);
            var nextItemIds = spUniqueStrings(
              (Array.isArray(existing.shopeeItemIds)
                ? existing.shopeeItemIds
                : []
              ).concat(item.itemId ? [item.itemId] : []),
            );

            var patchObj = {
              imageUrl: nextMainImage,
              images: nextImages,
              variantGroups: nextGroups,
              shopeeItemIds: nextItemIds,
              templateSisi: mergedTpls,
              namaSisi: mergedNamaSisi,
              updatedAt: fsTimestamp(),
            };
            var patchMask = [
              "imageUrl",
              "images",
              "variantGroups",
              "shopeeItemIds",
              "templateSisi",
              "namaSisi",
              "updatedAt",
            ];

            if (
              !String(existing.namaProduk || "").trim() ||
              Boolean(opts.overwriteTitle)
            ) {
              patchObj.namaProduk = prodTitle;
              patchMask.push("namaProduk");
              existing.namaProduk = prodTitle;
            }

            fsSetDoc("master_produk/" + existing.id, patchObj, patchMask);
            existing.imageUrl = nextMainImage;
            existing.images = nextImages;
            existing.variantGroups = nextGroups;
            existing.shopeeItemIds = nextItemIds;
            existing.templateSisi = mergedTpls;
            existing.namaSisi = mergedNamaSisi;
            updatedCount += 1;
          }
        } catch (itemErr) {
          skippedCount += 1;
          errors.push(
            "Item " +
              (item.itemId || item.itemName || i + 1) +
              ": " +
              ((itemErr && itemErr.message) || String(itemErr)),
          );
        }
      }
    }

    return {
      totalFetched: catalogItems.length,
      totalCount: Number(catalog.totalCount) || catalogItems.length,
      createdCount: createdCount,
      updatedCount: updatedCount,
      skippedCount: skippedCount,
      hasNextPage: Boolean(catalog.hasNextPage),
      nextOffset: Number(catalog.nextOffset) || 0,
      errors: errors,
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Fungsi Apps Script Editor: ekspor seluruh produk & varian NORMAL Shopee ke Firestore `master_produk`.
 */
function exportShopeeProductsToFirestore() {
  var result = exportShopeeCatalogToFirestore({
    offset: 0,
    pageSize: 50,
    fetchAll: true,
    itemStatus: "NORMAL",
  });
  Logger.log(
    "Export Katalog Shopee ke Firestore selesai: " +
      JSON.stringify(result, null, 2),
  );
  return result;
}

/**
 * Fungsi Apps Script Editor: uji coba ekspor 10 produk Shopee pertama ke Firestore `master_produk`.
 */
function testExportShopeeProductsToFirestore() {
  var result = exportShopeeCatalogToFirestore({
    offset: 0,
    pageSize: 10,
    maxItems: 10,
    itemStatus: "NORMAL",
  });
  Logger.log(
    "Hasil Test Export Katalog Shopee ke Firestore: " +
      JSON.stringify(result, null, 2),
  );
  return result;
}
