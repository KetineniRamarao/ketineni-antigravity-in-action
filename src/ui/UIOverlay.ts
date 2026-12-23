import {
  WORLD_ZONE_LAYOUT,
  type AppState,
  type BuildingDef,
  type BuildingId,
  type NearbyActivityPrompt,
  type NearbyJobPrompt,
  type PlayerSnapshot,
  type PortfolioSection,
  type ProfileData,
  type SoundAPI,
  type TimeOfDay,
  type UIOverlayAPI,
  type UIOverlayCallbacks,
  type VirtualInputState,
  type WorldZoneId,
} from '../types/world';

interface UIOverlayOptions {
  profile: ProfileData;
  buildings: readonly BuildingDef[];
  sound: SoundAPI;
  callbacks: UIOverlayCallbacks;
}

// Radar maps X in [-74, 74] and Z centered at -20 (covering z=-86 Promenade up to z=+48 South edge)
const MAP_CENTER_Z = -20;
const MAP_WORLD_RADIUS = 74;

const PORTFOLIO_TABS: readonly { id: PortfolioSection; label: string; icon: string }[] = [
  { id: 'about', label: 'About', icon: '🏢' },
  { id: 'jobs', label: 'All 14 Jobs', icon: '💼' },
  { id: 'projects', label: 'Projects', icon: '⚒️' },
  { id: 'skills', label: 'Skills', icon: '🧬' },
  { id: 'innovation', label: 'Innovation', icon: '🔭' },
  { id: 'achievements', label: 'Achievements', icon: '🏆' },
  { id: 'contact', label: 'Contact', icon: '📡' },
];

const ICONS = {
  soundOn: `<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`,
  portfolio: `<svg viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  day: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
  dusk: `<svg viewBox="0 0 24 24"><path d="M17 18a5 5 0 0 0-10 0"/><line x1="12" y1="2" x2="12" y2="9"/><line x1="4.22" y1="10.22" x2="5.64" y2="11.64"/><line x1="1" y1="18" x2="3" y2="18"/><line x1="21" y1="18" x2="23" y2="18"/><line x1="18.36" y1="11.64" x2="19.78" y2="10.22"/><line x1="23" y1="22" x2="1" y2="22"/></svg>`,
  night: `<svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  camera: `<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><polyline points="3 3 3 8 8 8"/></svg>`,
  help: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/></svg>`,
  playerArrow: `<svg viewBox="0 0 24 24"><path d="M12 2L19 20L12 16L5 20L12 2Z" fill="#38bdf8" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
};

function esc(value: string): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeHttpsUrl(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function safeHexColor(raw?: string, fallback = '#38bdf8'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  return /^#[0-9a-fA-F]{3,8}$/.test(raw) ? raw : fallback;
}

function worldToMapPct(x: number, z: number): { left: number; top: number } {
  const dx = Math.max(-MAP_WORLD_RADIUS, Math.min(MAP_WORLD_RADIUS, x));
  const dz = Math.max(-MAP_WORLD_RADIUS, Math.min(MAP_WORLD_RADIUS, z - MAP_CENTER_Z));
  return {
    left: 50 + (dx / MAP_WORLD_RADIUS) * 42,
    top: 50 + (dz / MAP_WORLD_RADIUS) * 42,
  };
}

function timeIcon(time: TimeOfDay): string {
  if (time === 'day') return ICONS.day;
  if (time === 'dusk') return ICONS.dusk;
  return ICONS.night;
}

function timeLabel(time: TimeOfDay): string {
  if (time === 'day') return 'Daylight';
  if (time === 'dusk') return 'Dusk';
  return 'Night';
}

function timeShortLabel(time: TimeOfDay): string {
  if (time === 'day') return 'Day';
  if (time === 'dusk') return 'Dusk';
  return 'Night';
}

function nextTimeOfDay(time: TimeOfDay): TimeOfDay {
  if (time === 'day') return 'dusk';
  if (time === 'dusk') return 'night';
  return 'day';
}

function padJobIndex(idx: number): string {
  return `#${String(idx + 1).padStart(2, '0')}`;
}

export function createUIOverlay(options: UIOverlayOptions): UIOverlayAPI {
  const { profile, buildings, sound, callbacks } = options;
  const buildingMap = new Map<BuildingId, BuildingDef>(buildings.map((b) => [b.id, b]));
  const sectionToBuilding = new Map<PortfolioSection, BuildingDef>(
    buildings.map((b) => [b.portfolioSection, b]),
  );
  const jobEntries = profile.experience.filter((e) => !e.role.startsWith('Education ·'));
  const eduEntries = profile.experience.filter((e) => e.role.startsWith('Education ·'));

  let rootEl: HTMLDivElement | null = null;
  let titleScreen: HTMLDivElement | null = null;
  let hudLayer: HTMLDivElement | null = null;
  let progressText: HTMLSpanElement | null = null;
  let progressDotsWrap: HTMLDivElement | null = null;
  let trophyBtn: HTMLButtonElement | null = null;
  let muteBtnHud: HTMLButtonElement | null = null;
  let muteBtnTitle: HTMLButtonElement | null = null;
  let timeBtn: HTMLButtonElement | null = null;
  let timeBtnTitle: HTMLButtonElement | null = null;
  let helpBtn: HTMLButtonElement | null = null;
  let helpPopover: HTMLDivElement | null = null;
  let badgesPopover: HTMLDivElement | null = null;
  let badgesListWrap: HTMLDivElement | null = null;
  let controlsHint: HTMLDivElement | null = null;
  let approachCard: HTMLDivElement | null = null;
  let mapPlayer: HTMLDivElement | null = null;
  let mapPlayerArrow: HTMLDivElement | null = null;
  let mapPins = new Map<BuildingId, HTMLButtonElement>();
  let modalBackdrop: HTMLDivElement | null = null;
  let gameModalShell: HTMLDivElement | null = null;
  let gameModalIcon: HTMLDivElement | null = null;
  let gameModalTitle: HTMLDivElement | null = null;
  let gameModalSub: HTMLDivElement | null = null;
  let gameModalScore: HTMLDivElement | null = null;
  let gameContainer: HTMLDivElement | null = null;
  let drawerBackdrop: HTMLDivElement | null = null;
  let drawerTabsWrap: HTMLDivElement | null = null;
  let drawerBody: HTMLDivElement | null = null;
  let toastStack: HTMLDivElement | null = null;
  let celebrationBackdrop: HTMLDivElement | null = null;
  let touchActionBtn: HTMLButtonElement | null = null;

  let currentState: AppState | null = null;
  let currentSection: PortfolioSection = 'about';
  let lastPromptKey = '';
  let lastNearbyJob: NearbyJobPrompt | null = null;
  let lastNearbyActivity: NearbyActivityPrompt | null = null;
  let helpOpen = false;
  let badgesOpen = false;
  let toastTimers = new Set<number>();

  // Virtual joystick state
  let joystickEl: HTMLDivElement | null = null;
  let joystickKnob: HTMLDivElement | null = null;
  let activePointerId: number | null = null;
  const virtualInput: VirtualInputState = { moveX: 0, moveZ: 0, jump: false, dash: false };

  function emitVirtualInput(): void {
    callbacks.onVirtualInput({ ...virtualInput });
  }

  function clearToastTimers(): void {
    for (const id of toastTimers) {
      window.clearTimeout(id);
    }
    toastTimers.clear();
  }

  function setLocalPopover(target: 'help' | 'badges' | null): void {
    helpOpen = target === 'help';
    badgesOpen = target === 'badges';
    helpPopover?.classList.toggle('ag-hidden', !helpOpen);
    badgesPopover?.classList.toggle('ag-hidden', !badgesOpen);
    helpBtn?.classList.toggle('is-active', helpOpen);
    trophyBtn?.classList.toggle('is-active', badgesOpen);
  }

  function renderBuildingPrompt(building: BuildingDef): void {
    if (!approachCard || !currentState) return;
    const prog = currentState.progress[building.id];
    const cleared = Boolean(prog?.cleared);
    const highScore = prog?.highScore ?? 0;
    const accent = safeHexColor(building.themeColor);

    approachCard.style.setProperty('--ag-accent', accent);
    approachCard.innerHTML = `
      <div class="ag-approach-header">
        <div class="ag-approach-icon">${esc(building.icon)}</div>
        <div class="ag-approach-title-wrap">
          <div class="ag-approach-title-row">
            <h3 class="ag-approach-name">${esc(building.name)}</h3>
            <span class="ag-status-pill ${cleared ? 'is-cleared' : 'is-open'}">
              ${cleared ? '★ Cleared' : 'Open'}
            </span>
          </div>
          <div class="ag-approach-game">🎮 ${esc(building.miniGameTitle)} · ${esc(building.subtitle)}</div>
        </div>
      </div>
      <div class="ag-approach-meta">
        <span>Badge: ${esc(building.badgeTitle)}</span>
        <span>Best: ${highScore > 0 ? Math.round(highScore) : '—'}</span>
      </div>
      <div class="ag-approach-actions">
        <button type="button" class="ag-btn ag-btn-primary" data-action="play-nearby">
          Play 3D Mini-Game <span class="ag-kbd" style="margin:0 0 0 4px;">E</span>
        </button>
        <button type="button" class="ag-btn ag-btn-ghost ag-btn-sm" data-action="info-nearby">
          View Info
        </button>
      </div>
    `;

    const playBtn = approachCard.querySelector<HTMLButtonElement>('[data-action="play-nearby"]');
    const infoBtn = approachCard.querySelector<HTMLButtonElement>('[data-action="info-nearby"]');
    playBtn?.addEventListener('pointerenter', () => sound.playHover());
    playBtn?.addEventListener('click', () => callbacks.onOpenBuilding(building.id));
    infoBtn?.addEventListener('pointerenter', () => sound.playHover());
    infoBtn?.addEventListener('click', () => callbacks.onOpenPortfolio(building.portfolioSection));
  }

  function renderJobPrompt(job: NearbyJobPrompt): void {
    if (!approachCard) return;
    const cleared = Boolean(currentState?.jobCleared?.[job.jobIndex]);
    approachCard.style.setProperty('--ag-accent', cleared ? '#34d399' : '#fbbf24');
    approachCard.innerHTML = `
      <div class="ag-approach-header">
        <div class="ag-approach-icon">${esc(padJobIndex(job.jobIndex))}</div>
        <div class="ag-approach-title-wrap">
          <div class="ag-approach-title-row">
            <h3 class="ag-approach-name">${esc(job.org)}</h3>
            <span class="ag-status-pill ${cleared ? 'is-cleared' : 'is-open'}">${cleared ? '★ Cleared' : 'Job Game'}</span>
          </div>
          <div class="ag-approach-game">${esc(job.role)} · ${esc(job.period)}</div>
        </div>
      </div>
      <p class="ag-approach-summary">${esc(job.summary)}</p>
      <div class="ag-approach-actions">
        <button type="button" class="ag-btn ag-btn-primary" data-action="play-job">
          Play 3D Job <span class="ag-kbd" style="margin:0 0 0 4px;">F</span>
        </button>
        <button type="button" class="ag-btn ag-btn-gold ag-btn-sm" data-action="open-job">
          Story <span class="ag-kbd" style="margin:0 0 0 4px;color:#0f172a;background:rgba(255,255,255,0.45);">E</span>
        </button>
      </div>
    `;
    approachCard.querySelector('[data-action="play-job"]')?.addEventListener('click', () => {
      callbacks.onPlayJobGame?.(job.jobIndex);
    });
    approachCard.querySelector('[data-action="open-job"]')?.addEventListener('click', () => {
      callbacks.onOpenPortfolio('jobs', job.jobIndex);
    });
  }

  function renderActivityPrompt(activity: NearbyActivityPrompt): void {
    if (!approachCard) return;
    const zoneColor =
      activity.zone === 'bowling'
        ? '#38bdf8'
        : activity.zone === 'soccer'
          ? '#34d399'
          : activity.zone === 'tower'
            ? '#a855f7'
            : '#fbbf24';
    const zoneIcon =
      activity.zone === 'bowling'
        ? '🎳'
        : activity.zone === 'soccer'
          ? '⚽'
          : activity.zone === 'tower'
            ? '🧱'
            : activity.zone === 'chimes'
              ? '🎵'
              : activity.zone === 'rings'
                ? '💫'
                : '🚀';

    approachCard.style.setProperty('--ag-accent', zoneColor);
    approachCard.innerHTML = `
      <div class="ag-approach-header">
        <div class="ag-approach-icon">${zoneIcon}</div>
        <div class="ag-approach-title-wrap">
          <div class="ag-approach-title-row">
            <h3 class="ag-approach-name">${esc(activity.title)}</h3>
            ${activity.scoreText ? `<span class="ag-status-pill is-open">${esc(activity.scoreText)}</span>` : ''}
          </div>
          <div class="ag-approach-game">${esc(activity.hint)}</div>
        </div>
      </div>
      ${
        activity.canTriggerWithF
          ? `
        <div class="ag-approach-actions">
          <button type="button" class="ag-btn ag-btn-primary" data-action="trigger-toy">
            ${esc(activity.actionLabel)} <span class="ag-kbd" style="margin:0 0 0 4px;">F</span>
          </button>
        </div>
      `
          : ''
      }
    `;
    approachCard.querySelector('[data-action="trigger-toy"]')?.addEventListener('click', () => {
      callbacks.onTriggerActivity();
    });
  }

  function syncPrompt(
    nearbyBuildingId: BuildingId | null,
    nearbyJob: NearbyJobPrompt | null,
    nearbyActivity: NearbyActivityPrompt | null,
  ): void {
    const isExploring = currentState?.mode === 'exploring';
    if (!isExploring) {
      approachCard?.classList.remove('is-visible');
      touchActionBtn?.classList.add('ag-hidden');
      lastPromptKey = '';
      return;
    }

    if (nearbyBuildingId) {
      const b = buildingMap.get(nearbyBuildingId);
      if (b) {
        const key = `b:${nearbyBuildingId}:${currentState?.progress[nearbyBuildingId]?.cleared ? 1 : 0}:${currentState?.progress[nearbyBuildingId]?.highScore ?? 0}`;
        if (key !== lastPromptKey) {
          renderBuildingPrompt(b);
          lastPromptKey = key;
        }
        approachCard?.classList.add('is-visible');
        if (touchActionBtn) {
          touchActionBtn.textContent = 'ENTER';
          touchActionBtn.classList.remove('ag-hidden');
        }
        return;
      }
    }

    if (nearbyJob) {
      const cleared = Boolean(currentState?.jobCleared?.[nearbyJob.jobIndex]);
      const key = `j:${nearbyJob.jobIndex}:${cleared ? 1 : 0}`;
      if (key !== lastPromptKey) {
        renderJobPrompt(nearbyJob);
        lastPromptKey = key;
      }
      approachCard?.classList.add('is-visible');
      if (touchActionBtn) {
        touchActionBtn.textContent = callbacks.onPlayJobGame ? 'PLAY' : 'READ';
        touchActionBtn.classList.remove('ag-hidden');
      }
      return;
    }

    if (nearbyActivity) {
      const key = `a:${nearbyActivity.zone}:${nearbyActivity.scoreText ?? ''}:${nearbyActivity.hint}`;
      if (key !== lastPromptKey) {
        renderActivityPrompt(nearbyActivity);
        lastPromptKey = key;
      }
      approachCard?.classList.add('is-visible');
      if (touchActionBtn) {
        if (nearbyActivity.canTriggerWithF) {
          touchActionBtn.textContent = 'PLAY';
          touchActionBtn.classList.remove('ag-hidden');
        } else {
          touchActionBtn.classList.add('ag-hidden');
        }
      }
      return;
    }

    lastPromptKey = '';
    approachCard?.classList.remove('is-visible');
    touchActionBtn?.classList.add('ag-hidden');
  }

  function renderBadgesList(): void {
    if (!badgesListWrap || !currentState) return;
    const jobsShortcut = `
      <button type="button" class="ag-badge-row is-cleared" data-travel-zone="jobs">
        <span class="ag-badge-row-icon" style="border:1px solid #fbbf2466">💼</span>
        <span class="ag-badge-row-info">
          <div class="ag-badge-row-name">14-Job Career Promenade</div>
          <div class="ag-badge-row-sub">Dedicated floating district · #01–#14</div>
        </span>
        <span class="ag-badge-go is-cleared">Go →</span>
      </button>
    `;

    const buildingRows = buildings
      .map((b) => {
        const p = currentState?.progress[b.id];
        const cleared = Boolean(p?.cleared);
        const best = p?.highScore ? `${Math.round(p.highScore)} pts` : 'Not played';
        const color = safeHexColor(b.themeColor);
        return `
          <button type="button" class="ag-badge-row ${cleared ? 'is-cleared' : ''}" data-travel="${esc(b.id)}">
            <span class="ag-badge-row-icon" style="border:1px solid ${esc(color)}66">${esc(b.icon)}</span>
            <span class="ag-badge-row-info">
              <div class="ag-badge-row-name">${esc(b.name)} ${cleared ? '✓' : ''}</div>
              <div class="ag-badge-row-sub">${esc(b.badgeTitle)} · ${esc(best)}</div>
            </span>
            <span class="ag-badge-go ${cleared ? 'is-cleared' : ''}">Go →</span>
          </button>
        `;
      })
      .join('');

    badgesListWrap.innerHTML = jobsShortcut + buildingRows;

    badgesListWrap.querySelectorAll<HTMLButtonElement>('[data-travel-zone]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const zone = btn.dataset.travelZone as WorldZoneId | undefined;
        if (zone) {
          setLocalPopover(null);
          callbacks.onFastTravel(zone);
        }
      });
    });

    badgesListWrap.querySelectorAll<HTMLButtonElement>('[data-travel]').forEach((btn) => {
      btn.addEventListener('pointerenter', () => sound.playHover());
      btn.addEventListener('click', () => {
        const id = btn.dataset.travel as BuildingId | undefined;
        if (id) {
          setLocalPopover(null);
          callbacks.onFastTravel(id);
        }
      });
    });
  }

  function renderPortfolioSection(section: PortfolioSection, focusJobIndex?: number): void {
    currentSection = section;
    if (drawerTabsWrap) {
      drawerTabsWrap.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.tab === section);
      });
    }
    if (!drawerBody) return;

    const linkedBuilding = sectionToBuilding.get(section);
    const jumpHtml =
      linkedBuilding && section !== 'jobs'
        ? `
        <div class="ag-section-jump">
          <span>${esc(linkedBuilding.icon)} Linked Landmark: <strong>${esc(linkedBuilding.name)}</strong> (${esc(linkedBuilding.miniGameTitle)})</span>
          <button type="button" class="ag-btn ag-btn-sm ag-btn-primary" data-jump-building="${esc(linkedBuilding.id)}">
            Play 3D
          </button>
        </div>
      `
        : '';

    let bodyHtml = '';

    if (section === 'about') {
      bodyHtml = `
        <div class="ag-portfolio-card">
          <h3 class="ag-card-title">About ${esc(profile.name)}</h3>
          <p class="ag-card-text">${esc(profile.bio)}</p>
          <div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:8px;">
            <button type="button" class="ag-btn ag-btn-gold ag-btn-sm" data-open-all-jobs>
              💼 Browse All ${jobEntries.length} Jobs
            </button>
            <button type="button" class="ag-btn ag-btn-ghost ag-btn-sm" data-visit-promenade>
              Visit Career Promenade in 3D →
            </button>
          </div>
        </div>
        <h4 style="margin:6px 0 0;font-size:0.86rem;letter-spacing:0.06em;text-transform:uppercase;color:var(--ag-text-dim);">Education</h4>
        ${eduEntries
          .map(
            (edu) => `
          <div class="ag-portfolio-card">
            <div class="ag-card-top">
              <div>
                <h4 class="ag-card-title">${esc(edu.role.replace(/^Education ·\s*/, ''))}</h4>
                <div class="ag-card-sub">${esc(edu.org)}</div>
              </div>
              <span class="ag-card-period">${esc(edu.period)}</span>
            </div>
            <p class="ag-card-text">${esc(edu.summary)}</p>
            ${
              edu.highlights.length > 0
                ? `<ul class="ag-card-list">${edu.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`
                : ''
            }
          </div>
        `,
          )
          .join('')}
      `;
    } else if (section === 'jobs') {
      const jobsClearedCount = jobEntries.filter((_, i) => Boolean(currentState?.jobCleared?.[i])).length;
      bodyHtml = `
        <div class="ag-jobs-summary-bar">
          <span>💼 <strong>${jobEntries.length} Career Chapters</strong> · ${jobsClearedCount}/${jobEntries.length} 3D Jobs Cleared</span>
          <button type="button" class="ag-btn ag-btn-gold ag-btn-sm" data-visit-promenade>
            Visit Promenade in 3D →
          </button>
        </div>
        ${jobEntries
          .map((exp, idx) => {
            const cleared = Boolean(currentState?.jobCleared?.[idx]);
            return `
          <div class="ag-portfolio-card ${focusJobIndex === idx ? 'is-focused' : ''}" data-job-card="${idx}">
            <div class="ag-card-top">
              <div style="display:flex;align-items:flex-start;gap:10px;min-width:0;flex:1;">
                <span class="ag-job-index-pill">${esc(padJobIndex(idx))}</span>
                <div style="min-width:0;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <h4 class="ag-card-title">${esc(exp.role)}</h4>
                    ${cleared ? '<span class="ag-status-pill is-cleared">★ Cleared</span>' : ''}
                  </div>
                  <div class="ag-card-sub">${esc(exp.org)}</div>
                </div>
              </div>
              <span class="ag-card-period">${esc(exp.period)}</span>
            </div>
            ${exp.isPlaceholder ? '<span class="ag-editable-tag">Editable slot · src/data/profile.ts</span>' : ''}
            <p class="ag-card-text">${esc(exp.summary)}</p>
            ${
              exp.highlights.length > 0
                ? `<ul class="ag-card-list">${exp.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`
                : ''
            }
            <div class="ag-job-card-footer" style="gap:8px;">
              <button type="button" class="ag-btn ag-btn-sm ag-btn-primary" data-play-job="${idx}">
                ▶ Play 3D Job
              </button>
              <button type="button" class="ag-btn ag-btn-sm ag-btn-ghost" data-visit-job="${idx}">
                Visit in 3D →
              </button>
            </div>
          </div>
        `;
          })
          .join('')}
      `;
    } else if (section === 'projects') {
      bodyHtml = profile.projects
        .map((proj) => {
          const safeUrl = safeHttpsUrl(proj.url);
          return `
        <div class="ag-portfolio-card">
          <div class="ag-card-top">
            <div>
              <h4 class="ag-card-title">${esc(proj.title)}</h4>
              <div class="ag-card-sub">${esc(proj.tagline)}</div>
            </div>
            ${safeUrl ? `<a class="ag-btn ag-btn-sm ag-btn-ghost" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">Open ↗</a>` : ''}
          </div>
          ${proj.isPlaceholder ? '<span class="ag-editable-tag">Editable slot · src/data/profile.ts</span>' : ''}
          <p class="ag-card-text">${esc(proj.summary)}</p>
          <p class="ag-card-text" style="color:#fde68a;font-size:0.8rem;">Impact: ${esc(proj.impact)}</p>
          <div class="ag-chip-row">
            ${proj.tech.map((t) => `<span class="ag-chip">${esc(t)}</span>`).join('')}
          </div>
        </div>
      `;
        })
        .join('');
    } else if (section === 'skills') {
      bodyHtml = `
        <div class="ag-portfolio-card">
          <h3 class="ag-card-title">Tech Stack & Craft</h3>
          <div style="display:flex;flex-direction:column;gap:12px;margin-top:14px;">
            ${profile.skills
              .map(
                (s) => `
              <div class="ag-skill-card">
                <div class="ag-skill-top">
                  <span>${s.icon ? `${esc(s.icon)} ` : ''}${esc(s.name)} <span style="color:var(--ag-text-dim);font-weight:500;font-size:0.74rem;">· ${esc(s.category)}</span></span>
                  <span style="font-family:var(--ag-font-mono);font-size:0.76rem;color:#7dd3fc;">${Math.max(0, Math.min(100, s.level))}%</span>
                </div>
                <div class="ag-skill-track">
                  <div class="ag-skill-fill" style="width:${Math.max(0, Math.min(100, s.level))}%"></div>
                </div>
              </div>
            `,
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (section === 'innovation') {
      bodyHtml = profile.innovations
        .map(
          (item) => `
        <div class="ag-portfolio-card">
          <div class="ag-card-top">
            <div>
              <h4 class="ag-card-title">${esc(item.title)}</h4>
              <div class="ag-card-sub">${esc(item.area)}</div>
            </div>
            <span class="ag-card-period">${esc(item.status)}</span>
          </div>
          ${item.isPlaceholder ? '<span class="ag-editable-tag">Editable slot · src/data/profile.ts</span>' : ''}
          <p class="ag-card-text">${esc(item.summary)}</p>
        </div>
      `,
        )
        .join('');
    } else if (section === 'achievements') {
      bodyHtml = profile.achievements
        .map(
          (ach) => `
        <div class="ag-portfolio-card">
          <div class="ag-card-top">
            <h4 class="ag-card-title">${esc(ach.title)}</h4>
            <span class="ag-card-period" style="color:#fde68a;">${esc(ach.metric)}</span>
          </div>
          ${ach.isPlaceholder ? '<span class="ag-editable-tag">Editable slot · src/data/profile.ts</span>' : ''}
          <p class="ag-card-text">${esc(ach.detail)}</p>
        </div>
      `,
        )
        .join('');
    } else {
      const linkCards: string[] = [];
      const linkedinUrl = safeHttpsUrl(profile.links.linkedin);
      if (linkedinUrl) {
        linkCards.push(
          `<a class="ag-link-card" href="${esc(linkedinUrl)}" target="_blank" rel="noopener noreferrer"><span>in · LinkedIn</span><span>↗</span></a>`,
        );
      }
      const behanceUrl = safeHttpsUrl(profile.links.behance);
      if (behanceUrl) {
        linkCards.push(
          `<a class="ag-link-card" href="${esc(behanceUrl)}" target="_blank" rel="noopener noreferrer"><span>Be · Behance</span><span>↗</span></a>`,
        );
      }
      const githubUrl = safeHttpsUrl(profile.links.github);
      if (githubUrl) {
        linkCards.push(
          `<a class="ag-link-card" href="${esc(githubUrl)}" target="_blank" rel="noopener noreferrer"><span>🐙 · GitHub</span><span>↗</span></a>`,
        );
      }
      const websiteUrl = safeHttpsUrl(profile.links.website);
      if (websiteUrl) {
        linkCards.push(
          `<a class="ag-link-card" href="${esc(websiteUrl)}" target="_blank" rel="noopener noreferrer"><span>🌐 · Website</span><span>↗</span></a>`,
        );
      }
      if (profile.links.email) {
        linkCards.push(
          `<button type="button" class="ag-link-card" data-copy-email="${esc(profile.links.email)}"><span>✉️ · ${esc(profile.links.email)}</span><span>Copy</span></button>`,
        );
      }

      bodyHtml = `
        <div class="ag-portfolio-card">
          <h3 class="ag-card-title">Signal Relay · Connect</h3>
          <p class="ag-card-text">${esc(profile.contactNote)}</p>
          <div class="ag-link-grid" style="margin-top:14px;">
            ${linkCards.join('')}
          </div>
        </div>
      `;
    }

    drawerBody.innerHTML = jumpHtml + bodyHtml;

    if (section === 'jobs' && typeof focusJobIndex === 'number') {
      const target = drawerBody.querySelector<HTMLElement>(`[data-job-card="${focusJobIndex}"]`);
      if (target) {
        window.setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 40);
      } else {
        drawerBody.scrollTop = 0;
      }
    } else {
      drawerBody.scrollTop = 0;
    }

    drawerBody.querySelector('[data-open-all-jobs]')?.addEventListener('click', () => {
      sound.playClick();
      renderPortfolioSection('jobs');
    });

    drawerBody.querySelector('[data-visit-promenade]')?.addEventListener('click', () => {
      closePortfolioInternal();
      callbacks.onFastTravel('jobs');
    });

    drawerBody.querySelectorAll<HTMLButtonElement>('[data-play-job]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.playJob);
        if (Number.isInteger(idx) && idx >= 0) {
          closePortfolioInternal();
          callbacks.onPlayJobGame?.(idx);
        }
      });
    });

    drawerBody.querySelectorAll<HTMLButtonElement>('[data-visit-job]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.visitJob);
        if (Number.isInteger(idx) && idx >= 0) {
          closePortfolioInternal();
          callbacks.onFastTravelJob(idx);
        }
      });
    });

    drawerBody.querySelectorAll<HTMLButtonElement>('[data-jump-building]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.jumpBuilding as BuildingId | undefined;
        if (id) {
          closePortfolioInternal();
          callbacks.onOpenBuilding(id);
        }
      });
    });

    const copyBtn = drawerBody.querySelector<HTMLButtonElement>('[data-copy-email]');
    copyBtn?.addEventListener('click', () => {
      const email = copyBtn.dataset.copyEmail;
      if (!email) return;
      void navigator.clipboard?.writeText(email).then(
        () => showToast('Email Copied', email, 'success'),
        () => showToast('Email', email, 'info'),
      );
    });
  }

  function closePortfolioInternal(): void {
    drawerBackdrop?.classList.add('ag-hidden');
  }

  function handleLocalKeyDown(event: KeyboardEvent): void {
    if (
      event.key.toLowerCase() === 'f' &&
      !event.repeat &&
      currentState?.mode === 'exploring' &&
      !currentState.nearbyBuildingId &&
      lastNearbyJob &&
      !lastNearbyActivity?.canTriggerWithF &&
      callbacks.onPlayJobGame
    ) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      event.preventDefault();
      callbacks.onPlayJobGame(lastNearbyJob.jobIndex);
      return;
    }
    if (event.key !== 'Escape') return;
    if (celebrationBackdrop && !celebrationBackdrop.classList.contains('ag-hidden')) {
      event.preventDefault();
      event.stopPropagation();
      celebrationBackdrop.classList.add('ag-hidden');
      sound.playClick();
    } else if (helpOpen || badgesOpen) {
      event.preventDefault();
      event.stopPropagation();
      setLocalPopover(null);
      sound.playClick();
    }
  }

  function buildUI(root: HTMLElement): void {
    root.innerHTML = '';

    rootEl = document.createElement('div');
    rootEl.className = 'ag-ui-root';
    rootEl.dataset.time = 'day';

    // 1. Title / Launch Screen
    titleScreen = document.createElement('div');
    titleScreen.className = 'ag-title-screen';
    titleScreen.innerHTML = `
      <div class="ag-title-top-actions">
        <button type="button" class="ag-btn ag-glass ag-toolbar-label-btn ag-time-btn" data-title-time data-time-mode="day" title="Atmosphere: Daylight — click to switch to Dusk" aria-label="Time of day: Day. Click to switch to Dusk.">
          ${ICONS.day}
          <span>Day</span>
        </button>
        <button type="button" class="ag-icon-btn" data-title-mute title="Toggle Sound" aria-label="Toggle Sound">
          ${ICONS.soundOn}
        </button>
      </div>
      <div class="ag-title-card">
        <div class="ag-title-eyebrow">
          <span class="ag-pulse-dot"></span>
          <span>Interactive 3D Portfolio · 14 Jobs · 6 3D Mini-Games</span>
        </div>
        <h1 class="ag-title-heading">Ketineni Antigravity in Action</h1>
        <p class="ag-title-subtitle">${esc(profile.headline)}</p>
        <div class="ag-title-actions">
          <button type="button" class="ag-btn ag-btn-primary" data-enter-world>
            Enter World →
          </button>
          <button type="button" class="ag-btn ag-btn-gold" data-open-jobs>
            All 14 Jobs
          </button>
          <button type="button" class="ag-btn ag-btn-ghost" data-open-portfolio>
            Portfolio View
          </button>
        </div>
        <div class="ag-title-zones">
          ${buildings
            .map((b) => {
              const color = safeHexColor(b.themeColor);
              return `
            <span class="ag-zone-chip">
              <span class="ag-zone-chip-dot" style="background:${esc(color)};box-shadow:0 0 8px ${esc(color)}"></span>
              <span>${esc(b.icon)} ${esc(b.name)}</span>
            </span>
          `;
            })
            .join('')}
        </div>
        <div class="ag-title-hint">Includes Crystal Bowling · Kick-Sphere Soccer · 3D Sky-Stack Tower · Chime Stones</div>
      </div>
    `;

    muteBtnTitle = titleScreen.querySelector<HTMLButtonElement>('[data-title-mute]');
    timeBtnTitle = titleScreen.querySelector<HTMLButtonElement>('[data-title-time]');
    timeBtnTitle?.addEventListener('pointerenter', () => sound.playHover());
    timeBtnTitle?.addEventListener('click', () => callbacks.onCycleTimeOfDay());
    titleScreen.querySelector('[data-title-mute]')?.addEventListener('click', () => callbacks.onToggleMute());
    titleScreen.querySelector('[data-enter-world]')?.addEventListener('pointerenter', () => sound.playHover());
    titleScreen.querySelector('[data-enter-world]')?.addEventListener('click', () => callbacks.onEnterWorld());
    titleScreen.querySelector('[data-open-jobs]')?.addEventListener('pointerenter', () => sound.playHover());
    titleScreen.querySelector('[data-open-jobs]')?.addEventListener('click', () => callbacks.onOpenPortfolio('jobs'));
    titleScreen.querySelector('[data-open-portfolio]')?.addEventListener('pointerenter', () => sound.playHover());
    titleScreen.querySelector('[data-open-portfolio]')?.addEventListener('click', () => callbacks.onOpenPortfolio('about'));

    // 2. In-World HUD
    hudLayer = document.createElement('div');
    hudLayer.className = 'ag-hud-layer ag-hidden';

    // Top-left player badge + progress pill + trophy button
    const topLeft = document.createElement('div');
    topLeft.className = 'ag-hud-top-left';
    topLeft.innerHTML = `
      <div class="ag-player-pill ag-glass">
        <div class="ag-player-avatar">${esc(profile.name.slice(0, 1).toUpperCase() || 'K')}</div>
        <div class="ag-player-meta">
          <div class="ag-player-name">${esc(profile.name)}</div>
          <div class="ag-progress-row">
            <span data-progress-text>0 / ${buildings.length} Worlds</span>
            <div class="ag-progress-dots" data-progress-dots>
              ${buildings.map((b) => `<span class="ag-progress-dot" data-dot-id="${esc(b.id)}" title="${esc(b.name)}"></span>`).join('')}
            </div>
          </div>
        </div>
      </div>
      <button type="button" class="ag-icon-btn" data-trophy-btn title="Badges & Fast Travel" aria-label="Badges & Fast Travel">
        ${ICONS.trophy}
      </button>
    `;
    progressText = topLeft.querySelector<HTMLSpanElement>('[data-progress-text]');
    progressDotsWrap = topLeft.querySelector<HTMLDivElement>('[data-progress-dots]');
    trophyBtn = topLeft.querySelector<HTMLButtonElement>('[data-trophy-btn]');
    trophyBtn?.addEventListener('pointerenter', () => sound.playHover());
    trophyBtn?.addEventListener('click', () => {
      sound.playClick();
      renderBadgesList();
      setLocalPopover(badgesOpen ? null : 'badges');
    });

    // Top-right toolbar
    const topRight = document.createElement('div');
    topRight.className = 'ag-hud-top-right';
    topRight.innerHTML = `
      <button type="button" class="ag-btn ag-glass ag-toolbar-label-btn" data-hud-jobs title="All 14 Jobs">
        <span>💼 14 Jobs</span>
      </button>
      <button type="button" class="ag-btn ag-glass ag-toolbar-label-btn" data-hud-portfolio title="Quick Portfolio View">
        ${ICONS.portfolio}
        <span>Portfolio</span>
      </button>
      <button type="button" class="ag-btn ag-glass ag-toolbar-label-btn ag-time-btn" data-hud-time data-time-mode="day" title="Atmosphere: Daylight — click to switch to Dusk" aria-label="Time of day: Day. Click to switch to Dusk.">
        ${ICONS.day}
        <span>Day</span>
      </button>
      <button type="button" class="ag-icon-btn" data-hud-camera title="Reset Camera" aria-label="Reset Camera">
        ${ICONS.camera}
      </button>
      <button type="button" class="ag-icon-btn" data-hud-mute title="Toggle Sound" aria-label="Toggle Sound">
        ${ICONS.soundOn}
      </button>
      <button type="button" class="ag-icon-btn" data-hud-help title="Controls & Help" aria-label="Controls & Help">
        ${ICONS.help}
      </button>
    `;
    topRight.querySelector('[data-hud-jobs]')?.addEventListener('click', () => {
      setLocalPopover(null);
      callbacks.onOpenPortfolio('jobs');
    });
    topRight.querySelector('[data-hud-portfolio]')?.addEventListener('click', () => {
      setLocalPopover(null);
      callbacks.onOpenPortfolio();
    });
    timeBtn = topRight.querySelector<HTMLButtonElement>('[data-hud-time]');
    timeBtn?.addEventListener('click', () => callbacks.onCycleTimeOfDay());
    topRight.querySelector('[data-hud-camera]')?.addEventListener('click', () => callbacks.onResetCamera());
    muteBtnHud = topRight.querySelector<HTMLButtonElement>('[data-hud-mute]');
    muteBtnHud?.addEventListener('click', () => callbacks.onToggleMute());
    helpBtn = topRight.querySelector<HTMLButtonElement>('[data-hud-help]');
    helpBtn?.addEventListener('click', () => {
      sound.playClick();
      setLocalPopover(helpOpen ? null : 'help');
    });

    // Badges Popover
    badgesPopover = document.createElement('div');
    badgesPopover.className = 'ag-popover ag-popover-left ag-glass ag-hidden';
    badgesPopover.innerHTML = `
      <div class="ag-popover-header">
        <h3 class="ag-popover-title">🏆 Badges & Fast Travel</h3>
        <button type="button" class="ag-close-mini" data-close-badges aria-label="Close">×</button>
      </div>
      <div class="ag-badge-grid" data-badges-list></div>
    `;
    badgesListWrap = badgesPopover.querySelector<HTMLDivElement>('[data-badges-list]');
    badgesPopover.querySelector('[data-close-badges]')?.addEventListener('click', () => {
      sound.playClick();
      setLocalPopover(null);
    });

    // Help Popover
    helpPopover = document.createElement('div');
    helpPopover.className = 'ag-popover ag-popover-right ag-glass ag-hidden';
    helpPopover.innerHTML = `
      <div class="ag-popover-header">
        <h3 class="ag-popover-title">Controls Guide</h3>
        <button type="button" class="ag-close-mini" data-close-help aria-label="Close">×</button>
      </div>
      <div class="ag-help-list">
        <div class="ag-help-item"><span>Move</span><span><span class="ag-kbd">W</span><span class="ag-kbd">A</span><span class="ag-kbd">S</span><span class="ag-kbd">D</span></span></div>
        <div class="ag-help-item"><span>Jump / Boost</span><span><span class="ag-kbd">Space</span></span></div>
        <div class="ag-help-item"><span>Dash / Kick Ball</span><span><span class="ag-kbd">Shift</span></span></div>
        <div class="ag-help-item"><span>Orbit & Zoom</span><span>Drag · Scroll</span></div>
        <div class="ag-help-item"><span>Enter Building / Job</span><span><span class="ag-kbd">E</span> or Click</span></div>
        <div class="ag-help-item"><span>Play Map Toys</span><span><span class="ag-kbd">F</span> or Click</span></div>
        <div class="ag-help-item"><span>Exit Mini-Game</span><span><span class="ag-kbd">Esc</span></span></div>
        <div class="ag-help-item"><span>Fast Travel</span><span>Click Radar Pins</span></div>
      </div>
    `;
    helpPopover.querySelector('[data-close-help]')?.addEventListener('click', () => {
      sound.playClick();
      setLocalPopover(null);
    });

    // Approach Prompt Card
    approachCard = document.createElement('div');
    approachCard.className = 'ag-approach-card ag-glass';

    // Controls Hint Pill
    controlsHint = document.createElement('div');
    controlsHint.className = 'ag-controls-hint ag-glass';
    controlsHint.dataset.moving = 'false';
    controlsHint.innerHTML = `
      <span><span class="ag-kbd">WASD</span>Move</span>
      <span class="ag-hint-sep">·</span>
      <span><span class="ag-kbd">Space</span>Jump</span>
      <span class="ag-hint-sep">·</span>
      <span><span class="ag-kbd">Shift</span>Dash</span>
      <span class="ag-hint-sep">·</span>
      <span><span class="ag-kbd">E</span>Enter</span>
      <span class="ag-hint-sep">·</span>
      <span><span class="ag-kbd">F</span>Play Toy</span>
    `;

    // Interactive Radar Mini-Map (includes 14-Job Promenade + Toys)
    const plazaPos = worldToMapPct(WORLD_ZONE_LAYOUT.plaza.x, WORLD_ZONE_LAYOUT.plaza.z);
    const jobsPos = worldToMapPct(
      WORLD_ZONE_LAYOUT.careerPromenade.deckCenter.x,
      WORLD_ZONE_LAYOUT.careerPromenade.deckCenter.z,
    );
    const bowlPos = worldToMapPct(WORLD_ZONE_LAYOUT.bowling.center.x, WORLD_ZONE_LAYOUT.bowling.center.z);
    const soccerPos = worldToMapPct(WORLD_ZONE_LAYOUT.soccer.center.x, WORLD_ZONE_LAYOUT.soccer.center.z);
    const towerPos = worldToMapPct(WORLD_ZONE_LAYOUT.tower.center.x, WORLD_ZONE_LAYOUT.tower.center.z);

    const mapWrap = document.createElement('div');
    mapWrap.className = 'ag-minimap-wrap';
    mapWrap.innerHTML = `
      <span class="ag-minimap-label">Radar · Click to Travel</span>
      <div class="ag-minimap" data-minimap>
        <div class="ag-minimap-sweep"></div>
        <div class="ag-minimap-rings">
          <div class="ag-minimap-ring r1"></div>
          <div class="ag-minimap-ring r2"></div>
        </div>
        <div class="ag-minimap-cross h"></div>
        <div class="ag-minimap-cross v"></div>
        <div class="ag-minimap-n">N</div>
        <button type="button" class="ag-map-pin ag-map-pin-jobs" style="left:${jobsPos.left}%;top:${jobsPos.top}%;" data-map-target="jobs" title="14-Job Career Promenade (Click to travel)">14 JOBS</button>
        <button type="button" class="ag-map-pin ag-map-pin-plaza" style="left:${plazaPos.left}%;top:${plazaPos.top}%;" data-map-target="plaza" title="Return to Central Plaza">✦</button>
        <button type="button" class="ag-map-pin ag-map-pin-zone" style="left:${bowlPos.left}%;top:${bowlPos.top}%;border-color:#38bdf8;" data-map-target="bowling" title="Crystal Bowling Alley">🎳</button>
        <button type="button" class="ag-map-pin ag-map-pin-zone" style="left:${soccerPos.left}%;top:${soccerPos.top}%;border-color:#34d399;" data-map-target="soccer" title="Gravity Kick-Sphere Soccer">⚽</button>
        <button type="button" class="ag-map-pin ag-map-pin-zone" style="left:${towerPos.left}%;top:${towerPos.top}%;border-color:#a855f7;" data-map-target="tower" title="3D Sky-Stack Tower Pad">🧱</button>
      </div>
    `;
    const minimapEl = mapWrap.querySelector<HTMLDivElement>('[data-minimap]')!;
    minimapEl.querySelectorAll<HTMLButtonElement>('[data-map-target]').forEach((btn) => {
      btn.addEventListener('pointerenter', () => sound.playHover());
      btn.addEventListener('click', () => {
        const target = btn.dataset.mapTarget as WorldZoneId | undefined;
        if (target) callbacks.onFastTravel(target);
      });
    });

    mapPins = new Map();
    for (const b of buildings) {
      const pos = worldToMapPct(b.position.x, b.position.z);
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'ag-map-pin';
      pin.style.left = `${pos.left}%`;
      pin.style.top = `${pos.top}%`;
      pin.style.setProperty('--pin-color', safeHexColor(b.themeColor));
      pin.title = `${b.name} — ${b.miniGameTitle} (Click to travel)`;
      pin.setAttribute('aria-label', `Fast travel to ${b.name}`);
      pin.innerHTML = `<span>${esc(b.icon)}</span>`;
      pin.addEventListener('pointerenter', () => sound.playHover());
      pin.addEventListener('click', () => callbacks.onFastTravel(b.id));
      minimapEl.appendChild(pin);
      mapPins.set(b.id, pin);
    }

    mapPlayer = document.createElement('div');
    mapPlayer.className = 'ag-map-player';
    mapPlayerArrow = document.createElement('div');
    mapPlayerArrow.className = 'ag-map-player-arrow';
    mapPlayerArrow.innerHTML = ICONS.playerArrow;
    mapPlayer.appendChild(mapPlayerArrow);
    minimapEl.appendChild(mapPlayer);

    // Mobile Touch Controls
    const touchWrap = document.createElement('div');
    touchWrap.className = 'ag-touch-controls';
    touchWrap.innerHTML = `
      <div class="ag-joystick" data-joystick>
        <div class="ag-joystick-knob" data-joystick-knob></div>
      </div>
      <div class="ag-touch-buttons">
        <button type="button" class="ag-touch-btn ag-touch-btn-enter ag-hidden" data-touch-action>ENTER</button>
        <button type="button" class="ag-touch-btn" data-touch-dash>DASH</button>
        <button type="button" class="ag-touch-btn" data-touch-jump>JUMP</button>
      </div>
    `;
    joystickEl = touchWrap.querySelector<HTMLDivElement>('[data-joystick]');
    joystickKnob = touchWrap.querySelector<HTMLDivElement>('[data-joystick-knob]');
    touchActionBtn = touchWrap.querySelector<HTMLButtonElement>('[data-touch-action]');
    const touchJumpBtn = touchWrap.querySelector<HTMLButtonElement>('[data-touch-jump]');
    const touchDashBtn = touchWrap.querySelector<HTMLButtonElement>('[data-touch-dash]');

    setupJoystick();

    touchJumpBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sound.unlock();
      virtualInput.jump = true;
      touchJumpBtn.classList.add('is-pressed');
      emitVirtualInput();
    });
    const releaseJump = () => {
      virtualInput.jump = false;
      touchJumpBtn?.classList.remove('is-pressed');
      emitVirtualInput();
    };
    touchJumpBtn?.addEventListener('pointerup', releaseJump);
    touchJumpBtn?.addEventListener('pointercancel', releaseJump);
    touchJumpBtn?.addEventListener('pointerleave', releaseJump);

    touchDashBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sound.unlock();
      virtualInput.dash = true;
      touchDashBtn.classList.add('is-pressed');
      emitVirtualInput();
    });
    const releaseDash = () => {
      virtualInput.dash = false;
      touchDashBtn?.classList.remove('is-pressed');
      emitVirtualInput();
    };
    touchDashBtn?.addEventListener('pointerup', releaseDash);
    touchDashBtn?.addEventListener('pointercancel', releaseDash);
    touchDashBtn?.addEventListener('pointerleave', releaseDash);

    touchActionBtn?.addEventListener('click', () => {
      if (currentState?.nearbyBuildingId) {
        callbacks.onOpenBuilding(currentState.nearbyBuildingId);
      } else if (lastNearbyJob) {
        if (callbacks.onPlayJobGame) {
          callbacks.onPlayJobGame(lastNearbyJob.jobIndex);
        } else {
          callbacks.onOpenPortfolio('jobs', lastNearbyJob.jobIndex);
        }
      } else if (lastNearbyActivity?.canTriggerWithF) {
        callbacks.onTriggerActivity();
      }
    });

    hudLayer.appendChild(topLeft);
    hudLayer.appendChild(topRight);
    hudLayer.appendChild(badgesPopover);
    hudLayer.appendChild(helpPopover);
    hudLayer.appendChild(approachCard);
    hudLayer.appendChild(controlsHint);
    hudLayer.appendChild(mapWrap);
    hudLayer.appendChild(touchWrap);

    // 3. Mini-Game Modal Shell
    modalBackdrop = document.createElement('div');
    modalBackdrop.className = 'ag-modal-backdrop ag-hidden';
    modalBackdrop.innerHTML = `
      <div class="ag-minigame-shell" data-game-shell>
        <div class="ag-minigame-header">
          <div class="ag-minigame-title-group">
            <div class="ag-minigame-icon" data-game-icon>🎮</div>
            <div style="min-width:0;">
              <div class="ag-minigame-name" data-game-title>Mini-Game</div>
              <div class="ag-minigame-sub" data-game-sub>Building</div>
            </div>
          </div>
          <div class="ag-minigame-right">
            <div class="ag-highscore-pill" data-game-score>Best: —</div>
            <button type="button" class="ag-btn ag-btn-sm ag-btn-ghost" data-exit-game>
              Exit to World <span class="ag-kbd" style="margin:0 0 0 4px;">Esc</span>
            </button>
          </div>
        </div>
        <div class="ag-game-container" data-game-container></div>
      </div>
    `;
    gameModalShell = modalBackdrop.querySelector<HTMLDivElement>('[data-game-shell]');
    gameModalIcon = modalBackdrop.querySelector<HTMLDivElement>('[data-game-icon]');
    gameModalTitle = modalBackdrop.querySelector<HTMLDivElement>('[data-game-title]');
    gameModalSub = modalBackdrop.querySelector<HTMLDivElement>('[data-game-sub]');
    gameModalScore = modalBackdrop.querySelector<HTMLDivElement>('[data-game-score]');
    gameContainer = modalBackdrop.querySelector<HTMLDivElement>('[data-game-container]');
    modalBackdrop.querySelector('[data-exit-game]')?.addEventListener('click', () => {
      callbacks.onExitMiniGame();
    });

    // 4. Quick Portfolio Slide-In Drawer
    drawerBackdrop = document.createElement('div');
    drawerBackdrop.className = 'ag-drawer-backdrop ag-hidden';
    drawerBackdrop.innerHTML = `
      <aside class="ag-portfolio-drawer" role="dialog" aria-label="Portfolio Overview">
        <div class="ag-drawer-header">
          <div>
            <h2 class="ag-drawer-name">${esc(profile.name)}</h2>
            <p class="ag-drawer-headline">${esc(profile.headline)}</p>
            <p class="ag-drawer-location">📍 ${esc(profile.location)}</p>
          </div>
          <button type="button" class="ag-close-mini" data-close-drawer aria-label="Close Portfolio">×</button>
        </div>
        <div class="ag-drawer-tabs" data-drawer-tabs>
          ${PORTFOLIO_TABS.map(
            (t) => `<button type="button" class="ag-tab-btn" data-tab="${t.id}">${t.icon} ${esc(t.label)}</button>`,
          ).join('')}
        </div>
        <div class="ag-drawer-body" data-drawer-body></div>
      </aside>
    `;
    drawerTabsWrap = drawerBackdrop.querySelector<HTMLDivElement>('[data-drawer-tabs]');
    drawerBody = drawerBackdrop.querySelector<HTMLDivElement>('[data-drawer-body]');
    drawerBackdrop.addEventListener('click', (e) => {
      if (e.target === drawerBackdrop) {
        callbacks.onClosePortfolio();
      }
    });
    drawerBackdrop.querySelector('[data-close-drawer]')?.addEventListener('click', () => {
      callbacks.onClosePortfolio();
    });
    drawerTabsWrap?.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playClick();
        const tab = btn.dataset.tab as PortfolioSection | undefined;
        if (tab) renderPortfolioSection(tab);
      });
    });

    // 5. Toast Stack
    toastStack = document.createElement('div');
    toastStack.className = 'ag-toast-stack';

    // 6. Master Explorer 6/6 Celebration Modal
    celebrationBackdrop = document.createElement('div');
    celebrationBackdrop.className = 'ag-celebration-backdrop ag-hidden';
    const confettiColors = ['#fbbf24', '#38bdf8', '#a855f7', '#34d399', '#fb7185', '#fef08a'];
    const confettiHtml = Array.from({ length: 28 }, (_, i) => {
      const left = ((i * 37) % 100) + '%';
      const dur = (2.8 + (i % 5) * 0.48).toFixed(2) + 's';
      const delay = (-(i * 0.27) % 3.2).toFixed(2) + 's';
      const color = confettiColors[i % confettiColors.length];
      return `<span class="ag-confetti-piece" style="left:${left};background:${color};--fall-dur:${dur};--fall-delay:${delay};"></span>`;
    }).join('');

    celebrationBackdrop.innerHTML = `
      <div class="ag-confetti-layer">${confettiHtml}</div>
      <div class="ag-celebration-card">
        <div class="ag-celebration-trophy">👑</div>
        <h2 class="ag-celebration-title">Master Explorer — ${buildings.length}/${buildings.length} Cleared!</h2>
        <p class="ag-celebration-sub">
          You conquered every 3D landmark and mini-game across Ketineni Antigravity in Action.
        </p>
        <div class="ag-celebration-badges">
          ${buildings
            .map(
              (b) => `
            <div class="ag-celebration-badge">
              <div class="ag-celebration-badge-icon">${esc(b.icon)}</div>
              <div style="font-weight:700;color:#fef08a;">${esc(b.badgeTitle)}</div>
              <div style="font-size:0.66rem;color:var(--ag-text-dim);">${esc(b.name)}</div>
            </div>
          `,
            )
            .join('')}
        </div>
        <div class="ag-celebration-actions">
          <button type="button" class="ag-btn ag-btn-gold" data-celeb-close>Keep Exploring</button>
          <button type="button" class="ag-btn ag-btn-ghost" data-celeb-portfolio>View All 14 Jobs</button>
        </div>
      </div>
    `;
    celebrationBackdrop.querySelector('[data-celeb-close]')?.addEventListener('click', () => {
      sound.playClick();
      celebrationBackdrop?.classList.add('ag-hidden');
    });
    celebrationBackdrop.querySelector('[data-celeb-portfolio]')?.addEventListener('click', () => {
      celebrationBackdrop?.classList.add('ag-hidden');
      callbacks.onOpenPortfolio('jobs');
    });

    rootEl.appendChild(titleScreen);
    rootEl.appendChild(hudLayer);
    rootEl.appendChild(modalBackdrop);
    rootEl.appendChild(drawerBackdrop);
    rootEl.appendChild(toastStack);
    rootEl.appendChild(celebrationBackdrop);
    root.appendChild(rootEl);

    window.addEventListener('keydown', handleLocalKeyDown, true);
  }

  function setupJoystick(): void {
    if (!joystickEl || !joystickKnob) return;
    const el = joystickEl;
    const knob = joystickKnob;
    const maxOffset = 34;

    const updateStick = (clientX: number, clientY: number): void => {
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxOffset) {
        dx = (dx / dist) * maxOffset;
        dy = (dy / dist) * maxOffset;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      virtualInput.moveX = Number((dx / maxOffset).toFixed(3));
      virtualInput.moveZ = Number((dy / maxOffset).toFixed(3));
      emitVirtualInput();
    };

    const resetStick = (): void => {
      activePointerId = null;
      knob.style.transform = 'translate(0px, 0px)';
      virtualInput.moveX = 0;
      virtualInput.moveZ = 0;
      emitVirtualInput();
    };

    el.addEventListener('pointerdown', (e) => {
      if (activePointerId !== null) return;
      e.preventDefault();
      sound.unlock();
      activePointerId = e.pointerId;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure.
      }
      updateStick(e.clientX, e.clientY);
    });

    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activePointerId) return;
      updateStick(e.clientX, e.clientY);
    });

    el.addEventListener('pointerup', (e) => {
      if (e.pointerId !== activePointerId) return;
      resetStick();
    });

    el.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== activePointerId) return;
      resetStick();
    });
  }

  function showToast(
    title: string,
    message: string,
    variant: 'info' | 'success' | 'gold' = 'info',
  ): void {
    if (!toastStack) return;
    const toast = document.createElement('div');
    toast.className = `ag-toast is-${variant}`;
    const icon = variant === 'gold' ? '🏆' : variant === 'success' ? '✨' : '💫';
    toast.innerHTML = `
      <span class="ag-toast-icon">${icon}</span>
      <div>
        <div class="ag-toast-title">${esc(title)}</div>
        <div class="ag-toast-msg">${esc(message)}</div>
      </div>
    `;
    toastStack.appendChild(toast);

    const removeTimer = window.setTimeout(() => {
      toastTimers.delete(removeTimer);
      toast.classList.add('is-leaving');
      const cleanupTimer = window.setTimeout(() => {
        toastTimers.delete(cleanupTimer);
        toast.remove();
      }, 300);
      toastTimers.add(cleanupTimer);
    }, 3400);
    toastTimers.add(removeTimer);
  }

  return {
    mount(root: HTMLElement): void {
      buildUI(root);
    },

    updateState(state: AppState): void {
      currentState = state;
      if (!rootEl) return;

      rootEl.dataset.time = state.timeOfDay;

      const isTitle = state.mode === 'title';
      const isExploring = state.mode === 'exploring';
      titleScreen?.classList.toggle('ag-hidden', !isTitle);
      hudLayer?.classList.toggle('ag-hidden', !isExploring);
      if (!isExploring) {
        setLocalPopover(null);
      }

      const mutedIcon = state.muted ? ICONS.soundOff : ICONS.soundOn;
      for (const btn of [muteBtnHud, muteBtnTitle]) {
        if (!btn) continue;
        btn.innerHTML = mutedIcon;
        btn.classList.toggle('is-muted', state.muted);
        btn.title = state.muted ? 'Unmute Sound' : 'Mute Sound';
      }

      const nextTime = nextTimeOfDay(state.timeOfDay);
      const shortTime = timeShortLabel(state.timeOfDay);
      const timeTooltip = `Atmosphere: ${timeLabel(state.timeOfDay)} — click to switch to ${timeShortLabel(nextTime)}`;
      const timeAria = `Time of day: ${shortTime}. Click to switch to ${timeShortLabel(nextTime)}.`;
      for (const btn of [timeBtn, timeBtnTitle]) {
        if (!btn) continue;
        btn.innerHTML = `${timeIcon(state.timeOfDay)}<span>${shortTime}</span>`;
        btn.dataset.timeMode = state.timeOfDay;
        btn.title = timeTooltip;
        btn.setAttribute('aria-label', timeAria);
      }

      let clearedCount = 0;
      for (const b of buildings) {
        const cleared = Boolean(state.progress[b.id]?.cleared);
        if (cleared) clearedCount += 1;

        const dot = progressDotsWrap?.querySelector<HTMLSpanElement>(`[data-dot-id="${b.id}"]`);
        dot?.classList.toggle('is-cleared', cleared);

        const pin = mapPins.get(b.id);
        if (pin) {
          pin.classList.toggle('is-cleared', cleared);
          pin.classList.toggle('is-nearby', state.nearbyBuildingId === b.id);
          const existingCheck = pin.querySelector('.ag-map-pin-check');
          if (cleared && !existingCheck) {
            const check = document.createElement('span');
            check.className = 'ag-map-pin-check';
            check.textContent = '✓';
            pin.appendChild(check);
          } else if (!cleared && existingCheck) {
            existingCheck.remove();
          }
        }
      }
      if (progressText) {
        progressText.textContent = `${clearedCount} / ${buildings.length} Worlds`;
      }

      if (badgesOpen) {
        renderBadgesList();
      }

      if (state.mode === 'minigame' && state.activeBuildingId && gameModalScore) {
        const hs = state.progress[state.activeBuildingId]?.highScore ?? 0;
        const cleared = state.progress[state.activeBuildingId]?.cleared;
        gameModalScore.textContent = cleared
          ? `★ Best: ${Math.round(hs)}`
          : hs > 0
            ? `Best: ${Math.round(hs)}`
            : 'Best: —';
      }

      syncPrompt(state.nearbyBuildingId, lastNearbyJob, lastNearbyActivity);
    },

    updatePlayer(snapshot: PlayerSnapshot): void {
      if (mapPlayer) {
        const pos = worldToMapPct(snapshot.position.x, snapshot.position.z);
        mapPlayer.style.left = `${pos.left}%`;
        mapPlayer.style.top = `${pos.top}%`;
      }
      if (mapPlayerArrow) {
        const deg = ((Math.PI - snapshot.yaw) * 180) / Math.PI;
        mapPlayerArrow.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      }
      if (controlsHint) {
        controlsHint.dataset.moving = snapshot.speed > 0.35 ? 'true' : 'false';
      }
      lastNearbyJob = snapshot.nearbyJob;
      lastNearbyActivity = snapshot.nearbyActivity;
      syncPrompt(snapshot.nearbyBuildingId, lastNearbyJob, lastNearbyActivity);
    },

    getGameContainer(): HTMLElement {
      if (!gameContainer) {
        throw new Error('UIOverlay must be mounted before calling getGameContainer().');
      }
      return gameContainer;
    },

    openMiniGameModal(building: BuildingDef, highScore: number): void {
      setLocalPopover(null);
      if (gameModalShell) {
        gameModalShell.style.setProperty('--ag-game-accent', safeHexColor(building.themeColor));
      }
      if (gameModalIcon) gameModalIcon.textContent = building.icon;
      if (gameModalTitle) gameModalTitle.textContent = building.miniGameTitle;
      if (gameModalSub) gameModalSub.textContent = `${building.name} · ${building.subtitle}`;
      if (gameModalScore) {
        const cleared = currentState?.progress[building.id]?.cleared;
        gameModalScore.textContent = cleared
          ? `★ Best: ${Math.round(highScore)}`
          : highScore > 0
            ? `Best: ${Math.round(highScore)}`
            : 'Best: —';
      }
      modalBackdrop?.classList.remove('ag-hidden');
    },

    closeMiniGameModal(): void {
      modalBackdrop?.classList.add('ag-hidden');
      if (gameContainer) {
        gameContainer.innerHTML = '';
      }
    },

    openPortfolio(section?: PortfolioSection, focusJobIndex?: number): void {
      setLocalPopover(null);
      renderPortfolioSection(section ?? currentSection, focusJobIndex);
      drawerBackdrop?.classList.remove('ag-hidden');
    },

    closePortfolio(): void {
      closePortfolioInternal();
    },

    showToast,

    showMasterCelebration(): void {
      sound.playVictory();
      celebrationBackdrop?.classList.remove('ag-hidden');
    },

    dispose(): void {
      window.removeEventListener('keydown', handleLocalKeyDown, true);
      clearToastTimers();
      rootEl?.remove();
      rootEl = null;
      titleScreen = null;
      hudLayer = null;
      modalBackdrop = null;
      gameContainer = null;
      drawerBackdrop = null;
      toastStack = null;
      celebrationBackdrop = null;
      mapPins.clear();
    },
  };
}
