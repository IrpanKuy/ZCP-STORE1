<template>
<div>
  <!-- ==================== MODE KARYAWAN / ADMIN ==================== -->
  <template v-if="!isSuperadmin">
    <div class="card" style="margin-bottom: 16px;">
      <div class="panel-toolbar" style="margin-bottom: 0;">
        <div class="panel-heading">
          <h2>Absensi Saya ({{ currentSchemeLabel }})</h2>
          <p>
            Edit absensi (<strong>Izin</strong> / <strong>Tidak Masuk</strong>) hanya berlaku untuk <strong>minggu ini saja</strong>.
            Minggu sebelumnya bersifat arsip (read-only) dan tidak ada data minggu selanjutnya.
          </p>
        </div>
        <div class="absensi-scheme-pill">
          <span class="material-symbols-rounded" style="font-size: 18px;">account_balance_wallet</span>
          <span>
            Gaji Pokok {{ isWeeklyUser ? 'Mingguan' : 'Harian' }}:
            <strong>{{ formatRupiah(effectiveCurrentUser.gajiPokok || 0) }}</strong>
            / {{ isWeeklyUser ? 'minggu' : 'hari' }}
          </span>
        </div>
      </div>
    </div>

    <div class="kpi-grid" style="margin-bottom: 16px;">
      <div class="kpi-card">
        <div class="kpi-top">
          <div>
            <div class="kpi-label">{{ isWeeklyUser ? 'Minggu Masuk' : 'Hari Masuk' }}</div>
            <div class="kpi-value">{{ selfStats.masuk }}</div>
          </div>
          <div class="kpi-icon-box">
            <span class="material-symbols-rounded">check_circle</span>
          </div>
        </div>
        <div class="kpi-divider"></div>
        <div class="kpi-footer">Periode yang tampil saat ini</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <div>
            <div class="kpi-label">Izin</div>
            <div class="kpi-value">{{ selfStats.izin }}</div>
          </div>
          <div class="kpi-icon-box">
            <span class="material-symbols-rounded">event_busy</span>
          </div>
        </div>
        <div class="kpi-divider"></div>
        <div class="kpi-footer">Langsung aktif tanpa persetujuan Superadmin</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <div>
            <div class="kpi-label">Tidak Masuk</div>
            <div class="kpi-value">{{ selfStats.tidakMasuk }}</div>
          </div>
          <div class="kpi-icon-box">
            <span class="material-symbols-rounded">cancel</span>
          </div>
        </div>
        <div class="kpi-divider"></div>
        <div class="kpi-footer">Gaji pokok tidak bertambah pada periode absen</div>
      </div>
    </div>

    <!-- Harian untuk Karyawan/Admin -->
    <div v-if="!isWeeklyUser" class="card">
      <div class="panel-toolbar">
        <div class="panel-heading">
          <h2>Daftar Absensi Harian</h2>
          <p>
            {{ activeWeekLabel }}
            <span v-if="!isCurrentWeekSelected" class="badge-count" style="margin-left: 6px;">Arsip Minggu Lalu (Read-only)</span>
          </p>
        </div>

        <div class="panel-actions">
          <div class="time-picker-row">
            <button
              type="button"
              class="btn btn-secondary btn-sm btn-icon-sq"
              title="Minggu sebelumnya"
              @click="stepWeek(-1)"
            >
              <span class="material-symbols-rounded" style="font-size: 18px;">chevron_left</span>
            </button>
            <input
              v-model="filterWeek"
              type="week"
              :max="currentWeekKey"
              class="form-control time-input"
              aria-label="Pilih minggu absensi"
            />
            <button
              type="button"
              class="btn btn-secondary btn-sm btn-icon-sq"
              :disabled="filterWeek >= currentWeekKey"
              title="Minggu berikutnya"
              @click="stepWeek(1)"
            >
              <span class="material-symbols-rounded" style="font-size: 18px;">chevron_right</span>
            </button>
          </div>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="isCurrentWeekSelected"
            @click="goThisWeek"
          >
            Minggu Ini
          </button>
        </div>
      </div>

      <div v-if="loading" class="empty-state">
        <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
        <p>Memuat data absensi...</p>
      </div>

      <div v-else-if="!hasDataForSelectedWeek && !selfDailyHasAnyRecord" class="empty-state">
        <div class="empty-state-icon">
          <span class="material-symbols-rounded">event_note</span>
        </div>
        <h3>
          {{
            isCurrentWeekSelected
              ? 'Data absensi minggu ini belum dibuat oleh Superadmin'
              : 'Tidak ada data absensi pada minggu ini'
          }}
        </h3>
        <p>
          {{
            isCurrentWeekSelected
              ? 'Silakan tunggu Superadmin membuat data absensi mingguan untuk minggu ini.'
              : 'Minggu ini belum pernah dibuatkan data absensi.'
          }}
        </p>
      </div>

      <div v-else class="table-container">
        <table class="data-table responsive-table">
          <thead>
            <tr>
              <th>Hari &amp; Tanggal</th>
              <th>Status Kehadiran</th>
              <th>Alasan / Keterangan</th>
              <th class="col-actions">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="day in selfDailyRows" :key="day.ymd">
              <td data-label="Hari & Tanggal">
                <div style="font-weight: 700;">
                  {{ day.dayName }}
                  <span v-if="day.isToday" class="badge-count" style="margin-left: 6px;">Hari Ini</span>
                </div>
                <div class="form-hint">{{ day.formattedDate }}</div>
              </td>
              <td data-label="Status Kehadiran">
                <span class="absensi-status-pill" :class="'is-' + (day.status || 'belum')">
                  <span class="material-symbols-rounded" style="font-size: 15px;">
                    {{ statusMeta(day.status).icon }}
                  </span>
                  <span>{{ statusMeta(day.status).label }}</span>
                </span>
              </td>
              <td data-label="Alasan / Keterangan">
                <span v-if="day.record && day.record.alasan">{{ day.record.alasan }}</span>
                <span v-else class="form-hint">
                  {{ day.status === 'masuk' ? 'Hadir' : day.status === null ? 'Belum diatur' : '-' }}
                </span>
                <div
                  v-if="day.record && day.record.recordedByRole === 'superadmin'"
                  class="form-hint"
                  style="margin-top: 2px;"
                >
                  Dicatat oleh Superadmin ({{ day.record.recordedByName }})
                </div>
              </td>
              <td class="col-actions" data-label="Aksi">
                <span v-if="!isCurrentWeekSelected" class="form-hint">
                  Read-only (Minggu lalu)
                </span>
                <span v-else-if="!day.status" class="form-hint">
                  Belum dibuat Superadmin
                </span>
                <span
                  v-else-if="day.record && day.record.recordedByRole === 'superadmin' && day.status !== 'masuk'"
                  class="form-hint"
                >
                  Dikunci Superadmin
                </span>
                <div v-else class="action-group">
                  <button
                    type="button"
                    class="btn btn-sm"
                    :class="day.status === 'izin' ? 'btn-primary' : 'btn-secondary'"
                    :disabled="busyKey === ('harian_' + day.ymd)"
                    @click="openSelfActionModal('harian', day.ymd, day.dayName + ', ' + day.formattedDate, 'izin', day.record)"
                  >
                    <span class="material-symbols-rounded" style="font-size: 16px;">event_busy</span>
                    <span>{{ day.status === 'izin' ? 'Edit Izin' : 'Izin' }}</span>
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm"
                    :class="day.status === 'tidak_masuk' ? 'btn-danger' : 'btn-danger-outline'"
                    :disabled="busyKey === ('harian_' + day.ymd)"
                    @click="openSelfActionModal('harian', day.ymd, day.dayName + ', ' + day.formattedDate, 'tidak_masuk', day.record)"
                  >
                    <span class="material-symbols-rounded" style="font-size: 16px;">cancel</span>
                    <span>Tidak Masuk</span>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Mingguan untuk Karyawan/Admin (hanya minggu yang benar-benar ada datanya <= minggu ini) -->
    <div v-else class="card">
      <div class="panel-toolbar">
        <div class="panel-heading">
          <h2>Daftar Absensi Mingguan</h2>
          <p>Menampilkan minggu yang sudah dibuatkan data absensi (hanya minggu ini yang dapat diubah).</p>
        </div>
      </div>

      <div v-if="loading" class="empty-state">
        <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
        <p>Memuat data absensi...</p>
      </div>

      <div v-else-if="!selfWeeklyRows.length" class="empty-state">
        <div class="empty-state-icon">
          <span class="material-symbols-rounded">event_note</span>
        </div>
        <h3>Data absensi minggu ini belum dibuat oleh Superadmin</h3>
        <p>Jika Superadmin sudah membuat data absensi mingguan, daftar absensi Anda akan muncul di sini.</p>
      </div>

      <div v-else class="table-container">
        <table class="data-table responsive-table">
          <thead>
            <tr>
              <th>Periode Minggu</th>
              <th>Status Kehadiran</th>
              <th>Alasan / Keterangan</th>
              <th class="col-actions">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="wk in selfWeeklyRows" :key="wk.weekKey">
              <td data-label="Periode Minggu">
                <div style="font-weight: 700;">
                  {{ wk.label }}
                  <span v-if="wk.isCurrentWeek" class="badge-count" style="margin-left: 6px;">Minggu Ini</span>
                </div>
              </td>
              <td data-label="Status Kehadiran">
                <span class="absensi-status-pill" :class="'is-' + wk.status">
                  <span class="material-symbols-rounded" style="font-size: 15px;">
                    {{ statusMeta(wk.status).icon }}
                  </span>
                  <span>{{ statusMeta(wk.status).label }}</span>
                </span>
              </td>
              <td data-label="Alasan / Keterangan">
                <span v-if="wk.record && wk.record.alasan">{{ wk.record.alasan }}</span>
                <span v-else class="form-hint">
                  {{ wk.status === 'masuk' ? 'Hadir' : '-' }}
                </span>
                <div
                  v-if="wk.record && wk.record.recordedByRole === 'superadmin'"
                  class="form-hint"
                  style="margin-top: 2px;"
                >
                  Dicatat oleh Superadmin ({{ wk.record.recordedByName }})
                </div>
              </td>
              <td class="col-actions" data-label="Aksi">
                <span v-if="!wk.isCurrentWeek" class="form-hint">
                  Read-only (Minggu lalu)
                </span>
                <span
                  v-else-if="wk.record && wk.record.recordedByRole === 'superadmin' && wk.status !== 'masuk'"
                  class="form-hint"
                >
                  Dikunci Superadmin
                </span>
                <div v-else class="action-group">
                  <button
                    type="button"
                    class="btn btn-sm"
                    :class="wk.status === 'izin' ? 'btn-primary' : 'btn-secondary'"
                    :disabled="busyKey === ('mingguan_' + wk.weekKey)"
                    @click="openSelfActionModal('mingguan', wk.weekKey, wk.label, 'izin', wk.record)"
                  >
                    <span class="material-symbols-rounded" style="font-size: 16px;">event_busy</span>
                    <span>{{ wk.status === 'izin' ? 'Edit Izin' : 'Izin' }}</span>
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm"
                    :class="wk.status === 'tidak_masuk' ? 'btn-danger' : 'btn-danger-outline'"
                    :disabled="busyKey === ('mingguan_' + wk.weekKey)"
                    @click="openSelfActionModal('mingguan', wk.weekKey, wk.label, 'tidak_masuk', wk.record)"
                  >
                    <span class="material-symbols-rounded" style="font-size: 16px;">cancel</span>
                    <span>Tidak Masuk</span>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </template>

  <!-- ==================== MODE SUPERADMIN ==================== -->
  <template v-else>
    <div class="kpi-grid kpi-grid-4">
      <div class="kpi-card">
        <div class="kpi-top">
          <div>
            <div class="kpi-label">Karyawan Aktif</div>
            <div class="kpi-value">{{ activeEmployees.length }}</div>
          </div>
          <div class="kpi-icon-box">
            <span class="material-symbols-rounded">group</span>
          </div>
        </div>
        <div class="kpi-divider"></div>
        <div class="kpi-footer">
          {{ dailyEmployees.length }} harian &bull; {{ weeklyEmployees.length }} mingguan
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <div>
            <div class="kpi-label">Tidak Masuk ({{ isCurrentWeekSelected ? 'Minggu Ini' : filterWeek }})</div>
            <div class="kpi-value">{{ superWeekSummary.tidakMasuk }}</div>
          </div>
          <div class="kpi-icon-box">
            <span class="material-symbols-rounded">cancel</span>
          </div>
        </div>
        <div class="kpi-divider"></div>
        <div class="kpi-footer">{{ activeWeekLabel }}</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <div>
            <div class="kpi-label">Izin ({{ isCurrentWeekSelected ? 'Minggu Ini' : filterWeek }})</div>
            <div class="kpi-value">{{ superWeekSummary.izin }}</div>
          </div>
          <div class="kpi-icon-box">
            <span class="material-symbols-rounded">event_busy</span>
          </div>
        </div>
        <div class="kpi-divider"></div>
        <div class="kpi-footer">Langsung tercatat tanpa persetujuan</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <div>
            <div class="kpi-label">Catatan Absen / Koreksi</div>
            <div class="kpi-value">{{ absentHistoryList.length }}</div>
          </div>
          <div class="kpi-icon-box">
            <span class="material-symbols-rounded">fact_check</span>
          </div>
        </div>
        <div class="kpi-divider"></div>
        <div class="kpi-footer">Edit hanya aktif untuk minggu ini</div>
      </div>
    </div>

    <!-- Filter Toolbar -->
    <div class="card" style="margin-bottom: 16px;">
      <div class="panel-toolbar" style="margin-bottom: 0;">
        <div class="panel-heading">
          <h2>Kelola Absensi Karyawan</h2>
          <p>
            Pengeditan status absensi hanya aktif untuk <strong>minggu ini saja</strong>. Minggu sebelumnya bersifat arsip (read-only) dan tidak ada minggu selanjutnya.
          </p>
        </div>

        <div class="panel-actions">
          <div class="time-picker-row">
            <button
              type="button"
              class="btn btn-secondary btn-sm btn-icon-sq"
              title="Minggu sebelumnya"
              @click="stepWeek(-1)"
            >
              <span class="material-symbols-rounded" style="font-size: 18px;">chevron_left</span>
            </button>
            <input
              v-model="filterWeek"
              type="week"
              :max="currentWeekKey"
              class="form-control time-input"
              aria-label="Pilih minggu absensi"
            />
            <button
              type="button"
              class="btn btn-secondary btn-sm btn-icon-sq"
              :disabled="filterWeek >= currentWeekKey"
              title="Minggu berikutnya"
              @click="stepWeek(1)"
            >
              <span class="material-symbols-rounded" style="font-size: 18px;">chevron_right</span>
            </button>
          </div>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="isCurrentWeekSelected"
            @click="goThisWeek"
          >
            Minggu Ini
          </button>

          <button
            v-if="isCurrentWeekSelected && hasDataForSelectedWeek && activeEmployees.length"
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="generatingWeek"
            title="Buat entri default Masuk untuk karyawan baru yang belum tercatat minggu ini"
            @click="$emit('generate-week')"
          >
            <span v-if="generatingWeek" class="spinner spinner-sm"></span>
            <span v-else class="material-symbols-rounded" style="font-size: 17px;">sync</span>
            <span>Sinkronkan Karyawan Baru</span>
          </button>

          <div class="search-box">
            <span class="material-symbols-rounded input-icon">search</span>
            <input
              v-model="searchQuery"
              type="text"
              class="form-control"
              placeholder="Cari nama karyawan..."
              aria-label="Cari karyawan"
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

          <select v-model="schemeFilter" class="filter-select" aria-label="Filter skema">
            <option value="all">Semua Skema</option>
            <option value="harian">Gaji Pokok Harian</option>
            <option value="mingguan">Gaji Pokok Mingguan</option>
          </select>

          <select v-model="statusFilter" class="filter-select" aria-label="Filter status">
            <option value="all">Semua Status</option>
            <option value="masuk">Hanya Masuk</option>
            <option value="tidak_masuk">Ada Tidak Masuk</option>
            <option value="izin">Ada Izin</option>
          </select>
        </div>
      </div>
    </div>

    <!-- Jika minggu terpilih belum pernah dibuat -->
    <div v-if="!loading && !hasDataForSelectedWeek" class="card" style="margin-bottom: 16px;">
      <div class="empty-state">
        <div class="empty-state-icon">
          <span class="material-symbols-rounded">event_note</span>
        </div>
        <h3>
          {{
            isCurrentWeekSelected
              ? 'Data absensi minggu ini belum dibuat'
              : 'Tidak ada data absensi pada minggu ini (' + filterWeek + ')'
          }}
        </h3>
        <p>
          {{
            isCurrentWeekSelected
              ? 'Buat data absensi mingguan untuk seluruh Karyawan dan Admin aktif (default Masuk). Data baru akan otomatis siap dicatat untuk minggu ini.'
              : 'Minggu ini belum pernah dibuatkan data absensi, sehingga tidak ada catatan absensi maupun gaji pokok pada periode ini.'
          }}
        </p>
        <button
          v-if="isCurrentWeekSelected"
          type="button"
          class="btn btn-primary"
          :disabled="generatingWeek || !activeEmployees.length"
          @click="$emit('generate-week')"
        >
          <span v-if="generatingWeek" class="spinner spinner-sm"></span>
          <span v-else class="material-symbols-rounded" style="font-size: 19px;">playlist_add_check</span>
          <span>
            {{
              generatingWeek
                ? 'Membuat Data Absensi...'
                : 'Buat Data Absensi Mingguan (' + activeEmployees.length + ' Karyawan & Admin)'
            }}
          </span>
        </button>
      </div>
    </div>

    <!-- Section 1 & 2: Hanya tampil bila minggu terpilih memang sudah ada datanya -->
    <template v-else>
      <!-- Section 1: Absensi Karyawan Harian -->
      <div v-if="schemeFilter !== 'mingguan'" class="card" style="margin-bottom: 16px;">
        <div class="panel-toolbar">
          <div class="panel-heading">
            <h2>
              Absensi Harian — {{ activeWeekLabel }}
              <span v-if="!isCurrentWeekSelected" class="badge-count" style="margin-left: 6px;">Read-only</span>
            </h2>
            <p>
              {{
                isCurrentWeekSelected
                  ? 'Klik status pada tanggal tertentu untuk ubah instan, atau klik tombol × untuk langsung menandai Tidak Masuk.'
                  : 'Data arsip minggu sebelumnya hanya dapat dilihat (tidak dapat diedit).'
              }}
            </p>
          </div>
        </div>

        <div v-if="loading" class="empty-state">
          <div class="spinner spinner-lg" style="margin-bottom: 12px;"></div>
          <p>Memuat absensi harian...</p>
        </div>

        <div v-else-if="!filteredDailyEmployees.length" class="empty-state">
          <div class="empty-state-icon">
            <span class="material-symbols-rounded">person_off</span>
          </div>
          <h3>Tidak ada karyawan skema harian</h3>
          <p>Karyawan dengan skema Gaji Pokok Harian akan muncul di tabel ini.</p>
        </div>

        <div v-else class="table-container">
          <table class="data-table absensi-matrix-table">
            <thead>
              <tr>
                <th>Karyawan</th>
                <th v-for="day in weekDays" :key="day.ymd" :class="{ 'is-today-col': day.isToday }">
                  <div>{{ day.shortDayName }}</div>
                  <div class="form-hint" style="font-weight: 500;">{{ day.shortLabel }}</div>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="emp in filteredDailyEmployees" :key="emp.uid">
                <td>
                  <div style="font-weight: 700;">{{ emp.nama }}</div>
                  <div class="form-hint">
                    {{ emp.tipeGaji === 'perjam' ? 'Perjam' : 'Borongan' }} &bull;
                    {{ formatRupiah(emp.gajiPokok || 0) }}/hr
                  </div>
                </td>
                <td
                  v-for="day in weekDays"
                  :key="emp.uid + '_' + day.ymd"
                  :class="{ 'is-today-col': day.isToday }"
                >
                  <div v-if="isCurrentWeekSelected" class="absensi-cell-wrap">
                    <button
                      type="button"
                      class="absensi-cell-btn"
                      :class="'is-' + (getEmpDayStatus(emp, day.ymd) || 'belum')"
                      :disabled="busyKey === (emp.uid + '_harian_' + day.ymd)"
                      :title="'Ubah status ' + emp.nama + ' (' + day.ymd + ')'"
                      @click="openSuperCellModal(emp, 'harian', day.ymd, day.dayName + ', ' + day.shortLabel)"
                    >
                      <span class="material-symbols-rounded" style="font-size: 14px;">
                        {{ statusMeta(getEmpDayStatus(emp, day.ymd)).icon }}
                      </span>
                      <span>{{ statusMeta(getEmpDayStatus(emp, day.ymd)).shortLabel }}</span>
                    </button>
                    <button
                      v-if="getEmpDayStatus(emp, day.ymd) === 'masuk'"
                      type="button"
                      class="absensi-instant-x"
                      :disabled="busyKey === (emp.uid + '_harian_' + day.ymd)"
                      title="Ubah instan ke Tidak Masuk"
                      @click="quickSetStatus(emp, 'harian', day.ymd, 'tidak_masuk', '')"
                    >
                      <span class="material-symbols-rounded" style="font-size: 14px;">close</span>
                    </button>
                    <button
                      v-else-if="getEmpDayStatus(emp, day.ymd) === 'tidak_masuk' || getEmpDayStatus(emp, day.ymd) === 'izin'"
                      type="button"
                      class="absensi-instant-ok"
                      :disabled="busyKey === (emp.uid + '_harian_' + day.ymd)"
                      title="Kembalikan instan ke Masuk"
                      @click="quickSetStatus(emp, 'harian', day.ymd, 'masuk', '')"
                    >
                      <span class="material-symbols-rounded" style="font-size: 14px;">undo</span>
                    </button>
                  </div>
                  <span
                    v-else
                    class="absensi-status-pill"
                    :class="'is-' + (getEmpDayStatus(emp, day.ymd) || 'belum')"
                  >
                    <span class="material-symbols-rounded" style="font-size: 14px;">
                      {{ statusMeta(getEmpDayStatus(emp, day.ymd)).icon }}
                    </span>
                    <span>{{ statusMeta(getEmpDayStatus(emp, day.ymd)).shortLabel }}</span>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Section 2: Absensi Karyawan Mingguan -->
      <div v-if="schemeFilter !== 'harian'" class="card" style="margin-bottom: 16px;">
        <div class="panel-toolbar">
          <div class="panel-heading">
            <h2>
              Absensi Mingguan — {{ activeWeekLabel }}
              <span v-if="!isCurrentWeekSelected" class="badge-count" style="margin-left: 6px;">Read-only</span>
            </h2>
            <p>Untuk karyawan dengan Gaji Pokok Mingguan (absensi 1x per minggu).</p>
          </div>
        </div>

        <div v-if="!filteredWeeklyEmployees.length" class="empty-state">
          <div class="empty-state-icon">
            <span class="material-symbols-rounded">date_range</span>
          </div>
          <h3>Tidak ada karyawan skema mingguan</h3>
          <p>Karyawan yang diatur dengan Gaji Pokok Mingguan di menu Akun Karyawan akan tampil di sini.</p>
        </div>

        <div v-else class="table-container">
          <table class="data-table responsive-table">
            <thead>
              <tr>
                <th>Karyawan</th>
                <th>Gaji Pokok / Minggu</th>
                <th>Status Minggu Ini</th>
                <th>Alasan</th>
                <th class="col-actions">Ubah Status Instan</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="emp in filteredWeeklyEmployees" :key="emp.uid">
                <td data-label="Karyawan">
                  <div style="font-weight: 700;">{{ emp.nama }}</div>
                  <div class="form-hint">
                    {{ emp.tipeGaji === 'perjam' ? 'Perjam' : 'Borongan' }}
                  </div>
                </td>
                <td data-label="Gaji Pokok / Minggu">
                  <strong>{{ formatRupiah(emp.gajiPokok || 0) }}</strong>
                </td>
                <td data-label="Status Minggu Ini">
                  <span class="absensi-status-pill" :class="'is-' + (getEmpWeekStatus(emp.uid, filterWeek) || 'belum')">
                    <span class="material-symbols-rounded" style="font-size: 15px;">
                      {{ statusMeta(getEmpWeekStatus(emp.uid, filterWeek)).icon }}
                    </span>
                    <span>{{ statusMeta(getEmpWeekStatus(emp.uid, filterWeek)).label }}</span>
                  </span>
                </td>
                <td data-label="Alasan">
                  <span>{{ getEmpWeekRecord(emp.uid, filterWeek)?.alasan || '-' }}</span>
                </td>
                <td class="col-actions" data-label="Ubah Status Instan">
                  <span v-if="!isCurrentWeekSelected" class="form-hint">
                    Read-only (Minggu lalu)
                  </span>
                  <div v-else class="action-group" style="flex-wrap: wrap;">
                    <button
                      type="button"
                      class="btn btn-sm"
                      :class="getEmpWeekStatus(emp.uid, filterWeek) === 'masuk' ? 'btn-success' : 'btn-secondary'"
                      :disabled="busyKey === (emp.uid + '_mingguan_' + filterWeek)"
                      @click="quickSetStatus(emp, 'mingguan', filterWeek, 'masuk', '')"
                    >
                      Masuk
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm"
                      :class="getEmpWeekStatus(emp.uid, filterWeek) === 'tidak_masuk' ? 'btn-danger' : 'btn-danger-outline'"
                      :disabled="busyKey === (emp.uid + '_mingguan_' + filterWeek)"
                      @click="quickSetStatus(emp, 'mingguan', filterWeek, 'tidak_masuk', '')"
                    >
                      Tidak Masuk
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm"
                      :class="getEmpWeekStatus(emp.uid, filterWeek) === 'izin' ? 'btn-primary' : 'btn-secondary'"
                      :disabled="busyKey === (emp.uid + '_mingguan_' + filterWeek)"
                      @click="openSuperCellModal(emp, 'mingguan', filterWeek, activeWeekLabel)"
                    >
                      Izin
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- Section 3: Riwayat Catatan Tidak Masuk, Izin & Koreksi Manual -->
    <div class="card">
      <div class="panel-toolbar">
        <div class="panel-heading">
          <h2>Riwayat Catatan Tidak Masuk, Izin &amp; Koreksi</h2>
          <p>Menampilkan catatan Tidak Masuk, Izin, dan koreksi manual Superadmin (koreksi hanya aktif untuk minggu ini).</p>
        </div>
      </div>

      <div v-if="!filteredHistoryRecords.length" class="empty-state">
        <div class="empty-state-icon">
          <span class="material-symbols-rounded">verified_user</span>
        </div>
        <h3>Belum ada catatan absen</h3>
        <p>Belum ada catatan Tidak Masuk, Izin, maupun koreksi manual.</p>
      </div>

      <div v-else class="table-container">
        <table class="data-table responsive-table">
          <thead>
            <tr>
              <th class="col-no">No</th>
              <th>Karyawan</th>
              <th>Periode</th>
              <th>Skema</th>
              <th>Status</th>
              <th>Alasan &amp; Pencatat</th>
              <th class="col-actions">Koreksi Instan</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(rec, idx) in paginatedHistoryRecords" :key="rec.id">
              <td class="col-no" data-label="No">
                {{ (historyPageSize === 'all' ? 0 : (historyPage - 1) * Number(historyPageSize)) + idx + 1 }}
              </td>
              <td data-label="Karyawan">
                <strong>{{ rec.nama }}</strong>
              </td>
              <td data-label="Periode" style="white-space: nowrap;">
                {{ rec.mode === 'mingguan' ? ('Minggu ' + rec.periodKey) : rec.periodKey }}
              </td>
              <td data-label="Skema">
                <span class="badge-count">{{ rec.mode === 'mingguan' ? 'Mingguan' : 'Harian' }}</span>
              </td>
              <td data-label="Status">
                <span class="absensi-status-pill" :class="'is-' + rec.status">
                  <span class="material-symbols-rounded" style="font-size: 14px;">
                    {{ statusMeta(rec.status).icon }}
                  </span>
                  <span>{{ statusMeta(rec.status).label }}</span>
                </span>
              </td>
              <td data-label="Alasan & Pencatat">
                <div>{{ rec.alasan || '-' }}</div>
                <div class="form-hint">
                  Oleh: {{ rec.recordedByName || '-' }} ({{ rec.recordedByRole || '-' }})
                </div>
              </td>
              <td class="col-actions" data-label="Koreksi Instan">
                <span v-if="rec.weekKey !== currentWeekKey" class="form-hint">
                  Terkunci (Minggu lalu)
                </span>
                <div v-else class="action-group" style="flex-wrap: wrap;">
                  <button
                    v-if="rec.status !== 'masuk'"
                    type="button"
                    class="btn btn-success btn-sm"
                    :disabled="busyKey === (rec.uid + '_' + rec.mode + '_' + rec.periodKey)"
                    @click="quickSetStatus({ uid: rec.uid, nama: rec.nama }, rec.mode, rec.periodKey, 'masuk', rec.alasan)"
                  >
                    Set Masuk
                  </button>
                  <button
                    v-if="rec.status !== 'tidak_masuk'"
                    type="button"
                    class="btn btn-danger btn-sm"
                    :disabled="busyKey === (rec.uid + '_' + rec.mode + '_' + rec.periodKey)"
                    @click="quickSetStatus({ uid: rec.uid, nama: rec.nama }, rec.mode, rec.periodKey, 'tidak_masuk', rec.alasan)"
                  >
                    Set Tidak Masuk
                  </button>
                  <button
                    v-if="rec.status !== 'izin'"
                    type="button"
                    class="btn btn-secondary btn-sm"
                    :disabled="busyKey === (rec.uid + '_' + rec.mode + '_' + rec.periodKey)"
                    @click="quickSetStatus({ uid: rec.uid, nama: rec.nama }, rec.mode, rec.periodKey, 'izin', rec.alasan)"
                  >
                    Set Izin
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <table-pagination
        v-if="filteredHistoryRecords.length"
        :total-items="filteredHistoryRecords.length"
        :current-page="historyPage"
        :page-size="historyPageSize"
        @update:current-page="historyPage = $event"
        @update:page-size="historyPageSize = $event"
      ></table-pagination>
    </div>
  </template>

  <!-- Modal Alasan & Ubah Status Instan -->
  <div
    v-if="actionModal.visible"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    @click.self="closeActionModal"
  >
    <div class="modal-card">
      <div class="modal-header">
        <div>
          <h3 class="modal-title">
            {{
              actionModal.isSuper
                ? 'Ubah Status Absensi (Instan)'
                : (actionModal.status === 'izin' ? 'Catat Izin (Langsung Aktif)' : 'Catat Tidak Masuk')
            }}
          </h3>
          <p class="modal-subtitle">
            {{ actionModal.nama }} &bull; {{ actionModal.periodLabel }}
          </p>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          :disabled="actionModal.saving"
          @click="closeActionModal"
        >
          <span class="material-symbols-rounded">close</span>
        </button>
      </div>

      <form @submit.prevent="submitActionModal">
        <div class="modal-body">
          <div v-if="actionModal.error" class="alert-error">{{ actionModal.error }}</div>

          <div v-if="actionModal.isSuper" class="form-group">
            <label class="form-label">Pilih Status Kehadiran</label>
            <div class="action-group" style="justify-content: flex-start; flex-wrap: wrap;">
              <button
                type="button"
                class="btn btn-sm"
                :class="actionModal.status === 'masuk' ? 'btn-success' : 'btn-secondary'"
                @click="actionModal.status = 'masuk'"
              >
                Masuk (Default)
              </button>
              <button
                type="button"
                class="btn btn-sm"
                :class="actionModal.status === 'tidak_masuk' ? 'btn-danger' : 'btn-secondary'"
                @click="actionModal.status = 'tidak_masuk'"
              >
                Tidak Masuk
              </button>
              <button
                type="button"
                class="btn btn-sm"
                :class="actionModal.status === 'izin' ? 'btn-primary' : 'btn-secondary'"
                @click="actionModal.status = 'izin'"
              >
                Izin
              </button>
            </div>
          </div>

          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="absensi-alasan">
              Alasan / Keterangan (Opsional)
            </label>
            <textarea
              id="absensi-alasan"
              v-model="actionModal.alasan"
              class="form-textarea"
              placeholder="Contoh: Sakit, keperluan keluarga, salah input sebelumnya..."
              :disabled="actionModal.saving"
            ></textarea>
          </div>
        </div>

        <div class="modal-footer">
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="actionModal.saving"
            @click="closeActionModal"
          >
            Batal
          </button>
          <button type="submit" class="btn btn-primary" :disabled="actionModal.saving">
            <span v-if="actionModal.saving" class="spinner spinner-sm"></span>
            <span>{{ actionModal.saving ? 'Menyimpan...' : 'Simpan Status' }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>
</div>
</template>

<script>
import { ZcpAttendanceService } from '../services/attendanceService.js';

var DAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export default {
  name: 'AbsensiView',
  props: {
    absensiList: {
      type: Array,
      default: function () {
        return [];
      }
    },
    generatedWeeks: {
      type: Array,
      default: function () {
        return [];
      }
    },
    currentWeekGenerated: { type: Boolean, default: false },
    generatingWeek: { type: Boolean, default: false },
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
    user: {
      type: Object,
      default: function () {
        return { uid: '', nama: '', role: 'karyawan' };
      }
    },
    loading: { type: Boolean, default: false },
    defaultPageSize: {
      type: [Number, String],
      default: 10
    }
  },
  emits: ['notify', 'generate-week'],
  data: function () {
    var now = new Date();
    return {
      filterWeek: ZcpAttendanceService.toIsoWeekString(now),
      searchQuery: '',
      schemeFilter: 'all',
      statusFilter: 'all',
      historyPage: 1,
      historyPageSize: this.defaultPageSize,
      busyKey: '',
      actionModal: {
        visible: false,
        isSuper: false,
        uid: '',
        nama: '',
        mode: 'harian',
        periodKey: '',
        periodLabel: '',
        status: 'izin',
        alasan: '',
        saving: false,
        error: ''
      }
    };
  },
  watch: {
    defaultPageSize: function (val) {
      this.historyPageSize = val;
      this.historyPage = 1;
    },
    filterWeek: function (val) {
      if (val && val > this.currentWeekKey) {
        this.filterWeek = this.currentWeekKey;
      }
    },
    searchQuery: function () {
      this.historyPage = 1;
    },
    schemeFilter: function () {
      this.historyPage = 1;
    },
    statusFilter: function () {
      this.historyPage = 1;
    }
  },
  computed: {
    isSuperadmin: function () {
      return Boolean(this.user && this.user.role === 'superadmin');
    },
    currentUid: function () {
      return (this.user && this.user.uid) || '';
    },
    currentWeekKey: function () {
      return ZcpAttendanceService.toIsoWeekString(new Date());
    },
    isCurrentWeekSelected: function () {
      return this.filterWeek === this.currentWeekKey;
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
    effectiveCurrentUser: function () {
      return this.usersByUidMap[this.currentUid] || this.user || {};
    },
    isWeeklyUser: function () {
      return this.effectiveCurrentUser.tipeGajiPokok === 'mingguan';
    },
    currentSchemeLabel: function () {
      return this.isWeeklyUser ? 'Absensi Mingguan' : 'Absensi Harian';
    },
    attendanceMap: function () {
      return ZcpAttendanceService.buildAttendanceMap(this.absensiList);
    },
    generatedWeekKeysMap: function () {
      var map = {};
      (this.generatedWeeks || []).forEach(function (w) {
        if (w && w.weekKey) map[w.weekKey] = true;
      });
      if (this.currentWeekGenerated) {
        map[this.currentWeekKey] = true;
      }
      return map;
    },
    hasDataForSelectedWeek: function () {
      if (this.generatedWeekKeysMap[this.filterWeek]) return true;
      var targetWk = this.filterWeek;
      return (this.absensiList || []).some(function (rec) {
        return rec && rec.weekKey === targetWk;
      });
    },
    weekDays: function () {
      return ZcpAttendanceService.getWeekDays(this.filterWeek);
    },
    activeWeekLabel: function () {
      var range = ZcpAttendanceService.getIsoWeekRange(this.filterWeek);
      if (!range) return this.filterWeek;
      return (
        'Minggu ke-' +
        range.week +
        ' (' +
        ZcpAttendanceService.formatShortDate(range.start) +
        ' – ' +
        ZcpAttendanceService.formatShortDate(range.end) +
        ')'
      );
    },
    selfDailyRows: function () {
      var uid = this.currentUid;
      var uObj = this.effectiveCurrentUser;
      var map = this.attendanceMap;
      return this.weekDays.map(function (d) {
        var rec = ZcpAttendanceService.getDayAttendanceRecord(uid, d.ymd, uObj, map);
        var status = ZcpAttendanceService.getDayAttendanceStatus(uid, d.ymd, uObj, map);
        return {
          ymd: d.ymd,
          dayName: DAY_NAMES_ID[d.date.getDay()],
          formattedDate: ZcpAttendanceService.formatShortDate(d.date),
          isToday: d.isToday,
          status: status,
          record: rec
        };
      });
    },
    selfDailyHasAnyRecord: function () {
      return this.selfDailyRows.some(function (r) {
        return r.status !== null;
      });
    },
    selfWeeklyRows: function () {
      var uid = this.currentUid;
      var curWk = this.currentWeekKey;
      var map = this.attendanceMap;
      var weekSet = {};
      (this.absensiList || []).forEach(function (rec) {
        if (rec && rec.uid === uid && rec.mode === 'mingguan' && rec.weekKey && rec.weekKey <= curWk) {
          weekSet[rec.weekKey] = true;
        }
      });
      return Object.keys(weekSet)
        .sort(function (a, b) {
          return b.localeCompare(a);
        })
        .map(function (wkKey) {
          var range = ZcpAttendanceService.getIsoWeekRange(wkKey);
          var label = range
            ? 'Minggu ke-' +
              range.week +
              ' (' +
              ZcpAttendanceService.formatShortDate(range.start) +
              ' – ' +
              ZcpAttendanceService.formatShortDate(range.end) +
              ')'
            : wkKey;
          var rec = map[ZcpAttendanceService.makeAttendanceDocId(uid, 'mingguan', wkKey)] || null;
          return {
            weekKey: wkKey,
            label: label,
            isCurrentWeek: wkKey === curWk,
            status: (rec && rec.status) || 'masuk',
            record: rec
          };
        });
    },
    selfStats: function () {
      var rows = this.isWeeklyUser ? this.selfWeeklyRows : this.selfDailyRows;
      var res = { masuk: 0, izin: 0, tidakMasuk: 0 };
      rows.forEach(function (r) {
        if (r.status === 'izin') res.izin++;
        else if (r.status === 'tidak_masuk') res.tidakMasuk++;
        else if (r.status === 'masuk') res.masuk++;
      });
      return res;
    },
    activeEmployees: function () {
      var list = (this.usersList && this.usersList.length ? this.usersList : this.staffList) || [];
      return list
        .filter(function (u) {
          return u && u.active !== false && (u.role === 'karyawan' || u.role === 'admin');
        })
        .sort(function (a, b) {
          return (a.nama || '').localeCompare(b.nama || '');
        });
    },
    dailyEmployees: function () {
      return this.activeEmployees.filter(function (u) {
        return u.tipeGajiPokok !== 'mingguan';
      });
    },
    weeklyEmployees: function () {
      return this.activeEmployees.filter(function (u) {
        return u.tipeGajiPokok === 'mingguan';
      });
    },
    filteredDailyEmployees: function () {
      var q = this.searchQuery.trim().toLowerCase();
      var sf = this.statusFilter;
      var self = this;
      return this.dailyEmployees.filter(function (emp) {
        if (q && (emp.nama || '').toLowerCase().indexOf(q) === -1) return false;
        if (sf === 'all') return true;
        var statuses = self.weekDays.map(function (d) {
          return self.getEmpDayStatus(emp, d.ymd);
        });
        if (sf === 'masuk') {
          return statuses.some(function (st) {
            return st === 'masuk';
          }) && statuses.every(function (st) {
            return st === 'masuk' || st === null;
          });
        }
        return statuses.indexOf(sf) !== -1;
      });
    },
    filteredWeeklyEmployees: function () {
      var q = this.searchQuery.trim().toLowerCase();
      var sf = this.statusFilter;
      var self = this;
      return this.weeklyEmployees.filter(function (emp) {
        if (q && (emp.nama || '').toLowerCase().indexOf(q) === -1) return false;
        if (sf === 'all') return true;
        return self.getEmpWeekStatus(emp.uid, self.filterWeek) === sf;
      });
    },
    superWeekSummary: function () {
      var tidakMasuk = 0;
      var izin = 0;
      if (!this.hasDataForSelectedWeek) {
        return { tidakMasuk: 0, izin: 0 };
      }
      var self = this;
      this.dailyEmployees.forEach(function (emp) {
        self.weekDays.forEach(function (d) {
          var st = self.getEmpDayStatus(emp, d.ymd);
          if (st === 'tidak_masuk') tidakMasuk++;
          else if (st === 'izin') izin++;
        });
      });
      this.weeklyEmployees.forEach(function (emp) {
        var st = self.getEmpWeekStatus(emp.uid, self.filterWeek);
        if (st === 'tidak_masuk') tidakMasuk++;
        else if (st === 'izin') izin++;
      });
      return { tidakMasuk: tidakMasuk, izin: izin };
    },
    absentHistoryList: function () {
      return (this.absensiList || [])
        .filter(function (rec) {
          if (!rec) return false;
          // Jangan penuhi riwayat dengan entri default system 'masuk' hasil generate mingguan
          return rec.status !== 'masuk' || rec.recordedByRole !== 'system';
        })
        .sort(function (a, b) {
          return String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
        });
    },
    filteredHistoryRecords: function () {
      var q = this.searchQuery.trim().toLowerCase();
      var scheme = this.schemeFilter;
      var sf = this.statusFilter;
      return this.absentHistoryList.filter(function (rec) {
        if (scheme !== 'all' && rec.mode !== scheme) return false;
        if (sf !== 'all' && rec.status !== sf) return false;
        if (!q) return true;
        return (
          (rec.nama || '').toLowerCase().indexOf(q) !== -1 ||
          (rec.alasan || '').toLowerCase().indexOf(q) !== -1 ||
          (rec.periodKey || '').toLowerCase().indexOf(q) !== -1
        );
      });
    },
    paginatedHistoryRecords: function () {
      if (this.historyPageSize === 'all') return this.filteredHistoryRecords;
      var size = Number(this.historyPageSize) || 10;
      var start = (this.historyPage - 1) * size;
      return this.filteredHistoryRecords.slice(start, start + size);
    }
  },
  methods: {
    formatRupiah: function (amount) {
      var num = Math.max(0, Math.round(Number(amount) || 0));
      return 'Rp ' + num.toLocaleString('id-ID');
    },
    stepWeek: function (delta) {
      var next = ZcpAttendanceService.shiftIsoWeek(this.filterWeek, delta);
      if (next > this.currentWeekKey) {
        this.filterWeek = this.currentWeekKey;
        return;
      }
      this.filterWeek = next;
    },
    goThisWeek: function () {
      this.filterWeek = this.currentWeekKey;
    },
    statusMeta: function (status) {
      if (status === 'tidak_masuk') {
        return { label: 'Tidak Masuk', shortLabel: 'Absen', icon: 'cancel' };
      }
      if (status === 'izin') {
        return { label: 'Izin', shortLabel: 'Izin', icon: 'event_busy' };
      }
      if (status === 'masuk') {
        return { label: 'Masuk', shortLabel: 'Masuk', icon: 'check_circle' };
      }
      return { label: 'Belum Diatur', shortLabel: 'Belum', icon: 'remove' };
    },
    getEmpDayStatus: function (emp, ymd) {
      return ZcpAttendanceService.getDayAttendanceStatus(emp.uid, ymd, emp, this.attendanceMap);
    },
    getEmpWeekStatus: function (uid, weekKey) {
      return ZcpAttendanceService.getWeekAttendanceStatus(uid, weekKey, this.attendanceMap);
    },
    getEmpWeekRecord: function (uid, weekKey) {
      return (
        this.attendanceMap[ZcpAttendanceService.makeAttendanceDocId(uid, 'mingguan', weekKey)] ||
        null
      );
    },
    openSelfActionModal: function (mode, periodKey, periodLabel, status, existingRec) {
      if (mode === 'harian' && !this.isCurrentWeekSelected) return;
      if (mode === 'mingguan' && periodKey !== this.currentWeekKey) return;
      this.actionModal = {
        visible: true,
        isSuper: false,
        uid: this.currentUid,
        nama: this.effectiveCurrentUser.nama || this.effectiveCurrentUser.email || 'Karyawan',
        mode: mode,
        periodKey: periodKey,
        periodLabel: periodLabel,
        status: status,
        alasan: (existingRec && existingRec.alasan) || '',
        saving: false,
        error: ''
      };
    },
    openSuperCellModal: function (emp, mode, periodKey, periodLabel) {
      if (!this.isCurrentWeekSelected) return;
      var docId = ZcpAttendanceService.makeAttendanceDocId(emp.uid, mode, periodKey);
      var rec = this.attendanceMap[docId] || null;
      this.actionModal = {
        visible: true,
        isSuper: true,
        uid: emp.uid,
        nama: emp.nama || 'Karyawan',
        mode: mode,
        periodKey: periodKey,
        periodLabel: periodLabel,
        status: (rec && rec.status) || 'masuk',
        alasan: (rec && rec.alasan) || '',
        saving: false,
        error: ''
      };
    },
    closeActionModal: function () {
      if (this.actionModal.saving) return;
      this.actionModal.visible = false;
    },
    submitActionModal: async function () {
      if (this.actionModal.saving) return;
      this.actionModal.error = '';
      this.actionModal.saving = true;
      try {
        await ZcpAttendanceService.setAttendanceStatus({
          uid: this.actionModal.uid,
          nama: this.actionModal.nama,
          mode: this.actionModal.mode,
          periodKey: this.actionModal.periodKey,
          status: this.actionModal.status,
          alasan: this.actionModal.alasan
        });
        var lbl = this.statusMeta(this.actionModal.status).label;
        this.$emit('notify', {
          type: 'success',
          message:
            'Absensi ' +
            this.actionModal.nama +
            ' (' +
            this.actionModal.periodLabel +
            ') diubah menjadi ' +
            lbl +
            '.'
        });
        this.actionModal.visible = false;
      } catch (err) {
        this.actionModal.error = (err && err.message) || 'Gagal menyimpan status absensi.';
      } finally {
        this.actionModal.saving = false;
      }
    },
    quickSetStatus: async function (emp, mode, periodKey, status, alasan) {
      var key = emp.uid + '_' + mode + '_' + periodKey;
      if (this.busyKey) return;
      this.busyKey = key;
      try {
        await ZcpAttendanceService.setAttendanceStatus({
          uid: emp.uid,
          nama: emp.nama,
          mode: mode,
          periodKey: periodKey,
          status: status,
          alasan: alasan || ''
        });
        this.$emit('notify', {
          type: 'success',
          message:
            'Status absensi ' +
            emp.nama +
            ' (' +
            periodKey +
            ') diubah instan menjadi ' +
            this.statusMeta(status).label +
            '.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal mengubah status absensi.'
        });
      } finally {
        this.busyKey = '';
      }
    }
  }
};
</script>
