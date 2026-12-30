import assert from 'node:assert/strict';
import { createFixture } from './fixture.mjs';

const fixture = await createFixture();
assert.equal(fixture.run('siteConfigs.length'), 18);
fixture.storage.set('BBSSignHelperData', { wcccc: '2026-10-08' });
assert.equal(fixture.run("getData('wcccc')"), '2026-10-08');
console.log('通过：隔离加载、18 站配置与旧成功日期读取；没有真实网络请求。');

const state = await createFixture();
state.storage.set('BBSSignHelperDashboardConfig', { customTargets: [{ id: 'custom-a', name: '自定义', url: 'https://example.test/' }], preferences: { autoClosePageAfterSign: true } });
assert.equal(state.run('getCustomTargets()[0].name'), '自定义');
state.storage.set('BBSSignHelperDashboardStatus', { [state.run('getToday()')]: { wcccc: { status: 'failed', message: '旧记录' } } });
assert.equal(state.run("getNormalizedTargetStatus(getBuiltInTargets().find(t => t.id === 'wcccc')).message"), '旧记录');
state.storage.set('BBSSignHelperDashboardStatus:' + state.run('getToday()') + ':wcccc', { status: 'invalid' });
assert.equal(state.run("getRawTargetStatus('wcccc').status"), 'failed');
state.run("recordTargetStatus('wcccc', 'opened'); recordTargetStatus('fxacg', 'needs-login');");
assert.equal(state.run("getRawTargetStatus('wcccc').status"), 'opened');
assert.equal(state.run("getRawTargetStatus('fxacg').status"), 'needs-login');
state.run("globalThis.oldOperation = captureOperation('wcccc'); completeSign('wcccc', '页面显示今日已签到'); resetTargetStatus(getBuiltInTargets().find(t => t.id === 'wcccc'));");
assert.equal(state.run("markSignSuccess('wcccc', '迟到结果', { context: oldOperation })"), false);
assert.notEqual(state.run("getData('wcccc')"), state.run('getToday()'));
state.run("globalThis.target = getBuiltInTargets().find(t => t.id === 'wcccc'); setManualTargetStatus(target, 'success');");
assert.equal(state.run("getRawTargetStatus('wcccc').confirmationSource"), 'manual');
assert.equal(state.run('undoManualStatus().restored'), 1);
assert.equal(state.run("getRawTargetStatus('wcccc').status"), 'result-unknown');
state.run("setManualTargetStatus(target, 'success'); completeSign('wcccc', '新自动结果');");
assert.equal(state.run('undoManualStatus().changed'), 1);
state.run("setManualTargetStatus(target, 'failed');");
assert.notEqual(state.run("getData('wcccc')"), state.run('getToday()'));
console.log('通过：旧/拆分/异常记录、目标隔离、重置迟到结果、来源及条件撤销。');

// 尚香书苑零依赖像素字模验证码识别、code=11/8 恢复与二进制日志脱敏。
const sxsyCaptchaPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAHgAAAAoCAIAAAC6iKlyAAABjklEQVR42u2bvQ3CMBCFbxYaFmAEBmESRqBmCdiEmoKKhhlANBRIVgROcvb9+CdPugpFTu57zxf7Yuj5es/G5XrnXIaYCHK708LVorYet121aIFeK5IvwWs++VJV1DpWi+A1gO5KLYLXfPKl5qg1qhYts5763xc12kkt4o/y2K+iUSrP9XkXQnJNdY7OAG06QzsEPYZV4uvN8RYNvlq6oA/bU1J0CNrH0Uagg0soD/FwlFTcY1hTcfuXDkNHcyAKQQfNAVoNNAelVgGxeA0CtA7o2TVS1aCHT5/30qvB0XzEY2qlgY6OouvoVK/VBrrS0iFZ3qWCzts9yREvDrSKl7P3usTvb/B/4W9SVArLD1YjxLZb8AzQE5oDtGjzbbG8kyzyJKC/LtFFDNBWXo7O6eSm0nAUrS6HRQGpoVwU694BtELj37979z9DJaDtEMdBT6wZagOt4uiQrzdot6+W8sa/bkhAc/IllVEyYha084mAJh2Nc3g411FMLcL/U1pyNM7htVQ6+laLUE997vsBjChqFurjFcAAAAAASUVORK5CYII=',
    'base64'
);
const sxsyQueue = [
    { responseText: '<script>window.SIGNIN={"signed":0,"ajax":"/plugin.php?id=sx_signin:ajax","captchaUrl":"/plugin.php?id=sx_signin:captcha","formhash":"FH_OLD","creditTitle":"香币"};</script>' },
    { response: sxsyCaptchaPng.buffer.slice(sxsyCaptchaPng.byteOffset, sxsyCaptchaPng.byteOffset + sxsyCaptchaPng.byteLength), responseHeaders: 'content-type: image/png' },
    { responseText: JSON.stringify({ code: 8, msg: '刷新签到状态' }) },
    { responseText: '<script>window.SIGNIN={"signed":0,"ajax":"/plugin.php?id=sx_signin:ajax&v=2","captchaUrl":"/plugin.php?id=sx_signin:captcha","formhash":"FH_NEW","creditTitle":"香币"};</script>' },
    { response: sxsyCaptchaPng.buffer.slice(sxsyCaptchaPng.byteOffset, sxsyCaptchaPng.byteOffset + sxsyCaptchaPng.byteLength), responseHeaders: 'content-type: image/png' },
    { responseText: JSON.stringify({ code: 0, data: { credit: 5, streak: 3, total: 10 } }) },
    { responseText: '<script>window.SIGNIN={"signed":0,"ajax":"/plugin.php?id=sx_signin:ajax","formhash":"FH_CHECK"};</script>' }
];
const sxsyRequests = [];
const sxsy = await createFixture({
    request: details => {
        sxsyRequests.push({ url: details.url, method: details.method || 'GET', data: details.data });
        const next = sxsyQueue.shift();
        setImmediate(() => details.onload({ status: 200, responseText: '', responseHeaders: '', ...next }));
        return { abort() {} };
    }
});
sxsy.context.sxsyBuffer = sxsyCaptchaPng.buffer.slice(sxsyCaptchaPng.byteOffset, sxsyCaptchaPng.byteOffset + sxsyCaptchaPng.byteLength);
assert.equal(await sxsy.run('recognizeSxsyCaptcha(sxsyBuffer)'), 'Q6V7');
assert.equal(await sxsy.run("runDirectTarget(getBuiltInTargets().find(t => t.id === 'sxsy'))"), true);
assert.equal(sxsy.run("getRawTargetStatus('sxsy').status"), 'success');
assert.match(sxsy.run("getRawTargetStatus('sxsy').message"), /奖励 5香币.*连续 3 天.*累计 10 天/);
assert.equal(sxsyRequests.filter(r => r.method === 'POST').length, 2);
assert.match(sxsyRequests.filter(r => r.method === 'POST')[1].url, /v=2$/);
assert.match(sxsyRequests.filter(r => r.method === 'POST')[1].data, /formhash=FH_NEW&seccode=Q6V7/);
assert.equal(await sxsy.run("runDirectTarget(getBuiltInTargets().find(t => t.id === 'sxsy'), null, true)"), false);
assert.equal(sxsy.run("getRawTargetStatus('sxsy').status"), 'not-started');
assert.equal(sxsyRequests.filter(r => r.method === 'POST').length, 2, '只读检查不提交签到');
console.log('通过：尚香书苑纯 JS 像素字模识别、状态刷新重签与只读检查。');
