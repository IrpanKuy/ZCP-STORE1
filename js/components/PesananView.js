(function (global) {
  'use strict';

  global.ZcpComponents = global.ZcpComponents || {};

  var stagedFileSeq = 1;
  var produkRowSeq = 1;

  function makeProdukRow(overrides) {
    var o = overrides && typeof overrides === 'object' ? overrides : {};
    return {
      localId: ++produkRowSeq,
      itemId: o.itemId || '',
      selectedProdukKey: o.selectedProdukKey || '',
      snapshotProdukId: o.snapshotProdukId || '',
      snapshotProdukName: o.snapshotProdukName || '',
      snapshotKategoriId: o.snapshotKategoriId || '',
      snapshotKategoriName: o.snapshotKategoriName || '',
      selectedTemplateKey: o.selectedTemplateKey || '',
      snapshotTemplate: o.snapshotTemplate || null,
      jumlahProduk: Math.max(1, parseInt(o.jumlahProduk, 10) || 1)
    };
  }

  global.ZcpComponents.PesananView = {
    name: 'PesananView',
    props: {
      pesananList: {
        type: Array,
        default: function () {
          return [];
        }
      },
      produkList: {
        type: Array,
        default: function () {
          return [];
        }
      },
      kategoriProdukList: {
        type: Array,
        default: function () {
          return [];
        }
      },
      expedisiList: {
        type: Array,
        default: function () {
          return [];
        }
      },
      asalPesananList: {
        type: Array,
        default: function () {
          return [];
        }
      },
      statusShopeeList: {
        type: Array,
        default: function () {
          return [];
        }
      },
      groupSablonList: {
        type: Array,
        default: function () {
          return [];
        }
      },
      loading: { type: Boolean, default: false },
      driveReady: { type: Boolean, default: false },
      userRole: { type: String, default: 'superadmin' },
      hasMore: { type: Boolean, default: false },
      defaultPageSize: {
        type: [Number, String],
        default: 10
      }
    },
    emits: ['notify', 'request-confirm', 'go-master', 'refresh-group-sablon', 'load-more'],
    data: function () {
      return {
        searchQuery: '',
        statusFilter: 'all',
        kategoriFilter: '',
        produkFilter: '',
        asalFilter: '',
        statusShopeeFilter: '',
        sortOrder: 'oldest',
        currentPage: 1,
        localPageSize: this.defaultPageSize,
        modalOpen: false,
        editingOrder: null,
        saving: false,
        togglingSablonMap: {},
        updatingStatusShopeeMap: {},
        uploadProgressText: '',
        formError: '',
        isDragging: false,
        form: {
          namaPemesan: '',
          selectedAsalKey: '',
          snapshotAsalId: '',
          snapshotAsalName: '',
          produkItems: [makeProdukRow()],
          selectedExpedisiKey: '',
          snapshotExpedisiId: '',
          snapshotExpedisiName: '',
          selectedStatusShopeeKey: '',
          snapshotStatusShopeeId: '',
          snapshotStatusShopeeName: '',
          catatan: '',
          anggapSablonSelesai: false,
          existingFiles: [],
          removedFileIds: [],
          stagedFiles: []
        },
        previewOrder: null,
        groupModalOrder: null,
        groupModalSelectedIds: [],
        newGroupName: '',
        newGroupCatatan: '',
        groupModalError: '',
        savingGroupModal: false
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
      statusFilter: function () {
        this.currentPage = 1;
      },
      kategoriFilter: function () {
        this.currentPage = 1;
      },
      produkFilter: function () {
        this.currentPage = 1;
      },
      asalFilter: function () {
        this.currentPage = 1;
      },
      statusShopeeFilter: function () {
        this.currentPage = 1;
      },
      sortOrder: function () {
        this.currentPage = 1;
      }
    },
    computed: {
      isReadOnly: function () {
        return this.userRole === 'karyawan';
      },
      kategoriFilterOptions: function () {
        var map = {};
        var names = [];
        this.kategoriProdukList.forEach(function (k) {
          if (k && k.namaKategori && !map[k.namaKategori]) {
            map[k.namaKategori] = true;
            names.push(k.namaKategori);
          }
        });
        var self = this;
        this.pesananList.forEach(function (o) {
          self.getOrderKategoriNames(o).forEach(function (kName) {
            if (kName && !map[kName]) {
              map[kName] = true;
              names.push(kName);
            }
          });
        });
        return names.sort();
      },
      produkFilterOptions: function () {
        var map = {};
        var names = [];
        this.produkList.forEach(function (p) {
          if (p.namaProduk && !map[p.namaProduk]) {
            map[p.namaProduk] = true;
            names.push(p.namaProduk);
          }
        });
        var self = this;
        this.pesananList.forEach(function (o) {
          self.getOrderProdukItems(o).forEach(function (item) {
            if (item.namaProduk && !map[item.namaProduk]) {
              map[item.namaProduk] = true;
              names.push(item.namaProduk);
            }
          });
        });
        return names.sort();
      },
      asalFilterOptions: function () {
        var map = {};
        var names = [];
        this.asalPesananList.forEach(function (a) {
          if (a.namaAsal && !map[a.namaAsal]) {
            map[a.namaAsal] = true;
            names.push(a.namaAsal);
          }
        });
        this.pesananList.forEach(function (o) {
          if (o.namaAsalPesanan && !map[o.namaAsalPesanan]) {
            map[o.namaAsalPesanan] = true;
            names.push(o.namaAsalPesanan);
          }
        });
        return names.sort();
      },
      statusShopeeFilterOptions: function () {
        var map = {};
        var names = [];
        this.statusShopeeList.forEach(function (st) {
          if (st && st.namaStatus && !map[st.namaStatus]) {
            map[st.namaStatus] = true;
            names.push(st.namaStatus);
          }
        });
        var self = this;
        this.pesananList.forEach(function (o) {
          var sName = self.resolveOrderStatusShopeeName(o);
          if (sName && !map[sName]) {
            map[sName] = true;
            names.push(sName);
          }
        });
        return names.sort();
      },
      filteredList: function () {
        var q = this.searchQuery.trim().toLowerCase();
        var status = this.statusFilter;
        var katFilter = this.kategoriFilter;
        var produk = this.produkFilter;
        var asal = this.asalFilter;
        var shopeeFilter = this.statusShopeeFilter;
        var self = this;

        return this.pesananList.filter(function (order) {
          var items = self.getOrderProdukItems(order);
          var katNames = self.getOrderKategoriNames(order);
          var shopeeName = self.resolveOrderStatusShopeeName(order);
          if (status === 'active' && order.statusSelesai) return false;
          if (status === 'done' && !order.statusSelesai) return false;
          if (katFilter && katNames.indexOf(katFilter) === -1) return false;
          if (
            produk &&
            !items.some(function (it) {
              return it.namaProduk === produk;
            })
          ) {
            return false;
          }
          if (asal && order.namaAsalPesanan !== asal) return false;
          if (shopeeFilter === '__empty__' && shopeeName) return false;
          if (shopeeFilter && shopeeFilter !== '__empty__' && shopeeName !== shopeeFilter) {
            return false;
          }
          if (!q) return true;

          var matchPemesan = (order.namaPemesan || '').toLowerCase().indexOf(q) !== -1;
          var matchProduk =
            (order.namaProduk || '').toLowerCase().indexOf(q) !== -1 ||
            items.some(function (it) {
              return (it.namaProduk || '').toLowerCase().indexOf(q) !== -1;
            });
          var matchKategori = katNames.some(function (kName) {
            return kName.toLowerCase().indexOf(q) !== -1;
          });
          var matchShopee = shopeeName.toLowerCase().indexOf(q) !== -1;
          var matchTemplate =
            (order.namaTemplateSisi || '').toLowerCase().indexOf(q) !== -1 ||
            items.some(function (it) {
              return (it.namaTemplateSisi || '').toLowerCase().indexOf(q) !== -1;
            });
          var matchAsal = (order.namaAsalPesanan || '').toLowerCase().indexOf(q) !== -1;
          var matchExpedisi = (order.namaExpedisi || '').toLowerCase().indexOf(q) !== -1;
          var matchCatatan = (order.catatan || '').toLowerCase().indexOf(q) !== -1;
          var matchSisi =
            (Array.isArray(order.namaSisi) &&
              order.namaSisi.some(function (s) {
                return String(s).toLowerCase().indexOf(q) !== -1;
              })) ||
            items.some(function (it) {
              return (
                Array.isArray(it.namaSisi) &&
                it.namaSisi.some(function (s) {
                  return String(s).toLowerCase().indexOf(q) !== -1;
                })
              );
            });

          return (
            matchPemesan ||
            matchProduk ||
            matchKategori ||
            matchShopee ||
            matchTemplate ||
            matchAsal ||
            matchExpedisi ||
            matchCatatan ||
            matchSisi
          );
        });
      },
      sortedFilteredList: function () {
        if (global.ZcpPesananService && global.ZcpPesananService.sortOrdersByCreatedAt) {
          return global.ZcpPesananService.sortOrdersByCreatedAt(this.filteredList, this.sortOrder);
        }
        return this.filteredList;
      },
      paginatedList: function () {
        if (this.localPageSize === 'all') return this.sortedFilteredList;
        var size = Number(this.localPageSize) || 10;
        var start = (this.currentPage - 1) * size;
        return this.sortedFilteredList.slice(start, start + size);
      },
      formTotalPcs: function () {
        return (this.form.produkItems || []).reduce(function (sum, row) {
          return sum + Math.max(0, parseInt(row.jumlahProduk, 10) || 0);
        }, 0);
      },
      selectedExpedisiObj: function () {
        var key = this.form.selectedExpedisiKey;
        if (!key || key === '__snapshot__') return null;
        for (var i = 0; i < this.expedisiList.length; i++) {
          if (this.expedisiList[i].id === key) {
            return this.expedisiList[i];
          }
        }
        return null;
      },
      selectedAsalObj: function () {
        var key = this.form.selectedAsalKey;
        if (!key || key === '__snapshot__') return null;
        for (var i = 0; i < this.asalPesananList.length; i++) {
          if (this.asalPesananList[i].id === key) {
            return this.asalPesananList[i];
          }
        }
        return null;
      },
      selectedStatusShopeeObj: function () {
        var key = this.form.selectedStatusShopeeKey;
        if (!key || key === '__snapshot__') return null;
        for (var i = 0; i < this.statusShopeeList.length; i++) {
          if (this.statusShopeeList[i].id === key) {
            return this.statusShopeeList[i];
          }
        }
        return null;
      },
      masterMissingWarning: function () {
        return !this.produkList.length || !this.expedisiList.length || !this.asalPesananList.length;
      },
      totalPcsCount: function () {
        var self = this;
        return this.pesananList.reduce(function (sum, item) {
          return sum + self.getOrderTotalQty(item);
        }, 0);
      },
      activeOrdersCount: function () {
        return this.pesananList.filter(function (o) {
          return !o.statusSelesai;
        }).length;
      },
      doneOrdersCount: function () {
        return this.pesananList.filter(function (o) {
          return o.statusSelesai;
        }).length;
      }
    },
    beforeUnmount: function () {
      this.revokeAllStagedPreviews();
    },
    methods: {
      formatDate: function (ts) {
        return global.ZcpPesananService.formatDate(ts);
      },
      formatFileSize: function (bytes) {
        return global.ZcpPesananService.formatFileSize(bytes);
      },
      getOrderProdukItems: function (order) {
        if (global.ZcpPesananService && global.ZcpPesananService.getOrderProdukItems) {
          return global.ZcpPesananService.getOrderProdukItems(order);
        }
        return order && order.namaProduk
          ? [
              {
                itemId: 'item_1',
                produkId: order.produkId || '',
                namaProduk: order.namaProduk || '',
                kategoriId: order.kategoriId || '',
                namaKategori: order.namaKategori || '',
                templateSisiId: order.templateSisiId || '',
                namaTemplateSisi: order.namaTemplateSisi || '',
                namaSisi: Array.isArray(order.namaSisi) ? order.namaSisi : [],
                jumlahProduk: Number(order.jumlahProduk) || 0
              }
            ]
          : [];
      },
      getOrderTotalQty: function (order) {
        if (global.ZcpPesananService && global.ZcpPesananService.getOrderTotalQty) {
          return global.ZcpPesananService.getOrderTotalQty(order);
        }
        return Number(order && order.jumlahProduk) || 0;
      },
      resolveKategoriByIdOrName: function (kategoriId, fallbackName) {
        if (kategoriId) {
          for (var i = 0; i < this.kategoriProdukList.length; i++) {
            if (this.kategoriProdukList[i].id === kategoriId) {
              return this.kategoriProdukList[i].namaKategori || fallbackName || '';
            }
          }
        }
        return fallbackName || '';
      },
      resolveItemKategoriName: function (item, order) {
        if (!item) return '';
        var matchedProd = null;
        for (var i = 0; i < this.produkList.length; i++) {
          var p = this.produkList[i];
          if ((item.produkId && p.id === item.produkId) || (item.namaProduk && p.namaProduk === item.namaProduk)) {
            matchedProd = p;
            break;
          }
        }
        if (matchedProd) {
          var fromProd = this.resolveKategoriByIdOrName(matchedProd.kategoriId, matchedProd.namaKategori);
          if (fromProd) return fromProd;
        }
        return this.resolveKategoriByIdOrName(
          item.kategoriId || (order && order.kategoriId),
          item.namaKategori || (order && order.namaKategori)
        );
      },
      getOrderKategoriNames: function (order) {
        var self = this;
        var seen = {};
        var list = [];
        this.getOrderProdukItems(order).forEach(function (item) {
          var kName = self.resolveItemKategoriName(item, order);
          if (kName && !seen[kName]) {
            seen[kName] = true;
            list.push(kName);
          }
        });
        return list;
      },
      resolveOrderKategoriName: function (order) {
        return this.getOrderKategoriNames(order)[0] || '';
      },
      getProdukObjForRow: function (row) {
        var key = row && row.selectedProdukKey;
        if (!key || key === '__snapshot__') return null;
        for (var i = 0; i < this.produkList.length; i++) {
          if (this.produkList[i].id === key) {
            return this.produkList[i];
          }
        }
        return null;
      },
      getAvailableTemplatesForRow: function (row) {
        var prod = this.getProdukObjForRow(row);
        if (!prod) return [];
        if (global.ZcpMasterService && global.ZcpMasterService.normalizeTemplateSisiList) {
          return global.ZcpMasterService.normalizeTemplateSisiList(
            prod.templateSisi,
            prod.namaSisi
          );
        }
        return Array.isArray(prod.templateSisi) ? prod.templateSisi : [];
      },
      getSelectedTemplateForRow: function (row) {
        var key = row && row.selectedTemplateKey;
        if (!key) return null;
        if (key === '__snapshot_tpl__') {
          return row.snapshotTemplate || null;
        }
        var tpls = this.getAvailableTemplatesForRow(row);
        for (var i = 0; i < tpls.length; i++) {
          if (tpls[i].id === key) {
            return tpls[i];
          }
        }
        return null;
      },
      addProdukRow: function () {
        if (this.saving) return;
        this.form.produkItems.push(makeProdukRow());
      },
      removeProdukRow: function (idx) {
        if (this.saving || this.form.produkItems.length <= 1) return;
        this.form.produkItems.splice(idx, 1);
      },
      onProdukItemChange: function (row) {
        if (!row) return;
        var tpls = this.getAvailableTemplatesForRow(row);
        row.selectedTemplateKey = tpls.length === 1 ? tpls[0].id : '';
      },
      resolveOrderStatusShopeeName: function (order) {
        if (!order) return '';
        if (order.statusShopeeId) {
          for (var i = 0; i < this.statusShopeeList.length; i++) {
            if (this.statusShopeeList[i].id === order.statusShopeeId) {
              return this.statusShopeeList[i].namaStatus || order.namaStatusShopee || '';
            }
          }
        }
        return order.namaStatusShopee || '';
      },
      getOrderStatusShopeeSelectValue: function (order) {
        if (!order) return '';
        if (order.statusShopeeId) {
          var byId = this.statusShopeeList.find(function (st) {
            return st.id === order.statusShopeeId;
          });
          if (byId) return byId.id;
        }
        if (order.namaStatusShopee) {
          var byName = this.statusShopeeList.find(function (st) {
            return st.namaStatus === order.namaStatusShopee;
          });
          if (byName) return byName.id;
          return '__snapshot__';
        }
        return '';
      },
      getProductTemplateCount: function (produk) {
        if (global.ZcpMasterService && global.ZcpMasterService.normalizeTemplateSisiList) {
          return global.ZcpMasterService.normalizeTemplateSisiList(
            produk.templateSisi,
            produk.namaSisi
          ).length;
        }
        return Array.isArray(produk.templateSisi) ? produk.templateSisi.length : 0;
      },
      revokeAllStagedPreviews: function () {
        var staged = this.form.stagedFiles || [];
        for (var i = 0; i < staged.length; i++) {
          if (staged[i].previewUrl) {
            URL.revokeObjectURL(staged[i].previewUrl);
          }
        }
      },
      resetForm: function () {
        this.revokeAllStagedPreviews();
        this.editingOrder = null;
        this.formError = '';
        this.uploadProgressText = '';
        this.isDragging = false;
        this.form = {
          namaPemesan: '',
          selectedAsalKey: '',
          snapshotAsalId: '',
          snapshotAsalName: '',
          produkItems: [makeProdukRow()],
          selectedExpedisiKey: '',
          snapshotExpedisiId: '',
          snapshotExpedisiName: '',
          selectedStatusShopeeKey: '',
          snapshotStatusShopeeId: '',
          snapshotStatusShopeeName: '',
          catatan: '',
          anggapSablonSelesai: false,
          existingFiles: [],
          removedFileIds: [],
          stagedFiles: []
        };
      },
      openAddModal: function () {
        if (this.isReadOnly) return;
        this.resetForm();
        this.modalOpen = true;
        this.$nextTick(function () {
          if (this.$refs.pemesanInput) {
            this.$refs.pemesanInput.focus();
          }
        });
      },
      openEditModal: function (order) {
        if (this.isReadOnly) return;
        this.resetForm();
        this.editingOrder = order;

        var self = this;
        var matchedExpedisi = this.expedisiList.find(function (e) {
          return e.id === order.expedisiId || e.namaExpedisi === order.namaExpedisi;
        });
        var matchedAsal = this.asalPesananList.find(function (a) {
          return a.id === order.asalPesananId || a.namaAsal === order.namaAsalPesanan;
        });
        var matchedShopee = this.statusShopeeList.find(function (st) {
          return (
            (order.statusShopeeId && st.id === order.statusShopeeId) ||
            (order.namaStatusShopee && st.namaStatus === order.namaStatusShopee)
          );
        });

        var existingItems = this.getOrderProdukItems(order);
        var mappedRows = existingItems.map(function (it, idx) {
          var matchedProd = self.produkList.find(function (p) {
            return (it.produkId && p.id === it.produkId) || (it.namaProduk && p.namaProduk === it.namaProduk);
          });
          var snapshotTpl = {
            id: it.templateSisiId || '__snapshot_tpl__',
            namaTemplate: it.namaTemplateSisi || 'Template Tersimpan',
            sisiList: Array.isArray(it.namaSisi) ? it.namaSisi.slice() : [],
            groupings: Array.isArray(it.sisiGroupings) ? it.sisiGroupings.slice() : []
          };
          var tplKey = '__snapshot_tpl__';
          if (matchedProd) {
            var tpls =
              global.ZcpMasterService && global.ZcpMasterService.normalizeTemplateSisiList
                ? global.ZcpMasterService.normalizeTemplateSisiList(
                    matchedProd.templateSisi,
                    matchedProd.namaSisi
                  )
                : [];
            var matchedTpl = tpls.find(function (t) {
              return (
                (it.templateSisiId && t.id === it.templateSisiId) ||
                (it.namaTemplateSisi && t.namaTemplate === it.namaTemplateSisi)
              );
            });
            tplKey = matchedTpl ? matchedTpl.id : '__snapshot_tpl__';
          }
          return makeProdukRow({
            itemId: it.itemId || 'item_' + (idx + 1),
            selectedProdukKey: matchedProd ? matchedProd.id : '__snapshot__',
            snapshotProdukId: it.produkId || '',
            snapshotProdukName: it.namaProduk || '',
            snapshotKategoriId: it.kategoriId || '',
            snapshotKategoriName: it.namaKategori || '',
            selectedTemplateKey: tplKey,
            snapshotTemplate: snapshotTpl,
            jumlahProduk: Number(it.jumlahProduk) || 1
          });
        });

        this.form = {
          namaPemesan: order.namaPemesan || '',
          selectedAsalKey: matchedAsal
            ? matchedAsal.id
            : order.namaAsalPesanan
            ? '__snapshot__'
            : '',
          snapshotAsalId: order.asalPesananId || '',
          snapshotAsalName: order.namaAsalPesanan || '',
          produkItems: mappedRows.length ? mappedRows : [makeProdukRow()],
          selectedExpedisiKey: matchedExpedisi ? matchedExpedisi.id : '__snapshot__',
          snapshotExpedisiId: order.expedisiId || '',
          snapshotExpedisiName: order.namaExpedisi || '',
          selectedStatusShopeeKey: matchedShopee
            ? matchedShopee.id
            : order.namaStatusShopee
            ? '__snapshot__'
            : '',
          snapshotStatusShopeeId: order.statusShopeeId || '',
          snapshotStatusShopeeName: order.namaStatusShopee || '',
          catatan: order.catatan || '',
          anggapSablonSelesai: Boolean(order.anggapSablonSelesai),
          existingFiles: Array.isArray(order.fileDesigns)
            ? order.fileDesigns.map(function (f) {
                return Object.assign({}, f);
              })
            : [],
          removedFileIds: [],
          stagedFiles: []
        };

        this.modalOpen = true;
        this.$nextTick(function () {
          if (this.$refs.pemesanInput) {
            this.$refs.pemesanInput.focus();
          }
        });
      },
      closeModal: function () {
        if (this.saving) return;
        this.revokeAllStagedPreviews();
        this.modalOpen = false;
      },
      triggerFilePicker: function () {
        if (this.saving) return;
        if (this.$refs.fileInput) {
          this.$refs.fileInput.click();
        }
      },
      onFileInputChange: function (event) {
        var files = event && event.target && event.target.files ? event.target.files : [];
        this.stageFiles(files);
        if (event && event.target) {
          event.target.value = '';
        }
      },
      onFileDrop: function (event) {
        this.isDragging = false;
        if (this.saving) return;
        var files = event && event.dataTransfer && event.dataTransfer.files ? event.dataTransfer.files : [];
        this.stageFiles(files);
      },
      stageFiles: function (fileList) {
        var files = Array.prototype.slice.call(fileList || []);
        if (!files.length) return;

        for (var i = 0; i < files.length; i++) {
          var file = files[i];
          try {
            global.ZcpDriveService.validateFile(file);
            var isImage = file.type === 'image/png' || file.type === 'image/jpeg';
            this.form.stagedFiles.push({
              localId: ++stagedFileSeq,
              file: file,
              name: file.name,
              size: file.size,
              mimeType: file.type,
              previewUrl: isImage ? URL.createObjectURL(file) : ''
            });
          } catch (err) {
            this.$emit('notify', {
              type: 'error',
              message: err && err.message ? err.message : 'File tidak valid.'
            });
          }
        }
      },
      removeStagedFile: function (idx) {
        var item = this.form.stagedFiles[idx];
        if (item && item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
        this.form.stagedFiles.splice(idx, 1);
      },
      isMarkedForRemoval: function (fileId) {
        return this.form.removedFileIds.indexOf(fileId) !== -1;
      },
      toggleExistingFileRemoval: function (fileId) {
        var idx = this.form.removedFileIds.indexOf(fileId);
        if (idx === -1) {
          this.form.removedFileIds.push(fileId);
        } else {
          this.form.removedFileIds.splice(idx, 1);
        }
      },
      openPreviewModal: function (order) {
        this.previewOrder = order;
      },
      previewSingleExistingFile: function (file) {
        if (!file) return;
        this.previewOrder = {
          namaPemesan: this.form.namaPemesan || 'Preview File',
          namaProduk: 'File Design',
          fileDesigns: [file]
        };
      },
      closePreviewModal: function () {
        this.previewOrder = null;
      },
      savePesanan: async function () {
        this.formError = '';
        this.uploadProgressText = '';

        var namaPemesan = (this.form.namaPemesan || '').trim();
        if (!namaPemesan) {
          this.formError = 'Nama pemesan wajib diisi.';
          return;
        }

        var asalPesananId = '';
        var namaAsalPesanan = '';
        if (this.selectedAsalObj) {
          asalPesananId = this.selectedAsalObj.id;
          namaAsalPesanan = this.selectedAsalObj.namaAsal;
        } else if (this.form.selectedAsalKey === '__snapshot__') {
          asalPesananId = this.form.snapshotAsalId;
          namaAsalPesanan = this.form.snapshotAsalName;
        }
        if (!namaAsalPesanan && (!this.editingOrder || this.asalPesananList.length > 0)) {
          this.formError = 'Silakan pilih asal pesanan terlebih dahulu.';
          return;
        }

        var rows = Array.isArray(this.form.produkItems) ? this.form.produkItems : [];
        if (!rows.length) {
          this.formError = 'Tambahkan minimal 1 produk pada pesanan ini.';
          return;
        }

        var builtItems = [];
        for (var rIdx = 0; rIdx < rows.length; rIdx++) {
          var row = rows[rIdx];
          var rowLabel = rows.length > 1 ? 'Produk #' + (rIdx + 1) + ': ' : '';
          var prodObj = this.getProdukObjForRow(row);
          var pId = '';
          var pName = '';
          var katId = '';
          var katName = '';

          if (prodObj) {
            pId = prodObj.id;
            pName = prodObj.namaProduk;
            katId = prodObj.kategoriId || '';
            katName = this.resolveKategoriByIdOrName(prodObj.kategoriId, prodObj.namaKategori);
          } else if (row.selectedProdukKey === '__snapshot__') {
            pId = row.snapshotProdukId;
            pName = row.snapshotProdukName;
            katId = row.snapshotKategoriId || '';
            katName = this.resolveKategoriByIdOrName(row.snapshotKategoriId, row.snapshotKategoriName);
          }

          if (!pName) {
            this.formError = rowLabel + 'Silakan pilih produk terlebih dahulu.';
            return;
          }

          var tpl = this.getSelectedTemplateForRow(row);
          if (!tpl || !Array.isArray(tpl.sisiList) || !tpl.sisiList.length) {
            this.formError = rowLabel + 'Silakan pilih 1 template sisi sablon.';
            return;
          }

          var qty = parseInt(row.jumlahProduk, 10);
          if (!qty || qty < 1) {
            this.formError = rowLabel + 'Jumlah produk minimal 1 pcs.';
            return;
          }

          builtItems.push({
            itemId: row.itemId || 'item_' + (rIdx + 1),
            produkId: pId,
            namaProduk: pName,
            kategoriId: katId,
            namaKategori: katName,
            templateSisiId: tpl.id === '__snapshot_tpl__' ? '' : tpl.id,
            namaTemplateSisi: tpl.namaTemplate,
            namaSisi: tpl.sisiList.slice(),
            sisiGroupings: [],
            jumlahProduk: qty
          });
        }

        var expedisiId = '';
        var namaExpedisi = '';
        if (this.selectedExpedisiObj) {
          expedisiId = this.selectedExpedisiObj.id;
          namaExpedisi = this.selectedExpedisiObj.namaExpedisi;
        } else if (this.form.selectedExpedisiKey === '__snapshot__') {
          expedisiId = this.form.snapshotExpedisiId;
          namaExpedisi = this.form.snapshotExpedisiName;
        }
        if (!namaExpedisi) {
          this.formError = 'Silakan pilih expedisi pengiriman.';
          return;
        }

        if (this.form.stagedFiles.length > 0 && !this.driveReady) {
          this.formError =
            'Konfigurasi Google Drive API belum diisi di menu Pengaturan, sehingga file desain tidak bisa diupload. Hapus file terpilih jika ingin menyimpan tanpa file.';
          return;
        }

        this.saving = true;
        var self = this;
        try {
          var uploadedFiles = [];
          if (this.form.stagedFiles.length > 0) {
            var rawFiles = this.form.stagedFiles.map(function (s) {
              return s.file;
            });
            uploadedFiles = await global.ZcpDriveService.uploadMultipleFiles(
              rawFiles,
              'designs',
              function (prog) {
                var pct = typeof prog.percent === 'number' ? ' (' + prog.percent + '%)' : '';
                self.uploadProgressText =
                  'Mengupload file ' +
                  prog.current +
                  '/' +
                  prog.total +
                  ': ' +
                  prog.fileName +
                  pct +
                  '...';
              }
            );
          }

          this.uploadProgressText = 'Menyimpan pesanan ke database...';

          var keptExisting = this.form.existingFiles.filter(function (f) {
            return self.form.removedFileIds.indexOf(f.fileId) === -1;
          });
          var mergedFiles = keptExisting.concat(uploadedFiles);

          var statusShopeeId = '';
          var namaStatusShopee = '';
          if (this.selectedStatusShopeeObj) {
            statusShopeeId = this.selectedStatusShopeeObj.id;
            namaStatusShopee = this.selectedStatusShopeeObj.namaStatus;
          } else if (this.form.selectedStatusShopeeKey === '__snapshot__') {
            statusShopeeId = this.form.snapshotStatusShopeeId;
            namaStatusShopee = this.form.snapshotStatusShopeeName;
          }

          var payload = {
            namaPemesan: namaPemesan,
            asalPesananId: asalPesananId,
            namaAsalPesanan: namaAsalPesanan,
            produkItems: builtItems,
            fileDesigns: mergedFiles,
            expedisiId: expedisiId,
            namaExpedisi: namaExpedisi,
            statusShopeeId: statusShopeeId,
            namaStatusShopee: namaStatusShopee,
            catatan: this.form.catatan,
            anggapSablonSelesai: Boolean(this.form.anggapSablonSelesai)
          };

          if (this.editingOrder) {
            await global.ZcpPesananService.updatePesanan(
              this.editingOrder.id,
              payload,
              this.editingOrder.sisiProgress
            );

            if (this.driveReady && this.form.removedFileIds.length > 0) {
              for (var i = 0; i < this.form.removedFileIds.length; i++) {
                try {
                  await global.ZcpDriveService.deleteFile(this.form.removedFileIds[i]);
                } catch (driveErr) {
                  // Abaikan kegagalan hapus file Drive
                }
              }
            }

            this.$emit('notify', {
              type: 'success',
              message: 'Pesanan "' + namaPemesan + '" berhasil diperbarui.'
            });
          } else {
            await global.ZcpPesananService.addPesanan(payload);
            this.$emit('notify', {
              type: 'success',
              message: 'Pesanan "' + namaPemesan + '" berhasil ditambahkan.'
            });
          }

          this.revokeAllStagedPreviews();
          this.modalOpen = false;
        } catch (err) {
          this.formError = err && err.message ? err.message : 'Gagal menyimpan pesanan.';
        } finally {
          this.saving = false;
          this.uploadProgressText = '';
        }
      },
      onToggleAnggapSablonSelesai: async function (order) {
        if (this.isReadOnly || !order || this.togglingSablonMap[order.id]) return;
        var nextVal = !order.anggapSablonSelesai;
        this.togglingSablonMap[order.id] = true;
        try {
          await global.ZcpPesananService.toggleAnggapSablonSelesai(order.id, nextVal, order);
          this.$emit('notify', {
            type: nextVal ? 'success' : 'info',
            message: nextVal
              ? 'Semua sablon "' + order.namaPemesan + '" dianggap selesai (100% di Operasional).'
              : 'Mode anggap sablon selesai untuk "' + order.namaPemesan + '" dinonaktifkan.'
          });
        } catch (err) {
          this.$emit('notify', {
            type: 'error',
            message: (err && err.message) || 'Gagal mengubah status anggap sablon selesai.'
          });
        } finally {
          this.togglingSablonMap[order.id] = false;
        }
      },
      onChangeOrderStatusShopee: async function (order, rawKey) {
        if (this.isReadOnly || !order || this.updatingStatusShopeeMap[order.id]) return;
        if (rawKey === '__snapshot__') return;

        var statusShopeeId = '';
        var namaStatusShopee = '';
        if (rawKey) {
          var found = this.statusShopeeList.find(function (st) {
            return st.id === rawKey;
          });
          if (!found) return;
          statusShopeeId = found.id;
          namaStatusShopee = found.namaStatus;
        }

        this.updatingStatusShopeeMap[order.id] = true;
        try {
          await global.ZcpPesananService.updateStatusShopee(
            order.id,
            {
              statusShopeeId: statusShopeeId,
              namaStatusShopee: namaStatusShopee
            },
            order
          );
          this.$emit('notify', {
            type: 'success',
            message: namaStatusShopee
              ? 'Status Shopee "' + order.namaPemesan + '" diubah ke "' + namaStatusShopee + '".'
              : 'Status Shopee "' + order.namaPemesan + '" dikosongkan.'
          });
        } catch (err) {
          this.$emit('notify', {
            type: 'error',
            message: (err && err.message) || 'Gagal mengubah status pesanan Shopee.'
          });
        } finally {
          this.updatingStatusShopeeMap[order.id] = false;
        }
      },
      confirmDelete: function (order) {
        if (this.isReadOnly) return;
        var self = this;
        var hasFiles = Array.isArray(order.fileDesigns) && order.fileDesigns.length > 0;
        this.$emit('request-confirm', {
          title: 'Hapus Pesanan',
          message:
            'Hapus pesanan atas nama "' +
            order.namaPemesan +
            '" (' +
            order.namaProduk +
            ' - ' +
            order.jumlahProduk +
            ' pcs)?' +
            (hasFiles && this.driveReady ? ' File desain terkait di Google Drive juga akan dipindahkan ke Trash.' : ''),
          confirmText: 'Hapus Pesanan',
          variant: 'danger',
          onConfirm: async function () {
            await global.ZcpPesananService.deletePesanan(order.id, order.namaPemesan);
            if (hasFiles && self.driveReady) {
              for (var i = 0; i < order.fileDesigns.length; i++) {
                var fid = order.fileDesigns[i] && order.fileDesigns[i].fileId;
                if (fid) {
                  try {
                    await global.ZcpDriveService.deleteFile(fid);
                  } catch (e) {
                    // Best-effort cleanup
                  }
                }
              }
            }
            self.$emit('notify', {
              type: 'success',
              message: 'Pesanan "' + order.namaPemesan + '" berhasil dihapus.'
            });
          }
        });
      },
      getOrderGroups: function (pesananId) {
        if (!pesananId || !Array.isArray(this.groupSablonList)) return [];
        return this.groupSablonList.filter(function (g) {
          return Array.isArray(g.pesananIds) && g.pesananIds.indexOf(pesananId) !== -1;
        });
      },
      openGroupModal: function (order) {
        if (this.isReadOnly || !order) return;
        this.groupModalOrder = order;
        this.groupModalSelectedIds = this.getOrderGroups(order.id).map(function (g) {
          return g.id;
        });
        this.newGroupName = '';
        this.newGroupCatatan = '';
        this.groupModalError = '';
        this.savingGroupModal = false;
      },
      closeGroupModal: function () {
        if (this.savingGroupModal) return;
        this.groupModalOrder = null;
      },
      toggleGroupSelection: function (groupId) {
        if (this.savingGroupModal) return;
        var idx = this.groupModalSelectedIds.indexOf(groupId);
        if (idx === -1) {
          this.groupModalSelectedIds.push(groupId);
        } else {
          this.groupModalSelectedIds.splice(idx, 1);
        }
      },
      createNewGroupFromModal: async function () {
        if (!this.groupModalOrder || this.savingGroupModal) return;
        this.groupModalError = '';
        var cleanName = this.newGroupName.trim();
        if (!cleanName) {
          this.groupModalError = 'Nama group baru wajib diisi.';
          return;
        }
        var duplicate = (this.groupSablonList || []).some(function (g) {
          return (g.namaGroup || '').trim().toLowerCase() === cleanName.toLowerCase();
        });
        if (duplicate) {
          this.groupModalError = 'Group sablon "' + cleanName + '" sudah ada. Silakan centang dari daftar di atas.';
          return;
        }

        this.savingGroupModal = true;
        try {
          var res = await global.ZcpMasterService.addGroupSablon({
            namaGroup: cleanName,
            pesananIds: [this.groupModalOrder.id],
            catatan: this.newGroupCatatan.trim()
          });
          if (res && res.id && this.groupModalSelectedIds.indexOf(res.id) === -1) {
            this.groupModalSelectedIds.push(res.id);
          }
          this.newGroupName = '';
          this.newGroupCatatan = '';
          this.$emit('refresh-group-sablon');
          this.$emit('notify', {
            type: 'success',
            message:
              'Group "' +
              cleanName +
              '" dibuat dan pesanan "' +
              this.groupModalOrder.namaPemesan +
              '" langsung dimasukkan.'
          });
        } catch (err) {
          this.groupModalError = (err && err.message) || 'Gagal membuat group baru.';
        } finally {
          this.savingGroupModal = false;
        }
      },
      saveOrderGroupMembership: async function () {
        if (!this.groupModalOrder || this.savingGroupModal) return;
        this.groupModalError = '';
        this.savingGroupModal = true;
        try {
          await global.ZcpMasterService.setPesananMembershipInGroups(
            this.groupModalOrder.id,
            this.groupModalSelectedIds,
            this.groupSablonList
          );
          this.$emit('refresh-group-sablon');
          this.$emit('notify', {
            type: 'success',
            message:
              'Pengaturan group untuk pesanan "' +
              this.groupModalOrder.namaPemesan +
              '" disimpan.'
          });
          this.groupModalOrder = null;
        } catch (err) {
          this.groupModalError = (err && err.message) || 'Gagal menyimpan pengaturan group.';
        } finally {
          this.savingGroupModal = false;
        }
      }
    },
    template: `
      <div>
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-top">
              <div>
                <div class="kpi-label">Total Pesanan</div>
                <div class="kpi-value">{{ pesananList.length }}</div>
              </div>
              <div class="kpi-icon-box">
                <span class="material-symbols-rounded">shopping_bag</span>
              </div>
            </div>
            <div class="kpi-divider"></div>
            <div class="kpi-footer">
              Total <span class="kpi-highlight">{{ totalPcsCount }} pcs</span> tercatat
            </div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <div>
                <div class="kpi-label">Sedang Diproses</div>
                <div class="kpi-value">{{ activeOrdersCount }}</div>
              </div>
              <div class="kpi-icon-box">
                <span class="material-symbols-rounded">pending_actions</span>
              </div>
            </div>
            <div class="kpi-divider"></div>
            <div class="kpi-footer">
              Pesanan aktif menunggu selesai
            </div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <div>
                <div class="kpi-label">Pesanan Selesai</div>
                <div class="kpi-value">{{ doneOrdersCount }}</div>
              </div>
              <div class="kpi-icon-box">
                <span class="material-symbols-rounded">task_alt</span>
              </div>
            </div>
            <div class="kpi-divider"></div>
            <div class="kpi-footer">
              <span class="kpi-highlight">Siap kirim</span> / selesai dikerjakan
            </div>
          </div>
        </div>

        <div class="card">
          <div class="panel-toolbar">
            <div class="panel-heading">
              <h2>Daftar Pesanan Sablon</h2>
              <p>Kelola pesanan pelanggan, asal pesanan, template sisi produk, file desain, dan expedisi.</p>
            </div>

            <div class="panel-actions">
              <div class="search-box">
                <span class="material-symbols-rounded input-icon">search</span>
                <input
                  v-model="searchQuery"
                  type="text"
                  class="form-control"
                  placeholder="Cari pemesan, asal, produk..."
                  aria-label="Cari pesanan"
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

              <select v-model="statusFilter" class="filter-select" aria-label="Filter status">
                <option value="all">Semua Status</option>
                <option value="active">Diproses</option>
                <option value="done">Selesai</option>
              </select>

              <select v-model="asalFilter" class="filter-select" aria-label="Filter asal pesanan">
                <option value="">Semua Asal</option>
                <option v-for="aName in asalFilterOptions" :key="aName" :value="aName">
                  {{ aName }}
                </option>
              </select>

              <select v-model="kategoriFilter" class="filter-select" aria-label="Filter kategori">
                <option value="">Semua Kategori</option>
                <option v-for="kName in kategoriFilterOptions" :key="kName" :value="kName">
                  {{ kName }}
                </option>
              </select>

              <select v-model="produkFilter" class="filter-select" aria-label="Filter produk">
                <option value="">Semua Produk</option>
                <option v-for="pName in produkFilterOptions" :key="pName" :value="pName">
                  {{ pName }}
                </option>
              </select>

              <select v-model="statusShopeeFilter" class="filter-select" aria-label="Filter status pesanan Shopee">
                <option value="">Semua Status Shopee</option>
                <option value="__empty__">Belum Ada Status Shopee</option>
                <option v-for="sName in statusShopeeFilterOptions" :key="sName" :value="sName">
                  {{ sName }}
                </option>
              </select>

              <select v-model="sortOrder" class="filter-select" aria-label="Urutkan pesanan">
                <option value="oldest">Urutkan: Terlama</option>
                <option value="newest">Urutkan: Terbaru</option>
              </select>

              <button v-if="!isReadOnly" type="button" class="btn btn-primary" @click="openAddModal">
                <span class="material-symbols-rounded" style="font-size: 19px;">add</span>
                <span>Tambah Pesanan</span>
              </button>
            </div>
          </div>

          <div v-if="loading" class="empty-state">
            <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
            <p>Memuat daftar pesanan...</p>
          </div>

          <div v-else-if="!filteredList.length" class="empty-state">
            <div class="empty-state-icon">
              <span class="material-symbols-rounded">shopping_bag</span>
            </div>
            <h3>{{ (searchQuery || statusFilter !== 'all' || kategoriFilter || produkFilter || asalFilter || statusShopeeFilter) ? 'Pesanan tidak ditemukan' : 'Belum ada data pesanan' }}</h3>
            <p>
              {{
                (searchQuery || statusFilter !== 'all' || kategoriFilter || produkFilter || asalFilter || statusShopeeFilter)
                  ? 'Coba ubah kata kunci pencarian atau reset filter di atas.'
                  : (isReadOnly ? 'Belum ada data pesanan yang tercatat.' : 'Tambahkan pesanan pertama dengan memilih produk, template sisi, asal pesanan, dan expedisi.')
              }}
            </p>
            <button
              v-if="!isReadOnly && !(searchQuery || statusFilter !== 'all' || kategoriFilter || produkFilter || asalFilter || statusShopeeFilter)"
              type="button"
              class="btn btn-primary"
              @click="openAddModal"
            >
              <span class="material-symbols-rounded" style="font-size: 19px;">add</span>
              <span>Tambah Pesanan Pertama</span>
            </button>
          </div>

          <div v-else class="table-container">
            <table class="data-table responsive-table pesanan-table">
              <thead>
                <tr>
                  <th class="col-no">No</th>
                  <th>Pemesan &amp; Asal</th>
                  <th>Produk &amp; Template Sisi</th>
                  <th>Jumlah</th>
                  <th>File Design</th>
                  <th>Expedisi</th>
                  <th>Status</th>
                  <th>Dibuat</th>
                  <th v-if="!isReadOnly" class="col-actions">Aksi</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(order, index) in paginatedList" :key="order.id">
                  <td class="col-no" data-label="No">
                    {{ (localPageSize === 'all' ? 0 : (currentPage - 1) * Number(localPageSize)) + index + 1 }}
                  </td>
                  <td data-label="Pemesan & Asal">
                    <div>
                      <div class="item-title-cell">
                        <span class="item-mini-icon">
                          <span class="material-symbols-rounded" style="font-size: 18px;">person</span>
                        </span>
                        <span>{{ order.namaPemesan }}</span>
                      </div>
                      <div v-if="order.namaAsalPesanan" style="margin-top: 5px;">
                        <span class="asal-badge">
                          <span class="material-symbols-rounded" style="font-size: 13px;">storefront</span>
                          <span>{{ order.namaAsalPesanan }}</span>
                        </span>
                      </div>
                      <div
                        v-if="getOrderGroups(order.id).length"
                        class="chips-wrap"
                        style="margin-top: 5px;"
                      >
                        <span
                          v-for="grp in getOrderGroups(order.id)"
                          :key="grp.id"
                          class="template-badge"
                          title="Group Sablon"
                        >
                          <span class="material-symbols-rounded" style="font-size: 12px; vertical-align: middle; margin-right: 3px;">workspaces</span>{{ grp.namaGroup }}
                        </span>
                      </div>
                      <div v-if="order.catatan" class="note-preview" :title="order.catatan">
                        {{ order.catatan }}
                      </div>
                    </div>
                  </td>
                  <td class="sisi-cell" data-label="Produk & Template">
                    <div class="pesanan-produk-items-cell">
                      <div
                        v-for="(item, pIdx) in getOrderProdukItems(order)"
                        :key="item.itemId || pIdx"
                        class="pesanan-produk-cell-item"
                      >
                        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 5px;">
                          <span v-if="getOrderProdukItems(order).length > 1" class="pesanan-produk-index">
                            #{{ pIdx + 1 }}
                          </span>
                          <strong>{{ item.namaProduk }}</strong>
                          <span v-if="getOrderProdukItems(order).length > 1" class="badge-count" style="font-size: 11px;">
                            {{ item.jumlahProduk }} pcs
                          </span>
                          <span v-if="resolveItemKategoriName(item, order)" class="kategori-badge">
                            {{ resolveItemKategoriName(item, order) }}
                          </span>
                          <span v-if="item.namaTemplateSisi" class="template-badge">
                            {{ item.namaTemplateSisi }}
                          </span>
                        </div>
                        <div class="chips-wrap">
                          <span
                            v-for="(sisi, sIdx) in item.namaSisi"
                            :key="sIdx"
                            class="chip"
                          >
                            {{ sisi }}
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td data-label="Jumlah">
                    <span class="badge-count">{{ getOrderTotalQty(order) }} pcs</span>
                    <div v-if="getOrderProdukItems(order).length > 1" class="form-hint" style="margin-top: 3px;">
                      {{ getOrderProdukItems(order).length }} produk
                    </div>
                  </td>
                  <td data-label="File Design">
                    <button
                      v-if="order.fileDesigns && order.fileDesigns.length"
                      type="button"
                      class="btn btn-secondary btn-sm"
                      @click="openPreviewModal(order)"
                    >
                      <span class="material-symbols-rounded" style="font-size: 16px;">attach_file</span>
                      <span>{{ order.fileDesigns.length }} file</span>
                    </button>
                    <span v-else style="color: var(--text-muted); font-size: 12.5px;">Tidak ada</span>
                  </td>
                  <td data-label="Expedisi">
                    <span class="chip">{{ order.namaExpedisi }}</span>
                  </td>
                  <td data-label="Status">
                    <div style="display: flex; flex-direction: column; gap: 6px; align-items: flex-start;">
                      <span class="status-badge" :class="order.statusSelesai ? 'done' : 'active'">
                        <span class="material-symbols-rounded" style="font-size: 15px;">
                          {{ order.statusSelesai ? 'check_circle' : 'schedule' }}
                        </span>
                        <span>{{ order.statusSelesai ? 'Selesai' : 'Diproses' }}</span>
                      </span>
                      <button
                        v-if="!isReadOnly"
                        type="button"
                        class="toggle-switch-inline"
                        :class="{ 'is-on': order.anggapSablonSelesai }"
                        role="switch"
                        :aria-checked="Boolean(order.anggapSablonSelesai)"
                        :disabled="Boolean(togglingSablonMap[order.id])"
                        title="Jika ON, progres seluruh sisi sablon pada pesanan ini dianggap 100% selesai di Operasional"
                        @click="onToggleAnggapSablonSelesai(order)"
                      >
                        <span class="toggle-switch-track">
                          <span class="toggle-switch-thumb"></span>
                        </span>
                        <span class="toggle-switch-label">
                          Sablon Selesai: {{ order.anggapSablonSelesai ? 'ON' : 'OFF' }}
                        </span>
                      </button>
                      <span
                        v-else-if="order.anggapSablonSelesai"
                        class="status-badge done"
                        style="font-size: 11px;"
                      >
                        Sablon Dianggap Selesai
                      </span>

                      <select
                        v-if="!isReadOnly"
                        class="shopee-inline-select"
                        :value="getOrderStatusShopeeSelectValue(order)"
                        :disabled="Boolean(updatingStatusShopeeMap[order.id])"
                        aria-label="Ubah status pesanan Shopee"
                        title="Ubah status pesanan Shopee"
                        @change="onChangeOrderStatusShopee(order, $event.target.value)"
                      >
                        <option value="">-- Status Shopee --</option>
                        <option
                          v-if="getOrderStatusShopeeSelectValue(order) === '__snapshot__'"
                          value="__snapshot__"
                        >
                          {{ order.namaStatusShopee }} (Master dihapus)
                        </option>
                        <option
                          v-for="st in statusShopeeList"
                          :key="st.id"
                          :value="st.id"
                        >
                          {{ st.namaStatus }}
                        </option>
                      </select>
                      <span
                        v-else-if="resolveOrderStatusShopeeName(order)"
                        class="shopee-status-badge"
                      >
                        <span class="material-symbols-rounded" style="font-size: 13px;">local_mall</span>
                        <span>{{ resolveOrderStatusShopeeName(order) }}</span>
                      </span>
                    </div>
                  </td>
                  <td data-label="Dibuat" style="white-space: nowrap; font-size: 13px; color: var(--text-secondary);">{{ formatDate(order.createdAt) }}</td>
                  <td v-if="!isReadOnly" class="col-actions" data-label="Aksi">
                    <div class="pesanan-actions-stack">
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        @click="openGroupModal(order)"
                      >
                        <span class="material-symbols-rounded" style="font-size: 16px;">workspaces</span>
                        <span>Atur Group</span>
                      </button>
                      <div class="pesanan-actions-row">
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm"
                          @click="openEditModal(order)"
                        >
                          <span class="material-symbols-rounded" style="font-size: 15px;">edit</span>
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          class="btn btn-danger btn-sm"
                          @click="confirmDelete(order)"
                        >
                          <span class="material-symbols-rounded" style="font-size: 15px;">delete</span>
                          <span>Hapus</span>
                        </button>
                      </div>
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

          <div
            v-if="hasMore && !loading"
            style="padding: 12px 20px; border-top: 1px solid var(--border-color); text-align: center;"
          >
            <button type="button" class="btn btn-secondary btn-sm" @click="$emit('load-more')">
              <span>Muat Pesanan Lebih Lama (+150)</span>
            </button>
          </div>
        </div>

        <!-- Modal Tambah / Edit Pesanan -->
        <div
          v-if="modalOpen"
          class="modal-overlay"
          role="dialog"
          aria-modal="true"
          @click.self="closeModal"
        >
          <div class="modal-card modal-lg">
            <div class="modal-header">
              <h3 class="modal-title">
                {{ editingOrder ? 'Edit Pesanan' : 'Tambah Pesanan Baru' }}
              </h3>
              <button
                type="button"
                class="btn btn-ghost btn-icon"
                :disabled="saving"
                aria-label="Tutup modal"
                @click="closeModal"
              >
                <span class="material-symbols-rounded">close</span>
              </button>
            </div>

            <form @submit.prevent="savePesanan">
              <div class="modal-body">
                <div v-if="masterMissingWarning && !editingOrder" class="alert alert-warning" role="alert">
                  <span class="material-symbols-rounded">warning</span>
                  <div style="flex: 1;">
                    <strong>Master Data belum lengkap.</strong>
                    <div>
                      Pastikan Master Produk, Master Expedisi, dan Master Asal Pesanan sudah terisi sebelum membuat pesanan.
                    </div>
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      style="margin-top: 8px;"
                      @click="closeModal(); $emit('go-master');"
                    >
                      Buka Master Data
                    </button>
                  </div>
                </div>

                <div v-if="formError" class="alert alert-danger" role="alert">
                  <span class="material-symbols-rounded">error</span>
                  <div>{{ formError }}</div>
                </div>

                <div class="form-row-2">
                  <div class="form-group">
                    <label class="form-label" for="pesanan-pemesan">
                      Nama Pemesan <span class="required">*</span>
                    </label>
                    <input
                      id="pesanan-pemesan"
                      ref="pemesanInput"
                      v-model="form.namaPemesan"
                      type="text"
                      class="form-control"
                      placeholder="Contoh: Budi / Komunitas XYZ"
                      :disabled="saving"
                      required
                    />
                  </div>

                  <div class="form-group">
                    <label class="form-label" for="pesanan-asal">
                      Asal Pesanan <span class="required">*</span>
                    </label>
                    <select
                      id="pesanan-asal"
                      v-model="form.selectedAsalKey"
                      class="form-select"
                      :disabled="saving"
                      required
                    >
                      <option value="" disabled>-- Pilih Asal Pesanan --</option>
                      <option
                        v-if="form.selectedAsalKey === '__snapshot__'"
                        value="__snapshot__"
                      >
                        {{ form.snapshotAsalName }} (Master dihapus)
                      </option>
                      <option
                        v-for="asal in asalPesananList"
                        :key="asal.id"
                        :value="asal.id"
                      >
                        {{ asal.namaAsal }}
                      </option>
                    </select>
                  </div>
                </div>

                <div class="form-row-2">
                  <div class="form-group">
                    <label class="form-label" for="pesanan-expedisi">
                      Expedisi <span class="required">*</span>
                    </label>
                    <select
                      id="pesanan-expedisi"
                      v-model="form.selectedExpedisiKey"
                      class="form-select"
                      :disabled="saving"
                      required
                    >
                      <option value="" disabled>-- Pilih Expedisi --</option>
                      <option
                        v-if="form.selectedExpedisiKey === '__snapshot__'"
                        value="__snapshot__"
                      >
                        {{ form.snapshotExpedisiName }} (Master dihapus)
                      </option>
                      <option
                        v-for="exp in expedisiList"
                        :key="exp.id"
                        :value="exp.id"
                      >
                        {{ exp.namaExpedisi }}
                      </option>
                    </select>
                  </div>

                  <div class="form-group">
                    <label class="form-label" for="pesanan-status-shopee">
                      Status Pesanan Shopee (Opsional)
                    </label>
                    <select
                      id="pesanan-status-shopee"
                      v-model="form.selectedStatusShopeeKey"
                      class="form-select"
                      :disabled="saving"
                    >
                      <option value="">-- Tidak Ada / Belum Diatur --</option>
                      <option
                        v-if="form.selectedStatusShopeeKey === '__snapshot__'"
                        value="__snapshot__"
                      >
                        {{ form.snapshotStatusShopeeName }} (Master dihapus)
                      </option>
                      <option
                        v-for="st in statusShopeeList"
                        :key="st.id"
                        :value="st.id"
                      >
                        {{ st.namaStatus }}
                      </option>
                    </select>
                  </div>
                </div>

                <!-- Daftar Produk Dinamis (Bisa tambah & kurang secara fleksibel) -->
                <div class="pesanan-produk-section">
                  <div class="pesanan-produk-section-head">
                    <div>
                      <div class="form-label" style="margin-bottom: 2px;">
                        Daftar Produk Pesanan <span class="required">*</span>
                      </div>
                      <div class="form-hint">
                        {{ form.produkItems.length }} produk &bull; Total keseluruhan:
                        <strong>{{ formTotalPcs }} pcs</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      :disabled="saving"
                      @click="addProdukRow"
                    >
                      <span class="material-symbols-rounded" style="font-size: 17px;">add</span>
                      <span>Tambah Produk</span>
                    </button>
                  </div>

                  <div class="pesanan-produk-list">
                    <div
                      v-for="(row, rIdx) in form.produkItems"
                      :key="row.localId"
                      class="pesanan-produk-block"
                    >
                      <div class="pesanan-produk-block-head">
                        <div class="pesanan-produk-block-title">
                          <span class="pesanan-produk-index">#{{ rIdx + 1 }}</span>
                          <span>
                            {{
                              getProdukObjForRow(row)
                                ? getProdukObjForRow(row).namaProduk
                                : (row.selectedProdukKey === '__snapshot__' && row.snapshotProdukName)
                                  ? row.snapshotProdukName
                                  : 'Produk Baru'
                            }}
                          </span>
                          <span class="badge-count" style="font-size: 11px;">
                            {{ Math.max(0, parseInt(row.jumlahProduk, 10) || 0) }} pcs
                          </span>
                        </div>
                        <button
                          v-if="form.produkItems.length > 1"
                          type="button"
                          class="btn btn-danger btn-sm"
                          :disabled="saving"
                          @click="removeProdukRow(rIdx)"
                        >
                          <span class="material-symbols-rounded" style="font-size: 15px;">delete</span>
                          <span>Hapus</span>
                        </button>
                      </div>

                      <div class="form-row-2">
                        <div class="form-group">
                          <label class="form-label" :for="'pesanan-produk-' + row.localId">
                            Nama Produk <span class="required">*</span>
                          </label>
                          <select
                            :id="'pesanan-produk-' + row.localId"
                            v-model="row.selectedProdukKey"
                            class="form-select"
                            :disabled="saving"
                            required
                            @change="onProdukItemChange(row)"
                          >
                            <option value="" disabled>-- Pilih Produk --</option>
                            <option
                              v-if="row.selectedProdukKey === '__snapshot__'"
                              value="__snapshot__"
                            >
                              {{ row.snapshotProdukName }} (Master dihapus)
                            </option>
                            <option
                              v-for="p in produkList"
                              :key="p.id"
                              :value="p.id"
                            >
                              {{ p.namaProduk }} ({{ getProductTemplateCount(p) }} template)
                            </option>
                          </select>
                        </div>

                        <div class="form-group">
                          <label class="form-label" :for="'pesanan-jumlah-' + row.localId">
                            Jumlah Produk (pcs) <span class="required">*</span>
                          </label>
                          <input
                            :id="'pesanan-jumlah-' + row.localId"
                            v-model.number="row.jumlahProduk"
                            type="number"
                            min="1"
                            step="1"
                            class="form-control"
                            placeholder="Contoh: 20"
                            :disabled="saving"
                            required
                          />
                        </div>
                      </div>

                      <div class="form-group" style="margin-bottom: 0;">
                        <label class="form-label" :for="'pesanan-template-' + row.localId">
                          Pilih Template Sisi <span class="required">*</span>
                        </label>
                        <select
                          :id="'pesanan-template-' + row.localId"
                          v-model="row.selectedTemplateKey"
                          class="form-select"
                          :disabled="saving || !row.selectedProdukKey"
                          required
                        >
                          <option value="" disabled>
                            {{ row.selectedProdukKey ? '-- Pilih 1 Template Sisi --' : '-- Pilih produk dulu --' }}
                          </option>
                          <option
                            v-if="row.selectedTemplateKey === '__snapshot_tpl__' && row.snapshotTemplate"
                            value="__snapshot_tpl__"
                          >
                            {{ row.snapshotTemplate.namaTemplate }} (Tersimpan)
                          </option>
                          <option
                            v-for="tpl in getAvailableTemplatesForRow(row)"
                            :key="tpl.id"
                            :value="tpl.id"
                          >
                            {{ tpl.namaTemplate }} ({{ tpl.sisiList.length }} sisi)
                          </option>
                        </select>
                      </div>

                      <!-- Preview Sisi dari Template Terpilih pada Item Ini -->
                      <div
                        v-if="getSelectedTemplateForRow(row)"
                        class="template-preview-box"
                        style="margin-top: 10px; margin-bottom: 0;"
                      >
                        <div class="template-preview-head">
                          <strong>Sisi pada Template "{{ getSelectedTemplateForRow(row).namaTemplate }}"</strong>
                          <span class="badge-count">{{ getSelectedTemplateForRow(row).sisiList.length }} sisi</span>
                        </div>
                        <div class="chips-wrap" style="margin-top: 6px;">
                          <span
                            v-for="(sisi, sIdx) in getSelectedTemplateForRow(row).sisiList"
                            :key="sIdx"
                            class="chip"
                          >
                            {{ sisi }}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div style="margin-top: 10px; display: flex; justify-content: flex-end;">
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      :disabled="saving"
                      @click="addProdukRow"
                    >
                      <span class="material-symbols-rounded" style="font-size: 16px;">add_circle</span>
                      <span>Tambah Produk Lain</span>
                    </button>
                  </div>
                </div>

                <!-- Multi Upload File Design (Google Drive) -->
                <div class="form-group">
                  <label class="form-label">File Design (Opsional, bisa lebih dari 1)</label>

                  <div v-if="!driveReady" class="alert alert-warning" style="margin-bottom: 10px;">
                    <span class="material-symbols-rounded">cloud_off</span>
                    <div>
                      Konfigurasi Google Drive API belum diisi di menu <strong>Pengaturan</strong>.
                      Pesanan tetap dapat disimpan tanpa upload file desain.
                    </div>
                  </div>

                  <input
                    ref="fileInput"
                    type="file"
                    multiple
                    accept=".png,.jpg,.jpeg,.pdf"
                    style="display: none;"
                    @change="onFileInputChange"
                  />

                  <div
                    class="upload-dropzone"
                    :class="{ dragging: isDragging }"
                    @click="triggerFilePicker"
                    @dragover.prevent="isDragging = true"
                    @dragleave.prevent="isDragging = false"
                    @drop.prevent="onFileDrop"
                  >
                    <span class="material-symbols-rounded">cloud_upload</span>
                    <div class="upload-dropzone-title">
                      Klik atau seret file desain ke sini
                    </div>
                    <div class="upload-dropzone-sub">
                      Mendukung PNG, JPG/JPEG, PDF (maks. 100 MB per file) — disimpan ke Google Drive
                    </div>
                  </div>

                  <!-- File yang sudah tersimpan (mode edit) -->
                  <div v-if="form.existingFiles.length" class="file-preview-list">
                    <div
                      v-for="ef in form.existingFiles"
                      :key="ef.fileId"
                      class="file-preview-item"
                      :class="{ 'marked-remove': isMarkedForRemoval(ef.fileId) }"
                    >
                      <div class="file-preview-left">
                        <img
                          v-if="ef.mimeType !== 'application/pdf' && ef.previewUrl"
                          :src="ef.previewUrl"
                          :alt="ef.originalName"
                          class="file-thumb"
                        />
                        <div v-else class="file-thumb">
                          <span class="material-symbols-rounded">picture_as_pdf</span>
                        </div>
                        <div class="file-meta">
                          <div class="file-name">{{ ef.originalName || ef.fileName }}</div>
                          <div class="file-size">
                            Tersimpan di Drive • {{ formatFileSize(ef.size) }}
                          </div>
                        </div>
                      </div>
                      <div class="action-group">
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm"
                          @click="previewSingleExistingFile(ef)"
                        >
                          Lihat
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm"
                          :class="isMarkedForRemoval(ef.fileId) ? 'btn-secondary' : 'btn-danger'"
                          :disabled="saving"
                          @click="toggleExistingFileRemoval(ef.fileId)"
                        >
                          {{ isMarkedForRemoval(ef.fileId) ? 'Batal Hapus' : 'Hapus' }}
                        </button>
                      </div>
                    </div>
                  </div>

                  <!-- File baru yang siap diupload -->
                  <div v-if="form.stagedFiles.length" class="file-preview-list">
                    <div
                      v-for="(sf, idx) in form.stagedFiles"
                      :key="sf.localId"
                      class="file-preview-item"
                    >
                      <div class="file-preview-left">
                        <img
                          v-if="sf.previewUrl"
                          :src="sf.previewUrl"
                          :alt="sf.name"
                          class="file-thumb"
                        />
                        <div v-else class="file-thumb">
                          <span class="material-symbols-rounded">picture_as_pdf</span>
                        </div>
                        <div class="file-meta">
                          <div class="file-name">{{ sf.name }}</div>
                          <div class="file-size">
                            Siap diupload • {{ formatFileSize(sf.size) }}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        class="btn btn-ghost btn-icon"
                        :disabled="saving"
                        aria-label="Hapus file"
                        @click="removeStagedFile(idx)"
                      >
                        <span class="material-symbols-rounded" style="font-size: 19px;">delete</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div class="form-group">
                  <label class="toggle-switch-box" :class="{ 'is-on': form.anggapSablonSelesai }">
                    <input
                      v-model="form.anggapSablonSelesai"
                      type="checkbox"
                      :disabled="saving"
                      style="display: none;"
                    />
                    <span class="toggle-switch-track">
                      <span class="toggle-switch-thumb"></span>
                    </span>
                    <div style="flex: 1;">
                      <div style="font-size: 13.5px; font-weight: 600;">
                        Anggap Semua Sablon Selesai ({{ form.anggapSablonSelesai ? 'ON' : 'OFF' }})
                      </div>
                      <div class="form-hint">
                        Jika aktif, progress bar sablon untuk seluruh sisi pada pesanan ini langsung penuh 100% di menu Operasional (mis. 20/20).
                      </div>
                    </div>
                  </label>
                </div>

                <div class="form-group" style="margin-bottom: 0;">
                  <label class="form-label" for="pesanan-catatan">Catatan (Opsional)</label>
                  <textarea
                    id="pesanan-catatan"
                    v-model="form.catatan"
                    class="form-textarea"
                    placeholder="Contoh: Warna sablon putih solid, ukuran M 10 pcs & L 10 pcs..."
                    :disabled="saving"
                  ></textarea>
                </div>
              </div>

              <div class="modal-footer" style="justify-content: space-between; flex-wrap: wrap;">
                <span class="form-hint" style="margin-right: auto;">
                  {{ uploadProgressText }}
                </span>
                <div class="action-group">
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
                    <span>
                      {{ saving ? 'Memproses...' : (editingOrder ? 'Simpan Perubahan' : 'Simpan Pesanan') }}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>

        <div
          v-if="groupModalOrder"
          class="modal-overlay"
          role="dialog"
          aria-modal="true"
          @click.self="closeGroupModal"
        >
          <div class="modal-card modal-md">
            <div class="modal-header">
              <div>
                <h3 class="modal-title">Atur Group Sablon</h3>
                <p class="modal-subtitle">
                  {{ groupModalOrder.namaPemesan }} • {{ groupModalOrder.namaProduk }} ({{ groupModalOrder.jumlahProduk }} pcs)
                </p>
              </div>
              <button
                type="button"
                class="btn btn-ghost btn-icon"
                :disabled="savingGroupModal"
                @click="closeGroupModal"
              >
                <span class="material-symbols-rounded">close</span>
              </button>
            </div>

            <div class="modal-body">
              <div v-if="groupModalError" class="alert-error">{{ groupModalError }}</div>

              <div class="form-group">
                <label class="form-label">Masukkan ke Group yang Sudah Ada</label>
                <div
                  v-if="!groupSablonList.length"
                  class="form-hint"
                  style="padding: 10px 12px; border: 1px dashed var(--border-color); border-radius: var(--radius-md);"
                >
                  Belum ada Group Sablon. Buat group baru di bawah ini.
                </div>
                <div
                  v-else
                  style="max-height: 210px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 6px;"
                >
                  <label
                    v-for="grp in groupSablonList"
                    :key="grp.id"
                    style="display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: var(--radius-sm); cursor: pointer;"
                    :style="groupModalSelectedIds.indexOf(grp.id) !== -1 ? 'background: var(--bg-soft);' : ''"
                  >
                    <input
                      type="checkbox"
                      class="op-checkbox"
                      :checked="groupModalSelectedIds.indexOf(grp.id) !== -1"
                      :disabled="savingGroupModal"
                      @change="toggleGroupSelection(grp.id)"
                    />
                    <div style="flex: 1; min-width: 0;">
                      <div style="font-size: 13.5px; font-weight: 600;">
                        {{ grp.namaGroup }}
                      </div>
                      <div class="form-hint">
                        {{ (grp.pesananIds || []).length }} pesanan
                        <template v-if="grp.catatan"> • {{ grp.catatan }}</template>
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              <div
                style="border-top: 1px solid var(--border-color); padding-top: 14px; margin-top: 14px;"
              >
                <label class="form-label">Atau Buat Group Baru</label>
                <div class="form-group" style="margin-bottom: 8px;">
                  <input
                    v-model="newGroupName"
                    type="text"
                    class="form-control"
                    placeholder="Nama group baru (mis. Kloter Siang 3 Des)"
                    :disabled="savingGroupModal"
                  />
                </div>
                <div style="display: flex; gap: 8px; align-items: center;">
                  <input
                    v-model="newGroupCatatan"
                    type="text"
                    class="form-control"
                    placeholder="Catatan group (opsional)"
                    :disabled="savingGroupModal"
                  />
                  <button
                    type="button"
                    class="btn btn-secondary"
                    style="white-space: nowrap;"
                    :disabled="savingGroupModal || !newGroupName.trim()"
                    @click="createNewGroupFromModal"
                  >
                    <span class="material-symbols-rounded" style="font-size: 17px;">add</span>
                    <span>Buat &amp; Masukkan</span>
                  </button>
                </div>
              </div>
            </div>

            <div class="modal-footer">
              <button
                type="button"
                class="btn btn-secondary"
                :disabled="savingGroupModal"
                @click="closeGroupModal"
              >
                Tutup
              </button>
              <button
                type="button"
                class="btn btn-primary"
                :disabled="savingGroupModal"
                @click="saveOrderGroupMembership"
              >
                <span v-if="savingGroupModal" class="spinner spinner-sm"></span>
                <span>{{ savingGroupModal ? 'Menyimpan...' : 'Simpan Pilihan Group' }}</span>
              </button>
            </div>
          </div>
        </div>

        <file-preview-modal
          :visible="Boolean(previewOrder)"
          :title="'File Design — ' + (previewOrder ? previewOrder.namaPemesan : '')"
          :subtitle="previewOrder ? (previewOrder.namaProduk + ' • ' + (previewOrder.fileDesigns || []).length + ' file') : ''"
          :files="previewOrder ? previewOrder.fileDesigns : []"
          @close="closePreviewModal"
        ></file-preview-modal>
      </div>
    `
  };
})(window);
