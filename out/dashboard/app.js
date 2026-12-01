let currentTab = 'pretoken';
let sortCol = 'rank';
let sortAsc = true;
let sortColLive = 'mcap_usd';
let sortAscLive = false;

document.addEventListener('DOMContentLoaded', () => {
    initDashboard();
});

function initDashboard() {
    if (!boardData) return;
    document.getElementById('as-of-date').textContent = 'As of: ' + boardData.as_of;
    
    if (boardData.regression) {
        const reg = boardData.regression;
        document.getElementById('method-formula').textContent = reg.formula;
        document.getElementById('method-r2').textContent = reg.rSquared.toFixed(3);
        document.getElementById('method-loo').textContent = reg.looRSquared.toFixed(3);
        document.getElementById('method-sd').textContent = reg.stdDev.toFixed(3);
    }

    const categories = new Set();
    boardData.rows.forEach(p => p.category && categories.add(p.category));
    boardData.live.forEach(p => p.category && categories.add(p.category));

    const catSelect = document.getElementById('filter-category');
    Array.from(categories).sort().forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        catSelect.appendChild(opt);
    });

    document.getElementById('count-pretoken').textContent = boardData.rows.length;
    document.getElementById('count-live').textContent = boardData.live.length;

    applyFilters();
}

function switchTab(tab) {
    currentTab = tab;
    document.getElementById('tab-pretoken').classList.toggle('active', tab === 'pretoken');
    document.getElementById('tab-live').classList.toggle('active', tab === 'live');
    document.getElementById('view-pretoken').classList.toggle('hidden', tab !== 'pretoken');
    document.getElementById('view-live').classList.toggle('hidden', tab !== 'live');
    applyFilters();
}

function getAgeDays(listedAt, asOfStr) {
    if (!listedAt) return 0;
    const asOf = new Date(asOfStr);
    const listed = new Date(listedAt);
    return Math.max(0, Math.floor((asOf - listed) / (1000 * 60 * 60 * 24)));
}

function formatUSD(val) {
    if (val === null || val === undefined) return 'N/A';
    if (val >= 1e9) return '$' + (val / 1e9).toFixed(2) + 'B';
    if (val >= 1e6) return '$' + (val / 1e6).toFixed(2) + 'M';
    if (val >= 1e3) return '$' + (val / 1e3).toFixed(0) + 'K';
    return '$' + val.toFixed(0);
}

function handleSort(col) {
    if (sortCol === col) {
        sortAsc = !sortAsc;
    } else {
        sortCol = col;
        sortAsc = (col === 'rank' || col === 'name');
    }
    updateSortIndicators();
    applyFilters();
}

function handleSortLive(col) {
    if (sortColLive === col) {
        sortAscLive = !sortAscLive;
    } else {
        sortColLive = col;
        sortAscLive = (col === 'name' || col === 'category');
    }
    updateSortIndicatorsLive();
    applyFilters();
}

function updateSortIndicators() {
    ['rank', 'name', 'valuation', 'tvl_usd', 'change_7d', 'age'].forEach(col => {
        const el = document.getElementById('sort-' + col);
        if (el) {
            el.textContent = (sortCol === col) ? (sortAsc ? '▲' : '▼') : '';
        }
    });
}

function updateSortIndicatorsLive() {
    ['mcap_usd', 'name', 'tvl_usd', 'category'].forEach(col => {
        const el = document.getElementById('sort-live-' + col);
        if (el) {
            el.textContent = (sortColLive === col) ? (sortAscLive ? '▲' : '▼') : '';
        }
    });
}

function applyFilters() {
    if (!boardData) return;
    const search = document.getElementById('search-input').value.toLowerCase().trim();
    const cat = document.getElementById('filter-category').value;
    const tier = document.getElementById('filter-tier').value;

    if (currentTab === 'pretoken') {
        let filtered = boardData.rows.filter(p => {
            if (search && !p.name.toLowerCase().includes(search) && !p.category.toLowerCase().includes(search) && !p.slug.toLowerCase().includes(search)) return false;
            if (cat && p.category !== cat) return false;
            if (tier && p.tier !== tier) return false;
            return true;
        });

        filtered.sort((a, b) => {
            let valA, valB;
            if (sortCol === 'age') {
                valA = getAgeDays(a.listed_at, boardData.as_of);
                valB = getAgeDays(b.listed_at, boardData.as_of);
            } else {
                valA = a[sortCol];
                valB = b[sortCol];
            }
            if (valA === null || valA === undefined) valA = 0;
            if (valB === null || valB === undefined) valB = 0;
            if (valA < valB) return sortAsc ? -1 : 1;
            if (valA > valB) return sortAsc ? 1 : -1;
            return 0;
        });

        renderPretokenTable(filtered);
    } else {
        let filtered = boardData.live.filter(p => {
            if (search && !p.name.toLowerCase().includes(search) && !p.category.toLowerCase().includes(search)) return false;
            if (cat && p.category !== cat) return false;
            return true;
        });

        filtered.sort((a, b) => {
            let valA = a[sortColLive];
            let valB = b[sortColLive];
            if (valA === null || valA === undefined) valA = 0;
            if (valB === null || valB === undefined) valB = 0;
            if (valA < valB) return sortAscLive ? -1 : 1;
            if (valA > valB) return sortAscLive ? 1 : -1;
            return 0;
        });

        renderLiveTable(filtered);
    }
}

function renderPretokenTable(list) {
    const tbody = document.getElementById('pretoken-tbody');
    tbody.innerHTML = '';

    list.forEach(p => {
        const tr = document.createElement('tr');
        tr.className = 'row-clickable';
        tr.onclick = () => openDetail(p.slug);

        const ageDays = getAgeDays(p.listed_at, boardData.as_of);
        const change7d = p.change_7d !== null ? p.change_7d : 0;
        const changeClass = change7d >= 0 ? 'change-pos' : 'change-neg';
        const changeSign = change7d >= 0 ? '+' : '';

        tr.innerHTML = `
            <td><strong>#${p.rank}</strong></td>
            <td>
                <strong>${escapeHtml(p.name)}</strong>
                ${p.is_watchlist ? '<span class="watchlist-star" title="Watchlist Protocol">★</span>' : ''}
            </td>
            <td class="val-primary">${formatUSD(p.implied_value_usd)}</td>
            <td>${formatUSD(p.tvl_usd)}</td>
            <td class="${changeClass}">${changeSign}${change7d.toFixed(1)}%</td>
            <td>${ageDays} d</td>
            <td><span class="tier-badge tier-${p.tier}">${p.tier}</span></td>
            <td><button class="btn-view" onclick="event.stopPropagation(); openDetail('${p.slug}')">Detail</button></td>
        `;
        tbody.appendChild(tr);
    });
}

function renderLiveTable(list) {
    const tbody = document.getElementById('live-tbody');
    tbody.innerHTML = '';

    list.forEach(p => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="val-primary">${formatUSD(p.mcap_usd)}</td>
            <td><strong>${escapeHtml(p.name)}</strong></td>
            <td>${formatUSD(p.tvl_usd)}</td>
            <td>${escapeHtml(p.category)}</td>
        `;
        tbody.appendChild(tr);
    });
}

function openDetail(slug) {
    const p = boardData.rows.find(x => x.slug === slug);
    if (!p) return;

    const reg = boardData.regression;
    const logTvl = Math.log(p.tvl_usd);
    const estLogMcap = reg.intercept + reg.slope * logTvl;
    const estimate = Math.exp(estLogMcap);

    const change7d = (p.change_7d || 0) / 100;
    let growth = 1 + 0.5 * change7d;
    growth = Math.max(0.4, Math.min(2.2, growth));

    const ageDays = getAgeDays(p.listed_at, boardData.as_of);
    const maturity = Math.min(1.0, 0.6 + 0.4 * (ageDays / 1095));

    const recomputedValuation = estimate * growth * maturity;

    const detailBody = document.getElementById('detail-body');
    detailBody.innerHTML = `
        <div class="detail-header">
            <h2>
                ${escapeHtml(p.name)}
                <span class="tier-badge tier-${p.tier}">${p.tier}</span>
                ${p.is_watchlist ? '<span class="watchlist-star">★ Watchlist</span>' : ''}
            </h2>
            <div style="color: var(--text-secondary); font-size: 0.9rem; margin-top: 4px;">
                Category: <strong>${escapeHtml(p.category)}</strong> | Chains: <strong>${escapeHtml(p.chains ? p.chains.join(', ') : 'N/A')}</strong>
            </div>
        </div>

        <div class="detail-grid">
            <div class="detail-box">
                <h3>Valuation & Model Breakdown</h3>
                <ul>
                    <li><span>Implied Valuation:</span> <strong class="val-primary">${formatUSD(recomputedValuation)}</strong></li>
                    <li><span>Base Estimate (Regression):</span> <strong>${formatUSD(estimate)}</strong></li>
                    <li><span>TVL:</span> <strong>${formatUSD(p.tvl_usd)}</strong></li>
                    <li><span>7d Change:</span> <strong>${(p.change_7d || 0).toFixed(2)}%</strong></li>
                    <li><span>Growth Multiplier:</span> <strong>${growth.toFixed(3)}x</strong></li>
                    <li><span>Protocol Age:</span> <strong>${ageDays} days</strong></li>
                    <li><span>Maturity Multiplier:</span> <strong>${maturity.toFixed(3)}x</strong></li>
                </ul>
            </div>

            <div class="detail-box">
                <h3>6-Step Airdrop Strategy</h3>
                <ol class="airdrop-list">
                    ${p.farm_steps ? p.farm_steps.map(step => `<li>${escapeHtml(step)}</li>`).join('') : ''}
                </ol>
            </div>
        </div>
    `;

    document.getElementById('detail-modal').classList.remove('hidden');
}

function closeDetail() {
    document.getElementById('detail-modal').classList.add('hidden');
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}