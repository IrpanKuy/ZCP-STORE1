/**
 * Service Firestore untuk Log Pencatatan Tugas Helper di Menu Gaji
 */
import { ZcpFirebase } from '../firebase-config.js';
import { ZcpActivityLogService } from './activityLogService.js';
import { ZcpAttendanceService } from './attendanceService.js';

var HELPER_TASK_LOGS_COLLECTION = 'helper_task_logs';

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

function mapHelperTaskDoc(doc) {
  var data = doc.data() || {};
  return {
    id: doc.id,
    helperId: data.helperId || '',
    namaHelper: data.namaHelper || '',
    tugasId: data.tugasId || '',
    namaTugas: data.namaTugas || '',
    bayaran: Math.max(0, Math.round(Number(data.bayaran) || 0)),
    tanggal: data.tanggal || '',
    recordedByUid: data.recordedByUid || '',
    recordedByName: data.recordedByName || '',
    recordedByRole: data.recordedByRole || '',
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null
  };
}

export const ZcpHelperTaskService = {
  subscribeHelperTasks: function (onData, onError) {
    var db = getDbOrThrow();
    return db
      .collection(HELPER_TASK_LOGS_COLLECTION)
      .orderBy('createdAt', 'desc')
      .limit(300)
      .onSnapshot(
        function (snapshot) {
          onData(snapshot.docs.map(mapHelperTaskDoc));
        },
        function (error) {
          if (typeof onError === 'function') {
            onError(error);
          }
        }
      );
  },

  addHelperTaskLog: async function (params) {
    var db = getDbOrThrow();
    var actor = getActor();
    var helper = params && params.helper;
    var tugas = params && params.tugas;

    if (!helper || !helper.id || !helper.namaHelper) {
      throw new Error('Pilih nama helper terlebih dahulu.');
    }
    if (!tugas || !tugas.id || !tugas.namaTugas) {
      throw new Error('Pilih tugas helper terlebih dahulu.');
    }

    var rawBayaran = Number(tugas.bayaran);
    if (!isFinite(rawBayaran) || rawBayaran < 0) {
      throw new Error('Nominal bayaran tugas helper tidak valid.');
    }
    var bayaran = Math.round(rawBayaran);
    var tanggal =
      params && params.tanggal
        ? String(params.tanggal).trim()
        : ZcpAttendanceService.toYmd(new Date());

    var ts = ZcpFirebase.serverTimestamp();
    var res = await db.collection(HELPER_TASK_LOGS_COLLECTION).add({
      helperId: String(helper.id).trim(),
      namaHelper: String(helper.namaHelper).trim(),
      tugasId: String(tugas.id).trim(),
      namaTugas: String(tugas.namaTugas).trim(),
      bayaran: bayaran,
      tanggal: tanggal,
      recordedByUid: actor.uid || '',
      recordedByName: actor.nama || actor.email || 'Karyawan',
      recordedByRole: actor.role || 'karyawan',
      createdAt: ts,
      updatedAt: ts
    });

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'CREATE',
        module: 'Gaji',
        targetName: helper.namaHelper + ' — ' + tugas.namaTugas,
        details: 'Catat tugas helper (Bayaran: Rp ' + bayaran.toLocaleString('id-ID') + ')'
      });
    }

    return res;
  },

  deleteHelperTaskLog: async function (id, label) {
    var db = getDbOrThrow();
    if (!id) {
      throw new Error('ID catatan tugas helper tidak valid.');
    }
    await db.collection(HELPER_TASK_LOGS_COLLECTION).doc(id).delete();

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'DELETE',
        module: 'Gaji',
        targetName: label || id,
        details: 'Menghapus catatan tugas helper'
      });
    }
  }
};

export default ZcpHelperTaskService;
