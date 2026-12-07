/**
 * Service Firestore & Firebase Auth untuk Manajemen Akun Karyawan / Admin / Superadmin
 */
import { ZcpFirebase } from '../firebase-config.js';
import { ZcpActivityLogService } from './activityLogService.js';

var USERS_COLLECTION = 'users';

function getDbOrThrow() {
  var db = ZcpFirebase && ZcpFirebase.getDb();
  if (!db) {
    throw new Error('Firebase belum dikonfigurasi.');
  }
  return db;
}

function normalizeMoney(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') {
    return isFinite(val) ? Math.max(0, Math.round(val)) : 0;
  }
  var cleaned = String(val).replace(/[^\d-]/g, '');
  var num = parseInt(cleaned, 10);
  return isFinite(num) ? Math.max(0, num) : 0;
}

function normalizeTipeGaji(val) {
  return String(val || '').trim().toLowerCase() === 'perjam' ? 'perjam' : 'borongan';
}

function normalizeTipeGajiPokok(val) {
  return String(val || '').trim().toLowerCase() === 'mingguan' ? 'mingguan' : 'harian';
}

function mapAuthCreateError(err) {
  var code = err && err.code ? err.code : '';
  if (code === 'auth/email-already-in-use') {
    return 'Email tersebut sudah terdaftar di Firebase Authentication.';
  }
  if (code === 'auth/invalid-email') {
    return 'Format email tidak valid.';
  }
  if (code === 'auth/weak-password') {
    return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Login Email/Password belum diaktifkan di Firebase Console.';
  }
  return (err && err.message) || 'Gagal membuat akun di Firebase Authentication.';
}
export const ZcpUserService = {
  getUserProfile: async function (authUser) {
    if (!authUser || !authUser.uid) return null;
    var db = getDbOrThrow();
    var doc = await db.collection(USERS_COLLECTION).doc(authUser.uid).get();
    var email = authUser.email || '';
    var fallbackName = email ? email.split('@')[0] : 'Superadmin';

    if (!doc.exists) {
      return {
        uid: authUser.uid,
        email: email,
        nama: fallbackName,
        role: 'superadmin',
        active: true,
        tipeGaji: 'borongan',
        boronganPerSisi: 0,
        tarifPerJam: 0,
        tipeGajiPokok: 'harian',
        gajiPokok: 0,
        isImplicitSuperadmin: true
      };
    }

    var data = doc.data() || {};
    return {
      uid: authUser.uid,
      email: data.email || email,
      nama: data.nama || fallbackName,
      role: data.role || 'karyawan',
      active: data.active !== false,
      tipeGaji: normalizeTipeGaji(data.tipeGaji),
      boronganPerSisi: normalizeMoney(data.boronganPerSisi),
      tarifPerJam: normalizeMoney(data.tarifPerJam),
      tipeGajiPokok: normalizeTipeGajiPokok(data.tipeGajiPokok),
      gajiPokok: normalizeMoney(data.gajiPokok),
      isImplicitSuperadmin: false
    };
  },

  fetchUsers: async function () {
    var db = getDbOrThrow();
    var snapshot = await db.collection(USERS_COLLECTION).orderBy('createdAt', 'desc').get();
    return snapshot.docs.map(function (doc) {
      var data = doc.data() || {};
      return {
        uid: doc.id,
        nama: data.nama || '',
        email: data.email || '',
        role: data.role || 'karyawan',
        active: data.active !== false,
        tipeGaji: normalizeTipeGaji(data.tipeGaji),
        boronganPerSisi: normalizeMoney(data.boronganPerSisi),
        tarifPerJam: normalizeMoney(data.tarifPerJam),
        tipeGajiPokok: normalizeTipeGajiPokok(data.tipeGajiPokok),
        gajiPokok: normalizeMoney(data.gajiPokok),
        createdByName: data.createdByName || '',
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
      };
    });
  },

  subscribeUsers: function (onData, onError) {
    var db = getDbOrThrow();
    return db
      .collection(USERS_COLLECTION)
      .orderBy('createdAt', 'desc')
      .onSnapshot(
        function (snapshot) {
          var list = snapshot.docs.map(function (doc) {
            var data = doc.data() || {};
            return {
              uid: doc.id,
              nama: data.nama || '',
              email: data.email || '',
              role: data.role || 'karyawan',
              active: data.active !== false,
              tipeGaji: normalizeTipeGaji(data.tipeGaji),
              boronganPerSisi: normalizeMoney(data.boronganPerSisi),
              tarifPerJam: normalizeMoney(data.tarifPerJam),
              tipeGajiPokok: normalizeTipeGajiPokok(data.tipeGajiPokok),
              gajiPokok: normalizeMoney(data.gajiPokok),
              createdByName: data.createdByName || '',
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

  createEmployeeAccount: async function (payload) {
    var db = getDbOrThrow();
    var secondaryAuth = ZcpFirebase && ZcpFirebase.getSecondaryAuth();
    if (!secondaryAuth) {
      throw new Error('Firebase Auth sekunder tidak tersedia.');
    }

    var nama = (payload.nama || '').trim();
    var email = (payload.email || '').trim().toLowerCase();
    var password = String(payload.password || '');
    var role = payload.role === 'admin' ? 'admin' : 'karyawan';
    var tipeGaji = normalizeTipeGaji(payload.tipeGaji);
    var boronganPerSisi = normalizeMoney(payload.boronganPerSisi);
    var tarifPerJam = normalizeMoney(payload.tarifPerJam);
    var tipeGajiPokok = normalizeTipeGajiPokok(payload.tipeGajiPokok);
    var gajiPokok = normalizeMoney(payload.gajiPokok);

    if (!nama) throw new Error('Nama lengkap wajib diisi.');
    if (!email) throw new Error('Email wajib diisi.');
    if (password.length < 6) {
      throw new Error('Kata sandi minimal 6 karakter.');
    }

    var cred;
    try {
      cred = await secondaryAuth.createUserWithEmailAndPassword(email, password);
    } catch (err) {
      throw new Error(mapAuthCreateError(err));
    }

    var newUid = cred && cred.user && cred.user.uid;
    if (!newUid) {
      throw new Error('Gagal mendapatkan UID akun baru.');
    }

    var actor =
      (ZcpActivityLogService && ZcpActivityLogService.getCurrentActor()) || {};

    try {
      await db.collection(USERS_COLLECTION).doc(newUid).set({
        uid: newUid,
        nama: nama,
        email: email,
        role: role,
        active: true,
        tipeGaji: tipeGaji,
        boronganPerSisi: boronganPerSisi,
        tarifPerJam: tarifPerJam,
        tipeGajiPokok: tipeGajiPokok,
        gajiPokok: gajiPokok,
        createdByUid: actor.uid || '',
        createdByName: actor.nama || actor.email || 'Superadmin',
        createdAt: ZcpFirebase.serverTimestamp(),
        updatedAt: ZcpFirebase.serverTimestamp()
      });
    } finally {
      try {
        await secondaryAuth.signOut();
      } catch (e) {
        // Abaikan error signOut sekunder
      }
    }

    if (ZcpActivityLogService) {
      var rateDesc =
        tipeGaji === 'perjam'
          ? 'Perjam: Rp ' + tarifPerJam.toLocaleString('id-ID') + '/jam'
          : 'Borongan: Rp ' + boronganPerSisi.toLocaleString('id-ID') + '/sisi';
      await ZcpActivityLogService.logActivity({
        action: 'CREATE',
        module: 'Akun Karyawan',
        targetName: nama,
        details:
          'Membuat akun ' +
          role +
          ' (' +
          email +
          '), ' +
          rateDesc +
          ', Pokok ' +
          tipeGajiPokok +
          ': Rp ' +
          gajiPokok.toLocaleString('id-ID')
      });
    }

    return {
      uid: newUid,
      nama: nama,
      email: email,
      role: role,
      tipeGaji: tipeGaji,
      boronganPerSisi: boronganPerSisi,
      tarifPerJam: tarifPerJam,
      tipeGajiPokok: tipeGajiPokok,
      gajiPokok: gajiPokok
    };
  },

  updateUserAccount: async function (uid, payload) {
    var db = getDbOrThrow();
    if (!uid) throw new Error('UID akun tidak valid.');

    var nama = (payload.nama || '').trim();
    if (!nama) throw new Error('Nama lengkap wajib diisi.');

    var role =
      payload.role === 'superadmin'
        ? 'superadmin'
        : payload.role === 'admin'
          ? 'admin'
          : 'karyawan';
    var active = payload.active !== false;

    var updateData = {
      nama: nama,
      role: role,
      active: active,
      updatedAt: ZcpFirebase.serverTimestamp()
    };

    var hasTipeGaji = payload.tipeGaji !== undefined;
    var hasRate = payload.boronganPerSisi !== undefined;
    var hasTarifJam = payload.tarifPerJam !== undefined;
    var hasTipePokok = payload.tipeGajiPokok !== undefined;
    var hasGajiPokok = payload.gajiPokok !== undefined;

    var tipeGaji = hasTipeGaji ? normalizeTipeGaji(payload.tipeGaji) : 'borongan';
    var boronganPerSisi = hasRate ? normalizeMoney(payload.boronganPerSisi) : 0;
    var tarifPerJam = hasTarifJam ? normalizeMoney(payload.tarifPerJam) : 0;
    var tipeGajiPokok = hasTipePokok ? normalizeTipeGajiPokok(payload.tipeGajiPokok) : 'harian';
    var gajiPokok = hasGajiPokok ? normalizeMoney(payload.gajiPokok) : 0;

    if (hasTipeGaji) updateData.tipeGaji = tipeGaji;
    if (hasRate) updateData.boronganPerSisi = boronganPerSisi;
    if (hasTarifJam) updateData.tarifPerJam = tarifPerJam;
    if (hasTipePokok) updateData.tipeGajiPokok = tipeGajiPokok;
    if (hasGajiPokok) updateData.gajiPokok = gajiPokok;

    await db.collection(USERS_COLLECTION).doc(uid).update(updateData);

    if (ZcpActivityLogService) {
      var detailParts = [
        'Role: ' + role,
        'Status: ' + (active ? 'Aktif' : 'Nonaktif')
      ];
      if (hasTipeGaji) {
        detailParts.push(
          'Tipe Gaji: ' +
            (tipeGaji === 'perjam'
              ? 'Perjam (Rp ' + tarifPerJam.toLocaleString('id-ID') + '/jam)'
              : 'Borongan (Rp ' + boronganPerSisi.toLocaleString('id-ID') + '/sisi)')
        );
      } else if (hasRate) {
        detailParts.push('Borongan/sisi: Rp ' + boronganPerSisi.toLocaleString('id-ID'));
      }
      if (hasTipePokok || hasGajiPokok) {
        detailParts.push(
          'Gaji Pokok ' +
            tipeGajiPokok +
            ': Rp ' +
            gajiPokok.toLocaleString('id-ID')
        );
      }
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Akun Karyawan',
        targetName: nama,
        details: detailParts.join(', ')
      });
    }
  },

  saveOwnSuperadminProfile: async function (uid, payload) {
    var db = getDbOrThrow();
    if (!uid) throw new Error('UID tidak valid.');
    var nama = (payload.nama || '').trim();
    if (!nama) throw new Error('Nama tampilan wajib diisi.');

    await db.collection(USERS_COLLECTION).doc(uid).set(
      {
        uid: uid,
        nama: nama,
        email: String(payload.email || ''),
        role: 'superadmin',
        active: true,
        updatedAt: ZcpFirebase.serverTimestamp()
      },
      { merge: true }
    );

    if (ZcpActivityLogService) {
      await ZcpActivityLogService.logActivity({
        action: 'UPDATE',
        module: 'Pengaturan',
        targetName: nama,
        details: 'Memperbarui nama tampilan Superadmin'
      });
    }
  }
};

export default ZcpUserService;
