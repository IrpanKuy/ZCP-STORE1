<template>
<div>
  <div class="card">
    <div class="panel-toolbar">
      <div class="panel-heading">
        <h2>Master Data Tugas Helper</h2>
        <p>Atur daftar nama tugas helper beserta nominal bayaran per tugas untuk dicatat di menu Gaji.</p>
      </div>

      <div class="panel-actions">
        <div class="search-box">
          <span class="material-symbols-rounded input-icon">search</span>
          <input
            v-model="searchQuery"
            type="text"
            class="form-control"
            placeholder="Cari nama tugas helper..."
            aria-label="Cari tugas helper"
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

        <button type="button" class="btn btn-primary" @click="openAddModal">
          <span class="material-symbols-rounded" style="font-size: 19px;">add</span>
          <span>Tambah Tugas Helper</span>
        </button>
      </div>
    </div>

    <div v-if="loading" class="empty-state">
      <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
      <p>Memuat data tugas helper...</p>
    </div>

    <div v-else-if="!filteredList.length" class="empty-state">
      <div class="empty-state-icon">
        <span class="material-symbols-rounded">assignment</span>
      </div>
      <h3>{{ searchQuery ? 'Tugas tidak ditemukan' : 'Belum ada Master Tugas Helper' }}</h3>
      <p>
        {{
          searchQuery
            ? 'Coba kata kunci lain untuk mencari tugas helper.'
            : 'Tambahkan daftar tugas helper beserta bayarannya (mis. Cuci Screen, Packing, Potong Bahan).'
        }}
      </p>
      <button v-if="!searchQuery" type="button" class="btn btn-primary" @click="openAddModal">
        <span class="material-symbols-rounded" style="font-size: 19px;">add</span>
        <span>Tambah Tugas Pertama</span>
      </button>
    </div>

    <div v-else class="table-container">
      <table class="data-table responsive-table">
        <thead>
          <tr>
            <th class="col-no">No</th>
            <th>Nama Tugas</th>
            <th>Bayaran</th>
            <th>Catatan</th>
            <th>Dibuat</th>
            <th class="col-actions">Aksi</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(item, index) in paginatedList" :key="item.id">
            <td class="col-no" data-label="No">
              {{ (localPageSize === 'all' ? 0 : (currentPage - 1) * Number(localPageSize)) + index + 1 }}
            </td>
            <td data-label="Nama Tugas">
              <div class="item-title-cell">
                <span class="item-mini-icon">
                  <span class="material-symbols-rounded" style="font-size: 18px;">assignment</span>
                </span>
                <span style="font-weight: 600;">{{ item.namaTugas }}</span>
              </div>
            </td>
            <td data-label="Bayaran">
              <strong class="gaji-rate-text">{{ formatRupiah(item.bayaran) }}</strong>
            </td>
            <td data-label="Catatan">
              <span class="form-hint">{{ item.catatan || '-' }}</span>
            </td>
            <td data-label="Dibuat" style="white-space: nowrap;">{{ formatDate(item.createdAt) }}</td>
            <td class="col-actions" data-label="Aksi">
              <div class="action-group">
                <button
                  type="button"
                  class="btn btn-secondary btn-sm"
                  @click="openEditModal(item)"
                >
                  <span class="material-symbols-rounded" style="font-size: 16px;">edit</span>
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  class="btn btn-danger btn-sm"
                  @click="confirmDelete(item)"
                >
                  <span class="material-symbols-rounded" style="font-size: 16px;">delete</span>
                  <span>Hapus</span>
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <table-pagination
      v-if="!loading && filteredList.length"
      :total-items="filteredList.length"
      :current-page="currentPage"
      :page-size="localPageSize"
      @update:current-page="currentPage = $event"
      @update:page-size="localPageSize = $event"
    ></table-pagination>
  </div>

  <div
    v-if="modalOpen"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    @click.self="closeModal"
  >
    <div class="modal-card">
      <div class="modal-header">
        <div>
          <h3 class="modal-title">
            {{ editingId ? 'Edit Tugas Helper' : 'Tambah Tugas Helper Baru' }}
          </h3>
          <p class="modal-subtitle">Tentukan nama tugas dan nominal bayaran per pencatatan.</p>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          :disabled="saving"
          @click="closeModal"
        >
          <span class="material-symbols-rounded">close</span>
        </button>
      </div>

      <form @submit.prevent="saveTugas">
        <div class="modal-body">
          <div v-if="formError" class="alert-error">{{ formError }}</div>

          <div class="form-group">
            <label class="form-label" for="tugas-helper-name">
              Nama Tugas <span class="required">*</span>
            </label>
            <input
              id="tugas-helper-name"
              ref="tugasNameInput"
              v-model="namaTugas"
              type="text"
              class="form-control"
              placeholder="Contoh: Cuci Screen / Packing Paket"
              :disabled="saving"
              required
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="tugas-helper-bayaran">
              Bayaran (Rp) <span class="required">*</span>
            </label>
            <div class="input-prefix-wrap">
              <span class="input-prefix-label">Rp</span>
              <input
                id="tugas-helper-bayaran"
                v-model.number="bayaran"
                type="number"
                min="0"
                step="500"
                class="form-control"
                placeholder="Contoh: 25000"
                :disabled="saving"
                required
              />
            </div>
            <span class="form-hint" style="margin-top: 6px; display: block;">
              Nominal bayaran per tugas: <strong>{{ formatRupiah(bayaran || 0) }}</strong>
            </span>
          </div>

          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="tugas-helper-note">Catatan (Opsional)</label>
            <input
              id="tugas-helper-note"
              v-model="catatan"
              type="text"
              class="form-control"
              placeholder="Contoh: Per kloter / per sesi"
              :disabled="saving"
            />
          </div>
        </div>

        <div class="modal-footer">
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="saving"
            @click="closeModal"
          >
            Batal
          </button>
          <button type="submit" class="btn btn-primary" :disabled="saving">
            <span v-if="saving" class="spinner spinner-sm"></span>
            <span>{{ saving ? 'Menyimpan...' : (editingId ? 'Simpan Perubahan' : 'Simpan Tugas') }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>
</div>
</template>

<script>
import { ZcpMasterService } from '../services/masterService.js';

export default {
  name: 'MasterTugasHelperPanel',
  props: {
    tugasHelperList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    loading: { type: Boolean, default: false },
    defaultPageSize: {
      type: [Number, String],
      default: 10
    }
  },
  emits: ['notify', 'request-confirm', 'changed'],
  data: function () {
    return {
      searchQuery: '',
      currentPage: 1,
      localPageSize: this.defaultPageSize,
      modalOpen: false,
      editingId: null,
      namaTugas: '',
      bayaran: 0,
      catatan: '',
      formError: '',
      saving: false
    };
  },
  watch: {
    defaultPageSize: function (val) {
      this.localPageSize = val;
      this.currentPage = 1;
    },
    searchQuery: function () {
      this.currentPage = 1;
    }
  },
  computed: {
    filteredList: function () {
      var q = this.searchQuery.trim().toLowerCase();
      if (!q) return this.tugasHelperList;
      return this.tugasHelperList.filter(function (item) {
        return (
          (item.namaTugas || '').toLowerCase().indexOf(q) !== -1 ||
          (item.catatan || '').toLowerCase().indexOf(q) !== -1
        );
      });
    },
    paginatedList: function () {
      if (this.localPageSize === 'all') return this.filteredList;
      var size = Number(this.localPageSize) || 10;
      var start = (this.currentPage - 1) * size;
      return this.filteredList.slice(start, start + size);
    }
  },
  methods: {
    formatDate: function (ts) {
      return ZcpMasterService.formatDate(ts);
    },
    formatRupiah: function (amount) {
      var num = Math.max(0, Math.round(Number(amount) || 0));
      return 'Rp ' + num.toLocaleString('id-ID');
    },
    openAddModal: function () {
      this.editingId = null;
      this.namaTugas = '';
      this.bayaran = 0;
      this.catatan = '';
      this.formError = '';
      this.modalOpen = true;
      this.$nextTick(function () {
        if (this.$refs.tugasNameInput) {
          this.$refs.tugasNameInput.focus();
        }
      });
    },
    openEditModal: function (item) {
      this.editingId = item.id;
      this.namaTugas = item.namaTugas || '';
      this.bayaran = Math.max(0, Math.round(Number(item.bayaran) || 0));
      this.catatan = item.catatan || '';
      this.formError = '';
      this.modalOpen = true;
      this.$nextTick(function () {
        if (this.$refs.tugasNameInput) {
          this.$refs.tugasNameInput.focus();
        }
      });
    },
    closeModal: function () {
      if (this.saving) return;
      this.modalOpen = false;
    },
    saveTugas: async function () {
      this.formError = '';
      var cleanName = this.namaTugas.trim();
      if (!cleanName) {
        this.formError = 'Nama tugas helper wajib diisi.';
        return;
      }
      var rawBayaran = Number(this.bayaran);
      if (!isFinite(rawBayaran) || rawBayaran < 0) {
        this.formError = 'Nominal bayaran harus berupa angka >= 0.';
        return;
      }
      var duplicate = this.tugasHelperList.some(
        function (item) {
          return (
            item.id !== this.editingId &&
            (item.namaTugas || '').trim().toLowerCase() === cleanName.toLowerCase()
          );
        }.bind(this)
      );
      if (duplicate) {
        this.formError = 'Tugas "' + cleanName + '" sudah terdaftar.';
        return;
      }

      this.saving = true;
      try {
        var payload = {
          namaTugas: cleanName,
          bayaran: Math.round(rawBayaran),
          catatan: this.catatan.trim()
        };
        if (this.editingId) {
          await ZcpMasterService.updateTugasHelper(this.editingId, payload);
          this.$emit('notify', {
            type: 'success',
            message: 'Tugas helper "' + cleanName + '" berhasil diperbarui.'
          });
        } else {
          await ZcpMasterService.addTugasHelper(payload);
          this.$emit('notify', {
            type: 'success',
            message: 'Tugas helper "' + cleanName + '" berhasil ditambahkan.'
          });
        }
        this.modalOpen = false;
        this.$emit('changed');
      } catch (err) {
        this.formError = (err && err.message) || 'Gagal menyimpan tugas helper.';
      } finally {
        this.saving = false;
      }
    },
    confirmDelete: function (item) {
      var self = this;
      this.$emit('request-confirm', {
        title: 'Hapus Tugas Helper',
        message:
          'Hapus tugas "' +
          item.namaTugas +
          '" dari master data? Riwayat catatan tugas lama tetap mempertahankan nominal bayaran sebelumnya.',
        confirmText: 'Hapus Tugas',
        variant: 'danger',
        onConfirm: async function () {
          await ZcpMasterService.deleteTugasHelper(item.id, item.namaTugas);
          self.$emit('changed');
          self.$emit('notify', {
            type: 'success',
            message: 'Tugas helper "' + item.namaTugas + '" berhasil dihapus.'
          });
        }
      });
    }
  }
};
</script>
