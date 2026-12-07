<template>
<div>
  <div class="card">
    <div class="panel-toolbar">
      <div class="panel-heading">
        <h2>Master Data Nama Helper</h2>
        <p>Daftar nama helper yang dapat dipilih saat mencatat tugas helper di menu Gaji.</p>
      </div>

      <div class="panel-actions">
        <div class="search-box">
          <span class="material-symbols-rounded input-icon">search</span>
          <input
            v-model="searchQuery"
            type="text"
            class="form-control"
            placeholder="Cari nama helper..."
            aria-label="Cari helper"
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
          <span>Tambah Helper</span>
        </button>
      </div>
    </div>

    <div v-if="loading" class="empty-state">
      <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
      <p>Memuat data helper...</p>
    </div>

    <div v-else-if="!filteredList.length" class="empty-state">
      <div class="empty-state-icon">
        <span class="material-symbols-rounded">support_agent</span>
      </div>
      <h3>{{ searchQuery ? 'Helper tidak ditemukan' : 'Belum ada Data Helper' }}</h3>
      <p>
        {{
          searchQuery
            ? 'Coba kata kunci lain untuk mencari nama helper.'
            : 'Tambahkan nama helper agar bisa dipilih saat mencatat tugas helper di menu Gaji.'
        }}
      </p>
      <button v-if="!searchQuery" type="button" class="btn btn-primary" @click="openAddModal">
        <span class="material-symbols-rounded" style="font-size: 19px;">add</span>
        <span>Tambah Helper Pertama</span>
      </button>
    </div>

    <div v-else class="table-container">
      <table class="data-table responsive-table">
        <thead>
          <tr>
            <th class="col-no">No</th>
            <th>Nama Helper</th>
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
            <td data-label="Nama Helper">
              <div class="item-title-cell">
                <span class="item-mini-icon">
                  <span class="material-symbols-rounded" style="font-size: 18px;">support_agent</span>
                </span>
                <span style="font-weight: 600;">{{ item.namaHelper }}</span>
              </div>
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
            {{ editingId ? 'Edit Data Helper' : 'Tambah Helper Baru' }}
          </h3>
          <p class="modal-subtitle">Masukkan nama helper yang bertugas membantu operasional.</p>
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

      <form @submit.prevent="saveHelper">
        <div class="modal-body">
          <div v-if="formError" class="alert-error">{{ formError }}</div>

          <div class="form-group">
            <label class="form-label" for="helper-name-input">
              Nama Helper <span class="required">*</span>
            </label>
            <input
              id="helper-name-input"
              ref="helperNameInput"
              v-model="namaHelper"
              type="text"
              class="form-control"
              placeholder="Contoh: Budi / Helper Packing"
              :disabled="saving"
              required
            />
          </div>

          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="helper-note-input">Catatan (Opsional)</label>
            <input
              id="helper-note-input"
              v-model="catatan"
              type="text"
              class="form-control"
              placeholder="Contoh: Shift siang / No WA"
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
            <span>{{ saving ? 'Menyimpan...' : (editingId ? 'Simpan Perubahan' : 'Simpan Helper') }}</span>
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
  name: 'MasterHelperPanel',
  props: {
    helperList: {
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
      namaHelper: '',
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
      if (!q) return this.helperList;
      return this.helperList.filter(function (item) {
        return (
          (item.namaHelper || '').toLowerCase().indexOf(q) !== -1 ||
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
    openAddModal: function () {
      this.editingId = null;
      this.namaHelper = '';
      this.catatan = '';
      this.formError = '';
      this.modalOpen = true;
      this.$nextTick(function () {
        if (this.$refs.helperNameInput) {
          this.$refs.helperNameInput.focus();
        }
      });
    },
    openEditModal: function (item) {
      this.editingId = item.id;
      this.namaHelper = item.namaHelper || '';
      this.catatan = item.catatan || '';
      this.formError = '';
      this.modalOpen = true;
      this.$nextTick(function () {
        if (this.$refs.helperNameInput) {
          this.$refs.helperNameInput.focus();
        }
      });
    },
    closeModal: function () {
      if (this.saving) return;
      this.modalOpen = false;
    },
    saveHelper: async function () {
      this.formError = '';
      var cleanName = this.namaHelper.trim();
      if (!cleanName) {
        this.formError = 'Nama helper wajib diisi.';
        return;
      }
      var duplicate = this.helperList.some(
        function (item) {
          return (
            item.id !== this.editingId &&
            (item.namaHelper || '').trim().toLowerCase() === cleanName.toLowerCase()
          );
        }.bind(this)
      );
      if (duplicate) {
        this.formError = 'Helper "' + cleanName + '" sudah terdaftar.';
        return;
      }

      this.saving = true;
      try {
        var payload = {
          namaHelper: cleanName,
          catatan: this.catatan.trim()
        };
        if (this.editingId) {
          await ZcpMasterService.updateHelper(this.editingId, payload);
          this.$emit('notify', {
            type: 'success',
            message: 'Data helper "' + cleanName + '" berhasil diperbarui.'
          });
        } else {
          await ZcpMasterService.addHelper(payload);
          this.$emit('notify', {
            type: 'success',
            message: 'Helper "' + cleanName + '" berhasil ditambahkan.'
          });
        }
        this.modalOpen = false;
        this.$emit('changed');
      } catch (err) {
        this.formError = (err && err.message) || 'Gagal menyimpan data helper.';
      } finally {
        this.saving = false;
      }
    },
    confirmDelete: function (item) {
      var self = this;
      this.$emit('request-confirm', {
        title: 'Hapus Helper',
        message:
          'Hapus helper "' +
          item.namaHelper +
          '" dari master data? Riwayat catatan tugas lama tetap tersimpan.',
        confirmText: 'Hapus Helper',
        variant: 'danger',
        onConfirm: async function () {
          await ZcpMasterService.deleteHelper(item.id, item.namaHelper);
          self.$emit('changed');
          self.$emit('notify', {
            type: 'success',
            message: 'Helper "' + item.namaHelper + '" berhasil dihapus.'
          });
        }
      });
    }
  }
};
</script>
