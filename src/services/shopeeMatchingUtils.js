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

export function normalizeTemplatesForMatching(produk) {
  var rawTpls = Array.isArray(produk && produk.templateSisi) ? produk.templateSisi : [];
  var productDenganSisi =
    produk && typeof produk.denganSisi === 'boolean' ? produk.denganSisi : true;
  var out = [];
  for (var i = 0; i < rawTpls.length; i++) {
    var t = rawTpls[i] || {};
    var name = cleanMasterName(t.namaTemplate, 120);
    if (!name) continue;
    var tplDenganSisi = !productDenganSisi
      ? false
      : typeof t.denganSisi === 'boolean'
        ? t.denganSisi
        : true;
    var sides = tplDenganSisi ? uniqueStrings(t.sisiList) : [];
    if (tplDenganSisi && !sides.length) continue;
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
  if (!out.length && productDenganSisi) {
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
