import test from 'node:test';
import assert from 'node:assert/strict';
import {cpSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {spawn,execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<div id="extensionsMenu"></div>
<div id="extensions_settings" style="width:min(100%,860px)"></div>
<div class="extension_block" data-name="/Demo"></div>
<div id="chat"></div>
<div id="toast-container"></div>
<div class="overlay" style="backdrop-filter:blur(25px);position:fixed;inset:0"></div>
<div class="wbo-panel"><div class="glass" style="backdrop-filter:blur(20px)"></div></div>
<div data-chrono-pane><div class="glass" style="backdrop-filter:blur(20px)"></div></div>
<div class="alternate_greetings_list"><textarea>never modify</textarea></div>
<input style="font-size:12px">
<script type="module">
const check=(v,msg)=>{if(!v) throw Error(msg)};
const tick=()=>new Promise(resolve=>setTimeout(resolve,30));
const forbidden=/WBO|Worldbook Organizer|时匣|Chrono|Curio|未知\\s*\\/\\s*未知|🔴|🟡|🟢/i;
try {
 localStorage.clear();
 const original=document.body.innerHTML;
 const {optimize,exempt}=await import('./scripts/extensions/third-party/st-skiff/src/optimizers.js');
 for(const id of ['weg-menu','st-chrono-bar']){
   const div=document.createElement('div');div.id=id;check(exempt(div),'id whitelist');
 }
 for(const key of ['blurGuard','iosTileWake','altGreetingsGuard','preventZoom','reduceMotion']){
   const stop=optimize({[key]:key==='blurGuard'?'disable':true});
   document.querySelector('input').focus();
   if(key==='preventZoom') check(document.querySelector('[data-skiff-zoom]'),'zoom');
   if(key==='altGreetingsGuard'){
     const t=document.querySelector('textarea');
     check(t.hasAttribute('data-skiff-fold'),'fold');
     t.previousSibling.click();check(t.value==='never modify'&&!t.hasAttribute('data-skiff-fold'),'expand');
   }
   if(key==='blurGuard') check(document.querySelectorAll('[data-skiff-blur]').length===1,'whitelist');
   if(key==='reduceMotion') check(document.head.querySelector('style'),'motion');
   document.querySelector('input').blur();
   stop();stop();
   check(document.body.innerHTML===original&&!document.head.querySelector('style'),'residue '+key);
 }
 window.__TAURITAVERN__={version:'2.5.1'};
 const viewport=new EventTarget();
 const listeners=new Map();
 const realAdd=viewport.addEventListener.bind(viewport);
 const realRemove=viewport.removeEventListener.bind(viewport);
 viewport.addEventListener=(name,handler)=>{
   if(!listeners.has(name)) listeners.set(name,new Set());
   listeners.get(name).add(handler);
   realAdd(name,handler);
 };
 viewport.removeEventListener=(name,handler)=>{
   listeners.get(name)?.delete(handler);
   realRemove(name,handler);
 };
 Object.assign(viewport,{offsetTop:0,height:innerHeight});
 Object.defineProperty(window,'visualViewport',{configurable:true,value:viewport});
 const extensionSettings={memory:{secret:'memory-secret'},demo_settings:{secret:'demo-secret'},
   old_large:{secret:'old-config-secret'},old_small:1};
 let saves=0;
 const ctx={extensionSettings,saveSettingsDebounced(){saves++;}};
 window.SillyTavern={getContext:()=>ctx};
 const {enable,disable}=await import('./scripts/extensions/third-party/st-skiff/index.js');
 await tick();
 check(document.querySelector('#extensions_settings').children.length===0,'no settings mount');
 const menuItem=document.querySelector('#extensionsMenu #tauritavern-guard-menu-item');
 check(menuItem,'wand menu entry');
 check(!document.querySelector('#tauritavern-guard'),'lazy modal closed initially');
 menuItem.click();
 await tick();
 const panel=()=>document.querySelector('#tauritavern-guard')?.shadowRoot;
 check(panel(),'modal boot');
 const initialHeight=Math.round(panel().querySelector('.skiff-modal').getBoundingClientRect().height);
 check(panel().querySelector('.skiff-modal').scrollWidth<=panel().querySelector('.skiff-modal').clientWidth+1,'narrow overflow');
 check(!forbidden.test(panel().textContent),'forbidden text initial');
 window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 await tick();
 check(!document.querySelector('#tauritavern-guard'),'escape close');
 check([...listeners.values()].every(items=>!items.size),'viewport listeners detached on close');
 menuItem.click();
 await tick();
 check(panel(),'reopen modal');
 panel().querySelector('.skiff-backdrop').click();
 await tick();
 check(!document.querySelector('#tauritavern-guard'),'backdrop close');
 menuItem.click();
 await tick();
 function click(text) {
   const b=[...panel().querySelectorAll('button')].find(n=>n.textContent.trim()===text);
   check(b,'missing '+text);b.click();
   if(panel()) {
     const m=panel().querySelector('.skiff-modal');
     check(m.scrollWidth<=m.clientWidth+1,'overflow '+text);
     check(Math.abs(Math.round(m.getBoundingClientRect().height)-initialHeight)<=2,'fixed height '+text);
     check(!forbidden.test(panel().textContent),'forbidden text '+text);
   }
 }
 click('设置'); click('低内存 iOS');
 click('深色');
 check(getComputedStyle(panel().querySelector('.skiff-backdrop')).backgroundColor==='rgba(0, 0, 0, 0.18)','dark backdrop ceiling');
 click('浅色');
 check(getComputedStyle(panel().querySelector('.skiff-backdrop')).backgroundColor==='rgba(0, 0, 0, 0)','clear light backdrop');
 click('工具');
 check(panel().textContent.includes('OnlyRegistry'),'real host module');
 const fallback=panel().textContent.includes('请打开宿主');
 check(!fallback,'installed catalog');
 check(document.querySelector('[data-skiff-fold]'),'recipe');
 click('批量分组');
 click('全选当前');
 click('优先更新');
 click('完成');
 click('优化');
 check(panel().querySelector('.badge'),'avoidance');
 check(panel().textContent.includes('防白屏重绘'),'friendly guard copy');
 for(const el of [...panel().querySelectorAll('input')]) check(el.checked!==undefined,'checkbox');
 click('工具'); click('通知拦截');
 panel().querySelector('input[type=checkbox]').click();
 const demoSelect=panel().querySelector('select[aria-label="Demo 通知策略"]');
 check(demoSelect,'direct extension notice select');
 if(matchMedia('(pointer: coarse), (max-width: 639px)').matches) {
   for(const control of [demoSelect,panel().querySelector('[aria-label="筛选扩展或脚本"]')]) {
     check(getComputedStyle(control).fontSize==='16px'&&getComputedStyle(control).minHeight==='40px','mobile pills and search retain 16px');
   }
 }
 demoSelect.value='inbox';demoSelect.dispatchEvent(new Event('change'));
 const scriptSelect=panel().querySelector('select[aria-label="酒馆助手脚本 通知策略"]');
 check(scriptSelect,'script notice select');
 scriptSelect.value='mute';scriptSelect.dispatchEvent(new Event('change'));
 const noticeSearch=panel().querySelector('[aria-label="筛选扩展或脚本"]');
 noticeSearch.focus();
 const container=document.querySelector('#toast-container');
 container.innerHTML='<div class="toast-info">Demo 有新版本</div><div class="toast-info">酒馆助手 脚本「状态栏」有新版本</div><div class="toast-info">授权 Demo 有新版本</div>';
 await tick();
 check(container.children.length===1&&container.textContent.startsWith('授权'),'toast filter');
 check(panel().activeElement===noticeSearch,'background updates keep focused search');
 noticeSearch.blur();
 await tick();
 check(panel().textContent.includes('放行提示'),'inbox');
 container.replaceChildren();
 click('工具'); click('配置清理');
 const backdrop=panel().querySelector('.skiff-backdrop');
 check(panel().querySelectorAll('.skiff-nav button').length===4,'cleanup is a tool, no top-level tab');
 check(!panel().textContent.includes('old-config-secret'),'configuration values are private');
 const field=panel().querySelector('[aria-label="搜索配置键"]');
 if(matchMedia('(pointer: coarse), (max-width: 639px)').matches) {
   check(getComputedStyle(field).fontSize==='16px'&&getComputedStyle(field).minHeight==='40px','mobile input style');
 } else check(getComputedStyle(field).fontSize==='13.5px','desktop input size');
 const checkBox=key=>panel().querySelector('[aria-label="勾选配置 '+key+'"]');
 check(checkBox('memory').disabled&&checkBox('demo_settings').disabled,'protected config checkboxes');
 const seenScroll=[];
 field.scrollIntoView=opts=>seenScroll.push(opts);
 field.focus();
 field.value='old_';
 field.dispatchEvent(new Event('input',{bubbles:true}));
 check(checkBox('old_large')&&!checkBox('memory'),'live filter');
 viewport.height=310;
 viewport.offsetTop=42;
 viewport.dispatchEvent(new Event('resize'));
 viewport.dispatchEvent(new Event('scroll'));
 await new Promise(resolve=>setTimeout(resolve,180));
 check(panel().querySelector('.skiff-backdrop')===backdrop&&panel().activeElement===field&&field.value==='old_','keyboard keeps focused DOM');
 const viewportRect=backdrop.getBoundingClientRect();
 const dialogRect=panel().querySelector('.skiff-modal').getBoundingClientRect();
 check(viewportRect.top===42&&viewportRect.height===310&&dialogRect.height===286,'keyboard viewport size and offset');
 check(seenScroll.length>=2&&seenScroll.every(o=>o.block==='center'&&o.behavior==='smooth'),'focus scroll animation and settling');
 viewport.height=innerHeight;
 viewport.offsetTop=0;
 viewport.dispatchEvent(new Event('resize'));
 await tick();
 field.blur();
 checkBox('old_large').click();
 let backup;
 const capture=e=>{
   const anchor=e.composedPath().find(n=>n.tagName==='A'&&n.download==='skiff-config-backup.json');
   if(!anchor) return;
   e.preventDefault();
   backup=fetch(anchor.href).then(r=>r.json());
 };
 document.addEventListener('click',capture);
 click('导出所选备份 JSON');
 const exported=await backup;
 document.removeEventListener('click',capture);
 check(Object.keys(exported).join()==='old_large'&&exported.old_large.secret==='old-config-secret','only selected configuration exported');
 const savesBefore=saves;
 click('清理所选（1 项）');
 check(Object.hasOwn(extensionSettings,'old_large')&&saves===savesBefore,'first click cannot delete');
 click('取消');
 check(Object.hasOwn(extensionSettings,'old_large'),'cancel leaves configuration');
 click('清理所选（1 项）');click('确认清理');
 await tick();
 check(!Object.hasOwn(extensionSettings,'old_large')&&extensionSettings.old_small===1&&extensionSettings.memory.secret==='memory-secret'&&saves===savesBefore+1,'only selected key deleted and saved');
 check(panel().querySelector('output').textContent.includes('预计释放'),'shows estimated freed bytes');
 const saveSettingsDebounced=ctx.saveSettingsDebounced;
 ctx.saveSettingsDebounced=null;
 click('重新扫描');
 check(checkBox('old_small').disabled&&panel().textContent.includes('只读或保存接口不可用'),'read-only context cannot select or delete');
 ctx.saveSettingsDebounced=saveSettingsDebounced;
 click('体检');click('开始体检');
 check(panel().querySelectorAll('.skiff-metric').length===4,'health 2x2 metrics');
 check(panel().querySelector('.skiff-detail'),'expandable health detail');
 click('已开启 · 限制重模糊');
 check(panel().textContent.includes('已关闭「限制重模糊」'),'quick toggle off feedback');
 click('限制重模糊');
 check(panel().textContent.includes('已开启 · 限制重模糊'),'quick toggle on feedback');
 click('安全模式'); disable();
 await tick();
 check(document.body.innerHTML===original&&!document.head.querySelector('style'),'global residue');
 check([...listeners.values()].every(items=>!items.size),'viewport listeners detached in safety mode');
 await enable(window,false);await tick();
 check(!document.querySelector('#tauritavern-guard-menu-item'),'persistent safety');
 await enable();await enable();await tick();
 check(document.querySelectorAll('#tauritavern-guard-menu-item').length===1,'re-enable');
 disable();
 check(document.body.innerHTML===original,'final cleanup');
 if(matchMedia('(pointer: coarse), (max-width: 768px)').matches) {
   const {lifetime}=await import('./scripts/extensions/third-party/st-skiff/src/lifetime.js');
   const {installMobileEditor}=await import('./scripts/extensions/third-party/st-skiff/src/mobile-editor.js');
   const {measureCaret}=await import('./scripts/extensions/third-party/st-skiff/src/editor-caret.js');
   const popup=document.createElement('div');
   popup.id='completion_prompt_manager_popup';
   popup.innerHTML='<div><label>名称 <input></label></div><div><div role="toolbar">既有工具</div><textarea rows="8" style="display:block;width:100%;line-height:20px"></textarea></div><button type="button">保存</button>';
   popup.style.cssText='position:fixed;inset:0 auto auto 0;width:100%;height:100%;box-sizing:border-box';
   document.body.append(popup);
   const text=popup.querySelector('textarea');
   const base=Array.from({length:120},(_,i)=>'行 '+i).join(String.fromCharCode(10));
   text.value=base;
   const before=popup.outerHTML;
   const vv=new EventTarget();
   Object.assign(vv,{height:340,offsetTop:28});
   Object.defineProperty(window,'visualViewport',{configurable:true,value:vv});
   let copied='',inputs=0,changes=0,denyRead=false,denyWrite=false;
   document.execCommand=command=>{
     check(command==='copy','fallback command');
     const buffer=document.querySelector('.skiff-editor-copy-buffer');
     copied=buffer?.value??'';
     return !!buffer;
   };
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
     writeText:async value=>{if(denyWrite) throw Error();copied=value;},
     readText:async()=>{if(denyRead) throw Error();return 'Pasted';}
   }});
   text.addEventListener('input',()=>inputs++);
   text.addEventListener('change',()=>changes++);
   const life=lifetime();
   installMobileEditor(life,{editorMode:'fold'},window);
   text.focus();
   text.setSelectionRange(base.indexOf('行 100'),base.indexOf('行 100'));
   text.click();
   vv.dispatchEvent(new Event('resize'));
   await new Promise(resolve=>setTimeout(resolve,175));
   const toolbar=()=>document.querySelector('.skiff-editor-bar');
   const press=label=>{
     const b=[...toolbar().querySelectorAll('button')].find(n=>n.textContent===label);
     check(b,'editor action '+label);
     const event=new PointerEvent('pointerdown',{cancelable:true,bubbles:true});
     b.dispatchEvent(event);
     check(event.defaultPrevented,'toolbar retains focus');
     b.click();
   };
   const caret=measureCaret(text,text.selectionStart);
   const ratio=(caret-text.scrollTop)/text.clientHeight;
   check(text.scrollTop>1500&&ratio>=.40&&ratio<=.45,'caret follows lower row');
   check(popup.getBoundingClientRect().top===28&&popup.clientHeight===340,'visualViewport fit');
   check(getComputedStyle(popup.firstElementChild).display==='none','metadata folded');
   check(popup.querySelector('[role=toolbar]').getClientRects().length&&popup.lastElementChild.getClientRects().length,'host toolbar and save survive');
   text.setSelectionRange(0,3);
   document.dispatchEvent(new Event('selectionchange'));
   press('收起键盘');
   text.setSelectionRange(5,5);
   press('复制');
   await tick();
   check(copied===base.slice(0,3),'cached range after blur');
   denyWrite=true;copied='';
   press('复制'); await tick();
   check(copied===base.slice(0,3)&&!document.querySelector('.skiff-editor-copy-buffer'),'clipboard fallback after blur');
   denyWrite=false;
   press('剪切'); await tick();
   check(text.value===base.slice(3)&&inputs===1&&changes===1,'cut and host events');
   press('粘贴'); await tick();
   check(text.value.startsWith('Pasted'),'paste sync');
   denyRead=true;
   press('粘贴'); await tick();
   check(toolbar().textContent.includes('无法读取剪贴板')&&inputs===2,'paste permission hint');
   press('全屏编辑'); await new Promise(resolve=>setTimeout(resolve,150));
   const proxy=document.querySelector('.skiff-editor-proxy');
   check(proxy?.value===text.value,'focus mode clone');
   const save=popup.lastElementChild;
   const saveRect=save.getBoundingClientRect();
   check(document.elementFromPoint(saveRect.left+2,saveRect.top+2)===save,'native save stays clickable');
   proxy.value='from focus mode';
   proxy.dispatchEvent(new Event('input',{bubbles:true}));
   check(text.value===proxy.value&&inputs===3&&changes===3,'focus writes and dispatches');
   text.value='from host';
   text.dispatchEvent(new Event('change',{bubbles:true}));
   check(proxy.value===text.value,'focus reads host');
   press('退出全屏');
   popup.hidden=true;
   await tick();
   check(!toolbar()&&!document.querySelector('[data-skiff-editor-lock]'),'popup closes session');
   popup.hidden=false;
   life.stop();
   check(popup.outerHTML===before,'mobile editor restores markup');
   popup.remove();
 }
 document.title='PASS';
} catch(err) {document.title='FAIL '+err.message}
</script>`;
const browser=process.env.SKIFF_CHROMIUM||'chromium';
test('真实 DOM 下四栏导航、配置清理、键盘视口、通知、长文本编辑与全局清理',async t=>{
    const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
    execFileSync(process.execPath,['--input-type=module','--check'],{input:script});
    const profile=mkdtempSync(join(tmpdir(),'skiff-'));
    const dir=join(profile,'scripts/extensions/third-party/st-skiff');
    cpSync('src',join(dir,'src'),{recursive:true});
    cpSync('index.js',join(dir,'index.js'));
    cpSync('style.css',join(dir,'style.css'));
    writeFileSync(join(profile,'scripts/extensions.js'),'export const extensionNames=["third-party/Demo","third-party/OnlyRegistry"]; export const extensionTypes={"third-party/Demo":"local"};');
    writeFileSync(join(profile,'test.html'),html);
    const proc=spawn(browser,['--headless','--no-sandbox','--disable-gpu','--disable-background-networking',
        '--allow-file-access-from-files','--remote-debugging-port=0','--user-data-dir='+join(profile,'browser'),'about:blank'],
        {stdio:['ignore','ignore','pipe']});
    let ws;
    t.after(async()=>{
        ws?.close();
        if(proc.exitCode===null) {proc.kill();await new Promise(resolve=>proc.once('exit',resolve));}
        rmSync(profile,{recursive:true,force:true,maxRetries:3});
    });
    const endpoint=await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('Browser startup timed out')),10000);
        let log='';
        proc.once('error',err=>{clearTimeout(timeout);reject(err);});
        proc.stderr.on('data',chunk=>{
            log+=chunk;
            const url=log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
            if(url) {clearTimeout(timeout);resolve(url);}
        });
    });
    ws=new WebSocket(endpoint);
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
    let sequence=0;
    const pending=new Map();
    ws.onmessage=e=>{
        const msg=JSON.parse(e.data);
        if(!msg.id) return;
        const request=pending.get(msg.id);
        if(!request) return;
        clearTimeout(request.timer);
        pending.delete(msg.id);
        if(msg.error) request.reject(Error(msg.error.message));else request.resolve(msg.result);
    };
    function send(method,params={},sessionId) {
        return new Promise((resolve,reject)=>{
            const id=++sequence;
            const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},10000);
            pending.set(id,{resolve,reject,timer});
            ws.send(JSON.stringify({id,method,params,sessionId}));
        });
    }
    for(const [width,height] of [[320,700],[390,844],[414,896],[844,390],[768,1024],[1920,1080]]) {
        const {targetId}=await send('Target.createTarget',{url:'about:blank'});
        const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sessionId);
        if (height===390) await send('Emulation.setTouchEmulationEnabled',{enabled:true},sessionId);
        await send('Page.navigate',{url:'file://'+join(profile,'test.html')},sessionId);
        let title='';
        const until=Date.now()+10000;
        while(!title&&Date.now()<until) {
            const {result}=await send('Runtime.evaluate',{expression:'document.title',returnByValue:true},sessionId);
            title=result.value;
            if(!title) await new Promise(resolve=>setTimeout(resolve,30));
        }
        assert.equal(title,'PASS',width+'x'+height);
        await send('Target.closeTarget',{targetId});
    }
});
