import {radius} from './diagnostics.js';
import {lifetime,mountStyle,watchAdded} from './lifetime.js';

export function exempt(node) {
    for(let el=node;el;el=el.parentElement) {
        if(/^(weg-|st-chrono-)/i.test(el.id)||Array.from(el.classList).some(c=>c.startsWith('wbo-'))||
            el.getAttributeNames().some(n=>n.startsWith('data-chrono-'))) return true;
    }
    return false;
}
const overlays='dialog,[role="dialog"],.popup,.modal,.overlay,[aria-modal="true"],[class*="-overlay"]';
function blur(scope,mode) {
    const selector=overlays+',[style*="backdrop-filter"],[class*="glass"],[class*="backdrop"]';
    const filter=mode==='cap'?'blur(10px)':'none';
    mountStyle(scope,'[data-skiff-blur]{-webkit-backdrop-filter:'+filter+'!important;backdrop-filter:'+filter+'!important}');
    const marked=new Set();
    function apply(el) {
        if(exempt(el)||el.hasAttribute('data-skiff-blur')||el.closest('#chat,.CodeMirror,.cm-editor')) return;
        const s=getComputedStyle(el);
        if(radius(s.backdropFilter||s.webkitBackdropFilter)>12) {
            marked.add(el);
            el.setAttribute('data-skiff-blur','');
        }
    }
    watchAdded(scope,selector,apply);
    function clear(detached) {
        for(const el of marked) if(!detached||!el.isConnected||exempt(el)) {
            el.removeAttribute('data-skiff-blur');
            marked.delete(el);
        }
    }
    scope.observe(document.body,records=>{
        if(records.some(r=>r.removedNodes.length)) clear(true);
        for(const r of records) if(r.type==='attributes'&&r.target.matches(selector)) apply(r.target);
    },{subtree:true,childList:true,attributes:true,attributeFilter:['open','class','style']});
    scope.add(()=>clear(false));
}
function tiles(scope) {
    const visible=new Set();
    let last=-Infinity,pending=false,chat;
    function restore() {
        chat?.removeAttribute('data-skiff-wake');
        chat=null;
    }
    function refresh() {
        if(pending) return;
        pending=true;
        scope.frame(()=>{
            pending=false;
            let closed=false;
            for(const el of visible) if(!el.isConnected||!el.getClientRects().length||
                getComputedStyle(el).visibility==='hidden') {
                visible.delete(el);
                closed=true;
            }
            if(!closed||visible.size||performance.now()-last<600) return;
            const target=document.getElementById('chat');
            if(!target||target.hasAttribute('data-skiff-wake')) return;
            last=performance.now();
            chat=target;
            chat.setAttribute('data-skiff-wake','');
            scope.frame(restore);
        });
    }
    function add(el) {
        if(!el.isConnected||el.closest('#chat')) return;
        const rect=el.getBoundingClientRect();
        if(rect.width*rect.height>innerWidth*innerHeight*.48 && getComputedStyle(el).visibility!=='hidden')
            visible.add(el);
    }
    mountStyle(scope,'#chat[data-skiff-wake]{will-change:opacity!important}');
    watchAdded(scope,overlays,add);
    scope.observe(document.body,records=>{
        for(const r of records) {
            if(r.type==='attributes'&&r.target.matches(overlays)) add(r.target);
            if(visible.size&&(r.removedNodes.length||visible.has(r.target))) refresh();
        }
    },{subtree:true,childList:true,attributes:true,attributeFilter:['open','style','class','hidden']});
    scope.listen(document,'transitionend',e=>{if(visible.has(e.target)) refresh();});
    scope.add(restore);
}
function greetings(scope) {
    const selector='.alternate_greetings_list textarea,textarea.alternate_greeting_text';
    mountStyle(scope,`
.alternate_greetings_list{overscroll-behavior-y:contain;overflow-anchor:none}
textarea[data-skiff-fold]{display:none!important}
button[data-skiff-toggle]{font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:10px;padding:8px 14px}
`);
    const controls=new Map();
    watchAdded(scope,selector,el=>{
        if(controls.has(el)||el.closest('#alternate_greetings_template,#alternate_greeting_template,#alternate_greeting_form_template,#chat')||
            el.hasAttribute('data-skiff-fold')) return;
        const button=document.createElement('button');
        button.type='button';
        button.setAttribute('data-skiff-toggle','');
        function fold(on) {
            el.toggleAttribute('data-skiff-fold',on);
            button.setAttribute('aria-expanded',String(!on));
            button.textContent=on?'展开开场白':'收起开场白';
        }
        fold(el!==document.activeElement);
        button.onclick=()=>fold(!el.hasAttribute('data-skiff-fold'));
        el.before(button);
        controls.set(el,button);
    });
    function clear(all) {
        for(const [el,b] of controls) if(all||!el.isConnected||!b.isConnected) {
            b.onclick=null;
            b.remove();
            el.removeAttribute('data-skiff-fold');
            controls.delete(el);
        }
    }
    scope.observe(document.body,rs=>{if(rs.some(r=>r.removedNodes.length)) clear(false);});
    scope.add(()=>clear(true));
}
function zoom(scope) {
    // Only adjust undersized controls, leaving larger author fonts intact.
    mountStyle(scope,'@media (pointer:coarse){[data-skiff-zoom]{font-size:16px!important}}');
    let current;
    function clear() { current?.removeAttribute('data-skiff-zoom'); current=null; }
    function focus(e) {
        const el=e.target;
        if(!el.matches?.('input,textarea,select,[contenteditable="true"]') ||
            el.closest('.CodeMirror,.cm-editor')||el.hasAttribute('data-skiff-zoom')) return;
        if(parseFloat(getComputedStyle(el).fontSize)<16) {
            clear();
            current=el;
            el.setAttribute('data-skiff-zoom','');
        }
    }
    scope.listen(document,'pointerdown',focus,true);
    scope.listen(document,'focus',focus,true);
    scope.listen(document,'blur',e=>{if(e.target===current) clear();},true);
    scope.add(clear);
}
export function optimize(options) {
    const scope=lifetime();
    try {
        if(['cap','disable'].includes(options.blurGuard)) blur(scope,options.blurGuard);
        if(options.iosTileWake) tiles(scope);
        if(options.altGreetingsGuard) greetings(scope);
        if(options.preventZoom) zoom(scope);
        if(options.reduceMotion) mountStyle(scope,`
.menu_button,.drawer-icon,.inline-drawer-icon,.toast,.popup .menu_button{
 transition-duration:0.01ms!important;animation-duration:0.01ms!important;animation-iteration-count:1!important}`);
    } catch(error) { scope.stop(); throw error; }
    return scope.stop;
}
