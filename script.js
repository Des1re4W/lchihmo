let allRecords = [];
let filteredRecords = [];
let currentPage = 1;
let pageSize = 10;
const $ = id => document.getElementById(id);
const API_URL = "https://script.google.com/macros/s/AKfycbyvvxcr1uSMAgflLRhFJCjMnYuy9nQ9MMrJCclHr05l-noAwVtDFgxLz1dUz80sHzk/exec";
// ==========================================
// FORMATTING
// ==========================================
function changePageSize() {
    pageSize = Number($('pageSize').value);
    currentPage = 1;
    updateTable();
}

function changePage(direction) {
    const totalPages = Math.max(
        1,
        Math.ceil(filteredRecords.length / pageSize)
    );

    currentPage += direction;
    currentPage = Math.max(1, Math.min(currentPage, totalPages));

    updateTable();
}
function money(value) {
    return Number(value || 0).toLocaleString('en-PH', {
        style: 'currency',
        currency: 'PHP'
    });
}
// ==========================================
// DASHBOARD STATISTICS
// ==========================================

function numericAmount(value) {
    if (value === null || value === undefined || value === '') {
        return 0;
    }

    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : 0;
    }

    const cleaned = String(value)
        .replace(/[₱,\s]/g, '')
        .replace(/[()]/g, match => match === '(' ? '-' : '');

    const result = Number(cleaned);

    return Number.isFinite(result) ? result : 0;
}

function getRecordTotal(record) {
    if (
        record.total !== null &&
        record.total !== undefined &&
        record.total !== ''
    ) {
        return numericAmount(record.total);
    }

    return numericAmount(record.hospital) +
        numericAmount(record.pf);
}

function getRecordPending(record) {
    // Missing pending amounts are treated as unpaid,
    // consistent with the existing isPaid() function.
    if (
        record.pending === null ||
        record.pending === undefined ||
        record.pending === ''
    ) {
        return getRecordTotal(record);
    }

    return numericAmount(record.pending);
}

function updateStats(records) {
    const patients = new Set();

    let totalBilling = 0;
    let totalCollected = 0;
    let pendingBalance = 0;

    records.forEach(record => {
        const patient = String(record.patient || '')
            .trim()
            .toLowerCase();

        if (patient) {
            patients.add(patient);
        }

        const total = getRecordTotal(record);
        const pending = getRecordPending(record);

        totalBilling += total;
        pendingBalance += pending;
        totalCollected += total - pending;
    });

    $('statPatients').textContent =
        patients.size.toLocaleString('en-PH');

    $('statBilling').textContent = money(totalBilling);
    $('statCollected').textContent = money(totalCollected);
    $('statPending').textContent = money(pendingBalance);
    ['statPatients', 'statBilling', 'statCollected', 'statPending']
        .forEach(id => {
            const element = $(id);

            if (element.dataset.hidden === 'true') {
                element.dataset.original = element.textContent;
                element.textContent = '••••••';
            }
        });
}

// ==========================================
// SHOW / HIDE INDIVIDUAL STATISTICS
// ==========================================

function toggleStat(id, button) {
    const element = $(id);
    const hidden = element.dataset.hidden === 'true';

    if (hidden) {
        element.textContent = element.dataset.original || '0';
        element.dataset.hidden = 'false';
        button.innerHTML = eyeIcon();
        button.title = 'Hide value';
        button.setAttribute('aria-label', 'Hide value');
    } else {
        element.dataset.original = element.textContent;
        element.textContent = '••••••';
        element.dataset.hidden = 'true';
        button.innerHTML = eyeOffIcon();
        button.title = 'Show value';
        button.setAttribute('aria-label', 'Show value');
    }
}

function eyeIcon() {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/>
        <circle cx="12" cy="12" r="3"/>
    </svg>`;
}

function eyeOffIcon() {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="m3 3 18 18"/>
        <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/>
        <path d="M9.9 5.2A11 11 0 0 1 12 5c6.4 0 10 7 10 7a14 14 0 0 1-3 3.8"/>
        <path d="M6.6 6.6C3.6 8.4 2 12 2 12s3.6 7 10 7c1.1 0 2.1-.2 3-.5"/>
    </svg>`;
}
function isPaid(record) {
    const pending = record.pending;

    if (pending === null || pending === undefined || pending === '') {
        return false;
    }

    return Number(pending) === 0;
}
function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[c]);
}

// Supports dates displayed as MM/DD/YYYY.
function getDateParts(value) {
    const match = String(value).match(
        /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/
    );

    if (!match) return null;

    const month = Number(match[1]);
    const day = Number(match[2]);
    const year = Number(match[3]);

    const date = new Date(year, month - 1, day);

    if (
        date.getFullYear() !== year ||
        date.getMonth() !== month - 1 ||
        date.getDate() !== day
    ) return null;

    return { month, year };
}

// ==========================================
// LOAD BILLING DATA FROM GOOGLE SHEETS API
// ==========================================
let billingScript = null;
let billingTimeout = null;

function loadData() {
    const loading = $('loading');
    const error = $('errorMessage');

    loading.classList.remove('hidden');
    error.classList.add('hidden');

    // Remove previous request
    if (billingScript) {
        billingScript.remove();
        billingScript = null;
    }

    clearTimeout(billingTimeout);

    // Global callback for Google Apps Script
    window.handleBillingResponse = function (data) {
        clearTimeout(billingTimeout);

        loading.classList.add('hidden');

        if (billingScript) {
            billingScript.remove();
            billingScript = null;
        }

        delete window.handleBillingResponse;

        if (!data || !data.success) {
            showError(data?.message || 'Unable to retrieve billing records.');
            return;
        }

        allRecords = Array.isArray(data.records)
            ? data.records
            : [];

        populateHmos(data.hmos || []);
        populateYears();
        render();

        console.log('HMO CONNECTION SUCCESSFUL');
        console.log('Available HMO:', data.hmos);
        console.log('Total Records:', allRecords.length);
        console.log('Sheet Statistics:', data.sheetStats || []);
    };

    billingScript = document.createElement('script');

    billingScript.src =
        API_URL +
        '?action=getBillingData' +
        '&callback=handleBillingResponse' +
        '&_=' + Date.now();

    billingScript.onerror = function () {
        clearTimeout(billingTimeout);
        loading.classList.add('hidden');

        delete window.handleBillingResponse;

        showError('Unable to connect to Google Apps Script.');

        billingScript?.remove();
        billingScript = null;
    };

    document.body.appendChild(billingScript);

    billingTimeout = setTimeout(function () {
        if (billingScript) {
            billingScript.remove();
            billingScript = null;
        }

        delete window.handleBillingResponse;

        loading.classList.add('hidden');
        showError('Google Apps Script request timed out.');
    }, 30000);
}



// ==========================================
// INITIALIZE WEBSITE
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    loadData();
}, { once: true });

// ==========================================
// HMO FILTER
// ==========================================

function populateHmos(hmos) {
    const select = $('hmoFilter');
    const previous = select.value;

    select.innerHTML = '<option value="ALL">All HMO</option>';

    hmos.forEach(hmo => {
        const option = document.createElement('option');
        option.value = hmo;
        option.textContent = hmo;
        select.appendChild(option);
    });

    if (hmos.includes(previous)) {
        select.value = previous;
    }
}

// ==========================================
// YEAR FILTER
// ==========================================

function populateYears() {
    const select = $('yearFilter');
    const previous = select.value;

    const years = [...new Set(
        allRecords
            .map(r => getDateParts(r.date)?.year)
            .filter(Boolean)
    )].sort((a, b) => b - a);

    select.innerHTML = '<option value="ALL">All Years</option>';

    years.forEach(year => {
        const option = document.createElement('option');
        option.value = year;
        option.textContent = year;
        select.appendChild(option);
    });

    if (years.includes(Number(previous))) {
        select.value = previous;
    }
}

// ==========================================
// FILTER AND RENDER
// ==========================================

function render() {

    const month = $('monthFilter').value;
    const year = $('yearFilter').value;
    const hmo = $('hmoFilter').value;
    const status = $('statusFilter').value;
    const search = $('searchInput').value.toLowerCase().trim();

    filteredRecords = allRecords.filter(r => {
        const parts = getDateParts(r.date);

        if (!parts) return false;

        if (
            month !== 'ALL' &&
            String(parts.month).padStart(2, '0') !== month
        ) return false;

        if (
            year !== 'ALL' &&
            parts.year !== Number(year)
        ) return false;

        if (
            hmo !== 'ALL' &&
            r.sheet !== hmo
        ) return false;

        if (status === 'PAID' && !isPaid(r)) return false;
        if (status === 'UNPAID' && isPaid(r)) return false;

        const searchable = [
            r.patient,
            r.doctor,
            r.sheet,
            r.checkNumber
        ].join(' ').toLowerCase();

        if (search && !searchable.includes(search)) {
            return false;
        }

        return true;
    });
    updateStats(filteredRecords);
    updateTable();
}


// ==========================================
// BILLING TABLE
// ==========================================
function updateTable() {
    const body = $('billingTable');

    const totalRecords = filteredRecords.length;
    const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));

    currentPage = Math.min(currentPage, totalPages);

    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = Math.min(startIndex + pageSize, totalRecords);

    const pageRecords = filteredRecords.slice(startIndex, endIndex);

    if (!pageRecords.length) {
        body.innerHTML = `
      <tr>
        <td colspan="10" style="text-align:center;padding:35px">
          No billing records found.
        </td>
      </tr>
    `;
    } else {
        body.innerHTML = pageRecords.map(r => `
      <tr>
        <td class="patient-name">${escapeHTML(r.patient)}</td>
        <td>${escapeHTML(r.date)}</td>
        <td>${escapeHTML(r.sheet)}</td>
        <td>${escapeHTML(r.doctor || '—')}</td>
        <td class="amount">${money(r.hospital)}</td>
        <td class="amount">${money(r.pf)}</td>
        <td class="amount"><b>${money(r.total)}</b></td>
        <td class="amount">${money(r.pending)}</td>
        <td>
        <span class="status ${isPaid(r) ? 'paid' : 'unpaid'}">
            ${isPaid(r) ? 'PAID' : 'UNPAID'}
        </span>
        </td>
        <td>${escapeHTML(r.checkNumber || '—')}</td>
      </tr>
    `).join('');
    }

    $('recordCount').textContent =
        `Showing ${totalRecords ? startIndex + 1 : 0}–${endIndex} of ${totalRecords} records`;

    $('paginationInfo').textContent =
        `${totalRecords.toLocaleString()} total records`;

    $('pageInfo').textContent =
        `Page ${currentPage} of ${totalPages}`;

    $('prevPage').disabled = currentPage <= 1;
    $('nextPage').disabled = currentPage >= totalPages;
}

// ==========================================
// CLEAR FILTERS
// ==========================================

function clearFilters() {
    $('monthFilter').value = 'ALL';
    $('yearFilter').value = 'ALL';
    $('hmoFilter').value = 'ALL';
    $('statusFilter').value = 'ALL';
    $('searchInput').value = '';

    render();
}


// ==========================================
// ERROR MESSAGE
// ==========================================

function showError(message) {
    $('errorMessage').textContent = message;
    $('errorMessage').classList.remove('hidden');
}
