/**
 * Service Agregasi Firestore (count & sum) via Firestore REST :runAggregationQuery
 * tanpa mengunduh seluruh dokumen. Kompatibel penuh dengan Firebase Compat SDK.
 */
import { ZcpFirebase } from '../firebase-config.js';
import { firebase } from '../firebase-config.js';

function getProjectId() {
  try {
    if (firebase && firebase.apps && firebase.apps.length) {
      return firebase.app().options.projectId || '';
    }
  } catch (e) {
    // Abaikan
  }
  return '';
}

async function getAuthToken() {
  var auth = ZcpFirebase && ZcpFirebase.getAuth();
  var current = auth && auth.currentUser;
  if (!current || typeof current.getIdToken !== 'function') {
    return '';
  }
  return await current.getIdToken();
}

function formatLocalYmd(date) {
  var y = date.getFullYear();
  var m = String(date.getMonth() + 1).padStart(2, '0');
  var d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

function toFirestoreValue(val) {
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  return { stringValue: String(val || '') };
}

function buildWhereClause(filters) {
  if (!Array.isArray(filters) || !filters.length) return undefined;
  var mapped = filters.map(function (f) {
    return {
      fieldFilter: {
        field: { fieldPath: f.field },
        op: f.op,
        value: toFirestoreValue(f.value)
      }
    };
  });
  if (mapped.length === 1) return mapped[0];
  return {
    compositeFilter: {
      op: 'AND',
      filters: mapped
    }
  };
}

function parseAggregateNumber(fieldObj) {
  if (!fieldObj || typeof fieldObj !== 'object') return null;
  if (fieldObj.integerValue !== undefined) {
    var n = Number(fieldObj.integerValue);
    return isFinite(n) ? n : 0;
  }
  if (fieldObj.doubleValue !== undefined) {
    var d = Number(fieldObj.doubleValue);
    return isFinite(d) ? d : 0;
  }
  return 0;
}

async function runAggregation(collectionId, filters, sumField) {
  try {
    var projectId = getProjectId();
    var token = await getAuthToken();
    if (!projectId || !token) return null;

    var structuredQuery = {
      from: [{ collectionId: collectionId }]
    };
    var whereClause = buildWhereClause(filters);
    if (whereClause) {
      structuredQuery.where = whereClause;
    }

    var aggregations = [{ alias: 'count', count: {} }];
    if (sumField) {
      aggregations.push({
        alias: 'sumVal',
        sum: { field: { fieldPath: sumField } }
      });
    }

    var url =
      'https://firestore.googleapis.com/v1/projects/' +
      encodeURIComponent(projectId) +
      '/databases/(default)/documents:runAggregationQuery';

    var resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token
      },
      body: JSON.stringify({
        structuredAggregationQuery: {
          structuredQuery: structuredQuery,
          aggregations: aggregations
        }
      })
    });

    if (!resp.ok) {
      return null;
    }

    var json = await resp.json();
    var first = Array.isArray(json) ? json[0] : json;
    var fields =
      first && first.result && first.result.aggregateFields
        ? first.result.aggregateFields
        : null;
    if (!fields) return null;

    return {
      count: parseAggregateNumber(fields.count),
      sum: sumField ? parseAggregateNumber(fields.sumVal) : null
    };
  } catch (e) {
    return null;
  }
}
export const ZcpStatsService = {
  fetchPesananStats: async function () {
    var now = new Date();
    var todayYmd = formatLocalYmd(now);
    var soonDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3);
    var plus3Ymd = formatLocalYmd(soonDate);

    var results = await Promise.all([
      runAggregation('pesanan', null, 'jumlahProduk'),
      runAggregation('pesanan', [{ field: 'statusSelesai', op: 'EQUAL', value: false }], 'jumlahProduk'),
      runAggregation('pesanan', [{ field: 'statusSelesai', op: 'EQUAL', value: true }], null),
      runAggregation(
        'pesanan',
        [
          { field: 'statusSelesai', op: 'EQUAL', value: false },
          { field: 'tanggalDeadline', op: 'GREATER_THAN', value: '' },
          { field: 'tanggalDeadline', op: 'LESS_THAN', value: todayYmd }
        ],
        null
      ),
      runAggregation(
        'pesanan',
        [
          { field: 'statusSelesai', op: 'EQUAL', value: false },
          { field: 'tanggalDeadline', op: 'GREATER_THAN', value: '' },
          { field: 'tanggalDeadline', op: 'LESS_THAN_OR_EQUAL', value: plus3Ymd }
        ],
        null
      ),
      runAggregation(
        'pesanan',
        [
          { field: 'statusSelesai', op: 'EQUAL', value: false },
          { field: 'tanggalDeadline', op: 'EQUAL', value: '' }
        ],
        null
      )
    ]);

    var totalRes = results[0];
    var activeRes = results[1];
    var doneRes = results[2];

    var totalPesanan = totalRes && typeof totalRes.count === 'number' ? totalRes.count : null;
    var activePesanan = activeRes && typeof activeRes.count === 'number' ? activeRes.count : null;
    var donePesanan =
      doneRes && typeof doneRes.count === 'number'
        ? doneRes.count
        : totalPesanan !== null && activePesanan !== null
          ? Math.max(0, totalPesanan - activePesanan)
          : null;

    return {
      totalPesanan: totalPesanan,
      activePesanan: activePesanan,
      donePesanan: donePesanan,
      totalPcs: totalRes && typeof totalRes.sum === 'number' ? totalRes.sum : null,
      activePcs: activeRes && typeof activeRes.sum === 'number' ? activeRes.sum : null,
      overduePesanan: results[3] && typeof results[3].count === 'number' ? results[3].count : null,
      urgentPesanan: results[4] && typeof results[4].count === 'number' ? results[4].count : null,
      unscheduledPesanan: results[5] && typeof results[5].count === 'number' ? results[5].count : null
    };
  },

  fetchSablonStats: async function () {
    var results = await Promise.all([
      runAggregation('sablon', null, null),
      runAggregation('sablon', [{ field: 'statusSelesai', op: 'EQUAL', value: false }], null),
      runAggregation('sablon', [{ field: 'statusSelesai', op: 'EQUAL', value: true }], null)
    ]);
    var total = results[0] && typeof results[0].count === 'number' ? results[0].count : null;
    var active = results[1] && typeof results[1].count === 'number' ? results[1].count : null;
    var done =
      results[2] && typeof results[2].count === 'number'
        ? results[2].count
        : total !== null && active !== null
          ? Math.max(0, total - active)
          : null;
    return {
      totalSablon: total,
      activeSablon: active,
      doneSablon: done
    };
  },

  fetchMasterCounts: async function () {
    var results = await Promise.all([
      runAggregation('master_produk', null, null),
      runAggregation('master_kategori_produk', null, null),
      runAggregation('master_expedisi', null, null),
      runAggregation('master_asal_pesanan', null, null),
      runAggregation('master_status_shopee', null, null),
      runAggregation('master_group_sablon', null, null),
      runAggregation('master_helper', null, null),
      runAggregation('master_tugas_helper', null, null)
    ]);
    return {
      produkCount: results[0] && typeof results[0].count === 'number' ? results[0].count : null,
      kategoriCount: results[1] && typeof results[1].count === 'number' ? results[1].count : null,
      expedisiCount: results[2] && typeof results[2].count === 'number' ? results[2].count : null,
      asalPesananCount: results[3] && typeof results[3].count === 'number' ? results[3].count : null,
      statusShopeeCount: results[4] && typeof results[4].count === 'number' ? results[4].count : null,
      groupSablonCount: results[5] && typeof results[5].count === 'number' ? results[5].count : null,
      helperCount: results[6] && typeof results[6].count === 'number' ? results[6].count : null,
      tugasHelperCount: results[7] && typeof results[7].count === 'number' ? results[7].count : null
    };
  },

  fetchMasterOverviewStats: async function () {
    return await this.fetchMasterCounts();
  },

  fetchSidebarCounts: async function (user) {
    var isSuper = Boolean(user && user.role === 'superadmin');
    var uid = (user && user.uid) || '';

    var reqFilters = isSuper
      ? [{ field: 'status', op: 'EQUAL', value: 'pending' }]
      : uid
        ? [
            { field: 'involvedUids', op: 'ARRAY_CONTAINS', value: uid },
            { field: 'status', op: 'EQUAL', value: 'pending' }
          ]
        : null;

    var results = await Promise.all([
      runAggregation('pesanan', null, null),
      runAggregation('pesanan', [{ field: 'statusSelesai', op: 'EQUAL', value: false }], null),
      runAggregation('sablon', [{ field: 'statusSelesai', op: 'EQUAL', value: false }], null),
      this.fetchMasterCounts(),
      isSuper ? runAggregation('users', null, null) : Promise.resolve({ count: 0 }),
      reqFilters ? runAggregation('kontribusi_requests', reqFilters, null) : Promise.resolve({ count: 0 })
    ]);

    var master = results[3] || {};
    return {
      pesananCount: results[0] && typeof results[0].count === 'number' ? results[0].count : 0,
      activePesananCount: results[1] && typeof results[1].count === 'number' ? results[1].count : 0,
      sablonCount: results[2] && typeof results[2].count === 'number' ? results[2].count : 0,
      produkCount: typeof master.produkCount === 'number' ? master.produkCount : 0,
      kategoriCount: typeof master.kategoriCount === 'number' ? master.kategoriCount : 0,
      expedisiCount: typeof master.expedisiCount === 'number' ? master.expedisiCount : 0,
      asalPesananCount: typeof master.asalPesananCount === 'number' ? master.asalPesananCount : 0,
      statusShopeeCount: typeof master.statusShopeeCount === 'number' ? master.statusShopeeCount : 0,
      groupSablonCount: typeof master.groupSablonCount === 'number' ? master.groupSablonCount : 0,
      helperCount: typeof master.helperCount === 'number' ? master.helperCount : 0,
      tugasHelperCount: typeof master.tugasHelperCount === 'number' ? master.tugasHelperCount : 0,
      usersCount: results[4] && typeof results[4].count === 'number' ? results[4].count : 0,
      boronganBadgeCount: results[5] && typeof results[5].count === 'number' ? results[5].count : 0
    };
  },

  fetchDashboardStats: async function () {
    var results = await Promise.all([
      this.fetchPesananStats(),
      this.fetchSablonStats(),
      this.fetchMasterCounts()
    ]);
    var p = results[0] || {};
    var s = results[1] || {};
    var m = results[2] || {};
    return {
      totalPesanan: p.totalPesanan,
      activePesanan: p.activePesanan,
      donePesanan: p.donePesanan,
      totalPcs: p.totalPcs,
      activePcs: p.activePcs,
      overduePesanan: p.overduePesanan,
      urgentPesanan: p.urgentPesanan,
      unscheduledPesanan: p.unscheduledPesanan,
      totalSablon: s.totalSablon,
      activeSablon: s.activeSablon,
      doneSablon: s.doneSablon,
      produkCount: m.produkCount,
      expedisiCount: m.expedisiCount
    };
  },

  fetchStatusShopeeCounts: async function (statusNames, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var onlyActive = Boolean(opts.onlyActive);
    var cleanNames = [];
    var seen = {};
    (Array.isArray(statusNames) ? statusNames : []).forEach(function (nm) {
      var clean = String(nm || '').trim();
      if (clean && !seen[clean]) {
        seen[clean] = true;
        cleanNames.push(clean);
      }
    });

    var activeFilter = onlyActive
      ? [{ field: 'statusSelesai', op: 'EQUAL', value: false }]
      : null;

    var tasks = [
      runAggregation('pesanan', activeFilter, null),
      runAggregation(
        'pesanan',
        (activeFilter || []).concat([
          { field: 'namaStatusShopee', op: 'EQUAL', value: '' }
        ]),
        null
      )
    ];

    cleanNames.forEach(function (nm) {
      tasks.push(
        runAggregation(
          'pesanan',
          (activeFilter || []).concat([
            { field: 'namaStatusShopee', op: 'EQUAL', value: nm }
          ]),
          null
        )
      );
    });

    var results = await Promise.all(tasks);
    var allRes = results[0];
    var emptyRes = results[1];
    var byStatus = {};
    var missingAnyComposite = emptyRes === null;

    cleanNames.forEach(function (nm, idx) {
      var res = results[2 + idx];
      if (res && typeof res.count === 'number') {
        byStatus[nm] = res.count;
      } else {
        byStatus[nm] = null;
        missingAnyComposite = true;
      }
    });

    // Fallback bila filter gabungan statusSelesai == false + namaStatusShopee belum punya composite index
    if (onlyActive && missingAnyComposite) {
      try {
        var db = ZcpFirebase && ZcpFirebase.getDb();
        if (db) {
          var q = db.collection('pesanan').where('statusSelesai', '==', false);
          var snap;
          try {
            snap = await q.get({ source: 'server' });
          } catch (srcErr) {
            snap = await q.get();
          }
          var tallyEmpty = 0;
          var tallyMap = {};
          cleanNames.forEach(function (nm) {
            tallyMap[nm] = 0;
          });
          snap.docs.forEach(function (doc) {
            var data = doc.data() || {};
            var stName = String(data.namaStatusShopee || '').trim();
            if (!stName) {
              tallyEmpty += 1;
            } else {
              tallyMap[stName] = (tallyMap[stName] || 0) + 1;
            }
          });
          return {
            all: snap.docs.length,
            empty: tallyEmpty,
            byStatus: tallyMap
          };
        }
      } catch (fallbackErr) {
        // Abaikan jika fallback gagal; kembalikan hasil agregasi parsial
      }
    }

    return {
      all: allRes && typeof allRes.count === 'number' ? allRes.count : null,
      empty: emptyRes && typeof emptyRes.count === 'number' ? emptyRes.count : null,
      byStatus: byStatus
    };
  }
};

export default ZcpStatsService;
