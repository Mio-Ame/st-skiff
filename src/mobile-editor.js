import { lifetime } from './lifetime.js';

const popupSelector = '#completion_prompt_manager_popup,#character_popup,dialog,[role="dialog"],.popup,#dialogue_popup';
const editorArea = popupSelector+',#WorldInfo,#world_popup,#right-nav-panel,.world_entry_edit';
const presetField = '#completion_prompt_manager_popup_entry_form_prompt';
const excluded = '#send_textarea,#chat,#send_form,.CodeMirror,.cm-editor,[data-skiff-editor-ignore],.skiff-editor-proxy';
const actions = 'button,a,[role="button"],[role="toolbar"],.menu_button,.popup-controls,' +
    '[data-result],[id*="save" i],[id*="close" i],#character_cross';
const metadataInputs = 'select,input:not([type="hidden"],[type="button"],[type="submit"])';

function closest(field, selector) {
    try { return selector ? field.closest(selector) : null; }
    catch { return null; }
}

function eligible(field, prefs) {
    if (!field?.matches('textarea') || field.disabled || field.readOnly || field.closest(excluded)) return false;
    if (closest(field,prefs.editorDeny)) return false;
    if (prefs.editorAllow) return !!closest(field,prefs.editorAllow);
    return field.matches(presetField) || !!field.closest(editorArea) || field.rows>=3 || field.clientHeight>=64;
}

function mark(scope, node, key, value='') {
    const old = node.getAttribute(key);
    node.setAttribute(key,value);
    scope.add(()=>{
        if (old === null) node.removeAttribute(key);
        else node.setAttribute(key,old);
    });
}

function variable(scope, node, key) {
    const previous = node.style.getPropertyValue(key);
    const priority = node.style.getPropertyPriority(key);
    const hadStyle = node.hasAttribute('style');
    scope.add(()=>{
        if (previous) node.style.setProperty(key,previous,priority);
        else node.style.removeProperty(key);
        if (!hadStyle && !node.style.length) node.removeAttribute('style');
    });
    return value=>{
        const pixels=value+'px';
        if(node.style.getPropertyValue(key)!==pixels) node.style.setProperty(key,pixels);
    };
}

function preserveStyle(scope,node) {
    const raw=node.getAttribute('style');
    const normalized=node.style.cssText;
    scope.add(()=>{
        // Restore original serialization only if the host did not change its inline declarations.
        if (node.style.cssText!==normalized) return;
        if (raw===null) node.removeAttribute('style');
        else if (node.getAttribute('style')!==raw) node.setAttribute('style',raw);
    });
}

function visible(node,win) {
    const dialog=node.closest('dialog');
    if(!node.isConnected || (dialog&&!dialog.open) ||
        node.closest('[aria-hidden="true"],[hidden],.displayNone,.hidden') ||
        !node.getClientRects().length || win.getComputedStyle(node).visibility!=='visible') return false;
    // A host's inline close operation wins even while a flex layout is applied to its popup.
    for(let el=node;el;el=el.parentElement) if(el.style.display==='none') return false;
    return true;
}

function pathTo(field, boundary) {
    const path = [];
    for (let node=field; node && node!==boundary && node.parentElement!==node.ownerDocument.body; node=node.parentElement) {
        path.push(node);
    }
    return path;
}

function metadata(path,win) {
    const result = [];
    for (const node of path) {
        for (let prev=node.previousElementSibling; prev; prev=prev.previousElementSibling) {
            if (!visible(prev,win) || prev.matches(actions) || prev.querySelector(actions+',textarea,[contenteditable]')) continue;
            if (prev.matches(metadataInputs) || prev.querySelector(metadataInputs)) result.push(prev);
        }
    }
    return result;
}

const selection = field=>[field.selectionStart,field.selectionEnd,field.selectionDirection];
const restore = (field,[start,end,direction])=>field.setSelectionRange(start,end,direction);

function emit(field) {
    const Evt = field.ownerDocument.defaultView.Event;
    field.dispatchEvent(new Evt('input',{bubbles:true}));
    field.dispatchEvent(new Evt('change',{bubbles:true}));
}

function fallbackCopy(doc, bar, source, range, text) {
    const active=doc.activeElement;
    const saved=selection(source);
    let scratch;
    let supplied=false;
    function copy(event) {
        if (!event.clipboardData) return;
        event.clipboardData.setData('text/plain',text);
        event.preventDefault();
        supplied=true;
    }
    doc.addEventListener('copy',copy,true);
    try {
        if (active===source) restore(source,range);
        else {
            scratch=doc.createElement('textarea');
            scratch.className='skiff-editor-copy-buffer';
            scratch.readOnly=true;
            scratch.tabIndex=-1;
            scratch.value=text;
            bar.append(scratch);
            scratch.focus({preventScroll:true});
            scratch.select();
        }
        return !!doc.execCommand?.('copy') || supplied;
    } finally {
        doc.removeEventListener('copy',copy,true);
        scratch?.remove();
        restore(source,saved);
        if (active && doc.activeElement!==active && active!==doc.body) active.focus({preventScroll:true});
    }
}

function toolbarButton(scope, bar, name, action) {
    const button = bar.ownerDocument.createElement('button');
    button.className = 'skiff-editor-button';
    button.type = 'button';
    button.textContent = name;
    bar.append(button);
    let touch, touchTime=-Infinity;
    scope.listen(button,'pointerdown',event=>event.preventDefault());
    // Preventing touchstart suppresses click synthesis on WebKit. Run the tap on touchend.
    scope.listen(button,'touchstart',event=>{
        event.preventDefault();
        touch=event.touches.length===1 ? event.touches[0] : null;
    },{passive:false});
    scope.listen(button,'touchend',event=>{
        const end = Array.from(event.changedTouches).find(point=>point.identifier===touch?.identifier);
        if (!end || !touch) return;
        event.preventDefault();
        touchTime=Date.now();
        if (Math.hypot(end.clientX-touch.clientX,end.clientY-touch.clientY)<12) action();
        touch=null;
    },{passive:false});
    scope.listen(button,'touchcancel',()=>{touch=null;});
    scope.listen(button,'click',event=>{
        event.preventDefault();
        if (Date.now()-touchTime>500) action();
    });
    return button;
}

export function installMobileEditor(scope,prefs,win=window) {
    const doc=win.document;
    const mobile=win.matchMedia('(pointer: coarse), (max-width: 768px)');
    const ios=/iPad|iPhone|iPod/.test(win.navigator.userAgent) ||
        (win.navigator.platform==='MacIntel' && win.navigator.maxTouchPoints>1);
    let enabled,current;
    function finish() {
        const old=current;
        current=null;
        old?.stop();
    }

    function activate(field) {
        if(!eligible(field,prefs)||!visible(field,win)) return null;
        if(current?.original===field) return current;
        finish();
        const next=editSession(field,prefs,win,baseline,()=>{
            if(current===next) finish();
        });
        current=next;
        return next;
    }

    let baseline;
    function toggle() {
        if(!mobile.matches&&!ios) {
            finish();
            enabled?.stop();
            enabled=null;
            return;
        }
        if(enabled) return;
        enabled=lifetime();
        const link=doc.createElement('link');
        link.rel='stylesheet';
        link.href=new URL('../style.css',import.meta.url).href;
        link.dataset.skiffEditorSheet='';
        doc.head.append(link);
        enabled.add(()=>link.remove());
        let restingHeight=Math.max(win.innerHeight,doc.documentElement.clientHeight);
        let width=win.innerWidth;
        baseline=()=>{
            if(width!==win.innerWidth) {
                width=win.innerWidth;
                restingHeight=win.innerHeight;
            }
            if(!doc.activeElement?.matches('textarea,input,select,[contenteditable]')) {
                restingHeight=win.innerHeight;
            }
            return restingHeight;
        };
        enabled.listen(win,'resize',baseline);
        enabled.observe(doc.body,()=>{
            const field=doc.activeElement;
            if(!current&&eligible(field,prefs)) activate(field)?.focusInline();
        },{childList:true,subtree:true});
        enabled.listen(doc,'focusin',event=>{
            if(current?.owns(event)) {
                if(event.target===current.original) current.focusInline();
                return;
            }
            const field=event.target;
            if(eligible(field,prefs)) activate(field)?.focusInline();
            else finish();
        },true);
        enabled.listen(doc,'click',event=>{
            if(event.target===doc.activeElement && eligible(event.target,prefs)) activate(event.target)?.focusInline();
        },true);
        enabled.listen(win,'pagehide',()=>finish());
    }
    scope.listen(mobile,'change',toggle);
    scope.add(()=>{finish();enabled?.stop();});
    toggle();
}

function editSession(original,prefs,win,baseline,finish) {
    const doc=original.ownerDocument;
    const scope=lifetime();
    const viewport=win.visualViewport;
    const popup=original.closest(popupSelector) || original.closest('.world_entry_edit') || original.closest(editorArea);
    const path=pathTo(original,popup||original.parentElement);
    const bar=doc.createElement('div');
    bar.className='skiff-editor-bar';
    bar.setAttribute('role','toolbar');
    bar.setAttribute('aria-label','长文本编辑');
    const status=doc.createElement('span');
    status.className='skiff-editor-status';
    status.setAttribute('role','status');

    let saved=selection(original),layout,fold,trim;
    let fitTop,fitHeight,fitLeft,fitWidth,popupBox,layoutFrame=false;
    let hadKeyboard=false;
    let foldOverride;
    const foldButton=toolbarButton(scope,bar,'折叠表单',()=>{
        foldOverride=!fold;
        applyFold();
    });
    foldButton.hidden=true;
    toolbarButton(scope,bar,'全选',()=>{original.select();saved=selection(original);});
    toolbarButton(scope,bar,'复制',()=>clipboard('copy'));
    toolbarButton(scope,bar,'剪切',()=>clipboard('cut'));
    toolbarButton(scope,bar,'粘贴',()=>clipboard('paste'));
    toolbarButton(scope,bar,'删除选中',()=>{
        if(saved[0]!==saved[1]) replace('',saved);
        else status.textContent='请先选中文本';
    });
    toolbarButton(scope,bar,'跳顶',()=>jump(false));
    toolbarButton(scope,bar,'跳底',()=>jump(true));
    toolbarButton(scope,bar,'收起键盘',()=>{
        remember();
        original.blur();
        status.textContent='';
    });
    bar.append(status);
    original.before(bar);

    function remember() {
        if(doc.activeElement!==original) return;
        saved=selection(original);
    }

    function replace(text,range) {
        original.setRangeText(text,range[0],range[1],'end');
        saved=selection(original);
        emit(original);
    }

    async function clipboard(action) {
        const value=original.value,range=[...saved];
        const stillValid=()=>!scope.closed&&original.value===value &&
            saved[0]===range[0]&&saved[1]===range[1];
        if(action==='paste') {
            try {
                const text=await win.navigator.clipboard.readText();
                if(stillValid()&&text) replace(text,range);
            } catch {
                if(!scope.closed) status.textContent='无法读取剪贴板，请使用系统粘贴或检查浏览器权限。';
            }
            return;
        }
        if(range[0]===range[1]) {status.textContent='请先选中文本';return;}
        const text=value.slice(range[0],range[1]);
        try {
            try {await win.navigator.clipboard.writeText(text);}
            catch {
                if(!stillValid()) return;
                if(!fallbackCopy(doc,bar,original,range,text)) throw Error('copy denied');
            }
            const cut=action==='cut'&&stillValid();
            if(cut) replace('',range);
            if(!scope.closed) status.textContent=cut?'已剪切':'已复制';
        } catch {
            if(!scope.closed) status.textContent='无法写入剪贴板，请使用系统拷贝。';
        }
    }

    function jump(end) {
        const pos=end?original.textLength:0;
        restore(original,[pos,pos,'none']);
        saved=selection(original);
        original.scrollTop=end?original.scrollHeight:0;
    }

    function applyFold() {
        if(!layout) return;
        const collapsed=foldOverride??prefs.editorMode==='fold';
        if(collapsed&&!fold) {
            const nodes=metadata(path,win);
            if(nodes.length) {
                fold=lifetime();
                for(const node of nodes) mark(fold,node,'data-skiff-editor-meta');
            }
        }
        if(!collapsed) {fold?.stop();fold=null;}
        foldButton.textContent=fold?'展开表单':'折叠表单';
        foldButton.setAttribute('aria-expanded',String(!fold));
    }

    function prepareLayout() {
        layout=lifetime();
        preserveStyle(layout,original);
        mark(layout,original,'data-skiff-editor-field',popup?'fit':'');
        if(!popup) return;
        const meta=metadata(path,win);
        foldButton.hidden=!meta.length;
        popupBox=popup.getBoundingClientRect();
        // Clear containing blocks on the entire native editing path, including outside the popup.
        for(let node=original.parentElement;node;node=node.parentElement) {
            mark(layout,node,'data-skiff-editor-uncompose');
        }
        preserveStyle(layout,popup);
        mark(layout,popup,'data-skiff-editor-fit');
        for(const node of path.slice(1)) mark(layout,node,'data-skiff-editor-branch');
        fitLeft=variable(layout,popup,'--skiff-editor-left');
        fitWidth=variable(layout,popup,'--skiff-editor-width');
        fitTop=variable(layout,popup,'--skiff-editor-top');
        fitHeight=variable(layout,popup,'--skiff-editor-height');
        applyFold();
    }

    function releaseLayout() {
        trim?.stop();
        trim=null;
        fold?.stop();
        fold=null;
        layout?.stop();
        layout=null;
        foldButton.hidden=true;
        foldOverride=undefined;
    }

    function viewportBox() {
        return {top:viewport?.offsetTop??0,left:viewport?.offsetLeft??0,
            width:viewport?.width||win.innerWidth,height:viewport?.height||win.innerHeight};
    }

    function fit() {
        layoutFrame=false;
        const {top,left,width,height}=viewportBox();
        const keyboard=height<Math.max(win.innerHeight,baseline())-100;
        if(doc.activeElement!==original || (hadKeyboard&&!keyboard)) {
            if(layout) releaseLayout();
            return;
        }
        hadKeyboard ||= keyboard;
        if(!layout) prepareLayout();
        if(popup) {
            const fittedWidth=Math.min(width,popupBox.width);
            const fittedLeft=Math.max(left,Math.min(popupBox.left,left+width-fittedWidth));
            fitLeft(fittedLeft);
            fitWidth(fittedWidth);
            fitTop(top);
            fitHeight(height);
            // Allow blank and decorative siblings to collapse in exceptionally short viewports.
            if(!trim&&original.clientHeight<40) {
                trim=lifetime();
                for(const node of path.slice(1)) mark(trim,node,'data-skiff-editor-tight');
                mark(trim,popup,'data-skiff-editor-tight');
            }
        }
    }

    function viewportChanged() {
        if(layoutFrame) return;
        layoutFrame=true;
        scope.frame(fit);
    }

    function focusInline() {
        saved=selection(original);
        fit();
    }

    if(viewport) {
        scope.listen(viewport,'resize',viewportChanged);
        scope.listen(viewport,'scroll',viewportChanged);
    }
    scope.listen(win,'resize',viewportChanged);
    scope.listen(doc,'selectionchange',remember);
    scope.listen(original,'select',remember);
    scope.listen(original,'input',remember);
    scope.listen(original,'blur',()=>{
        hadKeyboard=false;
        releaseLayout();
    });
    scope.listen(doc,'pointerdown',event=>{
        if(event.target===original||bar.contains(event.target)) return;
        if(!popup?.contains(event.target)) finish();
    },true);
    const living=()=>{
        if(!visible(original,win)||original.disabled||original.readOnly) finish();
    };
    const observer=new win.MutationObserver(living);
    scope.add(()=>observer.disconnect());
    const attributeFilter=['open','hidden','style','class','aria-hidden','disabled','readonly'];
    for(let node=original;node;node=node.parentElement) {
        observer.observe(node,{attributes:true,attributeFilter,childList:true});
        if(node===doc.body) break;
    }
    scope.add(()=>{
        releaseLayout();
        bar.remove();
    });
    return {original,owns:event=>event.target===original||bar.contains(event.target),focusInline,stop:scope.stop};
}
