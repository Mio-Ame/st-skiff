export function lifetime() {
    const cleanup=new Set();
    let closed=false;
    const add=fn=>{ if(closed) fn(); else cleanup.add(fn); };
    const listen=(el,event,handler,opts)=>{
        el.addEventListener(event,handler,opts);
        add(()=>el.removeEventListener(event,handler,opts));
    };
    function observe(target,callback,options={childList:true,subtree:true}) {
        const observer=new MutationObserver(callback);
        observer.observe(target,options);
        add(()=>observer.disconnect());
    }
    function frame(fn) {
        const cancel=()=>cancelAnimationFrame(id);
        const id=requestAnimationFrame(()=>{cleanup.delete(cancel); if(!closed) fn();});
        add(cancel);
    }
    return {add,listen,observe,frame,get closed(){return closed;},stop(){
        if(closed) return;
        closed=true;
        for(const fn of [...cleanup].reverse()) {
            try { fn(); } catch { /* continue releasing independent resources */ }
        }
        cleanup.clear();
    }};
}
export function mountStyle(scope,css) {
    const style=document.createElement('style');
    style.textContent=css;
    document.head.append(style);
    scope.add(()=>style.remove());
}
export function watchAdded(scope,selector,visit) {
    function scan(node) {
        if(node.nodeType!==1) return;
        if(node.matches(selector)) visit(node);
        node.querySelectorAll(selector).forEach(visit);
    }
    scan(document.body);
    scope.observe(document.body,records=>{
        for(const r of records) for(const node of r.addedNodes) scan(node);
    });
}
