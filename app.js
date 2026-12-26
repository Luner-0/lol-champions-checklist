const STORAGE_KEY = 'lol_champ_status_v14';
const THEME_KEY = 'lol_champ_theme_v1';
const THEMES = ['arcade','runic','freljord','zaun','piltover'];
const MAX_HISTORY = 200;

const $ = id => document.getElementById(id);
const el = (tag, props) => Object.assign(document.createElement(tag), props);

const STATE = {
    version:null,
    champs:[],                 // { id, name, image, tags, letter }
    status:loadStatus(),       // { id: 'won' | 'none' }
    filter:'', view:'all', role:'', letter:'',
    undo:[], redo:[]
};
const isWon = id => STATE.status[id] === 'won';

// ---------- Persistence, toast, theme ----------
function loadStatus(){ try{ return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch{ return {}; } }
function note(msg){ const t=$('status'); t.textContent=msg; t.classList.add('show'); clearTimeout(note._t); note._t=setTimeout(()=> t.classList.remove('show'), 1800); }
function applyTheme(theme){
    const choice = THEMES.includes(theme) ? theme : THEMES[0];
    document.documentElement.dataset.theme = choice;
    localStorage.setItem(THEME_KEY, choice);
    $('themeSelect').value = choice;
}

// ---------- Data Dragon ----------
async function loadChampions(){
    const versions = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
    if(!versions.ok) throw new Error('Failed to get versions');
    STATE.version = (await versions.json())[0];
    const res = await fetch(`https://ddragon.leagueoflegends.com/cdn/${STATE.version}/data/en_US/champion.json`);
    if(!res.ok) throw new Error('Failed to load champions');
    STATE.champs = Object.values((await res.json()).data)
        .map(c => ({ id:c.id, name:c.name, image:c.image.full, tags:c.tags, letter:c.name[0].toUpperCase() }))
        .sort((a,b)=> a.name.localeCompare(b.name));
}
const iconUrl = img => `https://ddragon.leagueoflegends.com/cdn/${STATE.version}/img/champion/${img}`;
// METAsrc slugs follow the display name: "Dr. Mundo" -> dr-mundo, "Kai'Sa" -> kaisa, "Nunu & Willump" -> nunu, "Jarvan IV" -> jarvan
const buildSlug = name => name.replace(/ &.*| IV$/, '').toLowerCase().replace(/[^a-z ]/g, '').replaceAll(' ', '-');
const buildUrl = champ => `https://www.metasrc.com/lol/arena/champions/${buildSlug(champ.name)}/build`;

// ---------- Status changes with undo / redo ----------
function commit(newStatus, msg){
    STATE.status = newStatus;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newStatus));
    if (msg) note(msg);
    render();
}
function change(newStatus, msg){
    STATE.undo.push(STATE.status);
    if (STATE.undo.length > MAX_HISTORY) STATE.undo.shift();
    STATE.redo = [];
    commit(newStatus, msg);
}
function setMany(ids, val, msg){
    change({ ...STATE.status, ...Object.fromEntries(ids.map(id => [id, val])) }, msg);
}
function undo(){ if (STATE.undo.length){ STATE.redo.push(STATE.status); commit(STATE.undo.pop(), 'Undone'); } }
function redo(){ if (STATE.redo.length){ STATE.undo.push(STATE.status); commit(STATE.redo.pop(), 'Redone'); } }

// ---------- Filters ----------
function visibleChamps(){
    const q = STATE.filter.trim().toLowerCase();
    return STATE.champs.filter(c =>
        (!q || c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)) &&
        (!STATE.role || c.tags.includes(STATE.role)) &&
        (!STATE.letter || c.letter === STATE.letter) &&
        (STATE.view === 'all' || (STATE.view === 'won') === isWon(c.id)));
}
function resetFilters(){ Object.assign(STATE, { filter:'', view:'all', role:'', letter:'' }); render(); }

function buildChips(){
    const chip = (key, value) => { const b = el('button', { type:'button', className:'chip', textContent:value }); b.dataset[key] = value; return b; };
    $('roles').replaceChildren(...[...new Set(STATE.champs.flatMap(c => c.tags))].sort().map(r => chip('role', r)));
    $('letters').replaceChildren(...[...new Set(STATE.champs.map(c => c.letter))].map(l => chip('letter', l)));
}

// ---------- Render ----------
function render(){
    const total = STATE.champs.length;
    const won = STATE.champs.filter(c => isWon(c.id)).length;
    $('progress').max = total || 1; $('progress').value = won;
    $('wonCounter').textContent = `${won} / ${total}`;
    $('pct').textContent = total ? `${Math.round(won / total * 100)}%` : '';
    $('count-all').textContent = total; $('count-won').textContent = won; $('count-none').textContent = total - won;

    if ($('search').value !== STATE.filter) $('search').value = STATE.filter;
    for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', b.dataset.view === STATE.view);
    for (const b of document.querySelectorAll('[data-role]')) b.setAttribute('aria-pressed', b.dataset.role === STATE.role);
    for (const b of document.querySelectorAll('[data-letter]')){
        const group = STATE.champs.filter(c => c.letter === b.dataset.letter);
        const w = group.filter(c => isWon(c.id)).length;
        b.classList.toggle('done', w === group.length);
        b.title = `${w} / ${group.length} won`;
        b.setAttribute('aria-pressed', b.dataset.letter === STATE.letter);
    }

    const next = STATE.champs.find(c => !isWon(c.id));
    $('btnNext').hidden = !next;
    if (next){ $('btnNext').textContent = `Next: ${next.name}`; $('btnNext').dataset.id = next.id; }

    const items = visibleChamps();
    $('empty').hidden = !total || items.length !== 0;
    $('grid').replaceChildren(...items.map(c => {
        const w = isWon(c.id);
        const card = el('div', { className:'champ' + (w ? ' won' : '') });
        card.setAttribute('role', 'listitem');
        card.dataset.id = c.id;
        const toggle = el('button', { type:'button', className:'toggle', title: w ? 'Won — click to unmark' : 'Click to mark as won' });
        toggle.setAttribute('aria-pressed', w);
        toggle.append(el('img', { src:iconUrl(c.image), alt:'', loading:'lazy' }), el('span', { className:'name', textContent:c.name }));
        card.append(toggle, el('a', { className:'build', href:buildUrl(c), target:'_blank', rel:'noopener', textContent:'Build ↗', title:`${c.name} Arena build on METAsrc` }));
        return card;
    }));

    $('btnUndo').disabled = !STATE.undo.length;
    $('btnRedo').disabled = !STATE.redo.length;
}

const cardOf = id => $('grid').querySelector(`[data-id="${CSS.escape(id)}"]`);
function spotlight(id){
    $('grid').querySelector('.picked')?.classList.remove('picked');
    const card = cardOf(id); if (!card) return;
    card.classList.add('picked');
    card.scrollIntoView({ block:'center', behavior:'smooth' });
    card.querySelector('.toggle').focus({ preventScroll:true });
}

// ---------- UI wiring ----------
function bindControls(){
    const search = $('search');
    search.addEventListener('input', () => { STATE.filter = search.value; render(); });
    $('themeSelect').addEventListener('change', e => applyTheme(e.target.value));
    $('btnReset').addEventListener('click', resetFilters);

    // Filter buttons (view / role / letter); role and letter toggle off when clicked again
    document.addEventListener('click', e => {
        const b = e.target.closest('[data-view],[data-role],[data-letter]'); if (!b) return;
        if (b.dataset.view) STATE.view = b.dataset.view;
        if (b.dataset.role) STATE.role = STATE.role === b.dataset.role ? '' : b.dataset.role;
        if (b.dataset.letter) STATE.letter = STATE.letter === b.dataset.letter ? '' : b.dataset.letter;
        render();
    });

    $('grid').addEventListener('click', e => {
        const id = e.target.closest('.toggle')?.parentElement.dataset.id; if (!id) return;
        setMany([id], isWon(id) ? 'none' : 'won');
        const card = cardOf(id);   // gone if the current view filters it out
        if (card){ card.classList.add('pop'); card.querySelector('.toggle').focus({ preventScroll:true }); }
    });

    $('btnRandom').addEventListener('click', () => {
        const pool = visibleChamps().filter(c => !isWon(c.id));
        if (!pool.length) return note('Nothing left to pick here');
        const pick = pool[Math.floor(Math.random() * pool.length)];
        spotlight(pick.id);
        note(`Play ${pick.name}!`);
    });
    $('btnNext').addEventListener('click', e => { resetFilters(); spotlight(e.currentTarget.dataset.id); });

    // "More" menu — actions only affect the champions currently shown
    $('menu').addEventListener('click', e => { if (e.target.closest('.menu-items')) $('menu').open = false; });
    document.addEventListener('click', e => { if (!e.target.closest('#menu')) $('menu').open = false; });
    $('btnCheckAll').addEventListener('click', () => setMany(visibleChamps().map(c => c.id), 'won', 'Marked as won — Ctrl+Z to undo'));
    $('btnUncheckAll').addEventListener('click', () => setMany(visibleChamps().map(c => c.id), 'none', 'Cleared — Ctrl+Z to undo'));

    $('btnExport').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify({ version:STATE.version, status:STATE.status }, null, 2)], { type:'application/json' });
        const a = el('a', { href:URL.createObjectURL(blob), download:'lol-champions-progress.json' });
        a.click(); URL.revokeObjectURL(a.href);
    });
    $('btnImport').addEventListener('click', () => $('fileImport').click());
    $('fileImport').addEventListener('change', async e => {
        const file = e.target.files?.[0]; if (!file) return;
        try{
            const json = JSON.parse(await file.text());
            const src = json?.status || json?.checks;   // `checks` = legacy { id: true } format
            if (!src || typeof src !== 'object' || Array.isArray(src)) throw new Error('not a progress file');
            // Imported file is untrusted: keep only "won" flags
            change(Object.fromEntries(Object.entries(src).filter(([,v]) => v === 'won' || v === true).map(([k]) => [k, 'won'])), 'Imported');
        }catch(err){ alert('Failed to import: ' + err.message); }
        finally{ e.target.value = ''; }
    });

    document.addEventListener('keydown', e => {
        const key = e.key.toLowerCase();
        if (e.ctrlKey || e.metaKey){
            if (e.target === search) return;   // leave native text undo alone
            if (key === 'z' && !e.shiftKey){ e.preventDefault(); undo(); }
            else if (key === 'y' || (key === 'z' && e.shiftKey)){ e.preventDefault(); redo(); }
            return;
        }
        if (key === 'escape' && STATE.filter){ STATE.filter = ''; render(); return; }
        // Typing anywhere goes to the search box: focusing it here lets the keystroke land in it
        if (e.key.length === 1 && e.key !== ' ' && !e.altKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) search.focus();
    });
}

(async function(){
    applyTheme(localStorage.getItem(THEME_KEY));
    bindControls();
    try {
        await loadChampions();
        $('patch').textContent = ` (patch ${STATE.version})`;
        buildChips();
        render();
    } catch(err){
        $('grid').replaceChildren(el('div', { className:'empty', textContent:`Couldn't load champions: ${err.message}. Check your connection and reload.` }));
        console.error(err);
    }
})();
