<template>
<div>
  <!-- ==================== MODE KARYAWAN PERJAM ==================== -->
  <template v-if="!isSuperadmin">
    <div class="card">
      <div class="panel-toolbar">
        <div class="panel-heading">
          <h2>Catat Jam Kerja — Minggu Ini ({{ currentWeekLabel }})</h2>
          <p>
            Isi jumlah jam kerja untuk hari pada <strong>minggu ini saja</strong>.
            Hari dengan status absen (<strong>Tidak Masuk</strong> / <strong>Izin</strong>) otomatis terkunci dan tidak dapat diisi.
          </p>
        </div>

        <div class="panel-actions">
          <div class="absensi-scheme-pill">
            <span class="material-symbols-rounded" style="font-size: 18px;">schedule</span>
            <span>
              Tarif: <strong>{{ formatRupiah(myTarifPerJam) }}</strong> / jam
              &bull; Minggu ini: <strong>{{ myWeekTotalJam }} jam</strong>
              (<strong>{{ formatRupiah(myWeekTotalPay) }}</strong>)
            </span>
          </div>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="savingAll || !hasPendingDrafts"
            @click="saveAllMyDays"
          >
            <span v-if="savingAll" class="spinner spinner-sm"></span>
            <span v-else class="material-symbols-rounded" style="font-size: 17px;">save</span>
            <span>Simpan Semua</span>
          </button>
        </div>
      </div>

      <div v-if="myTarifPerJam <= 0" class="alert alert-warning" style="margin-bottom: 14px;">
        <span class="material-symbols-rounded">info</span>
        <div>
          Tarif gaji per jam Anda saat ini masih <strong>Rp 0 / jam</strong>. Hubungi Superadmin untuk mengatur tarif pada menu Akun Karyawan.
        </div>
      </div>

      <div v-if="loading" class="empty-state">
        <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
        <p>Memuat catatan jam kerja minggu ini...</p>
      </div>

      <div v-else class="jam-week-list">
        <div
          v-for="row in myWeekRows"
          :key="row.ymd"
          class="jam-day-row"
          :class="{ 'is-absent': row.isAbsent, 'is-today': row.isToday }"
        >
          <div class="jam-day-meta">
            <div style="font-weight: 700; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span>{{ row.dayName }}</span>
              <span v-if="row.isToday" class="badge-count">Hari Ini</span>
              <span class="absensi-status-pill" :class="'is-' + (row.attendanceStatus || 'belum')">
                {{ row.attendanceStatus === 'izin' ? 'Izin' : row.attendanceStatus === 'tidak_masuk' ? 'Tidak Masuk' : row.attendanceStatus === 'masuk' ? 'Masuk' : 'Belum Diatur' }}
              </span>
            </div>
            <div class="form-hint">{{ row.formattedDate }}</div>
          </div>

          <div class="jam-day-inputs">
            <template v-if="row.isAbsent">
              <div class="jam-absent-lock">
                <span class="material-symbols-rounded" style="font-size: 18px;">lock</span>
                <span>Tidak dapat mengisi jam kerja karena absen ({{ row.attendanceStatus === 'izin' ? 'Izin' : 'Tidak Masuk' }}).</span>
              </div>
            </template>
            <template v-else>
              <div class="jam-input-field">
                <label :for="'jam-' + row.ymd" class="form-hint">Jumlah Jam</label>
                <input
                  :id="'jam-' + row.ymd"
                  v-model.number="draftsByYmd[row.ymd].jam"
                  type="number"
                  min="0"
                  max="24"
                  step="0.5"
                  class="form-control"
                  style="width: 100px;"
                  :disabled="busyYmd === row.ymd || savingAll"
                />
              </div>
              <div class="jam-note-field">
                <label :for="'jam-note-' + row.ymd" class="form-hint">Catatan (Opsional)</label>
                <input
                  :id="'jam-note-' + row.ymd"
                  v-model="draftsByYmd[row.ymd].catatan"
                  type="text"
                  class="form-control"
                  placeholder="Keterangan pekerjaan..."
                  :disabled="busyYmd === row.ymd || savingAll"
                />
              </div>
            </template>
          </div>

          <div class="jam-day-actions">
            <div class="jam-day-pay">
              <strong>{{ row.isAbsent ? 'Rp 0' : formatRupiah((Number(draftsByYmd[row.ymd]?.jam) || 0) * myTarifPerJam) }}</strong>
              <span v-if="!row.isAbsent && row.savedJam > 0" class="form-hint">
                Tersimpan: {{ row.savedJam }} jam
              </span>
            </div>
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="row.isAbsent || busyYmd === row.ymd || savingAll"
              @click="saveMyDay(row)"
            >
              <span v-if="busyYmd === row.ymd" class="spinner spinner-sm"></span>
              <span v-else class="material-symbols-rounded" style="font-size: 16px;">save</span>
              <span>Simpan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </template>

  <!-- ==================== MODE SUPERADMIN ==================== -->
  <template v-else>
    <div class="kpi-grid" style="margin-bottom: 16px;">
      <div class="kpi-card">
        <div class="kpi-top">
          <div>
            <div class="kpi-label">Karyawan Tipe Perjam</div>
            <div class="kpi-value">{{ perjamEmployees.length }}</div>
          </div>
          <div class="kpi-icon-box">
            <span class="material-symbols-rounded">badge</span>
          </div>
        </div>
        <div class="kpi-divider"></div>
        <div class="kpi-footer">Diatur melalui menu Akun Karyawan</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <div>
            <div class="kpi-label">Total Jam Kerja</div>
            <div class="kpi-value">{{ superTotalJam }} <span style="font-size: 14px; font-weight: 600;">jam</span></div>
          </div>
          <div class="kpi-icon-box">
            <span class="material-symbols-rounded">schedule</span>
          </div>
        </div>
        <div class="kpi-divider"></div>
        <div class="kpi-footer">{{ activeTimeRange.label }}</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <div>
            <div class="kpi-label">Total Gaji Perjam</div>
            <div class="kpi-value" style="font-size: 22px;">{{ formatRupiah(superTotalPay) }}</div>
          </div>
          <div class="kpi-icon-box">
            <span class="material-symbols-rounded">payments</span>
          </div>
        </div>
        <div class="kpi-divider"></div>
        <div class="kpi-footer">{{ activeTimeRange.label }}</div>
      </div>
    </div>

    <!-- Rekap Per Karyawan Perjam -->
    <div class="card" style="margin-bottom: 16px;">
      <div class="panel-toolbar">
        <div class="panel-heading">
          <h2>Rekap Gaji Perjam Karyawan</h2>
          <p>Periode: <strong>{{ activeTimeRange.label }}</strong> &bull; Catatan jam pada hari absen otomatis tidak dihitung.</p>
        </div>

        <div class="panel-actions">
          <select v-model="selectedEmpUid" class="filter-select" aria-label="Filter karyawan perjam">
            <option value="">Semua Karyawan Perjam</option>
            <option v-for="emp in perjamEmployees" :key="emp.uid" :value="emp.uid">
              {{ emp.nama }}
            </option>
          </select>

          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="!perjamEmployees.length"
            @click="openSuperModal(null)"
          >
            <span class="material-symbols-rounded" style="font-size: 17px;">add</span>
            <span>Catat / Koreksi Jam</span>
          </button>
        </div>
      </div>

      <div v-if="!perjamSummaryRows.length" class="empty-state">
        <div class="empty-state-icon">
          <span class="material-symbols-rounded">schedule</span>
        </div>
        <h3>Belum ada karyawan tipe gaji Perjam</h3>
        <p>Ubah tipe gaji karyawan ke "Perjam" di menu Akun Karyawan untuk melihat rekap jam kerja.</p>
      </div>

      <div v-else class="table-container">
        <table class="data-table responsive-table">
          <thead>
            <tr>
              <th class="col-no">No</th>
              <th>Karyawan</th>
              <th>Tarif / Jam</th>
              <th>Hari Tercatat</th>
              <th>Total Jam</th>
              <th>Total Gaji Perjam</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, idx) in perjamSummaryRows" :key="row.uid">
              <td class="col-no" data-label="No">{{ idx + 1 }}</td>
              <td data-label="Karyawan">
                <strong>{{ row.nama }}</strong>
              </td>
              <td data-label="Tarif / Jam">{{ formatRupiah(row.tarifPerJam) }} / jam</td>
              <td data-label="Hari Tercatat">{{ row.daysCount }} hari</td>
              <td data-label="Total Jam">
                <span class="badge-count">{{ row.totalJam }} jam</span>
              </td>
              <td data-label="Total Gaji Perjam">
                <span class="gaji-amount" :class="{ 'is-zero': row.totalPay <= 0 }">
                  {{ formatRupiah(row.totalPay) }}
                </span>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr class="gaji-total-row">
              <td colspan="4" style="font-weight: 700;">Total ({{ activeTimeRange.label }})</td>
              <td data-label="Total Jam"><strong>{{ superTotalJam }} jam</strong></td>
              <td data-label="Total Gaji Perjam">
                <span class="gaji-amount">{{ formatRupiah(superTotalPay) }}</span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>

    <!-- Rincian Harian Jam Kerja -->
    <div class="card">
      <div class="panel-toolbar">
        <div class="panel-heading">
          <h2>Rincian Catatan Jam Kerja</h2>
          <p>Daftar catatan jam kerja harian karyawan tipe perjam pada periode {{ activeTimeRange.label }}.</p>
        </div>
      </div>

      <div v-if="!filteredWorkLogs.length" class="empty-state">
        <div class="empty-state-icon">
          <span class="material-symbols-rounded">hourglass_empty</span>
        </div>
        <h3>Belum ada catatan jam kerja</h3>
        <p>Belum ada catatan jam kerja pada periode filter saat ini.</p>
      </div>

      <div v-else class="table-container">
        <table class="data-table responsive-table">
          <thead>
            <tr>
              <th class="col-no">No</th>
              <th>Tanggal</th>
              <th>Karyawan</th>
              <th>Absensi</th>
              <th>Jam</th>
              <th>Subtotal</th>
              <th>Catatan</th>
              <th class="col-actions">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(log, idx) in paginatedWorkLogs" :key="log.id">
              <td class="col-no" data-label="No">
                {{ (logPageSize === 'all' ? 0 : (logPage - 1) * Number(logPageSize)) + idx + 1 }}
              </td>
              <td data-label="Tanggal" style="white-space: nowrap;">{{ log.tanggal }}</td>
              <td data-label="Karyawan"><strong>{{ log.nama }}</strong></td>
              <td data-label="Absensi">
                <span class="absensi-status-pill" :class="'is-' + (log.attendanceStatus || 'belum')">
                  {{ log.attendanceStatus === 'izin' ? 'Izin' : log.attendanceStatus === 'tidak_masuk' ? 'Tidak Masuk' : log.attendanceStatus === 'masuk' ? 'Masuk' : 'Belum Diatur' }}
                </span>
              </td>
              <td data-label="Jam">
                <span class="badge-count">{{ log.jam }} jam</span>
              </td>
              <td data-label="Subtotal">
                <strong>{{ log.isAbsent ? 'Rp 0 (Absen)' : formatRupiah(log.subtotal) }}</strong>
              </td>
              <td data-label="Catatan">
                <span class="form-hint">{{ log.catatan || '-' }}</span>
              </td>
              <td class="col-actions" data-label="Aksi">
                <div class="action-group">
                  <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    @click="openSuperModal(log)"
                  >
                    <span class="material-symbols-rounded" style="font-size: 15px;">edit</span>
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    class="btn btn-danger btn-sm"
                    @click="confirmDeleteLog(log)"
                  >
                    <span class="material-symbols-rounded" style="font-size: 15px;">delete</span>
                    <span>Hapus</span>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <table-pagination
        v-if="filteredWorkLogs.length"
        :total-items="filteredWorkLogs.length"
        :current-page="logPage"
        :page-size="logPageSize"
        @update:current-page="logPage = $event"
        @update:page-size="logPageSize = $event"
      ></table-pagination>
    </div>
  </template>

  <!-- Modal Catat / Koreksi Jam Kerja (Superadmin) -->
  <div
    v-if="superModal.visible"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    @click.self="closeSuperModal"
  >
    <div class="modal-card">
      <div class="modal-header">
        <div>
          <h3 class="modal-title">Catat / Koreksi Jam Kerja</h3>
          <p class="modal-subtitle">Simpan atau perbarui jam kerja karyawan tipe perjam.</p>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          :disabled="superModal.saving"
          @click="closeSuperModal"
        >
          <span class="material-symbols-rounded">close</span>
        </button>
      </div>

      <form @submit.prevent="submitSuperModal">
        <div class="modal-body">
          <div v-if="superModal.error" class="alert-error">{{ superModal.error }}</div>

          <div class="form-group">
            <label class="form-label" for="super-jam-emp">Karyawan <span class="required">*</span></label>
            <select
              id="super-jam-emp"
              v-model="superModal.uid"
              class="form-select"
              :disabled="superModal.saving"
              required
            >
              <option value="" disabled>-- Pilih Karyawan Perjam --</option>
              <option v-for="emp in perjamEmployees" :key="emp.uid" :value="emp.uid">
                {{ emp.nama }} ({{ formatRupiah(emp.tarifPerJam || 0) }}/jam)
              </option>
            </select>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="super-jam-date">Tanggal <span class="required">*</span></label>
              <input
                id="super-jam-date"
                v-model="superModal.tanggal"
                type="date"
                class="form-control"
                :disabled="superModal.saving"
                required
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="super-jam-val">Jumlah Jam <span class="required">*</span></label>
              <input
                id="super-jam-val"
                v-model.number="superModal.jam"
                type="number"
                min="0"
                max="24"
                step="0.5"
                class="form-control"
                :disabled="superModal.saving"
                required
              />
            </div>
          </div>

          <div v-if="superModalIsAbsent" class="alert alert-danger" style="margin-bottom: 12px;">
            <span class="material-symbols-rounded">block</span>
            <div>Karyawan ini berstatus <strong>Absen</strong> pada tanggal tersebut sehingga jam kerja tidak dapat diisi.</div>
          </div>

          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="super-jam-note">Catatan (Opsional)</label>
            <input
              id="super-jam-note"
              v-model="superModal.catatan"
              type="text"
              class="form-control"
              placeholder="Contoh: Lembur / shift penuh"
              :disabled="superModal.saving"
            />
          </div>
        </div>

        <div class="modal-footer">
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="superModal.saving"
            @click="closeSuperModal"
          >
            Batal
          </button>
          <button
            type="submit"
            class="btn btn-primary"
            :disabled="superModal.saving || superModalIsAbsent"
          >
            <span v-if="superModal.saving" class="spinner spinner-sm"></span>
            <span>{{ superModal.saving ? 'Menyimpan...' : 'Simpan Jam Kerja' }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>
</div>
</template>

<script>
import { ZcpAttendanceService } from '../services/attendanceService.js';
import { ZcpWorkHoursService } from '../services/workHoursService.js';

export default {
  name: 'GajiJamKerjaTab',
  props: {
    user: {
      type: Object,
      default: function () {
        return { uid: '', nama: '', role: 'karyawan' };
      }
    },
    currentUserProfile: {
      type: Object,
      default: function () {
        return {};
      }
    },
    usersList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    staffList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    jamKerjaList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    absensiList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    activeTimeRange: {
      type: Object,
      default: function () {
        return { start: null, end: null, label: 'Semua Waktu' };
      }
    },
    loading: { type: Boolean, default: false },
    defaultPageSize: {
      type: [Number, String],
      default: 10
    }
  },
  emits: ['notify', 'request-confirm'],
  data: function () {
    return {
      draftsByYmd: {},
      busyYmd: '',
      savingAll: false,
      selectedEmpUid: '',
      logPage: 1,
      logPageSize: this.defaultPageSize,
      superModal: {
        visible: false,
        uid: '',
        tanggal: ZcpAttendanceService.toYmd(new Date()),
        jam: 0,
        catatan: '',
        saving: false,
        error: ''
      }
    };
  },
  watch: {
    defaultPageSize: function (val) {
      this.logPageSize = val;
      this.logPage = 1;
    },
    selectedEmpUid: function () {
      this.logPage = 1;
    },
    myWeekRows: {
      immediate: true,
      deep: true,
      handler: function (rows) {
        var next = {};
        (rows || []).forEach(function (r) {
          next[r.ymd] = {
            jam: r.savedJam,
            catatan: r.savedCatatan
          };
        });
        this.draftsByYmd = next;
      }
    }
  },
  computed: {
    isSuperadmin: function () {
      return Boolean(this.user && this.user.role === 'superadmin');
    },
    currentUid: function () {
      return (this.user && this.user.uid) || '';
    },
    usersByUidMap: function () {
      var map = {};
      if (this.user && this.user.uid) map[this.user.uid] = this.user;
      (this.staffList || []).forEach(function (u) {
        if (u && u.uid) map[u.uid] = u;
      });
      (this.usersList || []).forEach(function (u) {
        if (u && u.uid) map[u.uid] = u;
      });
      return map;
    },
    attendanceMap: function () {
      return ZcpAttendanceService.buildAttendanceMap(this.absensiList);
    },
    workHoursByIdMap: function () {
      var map = {};
      (this.jamKerjaList || []).forEach(function (rec) {
        if (rec) {
          var id = rec.id || ZcpWorkHoursService.makeWorkHourDocId(rec.uid, rec.tanggal);
          map[id] = rec;
        }
      });
      return map;
    },
    currentWeekKey: function () {
      return ZcpAttendanceService.toIsoWeekString(new Date());
    },
    currentWeekLabel: function () {
      var range = ZcpAttendanceService.getIsoWeekRange(this.currentWeekKey);
      if (!range) return this.currentWeekKey;
      return (
        ZcpAttendanceService.formatShortDate(range.start) +
        ' – ' +
        ZcpAttendanceService.formatShortDate(range.end)
      );
    },
    myTarifPerJam: function () {
      return Math.max(0, Math.round(Number(this.currentUserProfile && this.currentUserProfile.tarifPerJam) || 0));
    },
    myWeekRows: function () {
      var days = ZcpAttendanceService.getWeekDays(this.currentWeekKey);
      var uid = this.currentUid;
      var uObj = this.currentUserProfile;
      var aMap = this.attendanceMap;
      var wMap = this.workHoursByIdMap;
      return days.map(function (d) {
        var attStatus = ZcpAttendanceService.getDayAttendanceStatus(uid, d.ymd, uObj, aMap);
        var isAbsent = attStatus === 'tidak_masuk' || attStatus === 'izin';
        var docId = ZcpWorkHoursService.makeWorkHourDocId(uid, d.ymd);
        var savedRec = wMap[docId] || null;
        return {
          ymd: d.ymd,
          dayName: d.dayName,
          formattedDate: ZcpAttendanceService.formatShortDate(d.date),
          isToday: d.isToday,
          attendanceStatus: attStatus,
          isAbsent: isAbsent,
          savedJam: savedRec ? Number(savedRec.jam) || 0 : 0,
          savedCatatan: savedRec ? savedRec.catatan || '' : ''
        };
      });
    },
    hasPendingDrafts: function () {
      var drafts = this.draftsByYmd;
      return this.myWeekRows.some(function (r) {
        if (r.isAbsent) return false;
        var d = drafts[r.ymd];
        if (!d) return false;
        return Number(d.jam) !== Number(r.savedJam) || String(d.catatan || '') !== String(r.savedCatatan || '');
      });
    },
    myWeekTotalJam: function () {
      var total = 0;
      this.myWeekRows.forEach(function (r) {
        if (!r.isAbsent) {
          total += Number(r.savedJam) || 0;
        }
      });
      return Math.round(total * 100) / 100;
    },
    myWeekTotalPay: function () {
      return Math.round(this.myWeekTotalJam * this.myTarifPerJam);
    },
    perjamEmployees: function () {
      var list = (this.usersList && this.usersList.length ? this.usersList : this.staffList) || [];
      return list
        .filter(function (u) {
          return u && u.active !== false && u.tipeGaji === 'perjam';
        })
        .sort(function (a, b) {
          return (a.nama || '').localeCompare(b.nama || '');
        });
    },
    timeFilteredLogs: function () {
      var range = this.activeTimeRange;
      var startYmd = range && range.start ? ZcpAttendanceService.toYmd(range.start) : '';
      var endYmd = range && range.end ? ZcpAttendanceService.toYmd(range.end) : '';
      var uMap = this.usersByUidMap;
      var aMap = this.attendanceMap;

      return (this.jamKerjaList || [])
        .filter(function (rec) {
          if (!rec || !rec.tanggal) return false;
          if (startYmd && rec.tanggal < startYmd) return false;
          if (endYmd && rec.tanggal > endYmd) return false;
          return true;
        })
        .map(function (rec) {
          var emp = uMap[rec.uid] || {};
          var attStatus = ZcpAttendanceService.getDayAttendanceStatus(rec.uid, rec.tanggal, emp, aMap);
          var isAbsent = attStatus === 'tidak_masuk' || attStatus === 'izin';
          var tarif = Math.max(0, Math.round(Number(emp.tarifPerJam) || 0));
          var jam = Number(rec.jam) || 0;
          return Object.assign({}, rec, {
            nama: emp.nama || rec.nama || 'Karyawan',
            attendanceStatus: attStatus,
            isAbsent: isAbsent,
            tarifPerJam: tarif,
            subtotal: isAbsent ? 0 : Math.round(jam * tarif)
          });
        })
        .sort(function (a, b) {
          return String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
        });
    },
    filteredWorkLogs: function () {
      var empUid = this.selectedEmpUid;
      if (!empUid) return this.timeFilteredLogs;
      return this.timeFilteredLogs.filter(function (l) {
        return l.uid === empUid;
      });
    },
    paginatedWorkLogs: function () {
      if (this.logPageSize === 'all') return this.filteredWorkLogs;
      var size = Number(this.logPageSize) || 10;
      var start = (this.logPage - 1) * size;
      return this.filteredWorkLogs.slice(start, start + size);
    },
    perjamSummaryRows: function () {
      var empFilter = this.selectedEmpUid;
      var byUid = {};
      this.perjamEmployees.forEach(function (emp) {
        if (empFilter && emp.uid !== empFilter) return;
        byUid[emp.uid] = {
          uid: emp.uid,
          nama: emp.nama || 'Karyawan',
          tarifPerJam: Math.max(0, Math.round(Number(emp.tarifPerJam) || 0)),
          daysCount: 0,
          totalJam: 0,
          totalPay: 0
        };
      });

      this.timeFilteredLogs.forEach(function (log) {
        if (empFilter && log.uid !== empFilter) return;
        if (log.isAbsent) return;
        if (!byUid[log.uid]) {
          byUid[log.uid] = {
            uid: log.uid,
            nama: log.nama || 'Karyawan',
            tarifPerJam: log.tarifPerJam || 0,
            daysCount: 0,
            totalJam: 0,
            totalPay: 0
          };
        }
        if ((Number(log.jam) || 0) > 0) {
          byUid[log.uid].daysCount += 1;
        }
        byUid[log.uid].totalJam = Math.round((byUid[log.uid].totalJam + (Number(log.jam) || 0)) * 100) / 100;
      });

      return Object.keys(byUid).map(function (uid) {
        var r = byUid[uid];
        r.totalPay = Math.round(r.totalJam * r.tarifPerJam);
        return r;
      });
    },
    superTotalJam: function () {
      var sum = this.perjamSummaryRows.reduce(function (acc, r) {
        return acc + r.totalJam;
      }, 0);
      return Math.round(sum * 100) / 100;
    },
    superTotalPay: function () {
      return this.perjamSummaryRows.reduce(function (acc, r) {
        return acc + r.totalPay;
      }, 0);
    },
    superModalIsAbsent: function () {
      if (!this.superModal.uid || !this.superModal.tanggal) return false;
      var emp = this.usersByUidMap[this.superModal.uid] || {};
      return ZcpAttendanceService.isAbsentOnDate(
        this.superModal.uid,
        this.superModal.tanggal,
        emp,
        this.attendanceMap
      );
    }
  },
  methods: {
    formatRupiah: function (amount) {
      var num = Math.max(0, Math.round(Number(amount) || 0));
      return 'Rp ' + num.toLocaleString('id-ID');
    },
    saveMyDay: async function (row) {
      if (row.isAbsent || this.busyYmd || this.savingAll) return;
      var draft = this.draftsByYmd[row.ymd] || { jam: 0, catatan: '' };
      this.busyYmd = row.ymd;
      try {
        await ZcpWorkHoursService.saveWorkHour({
          uid: this.currentUid,
          nama: this.currentUserProfile.nama || this.user.nama || 'Karyawan',
          tanggal: row.ymd,
          jam: Number(draft.jam) || 0,
          catatan: draft.catatan || '',
          isSuperadmin: false,
          isAbsent: row.isAbsent
        });
        this.$emit('notify', {
          type: 'success',
          message: 'Jam kerja ' + row.dayName + ' (' + row.ymd + ') disimpan.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal menyimpan jam kerja.'
        });
      } finally {
        this.busyYmd = '';
      }
    },
    saveAllMyDays: async function () {
      if (this.savingAll || this.busyYmd) return;
      var changed = this.myWeekRows.filter(
        function (r) {
          if (r.isAbsent) return false;
          var d = this.draftsByYmd[r.ymd];
          if (!d) return false;
          return Number(d.jam) !== Number(r.savedJam) || String(d.catatan || '') !== String(r.savedCatatan || '');
        }.bind(this)
      );
      if (!changed.length) return;

      this.savingAll = true;
      try {
        for (var i = 0; i < changed.length; i++) {
          var row = changed[i];
          var d = this.draftsByYmd[row.ymd];
          await ZcpWorkHoursService.saveWorkHour({
            uid: this.currentUid,
            nama: this.currentUserProfile.nama || this.user.nama || 'Karyawan',
            tanggal: row.ymd,
            jam: Number(d.jam) || 0,
            catatan: d.catatan || '',
            isSuperadmin: false,
            isAbsent: row.isAbsent
          });
        }
        this.$emit('notify', {
          type: 'success',
          message: changed.length + ' catatan jam kerja minggu ini berhasil disimpan.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal menyimpan jam kerja.'
        });
      } finally {
        this.savingAll = false;
      }
    },
    openSuperModal: function (log) {
      if (log) {
        this.superModal = {
          visible: true,
          uid: log.uid,
          tanggal: log.tanggal,
          jam: Number(log.jam) || 0,
          catatan: log.catatan || '',
          saving: false,
          error: ''
        };
      } else {
        var firstEmp = this.perjamEmployees[0];
        this.superModal = {
          visible: true,
          uid: this.selectedEmpUid || (firstEmp ? firstEmp.uid : ''),
          tanggal: ZcpAttendanceService.toYmd(new Date()),
          jam: 8,
          catatan: '',
          saving: false,
          error: ''
        };
      }
    },
    closeSuperModal: function () {
      if (this.superModal.saving) return;
      this.superModal.visible = false;
    },
    submitSuperModal: async function () {
      if (this.superModal.saving) return;
      this.superModal.error = '';
      var emp = this.usersByUidMap[this.superModal.uid];
      if (!emp) {
        this.superModal.error = 'Pilih karyawan perjam terlebih dahulu.';
        return;
      }
      if (this.superModalIsAbsent) {
        this.superModal.error = 'Karyawan ini absen pada tanggal tersebut.';
        return;
      }
      this.superModal.saving = true;
      try {
        await ZcpWorkHoursService.saveWorkHour({
          uid: emp.uid,
          nama: emp.nama || 'Karyawan',
          tanggal: this.superModal.tanggal,
          jam: Number(this.superModal.jam) || 0,
          catatan: this.superModal.catatan || '',
          isSuperadmin: true,
          isAbsent: false
        });
        this.$emit('notify', {
          type: 'success',
          message: 'Jam kerja "' + emp.nama + '" tanggal ' + this.superModal.tanggal + ' disimpan.'
        });
        this.superModal.visible = false;
      } catch (err) {
        this.superModal.error = (err && err.message) || 'Gagal menyimpan jam kerja.';
      } finally {
        this.superModal.saving = false;
      }
    },
    confirmDeleteLog: function (log) {
      var self = this;
      this.$emit('request-confirm', {
        title: 'Hapus Catatan Jam Kerja',
        message: 'Hapus catatan jam kerja "' + log.nama + '" tanggal ' + log.tanggal + ' (' + log.jam + ' jam)?',
        confirmText: 'Hapus',
        variant: 'danger',
        onConfirm: async function () {
          await ZcpWorkHoursService.deleteWorkHour(log.uid, log.tanggal, log.nama);
          self.$emit('notify', {
            type: 'success',
            message: 'Catatan jam kerja berhasil dihapus.'
          });
        }
      });
    }
  }
};
</script>
