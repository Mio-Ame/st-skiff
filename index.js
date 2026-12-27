import {clean,storage} from './src/settings.js';
import {detect,examine} from './src/diagnostics.js';
import {track,previous,ring} from './src/blackbox.js';
import {lifetime} from './src/lifetime.js';
import {optimize} from './src/optimizers.js';
import {catalog,checkVersions,enhance,targets} from './src/ext-manager.js';
import {guard,sanitizeLedger} from './src/update-notice-guard.js';
import {panel} from './src/panel.js';

let session, persistSafety;
export function disable() {
    persistSafety?.(true);
    session?.stop();
    session=null;
}
export async function enable(win=window,explicit=true) {
    if(session) return;
    const life=session=lifetime();
    try {
        await (win.__TAURITAVERN__?.ready??win.__TAURITAVERN_MAIN_READY__);
    } catch { /* ST storage fallback */ }
    const host=await import('../../../extensions.js').catch(()=>({}));
    const ctx=win.SillyTavern?.getContext?.()||{};
    let local;
    try {local=win.localStorage;} catch { /* restricted webview */ }
    const db=storage(win.__TAURITAVERN__?.api?.extension?.store??win.api?.extension?.store,ctx,local);
    const [prefs,log,ledger,safety]=await Promise.all(['prefs','log','ledger','safety'].map(k=>db.read(k)));
    if(life.closed) return;
    persistSafety=value=>db.write('safety',value);
    if(safety===true&&!explicit) {life.stop();session=null;return;}
    if(explicit) persistSafety(false);
    const anchor=document.querySelector('#extensions_settings2,#extensions_settings,#extensions_settings_panel')||document.body;
    const hostEl=document.createElement('div');
    hostEl.id='tauritavern-guard';
    anchor.append(hostEl);
    const popups=new Set();
    let controller,controls,recorder,events=ring(log),readLog=()=>events;
    const s={
        p:clean(prefs?.schema===1?prefs:{}),page:'体检',query:'',crash:previous(events),
        results:new Map(),ledger:sanitizeLedger(ledger),message:'',
        stop:disable,
        view:()=>s.p.groupsOn?s.p:{...s.p,groups:[]},
        draw() {
            if(life.closed) return;
            panel(hostEl,s);
            for(const popup of popups) {
                if(!popup.isConnected) popups.delete(popup);
                else panel(popup,s,true);
            }
        },
        tell(message) {
            s.message=message;
            for(const el of [hostEl,...popups]) {
                const output=el.shadowRoot?.querySelector('output');
                if(output) output.textContent=message;
            }
        },
        scan() {
            refresh();
            s.stats=examine();
            s.draw();
        },
        async copy() {
            const json=JSON.stringify({version:'0.1.0',environment:s.env,stats:s.stats,previous:s.crash,events:readLog()});
            try {
                await navigator.clipboard.writeText(json);
                s.tell('已复制脱敏诊断');
            } catch {
                if(!life.closed) win.prompt('请手动复制脱敏诊断',json);
            }
        },
        set(k,v) {s.p[k]=v;s.save();},
        save() {
            s.p=clean(s.p);
            s.message='已应用';
            db.write('prefs',s.p).then(ok=>{if(!ok) s.tell('无法写入存储，仅本次生效');});
            apply();
            s.draw();
        },
        release(id) {
            s.ledger.inbox=s.ledger.inbox.filter(e=>e.id!==id);
            s.ledger.seen=s.ledger.seen.filter(e=>e.id!==id);
            db.write('ledger',s.ledger);
            s.message=id+' 有可用更新，请在原生管理扩展面板核实。';
            s.draw();
        },
        cancel() { controller?.abort();s.busy=false;s.draw(); },
        async check(first) {
            if(s.busy) return;
            refresh();
            const ids=targets(s.list.keys(),s.view(),first);
            if(!ids.length) return s.tell('没有符合策略的扩展');
            const run=controller=new AbortController();
            s.busy=true;
            s.results.clear();
            s.draw();
            s.tell('正在检查 '+ids.length+' 项…');
            await checkVersions(ids,s.list,ctx,run.signal,(id,result)=>{
                s.results.set(id,result);
                s.tell(id+' · '+result+' （'+s.results.size+'/'+ids.length+'）');
            });
            if(!run.signal.aborted) {s.busy=false;s.draw();}
        },
    };
    function refresh() {
        s.list=catalog(host);
        s.env=detect(win,[...s.list.keys(),...Object.keys(ctx.extensionSettings||{})],
            ctx.extensionSettings?.disabledExtensions||[]);
    }
    function apply() {
        controls?.stop();
        controls=lifetime();
        const p=s.p;
        if(!p.checks) {controller?.abort();s.busy=false;s.results.clear();}
        if(p.box!==!!recorder||recorder&&recorder.spikes!==p.spikes) {
            recorder?.stop();
            events=readLog();
            recorder=null;
            if(p.box) {
                recorder=lifetime();
                recorder.spikes=p.spikes;
                readLog=track(recorder,db,events,p.spikes);
            }
        }
        controls.add(optimize(p));
        if(p.groupsOn||p.checks) {
            controls.add(()=>popups.clear());
            enhance(controls,el=>{
                refresh();
                popups.add(el);
                panel(el,s,true);
            });
        }
        if(p.notices) guard(controls,[...s.list.keys()],p.rules,s.ledger,()=>{
            db.write('ledger',s.ledger);
            if(s.page==='通知') s.draw();
        });
    }
    life.add(()=>{
        controller?.abort();
        controls?.stop();
        recorder?.stop();
        hostEl.remove();
    });
    refresh();
    apply();
    s.draw();
}
if(typeof window!=='undefined') {
    window.TauriTavernGuard={enable,disable};
    enable(window,false).catch(()=>{disable();console.warn('轻舟启动失败，已关闭');});
}
