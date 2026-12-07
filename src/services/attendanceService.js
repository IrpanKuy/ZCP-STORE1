/**
 * Service Firestore & Helper Kalender/Gaji Pokok untuk Menu Absensi
 */
import { ZcpFirebase } from '../firebase-config.js';
import { ZcpActivityLogService } from './activityLogService.js';

var ABSENSI_COLLECTION = 'absensi';
var ABSENSI_WEEKS_COLLECTION = 'absensi_weeks';
var DAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
var SHORT_DAY_NAMES_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
var SHORT_MONTH_NAMES_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des'
];

function getDbOrThrow() {
  var db = ZcpFirebase && ZcpFirebase.getDb();
  if (!db) {
    throw new Error('Firebase belum dikonfigurasi.');
  }
  return db;
}

function getActor() {
  return (ZcpActivityLogService && ZcpActivityLogService.getCurrentActor()) || {};
}

function pad2(n) {
  return n < 10 ? '0' + n : String(n);
}

function toYmd(date) {
  var d = date instanceof Date ? date : new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function parseYmdLocal(ymd) {
  if (!ymd || typeof ymd !== 'string') return null;
  var parts = ymd.split('-');
  if (parts.length !== 3) return null;
  var y = parseInt(parts[0], 10);
  var m = parseInt(parts[1], 10);
  var d = parseInt(parts[2], 10);
  if (!y || !m || !d) return null;
  var dt = new Date(y, m - 1, d, 0, 0, 0, 0);
  return isNaN(dt.getTime()) ? null : dt;
}

function shiftYmd(ymd, deltaDays) {
  var d = parseYmdLocal(ymd) || new Date();
  d.setDate(d.getDate() + (Number(deltaDays) || 0));
  return toYmd(d);
}

function formatShortDate(date) {
  var d = date instanceof Date ? date : parseYmdLocal(date);
  if (!d) return '-';
  return d.getDate() + ' ' + SHORT_MONTH_NAMES_ID[d.getMonth()] + ' ' + d.getFullYear();
}

function toIsoWeekString(date) {
  var src = date instanceof Date ? date : parseYmdLocal(date) || new Date();
  var d = new Date(src.getFullYear(), src.getMonth(), src.getDate());
  var dayNum = d.getDay() || 7;
  d.setDate(d.getDate() + 4 - dayNum);
  var yearStart = new Date(d.getFullYear(), 0, 1);
  var weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return d.getFullYear() + '-W' + pad2(weekNo);
}

function getIsoWeekRange(weekStr) {
  var m = /^(\d{4})-W(\d{2})$/.exec(String(weekStr || ''));
  if (!m) return null;
  var year = parseInt(m[1], 10);
  var week = parseInt(m[2], 10);
  if (!year || !week) return null;
  var jan4 = new Date(year, 0, 4, 0, 0, 0, 0);
  var jan4Day = jan4.getDay() || 7;
  var week1Monday = new Date(year, 0, 4 - (jan4Day - 1), 0, 0, 0, 0);
  var start = new Date(week1Monday.getTime());
  start.setDate(week1Monday.getDate() + (week - 1) * 7);
  var end = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate() + 6,
    23,
    59,
    59,
    999
  );
  return { start: start, end: end, week: week, year: year };
}

function shiftIsoWeek(weekStr, deltaWeeks) {
  var range = getIsoWeekRange(weekStr);
  var base = range ? new Date(range.start.getTime()) : new Date();
  base.setDate(base.getDate() + (Number(deltaWeeks) || 0) * 7);
  return toIsoWeekString(base);
}

function getWeekDays(weekStr) {
  var targetWeek = weekStr || toIsoWeekString(new Date());
  var range = getIsoWeekRange(targetWeek) || getIsoWeekRange(toIsoWeekString(new Date()));
  var todayYmd = toYmd(new Date());
  var days = [];
  for (var i = 0; i < 7; i++) {
    var dt = new Date(
      range.start.getFullYear(),
      range.start.getMonth(),
      range.start.getDate() + i,
      0,
      0,
      0,
      0
    );
    var ymd = toYmd(dt);
    days.push({
      ymd: ymd,
      date: dt,
      dayName: DAY_NAMES_ID[dt.getDay()],
      shortDayName: SHORT_DAY_NAMES_ID[dt.getDay()],
      shortLabel: dt.getDate() + ' ' + SHORT_MONTH_NAMES_ID[dt.getMonth()],
      isToday: ymd === todayYmd,
      isFuture: ymd > todayYmd
    });
  }
  return days;
}

function enumerateYmdRange(startDate, endDate) {
  var start = startDate instanceof Date ? new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()) : null;
  var end = endDate instanceof Date ? new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()) : null;
  if (!start || !end || start.getTime() > end.getTime()) return [];

  var list = [];
  var cursor = new Date(start.getTime());
  var MAX_DAYS = 730;
  while (cursor.getTime() <= end.getTime() && list.length < MAX_DAYS) {
    list.push(toYmd(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return list;
}

function enumerateIsoWeeksInRange(startDate, endDate) {
  var days = enumerateYmdRange(startDate, endDate);
  var seen = {};
  var weeks = [];
  for (var i = 0; i < days.length; i++) {
    var dt = parseYmdLocal(days[i]);
    if (!dt) continue;
    var wkKey = toIsoWeekString(dt);
    if (!seen[wkKey]) {
      seen[wkKey] = true;
      var range = getIsoWeekRange(wkKey);
      weeks.push({
        weekKey: wkKey,
        mondayYmd: range ? toYmd(range.start) : days[i],
        sundayYmd: range ? toYmd(range.end) : days[i],
        label: range
          ? 'Minggu ke-' +
            range.week +
            ' (' +
            formatShortDate(range.start) +
            ' – ' +
            formatShortDate(range.end) +
            ')'
          : wkKey
      });
    }
  }
  return weeks;
}

function makeAttendanceDocId(uid, mode, periodKey) {
  var cleanUid = String(uid || '').trim();
  var cleanMode = mode === 'mingguan' ? 'week' : 'day';
  var cleanKey = String(periodKey || '').trim();
  return cleanUid + '_' + cleanMode + '_' + cleanKey;
}

function buildAttendanceMap(records) {
  var map = {};
  (Array.isArray(records) ? records : []).forEach(function (rec) {
    if (!rec) return;
    var docId = rec.id || makeAttendanceDocId(rec.uid, rec.mode, rec.periodKey || rec.tanggal);
    if (docId) {
      map[docId] = rec;
    }
  });
  return map;
}

function getDayAttendanceRecord(uid, ymd, userObj, attendanceMap) {
  if (!uid || !ymd || !attendanceMap) return null;
  var isWeekly = userObj && userObj.tipeGajiPokok === 'mingguan';
  if (isWeekly) {
    var dt = parseYmdLocal(ymd);
    if (dt) {
      var wkKey = toIsoWeekString(dt);
      var wkRec = attendanceMap[makeAttendanceDocId(uid, 'mingguan', wkKey)];
      if (wkRec) return wkRec;
    }
  }
  return attendanceMap[makeAttendanceDocId(uid, 'harian', ymd)] || null;
}

function getDayAttendanceStatus(uid, ymd, userObj, attendanceMap) {
  if (!uid || !ymd || !attendanceMap) return null;
  var isWeekly = userObj && userObj.tipeGajiPokok === 'mingguan';
  if (isWeekly) {
    var dt = parseYmdLocal(ymd);
    if (dt) {
      var wkKey = toIsoWeekString(dt);
      var wkRec = attendanceMap[makeAttendanceDocId(uid, 'mingguan', wkKey)];
      if (wkRec && wkRec.status) {
        return wkRec.status;
      }
    }
    var fallbackRec = attendanceMap[makeAttendanceDocId(uid, 'harian', ymd)];
    if (fallbackRec && fallbackRec.status) {
      return fallbackRec.status;
    }
    return null;
  }
  var dayRec = attendanceMap[makeAttendanceDocId(uid, 'harian', ymd)];
  return (dayRec && dayRec.status) || null;
}

function getWeekAttendanceStatus(uid, weekKey, attendanceMap) {
  if (!uid || !weekKey || !attendanceMap) return null;
  var rec = attendanceMap[makeAttendanceDocId(uid, 'mingguan', weekKey)];
  return (rec && rec.status) || null;
}

function isAbsentOnDate(uid, ymd, userObj, attendanceMap) {
  var st = getDayAttendanceStatus(uid, ymd, userObj, attendanceMap);
  return st === 'tidak_masuk' || st === 'izin';
}

function extractJsDate(ts) {
  if (!ts) return null;
  if (typeof ts.toDate === 'function') {
    var td = ts.toDate();
    return td && !isNaN(td.getTime()) ? td : null;
  }
  if (typeof ts === 'object' && typeof ts.seconds === 'number') {
    var sd = new Date(ts.seconds * 1000);
    return !isNaN(sd.getTime()) ? sd : null;
  }
  var d = ts instanceof Date ? ts : new Date(ts);
  return !isNaN(d.getTime()) ? d : null;
}

function computeBaseSalaryForRange(userObj, rangeStart, rangeEnd, attendanceMap) {
  var mode = userObj && userObj.tipeGajiPokok === 'mingguan' ? 'mingguan' : 'harian';
  var nominal = Math.max(0, Math.round(Number(userObj && userObj.gajiPokok) || 0));
  var uid = (userObj && (userObj.uid || userObj.id)) || '';

  var now = new Date();
  var todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  var effStart = null;
  if (rangeStart instanceof Date) {
    effStart = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), rangeStart.getDate(), 0, 0, 0, 0);
  } else {
    var createdDt = extractJsDate(userObj && userObj.createdAt);
    if (createdDt) {
      effStart = new Date(createdDt.getFullYear(), createdDt.getMonth(), createdDt.getDate(), 0, 0, 0, 0);
    } else {
      var curWk = getIsoWeekRange(toIsoWeekString(now));
      effStart = curWk ? curWk.start : todayStart;
    }
  }

  var effEnd = todayStart;
  if (rangeEnd instanceof Date) {
    var reDay = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), rangeEnd.getDate(), 0, 0, 0, 0);
    if (reDay.getTime() < effEnd.getTime()) {
      effEnd = reDay;
    }
  }

  if (!uid || effStart.getTime() > effEnd.getTime()) {
    return {
      mode: mode,
      nominal: nominal,
      totalUnits: 0,
      presentUnits: 0,
      absentUnits: 0,
      izinUnits: 0,
      tidakMasukUnits: 0,
      amount: 0
    };
  }

  var presentUnits = 0;
  var absentUnits = 0;
  var izinUnits = 0;
  var tidakMasukUnits = 0;
  var totalUnits = 0;

  if (mode === 'mingguan') {
    var weeks = enumerateIsoWeeksInRange(effStart, effEnd);
    for (var w = 0; w < weeks.length; w++) {
      var wst = getWeekAttendanceStatus(uid, weeks[w].weekKey, attendanceMap);
      if (wst === null) continue;
      totalUnits++;
      if (wst === 'tidak_masuk') {
        absentUnits++;
        tidakMasukUnits++;
      } else if (wst === 'izin') {
        absentUnits++;
        izinUnits++;
      } else {
        presentUnits++;
      }
    }
  } else {
    var days = enumerateYmdRange(effStart, effEnd);
    for (var d = 0; d < days.length; d++) {
      var dst = getDayAttendanceStatus(uid, days[d], userObj, attendanceMap);
      if (dst === null) continue;
      totalUnits++;
      if (dst === 'tidak_masuk') {
        absentUnits++;
        tidakMasukUnits++;
      } else if (dst === 'izin') {
        absentUnits++;
        izinUnits++;
      } else {
        presentUnits++;
      }
    }
  }

  return {
    mode: mode,
    nominal: nominal,
    totalUnits: totalUnits,
    presentUnits: presentUnits,
    absentUnits: absentUnits,
    izinUnits: izinUnits,
    tidakMasukUnits: tidakMasukUnits,
    amount: presentUnits * nominal
  };
}

function mapAbsensiDoc(doc) {
  var data = doc.data() || {};
  return {
    id: doc.id,
    uid: data.uid || '',
    nama: data.nama || '',
    mode: data.mode === 'mingguan' ? 'mingguan' : 'harian',
    periodKey: data.periodKey || data.tanggal || '',
    tanggal: data.tanggal || '',
    weekKey: data.weekKey || '',
    status: data.status || 'masuk',
    alasan: data.alasan || '',
    recordedByUid: data.recordedByUid || '',
    recordedByName: data.recordedByName || '',
    recordedByRole: data.recordedByRole || '',
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null
  };
}

export const ZcpAttendanceService = {
  toYmd: toYmd,
  parseYmdLocal: parseYmdLocal,
  shiftYmd: shiftYmd,
  formatShortDate: formatShortDate,
  toIsoWeekString: toIsoWeekString,
  getIsoWeekRange: getIsoWeekRange,
  shiftIsoWeek: shiftIsoWeek,
  getWeekDays: getWeekDays,
  enumerateYmdRange: enumerateYmdRange,
  enumerateIsoWeeksInRange: enumerateIsoWeeksInRange,
  makeAttendanceDocId: makeAttendanceDocId,
  buildAttendanceMap: buildAttendanceMap,
  getDayAttendanceRecord: getDayAttendanceRecord,
  getDayAttendanceStatus: getDayAttendanceStatus,
  getWeekAttendanceStatus: getWeekAttendanceStatus,
  isAbsentOnDate: isAbsentOnDate,
  computeBaseSalaryForRange: computeBaseSalaryForRange,

  subscribeAbsensi: function (user, onData, onError) {
    var db = getDbOrThrow();
    if (!user || !user.uid) {
      onData([]);
      return function () {};
    }
    var isSuper = user.role === 'superadmin';
    // Hindari composite index: non-superadmin query by uid lalu sort di JS
    var query = isSuper
      ? db.collection(ABSENSI_COLLECTION).orderBy('tanggal', 'desc').limit(500)
      : db.collection(ABSENSI_COLLECTION).where('uid', '==', user.uid).limit(300);

    return query.onSnapshot(
      function (snapshot) {
        var list = snapshot.docs.map(mapAbsensiDoc);
        if (!isSuper) {
          list.sort(function (a, b) {
            return String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
          });
        }
        onData(list);
      },
      function (error) {
        if (typeof onError === 'function') {
          onError(error);
        }
      }
    );
  },

  setAttendanceStatus: async function (params) {
    var db = getDbOrThrow();
    var actor = getActor();
    var isSuper = actor.role === 'superadmin';

    var uid = String((params && params.uid) || '').trim();
    var nama = String((params && params.nama) || '').trim();
    var mode = params && params.mode === 'mingguan' ? 'mingguan' : 'harian';
    var periodKey = String((params && params.periodKey) || '').trim();
    var status = String((params && params.status) || '').trim();
    var alasan = String((params && params.alasan) || '').trim();

    if (!uid) throw new Error('UID karyawan tidak valid.');
    if (!periodKey) throw new Error('Periode absensi tidak valid.');
    if (['masuk', 'tidak_masuk', 'izin'].indexOf(status) === -1) {
      throw new Error('Status absensi tidak valid.');
    }

    if (!isSuper) {
      if (!actor.uid || actor.uid !== uid) {
        throw new Error('Anda hanya dapat mencatat absensi untuk akun Anda sendiri.');
      }
      if (status === 'masuk') {
        throw new Error('Hanya Superadmin yang dapat mengubah status menjadi Masuk.');
      }
    }

    var tanggal = periodKey;
    var weekKey = '';
    if (mode === 'mingguan') {
      var wkRange = getIsoWeekRange(periodKey);
      if (!wkRange) {
        throw new Error('Format minggu absensi tidak valid.');
      }
      tanggal = toYmd(wkRange.start);
      weekKey = periodKey;
    } else {
      var dt = parseYmdLocal(periodKey);
      if (!dt) {
        throw new Error('Format tanggal absensi tidak valid.');
      }
      weekKey = toIsoWeekString(dt);
    }

    var currentWeek = toIsoWeekString(new Date());
    if (weekKey !== currentWeek) {
      throw new Error('Absensi hanya dapat diubah untuk minggu ini saja.');
    }

    var docId = makeAttendanceDocId(uid, mode, periodKey);
    var docRef = db.collection(ABSENSI_COLLECTION).doc(docId);
    var existing = await docRef.get();
    if (!isSuper && !existing.exists) {
      throw new Error('Data absensi minggu ini belum dibuat oleh Superadmin.');
    }
    var ts = ZcpFirebase.serverTimestamp();

    var docPayload = {
      uid: uid,
      nama: nama || 'Karyawan',
      mode: mode,
      periodKey: periodKey,
      tanggal: tanggal,
      weekKey: weekKey,
      status: status,
      alasan: alasan,
      recordedByUid: actor.uid || '',
      recordedByName: actor.nama || actor.email || (isSuper ? 'Superadmin' : 'Karyawan'),
      recordedByRole: actor.role || 'karyawan',
      updatedAt: ts
    };
    if (!existing.exists) {
      docPayload.createdAt = ts;
    }

    await docRef.set(docPayload, { merge: true });

    if (ZcpActivityLogService) {
      var statusLabel =
        status === 'izin' ? 'Izin' : status === 'tidak_masuk' ? 'Tidak Masuk' : 'Masuk';
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Absensi',
        targetName: nama || uid,
        details:
          'Status ' +
          statusLabel +
          ' (' +
          (mode === 'mingguan' ? 'Minggu ' + periodKey : periodKey) +
          ')' +
          (alasan ? ' — ' + alasan : '')
      });
    }

    return docId;
  },

  fetchGeneratedWeek: async function (weekKey) {
    var db = getDbOrThrow();
    var wk = String(weekKey || toIsoWeekString(new Date())).trim();
    if (!wk) return null;
    var doc = await db.collection(ABSENSI_WEEKS_COLLECTION).doc(wk).get();
    if (!doc.exists) return null;
    var data = doc.data() || {};
    return Object.assign({ weekKey: doc.id }, data);
  },

  subscribeGeneratedWeeks: function (onData, onError) {
    var db = getDbOrThrow();
    return db
      .collection(ABSENSI_WEEKS_COLLECTION)
      .orderBy('mondayYmd', 'desc')
      .limit(100)
      .onSnapshot(
        function (snapshot) {
          var list = snapshot.docs.map(function (doc) {
            var data = doc.data() || {};
            return {
              weekKey: doc.id,
              mondayYmd: data.mondayYmd || '',
              sundayYmd: data.sundayYmd || '',
              employeeCount: Number(data.employeeCount) || 0,
              generatedByUid: data.generatedByUid || '',
              generatedByName: data.generatedByName || '',
              generatedAt: data.generatedAt || null,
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

  generateWeeklyAttendance: async function (employees, weekKey) {
    var db = getDbOrThrow();
    var actor = getActor();
    if (actor.role !== 'superadmin') {
      throw new Error('Hanya Superadmin yang dapat membuat data absensi mingguan.');
    }

    var currentWeek = toIsoWeekString(new Date());
    var targetWeek = String(weekKey || currentWeek).trim();
    if (targetWeek !== currentWeek) {
      throw new Error('Data absensi mingguan hanya dapat dibuat untuk minggu ini.');
    }

    var wkRange = getIsoWeekRange(targetWeek);
    if (!wkRange) {
      throw new Error('Format minggu tidak valid.');
    }
    var mondayYmd = toYmd(wkRange.start);
    var sundayYmd = toYmd(wkRange.end);
    var days = getWeekDays(targetWeek);

    var activeStaff = (Array.isArray(employees) ? employees : []).filter(function (u) {
      return u && u.uid && u.active !== false && (u.role === 'karyawan' || u.role === 'admin');
    });

    // Single-field query untuk mengecek dokumen yang sudah ada di minggu ini agar tidak menimpa izin/tidak_masuk
    var existingSnap = await db
      .collection(ABSENSI_COLLECTION)
      .where('weekKey', '==', targetWeek)
      .get();
    var existingIdMap = {};
    existingSnap.docs.forEach(function (doc) {
      existingIdMap[doc.id] = true;
    });

    var weekMetaRef = db.collection(ABSENSI_WEEKS_COLLECTION).doc(targetWeek);
    var weekMetaSnap = await weekMetaRef.get();
    var ts = ZcpFirebase.serverTimestamp();
    var ops = [];

    activeStaff.forEach(function (emp) {
      var mode = emp.tipeGajiPokok === 'mingguan' ? 'mingguan' : 'harian';
      if (mode === 'mingguan') {
        var wkDocId = makeAttendanceDocId(emp.uid, 'mingguan', targetWeek);
        if (!existingIdMap[wkDocId]) {
          ops.push({
            ref: db.collection(ABSENSI_COLLECTION).doc(wkDocId),
            data: {
              uid: emp.uid,
              nama: emp.nama || emp.email || 'Karyawan',
              mode: 'mingguan',
              periodKey: targetWeek,
              tanggal: mondayYmd,
              weekKey: targetWeek,
              status: 'masuk',
              alasan: '',
              recordedByUid: actor.uid || '',
              recordedByName: 'Sistem (Generate Mingguan)',
              recordedByRole: 'system',
              createdAt: ts,
              updatedAt: ts
            }
          });
        }
      } else {
        days.forEach(function (d) {
          var dayDocId = makeAttendanceDocId(emp.uid, 'harian', d.ymd);
          if (!existingIdMap[dayDocId]) {
            ops.push({
              ref: db.collection(ABSENSI_COLLECTION).doc(dayDocId),
              data: {
                uid: emp.uid,
                nama: emp.nama || emp.email || 'Karyawan',
                mode: 'harian',
                periodKey: d.ymd,
                tanggal: d.ymd,
                weekKey: targetWeek,
                status: 'masuk',
                alasan: '',
                recordedByUid: actor.uid || '',
                recordedByName: 'Sistem (Generate Mingguan)',
                recordedByRole: 'system',
                createdAt: ts,
                updatedAt: ts
              }
            });
          }
        });
      }
    });

    var weekMetaPayload = {
      weekKey: targetWeek,
      mondayYmd: mondayYmd,
      sundayYmd: sundayYmd,
      employeeCount: activeStaff.length,
      generatedByUid: actor.uid || '',
      generatedByName: actor.nama || actor.email || 'Superadmin',
      updatedAt: ts
    };
    if (!weekMetaSnap.exists) {
      weekMetaPayload.generatedAt = ts;
    }
    ops.push({ ref: weekMetaRef, data: weekMetaPayload, merge: true });

    var CHUNK_SIZE = 400;
    for (var i = 0; i < ops.length; i += CHUNK_SIZE) {
      var chunk = ops.slice(i, i + CHUNK_SIZE);
      var batch = db.batch();
      for (var j = 0; j < chunk.length; j++) {
        if (chunk[j].merge) {
          batch.set(chunk[j].ref, chunk[j].data, { merge: true });
        } else {
          batch.set(chunk[j].ref, chunk[j].data);
        }
      }
      await batch.commit();
    }

    var createdCount = Math.max(0, ops.length - 1);
    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'CREATE',
        module: 'Absensi',
        targetName: 'Minggu ' + targetWeek,
        details:
          'Generate absensi mingguan (' +
          activeStaff.length +
          ' karyawan/admin, ' +
          createdCount +
          ' entri baru)'
      });
    }

    return {
      weekKey: targetWeek,
      createdCount: createdCount,
      employeeCount: activeStaff.length
    };
  }
};

export default ZcpAttendanceService;
