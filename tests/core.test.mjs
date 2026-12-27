import test from 'node:test';
import assert from 'node:assert/strict';
import {derive,contrast,palettes} from '../src/theme.js';
import {clean,serialize,parseRecipe,recipe,storage} from '../src/settings.js';
import {ring,previous,track} from '../src/blackbox.js';
import {detect,radius,formatReport} from '../src/diagnostics.js';
import {assign,targets,organize,checkVersions} from '../src/ext-manager.js';
import {decide,identify,sanitizeLedger} from '../src/update-notice-guard.js';
import {lifetime} from '../src/lifetime.js';

test('全色板与极端色对比度，色相通道次序一致',()=>{
    for(const hex of [...Object.values(palettes),'#000000','#ffffff','#ff0000','#ffff00','#00ffff','#0000ff','#00ff00','#ff00ff'])
        for(const dark of [true,false]) {
            const {accent,ink,base,card,on}=derive(hex,dark);
            for(const bg of [base,card]) for(const fg of [ink,accent]) assert.ok(contrast(bg,fg)>=4.5);
            assert.ok(contrast(on,accent)>=4.5);
            for(const c of [base,card,ink]) for(let i=0;i<3;i++)
                assert.ok((c[i]-c[0])*(accent[i]-accent[0])>=0);
        }
});
test('严格配方清洗与回环',()=>{
    const data=clean({box:'true',mode:'deep',blurGuard:true,color:'red',x:1,
        groups:[{name:'a'},{name:'a'},null,{}], entries:[{id:'ok',group:'b',policy:'bad'},{id:'<div>'}],
        rules:[{keyword:'test',policy:'3',excess:true},{keyword:'://'}]});
    assert.equal(data.box,false);
    assert.equal(data.blurGuard,'off');
    assert.equal(data.groups.length,1);
    assert.deepEqual(data.entries,[{id:'ok',group:'',policy:'normal'}]);
    assert.deepEqual(data.rules,[{keyword:'test',policy:'3'}]);
    assert.ok(!('x' in data));
    assert.deepEqual(parseRecipe(serialize(data)),data);
    for(const bad of ['[]','{}','null','{"schema":2}','?']) assert.throws(()=>parseRecipe(bad));
    assert.equal(recipe('ios-low-mem').blurGuard,'cap');
    assert.equal(recipe('diag-only').reduceMotion,false);
    assert.equal(recipe('balanced').reduceMotion,true);
});
test('TT 存储、设置和本地日志回退',async()=>{
    const local=new Map();
    const adapter={getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)};
    const ctx={extensionSettings:{},saveSettingsDebounced(){}};
    let data;
    const store={tryGetJson:async()=>({found:true,value:data}),setJson:async x=>{data=x.value;}};
    const db=storage(store,ctx,adapter);
    await db.write('prefs',1);
    assert.equal(await db.read('prefs'),1);
    assert.deepEqual(ctx.extensionSettings,{});
    const fallback=storage(null,ctx,adapter);
    await fallback.write('prefs',2);
    await fallback.write('log',[3]);
    assert.equal(await fallback.read('prefs'),2);
    assert.deepEqual(await fallback.read('log'),[3]);
    assert.equal(local.size,1);
});
test('分组排序、搜索、优先与跳过冲突',()=>{
    const p=clean();
    p.groups[0].policy='first';p.groups[3].policy='skip';
    const ids=['a','b','c','d','e'];
    assign(p,'b',{group:'优先更新'});
    assign(p,'c',{group:'暂不更新',policy:'first'});
    assign(p,'d',{group:'优先更新',policy:'skip'});
    assign(p,'e',{policy:'first'});
    assert.deepEqual(targets(ids,p,true),['b','e']);
    assert.deepEqual(targets(ids,p,false),['b','e','a']);
    assert.equal(organize(ids,p,'更新')[0].items.length,2);
    assign(p,'b',{group:'日常常用'});
    assert.deepEqual(targets(ids,p,true),['e']);
});
test('检查仅请求目标的只读版本端点，可中断',async t=>{
    const controller=new AbortController(),results=[];
    t.mock.method(globalThis,'fetch',async(path,opt)=>{
        assert.equal(path,'/api/extensions/version');
        assert.deepEqual(JSON.parse(opt.body),{extensionName:'/x',global:true});
        return {ok:true,json:async()=>({isUpToDate:false})};
    });
    await checkVersions(['x','y'],new Map([['x',{type:'global'}]]),{getRequestHeaders:()=>({})},controller.signal,
        (id,r)=>{results.push([id,r]);controller.abort();});
    assert.deepEqual(results,[['x','可更新']]);
});
test('更新判定拒绝删除、保存错误和 TT 授权，并支持酒馆助手脚本更新',()=>{
    const names=['ABC','酒馆助手脚本'];
    for(const msg of ['确认删除 ABC 有新版本','保存失败 ABC 有新版本','授权 ABC 有新版本','ABC 有新版本，是否信任','ABC update available grant permission','XYZ 有新版本','删除脚本「测试」有新版本'])
        assert.equal(identify(msg,names),undefined);
    assert.equal(identify('插件 ABC 有新版本 v2.5.1',names),'ABC');
    assert.equal(identify('ABC update available',names),'ABC');
    assert.equal(identify('酒馆助手 脚本「状态栏」有新版本 v1.2.0',names),'酒馆助手脚本');
    assert.equal(identify('全局脚本「美化」有可用更新',names),'酒馆助手脚本');
    assert.equal(identify('酒馆助手 有新版本 v3.1.0',names),'酒馆助手脚本');
});
test('直接选择的扩展通知策略优先于旧关键词规则',()=>{
    const broader={keyword:'demo',policy:'mute'};
    const exact={keyword:'Demo Tool',policy:'normal'};
    assert.equal(decide('Demo Tool',[broader,exact],sanitizeLedger(null),1),'show');
    assert.equal(decide('Demo Extra',[broader,exact],sanitizeLedger(null),1),'mute');
});
for(const policy of ['3','7','30','mute','inbox','normal']) test('更新频率 '+policy,()=>{
    const ledger=sanitizeLedger(null);
    const run=now=>decide('ABC',[{keyword:'ab',policy}],ledger,now);
    assert.equal(run(1),policy==='mute'?'mute':policy==='inbox'?'inbox':'show');
    assert.equal(run(2),policy==='mute'?'mute':policy==='normal'?'show':'inbox');
    if(+policy) assert.equal(run(+policy*86400000+1),'show');
    if(policy==='mute') assert.equal(ledger.inbox.length,0);
});
test('宿主分代与同类优化插件避让，禁用状态优先且不包含无关插件',()=>{
    assert.equal(detect({}).tier,'ST');
    for(const [version,tier] of [['2.3','<2.4'],['2.4.1','2.4'],['2.5.1','≥2.5'],['2.10.0','≥2.5']])
        assert.equal(detect({__TAURITAVERN__:{version}}).tier,tier);
    const ids=['third-party/ST-BaiBai-Tools','cocktail','baibaitt','cocktail-plus','omnic-core-engine','st-mate','snapshot','wbo'];
    const env=detect({__TAURITAVERN__:{version:'2.5.1'}},ids,['st-mate']);
    assert.equal(env.plugins.length,6);
    assert.deepEqual(detect({},[],['st-mate']).plugins,[]);
    assert.ok(env.hints.preventZoom.includes('柏宝箱'));
    assert.ok(env.hints.iosTileWake.includes('鸡尾酒'));
    assert.ok(!env.hints.blurGuard.includes('砚台'));
    assert.ok(!env.plugins.some(p=>['wbo','snapshot'].includes(p.id)));
    assert.equal(radius('saturate(2) blur(22px)'),22);
});
test('AI 脱敏诊断报告包含区域分布、重模糊与长任务且无敏感内容',()=>{
    const report=formatReport({
        version:'0.1.0',
        environment:{host:'TT',version:'2.4.0',tier:'2.4',plugins:[],hints:{}},
        stats:{
            nodes:12578,filters:94,heavy:1,largeText:1,images:0,score:'🔴 高',
            detail:{
                scanMs:18,hiddenNodes:2400,willChange:6,animated:3,
                regions:[{label:'聊天消息区',target:'#chat',nodes:6400,pct:50.9}],
                filterHotspots:[{label:'扩展设置区 › .drawer',target:'.drawer',count:42,maxBlur:10}],
                topPanels:[{label:'扩展面板 › #sk-private',target:'#sk-private',nodes:200,pct:1.6}],
                heavyItems:[{label:'页面浮层/顶层 › .overlay',target:'div.overlay.sk-private',blurPx:25,visible:true,count:1}],
                largeTextItems:[{label:'其他开场白编辑区',target:'.alternate_greetings_list',chars:24000}],
                imageItems:[],
            },
        },
        events:[{type:'long',at:100,value:240},{type:'growth',at:200,value:620,url:'https://secret.example'}],
    });
    assert.ok(report.includes('页面元素分布'));
    assert.ok(report.includes('聊天消息区（#chat）：6400 个元素'));
    assert.ok(report.includes('页面浮层/顶层 › div.overlay × 1：blur(25px)'));
    assert.ok(report.includes('主线程卡顿（>100ms）：1 次，最长 240ms'));
    assert.ok(report.includes('其他开场白编辑区（.alternate_greetings_list）'));
    assert.ok(report.includes('单批最高 +620'));
    assert.ok(report.includes('扩展面板 › 元素：200 个元素'));
    assert.ok(!report.includes('sk-private'));
    assert.ok(!report.includes('secret.example'));
    assert.ok(report.includes('```json'));
});
test('日志只接受固定字段，环形上限与疑似闪退',()=>{
    const secret='聊天内容 sk-secret 人设 世界书 https://key';
    const events=ring(Array.from({length:500},(_,i)=>({type:'error',at:i*1000,kind:secret,stack:secret,url:secret})));
    assert.equal(events.length,30);
    assert.ok(Buffer.byteLength(JSON.stringify(events))<10000);
    assert.ok(!JSON.stringify(events).includes('secret'));
    assert.equal(previous(events).length,16);
    assert.deepEqual(previous([...events,{type:'exit',at:500000}]),[]);
    assert.equal(previous([{type:'start',at:1}]).length,1);
});
test('异常对象不落盘，退出后释放监听与定时器',()=>{
    globalThis.window=new EventTarget();
    globalThis.document=new EventTarget();
    const scope=lifetime(),saved=[];
    const read=track(scope,{write:(k,value)=>saved.push(value)},[],false);
    window.dispatchEvent(Object.assign(new Event('error'),{error:new TypeError('secret')}));
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'),{reason:{name:'secret'}}));
    scope.stop();scope.stop();
    window.dispatchEvent(new Event('pageshow'));
    assert.deepEqual(read().map(r=>r.type),['start','error','rejection','exit']);
    assert.equal(saved.length,2);
    assert.ok(!JSON.stringify(saved).includes('secret'));
});
test('释放过程中一个模块报错不影响其他清理',()=>{
    const scope=lifetime(),seen=[];
    scope.add(()=>seen.push('one'));
    scope.add(()=>{throw Error();});
    scope.add(()=>seen.push('two'));
    scope.stop();
    scope.add(()=>seen.push('late'));
    assert.deepEqual(seen,['two','one','late']);
});
test('恶意日志、负数与大数仍有严格体积边界',()=>{
    const dirty=ring([{type:'unknown',at:1},{type:'start',at:-1},
        ...Array.from({length:30},()=>({type:'long',at:Number.MAX_SAFE_INTEGER,value:1e100}))]);
    assert.equal(dirty.length,30);
    assert.ok(Buffer.byteLength(JSON.stringify(dirty))<10000);
    assert.ok(dirty.every(e=>e.value<=9999999));
});
