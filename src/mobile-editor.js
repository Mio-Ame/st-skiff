import { lifetime } from './lifetime.js';
import { centerCaret, measureCaret } from './editor-caret.js';

const popupSelector = '#completion_prompt_manager_popup,#character_popup,dialog,[role="dialog"],.popup';
const longField = '#completion_prompt_manager_popup textarea,#character_popup textarea,textarea[name="content"]';
const excluded = '#chat,#send_form,.CodeMirror,.cm-editor,[data-skiff-editor-ignore]';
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
    return field.rows >= 3 || field.matches(longField) || field.clientHeight >= 88 || field.textLength >= 280;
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
    return value=>node.style.setProperty(key,value+'px');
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

function visible(node, win) {
    return node.isConnected && node.getClientRects().length > 0 && win.getComputedStyle(node).visibility === 'visible';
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

function footerSpace(path) {
    // Reserve the vertical extent of trailing siblings at each level, including the host footer.
    let space = 0;
    for (const node of path) {
        if (!node.parentElement) continue;
        const bottom = node.getBoundingClientRect().bottom;
        let trailing = bottom;
        for (let next=node.nextElementSibling; next; next=next.nextElementSibling) {
            if (next.getClientRects().length) trailing=Math.max(trailing,next.getBoundingClientRect().bottom);
        }
        space += trailing-bottom;
    }
    return space;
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
    const doc = win.document;
    const mobile = win.matchMedia('(pointer: coarse), (max-width: 768px)');
    let enabled, current;
    const finish = ()=>{
        current?.stop();
        current=null;
    };
    function toggle() {
        if (!mobile.matches) {
            finish();
            enabled?.stop();
            enabled=null;
            return;
        }
        if (enabled) return;
        enabled=lifetime();
        const link = doc.createElement('link');
        link.rel='stylesheet';
        link.href=new URL('../style.css',import.meta.url).href;
        link.dataset.skiffEditorSheet='';
        doc.head.append(link);
        enabled.add(()=>link.remove());
        function activate(event) {
            if (current?.owns(event.target)) {
                current.request(true);
                return;
            }
            if (event.type==='focusin') finish();
            if (!eligible(event.target,prefs)) return;
            finish();
            const next = editSession(event.target,prefs,win,()=>{
                if (current===next) finish();
            });
            current=next;
            next.request(true);
        }
        enabled.listen(doc,'focusin',activate,true);
        enabled.listen(doc,'click',event=>{
            if (event.target===doc.activeElement || current?.owns(event.target)) activate(event);
        },true);
        enabled.listen(win,'pagehide',finish);
    }
    scope.listen(mobile,'change',toggle);
    scope.add(()=>{finish();enabled?.stop();});
    toggle();
}

function editSession(original,prefs,win,finish) {
    const doc = original.ownerDocument;
    const scope = lifetime();
    const viewport = win.visualViewport;
    const popup = original.closest(popupSelector) || original.closest('.world_entry_edit');
    const boundary = popup || original.closest('.world_entry,.inline-drawer-content') || original.parentElement;
    const path = pathTo(original,boundary);
    const baseScroll = [win.scrollX,win.scrollY];
    const bar = doc.createElement('div');
    bar.className='skiff-editor-bar';
    bar.setAttribute('role','toolbar');
    bar.setAttribute('aria-label','长文本编辑');
    const status = doc.createElement('span');
    status.className='skiff-editor-status';
    status.setAttribute('role','status');

    let field=original, saved=selection(field), layout, fold, overlay, proxyScope, timer;
    let recenter=false, composing=false, focusSwitch=false, pressedSelection, updating=false;
    let overlayTop, overlayHeight, fitTop, fitHeight, fitLeft, fitWidth, fitText, popupBox;
    let isFit=false, mounted=false;
    const movedScroll=new Map();
    let availableMeta=[], foldButton;
    const focusButton=toolbarButton(scope,bar,'全屏编辑',()=>overlay ? leaveFocus() : enterFocus());
    toolbarButton(scope,bar,'全选',()=>{field.select();saved=selection(field);});
    toolbarButton(scope,bar,'复制',()=>clipboard('copy'));
    toolbarButton(scope,bar,'剪切',()=>clipboard('cut'));
    toolbarButton(scope,bar,'粘贴',()=>clipboard('paste'));
    toolbarButton(scope,bar,'删除选中',()=>{
        if (saved[0]!==saved[1]) replace('',saved);
        else status.textContent='请先选中文本';
    });
    toolbarButton(scope,bar,'跳顶',()=>jump(false));
    toolbarButton(scope,bar,'跳底',()=>jump(true));
    toolbarButton(scope,bar,'收起键盘',()=>{
        remember();
        field.blur();
        status.textContent='';
    });
    bar.append(status);

    function remember() {
        if (doc.activeElement===field && !pressedSelection) saved=selection(field);
    }

    function sync(target,source) {
        if (target.value===source.value) return;
        target.value=source.value;
        restore(target,selection(source));
    }

    function notifyEdit() {
        saved=selection(field);
        if (field!==original) sync(original,field);
        updating=true;
        try { emit(original); }
        finally { updating=false; }
        if (field!==original) sync(field,original);
        saved=selection(field);
    }

    function replace(text,range) {
        field.setRangeText(text,range[0],range[1],'end');
        notifyEdit();
        request(true);
    }

    async function clipboard(action) {
        const target=field, value=field.value, range=[...saved];
        const stillValid=()=>!scope.closed && field===target && field.value===value &&
            saved[0]===range[0] && saved[1]===range[1];
        if (action==='paste') {
            try {
                const text=await win.navigator.clipboard.readText();
                if (stillValid() && text) replace(text,range);
            } catch {
                if (!scope.closed) status.textContent='无法读取剪贴板，请使用系统粘贴或检查浏览器权限。';
            }
            return;
        }
        if (range[0]===range[1]) {status.textContent='请先选中文本';return;}
        const text=value.slice(range[0],range[1]);
        try {
            try { await win.navigator.clipboard.writeText(text); }
            catch {
                if (!stillValid()) return;
                if (!fallbackCopy(doc,bar,target,range,text)) throw Error('copy denied');
            }
            const cut=action==='cut' && stillValid();
            if (cut) replace('',range);
            if (!scope.closed) status.textContent=cut?'已剪切':'已复制';
        } catch {
            if (!scope.closed) status.textContent='无法写入剪贴板，请使用系统拷贝。';
        }
    }

    function jump(end) {
        const pos=end?field.textLength:0;
        restore(field,[pos,pos,'none']);
        saved=selection(field);
        field.scrollTop=end?field.scrollHeight:0;
    }

    function watchField(target,life) {
        life.listen(target,'select',remember);
        life.listen(target,'pointerdown',event=>{
            if (event.button!==0) return;
            pressedSelection=null;
            if (saved[0]===saved[1]) return;
            const point={x:event.clientX,y:event.clientY};
            if (measureCaret(target,saved[0],saved[1],point)) pressedSelection={...point,at:Date.now(),range:[...saved]};
        });
        life.listen(target,'pointercancel',()=>{pressedSelection=null;remember();});
        life.listen(target,'click',event=>{
            const press=pressedSelection;
            pressedSelection=null;
            if (press && Date.now()-press.at<450 && Math.hypot(event.clientX-press.x,event.clientY-press.y)<12 &&
                target.selectionStart===target.selectionEnd) restore(target,press.range);
            remember();
        });
        life.listen(target,'blur',()=>{
            if (!focusSwitch && !overlay) releaseLayout();
        });
        life.listen(target,'compositionstart',()=>{composing=true;});
        life.listen(target,'compositionend',()=>{composing=false;remember();});
        life.listen(target,'input',()=>{
            if (target===field) remember();
            if (target===original && overlay && !updating) {
                sync(field,original);
                saved=selection(field);
            }
        });
    }

    function mount() {
        if (mounted) return;
        mounted=true;
        original.before(bar);
        availableMeta=metadata(path,win);
        if (availableMeta.length) {
            foldButton=toolbarButton(scope,bar,'折叠表单',()=>setFold(!fold));
            foldButton.setAttribute('aria-expanded','true');
            bar.prepend(foldButton);
            if (prefs.editorMode==='fold') setFold(true);
        }
    }

    function setFold(collapsed) {
        fold?.stop();
        fold=null;
        if (collapsed) {
            fold=lifetime();
            for (const node of availableMeta) mark(fold,node,'data-skiff-editor-meta');
        }
        foldButton.textContent=collapsed?'展开表单':'折叠表单';
        foldButton.setAttribute('aria-expanded',String(!collapsed));
        request(true);
    }

    function prepareLayout() {
        if (layout) return;
        layout=lifetime();
        preserveStyle(layout,original);
        const fontSize=parseFloat(win.getComputedStyle(original).fontSize);
        variable(layout,original,'--skiff-editor-font-size')(Math.max(16,fontSize||16));
        mark(layout,original,'data-skiff-editor-field');
        const lock = new Set([doc.documentElement,doc.body]);
        for (let node=original.parentElement; node && node!==doc.body; node=node.parentElement) {
            const style=win.getComputedStyle(node);
            if (popup===node || /(auto|scroll)/.test(style.overflowY)) lock.add(node);
        }
        for (const node of lock) mark(layout,node,'data-skiff-editor-lock');
        if (popup) {
            popupBox=popup.getBoundingClientRect();
            preserveStyle(layout,popup);
            mark(layout,popup,'data-skiff-editor-fit');
            fitLeft=variable(layout,popup,'--skiff-editor-left');
            fitWidth=variable(layout,popup,'--skiff-editor-width');
            fitTop=variable(layout,popup,'--skiff-editor-top');
            fitHeight=variable(layout,popup,'--skiff-editor-height');
        }
        fitText=variable(layout,original,'--skiff-editor-text-height');
    }

    function releaseLayout() {
        layout?.stop();
        layout=null;
        for (const [node,{before,after}] of movedScroll) {
            if (node.scrollTop===after) node.scrollTop=before;
        }
        movedScroll.clear();
        isFit=false;
        clearTimeout(timer);
    }

    function viewportBox() {
        return { top:viewport?.offsetTop??0, height:viewport?.height??win.innerHeight };
    }

    function fit() {
        if (doc.activeElement!==field && !overlay) return;
        prepareLayout();
        const {top,height}=viewportBox();
        if (popup) {
            const width=viewport?.width || win.innerWidth;
            const offset=viewport?.offsetLeft || 0;
            const left=Math.max(offset,Math.min(popupBox.left,offset+width-popupBox.width));
            fitLeft(left);
            fitWidth(Math.min(popupBox.width,offset+width-left));
            fitTop(top);
            fitHeight(height);
        }
        const bottomInset=popup ? parseFloat(win.getComputedStyle(popup).paddingBottom)||0 : 0;
        const limit=top+height-footerSpace(path)-bottomInset-10;
        let fieldTop=original.getBoundingClientRect().top;
        if (popup && !overlay && (fieldTop<top || fieldTop>limit-48)) {
            revealWithinPopup(top,Math.max(top,limit-96));
            fieldTop=original.getBoundingClientRect().top;
        }
        const spare=limit-Math.max(top,fieldTop);
        isFit=fieldTop>=top && spare>=48;
        if (isFit) fitText(spare);
        original.dataset.skiffEditorField=isFit?'fit':'';
        if (overlay) fitOverlay(top,height);
    }

    function revealWithinPopup(top,latestTop) {
        for (let node=original.parentElement; node && popup.contains(node); node=node.parentElement) {
            if (!node.hasAttribute('data-skiff-editor-lock') || node.scrollHeight<=node.clientHeight) continue;
            const fieldTop=original.getBoundingClientRect().top;
            const barTop=bar.getBoundingClientRect().top;
            const delta=barTop<top ? barTop-top : Math.max(0,fieldTop-latestTop);
            if (!delta) break;
            const before=movedScroll.get(node)?.before ?? node.scrollTop;
            node.scrollTop+=delta;
            movedScroll.set(node,{before,after:node.scrollTop});
        }
    }

    function fitOverlay(top,height) {
        let first=top, last=top+height;
        if (boundary) {
            const fieldRect=original.getBoundingClientRect();
            for (const node of boundary.querySelectorAll(actions)) {
                if (bar.contains(node) || overlay.contains(node) || !visible(node,win)) continue;
                const box=node.getBoundingClientRect();
                if (box.bottom<=fieldRect.top && box.bottom>top) first=Math.max(first,box.bottom+2);
                else if (box.top>=fieldRect.top && box.top<last) last=Math.min(last,box.top-2);
            }
        }
        // In extremely short viewports, keep the native controls available by returning to inline mode.
        if (last-first<84) {status.textContent='空间不足，请先折叠表单或收起键盘。';leaveFocus();return;}
        overlayTop(first);
        overlayHeight(last-first);
    }

    function enterFocus() {
        if (scope.closed || composing) return;
        const range=[...saved];
        focusSwitch=true;
        proxyScope=lifetime();
        overlay=doc.createElement('div');
        overlay.className='skiff-editor-overlay';
        const target=doc.createElement('textarea');
        target.className='skiff-editor-proxy';
        target.setAttribute('aria-label','专注编辑正文');
        target.value=original.value;
        for (const name of ['wrap','dir','lang','maxlength','inputmode','spellcheck','autocapitalize','autocorrect']) {
            if (original.hasAttribute(name)) target.setAttribute(name,original.getAttribute(name));
        }
        overlay.append(bar,target);
        (original.closest('dialog[open]') || doc.body).append(overlay);
        overlayTop=variable(proxyScope,overlay,'--skiff-editor-overlay-top');
        overlayHeight=variable(proxyScope,overlay,'--skiff-editor-overlay-height');
        field=target;
        focusButton.textContent='退出全屏';
        watchField(target,proxyScope);
        proxyScope.listen(target,'input',()=>{if (!updating) notifyEdit();});
        proxyScope.listen(original,'change',()=>{if (!updating) {sync(target,original);saved=selection(target);}});
        fit();
        if (!overlay) {focusSwitch=false;return;}
        restore(target,range);
        target.focus({preventScroll:true});
        focusSwitch=false;
        request(true);
    }

    function leaveFocus() {
        if (!overlay) return;
        const range=[...saved];
        const wasFocused=doc.activeElement===field;
        focusSwitch=true;
        proxyScope.stop();
        original.before(bar);
        overlay.remove();
        overlay=null;
        field=original;
        focusButton.textContent='全屏编辑';
        restore(field,range);
        if (wasFocused) field.focus({preventScroll:true});
        else releaseLayout();
        focusSwitch=false;
        request(true);
    }

    function request(center=false) {
        recenter ||= center;
        clearTimeout(timer);
        timer=win.setTimeout(()=>{
            if (scope.closed) return;
            mount();
            fit();
            if (recenter && !composing && doc.activeElement===field) {
                if (Math.abs(win.scrollY-baseScroll[1])>2 && popup) {
                    win.scrollTo({left:baseScroll[0], top:baseScroll[1], behavior:'instant'});
                }
                if (!popup && !overlay && !isFit) field.scrollIntoView({block:'nearest',inline:'nearest'});
                centerCaret(field);
            }
            recenter=false;
        },110);
    }

    let viewportFrame=false;
    function viewportChanged() {
        if (!mounted || !layout || viewportFrame) {request(true);return;}
        viewportFrame=true;
        scope.frame(()=>{
            viewportFrame=false;
            fit();
            request(true);
        });
    }
    if (viewport) {
        scope.listen(viewport,'resize',viewportChanged);
        scope.listen(viewport,'scroll',viewportChanged);
    }
    scope.listen(win,'resize',viewportChanged);
    scope.listen(doc,'selectionchange',remember);
    watchField(original,scope);
    scope.listen(doc,'focusin',event=>{
        if (focusSwitch || event.target===field || bar.contains(event.target)) return;
        finish();
    });
    scope.listen(doc,'pointerdown',event=>{
        if (event.target===field || bar.contains(event.target) || event.target===original) return;
        if (!doc.hasFocus() || event.target===doc.body || !boundary?.contains(event.target)) finish();
    },true);
    const living=()=>{
        if (!visible(original,win) || original.disabled || original.readOnly || original.closest('[aria-hidden="true"]')) finish();
    };
    const observer=new win.MutationObserver(living);
    scope.add(()=>observer.disconnect());
    const attributeFilter=['open','hidden','style','class','aria-hidden','disabled','readonly'];
    for (let node=original; node; node=node.parentElement) {
        observer.observe(node,{attributes:true,attributeFilter,childList:true});
        if (node===doc.body) break;
    }
    // iOS versions that chain rubber-band gestures through overflow:hidden still get one scroll surface.
    let touchY;
    scope.listen(doc,'touchstart',event=>{touchY=event.touches[0]?.clientY;},{passive:true});
    scope.listen(doc,'touchmove',event=>{
        const point=event.touches[0];
        if (!layout || !point || event.touches.length!==1 || !event.cancelable) return;
        const delta=point.clientY-touchY;
        touchY=point.clientY;
        if (event.target!==field || (delta>0 && field.scrollTop<=0) ||
            (delta<0 && field.scrollTop+field.clientHeight>=field.scrollHeight-1)) event.preventDefault();
    },{passive:false});
    scope.add(()=>{
        clearTimeout(timer);
        proxyScope?.stop();
        overlay?.remove();
        fold?.stop();
        releaseLayout();
        bar.remove();
    });
    return {owns:node=>node===original || node===field || bar.contains(node),request,stop:scope.stop};
}
