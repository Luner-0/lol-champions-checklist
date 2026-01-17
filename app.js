const STORAGE_KEY = 'lol_champ_status_v14';
const THEME_KEY = 'lol_champ_theme_v1';
const THEMES = new Set(['arcade','runic','freljord','zaun','piltover']);
const STATE = {
    version:null,
    champs:[],
    status:loadStatus(),              // { id: 'none'|'won'|'24' }
    filter:'',
    views:{won:false,none:false},
    undo:[],                          // history stack (past states)
    redo:[]                           // future stack
};

// ---------- Persistence & notes ----------
function loadStatus(){ try{ return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch{ return {}; } }
function saveStatus(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE.status)); note('Saved'); }
function note(msg){ const el=document.getElementById('status'); el.textContent=msg; clearTimeout(note._t); note._t=setTimeout(()=> el.textContent='', 1200); }

// ---------- Theme ----------
function loadTheme(){
    const saved = localStorage.getItem(THEME_KEY);
    return THEMES.has(saved) ? saved : 'arcade';
}
function applyTheme(theme){
    const choice = THEMES.has(theme) ? theme : 'arcade';
    document.documentElement.dataset.theme = choice;
    localStorage.setItem(THEME_KEY, choice);
    const select = document.getElementById('themeSelect');
    if (select) select.value = choice;
}

// ---------- Sticky fallback ----------
(function stickyFallback(){
    const tb = document.getElementById('toolbar');
    const spacer = document.getElementById('toolbar-spacer');
    if (!tb) return;
    const startTop = tb.offsetTop;
    function onScroll(){
        if (window.scrollY > startTop && tb.getBoundingClientRect().top < 0) {
            tb.classList.add('fixed');
            spacer.style.height = tb.offsetHeight + 'px';
        } else if (window.scrollY <= startTop) {
            tb.classList.remove('fixed');
            spacer.style.height = '0px';
        }
    }
    window.addEventListener('scroll', onScroll, { passive:true });
    window.addEventListener('resize', () => { if (tb.classList.contains('fixed')) spacer.style.height = tb.offsetHeight + 'px'; });
    onScroll();
})();

// ---------- Data Dragon ----------
async function getLatestVersion(){
    const res = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
    if(!res.ok) throw new Error('Failed to get versions');
    return (await res.json())[0];
}
async function loadChampions(){
    const v = await getLatestVersion();
    STATE.version = v;
    const res = await fetch(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/champion.json`);
    if(!res.ok) throw new Error('Failed to load champions');
    const json = await res.json();
    STATE.champs = Object.values(json.data)
        .map(c => ({ id:c.id, name:c.name, image:c.image.full }))
        .sort((a,b)=> a.name.localeCompare(b.name));
}
function iconUrl(img){ return `https://ddragon.leagueoflegends.com/cdn/${STATE.version}/img/champion/${img}`; }
function buildUrl(champ){ return `https://www.metasrc.com/lol/arena/build/${champ.id.toLowerCase()}`; }

// ---------- History (Undo / Redo) ----------
const MAX_HISTORY = 200;
function snapshot(obj){ return JSON.parse(JSON.stringify(obj)); }

function pushHistory(prevStatus){
    STATE.undo.push(prevStatus);
    if (STATE.undo.length > MAX_HISTORY) STATE.undo.shift();
    STATE.redo = []; // clear redo on new action
    updateUndoRedoButtons();
}
function applyStatus(newStatus, silentNote){
    STATE.status = newStatus;
    saveStatus();
    if (silentNote) note(silentNote);
    render();
}
function undo(){
    if (!STATE.undo.length) return;
    const prev = STATE.undo.pop();
    STATE.redo.push(snapshot(STATE.status));
    applyStatus(prev, 'Undid');
    updateUndoRedoButtons();
}
function redo(){
    if (!STATE.redo.length) return;
    const next = STATE.redo.pop();
    STATE.undo.push(snapshot(STATE.status));
    applyStatus(next, 'Redid');
    updateUndoRedoButtons();
}
function updateUndoRedoButtons(){
    document.getElementById('btnUndo').disabled = STATE.undo.length === 0;
    document.getElementById('btnRedo').disabled = STATE.redo.length === 0;
}

// Wrap status-changing ops
function changeSingle(id, val){
    const prev = snapshot(STATE.status);
    STATE.status[id] = val;
    pushHistory(prev);
    applyStatus(STATE.status);
}
function changeMany(ids, val){
    const prev = snapshot(STATE.status);
    for (const id of ids) STATE.status[id] = val;
    pushHistory(prev);
    applyStatus(STATE.status);
}

// ---------- Counts, filters, visibility ----------
function getCounts(){
    let won=0, none=0;
    for(const c of STATE.champs){
        const st=STATE.status[c.id]||'none';
        if(st==='won') won++; else none++;
    }
    return {won,none,total:STATE.champs.length};
}
function passFilters(st){
    const {won,none}=STATE.views;
    if(!won && !none) return true;
    if(won && st==='won') return true;
    if(none && st==='none') return true;
    return false;
}
function getVisibleChampionIds(){
    const q = STATE.filter.trim().toLowerCase();
    const itemsAll = q
        ? STATE.champs.filter(c => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q))
        : STATE.champs;
    return itemsAll
        .filter(c => passFilters(STATE.status[c.id] || 'none'))
        .map(c => c.id);
}

// ---------- Render ----------
function render(){
    const grid=document.getElementById('grid');
    const empty=document.getElementById('empty');
    grid.innerHTML='';

    const counts=getCounts();
    document.getElementById('wonCounter').textContent=`Won: ${counts.won} / ${counts.total}`;
    document.getElementById('count-won').textContent=counts.won;
    document.getElementById('count-none').textContent=counts.none;

    const ids = getVisibleChampionIds();
    empty.hidden = ids.length !== 0;

    for (const id of ids){
        const champ = STATE.champs.find(x => x.id === id);
        const st = STATE.status[id] || 'none';

        const card=document.createElement('div');
        card.className='champ'+(st==='won'?' status-won':'');
        card.role='listitem';

        const imgwrap=document.createElement('div');
        imgwrap.className='imgwrap';
        const img=document.createElement('img');
        img.src=iconUrl(champ.image); img.alt=champ.name; img.loading='lazy';
        imgwrap.appendChild(img);
        // icon click: None ↔ Won
        imgwrap.addEventListener('click',()=>{
            const cur=STATE.status[id]||'none';
            changeSingle(id, cur==='won'?'none':'won');
        });

        const nm=document.createElement('div'); nm.className='name'; nm.textContent=champ.name;

        const pill=document.createElement('div'); pill.className='pill';
        if(st==='won'){const t=document.createElement('div'); t.className='tag'; t.dataset.kind='won'; t.textContent='Won'; pill.appendChild(t);}
        if(st==='24'){const t=document.createElement('div'); t.className='tag'; t.dataset.kind='24'; t.textContent='2–4 Place'; pill.appendChild(t);}

        const opts=document.createElement('div'); opts.className='options';
        opts.appendChild(makeOption('Won','won',id,st));
        opts.appendChild(makeBuildLink(champ));

        card.appendChild(imgwrap); card.appendChild(nm); card.appendChild(pill); card.appendChild(opts);
        grid.appendChild(card);
    }

    updateUndoRedoButtons();
}

function makeOption(label,val,id,current){
    const wrap=document.createElement('label'); wrap.className='opt';
    const input=document.createElement('input'); input.type='radio'; input.name='opt-'+id;
    const box=document.createElement('span'); box.className='box';
    const text=document.createElement('span'); text.textContent=label;
    if(current===val){ wrap.classList.add('active'); input.checked=true; }
    wrap.appendChild(input); wrap.appendChild(box); wrap.appendChild(text);
    wrap.addEventListener('click',e=>{ e.preventDefault(); const cur=STATE.status[id]||'none'; changeSingle(id, cur===val?'none':val); });
    return wrap;
}

function makeBuildLink(champ){
    const link=document.createElement('a'); link.className='opt build-link';
    link.href=buildUrl(champ);
    link.target='_blank';
    link.rel='noopener';
    const text=document.createElement('span'); text.textContent='Build';
    link.appendChild(text);
    return link;
}

// ---------- UI wiring ----------
function bindControls(){
    const search=document.getElementById('search');
    search.addEventListener('input',()=>{ STATE.filter=search.value; render(); });

    const themeSelect = document.getElementById('themeSelect');
    if (themeSelect){
        themeSelect.addEventListener('change', e => applyTheme(e.target.value));
    }

    // Sidebar filters
    document.querySelector('#flt-won input').addEventListener('change',e=>{ STATE.views.won=e.target.checked; render(); });
    document.querySelector('#flt-none input').addEventListener('change',e=>{ STATE.views.none=e.target.checked; render(); });

    // Actions — only affect VISIBLE champs
    document.getElementById('btnCheckAll').addEventListener('click',()=>{
        changeMany(getVisibleChampionIds(), 'won');
    });
    document.getElementById('btnUncheckAll').addEventListener('click',()=>{
        changeMany(getVisibleChampionIds(), 'none');
    });

    // Undo / Redo
    document.getElementById('btnUndo').addEventListener('click', undo);
    document.getElementById('btnRedo').addEventListener('click', redo);

    document.getElementById('btnExport').addEventListener('click',()=>{
        const payload={version:STATE.version,status:STATE.status};
        const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
        const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
        a.download='lol-champions-progress.json'; a.click(); URL.revokeObjectURL(a.href);
    });

    document.getElementById('fileImport').addEventListener('change',async e=>{
        const file=e.target.files?.[0]; if(!file) return;
        try{
            const text=await file.text();
            const json=JSON.parse(text);
            if(json && typeof json==='object' && (json.status||json.checks)){
                const prev = snapshot(STATE.status);
                STATE.status=json.status||Object.fromEntries(Object.entries(json.checks).map(([k,v])=>[k, v?'won':'none']));
                pushHistory(prev);
                applyStatus(STATE.status, 'Imported');
            } else alert('Invalid file.');
        }catch(err){ alert('Failed to import: '+err.message); }
        finally{ e.target.value=''; }
    });

    // Global typing -> send to search input
    document.addEventListener('keypress', e => {
        const t = e.target.tagName;
        if (t === 'INPUT' || t === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
        search.focus();
        if (e.key.length === 1) {
            const start = search.selectionStart ?? search.value.length;
            const end = search.selectionEnd ?? search.value.length;
            search.setRangeText(e.key, start, end, 'end');
            search.dispatchEvent(new Event('input', { bubbles:true }));
        }
    });

    // Keyboard shortcuts: Undo/Redo
    document.addEventListener('keydown', (e) => {
        const z = e.key.toLowerCase() === 'z';
        const y = e.key.toLowerCase() === 'y';
        const meta = e.ctrlKey || e.metaKey;
        if (!meta) return;

        if (z && !e.shiftKey){ e.preventDefault(); undo(); }
        else if ((z && e.shiftKey) || y){ e.preventDefault(); redo(); }
    });
}

(async function(){
    try { applyTheme(loadTheme()); bindControls(); await loadChampions(); render(); }
    catch(err){ document.getElementById('grid').innerHTML = `<div class="empty">Error: ${err.message}</div>`; console.error(err); }
})();
