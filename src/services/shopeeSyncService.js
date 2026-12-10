/**
 * Service Sinkronisasi Pesanan Shopee, Auto-Create Master/Template Sisi,
 * & Rekalkulasi Total Profit Otomatis.
 */
import { ZcpActivityLogService } from './activityLogService.js';
import { ZcpMasterService } from './masterService.js';
import { ZcpPesananService } from './pesananService.js';
import { ZcpSettingsService } from './settingsService.js';
import { ZcpShopeeGatewayService } from './shopeeGatewayService.js';
import {
  normalizeText,
  cleanMasterName,
  uniqueStrings,
  splitShopeeVariantSegments,
  inferSidesFromVariantName,
  mapShopeeStatusLabel,
  normalizeExpedisiAlias,
  normalizeTemplatesForMatching,
  matchMasterProduk,
  matchTemplateSisi,
  calculateShopeeFinancialAndProfit,
  recalculateOrderProfitFromMasters
} from './shopeeMatchingUtils.js';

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
    if (t && Array.isArray(t.sisiList)) {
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
  var segs = splitShopeeVariantSegments(item && item.model_name);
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
    var initTpl = {
      id: 'tpl_sp_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      namaTemplate: preferredTplName,
      sisiList: initSides,
      hppPerPcs: null,
      shopeeModelIds: modelId ? [modelId] : [],
      shopeeKeywords: [],
      autoCreatedFromShopee: true
    };
    var createdRef = await ZcpMasterService.addProduk({
      namaProduk: newProdName,
      kategoriId: '',
      namaKategori: '',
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

  var templates = normalizeTemplatesForMatching(produk);
  var matchedTpl = matchTemplateSisi(produk, item);
  var prodDirty = false;
  var nextItemIds = uniqueStrings(produk.shopeeItemIds);
  if (itemId && nextItemIds.indexOf(itemId) === -1) {
    nextItemIds.push(itemId);
    prodDirty = true;
  }

  if (!matchedTpl) {
    var newSides = inferSidesFromVariantName(preferredTplName);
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
      sisiList: newSides,
      hppPerPcs: null,
      shopeeModelIds: modelId ? [modelId] : [],
      shopeeKeywords: [],
      autoCreatedFromShopee: true
    };
    var candidateTpls = templates.concat([newTpl]);
    var candidateSides = flattenTemplateSides(candidateTpls);

    if (candidateTpls.length <= 50 && candidateSides.length <= 50) {
      await ZcpMasterService.updateProduk(produk.id, {
        namaProduk: produk.namaProduk,
        kategoriId: produk.kategoriId || '',
        namaKategori: produk.namaKategori || '',
        hppDefault: Number(produk.hppDefault) || 0,
        shopeeItemIds: nextItemIds,
        shopeeKeywords: produk.shopeeKeywords || [],
        autoCreatedFromShopee: Boolean(produk.autoCreatedFromShopee),
        templateSisi: candidateTpls
      });
      produk.shopeeItemIds = nextItemIds;
      produk.templateSisi = candidateTpls;
      produk.namaSisi = candidateSides;
      stats.templatesCreated += 1;
      return { produk: produk, template: newTpl };
    }

    var overflowName = cleanMasterName(produk.namaProduk + ' - ' + safeTplName, 150);
    var overflowRef = await ZcpMasterService.addProduk({
      namaProduk: overflowName,
      kategoriId: produk.kategoriId || '',
      namaKategori: produk.namaKategori || '',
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

  if (prodDirty) {
    var updatedTpls = templates.map(function (t) {
      return t.id === matchedTpl.id ? matchedTpl : t;
    });
    await ZcpMasterService.updateProduk(produk.id, {
      namaProduk: produk.namaProduk,
      kategoriId: produk.kategoriId || '',
      namaKategori: produk.namaKategori || '',
      hppDefault: Number(produk.hppDefault) || 0,
      shopeeItemIds: nextItemIds,
      shopeeKeywords: produk.shopeeKeywords || [],
      autoCreatedFromShopee: Boolean(produk.autoCreatedFromShopee),
      templateSisi: updatedTpls
    });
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

  var includeUnpaid =
    opts.includeUnpaid !== undefined ? Boolean(opts.includeUnpaid) : Boolean(cfg.includeUnpaid);
  var autoSetDeadline =
    opts.autoSetDeadlineFromShipByDate !== undefined
      ? Boolean(opts.autoSetDeadlineFromShipByDate)
      : Boolean(cfg.autoSetDeadlineFromShipByDate);
  var daysBack = Math.min(15, Math.max(1, Number(opts.daysBack || cfg.syncDaysBack) || 7));

  var nowSec = Math.floor(Date.now() / 1000);
  var timeFrom =
    !opts.fullSync && !opts.daysBack && syncState.lastSyncTimeSec > 0
      ? Math.max(nowSec - 15 * 24 * 60 * 60 + 60, syncState.lastSyncTimeSec - 300)
      : nowSec - daysBack * 24 * 60 * 60;

  var fetched = await ZcpShopeeGatewayService.fetchOrdersWithEscrow({
    timeRangeField: 'update_time',
    timeFrom: timeFrom,
    timeTo: nowSec,
    pageSize: 50,
    maxPages: 5,
    includeEscrow: true
  });

  var orders = Array.isArray(fetched && fetched.orders) ? fetched.orders : [];
  var escrowMap = (fetched && fetched.escrowMap) || {};
  var stats = {
    createdCount: 0,
    updatedCount: 0,
    skippedCount: 0,
    mastersCreated: 0,
    templatesCreated: 0,
    totalFetched: orders.length,
    syncedAt: new Date().toISOString()
  };

  var orderSns = orders
    .map(function (o) {
      return o && o.order_sn ? String(o.order_sn).trim() : '';
    })
    .filter(Boolean);

  var existingMap = await ZcpPesananService.findPesananByShopeeSns(orderSns);
  var loadedMasters = await Promise.all([
    ZcpMasterService.fetchProduk(),
    ZcpMasterService.fetchExpedisi(),
    ZcpMasterService.fetchAsalPesanan(),
    ZcpMasterService.fetchStatusShopee()
  ]);

  var masterCache = {
    produkList: loadedMasters[0],
    expedisiList: loadedMasters[1],
    asalList: loadedMasters[2],
    statusShopeeList: loadedMasters[3]
  };

  var asalShopee = orders.length ? await resolveOrCreateAsalShopee(masterCache, stats) : null;

  for (var j = 0; j < orders.length; j++) {
    var order = orders[j];
    if (!order || !order.order_sn) continue;
    var sn = String(order.order_sn).trim();
    var existing = existingMap[sn] || null;
    var orderStatus = String(order.order_status || '').toUpperCase();

    if (!existing && !includeUnpaid && orderStatus === 'UNPAID') {
      stats.skippedCount += 1;
      continue;
    }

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

      cleanItems.push({
        itemId: 'item_' + (m + 1),
        produkId: prod.id,
        namaProduk: prod.namaProduk,
        kategoriId: prod.kategoriId || '',
        namaKategori: prod.namaKategori || '',
        templateSisiId: tpl.id,
        namaTemplateSisi: tpl.namaTemplate,
        namaSisi: tpl.sisiList.slice(),
        sisiGroupings: [],
        jumlahProduk: qty,
        hppPerPcs: hppVal,
        shopeeItemId: rItem.item_id ? String(rItem.item_id) : '',
        shopeeModelId: rItem.model_id ? String(rItem.model_id) : '',
        shopeeModelName: rItem.model_name ? String(rItem.model_name) : ''
      });
    }

    if (!cleanItems.length) {
      stats.skippedCount += 1;
      continue;
    }

    var statusMaster = await resolveOrCreateStatusShopee(orderStatus, masterCache, stats);
    var expedisiMaster = await resolveOrCreateExpedisi(order.shipping_carrier, masterCache, stats);
    var existingBiaya =
      existing &&
      existing.profitSummary &&
      typeof existing.profitSummary.biayaTambahan === 'number'
        ? existing.profitSummary.biayaTambahan
        : 0;

    var calc = calculateShopeeFinancialAndProfit(
      order,
      escrowMap[sn] || null,
      cleanItems,
      existingBiaya
    );

    if (existing) {
      var patchObj = {
        statusShopeeId: statusMaster.id,
        namaStatusShopee: statusMaster.namaStatus,
        shopeeOrderStatus: orderStatus,
        shopeeUpdateTime: Number(order.update_time) || nowSec,
        shopeeFinancial: calc.shopeeFinancial,
        profitSummary: calc.profitSummary,
        shopeeSyncedAt: new Date().toISOString()
      };
      if (!existing.expedisiId || !existing.namaExpedisi) {
        patchObj.expedisiId = expedisiMaster.id;
        patchObj.namaExpedisi = expedisiMaster.namaExpedisi;
      }
      await ZcpPesananService.updatePesananShopeeFields(existing.id, patchObj);
      stats.updatedCount += 1;
    } else {
      var buyerName = cleanMasterName(
        order.buyer_username ||
          (order.recipient_address && order.recipient_address.name) ||
          'Pembeli Shopee',
        150
      );
      var deadlineYmd =
        autoSetDeadline && order.ship_by_date ? formatYmdJakarta(order.ship_by_date) : '';

      await ZcpPesananService.createPesananFromShopee({
        namaPemesan: buyerName,
        asalPesananId: asalShopee.id,
        namaAsalPesanan: asalShopee.namaAsal,
        produkItems: cleanItems,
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
        shopeeFinancial: calc.shopeeFinancial,
        profitSummary: calc.profitSummary
      });
      stats.createdCount += 1;
    }
  }

  var summaryText =
    'Selesai: ' +
    stats.createdCount +
    ' baru, ' +
    stats.updatedCount +
    ' diperbarui' +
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
  matchMasterProduk: matchMasterProduk,
  matchTemplateSisi: matchTemplateSisi,
  calculateShopeeFinancialAndProfit: calculateShopeeFinancialAndProfit,
  recalculateOrderProfitFromMasters: recalculateOrderProfitFromMasters,

  syncShopeeOrders: async function (options) {
    if (activeSyncPromise) {
      return activeSyncPromise;
    }
    var opts = options || {};
    activeSyncPromise = (async function () {
      var res = null;
      try {
        if (opts.preferServerSync !== false) {
          try {
            res = await ZcpShopeeGatewayService.syncNowOnServer({
              source: opts.source || 'web_manual',
              fullSync: Boolean(opts.fullSync),
              daysBack: opts.daysBack,
              includeUnpaid: opts.includeUnpaid,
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
              ', Update: ' +
              (res.updatedCount || 0) +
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
