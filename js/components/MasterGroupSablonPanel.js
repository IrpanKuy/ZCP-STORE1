(function (global) {
  'use strict';

  global.ZcpComponents = global.ZcpComponents || {};

  global.ZcpComponents.MasterGroupSablonPanel = {
    name: 'MasterGroupSablonPanel',
    props: {
      groupSablonList: {
        type: Array,
        default: function () {
          return [];
        }
      },
      pesananList: {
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
        namaGroup: '',
        catatan: '',
        selectedPesananIds: [],
        orderSearchQuery: '',
        onlyActiveOrders: false,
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
      pesananMap: function () {
        var map = {};
        for (var i = 0; i < this.pesananList.length; i++) {
          map[this.pesananList[i].id] = this.pesananList[i];
        }
        return map;
      },
      filteredList: function () {
        var q = this.searchQuery.trim().toLowerCase();
        if (!q) return this.groupSablonList;
        var map = this.pesananMap;
        return this.groupSablonList.filter(function (item) {
          if ((item.namaGroup || '').toLowerCase().indexOf(q) !== -1) return true;
          if ((item.catatan || '').toLowerCase().indexOf(q) !== -1) return true;
          var ids = Array.isArray(item.pesananIds) ? item.pesananIds : [];
          return ids.some(function (pid) {
            var order = map[pid];
            return (
              order &&
              ((order.namaPemesan || '').toLowerCase().indexOf(q) !== -1 ||
                (order.namaProduk || '').toLowerCase().indexOf(q) !== -1)
            );
          });
        });
      },
      paginatedList: function () {
        if (this.localPageSize === 'all') return this.filteredList;
        var size = Number(this.localPageSize) || 10;
        var start = (this.currentPage - 1) * size;
        return this.filteredList.slice(start, start + size);
      },
      modalOrderOptions: function () {
        var ordered =
          global.ZcpPesananService && global.ZcpPesananService.sortOrdersNewestFirst
            ? global.ZcpPesananService.sortOrdersNewestFirst(this.pesananList)
            : this.pesananList.slice();
        var q = this.orderSearchQuery.trim().toLowerCase();
        var onlyActive = this.onlyActiveOrders;
        var selectedMap = {};
        for (var i = 0; i < this.selectedPesananIds.length; i++) {
          selectedMap[this.selectedPesananIds[i]] = true;
        }
        return ordered.filter(function (order) {
          if (onlyActive && order.statusSelesai && !selectedMap[order.id]) return false;
          if (!q) return true;
          return (
            (order.namaPemesan || '').toLowerCase().indexOf(q) !== -1 ||
            (order.namaProduk || '').toLowerCase().indexOf(q) !== -1 ||
            (order.namaAsalPesanan || '').toLowerCase().indexOf(q) !== -1
          );
        });
      }
    },
    methods: {
      formatDate: function (ts) {
        return global.ZcpMasterService.formatDate(ts);
      },
      resolveGroupOrders: function (item) {
        var ids = Array.isArray(item && item.pesananIds) ? item.pesananIds : [];
        var list = [];
        for (var i = 0; i < ids.length; i++) {
          var order = this.pesananMap[ids[i]];
          if (order) {
            list.push(order);
          }
        }
        return list;
      },
      isOrderSelected: function (pesananId) {
        return this.selectedPesananIds.indexOf(pesananId) !== -1;
      },
      toggleOrderSelection: function (pesananId) {
        if (this.saving) return;
        var idx = this.selectedPesananIds.indexOf(pesananId);
        if (idx === -1) {
          this.selectedPesananIds.push(pesananId);
        } else {
          this.selectedPesananIds.splice(idx, 1);
        }
      },
      openAddModal: function () {
        this.editingId = null;
        this.namaGroup = '';
        this.catatan = '';
        this.selectedPesananIds = [];
        this.orderSearchQuery = '';
        this.onlyActiveOrders = true;
        this.formError = '';
        this.modalOpen = true;
        this.$nextTick(function () {
          if (this.$refs.groupNameInput) {
            this.$refs.groupNameInput.focus();
          }
        });
      },
      openEditModal: function (item) {
        this.editingId = item.id;
        this.namaGroup = item.namaGroup || '';
        this.catatan = item.catatan || '';
        this.selectedPesananIds = Array.isArray(item.pesananIds) ? item.pesananIds.slice() : [];
        this.orderSearchQuery = '';
        this.onlyActiveOrders = false;
        this.formError = '';
        this.modalOpen = true;
        this.$nextTick(function () {
          if (this.$refs.groupNameInput) {
            this.$refs.groupNameInput.focus();
          }
        });
      },
      closeModal: function () {
        if (this.saving) return;
        this.modalOpen = false;
      },
      saveGroupSablon: async function () {
        this.formError = '';
        var cleanName = this.namaGroup.trim();
        if (!cleanName) {
          this.formError = 'Nama group sablon wajib diisi.';
          return;
        }

        var duplicate = this.groupSablonList.some(
          function (item) {
            return (
              item.id !== this.editingId &&
              (item.namaGroup || '').trim().toLowerCase() === cleanName.toLowerCase()
            );
          }.bind(this)
        );
        if (duplicate) {
          this.formError = 'Group sablon "' + cleanName + '" sudah terdaftar.';
          return;
        }

        this.saving = true;
        try {
          var payload = {
            namaGroup: cleanName,
            pesananIds: this.selectedPesananIds.slice(),
            catatan: this.catatan.trim()
          };
          if (this.editingId) {
            await global.ZcpMasterService.updateGroupSablon(this.editingId, payload);
            this.$emit('notify', {
              type: 'success',
              message: 'Group sablon "' + cleanName + '" berhasil diperbarui.'
            });
          } else {
            await global.ZcpMasterService.addGroupSablon(payload);
            this.$emit('notify', {
              type: 'success',
              message: 'Group sablon "' + cleanName + '" berhasil ditambahkan.'
            });
          }
          this.modalOpen = false;
          this.$emit('changed');
        } catch (err) {
          this.formError = (err && err.message) || 'Gagal menyimpan group sablon.';
        } finally {
          this.saving = false;
        }
      },
      confirmDelete: function (item) {
        var self = this;
        this.$emit('request-confirm', {
          title: 'Hapus Group Sablon',
          message:
            'Hapus group sablon "' +
            item.namaGroup +
            '"? Data pesanan di dalam group tidak ikut terhapus.',
          confirmText: 'Hapus Group',
          variant: 'danger',
          onConfirm: async function () {
            try {
              await global.ZcpMasterService.deleteGroupSablon(item.id, item.namaGroup);
              self.$emit('notify', {
                type: 'success',
                message: 'Group sablon "' + item.namaGroup + '" berhasil dihapus.'
              });
              self.$emit('changed');
            } catch (err) {
              self.$emit('notify', {
                type: 'error',
                message: (err && err.message) || 'Gagal menghapus group sablon.'
              });
            }
          }
        });
      }
    },
    template: `
      <div>
        <div class="card">
          <div class="panel-toolbar">
            <div class="panel-heading">
              <h2>Master Data Group Sablon</h2>
              <p>
                Kelompokkan beberapa pesanan ke dalam 1 group agar pemilihan di Form Sablon lebih cepat.
              </p>
            </div>

            <div class="panel-actions">
              <div class="search-box">
                <span class="material-symbols-rounded input-icon">search</span>
                <input
                  v-model="searchQuery"
                  type="text"
                  class="form-control"
                  placeholder="Cari nama group atau pesanan..."
                  aria-label="Cari group sablon"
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
                <span>Tambah Group Sablon</span>
              </button>
            </div>
          </div>

          <div v-if="loading" class="empty-state">
            <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
            <p>Memuat master group sablon...</p>
          </div>

          <div v-else-if="!filteredList.length" class="empty-state">
            <div class="empty-state-icon">
              <span class="material-symbols-rounded">workspaces</span>
            </div>
            <h3>{{ searchQuery ? 'Group tidak ditemukan' : 'Belum ada Group Sablon' }}</h3>
            <p>
              {{
                searchQuery
                  ? 'Coba kata kunci lain untuk mencari group sablon.'
                  : 'Buat group dari sini atau langsung dari tombol "Atur Group" di menu Pesanan.'
              }}
            </p>
            <button v-if="!searchQuery" type="button" class="btn btn-primary" @click="openAddModal">
              <span class="material-symbols-rounded" style="font-size: 19px;">add</span>
              <span>Tambah Group Pertama</span>
            </button>
          </div>

          <div v-else class="table-container">
            <table class="data-table responsive-table">
              <thead>
                <tr>
                  <th class="col-no">No</th>
                  <th>Nama Group</th>
                  <th>Daftar Pesanan</th>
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
                  <td data-label="Nama Group">
                    <div class="item-title-cell">
                      <span class="item-mini-icon">
                        <span class="material-symbols-rounded" style="font-size: 18px;">workspaces</span>
                      </span>
                      <div>
                        <div style="font-weight: 600;">{{ item.namaGroup }}</div>
                        <div class="form-hint">
                          {{ (item.pesananIds || []).length }} pesanan terhubung
                        </div>
                      </div>
                    </div>
                  </td>
                  <td data-label="Daftar Pesanan">
                    <div v-if="resolveGroupOrders(item).length" class="chips-wrap">
                      <span
                        v-for="ord in resolveGroupOrders(item).slice(0, 5)"
                        :key="ord.id"
                        class="chip"
                      >
                        {{ ord.namaPemesan }} ({{ ord.jumlahProduk }} pcs)
                      </span>
                      <span
                        v-if="resolveGroupOrders(item).length > 5"
                        class="badge-count"
                      >
                        +{{ resolveGroupOrders(item).length - 5 }} lainnya
                      </span>
                    </div>
                    <span v-else class="form-hint">Belum ada pesanan</span>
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
          <div class="modal-card modal-lg">
            <div class="modal-header">
              <div>
                <h3 class="modal-title">
                  {{ editingId ? 'Edit Group Sablon' : 'Tambah Group Sablon' }}
                </h3>
                <p class="modal-subtitle">
                  Beri nama group dan pilih pesanan yang akan masuk ke group ini.
                </p>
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

            <form @submit.prevent="saveGroupSablon">
              <div class="modal-body">
                <div v-if="formError" class="alert-error">{{ formError }}</div>

                <div class="form-group">
                  <label class="form-label" for="group-sablon-name">
                    Nama Group Sablon <span class="required">*</span>
                  </label>
                  <input
                    id="group-sablon-name"
                    ref="groupNameInput"
                    v-model="namaGroup"
                    type="text"
                    class="form-control"
                    placeholder="Contoh: Kloter Pagi / Sablon Putih 3 Des"
                    :disabled="saving"
                  />
                </div>

                <div class="form-group">
                  <label class="form-label" for="group-sablon-note">Catatan (Opsional)</label>
                  <input
                    id="group-sablon-note"
                    v-model="catatan"
                    type="text"
                    class="form-control"
                    placeholder="Contoh: Pakai tinta putih solid"
                    :disabled="saving"
                  />
                </div>

                <div class="form-group" style="margin-bottom: 0;">
                  <div class="sisi-header-row" style="margin-bottom: 8px;">
                    <label class="form-label" style="margin: 0;">
                      Pilih Pesanan ({{ selectedPesananIds.length }} dipilih)
                    </label>
                    <div class="action-group">
                      <label
                        style="display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; cursor: pointer;"
                      >
                        <input v-model="onlyActiveOrders" type="checkbox" :disabled="saving" />
                        <span>Hanya Pesanan Aktif</span>
                      </label>
                      <button
                        v-if="selectedPesananIds.length"
                        type="button"
                        class="btn btn-ghost btn-sm"
                        :disabled="saving"
                        @click="selectedPesananIds = []"
                      >
                        Kosongkan
                      </button>
                    </div>
                  </div>

                  <div class="search-box" style="width: 100%; min-width: 0; margin-bottom: 8px;">
                    <span class="material-symbols-rounded input-icon">search</span>
                    <input
                      v-model="orderSearchQuery"
                      type="text"
                      class="form-control"
                      placeholder="Cari nama pemesan, produk, atau asal pesanan..."
                      :disabled="saving"
                    />
                  </div>

                  <div
                    style="max-height: 280px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 6px;"
                  >
                    <div v-if="!modalOrderOptions.length" class="form-hint" style="padding: 12px; text-align: center;">
                      Tidak ada pesanan yang cocok.
                    </div>
                    <label
                      v-for="order in modalOrderOptions"
                      :key="order.id"
                      style="display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: var(--radius-sm); cursor: pointer;"
                      :style="isOrderSelected(order.id) ? 'background: var(--bg-soft);' : ''"
                    >
                      <input
                        type="checkbox"
                        class="op-checkbox"
                        :checked="isOrderSelected(order.id)"
                        :disabled="saving"
                        @change="toggleOrderSelection(order.id)"
                      />
                      <div style="flex: 1; min-width: 0;">
                        <div style="font-size: 13.5px; font-weight: 600;">
                          {{ order.namaPemesan }}
                          <span class="badge-count" style="margin-left: 6px;">
                            {{ order.jumlahProduk }} pcs
                          </span>
                        </div>
                        <div class="form-hint" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                          {{ order.namaProduk }}
                          <template v-if="order.namaAsalPesanan"> • {{ order.namaAsalPesanan }}</template>
                        </div>
                      </div>
                      <span
                        class="status-badge"
                        :class="order.statusSelesai ? 'done' : 'active'"
                      >
                        {{ order.statusSelesai ? 'Selesai' : 'Aktif' }}
                      </span>
                    </label>
                  </div>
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
                  <span>{{ saving ? 'Menyimpan...' : 'Simpan Group' }}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    `
  };
})(window);
