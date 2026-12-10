/**
 * Service Firestore untuk Manajemen Pesanan, Kontribusi, & Status Operasional
 */
import { ZcpFirebase, firebase } from '../firebase-config.js';
import { ZcpActivityLogService } from './activityLogService.js';
import { ZcpMasterService } from './masterService.js';

var PESANAN_COLLECTION = 'pesanan';
var latestPesananMap = {};

function getDbOrThrow() {
  var db = ZcpFirebase && ZcpFirebase.getDb();
  if (!db) {
    throw new Error('Firebase belum dikonfigurasi. Lengkapi src/firebase-config.js terlebih dahulu.');
  }
  return db;
}

function formatDate(timestamp) {
  if (ZcpMasterService && typeof ZcpMasterService.formatDate === 'function') {
    return ZcpMasterService.formatDate(timestamp);
  }
  if (!timestamp) return 'Baru saja';
  if (typeof timestamp.toDate === 'function') {
    return timestamp.toDate().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }
  return '-';
}

function formatFileSize(bytes) {
  var size = Number(bytes) || 0;
  if (size < 1024) return size + ' B';
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB';
  return (size / (1024 * 1024)).toFixed(2) + ' MB';
}

function getDaysUntilDeadline(ymd) {
  var raw = ymd ? String(ymd).trim() : '';
  if (!raw) return null;

  var parts = raw.split('-');
  if (parts.length !== 3) return null;
  var deadlineDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (isNaN(deadlineDate.getTime())) return null;

  var now = new Date();
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((deadlineDate.getTime() - today.getTime()) / 86400000);
}

function formatDateString(ymd) {
  var raw = ymd ? String(ymd).trim() : '';
  if (!raw) return '-';
  var parts = raw.split('-');
  if (parts.length !== 3) return raw;
  var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (isNaN(date.getTime())) return raw;
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function getDeadlineStatus(order) {
  if (order && order.statusSelesai) return 'done';
  var diffDays = getDaysUntilDeadline(order && order.tanggalDeadline);
  if (diffDays === null) return 'unscheduled';
  if (diffDays < 0) return 'overdue';
  if (diffDays <= 3) return 'soon';
  return 'normal';
}

function buildInitialSisiProgress(namaSisi, existingProgress) {
  var map = {};
  var prev = existingProgress && typeof existingProgress === 'object' ? existingProgress : {};
  for (var i = 0; i < namaSisi.length; i++) {
    var side = namaSisi[i];
    map[side] = Number(prev[side]) || 0;
  }
  return map;
}

function cleanStringArray(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .map(function (s) {
      return String(s || '').trim();
    })
    .filter(Boolean);
}

function getOrderProdukItems(order) {
  if (!order || typeof order !== 'object') return [];
  if (Array.isArray(order.produkItems) && order.produkItems.length > 0) {
    return order.produkItems.map(function (it, idx) {
      var sides = cleanStringArray(it && it.namaSisi);
      return {
        itemId: String((it && it.itemId) || 'item_' + (idx + 1)).trim(),
        produkId: String((it && it.produkId) || '').trim(),
        namaProduk: String((it && it.namaProduk) || '').trim(),
        kategoriId: String((it && it.kategoriId) || '').trim(),
        namaKategori: String((it && it.namaKategori) || '').trim(),
        templateSisiId: String((it && it.templateSisiId) || '').trim(),
        namaTemplateSisi: String((it && it.namaTemplateSisi) || '').trim(),
        namaSisi: sides,
        sisiGroupings: normalizeGroupingsForOrder(it && it.sisiGroupings, sides),
        jumlahProduk: Math.max(0, parseInt(it && it.jumlahProduk, 10) || 0),
        hppPerPcs:
          it && it.hppPerPcs !== undefined && it.hppPerPcs !== null
            ? Math.max(0, Number(it.hppPerPcs) || 0)
            : 0,
        shopeeItemId: String((it && it.shopeeItemId) || '').trim(),
        shopeeModelId: String((it && it.shopeeModelId) || '').trim(),
        shopeeModelName: String((it && it.shopeeModelName) || '').trim()
      };
    });
  }
  var legacyName = String(order.namaProduk || '').trim();
  var legacySides = cleanStringArray(order.namaSisi);
  var legacyQty = Math.max(0, parseInt(order.jumlahProduk, 10) || 0);
  if (!legacyName && !legacySides.length && !legacyQty) return [];
  return [
    {
      itemId: 'item_1',
      produkId: String(order.produkId || '').trim(),
      namaProduk: legacyName,
      kategoriId: String(order.kategoriId || '').trim(),
      namaKategori: String(order.namaKategori || '').trim(),
      templateSisiId: String(order.templateSisiId || '').trim(),
      namaTemplateSisi: String(order.namaTemplateSisi || '').trim(),
      namaSisi: legacySides,
      sisiGroupings: normalizeGroupingsForOrder(order.sisiGroupings, legacySides),
      jumlahProduk: legacyQty
    }
  ];
}

function countProductNameOccurrences(items) {
  var counts = {};
  (items || []).forEach(function (it) {
    var k = String((it && it.namaProduk) || '').trim().toLowerCase();
    if (k) counts[k] = (counts[k] || 0) + 1;
  });
  return counts;
}

function getItemDisplayPrefix(items, item, itemIdx, nameCounts) {
  var name = String((item && item.namaProduk) || '').trim() || 'Produk #' + (itemIdx + 1);
  var key = name.toLowerCase();
  var counts = nameCounts || countProductNameOccurrences(items);
  if ((counts[key] || 0) > 1) {
    return name + ' #' + (itemIdx + 1);
  }
  return name;
}

function getItemSideProgressKey(order, item, itemIdx, sideName) {
  var side = String(sideName || '').trim();
  if (!side) return '';
  var items = Array.isArray(order) ? order : getOrderProdukItems(order);
  if (items.length <= 1) return side;
  var prefix = getItemDisplayPrefix(items, item, itemIdx);
  return prefix + ' — ' + side;
}

function getOrderSideTargets(order) {
  var items = getOrderProdukItems(order);
  var counts = countProductNameOccurrences(items);
  var targets = [];
  items.forEach(function (item, idx) {
    var prefix = items.length > 1 ? getItemDisplayPrefix(items, item, idx, counts) : '';
    (item.namaSisi || []).forEach(function (sideName) {
      var key = items.length <= 1 ? sideName : prefix + ' — ' + sideName;
      targets.push({
        itemId: item.itemId || 'item_' + (idx + 1),
        itemIdx: idx,
        produkId: item.produkId,
        namaProduk: item.namaProduk,
        namaTemplateSisi: item.namaTemplateSisi,
        sideName: sideName,
        progressKey: key,
        targetQty: Number(item.jumlahProduk) || 0
      });
    });
  });
  return targets;
}

function getOrderTotalQty(order) {
  var items = getOrderProdukItems(order);
  if (items.length > 0) {
    return items.reduce(function (sum, it) {
      return sum + (Number(it.jumlahProduk) || 0);
    }, 0);
  }
  return Math.max(0, Number(order && order.jumlahProduk) || 0);
}

function getOrderTotalSisi(order) {
  var items = getOrderProdukItems(order);
  if (items.length > 0) {
    return items.reduce(function (sum, it) {
      return sum + (Number(it.jumlahProduk) || 0) * (Array.isArray(it.namaSisi) ? it.namaSisi.length : 0);
    }, 0);
  }
  var sidesCount = Array.isArray(order && order.namaSisi) ? order.namaSisi.length : 0;
  return (Number(order && order.jumlahProduk) || 0) * sidesCount;
}

function getKontribusiEntrySisi(order, entry) {
  if (!entry) return 0;
  var items = getOrderProdukItems(order);
  if (items.length <= 1) {
    var singleSides =
      items.length === 1 && Array.isArray(items[0].namaSisi)
        ? items[0].namaSisi.length
        : Array.isArray(order && order.namaSisi)
          ? order.namaSisi.length
          : 0;
    return Math.max(0, parseInt(entry.qty, 10) || 0) * singleSides;
  }

  if (entry.itemQtys && typeof entry.itemQtys === 'object') {
    var hasAnyKey = Object.keys(entry.itemQtys).length > 0;
    if (hasAnyKey) {
      var totalFromMap = 0;
      items.forEach(function (it, idx) {
        var k = it.itemId || 'item_' + (idx + 1);
        var q = Math.max(0, parseInt(entry.itemQtys[k], 10) || 0);
        totalFromMap += q * (Array.isArray(it.namaSisi) ? it.namaSisi.length : 0);
      });
      return totalFromMap;
    }
  }

  if (typeof entry.sisi === 'number' && isFinite(entry.sisi) && entry.sisi >= 0) {
    return Math.round(entry.sisi);
  }

  var totalQty = Math.max(1, getOrderTotalQty(order));
  var totalSisi = getOrderTotalSisi(order);
  return Math.round((Math.max(0, parseInt(entry.qty, 10) || 0) * totalSisi) / totalQty);
}

function getOrderProductsSummary(order, withQty) {
  var items = getOrderProdukItems(order);
  if (!items.length) return (order && order.namaProduk) || '-';
  return items
    .map(function (it) {
      return withQty ? it.namaProduk + ' (' + it.jumlahProduk + ' pcs)' : it.namaProduk;
    })
    .join(', ');
}

function normalizeGroupingsForOrder(rawGroupings, validSides) {
  if (!Array.isArray(rawGroupings)) return [];
  var validSet = {};
  (validSides || []).forEach(function (s) {
    validSet[String(s).toLowerCase()] = String(s);
  });
  var result = [];
  rawGroupings.forEach(function (g, idx) {
    if (!g || typeof g !== 'object') return;
    var gName = String(g.namaGrouping || '').trim();
    var sides = Array.isArray(g.sisi)
      ? g.sisi
          .map(function (s) {
            return validSet[String(s || '').trim().toLowerCase()] || '';
          })
          .filter(Boolean)
      : [];
    if (!gName || !sides.length) return;
    result.push({
      id: String(g.id || '').trim() || 'grp_' + (idx + 1),
      namaGrouping: gName,
      sisi: sides
    });
  });
  return result;
}

function normalizeItemQtysMap(rawMap) {
  if (!rawMap || typeof rawMap !== 'object') return null;
  var out = {};
  var hasKeys = false;
  Object.keys(rawMap).forEach(function (k) {
    var cleanKey = String(k || '').trim();
    var q = Math.max(0, parseInt(rawMap[k], 10) || 0);
    if (cleanKey && q > 0) {
      out[cleanKey] = q;
      hasKeys = true;
    }
  });
  return hasKeys ? out : null;
}

function normalizeKontribusiList(rawList, orderMeta) {
  if (!Array.isArray(rawList)) return [];
  var seen = {};
  var out = [];
  for (var i = 0; i < rawList.length; i++) {
    var item = rawList[i] || {};
    var uid = String(item.uid || '').trim();
    var itemQtys = normalizeItemQtysMap(item.itemQtys);
    var qty = parseInt(item.qty, 10) || 0;
    if (itemQtys) {
      qty = Object.keys(itemQtys).reduce(function (sum, k) {
        return sum + (Number(itemQtys[k]) || 0);
      }, 0);
    }
    if (!uid || qty <= 0) continue;
    if (seen[uid]) continue;
    seen[uid] = true;
    var entry = {
      uid: uid,
      nama: String(item.nama || item.email || 'Karyawan').trim(),
      role: String(item.role || 'karyawan').trim(),
      qty: qty
    };
    if (itemQtys) {
      entry.itemQtys = itemQtys;
    }
    if (orderMeta) {
      entry.sisi = getKontribusiEntrySisi(orderMeta, entry);
    } else if (typeof item.sisi === 'number' && isFinite(item.sisi) && item.sisi >= 0) {
      entry.sisi = Math.round(item.sisi);
    }
    out.push(entry);
  }
  return out;
}

function validateOrderPayload(payload) {
  var namaPemesan = (payload.namaPemesan || '').trim();
  var namaExpedisi = (payload.namaExpedisi || '').trim();
  var namaAsalPesanan = (payload.namaAsalPesanan || '').trim();

  if (!namaPemesan) {
    throw new Error('Nama pemesan wajib diisi.');
  }

  var rawItems =
    Array.isArray(payload.produkItems) && payload.produkItems.length > 0
      ? payload.produkItems
      : [
          {
            itemId: 'item_1',
            produkId: payload.produkId || '',
            namaProduk: payload.namaProduk || '',
            kategoriId: payload.kategoriId || '',
            namaKategori: payload.namaKategori || '',
            templateSisiId: payload.templateSisiId || '',
            namaTemplateSisi: payload.namaTemplateSisi || '',
            namaSisi: payload.namaSisi,
            sisiGroupings: payload.sisiGroupings,
            jumlahProduk: payload.jumlahProduk
          }
        ];

  var usedItemIds = {};
  var cleanItems = rawItems.map(function (it, idx) {
    var item = it && typeof it === 'object' ? it : {};
    var pName = String(item.namaProduk || '').trim();
    var sides = cleanStringArray(item.namaSisi);
    var qty = parseInt(item.jumlahProduk, 10);
    var prefix = rawItems.length > 1 ? 'Produk #' + (idx + 1) + ': ' : '';

    if (!pName) {
      throw new Error(prefix + 'Produk wajib dipilih.');
    }
    if (!sides.length) {
      throw new Error(prefix + 'Pilih template sisi terlebih dahulu.');
    }
    if (!qty || qty < 1) {
      throw new Error(prefix + 'Jumlah produk minimal 1 pcs.');
    }

    var rawId = String(item.itemId || '').trim() || 'item_' + (idx + 1);
    var itemId = rawId;
    var suffix = 2;
    while (usedItemIds[itemId]) {
      itemId = rawId + '_' + suffix;
      suffix += 1;
    }
    usedItemIds[itemId] = true;

    return {
      itemId: itemId,
      produkId: String(item.produkId || '').trim(),
      namaProduk: pName,
      kategoriId: String(item.kategoriId || '').trim(),
      namaKategori: String(item.namaKategori || '').trim(),
      templateSisiId: String(item.templateSisiId || '').trim(),
      namaTemplateSisi: String(item.namaTemplateSisi || '').trim(),
      namaSisi: sides,
      sisiGroupings: normalizeGroupingsForOrder(item.sisiGroupings, sides),
      jumlahProduk: qty,
      hppPerPcs:
        item.hppPerPcs !== undefined && item.hppPerPcs !== null
          ? Math.max(0, Number(item.hppPerPcs) || 0)
          : 0,
      shopeeItemId: String(item.shopeeItemId || '').trim(),
      shopeeModelId: String(item.shopeeModelId || '').trim(),
      shopeeModelName: String(item.shopeeModelName || '').trim()
    };
  });

  if (!namaExpedisi) {
    throw new Error('Expedisi wajib dipilih.');
  }

  var firstItem = cleanItems[0];
  var totalQty = cleanItems.reduce(function (sum, it) {
    return sum + it.jumlahProduk;
  }, 0);

  var progressTargets = getOrderSideTargets(cleanItems);
  var flattenedNamaSisi = progressTargets.map(function (t) {
    return t.progressKey;
  });

  var uniqueKategoriNames = [];
  var seenKat = {};
  cleanItems.forEach(function (it) {
    if (it.namaKategori && !seenKat[it.namaKategori]) {
      seenKat[it.namaKategori] = true;
      uniqueKategoriNames.push(it.namaKategori);
    }
  });

  var uniqueProdukNames = cleanItems.map(function (it) {
    return it.namaProduk;
  });
  var summaryProdukName =
    cleanItems.length === 1 ? firstItem.namaProduk : uniqueProdukNames.join(' + ');

  var uniqueTemplateNames = [];
  var seenTpl = {};
  cleanItems.forEach(function (it) {
    if (it.namaTemplateSisi && !seenTpl[it.namaTemplateSisi]) {
      seenTpl[it.namaTemplateSisi] = true;
      uniqueTemplateNames.push(it.namaTemplateSisi);
    }
  });

  return {
    namaPemesan: namaPemesan,
    asalPesananId: String(payload.asalPesananId || '').trim(),
    namaAsalPesanan: namaAsalPesanan,
    produkItems: cleanItems,
    produkId: firstItem.produkId,
    namaProduk: summaryProdukName,
    kategoriId: firstItem.kategoriId,
    namaKategori: uniqueKategoriNames.join(', '),
    templateSisiId: cleanItems.length === 1 ? firstItem.templateSisiId : '',
    namaTemplateSisi:
      cleanItems.length === 1 ? firstItem.namaTemplateSisi : uniqueTemplateNames.join(', '),
    namaSisi: flattenedNamaSisi,
    sisiGroupings: cleanItems.length === 1 ? firstItem.sisiGroupings : [],
    jumlahProduk: totalQty,
    fileDesigns: Array.isArray(payload.fileDesigns) ? payload.fileDesigns : [],
    expedisiId: payload.expedisiId || '',
    namaExpedisi: namaExpedisi,
    statusShopeeId: String(payload.statusShopeeId || '').trim(),
    namaStatusShopee: String(payload.namaStatusShopee || '').trim(),
    catatan: (payload.catatan || '').trim(),
    anggapSablonSelesai: Boolean(payload.anggapSablonSelesai)
  };
}

function mapPesananDoc(doc) {
  var data = doc.data() || {};
  var baseOrderForNorm = {
    produkItems: data.produkItems,
    produkId: data.produkId,
    namaProduk: data.namaProduk,
    kategoriId: data.kategoriId,
    namaKategori: data.namaKategori,
    templateSisiId: data.templateSisiId,
    namaTemplateSisi: data.namaTemplateSisi,
    namaSisi: data.namaSisi,
    sisiGroupings: data.sisiGroupings,
    jumlahProduk: data.jumlahProduk
  };
  var produkItems = getOrderProdukItems(baseOrderForNorm);
  var kontribusi = normalizeKontribusiList(data.kontribusi, baseOrderForNorm);
  var kontribusiUids = kontribusi.map(function (k) {
    return k.uid;
  });
  var kontribusiTotal = kontribusi.reduce(function (sum, k) {
    return sum + (Number(k.qty) || 0);
  }, 0);
  var namaSisi = Array.isArray(data.namaSisi) ? data.namaSisi : [];
  var totalQty =
    produkItems.length > 1
      ? getOrderTotalQty({ produkItems: produkItems })
      : Number(data.jumlahProduk) || 0;
  return {
    id: doc.id,
    namaPemesan: data.namaPemesan || '',
    asalPesananId: data.asalPesananId || '',
    namaAsalPesanan: data.namaAsalPesanan || '',
    produkItems: produkItems,
    produkId: data.produkId || '',
    namaProduk: data.namaProduk || '',
    kategoriId: data.kategoriId || '',
    namaKategori: data.namaKategori || '',
    templateSisiId: data.templateSisiId || '',
    namaTemplateSisi: data.namaTemplateSisi || '',
    namaSisi: namaSisi,
    sisiGroupings: normalizeGroupingsForOrder(data.sisiGroupings, namaSisi),
    jumlahProduk: totalQty,
    sisiProgress:
      data.sisiProgress && typeof data.sisiProgress === 'object' ? data.sisiProgress : {},
    fileDesigns: Array.isArray(data.fileDesigns) ? data.fileDesigns : [],
    expedisiId: data.expedisiId || '',
    namaExpedisi: data.namaExpedisi || '',
    statusShopeeId: data.statusShopeeId || '',
    namaStatusShopee: data.namaStatusShopee || '',
    catatan: data.catatan || '',
    anggapSablonSelesai: Boolean(data.anggapSablonSelesai),
    tanggalMulai: data.tanggalMulai || '',
    tanggalDeadline: data.tanggalDeadline || '',
    statusSelesai: Boolean(data.statusSelesai),
    completedAt: data.completedAt || null,
    completedByUid: data.completedByUid || '',
    completedByName: data.completedByName || '',
    kontribusi: kontribusi,
    kontribusiUids: Array.isArray(data.kontribusiUids) ? data.kontribusiUids : kontribusiUids,
    kontribusiTotal:
      typeof data.kontribusiTotal === 'number' ? data.kontribusiTotal : kontribusiTotal,
    sourceType: data.sourceType || (data.shopeeOrderSn ? 'shopee' : 'manual'),
    shopeeOrderSn: data.shopeeOrderSn || '',
    shopeeOrderStatus: data.shopeeOrderStatus || '',
    shopeeCreateTime: Number(data.shopeeCreateTime) || 0,
    shopeeUpdateTime: Number(data.shopeeUpdateTime) || 0,
    shopeeShipByDate: Number(data.shopeeShipByDate) || 0,
    shopeeBuyerUsername: data.shopeeBuyerUsername || '',
    shopeeFinancial: data.shopeeFinancial || null,
    profitSummary: data.profitSummary || null,
    shopeeSyncedAt: data.shopeeSyncedAt || null,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null
  };
}

function getTimestampMs(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.toDate === 'function') return ts.toDate().getTime();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  if (ts instanceof Date) return ts.getTime();
  var num = Number(ts);
  return isNaN(num) ? 0 : num;
}

function sortOrdersByCreatedAt(list, direction) {
  var dir = direction === 'oldest' ? 'oldest' : 'newest';
  return (Array.isArray(list) ? list : []).slice().sort(function (a, b) {
    var diff = getTimestampMs(a && a.createdAt) - getTimestampMs(b && b.createdAt);
    return dir === 'oldest' ? diff : -diff;
  });
}

function sortOrdersNewestFirst(list) {
  return sortOrdersByCreatedAt(list, 'newest');
}

export const ZcpPesananService = {
  formatDate: formatDate,
  formatDateString: formatDateString,
  formatFileSize: formatFileSize,
  getTimestampMs: getTimestampMs,
  sortOrdersByCreatedAt: sortOrdersByCreatedAt,
  sortOrdersNewestFirst: sortOrdersNewestFirst,
  getDaysUntilDeadline: getDaysUntilDeadline,
  getDeadlineStatus: getDeadlineStatus,
  normalizeKontribusiList: normalizeKontribusiList,
  getOrderProdukItems: getOrderProdukItems,
  getItemSideProgressKey: getItemSideProgressKey,
  getOrderSideTargets: getOrderSideTargets,
  getOrderTotalQty: getOrderTotalQty,
  getOrderTotalSisi: getOrderTotalSisi,
  getKontribusiEntrySisi: getKontribusiEntrySisi,
  getOrderProductsSummary: getOrderProductsSummary,

  getCachedPesanan: function (id) {
    return latestPesananMap[id] || null;
  },

  fetchRecentPesanan: async function (limitCount) {
    var db = getDbOrThrow();
    var limit = Number(limitCount) > 0 ? Number(limitCount) : 6;
    var snapshot = await db
      .collection(PESANAN_COLLECTION)
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get();
    var nextMap = {};
    var list = snapshot.docs.map(function (doc) {
      var obj = mapPesananDoc(doc);
      nextMap[doc.id] = obj;
      return obj;
    });
    latestPesananMap = Object.assign({}, latestPesananMap, nextMap);
    return list;
  },

  subscribePesanan: function (onData, onError, limitCount, options) {
    var db = getDbOrThrow();
    var limit = Number(limitCount) > 0 ? Number(limitCount) : 10;
    var opts = options && typeof options === 'object' ? options : {};
    var hasStatusFilter = typeof opts.statusSelesai === 'boolean';
    var activeUnsub = null;
    var cancelled = false;

    function attach(useStatusFilter) {
      var q = db.collection(PESANAN_COLLECTION);
      if (useStatusFilter && hasStatusFilter) {
        q = q.where('statusSelesai', '==', opts.statusSelesai);
      }
      q = q.orderBy('createdAt', 'desc').limit(limit);
      activeUnsub = q.onSnapshot(
        function (snapshot) {
          if (cancelled) return;
          var nextMap = {};
          var list = snapshot.docs.map(function (doc) {
            var obj = mapPesananDoc(doc);
            nextMap[doc.id] = obj;
            return obj;
          });
          if (hasStatusFilter) {
            list = list.filter(function (o) {
              return o.statusSelesai === opts.statusSelesai;
            });
          }
          latestPesananMap = nextMap;
          onData(list, snapshot.docs.length >= limit);
        },
        function (error) {
          if (cancelled) return;
          var code = error && error.code ? String(error.code) : '';
          if (useStatusFilter && hasStatusFilter && code === 'failed-precondition') {
            if (typeof activeUnsub === 'function') {
              activeUnsub();
            }
            attach(false);
            return;
          }
          if (typeof onError === 'function') {
            onError(error);
          }
        }
      );
    }

    attach(hasStatusFilter);

    return function () {
      cancelled = true;
      if (typeof activeUnsub === 'function') {
        activeUnsub();
        activeUnsub = null;
      }
    };
  },

  addPesanan: async function (payload) {
    var db = getDbOrThrow();
    var clean = validateOrderPayload(payload);
    var sisiProgress = buildInitialSisiProgress(clean.namaSisi, null);

    var res = await db.collection(PESANAN_COLLECTION).add({
      namaPemesan: clean.namaPemesan,
      asalPesananId: clean.asalPesananId,
      namaAsalPesanan: clean.namaAsalPesanan,
      produkItems: clean.produkItems,
      produkId: clean.produkId,
      namaProduk: clean.namaProduk,
      kategoriId: clean.kategoriId,
      namaKategori: clean.namaKategori,
      templateSisiId: clean.templateSisiId,
      namaTemplateSisi: clean.namaTemplateSisi,
      namaSisi: clean.namaSisi,
      sisiGroupings: clean.sisiGroupings,
      jumlahProduk: clean.jumlahProduk,
      sisiProgress: sisiProgress,
      fileDesigns: clean.fileDesigns,
      expedisiId: clean.expedisiId,
      namaExpedisi: clean.namaExpedisi,
      statusShopeeId: clean.statusShopeeId,
      namaStatusShopee: clean.namaStatusShopee,
      catatan: clean.catatan,
      anggapSablonSelesai: clean.anggapSablonSelesai,
      tanggalMulai: '',
      tanggalDeadline: '',
      statusSelesai: false,
      completedAt: null,
      completedByUid: '',
      completedByName: '',
      kontribusi: [],
      kontribusiUids: [],
      kontribusiTotal: 0,
      createdAt: ZcpFirebase.serverTimestamp(),
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'CREATE',
        module: 'Pesanan',
        targetName: clean.namaPemesan,
        details:
          getOrderProductsSummary({ produkItems: clean.produkItems }, true) +
          ' • Total ' +
          clean.jumlahProduk +
          ' pcs • Asal: ' +
          (clean.namaAsalPesanan || '-')
      });
    }
    return res;
  },

  updatePesanan: async function (id, payload, existingProgress) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID pesanan tidak valid.');
    }
    var clean = validateOrderPayload(payload);
    var sisiProgress = buildInitialSisiProgress(clean.namaSisi, existingProgress);

    await db.collection(PESANAN_COLLECTION).doc(id).update({
      namaPemesan: clean.namaPemesan,
      asalPesananId: clean.asalPesananId,
      namaAsalPesanan: clean.namaAsalPesanan,
      produkItems: clean.produkItems,
      produkId: clean.produkId,
      namaProduk: clean.namaProduk,
      kategoriId: clean.kategoriId,
      namaKategori: clean.namaKategori,
      templateSisiId: clean.templateSisiId,
      namaTemplateSisi: clean.namaTemplateSisi,
      namaSisi: clean.namaSisi,
      sisiGroupings: clean.sisiGroupings,
      jumlahProduk: clean.jumlahProduk,
      sisiProgress: sisiProgress,
      fileDesigns: clean.fileDesigns,
      expedisiId: clean.expedisiId,
      namaExpedisi: clean.namaExpedisi,
      statusShopeeId: clean.statusShopeeId,
      namaStatusShopee: clean.namaStatusShopee,
      catatan: clean.catatan,
      anggapSablonSelesai: clean.anggapSablonSelesai,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Pesanan',
        targetName: clean.namaPemesan,
        details:
          getOrderProductsSummary({ produkItems: clean.produkItems }, true) +
          ' • Total ' +
          clean.jumlahProduk +
          ' pcs • Asal: ' +
          (clean.namaAsalPesanan || '-') +
          ' • Expedisi: ' +
          clean.namaExpedisi
      });
    }
  },

  deletePesanan: async function (id, targetName) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID pesanan tidak valid.');
    }
    await db.collection(PESANAN_COLLECTION).doc(id).delete();

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'DELETE',
        module: 'Pesanan',
        targetName: targetName || id,
        details: 'Menghapus pesanan'
      });
    }
  },

  updateJadwal: async function (id, jadwal, targetName) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID pesanan tidak valid.');
    }
    var mulai = (jadwal && jadwal.tanggalMulai ? String(jadwal.tanggalMulai) : '').trim();
    var deadline = (jadwal && jadwal.tanggalDeadline ? String(jadwal.tanggalDeadline) : '').trim();
    if (mulai && deadline && deadline < mulai) {
      throw new Error('Tanggal deadline tidak boleh lebih awal dari tanggal mulai.');
    }

    await db.collection(PESANAN_COLLECTION).doc(id).update({
      tanggalMulai: mulai,
      tanggalDeadline: deadline,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Operasional',
        targetName: targetName || id,
        details:
          'Jadwal diubah (Mulai: ' + (mulai || '-') + ', Deadline: ' + (deadline || '-') + ')'
      });
    }
  },

  bulkUpdateJadwal: async function (ids, jadwal) {
    var db = getDbOrThrow();
    if (!Array.isArray(ids) || !ids.length) {
      throw new Error('Pilih minimal 1 pesanan untuk bulk update.');
    }

    var mulai = (jadwal && jadwal.tanggalMulai ? String(jadwal.tanggalMulai) : '').trim();
    var deadline = (jadwal && jadwal.tanggalDeadline ? String(jadwal.tanggalDeadline) : '').trim();

    if (!mulai && !deadline) {
      throw new Error('Isi minimal satu tanggal (Mulai atau Deadline).');
    }
    if (mulai && deadline && deadline < mulai) {
      throw new Error('Tanggal deadline tidak boleh lebih awal dari tanggal mulai.');
    }

    var batch = db.batch();
    var ts = ZcpFirebase.serverTimestamp();
    var updateData = { updatedAt: ts };
    if (mulai) updateData.tanggalMulai = mulai;
    if (deadline) updateData.tanggalDeadline = deadline;

    for (var i = 0; i < ids.length; i++) {
      var ref = db.collection(PESANAN_COLLECTION).doc(ids[i]);
      batch.update(ref, updateData);
    }
    await batch.commit();

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'BULK_UPDATE',
        module: 'Operasional',
        targetName: ids.length + ' pesanan',
        details:
          'Bulk update jadwal (Mulai: ' +
          (mulai || 'tidak diubah') +
          ', Deadline: ' +
          (deadline || 'tidak diubah') +
          ')'
      });
    }
  },

  updateKontribusi: async function (id, rawEntries, orderMeta) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID pesanan tidak valid.');
    }
    var maxQty = getOrderTotalQty(orderMeta) || (Number(orderMeta && orderMeta.jumlahProduk) || 0);
    if (maxQty < 1) {
      throw new Error('Jumlah produk pesanan tidak valid.');
    }
    if (orderMeta && orderMeta.statusSelesai) {
      throw new Error(
        'Kontribusi pesanan yang sudah selesai hanya dapat diubah melalui Pengajuan Perubahan di menu Gaji.'
      );
    }

    var entries = normalizeKontribusiList(rawEntries, orderMeta);
    var orderItems = getOrderProdukItems(orderMeta);
    if (orderItems.length > 1) {
      for (var i = 0; i < orderItems.length; i++) {
        var oItem = orderItems[i];
        var itemSum = entries.reduce(function (sum, e) {
          return sum + (e.itemQtys && e.itemQtys[oItem.itemId] ? Number(e.itemQtys[oItem.itemId]) : 0);
        }, 0);
        if (itemSum > oItem.jumlahProduk) {
          throw new Error(
            'Total kontribusi untuk "' +
              oItem.namaProduk +
              '" (' +
              itemSum +
              ' pcs) melebihi target (' +
              oItem.jumlahProduk +
              ' pcs).'
          );
        }
      }
    }

    var total = entries.reduce(function (sum, e) {
      return sum + (Number(e.qty) || 0);
    }, 0);

    if (total > maxQty) {
      throw new Error(
        'Total kontribusi karyawan (' +
          total +
          ' pcs) melebihi jumlah pesanan (' +
          maxQty +
          ' pcs).'
      );
    }

    var uids = entries.map(function (e) {
      return e.uid;
    });

    await db.collection(PESANAN_COLLECTION).doc(id).update({
      kontribusi: entries,
      kontribusiUids: uids,
      kontribusiTotal: total,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      var label =
        orderMeta && orderMeta.namaPemesan
          ? orderMeta.namaPemesan + (orderMeta.namaProduk ? ' (' + orderMeta.namaProduk + ')' : '')
          : id;
      var summary = entries.length
        ? entries
            .map(function (e) {
              return e.nama + ': ' + e.qty;
            })
            .join(', ')
        : 'Kosong';
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Operasional',
        targetName: label,
        details: 'Atur kontribusi (' + total + '/' + maxQty + ' pcs): ' + summary
      });
    }

    return { kontribusi: entries, kontribusiUids: uids, kontribusiTotal: total };
  },

  toggleStatusSelesai: async function (id, statusSelesai, orderMeta) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID pesanan tidak valid.');
    }
    var done = Boolean(statusSelesai);
    var actor =
      (ZcpActivityLogService && ZcpActivityLogService.getCurrentActor()) || {};

    if (done) {
      var targetQty = Number(orderMeta && orderMeta.jumlahProduk) || 0;
      var totalKontribusi = Number(orderMeta && orderMeta.kontribusiTotal) || 0;
      if (totalKontribusi !== targetQty) {
        throw new Error(
          'Pesanan belum dapat ditandai selesai. Total kontribusi karyawan harus sama dengan jumlah pesanan (' +
            totalKontribusi +
            '/' +
            targetQty +
            ' pcs).'
        );
      }
    } else {
      if (actor.role !== 'superadmin') {
        throw new Error(
          'Hanya Superadmin yang dapat membatalkan pesanan yang sudah ditandai selesai.'
        );
      }
    }

    await db.collection(PESANAN_COLLECTION).doc(id).update({
      statusSelesai: done,
      completedAt: done ? ZcpFirebase.serverTimestamp() : null,
      completedByUid: done ? actor.uid || '' : '',
      completedByName: done ? actor.nama || actor.email || 'Admin' : '',
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      var label =
        orderMeta && orderMeta.namaPemesan
          ? orderMeta.namaPemesan + (orderMeta.namaProduk ? ' (' + orderMeta.namaProduk + ')' : '')
          : id;
      await ZcpActivityLogService.logActivity({
        action: done ? 'COMPLETE' : 'UNDO_COMPLETE',
        module: 'Operasional',
        targetName: label,
        details: done ? 'Menandai pesanan selesai' : 'Membatalkan status selesai pesanan (Superadmin)'
      });
    }
  },

  toggleAnggapSablonSelesai: async function (id, isDone, orderMeta) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID pesanan tidak valid.');
    }
    var nextVal = Boolean(isDone);
    await db.collection(PESANAN_COLLECTION).doc(id).update({
      anggapSablonSelesai: nextVal,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      var label =
        orderMeta && orderMeta.namaPemesan
          ? orderMeta.namaPemesan + (orderMeta.namaProduk ? ' (' + orderMeta.namaProduk + ')' : '')
          : id;
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Pesanan',
        targetName: label,
        details: nextVal
          ? 'Mengaktifkan status Anggap Semua Sablon Selesai (ON)'
          : 'Menonaktifkan status Anggap Semua Sablon Selesai (OFF)'
      });
    }
  },

  updateStatusShopee: async function (id, statusData, orderMeta) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID pesanan tidak valid.');
    }
    var statusShopeeId = String((statusData && statusData.statusShopeeId) || '').trim();
    var namaStatusShopee = String((statusData && statusData.namaStatusShopee) || '').trim();

    await db.collection(PESANAN_COLLECTION).doc(id).update({
      statusShopeeId: statusShopeeId,
      namaStatusShopee: namaStatusShopee,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      var label =
        orderMeta && orderMeta.namaPemesan
          ? orderMeta.namaPemesan + (orderMeta.namaProduk ? ' (' + orderMeta.namaProduk + ')' : '')
          : id;
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Pesanan',
        targetName: label,
        details:
          'Mengubah status pesanan Shopee menjadi ' + (namaStatusShopee || '(Kosong)')
      });
    }
  },

  bulkUpdateStatusShopee: async function (ids, statusData) {
    var db = getDbOrThrow();
    var actor =
      (ZcpActivityLogService && ZcpActivityLogService.getCurrentActor()) || {};
    if (actor.role !== 'superadmin') {
      throw new Error(
        'Hanya Superadmin yang dapat melakukan bulk ubah status pesanan Shopee.'
      );
    }
    if (!Array.isArray(ids) || !ids.length) {
      throw new Error('Pilih minimal 1 pesanan untuk bulk ubah status pesanan Shopee.');
    }

    var statusShopeeId = String((statusData && statusData.statusShopeeId) || '').trim();
    var namaStatusShopee = String((statusData && statusData.namaStatusShopee) || '').trim();
    var ts = ZcpFirebase.serverTimestamp();
    var CHUNK_SIZE = 400;

    for (var c = 0; c < ids.length; c += CHUNK_SIZE) {
      var chunk = ids.slice(c, c + CHUNK_SIZE);
      var batch = db.batch();
      for (var i = 0; i < chunk.length; i++) {
        var ref = db.collection(PESANAN_COLLECTION).doc(chunk[i]);
        batch.update(ref, {
          statusShopeeId: statusShopeeId,
          namaStatusShopee: namaStatusShopee,
          updatedAt: ts
        });
      }
      await batch.commit();
    }

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'BULK_UPDATE',
        module: 'Operasional',
        targetName: ids.length + ' pesanan',
        details:
          'Bulk ubah status pesanan Shopee menjadi ' + (namaStatusShopee || '(Kosong)')
      });
    }
  },

  findPesananByShopeeSns: async function (orderSns) {
    var db = getDbOrThrow();
    var cleanSns = [];
    var seen = {};
    (Array.isArray(orderSns) ? orderSns : []).forEach(function (sn) {
      var s = String(sn || '').trim();
      if (s && !seen[s]) {
        seen[s] = true;
        cleanSns.push(s);
      }
    });
    var result = {};
    if (!cleanSns.length) return result;

    for (var start = 0; start < cleanSns.length; start += 30) {
      var chunk = cleanSns.slice(start, start + 30);
      var snap = await db
        .collection(PESANAN_COLLECTION)
        .where('shopeeOrderSn', 'in', chunk)
        .get();
      snap.docs.forEach(function (doc) {
        var mapped = mapPesananDoc(doc);
        if (mapped.shopeeOrderSn) {
          result[mapped.shopeeOrderSn] = mapped;
        }
      });
    }
    return result;
  },

  createPesananFromShopee: async function (payload) {
    var db = getDbOrThrow();
    var clean = validateOrderPayload(payload);
    var sisiProgress = buildInitialSisiProgress(clean.namaSisi, null);
    var createTs =
      payload.shopeeCreateTime && Number(payload.shopeeCreateTime) > 0 && firebase && firebase.firestore && firebase.firestore.Timestamp
        ? firebase.firestore.Timestamp.fromMillis(Number(payload.shopeeCreateTime) * 1000)
        : ZcpFirebase.serverTimestamp();

    return await db.collection(PESANAN_COLLECTION).add({
      namaPemesan: clean.namaPemesan,
      asalPesananId: clean.asalPesananId,
      namaAsalPesanan: clean.namaAsalPesanan,
      produkItems: clean.produkItems,
      produkId: clean.produkId,
      namaProduk: clean.namaProduk,
      kategoriId: clean.kategoriId,
      namaKategori: clean.namaKategori,
      templateSisiId: clean.templateSisiId,
      namaTemplateSisi: clean.namaTemplateSisi,
      namaSisi: clean.namaSisi,
      sisiGroupings: clean.sisiGroupings,
      jumlahProduk: clean.jumlahProduk,
      sisiProgress: sisiProgress,
      fileDesigns: clean.fileDesigns,
      expedisiId: clean.expedisiId,
      namaExpedisi: clean.namaExpedisi,
      statusShopeeId: clean.statusShopeeId,
      namaStatusShopee: clean.namaStatusShopee,
      catatan: clean.catatan,
      anggapSablonSelesai: clean.anggapSablonSelesai,
      tanggalMulai: payload.tanggalMulai || '',
      tanggalDeadline: payload.tanggalDeadline || '',
      statusSelesai: false,
      completedAt: null,
      completedByUid: '',
      completedByName: '',
      kontribusi: [],
      kontribusiUids: [],
      kontribusiTotal: 0,
      sourceType: 'shopee',
      shopeeOrderSn: String(payload.shopeeOrderSn || '').trim(),
      shopeeOrderStatus: String(payload.shopeeOrderStatus || '').trim(),
      shopeeCreateTime: Number(payload.shopeeCreateTime) || 0,
      shopeeUpdateTime: Number(payload.shopeeUpdateTime) || 0,
      shopeeShipByDate: Number(payload.shopeeShipByDate) || 0,
      shopeeBuyerUsername: String(payload.shopeeBuyerUsername || '').trim(),
      shopeeFinancial: payload.shopeeFinancial || null,
      profitSummary: payload.profitSummary || null,
      shopeeSyncedAt: ZcpFirebase.serverTimestamp(),
      createdAt: createTs,
      updatedAt: ZcpFirebase.serverTimestamp()
    });
  },

  updatePesananShopeeFields: async function (id, patchData) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID pesanan tidak valid.');
    }
    var payload = Object.assign({}, patchData || {}, {
      updatedAt: ZcpFirebase.serverTimestamp()
    });
    await db.collection(PESANAN_COLLECTION).doc(id).update(payload);
  },

  updateOrderBiayaTambahanAndProfit: async function (id, biayaTambahan, profitSummary, orderLabel) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID pesanan tidak valid.');
    }
    var nextBiaya = Math.max(0, Math.round(Number(biayaTambahan) || 0));
    var nextProfit = Object.assign({}, profitSummary || {}, {
      biayaTambahan: nextBiaya
    });
    await db.collection(PESANAN_COLLECTION).doc(id).update({
      profitSummary: nextProfit,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Profit Shopee',
        targetName: orderLabel || id,
        details: 'Memperbarui biaya tambahan menjadi Rp ' + nextBiaya.toLocaleString('id-ID')
      });
    }
    return nextProfit;
  },

  fetchShopeeOrdersForProfit: async function (limitCount) {
    var db = getDbOrThrow();
    var limit = Number(limitCount) > 0 ? Number(limitCount) : 500;
    try {
      var snap = await db
        .collection(PESANAN_COLLECTION)
        .where('sourceType', '==', 'shopee')
        .orderBy('createdAt', 'desc')
        .limit(limit)
        .get();
      return snap.docs.map(mapPesananDoc);
    } catch (err) {
      var code = err && err.code ? String(err.code) : '';
      if (code === 'failed-precondition') {
        var fallbackSnap = await db
          .collection(PESANAN_COLLECTION)
          .where('sourceType', '==', 'shopee')
          .limit(limit)
          .get();
        var list = fallbackSnap.docs.map(mapPesananDoc);
        list.sort(function (a, b) {
          var ta = a.shopeeCreateTime ? a.shopeeCreateTime * 1000 : getTimestampMs(a.createdAt);
          var tb = b.shopeeCreateTime ? b.shopeeCreateTime * 1000 : getTimestampMs(b.createdAt);
          return tb - ta;
        });
        return list;
      }
      throw err;
    }
  }
};

export default ZcpPesananService;
