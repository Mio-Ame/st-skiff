import {paint,palettes} from './theme.js';
import {assign,organize,nativeTarget} from './ext-manager.js';
import {label,recipe,parseRecipe,serialize} from './settings.js';

const SVG_NS='http://www.w3.org/2000/svg';
const ICONS={
    logo:['M12 3L4.5 6.8v5.7c0 4.8 3.2 7.8 7.5 8.8 4.3-1 7.5-4 7.5-8.8V6.8L12 3z','M9.2 12.4l2 2 3.8-4.2'],
    close:['M6 6l12 12','M18 6L6 18'],
    scan:['M4 7V5a1 1 0 0 1 1-1h2','M17 4h2a1 1 0 0 1 1 1v2','M20 17v2a1 1 0 0 1-1 1h-2','M7 20H5a1 1 0 0 1-1-1v-2','M7 12h10'],
    copy:['M9 9h10v11H9z','M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1'],
    check:['M5 12.5l4.2 4.2L19 7.5'],
    alert:['M12 3.8L2.8 19.5h18.4L12 3.8z','M12 10v4','M12 17h.01'],
    info:['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z','M12 11v5','M12 8h.01'],
    search:['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z','M20.5 20.5l-4.2-4.2'],
    chevRight:['M9 6l6 6-6 6'],
    chevDown:['M6 9l6 6 6-6'],
    power:['M12 3v8','M6.8 6.8a7.5 7.5 0 1 0 10.4 0'],
};

function icon(name,size=15) {
    const svg=document.createElementNS(SVG_NS,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('width',String(size));
    svg.setAttribute('height',String(size));
    svg.setAttribute('fill','none');
    svg.setAttribute('stroke','currentColor');
    svg.setAttribute('stroke-width','1.85');
    svg.setAttribute('stroke-linecap','round');
    svg.setAttribute('stroke-linejoin','round');
    svg.setAttribute('aria-hidden','true');
    svg.classList.add('skiff-ico');
    for(const d of ICONS[name]||[]) {
        const path=document.createElementNS(SVG_NS,'path');
        path.setAttribute('d',d);
        svg.append(path);
    }
    return svg;
}

const css=`
:host{
    --fg:#1d232a;
    --fg-muted:#64707d;
    --fg-faint:#8792a0;
    --shell-bg:rgba(var(--base),.88);
    --shell-solid:rgb(var(--base));
    --shell-border:rgba(15,23,42,.10);
    --card-bg:#ffffff;
    --card-border:rgba(15,23,42,.08);
    --card-hi:inset 0 1px 0 rgba(255,255,255,.85);
    --card-shadow:0 1px 2px rgba(15,23,42,.04),0 6px 18px rgba(15,23,42,.035);
    --divider:rgba(15,23,42,.07);
    --track-bg:rgba(15,23,42,.06);
    --pill-bg:#ffffff;
    --pill-shadow:0 1px 3px rgba(15,23,42,.10),0 1px 1px rgba(15,23,42,.04);
    --switch-off:rgba(15,23,42,.16);
    --btn-bg:rgba(15,23,42,.05);
    --btn-hover:rgba(15,23,42,.09);
    --btn-border:rgba(15,23,42,.09);
    --input-bg:rgba(15,23,42,.035);
    --backdrop:rgba(15,23,42,.36);
    --ok-bg:rgba(16,185,129,.12);
    --ok-fg:#047857;
    --warn-bg:rgba(245,158,11,.14);
    --warn-fg:#b45309;
    --danger-bg:rgba(239,68,68,.11);
    --danger-fg:#b91c1c;
    --danger-border:rgba(239,68,68,.24);
    display:block;
    font:14px/1.5 -apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Helvetica Neue",sans-serif;
    color:var(--fg);
    -webkit-font-smoothing:antialiased;
}
:host([data-theme="dark"]){
    --fg:#eef1f3;
    --fg-muted:#9aa3ad;
    --fg-faint:#707a85;
    --shell-bg:rgba(var(--base),.90);
    --shell-solid:rgb(var(--base));
    --shell-border:rgba(255,255,255,.10);
    --card-bg:rgba(255,255,255,.065);
    --card-border:rgba(255,255,255,.09);
    --card-hi:inset 0 1px 0 rgba(255,255,255,.06);
    --card-shadow:0 4px 16px rgba(0,0,0,.22);
    --divider:rgba(255,255,255,.08);
    --track-bg:rgba(255,255,255,.08);
    --pill-bg:rgba(255,255,255,.16);
    --pill-shadow:0 1px 4px rgba(0,0,0,.28);
    --switch-off:rgba(255,255,255,.20);
    --btn-bg:rgba(255,255,255,.08);
    --btn-hover:rgba(255,255,255,.14);
    --btn-border:rgba(255,255,255,.11);
    --input-bg:rgba(255,255,255,.06);
    --backdrop:rgba(0,0,0,.56);
    --ok-bg:rgba(52,211,153,.15);
    --ok-fg:#6ee7b7;
    --warn-bg:rgba(251,191,36,.15);
    --warn-fg:#fcd34d;
    --danger-bg:rgba(248,113,113,.15);
    --danger-fg:#fca5a5;
    --danger-border:rgba(248,113,113,.28);
}
*{box-sizing:border-box}
.skiff-ico{flex-shrink:0;display:inline-block;vertical-align:middle}
.skiff-backdrop{
    position:fixed;inset:0;z-index:2147483000;
    display:flex;align-items:center;justify-content:center;
    padding:20px;background:var(--backdrop);
}
.skiff-modal{
    width:min(620px,100%);max-height:min(84vh,760px);
    display:flex;flex-direction:column;overflow:hidden;
    border-radius:24px;background:var(--shell-bg);
    border:1px solid var(--shell-border);
    box-shadow:var(--card-hi),0 24px 60px rgba(0,0,0,.20);
    color:var(--fg);overflow-wrap:anywhere;
}
.skiff-native-shell{
    width:100%;max-width:860px;margin:8px auto;
    border-radius:18px;background:var(--shell-solid);
    border:1px solid var(--shell-border);
    box-shadow:var(--card-hi),var(--card-shadow);
    padding:12px;color:var(--fg);overflow-wrap:anywhere;
}
.skiff-header{
    display:flex;align-items:center;justify-content:space-between;gap:12px;
    padding:14px 16px 10px;flex-shrink:0;
}
.skiff-brand{display:flex;align-items:center;gap:10px;min-width:0}
.skiff-brand-mark{
    width:32px;height:32px;border-radius:10px;flex-shrink:0;
    display:flex;align-items:center;justify-content:center;
    background:rgba(var(--accent),.13);color:rgb(var(--accent));
}
.skiff-brand-text{min-width:0}
.skiff-title-line{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.skiff-title{font-size:16px;font-weight:650;letter-spacing:.01em;color:var(--fg);margin:0}
.skiff-ver{
    font-size:11px;font-weight:500;padding:1px 7px;border-radius:999px;
    background:var(--track-bg);color:var(--fg-muted);letter-spacing:.02em;
}
.skiff-meta{font-size:11.5px;color:var(--fg-faint);margin-top:1px;line-height:1.35}
.skiff-icon-btn{
    width:32px;height:32px;min-height:32px;padding:0;border-radius:999px;
    border:1px solid var(--btn-border);background:var(--btn-bg);color:var(--fg-muted);
    display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;
    transition:background .15s ease,color .15s ease;
}
.skiff-icon-btn:hover,.skiff-icon-btn:focus-visible{background:var(--btn-hover);color:var(--fg);outline:none}
.skiff-nav-wrap{padding:0 16px 12px;flex-shrink:0}
.skiff-nav{
    display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:3px;
    padding:3px;border-radius:14px;background:var(--track-bg);
}
.skiff-tab{
    appearance:none;border:0;background:transparent;color:var(--fg-muted);
    font:inherit;font-size:13px;font-weight:500;
    min-height:32px;padding:5px 4px;border-radius:11px;cursor:pointer;
    white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
    transition:background .16s ease,color .16s ease,box-shadow .16s ease;
}
.skiff-tab:hover{color:var(--fg)}
.skiff-tab.is-active{
    background:var(--pill-bg);color:var(--fg);font-weight:600;
    box-shadow:var(--pill-shadow);
}
.skiff-tab:focus-visible{outline:2px solid rgb(var(--accent));outline-offset:-2px}
.skiff-main{
    flex:1 1 auto;overflow-y:auto;overscroll-behavior:contain;
    padding:0 16px 14px;display:flex;flex-direction:column;gap:12px;
}
.skiff-card{
    background:var(--card-bg);border:1px solid var(--card-border);
    border-radius:18px;box-shadow:var(--card-hi),var(--card-shadow);
    padding:14px 15px;
}
.skiff-card-head{
    display:flex;align-items:center;justify-content:space-between;gap:10px;
    margin-bottom:8px;flex-wrap:wrap;
}
.skiff-card-title{
    font-size:14px;font-weight:650;color:var(--fg);margin:0;
    display:inline-flex;align-items:center;gap:6px;
}
.skiff-card-sub{font-size:12px;color:var(--fg-muted);margin:2px 0 0;line-height:1.45}
.skiff-section-label{
    font-size:11.5px;font-weight:600;color:var(--fg-muted);
    letter-spacing:.04em;padding:2px 4px 0;margin-bottom:-4px;
}
.skiff-list{display:flex;flex-direction:column}
.skiff-row{
    display:flex;align-items:center;justify-content:space-between;gap:12px;
    padding:10px 0;border-bottom:1px solid var(--divider);
}
.skiff-row:first-child{padding-top:4px}
.skiff-row:last-child{padding-bottom:2px;border-bottom:0}
.skiff-row-wrap{flex-wrap:wrap}
.skiff-row-info{flex:1 1 160px;min-width:0}
.skiff-row-title{font-size:13.5px;font-weight:550;color:var(--fg);line-height:1.35}
.skiff-row-desc{font-size:12px;color:var(--fg-muted);margin-top:2px;line-height:1.45}
.skiff-row-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex-shrink:0}
.skiff-btn{
    appearance:none;font:inherit;font-size:13px;font-weight:550;
    min-height:34px;padding:6px 13px;border-radius:999px;
    border:1px solid var(--btn-border);background:var(--btn-bg);color:var(--fg);
    display:inline-flex;align-items:center;justify-content:center;gap:5px;
    cursor:pointer;white-space:nowrap;max-width:100%;
    transition:background .15s ease,border-color .15s ease,transform .12s ease;
}
.skiff-btn:hover{background:var(--btn-hover)}
.skiff-btn:active{transform:scale(.98)}
.skiff-btn:focus-visible{outline:2px solid rgb(var(--accent));outline-offset:1px}
.skiff-btn.primary{
    background:rgb(var(--accent));color:rgb(var(--on));border-color:transparent;
}
.skiff-btn.primary:hover{filter:brightness(1.06)}
.skiff-btn.sm{min-height:28px;padding:3px 10px;font-size:12px}
.skiff-btn.danger-ghost{
    background:transparent;border-color:var(--danger-border);color:var(--danger-fg);
}
.skiff-btn.danger-ghost:hover{background:var(--danger-bg)}
.skiff-select,.skiff-input,.skiff-textarea{
    font:inherit;font-size:13px;color:var(--fg);
    background:var(--input-bg);border:1px solid var(--btn-border);
    border-radius:11px;padding:6px 10px;min-height:34px;min-width:0;max-width:100%;
    accent-color:rgb(var(--accent));
}
.skiff-select{cursor:pointer;padding-right:24px}
.skiff-select:focus-visible,.skiff-input:focus-visible,.skiff-textarea:focus-visible{
    outline:none;border-color:rgb(var(--accent));
    box-shadow:0 0 0 2px rgba(var(--accent),.20);
}
.skiff-input.grow{flex:1 1 140px;width:100%}
.skiff-search-wrap{position:relative;margin-top:10px}
.skiff-search-wrap .skiff-ico{
    position:absolute;left:10px;top:50%;transform:translateY(-50%);
    color:var(--fg-faint);pointer-events:none;
}
.skiff-search-wrap .skiff-input{width:100%;padding-left:32px}
.skiff-textarea{width:100%;min-height:92px;resize:vertical;margin-top:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}
.skiff-switch{
    position:relative;display:inline-flex;align-items:center;cursor:pointer;flex-shrink:0;
}
.skiff-switch-input{
    position:absolute;opacity:0;width:1px;height:1px;margin:0;pointer-events:none;
}
.skiff-switch-track{
    width:44px;height:26px;border-radius:999px;padding:3px;
    background:var(--switch-off);display:inline-flex;align-items:center;
    transition:background .18s ease;
}
.skiff-switch-thumb{
    width:20px;height:20px;border-radius:999px;background:#ffffff;
    box-shadow:0 1px 3px rgba(0,0,0,.24);
    transform:translateX(0);transition:transform .18s cubic-bezier(.32,.72,0,1);
}
.skiff-switch-input:checked + .skiff-switch-track{background:rgb(var(--accent))}
.skiff-switch-input:checked + .skiff-switch-track .skiff-switch-thumb{transform:translateX(18px)}
.skiff-switch-input:focus-visible + .skiff-switch-track{outline:2px solid rgb(var(--accent));outline-offset:2px}
.skiff-pill{
    display:inline-flex;align-items:center;gap:4px;
    font-size:11.5px;font-weight:600;padding:2px 9px;border-radius:999px;line-height:1.5;
}
.skiff-pill.ok{background:var(--ok-bg);color:var(--ok-fg)}
.skiff-pill.warn{background:var(--warn-bg);color:var(--warn-fg)}
.skiff-pill.danger{background:var(--danger-bg);color:var(--danger-fg)}
.skiff-pill.neutral{background:var(--track-bg);color:var(--fg-muted)}
.skiff-hint-pill{
    display:inline-flex;align-items:center;gap:4px;margin-top:5px;
    font-size:11.5px;padding:2px 8px;border-radius:8px;
    background:var(--warn-bg);color:var(--warn-fg);line-height:1.4;
}
.skiff-banner{
    display:flex;align-items:flex-start;gap:8px;
    padding:10px 13px;border-radius:14px;font-size:12.5px;line-height:1.45;
    background:var(--warn-bg);color:var(--warn-fg);
}
.skiff-banner.danger{background:var(--danger-bg);color:var(--danger-fg)}
.skiff-banner-body{flex:1 1 auto;min-width:0}
.skiff-hero{
    display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;
}
.skiff-hero-left{flex:1 1 180px;min-width:0}
.skiff-hero-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.skiff-metrics{
    display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:12px;
}
.skiff-metric{
    padding:11px 12px;border-radius:14px;
    background:var(--track-bg);border:1px solid var(--divider);
}
.skiff-metric-val{
    font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;
    font-variant-numeric:tabular-nums;font-size:21px;font-weight:650;
    color:var(--fg);line-height:1.2;
}
.skiff-metric-label{font-size:11.5px;color:var(--fg-muted);margin-top:3px}
.skiff-metric-sub{font-size:11px;color:var(--fg-faint);margin-top:2px}
.skiff-quick-bar{
    display:flex;align-items:center;gap:8px;flex-wrap:wrap;
    margin-top:12px;padding-top:11px;border-top:1px solid var(--divider);
}
.skiff-seg-inline{
    display:inline-grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;
    padding:3px;border-radius:11px;background:var(--track-bg);
}
.skiff-seg-btn{
    appearance:none;border:0;background:transparent;color:var(--fg-muted);
    font:inherit;font-size:12px;font-weight:550;padding:5px 10px;border-radius:8px;cursor:pointer;
    white-space:nowrap;
}
.skiff-seg-btn.is-active{background:var(--pill-bg);color:var(--fg);box-shadow:var(--pill-shadow)}
.skiff-swatches{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.skiff-swatch{
    appearance:none;border:1px solid var(--btn-border);background:var(--btn-bg);color:var(--fg);
    font:inherit;font-size:12px;font-weight:500;padding:5px 10px;border-radius:999px;
    display:inline-flex;align-items:center;gap:6px;cursor:pointer;
}
.skiff-swatch.is-active{border-color:rgb(var(--accent));box-shadow:0 0 0 1.5px rgba(var(--accent),.32)}
.skiff-swatch-dot{width:11px;height:11px;border-radius:999px;flex-shrink:0}
.skiff-color-input{
    width:34px;height:30px;padding:2px;border-radius:999px;
    border:1px solid var(--btn-border);background:var(--btn-bg);cursor:pointer;
}
.skiff-group-bar{
    display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;
    padding:8px 0 6px;margin-top:6px;border-bottom:1px solid var(--divider);
}
.skiff-group-toggle{
    appearance:none;border:0;background:transparent;color:var(--fg);
    font:inherit;font-size:13px;font-weight:650;padding:2px 0;
    display:inline-flex;align-items:center;gap:5px;cursor:pointer;
}
.skiff-empty{font-size:12.5px;color:var(--fg-muted);padding:10px 2px;text-align:center}
.skiff-footer{
    display:flex;align-items:center;justify-content:space-between;gap:10px;
    padding:10px 16px;border-top:1px solid var(--divider);flex-shrink:0;
}
.skiff-status{
    display:flex;align-items:center;gap:7px;min-width:0;flex:1 1 auto;
    font-size:12px;color:var(--fg-muted);
}
.skiff-dot{width:7px;height:7px;border-radius:999px;background:var(--ok-fg);flex-shrink:0}
.skiff-dot.is-busy{background:rgb(var(--accent))}
.skiff-output{
    font-size:12px;color:var(--fg-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.skiff-native-summary{
    cursor:pointer;font-size:13.5px;font-weight:650;color:var(--fg);
    padding:4px 2px;list-style:none;display:flex;align-items:center;justify-content:space-between;
}
@supports (backdrop-filter:blur(2px)){
    .skiff-backdrop{-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
    .skiff-modal{-webkit-backdrop-filter:blur(22px) saturate(150%);backdrop-filter:blur(22px) saturate(150%)}
}
@supports (-webkit-touch-callout:none){
    .skiff-backdrop,.skiff-modal,.skiff-native-shell{
        -webkit-backdrop-filter:none !important;
        backdrop-filter:none !important;
    }
    .skiff-modal,.skiff-native-shell{background:var(--shell-solid) !important}
}
@media (prefers-reduced-transparency:reduce){
    .skiff-backdrop,.skiff-modal,.skiff-native-shell{
        -webkit-backdrop-filter:none !important;
        backdrop-filter:none !important;
    }
    .skiff-modal,.skiff-native-shell{background:var(--shell-solid) !important}
}
@media (pointer:coarse){
    .skiff-select,.skiff-input,.skiff-textarea{font-size:16px}
    .skiff-btn{min-height:38px}
    .skiff-icon-btn{width:36px;height:36px;min-height:36px}
}
@media (max-width:639px){
    .skiff-backdrop{align-items:flex-end;padding:12px 10px max(12px,env(safe-area-inset-bottom))}
    .skiff-modal{width:100%;max-height:88dvh;border-radius:22px}
    .skiff-header{padding:12px 14px 8px}
    .skiff-nav-wrap{padding:0 14px 10px}
    .skiff-main{padding:0 14px 12px}
    .skiff-footer{padding:9px 14px}
    .skiff-card{padding:12px 13px;border-radius:16px}
    .skiff-tab{font-size:12.5px}
}
@media (max-width:360px){
    .skiff-metrics{gap:7px}
    .skiff-metric{padding:9px 10px}
    .skiff-metric-val{font-size:18px}
    .skiff-tab{font-size:12px;padding:5px 2px}
}
@media (max-height:500px){
    .skiff-backdrop{align-items:center;padding:8px}
    .skiff-modal{max-height:94dvh;border-radius:18px}
    .skiff-header{padding:8px 14px 6px}
    .skiff-nav-wrap{padding:0 14px 8px}
    .skiff-main{padding:0 14px 8px;gap:8px}
    .skiff-footer{padding:7px 14px}
}
`;

function tag(parent,name,text='',cls='') {
    const n=document.createElement(name);
    if(text) n.textContent=text;
    if(cls) n.className=cls;
    parent.append(n);
    return n;
}

function button(p,name,action,cls='') {
    const b=tag(p,'button',name,'skiff-btn'+(cls?' '+cls:''));
    b.type='button';
    b.onclick=action;
    return b;
}

function input(p,placeholder,value='') {
    const i=tag(p,'input','','skiff-input grow');
    i.placeholder=placeholder;
    i.setAttribute('aria-label',placeholder);
    i.value=value;
    return i;
}

function choice(p,name,options,current,change) {
    const s=tag(p,'select','','skiff-select');
    s.setAttribute('aria-label',name);
    for(const [value,title] of Object.entries(options)) tag(s,'option',title).value=value;
    s.value=current;
    s.onchange=()=>change(s.value);
    return s;
}

function formatEnvMeta(env) {
    const parts=[];
    const ua=typeof navigator!=='undefined'?navigator.userAgent:'';
    const isIOS=/iPad|iPhone|iPod/.test(ua)||(typeof navigator!=='undefined'&&navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    if(isIOS) parts.push('iOS WebKit');
    if(env?.host) {
        const ver=env.version&&env.version!=='未知'?' '+env.version:'';
        parts.push(env.host+ver);
    }
    return parts.join(' · ');
}

function parseRisk(score='') {
    if(score.includes('高')) return {label:'高风险',tone:'danger',ico:'alert'};
    if(score.includes('中')) return {label:'中风险',tone:'warn',ico:'alert'};
    return {label:'低风险',tone:'ok',ico:'check'};
}

function card(parent,title,sub='') {
    const c=tag(parent,'article','','skiff-card');
    if(title) {
        const head=tag(c,'div','','skiff-card-head');
        const left=tag(head,'div');
        tag(left,'h3',title,'skiff-card-title');
        if(sub) tag(left,'p',sub,'skiff-card-sub');
    }
    return c;
}

function switcher(parent,state,k,name,desc,options) {
    const r=tag(parent,'div','','skiff-row');
    const info=tag(r,'div','','skiff-row-info');
    tag(info,'div',name,'skiff-row-title');
    if(desc) tag(info,'div',desc,'skiff-row-desc');
    const hints=state.env?.hints?.[k];
    if(hints?.length) {
        const pill=tag(info,'div','','skiff-hint-pill badge');
        pill.append(icon('info',13));
        tag(pill,'span','建议避让 · '+hints.join('、'));
    }
    if(options) {
        choice(r,name,options,state.p[k],v=>state.set(k,v));
    } else {
        const wrap=tag(r,'label','','skiff-switch');
        const i=tag(wrap,'input','','skiff-switch-input');
        i.type='checkbox';
        i.checked=!!state.p[k];
        i.setAttribute('aria-label',name);
        i.onchange=()=>state.set(k,i.checked);
        const track=tag(wrap,'span','','skiff-switch-track');
        tag(track,'span','','skiff-switch-thumb');
    }
}

function health(main,s) {
    if(s.crash.length) {
        const alert=tag(main,'div','','skiff-banner danger');
        alert.append(icon('alert',16));
        const body=tag(alert,'div','','skiff-banner-body');
        tag(body,'div','检测到上次会话异常中断','skiff-row-title');
        tag(body,'div','最后 15 秒记录 · '+s.crash.map(e=>e.type+(e.value?' '+e.value:'')).join(' / '),'skiff-row-desc');
        button(alert,'复制报告',s.copy,'sm');
    }

    const c=tag(main,'article','','skiff-card');
    const hero=tag(c,'div','','skiff-hero');
    const left=tag(hero,'div','','skiff-hero-left');
    const titleRow=tag(left,'div','','skiff-title-line');
    tag(titleRow,'h3','性能体检','skiff-card-title');
    if(s.stats) {
        const risk=parseRisk(s.stats.score);
        const badge=tag(titleRow,'span','','skiff-pill '+risk.tone);
        badge.append(icon(risk.ico,13));
        tag(badge,'span',risk.label);
    }
    tag(left,'p',s.stats?'本次快照已完成，可按下方建议按需开启优化。':'按需扫描当前页面节点与渲染开销，默认不驻留后台。','skiff-card-sub');

    const actions=tag(hero,'div','','skiff-hero-actions');
    const scanBtn=button(actions,'开始体检',s.scan,'primary');
    scanBtn.prepend(icon('scan',14));
    const copyBtn=button(actions,'复制报告',s.copy);
    copyBtn.prepend(icon('copy',14));

    if(s.stats) {
        const a=s.stats;
        const grid=tag(c,'div','','skiff-metrics');
        const metrics=[
            ['DOM 节点',String(a.nodes),''],
            ['背景滤镜',String(a.filters),''],
            ['重模糊项',String(a.heavy),a.heavy?'超过 12px 模糊':''],
            ['超长文本与大图',String(a.largeText+a.images),(a.largeText||a.images)?`文本 ${a.largeText} · 大图 ${a.images}`:''],
        ];
        for(const [labelText,val,sub] of metrics) {
            const m=tag(grid,'div','','skiff-metric');
            tag(m,'div',val,'skiff-metric-val');
            tag(m,'div',labelText,'skiff-metric-label');
            if(sub) tag(m,'div',sub,'skiff-metric-sub');
        }
        const hasQuick=a.heavy||a.largeText||a.nodes>6000||a.images;
        if(hasQuick) {
            const quick=tag(c,'div','','skiff-quick-bar');
            if(a.heavy) button(quick,'限制重模糊',()=>s.set('blurGuard','cap'),'sm');
            if(a.largeText) button(quick,'折叠其他开场',()=>s.set('altGreetingsGuard',true),'sm');
            if(a.nodes>6000) button(quick,'减少动效',()=>s.set('reduceMotion',true),'sm');
            if(a.images) tag(quick,'span','检测到超清原图，建议压缩后再导入','skiff-card-sub');
        }
    }

    const log=card(main,'闪退黑匣子');
    const list=tag(log,'div','','skiff-list');
    switcher(list,s,'box','记录会话','最多保留 30 条，仅记录事件类别、时间与计数。');
    switcher(list,s,'spikes','记录 DOM 突增','需先开启会话记录，单批新增 ≥ 500 个节点时记数。');
}

function guards(main,s) {
    const activePlugins=(s.env?.plugins||[]).filter(p=>p.status!=='已禁用');
    if(activePlugins.length) {
        const banner=tag(main,'div','','skiff-banner');
        banner.append(icon('info',15));
        const body=tag(banner,'div','','skiff-banner-body');
        body.textContent='检测到同类优化扩展（'+activePlugins.map(p=>p.name).join('、')+'），重叠选项已在下方标注避让提示，可按需自行决定。';
    }
    const c=card(main,'渲染与触控');
    const list=tag(c,'div','','skiff-list');
    switcher(list,s,'blurGuard','重模糊降级','处理浮层中超过 12px 的背景模糊，保护聊天区与编辑器。',{off:'关闭',cap:'限制至 10px',disable:'禁用重模糊'});
    switcher(list,s,'iosTileWake','瓦片唤醒','大遮罩关闭后短暂提示聊天层重新合成，适合 iOS 白块。');
    switcher(list,s,'altGreetingsGuard','折叠其他开场','逐条展开多开场文本框并限制滚动传递，不改内容。');
    switcher(list,s,'preventZoom','防输入放大','触屏聚焦小字号输入框时临时调整至 16px。');
    switcher(list,s,'reduceMotion','低功耗动效','缩短按钮、抽屉图标与提示的过渡动画。');
}

const priority={normal:'常规',first:'优先检查',skip:'跳过检查'};
function manager(main,s,native) {
    const p=s.p;
    if(!native) {
        const swCard=card(main,'扩展管理');
        const list=tag(swCard,'div','','skiff-list');
        switcher(list,s,'groupsOn','分组与折叠','在管理扩展窗口附加独立分组视图。');
        switcher(list,s,'checks','选择性检查','仅查询只读版本接口，不会自动安装。');
    }
    if(!p.groupsOn&&!p.checks) return;

    const c=card(main,native?'分组与检查':'扩展列表');
    if(p.checks) {
        tag(c,'p','仅作用于下方操作，跳过优先于其他标记；宿主的全部检查不受影响。','skiff-card-sub');
        const bar=tag(c,'div','','skiff-row skiff-row-wrap');
        const act=tag(bar,'div','','skiff-row-actions');
        button(act,'仅检查优先组',()=>s.check(true),'primary sm');
        button(act,'跳过忽略组检查',()=>s.check(false),'sm');
        if(s.busy) button(act,'停止',s.cancel,'danger-ghost sm');
    }
    if(p.groupsOn) {
        const add=tag(c,'div','','skiff-row skiff-row-wrap');
        const field=input(add,'新分组名称');
        button(add,'创建',()=>{
            const name=label(field.value);
            if(!name||p.groups.some(g=>g.name===name)||p.groups.length>=64) return s.tell('名称无效、重复或已达 64 组');
            p.groups.push({name,policy:'normal',folded:false});
            s.save();
        },'sm');
    }

    const searchWrap=tag(c,'div','','skiff-search-wrap');
    searchWrap.append(icon('search',14));
    const search=input(searchWrap,'搜索扩展或分组',s.query);
    const area=tag(c,'div');
    search.oninput=()=>{s.query=search.value;draw();};

    function draw() {
        area.replaceChildren();
        if(!s.list.size) tag(area,'div','请打开宿主的管理扩展窗口以识别第三方扩展。','skiff-empty');
        const view=s.view();
        const choices=Object.fromEntries([['','未分组'],...view.groups.map(g=>[g.name,g.name])]);
        organize(s.list.keys(),view,s.query).forEach(({name,items,folded,policy},i)=>{
            const g=p.groups[i];
            const bar=tag(area,'div','','skiff-group-bar');
            const title=(name||'未分组')+' · '+items.length;
            if(name) {
                const foldBtn=tag(bar,'button','','skiff-group-toggle');
                foldBtn.type='button';
                foldBtn.append(icon(folded?'chevRight':'chevDown',14));
                tag(foldBtn,'span',title);
                foldBtn.onclick=()=>{g.folded=!folded;s.save();};
                const ops=tag(bar,'div','','skiff-row-actions');
                if(p.checks) choice(ops,'组检查策略',priority,policy,v=>{g.policy=v;s.save();});
                for(const d of [-1,1]) if(p.groups[i+d])
                    button(ops,d===1?'下移':'上移',()=>{p.groups.splice(i+d,0,...p.groups.splice(i,1));s.save();},'sm');
                button(ops,'解散',()=>{
                    p.groups.splice(i,1);
                    for(const e of p.entries) if(e.group===name) e.group='';
                    s.save();
                },'danger-ghost sm');
            } else {
                tag(bar,'span',title,'skiff-group-toggle');
            }
            if(!folded||s.query) for(const {id,policy:itemPolicy,effective} of items) {
                const r=tag(area,'div','','skiff-row skiff-row-wrap');
                const info=tag(r,'div','','skiff-row-info');
                tag(info,'div',id,'skiff-row-title');
                const sub=[p.checks?priority[effective]:'',s.results.get(id)].filter(Boolean).join(' · ');
                if(sub) tag(info,'div',sub,'skiff-row-desc');
                const ops=tag(r,'div','','skiff-row-actions');
                if(s.results.get(id)?.includes('原生面板')) {
                    const target=nativeTarget(id);
                    if(target) {
                        const action=target.querySelector('.btn_update');
                        if(action) button(ops,'打开原生更新操作',()=>action.click(),'sm');
                        button(ops,'定位原生操作',()=>{
                            target.scrollIntoView({block:'center',behavior:'instant'});
                            const control=target.querySelector('.btn_update,button,input');
                            control?.focus({preventScroll:true});
                            s.tell('已定位 '+id+'，请在原生面板检查或确认更新。');
                        },'sm');
                    }
                }
                function update(patch){assign(p,id,patch);s.save();}
                if(p.groupsOn) choice(ops,id+' 分组',choices,name,v=>update({group:v}));
                if(p.checks) choice(ops,id+' 检查策略',priority,itemPolicy,v=>update({policy:v}));
            }
        });
    }
    draw();
}

const modes={normal:'正常显示',3:'每 3 天',7:'每 7 天',30:'每 30 天',inbox:'仅收件箱',mute:'完全静音'};
function notices(main,s) {
    const c=card(main,'通知策略');
    const list=tag(c,'div','','skiff-list');
    switcher(list,s,'notices','更新提示频控','仅匹配已识别扩展的明确更新提示，关键词按顺序首次命中生效。');
    const rules=s.p.rules;
    rules.forEach((rule,i)=>{
        const r=tag(list,'div','','skiff-row skiff-row-wrap');
        tag(r,'div',rule.keyword,'skiff-row-info skiff-row-title');
        const ops=tag(r,'div','','skiff-row-actions');
        choice(ops,'策略',modes,rule.policy,v=>{rule.policy=v;s.save();});
        button(ops,'移除',()=>{rules.splice(i,1);s.save();},'danger-ghost sm');
    });
    const add=tag(list,'div','','skiff-row skiff-row-wrap');
    const key=input(add,'扩展名或关键词');
    button(add,'添加规则',()=>{
        const keyword=label(key.value);
        if(!keyword||rules.length>=128||rules.some(x=>x.keyword===keyword)) return s.tell('关键词无效、重复或已达上限');
        rules.push({keyword,policy:'normal'});
        s.save();
    },'sm');

    const box=tag(main,'article','','skiff-card');
    const head=tag(box,'div','','skiff-card-head');
    tag(head,'h3','更新收件箱','skiff-card-title');
    tag(head,'span',String(s.ledger.inbox.length),'skiff-pill neutral');
    if(!s.ledger.inbox.length) {
        tag(box,'div','暂无拦截的更新提示','skiff-empty');
    } else {
        const inboxList=tag(box,'div','','skiff-list');
        for(const item of s.ledger.inbox.slice().reverse()) {
            const r=tag(inboxList,'div','','skiff-row skiff-row-wrap');
            const info=tag(r,'div','','skiff-row-info');
            tag(info,'div',item.id,'skiff-row-title');
            tag(info,'div',new Date(item.at).toLocaleString(),'skiff-row-desc');
            button(r,'放行提示',()=>s.release(item.id),'sm');
        }
    }
}

function settings(main,s) {
    const c=card(main,'外观');
    const list=tag(c,'div','','skiff-list');
    const modeRow=tag(list,'div','','skiff-row skiff-row-wrap');
    tag(modeRow,'div','明暗模式','skiff-row-title');
    const seg=tag(modeRow,'div','','skiff-seg-inline');
    for(const [val,title] of Object.entries({auto:'跟随酒馆',light:'浅色',dark:'深色'})) {
        const b=tag(seg,'button',title,'skiff-seg-btn'+(s.p.mode===val?' is-active':''));
        b.type='button';
        b.onclick=()=>s.set('mode',val);
    }

    const toneRow=tag(list,'div','','skiff-row skiff-row-wrap');
    tag(toneRow,'div','主题强调色','skiff-row-title');
    const swatches=tag(toneRow,'div','','skiff-swatches');
    for(const [name,value] of Object.entries(palettes)) {
        const b=tag(swatches,'button','','skiff-swatch'+(s.p.color===value?' is-active':''));
        b.type='button';
        const dot=tag(b,'span','','skiff-swatch-dot');
        dot.style.background=value;
        tag(b,'span',name);
        b.onclick=()=>s.set('color',value);
    }
    const color=tag(swatches,'input','','skiff-color-input');
    color.type='color';
    color.value=s.p.color;
    color.setAttribute('aria-label','自定义颜色');
    color.onchange=()=>s.set('color',color.value);

    const plans=card(main,'优化配方','套用会重置功能开关，保留外观、分组与规则。');
    const presets=tag(plans,'div','','skiff-row-actions');
    for(const [key,name] of Object.entries({'diag-only':'仅诊断与管理',balanced:'日常轻护','ios-low-mem':'低内存 iOS'}))
        button(presets,name,()=>{Object.assign(s.p,recipe(key));s.save();},'sm');
    const field=tag(plans,'textarea','','skiff-textarea');
    field.placeholder='在此粘贴 JSON，导入将替换当前配方、分组与规则。';
    const io=tag(plans,'div','','skiff-quick-bar');
    button(io,'导出 JSON',()=>{field.value=serialize(s.p);field.select();},'sm');
    button(io,'导入并替换',()=>{
        try {s.p=parseRecipe(field.value);s.save();} catch {s.tell('配方格式或版本不正确');}
    },'primary sm');
}

export function panel(host,s,native=false) {
    const root=host.shadowRoot||host.attachShadow({mode:'open'});
    const prevScroll=root.querySelector('.skiff-main')?.scrollTop??0;
    const prevOpen=root.querySelector('details')?.open??false;
    root.replaceChildren();
    tag(root,'style',css);
    paint(root,s.p);

    if(native) {
        const shell=tag(root,'section','','skiff-native-shell');
        const details=tag(shell,'details');
        details.open=prevOpen;
        const sum=tag(details,'summary','','skiff-native-summary');
        tag(sum,'span','轻舟 · 分组与检查');
        tag(sum,'span','v0.1.0','skiff-ver');
        const main=tag(details,'div','','skiff-main');
        main.style.padding='10px 0 4px';
        manager(main,s,true);
        const footer=tag(details,'footer','','skiff-footer');
        footer.style.padding='8px 0 0';
        const status=tag(footer,'div','','skiff-status');
        tag(status,'span','','skiff-dot'+(s.busy?' is-busy':''));
        tag(status,'output',s.message||'运行中','skiff-output');
        return;
    }

    const backdrop=tag(root,'div','','skiff-backdrop');
    backdrop.onclick=e=>{if(e.target===backdrop) s.close?.();};

    const modal=tag(backdrop,'section','','skiff-modal');
    modal.setAttribute('role','dialog');
    modal.setAttribute('aria-modal','true');
    modal.setAttribute('aria-label','轻舟');

    const header=tag(modal,'header','','skiff-header');
    const brand=tag(header,'div','','skiff-brand');
    const mark=tag(brand,'div','','skiff-brand-mark');
    mark.append(icon('logo',18));
    const brandText=tag(brand,'div','','skiff-brand-text');
    const titleLine=tag(brandText,'div','','skiff-title-line');
    tag(titleLine,'h2','轻舟','skiff-title');
    tag(titleLine,'span','v0.1.0','skiff-ver');
    if(s.crash.length) {
        const cBadge=tag(titleLine,'span','','skiff-pill danger');
        cBadge.append(icon('alert',12));
        tag(cBadge,'span','疑似闪退');
    }
    const meta=formatEnvMeta(s.env);
    if(meta) tag(brandText,'div',meta,'skiff-meta');

    const closeBtn=tag(header,'button','','skiff-icon-btn');
    closeBtn.type='button';
    closeBtn.setAttribute('aria-label','关闭');
    closeBtn.append(icon('close',16));
    closeBtn.onclick=()=>s.close?.();

    const navWrap=tag(modal,'div','','skiff-nav-wrap');
    const nav=tag(navWrap,'nav','','skiff-nav');
    nav.setAttribute('role','tablist');
    const pages={体检:health,护航:guards,扩展:manager,通知:notices,配方:settings};
    for(const title of Object.keys(pages)) {
        const tab=tag(nav,'button',title,'skiff-tab'+(s.page===title?' is-active':''));
        tab.type='button';
        tab.setAttribute('role','tab');
        tab.setAttribute('aria-selected',String(s.page===title));
        tab.onclick=()=>{s.page=title;s.draw();};
    }

    const main=tag(modal,'main','','skiff-main');
    pages[s.page](main,s);
    if(prevScroll) main.scrollTop=prevScroll;

    const footer=tag(modal,'footer','','skiff-footer');
    const status=tag(footer,'div','','skiff-status');
    tag(status,'span','','skiff-dot'+(s.busy?' is-busy':''));
    tag(status,'output',s.message||'运行中','skiff-output');
    const stopBtn=button(footer,'安全模式',s.stop,'danger-ghost sm');
    stopBtn.prepend(icon('power',13));
}
