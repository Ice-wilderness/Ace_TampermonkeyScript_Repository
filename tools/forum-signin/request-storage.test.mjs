import assert from 'node:assert/strict';
import { createFixture } from './fixture.mjs';

// 绯月游客页也包含顶栏容器；回包跳转、原地址登录表单和前台登录页均应停在需登录。
const kfLoginHtml = '<div id="kf_topuser"><a href="login.php">登录 | 注册</a></div><div id="kf_information">会员登录</div><form action="login.php?" name="login"><input name="pwuser"><input type="password" name="pwpwd"></form>';
const kfGrowthHtml = '<a href="login.php?action=quit">退出</a><a href="kf_growup.php?ok=3&safeid=sample">领取</a>';
for (const checkOnly of [false, true]) {
    for (const [html, finalUrl] of [[kfLoginHtml, 'https://bbs.99gal.com/login.php'], [kfLoginHtml, 'https://bbs.99gal.com/kf_growup.php'], ['', 'https://bbs.99gal.com/login.php?forward=growup']]) {
        let requests = 0;
        const kf = await createFixture({ request: details => {
            requests++;
            queueMicrotask(() => details.onload({ status: 200, finalUrl, response: new TextEncoder().encode(html).buffer, responseHeaders: 'content-type: text/html; charset=utf-8' }));
            return { abort() {} };
        } });
        await kf.run(`runDirectTarget(getBuiltInTargets().find(t=>t.id==='kfpromax'),undefined,${checkOnly})`);
        assert.equal(kf.run("getRawTargetStatus('kfpromax').status"), 'needs-login');
        assert.equal(kf.run("getRawTargetStatus('kfpromax').reasonCode"), 'login');
        assert.equal(requests, 1, '游客只请求一次，不重试或领取奖励');
        assert.notEqual(kf.run("getData('kfpromax')"), kf.run('getToday()'));
    }
}
const kfPage = await createFixture();
kfPage.context.location = { hostname: 'bbs.99gal.com', href: 'https://bbs.99gal.com/login.php', pathname: '/login.php', search: '' };
kfPage.context.document.documentElement.innerHTML = kfLoginHtml;
await kfPage.run("siteConfigs.find(s=>s.key==='kfpromax').run(startSignDebugCapture('kfpromax','绯月','page'))");
assert.equal(kfPage.run("getRawTargetStatus('kfpromax').status"), 'needs-login');
assert.equal(kfPage.context.location.href, 'https://bbs.99gal.com/login.php', '登录页不再跳回成长奖励页');

for (const expired of [false, true]) {
    let requests = 0;
    const kf = await createFixture({ fetch: async url => {
        requests++;
        const response = new Response(expired && requests === 2 ? kfLoginHtml : requests === 1 ? kfGrowthHtml : '领取成功');
        Object.defineProperty(response, 'url', { value: expired && requests === 2 ? 'https://bbs.99gal.com/login.php' : url });
        return response;
    } });
    kf.context.location.hostname = 'bbs.99gal.com';
    await kf.run("runKfpromaxApiSign(startSignDebugCapture('kfpromax','绯月','page-api'))");
    assert.equal(kf.run("getRawTargetStatus('kfpromax').status"), expired ? 'needs-login' : 'success');
    assert.equal(requests, 2, '登录有效正常领取，提交时失效则报告需登录');
}
const kfCheck = await createFixture({ request: details => {
    queueMicrotask(() => details.onload({ status: 200, response: new TextEncoder().encode(kfGrowthHtml).buffer, responseHeaders: '' }));
    return { abort() {} };
} });
kfCheck.run("globalThis.kfContext=startSignDebugCapture('kfpromax','绯月','check')");
await kfCheck.run('runKfpromaxApiSign(kfContext,true)');
assert.equal(kfCheck.run('kfContext.unsignedConfirmed'), true, '退出链接与奖励链接仍能确认已登录且未领取');

let late, aborted = 0;
const timeout = await createFixture({ request: details => { late = details; return { abort() { aborted++; } }; } });
const request = timeout.run("gmRequest({url:'https://feixueacg.org/check'})");
const rejected = assert.rejects(request, error => error.reasonCode === 'timeout');
await timeout.tick(20001);
await rejected;
assert.equal(aborted, 1);
late.onload({ status: 200, responseText: '迟到', responseHeaders: '' });
assert.equal(timeout.timers.size, 0);
const hangingBody = await createFixture();
const bodyPromise = hangingBody.run("fetchBuffered(async()=>({status:200,headers:new Headers(),arrayBuffer:()=>new Promise(()=>{})}),'https://example.test/',{})");
const bodyRejected = assert.rejects(bodyPromise, error => error.reasonCode === 'timeout');
await hangingBody.tick(20001); await bodyRejected;
assert.equal(hangingBody.timers.size, 0);
const throwing = await createFixture({ request: () => { throw new Error('网络不可用'); } });
await assert.rejects(throwing.run("gmRequest({url:'https://example.test/'})"), /网络不可用/);
assert.equal(throwing.timers.size, 0);
for (const [status, text, code] of [[401, '', 'login'], [403, 'captcha', 'captcha'], [403, '', 'permission'], [429, '', 'temporary'], [500, '', 'temporary'], [404, '', 'adaptation']]) {
    assert.equal(timeout.run(`classifyHttpResponse(${status},${JSON.stringify(text)}).reasonCode`), code);
}
assert.equal(timeout.run("classifyHttpResponse(429,'','Retry-After: 99999').retryAfterMs"), 60000);
await assert.rejects(timeout.run("fetchBuffered(async()=>new Response('Not found',{status:404}),'https://example.test/',{})"), error => error.httpStatus === 404 && error.reasonCode === 'adaptation');

// 用户403回包只有JS跳转和统计beacon，不足以证明有验证码。
const redirectHtml = '<html><meta charset="utf-8"><title></title><div></div></html><script>window.location.href="/k_misign-sign.html";</script><script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon=\'{"token":"BEACON_SECRET"}\'></script>';
timeout.context.redirectHtml = redirectHtml;
assert.equal(timeout.run("classifyHttpResponse(403,redirectHtml,'server:cloudflare').reasonCode"), 'permission');
assert.equal(timeout.run("classifyHttpResponse(200,redirectHtml,'server:cloudflare')"), null);
for (const marker of ['<script src="/cdn-cgi/challenge-platform/test.js"></script>', '<script>window._cf_chl_opt={};</script>']) {
    timeout.context.challengeHtml = marker;
    assert.equal(timeout.run("classifyHttpResponse(403,challengeHtml).reasonCode"), 'captcha');
}
assert.equal(timeout.run("classifyHttpResponse(403,'','server:cloudflare\\r\\ncf-mitigated: challenge\\r\\n').reasonCode"), 'captcha');
const redirect = await createFixture({ request: details => {
    queueMicrotask(() => details.onload({ status: 403, responseText: redirectHtml, responseHeaders: 'content-type: text/html; charset=utf8' }));
    return { abort() {} };
} });
await redirect.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'))");
assert.equal(redirect.run("getRawTargetStatus('sijishe').status"), 'opened');
assert.equal(redirect.run("buildSignDebugExport('sijishe').logs[0].reason.reasonCode"), 'permission');
assert.equal(redirect.run("buildSignDebugExport('sijishe').logs[0].entries.length"), 1, '仅尝试读取页面，未重试或提交签到');
assert.equal(redirect.run("buildSignDebugExport('sijishe').logs[0].entries[0].status"), 403);
assert.ok(!JSON.stringify(redirect.run("buildSignDebugExport('sijishe')")).includes('BEACON_SECRET'));
assert.equal(redirect.tabs.length, 1, '直签403后自动接续页面，无需第二次点击');
assert.equal(redirect.tabs[0].details.active, true, '需前台处理时实际激活标签');
assert.equal(redirect.run("getTaskLease('sijishe').kind"), 'page');
assert.equal(redirect.run("hasActiveTask('sijishe')"), true, '旧直签结束未释放新页面租约');
assert.equal(redirect.run("getTaskLease('sijishe').checkOnly"), false);
assert.equal(redirect.run("getBuiltInTargets().find(t=>t.id==='sijishe').openMode"), 'background', '不改写用户原有开页设置');
assert.equal(redirect.run("launchTarget(getBuiltInTargets().find(t=>t.id==='sijishe'))"), false, '前台任务在途时不重复打开');
const redirectAfterSubmit = await createFixture();
redirectAfterSubmit.run(`globalThis.submitCount=0;
    siteConfigs.find(s=>s.key==='sijishe').directRun=async ctx=>{submitCount++;ctx.submitted=true;throw signRequestError('permission','提交后访问被拒绝')};
    checkSiteResult=async()=>({outcome:'unknown'});`);
await redirectAfterSubmit.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'))");
assert.equal(redirectAfterSubmit.run('submitCount'), 1);
assert.equal(redirectAfterSubmit.run("getRawTargetStatus('sijishe').status"), 'result-unknown', '已提交后权限错误保留只读复查边界');
assert.equal(redirectAfterSubmit.tabs.length, 0, '已提交后不自动打开执行页面');

for (const checkOnly of [false, true]) {
    const fallback = await createFixture({ request: details => {
        queueMicrotask(() => details.onload({ status: 403, responseText: redirectHtml, responseHeaders: 'content-type: text/html' }));
        return { abort() {} };
    } });
    await fallback.run(checkOnly
        ? "runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'),undefined,true)"
        : "runDirectTargets([getBuiltInTargets().find(t=>t.id==='sijishe')])");
    assert.equal(fallback.tabs.length, 1);
    assert.equal(fallback.run("getTaskLease('sijishe').checkOnly"), checkOnly);
    assert.equal(fallback.tabs.at(-1).details.active, true);
    assert.equal(fallback.run("directTasks.size"), 0);
}
const deniedFallback = await createFixture({ openTab: () => null, request: details => {
    queueMicrotask(() => details.onload({ status: 403, responseText: redirectHtml, responseHeaders: '' })); return { abort() {} };
} });
await deniedFallback.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'))");
assert.equal(deniedFallback.run("getRawTargetStatus('sijishe').reasonCode"), 'open-failed');
assert.equal(deniedFallback.run("hasActiveTask('sijishe')"), false, '开页失败释放租约，可手动恢复');

// 司机社403须在状态通知前保存；本站请求使用页面会话，失败回包仍能诊断。
const blockedStorage = new Map();
let blockedRequests = 0, logsAtNotification;
const blocked = await createFixture({ storage: blockedStorage,
    request: details => { blockedRequests++; queueMicrotask(() => details.onload({ status: 403, responseText: '<html>Cloudflare challenge</html>', responseHeaders: 'content-type: text/html' })); return { abort() {} }; },
    beforeWrite: (key, value) => { if (key.startsWith('BBSSignHelperDashboardStatus:') && value.status === 'needs-foreground') logsAtNotification = structuredClone(blockedStorage.get('BBSSignHelperDebugLogs')); }
});
await blocked.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'))");
assert.equal(blockedRequests, 1, '403验证停止重试');
assert.equal(logsAtNotification.length, 1, '界面收到失败状态时日志已存在');
assert.equal(logsAtNotification[0].entries[0].status, 403);
assert.match(logsAtNotification[0].entries[0].response, /Cloudflare/);
assert.equal(blocked.run("getRawTargetStatus('sijishe').status"), 'opened');
assert.equal(blocked.tabs.length, 1, '明确验证拦截也自动打开前台接续');

for (const [text, code] of [['<html>Cloudflare challenge<input name="formhash" value="PAGE_SECRET"></html>', 'captcha'], ['<html>Forbidden</html>', 'permission']]) {
    const calls = [];
    const page = await createFixture({ fetch: async (url, options) => {
        calls.push({ url, options });
        const response = new Response(text, { status: 403, headers: { 'Content-Type': 'text/html', 'Set-Cookie': 'COOKIE_SECRET' } });
        Object.defineProperty(response, 'url', { value: url + '?token=URL_SECRET' });
        return response;
    } });
    Object.assign(page.context.location, { hostname: 'sjsdd.com', origin: 'https://sjsdd.com', href: 'https://sjsdd.com/k_misign-sign.html' });
    await page.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'))");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options.credentials, 'include');
    assert.equal(calls[0].options.cache, 'no-store');
    const log = page.run("buildSignDebugExport('sijishe').logs[0]");
    assert.equal(log.reason.reasonCode, code);
    assert.equal(log.entries[0].type, 'pageFetch');
    assert.equal(log.entries[0].status, 403);
    assert.match(log.entries[0].response, /Cloudflare|Forbidden/);
    assert.equal(log.entries[0].responseType, 'text/html');
    assert.ok(log.entries[0].finalUrl);
    assert.ok(!/PAGE_SECRET|COOKIE_SECRET|URL_SECRET/.test(JSON.stringify(log)));
}
const pageSigned = await createFixture({ fetch: async () => new Response('discuz_uid=7;<a class="btnvisted">今日已签到</a>', { headers: { 'Content-Type': 'text/html' } }) });
Object.assign(pageSigned.context.location, { hostname: 'sjsdd.com', origin: 'https://sjsdd.com', href: 'https://sjsdd.com/k_misign-sign.html' });
assert.equal(await pageSigned.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'))"), true);
assert.equal(pageSigned.run("buildSignDebugExport('sijishe').logs.length"), 0);

// 实站只读取页可返回403、下发访问Cookie并要求重读原页；不得执行回包脚本或重新提交签到。
const sessionReloadHtml = '<html><meta charset="utf-8"><title></title><div></div></html><script> window.location.href ="/k_misign-sign.html"; </script><script src="https://static.cloudflareinsights.com/beacon.min.js"></script>';
const sessionReloadHeaders = 'content-type: text/html; charset=utf8\r\nset-cookie: ffeec2b181d51c9a31c663da350e3aad=ACCESS_SECRET; path=/\r\nset-cookie: server_session_5db84476=SESSION_SECRET; HttpOnly; path=/';
for (const [failures, nextStatus, checkOnly] of [[1, 200, false], [2, 200, false], [3, 403, false], [1, 200, true], [2, 200, true], [3, 403, true], [1, 'unsigned', true]]) {
    const urls = [];
    const times = [];
    const session = await createFixture({ request: details => {
        urls.push(details.url);
        times.push(session.run('Date.now()'));
        queueMicrotask(() => details.onload({ status: urls.length <= failures ? 403 : 200, finalUrl: details.url,
            responseText: urls.length <= failures ? sessionReloadHtml : nextStatus === 'unsigned'
                ? 'discuz_uid=7;<a id="JD_sign" href="plugin.php?id=k_misign:sign&operation=qiandao">签到</a>'
                : 'discuz_uid=7;<a class="btnvisted">今日已签到</a>',
            responseHeaders: sessionReloadHeaders }));
        return { abort() {} };
    } });
    const job = session.run(`runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'),undefined,${checkOnly})`);
    await session.tick(9000);
    const success = await job;
    assert.equal(urls.length, Math.min(failures + 1, 3), '沿用最多三次尝试，恢复后立即停止');
    assert.equal(times[1] - times[0], 3000, '首次失败等待3秒再读');
    if (times.length === 3) assert.equal(times[2] - times[1], 6000, '第二次失败等待6秒再读');
    assert.ok(urls.every(url => url === 'https://sjsdd.com/k_misign-sign.html'), '只读取原签到页，不领取');
    assert.equal(success, nextStatus === 200);
    assert.equal(session.tabs.length, nextStatus === 403 ? 1 : 0, '原页重读恢复后无需前台接续');
    if (nextStatus === 'unsigned') assert.equal(session.run("getRawTargetStatus('sijishe').reasonCode"), 'confirmed-unsigned', '只读复查恢复后仍不能提交签到或误报成功');
    if (nextStatus === 403) {
        assert.equal(session.run("getTaskLease('sijishe').checkOnly"), checkOnly);
        const logs = session.run("buildSignDebugExport('sijishe').logs");
        assert.equal(logs.length, 3, '失败诊断保留三次尝试');
        assert.equal(logs.reduce((sum, log) => sum + log.entries.length, 0), 3, '每次取页回包均保留');
        assert.ok(!/ACCESS_SECRET|SESSION_SECRET/.test(JSON.stringify(logs)));
    }
}

for (const [html, headers, finalUrl] of [
    [sessionReloadHtml, '', ''],
    [sessionReloadHtml.replace('/k_misign-sign.html', 'https://elsewhere.test/'), sessionReloadHeaders, ''],
    [sessionReloadHtml.replace('/k_misign-sign.html', '/plugin.php?id=k_misign:sign&operation=qiandao'), sessionReloadHeaders, ''],
    [sessionReloadHtml + '<p>Permission denied</p>', sessionReloadHeaders, ''],
    [sessionReloadHtml + '<script>window._cf_chl_opt={};</script>', sessionReloadHeaders, ''],
    [sessionReloadHtml, sessionReloadHeaders, 'https://sjsdd.com/other.html']
]) {
    let reads = 0;
    const restricted = await createFixture({ request: details => {
        reads++;
        queueMicrotask(() => details.onload({ status: 403, finalUrl: finalUrl || details.url, responseText: html, responseHeaders: headers }));
        return { abort() {} };
    } });
    await restricted.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'),undefined,true)");
    assert.equal(reads, 1, '不把其他403、挑战或非原页跳转当作可重读回包');
}

const submittedUrls = [];
const sessionAfterSubmit = await createFixture({ request: details => {
    submittedUrls.push(details.url);
    const action = details.url.includes('operation=qiandao');
    queueMicrotask(() => details.onload({ status: action ? 403 : 200, finalUrl: details.url,
        responseText: action ? sessionReloadHtml : submittedUrls.length === 1
            ? 'discuz_uid=7;<a id="JD_sign" href="plugin.php?id=k_misign:sign&operation=qiandao">签到</a>'
            : 'discuz_uid=7;<a class="btnvisted">今日已签到</a>', responseHeaders: sessionReloadHeaders }));
    return { abort() {} };
} });
await sessionAfterSubmit.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'))");
assert.equal(submittedUrls.filter(url => url.includes('operation=qiandao')).length, 1, '提交回包403也不能重复签到');
assert.equal(submittedUrls.length, 3, '提交受限后仅做一次原有只读复查');
assert.equal(sessionAfterSubmit.run("getRawTargetStatus('sijishe').status"), 'success');

// 新版司机社签到页（xsj-sign-*）：侧栏「今日已签」统计文案不能误判；表单 POST 必须携带 formhash。
const sjsTotals = '<section class="xsj-sign-card xsj-sign-totals"><h2>签到动态</h2><div><span>今日已签</span><b data-sign-today="">23583</b></div></section>';
const sjsUnsignedHtml = `<script>var discuz_uid = '257741';</script><a class="xsj-sign-top" data-sign-state="ready" href="plugin.php?id=k_misign:sign"><span data-sign-label="">去签到</span></a><main class="xsj-sign-page"><div class="xsj-sign-action" data-sign-action=""><form method="post" action="plugin.php?id=k_misign:sign&amp;operation=qiandao" data-sign-form=""><input type="hidden" name="formhash" value="FORM_SECRET"><input type="hidden" name="sign_return" value="RET_SECRET"><button type="submit" class="xsj-sign-cta">立即签到</button></form><div data-sign-result hidden><span>今日已签</span></div></div>${sjsTotals}</main>`;
const sjsDoneStateHtml = `<script>var discuz_uid = '257741';</script><a class="xsj-sign-top" data-sign-state="done"><span data-sign-label="">已签 · 3天</span></a><main class="xsj-sign-page">${sjsTotals}</main>`;
const sjsDoneResultHtml = `<script>var discuz_uid = '257741';</script><main class="xsj-sign-page"><div class="xsj-sign-action" data-sign-action=""><div data-sign-result><span>今日已签 · 第 12 名 · +200 积分</span></div></div>${sjsTotals}</main>`;
const sjsSliderHtml = `<script>var discuz_uid = '257741';</script><main class="xsj-sign-page"><div class="xsj-sign-action" data-sign-action=""><form method="post" action="plugin.php?id=k_misign:sign&amp;operation=qiandao" data-sign-form=""><input type="hidden" name="formhash" value="FORM_SECRET"><div class="xsj-scap"></div></form></div>${sjsTotals}</main>`;

const sjsCheckUnsigned = await createFixture({ request: details => {
    queueMicrotask(() => details.onload({ status: 200, finalUrl: details.url, responseText: sjsUnsignedHtml, responseHeaders: 'content-type: text/html; charset=utf-8' }));
    return { abort() {} };
} });
assert.equal(await sjsCheckUnsigned.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'),undefined,true)"), false);
assert.equal(sjsCheckUnsigned.run("getRawTargetStatus('sijishe').status"), 'not-started');
assert.equal(sjsCheckUnsigned.run("getRawTargetStatus('sijishe').reasonCode"), 'confirmed-unsigned', '侧栏今日已签与隐藏结果位不能误判已签到');

for (const doneHtml of [sjsDoneStateHtml, sjsDoneResultHtml]) {
    const sjsDoneRequests = [];
    const sjsDone = await createFixture({ request: details => {
        sjsDoneRequests.push(details);
        queueMicrotask(() => details.onload({ status: 200, finalUrl: details.url, responseText: doneHtml, responseHeaders: 'content-type: text/html; charset=utf-8' }));
        return { abort() {} };
    } });
    assert.equal(await sjsDone.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'),undefined,true)"), true);
    assert.equal(sjsDone.run("getRawTargetStatus('sijishe').status"), 'success');
    assert.equal(sjsDoneRequests.length, 1);
}

for (const code of ['ok', 'already']) {
    const sjsCalls = [];
    const sjsPost = await createFixture({ request: details => {
        sjsCalls.push({ method: details.method || 'GET', url: details.url, data: details.data, headers: details.headers });
        const body = details.method === 'POST'
            ? JSON.stringify({ code, message: code === 'already' ? '今日已签到' : '签到成功', signed: true, days: 1136, lasted: 3, mdays: 20, rank: 123, reward: 200, todayq: 23584, highestq: 44754, lastreward: 200, progress: { label: '秋名山车神', hint: '...', percent: 100, max: false } })
            : sjsUnsignedHtml;
        queueMicrotask(() => details.onload({ status: 200, finalUrl: details.url, responseText: body, responseHeaders: '' }));
        return { abort() {} };
    } });
    assert.equal(await sjsPost.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'))"), true);
    assert.equal(sjsCalls.length, 2, '新版直签 POST 确认后不再请求旧版排行接口');
    assert.equal(sjsCalls[1].method, 'POST');
    assert.equal(sjsCalls[1].url, 'https://sjsdd.com/plugin.php?id=k_misign:sign&operation=qiandao');
    assert.equal(sjsCalls[1].data, 'formhash=FORM_SECRET');
    assert.match(sjsCalls[1].headers['Content-Type'], /application\/x-www-form-urlencoded/i);
    assert.equal(sjsPost.run("getRawTargetStatus('sijishe').status"), 'success');
    assert.match(sjsPost.run("getRawTargetStatus('sijishe').message"), /第 123 名 · \+200 积分/);
}

const sjsRecoverCalls = [];
const sjsRecover = await createFixture({ request: details => {
    sjsRecoverCalls.push({ method: details.method || 'GET', url: details.url });
    const text = details.method === 'POST' ? '<html>not-json</html>' : sjsRecoverCalls.length === 1 ? sjsUnsignedHtml : sjsDoneStateHtml;
    queueMicrotask(() => details.onload({ status: 200, finalUrl: details.url, responseText: text, responseHeaders: '' }));
    return { abort() {} };
} });
assert.equal(await sjsRecover.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'))"), true);
assert.equal(sjsRecoverCalls.filter(call => call.method === 'POST').length, 1);
assert.equal(sjsRecoverCalls.length, 3, '异常 POST 回包仅做一次只读复查');

const sjsUnknownCalls = [];
const sjsBizFail = await createFixture({ request: details => {
    sjsUnknownCalls.push({ method: details.method || 'GET', url: details.url });
    const text = details.method === 'POST' ? JSON.stringify({ code: 'closed', message: '签到暂未开放', signed: false }) : sjsUnsignedHtml;
    queueMicrotask(() => details.onload({ status: 200, finalUrl: details.url, responseText: text, responseHeaders: '' }));
    return { abort() {} };
} });
assert.equal(await sjsBizFail.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'))"), false);
assert.equal(sjsUnknownCalls.filter(call => call.method === 'POST').length, 1, '业务失败不得重复提交');

const sjsSlider = await createFixture({ request: details => {
    queueMicrotask(() => details.onload({ status: 200, finalUrl: details.url, responseText: sjsSliderHtml, responseHeaders: '' }));
    return { abort() {} };
} });
await sjsSlider.run("runDirectTarget(getBuiltInTargets().find(t=>t.id==='sijishe'))");
assert.equal(sjsSlider.run("buildSignDebugExport('sijishe').logs[0].reason.reasonCode"), 'captcha');
assert.equal(sjsSlider.tabs.length, 1, '出现滑块验证自动打开前台接续');

const retry = await createFixture();
retry.run(`globalThis.calls=[];
    siteConfigs.find(s=>s.key==='fxacg').directRun=async ctx=>{ calls.push(Date.now()); if(calls.length<3)throw signRequestError('network','暂时离线'); return taskActions(ctx).completeSign('fxacg','接口明确今日完成'); };
    globalThis.job=runDirectTarget(getBuiltInTargets().find(t=>t.id==='fxacg'));`);
await retry.tick(1);
assert.equal(retry.run('calls.length'), 1);
await retry.tick(3000);
assert.equal(retry.run('calls.length'), 2);
await retry.tick(6000);
assert.equal(await retry.run('job'), true);
const times = retry.run('calls');
assert.equal(times[1] - times[0], 3000);
assert.equal(times[2] - times[1], 6000);
assert.equal(retry.run("buildSignDebugExport('fxacg').logs.length"), 2);
for (const code of ['login', 'captcha', 'adaptation']) {
    const one = await createFixture();
    one.run(`globalThis.calls=0; siteConfigs.find(s=>s.key==='fxacg').directRun=async()=>{calls++;throw signRequestError('${code}','需要人工处理')}; globalThis.job=runDirectTarget(getBuiltInTargets().find(t=>t.id==='fxacg'));`);
    await one.tick(1); await one.run('job');
    assert.equal(one.run('calls'), 1);
    assert.equal(one.run("getRawTargetStatus('fxacg').reasonCode"), code);
}
const submitted = await createFixture();
submitted.run(`globalThis.submitCount=0; globalThis.checkCount=0;
    siteConfigs.find(s=>s.key==='fxacg').directRun=async ctx=>{submitCount++;ctx.submitted=true;throw signRequestError('timeout','提交回包丢失')};
    checkSiteResult=async()=>{checkCount++;return {outcome:'unknown'}};
    globalThis.job=runDirectTarget(getBuiltInTargets().find(t=>t.id==='fxacg'));`);
await submitted.tick(1); await submitted.run('job');
assert.equal(submitted.run('submitCount'), 1);
assert.equal(submitted.run('checkCount'), 1);
assert.equal(submitted.run("getRawTargetStatus('fxacg').status"), 'result-unknown');

// 显式任务日志归属和旧日志再次脱敏，含数字 nonce、HTML 表单和 Cookie 头。
const logs = await createFixture();
const localStatus = logs.run("recordTargetStatus('sijishe','needs-foreground')");
assert.match(localStatus.updatedAt, /[+-]\d{2}:\d{2}$/, '新状态使用带偏移的本地时间');
assert.equal(Date.parse(localStatus.updatedAt), logs.run('Date.now()'));
const oldTimestamp = '2026-10-20T12:20:43.014Z';
logs.context.oldTimestamp = oldTimestamp;
const legacyTimes = logs.run("sanitizeDebugValue({startedAt:oldTimestamp,savedAt:oldTimestamp,updatedAt:oldTimestamp,exportedAt:oldTimestamp,entries:[{time:oldTimestamp}],responseHeaders:'date: Tue, 20 Oct 2026 12:20:43 GMT'})");
for (const value of [legacyTimes.startedAt, legacyTimes.savedAt, legacyTimes.updatedAt, legacyTimes.exportedAt, legacyTimes.entries[0].time]) {
    assert.match(value, /[+-]\d{2}:\d{2}$/);
    assert.equal(Date.parse(value), Date.parse(oldTimestamp), '旧UTC时间转换后仍是同一时刻');
}
assert.equal(legacyTimes.responseHeaders, 'date: Tue, 20 Oct 2026 12:20:43 GMT', '保留服务器原始响应头');
assert.equal(logs.run("sanitizeDebugValue({updatedAt:'',time:'不是日期',savedAt:'2026-99-99T00:00:00Z'}).updatedAt"), '');
assert.equal(logs.run("sanitizeDebugValue({time:'不是日期'}).time"), '不是日期');
assert.equal(logs.run("sanitizeDebugValue({updatedAt:123}).updatedAt"), 123, '不转换内部数值时间戳');
logs.run(`globalThis.a=startSignDebugCapture('fxacg','飞雪','direct'); globalThis.b=startSignDebugCapture('sl-asmr','ASMR','direct');
    addSignDebugEntry({type:'test',url:'https://example.test/?_nonce=URL_SECRET'},a);
    addSignDebugEntry({type:'test',requestBody:'{"nonce":1234567,"_nonce":"BODY_SECRET"}',response:'<input name="formhash" value="HTML_SECRET">'},b);
    persistSignDebugFailure(a,{message:'Cookie: COOKIE_SECRET'});persistSignDebugFailure(b,{message:'token=ERROR_SECRET'});`);
assert.equal(logs.run("buildSignDebugExport('fxacg').logs.length"), 1);
assert.equal(logs.run("buildSignDebugExport('sl-asmr').logs[0].entries[0].type"), 'test');
logs.storage.set('BBSSignHelperDebugLogs', [{ siteKey: 'old', startedAt: logs.run('getLocalDateTimeWithOffset()'), entries: [{ requestBody: '{"_nonce":"OLD_SECRET"}', requestHeaders: { Authorization: 'OLD_AUTH' } }] }]);
const exported = JSON.stringify(logs.run('buildSignDebugExport()'));
for (const secret of ['OLD_SECRET', 'OLD_AUTH']) assert.ok(!exported.includes(secret));
logs.run("clearSignDebugLogs(); globalThis.c=startSignDebugCapture('test','测试','test'); addSignDebugEntry({requestBody:'nonce=FORM_SECRET&_nonce=OTHER_SECRET',response:'Authorization: HEADER_SECRET\\nSet-Cookie: COOKIE_SECRET'},c); persistSignDebugFailure(c)");
const sanitized = JSON.stringify([...logs.storage.values()]);
for (const secret of ['FORM_SECRET', 'OTHER_SECRET', 'HEADER_SECRET', 'COOKIE_SECRET']) assert.ok(!sanitized.includes(secret), secret);

// 配置/状态往返、非法输入不写、瞬态归一化。
const backup = await createFixture();
backup.run("saveCustomTarget({id:'custom-a',name:'自定义',url:'https://example.test/check',enabled:true,openMode:'foreground',resultMode:'manual',note:'备注'}); completeSign('wcccc','本人今日已签到'); recordTargetStatus('fxacg','running'); globalThis.backup=createBackup(true)");
const value = backup.run('backup');
assert.equal(value.schemaVersion, 1);
assert.equal(value.config.customTargets[0].name, '自定义');
assert.ok(!JSON.stringify(value).includes('taskId'));
assert.equal(value.states.dailyStatus[backup.run('getToday()')].fxacg.status, 'result-unknown');
const other = await createFixture();
other.context.inputBackup = value;
other.run('applyBackup(inputBackup,{config:true,states:true})');
assert.equal(other.run("getRawTargetStatus('wcccc').confirmationSource"), 'automatic');
assert.equal(other.run("getData('wcccc')"), backup.run('getToday()'));
assert.equal(other.run('getCustomTargets()[0].name'), '自定义');
assert.equal(other.run('previewBackup(inputBackup,{config:true,states:true}).configTargets'), other.run('getAllTargets().length'));
other.storage.set('BBSSignHelperData:wcccc', '2026-10-08');
other.run('applyBackup(inputBackup,{config:true,states:false})');
assert.equal(other.run("getData('wcccc')"), '2026-10-08', '未选状态分区保持原值');
other.run("saveCustomTarget({id:'custom-b',name:'保留配置',url:'https://b.test/',enabled:true,openMode:'manual',resultMode:'manual'}); applyBackup(inputBackup,{config:false,states:true})");
assert.equal(other.run('getCustomTargets().length'), 2, '只恢复状态不替换配置');
assert.equal(other.run('validateBackup(JSON.stringify(createBackup(true, GM_getValue(STORAGE_KEYS.recovery).entries))).schemaVersion'), 1);
for (const mutate of [v => { v.schemaVersion = 99; }, v => { v.config.customTargets[0].url = 'javascript:alert(1)'; }, v => { v.config.customTargets.push(v.config.customTargets[0]); }, v => { v.states.successDates.wcccc = '2026-02-30'; }, v => { v.config.preferences.autoClosePageAfterSign = 'yes'; }]) {
    const invalid = structuredClone(value); mutate(invalid);
    const before = JSON.stringify([...other.storage]);
    other.context.invalidText = JSON.stringify(invalid);
    assert.throws(() => other.run('validateBackup(invalidText)'));
    assert.equal(JSON.stringify([...other.storage]), before);
}
assert.throws(() => other.run("validateBackup('{')"));
other.context.large = ' '.repeat(5 * 1024 * 1024 + 1);
assert.throws(() => other.run('validateBackup(large)'));
let failOnce = true;
const rollback = await createFixture({ beforeWrite: key => { if (key === 'BBSSignHelperDashboardConfig' && failOnce) { failOnce = false; throw new Error('注入写入失败'); } } });
rollback.storage.set('BBSSignHelperData', { wcccc: '2026-10-08' });
rollback.context.backup = value;
assert.throws(() => rollback.run('applyBackup(backup,{config:true,states:true})'), /已恢复导入前数据/);
assert.equal(rollback.run("getData('wcccc')"), '2026-10-08');
let failRestore = true;
const recoveryFailure = await createFixture({ beforeWrite: key => { if (key === 'BBSSignHelperData' && failRestore) throw new Error('存储持续失败'); } });
recoveryFailure.storage.set('BBSSignHelperData', { wcccc: '2026-10-08' });
recoveryFailure.context.backup = value;
assert.throws(() => recoveryFailure.run('applyBackup(backup,{config:true,states:true})'), /自动恢复也失败/);
assert.ok(recoveryFailure.storage.get('BBSSignHelperRecovery'));
assert.ok(recoveryFailure.storage.get('BBSSignHelperImportPending'));
assert.throws(() => recoveryFailure.run('applyBackup(backup,{config:true,states:true})'), /先恢复上次/);
failRestore = false;
assert.equal(recoveryFailure.run('recoverPendingImport()'), true);
assert.equal(recoveryFailure.run("getData('wcccc')"), '2026-10-08');
assert.equal(rollback.storage.get('BBSSignHelperImportPending'), null);
rollback.storage.set('BBSSignHelperImportPending', { startedAt: 'test' });
rollback.storage.set('BBSSignHelperData', { wcccc: '2026-10-09' });
assert.equal(rollback.run('recoverPendingImport()'), true);
assert.equal(rollback.run("getData('wcccc')"), '2026-10-08');

const history = await createFixture();
history.storage.set('BBSSignHelperDashboardStatus', { '2026-01-01': { wcccc: { status: 'success' } }, '2026-10-09': { wcccc: { status: 'success' } } });
history.storage.set('BBSSignHelperDashboardStatus:2026-01-01:wcccc', { status: 'success' });
history.storage.set('OtherScript:2026-01-01', '保留');
history.storage.set('BBSSignHelperData:wcccc', '2026-10-09');
history.run("acquireTaskLease('fxacg')");
assert.equal(history.run('previewHistoryCleanup().records'), 0);
assert.equal(history.run('previewHistoryCleanup(7).records'), 1);
assert.equal(history.run('cleanHistory(previewHistoryCleanup(7))'), 1);
assert.ok(!history.storage.has('BBSSignHelperDashboardStatus:2026-01-01:wcccc'));
assert.equal(history.storage.get('OtherScript:2026-01-01'), '保留');
assert.equal(history.run("getData('wcccc')"), '2026-10-09');
assert.equal(history.run("hasActiveTask('fxacg')"), true);
history.storage.set('BBSSignHelperDashboardStatus', { '2026-10-02': { wcccc: { status: 'success' } }, '2026-10-03': { wcccc: { status: 'success' } } });
assert.equal(history.run('JSON.stringify(previewHistoryCleanup(7).dates)'), '["2026-10-02"]');
console.log('通过：GM/fetch响应体超时、迟到回包、分类及3/6秒重试、提交只检查、日志归属脱敏、备份往返/校验/回滚/启动恢复与历史清理。');
