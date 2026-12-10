<template>
<div>
  <div class="tabs-bar" role="tablist" aria-label="Kategori Pengaturan">
    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'umum'"
      class="tab-btn"
      :class="{ active: activeTab === 'umum' }"
      @click="activeTab = 'umum'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">tune</span>
      <span>Umum &amp; Tampilan</span>
    </button>

    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'shopee'"
      class="tab-btn"
      :class="{ active: activeTab === 'shopee' }"
      @click="activeTab = 'shopee'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">local_mall</span>
      <span>Shopee API &amp; Sync</span>
    </button>

    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'drive'"
      class="tab-btn"
      :class="{ active: activeTab === 'drive' }"
      @click="activeTab = 'drive'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">cloud_upload</span>
      <span>Google Drive API</span>
    </button>

    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'ai'"
      class="tab-btn"
      :class="{ active: activeTab === 'ai' }"
      @click="activeTab = 'ai'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">smart_toy</span>
      <span>AI Gemini</span>
    </button>

    <button
      type="button"
      role="tab"
      :aria-selected="activeTab === 'data'"
      class="tab-btn"
      :class="{ active: activeTab === 'data' }"
      @click="activeTab = 'data'"
    >
      <span class="material-symbols-rounded" style="font-size: 19px;">delete_sweep</span>
      <span>Manajemen Data</span>
    </button>
  </div>

  <!-- TAB 1: Umum & Tampilan -->
  <div v-if="activeTab === 'umum'" class="settings-grid">
    <div style="display: flex; flex-direction: column; gap: 16px;">
      <!-- Kartu Tampilan Operasional -->
      <div class="card">
        <div class="card-header-simple">
          <div>
            <h2>Tampilan Menu Operasional</h2>
            <p>Atur apakah pesanan yang sudah selesai tetap ditampilkan di menu Operasional.</p>
          </div>
          <span class="material-symbols-rounded" style="color: var(--text-muted);">view_agenda</span>
        </div>
        <div class="card-body">
          <label
            for="setting-show-completed-operasional"
            class="setting-checklist-card"
            :class="{ checked: showCompletedOperasional }"
          >
            <input
              id="setting-show-completed-operasional"
              v-model="showCompletedOperasional"
              type="checkbox"
              class="setting-checklist-input"
              :disabled="savingOperasionalSetting || savingSettings"
              @change="saveOperasionalSetting"
            />
            <div class="setting-checklist-content">
              <div class="setting-checklist-title">
                <span>Tampilkan pesanan selesai di operasional</span>
                <span v-if="savingOperasionalSetting" class="spinner spinner-sm"></span>
                <span
                  v-else
                  class="status-badge"
                  :class="showCompletedOperasional ? 'done' : 'neutral'"
                >
                  {{ showCompletedOperasional ? 'Aktif' : 'Nonaktif' }}
                </span>
              </div>
              <div class="form-hint" style="margin-top: 4px;">
                Jika tidak dicentang, menu Operasional hanya menampilkan pesanan yang belum selesai dan menyembunyikan garis pemisah &ldquo;Pesanan Selesai&rdquo;.
              </div>
            </div>
          </label>
        </div>
      </div>

      <!-- Kartu Default Pagination -->
      <div class="card">
        <div class="card-header-simple">
          <div>
            <h2>Default Pagination Tabel</h2>
            <p>Atur jumlah baris bawaan di seluruh tabel (dapat diubah langsung per tabel).</p>
          </div>
          <span class="material-symbols-rounded" style="color: var(--text-muted);">table_rows</span>
        </div>
        <div class="card-body">
          <div class="setting-option-grid">
            <label
              v-for="opt in pageOptions"
              :key="String(opt.value)"
              class="setting-option-card"
              :class="{ selected: selectedPageSize === opt.value }"
            >
              <input
                type="radio"
                name="default-page-size"
                :value="opt.value"
                v-model="selectedPageSize"
              />
              <div>
                <div class="setting-option-title">{{ opt.label }}</div>
                <div class="form-hint">{{ opt.desc }}</div>
              </div>
            </label>
          </div>

          <div style="margin-top: 16px; display: flex; justify-content: flex-end;">
            <button
              type="button"
              class="btn btn-primary"
              :disabled="savingSettings"
              @click="saveSettings"
            >
              <span v-if="savingSettings" class="spinner spinner-sm"></span>
              <span>{{ savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <div style="display: flex; flex-direction: column; gap: 16px;">
      <div class="card">
        <div class="card-header-simple">
          <div>
            <h2>Profil Superadmin</h2>
            <p>Nama ini muncul pada label "Selesai oleh..." dan Log Aktivitas.</p>
          </div>
          <span class="role-badge superadmin">Superadmin</span>
        </div>
        <form class="card-body" @submit.prevent="saveProfileName">
          <div class="form-group">
            <label class="form-label" for="superadmin-email">Email Akun</label>
            <input
              id="superadmin-email"
              type="text"
              class="form-control"
              :value="userProfile.email"
              disabled
            />
          </div>
          <div class="form-group">
            <label class="form-label" for="superadmin-nama">Nama Tampilan</label>
            <input
              id="superadmin-nama"
              v-model="superadminName"
              type="text"
              class="form-control"
              placeholder="Contoh: Owner ZCP"
              :disabled="savingProfile"
              required
            />
          </div>
          <div style="display: flex; justify-content: flex-end;">
            <button type="submit" class="btn btn-primary" :disabled="savingProfile">
              <span v-if="savingProfile" class="spinner spinner-sm"></span>
              <span>{{ savingProfile ? 'Menyimpan...' : 'Simpan Nama' }}</span>
            </button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header-simple">
          <div>
            <h2>Tampilan Aplikasi</h2>
            <p>Sesuaikan tema terang atau gelap pada perangkat ini.</p>
          </div>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            @click="$emit('toggle-theme')"
          >
            <span class="material-symbols-rounded" style="font-size: 18px;">
              {{ theme === 'dark' ? 'light_mode' : 'dark_mode' }}
            </span>
            <span>{{ theme === 'dark' ? 'Light Mode' : 'Dark Mode' }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- TAB 2: Shopee API & Sync -->
  <div v-else-if="activeTab === 'shopee'" style="max-width: 820px;">
    <div class="card">
      <div class="card-header-simple">
        <div>
          <h2>Integrasi Shopee API &amp; Auto-Sync (via code.gs)</h2>
          <p>Seluruh request ke Shopee &amp; perhitungan potongan/profit dijalankan aman melalui Google Apps Script.</p>
        </div>
        <span class="material-symbols-rounded" style="color: #ea580c;">local_mall</span>
      </div>
      <form class="card-body" @submit.prevent="saveShopeeConfig">
        <div class="form-group">
          <label class="form-label" for="shopee-gas-url">URL Web App Google Apps Script (code.gs)</label>
          <input
            id="shopee-gas-url"
            v-model="shopeeGasUrl"
            type="url"
            class="form-control"
            placeholder="https://script.google.com/macros/s/.../exec"
            :disabled="savingShopeeConfig || checkingShopeeStatus"
            required
          />
          <div class="form-hint">
            Wajib berakhiran <code>/exec</code>. Browser hanya berkomunikasi ke URL ini agar request Shopee tidak terblokir.
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="shopee-api-secret">API Secret code.gs (Opsional)</label>
          <div style="position: relative; display: flex; align-items: center;">
            <input
              id="shopee-api-secret"
              v-model="shopeeApiSecret"
              :type="showShopeeSecret ? 'text' : 'password'"
              class="form-control"
              style="padding-right: 44px;"
              placeholder="Samakan dengan var API_SECRET di code.gs (kosongkan jika tidak dipakai)"
              autocomplete="off"
              :disabled="savingShopeeConfig || checkingShopeeStatus"
            />
            <button
              type="button"
              class="btn btn-ghost btn-icon-sm"
              style="position: absolute; right: 6px;"
              :title="showShopeeSecret ? 'Sembunyikan Secret' : 'Lihat Secret'"
              @click="showShopeeSecret = !showShopeeSecret"
            >
              <span class="material-symbols-rounded" style="font-size: 18px;">
                {{ showShopeeSecret ? 'visibility_off' : 'visibility' }}
              </span>
            </button>
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="shopee-sync-interval">Interval Auto-Sync Realtime (Web App)</label>
            <select
              id="shopee-sync-interval"
              v-model.number="shopeeAutoSyncIntervalSec"
              class="form-select"
              :disabled="savingShopeeConfig || !shopeeAutoSyncEnabled"
            >
              <option :value="60">Setiap 1 Menit</option>
              <option :value="120">Setiap 2 Menit (Disarankan)</option>
              <option :value="300">Setiap 5 Menit</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label" for="shopee-days-back">Rentang Tarik Awal</label>
            <select
              id="shopee-days-back"
              v-model.number="shopeeSyncDaysBack"
              class="form-select"
              :disabled="savingShopeeConfig"
            >
              <option :value="3">3 Hari Terakhir</option>
              <option :value="7">7 Hari Terakhir</option>
              <option :value="15">15 Hari Terakhir (Maks. Shopee)</option>
            </select>
          </div>
        </div>

        <div class="form-group" style="display: flex; flex-direction: column; gap: 8px;">
          <label class="setting-checklist-card" :class="{ checked: shopeeAutoSyncEnabled }">
            <input
              v-model="shopeeAutoSyncEnabled"
              type="checkbox"
              class="setting-checklist-input"
              :disabled="savingShopeeConfig"
            />
            <div class="setting-checklist-content">
              <div class="setting-checklist-title">
                <span>Aktifkan Auto-Sync Realtime saat Web App dibuka</span>
              </div>
              <div class="form-hint" style="margin-top: 2px;">
                Otomatis menarik pesanan baru, update status, &amp; potongan profit Shopee ke Firestore.
              </div>
            </div>
          </label>

          <label class="setting-checklist-card" :class="{ checked: shopeeIncludeUnpaid }">
            <input
              v-model="shopeeIncludeUnpaid"
              type="checkbox"
              class="setting-checklist-input"
              :disabled="savingShopeeConfig"
            />
            <div class="setting-checklist-content">
              <div class="setting-checklist-title">
                <span>Sertakan Pesanan Belum Bayar (UNPAID)</span>
              </div>
              <div class="form-hint" style="margin-top: 2px;">
                Secara default dinonaktifkan agar pesanan belum dibayar tidak masuk antrean sablon.
              </div>
            </div>
          </label>

          <label class="setting-checklist-card" :class="{ checked: shopeeAutoDeadline }">
            <input
              v-model="shopeeAutoDeadline"
              type="checkbox"
              class="setting-checklist-input"
              :disabled="savingShopeeConfig"
            />
            <div class="setting-checklist-content">
              <div class="setting-checklist-title">
                <span>Isi Deadline Otomatis dari Batas Kirim Shopee (ship_by_date)</span>
              </div>
            </div>
          </label>
        </div>

        <div
          v-if="shopeeStatusBox"
          class="ai-config-status"
          :class="shopeeStatusBox.type"
          style="flex-direction: column; align-items: flex-start; gap: 4px;"
        >
          <div style="display: flex; align-items: center; gap: 6px; font-weight: 700;">
            <span class="material-symbols-rounded" style="font-size: 18px;">
              {{ shopeeStatusBox.type === 'success' ? 'check_circle' : 'error' }}
            </span>
            <span>{{ shopeeStatusBox.title }}</span>
          </div>
          <div style="font-size: 12px; opacity: 0.92;">{{ shopeeStatusBox.detail }}</div>
        </div>

        <div v-if="shopeeSyncState && (shopeeSyncState.lastSyncSummary || shopeeSyncState.lastError)" class="form-hint" style="margin-top: 8px;">
          <div v-if="shopeeSyncState.lastSyncSummary">
            <strong>Status Sync Terakhir:</strong> {{ shopeeSyncState.lastSyncSummary }}
          </div>
          <div v-if="shopeeSyncState.lastError" style="color: var(--accent-danger);">
            <strong>Error:</strong> {{ shopeeSyncState.lastError }}
          </div>
        </div>

        <details style="margin-top: 10px; margin-bottom: 12px;">
          <summary style="cursor: pointer; font-size: 12.5px; font-weight: 600; color: var(--accent-info);">
            Panduan Setup Sync 24/7 via Firebase Service Account di code.gs
          </summary>
          <ol style="margin: 8px 0 0; padding-left: 18px; font-size: 12px; color: var(--text-secondary); line-height: 1.55;">
            <li>Buka Firebase Console &rarr; <strong>Project Settings &rarr; Service Accounts &rarr; Generate new private key</strong> (download file JSON).</li>
            <li>Di Google Apps Script Editor &rarr; tempel isi terbaru <code>code.gs</code>, lalu simpan &amp; Deploy versi baru.</li>
            <li>Buka <strong>Project Settings &rarr; Script Properties</strong> di Apps Script, tambahkan:
              <code>FIREBASE_PROJECT_ID</code> (<code>zcp-test-88eac</code>),
              <code>FIREBASE_CLIENT_EMAIL</code>, dan <code>FIREBASE_PRIVATE_KEY</code> dari file JSON tadi.</li>
            <li>Jalankan fungsi <code>testFirebaseConnection</code> 1x, lalu jalankan <code>pasangTriggerSyncShopeeOrders</code> 1x agar sinkronisasi berjalan otomatis tiap 5 menit (24/7) meskipun browser ditutup.</li>
          </ol>
        </details>

        <div style="margin-top: 14px; display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap;">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="checkingShopeeStatus || savingShopeeConfig"
            @click="checkShopeeConnection"
          >
            <span v-if="checkingShopeeStatus" class="spinner spinner-sm"></span>
            <span v-else class="material-symbols-rounded" style="font-size: 16px;">network_check</span>
            <span>Cek Status</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="checkingShopeeStatus || savingShopeeConfig"
            @click="refreshShopeeToken"
          >
            <span class="material-symbols-rounded" style="font-size: 16px;">autorenew</span>
            <span>Refresh Token</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="checkingShopeeStatus || savingShopeeConfig"
            @click="openShopeeAuthUrl"
          >
            <span class="material-symbols-rounded" style="font-size: 16px;">open_in_new</span>
            <span>Otorisasi Toko</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="syncingShopee || savingShopeeConfig"
            @click="$emit('sync-shopee')"
          >
            <span v-if="syncingShopee" class="spinner spinner-sm"></span>
            <span v-else class="material-symbols-rounded" style="font-size: 16px;">sync</span>
            <span>Sync Sekarang</span>
          </button>
          <button
            type="submit"
            class="btn btn-primary"
            :disabled="savingShopeeConfig || checkingShopeeStatus"
          >
            <span v-if="savingShopeeConfig" class="spinner spinner-sm"></span>
            <span>{{ savingShopeeConfig ? 'Menyimpan...' : 'Simpan Konfigurasi Shopee' }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>

  <!-- TAB 3: Google Drive API -->
  <div v-else-if="activeTab === 'drive'" style="max-width: 820px;">
    <div class="card">
      <div class="card-header-simple">
        <div>
          <h2>Konfigurasi Google Drive API (Maks. 100 MB)</h2>
          <p>Upload file desain &amp; sablon langsung ke Google Drive API v3 tanpa Apps Script dan tanpa login Google user.</p>
        </div>
        <span class="material-symbols-rounded" style="color: var(--accent-info);">cloud_upload</span>
      </div>
      <form class="card-body" @submit.prevent="saveDriveConfig">
        <div class="form-group">
          <label class="form-label" for="drive-client-id">OAuth Client ID</label>
          <input
            id="drive-client-id"
            v-model="driveClientId"
            type="text"
            class="form-control"
            placeholder="1234567890-xxxx.apps.googleusercontent.com"
            autocomplete="off"
            :disabled="savingDriveConfig || testingDrive"
          />
        </div>

        <div class="form-group">
          <label class="form-label" for="drive-client-secret">OAuth Client Secret</label>
          <div style="position: relative; display: flex; align-items: center;">
            <input
              id="drive-client-secret"
              v-model="driveClientSecret"
              :type="showDriveSecret ? 'text' : 'password'"
              class="form-control"
              style="padding-right: 44px;"
              placeholder="GOCSPX-..."
              autocomplete="off"
              :disabled="savingDriveConfig || testingDrive"
            />
            <button
              type="button"
              class="btn btn-ghost btn-icon-sm"
              style="position: absolute; right: 6px;"
              :title="showDriveSecret ? 'Sembunyikan Client Secret' : 'Lihat Client Secret'"
              @click="showDriveSecret = !showDriveSecret"
            >
              <span class="material-symbols-rounded" style="font-size: 18px;">
                {{ showDriveSecret ? 'visibility_off' : 'visibility' }}
              </span>
            </button>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="drive-refresh-token">OAuth Refresh Token (Permanen)</label>
          <div style="position: relative; display: flex; align-items: center;">
            <input
              id="drive-refresh-token"
              v-model="driveRefreshToken"
              :type="showDriveRefreshToken ? 'text' : 'password'"
              class="form-control"
              style="padding-right: 44px;"
              placeholder="1//04..."
              autocomplete="off"
              :disabled="savingDriveConfig || testingDrive"
            />
            <button
              type="button"
              class="btn btn-ghost btn-icon-sm"
              style="position: absolute; right: 6px;"
              :title="showDriveRefreshToken ? 'Sembunyikan Refresh Token' : 'Lihat Refresh Token'"
              @click="showDriveRefreshToken = !showDriveRefreshToken"
            >
              <span class="material-symbols-rounded" style="font-size: 18px;">
                {{ showDriveRefreshToken ? 'visibility_off' : 'visibility' }}
              </span>
            </button>
          </div>
          <div class="form-hint">
            Browser otomatis menukar Refresh Token menjadi Access Token saat upload/hapus file. Drive toko menjadi pemilik penuh (akses edit &amp; hapus).
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="drive-root-folder">URL / ID Folder Root Drive (Opsional)</label>
          <input
            id="drive-root-folder"
            v-model="driveRootFolderId"
            type="text"
            class="form-control"
            placeholder="Tempel URL folder Google Drive atau ID folder (kosongkan = otomatis buat ZCP_STORE_FILES)"
            :disabled="savingDriveConfig || testingDrive"
          />
          <div class="form-hint">
            Bisa menempel URL folder Drive langsung; sistem otomatis mengambil ID foldernya.
          </div>
        </div>

        <details style="margin-bottom: 12px;">
          <summary style="cursor: pointer; font-size: 12.5px; font-weight: 600; color: var(--text-secondary);">
            Opsi Lain: Access Token Manual (Tes Cepat / Berlaku ~1 Jam)
          </summary>
          <div class="form-group" style="margin-top: 10px; margin-bottom: 0;">
            <label class="form-label" for="drive-access-token">Access Token Manual (Opsional)</label>
            <div style="position: relative; display: flex; align-items: center;">
              <input
                id="drive-access-token"
                v-model="driveAccessToken"
                :type="showDriveAccessToken ? 'text' : 'password'"
                class="form-control"
                style="padding-right: 44px;"
                placeholder="ya29.a0..."
                autocomplete="off"
                :disabled="savingDriveConfig || testingDrive"
              />
              <button
                type="button"
                class="btn btn-ghost btn-icon-sm"
                style="position: absolute; right: 6px;"
                :title="showDriveAccessToken ? 'Sembunyikan Access Token' : 'Lihat Access Token'"
                @click="showDriveAccessToken = !showDriveAccessToken"
              >
                <span class="material-symbols-rounded" style="font-size: 18px;">
                  {{ showDriveAccessToken ? 'visibility_off' : 'visibility' }}
                </span>
              </button>
            </div>
            <div class="form-hint">
              Dipakai hanya jika Client ID / Client Secret / Refresh Token dikosongkan.
            </div>
          </div>
        </details>

        <details style="margin-bottom: 12px;">
          <summary style="cursor: pointer; font-size: 12.5px; font-weight: 600; color: var(--accent-info);">
            Panduan Setup 1x untuk Mendapatkan Client ID, Secret &amp; Refresh Token
          </summary>
          <ol style="margin: 8px 0 0; padding-left: 18px; font-size: 12px; color: var(--text-secondary); line-height: 1.55;">
            <li>Buka Google Cloud Console &rarr; aktifkan <strong>Google Drive API</strong>.</li>
            <li>Masuk ke <strong>OAuth consent screen</strong> (External) lalu klik <strong>Publish App</strong> agar Refresh Token tidak kadaluarsa tiap 7 hari.</li>
            <li>Buka <strong>Credentials &rarr; Create OAuth Client ID (Web application)</strong>, isi Authorized redirect URI: <code>https://developers.google.com/oauthplayground</code>, lalu salin <strong>Client ID</strong> &amp; <strong>Client Secret</strong>.</li>
            <li>Buka <code>https://developers.google.com/oauthplayground</code> &rarr; klik ikon gerigi &rarr; centang <strong>Use your own OAuth credentials</strong> &rarr; masukkan Client ID &amp; Client Secret.</li>
            <li>Pilih scope <code>https://www.googleapis.com/auth/drive</code> &rarr; klik <strong>Authorize APIs</strong> dan login pakai <strong>akun Google toko</strong> &rarr; klik <strong>Exchange authorization code for tokens</strong> &rarr; salin <strong>Refresh token</strong> ke form ini.</li>
          </ol>
        </details>

        <div
          v-if="driveTestStatus"
          class="ai-config-status"
          :class="driveTestStatus.type"
        >
          <span class="material-symbols-rounded" style="font-size: 18px;">
            {{ driveTestStatus.type === 'success' ? 'check_circle' : 'error' }}
          </span>
          <span>{{ driveTestStatus.text }}</span>
        </div>

        <div style="margin-top: 14px; display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap;">
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="savingDriveConfig || testingDrive"
            @click="testDriveConnection"
          >
            <span v-if="testingDrive" class="spinner spinner-sm"></span>
            <span v-else class="material-symbols-rounded" style="font-size: 17px;">network_check</span>
            <span>{{ testingDrive ? 'Menguji...' : 'Tes Koneksi Drive' }}</span>
          </button>
          <button
            type="submit"
            class="btn btn-primary"
            :disabled="savingDriveConfig || testingDrive"
          >
            <span v-if="savingDriveConfig" class="spinner spinner-sm"></span>
            <span>{{ savingDriveConfig ? 'Menyimpan...' : 'Simpan Konfigurasi Drive' }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>

  <!-- TAB 4: AI Gemini -->
  <div v-else-if="activeTab === 'ai'" style="max-width: 820px;">
    <div class="card">
      <div class="card-header-simple">
        <div>
          <h2>Konfigurasi AI Chatbot (Gemini)</h2>
          <p>Hubungkan asisten AI Chatbot dengan URL Endpoint &amp; API Key Gemini.</p>
        </div>
        <span class="material-symbols-rounded" style="color: var(--accent-info);">smart_toy</span>
      </div>
      <form class="card-body" @submit.prevent="saveAiConfig">
        <div class="form-group">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
            <label class="form-label" for="gemini-api-url" style="margin-bottom: 0;">
              URL API Gemini
            </label>
            <button
              type="button"
              class="link-btn"
              @click="resetDefaultGeminiUrl"
            >
              Pakai URL Default
            </button>
          </div>
          <input
            id="gemini-api-url"
            v-model="geminiApiUrl"
            type="url"
            class="form-control"
            style="margin-top: 6px;"
            placeholder="https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
            :disabled="savingAiConfig || testingGemini"
            required
          />
          <div class="form-hint">
            Mendukung endpoint resmi Google Gemini (:generateContent) atau URL proxy/gateway kompatibel.
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="gemini-api-key">API Key Gemini</label>
          <div style="position: relative; display: flex; align-items: center;">
            <input
              id="gemini-api-key"
              v-model="geminiApiKey"
              :type="showGeminiKey ? 'text' : 'password'"
              class="form-control"
              style="padding-right: 44px;"
              placeholder="AIza..."
              autocomplete="off"
              :disabled="savingAiConfig || testingGemini"
            />
            <button
              type="button"
              class="btn btn-ghost btn-icon-sm"
              style="position: absolute; right: 6px;"
              :title="showGeminiKey ? 'Sembunyikan API Key' : 'Lihat API Key'"
              @click="showGeminiKey = !showGeminiKey"
            >
              <span class="material-symbols-rounded" style="font-size: 18px;">
                {{ showGeminiKey ? 'visibility_off' : 'visibility' }}
              </span>
            </button>
          </div>
          <div class="form-hint">
            Disimpan aman di Firestore (hanya Superadmin &amp; Admin dapat mengakses AI Assistant).
          </div>
        </div>

        <div
          v-if="geminiTestStatus"
          class="ai-config-status"
          :class="geminiTestStatus.type"
        >
          <span class="material-symbols-rounded" style="font-size: 18px;">
            {{ geminiTestStatus.type === 'success' ? 'check_circle' : 'error' }}
          </span>
          <span>{{ geminiTestStatus.text }}</span>
        </div>

        <div style="margin-top: 14px; display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap;">
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="savingAiConfig || testingGemini"
            @click="testAiConnection"
          >
            <span v-if="testingGemini" class="spinner spinner-sm"></span>
            <span v-else class="material-symbols-rounded" style="font-size: 17px;">network_check</span>
            <span>{{ testingGemini ? 'Menguji...' : 'Tes Koneksi' }}</span>
          </button>
          <button
            type="submit"
            class="btn btn-primary"
            :disabled="savingAiConfig || testingGemini"
          >
            <span v-if="savingAiConfig" class="spinner spinner-sm"></span>
            <span>{{ savingAiConfig ? 'Menyimpan...' : 'Simpan Konfigurasi AI' }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>

  <!-- TAB 5: Manajemen Data (Hapus Semua Data Pesanan & Master Produk) -->
  <div v-else style="max-width: 820px;">
    <div class="card">
      <div class="card-header-simple">
        <div>
          <h2>Manajemen &amp; Reset Data</h2>
          <p>Hapus seluruh data pesanan atau master produk secara massal dari Firestore (khusus Superadmin).</p>
        </div>
        <span class="material-symbols-rounded" style="color: var(--accent-danger);">warning</span>
      </div>
      <div class="card-body" style="display: flex; flex-direction: column; gap: 14px;">
        <div class="alert alert-warning" role="alert" style="margin-bottom: 0;">
          <span class="material-symbols-rounded">warning</span>
          <div>
            <strong>Perhatian: Tindakan Permanen.</strong>
            Penghapusan massal akan langsung menghapus dokumen di database Firestore dan tidak dapat dibatalkan.
          </div>
        </div>

        <div class="setting-option-card" style="justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; cursor: default;">
          <div style="flex: 1; min-width: 220px;">
            <div class="setting-option-title" style="color: var(--accent-danger);">
              Hapus Semua Data Pesanan
            </div>
            <div class="form-hint" style="margin-top: 3px;">
              Menghapus seluruh dokumen di koleksi <code>pesanan</code> (termasuk pesanan manual, pesanan Shopee, dan data profitnya).
            </div>
          </div>
          <button
            type="button"
            class="btn btn-danger"
            :disabled="deletingAllPesanan || deletingAllProduk"
            @click="confirmDeleteAllPesanan"
          >
            <span v-if="deletingAllPesanan" class="spinner spinner-sm"></span>
            <span v-else class="material-symbols-rounded" style="font-size: 18px;">delete_forever</span>
            <span>{{ deletingAllPesanan ? 'Menghapus...' : 'Hapus Semua Data Pesanan' }}</span>
          </button>
        </div>

        <div class="setting-option-card" style="justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; cursor: default;">
          <div style="flex: 1; min-width: 220px;">
            <div class="setting-option-title" style="color: var(--accent-danger);">
              Hapus Semua Data Master Produk
            </div>
            <div class="form-hint" style="margin-top: 3px;">
              Menghapus seluruh dokumen di koleksi <code>master_produk</code> beserta template sisi &amp; variannya (pesanan yang sudah tersimpan tetap aman).
            </div>
          </div>
          <button
            type="button"
            class="btn btn-danger"
            :disabled="deletingAllProduk || deletingAllPesanan"
            @click="confirmDeleteAllProduk"
          >
            <span v-if="deletingAllProduk" class="spinner spinner-sm"></span>
            <span v-else class="material-symbols-rounded" style="font-size: 18px;">delete_forever</span>
            <span>{{ deletingAllProduk ? 'Menghapus...' : 'Hapus Semua Data Master Produk' }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</div>
</template>

<script>
import { ZcpUserService } from '../services/userService.js';
import { ZcpSettingsService } from '../services/settingsService.js';
import { ZcpDriveService } from '../services/driveService.js';
import { ZcpAiService } from '../services/aiService.js';
import { ZcpShopeeGatewayService } from '../services/shopeeGatewayService.js';
import { ZcpPesananService } from '../services/pesananService.js';
import { ZcpMasterService } from '../services/masterService.js';

export default {
  name: 'PengaturanView',
  props: {
    defaultPageSize: {
      type: [Number, String],
      default: 10
    },
    showCompletedInOperasional: {
      type: Boolean,
      default: true
    },
    userProfile: {
      type: Object,
      default: function () {
        return { uid: '', email: '', nama: '', role: 'superadmin' };
      }
    },
    aiConfig: {
      type: Object,
      default: function () {
        return {
          geminiApiUrl:
            (ZcpSettingsService && ZcpSettingsService.DEFAULT_GEMINI_URL) ||
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
          geminiApiKey: ''
        };
      }
    },
    driveConfig: {
      type: Object,
      default: function () {
        return {
          clientId: '',
          clientSecret: '',
          refreshToken: '',
          accessToken: '',
          rootFolderId: '',
          rootFolderName:
            (ZcpSettingsService && ZcpSettingsService.DEFAULT_DRIVE_ROOT_FOLDER) ||
            'ZCP_STORE_FILES'
        };
      }
    },
    shopeeConfig: {
      type: Object,
      default: function () {
        return Object.assign(
          {},
          (ZcpSettingsService && ZcpSettingsService.DEFAULT_SHOPEE_CONFIG) || {
            gasUrl: '',
            apiSecret: '',
            autoSyncEnabled: true,
            autoSyncIntervalSec: 120,
            syncDaysBack: 7,
            includeUnpaid: false,
            autoSetDeadlineFromShipByDate: false
          }
        );
      }
    },
    shopeeSyncState: {
      type: Object,
      default: null
    },
    syncingShopee: { type: Boolean, default: false },
    theme: { type: String, default: 'light' }
  },
  emits: [
    'notify',
    'request-confirm',
    'toggle-theme',
    'profile-updated',
    'settings-updated',
    'ai-config-updated',
    'drive-config-updated',
    'shopee-config-updated',
    'sync-shopee',
    'pesanan-cleared',
    'produk-cleared'
  ],
  data: function () {
    var defaultGeminiUrl =
      (ZcpSettingsService && ZcpSettingsService.DEFAULT_GEMINI_URL) ||
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
    var defaultDriveRoot =
      (ZcpSettingsService && ZcpSettingsService.DEFAULT_DRIVE_ROOT_FOLDER) ||
      'ZCP_STORE_FILES';
    return {
      activeTab: 'umum',
      deletingAllPesanan: false,
      deletingAllProduk: false,
      selectedPageSize: this.defaultPageSize,
      showCompletedOperasional: this.showCompletedInOperasional !== false,
      savingSettings: false,
      savingOperasionalSetting: false,
      superadminName: (this.userProfile && this.userProfile.nama) || '',
      savingProfile: false,
      geminiApiUrl: (this.aiConfig && this.aiConfig.geminiApiUrl) || defaultGeminiUrl,
      geminiApiKey: (this.aiConfig && this.aiConfig.geminiApiKey) || '',
      showGeminiKey: false,
      savingAiConfig: false,
      testingGemini: false,
      geminiTestStatus: null,
      driveClientId: (this.driveConfig && this.driveConfig.clientId) || '',
      driveClientSecret: (this.driveConfig && this.driveConfig.clientSecret) || '',
      driveRefreshToken: (this.driveConfig && this.driveConfig.refreshToken) || '',
      driveAccessToken: (this.driveConfig && this.driveConfig.accessToken) || '',
      driveRootFolderId: (this.driveConfig && this.driveConfig.rootFolderId) || '',
      driveRootFolderName: (this.driveConfig && this.driveConfig.rootFolderName) || defaultDriveRoot,
      showDriveSecret: false,
      showDriveRefreshToken: false,
      showDriveAccessToken: false,
      savingDriveConfig: false,
      testingDrive: false,
      driveTestStatus: null,
      shopeeGasUrl: (this.shopeeConfig && this.shopeeConfig.gasUrl) || '',
      shopeeApiSecret: (this.shopeeConfig && this.shopeeConfig.apiSecret) || '',
      shopeeAutoSyncEnabled:
        this.shopeeConfig && typeof this.shopeeConfig.autoSyncEnabled === 'boolean'
          ? this.shopeeConfig.autoSyncEnabled
          : true,
      shopeeAutoSyncIntervalSec: (this.shopeeConfig && this.shopeeConfig.autoSyncIntervalSec) || 120,
      shopeeSyncDaysBack: (this.shopeeConfig && this.shopeeConfig.syncDaysBack) || 7,
      shopeeIncludeUnpaid: Boolean(this.shopeeConfig && this.shopeeConfig.includeUnpaid),
      shopeeAutoDeadline: Boolean(
        this.shopeeConfig && this.shopeeConfig.autoSetDeadlineFromShipByDate
      ),
      showShopeeSecret: false,
      savingShopeeConfig: false,
      checkingShopeeStatus: false,
      shopeeStatusBox: null
    };
  },
  watch: {
    defaultPageSize: function (val) {
      this.selectedPageSize = val;
    },
    showCompletedInOperasional: function (val) {
      this.showCompletedOperasional = val !== false;
    },
    aiConfig: {
      deep: true,
      handler: function (val) {
        var defaultGeminiUrl =
          (ZcpSettingsService && ZcpSettingsService.DEFAULT_GEMINI_URL) ||
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
        if (val) {
          this.geminiApiUrl = val.geminiApiUrl || defaultGeminiUrl;
          this.geminiApiKey = val.geminiApiKey || '';
        }
      }
    },
    driveConfig: {
      deep: true,
      handler: function (val) {
        var defaultDriveRoot =
          (ZcpSettingsService && ZcpSettingsService.DEFAULT_DRIVE_ROOT_FOLDER) ||
          'ZCP_STORE_FILES';
        if (val) {
          this.driveClientId = val.clientId || '';
          this.driveClientSecret = val.clientSecret || '';
          this.driveRefreshToken = val.refreshToken || '';
          this.driveAccessToken = val.accessToken || '';
          this.driveRootFolderId = val.rootFolderId || '';
          this.driveRootFolderName = val.rootFolderName || defaultDriveRoot;
        }
      }
    },
    shopeeConfig: {
      deep: true,
      handler: function (val) {
        if (val) {
          this.shopeeGasUrl = val.gasUrl || '';
          this.shopeeApiSecret = val.apiSecret || '';
          this.shopeeAutoSyncEnabled =
            typeof val.autoSyncEnabled === 'boolean' ? val.autoSyncEnabled : true;
          this.shopeeAutoSyncIntervalSec = val.autoSyncIntervalSec || 120;
          this.shopeeSyncDaysBack = val.syncDaysBack || 7;
          this.shopeeIncludeUnpaid = Boolean(val.includeUnpaid);
          this.shopeeAutoDeadline = Boolean(val.autoSetDeadlineFromShipByDate);
        }
      }
    },
    userProfile: {
      deep: true,
      handler: function (val) {
        if (val && val.nama) {
          this.superadminName = val.nama;
        }
      }
    }
  },
  computed: {
    pageOptions: function () {
      return [
        { value: 10, label: '10 baris', desc: 'Tampilan ringkas standar' },
        { value: 20, label: '20 baris', desc: 'Seimbang untuk layar desktop' },
        { value: 50, label: '50 baris', desc: 'Cocok untuk daftar panjang' },
        { value: 'all', label: 'Semua', desc: 'Tampilkan seluruh data sekaligus' }
      ];
    }
  },
  methods: {
    saveSettings: async function () {
      this.savingSettings = true;
      try {
        await ZcpSettingsService.updateSettings({
          defaultPageSize: this.selectedPageSize,
          showCompletedInOperasional: Boolean(this.showCompletedOperasional)
        });
        this.$emit('settings-updated', {
          defaultPageSize: this.selectedPageSize,
          showCompletedInOperasional: Boolean(this.showCompletedOperasional)
        });
        this.$emit('notify', {
          type: 'success',
          message:
            'Default pagination tabel berhasil disimpan (' +
            (this.selectedPageSize === 'all' ? 'Semua data' : this.selectedPageSize + ' baris') +
            ').'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal menyimpan pengaturan.'
        });
      } finally {
        this.savingSettings = false;
      }
    },
    saveOperasionalSetting: async function () {
      var nextVal = Boolean(this.showCompletedOperasional);
      this.savingOperasionalSetting = true;
      try {
        await ZcpSettingsService.updateSettings({
          showCompletedInOperasional: nextVal
        });
        this.$emit('settings-updated', { showCompletedInOperasional: nextVal });
        this.$emit('notify', {
          type: 'success',
          message: nextVal
            ? 'Pesanan selesai sekarang ditampilkan di menu Operasional.'
            : 'Pesanan selesai sekarang disembunyikan di menu Operasional.'
        });
      } catch (err) {
        this.showCompletedOperasional = !nextVal;
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal menyimpan pengaturan tampilan Operasional.'
        });
      } finally {
        this.savingOperasionalSetting = false;
      }
    },
    saveProfileName: async function () {
      var clean = (this.superadminName || '').trim();
      if (!clean) {
        this.$emit('notify', {
          type: 'error',
          message: 'Nama tampilan Superadmin wajib diisi.'
        });
        return;
      }

      this.savingProfile = true;
      try {
        await ZcpUserService.saveOwnSuperadminProfile(this.userProfile.uid, {
          nama: clean,
          email: this.userProfile.email
        });
        this.$emit('profile-updated', clean);
        this.$emit('notify', {
          type: 'success',
          message: 'Nama tampilan Superadmin berhasil disimpan.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal menyimpan profil.'
        });
      } finally {
        this.savingProfile = false;
      }
    },
    resetDefaultGeminiUrl: function () {
      this.geminiApiUrl =
        (ZcpSettingsService && ZcpSettingsService.DEFAULT_GEMINI_URL) ||
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
    },
    saveAiConfig: async function () {
      var url = (this.geminiApiUrl || '').trim();
      var key = (this.geminiApiKey || '').trim();
      if (url && !/^https?:\/\//i.test(url)) {
        this.$emit('notify', {
          type: 'error',
          message: 'URL API Gemini harus diawali http:// atau https://.'
        });
        return;
      }
      this.savingAiConfig = true;
      try {
        var saved = await ZcpSettingsService.updateAiConfig({
          geminiApiUrl: url,
          geminiApiKey: key
        });
        this.geminiApiUrl = saved.geminiApiUrl;
        this.geminiApiKey = saved.geminiApiKey;
        this.$emit('ai-config-updated', saved);
        this.$emit('notify', {
          type: 'success',
          message: 'Konfigurasi API Gemini berhasil disimpan.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal menyimpan konfigurasi API Gemini.'
        });
      } finally {
        this.savingAiConfig = false;
      }
    },
    testAiConnection: async function () {
      this.testingGemini = true;
      this.geminiTestStatus = null;
      try {
        var reply = await ZcpAiService.testGeminiConnection({
          geminiApiUrl: (this.geminiApiUrl || '').trim(),
          geminiApiKey: (this.geminiApiKey || '').trim()
        });
        this.geminiTestStatus = {
          type: 'success',
          text: 'Koneksi berhasil! Respons Gemini: ' + reply
        };
        this.$emit('notify', {
          type: 'success',
          message: 'Koneksi ke API Gemini berhasil.'
        });
      } catch (err) {
        var msg = (err && err.message) || 'Koneksi ke API Gemini gagal.';
        this.geminiTestStatus = {
          type: 'error',
          text: msg
        };
        this.$emit('notify', {
          type: 'error',
          message: msg
        });
      } finally {
        this.testingGemini = false;
      }
    },
    formatDriveBytes: function (bytes) {
      var n = Number(bytes) || 0;
      if (n >= 1024 * 1024 * 1024) {
        return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
      }
      if (n >= 1024 * 1024) {
        return (n / (1024 * 1024)).toFixed(1) + ' MB';
      }
      if (n >= 1024) {
        return (n / 1024).toFixed(0) + ' KB';
      }
      return n + ' B';
    },
    buildDrivePayloadFromForm: function () {
      var extractFn =
        ZcpSettingsService && ZcpSettingsService.extractDriveFolderId;
      var rawFolder = (this.driveRootFolderId || '').trim();
      var defaultRoot =
        (ZcpSettingsService && ZcpSettingsService.DEFAULT_DRIVE_ROOT_FOLDER) ||
        'ZCP_STORE_FILES';
      return {
        clientId: (this.driveClientId || '').trim(),
        clientSecret: (this.driveClientSecret || '').trim(),
        refreshToken: (this.driveRefreshToken || '').trim(),
        accessToken: (this.driveAccessToken || '').trim(),
        rootFolderId: extractFn ? extractFn(rawFolder) : rawFolder,
        rootFolderName: (this.driveRootFolderName || '').trim() || defaultRoot
      };
    },
    saveDriveConfig: async function () {
      var payload = this.buildDrivePayloadFromForm();
      var hasAnyOAuth = Boolean(payload.clientId || payload.clientSecret || payload.refreshToken);
      var hasAllOAuth = Boolean(payload.clientId && payload.clientSecret && payload.refreshToken);

      if (hasAnyOAuth && !hasAllOAuth) {
        this.$emit('notify', {
          type: 'error',
          message:
            'Untuk mode otomatis permanen, lengkapi Client ID, Client Secret, dan Refresh Token sekaligus.'
        });
        return;
      }

      this.savingDriveConfig = true;
      try {
        var saved = await ZcpSettingsService.updateDriveConfig(payload);
        this.driveClientId = saved.clientId;
        this.driveClientSecret = saved.clientSecret;
        this.driveRefreshToken = saved.refreshToken;
        this.driveAccessToken = saved.accessToken;
        this.driveRootFolderId = saved.rootFolderId;
        this.driveRootFolderName = saved.rootFolderName;
        this.$emit('drive-config-updated', saved);
        this.$emit('notify', {
          type: 'success',
          message: 'Konfigurasi Google Drive API berhasil disimpan.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal menyimpan konfigurasi Google Drive API.'
        });
      } finally {
        this.savingDriveConfig = false;
      }
    },
    testDriveConnection: async function () {
      this.testingDrive = true;
      this.driveTestStatus = null;
      try {
        var payload = this.buildDrivePayloadFromForm();
        var res = await ZcpDriveService.testConnection(payload);
        var msg =
          'Terhubung ke ' +
          (res.email || res.displayName || 'Google Drive') +
          ' • Folder: ' +
          res.folderName +
          (res.limitBytes
            ? ' • Terpakai: ' +
              this.formatDriveBytes(res.usageBytes) +
              ' / ' +
              this.formatDriveBytes(res.limitBytes)
            : '') +
          (res.authMode === 'manual_token'
            ? ' (Access Token Manual)'
            : ' (Auto-Refresh OAuth)');
        this.driveTestStatus = {
          type: 'success',
          text: msg
        };
        this.$emit('notify', {
          type: 'success',
          message: 'Koneksi ke Google Drive API berhasil.'
        });
      } catch (err) {
        var errMsg = (err && err.message) || 'Koneksi ke Google Drive API gagal.';
        this.driveTestStatus = {
          type: 'error',
          text: errMsg
        };
        this.$emit('notify', {
          type: 'error',
          message: errMsg
        });
      } finally {
        this.testingDrive = false;
      }
    },
    buildShopeePayloadFromForm: function () {
      return {
        gasUrl: (this.shopeeGasUrl || '').trim(),
        apiSecret: (this.shopeeApiSecret || '').trim(),
        autoSyncEnabled: Boolean(this.shopeeAutoSyncEnabled),
        autoSyncIntervalSec: Number(this.shopeeAutoSyncIntervalSec) || 120,
        syncDaysBack: Number(this.shopeeSyncDaysBack) || 7,
        includeUnpaid: Boolean(this.shopeeIncludeUnpaid),
        autoSetDeadlineFromShipByDate: Boolean(this.shopeeAutoDeadline)
      };
    },
    saveShopeeConfig: async function () {
      var payload = this.buildShopeePayloadFromForm();
      if (payload.gasUrl && !/^https?:\/\//i.test(payload.gasUrl)) {
        this.$emit('notify', {
          type: 'error',
          message: 'URL Web App code.gs harus diawali http:// atau https://.'
        });
        return;
      }
      this.savingShopeeConfig = true;
      try {
        var saved = await ZcpSettingsService.updateShopeeConfig(payload);
        this.shopeeGasUrl = saved.gasUrl;
        this.shopeeApiSecret = saved.apiSecret;
        this.shopeeAutoSyncEnabled = saved.autoSyncEnabled;
        this.shopeeAutoSyncIntervalSec = saved.autoSyncIntervalSec;
        this.shopeeSyncDaysBack = saved.syncDaysBack;
        this.shopeeIncludeUnpaid = saved.includeUnpaid;
        this.shopeeAutoDeadline = saved.autoSetDeadlineFromShipByDate;
        this.$emit('shopee-config-updated', saved);
        this.$emit('notify', {
          type: 'success',
          message: 'Konfigurasi integrasi Shopee API berhasil disimpan.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal menyimpan konfigurasi Shopee API.'
        });
      } finally {
        this.savingShopeeConfig = false;
      }
    },
    checkShopeeConnection: async function () {
      this.checkingShopeeStatus = true;
      this.shopeeStatusBox = null;
      try {
        var cfg = this.buildShopeePayloadFromForm();
        var st = await ZcpShopeeGatewayService.checkStatus(cfg);
        var expLabel = st.expiresAt
          ? new Date(st.expiresAt).toLocaleString('id-ID')
          : '-';
        this.shopeeStatusBox = {
          type: st.authorized ? 'success' : 'error',
          title: st.authorized
            ? 'Shopee Terhubung (Shop ID: ' + st.shopId + ')'
            : 'Shopee Belum Diotorisasi',
          detail:
            'Partner API: ' +
            (st.configured ? 'Terisi' : 'Belum diisi di code.gs') +
            ' • Token Valid: ' +
            (st.isAccessTokenValid ? 'Ya (s/d ' + expLabel + ')' : 'Perlu Refresh') +
            ' • Service Account Firebase: ' +
            (st.firebaseConfigured ? 'Aktif (' + st.firebaseProjectId + ')' : 'Belum diisi di code.gs') +
            ' • Trigger 24/7: ' +
            (st.hasSyncTrigger ? 'Aktif (5 menit)' : 'Belum dipasang')
        };
      } catch (err) {
        this.shopeeStatusBox = {
          type: 'error',
          title: 'Gagal Menghubungi code.gs',
          detail: (err && err.message) || 'Periksa URL Web App code.gs.'
        };
      } finally {
        this.checkingShopeeStatus = false;
      }
    },
    refreshShopeeToken: async function () {
      this.checkingShopeeStatus = true;
      try {
        var cfg = this.buildShopeePayloadFromForm();
        await ZcpShopeeGatewayService.refreshToken(cfg);
        await this.checkShopeeConnection();
        this.$emit('notify', {
          type: 'success',
          message: 'Access Token Shopee berhasil diperbarui via code.gs.'
        });
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal refresh token Shopee.'
        });
      } finally {
        this.checkingShopeeStatus = false;
      }
    },
    openShopeeAuthUrl: async function () {
      this.checkingShopeeStatus = true;
      try {
        var cfg = this.buildShopeePayloadFromForm();
        var res = await ZcpShopeeGatewayService.getAuthUrl(cfg);
        if (res && res.authUrl) {
          window.open(res.authUrl, '_blank', 'noopener,noreferrer');
          this.$emit('notify', {
            type: 'info',
            message: 'Halaman otorisasi Shopee dibuka di tab baru.'
          });
        }
      } catch (err) {
        this.$emit('notify', {
          type: 'error',
          message: (err && err.message) || 'Gagal membuat URL otorisasi Shopee.'
        });
      } finally {
        this.checkingShopeeStatus = false;
      }
    },
    confirmDeleteAllPesanan: function () {
      if (this.deletingAllPesanan || this.deletingAllProduk) return;
      var self = this;
      this.$emit('request-confirm', {
        title: 'Hapus Semua Data Pesanan',
        message:
          'PERINGATAN: Seluruh data di koleksi Pesanan (manual & Shopee) akan dihapus permanen dari Firestore. Lanjutkan?',
        confirmText: 'Ya, Hapus Semua Pesanan',
        variant: 'danger',
        onConfirm: async function () {
          self.deletingAllPesanan = true;
          try {
            var res = await ZcpPesananService.deleteAllPesanan();
            self.$emit('pesanan-cleared');
            self.$emit('notify', {
              type: 'success',
              message:
                res.deletedCount > 0
                  ? 'Berhasil menghapus seluruh ' + res.deletedCount + ' data pesanan.'
                  : 'Data pesanan memang sudah kosong.'
            });
          } finally {
            self.deletingAllPesanan = false;
          }
        }
      });
    },
    confirmDeleteAllProduk: function () {
      if (this.deletingAllProduk || this.deletingAllPesanan) return;
      var self = this;
      this.$emit('request-confirm', {
        title: 'Hapus Semua Data Master Produk',
        message:
          'PERINGATAN: Seluruh data Master Produk beserta template sisi & variannya akan dihapus permanen dari Firestore. Pesanan lama tetap aman. Lanjutkan?',
        confirmText: 'Ya, Hapus Semua Produk',
        variant: 'danger',
        onConfirm: async function () {
          self.deletingAllProduk = true;
          try {
            var res = await ZcpMasterService.deleteAllProduk();
            self.$emit('produk-cleared');
            self.$emit('notify', {
              type: 'success',
              message:
                res.deletedCount > 0
                  ? 'Berhasil menghapus seluruh ' + res.deletedCount + ' data master produk.'
                  : 'Data master produk memang sudah kosong.'
            });
          } finally {
            self.deletingAllProduk = false;
          }
        }
      });
    }
  }
};
</script>
