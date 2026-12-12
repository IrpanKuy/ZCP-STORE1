/**
 * Service Sinkronisasi Pesanan Shopee, Auto-Create Master/Template Sisi,
 * & Rekalkulasi Total Profit Otomatis.
 */
import { ZcpFirebase } from '../firebase-config.js';
import { ZcpActivityLogService } from './activityLogService.js';
import { ZcpMasterService } from './masterService.js';
import { ZcpPesananService } from './pesananService.js';
import { ZcpSettingsService } from './settingsService.js';
import { ZcpShopeeGatewayService } from './shopeeGatewayService.js';
import {
  normalizeText,
  cleanMasterName,
  uniqueStrings,
  extractRawModelSegments,
  buildItemTierValues,
  buildItemVariantAttributes,
  splitShopeeVariantSegments,
  inferSidesFromVariantName,
  mapShopeeStatusLabel,
  normalizeExpedisiAlias,
  normalizeVariantGroups,
  getActiveSisiVariantGroup,
  resolveOrderItemSidesFromMaster,
  normalizeTemplatesForMatching,
  matchMasterProduk,
  matchTemplateSisi,
  calculateShopeeFinancialAndProfit,
  recalculateOrderProfitFromMasters
} from './shopeeMatchingUtils.js';

var DEFAULT_ORDER_STATUSES = ['READY_TO_SHIP', 'PROCESSED'];
var activeSyncPromise = null;

function formatYmdJakarta(unixSec) {
  if (!unixSec) return '';
  try {
    var d = new Date(Number(unixSec) * 1000);
    var parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(d);
    return /^\d{4}-\d{2}-\d{2}$/.test(parts) ? parts : '';
  } catch (e) {
    return '';
  }
}

function flattenTemplateSides(templates) {
  var all = [];
  (templates || []).forEach(function (t) {
    if (t && t.denganSisi !== false && Array.isArray(t.sisiList)) {
      all = all.concat(t.sisiList);
    }
  });
  return uniqueStrings(all);
}

async function resolveOrCreateMasterProdukAndTemplate(item, masterCache, stats) {
  var itemId = item && item.item_id ? String(item.item_id).trim() : '';
  var modelId =
    item && item.model_id && Number(item.model_id) > 0
      ? String(item.model_id).trim()
      : '';
  var itemImageUrl =
    item && item.image_info && typeof item.image_info.image_url === 'string'
      ? item.image_info.image_url.trim()
      : '';
  var itemModelSku = String((item && (item.model_sku || item.item_sku)) || '').trim();
  var itemPrice = Math.max(
    0,
    Math.round(
      Number(item && (item.model_discounted_price || item.model_original_price)) || 0
    )
  );
  var segs = splitShopeeVariantSegments(item && item.model_name);
  var rawTierValues = extractRawModelSegments(item && item.model_name);
  var preferredTplName = cleanMasterName(
    segs.length ? segs[0] : item && item.model_name ? item.model_name : 'Standar',
    120
  );
  if (!preferredTplName) preferredTplName = 'Standar';

  var produk = matchMasterProduk(item, masterCache.produkList);
  if (!produk) {
    var newProdName = cleanMasterName(
      (item && item.item_name) || 'Produk Shopee ' + (itemId || 'Baru'),
      150
    );
    var initSides = inferSidesFromVariantName(preferredTplName);
    var initImages = ZcpMasterService.normalizeImagesArray(
      itemImageUrl ? [itemImageUrl] : [],
      itemImageUrl
    );
    var initVariantGroups = normalizeVariantGroups([
      {
        id: 'vg_1',
        name: 'Varian',
        denganSisi: true,
        options: [
          {
            label: preferredTplName,
            imageUrl: itemImageUrl,
            sisiList: initSides
          }
        ]
      }
    ]);
    var initTpl = {
      id: 'tpl_sp_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      namaTemplate: preferredTplName,
      denganSisi: true,
      sisiList: initSides,
      imageUrl: itemImageUrl,
      variantAttributes: { Varian: preferredTplName },
      tierValues: rawTierValues.length ? rawTierValues : [preferredTplName],
      modelSku: itemModelSku,
      price: itemPrice,
      stock: 0,
      hppPerPcs: null,
      shopeeModelIds: modelId ? [modelId] : [],
      shopeeKeywords: [],
      autoCreatedFromShopee: true
    };
    var createdRef = await ZcpMasterService.addProduk({
      namaProduk: newProdName,
      kategoriId: '',
      namaKategori: '',
      imageUrl: initImages[0] || '',
      images: initImages,
      denganSisi: true,
      variantGroups: initVariantGroups,
      hppDefault: 0,
      shopeeItemIds: itemId ? [itemId] : [],
      shopeeKeywords: [],
      autoCreatedFromShopee: true,
      templateSisi: [initTpl]
    });
    var createdProd = {
      id: createdRef.id,
      namaProduk: newProdName,
      kategoriId: '',
      namaKategori: '',
      imageUrl: initImages[0] || '',
      images: initImages,
      denganSisi: true,
      variantGroups: initVariantGroups,
      hppDefault: 0,
      shopeeItemIds: itemId ? [itemId] : [],
      shopeeKeywords: [],
      autoCreatedFromShopee: true,
      templateSisi: [initTpl],
      namaSisi: initTpl.sisiList
    };
    masterCache.produkList.unshift(createdProd);
    stats.mastersCreated += 1;
    stats.templatesCreated += 1;
    return { produk: createdProd, template: initTpl };
  }

  var prodVariantGroups = ZcpMasterService.normalizeVariantGroups(produk.variantGroups);
  var activeSisiGroupInfo = getActiveSisiVariantGroup(prodVariantGroups);
  var prodDenganSisi =
    prodVariantGroups.length > 0
      ? Boolean(activeSisiGroupInfo)
      : typeof produk.denganSisi === 'boolean'
        ? produk.denganSisi
        : true;
  var prodImages = ZcpMasterService.normalizeImagesArray(produk.images, produk.imageUrl);
  var prodImageUrl = prodImages[0] || '';
  var prodImageDirty = false;
  if (!prodImageUrl && itemImageUrl) {
    prodImages = ZcpMasterService.normalizeImagesArray([itemImageUrl], itemImageUrl);
    prodImageUrl = prodImages[0] || '';
    prodImageDirty = Boolean(prodImageUrl);
  }
  var templates = normalizeTemplatesForMatching(produk);
  var matchedTpl = matchTemplateSisi(produk, item);
  var prodDirty = prodImageDirty;
  var nextItemIds = uniqueStrings(produk.shopeeItemIds);
  if (itemId && nextItemIds.indexOf(itemId) === -1) {
    nextItemIds.push(itemId);
    prodDirty = true;
  }

  if (!matchedTpl) {
    var draftAttrs = buildItemVariantAttributes(null, produk, item && item.model_name);
    var resolvedFromGroup = resolveOrderItemSidesFromMaster(
      {
        produkId: produk.id,
        namaProduk: produk.namaProduk,
        shopeeItemId: itemId,
        shopeeModelId: modelId,
        shopeeModelName: item && item.model_name ? String(item.model_name).trim() : '',
        namaTemplateSisi: preferredTplName,
        variantAttributes: draftAttrs,
        tierValues: rawTierValues,
        namaSisi: []
      },
      [produk]
    );
    var newSides = prodDenganSisi
      ? resolvedFromGroup.length
        ? resolvedFromGroup
        : inferSidesFromVariantName(preferredTplName)
      : [];
    var safeTplName = preferredTplName;
    var existingNames = {};
    templates.forEach(function (t) {
      existingNames[t.namaTemplate.toLowerCase()] = true;
    });
    if (existingNames[safeTplName.toLowerCase()]) {
      safeTplName = cleanMasterName(safeTplName + ' (' + (modelId || 'Shopee') + ')', 120);
    }
    var newTpl = {
      id: 'tpl_sp_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      namaTemplate: safeTplName,
      denganSisi: Boolean(prodDenganSisi && newSides.length > 0),
      sisiList: newSides,
      imageUrl: itemImageUrl || prodImageUrl,
      variantAttributes: draftAttrs,
      tierValues: rawTierValues,
      modelSku: itemModelSku,
      price: itemPrice,
      stock: 0,
      hppPerPcs: null,
      shopeeModelIds: modelId ? [modelId] : [],
      shopeeKeywords: [],
      autoCreatedFromShopee: true
    };
    var candidateTpls = templates.concat([newTpl]);
    var candidateSides = prodDenganSisi ? flattenTemplateSides(candidateTpls) : [];

    if (candidateTpls.length <= 500 && candidateSides.length <= 500) {
      await ZcpMasterService.updateProduk(produk.id, {
        namaProduk: produk.namaProduk,
        kategoriId: produk.kategoriId || '',
        namaKategori: produk.namaKategori || '',
        imageUrl: prodImageUrl,
        images: prodImages,
        denganSisi: prodDenganSisi,
        variantGroups: prodVariantGroups,
        hppDefault: Number(produk.hppDefault) || 0,
        shopeeItemIds: nextItemIds,
        shopeeKeywords: produk.shopeeKeywords || [],
        autoCreatedFromShopee: Boolean(produk.autoCreatedFromShopee),
        templateSisi: candidateTpls
      });
      produk.imageUrl = prodImageUrl;
      produk.images = prodImages;
      produk.variantGroups = prodVariantGroups;
      produk.shopeeItemIds = nextItemIds;
      produk.templateSisi = candidateTpls;
      produk.namaSisi = candidateSides;
      stats.templatesCreated += 1;
      return { produk: produk, template: newTpl };
    }

    var overflowName = cleanMasterName(produk.namaProduk + ' - ' + safeTplName, 150);
    var overflowImages = prodImages.length
      ? prodImages
      : ZcpMasterService.normalizeImagesArray(itemImageUrl ? [itemImageUrl] : [], itemImageUrl);
    var overflowVariantGroups = normalizeVariantGroups([
      {
        id: 'vg_1',
        name: 'Varian',
        denganSisi: Boolean(prodDenganSisi && newSides.length > 0),
        options: [
          {
            label: safeTplName,
            imageUrl: itemImageUrl || prodImageUrl,
            sisiList: newSides
          }
        ]
      }
    ]);
    var overflowRef = await ZcpMasterService.addProduk({
      namaProduk: overflowName,
      kategoriId: produk.kategoriId || '',
      namaKategori: produk.namaKategori || '',
      imageUrl: overflowImages[0] || '',
      images: overflowImages,
      denganSisi: Boolean(prodDenganSisi && newSides.length > 0),
      variantGroups: overflowVariantGroups,
      hppDefault: Number(produk.hppDefault) || 0,
      shopeeItemIds: itemId ? [itemId] : [],
      shopeeKeywords: [],
      autoCreatedFromShopee: true,
      templateSisi: [newTpl]
    });
    var overflowProd = {
      id: overflowRef.id,
      namaProduk: overflowName,
      kategoriId: produk.kategoriId || '',
      namaKategori: produk.namaKategori || '',
      imageUrl: overflowImages[0] || '',
      images: overflowImages,
      denganSisi: Boolean(prodDenganSisi && newSides.length > 0),
      variantGroups: overflowVariantGroups,
      hppDefault: Number(produk.hppDefault) || 0,
      shopeeItemIds: itemId ? [itemId] : [],
      shopeeKeywords: [],
      autoCreatedFromShopee: true,
      templateSisi: [newTpl],
      namaSisi: newTpl.sisiList
    };
    masterCache.produkList.unshift(overflowProd);
    stats.mastersCreated += 1;
    stats.templatesCreated += 1;
    return { produk: overflowProd, template: newTpl };
  }

  if (modelId && matchedTpl.shopeeModelIds.indexOf(modelId) === -1) {
    matchedTpl.shopeeModelIds.push(modelId);
    prodDirty = true;
  }
  if (!matchedTpl.imageUrl && itemImageUrl) {
    matchedTpl.imageUrl = itemImageUrl;
    prodDirty = true;
  }

  if (prodDirty) {
    var updatedTpls = templates.map(function (t) {
      return t.id === matchedTpl.id ? matchedTpl : t;
    });
    await ZcpMasterService.updateProduk(produk.id, {
      namaProduk: produk.namaProduk,
      kategoriId: produk.kategoriId || '',
      namaKategori: produk.namaKategori || '',
      imageUrl: prodImageUrl,
      images: prodImages,
      denganSisi: prodDenganSisi,
      variantGroups: prodVariantGroups,
      hppDefault: Number(produk.hppDefault) || 0,
      shopeeItemIds: nextItemIds,
      shopeeKeywords: produk.shopeeKeywords || [],
      autoCreatedFromShopee: Boolean(produk.autoCreatedFromShopee),
      templateSisi: updatedTpls
    });
    produk.imageUrl = prodImageUrl;
    produk.images = prodImages;
    produk.variantGroups = prodVariantGroups;
    produk.shopeeItemIds = nextItemIds;
    produk.templateSisi = updatedTpls;
  }

  return { produk: produk, template: matchedTpl };
}

async function resolveOrCreateAsalShopee(masterCache, stats) {
  for (var i = 0; i < masterCache.asalList.length; i++) {
    if (normalizeText(masterCache.asalList[i].namaAsal) === 'shopee') {
      return masterCache.asalList[i];
    }
  }
  var ref = await ZcpMasterService.addAsalPesanan({ namaAsal: 'Shopee' });
  var created = { id: ref.id, namaAsal: 'Shopee' };
  masterCache.asalList.unshift(created);
  stats.mastersCreated += 1;
  return created;
}

async function resolveOrCreateExpedisi(carrier, masterCache, stats) {
  var targetName = normalizeExpedisiAlias(carrier);
  var normTarget = normalizeText(targetName);
  for (var i = 0; i < masterCache.expedisiList.length; i++) {
    var exp = masterCache.expedisiList[i];
    var normExp = normalizeText(exp.namaExpedisi);
    if (normExp === normTarget || normExp.indexOf(normTarget) !== -1 || normTarget.indexOf(normExp) !== -1) {
      return exp;
    }
  }
  var ref = await ZcpMasterService.addExpedisi({ namaExpedisi: targetName });
  var created = { id: ref.id, namaExpedisi: targetName };
  masterCache.expedisiList.unshift(created);
  stats.mastersCreated += 1;
  return created;
}

async function resolveOrCreateStatusShopee(shopeeStatusCode, masterCache, stats) {
  var label = mapShopeeStatusLabel(shopeeStatusCode);
  var normLabel = normalizeText(label);
  for (var i = 0; i < masterCache.statusShopeeList.length; i++) {
    if (normalizeText(masterCache.statusShopeeList[i].namaStatus) === normLabel) {
      return masterCache.statusShopeeList[i];
    }
  }
  var ref = await ZcpMasterService.addStatusShopee({ namaStatus: label });
  var created = { id: ref.id, namaStatus: label };
  masterCache.statusShopeeList.unshift(created);
  stats.mastersCreated += 1;
  return created;
}

async function runClientFallbackSync(options) {
  var opts = options || {};
  var cfg = opts.shopeeConfig || (await ZcpSettingsService.fetchShopeeConfig());
  var syncState = await ZcpSettingsService.fetchShopeeSyncState();

  var autoSetDeadline =
    opts.autoSetDeadlineFromShipByDate !== undefined
      ? Boolean(opts.autoSetDeadlineFromShipByDate)
      : Boolean(cfg.autoSetDeadlineFromShipByDate);
  var daysBack = Math.min(15, Math.max(1, Number(opts.daysBack || cfg.syncDaysBack) || 7));
  // Req #1: Pesanan baru HANYA ditarik dari status Perlu Dikirim (READY_TO_SHIP & PROCESSED)
  var targetStatuses = DEFAULT_ORDER_STATUSES.slice();

  var nowSec = Math.floor(Date.now() / 1000);
  var sourceStr = String(opts.source || 'web_fallback');
  var useAllTime =
    opts.allTime !== undefined
      ? Boolean(opts.allTime)
      : Boolean(opts.fullSync || sourceStr !== 'auto_poll' || !syncState.lastSyncTimeSec);
  var timeFrom =
    !useAllTime && !opts.fullSync && !opts.daysBack && syncState.lastSyncTimeSec > 0
      ? Math.max(nowSec - 15 * 24 * 60 * 60 + 60, syncState.lastSyncTimeSec - 300)
      : nowSec - daysBack * 24 * 60 * 60;

  // Req #1: Ambil daftar pesanan Shopee yang masih terlacak READY_TO_SHIP / PROCESSED di Firestore
  var trackedPendingOrders = [];
  try {
    trackedPendingOrders = await ZcpPesananService.findTrackedPendingShopeeOrders(300);
  } catch (trackErr) {
    trackedPendingOrders = [];
  }
  var trackedBySn = {};
  var trackedSns = [];
  for (var trIdx = 0; trIdx < trackedPendingOrders.length; trIdx++) {
    var trOrd = trackedPendingOrders[trIdx];
    var trSn = trOrd && trOrd.shopeeOrderSn ? String(trOrd.shopeeOrderSn).trim() : '';
    if (trSn && !trackedBySn[trSn]) {
      trackedBySn[trSn] = trOrd;
      trackedSns.push(trSn);
    }
  }

  var fetched = await ZcpShopeeGatewayService.fetchOrdersWithEscrow({
    allTime: useAllTime,
    maxLookbackDays: opts.maxLookbackDays,
    timeRangeField: useAllTime ? 'create_time' : 'update_time',
    timeFrom: timeFrom,
    timeTo: nowSec,
    pageSize: useAllTime ? 100 : 50,
    maxPages: useAllTime ? 20 : 5,
    orderStatuses: targetStatuses,
    trackedOrderSns: trackedSns,
    includeEscrow: true
  });

  var orders = Array.isArray(fetched && fetched.orders) ? fetched.orders : [];
  var escrowMap = Object.assign({}, (fetched && fetched.escrowMap) || {});
  var trackedFetchedOrders = Array.isArray(fetched && fetched.trackedOrders)
    ? fetched.trackedOrders
    : [];

  var latestBySn = {};
  for (var li = 0; li < orders.length; li++) {
    var o1 = orders[li];
    if (o1 && o1.order_sn) {
      latestBySn[String(o1.order_sn).trim()] = o1;
    }
  }
  for (var ti = 0; ti < trackedFetchedOrders.length; ti++) {
    var o2 = trackedFetchedOrders[ti];
    if (o2 && o2.order_sn) {
      latestBySn[String(o2.order_sn).trim()] = o2;
    }
  }

  // Fallback untuk deployment GAS yang mengembalikan tracked via orderSnList terpisah
  var missingTrackedSns = trackedSns.filter(function (sn) {
    return !latestBySn[sn];
  });
  if (missingTrackedSns.length > 0 && !trackedFetchedOrders.length) {
    try {
      var trackedExtra = await ZcpShopeeGatewayService.fetchOrdersWithEscrow({
        orderSnList: missingTrackedSns,
        includeEscrow: true
      });
      var extraOrders = Array.isArray(trackedExtra && trackedExtra.orders)
        ? trackedExtra.orders
        : [];
      for (var ei = 0; ei < extraOrders.length; ei++) {
        var eo = extraOrders[ei];
        if (eo && eo.order_sn) {
          latestBySn[String(eo.order_sn).trim()] = eo;
        }
      }
      if (trackedExtra && trackedExtra.escrowMap) {
        escrowMap = Object.assign(escrowMap, trackedExtra.escrowMap);
      }
    } catch (extraTrackErr) {
      // Abaikan jika gagal mengambil update tracked tambahan; lanjutkan pesanan baru
    }
  }

  var stats = {
    createdCount: 0,
    updatedCount: 0,
    skippedCount: 0,
    mastersCreated: 0,
    templatesCreated: 0,
    totalFetched: orders.length,
    syncedAt: new Date().toISOString()
  };

  // Identifikasi pesanan terlacak yang status Shopee-nya berubah (mis. READY_TO_SHIP -> PROCESSED / SHIPPED / COMPLETED / CANCELLED)
  var trackedStatusUpdates = [];
  for (var tsIdx = 0; tsIdx < trackedSns.length; tsIdx++) {
    var tSn = trackedSns[tsIdx];
    var existingTracked = trackedBySn[tSn];
    var latestTracked = latestBySn[tSn];
    if (!existingTracked || !latestTracked) continue;
    var nextCode = String(latestTracked.order_status || '').toUpperCase().trim();
    var prevCode = String(existingTracked.shopeeOrderStatus || '').toUpperCase().trim();
    var nextLabel = mapShopeeStatusLabel(nextCode);
    var prevLabel = String(existingTracked.namaStatusShopee || '').trim();
    if (nextCode && (nextCode !== prevCode || nextLabel !== prevLabel)) {
      trackedStatusUpdates.push({
        existing: existingTracked,
        latestOrder: latestTracked,
        nextCode: nextCode
      });
    }
  }

  var orderSns = orders
    .map(function (o) {
      return o && o.order_sn ? String(o.order_sn).trim() : '';
    })
    .filter(Boolean);

  var existingMap = orderSns.length
    ? await ZcpPesananService.findPesananByShopeeSns(orderSns)
    : {};

  var allowedStatusMap = {};
  targetStatuses.forEach(function (st) {
    allowedStatusMap[st] = true;
  });

  var seenOrderSns = {};
  var newOrders = [];
  for (var idx = 0; idx < orders.length; idx++) {
    var candidate = orders[idx];
    if (!candidate || !candidate.order_sn) continue;
    var candSn = String(candidate.order_sn).trim();
    if (!candSn || seenOrderSns[candSn]) continue;
    seenOrderSns[candSn] = true;

    var candStatus = String(candidate.order_status || '').toUpperCase().trim();
    if (targetStatuses.length && !allowedStatusMap[candStatus]) {
      stats.skippedCount += 1;
      continue;
    }

    if (existingMap[candSn]) {
      stats.skippedCount += 1;
      continue;
    }

    newOrders.push(candidate);
  }

  // Quota optimization: skip loading master_* collections completely if 0 new orders AND 0 tracked status updates
  if (newOrders.length === 0 && trackedStatusUpdates.length === 0) {
    var isManualSync =
      String(opts.source || '').indexOf('manual') !== -1 || Boolean(opts.fullSync);
    var lastSyncSec = Number(syncState && syncState.lastSyncTimeSec) || 0;
    if (orders.length > 0 || isManualSync || nowSec - lastSyncSec >= 600) {
      var skippedSummary =
        'Selesai: 0 baru, 0 diperbarui, ' + stats.skippedCount + ' dilewati';
      await ZcpSettingsService.updateShopeeSyncState({
        lastSyncTimeSec: (fetched && fetched.serverTimeSec) || nowSec,
        lastSyncAt: new Date().toISOString(),
        lastSyncSummary: skippedSummary,
        lastError: '',
        lastSyncSource: String(opts.source || 'web_fallback')
      });
    }
    return stats;
  }

  var masterCache = {
    produkList: [],
    expedisiList: [],
    asalList: [],
    statusShopeeList: []
  };

  if (newOrders.length > 0) {
    var loadedMasters = await Promise.all([
      ZcpMasterService.fetchProduk(),
      ZcpMasterService.fetchExpedisi(),
      ZcpMasterService.fetchAsalPesanan(),
      ZcpMasterService.fetchStatusShopee()
    ]);
    masterCache.produkList = loadedMasters[0];
    masterCache.expedisiList = loadedMasters[1];
    masterCache.asalList = loadedMasters[2];
    masterCache.statusShopeeList = loadedMasters[3];
  } else {
    // Hanya butuh master_status_shopee untuk memperbarui status Shopee pesanan terlacak
    masterCache.statusShopeeList = await ZcpMasterService.fetchStatusShopee();
  }

  // Req #1 & #2: Perbarui HANYA field status Shopee & finansial pada pesanan terlacak (JANGAN sentuh statusSelesai / kontribusi)
  for (var uIdx = 0; uIdx < trackedStatusUpdates.length; uIdx++) {
    var upd = trackedStatusUpdates[uIdx];
    var exOrd = upd.existing;
    var latOrd = upd.latestOrder;
    var latSn = String(exOrd.shopeeOrderSn || '').trim();
    var latCode = upd.nextCode;
    var updStatusMaster = await resolveOrCreateStatusShopee(latCode, masterCache, stats);

    var patch = {
      statusShopeeId: updStatusMaster.id,
      namaStatusShopee: updStatusMaster.namaStatus,
      shopeeOrderStatus: latCode,
      shopeeUpdateTime: Number(latOrd.update_time) || exOrd.shopeeUpdateTime || nowSec,
      shopeeSyncedAt: ZcpFirebase.serverTimestamp()
    };

    var updEscrow = escrowMap[latSn] || null;
    if (latCode === 'CANCELLED' || updEscrow) {
      var prevBiaya =
        exOrd.profitSummary && typeof exOrd.profitSummary.biayaTambahan === 'number'
          ? exOrd.profitSummary.biayaTambahan
          : 0;
      var updCalc = calculateShopeeFinancialAndProfit(
        latOrd,
        updEscrow,
        exOrd.produkItems || [],
        prevBiaya
      );
      patch.shopeeFinancial = updCalc.shopeeFinancial;
      patch.profitSummary = updCalc.profitSummary;
    }

    await ZcpPesananService.updatePesananShopeeFields(exOrd.id, patch);
    stats.updatedCount += 1;
  }

  var asalShopee = newOrders.length > 0 ? await resolveOrCreateAsalShopee(masterCache, stats) : null;

  for (var j = 0; j < newOrders.length; j++) {
    var order = newOrders[j];
    var sn = String(order.order_sn).trim();
    var orderStatus = String(order.order_status || '').toUpperCase().trim();

    var rawItems = Array.isArray(order.item_list) ? order.item_list : [];
    var cleanItems = [];
    for (var m = 0; m < rawItems.length; m++) {
      var rItem = rawItems[m] || {};
      var resolved = await resolveOrCreateMasterProdukAndTemplate(rItem, masterCache, stats);
      var prod = resolved.produk;
      var tpl = resolved.template;
      var qty = Math.max(
        1,
        parseInt(rItem.model_quantity_purchased || rItem.quantity || 1, 10) || 1
      );
      var hppVal =
        tpl.hppPerPcs !== null && tpl.hppPerPcs !== undefined
          ? Number(tpl.hppPerPcs) || 0
          : Number(prod.hppDefault) || 0;

      var rItemImage =
        rItem && rItem.image_info && typeof rItem.image_info.image_url === 'string'
          ? rItem.image_info.image_url.trim()
          : '';
      var resolvedItemImage =
        rItemImage ||
        (tpl && tpl.imageUrl) ||
        (prod && Array.isArray(prod.images) && prod.images[0]) ||
        (prod && prod.imageUrl) ||
        '';
      var itemModelName = rItem.model_name ? String(rItem.model_name).trim() : '';
      var itemVariantAttributes = buildItemVariantAttributes(tpl, prod, itemModelName);
      var itemTierValues = buildItemTierValues(tpl, itemModelName);
      var itemModelSku = String(
        rItem.model_sku || rItem.item_sku || (tpl && tpl.modelSku) || ''
      ).trim();
      var hargaSatuan = Math.max(
        0,
        Math.round(
          Number(
            rItem.model_discounted_price ||
              rItem.model_original_price ||
              (tpl && tpl.price) ||
              0
          ) || 0
        )
      );
      var hargaAsli = Math.max(
        0,
        Math.round(
          Number(
            rItem.model_original_price ||
              rItem.model_discounted_price ||
              (tpl && tpl.price) ||
              0
          ) || 0
        )
      );
      var totalHargaItem = hargaSatuan * qty;
      var resolvedSides = resolveOrderItemSidesFromMaster(
        {
          produkId: prod.id,
          namaProduk: prod.namaProduk,
          templateSisiId: tpl.id,
          namaTemplateSisi: tpl.namaTemplate,
          variantAttributes: itemVariantAttributes,
          tierValues: itemTierValues,
          shopeeItemId: rItem.item_id ? String(rItem.item_id) : '',
          shopeeModelId: rItem.model_id ? String(rItem.model_id) : '',
          shopeeModelName: itemModelName,
          namaSisi: tpl.sisiList.slice()
        },
        [prod]
      );

      cleanItems.push({
        itemId: 'item_' + (m + 1),
        produkId: prod.id,
        namaProduk: prod.namaProduk,
        imageUrl: resolvedItemImage,
        kategoriId: prod.kategoriId || '',
        namaKategori: prod.namaKategori || '',
        templateSisiId: tpl.id,
        namaTemplateSisi: tpl.namaTemplate,
        denganSisi: resolvedSides.length > 0,
        namaSisi: resolvedSides,
        sisiGroupings: [],
        jumlahProduk: qty,
        hppPerPcs: hppVal,
        variantAttributes: itemVariantAttributes,
        tierValues: itemTierValues,
        modelSku: itemModelSku,
        hargaSatuan: hargaSatuan,
        hargaAsli: hargaAsli,
        totalHargaItem: totalHargaItem,
        shopeeItemId: rItem.item_id ? String(rItem.item_id) : '',
        shopeeModelId: rItem.model_id ? String(rItem.model_id) : '',
        shopeeModelName: itemModelName
      });
    }

    if (!cleanItems.length) {
      stats.skippedCount += 1;
      continue;
    }

    var statusMaster = await resolveOrCreateStatusShopee(orderStatus, masterCache, stats);
    var expedisiMaster = await resolveOrCreateExpedisi(order.shipping_carrier, masterCache, stats);

    var calc = calculateShopeeFinancialAndProfit(
      order,
      escrowMap[sn] || null,
      cleanItems,
      0
    );

    var buyerName = cleanMasterName(
      order.buyer_username ||
        (order.recipient_address && order.recipient_address.name) ||
        'Pembeli Shopee',
      150
    );
    var deadlineYmd =
      autoSetDeadline && order.ship_by_date ? formatYmdJakarta(order.ship_by_date) : '';
    var sumItemsAmount = cleanItems.reduce(function (sum, it) {
      return sum + (Number(it.totalHargaItem) || 0);
    }, 0);
    var orderTotalAmount = Math.max(
      0,
      Math.round(Number(order.total_amount) || sumItemsAmount || 0)
    );
    var firstPkg =
      Array.isArray(order.package_list) && order.package_list.length > 0
        ? order.package_list[0]
        : null;
    var shopeePackageNumber =
      firstPkg && firstPkg.package_number ? String(firstPkg.package_number).trim() : '';
    var shopeePaymentMethod = String(order.payment_method || '').trim();

    await ZcpPesananService.createPesananFromShopee({
      namaPemesan: buyerName,
      asalPesananId: asalShopee.id,
      namaAsalPesanan: asalShopee.namaAsal,
      produkItems: cleanItems,
      totalAmount: orderTotalAmount,
      expedisiId: expedisiMaster.id,
      namaExpedisi: expedisiMaster.namaExpedisi,
      statusShopeeId: statusMaster.id,
      namaStatusShopee: statusMaster.namaStatus,
      catatan: cleanMasterName(order.note || order.message_to_seller || '', 500),
      anggapSablonSelesai: false,
      tanggalDeadline: deadlineYmd,
      shopeeOrderSn: sn,
      shopeeOrderStatus: orderStatus,
      shopeeCreateTime: Number(order.create_time) || nowSec,
      shopeeUpdateTime: Number(order.update_time) || nowSec,
      shopeeShipByDate: Number(order.ship_by_date) || 0,
      shopeeBuyerUsername: String(order.buyer_username || ''),
      shopeePackageNumber: shopeePackageNumber,
      shopeePaymentMethod: shopeePaymentMethod,
      shopeeFinancial: calc.shopeeFinancial,
      profitSummary: calc.profitSummary
    });
    stats.createdCount += 1;
  }

  var summaryText =
    'Selesai: ' +
    stats.createdCount +
    ' baru, ' +
    stats.updatedCount +
    ' diperbarui, ' +
    stats.skippedCount +
    ' dilewati' +
    (stats.mastersCreated || stats.templatesCreated
      ? ' (' +
        stats.mastersCreated +
        ' master baru, ' +
        stats.templatesCreated +
        ' template sisi baru)'
      : '');

  await ZcpSettingsService.updateShopeeSyncState({
    lastSyncTimeSec: (fetched && fetched.serverTimeSec) || nowSec,
    lastSyncAt: new Date().toISOString(),
    lastSyncSummary: summaryText,
    lastError: '',
    lastSyncSource: String(opts.source || 'web_fallback')
  });

  return stats;
}

export const ZcpShopeeSyncService = {
  normalizeText: normalizeText,
  cleanMasterName: cleanMasterName,
  splitShopeeVariantSegments: splitShopeeVariantSegments,
  inferSidesFromVariantName: inferSidesFromVariantName,
  mapShopeeStatusLabel: mapShopeeStatusLabel,
  normalizeExpedisiAlias: normalizeExpedisiAlias,
  normalizeVariantGroups: normalizeVariantGroups,
  resolveOrderItemSidesFromMaster: resolveOrderItemSidesFromMaster,
  matchMasterProduk: matchMasterProduk,
  matchTemplateSisi: matchTemplateSisi,
  calculateShopeeFinancialAndProfit: calculateShopeeFinancialAndProfit,
  recalculateOrderProfitFromMasters: recalculateOrderProfitFromMasters,
  runClientFallbackSync: runClientFallbackSync,

  syncShopeeOrders: async function (options) {
    if (activeSyncPromise) {
      return activeSyncPromise;
    }
    var opts = options || {};
    var targetStatuses = DEFAULT_ORDER_STATUSES.slice();
    activeSyncPromise = (async function () {
      var res = null;
      try {
        if (opts.preferServerSync !== false) {
          try {
            var useAllTimeSync =
              opts.allTime !== undefined
                ? Boolean(opts.allTime)
                : Boolean(opts.fullSync || opts.source !== 'auto_poll');
            res = await ZcpShopeeGatewayService.syncNowOnServer({
              source: opts.source || 'web_manual',
              allTime: useAllTimeSync,
              maxLookbackDays: opts.maxLookbackDays,
              fullSync: Boolean(opts.fullSync),
              daysBack: opts.daysBack,
              orderStatuses: targetStatuses,
              autoSetDeadlineFromShipByDate: opts.autoSetDeadlineFromShipByDate
            });
          } catch (serverErr) {
            if (serverErr && serverErr.code === 'FIREBASE_SERVICE_ACCOUNT_MISSING') {
              res = await runClientFallbackSync(opts);
            } else {
              throw serverErr;
            }
          }
        } else {
          res = await runClientFallbackSync(opts);
        }

        if (opts.source !== 'auto_poll' && ZcpActivityLogService && res && !res.skipped) {
          await ZcpActivityLogService.logActivity({
            action: 'SYNC',
            module: 'Shopee Sync',
            targetName: (res.totalFetched || 0) + ' pesanan Shopee',
            details:
              'Baru: ' +
              (res.createdCount || 0) +
              ', Diperbarui: ' +
              (res.updatedCount || 0) +
              ', Dilewati: ' +
              (res.skippedCount || 0) +
              ', Master baru: ' +
              (res.mastersCreated || 0) +
              ', Template baru: ' +
              (res.templatesCreated || 0)
          });
        }
        return res;
      } catch (err) {
        try {
          await ZcpSettingsService.updateShopeeSyncState({
            lastError: (err && err.message) || 'Sinkronisasi Shopee gagal.'
          });
        } catch (ignored) {}
        throw err;
      } finally {
        activeSyncPromise = null;
      }
    })();

    return activeSyncPromise;
  },

  refreshEscrowForOrders: async function (orders, produkList) {
    var targets = (Array.isArray(orders) ? orders : []).filter(function (o) {
      return o && o.id && o.shopeeOrderSn;
    });
    if (!targets.length) {
      return { updatedCount: 0 };
    }

    var sns = targets.map(function (o) {
      return o.shopeeOrderSn;
    });
    var escrowRes = await ZcpShopeeGatewayService.fetchEscrowBatch(sns);
    var escrowMap = (escrowRes && escrowRes.escrowMap) || {};
    var updatedCount = 0;

    for (var i = 0; i < targets.length; i++) {
      var ord = targets[i];
      var escrowRaw = escrowMap[ord.shopeeOrderSn] || null;
      if (!escrowRaw) continue;

      var reHpp = recalculateOrderProfitFromMasters(ord, produkList);
      var biayaTambahan =
        ord.profitSummary && typeof ord.profitSummary.biayaTambahan === 'number'
          ? ord.profitSummary.biayaTambahan
          : 0;
      var calc = calculateShopeeFinancialAndProfit(
        {
          order_status: ord.shopeeOrderStatus || 'READY_TO_SHIP',
          currency: (ord.shopeeFinancial && ord.shopeeFinancial.currency) || 'IDR',
          total_amount: (ord.shopeeFinancial && ord.shopeeFinancial.grossSales) || 0
        },
        escrowRaw,
        reHpp.produkItems,
        biayaTambahan
      );
      await ZcpPesananService.updatePesananShopeeFields(ord.id, {
        produkItems: reHpp.produkItems,
        shopeeFinancial: calc.shopeeFinancial,
        profitSummary: calc.profitSummary
      });
      updatedCount += 1;
    }

    if (ZcpActivityLogService && updatedCount > 0) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Profit Shopee',
        targetName: updatedCount + ' pesanan',
        details: 'Memperbarui rincian escrow & potongan Shopee'
      });
    }

    return { updatedCount: updatedCount };
  },

  recalculateAllOrdersProfitFromMaster: async function (orders, produkList) {
    var list = Array.isArray(orders) ? orders : [];
    var updatedCount = 0;
    for (var i = 0; i < list.length; i++) {
      var ord = list[i];
      if (!ord || !ord.id || !ord.shopeeOrderSn) continue;
      var res = recalculateOrderProfitFromMasters(ord, produkList);
      await ZcpPesananService.updatePesananShopeeFields(ord.id, {
        produkItems: res.produkItems,
        profitSummary: res.profitSummary
      });
      updatedCount += 1;
    }
    if (ZcpActivityLogService && updatedCount > 0) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Profit Shopee',
        targetName: updatedCount + ' pesanan',
        details: 'Menghitung ulang total profit berdasarkan HPP Master Produk terbaru'
      });
    }
    return { updatedCount: updatedCount };
  }
};

export default ZcpShopeeSyncService;
