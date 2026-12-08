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
 * 5. Jalankan fungsi `testFetchS`hopeeOrders` untuk melihat data pesanan di Execution Log.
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
var SHOPEE_DEFAULT_OPTIONAL_FIELDS =
  "item_list,buyer_username,shipping_carrier,note,recipient_address,estimated_shipping_fee";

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
 * Mengambil daftar dan detail pesanan Shopee.
 * Bisa menerima orderSnList langsung, atau rentang waktu (maks 15 hari per request).
 */
function fetchShopeeOrders(options) {
  var opts = options || {};
  var accessToken = getValidShopeeAccessToken();
  var optionalFields = opts.optionalFields || SHOPEE_DEFAULT_OPTIONAL_FIELDS;

  var orderSns = [];
  var listMeta = {
    more: false,
    nextCursor: "",
  };

  if (Array.isArray(opts.orderSnList) && opts.orderSnList.length) {
    orderSns = opts.orderSnList
      .map(function (sn) {
        return String(sn || "").trim();
      })
      .filter(Boolean);
  } else {
    var nowSec = Math.floor(Date.now() / 1000);
    var daysBack = Math.min(15, Math.max(1, Number(opts.daysBack) || 7));
    var timeTo = Number(opts.timeTo) || nowSec;
    var timeFrom = Number(opts.timeFrom) || timeTo - daysBack * 24 * 60 * 60;
    var pageSize = Math.min(100, Math.max(1, Number(opts.pageSize) || 20));

    var listRes = shopeeRequestRaw("/api/v2/order/get_order_list", {
      method: "get",
      accessToken: accessToken,
      query: {
        time_range_field: opts.timeRangeField || "create_time",
        time_from: timeFrom,
        time_to: timeTo,
        page_size: pageSize,
        cursor: opts.cursor || "",
        order_status: opts.orderStatus || "",
      },
    });

    var respObj = (listRes && listRes.response) || {};
    var rawOrders = Array.isArray(respObj.order_list) ? respObj.order_list : [];
    for (var i = 0; i < rawOrders.length; i++) {
      if (rawOrders[i] && rawOrders[i].order_sn) {
        orderSns.push(String(rawOrders[i].order_sn));
      }
    }
    listMeta.more = Boolean(respObj.more);
    listMeta.nextCursor = respObj.next_cursor || "";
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

  return {
    totalFetched: detailedOrders.length,
    more: listMeta.more,
    nextCursor: listMeta.nextCursor,
    orders: detailedOrders,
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
 * Handler action POST: cek status koneksi token Shopee (tanpa membocorkan secret).
 */
function handleShopeeStatus() {
  var cfg = getShopeeConfig();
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
