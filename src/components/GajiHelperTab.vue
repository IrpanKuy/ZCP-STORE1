<template>
<div>
  <!-- Form Catat Tugas Helper (Untuk Semua Role) -->
  <div class="card" style="margin-bottom: 16px;">
    <div class="panel-toolbar">
      <div class="panel-heading">
        <h2>Catat Tugas Helper</h2>
        <p>
          Pilih nama helper dan tugas yang dikerjakan. Bayaran tugas otomatis masuk ke rekap gaji periode {{ activeTimeRange.label }}.
        </p>
      </div>
      <div v-if="!isKaryawan && (!helperList.length || !tugasHelperList.length)" class="panel-actions">
        <button type="button" class="btn btn-secondary btn-sm" @click="$emit('go-master')">
          <span class="material-symbols-rounded" style="font-size: 16px;">database</span>
          <span>Kelola Master Helper</span>
        </button>
      </div>
    </div>

    <div
      v-if="!helperList.length || !tugasHelperList.length"
      class="alert alert-warning"
      style="margin-bottom: 0;"
    >
      <span class="material-symbols-rounded">info</span>
      <div>
        <span v-if="!helperList.length && !tugasHelperList.length">
          Master Helper dan Master Tugas Helper masih kosong.
        </span>
        <span v-else-if="!helperList.length">
          Master Nama Helper masih kosong.
        </span>
        <span v-else>
          Master Tugas Helper masih kosong.
        </span>
        {{
          isKaryawan
            ? ' Hubungi Admin / Superadmin untuk menambahkannya di menu Master Data.'
            : ' Silakan tambahkan terlebih dahulu di menu Master Data.'
        }}
      </div>
    </div>

    <form v-else class="helper-record-form" @submit.prevent="submitHelperTask">
      <div class="helper-form-grid">
        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label" for="helper-select-name">
            Nama Helper <span class="required">*</span>
          </label>
          <select
            id="helper-select-name"
            v-model="selectedHelperId"
            class="form-select"
            :disabled="saving"
            required
          >
            <option value="" disabled>-- Pilih Nama Helper --</option>
            <option v-for="h in helperList" :key="h.id" :value="h.id">
              {{ h.namaHelper }}
            </option>
          </select>
        </div>

        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label" for="helper-select-task">
            Tugas Helper <span class="required">*</span>
          </label>
          <select
            id="helper-select-task"
            v-model="selectedTugasId"
            class="form-select"
            :disabled="saving"
            required
          >
            <option value="" disabled>-- Pilih Tugas Helper --</option>
            <option v-for="t in tugasHelperList" :key="t.id" :value="t.id">
              {{ t.namaTugas }} — {{ formatRupiah(t.bayaran) }}
            </option>
          </select>
        </div>

        <div class="helper-submit-col">
          <button
            type="submit"
            class="btn btn-primary"
            :disabled="saving || !selectedHelperId || !selectedTugasId"
          >
            <span v-if="saving" class="spinner spinner-sm"></span>
            <span v-else class="material-symbols-rounded" style="font-size: 18px;">add_task</span>
            <span>{{ saving ? 'Menyimpan...' : 'Catat Tugas' }}</span>
          </button>
        </div>
      </div>
    </form>
  </div>

  <!-- Ringkasan & Riwayat Tugas Helper -->
  <div class="card">
    <div class="panel-toolbar">
      <div class="panel-heading">
        <h2>Riwayat Tugas Helper</h2>
        <p>Periode: <strong>{{ activeTimeRange.label }}</strong> &bull; Total Bayaran: <strong>{{ formatRupiah(totalBayaranPeriod) }}</strong></p>
      </div>

      <div class="panel-actions">
        <div class="search-box">
          <span class="material-symbols-rounded input-icon">search</span>
          <input
            v-model="searchQuery"
            type="text"
            class="form-control"
            placeholder="Cari helper, tugas, pencatat..."
            aria-label="Cari riwayat helper"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="input-action-btn"
            aria-label="Hapus pencarian"
            @click="searchQuery = ''"
          >
            <span class="material-symbols-rounded" style="font-size: 18px;">close</span>
          </button>
        </div>

        <select v-model="helperFilter" class="filter-select" aria-label="Filter helper">
          <option value="">Semua Helper</option>
          <option v-for="h in helperList" :key="h.id" :value="h.id">
            {{ h.namaHelper }}
          </option>
        </select>
      </div>
    </div>

    <!-- Summary Chips per Helper -->
    <div v-if="!loading && summaryPerHelper.length" class="borongan-sisi-summary-section">
      <div class="borongan-sisi-summary-head">
        <span class="borongan-sisi-summary-title">
          <span class="material-symbols-rounded" style="font-size: 17px;">support_agent</span>
          <span>Ringkasan Bayaran Helper ({{ activeTimeRange.label }})</span>
        </span>
      </div>

      <div class="borongan-sisi-cards">
        <button
          v-for="row in summaryPerHelper"
          :key="'hsum_' + row.key"
          type="button"
          class="borongan-sisi-card is-clickable"
          :class="{ 'is-filtered': helperFilter === row.helperId }"
          @click="helperFilter = helperFilter === row.helperId ? '' : row.helperId"
        >
          <div class="borongan-sisi-card-top">
            <span class="borongan-sisi-emp-name">{{ row.namaHelper }}</span>
            <span class="badge-count">{{ row.taskCount }} tugas</span>
          </div>
          <div class="borongan-sisi-val" style="font-size: 17px;">
            {{ formatRupiah(row.totalBayaran) }}
          </div>
        </button>
      </div>
    </div>

    <div v-if="loading" class="empty-state">
      <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
      <p>Memuat riwayat tugas helper...</p>
    </div>

    <div v-else-if="!filteredLogs.length" class="empty-state">
      <div class="empty-state-icon">
        <span class="material-symbols-rounded">assignment</span>
      </div>
      <h3>Belum ada catatan tugas helper</h3>
      <p>Gunakan form di atas untuk mencatat tugas helper.</p>
    </div>

    <div v-else class="table-container">
      <table class="data-table responsive-table">
        <thead>
          <tr>
            <th class="col-no">No</th>
            <th>Tanggal &amp; Waktu</th>
            <th>Nama Helper</th>
            <th>Tugas Helper</th>
            <th>Bayaran</th>
            <th>Dicatat Oleh</th>
            <th class="col-actions">Aksi</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(log, idx) in paginatedLogs" :key="log.id">
            <td class="col-no" data-label="No">
              {{ (localPageSize === 'all' ? 0 : (currentPage - 1) * Number(localPageSize)) + idx + 1 }}
            </td>
            <td data-label="Tanggal & Waktu" style="white-space: nowrap;">
              {{ formatDateTime(log.createdAt, log.tanggal) }}
            </td>
            <td data-label="Nama Helper">
              <strong>{{ log.namaHelper }}</strong>
            </td>
            <td data-label="Tugas Helper">{{ log.namaTugas }}</td>
            <td data-label="Bayaran">
              <span class="gaji-amount">{{ formatRupiah(log.bayaran) }}</span>
            </td>
            <td data-label="Dicatat Oleh">
              <span class="completed-by-tag">
                <span class="material-symbols-rounded" style="font-size: 14px;">person</span>
                <span>{{ log.recordedByName || '-' }}</span>
              </span>
            </td>
            <td class="col-actions" data-label="Aksi">
              <button
                v-if="canDeleteLog(log)"
                type="button"
                class="btn btn-danger btn-sm"
                @click="confirmDelete(log)"
              >
                <span class="material-symbols-rounded" style="font-size: 15px;">delete</span>
                <span>Hapus</span>
              </button>
              <span v-else class="form-hint">-</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <table-pagination
      v-if="!loading && filteredLogs.length"
      :total-items="filteredLogs.length"
      :current-page="currentPage"
      :page-size="localPageSize"
      @update:current-page="currentPage = $event"
      @update:page-size="localPageSize = $event"
    ></table-pagination>
  </div>
</div>
</template>

<script>
import { ZcpHelperTaskService } from '../services/helperTaskService.js';
import { ZcpAttendanceService } from '../services/attendanceService.js';

function extractJsDate(ts, fallbackYmd) {
  if (ts) {
    if (typeof ts.toDate === 'function') {
      var td = ts.toDate();
      if (td && !isNaN(td.getTime())) return td;
    }
    if (typeof ts === 'object' && typeof ts.seconds === 'number') {
      var sd = new Date(ts.seconds * 1000);
      if (!isNaN(sd.getTime())) return sd;
    }
    var d = ts instanceof Date ? ts : new Date(ts);
    if (!isNaN(d.getTime())) return d;
  }
  return fallbackYmd ? ZcpAttendanceService.parseYmdLocal(fallbackYmd) : null;
}

export default {
  name: 'GajiHelperTab',
  props: {
    user: {
      type: Object,
      default: function () {
        return { uid: '', nama: '', role: 'karyawan' };
      }
    },
    helperList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    tugasHelperList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    helperTaskLogs: {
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
  emits: ['notify', 'request-confirm', 'go-master'],
  data: function () {
    return {
      selectedHelperId: '',
      selectedTugasId: '',
      saving: false,
      searchQuery: '',
      helperFilter: '',
      currentPage: 1,
      localPageSize: this.defaultPageSize
    };
  },
  watch: {
    defaultPageSize: function (val) {
      this.localPageSize = val;
      this.currentPage = 1;
    },
    searchQuery: function () {
      this.currentPage = 1;
    },
    helperFilter: function () {
      this.currentPage = 1;
    },
    activeTimeRange: function () {
      this.currentPage = 1;
    }
  },
  computed: {
    isSuperadmin: function () {
      return Boolean(this.user && this.user.role === 'superadmin');
    },
    isKaryawan: function () {
      return Boolean(this.user && this.user.role === 'karyawan');
    },
    currentUid: function () {
      return (this.user && this.user.uid) || '';
    },
    timeFilteredLogs: function () {
      var range = this.activeTimeRange;
      if (!range || (!range.start && !range.end)) return this.helperTaskLogs || [];
      var startMs = range.start ? range.start.getTime() : null;
      var endMs = range.end ? range.end.getTime() : null;
      return (this.helperTaskLogs || []).filter(function (log) {
        var dt = extractJsDate(log.createdAt, log.tanggal);
        if (!dt) return false;
        var ms = dt.getTime();
        if (startMs !== null && ms < startMs) return false;
        if (endMs !== null && ms > endMs) return false;
        return true;
      });
    },
    filteredLogs: function () {
      var q = this.searchQuery.trim().toLowerCase();
      var hf = this.helperFilter;
      return this.timeFilteredLogs.filter(function (log) {
        if (hf && log.helperId !== hf) return false;
        if (!q) return true;
        return (
          (log.namaHelper || '').toLowerCase().indexOf(q) !== -1 ||
          (log.namaTugas || '').toLowerCase().indexOf(q) !== -1 ||
          (log.recordedByName || '').toLowerCase().indexOf(q) !== -1
        );
      });
    },
    paginatedLogs: function () {
      if (this.localPageSize === 'all') return this.filteredLogs;
      var size = Number(this.localPageSize) || 10;
      var start = (this.currentPage - 1) * size;
      return this.filteredLogs.slice(start, start + size);
    },
    summaryPerHelper: function () {
      var map = {};
      this.timeFilteredLogs.forEach(function (log) {
        var key = log.helperId || log.namaHelper;
        if (!key) return;
        if (!map[key]) {
          map[key] = {
            key: key,
            helperId: log.helperId || '',
            namaHelper: log.namaHelper || 'Helper',
            taskCount: 0,
            totalBayaran: 0
          };
        }
        map[key].taskCount += 1;
        map[key].totalBayaran += Number(log.bayaran) || 0;
      });
      return Object.keys(map)
        .map(function (k) {
          return map[k];
        })
        .sort(function (a, b) {
          return b.totalBayaran - a.totalBayaran;
        });
    },
    totalBayaranPeriod: function () {
      return this.filteredLogs.reduce(function (sum, l) {
        return sum + (Number(l.bayaran) || 0);
      }, 0);
    }
  },
  methods: {
    formatRupiah: function (amount) {
      var num = Math.max(0, Math.round(Number(amount) || 0));
      return 'Rp ' + num.toLocaleString('id-ID');
    },
    formatDateTime: function (ts, fallbackYmd) {
      var d = extractJsDate(ts, fallbackYmd);
      if (!d) return fallbackYmd || 'Baru saja';
      return d.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    },
    canDeleteLog: function (log) {
      if (this.isSuperadmin) return true;
      return Boolean(this.currentUid && log.recordedByUid === this.currentUid);
    },
    submitHelperTask: async function () {
      if (this.saving) return;
      var helper = (this.helperList || []).find(
        function (h) {
          return h.id === this.selectedHelperId;
        }.bind(this)
      );
      var tugas = (this.tugasHelperList || []).find(
        function (t) {
          return t.id === this.selectedTugasId;
        }.bind(this)
      );
      if (!helper || !tugas) return;

      this.saving = true;
      try {
        await ZcpHelperTaskService.addHelperTaskLog({
          helper: helper,
          tugas: tugas
        });
        this.$emit('notify', {
          type: 'success',
          message:
            'Tugas helper "' +
            tugas.namaTugas +
            '" untuk ' +
            helper.namaHelper +
            ' (' +
            this.formatRupiah(tugas.bayaran) +
            ') berhasil dicatat.'
        });
        this.selectedHelperId = '';
        this.selectedTugasId = '';
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal mencatat tugas helper.'
        });
      } finally {
        this.saving = false;
      }
    },
    confirmDelete: function (log) {
      var self = this;
      this.$emit('request-confirm', {
        title: 'Hapus Catatan Tugas Helper',
        message:
          'Hapus catatan "' +
          log.namaTugas +
          '" untuk helper ' +
          log.namaHelper +
          ' (' +
          this.formatRupiah(log.bayaran) +
          ')?',
        confirmText: 'Hapus',
        variant: 'danger',
        onConfirm: async function () {
          await ZcpHelperTaskService.deleteHelperTaskLog(
            log.id,
            log.namaHelper + ' — ' + log.namaTugas
          );
          self.$emit('notify', {
            type: 'success',
            message: 'Catatan tugas helper berhasil dihapus.'
          });
        }
      });
    }
  }
};
</script>
