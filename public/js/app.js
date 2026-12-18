import { normalizeItemName, parseInventoryText } from './parser.js';

const state = {
  zones: [],
  epicLoot: [],
  completedEpics: [],
  uniqueClasses: [],
  activeTab: 'zone',
  selectedZone: '',
  selectedClasses: new Set(),
  checkedKeys: new Set(),
  ownedByNormalizedName: new Map(),
  completedByClass: new Map(),
  inventoryMeta: null,
};

const els = {
  tabBtnZone: document.getElementById('tab-btn-zone'),
  tabBtnClass: document.getElementById('tab-btn-class'),
  panelZone: document.getElementById('panel-zone'),
  panelClass: document.getElementById('panel-class'),
  zoneSelect: document.getElementById('zone-select'),
  zoneMeta: document.getElementById('zone-meta'),
  zoneTableContainer: document.getElementById('zone-table-container'),
  classSelectorGrid: document.getElementById('class-selector-grid'),
  classSelectionSummary: document.getElementById('class-selection-summary'),
  classTableContainer: document.getElementById('class-table-container'),
  selectAllClassesBtn: document.getElementById('select-all-classes-btn'),
  clearClassesBtn: document.getElementById('clear-classes-btn'),
  uncheckAllBtn: document.getElementById('uncheck-all-btn'),
  uploadBtn: document.getElementById('upload-btn'),
  fileInput: document.getElementById('inventory-file-input'),
  inventoryBanner: document.getElementById('inventory-banner'),
  inventoryBannerTitle: document.getElementById('inventory-banner-title'),
  inventoryBannerDetail: document.getElementById('inventory-banner-detail'),
  clearInventoryBtn: document.getElementById('clear-inventory-btn'),
  errorBanner: document.getElementById('error-banner'),
  errorBannerText: document.getElementById('error-banner-text'),
  dismissErrorBtn: document.getElementById('dismiss-error-btn'),
  dropOverlay: document.getElementById('drop-overlay'),
  themeToggleBtn: document.getElementById('theme-toggle-btn'),
  themeToggleLabel: document.getElementById('theme-toggle-label'),
  themeIconSun: document.getElementById('theme-icon-sun'),
  themeIconMoon: document.getElementById('theme-icon-moon'),
};

function getItemCheckKey(className, itemName) {
  return `${className}::${normalizeItemName(itemName)}`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function showError(message) {
  els.errorBannerText.textContent = message;
  els.errorBanner.classList.remove('hidden');
}

function hideError() {
  els.errorBanner.classList.add('hidden');
  els.errorBannerText.textContent = '';
}

function applyTheme(theme) {
  const isDark = theme !== 'light';
  document.documentElement.classList.toggle('dark', isDark);
  if (els.themeToggleBtn) {
    els.themeToggleBtn.setAttribute('aria-pressed', String(isDark));
    els.themeToggleBtn.setAttribute(
      'aria-label',
      isDark ? 'Switch to light mode' : 'Switch to dark mode'
    );
  }
  if (els.themeToggleLabel) {
    els.themeToggleLabel.textContent = isDark ? 'Light Mode' : 'Dark Mode';
  }
  if (els.themeIconSun && els.themeIconMoon) {
    els.themeIconSun.classList.toggle('hidden', !isDark);
    els.themeIconMoon.classList.toggle('hidden', isDark);
  }
}

function toggleTheme() {
  const nextTheme = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
  applyTheme(nextTheme);
  try {
    localStorage.setItem('eql_theme', nextTheme);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function switchTab(tabName) {
  state.activeTab = tabName;
  const isZone = tabName === 'zone';

  els.tabBtnZone.classList.toggle('is-active', isZone);
  els.tabBtnZone.setAttribute('aria-selected', String(isZone));
  els.tabBtnClass.classList.toggle('is-active', !isZone);
  els.tabBtnClass.setAttribute('aria-selected', String(!isZone));

  els.panelZone.classList.toggle('hidden', !isZone);
  els.panelClass.classList.toggle('hidden', isZone);

  if (isZone) {
    renderZoneTable();
  } else {
    renderClassSelector();
    renderClassTable();
  }
}

function populateZoneDropdown() {
  const dropCountByZone = new Map();
  for (const row of state.epicLoot) {
    dropCountByZone.set(row.Zone, (dropCountByZone.get(row.Zone) || 0) + 1);
  }

  const classicZones = state.zones
    .filter((z) => z.era === 'Classic')
    .sort((a, b) => a.name.localeCompare(b.name));
  const kunarkZones = state.zones
    .filter((z) => z.era === 'Kunark')
    .sort((a, b) => a.name.localeCompare(b.name));

  els.zoneSelect.innerHTML = '<option value="">Choose a Classic or Kunark zone...</option>';

  const appendGroup = (label, list) => {
    const group = document.createElement('optgroup');
    group.label = label;
    for (const z of list) {
      const option = document.createElement('option');
      option.value = z.name;
      const count = dropCountByZone.get(z.name) || 0;
      option.textContent = count > 0 ? `${z.name} (${count})` : z.name;
      group.appendChild(option);
    }
    els.zoneSelect.appendChild(group);
  };

  appendGroup('Classic Zones', classicZones);
  appendGroup('Kunark Zones', kunarkZones);
}

function renderZoneTable() {
  const zoneName = state.selectedZone;

  if (!zoneName) {
    els.zoneMeta.textContent = `${state.zones.length} zones available`;
    els.zoneTableContainer.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">No zone selected</p>
        <p class="empty-state-body">
          Choose a Classic or Kunark zone from the dropdown above to view all epic quest loot drops in that zone.
        </p>
      </div>
    `;
    return;
  }

  const zoneRecord = state.zones.find((z) => z.name === zoneName);
  const rows = state.epicLoot
    .filter((item) => item.Zone === zoneName)
    .sort((a, b) => a.Class.localeCompare(b.Class) || a.Item.localeCompare(b.Item));

  const uniqueClassesInZone = new Set(rows.map((r) => r.Class)).size;
  const eraLabel = zoneRecord ? `${zoneRecord.era} (${zoneRecord.region})` : 'Zone';
  els.zoneMeta.textContent = `${eraLabel} · ${rows.length} ${rows.length === 1 ? 'item' : 'items'} · ${uniqueClassesInZone} ${uniqueClassesInZone === 1 ? 'class' : 'classes'}`;

  if (rows.length === 0) {
    els.zoneTableContainer.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">No epic loot drops in ${escapeHtml(zoneName)}</p>
        <p class="empty-state-body">
          None of the 15 class epic quest guides list an NPC loot drop in this zone.
        </p>
      </div>
    `;
    return;
  }

  const bodyRows = rows
    .map((row) => {
      const checkKey = getItemCheckKey(row.Class, row.Item);
      const isChecked = state.checkedKeys.has(checkKey);
      const ownedMatches = state.ownedByNormalizedName.get(normalizeItemName(row.Item));
      const ownedLine = ownedMatches
        ? `<span class="owned-meta">Owned &middot; ${escapeHtml(ownedMatches[0].location)}${ownedMatches.length > 1 ? ` (+${ownedMatches.length - 1} more)` : ''}</span>`
        : '';

      return `
        <tr class="loot-row ${isChecked ? 'is-checked' : ''}">
          <td class="col-check">
            <input
              type="checkbox"
              class="row-checkbox"
              data-check-key="${escapeHtml(checkKey)}"
              aria-label="Mark ${escapeHtml(row.Item)} for ${escapeHtml(row.Class)} as obtained"
              ${isChecked ? 'checked' : ''}
            />
          </td>
          <td>
            <div class="item-cell">
              <span class="item-name">${escapeHtml(row.Item)}</span>
              ${ownedLine}
            </div>
          </td>
          <td class="mob-cell">${escapeHtml(row.Mob)}</td>
          <td class="class-cell">${escapeHtml(row.Class)}</td>
          <td class="epic-cell">${escapeHtml(row.Epic)}</td>
        </tr>
      `;
    })
    .join('');

  els.zoneTableContainer.innerHTML = `
    <table class="loot-table">
      <thead>
        <tr>
          <th class="col-check">Done</th>
          <th>Item</th>
          <th>Mob (NPC)</th>
          <th>Class</th>
          <th>Epic Quest</th>
        </tr>
      </thead>
      <tbody>
        ${bodyRows}
      </tbody>
    </table>
  `;
}

function getGroupedClassItems(className) {
  const rows = state.epicLoot.filter((item) => item.Class === className);
  const grouped = new Map();

  for (const row of rows) {
    const key = normalizeItemName(row.Item);
    if (!grouped.has(key)) {
      grouped.set(key, {
        Class: row.Class,
        Item: row.Item,
        Epic: row.Epic,
        locations: [],
      });
    }
    grouped.get(key).locations.push({ Zone: row.Zone, Mob: row.Mob });
  }

  return Array.from(grouped.values());
}

function renderClassSelector() {
  els.classSelectionSummary.textContent = `${state.selectedClasses.size} of ${state.uniqueClasses.length} selected`;

  els.classSelectorGrid.innerHTML = state.uniqueClasses
    .map((className) => {
      const isSelected = state.selectedClasses.has(className);
      const items = getGroupedClassItems(className);
      const checkedCount = items.filter((item) =>
        state.checkedKeys.has(getItemCheckKey(className, item.Item))
      ).length;
      const completedInfo = state.completedByClass.get(className);
      const isCompleted = Boolean(completedInfo && completedInfo.isFullEpic);

      return `
        <button
          type="button"
          class="class-toggle-btn ${isSelected ? 'is-selected' : ''} ${isCompleted ? 'is-epic-done' : ''}"
          data-class-name="${escapeHtml(className)}"
          aria-pressed="${isSelected ? 'true' : 'false'}"
        >
          <span>${escapeHtml(className)}</span>
          <span class="class-toggle-count">${checkedCount}/${items.length}</span>
          ${isCompleted ? '<span class="class-toggle-done">Done</span>' : ''}
        </button>
      `;
    })
    .join('');
}

function renderClassTable() {
  const selected = state.uniqueClasses.filter((c) => state.selectedClasses.has(c));

  if (selected.length === 0) {
    els.classTableContainer.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">No classes selected</p>
        <p class="empty-state-body">
          Select one or more classes above to view required epic loot items and drop locations, or upload an inventory file to populate matching classes automatically.
        </p>
      </div>
    `;
    return;
  }

  const sectionsHtml = selected
    .map((className) => {
      const items = getGroupedClassItems(className);
      const epicName = items[0] ? items[0].Epic : '';
      const checkedCount = items.filter((item) =>
        state.checkedKeys.has(getItemCheckKey(className, item.Item))
      ).length;
      const isAllDone = checkedCount === items.length && items.length > 0;
      const completedInfo = state.completedByClass.get(className);
      const completedBadgeHtml = completedInfo
        ? `<span class="class-section-completed">${completedInfo.isFullEpic ? 'Epic Completed' : 'Epic Weapon Owned'} &middot; ${escapeHtml(completedInfo.summary)}</span>`
        : '';

      const itemRowsHtml = items
        .map((item) => {
          const checkKey = getItemCheckKey(className, item.Item);
          const isChecked = state.checkedKeys.has(checkKey);
          const ownedMatches = state.ownedByNormalizedName.get(normalizeItemName(item.Item));
          const ownedLine = ownedMatches
            ? `<span class="owned-meta">Owned &middot; ${escapeHtml(ownedMatches[0].location)}${ownedMatches.length > 1 ? ` (+${ownedMatches.length - 1} more)` : ''}</span>`
            : '';

          const zonesText = item.locations.map((l) => escapeHtml(l.Zone)).join('<br>');
          const mobsText = item.locations.map((l) => escapeHtml(l.Mob)).join('<br>');

          return `
            <tr class="loot-row ${isChecked ? 'is-checked' : ''}">
              <td class="col-check">
                <input
                  type="checkbox"
                  class="row-checkbox"
                  data-check-key="${escapeHtml(checkKey)}"
                  aria-label="Mark ${escapeHtml(item.Item)} for ${escapeHtml(className)} as obtained"
                  ${isChecked ? 'checked' : ''}
                />
              </td>
              <td>
                <div class="item-cell">
                  <span class="item-name">${escapeHtml(item.Item)}</span>
                  ${ownedLine}
                </div>
              </td>
              <td class="zone-cell">${zonesText}</td>
              <td class="mob-cell">${mobsText}</td>
            </tr>
          `;
        })
        .join('');

      return `
        <tbody class="class-section-body">
          <tr class="class-section-header">
            <td colspan="4">
              <div class="class-section-bar">
                <div class="class-section-title-group">
                  <span class="class-section-name">${escapeHtml(className)}</span>
                  <span class="meta-sep" aria-hidden="true">&middot;</span>
                  <span class="class-section-epic">${escapeHtml(epicName)}</span>
                  ${completedBadgeHtml ? `<span class="meta-sep" aria-hidden="true">&middot;</span>${completedBadgeHtml}` : ''}
                </div>
                <span class="class-section-progress ${isAllDone || (completedInfo && completedInfo.isFullEpic) ? 'is-complete' : ''}">
                  ${checkedCount} / ${items.length} checked
                </span>
              </div>
            </td>
          </tr>
          ${itemRowsHtml}
        </tbody>
      `;
    })
    .join('');

  els.classTableContainer.innerHTML = `
    <table class="loot-table">
      <thead>
        <tr>
          <th class="col-check">Done</th>
          <th>Item</th>
          <th>Zone</th>
          <th>Mob (NPC)</th>
        </tr>
      </thead>
      ${sectionsHtml}
    </table>
  `;
}

function handleCheckboxToggle(event) {
  const target = event.target;
  if (!target.classList.contains('row-checkbox')) {
    return;
  }

  const checkKey = target.dataset.checkKey;
  if (!checkKey) {
    return;
  }

  if (target.checked) {
    state.checkedKeys.add(checkKey);
  } else {
    state.checkedKeys.delete(checkKey);
  }

  if (state.activeTab === 'zone') {
    renderZoneTable();
  } else {
    renderClassSelector();
    renderClassTable();
  }
}

function processInventoryFile(file) {
  if (!file) {
    return;
  }

  hideError();
  const reader = new FileReader();

  reader.onload = () => {
    const parsed = parseInventoryText(String(reader.result || ''));
    if (!parsed.ok) {
      showError(parsed.error);
      return;
    }

    const ownedMap = new Map();
    for (const entry of parsed.entries) {
      if (!entry.normalizedName) {
        continue;
      }
      if (!ownedMap.has(entry.normalizedName)) {
        ownedMap.set(entry.normalizedName, []);
      }
      ownedMap.get(entry.normalizedName).push(entry);
    }

    const matchedClasses = new Set();
    const matchedItemKeys = new Set();
    const completedByClass = new Map();

    for (const loot of state.epicLoot) {
      const normLoot = normalizeItemName(loot.Item);
      if (ownedMap.has(normLoot)) {
        matchedClasses.add(loot.Class);
        const key = getItemCheckKey(loot.Class, loot.Item);
        matchedItemKeys.add(key);
        state.checkedKeys.add(key);
      }
    }

    for (const epicDef of state.completedEpics) {
      const foundWeapons = [];
      for (const weaponName of epicDef.weapons) {
        const normWeapon = normalizeItemName(weaponName);
        if (ownedMap.has(normWeapon)) {
          const entries = ownedMap.get(normWeapon);
          foundWeapons.push({
            weaponName,
            normWeapon,
            location: entries[0].location,
          });
        }
      }

      if (foundWeapons.length > 0) {
        matchedClasses.add(epicDef.Class);

        if (epicDef.partialItems) {
          const allFound = epicDef.weapons.every((w) =>
            foundWeapons.some((fw) => fw.normWeapon === normalizeItemName(w))
          );
          for (const fw of foundWeapons) {
            const subItems = epicDef.partialItems[fw.normWeapon] || [];
            for (const subItemName of subItems) {
              state.checkedKeys.add(getItemCheckKey(epicDef.Class, subItemName));
            }
          }
          completedByClass.set(epicDef.Class, {
            isFullEpic: allFound,
            weapons: foundWeapons,
            summary: foundWeapons.map((fw) => `${fw.weaponName} (${fw.location})`).join(', '),
          });
        } else {
          for (const loot of state.epicLoot) {
            if (loot.Class === epicDef.Class) {
              state.checkedKeys.add(getItemCheckKey(loot.Class, loot.Item));
            }
          }
          completedByClass.set(epicDef.Class, {
            isFullEpic: true,
            weapons: foundWeapons,
            summary: foundWeapons.map((fw) => `${fw.weaponName} (${fw.location})`).join(', '),
          });
        }
      }
    }

    state.ownedByNormalizedName = ownedMap;
    state.completedByClass = completedByClass;
    state.selectedClasses = matchedClasses;
    state.inventoryMeta = {
      fileName: file.name,
      totalRows: parsed.entries.length,
      matchedItems: matchedItemKeys.size,
      matchedClasses: matchedClasses.size,
      completedClasses: completedByClass.size,
    };

    els.inventoryBannerTitle.textContent = `Parsed ${file.name} in memory`;
    const parts = [];
    if (completedByClass.size > 0) {
      parts.push(
        `${completedByClass.size} completed ${completedByClass.size === 1 ? 'epic' : 'epics'} (${Array.from(completedByClass.keys()).join(', ')})`
      );
    }
    if (matchedItemKeys.size > 0) {
      parts.push(
        `${matchedItemKeys.size} epic loot ${matchedItemKeys.size === 1 ? 'item' : 'items'} matched`
      );
    }
    if (parts.length > 0) {
      els.inventoryBannerDetail.textContent = `${parts.join(' · ')} across ${matchedClasses.size} ${matchedClasses.size === 1 ? 'class' : 'classes'}`;
    } else {
      els.inventoryBannerDetail.textContent = `No epic weapons or quest loot items matched among ${parsed.entries.length} parsed inventory entries`;
    }
    els.inventoryBanner.classList.remove('hidden');

    switchTab('class');
  };

  reader.onerror = () => {
    showError('Could not read the selected file.');
  };

  reader.readAsText(file);
}

function clearInventoryState() {
  state.ownedByNormalizedName = new Map();
  state.completedByClass = new Map();
  state.inventoryMeta = null;
  state.checkedKeys.clear();
  state.selectedClasses.clear();
  els.fileInput.value = '';
  els.inventoryBanner.classList.add('hidden');
  renderClassSelector();
  renderClassTable();
  renderZoneTable();
}

function wireEvents() {
  els.tabBtnZone.addEventListener('click', () => switchTab('zone'));
  els.tabBtnClass.addEventListener('click', () => switchTab('class'));

  els.zoneSelect.addEventListener('change', (e) => {
    state.selectedZone = e.target.value;
    renderZoneTable();
  });

  els.classSelectorGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.class-toggle-btn');
    if (!btn) {
      return;
    }
    const className = btn.dataset.className;
    if (!className) {
      return;
    }
    if (state.selectedClasses.has(className)) {
      state.selectedClasses.delete(className);
    } else {
      state.selectedClasses.add(className);
    }
    renderClassSelector();
    renderClassTable();
  });

  els.selectAllClassesBtn.addEventListener('click', () => {
    state.selectedClasses = new Set(state.uniqueClasses);
    renderClassSelector();
    renderClassTable();
  });

  els.clearClassesBtn.addEventListener('click', () => {
    state.selectedClasses.clear();
    renderClassSelector();
    renderClassTable();
  });

  els.uncheckAllBtn.addEventListener('click', () => {
    state.checkedKeys.clear();
    renderClassSelector();
    renderClassTable();
    renderZoneTable();
  });

  els.zoneTableContainer.addEventListener('change', handleCheckboxToggle);
  els.classTableContainer.addEventListener('change', handleCheckboxToggle);

  els.uploadBtn.addEventListener('click', () => {
    els.fileInput.click();
  });

  els.fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      processInventoryFile(file);
    }
  });

  els.clearInventoryBtn.addEventListener('click', clearInventoryState);
  els.dismissErrorBtn.addEventListener('click', hideError);
  if (els.themeToggleBtn) {
    els.themeToggleBtn.addEventListener('click', toggleTheme);
  }

  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
      dragDepth += 1;
      els.dropOverlay.classList.remove('hidden');
    }
  });

  window.addEventListener('dragover', (e) => {
    e.preventDefault();
  });

  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      els.dropOverlay.classList.add('hidden');
    }
  });

  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    els.dropOverlay.classList.add('hidden');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) {
      processInventoryFile(file);
    }
  });
}

async function init() {
  let initialTheme = 'dark';
  try {
    if (localStorage.getItem('eql_theme') === 'light') {
      initialTheme = 'light';
    }
  } catch {
    initialTheme = 'dark';
  }
  applyTheme(initialTheme);
  wireEvents();
  try {
    const [zonesRes, lootRes, completedRes] = await Promise.all([
      fetch('./data/zones.json'),
      fetch('./data/epic-loot.json'),
      fetch('./data/completed-epics.json'),
    ]);

    if (!zonesRes.ok || !lootRes.ok || !completedRes.ok) {
      throw new Error('Failed to load epic quest datasets.');
    }

    const zonesData = await zonesRes.json();
    const lootData = await lootRes.json();
    const completedData = await completedRes.json();

    state.zones = Array.isArray(zonesData.zones) ? zonesData.zones : [];
    state.epicLoot = Array.isArray(lootData) ? lootData : [];
    state.completedEpics = Array.isArray(completedData) ? completedData : [];
    state.uniqueClasses = Array.from(new Set(state.epicLoot.map((item) => item.Class))).sort(
      (a, b) => a.localeCompare(b)
    );

    populateZoneDropdown();
    renderZoneTable();
    renderClassSelector();
    renderClassTable();
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Unable to load quest data.');
  }
}

init();
