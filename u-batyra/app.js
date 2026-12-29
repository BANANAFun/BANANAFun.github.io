const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const store = {get(k,d){try{return JSON.parse(localStorage.getItem('ub_'+k)) ?? d}catch{return d}}, set(k,v){try{localStorage.setItem('ub_'+k,JSON.stringify(v))}catch{}}};
const RU = {}; $$('[data-i]').forEach(e => RU[e.dataset.i] ??= e.innerHTML);
let lang = new URLSearchParams(location.search).get('lang') || store.get('lang','ru'); if (!T[lang]) lang = 'ru';
let zone = 'body', master = store.get('master',''), picks = new Set(store.get('picks',[]));
const t = () => T[lang], li = () => lang==='ru' ? 1 : 2;
const ALL = [...ZONES.flatMap(z => z.s), UNKNOWN], svc = id => ALL.find(s => s[0]===id);
picks.forEach(id => svc(id) || picks.delete(id)); if (!MASTERS.some(m => m.n===master)) master = '';
const esc = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);

// Астана: UTC+5 круглый год
const now5 = () => new Date(Date.now()+5*36e5), iso = d => d.toISOString().slice(0,10);
const MK = ['қаңтар','ақпан','наурыз','сәуір','мамыр','маусым','шілде','тамыз','қыркүйек','қазан','қараша','желтоқсан'];
const day = s => lang==='ru' ? new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(s)).replace(' г.','') : `${+s.slice(8)} ${MK[+s.slice(5,7)-1]} ${s.slice(0,4)}`;

function drawOpen(){
  const n = now5(), h = n.getUTCHours(), k = h===13 ? 'lunch' : h>=9 && h<21 ? 'open' : 'closed';
  $('#open').textContent = t()[k]; $('#open').style.setProperty('--c', {open:'#4fd18b',lunch:'#ffc46b',closed:'#ff7d85'}[k]);
}
function drawZone(){
  const z = ZONES.find(z => z.id===zone);
  $('#stage').classList.toggle('up', !!z.up);
  $$('.car g').forEach(g => g.classList.toggle('on', g.dataset.z===zone));
  const has = z => z.s.some(s => picks.has(s[0]));
  $('#dots').innerHTML = ZONES.map(z => `<button type="button" data-zone="${z.id}" class="${z.id===zone?'on':''} ${has(z)?'has':''}" style="left:${z.x}%;top:${z.y}%" aria-label="${z[lang]}"></button>`).join('');
  $('#tabs').innerHTML = ZONES.map(z => `<button type="button" role="tab" data-zone="${z.id}" aria-selected="${z.id===zone}" class="${z.id===zone?'on':''}">${z[lang]}</button>`).join('');
  $('#works').innerHTML = [...z.s, UNKNOWN].map(s => `<label class="chk"><input type="checkbox" data-pick="${s[0]}" ${picks.has(s[0])?'checked':''}><span>${s[li()]}</span></label>`).join('');
}
function drawPicks(){
  store.set('picks',[...picks]); store.set('master',master);
  const n = picks.size;
  $('#go').textContent = t().go(n); $('#barGo').textContent = t().n(n);
  $('#picked').innerHTML = [...picks].map(id => `<button type="button" data-drop="${id}" aria-label="${t().del}: ${svc(id)[li()]}">${svc(id)[li()]}</button>`).join('')
    + (master ? `<button type="button" data-drop="@" aria-label="${t().del}: ${master}">${t().picked}: ${master}</button>` : '') || `<p>${t().none}</p>`;
  $$('#dots button').forEach(b => b.classList.toggle('has', ZONES.find(z => z.id===b.dataset.zone).s.some(s => picks.has(s[0]))));
  $$('#men article').forEach(a => a.classList.toggle('on', a.dataset.m===master));
}
function drawLists(){
  $('#men').innerHTML = MASTERS.map(m => `<article data-m="${m.n}"><h3>${m.n}<small>${m[lang]}</small></h3><div><q lang="ru">${m.q}</q><br><cite>${m.a}, ${day(m.d)}</cite></div><button type="button" data-master="${m.n}" aria-label="${t().add()}: ${m.n}">${t().add()}</button></article>`).join('');
  $('#revs').innerHTML = REVS.map(r => `<blockquote class="${r.big?'big':''}"><p lang="${r.l||'ru'}">${r.t}</p><footer>${r.a}, ${day(r.d)}</footer></blockquote>`).join('');
  $('#reel').innerHTML = PHOTOS.map((p,i) => `<button type="button" data-ph="${i}" style="--r:${p[1]}/${p[2]}"><img src="img/${p[0]}.webp" alt="" loading="lazy"><span>${p[lang==='ru'?3:4]}</span></button>`).join('');
}
function drawTimes(){
  const sel = $('#fT'), keep = sel.value, n = now5(), min = $('#fD').value===iso(n) ? n.getUTCHours()+1 : 0, o = [];
  for (let h = 9; h <= 20; h++) if (h!==13 && h>=min) o.push(h+':00');
  sel.innerHTML = o.length ? o.map(x => `<option>${x}</option>`).join('') : `<option value="">${t().nt}</option>`;
  if (o.includes(keep)) sel.value = keep;
}
function drawBrand(){
  const q = $('#bq').value.trim().toLowerCase(), box = $('#bres');
  if (!q) { box.innerHTML = ['Toyota','Hyundai','Kia','Lada (ВАЗ)','Chevrolet'].map(b => `<button type="button" data-b="${b}">${b}</button>`).join(''); return; }
  const al = Object.keys(ALIAS).filter(k => k.startsWith(q) || q.startsWith(k)).map(k => ALIAS[k]);
  const hit = [...new Set([...BRANDS.filter(b => b.toLowerCase().startsWith(q) || q.startsWith(b.toLowerCase())), ...al, ...(q.length>2 ? BRANDS.filter(b => b.toLowerCase().includes(q)) : [])])];
  box.innerHTML = !hit.length ? `<p>${t().no}</p>` : hit.length===1 ? `<p>${t().yes(hit[0])}</p><button type="button" class="w" data-use="${hit[0]}">${t().use}</button>` : hit.slice(0,8).map(b => `<button type="button" data-b="${b}">${b}</button>`).join('');
}
function setLang(l){
  lang = l; store.set('lang',l); document.documentElement.lang = l;
  $$('[data-i]').forEach(e => e.innerHTML = l==='ru' ? RU[e.dataset.i] : KK[e.dataset.i] ?? RU[e.dataset.i]);
  $$('[data-lang]').forEach(b => { b.classList.toggle('on', b.dataset.lang===l); b.setAttribute('aria-pressed', b.dataset.lang===l); });
  $('#err').textContent = ''; drawOpen(); drawZone(); drawLists(); drawPicks(); drawTimes(); drawBrand();
}

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.lang) setLang(d.lang);
  else if (d.zone) { const inTabs = b.closest('#tabs'); zone = d.zone; drawZone(); $(`${inTabs?'#tabs':'#dots'} [data-zone=${zone}]`).focus({preventScroll:true}); }
  else if (d.drop) { d.drop==='@' ? master = '' : picks.delete(d.drop); drawZone(); drawPicks(); }
  else if (d.master) { master = d.master; zone = MASTERS.find(m => m.n===master).z; drawZone(); drawPicks(); $('#zapis').scrollIntoView(); }
  else if (d.b) { $('#bq').value = d.b; drawBrand(); }
  else if (d.use) { $('#fC').value = d.use+' '; b.replaceWith(Object.assign(document.createElement('p'),{textContent:t().done})); }
  else if (d.ph) { const p = PHOTOS[d.ph]; $('#dlg img').src = `img/${p[0]}.webp`; $('#dlg img').alt = $('#dlg p').textContent = p[lang==='ru'?3:4]; $('#dlg').showModal(); }
  else if (b.closest('#dlg')) $('#dlg').close();
});
$('#dlg').addEventListener('click', e => e.target===e.currentTarget && e.currentTarget.close());
$('#works').addEventListener('change', e => { const id = e.target.dataset.pick; e.target.checked ? picks.add(id) : picks.delete(id); drawPicks(); });
$('#bq').addEventListener('input', drawBrand);
$('#fD').addEventListener('change', drawTimes);
$('#form').addEventListener('submit', e => {
  e.preventDefault();
  const v = id => $(id).value.trim(), fail = (id,m) => { $('#err').textContent = m; $(id).focus(); };
  if (!v('#fC')) return fail('#fC',t().eC); if (!v('#fN')) return fail('#fN',t().eN);
  if (!v('#fD') || v('#fD') < iso(now5()) || !v('#fT')) return fail('#fD',t().eT);
  $('#err').textContent = '';
  const msg = t().msg({car:v('#fC'), n:v('#fN'), s:[...picks].map(id => svc(id)[li()]).join(', ') || t().look, m:master, d:v('#fD').split('-').reverse().join('.'), t:v('#fT'), note:v('#fP'), ph:$('#fF').checked});
  window.open(`https://wa.me/${PHONE}?text=${encodeURIComponent(msg)}`,'_blank','noopener');
});

$('#bl').innerHTML = BRANDS.map(b => `<option value="${esc(b)}">`).join('');
{ const n = now5(); if (n.getUTCHours() >= 20) n.setUTCDate(n.getUTCDate()+1); $('#fD').value = iso(n); $('#fD').min = iso(now5()); }
setLang(lang); setInterval(drawOpen, 60000);
