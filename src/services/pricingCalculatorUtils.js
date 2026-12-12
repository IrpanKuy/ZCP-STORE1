/**
 * Pure Pricing & Shopee Profit Calculator Utilities
 * Tidak bergantung pada Firebase SDK agar mudah diuji unit secara langsung.
 * Mendukung prediksi potongan Shopee (Admin %, Gratis Ongkir XTRA % + cap Rp,
 * Promo XTRA % + cap Rp, Layanan Lain %, Biaya Proses Rp) serta solver
 * Rekomendasi Harga Jual berbasis Markup dari HPP (5%, 10%, 15%, 20%, Custom %).
 */

export var PRESET_MARKUP_PERCENTS = [5, 10, 15, 20];

export var ALLOWED_ROUNDING_STEPS = [1, 100, 500, 1000];

export var DEFAULT_PRICING_CONFIG = {
  adminFeePercent: 8,
  goxEnabled: true,
  goxPercent: 4,
  goxCapRp: 20000,
  promoXtraEnabled: false,
  promoXtraPercent: 3,
  promoXtraCapRp: 20000,
  otherFeePercent: 0,
  fixedFeeRp: 1250,
  roundingStep: 500
};

function clampPercent(val, fallback) {
  if (val === '' || val === null || val === undefined) {
    return fallback;
  }
  var n = Number(val);
  if (!isFinite(n) || n < 0) return 0;
  if (n > 95) return 95;
  return Math.round(n * 100) / 100;
}

function clampNonNegativeInt(val, fallback) {
  if (val === '' || val === null || val === undefined) {
    return fallback;
  }
  var n = Number(val);
  if (!isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

function normalizeRoundingStep(val, fallback) {
  var n = Number(val);
  if (ALLOWED_ROUNDING_STEPS.indexOf(n) !== -1) {
    return n;
  }
  return ALLOWED_ROUNDING_STEPS.indexOf(Number(fallback)) !== -1
    ? Number(fallback)
    : 500;
}

export function normalizePricingConfig(raw, fallback) {
  var fb = fallback && typeof fallback === 'object' ? fallback : DEFAULT_PRICING_CONFIG;
  var src = raw && typeof raw === 'object' ? raw : {};

  var goxCapRaw =
    src.goxCapRp !== undefined ? src.goxCapRp : fb.goxCapRp;
  var promoCapRaw =
    src.promoXtraCapRp !== undefined ? src.promoXtraCapRp : fb.promoXtraCapRp;

  return {
    adminFeePercent: clampPercent(src.adminFeePercent, clampPercent(fb.adminFeePercent, DEFAULT_PRICING_CONFIG.adminFeePercent)),
    goxEnabled:
      typeof src.goxEnabled === 'boolean'
        ? src.goxEnabled
        : typeof fb.goxEnabled === 'boolean'
          ? fb.goxEnabled
          : DEFAULT_PRICING_CONFIG.goxEnabled,
    goxPercent: clampPercent(src.goxPercent, clampPercent(fb.goxPercent, DEFAULT_PRICING_CONFIG.goxPercent)),
    goxCapRp: clampNonNegativeInt(goxCapRaw, clampNonNegativeInt(fb.goxCapRp, DEFAULT_PRICING_CONFIG.goxCapRp)),
    promoXtraEnabled:
      typeof src.promoXtraEnabled === 'boolean'
        ? src.promoXtraEnabled
        : typeof fb.promoXtraEnabled === 'boolean'
          ? fb.promoXtraEnabled
          : DEFAULT_PRICING_CONFIG.promoXtraEnabled,
    promoXtraPercent: clampPercent(src.promoXtraPercent, clampPercent(fb.promoXtraPercent, DEFAULT_PRICING_CONFIG.promoXtraPercent)),
    promoXtraCapRp: clampNonNegativeInt(promoCapRaw, clampNonNegativeInt(fb.promoXtraCapRp, DEFAULT_PRICING_CONFIG.promoXtraCapRp)),
    otherFeePercent: clampPercent(src.otherFeePercent, clampPercent(fb.otherFeePercent, DEFAULT_PRICING_CONFIG.otherFeePercent)),
    fixedFeeRp: clampNonNegativeInt(src.fixedFeeRp, clampNonNegativeInt(fb.fixedFeeRp, DEFAULT_PRICING_CONFIG.fixedFeeRp)),
    roundingStep: normalizeRoundingStep(src.roundingStep, fb.roundingStep || DEFAULT_PRICING_CONFIG.roundingStep)
  };
}

export function normalizeProductPricingOverride(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!raw.useCustom) return null;
  var norm = normalizePricingConfig(raw, DEFAULT_PRICING_CONFIG);
  return Object.assign({ useCustom: true }, norm);
}

export function resolveEffectivePricingConfig(globalCfg, productOverride) {
  var base = normalizePricingConfig(globalCfg, DEFAULT_PRICING_CONFIG);
  if (productOverride && typeof productOverride === 'object' && productOverride.useCustom === true) {
    return normalizePricingConfig(productOverride, base);
  }
  return base;
}

export function calculateShopeeDeductionBreakdown(sellingPrice, rawConfig) {
  var cfg = normalizePricingConfig(rawConfig, DEFAULT_PRICING_CONFIG);
  var P = Math.max(0, Math.round(Number(sellingPrice) || 0));

  if (P <= 0) {
    return {
      sellingPrice: 0,
      adminFee: 0,
      goxFee: 0,
      goxCapped: false,
      promoXtraFee: 0,
      promoXtraCapped: false,
      otherFee: 0,
      fixedFee: 0,
      totalDeduction: 0,
      effectiveDeductionPercent: 0,
      netProceeds: 0
    };
  }

  var adminFeeRaw = P * (cfg.adminFeePercent / 100);
  var otherFeeRaw = P * (cfg.otherFeePercent / 100);

  var goxRaw = cfg.goxEnabled ? P * (cfg.goxPercent / 100) : 0;
  var goxCapped = Boolean(cfg.goxEnabled && cfg.goxCapRp > 0 && goxRaw > cfg.goxCapRp);
  var goxFeeVal = goxCapped ? cfg.goxCapRp : goxRaw;

  var promoRaw = cfg.promoXtraEnabled ? P * (cfg.promoXtraPercent / 100) : 0;
  var promoXtraCapped = Boolean(
    cfg.promoXtraEnabled && cfg.promoXtraCapRp > 0 && promoRaw > cfg.promoXtraCapRp
  );
  var promoXtraFeeVal = promoXtraCapped ? cfg.promoXtraCapRp : promoRaw;

  var adminFee = Math.round(adminFeeRaw);
  var otherFee = Math.round(otherFeeRaw);
  var goxFee = Math.round(goxFeeVal);
  var promoXtraFee = Math.round(promoXtraFeeVal);
  var fixedFee = Math.round(cfg.fixedFeeRp);

  var totalDeduction = adminFee + otherFee + goxFee + promoXtraFee + fixedFee;
  var netProceeds = P - totalDeduction;
  var effectiveDeductionPercent = Math.round((totalDeduction / P) * 1000) / 10;

  return {
    sellingPrice: P,
    adminFee: adminFee,
    goxFee: goxFee,
    goxCapped: goxCapped,
    promoXtraFee: promoXtraFee,
    promoXtraCapped: promoXtraCapped,
    otherFee: otherFee,
    fixedFee: fixedFee,
    totalDeduction: totalDeduction,
    effectiveDeductionPercent: effectiveDeductionPercent,
    netProceeds: netProceeds
  };
}

export function calculateVariantProfitMetrics(sellingPrice, hpp, rawConfig) {
  var P = Math.max(0, Math.round(Number(sellingPrice) || 0));
  var H = Math.max(0, Math.round(Number(hpp) || 0));
  var breakdown = calculateShopeeDeductionBreakdown(P, rawConfig);
  var profitRp = P > 0 ? breakdown.netProceeds - H : -H;
  var markupPercent = H > 0 && P > 0 ? Math.round((profitRp / H) * 1000) / 10 : null;
  var marginPercent = P > 0 ? Math.round((profitRp / P) * 1000) / 10 : null;

  return Object.assign({}, breakdown, {
    hpp: H,
    profitRp: profitRp,
    markupPercent: markupPercent,
    marginPercent: marginPercent,
    isLoss: P > 0 && profitRp < 0
  });
}

export function calculateRecommendedPriceForMarkup(hpp, targetMarkupPercent, rawConfig) {
  var cfg = normalizePricingConfig(rawConfig, DEFAULT_PRICING_CONFIG);
  var H = Math.max(0, Math.round(Number(hpp) || 0));
  var T = Number(targetMarkupPercent);
  if (!isFinite(T) || T < 0) T = 0;

  var targetProfitRp = Math.round(H * (T / 100));
  var requiredNetProceeds = H * (1 + T / 100);

  if (H <= 0) {
    return {
      targetMarkupPercent: T,
      targetProfitRp: 0,
      rawPrice: 0,
      recommendedPrice: 0,
      breakdown: calculateShopeeDeductionBreakdown(0, cfg),
      actualProfitRp: 0,
      actualMarkupPercent: null,
      actualMarginPercent: null,
      invalid: true,
      reason: 'HPP belum diisi'
    };
  }

  var goxStates = cfg.goxEnabled && cfg.goxCapRp > 0 ? [false, true] : [false];
  var promoStates =
    cfg.promoXtraEnabled && cfg.promoXtraCapRp > 0 ? [false, true] : [false];

  var candidates = [];

  for (var gi = 0; gi < goxStates.length; gi++) {
    for (var pi = 0; pi < promoStates.length; pi++) {
      var goxCapped = goxStates[gi];
      var promoCapped = promoStates[pi];

      var uncappedPct =
        cfg.adminFeePercent +
        cfg.otherFeePercent +
        (cfg.goxEnabled && !goxCapped ? cfg.goxPercent : 0) +
        (cfg.promoXtraEnabled && !promoCapped ? cfg.promoXtraPercent : 0);
      var uncappedRate = uncappedPct / 100;
      if (uncappedRate >= 0.99) continue;

      var fixedTotal =
        cfg.fixedFeeRp +
        (cfg.goxEnabled && goxCapped ? cfg.goxCapRp : 0) +
        (cfg.promoXtraEnabled && promoCapped ? cfg.promoXtraCapRp : 0);

      var rawP = (requiredNetProceeds + fixedTotal) / (1 - uncappedRate);
      if (!isFinite(rawP) || rawP <= 0) continue;

      var validGox = true;
      if (cfg.goxEnabled && cfg.goxCapRp > 0 && cfg.goxPercent > 0) {
        var goxAtRaw = rawP * (cfg.goxPercent / 100);
        validGox = goxCapped ? goxAtRaw >= cfg.goxCapRp - 1e-4 : goxAtRaw <= cfg.goxCapRp + 1e-4;
      }

      var validPromo = true;
      if (cfg.promoXtraEnabled && cfg.promoXtraCapRp > 0 && cfg.promoXtraPercent > 0) {
        var promoAtRaw = rawP * (cfg.promoXtraPercent / 100);
        validPromo = promoCapped
          ? promoAtRaw >= cfg.promoXtraCapRp - 1e-4
          : promoAtRaw <= cfg.promoXtraCapRp + 1e-4;
      }

      if (validGox && validPromo) {
        candidates.push(rawP);
      }
    }
  }

  if (!candidates.length) {
    return {
      targetMarkupPercent: T,
      targetProfitRp: targetProfitRp,
      rawPrice: 0,
      recommendedPrice: 0,
      breakdown: calculateShopeeDeductionBreakdown(0, cfg),
      actualProfitRp: 0,
      actualMarkupPercent: null,
      actualMarginPercent: null,
      invalid: true,
      reason: 'Kombinasi persentase potongan Shopee terlalu tinggi (>= 99%).'
    };
  }

  candidates.sort(function (a, b) {
    return a - b;
  });
  var bestRaw = candidates[0];
  var step = cfg.roundingStep || 1;
  var rounded = Math.ceil(bestRaw / step) * step;
  if (rounded < 100) rounded = Math.max(1, Math.ceil(bestRaw));

  // Pastikan setelah pembulatan integer fee per komponen, profit bersih >= targetProfitRp
  var metrics = calculateVariantProfitMetrics(rounded, H, cfg);
  var safety = 0;
  while (metrics.profitRp < targetProfitRp && safety < 5) {
    rounded += step;
    metrics = calculateVariantProfitMetrics(rounded, H, cfg);
    safety += 1;
  }

  return {
    targetMarkupPercent: T,
    targetProfitRp: targetProfitRp,
    rawPrice: Math.round(bestRaw),
    recommendedPrice: rounded,
    breakdown: calculateShopeeDeductionBreakdown(rounded, cfg),
    actualProfitRp: metrics.profitRp,
    actualMarkupPercent: metrics.markupPercent,
    actualMarginPercent: metrics.marginPercent,
    invalid: false
  };
}

export function buildProfitTargetTable(hpp, rawConfig, customPercents) {
  var list = [];
  var seen = {};
  var presets = PRESET_MARKUP_PERCENTS.slice();

  for (var i = 0; i < presets.length; i++) {
    var p = presets[i];
    seen[String(p)] = true;
    list.push(
      Object.assign({ isCustom: false }, calculateRecommendedPriceForMarkup(hpp, p, rawConfig))
    );
  }

  var customs = Array.isArray(customPercents) ? customPercents : [];
  for (var c = 0; c < customs.length; c++) {
    var rawC = customs[c];
    if (rawC === '' || rawC === null || rawC === undefined) continue;
    var numC = Number(rawC);
    if (!isFinite(numC) || numC < 0) continue;
    var cleanC = Math.round(numC * 100) / 100;
    if (seen[String(cleanC)]) continue;
    seen[String(cleanC)] = true;
    list.push(
      Object.assign({ isCustom: true }, calculateRecommendedPriceForMarkup(hpp, cleanC, rawConfig))
    );
  }

  return list;
}

function normProdName(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[/\-_|.,()+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function estimateFeeRateFromEscrowOrders(produk, shopeeOrders) {
  var orders = Array.isArray(shopeeOrders) ? shopeeOrders : [];
  if (!produk || !orders.length) {
    return {
      sampleCount: 0,
      totalGrossSales: 0,
      avgTotalDeductionPercent: 0,
      avgCommissionPercent: 0,
      avgServiceFeePercent: 0,
      avgTransactionFeePercent: 0,
      avgOrderProcessingFeeRp: 0
    };
  }

  var prodId = String(produk.id || '').trim();
  var shopeeIds = Array.isArray(produk.shopeeItemIds)
    ? produk.shopeeItemIds.map(function (x) {
        return String(x || '').trim();
      })
    : [];
  var prodNormName = normProdName(produk.namaProduk);

  var sampleCount = 0;
  var totalGross = 0;
  var totalDeductions = 0;
  var totalCommission = 0;
  var totalService = 0;
  var totalTxn = 0;
  var totalProcessingRp = 0;
  var totalQty = 0;

  for (var i = 0; i < orders.length; i++) {
    var ord = orders[i];
    if (!ord) continue;
    var fin = ord.shopeeFinancial;
    if (!fin || fin.escrowStatus === 'unavailable' || fin.escrowStatus === 'cancelled') {
      continue;
    }
    var gross = Number(fin.grossSales) || 0;
    if (gross <= 0) continue;

    var items = Array.isArray(ord.produkItems) ? ord.produkItems : [];
    var matched = false;
    var orderProdQty = 0;
    for (var m = 0; m < items.length; m++) {
      var it = items[m] || {};
      var itQty = Math.max(1, parseInt(it.jumlahProduk, 10) || 1);
      orderProdQty += itQty;
      var byProdId = prodId && it.produkId === prodId;
      var byShopeeId =
        it.shopeeItemId && shopeeIds.indexOf(String(it.shopeeItemId).trim()) !== -1;
      var byName = prodNormName && normProdName(it.namaProduk) === prodNormName;
      if (byProdId || byShopeeId || byName) {
        matched = true;
      }
    }
    if (!matched) continue;

    sampleCount += 1;
    totalGross += gross;
    totalDeductions += Math.max(0, Number(fin.totalShopeeDeductions) || 0);
    totalCommission += Math.max(0, Number(fin.commissionFee) || 0);
    totalService += Math.max(0, Number(fin.serviceFee) || 0);
    totalTxn += Math.max(0, Number(fin.sellerTransactionFee) || 0);
    totalProcessingRp += Math.max(0, Number(fin.orderProcessingFee) || 0);
    totalQty += Math.max(1, orderProdQty || Number(ord.jumlahProduk) || 1);
  }

  if (!sampleCount || totalGross <= 0) {
    return {
      sampleCount: 0,
      totalGrossSales: 0,
      avgTotalDeductionPercent: 0,
      avgCommissionPercent: 0,
      avgServiceFeePercent: 0,
      avgTransactionFeePercent: 0,
      avgOrderProcessingFeeRp: 0
    };
  }

  var pct = function (val) {
    return Math.round((val / totalGross) * 10000) / 100;
  };

  return {
    sampleCount: sampleCount,
    totalGrossSales: Math.round(totalGross),
    avgTotalDeductionPercent: pct(totalDeductions),
    avgCommissionPercent: pct(totalCommission),
    avgServiceFeePercent: pct(totalService),
    avgTransactionFeePercent: pct(totalTxn),
    avgOrderProcessingFeeRp: Math.round(totalProcessingRp / Math.max(1, sampleCount))
  };
}
