import test from 'node:test';
import assert from 'node:assert/strict';
import {cpSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {spawn} from 'node:child_process';


import {tmpdir} from 'node:os';
import {join} from 'node:path';

const html=`<!doctype html><meta charset="utf-8">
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
try {
 localStorage.clear();
 const original=document.body.innerHTML;
 const {optimize}=await import('./scripts/extensions/third-party/st-skiff/src/optimizers.js');
 const {exempt}=await import('./scripts/extensions/third-party/st-skiff/src/optimizers.js');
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
 const {enable,disable}=await import('./scripts/extensions/third-party/st-skiff/index.js');
 await tick();
 const panel=()=>document.querySelector('#tauritavern-guard')?.shadowRoot;
 check(panel(),'boot');
 check(panel().querySelector('section').scrollWidth<=panel().host.clientWidth,'narrow overflow');
 function click(text) {
   const b=[...panel().querySelectorAll('button')].find(n=>n.textContent===text);
   check(b,'missing '+text);b.click();
   if(panel()) check(panel().querySelector('section').scrollWidth<=panel().host.clientWidth,'overflow '+text);
 }
 panel().querySelector('summary').click();
 const summary=panel().querySelector('summary');
 summary.click();summary.click();
 click('配方'); click('低内存 iOS');
 click('扩展');
 check(panel().textContent.includes('OnlyRegistry'),'real host module');
 const fallback=panel().textContent.includes('请打开宿主');
 check(!fallback,'installed catalog');
 check(document.querySelector('[data-skiff-fold]'),'recipe');
 click('护航');
 check(panel().querySelector('.badge'),'avoidance');
 for(const el of [...panel().querySelectorAll('input')]) check(el.checked!==undefined,'checkbox');
 click('通知');
 panel().querySelector('input[type=checkbox]').click();
 panel().querySelector('input[placeholder]').value='Demo';
 click('添加规则');
 const select=panel().querySelector('select');
 select.value='inbox';select.dispatchEvent(new Event('change'));
 const container=document.querySelector('#toast-container');
 container.innerHTML='<div class="toast-info">Demo 有新版本</div><div class="toast-info">授权 Demo 有新版本</div>';
 await tick();
 check(container.children.length===1&&container.textContent.startsWith('授权'),'toast filter');
 check(panel().textContent.includes('放行提示'),'inbox');
 container.replaceChildren();
 click('体检');click('开始体检');
 check(panel().textContent.includes('重模糊'),'health');
 click('关闭轻舟 · 安全模式'); disable();
 await tick();
 check(document.body.innerHTML===original&&!document.head.querySelector('style'),'global residue');
 await enable(window,false);await tick();
 check(!document.querySelector('#tauritavern-guard'),'persistent safety');
 await enable();await enable();await tick();
 check(document.querySelectorAll('#tauritavern-guard').length===1,'re-enable');
 disable();
 check(document.body.innerHTML===original,'final cleanup');
 document.title='PASS';
} catch(err) {document.title='FAIL '+err.message}
</script>`;
const browser=process.env.SKIFF_CHROMIUM||'chromium';
test('真实 DOM 下独立开关、白名单、配方、通知与全局幂等清理',async t=>{
    const profile=mkdtempSync(join(tmpdir(),'skiff-'));
    const dir=join(profile,'scripts/extensions/third-party/st-skiff');
    cpSync('src',join(dir,'src'),{recursive:true});
    cpSync('index.js',join(dir,'index.js'));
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
    for(const [width,height] of [[320,700],[414,896],[844,390],[768,1024],[1920,1080]]) {
        const {targetId}=await send('Target.createTarget',{url:'about:blank'});
        const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sessionId);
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
