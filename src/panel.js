import {paint,palettes} from './theme.js';
import {assign,organize,nativeTarget} from './ext-manager.js';
import {label,recipe,parseRecipe,serialize} from './settings.js';
import {noticePolicy,SCRIPT_NOTICE_ID} from './update-notice-guard.js';
import {gitUrl} from './extension-admin.js';
import {builtinDrawers} from './builtin-drawers.js';
import {backupConfig,cleanSelectedConfig,formatConfigBytes,scanConfig} from './config-cleanup.js';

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
    up:['M12 18V6','M7 11l5-5 5 5'],
    down:['M12 6v12','M7 13l5 5 5-5'],
    trash:['M4 7h16','M10 11v6','M14 11v6','M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12','M9 7V4h6v3'],
    plus:['M12 5v14','M5 12h14'],
    layers:['M12 3l9 4.5-9 4.5-9-4.5L12 3z','M3 12l9 4.5 9-4.5','M3 16.5L12 21l9-4.5'],
    bell:['M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8','M10.3 21a2 2 0 0 0 3.4 0'],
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
    --card-sub-bg:rgba(15,23,42,.03);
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
    --input-shadow:inset 0 1px 2px rgba(15,23,42,.05);
    --backdrop:transparent;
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
    --card-sub-bg:rgba(255,255,255,.04);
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
    --input-shadow:inset 0 1px 2px rgba(0,0,0,.12);
    --backdrop:rgba(0,0,0,.18);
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
    position:fixed;inset-inline:0;top:var(--skiff-viewport-top,0px);
    height:var(--skiff-viewport-height,100dvh);z-index:2147483000;
    display:flex;align-items:center;justify-content:center;
    padding:0 20px;background:var(--backdrop);
}
.skiff-modal{
    width:min(620px,100%);height:min(640px,calc(100% - 24px));
    display:flex;flex-direction:column;overflow:hidden;
    border-radius:24px;background:var(--shell-bg);
    border:1px solid var(--shell-border);
    box-shadow:var(--card-hi),0 18px 52px rgba(15,23,42,.13),0 5px 16px rgba(15,23,42,.06);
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
.skiff-icon-btn.mini{
    width:26px;height:26px;min-height:26px;border-color:transparent;background:transparent;
}
.skiff-icon-btn:hover,.skiff-icon-btn:focus-visible{background:var(--btn-hover);color:var(--fg);outline:none}
.skiff-icon-btn.danger:hover{background:var(--danger-bg);color:var(--danger-fg)}
.skiff-nav-wrap{padding:0 16px 12px;flex-shrink:0}
.skiff-nav{
    display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px;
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
.skiff-tool-bar{
    display:flex;align-items:center;gap:7px;overflow-x:auto;
    padding:2px 0;flex-shrink:0;scrollbar-width:none;
}
.skiff-tool-bar::-webkit-scrollbar{display:none}
.skiff-tool-pill{
    appearance:none;border:1px solid var(--card-border);background:var(--card-bg);color:var(--fg-muted);
    font:inherit;font-size:12.5px;font-weight:550;padding:6px 12px;border-radius:999px;
    display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;flex-shrink:0;
    box-shadow:var(--card-hi);transition:background .15s ease,border-color .15s ease,color .15s ease;
}
.skiff-tool-pill:hover{color:var(--fg);border-color:var(--btn-border)}
.skiff-tool-pill.is-active{
    background:rgba(var(--accent),.13);border-color:rgba(var(--accent),.40);
    color:rgb(var(--accent));font-weight:600;
}
.skiff-main{
    flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;
    padding:0 16px 14px;display:flex;flex-direction:column;gap:12px;
}
.skiff-card{
    background:var(--card-bg);border:1px solid var(--card-border);
    border-radius:18px;box-shadow:var(--card-hi),var(--card-shadow);
    padding:14px 15px;flex-shrink:0;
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
.skiff-list{display:flex;flex-direction:column}
.skiff-row{
    display:flex;align-items:center;justify-content:space-between;gap:12px;
    padding:10px 0;border-bottom:1px solid var(--divider);
}
.skiff-row:first-child{padding-top:4px}
.skiff-row:last-child{padding-bottom:2px;border-bottom:0}
.skiff-row-wrap{flex-wrap:wrap}
.skiff-row-info{flex:1 1 140px;min-width:0}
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
.skiff-btn.soft-active{
    background:rgba(var(--accent),.14);border-color:rgba(var(--accent),.44);
    color:rgb(var(--accent));font-weight:600;
}
.skiff-btn:disabled{opacity:.5;cursor:not-allowed}
.skiff-btn.sm{min-height:28px;padding:3px 10px;font-size:12px}
.skiff-btn.danger-ghost{
    background:transparent;border-color:var(--danger-border);color:var(--danger-fg);
}
.skiff-btn.danger-ghost:hover{background:var(--danger-bg)}
.skiff-select,.skiff-input,.skiff-textarea{
    font:inherit;font-size:13.5px;color:var(--fg);
    background:var(--input-bg);border:1px solid var(--btn-border);box-shadow:var(--input-shadow);
    border-radius:13px;padding:6px 10px;min-height:34px;min-width:0;max-width:100%;
    accent-color:rgb(var(--accent));
}
.skiff-select{cursor:pointer}
.skiff-select.pill{
    font-weight:500;min-height:32px;padding:3px 9px;
    color:var(--fg-muted);max-width:104px;
}
.skiff-select.pill.is-active{
    background:rgba(var(--accent),.13);color:rgb(var(--accent));font-weight:600;
}
.skiff-select.pill:hover{background:var(--btn-hover);color:var(--fg)}
.skiff-select:focus,.skiff-input:focus,.skiff-textarea:focus,.skiff-color-input:focus{
    outline:none;border-color:rgb(var(--accent));
    box-shadow:var(--input-shadow),0 0 0 3px rgba(var(--accent),.16);
}
.skiff-input.grow{flex:1 1 130px;width:100%}
.skiff-toolbar{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.skiff-search-wrap{position:relative;flex:1 1 150px;min-width:0}
.skiff-search-wrap .skiff-ico{
    position:absolute;left:10px;top:50%;transform:translateY(-50%);
    color:var(--fg-faint);pointer-events:none;
}
.skiff-search-wrap .skiff-input{width:100%;padding-left:31px;min-height:34px}
.skiff-textarea{width:100%;min-height:88px;resize:vertical;margin-top:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13.5px}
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
    white-space:nowrap;flex-shrink:0;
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
    display:flex;align-items:flex-start;gap:8px;flex-shrink:0;
    padding:10px 13px;border-radius:14px;font-size:12.5px;line-height:1.45;
    background:var(--warn-bg);color:var(--warn-fg);
}
.skiff-pending-extension{margin:0 14px 8px;flex-shrink:0}
.skiff-pending-extension[hidden]{display:none}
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
.skiff-detail{
    margin-top:12px;border-radius:14px;background:var(--card-sub-bg);
    border:1px solid var(--divider);overflow:hidden;
}
.skiff-detail-sum{
    cursor:pointer;list-style:none;padding:9px 12px;
    display:flex;align-items:center;justify-content:space-between;gap:8px;
    font-size:12.5px;font-weight:600;color:var(--fg);user-select:none;
}
.skiff-detail-sum::-webkit-details-marker{display:none}
.skiff-detail-body{
    padding:2px 12px 12px;border-top:1px solid var(--divider);
    display:flex;flex-direction:column;gap:10px;
}
.skiff-detail-sec{display:flex;flex-direction:column;gap:5px;padding-top:8px}
.skiff-detail-heading{font-size:11.5px;font-weight:650;color:var(--fg-muted);letter-spacing:.02em}
.skiff-bar-item{display:flex;flex-direction:column;gap:3px}
.skiff-bar-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px}
.skiff-bar-name{color:var(--fg);font-weight:500;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.skiff-bar-num{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;color:var(--fg-muted);flex-shrink:0}
.skiff-bar-track{height:5px;border-radius:999px;background:var(--track-bg);overflow:hidden}
.skiff-bar-fill{height:100%;border-radius:999px;background:rgba(var(--accent),.65)}
.skiff-kv-row{
    display:flex;align-items:center;justify-content:space-between;gap:8px;
    font-size:12px;padding:4px 0;border-bottom:1px dashed var(--divider);
}
.skiff-kv-row:last-child{border-bottom:0}
.skiff-code{
    font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;
    color:var(--fg);word-break:break-all;
}
.skiff-quick-bar{
    display:flex;align-items:center;gap:8px;flex-wrap:wrap;
    margin-top:12px;padding-top:11px;border-top:1px solid var(--divider);
}
.skiff-group-card{
    margin-top:10px;border-radius:14px;background:var(--card-sub-bg);
    border:1px solid var(--divider);overflow:hidden;
}
.skiff-group-head{
    display:flex;align-items:center;justify-content:space-between;gap:6px;
    padding:8px 10px;background:var(--track-bg);
}
.skiff-group-head .skiff-row-actions{gap:3px;flex-wrap:nowrap}
.skiff-group-toggle{
    appearance:none;border:0;background:transparent;color:var(--fg);
    font:inherit;font-size:13px;font-weight:650;padding:2px 0;
    display:inline-flex;align-items:center;gap:5px;cursor:pointer;min-width:0;white-space:nowrap;
}
.skiff-group-items{padding:0 10px}
.skiff-ext-row{
    display:flex;align-items:center;justify-content:space-between;gap:8px;
    padding:8px 0;border-bottom:1px solid var(--divider);
}
.skiff-ext-row:last-child{border-bottom:0}
.skiff-ext-row.is-selectable{cursor:pointer;padding-left:2px;padding-right:2px}
.skiff-ext-row.is-selected{background:rgba(var(--accent),.08);margin:0 -10px;padding-left:12px;padding-right:12px}
.skiff-check-circle{
    width:18px;height:18px;border-radius:999px;flex-shrink:0;
    border:1.5px solid var(--switch-off);display:inline-flex;align-items:center;justify-content:center;
    color:transparent;transition:background .14s ease,border-color .14s ease;
}
.skiff-check-circle.is-on{background:rgb(var(--accent));border-color:rgb(var(--accent));color:rgb(var(--on))}
.skiff-batch-bar{
    margin-top:10px;padding:10px 12px;border-radius:14px;
    background:rgba(var(--accent),.09);border:1px solid rgba(var(--accent),.24);
    display:flex;flex-direction:column;gap:8px;
}
.skiff-batch-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.skiff-batch-chips{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.skiff-chip{
    appearance:none;border:1px solid var(--btn-border);background:var(--card-bg);color:var(--fg);
    font:inherit;font-size:12px;font-weight:550;padding:4px 10px;border-radius:999px;cursor:pointer;
}
.skiff-chip:hover{border-color:rgb(var(--accent));color:rgb(var(--accent))}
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
    width:34px;height:34px;padding:2px;border-radius:13px;
    border:1px solid var(--btn-border);background:var(--input-bg);box-shadow:var(--input-shadow);cursor:pointer;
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
    .skiff-btn{min-height:36px}
    .skiff-btn.sm{min-height:30px}
    .skiff-icon-btn{width:34px;height:34px;min-height:34px}
    .skiff-icon-btn.mini{width:28px;height:28px;min-height:28px}
}
@media (max-width:639px){
    .skiff-backdrop{padding-inline:12px}
    .skiff-modal{width:100%;border-radius:22px}
    .skiff-header{padding:12px 14px 8px}
    .skiff-nav-wrap{padding:0 14px 10px}
    .skiff-main{padding:0 14px 12px}
    .skiff-footer{padding:9px 14px}
    .skiff-card{padding:12px 13px;border-radius:16px}
    .skiff-tab{font-size:13px}
}
@media (max-width:360px){
    .skiff-metrics{gap:7px}
    .skiff-metric{padding:9px 10px}
    .skiff-metric-val{font-size:18px}
    .skiff-tab{font-size:12px;padding:5px 2px}
}
.skiff-modal :is(input,textarea,select){font-size:13.5px}
@media (pointer:coarse), (max-width:639px){
    .skiff-modal :is(input,textarea,select){font-size:16px!important;min-height:40px!important}
    .skiff-modal .skiff-textarea{height:88px}
}
:host([data-skiff-compact]) .skiff-backdrop{padding-inline:8px}
:host([data-skiff-compact]) .skiff-modal{border-radius:18px}
:host([data-skiff-compact]) .skiff-header{padding:8px 14px 6px}
:host([data-skiff-compact]) .skiff-nav-wrap{padding:0 14px 8px}
:host([data-skiff-compact]) .skiff-main{padding:0 14px 8px;gap:8px}
:host([data-skiff-compact]) .skiff-footer{padding:7px 14px}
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

function choice(p,name,options,current,change,cls='') {
    const s=tag(p,'select','','skiff-select'+(cls?' '+cls:''));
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

function renderHealthDetails(parent,stats,s) {
    const d=stats.detail;
    if(!d) return;
    const details=tag(parent,'details','','skiff-detail');
    details.open=!!s.detailOpen;
    details.ontoggle=()=>{s.detailOpen=details.open;};
    const sum=tag(details,'summary','','skiff-detail-sum');
    const sumLeft=tag(sum,'span','','skiff-title-line');
    sumLeft.append(icon('layers',14));
    tag(sumLeft,'span','查看体检明细');
    tag(sum,'span',`扫描 ${d.scanMs}ms · 隐藏 ${d.hiddenNodes}`,'skiff-pill neutral');

    const body=tag(details,'div','','skiff-detail-body');

    if(d.regions?.length) {
        const sec=tag(body,'div','','skiff-detail-sec');
        tag(sec,'div','页面元素主要集中在哪里','skiff-detail-heading');
        for(const r of d.regions) {
            const item=tag(sec,'div','','skiff-bar-item');
            const head=tag(item,'div','','skiff-bar-head');
            tag(head,'span',r.label,'skiff-bar-name');
            tag(head,'span',`${r.nodes} 项 · ${r.pct}%`,'skiff-bar-num');
            const track=tag(item,'div','','skiff-bar-track');
            const fill=tag(track,'div','','skiff-bar-fill');
            fill.style.width=Math.max(4,Math.min(100,r.pct))+'%';
        }
    }

    if(d.topPanels?.length) {
        const sec=tag(body,'div','','skiff-detail-sec');
        tag(sec,'div','较重的扩展与设置子面板','skiff-detail-heading');
        for(const tp of d.topPanels) {
            const kv=tag(sec,'div','','skiff-kv-row');
            tag(kv,'span',tp.label,'skiff-bar-name');
            tag(kv,'span',`${tp.nodes} 项 (${tp.pct}%)`,'skiff-bar-num');
        }
    }

    if(d.heavyItems?.length||d.filterHotspots?.length) {
        const sec=tag(body,'div','','skiff-detail-sec');
        tag(sec,'div','重度毛玻璃来源（模糊越强越耗显卡）','skiff-detail-heading');
        for(const h of d.heavyItems||[]) {
            const kv=tag(sec,'div','','skiff-kv-row');
            tag(kv,'span',h.count>1?`${h.label} × ${h.count}`:h.label,'skiff-bar-name');
            tag(kv,'span',`${h.blurPx}px · ${h.visible?'可见':'隐藏'}`,'skiff-pill danger');
        }
        for(const f of (d.filterHotspots||[]).slice(0,4)) {
            const kv=tag(sec,'div','','skiff-kv-row');
            tag(kv,'span',f.label,'skiff-bar-name');
            tag(kv,'span',`×${f.count} · 最高 ${f.maxBlur}px`,'skiff-bar-num');
        }
    }

    if(d.largeTextItems?.length||d.imageItems?.length) {
        const sec=tag(body,'div','','skiff-detail-sec');
        tag(sec,'div','超长编辑框与超清原图','skiff-detail-heading');
        for(const t of d.largeTextItems||[]) {
            const kv=tag(sec,'div','','skiff-kv-row');
            tag(kv,'span',t.label,'skiff-bar-name');
            tag(kv,'span',`约 ${t.chars} 字`,'skiff-pill warn');
        }
        for(const img of d.imageItems||[]) {
            const kv=tag(sec,'div','','skiff-kv-row');
            tag(kv,'span',img.label,'skiff-bar-name');
            tag(kv,'span',`${img.natural} → ${img.displayWidth}px`,'skiff-pill warn');
        }
    }

    const evs=s.events?.()||[];
    const longTasks=evs.filter(e=>e.type==='long');
    const spikes=evs.filter(e=>e.type==='growth');
    const latSec=tag(body,'div','','skiff-detail-sec');
    tag(latSec,'div','流畅度与渲染开销','skiff-detail-heading');
    const rows=[
        ['运行中动画 / 高开销图层',`${d.animated} 动画 · ${d.willChange} 图层`],
        ['主线程卡顿（>100ms）',longTasks.length?`${longTasks.length} 次 · 最长 ${Math.max(...longTasks.map(e=>e.value||0))}ms`:(s.p.box?'本次暂无':'开启黑匣子后记录')],
        ['页面元素突增（≥500）',spikes.length?`${spikes.length} 次 · 最高 +${Math.max(...spikes.map(e=>e.value||0))}`:(s.p.spikes?'本次暂无':'开启突增监控后记录')],
    ];
    for(const [k,v] of rows) {
        const kv=tag(latSec,'div','','skiff-kv-row');
        tag(kv,'span',k,'skiff-bar-name');
        tag(kv,'span',v,'skiff-bar-num');
    }

    const foot=tag(body,'div','','skiff-quick-bar');
    foot.style.marginTop='4px';
    foot.style.paddingTop='8px';
    const inlineCopy=button(foot,'复制完整诊断报告',s.copy,'sm');
    inlineCopy.prepend(icon('copy',13));
    tag(foot,'span','已脱敏，可直接发给 AI 辅助排查','skiff-card-sub');
}

function quickToggle(parent,labelText,active,onToggle) {
    const b=button(parent,active?'已开启 · '+labelText:labelText,onToggle,active?'soft-active sm':'sm');
    b.setAttribute('aria-pressed',String(!!active));
    if(active) b.prepend(icon('check',13));
    return b;
}

function health(main,s) {
    if(s.crash.length) {
        const alert=tag(main,'div','','skiff-banner danger');
        alert.append(icon('alert',16));
        const body=tag(alert,'div','','skiff-banner-body');
        tag(body,'div','检测到上次会话异常中断','skiff-row-title');
        tag(body,'div','最后 15 秒记录 · '+s.crash.map(e=>e.type+(e.value?' '+e.value:'')).join(' / '),'skiff-row-desc');
        button(alert,'复制诊断报告',s.copy,'sm');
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
    tag(left,'p',s.stats?'体检已完成，可展开下方明细查看具体占用，或复制脱敏报告发给 AI 辅助排查。':'按需扫描当前页面节点占用、重模糊与渲染开销，不驻留后台。','skiff-card-sub');

    const actions=tag(hero,'div','','skiff-hero-actions');
    const scanBtn=button(actions,'开始体检',s.scan,'primary');
    scanBtn.prepend(icon('scan',14));
    const copyBtn=button(actions,'复制诊断报告',s.copy);
    copyBtn.prepend(icon('copy',14));

    if(s.stats) {
        const a=s.stats;
        const grid=tag(c,'div','','skiff-metrics');
        const metrics=[
            ['DOM 节点',String(a.nodes),a.detail?.regions?.[0]?`最高 ${a.detail.regions[0].label} ${a.detail.regions[0].pct}%`:''],
            ['背景滤镜',String(a.filters),a.detail?.filterHotspots?.[0]?`最多 ${a.detail.filterHotspots[0].label}`:''],
            ['重模糊项',String(a.heavy),a.heavy?'超过 12px 高斯模糊':''],
            ['超长文本与大图',String(a.largeText+a.images),(a.largeText||a.images)?`文本 ${a.largeText} · 大图 ${a.images}`:''],
        ];
        for(const [labelText,val,sub] of metrics) {
            const m=tag(grid,'div','','skiff-metric');
            tag(m,'div',val,'skiff-metric-val');
            tag(m,'div',labelText,'skiff-metric-label');
            if(sub) tag(m,'div',sub,'skiff-metric-sub');
        }
        renderHealthDetails(c,a,s);
        const hasQuick=a.heavy||a.largeText||a.nodes>6000||a.images;
        if(hasQuick) {
            const quick=tag(c,'div','','skiff-quick-bar');
            if(a.heavy) {
                const on=s.p.blurGuard!=='off';
                quickToggle(quick,'限制重模糊',on,()=>s.set('blurGuard',on?'off':'cap',on?'已关闭「限制重模糊」':'已开启「限制重模糊」'));
            }
            if(a.largeText) {
                const on=!!s.p.altGreetingsGuard;
                quickToggle(quick,'开场白按需折叠',on,()=>s.set('altGreetingsGuard',!on,on?'已关闭「开场白按需折叠」':'已开启「开场白按需折叠」'));
            }
            if(a.nodes>6000) {
                const on=!!s.p.reduceMotion;
                quickToggle(quick,'精简界面动效',on,()=>s.set('reduceMotion',!on,on?'已关闭「精简界面动效」':'已开启「精简界面动效」'));
            }
            if(a.images) tag(quick,'span','检测到超清原图，建议压缩后再导入','skiff-card-sub');
        }
    }

    const log=card(main,'闪退黑匣子');
    const list=tag(log,'div','','skiff-list');
    switcher(list,s,'box','异常会话记录','本地环形留存最近 30 条关键事件与长任务，用于排查闪退原因。');
    switcher(list,s,'spikes','页面突增监控','需先开启会话记录；单次批量新增 ≥ 500 个节点时记录峰值。');
}

function optimizeTab(main,s) {
    const activePlugins=(s.env?.plugins||[]).filter(p=>p.status!=='已禁用');
    if(activePlugins.length) {
        const banner=tag(main,'div','','skiff-banner');
        banner.append(icon('info',15));
        const body=tag(banner,'div','','skiff-banner-body');
        body.textContent='检测到同类优化扩展（'+activePlugins.map(p=>p.name).join('、')+'），重叠选项已在下方标注避让提示，可按需自行决定。';
    }
    const c=card(main,'默认性能优化','面向渲染、触控与长会话的独立开关，全部按需启用。');
    const list=tag(c,'div','','skiff-list');
    switcher(list,s,'blurGuard','重度毛玻璃降级','限制浮层中超过 12px 的高斯模糊，减轻 GPU 合成压力，不影响聊天区与编辑器。',{off:'关闭',cap:'限制至 10px',disable:'禁用重模糊'});
    switcher(list,s,'iosTileWake','防白屏重绘','大型弹窗关闭后触发轻量化画面重绘，缓解 iOS 滚动或切屏后聊天区出现空白块。');
    switcher(list,s,'altGreetingsGuard','开场白按需折叠','多开场白编辑区默认逐条收起并隔离滚动，减少长文本卡顿，不改动原文。');
    switcher(list,s,'preventZoom','输入防自动放大','触屏聚焦小字号输入框时临时补齐至 16px，避免 iOS 自动缩放页面。');
    switcher(list,s,'reduceMotion','精简界面动效','缩短按钮、抽屉与提示条的过渡动画时长，提升低电量或长会话响应速度。');
    const stash=card(main,'酒馆内置扩展');
    switcher(stash,s,'builtinStash','内置扩展收纳','仅折叠宿主左列的已知内置抽屉，保留内部控件和功能。');
    if(s.p.builtinStash) {
        const list=tag(stash,'div','','skiff-quick-bar');
        for(const [id,[name]] of Object.entries(builtinDrawers)) {
            const kept=s.p.builtinKeep.includes(id);
            const item=button(list,name+(kept?' · 留在外面':''),()=>{
                const next=kept?s.p.builtinKeep.filter(k=>k!==id):[...s.p.builtinKeep,id];
                s.set('builtinKeep',next);
            },kept?'soft-active sm':'sm');
            item.setAttribute('aria-pressed',String(kept));
            item.setAttribute('aria-label','留在外面：'+name);
        }
    }
    const editor=card(main,'移动端长文本');
    switcher(editor,s,'mobileEditor','长文本编辑增强','触屏或窄屏编辑预设、世界书和角色卡时提供选区工具。');
    if(s.p.mobileEditor) {
        switcher(editor,s,'editorMode','编辑空间','可用酒馆原生展开图标进入放大编辑。',{fold:'自动折叠头部',focus:'保留头部'});
        for(const [key,title] of [['editorAllow','白名单 CSS 选择器'],['editorDeny','黑名单 CSS 选择器']]) {
            const r=tag(editor,'div','','skiff-row');
            const field=tag(r,'input','','skiff-input');
            field.placeholder=title;
            field.setAttribute('aria-label',title);
            field.maxLength=500;
            field.value=s.p[key];
            button(r,'应用',()=>{
                const value=field.value.trim();
                try { if(value) document.querySelector(value); }
                catch { s.tell('CSS 选择器格式无效'); return; }
                s.set(key,value);
            });
        }
    }

}

const priority={normal:'常规',first:'优先检查',skip:'跳过检查'};
function manager(main,s,native) {
    const p=s.p;
    if(!native) {
        const swCard=card(main,'扩展分组与检查');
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

    const toolbar=tag(c,'div','','skiff-toolbar');
    toolbar.style.marginTop='8px';
    const searchWrap=tag(toolbar,'div','','skiff-search-wrap');
    searchWrap.append(icon('search',14));
    const search=input(searchWrap,'搜索扩展或分组',s.query);
    if(p.groupsOn) {
        const batchBtn=button(toolbar,s.batchMode?`已选 ${s.selected.size} 项`:'批量分组',()=>{
            s.batchMode=!s.batchMode;
            if(!s.batchMode) s.selected.clear();
            s.draw();
        },s.batchMode?'soft-active sm':'sm');
        if(!s.batchMode) batchBtn.prepend(icon('layers',13));
        const addToggle=button(toolbar,'新建分组',()=>{
            s.addingGroup=!s.addingGroup;
            s.draw();
        },s.addingGroup?'soft-active sm':'sm');
        addToggle.prepend(icon('plus',13));
    }

    if(p.groupsOn&&s.addingGroup) {
        const add=tag(c,'div','','skiff-row skiff-row-wrap');
        add.style.marginTop='6px';
        const field=input(add,'输入新分组名称');
        button(add,'创建',()=>{
            const name=label(field.value);
            if(!name||p.groups.some(g=>g.name===name)||p.groups.length>=64) return s.tell('名称无效、重复或已达 64 组');
            p.groups.push({name,policy:'normal',folded:false});
            s.addingGroup=false;
            s.save(`已创建分组「${name}」`);
        },'primary sm');
    }

    const area=tag(c,'div');
    search.oninput=()=>{s.query=search.value;draw();};

    function draw() {
        area.replaceChildren();
        const view=s.view();
        const buckets=organize(s.list.keys(),view,s.query);
        const visibleIds=buckets.flatMap(b=>b.items.map(x=>x.id));

        if(p.groupsOn&&s.batchMode) {
            const batch=tag(area,'div','','skiff-batch-bar');
            const top=tag(batch,'div','','skiff-batch-top');
            tag(top,'span',`批量归组 · 已选 ${s.selected.size} / ${visibleIds.length} 项`,'skiff-row-title');
            const topOps=tag(top,'div','','skiff-row-actions');
            button(topOps,s.selected.size===visibleIds.length&&visibleIds.length?'取消全选':'全选当前',()=>{
                if(s.selected.size===visibleIds.length) s.selected.clear();
                else for(const id of visibleIds) s.selected.add(id);
                s.draw();
            },'sm');
            button(topOps,'完成',()=>{s.batchMode=false;s.selected.clear();s.draw();},'primary sm');

            const chips=tag(batch,'div','','skiff-batch-chips');
            tag(chips,'span','一键移入：','skiff-row-desc');
            const targetsList=[...view.groups.map(g=>[g.name,g.name]),['','未分组']];
            for(const [val,title] of targetsList) {
                const chip=tag(chips,'button',title,'skiff-chip');
                chip.type='button';
                chip.onclick=()=>{
                    if(!s.selected.size) return s.tell('请先点选要归组的扩展');
                    for(const id of s.selected) assign(p,id,{group:val});
                    const moved=s.selected.size;
                    s.selected.clear();
                    s.save(`已将 ${moved} 项移入「${title}」`);
                };
            }
        }

        if(!s.list.size) tag(area,'div','请打开宿主的管理扩展窗口以识别第三方扩展。','skiff-empty');
        const choices=Object.fromEntries([['','未分组'],...view.groups.map(g=>[g.name,g.name])]);

        buckets.forEach(({name,items,folded,policy},i)=>{
            const g=p.groups[i];
            const gCard=tag(area,'div','','skiff-group-card');
            const head=tag(gCard,'div','','skiff-group-head');
            if(name) {
                const foldBtn=tag(head,'button','','skiff-group-toggle');
                foldBtn.type='button';
                foldBtn.append(icon(folded?'chevRight':'chevDown',14));
                tag(foldBtn,'span',name);
                tag(foldBtn,'span',String(items.length),'skiff-pill neutral');
                foldBtn.onclick=()=>{g.folded=!folded;s.save();};

                const ops=tag(head,'div','','skiff-row-actions');
                if(p.checks) choice(ops,'组检查策略',priority,policy,v=>{g.policy=v;s.save();},'pill');
                if(p.groups[i-1]) {
                    const upBtn=tag(ops,'button','','skiff-icon-btn mini');
                    upBtn.type='button';upBtn.setAttribute('aria-label','上移');upBtn.title='上移';
                    upBtn.append(icon('up',13));
                    upBtn.onclick=()=>{p.groups.splice(i-1,0,...p.groups.splice(i,1));s.save();};
                }
                if(p.groups[i+1]) {
                    const dnBtn=tag(ops,'button','','skiff-icon-btn mini');
                    dnBtn.type='button';dnBtn.setAttribute('aria-label','下移');dnBtn.title='下移';
                    dnBtn.append(icon('down',13));
                    dnBtn.onclick=()=>{p.groups.splice(i+1,0,...p.groups.splice(i,1));s.save();};
                }
                const delBtn=tag(ops,'button','','skiff-icon-btn mini danger');
                delBtn.type='button';delBtn.setAttribute('aria-label','解散');delBtn.title='解散分组';
                delBtn.append(icon('trash',13));
                delBtn.onclick=()=>{
                    p.groups.splice(i,1);
                    for(const e of p.entries) if(e.group===name) e.group='';
                    s.save(`已解散分组「${name}」`);
                };
            } else {
                const labelWrap=tag(head,'span','','skiff-group-toggle');
                tag(labelWrap,'span','未分组');
                tag(labelWrap,'span',String(items.length),'skiff-pill neutral');
            }

            if((!folded||s.query)&&items.length) {
                const listBox=tag(gCard,'div','','skiff-group-items');
                for(const {id,policy:itemPolicy,effective} of items) {
                    const isSel=s.batchMode&&s.selected.has(id);
                    const r=tag(listBox,'div','','skiff-ext-row'+(s.batchMode?' is-selectable':'')+(isSel?' is-selected':''));
                    if(s.batchMode) {
                        const circle=tag(r,'span','','skiff-check-circle'+(isSel?' is-on':''));
                        circle.append(icon('check',12));
                        r.onclick=()=>{
                            if(s.selected.has(id)) s.selected.delete(id);
                            else s.selected.add(id);
                            s.draw();
                        };
                    }
                    const info=tag(r,'div','','skiff-row-info');
                    tag(info,'div',id,'skiff-row-title');
                    const sub=[p.checks?priority[effective]:'',s.results.get(id)].filter(Boolean).join(' · ');
                    if(sub) tag(info,'div',sub,'skiff-row-desc');

                    if(!s.batchMode) {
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
                        if(p.groupsOn) choice(ops,id+' 分组',choices,name,v=>update({group:v}),'pill');
                        if(p.checks) choice(ops,id+' 检查策略',priority,itemPolicy,v=>update({policy:v}),'pill');
                    }
                }
            }
        });
    }
    draw();
}

const modes={normal:'正常显示',3:'每 3 天',7:'每 7 天',30:'每 30 天',inbox:'仅收件箱',mute:'完全静音'};
function setNoticePolicy(s,keyword,policy) {
    const idx=s.p.rules.findIndex(r=>r.keyword.toLowerCase()===keyword.toLowerCase());
    const inherited=noticePolicy(keyword,s.p.rules.filter((_,i)=>i!==idx));
    if(policy==='normal' && inherited==='normal') {
        if(idx>=0) s.p.rules.splice(idx,1);
    } else if(idx>=0) {
        s.p.rules[idx].policy=policy;
    } else if(s.p.rules.length<128) {
        s.p.rules.push({keyword,policy});
    } else {
        s.tell('通知规则已达上限');
        return;
    }
    s.save(`${keyword}：${modes[policy]}`);
}

function notices(main,s) {
    const c=card(main,'更新通知拦截');
    const swList=tag(c,'div','','skiff-list');
    switcher(swList,s,'notices','启用更新通知频控','直接为已安装扩展或酒馆助手脚本选择提示频率，错误与授权弹窗始终放行。');

    const toolbar=tag(c,'div','','skiff-toolbar');
    toolbar.style.marginTop='8px';
    const searchWrap=tag(toolbar,'div','','skiff-search-wrap');
    searchWrap.append(icon('search',14));
    const search=input(searchWrap,'筛选扩展或脚本',s.noticeQuery||'');

    const area=tag(c,'div');
    search.oninput=()=>{s.noticeQuery=search.value;drawList();};

    function drawList() {
        area.replaceChildren();
        const items=[
            {id:SCRIPT_NOTICE_ID,desc:'拦截酒馆助手及内置/全局脚本的更新提示'},
            ...[...s.list.keys()].map(id=>({id,desc:''})),
        ];
        const seen=new Set(items.map(x=>x.id.toLowerCase()));
        for(const r of s.p.rules) {
            if(!seen.has(r.keyword.toLowerCase())) {
                items.push({id:r.keyword,desc:'已保存规则'});
                seen.add(r.keyword.toLowerCase());
            }
        }
        const q=(s.noticeQuery||'').trim().toLowerCase();
        const filtered=items.filter(x=>!q||x.id.toLowerCase().includes(q)||x.desc.toLowerCase().includes(q));
        if(!filtered.length) {
            tag(area,'div','没有匹配的扩展或脚本','skiff-empty');
            return;
        }
        const list=tag(area,'div','','skiff-list');
        list.style.marginTop='6px';
        for(const item of filtered) {
            const current=noticePolicy(item.id,s.p.rules);
            const r=tag(list,'div','','skiff-row');
            const info=tag(r,'div','','skiff-row-info');
            tag(info,'div',item.id,'skiff-row-title');
            if(item.desc) tag(info,'div',item.desc,'skiff-row-desc');
            choice(r,item.id+' 通知策略',modes,current,v=>setNoticePolicy(s,item.id,v),current!=='normal'?'pill is-active':'pill');
        }
    }
    drawList();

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

function configCleanup(main,s) {
    const box=card(main,'配置清理','逐项检查疑似残留。删除前可保存所选配置的本地备份。');
    const filters=tag(box,'div','','skiff-toolbar');
    const search=input(filters,'搜索配置键');
    const filter=tag(filters,'label','','skiff-row-actions');
    const residual=tag(filter,'input');
    residual.type='checkbox';
    tag(filter,'span','仅看疑似残留');
    const scan=button(filters,'重新扫描',rescan,'sm');
    const summary=tag(box,'p','','skiff-card-sub');
    summary.setAttribute('role','status');
    const actions=tag(box,'div','','skiff-quick-bar');
    const exportButton=button(actions,'导出所选备份 JSON',download,'sm');
    const deleteButton=button(actions,'清理所选（0 项）',confirm,'danger-ghost sm');
    const confirmation=tag(box,'div');
    const list=tag(box,'div','','skiff-list');
    const selection=new Set();
    let snapshot,busy=false;
    const labels={core:'核心保护',installed:'使用中',residual:'高置信疑似残留',unknown:'未识别键名'};

    function rescan() {
        selection.clear();
        confirmation.replaceChildren();
        try {
            const {ctx,installed,removed}=s.configContext();
            snapshot=scanConfig(ctx,installed,removed);
        } catch {
            snapshot={reason:'无法读取宿主配置。请稍后重新扫描。',rows:[]};
        }
        summary.textContent=snapshot.reason||`共 ${snapshot.rows.length} 项配置。未识别键名可能是仍在使用的扩展别名。`;
        renderRows();
    }

    function updateActions() {
        deleteButton.textContent=`清理所选（${selection.size} 项）`;
        exportButton.disabled=deleteButton.disabled=busy || !selection.size || !!snapshot.reason;
        scan.disabled=busy;
    }

    function renderRows() {
        list.replaceChildren();
        const query=search.value.trim().toLowerCase();
        const rows=snapshot.rows.filter(row=>(!residual.checked||row.kind==='residual')&&row.key.toLowerCase().includes(query));
        if(!rows.length) tag(list,'div','没有匹配的配置键','skiff-empty');
        const sections=new Map();
        const captions={residual:'高置信疑似残留',unknown:'未识别键名（可能为在用插件的别名）',protected:'受保护'};
        for(const {key,bytes,kind,selectable} of rows) {
            const category=kind==='core'||kind==='installed'?'protected':kind;
            if(!sections.has(category)) {
                const section=tag(list,'section');
                tag(section,'h4',captions[category],'skiff-row-title');
                sections.set(category,section);
            }
            const row=tag(sections.get(category),'label','','skiff-row');
            const checkbox=tag(row,'input');
            checkbox.type='checkbox';
            checkbox.checked=selection.has(key);
            checkbox.disabled=busy||!selectable;
            checkbox.setAttribute('aria-label','勾选配置 '+key);
            checkbox.onchange=()=>{
                if(checkbox.checked) selection.add(key);
                else selection.delete(key);
                confirmation.replaceChildren();
                updateActions();
            };
            const info=tag(row,'div','','skiff-row-info');
            tag(info,'div',key,'skiff-row-title');
            tag(info,'div',formatConfigBytes(bytes),'skiff-row-desc');
            tag(row,'span',labels[kind]+((kind==='residual'||kind==='unknown')&&!selectable?' · 只读':''),'skiff-pill '+(kind==='residual'?'warn':'neutral'));
        }
        updateActions();
    }

    function download() {
        try {
            const {ctx,installed}=s.configContext();
            const json=backupConfig(ctx,installed,selection,snapshot.source);
            const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
            const link=tag(box,'a');
            link.href=url;
            link.download='skiff-config-backup.json';
            try {link.click();}
            finally {link.remove();s.releaseBackupUrl(url);}
            s.tell(`已下载 ${selection.size} 项配置备份`);
        } catch {
            s.tell('无法导出所选配置，请重新扫描后重试。');
        }
    }

    function confirm() {
        if(!selection.size||busy||snapshot.reason) return;
        const keys=[...selection];
        confirmation.replaceChildren();
        const list=tag(confirmation,'div','','skiff-banner danger');
        const text=tag(list,'div','','skiff-banner-body');
        tag(text,'div',`确认删除 ${keys.length} 项配置？`,'skiff-row-title');
        tag(text,'p',keys.join('、'),'skiff-card-sub');
        tag(text,'p','如需保留，请先导出所选备份。','skiff-card-sub');
        const controls=tag(list,'div','','skiff-row-actions');
        button(controls,'取消',()=>confirmation.replaceChildren(),'sm');
        button(controls,'确认清理',()=>remove(keys),'danger-ghost sm');
    }

    async function remove(keys) {
        if(busy) return;
        busy=true;
        confirmation.replaceChildren();
        renderRows();
        try {
            const {ctx,installed}=s.configContext();
            const {count,bytes}=await cleanSelectedConfig(ctx,installed,keys,snapshot.source);
            if(box.isConnected) s.tell(`已清理 ${count} 项，预计释放 ${formatConfigBytes(bytes)}，已请求宿主保存`);
        } catch {
            if(box.isConnected) s.tell('配置已变更、受保护或保存失败，请重新扫描核对。');
        } finally {
            busy=false;
            if(box.isConnected) rescan();
        }
    }

    search.oninput=renderRows;
    residual.onchange=renderRows;
    rescan();
}

function extensionAdminTab(main,s) {
    const admin=s.extensionAdmin;
    const box=card(main,'扩展批量管理','仅管理第三方扩展目录。删除与重装完成后，可手动统一刷新。');
    switcher(box,s,'repairPrompt','更新失败时显示重装入口','只在可识别的原生更新失败弹窗中显示按钮。');
    const toolbar=tag(box,'div','','skiff-toolbar');
    const search=input(toolbar,'搜索可卸载扩展');
    const refresh=button(toolbar,'读取安装清单',load,'sm');
    const del=button(toolbar,'批量删除所选',confirmDelete,'danger-ghost sm');
    const confirmations=tag(box,'div');
    const area=tag(box,'div','','skiff-list');
    const selected=new Set();
    let deletion=null;

    async function load() {
        s.adminAttempted=true;
        try {await admin.refresh();}
        catch(error) {if(box.isConnected) s.tell(error.message);}
    }

    function actions() {
        refresh.disabled=admin.busy;
        del.disabled=admin.busy||!selected.size;
        del.textContent=selected.size?`批量删除所选（${selected.size} 项）`:'批量删除所选';
    }

    function drawRows() {
        if(!box.isConnected) return;
        area.replaceChildren();
        for(const id of selected) if(!admin.rows.has(id)) selected.delete(id);
        actions();
        const q=search.value.trim().toLowerCase();
        const rows=[...admin.rows.values()].filter(row=>(row.name+' '+row.label).toLowerCase().includes(q));
        if(!rows.length) tag(area,'div',admin.busy?'正在查询宿主…':admin.loaded?'没有匹配的第三方扩展':'请先读取安装清单','skiff-empty');
        for(const row of rows) {
            const line=tag(area,'div','','skiff-row skiff-row-wrap');
            const check=tag(line,'input');
            check.type='checkbox';
            check.setAttribute('aria-label','选择扩展 '+row.name+' '+scopeLabel(row));
            check.checked=selected.has(row.id);
            check.disabled=admin.busy;
            check.onchange=()=>{
                if(check.checked) selected.add(row.id);
                else selected.delete(row.id);
                deletion=null;
                drawConfirmation();
                actions();
            };
            const info=tag(line,'div','','skiff-row-info');
            tag(info,'div',row.label&&row.label!==row.name?`${row.label} · ${row.name}`:row.name,'skiff-row-title');
            const branch=admin.cache.get(row.id)?.branch;
            const version=branch?`分支 ${branch}`:row.version?`v${row.version}`:'版本未报告';
            tag(info,'div',scopeLabel(row)+' · '+version,'skiff-row-desc');
            if(!branch&&!row.version) button(line,'读取分支',async()=>{
                try {await admin.readBranch(row.id);}
                catch(error) {if(box.isConnected) s.tell(error.message);}
            },'sm').disabled=admin.busy;
            button(line,'一键卸载并重装',()=>{
                deletion=null;
                void s.prepareReinstall(row.id);
            },'sm').disabled=admin.busy;
        }
        if(admin.recovery.size) {
            const section=tag(area,'section');
            tag(section,'h4','可恢复的安装','skiff-row-title');
            for(const plan of admin.recovery.values()) {
                const line=tag(section,'div','','skiff-row skiff-row-wrap');
                tag(line,'span',plan.name+' · '+scopeLabel(plan),'skiff-row-info');
                button(line,'重试安装',()=>{
                    deletion=null;
                    s.reinstallPlan={...plan,retry:true,source:'本地恢复记录'};
                    drawConfirmation();
                },'sm').disabled=admin.busy;
            }
        }
        if(admin.results.size) {
            const progress=tag(area,'section');
            progress.setAttribute('aria-live','polite');
            tag(progress,'h4','操作结果','skiff-row-title');
            for(const [id,result] of admin.results) {
                const row=tag(progress,'div','','skiff-row');
                const [scope,...parts]=id.split(':');
                tag(row,'span',parts.join(':')+' · '+(scope==='global'?'全局':'局部'),'skiff-row-info');
                tag(row,'span',result,'skiff-row-desc');
            }
        }
    }

    function confirmDelete() {
        if(admin.busy||!selected.size) return;
        s.reinstallPlan=null;
        deletion=[...selected].map(id=>admin.rows.get(id)).filter(Boolean);
        drawConfirmation();
    }

    function drawConfirmation() {
        if(!box.isConnected) return;
        confirmations.replaceChildren();
        if(deletion?.length) {
            const banner=tag(confirmations,'div','','skiff-banner danger');
            const text=tag(banner,'div','','skiff-banner-body');
            tag(text,'div',`确认删除 ${deletion.length} 项扩展？`,'skiff-row-title');
            for(const row of deletion) tag(text,'div',row.name+' · '+scopeLabel(row),'skiff-row-desc');
            tag(text,'p','仅删除目录，不清空 extension_settings，不刷新页面。','skiff-card-sub');
            const ops=tag(text,'div','','skiff-row-actions');
            button(ops,'取消',()=>{deletion=null;drawConfirmation();},'sm');
            button(ops,'确认批量删除',async()=>{
                const ids=deletion.map(row=>row.id);
                deletion=null;
                selected.clear();
                drawConfirmation();
                try {await admin.deleteSelected(ids);}
                catch(error) {if(box.isConnected) s.tell(error.message);}
            },'danger-ghost sm').disabled=admin.busy;
            return;
        }
        const plan=s.reinstallPlan;
        if(!plan) return;
        const banner=tag(confirmations,'div','','skiff-banner');
        const text=tag(banner,'div','','skiff-banner-body');
        if(plan.loading) {tag(text,'div','正在读取当前仓库地址…','skiff-row-title');return;}
        tag(text,'div',plan.name+' · '+scopeLabel(plan),'skiff-row-title');
        const ops=tag(text,'div','','skiff-quick-bar');
        const cancel=()=>{s.reinstallPlan=null;drawConfirmation();};
        if(!plan.remoteUrl) {
            tag(text,'p','未找到有效仓库地址，尚未删除任何内容。','skiff-card-sub');
            const url=input(text,'粘贴 Git 仓库 HTTPS 或 HTTP 地址');
            url.type='url';
            const choose=button(text,'使用此仓库',()=>{
                const value=gitUrl(url.value);
                if(!value) return s.tell('仓库地址无效，需提供 HTTP(S) Git 项目地址');
                s.reinstallPlan={...plan,remoteUrl:value,source:'手动提供'};
                drawConfirmation();
            },'sm');
            choose.disabled=true;
            url.oninput=()=>{choose.disabled=!gitUrl(url.value);};
            button(ops,'取消',cancel,'sm');
            return;
        }
        tag(text,'p',plan.remoteUrl,'skiff-card-sub');
        tag(text,'p',(plan.source||'已确认地址')+' · 分支 '+(plan.branch||'仓库默认'),'skiff-card-sub');
        tag(text,'p',plan.retry?'仅安装，原目录若仍存在则停止。':
            '先删除原目录，再从此仓库安装。保留配置和原作用域，完成后暂不刷新。','skiff-card-sub');
        button(ops,'取消',cancel,'sm');
        button(ops,plan.retry?'确认重试安装':'确认删除并重装',async()=>{
            cancel();
            try {
                if(plan.retry) await admin.retry(plan.id);
                else await admin.reinstall(plan.id,plan.remoteUrl,plan.branch);
            } catch(error) {if(box.isConnected) s.tell(error.message);}
        },'danger-ghost sm').disabled=admin.busy;
    }

    function scopeLabel(row){return row.global?'全局':'局部';}
    search.oninput=drawRows;
    s.adminRender=()=>{
        drawRows();
        if(!confirmations.contains(confirmations.getRootNode().activeElement)) drawConfirmation();
    };
    drawRows();
    drawConfirmation();
    if(!s.adminAttempted) {
        s.adminAttempted=true;
        queueMicrotask(()=>{if(box.isConnected&&!admin.busy) void load();});
    }
}

const TOOLS=[
    {id:'ext',label:'扩展分组',ico:'layers',render:(m,s)=>manager(m,s,false)},
    {id:'extension-admin',label:'扩展批量管理',ico:'layers',render:extensionAdminTab},
    {id:'notice',label:'通知拦截',ico:'bell',badge:s=>s.ledger.inbox.length,render:notices},
    {id:'cleanup',label:'配置清理',ico:'trash',render:configCleanup},
];

function toolsTab(main,s) {
    const bar=tag(main,'div','','skiff-tool-bar');
    bar.setAttribute('role','tablist');
    const active=TOOLS.find(t=>t.id===s.tool)||TOOLS[0];
    for(const t of TOOLS) {
        const pill=tag(bar,'button','','skiff-tool-pill'+(t.id===active.id?' is-active':''));
        pill.type='button';
        pill.setAttribute('role','tab');
        pill.setAttribute('aria-selected',String(t.id===active.id));
        pill.append(icon(t.ico,14));
        tag(pill,'span',t.label);
        const count=t.badge?.(s)||0;
        if(count) tag(pill,'span',String(count),'skiff-pill neutral');
        pill.onclick=()=>{s.tool=t.id;s.draw(true);};
    }
    active.render(main,s);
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

    const plans=card(main,'快捷配方','套用会重置功能开关，保留外观、分组与通知规则。');
    const presets=tag(plans,'div','','skiff-row-actions');
    for(const [key,name] of Object.entries({'diag-only':'仅诊断与管理',balanced:'日常轻护','ios-low-mem':'低内存 iOS'}))
        button(presets,name,()=>{Object.assign(s.p,recipe(key));s.save(`已套用「${name}」配方`);},'sm');
    const field=tag(plans,'textarea','','skiff-textarea');
    field.placeholder='在此粘贴 JSON，导入将替换当前配方、分组与规则。';
    const io=tag(plans,'div','','skiff-quick-bar');
    button(io,'导出 JSON',()=>{field.value=serialize(s.p);field.select();s.tell('已导出配置 JSON');},'sm');
    button(io,'导入并替换',()=>{
        try {s.p=parseRecipe(field.value);s.save('已导入配置');} catch {s.tell('配方格式或版本不正确');}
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
    const pages={体检:health,优化:optimizeTab,工具:toolsTab,设置:settings};
    if(!pages[s.page]) s.page='体检';
    for(const title of Object.keys(pages)) {
        const tab=tag(nav,'button',title,'skiff-tab'+(s.page===title?' is-active':''));
        tab.type='button';
        tab.setAttribute('role','tab');
        tab.setAttribute('aria-selected',String(s.page===title));
        tab.onclick=()=>{s.page=title;s.draw(true);};
    }

    const main=tag(modal,'main','','skiff-main');
    pages[s.page](main,s);
    if(prevScroll) main.scrollTop=prevScroll;

    const pending=tag(modal,'div','','skiff-banner skiff-pending-extension');
    const pendingText=tag(pending,'span','','skiff-banner-body');
    const reload=button(pending,'立即刷新',s.reloadForExtensions,'sm');
    s.pendingExtensionRender=()=>{
        if(!pending.isConnected) return;
        const count=s.extensionAdmin?.pending||0;
        pending.hidden=!count;
        pendingText.textContent=`已完成 ${count} 项扩展变更，刷新后生效`;
        reload.disabled=!!s.extensionAdmin?.busy;
    };
    s.pendingExtensionRender();

    const footer=tag(modal,'footer','','skiff-footer');
    const status=tag(footer,'div','','skiff-status');
    tag(status,'span','','skiff-dot'+(s.busy?' is-busy':''));
    tag(status,'output',s.message||'运行中','skiff-output');
    const stopBtn=button(footer,'安全模式',s.stop,'danger-ghost sm');
    stopBtn.prepend(icon('power',13));
}
