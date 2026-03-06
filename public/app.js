const API_BASE = window.location.origin;
if (API_BASE === 'null' || API_BASE.startsWith('file:')) {
  console.error('Open the app from the server: http://localhost:3000 (run npm start first)');
}

function api(path, options = {}) {
  const url = path.startsWith('http') ? path : API_BASE + path;
  const isForm = options.body instanceof FormData;
  const headers = isForm ? {} : { 'Content-Type': 'application/json' };
  if (options.headers) Object.assign(headers, options.headers);
  const body = options.body !== undefined
    ? (isForm ? options.body : JSON.stringify(options.body))
    : undefined;
  return fetch(url, {
    method: options.method || 'GET',
    headers,
    body,
  }).then(async (res) => {
    const text = await res.text();
    const data = (text && text.trim()) ? (() => { try { return JSON.parse(text); } catch (_) { return {}; } })() : {};
    if (!res.ok) throw new Error(data.error || data.message || res.statusText || 'Request failed');
    return data;
  });
}

function toast(message, type = 'success') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = 'toast ' + type;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3500);
}

// Tabs
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(tab.dataset.tab).classList.add('active');
    if (tab.dataset.tab === 'resumes') loadResumes();
    if (tab.dataset.tab === 'jobs') loadJobs();
    if (tab.dataset.tab === 'upload') {
      loadMatchSelects();
      loadMatchSpecificationOptions();
    }
    if (tab.dataset.tab === 'specifications') loadSpecifications();
  });
});

// ---- Upload & Match (main flow) ----
function loadMatchSelects() {
  Promise.all([api('/jobs'), api('/resumes')]).then(([jobs, resumes]) => {
    const jobOpts = '<option value="">Select a job (JD)</option>' + (jobs || []).map((j) => `<option value="${j._id}">${j.title || j._id}</option>`).join('');
    const resumeOpts = (resumes || []).map((r) => `<option value="${r._id}">${r.candidateId || r._id}</option>`).join('') || '<option value="">No resumes</option>';
    const selJob = document.getElementById('match-job');
    const selResumes = document.getElementById('match-resumes');
    if (selJob) selJob.innerHTML = jobOpts;
    if (selResumes) selResumes.innerHTML = resumeOpts;
  }).catch((e) => toast(e.message, 'error'));
}

function setupDropZone(zoneId, inputId, filesElId, multiple) {
  const zone = document.getElementById(zoneId);
  const input = document.getElementById(inputId);
  const filesEl = document.getElementById(filesElId);
  if (!zone || !input) return;

  function updateUI() {
    const files = input.files;
    const hasFiles = files && files.length > 0;
    zone.classList.toggle('has-files', hasFiles);
    if (filesEl) {
      if (hasFiles) {
        const names = multiple ? Array.from(files).map((f) => f.name) : [files[0].name];
        filesEl.textContent = names.length > 2 ? `${names.length} files: ${names.slice(0, 2).join(', ')}…` : names.join(', ');
      } else filesEl.textContent = '';
    }
  }

  zone.addEventListener('click', (e) => { if (e.target !== input) input.click(); });
  zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', updateUI);

  zone.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.add('drag-over'); });
  zone.addEventListener('dragleave', (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.remove('drag-over'); });
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    zone.classList.remove('drag-over');
    const dt = e.dataTransfer;
    if (!dt || !dt.files.length) return;
    const files = multiple ? dt.files : (dt.files.length ? [dt.files[0]] : []);
    const dT = new DataTransfer();
    for (let i = 0; i < files.length; i++) dT.items.add(files[i]);
    input.files = dT.files;
    updateUI();
  });
}

setupDropZone('drop-zone-resumes', 'upload-resumes-input', 'drop-zone-resumes-files', true);
setupDropZone('drop-zone-jd', 'upload-jd-input', 'drop-zone-jd-files', false);

document.getElementById('upload-resumes-btn').addEventListener('click', () => {
  const input = document.getElementById('upload-resumes-input');
  if (!input.files || input.files.length === 0) {
    toast('Select one or more PDF/TXT files', 'error');
    return;
  }
  const fd = new FormData();
  for (let i = 0; i < input.files.length; i++) fd.append('resumes', input.files[i]);
  document.getElementById('upload-resumes-status').textContent = 'Uploading...';
  api('/upload/resumes', { method: 'POST', body: fd })
    .then((data) => {
      const ok = (data.results || []).filter((r) => r.id).length;
      const err = (data.results || []).filter((r) => r.error).length;
      document.getElementById('upload-resumes-status').textContent = `Uploaded ${ok} resume(s).${err ? ' ' + err + ' failed.' : ''}`;
      input.value = '';
      const zone = document.getElementById('drop-zone-resumes');
      const filesEl = document.getElementById('drop-zone-resumes-files');
      if (zone) zone.classList.remove('has-files');
      if (filesEl) filesEl.textContent = '';
      loadMatchSelects();
      toast(`Uploaded ${ok} resume(s)`);
    })
    .catch((e) => {
      document.getElementById('upload-resumes-status').textContent = '';
      toast(e.message, 'error');
    });
});

document.getElementById('upload-jd-btn').addEventListener('click', () => {
  const input = document.getElementById('upload-jd-input');
  if (!input.files || input.files.length === 0) {
    toast('Select a PDF or TXT file for JD', 'error');
    return;
  }
  const fd = new FormData();
  fd.append('jd', input.files[0]);
  document.getElementById('upload-jd-status').textContent = 'Uploading...';
  api('/upload/jd', { method: 'POST', body: fd })
    .then((data) => {
      const ex = data.extracted || {};
      const parts = [`JD uploaded: ${data.title || data.id}`];
      if (ex.coreSkills || ex.secondarySkills || ex.minExperienceYears || ex.education) {
        parts.push(` (${ex.coreSkills || 0} core + ${ex.secondarySkills || 0} secondary skills, ${ex.minExperienceYears ?? 0} yrs exp, ${ex.education || 0} education)`);
      }
      document.getElementById('upload-jd-status').textContent = parts.join('');
      input.value = '';
      const zone = document.getElementById('drop-zone-jd');
      const filesEl = document.getElementById('drop-zone-jd-files');
      if (zone) zone.classList.remove('has-files');
      if (filesEl) filesEl.textContent = '';
      loadMatchSelects();
      toast('JD uploaded and requirements extracted');
    })
    .catch((e) => {
      document.getElementById('upload-jd-status').textContent = '';
      toast(e.message, 'error');
    });
});

let lastMatchResults = [];
let lastMatchResultsRaw = [];
let lastMatchJobTitle = '';
let lastMatchJobRequirements = null;
let matchSpecifications = [];
const matchSpecResumeSearchCache = new Map();
const matchSpecResumeFetchInFlight = new Map();
const matchSpecResumeFullLoaded = new Set();

function normalizeSpecText(value) {
  return String(value || '').toLowerCase().trim();
}

function buildSearchTextFromResumeLike(resume) {
  const extracted = (resume && resume.extracted) || {};
  const extSkills = Array.isArray(extracted.skills) ? extracted.skills.map((s) => (typeof s === 'string' ? s : s?.name)) : [];
  const extEducation = Array.isArray(extracted.education) ? extracted.education.map((e) => [e?.degree, e?.field, e?.institution].filter(Boolean).join(' ')) : [];
  const extProjects = Array.isArray(extracted.projects) ? extracted.projects.flatMap((p) => [p?.title, p?.description, ...((p && p.technologies) || [])]) : [];
  return [
    resume?.rawText || '',
    resume?.name || '',
    resume?.email || '',
    resume?.mobile || '',
    ...extSkills,
    ...extEducation,
    ...extProjects,
  ].join(' ').toLowerCase();
}

function seedSearchCacheFromMatchResults(results) {
  (results || []).forEach((r) => {
    if (!r || !r.resumeId || matchSpecResumeSearchCache.has(String(r.resumeId))) return;
    const ext = r.resumeExtracted || {};
    const pseudoResume = {
      rawText: '',
      name: r.name || '',
      email: r.email || '',
      mobile: r.mobile || '',
      extracted: {
        skills: ext.skills || [],
        education: ext.education || [],
        projects: ext.projects || [],
      },
    };
    const id = String(r.resumeId);
    matchSpecResumeSearchCache.set(id, buildSearchTextFromResumeLike(pseudoResume));
    // Seeded from match output only; not full resume content.
    matchSpecResumeFullLoaded.delete(id);
  });
}

function ensureSearchTextForResumeIds(resumeIds) {
  const ids = Array.from(new Set((resumeIds || []).map((id) => String(id)).filter(Boolean)));
  if (ids.length === 0) return Promise.resolve();
  const pending = ids.map((id) => {
    if (matchSpecResumeFullLoaded.has(id)) return Promise.resolve();
    if (matchSpecResumeFetchInFlight.has(id)) return matchSpecResumeFetchInFlight.get(id);
    const p = api('/resumes/' + id)
      .then((resume) => {
        matchSpecResumeSearchCache.set(id, buildSearchTextFromResumeLike(resume || {}));
        matchSpecResumeFullLoaded.add(id);
      })
      .catch(() => {
        matchSpecResumeSearchCache.set(id, '');
        matchSpecResumeFullLoaded.add(id);
      })
      .finally(() => {
        matchSpecResumeFetchInFlight.delete(id);
      });
    matchSpecResumeFetchInFlight.set(id, p);
    return p;
  });
  return Promise.all(pending).then(() => undefined);
}

function matchesSpecification(searchText, spec) {
  const keywords = (spec?.keywords || []).map(normalizeSpecText).filter(Boolean);
  if (keywords.length === 0) return false;
  const source = normalizeSpecText(searchText);
  return keywords.every((kw) => source.includes(kw));
}

function selectedSpecification() {
  const filterEl = document.getElementById('match-spec-filter');
  const selectedId = filterEl?.value || '';
  if (!selectedId) return null;
  return (matchSpecifications || []).find((s) => String(s._id) === String(selectedId)) || null;
}

function renderMatchSpecificationOptions() {
  const filterEl = document.getElementById('match-spec-filter');
  if (!filterEl) return;
  const selectedValue = filterEl.value || '';
  const options = ['<option value="">All candidates</option>'].concat(
    (matchSpecifications || []).map((spec) => {
      const label = (spec?.name && String(spec.name).trim()) || ((spec?.keywords || []).slice(0, 3).join(', ')) || 'Specification';
      return `<option value="${spec._id}">${escapeHtml(label)}</option>`;
    })
  );
  filterEl.innerHTML = options.join('');
  const hasSelected = (matchSpecifications || []).some((s) => String(s._id) === String(selectedValue));
  filterEl.value = hasSelected ? selectedValue : '';
}

function loadMatchSpecificationOptions() {
  return api('/specifications')
    .then((list) => {
      matchSpecifications = Array.isArray(list) ? list : [];
      renderMatchSpecificationOptions();
    })
    .catch(() => {
      matchSpecifications = [];
      renderMatchSpecificationOptions();
    });
}

function applySpecificationFilter(results) {
  const spec = selectedSpecification();
  const all = results || [];
  if (!spec) return { filtered: all, filterHint: '' };

  const candidateIds = all.filter((r) => !r?.error && r?.resumeId).map((r) => String(r.resumeId));
  const missing = candidateIds.filter((id) => !matchSpecResumeFullLoaded.has(id));
  if (missing.length > 0) {
    ensureSearchTextForResumeIds(missing).then(() => {
      const current = selectedSpecification();
      if (current && String(current._id) === String(spec._id) && lastMatchResultsRaw.length > 0) {
        renderMatchResultsTable(lastMatchResultsRaw, lastMatchJobTitle, lastMatchJobRequirements);
      }
    });
    return {
      filtered: [],
      filterHint: `Applying "${spec.name || 'selected specification'}" filter...`,
    };
  }

  const filtered = all.filter((r) => {
    if (r?.error || !r?.resumeId) return false;
    const searchText = matchSpecResumeSearchCache.get(String(r.resumeId)) || '';
    return matchesSpecification(searchText, spec);
  });
  const label = spec.name || (spec.keywords || []).slice(0, 3).join(', ') || 'selected specification';
  return {
    filtered,
    filterHint: `Filtered by "${label}": ${filtered.length} of ${candidateIds.length} candidate(s).`,
  };
}

function applyMatchSearchFilter(results) {
  const q = (document.getElementById('match-search')?.value || '').trim().toLowerCase();
  const all = results || [];
  if (!q) return { filtered: all, filterHint: '' };
  const filtered = all.filter((r) => {
    if (!r || r.error) return false;
    const ext = r.resumeExtracted || {};
    const searchBlob = [
      r.name || '',
      r.candidateId || '',
      r.resumeId || '',
      r.email || '',
      r.mobile || '',
      ...(Array.isArray(ext.skills) ? ext.skills : []),
      ...(Array.isArray(ext.education) ? ext.education : []),
      ...(ext.experienceYears != null ? [String(ext.experienceYears)] : []),
      ...(Array.isArray(ext.projects) ? ext.projects.map((p) => p.display || p.title || '') : []),
    ].join(' ').toLowerCase();
    return searchBlob.includes(q);
  });
  return {
    filtered,
    filterHint: `Search "${q}": ${filtered.length} of ${all.filter((r) => !r?.error).length} candidate(s).`,
  };
}

// Export columns (match the Match Result table: empty when no data)
const MATCH_EXPORT_HEADERS = [
  'Sl.No', 'Candidate Reference', 'Date of Profile Receive', 'Skills', 'Email ID', 'Mobile No', 'Education', 'Position',
  'Total Experience', 'C CTC', 'E CTC', 'C Location', 'Notice Period', 'Date of Interview', 'Interview Status', 'Remarks', 'NCPL DOJ',
];

function getMatchExportRows() {
  const jobTitle = lastMatchJobTitle || '';
  return (lastMatchResults || [])
    .filter((r) => !r.error)
    .map((r, index) => {
      const ext = r.resumeExtracted || {};
      const education = Array.isArray(ext.education) ? ext.education.join('; ') : (ext.education != null ? String(ext.education) : '');
      const totalExp = ext.experienceYears != null && ext.experienceYears !== '' ? String(ext.experienceYears) : '';
      return [
        String(index + 1),
        r.name || r.candidateId || r.resumeId || '', // Name / Candidate Reference (extracted from resume)
        '', // Date of Profile Receive
        '', // Skills (extracted from resume)
        r.email || '', // Email ID (extracted from resume)
        r.mobile || '', // Mobile No (extracted from resume)
        education, // Education (extracted: degree, field, institution)
        jobTitle,
        totalExp,
        '', // C CTC
        '', // E CTC
        '', // C Location
        '', // Notice Pe
        '', // Date of In
        '', // Interview Status
        '', // Remarks
        '', // NCPL DOJ
      ];
    });
}

function escapeCsvCell(val) {
  const s = val == null ? '' : String(val);
  if (/["\r\n,]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function exportMatchExcel() {
  const rows = getMatchExportRows();
  if (rows.length === 0) {
    toast('No match results to export', 'error');
    return;
  }
  const btnExcel = document.getElementById('match-export-excel');
  const btnPdf = document.getElementById('match-export-pdf');
  if (btnExcel) btnExcel.disabled = true;
  if (btnPdf) btnPdf.disabled = true;
  toast('Exporting…');
  const reenable = () => {
    setTimeout(() => {
      if (btnExcel) btnExcel.disabled = lastMatchResults.length === 0;
      if (btnPdf) btnPdf.disabled = lastMatchResults.length === 0;
    }, 300);
  };
  if (typeof XLSX !== 'undefined') {
    const data = [MATCH_EXPORT_HEADERS].concat(rows);
    const ws = XLSX.utils.aoa_to_sheet(data);
    const colWidths = MATCH_EXPORT_HEADERS.map((_, i) => ({ wch: Math.min(Math.max(rows.reduce((w, r) => Math.max(w, String(r[i] || '').length), 8), 10), 40) }));
    ws['!cols'] = colWidths;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Match Results');
    XLSX.writeFile(wb, `match-results-${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast('Excel (.xlsx) exported');
    reenable();
    return;
  }
  const csv = '\uFEFF' + [MATCH_EXPORT_HEADERS.map(escapeCsvCell).join(',')]
    .concat(rows.map((row) => row.map(escapeCsvCell).join(',')))
    .join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `match-results-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast('Excel (CSV) exported');
  reenable();
}

function exportMatchPdf() {
  const rows = getMatchExportRows();
  if (rows.length === 0) {
    toast('No match results to export', 'error');
    return;
  }
  const btnExcel = document.getElementById('match-export-excel');
  const btnPdf = document.getElementById('match-export-pdf');
  if (btnExcel) btnExcel.disabled = true;
  if (btnPdf) btnPdf.disabled = true;
  toast('Exporting…');
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.autoTable({
    head: [MATCH_EXPORT_HEADERS],
    body: rows,
    startY: 18,
    styles: { fontSize: 6 },
    headStyles: { fillColor: [60, 60, 60], fontSize: 6 },
    margin: { left: 10, right: 10 },
    tableWidth: 'auto',
  });
  doc.save(`match-results-${new Date().toISOString().slice(0, 10)}.pdf`);
  toast('PDF exported');
  setTimeout(() => {
    if (btnExcel) btnExcel.disabled = lastMatchResults.length === 0;
    if (btnPdf) btnPdf.disabled = lastMatchResults.length === 0;
  }, 300);
}

function sortMatchResults(results, sortBy) {
  if (!results || results.length === 0) return results;
  const key = document.getElementById('match-sort-by')?.value || 'score-desc';
  const sorted = results.slice();
  if (key === 'score-desc') sorted.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  else if (key === 'score-asc') sorted.sort((a, b) => (a.score ?? 0) - (b.score ?? 0));
  else if (key === 'name-asc') sorted.sort((a, b) => String((a.name || a.candidateId || a.resumeId) || '').localeCompare(String((b.name || b.candidateId || b.resumeId) || '')));
  else if (key === 'name-desc') sorted.sort((a, b) => String((b.name || b.candidateId || b.resumeId) || '').localeCompare(String((a.name || a.candidateId || a.resumeId) || '')));
  return sorted;
}

function renderMatchResultsTable(results, jobTitle, jobRequirements) {
  lastMatchJobTitle = jobTitle || '';
  lastMatchJobRequirements = jobRequirements || null;
  lastMatchResultsRaw = results || [];
  seedSearchCacheFromMatchResults(lastMatchResultsRaw);
  const specFilter = applySpecificationFilter(lastMatchResultsRaw);
  const searchFilter = applyMatchSearchFilter(specFilter.filtered);
  const sorted = sortMatchResults(searchFilter.filtered, document.getElementById('match-sort-by')?.value);
  lastMatchResults = sorted;
  const hint = document.getElementById('match-results-hint');
  const table = document.getElementById('match-results-table');
  const btnExcel = document.getElementById('match-export-excel');
  const btnPdf = document.getElementById('match-export-pdf');
  if (btnExcel) btnExcel.disabled = !sorted.length;
  if (btnPdf) btnPdf.disabled = !sorted.length;
  hint.classList.add('hidden');
  const allZero = sorted.every((r) => !r.error && (r.score === 0 || r.score == null));
  const zeroHint = allZero && sorted.length > 0
    ? '<p class="hint" style="margin-top:0.5rem;">Scores are 0 because this job has no requirements set. Open the <strong>Jobs</strong> tab, select the job, and add Core skills, Min experience, and Education, then run match again.</p>'
    : '';
  const specHint = specFilter.filterHint ? `<p class="hint" style="margin-top:0.5rem;">${escapeHtml(specFilter.filterHint)}</p>` : '';
  const searchHint = searchFilter.filterHint ? `<p class="hint" style="margin-top:0.5rem;">${escapeHtml(searchFilter.filterHint)}</p>` : '';
  table.innerHTML = sorted.length === 0
    ? specHint + searchHint + '<p class="hint">No results.</p>'
    : specHint + searchHint + zeroHint + `<table class="results-table"><thead><tr><th>Candidate</th><th>Score</th><th>Breakdown</th><th>Resume</th></tr></thead><tbody>${
        sorted.map((r, i) => {
          if (r.error) return `<tr><td>${r.resumeId}</td><td colspan="3" class="error">${r.error}</td></tr>`;
          const b = r.breakdown || {};
          const br = `core ${(b.core ?? 0).toFixed(2)} · sec ${(b.secondary ?? 0).toFixed(2)} · exp ${(b.experience ?? 0).toFixed(2)} · proj ${(b.projects ?? 0).toFixed(2)} · edu ${(b.education ?? 0).toFixed(2)}`;
          const name = r.name || r.candidateId || r.resumeId;
          const rid = r.resumeId;
          const fn = (r.candidateId || rid) + '.pdf';
          return `<tr><td><button type="button" class="candidate-detail-btn" data-index="${i}">${name}</button></td><td><strong>${r.score}/100</strong></td><td class="breakdown">${br}</td><td class="match-resume-actions"><button type="button" class="btn-link btn-view-match" data-id="${rid}">View</button> <button type="button" class="btn-link btn-download-match" data-id="${rid}" data-filename="${fn}">Download</button></td></tr>`;
        }).join('')
      }</tbody></table>`;
  table.querySelectorAll('.candidate-detail-btn').forEach((btn) => {
    btn.addEventListener('click', () => showMatchDetail(parseInt(btn.dataset.index, 10)));
  });
  table.querySelectorAll('.btn-view-match').forEach((b) => {
    b.addEventListener('click', (e) => { e.stopPropagation(); window.open(API_BASE + '/resumes/' + b.dataset.id + '/file', '_blank', 'noopener'); });
  });
  table.querySelectorAll('.btn-download-match').forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = b.dataset.id;
      const filename = b.dataset.filename || 'resume.pdf';
      fetch(API_BASE + '/resumes/' + id + '/file?download=1', { method: 'GET' })
        .then((res) => { if (!res.ok) throw new Error(res.status === 404 ? 'No file stored' : 'Download failed'); return res.blob(); })
        .then((blob) => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = filename;
          a.click();
          URL.revokeObjectURL(a.href);
          toast('Download started');
        })
        .catch((err) => toast(err.message, 'error'));
    });
  });
}

function formatList(arr, separator) {
  if (!arr || arr.length === 0) return '—';
  return arr.join(separator || ', ');
}

function showMatchDetail(index) {
  const r = lastMatchResults[index];
  if (!r || r.error) return;
  const b = r.breakdown || {};
  const req = lastMatchJobRequirements || {};
  const ext = r.resumeExtracted || {};
  const labels = { core: 'Core skills', secondary: 'Secondary skills', experience: 'Experience', projects: 'Projects', education: 'Education' };
  document.getElementById('match-detail-candidate').textContent = r.name || r.candidateId || r.resumeId;
  document.getElementById('match-detail-job').textContent = lastMatchJobTitle || 'Job';
  document.getElementById('match-detail-score').textContent = (r.score ?? 0) + '/100';
  const viewBtn = document.getElementById('match-detail-view-resume');
  const downloadBtn = document.getElementById('match-detail-download-resume');
  if (viewBtn) {
    viewBtn.dataset.id = r.resumeId;
    viewBtn.style.display = r.resumeId ? '' : 'none';
  }
  if (downloadBtn) {
    downloadBtn.dataset.id = r.resumeId;
    downloadBtn.dataset.filename = (r.candidateId || r.resumeId) + '.pdf';
    downloadBtn.style.display = r.resumeId ? '' : 'none';
  }
  document.getElementById('match-detail-breakdown').innerHTML = Object.entries(labels).map(([k, label]) => {
    const v = (b[k] ?? 0);
    const pct = Math.round(v * 100);
    return `<div class="breakdown-row"><span class="breakdown-label">${label}</span><span class="breakdown-value">${pct}%</span><div class="breakdown-bar"><div class="breakdown-fill" style="width:${pct}%"></div></div></div>`;
  }).join('');

  const whatHtml = [
    { key: 'core', label: 'Core skills', job: req.coreSkills, resume: ext.skills },
    { key: 'secondary', label: 'Secondary skills', job: req.secondarySkills, resume: ext.skills },
    { key: 'education', label: 'Education', job: req.education, resume: ext.education },
    {
      key: 'experience',
      label: 'Experience',
      job: req.minExperienceYears != null && req.minExperienceYears > 0 ? [`Min ${req.minExperienceYears} year(s)`] : [],
      resume: ext.experienceYears != null ? [`${ext.experienceYears} year(s) in resume`] : [],
    },
    {
      key: 'projects',
      label: 'Projects (job keywords vs resume projects)',
      job: [...(req.coreSkills || []), ...(req.secondarySkills || []), ...(req.roleKeywords || [])],
      resume: (ext.projects || []).map((p) => p.display || [p.title, ...(p.technologies || [])].filter(Boolean).join(' — ')).filter(Boolean),
      listSeparator: '; ',
    },
  ].map(({ label, job, resume, listSeparator }) => {
    const jobStr = Array.isArray(job) ? formatList(job, listSeparator) : (job != null ? String(job) : '—');
    const resumeStr = Array.isArray(resume) ? formatList(resume, listSeparator) : (resume != null ? String(resume) : '—');
    return `<div class="match-what-row"><span class="match-what-label">${label}</span><div class="match-what-content"><strong>Job required:</strong> ${escapeHtml(jobStr)}</div><div class="match-what-content"><strong>Resume had:</strong> ${escapeHtml(resumeStr)}</div></div>`;
  }).join('');
  document.getElementById('match-detail-what').innerHTML = whatHtml || '<p class="hint">Run match again to see job vs resume content.</p>';

  const specsEl = document.getElementById('match-detail-specs');
  const useSpecsEnabled = document.getElementById('spec-use-enabled');
  if (!useSpecsEnabled || !useSpecsEnabled.checked) {
    specsEl.innerHTML = '<p class="hint">Specification checking is disabled. Enable <strong>Check resumes against specifications</strong> in the Specifications tab to see exact match.</p>';
  } else {
    specsEl.innerHTML = '<p class="hint">Loading…</p>';
    Promise.all([api('/specifications'), api('/resumes/' + r.resumeId)]).then(([specs, resume]) => {
      const searchText = [
        (resume && resume.rawText) || '',
        ...((resume && resume.extracted && resume.extracted.skills) || []).map((s) => (typeof s === 'string' ? s : s.name)),
        ...((resume && resume.extracted && resume.extracted.education) || []).map((e) => [e.degree, e.field].filter(Boolean).join(' ')),
        ...((resume && resume.extracted && resume.extracted.projects) || []).flatMap((p) => [p.title, p.description, ...(p.technologies || [])]),
      ].join(' ').toLowerCase();
      if (!specs || specs.length === 0) {
        specsEl.innerHTML = '<p class="hint">No specifications. Add some in the <strong>Specifications</strong> tab.</p>';
        return;
      }
      const rows = (specs || []).map((spec) => {
        const keywords = spec.keywords || [];
        const allFound = keywords.length > 0 && keywords.every((kw) => searchText.includes(String(kw).toLowerCase().trim()));
        const label = spec.name || spec.keywords?.slice(0, 3).join(', ') || 'Spec';
        const exactLabel = allFound ? 'Exact match' : 'No exact match';
        const exactClass = allFound ? 'spec-exact-yes' : 'spec-exact-no';
        return `<div class="spec-check-row"><span class="spec-check-name">${escapeHtml(label)}</span><span class="spec-check-keywords">${escapeHtml(keywords.slice(0, 5).join(', '))}${keywords.length > 5 ? '…' : ''}</span><span class="${exactClass}">${exactLabel}</span></div>`;
      }).join('');
      specsEl.innerHTML = rows;
    }).catch((err) => {
      const is404 = err && (err.message || '').includes('404');
      specsEl.innerHTML = is404
        ? '<p class="hint">Specifications API not found. Restart the server (<code>npm start</code>) and refresh the page.</p>'
        : '<p class="hint">Could not load specifications or resume.</p>';
    });
  }

  const modal = document.getElementById('match-detail-modal');
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function closeMatchDetailModal() {
  const modal = document.getElementById('match-detail-modal');
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
}

document.getElementById('match-detail-close')?.addEventListener('click', closeMatchDetailModal);
document.getElementById('match-detail-backdrop')?.addEventListener('click', closeMatchDetailModal);
document.getElementById('match-detail-view-resume')?.addEventListener('click', () => {
  const id = document.getElementById('match-detail-view-resume')?.dataset?.id;
  if (id) window.open(API_BASE + '/resumes/' + id + '/file', '_blank', 'noopener');
});
document.getElementById('match-detail-download-resume')?.addEventListener('click', () => {
  const btn = document.getElementById('match-detail-download-resume');
  const id = btn?.dataset?.id;
  const filename = btn?.dataset?.filename || 'resume.pdf';
  if (!id) return;
  fetch(API_BASE + '/resumes/' + id + '/file?download=1', { method: 'GET' })
    .then((res) => { if (!res.ok) throw new Error(res.status === 404 ? 'No file stored' : 'Download failed'); return res.blob(); })
    .then((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
      toast('Download started');
    })
    .catch((err) => toast(err.message, 'error'));
});

document.getElementById('match-compute').addEventListener('click', () => {
  const btn = document.getElementById('match-compute');
  const jobId = document.getElementById('match-job').value;
  const selResumes = document.getElementById('match-resumes');
  if (!jobId) {
    toast('Select a job (JD) first', 'error');
    return;
  }
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Matching…';
  api('/resumes').then((resumes) => {
    const selected = Array.from(selResumes?.selectedOptions || []).map((o) => o.value).filter(Boolean);
    const ids = selected.length > 0 ? selected : (resumes || []).map((r) => r._id);
    if (ids.length === 0) {
      toast('Upload at least one resume first', 'error');
      return null;
    }
    return api('/matches/compute', { method: 'POST', body: { jobId, resumeIds: ids } });
  }).then((data) => {
    if (data == null) return;
    const results = (data.results || []).slice().sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    renderMatchResultsTable(results, data.jobTitle, data.jobRequirements);
    toast(`Match done: ${results.length} result(s)`);
  }).catch((e) => toast(e.message, 'error')).finally(() => {
    btn.disabled = false;
    btn.textContent = originalText;
  });
});

document.getElementById('match-export-excel')?.addEventListener('click', exportMatchExcel);
document.getElementById('match-export-pdf')?.addEventListener('click', exportMatchPdf);
document.getElementById('match-sort-by')?.addEventListener('change', () => {
  if (lastMatchResultsRaw.length > 0) renderMatchResultsTable(lastMatchResultsRaw, lastMatchJobTitle, lastMatchJobRequirements);
});
document.getElementById('match-spec-filter')?.addEventListener('change', () => {
  if (lastMatchResultsRaw.length > 0) renderMatchResultsTable(lastMatchResultsRaw, lastMatchJobTitle, lastMatchJobRequirements);
});
document.getElementById('match-search')?.addEventListener('input', () => {
  if (lastMatchResultsRaw.length > 0) renderMatchResultsTable(lastMatchResultsRaw, lastMatchJobTitle, lastMatchJobRequirements);
});

// Sidebar search: filter current tab list by query
document.querySelector('.sidebar-search')?.addEventListener('input', (e) => {
  const q = (e.target.value || '').trim().toLowerCase();
  const activePanel = document.querySelector('.panel.active');
  if (!activePanel) return;
  const list = activePanel.querySelector('.list');
  if (!list) return;
  const items = list.querySelectorAll('.list-item');
  items.forEach((el) => {
    const text = (el.textContent || '').toLowerCase();
    el.style.display = q === '' || text.includes(q) ? '' : 'none';
  });
});

// ---- Resumes tab ----
function loadResumes() {
  api('/resumes').then((list) => {
    const el = document.getElementById('resume-list');
    const toolbar = document.getElementById('resume-toolbar');
    if (!el) return;
    if (toolbar) toolbar.style.display = list.length === 0 ? 'none' : 'flex';
    el.innerHTML = list.length === 0
      ? '<p class="hint">No resumes. Use Upload & Match or New resume.</p>'
      : list.map((r) => `
        <div class="list-item" data-id="${r._id}">
          <label class="list-item-cb"><input type="checkbox" class="resume-cb" value="${r._id}"></label>
          <div>
            <span class="id">${r.name || r.candidateId || r._id}</span>
            <div class="meta">${(r.extracted?.skills?.length || 0)} skills · ${r.extracted?.experienceYears ?? 0} yrs${r.fileName ? ' · ' + r.fileName : ''}</div>
          </div>
          <div class="actions">
            <button type="button" class="btn secondary btn-view-resume" data-id="${r._id}" title="View resume">View</button>
            <button type="button" class="btn secondary btn-download-resume" data-id="${r._id}" data-filename="${(r.fileName || r.candidateId || r._id) + '.pdf'}">Download</button>
            <button type="button" class="btn secondary btn-extract" data-id="${r._id}">Re-extract</button>
            <button type="button" class="btn danger btn-delete-resume" data-id="${r._id}">Delete</button>
          </div>
        </div>
      `).join('');
    el.querySelectorAll('.btn-view-resume').forEach((b) => {
      b.addEventListener('click', () => {
        const url = API_BASE + '/resumes/' + b.dataset.id + '/file';
        window.open(url, '_blank', 'noopener');
      });
    });
    el.querySelectorAll('.btn-download-resume').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.id;
        const filename = b.dataset.filename || 'resume.pdf';
        fetch(API_BASE + '/resumes/' + id + '/file?download=1', { method: 'GET' })
          .then((res) => {
            if (!res.ok) throw new Error(res.status === 404 ? 'No file stored for this resume' : 'Download failed');
            return res.blob();
          })
          .then((blob) => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = filename;
            a.click();
            URL.revokeObjectURL(a.href);
            toast('Download started');
          })
          .catch((e) => toast(e.message, 'error'));
      });
    });
    el.querySelectorAll('.btn-extract').forEach((b) => {
      b.addEventListener('click', () => api(`/resumes/${b.dataset.id}/extract`, { method: 'POST' }).then(() => { loadResumes(); toast('Done'); }).catch((e) => toast(e.message, 'error')));
    });
    el.querySelectorAll('.btn-delete-resume').forEach((b) => {
      b.addEventListener('click', () => {
        if (!confirm('Delete this resume?')) return;
        api(`/resumes/${b.dataset.id}`, { method: 'DELETE' }).then(() => { loadResumes(); loadMatchSelects(); toast('Resume deleted'); }).catch((e) => toast(e.message, 'error'));
      });
    });
  }).catch((e) => toast(e.message, 'error'));
}

document.getElementById('resume-select-all')?.addEventListener('change', function () {
  document.querySelectorAll('.resume-cb').forEach((cb) => { cb.checked = this.checked; });
});
document.getElementById('resume-delete-selected')?.addEventListener('click', () => {
  const ids = Array.from(document.querySelectorAll('.resume-cb:checked')).map((c) => c.value);
  if (ids.length === 0) { toast('Select at least one resume', 'error'); return; }
  if (!confirm(`Delete ${ids.length} selected resume(s)?`)) return;
  api('/resumes/bulk-delete', { method: 'POST', body: { ids } }).then((d) => { loadResumes(); loadMatchSelects(); toast(`${d.deleted || ids.length} deleted`); }).catch((e) => toast(e.message, 'error'));
});
document.getElementById('resume-delete-all')?.addEventListener('click', () => {
  const ids = Array.from(document.querySelectorAll('.resume-cb')).map((c) => c.value);
  if (ids.length === 0) return;
  if (!confirm(`Delete all ${ids.length} resumes? This cannot be undone.`)) return;
  api('/resumes/bulk-delete', { method: 'POST', body: { ids } }).then((d) => { loadResumes(); loadMatchSelects(); toast(`All ${d.deleted || ids.length} resumes deleted`); }).catch((e) => toast(e.message, 'error'));
});

document.getElementById('resume-new-btn')?.addEventListener('click', () => {
  document.getElementById('resume-form').classList.remove('hidden');
  ['resume-candidateId', 'resume-rawText', 'resume-skills-json', 'resume-experienceYears', 'resume-education-json'].forEach((id) => { const e = document.getElementById(id); if (e) e.value = ''; });
});
document.getElementById('resume-cancel')?.addEventListener('click', () => document.getElementById('resume-form').classList.add('hidden'));
document.getElementById('resume-submit')?.addEventListener('click', () => {
  let skills = [], education = [];
  try { const v = document.getElementById('resume-skills-json').value.trim(); if (v) skills = JSON.parse(v); } catch (_) {}
  try { const v = document.getElementById('resume-education-json').value.trim(); if (v) education = JSON.parse(v); } catch (_) {}
  api('/resumes', {
    method: 'POST',
    body: {
      candidateId: document.getElementById('resume-candidateId').value.trim() || undefined,
      rawText: document.getElementById('resume-rawText').value.trim() || undefined,
      extracted: { skills, experienceYears: parseFloat(document.getElementById('resume-experienceYears').value) || 0, education, projects: [], roleKeywords: [] },
    },
  }).then(() => {
    document.getElementById('resume-form').classList.add('hidden');
    loadResumes();
    loadMatchSelects();
    toast('Resume created');
  }).catch((e) => toast(e.message, 'error'));
});

// ---- Jobs tab ----
function loadJobs() {
  api('/jobs').then((list) => {
    const el = document.getElementById('job-list');
    const toolbar = document.getElementById('job-toolbar');
    if (!el) return;
    if (toolbar) toolbar.style.display = list.length === 0 ? 'none' : 'flex';
    el.innerHTML = list.length === 0
      ? '<p class="hint">No jobs. Use Upload & Match or New job.</p>'
      : list.map((j) => `
        <div class="list-item" data-id="${j._id}">
          <label class="list-item-cb"><input type="checkbox" class="job-cb" value="${j._id}"></label>
          <div>
            <strong>${j.title}</strong>
            <div class="meta">${(j.requirements?.coreSkills?.length || 0)} core skills · ${j.requirements?.minExperienceYears ?? 0} yrs · ${j.status}</div>
          </div>
          <div class="actions">
            <button type="button" class="btn danger btn-delete-job" data-id="${j._id}">Delete</button>
          </div>
        </div>
      `).join('');
    el.querySelectorAll('.btn-edit-job').forEach((b) => {
      b.addEventListener('click', () => openJobEdit(b.dataset.id));
    });
    el.querySelectorAll('.btn-delete-job').forEach((b) => {
      b.addEventListener('click', () => {
        if (!confirm('Delete this job (JD)?')) return;
        api(`/jobs/${b.dataset.id}`, { method: 'DELETE' }).then(() => { loadJobs(); loadMatchSelects(); toast('Job deleted'); }).catch((e) => toast(e.message, 'error'));
      });
    });
  }).catch((e) => toast(e.message, 'error'));
}

document.getElementById('job-select-all')?.addEventListener('change', function () {
  document.querySelectorAll('.job-cb').forEach((cb) => { cb.checked = this.checked; });
});
document.getElementById('job-delete-selected')?.addEventListener('click', () => {
  const ids = Array.from(document.querySelectorAll('.job-cb:checked')).map((c) => c.value);
  if (ids.length === 0) { toast('Select at least one job', 'error'); return; }
  if (!confirm(`Delete ${ids.length} selected job(s)?`)) return;
  api('/jobs/bulk-delete', { method: 'POST', body: { ids } }).then((d) => { loadJobs(); loadMatchSelects(); toast(`${d.deleted || ids.length} deleted`); }).catch((e) => toast(e.message, 'error'));
});
document.getElementById('job-delete-all')?.addEventListener('click', () => {
  const ids = Array.from(document.querySelectorAll('.job-cb')).map((c) => c.value);
  if (ids.length === 0) return;
  if (!confirm(`Delete all ${ids.length} jobs? This cannot be undone.`)) return;
  api('/jobs/bulk-delete', { method: 'POST', body: { ids } }).then((d) => { loadJobs(); loadMatchSelects(); toast(`All ${d.deleted || ids.length} jobs deleted`); }).catch((e) => toast(e.message, 'error'));
});

function openJobEdit(id) {
  api('/jobs/' + id).then((j) => {
    document.getElementById('job-edit-id').value = j._id;
    document.getElementById('job-edit-title').value = j.title || '';
    document.getElementById('job-edit-coreSkills').value = (j.requirements?.coreSkills || []).join(', ');
    document.getElementById('job-edit-secondarySkills').value = (j.requirements?.secondarySkills || []).join(', ');
    document.getElementById('job-edit-minExp').value = j.requirements?.minExperienceYears ?? '';
    document.getElementById('job-edit-education').value = (j.requirements?.education || []).join(', ');
    document.getElementById('job-edit-form').classList.remove('hidden');
  }).catch((e) => toast(e.message, 'error'));
}
document.getElementById('job-edit-cancel')?.addEventListener('click', () => document.getElementById('job-edit-form').classList.add('hidden'));
document.getElementById('job-edit-save')?.addEventListener('click', () => {
  const id = document.getElementById('job-edit-id').value;
  const toArr = (s) => (s || '').split(',').map((x) => x.trim()).filter(Boolean);
  api('/jobs/' + id, {
    method: 'PUT',
    body: {
      title: document.getElementById('job-edit-title').value.trim(),
      requirements: {
        coreSkills: toArr(document.getElementById('job-edit-coreSkills').value),
        secondarySkills: toArr(document.getElementById('job-edit-secondarySkills').value),
        minExperienceYears: parseFloat(document.getElementById('job-edit-minExp').value) || 0,
        education: toArr(document.getElementById('job-edit-education').value),
        roleKeywords: [],
      },
      status: 'open',
    },
  }).then(() => {
    document.getElementById('job-edit-form').classList.add('hidden');
    loadJobs();
    loadMatchSelects();
    toast('Job updated');
  }).catch((e) => toast(e.message, 'error'));
});

document.getElementById('job-new-btn')?.addEventListener('click', () => {
  document.getElementById('job-form').classList.remove('hidden');
  ['job-title', 'job-coreSkills', 'job-secondarySkills', 'job-minExp', 'job-education'].forEach((id) => { const e = document.getElementById(id); if (e) e.value = ''; });
});
document.getElementById('job-cancel')?.addEventListener('click', () => document.getElementById('job-form').classList.add('hidden'));
document.getElementById('job-submit')?.addEventListener('click', () => {
  const title = document.getElementById('job-title').value.trim();
  if (!title) { toast('Enter job title', 'error'); return; }
  const toArr = (s) => (document.getElementById(s)?.value || '').split(',').map((x) => x.trim()).filter(Boolean);
  api('/jobs', {
    method: 'POST',
    body: {
      title,
      requirements: {
        coreSkills: toArr('job-coreSkills'),
        secondarySkills: toArr('job-secondarySkills'),
        minExperienceYears: parseFloat(document.getElementById('job-minExp').value) || 0,
        education: toArr('job-education'),
        roleKeywords: [],
      },
      status: 'open',
    },
  }).then(() => {
    document.getElementById('job-form').classList.add('hidden');
    loadJobs();
    loadMatchSelects();
    toast('Job created');
  }).catch((e) => toast(e.message, 'error'));
});

// ---- Specifications tab ----
function loadSpecifications() {
  const el = document.getElementById('spec-list');
  if (!el) return;
  api('/specifications').then((list) => {
    matchSpecifications = Array.isArray(list) ? list : [];
    renderMatchSpecificationOptions();
    if (lastMatchResultsRaw.length > 0) {
      renderMatchResultsTable(lastMatchResultsRaw, lastMatchJobTitle, lastMatchJobRequirements);
    }
    const el = document.getElementById('spec-list');
    if (!el) return;
    el.innerHTML = !list || list.length === 0
      ? '<p class="hint">No specifications. Add one above (paste keywords or comma/newline-separated text).</p>'
      : list.map((s) => {
        const name = s.name || 'Spec';
        const kw = (s.keywords || []).slice(0, 6).join(', ') + ((s.keywords || []).length > 6 ? '…' : '');
        return `<div class="list-item spec-item" data-id="${s._id}">
          <div>
            <strong>${escapeHtml(name)}</strong>
            <div class="meta">${escapeHtml(kw)}</div>
          </div>
          <div class="actions">
            <button type="button" class="btn danger btn-delete-spec" data-id="${s._id}">Delete</button>
          </div>
        </div>`;
      }).join('');
    el.querySelectorAll('.btn-delete-spec').forEach((b) => {
      b.addEventListener('click', () => {
        if (!confirm('Delete this specification?')) return;
        api(`/specifications/${b.dataset.id}`, { method: 'DELETE' }).then(() => { loadSpecifications(); toast('Specification deleted'); }).catch((e) => toast(e.message, 'error'));
      });
    });
  }).catch((e) => {
    matchSpecifications = [];
    renderMatchSpecificationOptions();
    if (el) el.innerHTML = '<p class="hint">Could not load specifications. If you see 404, restart the server (<code>npm start</code>) and refresh.</p>';
    toast(e.message || 'Failed to load specifications', 'error');
  });
}

document.getElementById('spec-add-btn')?.addEventListener('click', () => {
  const name = document.getElementById('spec-name')?.value?.trim();
  const sourceText = document.getElementById('spec-sourceText')?.value?.trim();
  if (!sourceText) {
    toast('Paste some keywords (one per line or comma-separated)', 'error');
    return;
  }
  api('/specifications', { method: 'POST', body: { name: name || undefined, sourceText } }).then(() => {
    document.getElementById('spec-name').value = '';
    document.getElementById('spec-sourceText').value = '';
    loadSpecifications();
    toast('Specification added');
  }).catch((e) => toast(e.message, 'error'));
});

// Initial load
const mainDateEl = document.getElementById('main-date');
if (mainDateEl) {
  mainDateEl.textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}
loadMatchSelects();
loadMatchSpecificationOptions();
loadResumes();
loadJobs();
