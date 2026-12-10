/**
 * Service Firestore untuk Master Data Produk (Template Sisi & Grouping), Expedisi, dan Asal Pesanan
 */
import { ZcpFirebase } from '../firebase-config.js';
import { ZcpActivityLogService } from './activityLogService.js';

var PRODUK_COLLECTION = 'master_produk';
var EXPEDISI_COLLECTION = 'master_expedisi';
var ASAL_PESANAN_COLLECTION = 'master_asal_pesanan';
var KATEGORI_PRODUK_COLLECTION = 'master_kategori_produk';
var STATUS_SHOPEE_COLLECTION = 'master_status_shopee';
var GROUP_SABLON_COLLECTION = 'master_group_sablon';
var HELPER_COLLECTION = 'master_helper';
var TUGAS_HELPER_COLLECTION = 'master_tugas_helper';

function getDbOrThrow() {
  var db = ZcpFirebase && ZcpFirebase.getDb();
  if (!db) {
    throw new Error('Firebase belum dikonfigurasi. Lengkapi src/firebase-config.js terlebih dahulu.');
  }
  return db;
}

function normalizeSisiList(rawList) {
  if (!Array.isArray(rawList)) return [];
  var seen = {};
  var cleaned = [];
  for (var i = 0; i < rawList.length; i++) {
    var item = typeof rawList[i] === 'string' ? rawList[i].trim() : '';
    if (!item) continue;
    var lower = item.toLowerCase();
    if (!seen[lower]) {
      seen[lower] = true;
      cleaned.push(item);
    }
  }
  return cleaned;
}

function normalizeStringIdArray(raw) {
  var list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(',')
      : [];
  var seen = {};
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var v = String(list[i] || '').trim();
    if (!v) continue;
    var key = v.toLowerCase();
    if (!seen[key]) {
      seen[key] = true;
      out.push(v);
    }
  }
  return out;
}

function normalizeNonNegativeNumber(raw, allowNull) {
  if (allowNull && (raw === null || raw === undefined || raw === '')) {
    return null;
  }
  var n = Number(raw);
  if (!isFinite(n) || n < 0) return allowNull ? null : 0;
  return Math.round(n);
}

function normalizeImageUrl(rawUrl) {
  var s = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!s) return '';
  if (
    s.indexOf('http://') === 0 &&
    (s.indexOf('shopee') !== -1 || s.indexOf('susercontent') !== -1)
  ) {
    return 'https://' + s.slice(7);
  }
  return s;
}

function normalizeImagesArray(rawImages, fallbackImageUrl) {
  var list = Array.isArray(rawImages)
    ? rawImages
    : typeof rawImages === 'string' && rawImages.trim()
      ? [rawImages]
      : [];
  var seen = {};
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var entry = list[i];
    var raw =
      entry && typeof entry === 'object'
        ? entry.imageUrl || entry.image_url || entry.url || ''
        : entry;
    var url = normalizeImageUrl(raw);
    if (!url) continue;
    if (!seen[url]) {
      seen[url] = true;
      out.push(url);
      if (out.length >= 12) break;
    }
  }
  if (!out.length) {
    var fallback = normalizeImageUrl(fallbackImageUrl);
    if (fallback) {
      out.push(fallback);
    }
  }
  return out;
}

function normalizeTierValues(raw) {
  var list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(',')
      : [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var v = String(list[i] || '').trim();
    if (v) out.push(v);
  }
  return out;
}

function normalizeVariantGroups(rawGroups) {
  if (!Array.isArray(rawGroups)) return [];
  var seenGroup = {};
  var out = [];
  for (var i = 0; i < rawGroups.length; i++) {
    var g = rawGroups[i] || {};
    var name = String(g.name || g.namaGroup || '').trim();
    if (!name) continue;
    var key = name.toLowerCase();
    if (seenGroup[key]) continue;
    seenGroup[key] = true;

    var rawOpts = Array.isArray(g.options)
      ? g.options
      : Array.isArray(g.option_list)
        ? g.option_list
        : typeof g.optionsText === 'string'
          ? g.optionsText.split(',')
          : [];

    var seenOpt = {};
    var opts = [];
    for (var j = 0; j < rawOpts.length; j++) {
      var item = rawOpts[j];
      var label = '';
      var imageUrl = '';
      if (typeof item === 'string') {
        label = item.trim();
      } else if (item && typeof item === 'object') {
        label = String(item.label || item.option || item.name || '').trim();
        if (typeof item.imageUrl === 'string') {
          imageUrl = item.imageUrl.trim();
        } else if (item.image && typeof item.image.image_url === 'string') {
          imageUrl = item.image.image_url.trim();
        }
      }
      if (!label) continue;
      var optKey = label.toLowerCase();
      if (seenOpt[optKey] !== undefined) {
        if (!opts[seenOpt[optKey]].imageUrl && imageUrl) {
          opts[seenOpt[optKey]].imageUrl = imageUrl;
        }
        continue;
      }
      seenOpt[optKey] = opts.length;
      opts.push({
        label: label,
        imageUrl: imageUrl
      });
    }

    if (!opts.length) continue;
    out.push({
      name: name,
      options: opts
    });
  }
  return out;
}

function normalizeVariantAttributes(rawAttrs) {
  if (!rawAttrs || typeof rawAttrs !== 'object' || Array.isArray(rawAttrs)) return {};
  var out = {};
  Object.keys(rawAttrs).forEach(function (k) {
    var cleanKey = String(k || '').trim();
    var cleanVal = String(rawAttrs[k] || '').trim();
    if (cleanKey && cleanVal) {
      out[cleanKey] = cleanVal;
    }
  });
  return out;
}

function normalizeTemplateSisiList(rawTemplates, legacyNamaSisi, productDenganSisi) {
  var list = Array.isArray(rawTemplates) ? rawTemplates : [];
  var prodSisiFlag = typeof productDenganSisi === 'boolean' ? productDenganSisi : true;
  var result = [];
  for (var i = 0; i < list.length; i++) {
    var tpl = list[i] || {};
    var namaTemplate = String(tpl.namaTemplate || '').trim();
    if (!namaTemplate) continue;
    var tplDenganSisi = !prodSisiFlag
      ? false
      : typeof tpl.denganSisi === 'boolean'
        ? tpl.denganSisi
        : true;
    var sisiList = tplDenganSisi ? normalizeSisiList(tpl.sisiList) : [];
    if (tplDenganSisi && !sisiList.length) continue;
    result.push({
      id: String(tpl.id || '').trim() || 'tpl_' + (i + 1),
      namaTemplate: namaTemplate,
      denganSisi: tplDenganSisi,
      sisiList: sisiList,
      imageUrl: typeof tpl.imageUrl === 'string' ? tpl.imageUrl.trim() : '',
      variantAttributes: normalizeVariantAttributes(tpl.variantAttributes),
      tierValues: normalizeTierValues(tpl.tierValues),
      modelSku: String(tpl.modelSku || '').trim(),
      price: normalizeNonNegativeNumber(tpl.price, false),
      stock: normalizeNonNegativeNumber(tpl.stock, false),
      hppPerPcs: normalizeNonNegativeNumber(tpl.hppPerPcs, true),
      shopeeModelIds: normalizeStringIdArray(tpl.shopeeModelIds),
      shopeeKeywords: normalizeStringIdArray(tpl.shopeeKeywords),
      autoCreatedFromShopee: Boolean(tpl.autoCreatedFromShopee)
    });
  }

  if (!result.length && prodSisiFlag) {
    var fallbackSides = normalizeSisiList(legacyNamaSisi);
    if (fallbackSides.length) {
      result.push({
        id: 'tpl_legacy',
        namaTemplate: 'Default',
        denganSisi: true,
        sisiList: fallbackSides,
        imageUrl: '',
        variantAttributes: {},
        tierValues: [],
        modelSku: '',
        price: 0,
        stock: 0,
        hppPerPcs: null,
        shopeeModelIds: [],
        shopeeKeywords: [],
        autoCreatedFromShopee: false
      });
    }
  }
  return result;
}

function flattenTemplateSides(templateSisi) {
  var combined = [];
  (templateSisi || []).forEach(function (tpl) {
    if (tpl && tpl.denganSisi !== false && Array.isArray(tpl.sisiList)) {
      combined = combined.concat(tpl.sisiList);
    }
  });
  return normalizeSisiList(combined);
}

function mapProdukDoc(doc) {
  var data = doc.data() || {};
  var legacySides = Array.isArray(data.namaSisi) ? data.namaSisi : [];
  var denganSisi =
    typeof data.denganSisi === 'boolean' ? data.denganSisi : true;
  var images = normalizeImagesArray(data.images, data.imageUrl);
  var imageUrl = images[0] || '';
  var templateSisi = normalizeTemplateSisiList(data.templateSisi, legacySides, denganSisi);
  var namaSisi = denganSisi ? flattenTemplateSides(templateSisi) : [];
  return {
    id: doc.id,
    namaProduk: data.namaProduk || '',
    kategoriId: data.kategoriId || '',
    namaKategori: data.namaKategori || '',
    imageUrl: imageUrl,
    images: images,
    denganSisi: denganSisi,
    variantGroups: normalizeVariantGroups(data.variantGroups),
    hppDefault: normalizeNonNegativeNumber(data.hppDefault, false),
    shopeeItemIds: normalizeStringIdArray(data.shopeeItemIds),
    shopeeKeywords: normalizeStringIdArray(data.shopeeKeywords),
    autoCreatedFromShopee: Boolean(data.autoCreatedFromShopee),
    templateSisi: templateSisi,
    namaSisi:
      !denganSisi
        ? []
        : namaSisi.length
          ? namaSisi
          : normalizeSisiList(legacySides),
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null
  };
}

function validateProdukPayload(payload) {
  var namaProduk = (payload.namaProduk || '').trim();
  if (!namaProduk) {
    throw new Error('Nama produk wajib diisi.');
  }

  var denganSisi =
    typeof payload.denganSisi === 'boolean' ? payload.denganSisi : true;
  var rawTemplates = Array.isArray(payload.templateSisi) ? payload.templateSisi : [];
  var seenTemplates = {};
  var cleanTemplates = [];

  for (var i = 0; i < rawTemplates.length; i++) {
    var tpl = rawTemplates[i] || {};
    var namaTemplate = String(tpl.namaTemplate || '').trim();
    if (!namaTemplate) {
      throw new Error('Nama varian / template ke-' + (i + 1) + ' wajib diisi.');
    }
    var tplLower = namaTemplate.toLowerCase();
    if (seenTemplates[tplLower]) {
      throw new Error('Nama varian / template "' + namaTemplate + '" tidak boleh duplikat.');
    }
    seenTemplates[tplLower] = true;

    var tplDenganSisi = !denganSisi
      ? false
      : typeof tpl.denganSisi === 'boolean'
        ? tpl.denganSisi
        : true;
    var sisiList = tplDenganSisi ? normalizeSisiList(tpl.sisiList) : [];
    if (tplDenganSisi && !sisiList.length) {
      throw new Error('Template sisi "' + namaTemplate + '" wajib memiliki minimal 1 sisi.');
    }

    cleanTemplates.push({
      id: String(tpl.id || '').trim() || 'tpl_' + Date.now() + '_' + i,
      namaTemplate: namaTemplate,
      denganSisi: tplDenganSisi,
      sisiList: sisiList,
      imageUrl: typeof tpl.imageUrl === 'string' ? tpl.imageUrl.trim() : '',
      variantAttributes: normalizeVariantAttributes(tpl.variantAttributes),
      tierValues: normalizeTierValues(tpl.tierValues),
      modelSku: String(tpl.modelSku || '').trim(),
      price: normalizeNonNegativeNumber(tpl.price, false),
      stock: normalizeNonNegativeNumber(tpl.stock, false),
      hppPerPcs: normalizeNonNegativeNumber(tpl.hppPerPcs, true),
      shopeeModelIds: normalizeStringIdArray(tpl.shopeeModelIds),
      shopeeKeywords: normalizeStringIdArray(tpl.shopeeKeywords),
      autoCreatedFromShopee: Boolean(tpl.autoCreatedFromShopee)
    });
  }

  if (cleanTemplates.length > 200) {
    throw new Error('Maksimal 200 varian/template per produk.');
  }

  // Fallback bila pemanggil lama (mis. AI) hanya mengirim namaSisi saat denganSisi === true
  if (denganSisi && !cleanTemplates.length) {
    var legacySides = normalizeSisiList(payload.namaSisi);
    if (!legacySides.length) {
      throw new Error('Minimal harus ada 1 template sisi beserta sisinya.');
    }
    cleanTemplates.push({
      id: 'tpl_' + Date.now(),
      namaTemplate: 'Default',
      denganSisi: true,
      sisiList: legacySides,
      imageUrl: '',
      variantAttributes: {},
      tierValues: [],
      modelSku: '',
      price: 0,
      stock: 0,
      hppPerPcs: null,
      shopeeModelIds: [],
      shopeeKeywords: [],
      autoCreatedFromShopee: false
    });
  }

  var namaSisi = denganSisi ? flattenTemplateSides(cleanTemplates) : [];
  if (namaSisi.length > 200) {
    throw new Error('Total sisi unik maksimal 200 per produk.');
  }

  var images = normalizeImagesArray(payload.images, payload.imageUrl);
  var imageUrl = images[0] || '';

  return {
    namaProduk: namaProduk,
    kategoriId: String(payload.kategoriId || '').trim(),
    namaKategori: String(payload.namaKategori || '').trim(),
    imageUrl: imageUrl,
    images: images,
    denganSisi: denganSisi,
    variantGroups: normalizeVariantGroups(payload.variantGroups),
    hppDefault: normalizeNonNegativeNumber(payload.hppDefault, false),
    shopeeItemIds: normalizeStringIdArray(payload.shopeeItemIds),
    shopeeKeywords: normalizeStringIdArray(payload.shopeeKeywords),
    autoCreatedFromShopee: Boolean(payload.autoCreatedFromShopee),
    templateSisi: cleanTemplates,
    namaSisi: namaSisi
  };
}

function formatDate(timestamp) {
  if (!timestamp) return 'Baru saja';
  var date = null;
  if (typeof timestamp.toDate === 'function') {
    date = timestamp.toDate();
  } else if (timestamp instanceof Date) {
    date = timestamp;
  } else {
    return '-';
  }
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}
export const ZcpMasterService = {
  formatDate: formatDate,
  normalizeSisiList: normalizeSisiList,
  normalizeImagesArray: normalizeImagesArray,
  normalizeTemplateSisiList: normalizeTemplateSisiList,
  normalizeVariantGroups: normalizeVariantGroups,
  flattenTemplateSides: flattenTemplateSides,

  fetchProduk: async function () {
    var db = getDbOrThrow();
    var snapshot = await db.collection(PRODUK_COLLECTION).orderBy('createdAt', 'desc').get();
    return snapshot.docs.map(mapProdukDoc);
  },

  fetchExpedisi: async function () {
    var db = getDbOrThrow();
    var snapshot = await db.collection(EXPEDISI_COLLECTION).orderBy('createdAt', 'desc').get();
    return snapshot.docs.map(function (doc) {
      var data = doc.data() || {};
      return {
        id: doc.id,
        namaExpedisi: data.namaExpedisi || '',
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
      };
    });
  },

  fetchAsalPesanan: async function () {
    var db = getDbOrThrow();
    var snapshot = await db.collection(ASAL_PESANAN_COLLECTION).orderBy('createdAt', 'desc').get();
    return snapshot.docs.map(function (doc) {
      var data = doc.data() || {};
      return {
        id: doc.id,
        namaAsal: data.namaAsal || '',
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
      };
    });
  },

  fetchKategoriProduk: async function () {
    var db = getDbOrThrow();
    var snapshot = await db.collection(KATEGORI_PRODUK_COLLECTION).orderBy('createdAt', 'desc').get();
    return snapshot.docs.map(function (doc) {
      var data = doc.data() || {};
      return {
        id: doc.id,
        namaKategori: data.namaKategori || '',
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
      };
    });
  },

  fetchStatusShopee: async function () {
    var db = getDbOrThrow();
    var snapshot = await db.collection(STATUS_SHOPEE_COLLECTION).orderBy('createdAt', 'desc').get();
    return snapshot.docs.map(function (doc) {
      var data = doc.data() || {};
      return {
        id: doc.id,
        namaStatus: data.namaStatus || '',
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
      };
    });
  },

  subscribeProduk: function (onData, onError) {
    var db = getDbOrThrow();
    return db
      .collection(PRODUK_COLLECTION)
      .orderBy('createdAt', 'desc')
      .onSnapshot(
        function (snapshot) {
          onData(snapshot.docs.map(mapProdukDoc));
        },
        function (error) {
          if (typeof onError === 'function') {
            onError(error);
          }
        }
      );
  },

  addProduk: async function (payload) {
    var db = getDbOrThrow();
    var clean = validateProdukPayload(payload);

    var res = await db.collection(PRODUK_COLLECTION).add({
      namaProduk: clean.namaProduk,
      kategoriId: clean.kategoriId,
      namaKategori: clean.namaKategori,
      imageUrl: clean.imageUrl,
      images: clean.images,
      denganSisi: clean.denganSisi,
      variantGroups: clean.variantGroups,
      hppDefault: clean.hppDefault,
      shopeeItemIds: clean.shopeeItemIds,
      shopeeKeywords: clean.shopeeKeywords,
      autoCreatedFromShopee: clean.autoCreatedFromShopee,
      templateSisi: clean.templateSisi,
      namaSisi: clean.namaSisi,
      createdAt: ZcpFirebase.serverTimestamp(),
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'CREATE',
        module: 'Master Produk',
        targetName: clean.namaProduk,
        details:
          (clean.namaKategori ? 'Kategori: ' + clean.namaKategori + ' • ' : '') +
          clean.templateSisi.length +
          ' template sisi (' +
          clean.templateSisi
            .map(function (t) {
              return t.namaTemplate;
            })
            .join(', ') +
          ')'
      });
    }
    return res;
  },

  updateProduk: async function (id, payload) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID produk tidak valid.');
    }
    var clean = validateProdukPayload(payload);

    await db.collection(PRODUK_COLLECTION).doc(id).update({
      namaProduk: clean.namaProduk,
      kategoriId: clean.kategoriId,
      namaKategori: clean.namaKategori,
      imageUrl: clean.imageUrl,
      images: clean.images,
      denganSisi: clean.denganSisi,
      variantGroups: clean.variantGroups,
      hppDefault: clean.hppDefault,
      shopeeItemIds: clean.shopeeItemIds,
      shopeeKeywords: clean.shopeeKeywords,
      autoCreatedFromShopee: clean.autoCreatedFromShopee,
      templateSisi: clean.templateSisi,
      namaSisi: clean.namaSisi,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Master Produk',
        targetName: clean.namaProduk,
        details:
          (clean.namaKategori ? 'Kategori: ' + clean.namaKategori + ' • ' : '') +
          clean.templateSisi.length +
          ' template sisi (' +
          clean.templateSisi
            .map(function (t) {
              return t.namaTemplate;
            })
            .join(', ') +
          ')'
      });
    }
  },

  deleteProduk: async function (id, targetName) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID produk tidak valid.');
    }
    await db.collection(PRODUK_COLLECTION).doc(id).delete();

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'DELETE',
        module: 'Master Produk',
        targetName: targetName || id,
        details: 'Menghapus master produk'
      });
    }
  },

  deleteAllProduk: async function () {
    var db = getDbOrThrow();
    var actor =
      (ZcpActivityLogService && ZcpActivityLogService.getCurrentActor()) || {};
    if (actor.role !== 'superadmin') {
      throw new Error('Hanya Superadmin yang dapat menghapus seluruh data Master Produk.');
    }

    var snap = await db.collection(PRODUK_COLLECTION).get();
    var docs = snap.docs || [];
    var total = docs.length;
    var CHUNK_SIZE = 400;

    for (var i = 0; i < total; i += CHUNK_SIZE) {
      var chunk = docs.slice(i, i + CHUNK_SIZE);
      var batch = db.batch();
      for (var j = 0; j < chunk.length; j++) {
        batch.delete(chunk[j].ref);
      }
      await batch.commit();
    }

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'DELETE',
        module: 'Master Produk',
        targetName: 'Semua Master Produk',
        details: 'Menghapus seluruh ' + total + ' data master produk dari database'
      });
    }

    return { deletedCount: total };
  },

  subscribeExpedisi: function (onData, onError) {
    var db = getDbOrThrow();
    return db
      .collection(EXPEDISI_COLLECTION)
      .orderBy('createdAt', 'desc')
      .onSnapshot(
        function (snapshot) {
          var list = snapshot.docs.map(function (doc) {
            var data = doc.data() || {};
            return {
              id: doc.id,
              namaExpedisi: data.namaExpedisi || '',
              createdAt: data.createdAt || null,
              updatedAt: data.updatedAt || null
            };
          });
          onData(list);
        },
        function (error) {
          if (typeof onError === 'function') {
            onError(error);
          }
        }
      );
  },

  addExpedisi: async function (payload) {
    var db = getDbOrThrow();
    var namaExpedisi = (payload.namaExpedisi || '').trim();
    if (!namaExpedisi) {
      throw new Error('Nama expedisi wajib diisi.');
    }

    var res = await db.collection(EXPEDISI_COLLECTION).add({
      namaExpedisi: namaExpedisi,
      createdAt: ZcpFirebase.serverTimestamp(),
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'CREATE',
        module: 'Master Expedisi',
        targetName: namaExpedisi,
        details: 'Menambahkan expedisi baru'
      });
    }
    return res;
  },

  updateExpedisi: async function (id, payload) {
    var db = getDbOrThrow();
    var namaExpedisi = (payload.namaExpedisi || '').trim();
    if (!id) {
      throw new Error('ID expedisi tidak valid.');
    }
    if (!namaExpedisi) {
      throw new Error('Nama expedisi wajib diisi.');
    }

    await db.collection(EXPEDISI_COLLECTION).doc(id).update({
      namaExpedisi: namaExpedisi,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Master Expedisi',
        targetName: namaExpedisi,
        details: 'Memperbarui nama expedisi'
      });
    }
  },

  deleteExpedisi: async function (id, targetName) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID expedisi tidak valid.');
    }
    await db.collection(EXPEDISI_COLLECTION).doc(id).delete();

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'DELETE',
        module: 'Master Expedisi',
        targetName: targetName || id,
        details: 'Menghapus master expedisi'
      });
    }
  },

  addAsalPesanan: async function (payload) {
    var db = getDbOrThrow();
    var namaAsal = (payload.namaAsal || '').trim();
    if (!namaAsal) {
      throw new Error('Nama asal pesanan wajib diisi.');
    }

    var res = await db.collection(ASAL_PESANAN_COLLECTION).add({
      namaAsal: namaAsal,
      createdAt: ZcpFirebase.serverTimestamp(),
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'CREATE',
        module: 'Master Asal Pesanan',
        targetName: namaAsal,
        details: 'Menambahkan asal pesanan baru'
      });
    }
    return res;
  },

  updateAsalPesanan: async function (id, payload) {
    var db = getDbOrThrow();
    var namaAsal = (payload.namaAsal || '').trim();
    if (!id) {
      throw new Error('ID asal pesanan tidak valid.');
    }
    if (!namaAsal) {
      throw new Error('Nama asal pesanan wajib diisi.');
    }

    await db.collection(ASAL_PESANAN_COLLECTION).doc(id).update({
      namaAsal: namaAsal,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Master Asal Pesanan',
        targetName: namaAsal,
        details: 'Memperbarui nama asal pesanan'
      });
    }
  },

  deleteAsalPesanan: async function (id, targetName) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID asal pesanan tidak valid.');
    }
    await db.collection(ASAL_PESANAN_COLLECTION).doc(id).delete();

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'DELETE',
        module: 'Master Asal Pesanan',
        targetName: targetName || id,
        details: 'Menghapus master asal pesanan'
      });
    }
  },

  addKategoriProduk: async function (payload) {
    var db = getDbOrThrow();
    var namaKategori = (payload.namaKategori || '').trim();
    if (!namaKategori) {
      throw new Error('Nama kategori produk wajib diisi.');
    }

    var res = await db.collection(KATEGORI_PRODUK_COLLECTION).add({
      namaKategori: namaKategori,
      createdAt: ZcpFirebase.serverTimestamp(),
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'CREATE',
        module: 'Master Kategori Produk',
        targetName: namaKategori,
        details: 'Menambahkan kategori produk baru'
      });
    }
    return res;
  },

  updateKategoriProduk: async function (id, payload) {
    var db = getDbOrThrow();
    var namaKategori = (payload.namaKategori || '').trim();
    if (!id) {
      throw new Error('ID kategori produk tidak valid.');
    }
    if (!namaKategori) {
      throw new Error('Nama kategori produk wajib diisi.');
    }

    await db.collection(KATEGORI_PRODUK_COLLECTION).doc(id).update({
      namaKategori: namaKategori,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Master Kategori Produk',
        targetName: namaKategori,
        details: 'Memperbarui nama kategori produk'
      });
    }
  },

  deleteKategoriProduk: async function (id, targetName) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID kategori produk tidak valid.');
    }
    await db.collection(KATEGORI_PRODUK_COLLECTION).doc(id).delete();

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'DELETE',
        module: 'Master Kategori Produk',
        targetName: targetName || id,
        details: 'Menghapus master kategori produk'
      });
    }
  },

  addStatusShopee: async function (payload) {
    var db = getDbOrThrow();
    var namaStatus = (payload.namaStatus || '').trim();
    if (!namaStatus) {
      throw new Error('Nama status pesanan Shopee wajib diisi.');
    }

    var res = await db.collection(STATUS_SHOPEE_COLLECTION).add({
      namaStatus: namaStatus,
      createdAt: ZcpFirebase.serverTimestamp(),
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'CREATE',
        module: 'Master Status Pesanan Shopee',
        targetName: namaStatus,
        details: 'Menambahkan status pesanan Shopee baru'
      });
    }
    return res;
  },

  updateStatusShopee: async function (id, payload) {
    var db = getDbOrThrow();
    var namaStatus = (payload.namaStatus || '').trim();
    if (!id) {
      throw new Error('ID status pesanan Shopee tidak valid.');
    }
    if (!namaStatus) {
      throw new Error('Nama status pesanan Shopee wajib diisi.');
    }

    await db.collection(STATUS_SHOPEE_COLLECTION).doc(id).update({
      namaStatus: namaStatus,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Master Status Pesanan Shopee',
        targetName: namaStatus,
        details: 'Memperbarui nama status pesanan Shopee'
      });
    }
  },

  deleteStatusShopee: async function (id, targetName) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID status pesanan Shopee tidak valid.');
    }
    await db.collection(STATUS_SHOPEE_COLLECTION).doc(id).delete();

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'DELETE',
        module: 'Master Status Pesanan Shopee',
        targetName: targetName || id,
        details: 'Menghapus master status pesanan Shopee'
      });
    }
  },

  fetchGroupSablon: async function () {
    var db = getDbOrThrow();
    var snap = await db.collection(GROUP_SABLON_COLLECTION).orderBy('createdAt', 'desc').get();
    return snap.docs.map(function (doc) {
      var data = doc.data() || {};
      var rawIds = Array.isArray(data.pesananIds) ? data.pesananIds : [];
      var seen = {};
      var pesananIds = [];
      for (var i = 0; i < rawIds.length; i++) {
        var pid = String(rawIds[i] || '').trim();
        if (pid && !seen[pid]) {
          seen[pid] = true;
          pesananIds.push(pid);
        }
      }
      return {
        id: doc.id,
        namaGroup: data.namaGroup || '',
        pesananIds: pesananIds,
        catatan: data.catatan || '',
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
      };
    });
  },

  addGroupSablon: async function (payload) {
    var db = getDbOrThrow();
    var namaGroup = (payload && payload.namaGroup ? String(payload.namaGroup) : '').trim();
    if (!namaGroup) {
      throw new Error('Nama group sablon wajib diisi.');
    }
    var rawIds = payload && Array.isArray(payload.pesananIds) ? payload.pesananIds : [];
    var seen = {};
    var pesananIds = [];
    for (var i = 0; i < rawIds.length; i++) {
      var pid = String(rawIds[i] || '').trim();
      if (pid && !seen[pid]) {
        seen[pid] = true;
        pesananIds.push(pid);
      }
    }
    var catatan = (payload && payload.catatan ? String(payload.catatan) : '').trim();

    var res = await db.collection(GROUP_SABLON_COLLECTION).add({
      namaGroup: namaGroup,
      pesananIds: pesananIds,
      catatan: catatan,
      createdAt: ZcpFirebase.serverTimestamp(),
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'CREATE',
        module: 'Master Group Sablon',
        targetName: namaGroup,
        details: 'Membuat group sablon baru (' + pesananIds.length + ' pesanan)'
      });
    }
    return res;
  },

  updateGroupSablon: async function (id, payload) {
    var db = getDbOrThrow();
    var namaGroup = (payload && payload.namaGroup ? String(payload.namaGroup) : '').trim();
    if (!id) {
      throw new Error('ID group sablon tidak valid.');
    }
    if (!namaGroup) {
      throw new Error('Nama group sablon wajib diisi.');
    }
    var rawIds = payload && Array.isArray(payload.pesananIds) ? payload.pesananIds : [];
    var seen = {};
    var pesananIds = [];
    for (var i = 0; i < rawIds.length; i++) {
      var pid = String(rawIds[i] || '').trim();
      if (pid && !seen[pid]) {
        seen[pid] = true;
        pesananIds.push(pid);
      }
    }
    var catatan = (payload && payload.catatan ? String(payload.catatan) : '').trim();

    await db.collection(GROUP_SABLON_COLLECTION).doc(id).update({
      namaGroup: namaGroup,
      pesananIds: pesananIds,
      catatan: catatan,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Master Group Sablon',
        targetName: namaGroup,
        details: 'Memperbarui group sablon (' + pesananIds.length + ' pesanan)'
      });
    }
  },

  setPesananMembershipInGroups: async function (pesananId, targetGroupIds, allGroups) {
    var db = getDbOrThrow();
    var cleanPid = String(pesananId || '').trim();
    if (!cleanPid) {
      throw new Error('ID pesanan tidak valid.');
    }
    var targetMap = {};
    (Array.isArray(targetGroupIds) ? targetGroupIds : []).forEach(function (gid) {
      var cleanGid = String(gid || '').trim();
      if (cleanGid) targetMap[cleanGid] = true;
    });

    var groups = Array.isArray(allGroups) ? allGroups : [];
    var batch = db.batch();
    var changedCount = 0;

    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (!g || !g.id) continue;
      var currentIds = Array.isArray(g.pesananIds) ? g.pesananIds : [];
      var currentlyIn = currentIds.indexOf(cleanPid) !== -1;
      var shouldBeIn = Boolean(targetMap[g.id]);
      if (currentlyIn === shouldBeIn) continue;

      var nextIds = shouldBeIn
        ? currentIds.concat([cleanPid])
        : currentIds.filter(function (id) {
            return id !== cleanPid;
          });
      batch.update(db.collection(GROUP_SABLON_COLLECTION).doc(g.id), {
        pesananIds: nextIds,
        updatedAt: ZcpFirebase.serverTimestamp()
      });
      changedCount++;
    }

    if (changedCount > 0) {
      await batch.commit();
    }
    return changedCount;
  },

  deleteGroupSablon: async function (id, targetName) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID group sablon tidak valid.');
    }
    await db.collection(GROUP_SABLON_COLLECTION).doc(id).delete();

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'DELETE',
        module: 'Master Group Sablon',
        targetName: targetName || id,
        details: 'Menghapus master group sablon'
      });
    }
  },

  fetchHelper: async function () {
    var db = getDbOrThrow();
    var snap = await db.collection(HELPER_COLLECTION).orderBy('createdAt', 'desc').get();
    return snap.docs.map(function (doc) {
      var data = doc.data() || {};
      return {
        id: doc.id,
        namaHelper: data.namaHelper || '',
        catatan: data.catatan || '',
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
      };
    });
  },

  addHelper: async function (payload) {
    var db = getDbOrThrow();
    var namaHelper = (payload && payload.namaHelper ? String(payload.namaHelper) : '').trim();
    if (!namaHelper) {
      throw new Error('Nama helper wajib diisi.');
    }
    var catatan = (payload && payload.catatan ? String(payload.catatan) : '').trim();

    var res = await db.collection(HELPER_COLLECTION).add({
      namaHelper: namaHelper,
      catatan: catatan,
      createdAt: ZcpFirebase.serverTimestamp(),
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'CREATE',
        module: 'Master Helper',
        targetName: namaHelper,
        details: 'Menambahkan master helper baru'
      });
    }
    return res;
  },

  updateHelper: async function (id, payload) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID helper tidak valid.');
    }
    var namaHelper = (payload && payload.namaHelper ? String(payload.namaHelper) : '').trim();
    if (!namaHelper) {
      throw new Error('Nama helper wajib diisi.');
    }
    var catatan = (payload && payload.catatan ? String(payload.catatan) : '').trim();

    await db.collection(HELPER_COLLECTION).doc(id).update({
      namaHelper: namaHelper,
      catatan: catatan,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Master Helper',
        targetName: namaHelper,
        details: 'Memperbarui data master helper'
      });
    }
  },

  deleteHelper: async function (id, targetName) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID helper tidak valid.');
    }
    await db.collection(HELPER_COLLECTION).doc(id).delete();

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'DELETE',
        module: 'Master Helper',
        targetName: targetName || id,
        details: 'Menghapus master helper'
      });
    }
  },

  fetchTugasHelper: async function () {
    var db = getDbOrThrow();
    var snap = await db.collection(TUGAS_HELPER_COLLECTION).orderBy('createdAt', 'desc').get();
    return snap.docs.map(function (doc) {
      var data = doc.data() || {};
      var bayaran = Math.max(0, Math.round(Number(data.bayaran) || 0));
      return {
        id: doc.id,
        namaTugas: data.namaTugas || '',
        bayaran: bayaran,
        catatan: data.catatan || '',
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
      };
    });
  },

  addTugasHelper: async function (payload) {
    var db = getDbOrThrow();
    var namaTugas = (payload && payload.namaTugas ? String(payload.namaTugas) : '').trim();
    if (!namaTugas) {
      throw new Error('Nama tugas helper wajib diisi.');
    }
    var rawBayaran = Number(payload && payload.bayaran);
    if (!isFinite(rawBayaran) || rawBayaran < 0) {
      throw new Error('Nominal bayaran tugas helper harus angka >= 0.');
    }
    var bayaran = Math.round(rawBayaran);
    var catatan = (payload && payload.catatan ? String(payload.catatan) : '').trim();

    var res = await db.collection(TUGAS_HELPER_COLLECTION).add({
      namaTugas: namaTugas,
      bayaran: bayaran,
      catatan: catatan,
      createdAt: ZcpFirebase.serverTimestamp(),
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'CREATE',
        module: 'Master Tugas Helper',
        targetName: namaTugas,
        details: 'Bayaran: Rp ' + bayaran.toLocaleString('id-ID')
      });
    }
    return res;
  },

  updateTugasHelper: async function (id, payload) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID tugas helper tidak valid.');
    }
    var namaTugas = (payload && payload.namaTugas ? String(payload.namaTugas) : '').trim();
    if (!namaTugas) {
      throw new Error('Nama tugas helper wajib diisi.');
    }
    var rawBayaran = Number(payload && payload.bayaran);
    if (!isFinite(rawBayaran) || rawBayaran < 0) {
      throw new Error('Nominal bayaran tugas helper harus angka >= 0.');
    }
    var bayaran = Math.round(rawBayaran);
    var catatan = (payload && payload.catatan ? String(payload.catatan) : '').trim();

    await db.collection(TUGAS_HELPER_COLLECTION).doc(id).update({
      namaTugas: namaTugas,
      bayaran: bayaran,
      catatan: catatan,
      updatedAt: ZcpFirebase.serverTimestamp()
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Master Tugas Helper',
        targetName: namaTugas,
        details: 'Bayaran: Rp ' + bayaran.toLocaleString('id-ID')
      });
    }
  },

  deleteTugasHelper: async function (id, targetName) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID tugas helper tidak valid.');
    }
    await db.collection(TUGAS_HELPER_COLLECTION).doc(id).delete();

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'DELETE',
        module: 'Master Tugas Helper',
        targetName: targetName || id,
        details: 'Menghapus master tugas helper'
      });
    }
  }
};

export default ZcpMasterService;
