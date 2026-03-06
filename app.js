// ===== AcademiGuard — Main Application Logic =====

// ===== State =====
const state = {
    history: JSON.parse(localStorage.getItem('academiguard_history') || '[]'),
    stats: JSON.parse(localStorage.getItem('academiguard_stats') || '{"totalScans":0,"plagiarismFlags":0,"aiFlags":0,"cleanSubmissions":0}'),
    documents: JSON.parse(localStorage.getItem('academiguard_documents') || '[]'),
};

// ===== Navigation =====
function navigateTo(section) {
    // Update nav links
    document.querySelectorAll('.nav-link').forEach(link => link.classList.remove('active'));
    const activeLink = document.querySelector(`[data-section="${section}"]`);
    if (activeLink) activeLink.classList.add('active');

    // Update content sections
    document.querySelectorAll('.content-section').forEach(sec => sec.classList.remove('active'));
    const activeSection = document.getElementById(`section-${section}`);
    if (activeSection) activeSection.classList.add('active');

    // Update page title
    const titles = {
        'dashboard': 'Dashboard',
        'plagiarism': 'Plagiarism Check',
        'ai-detect': 'AI Content Detection',
        'history': 'Scan History'
    };
    document.getElementById('page-title').textContent = titles[section] || 'Dashboard';

    // Close sidebar on mobile
    document.getElementById('sidebar').classList.remove('open');
}

// ===== Initialization =====
document.addEventListener('DOMContentLoaded', () => {
    // Nav link click handlers
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            navigateTo(link.dataset.section);
        });
    });

    // Menu toggle
    document.getElementById('menu-toggle').addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('open');
    });

    // File upload zones
    setupUploadZone('upload-zone-plag', 'file-input-plag', 'text-input-plag');
    setupUploadZone('upload-zone-ai', 'file-input-ai', 'text-input-ai');

    // Render stats and history
    renderStats();
    renderHistory();
    renderActivityList();
});

// ===== File Upload =====
function setupUploadZone(zoneId, inputId, textareaId) {
    const zone = document.getElementById(zoneId);
    const input = document.getElementById(inputId);
    const textarea = document.getElementById(textareaId);

    zone.addEventListener('click', () => input.click());

    zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        zone.classList.add('drag-over');
    });

    zone.addEventListener('dragleave', () => {
        zone.classList.remove('drag-over');
    });

    zone.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.classList.remove('drag-over');
        const file = e.dataTransfer.files[0];
        if (file) readFile(file, textarea, zone);
    });

    input.addEventListener('change', () => {
        const file = input.files[0];
        if (file) readFile(file, textarea, zone);
    });
}

function readFile(file, textarea, zone) {
    if (!file.name.endsWith('.txt')) {
        showToast('Please upload a .txt file', 'error');
        return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
        textarea.value = e.target.result;
        zone.classList.add('has-file');
        const p = zone.querySelector('p');
        if (p) p.textContent = `Loaded: ${file.name}`;
        showToast(`File "${file.name}" loaded successfully`, 'success');
    };
    reader.onerror = () => showToast('Failed to read file', 'error');
    reader.readAsText(file);
}

// ===== Plagiarism Detection Engine =====

// Common academic phrases that suggest copied content
const COMMON_PLAGIARISM_PHRASES = [
    'it is important to note that',
    'in today\'s world',
    'since the dawn of time',
    'in conclusion',
    'plays a vital role',
    'plays a crucial role',
    'it is widely known that',
    'it is well established that',
    'research has shown that',
    'studies have shown that',
    'according to experts',
    'in recent years',
    'it goes without saying',
    'as we all know',
    'throughout history',
    'in the modern era',
    'is of utmost importance',
    'has become increasingly important',
    'cannot be overstated',
    'it is evident that',
    'it can be concluded that',
    'this essay will discuss',
    'this paper will examine',
    'the purpose of this paper',
    'in light of the above',
    'taking everything into consideration',
    'from the above discussion',
    'on the basis of the above'
];

function runSingleDocAnalysis() {
    const text = document.getElementById('text-input-plag').value.trim();

    if (!text) {
        showToast('Please provide text to analyze', 'error');
        return;
    }

    if (text.split(/\s+/).length < 20) {
        showToast('Please provide at least 20 words for accurate analysis', 'error');
        return;
    }

    showLoading('Analyzing document for plagiarism patterns...');

    // Hide history comparison if visible
    document.getElementById('history-comparison-results').classList.add('hidden');

    setTimeout(() => {
        const result = analyzeSingleDocument(text);
        displaySingleDocResults(result, text);
        hideLoading();

        // Update stats
        state.stats.totalScans++;
        if (result.plagiarismRisk > 50) {
            state.stats.plagiarismFlags++;
        } else {
            state.stats.cleanSubmissions++;
        }
        saveStats();
        renderStats();

        // Store document for future comparisons
        storeDocument(text);

        // Add to history
        addToHistory('Plagiarism Check', result.plagiarismRisk, result.verdict);
    }, 1500);
}

function analyzeSingleDocument(text) {
    const sentences = splitSentences(text);
    const words = text.split(/\s+/).filter(w => w.length > 0);
    const flaggedSections = [];

    // 1. Common plagiarism phrases detection
    const textLower = text.toLowerCase();
    const commonPhrasesFound = [];
    for (const phrase of COMMON_PLAGIARISM_PHRASES) {
        if (textLower.includes(phrase)) {
            commonPhrasesFound.push(phrase);
        }
    }
    const commonPhraseScore = Math.min(commonPhrasesFound.length * 8, 30);

    // Flag sentences containing common phrases
    for (const sentence of sentences) {
        const sentLower = sentence.toLowerCase();
        for (const phrase of commonPhrasesFound) {
            if (sentLower.includes(phrase)) {
                flaggedSections.push({
                    text: sentence,
                    reason: `Contains common academic phrase: "${phrase}"`,
                    type: 'common-phrase',
                    icon: '📋',
                    severity: 'high'
                });
                break;
            }
        }
    }

    // 2. Style inconsistency detection
    const sentenceComplexities = sentences.map(s => {
        const sWords = s.split(/\s+/);
        const avgWordLen = sWords.reduce((a, w) => a + w.length, 0) / Math.max(sWords.length, 1);
        const uniqueRatio = new Set(sWords.map(w => w.toLowerCase())).size / Math.max(sWords.length, 1);
        return { sentence: s, complexity: avgWordLen * uniqueRatio, wordCount: sWords.length };
    });

    const avgComplexity = sentenceComplexities.reduce((a, b) => a + b.complexity, 0) / Math.max(sentenceComplexities.length, 1);
    let styleShiftCount = 0;

    for (let i = 1; i < sentenceComplexities.length; i++) {
        const diff = Math.abs(sentenceComplexities[i].complexity - sentenceComplexities[i - 1].complexity);
        if (diff > avgComplexity * 0.6 && sentenceComplexities[i].wordCount > 5) {
            styleShiftCount++;
            if (!flaggedSections.find(f => f.text === sentenceComplexities[i].sentence)) {
                flaggedSections.push({
                    text: sentenceComplexities[i].sentence,
                    reason: 'Sudden shift in writing complexity — may indicate content from a different source',
                    type: 'style-shift',
                    icon: '🔀',
                    severity: 'medium'
                });
            }
        }
    }
    const styleScore = Math.min(styleShiftCount * 5, 25);

    // 3. Repetitive/formulaic structure detection
    const starters = sentences.map(s => s.trim().split(/\s+/).slice(0, 3).join(' ').toLowerCase());
    const starterCounts = {};
    for (const s of starters) { starterCounts[s] = (starterCounts[s] || 0) + 1; }
    let repetitiveCount = 0;
    for (const [starter, count] of Object.entries(starterCounts)) {
        if (count >= 3) {
            repetitiveCount += count;
            const matchingSentences = sentences.filter(s => s.trim().toLowerCase().startsWith(starter));
            for (const ms of matchingSentences) {
                if (!flaggedSections.find(f => f.text === ms)) {
                    flaggedSections.push({
                        text: ms,
                        reason: `Repetitive sentence pattern — starts with "${starter}" (used ${count} times)`,
                        type: 'repetitive',
                        icon: '🔁',
                        severity: 'low'
                    });
                }
            }
        }
    }
    const repetitiveScore = Math.min(repetitiveCount * 4, 20);

    // 4. Overly generic/filler content
    const genericPatterns = [
        /\b(very|really|extremely|highly)\s+(important|significant|crucial|essential)\b/gi,
        /\b(a lot of|lots of|plenty of)\b/gi,
        /\b(thing|stuff|something)s?\b/gi
    ];
    let genericCount = 0;
    for (const pattern of genericPatterns) {
        const matches = text.match(pattern);
        if (matches) genericCount += matches.length;
    }
    const genericScore = Math.min(genericCount * 3, 15);

    // 5. Sentence length uniformity (suspicious if too uniform)
    const lengths = sentences.map(s => s.split(/\s+/).length);
    const meanLen = lengths.reduce((a, b) => a + b, 0) / Math.max(lengths.length, 1);
    const variance = lengths.reduce((a, b) => a + Math.pow(b - meanLen, 2), 0) / Math.max(lengths.length, 1);
    const cv = Math.sqrt(variance) / Math.max(meanLen, 1);
    const uniformityScore = cv < 0.3 ? 10 : 0;

    // 6. Vocabulary level jump detection
    const ADVANCED_WORDS = new Set([
        'paradigm', 'epistemological', 'ontological', 'hermeneutic', 'phenomenological',
        'dialectical', 'heuristic', 'juxtaposition', 'dichotomy', 'ubiquitous',
        'multifaceted', 'concomitant', 'predicated', 'delineate', 'extrapolate',
        'corroborate', 'ameliorate', 'exacerbate', 'promulgate', 'elucidate',
        'quintessential', 'paradigmatic', 'antithetical', 'idiosyncratic', 'efficacious',
        'notwithstanding', 'aforementioned', 'hereinafter', 'whereby', 'heretofore',
        'synergistic', 'holistic', 'symbiotic', 'pedagogical', 'axiological'
    ]);
    let vocabJumpCount = 0;
    for (const sentence of sentences) {
        const sWords = sentence.split(/\s+/).map(w => w.toLowerCase().replace(/[^\w]/g, ''));
        const advCount = sWords.filter(w => ADVANCED_WORDS.has(w)).length;
        if (advCount >= 2 && sWords.length < 25) {
            vocabJumpCount++;
            if (!flaggedSections.find(f => f.text === sentence)) {
                flaggedSections.push({
                    text: sentence,
                    reason: `Vocabulary sophistication jump — contains ${advCount} unusually advanced terms`,
                    type: 'vocab-jump',
                    icon: '📚',
                    severity: 'medium'
                });
            }
        }
    }
    const vocabJumpScore = Math.min(vocabJumpCount * 5, 15);

    // Combined plagiarism risk score
    const plagiarismRisk = Math.min(100, Math.round(
        commonPhraseScore + styleScore + repetitiveScore + genericScore + uniformityScore + vocabJumpScore
    ));

    // Style consistency label
    const styleConsistency = styleShiftCount <= 1 ? 'Consistent' : styleShiftCount <= 3 ? 'Some Shifts' : 'Inconsistent';

    // Sentence-level classification for highlighting
    const sentenceAnalysis = sentences.map(sentence => {
        const flagged = flaggedSections.find(f => f.text === sentence);
        if (flagged) {
            return { text: sentence, label: flagged.severity === 'high' ? 'flagged' : 'suspicious', flag: flagged };
        }
        return { text: sentence, label: 'clean', flag: null };
    });

    // Verdict
    let verdict, verdictDetail, verdictClass;
    if (plagiarismRisk > 60) {
        verdict = 'High Plagiarism Risk';
        verdictDetail = 'Multiple plagiarism indicators detected. Manual review strongly recommended.';
        verdictClass = 'danger';
    } else if (plagiarismRisk > 30) {
        verdict = 'Moderate Risk';
        verdictDetail = 'Some suspicious patterns found. Further investigation may be needed.';
        verdictClass = 'warning';
    } else {
        verdict = 'Low Risk';
        verdictDetail = 'Text appears largely original with minimal plagiarism indicators.';
        verdictClass = 'safe';
    }

    // Generate executive summary
    const topIndicators = [];
    if (commonPhraseScore > 10) topIndicators.push(`${commonPhrasesFound.length} common academic phrases`);
    if (styleScore > 10) topIndicators.push(`${styleShiftCount} writing style shifts`);
    if (repetitiveScore > 10) topIndicators.push('repetitive sentence patterns');
    if (genericScore > 5) topIndicators.push('generic filler language');
    if (uniformityScore > 0) topIndicators.push('unusually uniform sentence lengths');
    if (vocabJumpScore > 5) topIndicators.push(`${vocabJumpCount} vocabulary sophistication jumps`);

    let executiveSummary;
    if (plagiarismRisk > 60) {
        executiveSummary = `This document presents a <strong>high plagiarism risk (${plagiarismRisk}%)</strong>. The analysis detected ${topIndicators.join(', ')}. These indicators collectively suggest that portions of this text may have been copied or assembled from external sources. <strong>A thorough manual review is strongly recommended</strong> before accepting this submission.`;
    } else if (plagiarismRisk > 30) {
        executiveSummary = `This document shows a <strong>moderate plagiarism risk (${plagiarismRisk}%)</strong>. The analysis found ${topIndicators.length > 0 ? topIndicators.join(', ') : 'minor indicators'}. While no definitive plagiarism was confirmed, some patterns warrant a closer look. <strong>Spot-checking the flagged sections</strong> against known sources is advised.`;
    } else {
        executiveSummary = `This document shows a <strong>low plagiarism risk (${plagiarismRisk}%)</strong>. ${topIndicators.length > 0 ? 'Minor indicators include ' + topIndicators.join(', ') + ', but they are within normal range.' : 'No significant plagiarism indicators were detected.'} The text appears to be largely original with a ${styleConsistency.toLowerCase()} writing style throughout.`;
    }

    return {
        plagiarismRisk,
        flaggedSections,
        commonPhrasesFound: commonPhrasesFound.length,
        styleConsistency,
        vocabJumps: vocabJumpCount,
        sentenceAnalysis,
        verdict,
        verdictDetail,
        verdictClass,
        executiveSummary,
        subScores: {
            commonPhraseScore: Math.round((commonPhraseScore / 30) * 100),
            styleScore: Math.round((styleScore / 25) * 100),
            repetitiveScore: Math.round((repetitiveScore / 20) * 100),
            genericScore: Math.round((genericScore / 15) * 100),
            uniformityScore: uniformityScore > 0 ? 100 : 0,
            vocabJumpScore: Math.round((vocabJumpScore / 15) * 100)
        }
    };
}

function displaySingleDocResults(result, text) {
    const container = document.getElementById('plagiarism-results');
    container.classList.remove('hidden');

    // Update gauge
    const gaugeOffset = 314 - (314 * result.plagiarismRisk / 100);
    const gaugeFill = document.getElementById('plag-gauge-fill');
    gaugeFill.style.strokeDashoffset = gaugeOffset;

    if (result.plagiarismRisk > 60) {
        gaugeFill.style.stroke = 'var(--accent-red)';
    } else if (result.plagiarismRisk > 30) {
        gaugeFill.style.stroke = 'var(--accent-amber)';
    } else {
        gaugeFill.style.stroke = 'var(--accent-green)';
    }

    document.getElementById('plag-score').textContent = result.plagiarismRisk + '%';
    document.getElementById('plag-flagged-count').textContent = result.flaggedSections.length;
    document.getElementById('plag-common-count').textContent = result.commonPhrasesFound;
    document.getElementById('plag-style-score').textContent = result.styleConsistency;
    document.getElementById('plag-vocab-jumps').textContent = result.vocabJumps;

    // Verdict
    document.getElementById('plagiarism-verdict').textContent = result.verdict;
    document.getElementById('plagiarism-verdict-detail').textContent = result.verdictDetail;
    const verdictIcon = document.getElementById('plagiarism-verdict-icon');
    verdictIcon.className = `verdict-icon ${result.verdictClass}`;
    verdictIcon.textContent = result.verdictClass === 'danger' ? '⚠' : result.verdictClass === 'warning' ? '⚡' : '✓';

    // Executive Summary
    document.getElementById('plag-summary-text').innerHTML = `<p class="executive-summary-text ${result.verdictClass === 'danger' ? 'summary-ai' : result.verdictClass === 'warning' ? 'summary-mixed' : 'summary-human'}">${result.executiveSummary}</p>`;

    // Breakdown progress bars
    updateProgressBar('plag-common-bar', result.subScores.commonPhraseScore, result.subScores.commonPhraseScore);
    updateProgressBar('plag-style-bar', result.subScores.styleScore, result.subScores.styleScore);
    updateProgressBar('plag-repetitive-bar', result.subScores.repetitiveScore, result.subScores.repetitiveScore);
    updateProgressBar('plag-generic-bar', result.subScores.genericScore, result.subScores.genericScore);
    updateProgressBar('plag-uniformity-bar', result.subScores.uniformityScore, result.subScores.uniformityScore);
    updateProgressBar('plag-vocabjump-bar', result.subScores.vocabJumpScore, result.subScores.vocabJumpScore);

    // Flagged sections with severity badges and reasons
    const flaggedContainer = document.getElementById('plag-flagged-sections');
    if (result.flaggedSections.length > 0) {
        flaggedContainer.innerHTML = `
            <div class="reasons-list">
                ${result.flaggedSections.map(f => `
                    <div class="reason-item ${f.severity === 'high' ? 'ai-signal' : f.severity === 'medium' ? 'mixed-signal' : 'human-signal'}">
                        <span class="reason-icon">${f.icon}</span>
                        <div class="reason-content">
                            <div class="reason-header">
                                <span class="reason-title">${escapeHtml(f.reason)}</span>
                                <span class="severity-badge severity-${f.severity}">${f.severity.toUpperCase()}</span>
                            </div>
                            <span class="reason-text">"${escapeHtml(f.text.substring(0, 150))}${f.text.length > 150 ? '...' : ''}"</span>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    } else {
        flaggedContainer.innerHTML = `
            <div class="empty-state">
                <p>No suspicious sections detected. The document appears to be original.</p>
            </div>
        `;
    }

    // Document highlighting
    const highlightedDiv = document.getElementById('plag-highlighted-text');
    highlightedDiv.innerHTML = result.sentenceAnalysis.map(s => {
        if (s.label === 'flagged') {
            return `<span class="sentence-ai" title="${escapeHtml(s.flag.reason)}">${escapeHtml(s.text)}</span>`;
        } else if (s.label === 'suspicious') {
            return `<span class="sentence-mixed" title="${escapeHtml(s.flag.reason)}">${escapeHtml(s.text)}</span>`;
        }
        return `<span class="sentence-human">${escapeHtml(s.text)}</span>`;
    }).join(' ');

    container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ===== Compare with History =====
function compareWithHistory() {
    const text = document.getElementById('text-input-plag').value.trim();

    if (!text) {
        showToast('Please provide text to compare', 'error');
        return;
    }

    if (text.split(/\s+/).length < 10) {
        showToast('Please provide at least 10 words', 'error');
        return;
    }

    if (state.documents.length === 0) {
        showToast('No previous documents in history. Analyze some documents first!', 'info');
        return;
    }

    showLoading('Comparing against stored documents...');

    // Hide single-doc results if visible
    document.getElementById('plagiarism-results').classList.add('hidden');

    setTimeout(() => {
        const results = [];
        const inputTokens = tokenize(text);
        const inputNgrams = new Set(generateNgrams(inputTokens, 3));
        const inputSentences = splitSentences(text);

        for (const doc of state.documents) {
            const docTokens = tokenize(doc.text);
            const docNgrams = new Set(generateNgrams(docTokens, 3));

            // Jaccard similarity
            const intersection = new Set([...inputNgrams].filter(x => docNgrams.has(x)));
            const union = new Set([...inputNgrams, ...docNgrams]);
            const jaccard = union.size > 0 ? intersection.size / union.size : 0;

            // LCS ratio
            const lcsRatio = computeLCSRatio(inputTokens, docTokens);

            // Combined score
            const similarity = Math.round(Math.min(100, (jaccard * 0.6 + lcsRatio * 0.4) * 100));

            // Find matching sentences
            const docSentences = splitSentences(doc.text);
            const matchingSentences = findMatchingPhrases(inputSentences, docSentences);

            if (similarity > 5) {
                results.push({
                    docDate: doc.date,
                    docPreview: doc.text.substring(0, 100) + (doc.text.length > 100 ? '...' : ''),
                    similarity,
                    matchingCount: matchingSentences.length,
                    matches: matchingSentences.slice(0, 5),
                    verdictClass: similarity > 60 ? 'danger' : similarity > 30 ? 'warning' : 'safe'
                });
            }
        }

        results.sort((a, b) => b.similarity - a.similarity);
        displayHistoryComparison(results);
        hideLoading();

        // Store document
        storeDocument(text);

        // Stats
        state.stats.totalScans++;
        const maxSim = results.length > 0 ? results[0].similarity : 0;
        if (maxSim > 50) {
            state.stats.plagiarismFlags++;
        } else {
            state.stats.cleanSubmissions++;
        }
        saveStats();
        renderStats();
        addToHistory('History Compare', maxSim, maxSim > 60 ? 'Match Found' : maxSim > 30 ? 'Partial Match' : 'No Match');
    }, 1500);
}

function displayHistoryComparison(results) {
    const container = document.getElementById('history-comparison-results');
    const content = document.getElementById('history-comparison-content');
    const banner = document.getElementById('history-summary-banner');
    container.classList.remove('hidden');

    // Summary banner
    const totalMatches = results.reduce((a, r) => a + r.matchingCount, 0);
    const highestSim = results.length > 0 ? results[0].similarity : 0;
    const bannerClass = highestSim > 60 ? 'danger' : highestSim > 30 ? 'warning' : 'safe';
    banner.innerHTML = `
        <div class="history-banner-content ${bannerClass}">
            <div class="banner-stat">
                <span class="banner-stat-value">${state.documents.length}</span>
                <span class="banner-stat-label">Documents Compared</span>
            </div>
            <div class="banner-stat">
                <span class="banner-stat-value">${results.length}</span>
                <span class="banner-stat-label">Matches Found</span>
            </div>
            <div class="banner-stat">
                <span class="banner-stat-value">${highestSim}%</span>
                <span class="banner-stat-label">Highest Similarity</span>
            </div>
            <div class="banner-stat">
                <span class="banner-stat-value">${totalMatches}</span>
                <span class="banner-stat-label">Matching Sections</span>
            </div>
        </div>
    `;

    if (results.length === 0) {
        content.innerHTML = `
            <div class="card">
                <div class="empty-state">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="empty-icon">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                        <polyline points="22 4 12 14.01 9 11.01"/>
                    </svg>
                    <p>No significant matches found against stored documents. The document appears to be unique.</p>
                </div>
            </div>
        `;
    } else {
        content.innerHTML = results.map((r, i) => `
            <div class="card history-match-card" style="margin-bottom: 16px;">
                <div class="history-match-header">
                    <div class="history-match-info">
                        <span class="history-match-rank">#${i + 1}</span>
                        <span class="history-match-date">Document from ${escapeHtml(r.docDate)}</span>
                    </div>
                    <span class="activity-badge ${r.verdictClass === 'danger' ? 'badge-danger' : r.verdictClass === 'warning' ? 'badge-warning' : 'badge-clean'}">
                        ${r.similarity}% Similar
                    </span>
                </div>
                <p class="history-match-preview">${escapeHtml(r.docPreview)}</p>
                ${r.matches.length > 0 ? `
                    <div class="history-match-details">
                        <h4 class="card-subtitle" style="font-size: 0.85rem; margin-top: 12px;">Matching Sections (${r.matchingCount} found)</h4>
                        ${r.matches.map(m => `
                            <div class="side-by-side-match">
                                <div class="match-col match-col-input">
                                    <span class="match-col-label">Your Document</span>
                                    <p class="match-excerpt">"${escapeHtml(m.a.substring(0, 180))}${m.a.length > 180 ? '...' : ''}"</p>
                                </div>
                                <div class="match-similarity-badge">
                                    <span>${Math.round(m.score * 100)}%</span>
                                </div>
                                <div class="match-col match-col-stored">
                                    <span class="match-col-label">Stored Document</span>
                                    <p class="match-excerpt">"${escapeHtml(m.b.substring(0, 180))}${m.b.length > 180 ? '...' : ''}"</p>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                ` : ''}
            </div>
        `).join('');
    }

    container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function storeDocument(text) {
    const doc = {
        date: new Date().toLocaleString(),
        text: text.substring(0, 3000) // Store first 3000 chars
    };
    state.documents.unshift(doc);
    if (state.documents.length > 20) state.documents.pop();
    localStorage.setItem('academiguard_documents', JSON.stringify(state.documents));
}

// ===== Shared Utilities =====
function tokenize(text) {
    return text
        .toLowerCase()
        .replace(/[^\w\s]/g, '')
        .split(/\s+/)
        .filter(t => t.length > 0);
}

function generateNgrams(tokens, n) {
    const ngrams = [];
    for (let i = 0; i <= tokens.length - n; i++) {
        ngrams.push(tokens.slice(i, i + n).join(' '));
    }
    return ngrams;
}

function splitSentences(text) {
    return text.split(/(?<=[.!?])\s+/).filter(s => s.trim().length > 0);
}

function findMatchingPhrases(sentencesA, sentencesB) {
    const matches = [];
    for (const a of sentencesA) {
        for (const b of sentencesB) {
            const simScore = sentenceSimilarity(a, b);
            if (simScore > 0.6) {
                matches.push({ a, b, score: simScore });
            }
        }
    }
    return matches;
}

function sentenceSimilarity(a, b) {
    const tokA = new Set(tokenize(a));
    const tokB = new Set(tokenize(b));
    const intersection = new Set([...tokA].filter(x => tokB.has(x)));
    const union = new Set([...tokA, ...tokB]);
    return union.size > 0 ? intersection.size / union.size : 0;
}

function computeLCSRatio(tokensA, tokensB) {
    const a = tokensA.slice(0, 500);
    const b = tokensB.slice(0, 500);
    const m = a.length;
    const n = b.length;

    if (m === 0 || n === 0) return 0;

    let prev = new Array(n + 1).fill(0);
    let curr = new Array(n + 1).fill(0);

    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            if (a[i - 1] === b[j - 1]) {
                curr[j] = prev[j - 1] + 1;
            } else {
                curr[j] = Math.max(prev[j], curr[j - 1]);
            }
        }
        [prev, curr] = [curr, prev];
        curr.fill(0);
    }

    return prev[n] / Math.max(m, n);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ===== AI Content Detection Engine =====
function runAIDetection() {
    const text = document.getElementById('text-input-ai').value.trim();

    if (!text) {
        showToast('Please provide text to analyze', 'error');
        return;
    }

    if (text.split(/\s+/).length < 20) {
        showToast('Please provide at least 20 words for accurate analysis', 'error');
        return;
    }

    showLoading('Analyzing text for AI-generated patterns...');

    setTimeout(() => {
        const result = analyzeAIContent(text);
        displayAIResults(result, text);
        hideLoading();

        // Update stats
        state.stats.totalScans++;
        if (result.aiProbability > 60) {
            state.stats.aiFlags++;
        } else {
            state.stats.cleanSubmissions++;
        }
        saveStats();
        renderStats();

        // Add to history
        addToHistory('AI Detection', result.aiProbability, result.verdict);
    }, 2000);
}

function analyzeAIContent(text) {
    const sentences = splitSentences(text);
    const words = text.split(/\s+/).filter(w => w.length > 0);
    const uniqueWords = new Set(words.map(w => w.toLowerCase().replace(/[^\w]/g, '')));

    // 1. Perplexity estimation (word predictability)
    // AI text tends to use more common, predictable words
    const perplexity = estimatePerplexity(words);

    // 2. Burstiness (sentence length variation)
    // Human text has more varied sentence lengths
    const burstiness = calculateBurstiness(sentences);

    // 3. Vocabulary richness (type-token ratio)
    // AI tends to have lower vocabulary diversity for longer texts
    const vocabRichness = calculateVocabRichness(words, uniqueWords);

    // 4. Sentence uniformity
    // AI-generated text often has more uniform sentence structures
    const uniformity = calculateUniformity(sentences);

    // Combined AI probability score
    const perplexitySignal = Math.max(0, Math.min(100, (1 - perplexity / 100) * 100));
    const burstySignal = Math.max(0, Math.min(100, (1 - burstiness) * 100));
    const vocabSignal = Math.max(0, Math.min(100, (1 - vocabRichness) * 100));
    const uniformSignal = Math.max(0, Math.min(100, uniformity * 100));

    const aiProbability = Math.round(
        perplexitySignal * 0.25 +
        burstySignal * 0.30 +
        vocabSignal * 0.20 +
        uniformSignal * 0.25
    );

    // Sentence-level analysis
    const sentenceAnalysis = sentences.map(sentence => {
        const sWords = sentence.split(/\s+/);
        const sUnique = new Set(sWords.map(w => w.toLowerCase().replace(/[^\w]/g, '')));
        const sBurstiness = sWords.length;
        const sVocab = sUnique.size / Math.max(sWords.length, 1);

        // Simple heuristic per sentence
        let score = 50;
        if (sWords.length > 5 && sWords.length < 30 && sVocab < 0.7) score += 15;
        if (sWords.length >= 15 && sWords.length <= 25) score += 10;
        if (sVocab > 0.85) score -= 20;
        if (sWords.length < 8 || sWords.length > 35) score -= 15;

        return {
            text: sentence,
            score: Math.max(0, Math.min(100, score)),
            label: score > 60 ? 'ai' : score > 40 ? 'mixed' : 'human'
        };
    });

    // Verdict
    let verdict, verdictDetail, verdictClass;
    if (aiProbability > 70) {
        verdict = 'Likely AI-Generated';
        verdictDetail = 'Text shows strong patterns consistent with AI generation.';
        verdictClass = 'danger';
    } else if (aiProbability > 40) {
        verdict = 'Mixed / Uncertain';
        verdictDetail = 'Text shows some AI-like patterns. May be partially AI-assisted.';
        verdictClass = 'warning';
    } else {
        verdict = 'Likely Human-Written';
        verdictDetail = 'Text patterns are consistent with human writing.';
        verdictClass = 'safe';
    }

    // Generate explanation reasons
    const reasons = generateExplanationReasons({
        perplexitySignal: Math.round(perplexitySignal),
        burstySignal: Math.round(burstySignal),
        vocabSignal: Math.round(vocabSignal),
        uniformSignal: Math.round(uniformSignal),
        aiProbability,
        verdictClass
    });

    return {
        aiProbability,
        perplexity: Math.round(perplexity),
        burstiness: Math.round(burstiness * 100),
        vocabRichness: Math.round(vocabRichness * 100),
        uniformity: Math.round(uniformity * 100),
        perplexitySignal: Math.round(perplexitySignal),
        burstySignal: Math.round(burstySignal),
        vocabSignal: Math.round(vocabSignal),
        uniformSignal: Math.round(uniformSignal),
        sentenceAnalysis,
        verdict,
        verdictDetail,
        verdictClass,
        reasons
    };
}

function estimatePerplexity(words) {
    // Common English words (proxy for predictability)
    const commonWords = new Set([
        'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i',
        'it', 'for', 'not', 'on', 'with', 'he', 'as', 'you', 'do', 'at',
        'this', 'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her', 'she',
        'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what',
        'so', 'up', 'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me',
        'when', 'make', 'can', 'like', 'time', 'no', 'just', 'him', 'know', 'take',
        'people', 'into', 'year', 'your', 'good', 'some', 'could', 'them', 'see', 'other',
        'than', 'then', 'now', 'look', 'only', 'come', 'its', 'over', 'think', 'also',
        'back', 'after', 'use', 'two', 'how', 'our', 'work', 'first', 'well', 'way',
        'even', 'new', 'want', 'because', 'any', 'these', 'give', 'day', 'most', 'us',
        'is', 'are', 'was', 'were', 'been', 'being', 'has', 'had', 'did', 'does',
        'should', 'may', 'might', 'must', 'shall', 'need', 'used', 'such', 'each', 'every',
        'however', 'therefore', 'furthermore', 'moreover', 'additionally', 'consequently',
        'specifically', 'particularly', 'significantly', 'importantly', 'effectively',
        'essentially', 'ultimately', 'generally', 'typically', 'often', 'usually',
        'while', 'although', 'despite', 'within', 'between', 'through', 'during', 'without'
    ]);

    const normalizedWords = words.map(w => w.toLowerCase().replace(/[^\w]/g, ''));
    let commonCount = 0;
    for (const w of normalizedWords) {
        if (commonWords.has(w)) commonCount++;
    }

    // Higher ratio of common words = more predictable = lower perplexity
    const commonRatio = commonCount / Math.max(normalizedWords.length, 1);

    // Transition word frequency (AI uses these heavily)
    const transitions = ['however', 'therefore', 'furthermore', 'moreover', 'additionally',
        'consequently', 'specifically', 'particularly', 'significantly', 'importantly',
        'effectively', 'essentially', 'ultimately', 'in conclusion', 'in summary',
        'as a result', 'on the other hand', 'in addition', 'for instance', 'for example'];
    const textLower = words.join(' ').toLowerCase();
    let transitionCount = 0;
    for (const t of transitions) {
        const matches = textLower.split(t).length - 1;
        transitionCount += matches;
    }
    const transitionDensity = transitionCount / Math.max(words.length / 100, 1);

    // Score: lower = more predictable (AI-like)
    return Math.max(5, Math.min(95, (1 - commonRatio) * 60 + (1 - Math.min(transitionDensity, 1)) * 40));
}

function calculateBurstiness(sentences) {
    if (sentences.length < 2) return 0.5;

    const lengths = sentences.map(s => s.split(/\s+/).length);
    const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    const variance = lengths.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / lengths.length;
    const stddev = Math.sqrt(variance);
    const cv = stddev / Math.max(mean, 1); // coefficient of variation

    // Higher cv = more bursty = more human-like
    return Math.min(cv, 1.5) / 1.5;
}

function calculateVocabRichness(words, uniqueWords) {
    if (words.length === 0) return 0.5;

    // Type-token ratio with root correction for text length
    const ttr = uniqueWords.size / Math.sqrt(words.length);

    // Normalize to 0-1 range (typical values: 3-10)
    return Math.min(ttr / 10, 1);
}

function calculateUniformity(sentences) {
    if (sentences.length < 3) return 0.5;

    const lengths = sentences.map(s => s.split(/\s+/).length);

    // Check how many sentences are very close in length
    const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    let closeCount = 0;
    for (const l of lengths) {
        if (Math.abs(l - mean) < mean * 0.25) closeCount++;
    }
    const uniformRatio = closeCount / lengths.length;

    // Also check repetitive sentence starters
    const starters = sentences.map(s => {
        const words = s.trim().split(/\s+/);
        return words.slice(0, 2).join(' ').toLowerCase();
    });
    const starterCounts = {};
    for (const s of starters) {
        starterCounts[s] = (starterCounts[s] || 0) + 1;
    }
    const uniqueStarters = Object.keys(starterCounts).length;
    const starterDiversity = uniqueStarters / Math.max(starters.length, 1);

    // Higher = more uniform = more AI-like
    return (uniformRatio * 0.6 + (1 - starterDiversity) * 0.4);
}

function displayAIResults(result, text) {
    const container = document.getElementById('ai-results');
    container.classList.remove('hidden');

    // Update gauge
    const gaugeOffset = 314 - (314 * result.aiProbability / 100);
    const gaugeFill = document.getElementById('ai-gauge-fill');
    gaugeFill.style.strokeDashoffset = gaugeOffset;

    if (result.aiProbability > 70) {
        gaugeFill.style.stroke = 'var(--accent-red)';
    } else if (result.aiProbability > 40) {
        gaugeFill.style.stroke = 'var(--accent-amber)';
    } else {
        gaugeFill.style.stroke = 'var(--accent-green)';
    }

    document.getElementById('ai-score').textContent = result.aiProbability + '%';
    document.getElementById('perplexity-score').textContent = result.perplexity + '/100';
    document.getElementById('burstiness-score').textContent = result.burstiness + '%';
    document.getElementById('vocab-richness').textContent = result.vocabRichness + '%';

    // Verdict
    document.getElementById('ai-verdict').textContent = result.verdict;
    document.getElementById('ai-verdict-detail').textContent = result.verdictDetail;
    const verdictIcon = document.getElementById('ai-verdict-icon');
    verdictIcon.className = `verdict-icon ${result.verdictClass}`;
    verdictIcon.textContent = result.verdictClass === 'danger' ? '🤖' : result.verdictClass === 'warning' ? '⚡' : '✍';

    // Progress bars
    updateProgressBar('perplexity-bar', result.perplexitySignal, result.perplexitySignal);
    updateProgressBar('burstiness-bar', result.burstySignal, result.burstySignal);
    updateProgressBar('vocab-bar', result.vocabSignal, result.vocabSignal);
    updateProgressBar('uniformity-bar', result.uniformSignal, result.uniformSignal);

    // Explanation reasons
    const reasonsContainer = document.getElementById('ai-explanation-reasons');
    reasonsContainer.innerHTML = `
        <p class="explanation-summary ${result.reasons.summaryClass}">${result.reasons.summaryIcon} ${escapeHtml(result.reasons.summary)}</p>
        <div class="reasons-list">
            ${result.reasons.items.map(r => `
                <div class="reason-item ${r.type}">
                    <span class="reason-icon">${r.icon}</span>
                    <div class="reason-content">
                        <span class="reason-title">${escapeHtml(r.title)}</span>
                        <span class="reason-text">${escapeHtml(r.text)}</span>
                    </div>
                </div>
            `).join('')}
        </div>
    `;

    // Sentence highlighting
    const highlightedDiv = document.getElementById('ai-highlighted-text');
    highlightedDiv.innerHTML = result.sentenceAnalysis.map(s =>
        `<span class="sentence-${s.label}" title="AI Score: ${s.score}%">${escapeHtml(s.text)}</span>`
    ).join(' ');

    container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function generateExplanationReasons({ perplexitySignal, burstySignal, vocabSignal, uniformSignal, aiProbability, verdictClass }) {
    const items = [];

    // Perplexity explanation
    if (perplexitySignal > 60) {
        items.push({
            icon: '🔮', type: 'ai-signal', title: 'Predictable Word Choices',
            text: 'The text uses highly predictable vocabulary and phrasing, which is common in AI-generated content that favors statistically likely word sequences.'
        });
    } else if (perplexitySignal > 35) {
        items.push({
            icon: '🔮', type: 'mixed-signal', title: 'Moderate Word Predictability',
            text: 'Word choices show a moderate level of predictability — neither strongly human nor strongly AI in nature.'
        });
    } else {
        items.push({
            icon: '🔮', type: 'human-signal', title: 'Diverse Word Choices',
            text: 'The text uses varied, less predictable word choices typical of natural human writing with personal style.'
        });
    }

    // Burstiness explanation
    if (burstySignal > 60) {
        items.push({
            icon: '📊', type: 'ai-signal', title: 'Uniform Sentence Lengths',
            text: 'Sentences are very consistent in length. Human writing typically alternates between short punchy sentences and longer descriptive ones.'
        });
    } else if (burstySignal > 35) {
        items.push({
            icon: '📊', type: 'mixed-signal', title: 'Somewhat Uniform Sentences',
            text: 'Sentence length variation is moderate — some natural variation exists but less than typically expected from human writing.'
        });
    } else {
        items.push({
            icon: '📊', type: 'human-signal', title: 'Natural Sentence Variation',
            text: 'The text shows good "burstiness" — a natural mix of short and long sentences, which is a hallmark of genuine human writing.'
        });
    }

    // Vocabulary explanation
    if (vocabSignal > 60) {
        items.push({
            icon: '📝', type: 'ai-signal', title: 'Limited Vocabulary Range',
            text: 'The text draws from a narrow vocabulary pool. AI models tend to favor common, safe word choices over creative or unusual ones.'
        });
    } else if (vocabSignal > 35) {
        items.push({
            icon: '📝', type: 'mixed-signal', title: 'Average Vocabulary Diversity',
            text: 'Vocabulary richness is in the mid-range — not distinctive enough to strongly indicate either human or AI authorship.'
        });
    } else {
        items.push({
            icon: '📝', type: 'human-signal', title: 'Rich Vocabulary',
            text: 'The text displays diverse vocabulary usage with varied word choices, suggesting a personal writing style typical of human authors.'
        });
    }

    // Uniformity explanation
    if (uniformSignal > 60) {
        items.push({
            icon: '🔁', type: 'ai-signal', title: 'Repetitive Sentence Patterns',
            text: 'Sentence structures follow repetitive patterns with similar openings. AI tends to default to formulaic structures like "Furthermore,..." or "Additionally,...".'
        });
    } else if (uniformSignal > 35) {
        items.push({
            icon: '🔁', type: 'mixed-signal', title: 'Some Structural Repetition',
            text: 'There is some repetition in sentence patterns, though not conclusively pointing to AI or human origin.'
        });
    } else {
        items.push({
            icon: '🔁', type: 'human-signal', title: 'Varied Sentence Structures',
            text: 'The text uses diverse sentence openers and structures, reflecting the creative and non-formulaic nature of human writing.'
        });
    }

    // Summary
    let summary, summaryIcon, summaryClass;
    if (verdictClass === 'danger') {
        summaryIcon = '🤖';
        summaryClass = 'summary-ai';
        summary = 'Multiple indicators suggest this text was generated by AI. The writing lacks the natural irregularities, varied rhythm, and personal style typically found in human-written content.';
    } else if (verdictClass === 'warning') {
        summaryIcon = '⚡';
        summaryClass = 'summary-mixed';
        summary = 'The analysis shows mixed signals. This text may have been partially written or edited by AI, or it could be a very structured piece of human writing. Manual review is recommended.';
    } else {
        summaryIcon = '✍️';
        summaryClass = 'summary-human';
        summary = 'The text exhibits natural writing patterns — varied sentence lengths, diverse vocabulary, and unpredictable phrasing — consistent with genuine human authorship.';
    }

    return { items, summary, summaryIcon, summaryClass };
}

function updateProgressBar(barId, percentage, signal) {
    const bar = document.getElementById(barId);
    bar.style.width = percentage + '%';

    if (signal > 70) {
        bar.style.background = 'linear-gradient(90deg, var(--accent-red), #f87171)';
    } else if (signal > 40) {
        bar.style.background = 'linear-gradient(90deg, var(--accent-amber), #fbbf24)';
    } else {
        bar.style.background = 'linear-gradient(90deg, var(--accent-green), #34d399)';
    }
}

// ===== Stats =====
function renderStats() {
    document.getElementById('total-scans').textContent = state.stats.totalScans;
    document.getElementById('plagiarism-flags').textContent = state.stats.plagiarismFlags;
    document.getElementById('ai-flags').textContent = state.stats.aiFlags;
    document.getElementById('clean-submissions').textContent = state.stats.cleanSubmissions;
}

function saveStats() {
    localStorage.setItem('academiguard_stats', JSON.stringify(state.stats));
}

// ===== History =====
function addToHistory(type, score, verdict) {
    const entry = {
        date: new Date().toLocaleString(),
        type,
        score: score + '%',
        verdict,
        badgeClass: score > 70 ? 'badge-danger' : score > 40 ? 'badge-warning' : 'badge-clean'
    };
    state.history.unshift(entry);
    if (state.history.length > 50) state.history.pop();
    localStorage.setItem('academiguard_history', JSON.stringify(state.history));
    renderHistory();
    renderActivityList();
}

function renderHistory() {
    const tbody = document.getElementById('history-table-body');
    const empty = document.getElementById('history-empty');

    if (state.history.length === 0) {
        tbody.innerHTML = '';
        empty.style.display = 'flex';
        return;
    }

    empty.style.display = 'none';
    tbody.innerHTML = state.history.map(entry => `
        <tr>
            <td>${escapeHtml(entry.date)}</td>
            <td>${escapeHtml(entry.type)}</td>
            <td>${escapeHtml(entry.type)}</td>
            <td>${escapeHtml(entry.score)}</td>
            <td><span class="activity-badge ${entry.badgeClass}">${escapeHtml(entry.verdict)}</span></td>
        </tr>
    `).join('');
}

function renderActivityList() {
    const list = document.getElementById('activity-list');

    if (state.history.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="empty-icon">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                </svg>
                <p>No recent scans. Start by running a plagiarism check or AI detection analysis.</p>
            </div>
        `;
        return;
    }

    const recent = state.history.slice(0, 5);
    list.innerHTML = recent.map(entry => `
        <div class="activity-item">
            <div class="activity-dot ${entry.type === 'Plagiarism Check' ? 'plagiarism' : 'ai'}"></div>
            <div class="activity-info">
                <div class="activity-title">${escapeHtml(entry.type)}</div>
                <div class="activity-time">${escapeHtml(entry.date)}</div>
            </div>
            <span class="activity-badge ${entry.badgeClass}">${escapeHtml(entry.verdict)}</span>
        </div>
    `).join('');
}

// ===== Export Report =====
function exportReport(type) {
    let reportContent = '';
    const timestamp = new Date().toLocaleString();

    if (type === 'plagiarism') {
        const riskScore = document.getElementById('plag-score').textContent;
        const flaggedCount = document.getElementById('plag-flagged-count').textContent;
        const commonCount = document.getElementById('plag-common-count').textContent;
        const styleScore = document.getElementById('plag-style-score').textContent;
        const vocabJumps = document.getElementById('plag-vocab-jumps').textContent;
        const verdict = document.getElementById('plagiarism-verdict').textContent;
        const summaryEl = document.getElementById('plag-summary-text');
        const summaryText = summaryEl ? summaryEl.textContent.trim() : '';

        // Collect flagged sections text
        const flaggedEls = document.querySelectorAll('#plag-flagged-sections .reason-item');
        let flaggedDetails = '';
        flaggedEls.forEach((el, i) => {
            const title = el.querySelector('.reason-title');
            const text = el.querySelector('.reason-text');
            const badge = el.querySelector('.severity-badge');
            flaggedDetails += `  ${i + 1}. [${badge ? badge.textContent.trim() : 'N/A'}] ${title ? title.textContent.trim() : ''}\n`;
            flaggedDetails += `     ${text ? text.textContent.trim() : ''}\n\n`;
        });

        reportContent = `
ACADEMIGUARD - PLAGIARISM ANALYSIS REPORT
==========================================
Generated: ${timestamp}

EXECUTIVE SUMMARY
-----------------
${summaryText}

RESULTS SUMMARY
---------------
Plagiarism Risk: ${riskScore}
Flagged Sections: ${flaggedCount}
Common Phrases Found: ${commonCount}
Style Consistency: ${styleScore}
Vocabulary Jumps: ${vocabJumps}

VERDICT: ${verdict}

${flaggedDetails ? 'FLAGGED SECTIONS\n----------------\n' + flaggedDetails : ''}
Analyzed Document:
------------------
${document.getElementById('text-input-plag').value}

---
Report generated by AcademiGuard v1.0
This is a prototype analysis and should be used as a preliminary screening tool.
        `.trim();
    } else if (type === 'history') {
        reportContent = `
ACADEMIGUARD - HISTORY COMPARISON REPORT
=========================================
Generated: ${timestamp}

Document compared against ${state.documents.length} stored documents.

Analyzed Document:
------------------
${document.getElementById('text-input-plag').value}

---
Report generated by AcademiGuard v1.0
        `.trim();
    } else {
        const aiScore = document.getElementById('ai-score').textContent;
        const perplexity = document.getElementById('perplexity-score').textContent;
        const burstiness = document.getElementById('burstiness-score').textContent;
        const vocab = document.getElementById('vocab-richness').textContent;
        const verdict = document.getElementById('ai-verdict').textContent;

        reportContent = `
ACADEMIGUARD - AI CONTENT DETECTION REPORT
===========================================
Generated: ${timestamp}

RESULTS SUMMARY
---------------
AI Probability Score: ${aiScore}
Perplexity Score: ${perplexity}
Burstiness Score: ${burstiness}
Vocabulary Richness: ${vocab}

VERDICT: ${verdict}

Analyzed Text:
--------------
${document.getElementById('text-input-ai').value}

---
Report generated by AcademiGuard v1.0
This is a prototype analysis using statistical heuristics.
Results should be used as a preliminary screening tool, not as definitive proof.
        `.trim();
    }

    // Download as text file
    const blob = new Blob([reportContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `academiguard_${type}_report_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);

    showToast('Report exported successfully', 'success');
}

// ===== Loading =====
function showLoading(text) {
    document.getElementById('loading-text').textContent = text;
    document.getElementById('loading-overlay').classList.remove('hidden');
}

function hideLoading() {
    document.getElementById('loading-overlay').classList.add('hidden');
}

// ===== Toast Notifications =====
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icons = { success: '✓', error: '✗', info: 'ℹ' };
    toast.innerHTML = `
        <span class="toast-icon">${icons[type] || icons.info}</span>
        <span class="toast-message">${escapeHtml(message)}</span>
    `;

    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('toast-out');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}
