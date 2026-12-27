const types=['start','exit','error','rejection','long','growth'];
const categories=['TypeError','RangeError','ReferenceError','SyntaxError','AbortError','QuotaExceededError'];
export function ring(items) {
    // Fixed vocabulary only. Never stringify a thrown object or a raw message.
    const events=[];
    for(const e of (Array.isArray(items)?items:[]).slice(-30)) {
        if(!types.includes(e?.type)||!Number.isSafeInteger(e.at)||e.at<0) continue;
        const row={type:e.type,at:e.at};
        if(['long','growth'].includes(e.type)&&Number.isFinite(e.value))
            row.value=Math.min(9999999,Math.max(0,Math.round(e.value)));
        if(['error','rejection'].includes(e.type))
            row.kind=categories.includes(e.kind)?e.kind:'Error';
        events.push(row);
    }
    return events;
}
export function previous(items) {
    const log=ring(items),last=log.at(-1);
    if(!last||last.type==='exit') return [];
    const start=log.map(e=>e.type).lastIndexOf('start');
    return log.slice(Math.max(0,start)).filter(e=>e.at>=last.at-15000);
}
export function track(scope,db,history,spikes) {
    let events=ring(history),timer,active=false;
    const flush=()=>{
        clearTimeout(timer);
        timer=undefined;
        db.write('log',events);
    };
    function record(type,value,kind) {
        if(!active) return;
        events=ring([...events,{type,value,kind,at:Date.now()}]);
        if(!timer) timer=setTimeout(flush,1500);
    }
    function start() {
        if(active) return;
        active=true;
        record('start');
        flush();
    }
    function exit() {
        if(!active) return;
        record('exit');
        active=false;
        flush();
    }
    start();
    scope.listen(window,'pagehide',exit);
    scope.listen(window,'pageshow',start);
    scope.listen(document,'visibilitychange',()=>{if(document.hidden) flush();});
    scope.add(exit);
    function fault(type,err) {
        let kind;
        try { kind=err?.name; } catch { /* untrusted getter */ }
        record(type,0,kind);
    }
    scope.listen(window,'error',e=>fault('error',e.error));
    scope.listen(window,'unhandledrejection',e=>fault('rejection',e.reason));
    if(globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask')) {
        const observer=new PerformanceObserver(list=>{
            for(const e of list.getEntries()) if(e.duration>100) record('long',e.duration);
        });
        scope.add(()=>observer.disconnect());
        observer.observe({entryTypes:['longtask']});
    }
    if(spikes) scope.observe(document.body,records=>{
        let count=0;
        for(const r of records) for(const n of r.addedNodes) {
            if(n.nodeType===1) count+=1+n.getElementsByTagName('*').length;
            if(count>=500) {record('growth',count);return;}
        }
    });
    return ()=>events;
}
