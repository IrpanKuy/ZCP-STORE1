/**
 * Helper Murni (Pure Functions) untuk Pencocokan 4-Tier Master Produk/Template Sisi
 * serta Kalkulasi Rincian Potongan & Profit Shopee.
 * Tidak bergantung pada Firebase SDK agar mudah diuji unit secara langsung.
 */

export function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[/\-_|.,()+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanMasterName(str, maxLen) {
  var limit = maxLen || 150;
  var clean = String(str || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length > limit) {
    clean = clean.slice(0, limit).trim();
  }
  return clean;
}

export function uniqueStrings(arr) {
  var out = [];
  var seen = {};
  (Array.isArray(arr) ? arr : []).forEach(function (v) {
    var s = String(v || '').trim();
    if (!s) return;
    var k = s.toLowerCase();
    if (!seen[k]) {
      seen[k] = true;
      out.push(s);
    }
  });
  return out;
}

export function extractRawModelSegments(modelName) {
  var raw = cleanMasterName(modelName, 150);
  if (!raw) return [];
  return raw
    .split(/[,;|]/)
    .map(function (p) {
      return p.replace(/\s+/g, ' ').trim();
    })
    .filter(Boolean);
}

export function buildItemTierValues(tpl, rawModelName) {
  if (tpl && Array.isArray(tpl.tierValues) && tpl.tierValues.length > 0) {
    return tpl.tierValues
      .map(function (v) {
        return String(v || '').trim();
      })
      .filter(Boolean);
  }
  return extractRawModelSegments(rawModelName);
}

export function buildItemVariantAttributes(tpl, prod, rawModelName) {
  var out = {};
  if (
    tpl &&
    tpl.variantAttributes &&
    typeof tpl.variantAttributes === 'object' &&
    !Array.isArray(tpl.variantAttributes)
  ) {
    Object.keys(tpl.variantAttributes).forEach(function (k) {
      var ck = String(k || '').trim();
      var cv = String(tpl.variantAttributes[k] || '').trim();
      if (ck && cv) out[ck] = cv;
    });
    if (Object.keys(out).length > 0) return out;
  }

  var groups = prod && Array.isArray(prod.variantGroups) ? prod.variantGroups : [];
  if (groups.length > 0) {
    var segs = buildItemTierValues(tpl, rawModelName);
    var limit = Math.min(groups.length, segs.length);
    for (var i = 0; i < limit; i++) {
      var gName = String((groups[i] && (groups[i].name || groups[i].namaGroup)) || '').trim();
      var sVal = String(segs[i] || '').trim();
      if (gName && sVal) {
        out[gName] = sVal;
      }
    }
  }
  return out;
}

export function splitShopeeVariantSegments(modelName) {
  var raw = cleanMasterName(modelName, 150);
  if (!raw) return [];
  var parts = raw
    .split(/[,;|]/)
    .map(function (p) {
      return p.replace(/\s+/g, ' ').trim();
    })
    .filter(Boolean);

  var priorityRegex =
    /\b(sisi|logo|depan|belakang|lengan|polos|a3|a4|a5|a6|dada|punggung|full|design|desain|cetak|sablon|custom|gambar)\b/i;
  var prioritySegs = [];
  var otherSegs = [];
  for (var i = 0; i < parts.length; i++) {
    if (priorityRegex.test(parts[i])) {
      prioritySegs.push(parts[i]);
    } else {
      otherSegs.push(parts[i]);
    }
  }

  var candidates = [];
  var seen = {};
  function pushCand(val) {
    var k = normalizeText(val);
    if (k && !seen[k]) {
      seen[k] = true;
      candidates.push(val);
    }
  }
  prioritySegs.forEach(pushCand);
  pushCand(raw);
  otherSegs.forEach(pushCand);
  return candidates;
}

export function inferSidesFromVariantName(variantName) {
  var clean = cleanMasterName(variantName, 150);
  if (!clean) return ['Sisi 1'];

  var sisiNumMatch = clean.match(/(\d+)\s*sisi/i);
  if (sisiNumMatch) {
    var count = parseInt(sisiNumMatch[1], 10);
    if (count >= 1 && count <= 20) {
      var numSides = [];
      for (var i = 1; i <= count; i++) {
        numSides.push('Sisi ' + i);
      }
      return numSides;
    }
  }

  var lower = normalizeText(clean);
  var dirDefs = [
    ['depan kanan', 'Depan Kanan'],
    ['depan kiri', 'Depan Kiri'],
    ['depan', 'Depan'],
    ['belakang', 'Belakang'],
    ['lengan kanan', 'Lengan Kanan'],
    ['lengan kiri', 'Lengan Kiri'],
    ['dada kanan', 'Dada Kanan'],
    ['dada kiri', 'Dada Kiri'],
    ['dada', 'Dada'],
    ['punggung', 'Punggung']
  ];
  var matchedDirs = [];
  var coveredWords = {};
  for (var d = 0; d < dirDefs.length; d++) {
    var kw = dirDefs[d][0];
    if (lower.indexOf(kw) !== -1) {
      if (kw === 'depan' && (coveredWords['depan kanan'] || coveredWords['depan kiri'])) continue;
      if (kw === 'dada' && (coveredWords['dada kanan'] || coveredWords['dada kiri'])) continue;
      coveredWords[kw] = true;
      matchedDirs.push(dirDefs[d][1]);
    }
  }
  if (
    matchedDirs.length > 0 &&
    (matchedDirs.length > 1 ||
      lower.indexOf('+') !== -1 ||
      lower.indexOf('&') !== -1 ||
      /\bdan\b/.test(lower))
  ) {
    return matchedDirs;
  }

  if (clean.indexOf('+') !== -1) {
    var plusParts = clean.split('+');
    var expanded = [];
    var seenExp = {};
    for (var p = 0; p < plusParts.length; p++) {
      var part = plusParts[p].replace(/\s+/g, ' ').trim();
      if (!part) continue;
      var cntMatch = part.match(/^(\d+)\s+(.+)$/);
      if (cntMatch) {
        var n = parseInt(cntMatch[1], 10);
        var label = cleanMasterName(cntMatch[2], 60);
        if (n >= 2 && n <= 10 && label) {
          for (var c = 1; c <= n; c++) {
            var itemLabel = label + ' ' + c;
            if (!seenExp[itemLabel.toLowerCase()]) {
              seenExp[itemLabel.toLowerCase()] = true;
              expanded.push(itemLabel);
            }
          }
          continue;
        }
      }
      if (!seenExp[part.toLowerCase()]) {
        seenExp[part.toLowerCase()] = true;
        expanded.push(cleanMasterName(part, 80));
      }
    }
    if (expanded.length) return expanded.slice(0, 20);
  }

  return [clean];
}

export function mapShopeeStatusLabel(code) {
  var c = String(code || '').toUpperCase().trim();
  var map = {
    UNPAID: 'Belum Bayar',
    READY_TO_SHIP: 'Pesanan Belum Diproses',
    PROCESSED: 'Telah Diproses',
    RETRY_SHIP: 'Perlu Kirim Ulang',
    SHIPPED: 'Dikirim',
    TO_CONFIRM_RECEIVE: 'Menunggu Konfirmasi',
    COMPLETED: 'Selesai',
    IN_CANCEL: 'Pengajuan Batal',
    CANCELLED: 'Dibatalkan',
    TO_RETURN: 'Pengembalian'
  };
  return map[c] || c || 'Shopee';
}

export function normalizeExpedisiAlias(carrier) {
  var raw = cleanMasterName(carrier, 120);
  if (!raw) return 'Shopee Express';
  var low = normalizeText(raw);
  if (
    low.indexOf('spx') !== -1 ||
    low.indexOf('shopee xpress') !== -1 ||
    low.indexOf('shopee express') !== -1
  ) {
    return 'SPX Express';
  }
  if (low.indexOf('j t') !== -1 || low.indexOf('j&t') !== -1 || low.indexOf('jnt') !== -1) {
    return 'J&T Express';
  }
  if (low.indexOf('jne') !== -1) return 'JNE';
  if (low.indexOf('sicepat') !== -1) return 'SiCepat';
  if (low.indexOf('anteraja') !== -1) return 'AnterAja';
  if (low.indexOf('id express') !== -1 || low === 'ide') return 'ID Express';
  if (low.indexOf('ninja') !== -1) return 'Ninja Xpress';
  if (low.indexOf('gosend') !== -1 || low.indexOf('go send') !== -1) return 'GoSend';
  if (low.indexOf('grab') !== -1) return 'GrabExpress';
  if (low.indexOf('pos ') !== -1 || low === 'pos') return 'Pos Indonesia';
  return raw;
}

export function normalizeImageUrl(rawUrl) {
  var s = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!s) return '';
  if (
    s.indexOf('http://') === 0 &&
    (s.indexOf('shopee') !== -1 || s.indexOf('susercontent') !== -1)
  ) {
    return 'https://' + s.slice(7);
  }
  return s;
}

export function extractOptionImageUrl(item) {
  if (!item || typeof item !== 'object') return '';
  if (typeof item.imageUrl === 'string' && item.imageUrl.trim()) {
    return normalizeImageUrl(item.imageUrl);
  }
  if (typeof item.image_url === 'string' && item.image_url.trim()) {
    return normalizeImageUrl(item.image_url);
  }
  if (item.image && typeof item.image === 'object') {
    if (typeof item.image.image_url === 'string' && item.image.image_url.trim()) {
      return normalizeImageUrl(item.image.image_url);
    }
    if (typeof item.image.image_id === 'string' && item.image.image_id.trim()) {
      return 'https://cf.shopee.co.id/file/' + item.image.image_id.trim();
    }
  }
  if (typeof item.image_id === 'string' && item.image_id.trim()) {
    return 'https://cf.shopee.co.id/file/' + item.image_id.trim();
  }
  return '';
}

/**
 * Normalisasi struktur pohon variantGroups:
 * [{ id, name, denganSisi (MAX 1 group true!), options: [{ label, imageUrl, sisiList }] }]
 */
export function normalizeVariantGroups(rawGroups) {
  if (!Array.isArray(rawGroups)) return [];
  var seenGroup = {};
  var seenId = {};
  var out = [];
  var foundActiveSisiGroup = false;

  for (var i = 0; i < rawGroups.length; i++) {
    var g = rawGroups[i] || {};
    var name = String(g.name || g.namaGroup || g.variation_name || '').trim();
    if (!name) continue;
    var key = name.toLowerCase();
    if (seenGroup[key]) continue;

    var rawOpts = Array.isArray(g.options)
      ? g.options
      : Array.isArray(g.option_list)
        ? g.option_list
        : Array.isArray(g.variation_option_list)
          ? g.variation_option_list
          : typeof g.optionsText === 'string'
            ? g.optionsText.split(',')
            : [];

    var wantDenganSisi = Boolean(g.denganSisi);
    var groupDenganSisi = wantDenganSisi && !foundActiveSisiGroup;

    var seenOpt = {};
    var opts = [];
    for (var j = 0; j < rawOpts.length; j++) {
      var item = rawOpts[j];
      var label = '';
      var imageUrl = '';
      var sisiList = [];
      if (typeof item === 'string') {
        label = item.trim();
      } else if (item && typeof item === 'object') {
        label = String(
          item.label || item.option || item.variation_option_name || item.name || ''
        ).trim();
        imageUrl = extractOptionImageUrl(item);
        sisiList = groupDenganSisi ? uniqueStrings(item.sisiList) : [];
      }
      if (!label) continue;
      var optKey = label.toLowerCase();
      if (seenOpt[optKey] !== undefined) {
        var existingOpt = opts[seenOpt[optKey]];
        if (!existingOpt.imageUrl && imageUrl) {
          existingOpt.imageUrl = imageUrl;
        }
        if (groupDenganSisi && sisiList.length) {
          existingOpt.sisiList = uniqueStrings((existingOpt.sisiList || []).concat(sisiList));
        }
        continue;
      }
      seenOpt[optKey] = opts.length;
      opts.push({
        label: label,
        imageUrl: imageUrl,
        sisiList: groupDenganSisi ? sisiList : []
      });
    }

    if (!opts.length) continue;

    seenGroup[key] = true;
    if (groupDenganSisi) {
      foundActiveSisiGroup = true;
    }

    var rawId = String(g.id || '').trim() || 'vg_' + (out.length + 1);
    var finalId = rawId;
    var idSuffix = 2;
    while (seenId[finalId]) {
      finalId = rawId + '_' + idSuffix;
      idSuffix += 1;
    }
    seenId[finalId] = true;

    out.push({
      id: finalId,
      name: name,
      denganSisi: groupDenganSisi,
      options: opts
    });
  }
  return out;
}

export function getActiveSisiVariantGroup(variantGroups) {
  var groups = Array.isArray(variantGroups) ? variantGroups : [];
  for (var i = 0; i < groups.length; i++) {
    if (groups[i] && groups[i].denganSisi === true) {
      return { group: groups[i], index: i };
    }
  }
  return null;
}

function getAttrValueByGroupName(attrs, groupName) {
  if (!attrs || typeof attrs !== 'object' || Array.isArray(attrs)) return '';
  if (typeof attrs[groupName] === 'string' && attrs[groupName].trim()) {
    return attrs[groupName].trim();
  }
  var normTarget = normalizeText(groupName);
  if (!normTarget) return '';
  var keys = Object.keys(attrs);
  for (var i = 0; i < keys.length; i++) {
    if (normalizeText(keys[i]) === normTarget) {
      var val = String(attrs[keys[i]] || '').trim();
      if (val) return val;
    }
  }
  return '';
}

export function matchOptionInVariantGroup(candidateValue, options) {
  var normVal = normalizeText(candidateValue);
  if (!normVal || !Array.isArray(options) || !options.length) return null;

  // Pass 1: exact normalized match
  for (var i = 0; i < options.length; i++) {
    var opt = options[i];
    if (!opt || !opt.label) continue;
    if (normalizeText(opt.label) === normVal) {
      return opt;
    }
  }

  // Pass 2: longest substring match
  var bestOpt = null;
  var bestScore = 0;
  for (var j = 0; j < options.length; j++) {
    var opt2 = options[j];
    if (!opt2 || !opt2.label) continue;
    var normOpt = normalizeText(opt2.label);
    if (normOpt.length < 2) continue;
    if (normVal.indexOf(normOpt) !== -1 || normOpt.indexOf(normVal) !== -1) {
      var score = Math.min(normVal.length, normOpt.length);
      if (score > bestScore) {
        bestScore = score;
        bestOpt = opt2;
      }
    }
  }
  return bestOpt;
}

export function matchOptionFromSegments(segments, options) {
  var segs = Array.isArray(segments) ? segments : [];
  var opts = Array.isArray(options) ? options : [];
  if (!segs.length || !opts.length) return null;

  // Pass 1: exact normalized match on any segment
  for (var i = 0; i < segs.length; i++) {
    var normSeg = normalizeText(segs[i]);
    if (!normSeg) continue;
    for (var j = 0; j < opts.length; j++) {
      if (opts[j] && normalizeText(opts[j].label) === normSeg) {
        return opts[j];
      }
    }
  }

  // Pass 2: longest substring match across all segments
  var bestOpt = null;
  var bestScore = 0;
  for (var s = 0; s < segs.length; s++) {
    var ns = normalizeText(segs[s]);
    if (ns.length < 2) continue;
    for (var k = 0; k < opts.length; k++) {
      var opt = opts[k];
      if (!opt || !opt.label) continue;
      var no = normalizeText(opt.label);
      if (no.length < 2) continue;
      if (ns.indexOf(no) !== -1 || no.indexOf(ns) !== -1) {
        var score = Math.min(ns.length, no.length);
        if (score > bestScore) {
          bestScore = score;
          bestOpt = opt;
        }
      }
    }
  }
  return bestOpt;
}

export function resolveOptionFromVariantGroup(target, group, groupIndex) {
  if (!target || typeof target !== 'object' || !group || !Array.isArray(group.options)) {
    return null;
  }
  var opts = group.options;

  // a) variantAttributes[group.name]
  var attrVal = getAttrValueByGroupName(target.variantAttributes, group.name);
  if (attrVal) {
    var byAttr = matchOptionInVariantGroup(attrVal, opts);
    if (byAttr) return byAttr;
  }

  // b) tierValues[groupIndex]
  if (
    typeof groupIndex === 'number' &&
    groupIndex >= 0 &&
    Array.isArray(target.tierValues) &&
    target.tierValues[groupIndex]
  ) {
    var byTier = matchOptionInVariantGroup(target.tierValues[groupIndex], opts);
    if (byTier) return byTier;
  }

  // c) segments from shopeeModelName / namaTemplateSisi / namaTemplate
  var rawSources = [target.shopeeModelName, target.namaTemplateSisi, target.namaTemplate];
  var segCandidates = [];
  var seenSeg = {};
  for (var r = 0; r < rawSources.length; r++) {
    var src = String(rawSources[r] || '').trim();
    if (!src) continue;
    var parts = extractRawModelSegments(src);
    for (var p = 0; p < parts.length; p++) {
      var pk = normalizeText(parts[p]);
      if (pk && !seenSeg[pk]) {
        seenSeg[pk] = true;
        segCandidates.push(parts[p]);
      }
    }
    var fullKey = normalizeText(src);
    if (fullKey && !seenSeg[fullKey]) {
      seenSeg[fullKey] = true;
      segCandidates.push(src);
    }
  }

  if (segCandidates.length) {
    return matchOptionFromSegments(segCandidates, opts);
  }
  return null;
}

function findLinkedMasterProdukForOrderItem(orderItem, produkList) {
  if (!orderItem || !Array.isArray(produkList) || !produkList.length) return null;

  var prodId = String(orderItem.produkId || '').trim();
  if (prodId) {
    for (var i = 0; i < produkList.length; i++) {
      if (produkList[i] && String(produkList[i].id || '').trim() === prodId) {
        return produkList[i];
      }
    }
  }

  var shopeeItemId = String(orderItem.shopeeItemId || '').trim();
  if (shopeeItemId) {
    for (var j = 0; j < produkList.length; j++) {
      var ids = produkList[j] && Array.isArray(produkList[j].shopeeItemIds)
        ? produkList[j].shopeeItemIds
        : [];
      for (var k = 0; k < ids.length; k++) {
        if (String(ids[k] || '').trim() === shopeeItemId) {
          return produkList[j];
        }
      }
    }
  }

  var normName = normalizeText(orderItem.namaProduk);
  if (normName) {
    for (var m = 0; m < produkList.length; m++) {
      if (produkList[m] && normalizeText(produkList[m].namaProduk) === normName) {
        return produkList[m];
      }
    }
  }

  return null;
}

function findMatchingTemplateOnProduk(orderItem, prod) {
  if (!orderItem || !prod || !Array.isArray(prod.templateSisi) || !prod.templateSisi.length) {
    return null;
  }
  var tpls = prod.templateSisi;
  var modelId = String(orderItem.shopeeModelId || '').trim();
  if (modelId && modelId !== '0') {
    for (var i = 0; i < tpls.length; i++) {
      var mIds = Array.isArray(tpls[i] && tpls[i].shopeeModelIds) ? tpls[i].shopeeModelIds : [];
      for (var k = 0; k < mIds.length; k++) {
        if (String(mIds[k] || '').trim() === modelId) return tpls[i];
      }
    }
  }

  var tplId = String(orderItem.templateSisiId || '').trim();
  if (tplId) {
    for (var j = 0; j < tpls.length; j++) {
      if (tpls[j] && String(tpls[j].id || '').trim() === tplId) return tpls[j];
    }
  }

  var normModel = normalizeText(orderItem.shopeeModelName);
  if (normModel) {
    for (var a = 0; a < tpls.length; a++) {
      if (tpls[a] && normalizeText(tpls[a].namaTemplate) === normModel) return tpls[a];
    }
  }

  var normTplName = normalizeText(orderItem.namaTemplateSisi);
  if (normTplName) {
    for (var b = 0; b < tpls.length; b++) {
      if (tpls[b] && normalizeText(tpls[b].namaTemplate) === normTplName) return tpls[b];
    }
  }

  return null;
}

/**
 * Resolusi sisi sablon otoritatif dari Master Produk terkait (Req #5).
 * Memprioritaskan group variantGroups PERTAMA dengan denganSisi === true.
 */
export function resolveOrderItemSidesFromMaster(orderItem, produkList) {
  if (!orderItem || typeof orderItem !== 'object') return [];
  var fallbackSides = uniqueStrings(orderItem.namaSisi);

  if (!Array.isArray(produkList) || !produkList.length) {
    return fallbackSides;
  }

  var prod = findLinkedMasterProdukForOrderItem(orderItem, produkList);
  if (!prod) {
    return fallbackSides;
  }

  var groups = normalizeVariantGroups(prod.variantGroups);
  if (groups.length > 0) {
    var activeInfo = getActiveSisiVariantGroup(groups);
    if (!activeInfo) {
      // Produk memiliki variantGroups tetapi TIDAK ADA group dengan denganSisi === true => Tanpa Sisi
      return [];
    }

    var activeGroup = activeInfo.group;
    var gIdx = activeInfo.index;

    // a) & b) variantAttributes[activeGroup.name] atau tierValues[gIdx]
    var attrVal = getAttrValueByGroupName(orderItem.variantAttributes, activeGroup.name);
    if (attrVal) {
      var optByAttr = matchOptionInVariantGroup(attrVal, activeGroup.options);
      if (optByAttr) return uniqueStrings(optByAttr.sisiList);
    }

    if (Array.isArray(orderItem.tierValues) && orderItem.tierValues[gIdx]) {
      var optByTier = matchOptionInVariantGroup(orderItem.tierValues[gIdx], activeGroup.options);
      if (optByTier) return uniqueStrings(optByTier.sisiList);
    }

    // c) Cocokkan via prod.templateSisi untuk mendapat variantAttributes / tierValues
    var matchedTpl = findMatchingTemplateOnProduk(orderItem, prod);
    if (matchedTpl) {
      var optByTpl = resolveOptionFromVariantGroup(matchedTpl, activeGroup, gIdx);
      if (optByTpl) return uniqueStrings(optByTpl.sisiList);
    }

    // d) Split shopeeModelName / namaTemplateSisi segments dan cocokkan dengan activeGroup.options
    var optBySegs = resolveOptionFromVariantGroup(
      {
        shopeeModelName: orderItem.shopeeModelName,
        namaTemplateSisi: orderItem.namaTemplateSisi
      },
      activeGroup,
      gIdx
    );
    if (optBySegs) return uniqueStrings(optBySegs.sisiList);

    // Fallback jika belum ketemu option tertentu
    if (matchedTpl && Array.isArray(matchedTpl.sisiList) && matchedTpl.sisiList.length) {
      return uniqueStrings(matchedTpl.sisiList);
    }
    return fallbackSides;
  }

  // Produk legacy tanpa variantGroups
  if (prod.denganSisi === false) {
    return [];
  }
  if (fallbackSides.length > 0) {
    return fallbackSides;
  }
  var legacyTpl = findMatchingTemplateOnProduk(orderItem, prod);
  if (legacyTpl && legacyTpl.denganSisi !== false && Array.isArray(legacyTpl.sisiList)) {
    return uniqueStrings(legacyTpl.sisiList);
  }
  return fallbackSides;
}

var SHOPEE_SHIPPED_OR_CLOSED_CODES = {
  SHIPPED: true,
  TO_CONFIRM_RECEIVE: true,
  COMPLETED: true,
  CANCELLED: true,
  IN_CANCEL: true,
  TO_RETURN: true
};

var SHOPEE_SHIPPED_OR_CLOSED_LABELS = {
  dikirim: true,
  'menunggu konfirmasi': true,
  selesai: true,
  dibatalkan: true,
  'pengajuan batal': true,
  pengembalian: true
};

/**
 * Mengembalikan true jika pesanan Shopee sudah berstatus dikirim / selesai / dibatalkan / pengembalian (Req #2).
 */
export function isShopeeOrderShippedOrClosed(order) {
  if (!order || typeof order !== 'object') return false;
  var statusCode = String(order.shopeeOrderStatus || '').toUpperCase().trim();
  if (statusCode && SHOPEE_SHIPPED_OR_CLOSED_CODES[statusCode]) {
    return true;
  }
  var statusLabel = String(order.namaStatusShopee || '').toLowerCase().trim();
  if (statusLabel && SHOPEE_SHIPPED_OR_CLOSED_LABELS[statusLabel]) {
    return true;
  }
  return false;
}

export function normalizeTemplatesForMatching(produk) {
  var rawTpls = Array.isArray(produk && produk.templateSisi) ? produk.templateSisi : [];
  var variantGroups = normalizeVariantGroups(produk && produk.variantGroups);
  var activeSisiInfo = getActiveSisiVariantGroup(variantGroups);
  var productDenganSisi =
    variantGroups.length > 0
      ? Boolean(activeSisiInfo)
      : produk && typeof produk.denganSisi === 'boolean'
        ? produk.denganSisi
        : true;

  var out = [];
  for (var i = 0; i < rawTpls.length; i++) {
    var t = rawTpls[i] || {};
    var name = cleanMasterName(t.namaTemplate, 120);
    if (!name) continue;
    var tplDenganSisi = false;
    var sides = [];
    if (variantGroups.length > 0) {
      if (activeSisiInfo) {
        var matchedOpt = resolveOptionFromVariantGroup(
          {
            variantAttributes: t.variantAttributes,
            tierValues: t.tierValues,
            namaTemplate: name
          },
          activeSisiInfo.group,
          activeSisiInfo.index
        );
        if (matchedOpt) {
          sides = uniqueStrings(matchedOpt.sisiList);
          tplDenganSisi = sides.length > 0;
        } else {
          tplDenganSisi = typeof t.denganSisi === 'boolean' ? t.denganSisi : true;
          sides = tplDenganSisi ? uniqueStrings(t.sisiList) : [];
          tplDenganSisi = sides.length > 0;
        }
      } else {
        tplDenganSisi = false;
        sides = [];
      }
    } else {
      tplDenganSisi = !productDenganSisi
        ? false
        : typeof t.denganSisi === 'boolean'
          ? t.denganSisi
          : true;
      sides = tplDenganSisi ? uniqueStrings(t.sisiList) : [];
      if (tplDenganSisi && !sides.length) continue;
    }
    out.push({
      id: String(t.id || '').trim() || 'tpl_' + (i + 1),
      namaTemplate: name,
      denganSisi: tplDenganSisi,
      sisiList: sides,
      imageUrl: typeof t.imageUrl === 'string' ? t.imageUrl.trim() : '',
      variantAttributes:
        t.variantAttributes && typeof t.variantAttributes === 'object' && !Array.isArray(t.variantAttributes)
          ? t.variantAttributes
          : {},
      tierValues: Array.isArray(t.tierValues)
        ? t.tierValues
            .map(function (v) {
              return String(v || '').trim();
            })
            .filter(Boolean)
        : uniqueStrings(t.tierValues),
      modelSku: String(t.modelSku || '').trim(),
      price:
        t.price !== undefined && t.price !== null && t.price !== ''
          ? Math.max(0, Math.round(Number(t.price) || 0))
          : 0,
      stock:
        t.stock !== undefined && t.stock !== null && t.stock !== ''
          ? Math.max(0, Math.round(Number(t.stock) || 0))
          : 0,
      hppPerPcs:
        t.hppPerPcs !== undefined && t.hppPerPcs !== null && t.hppPerPcs !== ''
          ? Math.max(0, Math.round(Number(t.hppPerPcs) || 0))
          : null,
      shopeeModelIds: uniqueStrings(t.shopeeModelIds),
      shopeeKeywords: uniqueStrings(t.shopeeKeywords),
      autoCreatedFromShopee: Boolean(t.autoCreatedFromShopee)
    });
  }
  if (!out.length && productDenganSisi && !variantGroups.length) {
    var fallbackSides = uniqueStrings(produk && produk.namaSisi);
    if (fallbackSides.length) {
      out.push({
        id: 'tpl_legacy',
        namaTemplate: 'Default',
        denganSisi: true,
        sisiList: fallbackSides,
        imageUrl: '',
        variantAttributes: {},
        tierValues: [],
        modelSku: '',
        price: 0,
        stock: 0,
        hppPerPcs: null,
        shopeeModelIds: [],
        shopeeKeywords: [],
        autoCreatedFromShopee: false
      });
    }
  }
  return out;
}

export function matchMasterProduk(item, produkList) {
  var list = Array.isArray(produkList) ? produkList : [];
  var itemId = item && item.item_id ? String(item.item_id).trim() : '';
  var normTitle = normalizeText(item && item.item_name);

  if (itemId) {
    for (var i = 0; i < list.length; i++) {
      var ids = Array.isArray(list[i].shopeeItemIds) ? list[i].shopeeItemIds : [];
      for (var k = 0; k < ids.length; k++) {
        if (String(ids[k]).trim() === itemId) return list[i];
      }
    }
  }

  if (normTitle) {
    for (var j = 0; j < list.length; j++) {
      if (normalizeText(list[j].namaProduk) === normTitle) {
        return list[j];
      }
    }

    var bestProd = null;
    var bestScore = 0;
    for (var m = 0; m < list.length; m++) {
      var p = list[m];
      var candidates = [p.namaProduk].concat(
        Array.isArray(p.shopeeKeywords) ? p.shopeeKeywords : []
      );
      for (var c = 0; c < candidates.length; c++) {
        var normCand = normalizeText(candidates[c]);
        if (normCand.length < 3) continue;
        if (normTitle.indexOf(normCand) !== -1 || normCand.indexOf(normTitle) !== -1) {
          var score = normCand.length;
          if (score > bestScore) {
            bestScore = score;
            bestProd = p;
          }
        }
      }
    }
    if (bestProd) return bestProd;
  }

  return null;
}

export function matchTemplateSisi(produk, item) {
  var templates = normalizeTemplatesForMatching(produk);
  var modelId =
    item && item.model_id && Number(item.model_id) > 0
      ? String(item.model_id).trim()
      : '';
  var rawModel = cleanMasterName(item && item.model_name, 150);
  var segments = splitShopeeVariantSegments(rawModel);
  if (!segments.length) segments = ['Standar'];

  if (modelId) {
    for (var i = 0; i < templates.length; i++) {
      var mIds = templates[i].shopeeModelIds || [];
      for (var k = 0; k < mIds.length; k++) {
        if (String(mIds[k]).trim() === modelId) return templates[i];
      }
    }
  }

  // Exact full model name match before individual segments (prevents collapsing "1 LOGO ATAS, XL" to "1 LOGO ATAS, S")
  var normRawModel = normalizeText(rawModel);
  if (normRawModel) {
    for (var f = 0; f < templates.length; f++) {
      if (normalizeText(templates[f].namaTemplate) === normRawModel) {
        return templates[f];
      }
    }
  }

  for (var s = 0; s < segments.length; s++) {
    var normSeg = normalizeText(segments[s]);
    if (!normSeg) continue;
    for (var j = 0; j < templates.length; j++) {
      if (normalizeText(templates[j].namaTemplate) === normSeg) {
        return templates[j];
      }
    }
  }

  var bestTpl = null;
  var bestScore = 0;
  var normFull = normalizeText(rawModel);
  var sideNumMatch = normFull.match(/\b(\d+)\s*sisi\b/);
  var targetSideNum = sideNumMatch ? parseInt(sideNumMatch[1], 10) : 0;

  for (var t = 0; t < templates.length; t++) {
    var tpl = templates[t];
    var keys = [tpl.namaTemplate].concat(tpl.shopeeKeywords || []);
    for (var x = 0; x < keys.length; x++) {
      var nk = normalizeText(keys[x]);
      if (nk.length < 2) continue;
      for (var y = 0; y < segments.length; y++) {
        var ns = normalizeText(segments[y]);
        if (!ns) continue;
        if (ns.indexOf(nk) !== -1 || nk.indexOf(ns) !== -1) {
          var score = Math.min(ns.length, nk.length) + 10;
          if (score > bestScore) {
            bestScore = score;
            bestTpl = tpl;
          }
        }
      }
    }
    if (!bestTpl && targetSideNum > 0 && tpl.sisiList && tpl.sisiList.length === targetSideNum) {
      bestTpl = tpl;
      bestScore = 5;
    }
  }

  return bestTpl;
}

export function calculateShopeeFinancialAndProfit(
  order,
  escrowRaw,
  resolvedItems,
  existingBiayaTambahan
) {
  var status = String((order && order.order_status) || '').toUpperCase();
  var biayaTambahan = Math.max(0, Math.round(Number(existingBiayaTambahan) || 0));

  if (status === 'CANCELLED') {
    return {
      shopeeFinancial: {
        currency: String((order && order.currency) || 'IDR'),
        escrowStatus: 'cancelled',
        grossSales: 0,
        originalPrice: 0,
        sellerDiscount: 0,
        voucherFromSeller: 0,
        commissionFee: 0,
        serviceFee: 0,
        sellerTransactionFee: 0,
        orderProcessingFee: 0,
        amsCommissionFee: 0,
        shippingAdjustment: 0,
        otherShopeeFees: 0,
        totalShopeeDeductions: 0,
        escrowAmount: 0
      },
      profitSummary: {
        pendapatanBersihShopee: 0,
        totalHpp: 0,
        biayaTambahan: 0,
        totalProfit: 0,
        marginPercent: 0,
        hasMissingHpp: false
      }
    };
  }

  var items = Array.isArray(resolvedItems) ? resolvedItems : [];
  var totalHpp = 0;
  var hasMissingHpp = false;
  for (var i = 0; i < items.length; i++) {
    var it = items[i] || {};
    var qty = Math.max(0, Number(it.jumlahProduk) || 0);
    var hpp = Math.max(0, Number(it.hppPerPcs) || 0);
    if (hpp <= 0) hasMissingHpp = true;
    totalHpp += qty * hpp;
  }
  totalHpp = Math.round(totalHpp);

  var inc = escrowRaw && escrowRaw.order_income ? escrowRaw.order_income : null;
  var totalOrderAmount = Number((order && order.total_amount) || 0);

  var shopeeFinancial;
  if (!inc) {
    shopeeFinancial = {
      currency: String((order && order.currency) || 'IDR'),
      escrowStatus: 'unavailable',
      grossSales: Math.round(totalOrderAmount),
      originalPrice: Math.round(totalOrderAmount),
      sellerDiscount: 0,
      voucherFromSeller: 0,
      commissionFee: 0,
      serviceFee: 0,
      sellerTransactionFee: 0,
      orderProcessingFee: 0,
      amsCommissionFee: 0,
      shippingAdjustment: 0,
      otherShopeeFees: 0,
      totalShopeeDeductions: 0,
      escrowAmount: Math.round(totalOrderAmount)
    };
  } else {
    var originalPrice = Math.round(
      Number(inc.original_price || inc.cost_of_goods_sold || totalOrderAmount || 0)
    );
    var sellerDiscount = Math.round(Math.abs(Number(inc.seller_discount || 0)));
    var grossSales = Math.round(
      Number(
        inc.cost_of_goods_sold !== undefined && inc.cost_of_goods_sold !== null
          ? inc.cost_of_goods_sold
          : originalPrice - sellerDiscount || totalOrderAmount || 0
      )
    );
    var voucherFromSeller = Math.round(Math.abs(Number(inc.voucher_from_seller || 0)));
    var commissionFee = Math.round(Math.abs(Number(inc.commission_fee || 0)));
    var serviceFee = Math.round(Math.abs(Number(inc.service_fee || 0)));
    var sellerTransactionFee = Math.round(Math.abs(Number(inc.seller_transaction_fee || 0)));
    var orderProcessingFee = Math.round(
      Math.abs(Number(inc.seller_order_processing_fee || inc.order_processing_fee || 0))
    );
    var amsCommissionFee = Math.round(Math.abs(Number(inc.order_ams_commission_fee || 0)));

    var rawFinalShip = Number(inc.final_shipping_fee || 0);
    var reverseShip = Math.abs(Number(inc.reverse_shipping_fee || 0));
    var returnShip = Math.abs(Number(inc.final_return_to_seller_shipping_fee || 0));
    var shippingAdjustment = Math.round(
      (rawFinalShip < 0 ? Math.abs(rawFinalShip) : 0) + reverseShip + returnShip
    );

    var rawEscrow =
      inc.escrow_amount_after_adjustment !== undefined &&
      inc.escrow_amount_after_adjustment !== null
        ? Number(inc.escrow_amount_after_adjustment)
        : Number(inc.escrow_amount || 0);
    var escrowAmount = Math.round(rawEscrow);
    var totalShopeeDeductions = Math.max(0, Math.round(grossSales - escrowAmount));
    var knownFees =
      voucherFromSeller +
      commissionFee +
      serviceFee +
      sellerTransactionFee +
      orderProcessingFee +
      amsCommissionFee +
      shippingAdjustment;
    var otherShopeeFees = Math.round(totalShopeeDeductions - knownFees);

    shopeeFinancial = {
      currency: String((order && order.currency) || 'IDR'),
      escrowStatus: status === 'COMPLETED' ? 'final' : 'estimated',
      grossSales: grossSales,
      originalPrice: originalPrice,
      sellerDiscount: sellerDiscount,
      voucherFromSeller: voucherFromSeller,
      commissionFee: commissionFee,
      serviceFee: serviceFee,
      sellerTransactionFee: sellerTransactionFee,
      orderProcessingFee: orderProcessingFee,
      amsCommissionFee: amsCommissionFee,
      shippingAdjustment: shippingAdjustment,
      otherShopeeFees: otherShopeeFees,
      totalShopeeDeductions: totalShopeeDeductions,
      escrowAmount: escrowAmount
    };
  }

  var pendapatanBersih = shopeeFinancial.escrowAmount;
  var totalProfit = Math.round(pendapatanBersih - totalHpp - biayaTambahan);
  var marginPercent =
    shopeeFinancial.grossSales > 0
      ? Math.round((totalProfit / shopeeFinancial.grossSales) * 1000) / 10
      : 0;

  return {
    shopeeFinancial: shopeeFinancial,
    profitSummary: {
      pendapatanBersihShopee: pendapatanBersih,
      totalHpp: totalHpp,
      biayaTambahan: biayaTambahan,
      totalProfit: totalProfit,
      marginPercent: marginPercent,
      hasMissingHpp: hasMissingHpp
    }
  };
}

export function recalculateOrderProfitFromMasters(order, produkList) {
  var list = Array.isArray(produkList) ? produkList : [];
  var items = Array.isArray(order && order.produkItems) ? order.produkItems : [];
  var fin = (order && order.shopeeFinancial) || null;
  var prevProfit = (order && order.profitSummary) || {};
  var biayaTambahan = Math.max(0, Math.round(Number(prevProfit.biayaTambahan) || 0));

  if (fin && fin.escrowStatus === 'cancelled') {
    return {
      produkItems: items,
      profitSummary: {
        pendapatanBersihShopee: 0,
        totalHpp: 0,
        biayaTambahan: 0,
        totalProfit: 0,
        marginPercent: 0,
        hasMissingHpp: false
      }
    };
  }

  var totalHpp = 0;
  var hasMissingHpp = false;
  var updatedItems = items.map(function (it) {
    var matchedProd = list.find(function (p) {
      return (
        (it.produkId && p.id === it.produkId) ||
        (it.namaProduk && normalizeText(p.namaProduk) === normalizeText(it.namaProduk))
      );
    });
    var nextHpp = Number(it.hppPerPcs) || 0;
    if (matchedProd) {
      var tpls = normalizeTemplatesForMatching(matchedProd);
      var matchedTpl = tpls.find(function (t) {
        return (
          (it.templateSisiId && t.id === it.templateSisiId) ||
          (it.namaTemplateSisi &&
            normalizeText(t.namaTemplate) === normalizeText(it.namaTemplateSisi))
        );
      });
      if (matchedTpl && matchedTpl.hppPerPcs !== null && matchedTpl.hppPerPcs !== undefined) {
        nextHpp = Number(matchedTpl.hppPerPcs) || 0;
      } else {
        nextHpp = Number(matchedProd.hppDefault) || 0;
      }
    }
    var qty = Math.max(0, Number(it.jumlahProduk) || 0);
    if (nextHpp <= 0) hasMissingHpp = true;
    totalHpp += qty * nextHpp;
    return Object.assign({}, it, { hppPerPcs: Math.max(0, Math.round(nextHpp)) });
  });

  totalHpp = Math.round(totalHpp);
  var pendapatanBersih = fin ? Math.round(Number(fin.escrowAmount) || 0) : 0;
  var grossSales = fin ? Math.round(Number(fin.grossSales) || 0) : 0;
  var totalProfit = Math.round(pendapatanBersih - totalHpp - biayaTambahan);
  var marginPercent =
    grossSales > 0 ? Math.round((totalProfit / grossSales) * 1000) / 10 : 0;

  return {
    produkItems: updatedItems,
    profitSummary: {
      pendapatanBersihShopee: pendapatanBersih,
      totalHpp: totalHpp,
      biayaTambahan: biayaTambahan,
      totalProfit: totalProfit,
      marginPercent: marginPercent,
      hasMissingHpp: hasMissingHpp
    }
  };
}
