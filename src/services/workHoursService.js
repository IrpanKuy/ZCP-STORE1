/**
 * Service Firestore untuk Pencatatan Jam Kerja Karyawan Perjam
 */
import { ZcpFirebase } from '../firebase-config.js';
import { ZcpActivityLogService } from './activityLogService.js';
import { ZcpAttendanceService } from './attendanceService.js';

var JAM_KERJA_COLLECTION = 'jam_kerja';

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

function makeWorkHourDocId(uid, ymd) {
  return String(uid || '').trim() + '_' + String(ymd || '').trim();
}

function mapWorkHourDoc(doc) {
  var data = doc.data() || {};
  var jamNum = Number(data.jam);
  return {
    id: doc.id,
    uid: data.uid || '',
    nama: data.nama || '',
    tanggal: data.tanggal || '',
    weekKey: data.weekKey || '',
    jam: isFinite(jamNum) ? Math.max(0, Math.min(24, jamNum)) : 0,
    catatan: data.catatan || '',
    updatedByUid: data.updatedByUid || '',
    updatedByName: data.updatedByName || '',
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null
  };
}

export const ZcpWorkHoursService = {
  makeWorkHourDocId: makeWorkHourDocId,

  subscribeJamKerja: function (user, onData, onError) {
    var db = getDbOrThrow();
    if (!user || !user.uid) {
      onData([]);
      return function () {};
    }
    var isSuper = user.role === 'superadmin';
    // Hindari composite index: non-superadmin query by uid lalu sort di JS
    var query = isSuper
      ? db.collection(JAM_KERJA_COLLECTION).orderBy('tanggal', 'desc').limit(500)
      : db.collection(JAM_KERJA_COLLECTION).where('uid', '==', user.uid).limit(200);

    return query.onSnapshot(
      function (snapshot) {
        var list = snapshot.docs.map(mapWorkHourDoc);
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

  saveWorkHour: async function (params) {
    var db = getDbOrThrow();
    var actor = getActor();
    var isSuper = Boolean((params && params.isSuperadmin) || actor.role === 'superadmin');

    var uid = String((params && params.uid) || '').trim();
    var nama = String((params && params.nama) || '').trim();
    var tanggal = String((params && params.tanggal) || '').trim();
    var catatan = String((params && params.catatan) || '').trim();
    var rawJam = Number(params && params.jam);
    var isAbsent = Boolean(params && params.isAbsent);

    if (!uid) throw new Error('UID karyawan tidak valid.');
    var dt = ZcpAttendanceService.parseYmdLocal(tanggal);
    if (!dt) throw new Error('Tanggal tidak valid.');
    if (!isFinite(rawJam) || rawJam < 0 || rawJam > 24) {
      throw new Error('Jumlah jam kerja harus antara 0 sampai 24 jam.');
    }
    if (isAbsent) {
      throw new Error(
        'Tidak dapat mengisi jam kerja karena karyawan absen (tidak masuk / izin) pada tanggal ini.'
      );
    }

    var targetWeek = ZcpAttendanceService.toIsoWeekString(dt);
    var currentWeek = ZcpAttendanceService.toIsoWeekString(new Date());
    if (!isSuper && targetWeek !== currentWeek) {
      throw new Error('Pencatatan jam kerja karyawan hanya dapat dilakukan untuk hari pada minggu ini saja.');
    }
    if (!isSuper && actor.uid && actor.uid !== uid) {
      throw new Error('Anda hanya dapat mencatat jam kerja untuk akun Anda sendiri.');
    }

    var jam = Math.round(rawJam * 100) / 100;
    var docId = makeWorkHourDocId(uid, tanggal);
    var docRef = db.collection(JAM_KERJA_COLLECTION).doc(docId);
    var existing = await docRef.get();
    var ts = ZcpFirebase.serverTimestamp();

    var payload = {
      uid: uid,
      nama: nama || 'Karyawan',
      tanggal: tanggal,
      weekKey: targetWeek,
      jam: jam,
      catatan: catatan,
      updatedByUid: actor.uid || '',
      updatedByName: actor.nama || actor.email || 'Karyawan',
      updatedAt: ts
    };
    if (!existing.exists) {
      payload.createdAt = ts;
    }

    await docRef.set(payload, { merge: true });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: existing.exists ? 'UPDATE' : 'CREATE',
        module: 'Gaji',
        targetName: nama || uid,
        details: 'Catat jam kerja ' + tanggal + ': ' + jam + ' jam'
      });
    }

    return docId;
  },

  deleteWorkHour: async function (uid, tanggal, targetName) {
    var db = getDbOrThrow();
    if (!uid || !tanggal) {
      throw new Error('Data jam kerja tidak valid.');
    }
    var docId = makeWorkHourDocId(uid, tanggal);
    await db.collection(JAM_KERJA_COLLECTION).doc(docId).delete();

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'DELETE',
        module: 'Gaji',
        targetName: targetName || uid,
        details: 'Menghapus catatan jam kerja tanggal ' + tanggal
      });
    }
  }
};

export default ZcpWorkHoursService;
