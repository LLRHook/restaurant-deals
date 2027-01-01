/**
 * Pure formatting, filtering, visual pictogram artwork, and HTML rendering helpers for ValueLedger.
 * Visual-first, minimal-word resting UI with full verified details & caveats tucked in drawers.
 */

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isSafeHttpUrl(url) {
  if (typeof url !== 'string') return false;
  return /^https?:\/\/[^\s]+$/i.test(url.trim());
}

export function formatIsoDate(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return isoDate;
  return `${MONTHS_SHORT[monthIdx]} ${day}, ${year}`;
}

function formatShortMonthDay(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${MONTHS_SHORT[monthIdx]} ${day}`;
}

function formatUsd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '';
  return `$${num.toFixed(2)}`;
}

export function computeApproxCalPerDollar(caloriesTotal, priceUsd) {
  const cal = Number(caloriesTotal);
  const price = Number(priceUsd);
  if (!Number.isFinite(cal) || !Number.isFinite(price) || price <= 0) return null;
  return Math.round(cal / price);
}

export function computeIllustrativeCalPerAdvDollar(calories, advertisedPriceUsd) {
  return computeApproxCalPerDollar(calories, advertisedPriceUsd);
}

export function getLocalIsoDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseIsoUtcMs(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function getSnapshotFreshness(checkedIsoDate, viewerIsoDate = getLocalIsoDate()) {
  const checkedMs = parseIsoUtcMs(checkedIsoDate);
  const viewerMs = parseIsoUtcMs(viewerIsoDate);
  const checkedFormatted = formatIsoDate(checkedIsoDate) || String(checkedIsoDate || '');
  const viewerFormatted = formatIsoDate(viewerIsoDate) || String(viewerIsoDate || '');

  if (checkedMs === null || viewerMs === null || viewerMs <= checkedMs) {
    return {
      isStale: false,
      daysStale: 0,
      checkedIsoDate,
      viewerIsoDate,
      checkedFormatted,
      viewerFormatted,
      message: ''
    };
  }

  const daysStale = Math.round((viewerMs - checkedMs) / 86400000);
  const dayWord = daysStale === 1 ? 'day' : 'days';
  const message =
    `Stale snapshot: last verified ${checkedFormatted} ` +
    `(${daysStale} ${dayWord} before ${viewerFormatted}). ` +
    `No automated feed — re-verify offers, prices, and countdowns in-app.`;

  return {
    isStale: true,
    daysStale,
    checkedIsoDate,
    viewerIsoDate,
    checkedFormatted,
    viewerFormatted,
    message
  };
}

export function renderStaleBanner(freshness) {
  if (!freshness || !freshness.isStale) return '';

  return `
    <div class="stale-banner" role="alert">
      <div class="container stale-banner-inner">
        <span class="stale-badge">Stale · ${escapeHtml(freshness.daysStale)} ${freshness.daysStale === 1 ? 'Day' : 'Days'} Old</span>
        <p class="stale-text">${escapeHtml(freshness.message)}</p>
      </div>
    </div>
  `;
}

export function getOfferTemporalStatus(offer, viewerIsoDate = getLocalIsoDate()) {
  const viewerMs = parseIsoUtcMs(viewerIsoDate);
  const checkedMs = parseIsoUtcMs(offer.checkedDate);
  const checkedFormatted = formatIsoDate(offer.checkedDate) || String(offer.checkedDate || '');
  const viewerFormatted = formatIsoDate(viewerIsoDate) || String(viewerIsoDate || '');

  if (offer.endDateStatus === 'verified' && offer.endDate) {
    const endMs = parseIsoUtcMs(offer.endDate);
    const endFormatted = formatIsoDate(offer.endDate) || offer.endDate;
    const endShort = formatShortMonthDay(offer.endDate);
    if (viewerMs !== null && endMs !== null) {
      if (viewerMs > endMs) {
        return {
          isCurrent: false,
          isExpired: true,
          isPastObservedWindow: false,
          isExpiringToday: false,
          statusClass: 'date-expired',
          chipText: `Expired ${endShort}`,
          expiryLabel: `Expired (listed ${endFormatted})`,
          statusShort: `Expired · Past ${endFormatted}`,
          reason: `Listed expiry (${endFormatted}) passed before ${viewerFormatted}.`
        };
      }
      if (viewerMs === endMs) {
        return {
          isCurrent: true,
          isExpired: false,
          isPastObservedWindow: false,
          isExpiringToday: true,
          statusClass: 'date-relative',
          chipText: `Ends ${endShort} · ?`,
          expiryLabel: `Expires ${endFormatted}; exact cutoff unverified`,
          statusShort: `Expires ${endFormatted} · Cutoff unverified`,
          reason: ''
        };
      }
    }
    return {
      isCurrent: true,
      isExpired: false,
      isPastObservedWindow: false,
      isExpiringToday: false,
      statusClass: 'date-verified',
      chipText: `Ends ${endShort} · ?`,
      expiryLabel: offer.endDateNote || `Expires ${endFormatted}; exact cutoff unverified`,
      statusShort: offer.endDateShort || `Expires ${endFormatted} · Cutoff unverified`,
      reason: ''
    };
  }

  if (offer.endDateStatus === 'relative') {
    const relDays = typeof offer.relativeExpiryDays === 'number' ? offer.relativeExpiryDays : null;
    if (relDays !== null && viewerMs !== null && checkedMs !== null) {
      const elapsedDays = Math.round((viewerMs - checkedMs) / 86400000);
      if (elapsedDays > relDays) {
        return {
          isCurrent: false,
          isExpired: false,
          isPastObservedWindow: true,
          isExpiringToday: false,
          statusClass: 'date-expired',
          chipText: 'Past window',
          expiryLabel: `Expiry not verified — past observed ${relDays}-day window from ${checkedFormatted}`,
          statusShort: 'Past observed window · Expiry not verified',
          reason: `Past observed ${relDays}-day window from ${checkedFormatted} as of ${viewerFormatted} (expiry not verified; not shown as current).`
        };
      }
    }
    const countdownShort =
      relDays !== null
        ? `Expiry not verified · Shown as ${relDays}-day countdown on ${checkedFormatted}`
        : 'Expiry not verified (app countdown only)';
    return {
      isCurrent: true,
      isExpired: false,
      isPastObservedWindow: false,
      isExpiringToday: false,
      statusClass: 'date-unknown',
      chipText: 'End ?',
      expiryLabel: offer.endDateNote || countdownShort,
      statusShort: countdownShort,
      reason: ''
    };
  }

  return {
    isCurrent: true,
    isExpired: false,
    isPastObservedWindow: false,
    isExpiringToday: false,
    statusClass: 'date-unknown',
    chipText: 'End ?',
    expiryLabel: offer.endDateNote || 'Expiry not verified',
    statusShort: 'Expiry not verified',
    reason: ''
  };
}

export function getDateWindowDisplay(offer, viewerIsoDate = getLocalIsoDate()) {
  const startLabel = offer.startDate
    ? `${formatIsoDate(offer.startDate)} (Verified)`
    : (offer.startDateNote || 'Start date unknown');

  const temporal = getOfferTemporalStatus(offer, viewerIsoDate);

  return {
    startLabel,
    endLabel: temporal.expiryLabel,
    statusClass: temporal.statusClass,
    statusShort: temporal.statusShort,
    chipText: temporal.chipText,
    isCurrent: temporal.isCurrent,
    isExpired: temporal.isExpired,
    isPastObservedWindow: temporal.isPastObservedWindow
  };
}

function renderOfferSources(offer) {
  if (Array.isArray(offer.sources) && offer.sources.length > 0) {
    return offer.sources
      .map((src) => {
        if (isSafeHttpUrl(src.url)) {
          return `<a class="source-link" href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(src.label)} ↗</a>`;
        }
        return `<span>${escapeHtml(src.label)}</span>`;
      })
      .join('<span class="source-sep" aria-hidden="true"> · </span>');
  }
  return `<span>${escapeHtml(offer.source)}</span>`;
}

/**
 * Keeps Fredericksburg and King George strictly separate.
 */
export function matchesLocation(area, selectedLocation = 'all') {
  if (!selectedLocation || selectedLocation === 'all') return true;
  if (!area) return true;
  if (selectedLocation === 'fredericksburg') {
    return area !== 'king-george';
  }
  if (selectedLocation === 'king-george') {
    return area !== 'fredericksburg';
  }
  return area === selectedLocation;
}

function getAreaChipClass(area) {
  switch (area) {
    case 'fredericksburg':
      return 'area-chip area-fburg';
    case 'king-george':
      return 'area-chip area-kg';
    case 'national':
      return 'area-chip area-nat';
    default:
      return 'area-chip area-unselected';
  }
}

/**
 * Bold, crisp stylized SVG food artwork (44x44) — show what you get at a glance.
 */
// Keep the pure renderers self-contained for non-browser consumers. The
// browser installs the fixed artwork once and reuses it across every section.
const icons = new Set(['burger', 'chicken-sandwich', 'nuggets', 'fries', 'drink',
  'pizza', 'cake', 'bag', 'ticket', 'sunrise', 'bites', 'bread', 'other']);
let hasSprite = false;

export function installPictograms(root) {
  if (!root) return;
  root.innerHTML = Array.from(icons, kind => {
    const source = renderPictogramPaths(kind);
    const shape = source.slice(source.indexOf('>') + 1, source.lastIndexOf('</svg>'));
    return `<symbol id="food-${kind}" viewBox="0 0 44 44">${shape}</symbol>`;
  }).join('');
  hasSprite = true;
}

function renderPictogramSvg(kind, extraClass = '') {
  if (!hasSprite) return renderPictogramPaths(kind, extraClass);
  const id = icons.has(kind) ? kind : 'other';
  const cls = extraClass ? 'picto-svg ' + extraClass : 'picto-svg';
  return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false"><use href="#food-${id}"/></svg>`;
}

function renderPictogramPaths(kind, extraClass = '') {
  const cls = extraClass ? `picto-svg ${extraClass}` : 'picto-svg';
  switch (kind) {
    case 'burger':
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <path d="M7 19 C7 10 13 6 22 6 C31 6 37 10 37 19 Z" fill="#F59E0B" />
        <ellipse cx="16" cy="12" rx="1.6" ry="1" fill="#FEF3C7" />
        <ellipse cx="22" cy="10" rx="1.6" ry="1" fill="#FEF3C7" />
        <ellipse cx="28" cy="12.5" rx="1.6" ry="1" fill="#FEF3C7" />
        <path d="M6 21 Q10 18.5 14 21 T22 21 T30 21 T38 21" fill="none" stroke="#4ADE80" stroke-width="2.8" stroke-linecap="round" />
        <rect x="6" y="22.5" width="32" height="5.5" rx="2.7" fill="#7C2D12" />
        <path d="M8 22.5 H36 L31 26.8 L26 23.5 L22 27.2 L18 23.5 L13 26.8 Z" fill="#FDE047" />
        <path d="M8 29.5 H36 C36 33.8 33 36 28.5 36 H15.5 C11 36 8 33.8 8 29.5 Z" fill="#D97706" />
      </svg>`;
    case 'chicken-sandwich':
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <path d="M7 18.5 C7 11 13.5 7 22 7 C30.5 7 37 11 37 18.5 Z" fill="#FBBF24" />
        <path d="M6 20.8 Q11 18 16 20.8 T26 20.8 T38 20.8" fill="none" stroke="#4ADE80" stroke-width="3" stroke-linecap="round" />
        <rect x="6" y="22.5" width="32" height="6.2" rx="3.1" fill="#D97706" />
        <circle cx="13" cy="25.5" r="1.1" fill="#FDE68A" /><circle cx="22" cy="25.2" r="1.2" fill="#FDE68A" /><circle cx="31" cy="25.8" r="1.1" fill="#FDE68A" />
        <path d="M8.5 30.2 H35.5 C35.5 34 32.5 36 28.5 36 H15.5 C11.5 36 8.5 34 8.5 30.2 Z" fill="#E08B2C" />
      </svg>`;
    case 'nuggets':
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <rect x="6" y="9" width="14" height="10" rx="5" transform="rotate(-12 13 14)" fill="#F59E0B" />
        <rect x="23" y="8" width="14" height="10" rx="5" transform="rotate(10 30 13)" fill="#D97706" />
        <rect x="8" y="23" width="14" height="10" rx="5" transform="rotate(8 15 28)" fill="#D97706" />
        <rect x="23" y="23" width="14" height="10" rx="5" transform="rotate(-9 30 28)" fill="#FBBF24" />
      </svg>`;
    case 'fries':
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <rect x="11" y="7" width="3.8" height="15" rx="1.8" fill="#FDE047" />
        <rect x="16.5" y="5" width="3.8" height="17" rx="1.8" fill="#FACC15" />
        <rect x="22" y="6.5" width="3.8" height="15.5" rx="1.8" fill="#FDE047" />
        <rect x="27.5" y="8.5" width="3.8" height="13.5" rx="1.8" fill="#EAB308" />
        <path d="M9 19 H35 L31.5 37 H12.5 Z" fill="#EF4444" />
        <path d="M15 25 Q22 29 29 25" fill="none" stroke="#FDE047" stroke-width="2.4" stroke-linecap="round" />
      </svg>`;
    case 'drink':
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <path d="M22 14 L26 5 H32" fill="none" stroke="#F8FAFC" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
        <rect x="11" y="13" width="22" height="3.8" rx="1.9" fill="#E2E8F0" />
        <path d="M13 17 H31 L28.5 37 H15.5 Z" fill="#FB7185" />
        <path d="M14.5 24 H29.5" stroke="#FFFFFF" stroke-opacity="0.48" stroke-width="2.4" />
      </svg>`;
    case 'pizza':
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <circle cx="22" cy="22" r="16.5" fill="#D97706" />
        <circle cx="22" cy="22" r="13.5" fill="#FDE047" />
        <path d="M22 8.5 V35.5 M8.5 22 H35.5 M12.5 12.5 L31.5 31.5 M31.5 12.5 L12.5 31.5" stroke="#D97706" stroke-opacity="0.42" stroke-width="1.2" />
        <circle cx="17" cy="15.5" r="2.5" fill="#DC2626" />
        <circle cx="27" cy="16" r="2.5" fill="#DC2626" />
        <circle cx="15.5" cy="25.5" r="2.5" fill="#DC2626" />
        <circle cx="27.5" cy="26.5" r="2.5" fill="#DC2626" />
        <circle cx="22" cy="22" r="2.3" fill="#B91C1C" />
      </svg>`;
    case 'cake':
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <ellipse cx="22" cy="30" rx="15" ry="6.5" fill="#334155" />
        <ellipse cx="22" cy="27.5" rx="12.5" ry="5.5" fill="#92400E" />
        <circle cx="16" cy="27" r="1.4" fill="#451A03" /><circle cx="28" cy="27.5" r="1.4" fill="#451A03" />
        <circle cx="22" cy="20" r="6.8" fill="#FEF3C7" />
        <path d="M17.5 16.5 Q22 21 26.5 16.5" fill="none" stroke="#78350F" stroke-width="2" stroke-linecap="round" />
      </svg>`;
    case 'bag':
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <path d="M16 16 V12 C16 8.8 18.5 7 22 7 C25.5 7 28 8.8 28 12 V16" fill="none" stroke="#E2E8F0" stroke-width="2.6" stroke-linecap="round" />
        <rect x="9.5" y="15.5" width="25" height="21.5" rx="4.5" fill="#F1F5F9" fill-opacity="0.94" />
        <path d="M16 23.5 H28 M18.5 29.5 H25.5" stroke="#475569" stroke-width="2.3" stroke-linecap="round" />
      </svg>`;
    case 'ticket':
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <rect x="6" y="12" width="32" height="20" rx="5" fill="#FDA4AF" />
        <circle cx="6" cy="22" r="3.6" fill="#2A1219" />
        <circle cx="38" cy="22" r="3.6" fill="#2A1219" />
        <path d="M16 18.5 H28 M16 25.5 H24" stroke="#881337" stroke-width="2.6" stroke-linecap="round" />
      </svg>`;
    case 'sunrise':
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <path d="M11 29 A11 11 0 0 1 33 29 Z" fill="#FBBF24" />
        <path d="M6 31.5 H38" stroke="#FDE68A" stroke-width="2.8" stroke-linecap="round" />
        <path d="M22 8 V13 M12 14 L15.5 17.5 M32 14 L28.5 17.5" stroke="#FDE047" stroke-width="2.6" stroke-linecap="round" />
      </svg>`;
    case 'bites':
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <circle cx="14.5" cy="16" r="5.5" fill="#F59E0B" />
        <circle cx="29.5" cy="16" r="5.5" fill="#D97706" />
        <circle cx="22" cy="28" r="5.5" fill="#FBBF24" />
        <circle cx="12" cy="28" r="4.2" fill="#D97706" />
        <circle cx="32" cy="28" r="4.2" fill="#F59E0B" />
      </svg>`;
    case 'bread':
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <rect x="6" y="13.5" width="32" height="17" rx="8.5" fill="#F59E0B" />
        <path d="M13 16 L18 28 M20.5 16 L25.5 28 M28 16 L33 28" stroke="#FEF08A" stroke-width="2.5" stroke-linecap="round" />
      </svg>`;
    default:
      return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
        <circle cx="22" cy="22" r="13" fill="#94A3B8" />
      </svg>`;
  }
}

export function renderDaypartStrip(dayparts, fallbackNote = '', daypartLabel = '') {
  const dp = dayparts || { B: null, L: null, D: null, N: null };
  const keys = [
    { k: 'B', name: 'Breakfast' },
    { k: 'L', name: 'Lunch' },
    { k: 'D', name: 'Dinner' },
    { k: 'N', name: 'Late night' }
  ];

  const hasVerifiedDaypart = keys.some(({ k }) => dp[k] === true || dp[k] === false);
  if (!hasVerifiedDaypart) {
    // Only show a text badge if there is an explicit exception (like BK breakfast caveat), not generic "Store hours vary"
    if (daypartLabel && !/^(store )?hours vary$|^check store hours$/i.test(daypartLabel.trim())) {
      return `<span class="daypart-neutral" title="${escapeHtml(fallbackNote || daypartLabel)}">${escapeHtml(daypartLabel)}</span>`;
    }
    return '';
  }

  const available = keys.filter((x) => dp[x.k] === true).map((x) => x.name);
  const excluded = keys.filter((x) => dp[x.k] === false).map((x) => x.name);
  const unstated = keys.filter((x) => dp[x.k] === null || dp[x.k] === undefined).map((x) => x.name);
  const ariaParts = [];
  if (available.length) ariaParts.push(`Verified available: ${available.join(', ')}`);
  if (excluded.length) ariaParts.push(`Verified excluded: ${excluded.join(', ')}`);
  if (unstated.length) ariaParts.push(`Not specified: ${unstated.join(', ')}`);

  const slots = keys
    .map(({ k }) => {
      const val = dp[k];
      const cls = val === true ? 'dp-on' : val === false ? 'dp-off' : 'dp-unk';
      const symbol = val === true ? '●' : val === false ? '✕' : '–';
      return `<span class="dp-slot ${cls}"><span class="dp-key">${k}</span><span class="dp-dot" aria-hidden="true">${symbol}</span></span>`;
    })
    .join('');

  return `<span class="daypart-strip" aria-label="${escapeHtml(ariaParts.join('; '))}" title="${escapeHtml(fallbackNote || ariaParts.join('; '))}">${slots}</span>`;
}

function getChainGradient(chain) {
  switch (chain) {
    case 'Papa Johns':
      return {
        bg: 'linear-gradient(135deg, #06281E 0%, #065F46 60%, #047857 100%)',
        accent: '#6EE7B7'
      };
    case 'Buffalo Wild Wings':
      return {
        bg: 'linear-gradient(135deg, #1C1917 0%, #44403C 58%, #92400E 100%)',
        accent: '#FDE047'
      };
    case 'Burger King':
      return {
        bg: 'linear-gradient(135deg, #2B1108 0%, #7C2208 60%, #C2410C 100%)',
        accent: '#FDBA74'
      };
    case "Wendy's":
      return {
        bg: 'linear-gradient(135deg, #2B0F17 0%, #6D1429 60%, #991B36 100%)',
        accent: '#FDA4AF'
      };
    case "Domino's":
      return {
        bg: 'linear-gradient(135deg, #0F1E3A 0%, #163E7A 60%, #1D4ED8 100%)',
        accent: '#93C5FD'
      };
    default:
      return {
        bg: 'linear-gradient(135deg, #24190B 0%, #57360B 60%, #8A520B 100%)',
        accent: '#FDE047'
      };
  }
}

function renderComboVisualStage(offer) {
  const palette = getChainGradient(offer.chain);
  const items = Array.isArray(offer.comboItems) ? offer.comboItems : [];
  const isCombo = items.length >= 3;

  const tilesHtml = items
    .map(
      (item, idx) => `
        <div class="combo-tile" style="--tile-idx: ${idx};">
          ${renderPictogramSvg(item.icon)}
          <span class="combo-tile-label">${escapeHtml(item.label)}</span>
        </div>
      `
    )
    .join(isCombo ? '<span class="combo-plus" aria-hidden="true">+</span>' : '');

  return `
    <div class="visual-stage" style="background: ${palette.bg}; --stage-accent: ${palette.accent};">
      <div class="stage-sheen" aria-hidden="true"></div>
      <div class="stage-top">
        <span class="stage-chain">${escapeHtml(offer.chain)}</span>
        <span class="stage-price">${escapeHtml(offer.badgeText)}</span>
      </div>
      <div class="combo-row ${isCombo ? 'combo-row-4' : 'combo-row-2'}" aria-label="Included items">
        ${tilesHtml}
      </div>
    </div>
  `;
}

// Reconcile against the whole snapshot, never just the current area or search.
export function restoreSavedOffers(raw, offers) {
  const ids = JSON.parse(raw ?? '[]');
  if (!Array.isArray(ids)) throw new TypeError('Expected saved offer IDs');
  const available = new Set(offers.map(offer => offer.id));
  const saved = new Set();
  let missing = 0;
  for (const id of new Set(ids)) {
    if (typeof id !== 'string' || !id.trim()) continue;
    if (available.has(id)) saved.add(id);
    else missing++;
  }
  return { saved, missing };
}

// A badge may describe a discount, minimum spend or reward, not a meal price.
export function listedPrice(offer) {
  const pickup = offer.pickupOfferCalPerDollar?.priceUsd;
  const ad = offer.illustrativeCalPerAdvDollar?.advertisedPriceUsd;
  if (Number.isFinite(pickup) && pickup > 0) {
    return { amount: formatUsd(pickup), basis: 'Pickup · pretax' };
  }
  if (Number.isFinite(ad) && ad > 0) {
    return { amount: formatUsd(ad), basis: 'Advertised' };
  }
  return { amount: offer.badgeText || '—', basis: 'Total unknown' };
}

export function renderSavedComparison(offers, viewerIsoDate, snapshotDate) {
  if (!offers.length) return '<p>No saves here yet. Choose Save on a deal to compare it here.</p>';

  const rows = offers.map(offer => {
    const price = listedPrice(offer);
    const checked = offer.checkedDate || snapshotDate;
    const stale = getSnapshotFreshness(checked, viewerIsoDate).isStale;
    const temporal = getOfferTemporalStatus(offer, viewerIsoDate);
    let expiry = 'End date unknown';
    if (temporal.isPastObservedWindow) expiry = 'Past observed window';
    if (offer.endDateStatus === 'verified' && offer.endDate) {
      const end = formatIsoDate(offer.endDate);
      expiry = temporal.isExpired ? `Expired ${end}` : `Ends ${end} · cutoff unknown`;
    }
    const checkLabel = offer.checkedDate ? 'Checked' : 'Snapshot';
    const check = checked ? `${checkLabel} ${formatIsoDate(checked)}` : 'Check date unknown';
    return `
      <li>
        <a href="#offer-${escapeHtml(encodeURIComponent(offer.id))}">
          <span>${escapeHtml(offer.chain)} · ${escapeHtml(offer.areaLabel || offer.area)}</span>
          <strong>${escapeHtml(offer.shortTitle || offer.title)}</strong>
        </a>
        <div class="saved-price">
          <strong>${escapeHtml(price.amount)}</strong>
          <span>${price.basis}</span>
        </div>
        <div class="saved-dates">
          <span class="${temporal.isCurrent ? '' : 'saved-ended'}">${escapeHtml(expiry)}</span>
          <span class="${stale ? 'saved-stale' : ''}">${stale ? 'Stale · ' : ''}${escapeHtml(check)}</span>
        </div>
      </li>`;
  });
  return `
    <p>All saves in this area, regardless of filters. Check local prices and eligibility in the restaurant app.</p>
    <ul>${rows.join('')}</ul>`;
}

export function offerSearchText(offer) {
  return [
    offer.chain,
    offer.areaLabel,
    offer.title,
    offer.shortTitle,
    offer.summary,
    offer.priceDisclaimer,
    offer.lunchNote,
    offer.categoryLabel,
    offer.badgeText,
    offer.source,
    offer.accountLocationDependence,
    offer.startDateNote,
    offer.endDateNote,
    ...(offer.comboItems || []).map((i) => i.label),
    ...(offer.foodTypes || []),
    ...(offer.restrictions || [])
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function filterOffers(offers, filters = {}) {
  const location = filters.location || 'all';
  const category = filters.category || 'all';
  const chain = filters.chain || 'all';
  const foodType = filters.foodType || 'all';
  const query = (filters.query || '').trim().toLowerCase();
  const verifiedEndOnly = Boolean(filters.verifiedEndOnly);
  const lunchOnly = Boolean(filters.lunchOnly);

  return offers.filter((offer) => {
    if (filters.savedOnly && !filters.saved?.has(offer.id)) return false;
    if (!matchesLocation(offer.area, location)) return false;
    if (category !== 'all' && offer.category !== category) return false;
    if (chain !== 'all' && offer.chain !== chain) return false;
    if (foodType !== 'all') {
      const tags = Array.isArray(offer.foodTypes) ? offer.foodTypes : [];
      if (!tags.includes(foodType)) return false;
    }
    if (verifiedEndOnly && offer.endDateStatus !== 'verified') return false;
    if (lunchOnly && offer.lunchStatus !== 'eligible') return false;

    if (query) {
      const haystack = filters.searchTerms?.get(offer) ?? offerSearchText(offer);
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export function filterCalorieEntries(entries, channelFilter = 'all') {
  if (channelFilter === 'all') return entries;
  return entries.filter((entry) => entry.channelType === channelFilter);
}

function getMealCardVisuals(candidate) {
  switch (candidate.id) {
    case 'meal-dominos-mix-match':
      return {
        shortTitle: '2 Med. Pizzas',
        shortPrice: '$13.98',
        subPrice: '$15.56 w/ tax',
        shortCal: '5,280 Cal',
        shortRatio: '~378/$',
        shortPts: '0 pts',
        shortStatus: '✓ Confirmed',
        items: [
          { icon: 'pizza', label: 'Extra Sausage + Garlic Parm' },
          { icon: 'pizza', label: '2nd Pizza' }
        ]
      };
    case 'meal-papajohns-grand-papa':
      return {
        shortTitle: 'Grand Papa Pizza',
        shortPrice: '$14.99',
        subPrice: 'pretax',
        shortCal: '3,040 Cal',
        shortRatio: '~203/$',
        shortPts: '0 pts',
        shortStatus: '✓ Confirmed',
        items: [
          { icon: 'pizza', label: '8 XL Slices' }
        ]
      };
    case 'meal-mcdonalds-ferry-rd':
      return {
        shortTitle: '3× $5 Meals or Big Mac + Paid',
        shortPrice: '$15 adv.',
        subPrice: 'or 7k pts + paid',
        shortCal: '2,970 Cal',
        shortRatio: '~198/$',
        shortPts: '18,693 pts · 1/visit',
        shortStatus: 'Conditional',
        items: [
          { icon: 'chicken-sandwich', label: '3× Meal' },
          { icon: 'nuggets', label: 'Nuggets' },
          { icon: 'fries', label: 'Fries' },
          { icon: 'drink', label: 'Drink' }
        ]
      };
    case 'meal-bww-pick6-fredericksburg':
      return {
        shortTitle: 'Pick 6 Meal for Two',
        shortPrice: '$19.99',
        subPrice: 'pretax',
        shortCal: '2,380+ Cal',
        shortRatio: '~119/$',
        shortPts: '5,652 pts · stack ?',
        shortStatus: 'Conditional',
        items: [
          { icon: 'burger', label: '2× Burger' },
          { icon: 'fries', label: '2× Fries' },
          { icon: 'drink', label: '2× Drink' }
        ]
      };
    default:
      return {
        shortTitle: candidate.title,
        shortPrice: candidate.outOfPocketLabel,
        subPrice: '',
        shortCal: candidate.caloriesDisplay,
        shortRatio: candidate.calPerDollarDisplay,
        shortPts: candidate.pointsUsed,
        shortStatus: candidate.statusLabel,
        items: [{ icon: 'bag', label: candidate.chain }]
      };
  }
}

/**
 * Visual-first ≥3,000-Calorie Meal Comparison:
 * Big food graphic + giant price + giant total calories at rest; full terms & caveats in Details drawer.
 */
export function renderMealComparison(mealComparison, selectedLocation = 'fredericksburg', asOf) {
  if (!mealComparison || !Array.isArray(mealComparison.candidates)) return '';

  const targetCal = mealComparison.targetCalories || 3000;
  const old = asOf && getSnapshotFreshness(mealComparison.checkedDate, asOf).isStale;

  if (selectedLocation === 'king-george') {
    return `
      <div class="meal-kg-notice" role="note">
        <span class="meal-status-pill status-unverified">King George · Separate from Fredericksburg</span>
        <p>${escapeHtml(mealComparison.kingGeorgeNote)}</p>
      </div>
    `;
  }

  const actionable = mealComparison.candidates.filter((c) => c.status !== 'unverified');
  const unverifiedList = mealComparison.candidates.filter((c) => c.status === 'unverified');

  const cardsHtml = actionable
    .map((c) => {
      const v = getMealCardVisuals(c);
      const palette = getChainGradient(c.chain);
      const statusCls = c.status === 'confirmed' ? 'status-confirmed' : 'status-conditional';
      const rawPct =
        typeof c.caloriesTotal === 'number' && c.caloriesTotal > 0
          ? Math.round((c.caloriesTotal / targetCal) * 100)
          : 0;
      const pct = Math.min(100, rawPct);
      const barCls = c.status === 'confirmed' ? 'cal-bar-carryout' : 'cal-bar-adv';
      const metMin = typeof c.caloriesTotal === 'number' && c.caloriesTotal >= targetCal;

      const isMulti = v.items.length >= 3;
      const stageTiles = v.items
        .map(
          (item) => `
            <div class="combo-tile">
              ${renderPictogramSvg(item.icon)}
              <span class="combo-tile-label">${escapeHtml(item.label)}</span>
            </div>
          `
        )
        .join(isMulti ? '<span class="combo-plus" aria-hidden="true">+</span>' : '');

      return `
        <article class="meal-card meal-card-${escapeHtml(c.status)}">
          <div class="visual-stage meal-stage" style="background: ${palette.bg}; --stage-accent: ${palette.accent};">
            <div class="stage-top">
              <span class="stage-chain">${escapeHtml(c.chain)}</span>
              <span class="meal-status-pill ${statusCls}">${escapeHtml(old && c.status === 'confirmed' ? 'Checked ' + formatShortMonthDay(mealComparison.checkedDate) : v.shortStatus)}</span>
            </div>
            <div class="combo-row ${isMulti ? 'combo-row-4' : 'combo-row-2'}" aria-label="Meal visual">
              ${stageTiles}
            </div>
            <div class="meal-stage-numbers">
              <div class="meal-big-price">
                <strong>${escapeHtml(v.shortPrice)}</strong>
                ${v.subPrice ? `<span>${escapeHtml(v.subPrice)}</span>` : ''}
              </div>
              <div class="meal-big-cal">
                <strong>${escapeHtml(v.shortCal)}</strong>
                <span>${escapeHtml(v.shortRatio)}</span>
              </div>
            </div>
          </div>

          <div class="meal-card-body">
            <div class="meal-head-row">
              <h3 class="meal-card-title">${escapeHtml(v.shortTitle)}</h3>
              <span class="cond-chip">${escapeHtml(v.shortPts)}</span>
            </div>

            ${
              pct > 0
                ? `
                  <div class="meal-progress-wrap">
                    <div class="meal-progress-label">
                      <span>3,000+ Cal min</span>
                      <strong>${metMin ? `${rawPct}% ✓` : `${rawPct}% (below min)`}</strong>
                    </div>
                    <div class="cal-bar-track cal-bar-thin" aria-hidden="true">
                      <div class="cal-bar-fill ${barCls}" style="width: ${pct}%;"></div>
                    </div>
                  </div>
                `
                : ''
            }

            <details class="card-drawer meal-drawer">
              <summary>Details</summary>
              <div class="card-drawer-body">
                <p><strong>${escapeHtml(c.statusLabel)}</strong> · ${escapeHtml(c.store)}</p>
                <p><strong>Meal:</strong> ${escapeHtml(c.itemsSummary)}</p>
                <p><strong>Total:</strong> ${escapeHtml(c.outOfPocketLabel)} · ${escapeHtml(c.caloriesDisplay)} · ${escapeHtml(c.calPerDollarDisplay)}</p>
                <p><strong>Points:</strong> ${escapeHtml(c.pointsUsed)}</p>
                <p><strong>Mode:</strong> ${escapeHtml(c.channelMode)}</p>
                <p class="drawer-callout">${escapeHtml(c.exclusions)}</p>
                <p class="drawer-prov">${escapeHtml(c.source)}</p>
              </div>
            </details>
          </div>
        </article>
      `;
    })
    .join('');

  const unverifiedStrip = unverifiedList
    .map(
      (u) => `
        <div class="meal-unverified-strip">
          <span><strong>Unverified locally:</strong> ${escapeHtml(u.chain)}</span>
          <details class="inline-mini-drawer">
            <summary>Details</summary>
            <div class="card-drawer-body">
              <p><strong>${escapeHtml(u.statusLabel)}</strong> · ${escapeHtml(u.pointsUsed)}</p>
              <p>${escapeHtml(u.itemsSummary)}</p>
              <p>${escapeHtml(u.exclusions)}</p>
            </div>
          </details>
        </div>
      `
    )
    .join('');

  return `
    <div class="meal-cards-grid">
      ${cardsHtml}
    </div>
    ${unverifiedStrip}
  `;
}

/**
 * Ultra-punchy Top Banners: Food Icon + Giant Price/Deal + 2–3 word title + Expiry pill.
 */
export function renderFeaturedBanners(
  offers,
  viewerIsoDate = getLocalIsoDate(),
  snapshotDate = '2026-12-21',
  selectedLocation = 'all'
) {
  const featured = offers.filter((o) => o.featuredBanner && matchesLocation(o.area, selectedLocation));
  if (featured.length === 0) return '';

  const activeBanners = [];
  const archivedBanners = [];
  for (const offer of featured) {
    const temporal = getOfferTemporalStatus(offer, viewerIsoDate);
    if (!temporal.isCurrent) {
      archivedBanners.push({ offer, temporal });
    } else {
      activeBanners.push({ offer, temporal });
    }
  }

  const activeHtml =
    activeBanners.length > 0
      ? `
        <div class="banners-strip">
          ${activeBanners
            .map(({ offer, temporal }, idx) => {
              const leadIcon = (offer.comboItems && offer.comboItems[0]?.icon) || 'bag';
              const totalCal = offer.pickupOfferCalPerDollar?.calories || offer.illustrativeCalPerAdvDollar?.calories || null;
              const calPill = totalCal
                ? `<span class="banner-cal-chip">${escapeHtml(totalCal.toLocaleString('en-US'))} Cal</span>`
                : '';

              return `
                <a
                  class="mini-banner"
                  href="#offer-${escapeHtml(encodeURIComponent(offer.id))}"
                  style="--banner-accent: ${escapeHtml(offer.chainColor || '#111')}; --stagger: ${idx};"
                >
                  <div class="mini-banner-art" aria-hidden="true">
                    ${renderPictogramSvg(leadIcon, 'picto-banner')}
                  </div>
                  <div class="mini-banner-content">
                    <div class="mini-banner-top">
                      <span class="mini-price">${escapeHtml(offer.badgeText)}</span>
                      <span class="mini-chain">${escapeHtml(offer.chain)}</span>
                    </div>
                    <h3 class="mini-title" id="banner-title-${escapeHtml(offer.id)}">${escapeHtml(offer.shortTitle || offer.title)}</h3>
                    <div class="mini-banner-meta">
                      ${calPill}
                      <span class="expiry-chip ${temporal.statusClass}" title="${escapeHtml(temporal.expiryLabel)}">${escapeHtml(temporal.chipText)}</span>
                      ${offer.noDelivery ? '<span class="cond-chip cond-nodel" title="No delivery">🚫 Deliv</span>' : ''}
                    </div>
                  </div>
                </a>
              `;
            })
            .join('')}
        </div>
      `
      : `
        <div class="empty-state" role="status">
          <h3>No active banners</h3>
          <p>Past listed expiry or observed window as of ${escapeHtml(formatIsoDate(viewerIsoDate) || viewerIsoDate)}.</p>
        </div>
      `;

  const archivedHtml =
    archivedBanners.length > 0
      ? `
        <details class="expired-archive">
          <summary>
            ${archivedBanners.length} past listed expiry / window (${escapeHtml(formatIsoDate(viewerIsoDate) || viewerIsoDate)})
          </summary>
          <ul class="expired-archive-list">
            ${archivedBanners
              .map(
                ({ offer, temporal }) => `
                  <li>
                    <a href="#offer-${escapeHtml(offer.id)}"><strong>${escapeHtml(offer.chain)} — ${escapeHtml(offer.shortTitle || offer.title)}</strong></a>:
                    ${escapeHtml(temporal.reason)}
                  </li>
                `
              )
              .join('')}
          </ul>
        </details>
      `
      : '';

  return `${activeHtml}${archivedHtml}`;
}

/**
 * Visual-first Deal Cards: Big food graphic + title + total calories + chips; fine print inside Details.
 */
export function renderOfferDetails(offer, viewerIsoDate = getLocalIsoDate()) {
  const dateInfo = getDateWindowDisplay(offer, viewerIsoDate);
  const checkedFormatted = formatIsoDate(offer.checkedDate) || offer.checkedDate;
  const restrictionsHtml = (offer.restrictions || [])
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join('');
  const illustrativeDetail = offer.illustrativeCalPerAdvDollar
    ? `<p class="drawer-callout"><strong>Math (adv. price):</strong> ${escapeHtml(offer.illustrativeCalPerAdvDollar.formulaText)}. ${escapeHtml(offer.illustrativeCalPerAdvDollar.basisNote)}</p>`
    : offer.pickupOfferCalPerDollar
      ? `<p class="drawer-callout"><strong>Math (pretax):</strong> ${escapeHtml(offer.pickupOfferCalPerDollar.formulaText)}. ${escapeHtml(offer.pickupOfferCalPerDollar.basisNote)}</p>`
      : '';

  const priceDisclaimerHtml = offer.priceDisclaimer
    ? `<p class="drawer-callout"><strong>Price caveat:</strong> ${escapeHtml(offer.priceDisclaimer)}</p>`
    : '';
  return `
    <div class="card-drawer-body">
      <p class="drawer-summary">${escapeHtml(offer.summary)}</p>
      ${illustrativeDetail}
      ${priceDisclaimerHtml}
      <dl class="drawer-dates">
        <div>
          <dt>Start</dt>
          <dd>${escapeHtml(dateInfo.startLabel)}</dd>
        </div>
        <div>
          <dt>Expiry</dt>
          <dd>${escapeHtml(dateInfo.endLabel)}</dd>
        </div>
      </dl>
      <p><strong>Store / Eligibility:</strong> ${escapeHtml(offer.accountLocationDependence)}</p>
      <ul class="restrictions-list">${restrictionsHtml}</ul>
      <p class="stacking-note"><strong>Stacking:</strong> ${escapeHtml(offer.stackingNote)}</p>
      <p class="drawer-prov"><strong>Sources:</strong> ${renderOfferSources(offer)} · Checked ${escapeHtml(checkedFormatted)}</p>
    </div>`;
}

export function renderOfferCards(offers, viewerIsoDate = getLocalIsoDate(), snapshotDate = '2026-12-21', saved = new Set(), deferDrawers = false) {
  if (offers.length === 0) {
    return `
      <div class="empty-state" role="status">
        <h3>No matching deals</h3>
        <p>Reset filters to see all deals.</p>
      </div>
    `;
  }

  return offers
    .map((offer, idx) => {
      const dateInfo = getDateWindowDisplay(offer, viewerIsoDate);
      const scopeIcon = offer.scopeType === 'national' ? '🌐' : '👤';
      const scopeLabel =
        offer.scopeType === 'national'
          ? 'National ad; local price varies'
          : 'Account & store dependent';

      const noDeliveryChip = offer.noDelivery
        ? '<span class="cond-chip cond-nodel" title="Not valid for delivery">🚫 Delivery</span>'
        : '';

      const daypartHtml = renderDaypartStrip(offer.dayparts, offer.lunchNote, offer.daypartLabel);

      const inlineCalBar = offer.illustrativeCalPerAdvDollar
        ? (() => {
            const ill = offer.illustrativeCalPerAdvDollar;
            const ratio = computeIllustrativeCalPerAdvDollar(ill.calories, ill.advertisedPriceUsd);
            const pct = Math.min(100, Math.round((ratio / 400) * 100));
            return `
              <div class="card-cal-strip">
                <div class="card-cal-head">
                  <strong>${escapeHtml(ill.calories.toLocaleString('en-US'))} Cal</strong>
                  <span class="card-cal-ratio">${escapeHtml(ratio)} Cal/$ <span class="card-cal-sub">adv.</span></span>
                </div>
                <div class="cal-bar-track cal-bar-thin" aria-hidden="true">
                  <div class="cal-bar-fill cal-bar-adv" style="width: ${pct}%;"></div>
                </div>
              </div>
            `;
          })()
        : offer.pickupOfferCalPerDollar
          ? (() => {
              const pk = offer.pickupOfferCalPerDollar;
              const ratio = computeApproxCalPerDollar(pk.calories, pk.priceUsd);
              const pct = Math.min(100, Math.round((ratio / 400) * 100));
              return `
                <div class="card-cal-strip">
                  <div class="card-cal-head">
                    <strong>${escapeHtml(pk.calories.toLocaleString('en-US'))} Cal</strong>
                    <span class="card-cal-ratio">~${escapeHtml(ratio)} Cal/$ <span class="card-cal-sub">pretax</span></span>
                  </div>
                  <div class="cal-bar-track cal-bar-thin" aria-hidden="true">
                    <div class="cal-bar-fill cal-bar-pickup" style="width: ${pct}%;"></div>
                  </div>
                </div>
              `;
            })()
          : '';

      const firstWebSource = (offer.sources || []).find((s) => isSafeHttpUrl(s.url));
      const footerSourceHtml = firstWebSource
        ? `<a class="source-link" href="${escapeHtml(firstWebSource.url)}" target="_blank" rel="noopener noreferrer">Source ↗</a>`
        : '<span class="prov-source-text">App</span>';

      const checkedDiffBadge =
        offer.checkedDate && offer.checkedDate !== snapshotDate
          ? `<span class="cond-chip">Checked ${escapeHtml(formatShortMonthDay(offer.checkedDate))}</span>`
          : '';

      return `
        <article
          class="offer-card ${!dateInfo.isCurrent ? 'offer-card-expired' : ''}"
          id="offer-${escapeHtml(offer.id)}"
          tabindex="-1"
          style="--stagger: ${idx};"
        >
          ${renderComboVisualStage(offer)}

          <div class="offer-card-body">
            <div class="offer-head-line">
              <h3 class="offer-title">${escapeHtml(offer.shortTitle || offer.title)}</h3>
              <button type="button" class="save-offer" data-save-offer="${escapeHtml(offer.id)}"
                aria-pressed="${saved.has(offer.id)}"
                aria-label="${saved.has(offer.id) ? 'Saved' : 'Save'} ${escapeHtml(offer.chain)} · ${escapeHtml(offer.shortTitle || offer.title)}">
                <svg width="16" height="18" viewBox="0 0 16 18" aria-hidden="true">
                  <path d="M3 1.5h10v15L8 13l-5 3.5z" stroke="currentColor" stroke-linejoin="round" stroke-width="1.6"/>
                </svg>
                <span>${saved.has(offer.id) ? 'Saved' : 'Save'}</span>
              </button>
            </div>

            ${inlineCalBar}

            <div class="offer-meta-row">
              <span class="scope-icon" aria-label="${escapeHtml(scopeLabel)}" title="${escapeHtml(scopeLabel)}">${scopeIcon}</span>
              ${offer.areaLabel ? `<span class="${getAreaChipClass(offer.area)}">${escapeHtml(offer.areaLabel)}</span>` : ''}
              ${daypartHtml}
              <span class="expiry-chip ${dateInfo.statusClass}" title="${escapeHtml(dateInfo.endLabel)}">${escapeHtml(dateInfo.chipText)}</span>
              ${noDeliveryChip}
              ${checkedDiffBadge}
            </div>

            <div class="card-foot-bar">
              <details class="card-drawer">
                <summary>Details</summary>
                ${deferDrawers ? '' : renderOfferDetails(offer, viewerIsoDate)}
              </details>
              <div class="card-foot-link">${footerSourceHtml}</div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

/**
 * Clean National Advertised Cal/$ bars.
 */
export function renderAdvertisedCalCards(offers) {
  const meals = offers.filter((o) => o.illustrativeCalPerAdvDollar);
  if (meals.length === 0) return '';

  const maxVisualScale = 400;

  return meals
    .map((offer) => {
      const ill = offer.illustrativeCalPerAdvDollar;
      const ratio = computeIllustrativeCalPerAdvDollar(ill.calories, ill.advertisedPriceUsd);
      const pct = Math.min(100, Math.round((ratio / maxVisualScale) * 100));
      const checkedFormatted = formatIsoDate(offer.checkedDate) || offer.checkedDate;

      return `
        <article class="cal-visual-card">
          <div class="cal-visual-top">
            <div>
              <span class="cal-chain-label">${escapeHtml(offer.chain)}</span>
              <h4 class="cal-item-title">${escapeHtml(offer.shortTitle || offer.title)}</h4>
            </div>
            <div class="cal-ratio-badge cal-ratio-adv">
              <strong>${escapeHtml(ratio)}</strong>
              <span>Cal/$</span>
            </div>
          </div>

          <div class="cal-bar-track" aria-hidden="true">
            <div class="cal-bar-fill cal-bar-adv" style="width: ${pct}%;"></div>
          </div>

          <div class="cal-visual-meta">
            <strong>${escapeHtml(ill.calories.toLocaleString('en-US'))} Cal · $${escapeHtml(ill.advertisedPriceUsd)}</strong>
            <details class="inline-mini-drawer">
              <summary>Details</summary>
              <div class="inline-drawer-body">
                <p><strong>${escapeHtml(ill.formulaText)}.</strong> ${escapeHtml(ill.basisNote)}</p>
                <p><strong>Sources:</strong> ${renderOfferSources(offer)} · Checked ${escapeHtml(checkedFormatted)}</p>
              </div>
            </details>
          </div>
        </article>
      `;
    })
    .join('');
}

/**
 * Clean Local Carryout / Pickup Cal/$ bars (filtered by area).
 */
export function renderPickupOfferCalCards(offers, selectedLocation = 'all') {
  const items = offers.filter(
    (o) => o.pickupOfferCalPerDollar && matchesLocation(o.area, selectedLocation)
  );
  if (items.length === 0) {
    return `
      <div class="empty-state" role="status">
        <h3>No pickup Cal/$ entries for this area</h3>
      </div>
    `;
  }

  const maxVisualScale = 400;

  return items
    .map((offer) => {
      const pk = offer.pickupOfferCalPerDollar;
      const ratio = computeApproxCalPerDollar(pk.calories, pk.priceUsd);
      const pct = Math.min(100, Math.round((ratio / maxVisualScale) * 100));
      const checkedFormatted = formatIsoDate(offer.checkedDate) || offer.checkedDate;
      const priceStr = Number.isInteger(pk.priceUsd) ? `$${pk.priceUsd}` : formatUsd(pk.priceUsd);

      return `
        <article class="cal-visual-card">
          <div class="cal-visual-top">
            <div>
              <div class="cal-tags-row">
                <span class="cal-chain-label">${escapeHtml(offer.chain)}</span>
                ${offer.areaLabel ? `<span class="${getAreaChipClass(offer.area)}">${escapeHtml(offer.areaLabel)}</span>` : ''}
              </div>
              <h4 class="cal-item-title">${escapeHtml(offer.shortTitle || offer.title)}</h4>
            </div>
            <div class="cal-ratio-badge cal-ratio-pickup">
              <strong>~${escapeHtml(ratio)}</strong>
              <span>Cal/$</span>
            </div>
          </div>

          <div class="cal-bar-track" aria-hidden="true">
            <div class="cal-bar-fill cal-bar-pickup" style="width: ${pct}%;"></div>
          </div>

          <div class="cal-visual-meta">
            <strong>${escapeHtml(pk.calories.toLocaleString('en-US'))} Cal · ${escapeHtml(priceStr)}</strong>
            <details class="inline-mini-drawer">
              <summary>Details</summary>
              <div class="inline-drawer-body">
                <p><strong>${escapeHtml(pk.formulaText)}.</strong> ${escapeHtml(pk.basisNote)}</p>
                <p><strong>Sources:</strong> ${renderOfferSources(offer)} · Checked ${escapeHtml(checkedFormatted)}</p>
              </div>
            </details>
          </div>
        </article>
      `;
    })
    .join('');
}

/**
 * Visual DC single-store Cal/$ reference cards.
 */
export function renderCalorieCards(entries) {
  if (entries.length === 0) {
    return `
      <div class="empty-state" role="status">
        <h3>No snapshots in this channel</h3>
      </div>
    `;
  }

  const maxVisualScale = 400;

  return entries
    .map((entry) => {
      const approxCalPerDollar = computeApproxCalPerDollar(entry.caloriesTotal, entry.priceUsd);
      const pct = Math.min(100, Math.round((approxCalPerDollar / maxVisualScale) * 100));
      const checkedFormatted = formatIsoDate(entry.checkedDate) || entry.checkedDate;
      const isDelivery = entry.channelType === 'delivery';
      const channelClass = isDelivery ? 'tag-delivery' : 'tag-carryout';
      const barClass = isDelivery ? 'cal-bar-delivery' : 'cal-bar-carryout';

      return `
        <article class="cal-visual-card">
          <div class="cal-visual-top">
            <div>
              <div class="cal-tags-row">
                <span class="channel-tag ${channelClass}">${escapeHtml(entry.channel)}</span>
              </div>
              <h4 class="cal-item-title">${escapeHtml(entry.chain)} — ${escapeHtml(entry.item)}</h4>
            </div>
            <div class="cal-ratio-badge">
              <strong>~${escapeHtml(approxCalPerDollar)}</strong>
              <span>Cal/$</span>
            </div>
          </div>

          <div class="cal-bar-track" aria-hidden="true">
            <div class="cal-bar-fill ${barClass}" style="width: ${pct}%;"></div>
          </div>

          <div class="cal-visual-meta">
            <strong>${escapeHtml(entry.caloriesTotal.toLocaleString('en-US'))} Cal · ${escapeHtml(formatUsd(entry.priceUsd))}</strong>
            <details class="inline-mini-drawer">
              <summary>Details</summary>
              <div class="inline-drawer-body">
                ${entry.configuration ? `<p><strong>Exact Configuration:</strong> ${escapeHtml(entry.configuration)}</p>` : ''}
                <p><strong>Calories:</strong> ${escapeHtml(entry.calorieBasis)}</p>
                <p>${escapeHtml(entry.location)} · ${escapeHtml(entry.notes)}</p>
                ${entry.separateReferenceNote ? `<p class="separate-ref-inline"><strong>Separate unmerged figure:</strong> ${escapeHtml(entry.separateReferenceNote)}</p>` : ''}
                <p><strong>Source:</strong> ${escapeHtml(entry.source)} · Checked ${escapeHtml(checkedFormatted)}</p>
              </div>
            </details>
          </div>
        </article>
      `;
    })
    .join('');
}

/**
 * Ultra-scannable loyalty balance tiles: Chain + Big Balance + 1-line rate + Rules drawer.
 */
export function renderLoyaltyQuickScan(programs) {
  const tiles = programs
    .map((program) => {
      const checkedFormatted = formatIsoDate(program.checkedDate) || program.checkedDate;
      const rulesHtml = (program.keyRules || [])
        .map((rule) => `<li>${escapeHtml(rule)}</li>`)
        .join('');

      const sourceHtml = isSafeHttpUrl(program.sourceUrl)
        ? `<a class="source-link" href="${escapeHtml(program.sourceUrl)}" target="_blank" rel="noopener noreferrer">Official ↗</a>`
        : '';

      const bigStat =
        program.balanceObserved && program.balanceObserved !== 'Unchecked'
          ? program.balanceObserved
          : program.earningHeadline;
      const subRate =
        program.balanceObserved && program.balanceObserved !== 'Unchecked'
          ? program.earningHeadline
          : 'Balance unchecked';

      return `
        <article class="loyalty-tile" style="--tile-accent: ${escapeHtml(program.chainColor || '#111')};">
          <div class="loyalty-tile-head">
            <span class="loyalty-tile-chain">${escapeHtml(program.chain)}</span>
            ${program.hasVerifiedDeal === false ? '<span class="no-deal-chip">No deal</span>' : `<span class="base-chip">${escapeHtml(subRate)}</span>`}
          </div>
          <div class="loyalty-big-rate">${escapeHtml(bigStat)}</div>

          <div class="loyalty-tile-foot">
            <details class="inline-drawer loyalty-drawer">
              <summary>Rules</summary>
              <div class="inline-drawer-body">
                <p><strong>${escapeHtml(program.programName)}:</strong> ${escapeHtml(program.howToEarn)}</p>
                <ul class="restrictions-list">${rulesHtml}</ul>
                <p>Checked ${escapeHtml(checkedFormatted)}</p>
              </div>
            </details>
            <div class="card-foot-link">${sourceHtml}</div>
          </div>
        </article>
      `;
    })
    .join('');

  return `<div class="loyalty-tiles-grid" role="region" aria-label="Loyalty point balances (unranked)">${tiles}</div>`;
}

function getMcdItemIcon(item) {
  if (/fries/i.test(item.item)) return 'fries';
  if (/nugget/i.test(item.item)) return 'nuggets';
  if (/chicken/i.test(item.item)) return 'chicken-sandwich';
  if (/biscuit/i.test(item.item)) return 'sunrise';
  return 'burger';
}

/**
 * Visual Point Redemptions: Food icon + Item + Total Calories + Points.
 */
export function renderRedemptionSnapshots(redemptionSnapshots) {
  if (!redemptionSnapshots) return '';
  const mcd = redemptionSnapshots.mcdonalds2000Tier;
  const dom = redemptionSnapshots.dominosTiers;
  const bww = redemptionSnapshots.bwwBlazinTiers;

  const mcdChecked = formatIsoDate(mcd.checkedDate) || mcd.checkedDate;
  const domChecked = formatIsoDate(dom.checkedDate) || dom.checkedDate;
  const maxMcdCal = 600;

  const mcdItemsHtml = mcd.items
    .map((item) => {
      const isLunch = item.lunchStatus === 'eligible';
      const pct = Math.min(100, Math.round((item.calories / maxMcdCal) * 100));
      const ptsLabel = (item.pointsCost || mcd.pointsCost || 2000).toLocaleString('en-US');
      const shortName = item.item.replace(/\s*\([^)]*\)/g, '');
      const itemLink = isSafeHttpUrl(item.sourceUrl)
        ? `<a class="source-link" href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">↗</a>`
        : '';

      return `
        <div class="redemp-row">
          <div class="redemp-row-head">
            <div class="redemp-row-title">
              ${renderPictogramSvg(getMcdItemIcon(item), 'picto-sm')}
              <strong>${escapeHtml(shortName)}</strong>
              ${!isLunch ? `<span class="lunch-pill lunch-excluded" title="${escapeHtml(item.daypartNote)}">Breakfast only</span>` : ''}
            </div>
            <div class="redemp-cal-val">
              <strong>${escapeHtml(item.calories)} Cal</strong>
              <span>${escapeHtml(ptsLabel)} pts</span>
              ${itemLink}
            </div>
          </div>
          <div class="cal-bar-track cal-bar-thin" aria-hidden="true">
            <div class="cal-bar-fill ${isLunch ? 'cal-bar-adv' : 'cal-bar-muted'}" style="width: ${pct}%;"></div>
          </div>
        </div>
      `;
    })
    .join('');

  const domPictos = {
    20: ['bites', 'drink'],
    40: ['bread', 'bites'],
    60: ['pizza', 'cake']
  };

  const domTiersHtml = dom.tiers
    .map((tier) => {
      const icons = (domPictos[tier.pointsCost] || ['pizza'])
        .map((k) => renderPictogramSvg(k, 'picto-sm'))
        .join('');
      return `
        <div class="dom-tier-tile">
          <div class="dom-tier-top">
            <span class="dom-tier-pts">${escapeHtml(tier.pointsCost)} pts</span>
            <span class="dom-tier-icons">${icons}</span>
          </div>
          <p class="dom-tier-opts">${escapeHtml(tier.options)}</p>
        </div>
      `;
    })
    .join('');

  const domSourcesHtml = (dom.sources || [])
    .map((src) =>
      isSafeHttpUrl(src.url)
        ? `<a class="source-link" href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(src.label)} ↗</a>`
        : escapeHtml(src.label)
    )
    .join('<span class="source-sep" aria-hidden="true"> · </span>');

  const mcdRewardsLink = isSafeHttpUrl(mcd.rewardsPageUrl)
    ? `<a class="source-link" href="${escapeHtml(mcd.rewardsPageUrl)}" target="_blank" rel="noopener noreferrer">Official ↗</a>`
    : '';

  const bwwCardHtml = bww
    ? (() => {
        const bwwChecked = formatIsoDate(bww.checkedDate) || bww.checkedDate;
        const bwwSourcesHtml = (bww.sources || [])
          .map((src) =>
            isSafeHttpUrl(src.url)
              ? `<a class="source-link" href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(src.label)} ↗</a>`
              : escapeHtml(src.label)
          )
          .join('<span class="source-sep" aria-hidden="true"> · </span>');

        const bwwPictos = {
          600: 'fries',
          700: 'bag',
          875: 'cake',
          900: 'nuggets'
        };

        const bwwShortCal = {
          600: '370–620 Cal*',
          700: '90–590 Cal*',
          875: '860 Cal · $8.49',
          900: '790–820 Cal*'
        };

        const bwwTiersHtml = (bww.tiers || [])
          .map(
            (tier) => `
              <div class="bww-tier-tile ${tier.verifiedLocal ? 'bww-tier-verified' : ''}">
                <div class="dom-tier-top">
                  <span class="bww-tier-pts">${escapeHtml(tier.pointsCost)} pts</span>
                  ${renderPictogramSvg(bwwPictos[tier.pointsCost] || 'bag', 'picto-sm')}
                </div>
                <p class="bww-tier-opts"><strong>${escapeHtml(tier.options)}</strong></p>
                <span class="bww-cal-badge">${escapeHtml(bwwShortCal[tier.pointsCost] || '')}</span>
              </div>
            `
          )
          .join('');

        const bwwNotesList = (bww.tiers || [])
          .map((t) => `<li><strong>${escapeHtml(t.pointsCost)} pts:</strong> ${escapeHtml(t.calorieNote)}</li>`)
          .join('');

        return `
          <article class="redemption-card redemption-card-wide">
            <div class="redemption-card-top">
              <div>
                <span class="chain-pill">${escapeHtml(bww.chain)}</span>
                <h4>5,652 pts · Catalog</h4>
              </div>
              <span class="unverified-chip">Deducted on select · Stack ?</span>
            </div>
            <div class="bww-tiers-grid">
              ${bwwTiersHtml}
            </div>
            <footer class="offer-provenance">
              <details class="inline-mini-drawer">
                <summary>Terms &amp; PDF notes</summary>
                <div class="inline-drawer-body">
                  <p>${escapeHtml(bww.rulesNote)}</p>
                  <ul class="restrictions-list">${bwwNotesList}</ul>
                  <p>${bwwSourcesHtml} · Checked ${escapeHtml(bwwChecked)}</p>
                </div>
              </details>
              <span class="prov-source">${bwwSourcesHtml}</span>
            </footer>
          </article>
        `;
      })()
    : '';

  return `
    <div class="redemption-block" id="point-redemptions">
      <div class="redemption-head-row">
        <h3>Reward Menu (Not a Universal Winner)</h3>
      </div>

      <div class="redemption-grid">
        <article class="redemption-card">
          <div class="redemption-card-top">
            <div>
              <span class="chain-pill">${escapeHtml(mcd.chain)}</span>
              <h4>18,693 pts · 1 / visit</h4>
            </div>
            <span class="base-chip">1 per visit</span>
          </div>
          <div class="redemp-bars-list">
            ${mcdItemsHtml}
          </div>
          <footer class="offer-provenance">
            <details class="inline-mini-drawer">
              <summary>Terms</summary>
              <div class="inline-drawer-body">
                <p>${escapeHtml(mcd.scopeNote)}</p>
                <p>Sausage Biscuit: Breakfast only — NOT lunchtime-available. Checked ${escapeHtml(mcdChecked)}.</p>
              </div>
            </details>
            <span class="prov-source">${mcdRewardsLink}</span>
          </footer>
        </article>

        <article class="redemption-card">
          <div class="redemption-card-top">
            <div>
              <span class="chain-pill">${escapeHtml(dom.chain)}</span>
              <h4>10 pts · Need 20+</h4>
            </div>
            <span class="unverified-chip">Calories unverified</span>
          </div>
          <div class="dom-tiers-grid">
            ${domTiersHtml}
          </div>
          <footer class="offer-provenance">
            <details class="inline-mini-drawer">
              <summary>Terms</summary>
              <div class="inline-drawer-body">
                <p>${escapeHtml(dom.rulesNote)}</p>
                <p>Checked ${escapeHtml(domChecked)}.</p>
              </div>
            </details>
            <span class="prov-source">${domSourcesHtml}</span>
          </footer>
        </article>

        ${bwwCardHtml}
      </div>
    </div>
  `;
}

/**
 * Compact Nearby / Unverified / Regular-Menu cards (filtered by area).
 */
export function renderNearbyChains(nearbyChains, selectedLocation = 'all') {
  if (!nearbyChains || !Array.isArray(nearbyChains.entries) || nearbyChains.entries.length === 0) {
    return '';
  }

  const filteredEntries =
    selectedLocation && selectedLocation !== 'all'
      ? nearbyChains.entries.filter((entry) => entry.area === selectedLocation)
      : nearbyChains.entries;

  if (filteredEntries.length === 0) {
    return `
      <div class="empty-state" role="status">
        <h3>No unverified entries here</h3>
      </div>
    `;
  }

  return filteredEntries
    .map((entry) => {
      const checkedFormatted = formatIsoDate(entry.checkedDate) || entry.checkedDate;
      const areaDisplay = entry.area === 'fredericksburg' ? 'Fredericksburg' : 'King George';
      const locLink = isSafeHttpUrl(entry.locationUrl)
        ? `<a class="source-link" href="${escapeHtml(entry.locationUrl)}" target="_blank" rel="noopener noreferrer">Store ↗</a>`
        : '';

      if (entry.statusType === 'regular-menu' && entry.menuSnapshot) {
        const snap = entry.menuSnapshot;
        const ratio = computeApproxCalPerDollar(snap.caloriesTotal, snap.priceUsd);
        const menuLink = isSafeHttpUrl(snap.sourceUrl)
          ? `<a class="source-link" href="${escapeHtml(snap.sourceUrl)}" target="_blank" rel="noopener noreferrer">Menu ↗</a>`
          : '';

        const tilesHtml = (snap.comboItems || [])
          .map(
            (item) => `
              <div class="combo-tile">
                ${renderPictogramSvg(item.icon)}
                <span class="combo-tile-label">${escapeHtml(item.label.replace(/\s*\([^)]*\)/g, ''))}</span>
              </div>
            `
          )
          .join('<span class="combo-plus" aria-hidden="true">+</span>');

        return `
          <article class="nearby-card nearby-card-menu" id="nearby-${escapeHtml(entry.id)}">
            <div class="nearby-stage" style="background: linear-gradient(135deg, #2B0D14 0%, #8A1228 65%, #C8102E 100%);">
              <div class="stage-top">
                <span class="stage-chain">${escapeHtml(entry.chain)} · ${escapeHtml(areaDisplay)}</span>
                <span class="stage-price">${escapeHtml(formatUsd(snap.priceUsd))}</span>
              </div>
              <div class="combo-row combo-row-3">
                ${tilesHtml}
              </div>
            </div>

            <div class="nearby-body">
              <div class="nearby-head-row">
                <h3 class="nearby-title">${escapeHtml(snap.item)}</h3>
                <span class="nearby-status-badge status-regular">Regular Menu</span>
              </div>

              <div class="card-cal-head">
                <strong>${escapeHtml(snap.caloriesTotal.toLocaleString('en-US'))} Cal</strong>
                <span class="card-cal-ratio">~${escapeHtml(ratio)} Cal/$</span>
              </div>

              <div class="card-foot-bar">
                <details class="card-drawer">
                  <summary>Details</summary>
                  <div class="card-drawer-body">
                    <p>${escapeHtml(entry.location)}</p>
                    <p>${escapeHtml(entry.appDealStatus)}</p>
                    <p>${escapeHtml(snap.caveat)}</p>
                    <p>Checked ${escapeHtml(checkedFormatted)} · ${menuLink} · ${locLink}</p>
                  </div>
                </details>
                <div class="card-foot-link">${menuLink}</div>
              </div>
            </div>
          </article>
        `;
      }

      return `
        <article class="nearby-card nearby-card-compact" id="nearby-${escapeHtml(entry.id)}" style="--nearby-accent: ${escapeHtml(entry.chainColor || '#475569')};">
          <div class="nearby-compact-top">
            <div>
              <span class="cal-chain-label">${escapeHtml(areaDisplay)}</span>
              <h3 class="nearby-title">${escapeHtml(entry.chain)}</h3>
            </div>
            <span class="nearby-status-badge status-pending">${escapeHtml(entry.statusLabel.split('·')[0].trim())}</span>
          </div>

          <div class="card-foot-bar">
            <details class="card-drawer">
              <summary>Details</summary>
              <div class="card-drawer-body">
                <p><strong>${escapeHtml(entry.location)}</strong></p>
                <p>${escapeHtml(entry.appDealStatus)}</p>
                <p>${escapeHtml(entry.pendingNote)}</p>
                <p>Checked ${escapeHtml(checkedFormatted)} · ${locLink}</p>
              </div>
            </details>
            <div class="card-foot-link">${locLink}</div>
          </div>
        </article>
      `;
    })
    .join('');
}
