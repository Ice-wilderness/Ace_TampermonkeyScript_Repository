// ==UserScript==
// @name         Bilibili视频观看历史记录
// @namespace    Bilibili-video-History
// @version      4.10.7
// @description  记录 Bilibili 视频观看进度，支持提示或自动续播、原生与 Bilibili Evolved 顶栏标记、分 P 悬停详情与标题刷新、左右贴边隐藏、历史管理、统计、JSON/CSV 导入导出与诊断、官方历史同步及可选 WebDAV 云同步与备份。
// @author       Ice_wilderness
// @match        https://www.bilibili.com/video/*
// @match        https://www.bilibili.com/v/*
// @match        https://t.bilibili.com/*
// @match        https://space.bilibili.com/*
// @match        https://www.bilibili.com
// @match        https://www.bilibili.com/?*
// @match        https://www.bilibili.com/account/history*
// @match        https://www.bilibili.com/history*
// @match        https://www.bilibili.com/watchlater/*
// @match        https://search.bilibili.com/*
// @match        https://www.bilibili.com/medialist/play/*
// @match        https://www.bilibili.com/list/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.deleteValue
// @grant        GM.listValues
// @grant        GM.getValues
// @grant        GM.setValues
// @grant        GM.deleteValues
// @grant        GM_addValueChangeListener
// @grant        GM_removeValueChangeListener
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        GM_info
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      *
// @run-at       document-start
// @license      LicenseRef-MITNC-1.0
// @downloadURL https://update.greasyfork.org/scripts/574216/Bilibili%E8%A7%86%E9%A2%91%E8%A7%82%E7%9C%8B%E5%8E%86%E5%8F%B2%E8%AE%B0%E5%BD%95.user.js
// @updateURL https://update.greasyfork.org/scripts/574216/Bilibili%E8%A7%86%E9%A2%91%E8%A7%82%E7%9C%8B%E5%8E%86%E5%8F%B2%E8%AE%B0%E5%BD%95.meta.js
// ==/UserScript==
// SPDX-License-Identifier: LicenseRef-MITNC-1.0
// Copyright (c) 2026 Ice_wilderness. Licensed under MITNC-1.0: https://github.com/Ice-wilderness/Ace_TampermonkeyScript_Repository/blob/main/LICENSE

(function () {
    'use strict';

    const FLOATING_BUTTON_VISIBILITY = {
        SHOW_ALL: 'show-all',
        HIDE_VIDEO: 'hide-video',
        HIDE_NON_VIDEO: 'hide-non-video',
        HIDE_ALL: 'hide-all'
    };
    const FLOATING_BUTTON_VISIBILITY_VALUES = Object.values(FLOATING_BUTTON_VISIBILITY);

    const FLOATING_STYLE_DEFAULTS = {
        floatingTheme: 'light', floatingAccentColor: '#00aeec', floatingSize: 100,
        floatingOpacity: 100, floatingMode: 'detailed', floatingEdgeHide: false, floatingEdgeWidth: 12
    };
    const isFloatingStyleValid = (key, value) => {
        if (key === 'floatingEdgeHide') return typeof value === 'boolean';
        if (key === 'floatingEdgeWidth') return /^\d+$/.test(String(value ?? '')) && Number(value) >= 8 && Number(value) <= 64;
        if (key === 'floatingSize') return /^\d+$/.test(String(value ?? '')) && Number(value) >= 80 && Number(value) <= 160;
        if (key === 'floatingOpacity') return /^(?:\d+)$/.test(String(value ?? '')) && Number(value) >= 60 && Number(value) <= 100;
        if (key === 'floatingAccentColor') return /^#[0-9a-f]{6}$/i.test(value);
        return ({ floatingTheme: ['light', 'dark'], floatingMode: ['compact', 'detailed'] }[key] || []).includes(value);
    };
    const normalizeFloatingStyle = settings => Object.fromEntries(Object.entries(FLOATING_STYLE_DEFAULTS).map(([key, fallback]) => {
        const value = key === 'floatingSize' ? ({ small: 92, medium: 100, large: 108 }[settings[key]] ?? settings[key]) : settings[key];
        return [key, isFloatingStyleValid(key, value) ? (['floatingOpacity', 'floatingSize', 'floatingEdgeWidth'].includes(key) ? Number(value) : value) : fallback];
    }));

    const TAG_STYLE_DEFAULTS = {
        coverStyle: 'label', episodeStyle: 'label',
        coverRingSize: 36, episodeRingSize: 27,
        tagVisitedBg: '#9e9e9e', tagVisitedText: '#ffffff',
        tagLowBg: '#ff9800', tagLowText: '#ffffff',
        tagMidBg: '#4285f4', tagMidText: '#ffffff',
        tagHighBg: '#4caf50', tagHighText: '#ffffff',
        coverFontSize: 12, coverRadius: 4, coverPadding: 5, coverLabelMode: 'full',
        episodeFontSize: 10, episodeRadius: 4, episodePadding: 4, episodeLabelMode: 'full'
    };
    const TAG_STYLE_RANGES = {
        coverRingSize: [24, 64], episodeRingSize: [20, 36],
        coverFontSize: [9, 24], coverRadius: [0, 16], coverPadding: [0, 16],
        episodeFontSize: [9, 16], episodeRadius: [0, 12], episodePadding: [0, 10]
    };
    const normalizeTagStyle = (settings) => Object.fromEntries(Object.entries(TAG_STYLE_DEFAULTS).map(([key, fallback]) => {
        const value = settings[key], range = TAG_STYLE_RANGES[key];
        const valid = range ? String(value ?? '').trim() !== '' && Number.isInteger(Number(value)) && Number(value) >= range[0] && Number(value) <= range[1]
            : key.endsWith('Style') ? ['label', 'ring'].includes(value)
                : key.endsWith('Mode') ? ['full', 'compact'].includes(value) : /^#[0-9a-f]{6}$/i.test(value);
        return [key, valid ? (range ? Number(value) : value) : fallback];
    }));
    const DEFAULT_CONFIG = {
        ...FLOATING_STYLE_DEFAULTS,
        ...TAG_STYLE_DEFAULTS,
        showProgressBar: true,
        showVisitedTag: true,
        showMultiPageHistory: false,
        debug: false,
        tagOpacity: 100,
        tagPosition: 'top-left',
        lowThreshold: 30,
        highThreshold: 80,
        autoResumePrompt: true,
        resumeMode: 'prompt',
        floatingButtonVisibility: FLOATING_BUTTON_VISIBILITY.SHOW_ALL
    };

    const normalizeResumeMode = settings => ['off', 'prompt', 'auto'].includes(settings?.resumeMode)
        ? settings.resumeMode : settings?.autoResumePrompt === false ? 'off' : 'prompt';
    const savedSettings = GM_getValue('bvh_settings', {});
    const CONFIG = Object.assign({}, DEFAULT_CONFIG, savedSettings);
    CONFIG.resumeMode = normalizeResumeMode(savedSettings);
    Object.assign(CONFIG, normalizeTagStyle(CONFIG));
    Object.assign(CONFIG, normalizeFloatingStyle(CONFIG));
    CONFIG.showMultiPageHistory = CONFIG.showMultiPageHistory === true;

    const getFloatingButtonVisibility = () => (
        FLOATING_BUTTON_VISIBILITY_VALUES.includes(CONFIG.floatingButtonVisibility)
            ? CONFIG.floatingButtonVisibility
            : FLOATING_BUTTON_VISIBILITY.SHOW_ALL
    );
    const shouldHideVideoPageFloat = () => {
        const visibility = getFloatingButtonVisibility();
        return visibility === FLOATING_BUTTON_VISIBILITY.HIDE_VIDEO
            || visibility === FLOATING_BUTTON_VISIBILITY.HIDE_ALL;
    };
    const shouldHideNonVideoPageFloat = () => {
        const visibility = getFloatingButtonVisibility();
        return visibility === FLOATING_BUTTON_VISIBILITY.HIDE_NON_VIDEO
            || visibility === FLOATING_BUTTON_VISIBILITY.HIDE_ALL;
    };
    const isVideoPageRoute = () => /\/(video|v|medialist\/play|list)\//.test(location.href)
        || !!((typeof unsafeWindow !== 'undefined' ? unsafeWindow : null)?.__INITIAL_STATE__?.bvid || window.__INITIAL_STATE__?.bvid)
        || /[?&]bvid=/.test(location.href);

    const RECORD_STATUS = {
        WATCHED: '已观看',
        VISITED: '已访问',
        DELETED: '已删除'
    };

    const BV_REGEX = /((BV|bv)[A-Za-z0-9]{10}(?:\?p=[0-9]+)?)|(av\d+(?:\?p=[0-9]+)?)/;
    const BACKUP_PREFIX = 'BvH_backup_';
    const PENDING_SEEK_KEY = 'bvh_pending_seek';
    const BACKUP_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
    const HEADER_SELECTOR = '#biliMainHeader, .bili-header, .bili-header__bar, .mini-header, .international-header, .custom-navbar';
    const HEADER_SETTLE_DELAY = 900;
    const DOM_START_FALLBACK_DELAY = 4500;
    const DOM_IDLE_TIMEOUT = 800;
    const MIN_WATCH_SAVE_SECONDS = 2;
    const MIN_RESUME_SECONDS = 5;
    const ACTION_LIST_ITEM_SELECTOR = '.action-list-item-wrap[data-key]';
    const PLAYLIST_ITEM_SELECTOR = `${ACTION_LIST_ITEM_SELECTOR}, .video-pod__item[data-key], .bpx-player-ctrl-eplist-multi-menu-item[data-cid], .video-pod__list.section .simple-base-item.page-item`;
    const ENDING_RECOMMEND_ROOT_SELECTOR = '.bpx-player-ending-related';
    const ENDING_RECOMMEND_ITEM_SELECTOR = 'a.bpx-player-ending-related-item';
    const VIDEO_LINK_SELECTOR = `a[href*="/video/"], a[href*="/v/"], a[href*="bvid="], ${ENDING_RECOMMEND_ITEM_SELECTOR}`;
    // 仅识别 Evolved 自定义顶栏中的视频菜单，避免其通用 class 命中原生页面。
    const EVOLVED_HEADER_POPOVER_SELECTOR = '.custom-navbar .custom-navbar-item:is([data-name="feeds"], [data-name="watchlater"], [data-name="favorites"], [data-name="history"]) .popup-container';
    const EVOLVED_HEADER_VIDEO_LINK_SELECTOR = `${EVOLVED_HEADER_POPOVER_SELECTOR} :is(a.video-card, a.watchlater-cover-container, a.favorites-cover-container, a.history-cover-container):is([href*="/video/"], [href*="/v/"], [href*="bvid="])`;
    const EVOLVED_HEADER_COVER_SELECTOR = `${EVOLVED_HEADER_POPOVER_SELECTOR} :is(.video-card .cover-container, a.watchlater-cover-container, a.favorites-cover-container, a.history-cover-container)`;
    const EVOLVED_HEADER_CARD_SELECTOR = `${EVOLVED_HEADER_POPOVER_SELECTOR} :is(a.video-card, .watchlater-card, .favorite-card, .time-group-item)`;
    const HEADER_POPOVER_SELECTOR = `.dynamic-panel-popover, .history-panel-popover, .favorite-panel-popover, #biliHeaderDynScrollCon, #favorite-content-scroll, .header-favorite-popover, ${EVOLVED_HEADER_POPOVER_SELECTOR}`;
    const HEADER_POPOVER_VIDEO_LINK_SELECTOR = [
        '.dynamic-panel-popover .header-dynamic__box--right[href*="/video/"]',
        '.history-panel-popover .header-history-card[href*="/video/"]',
        '.favorite-panel-popover .header-fav-card[href*="/video/"]',
        '.favorite-panel-popover .header-fav-card[href*="bvid="]',
        '#favorite-content-scroll .header-fav-card[href*="/video/"]',
        '#favorite-content-scroll .header-fav-card[href*="bvid="]',
        EVOLVED_HEADER_VIDEO_LINK_SELECTOR
    ].join(', ');
    const HEADER_POPOVER_COVER_SELECTOR = `.header-dynamic__box--right .cover, .header-history-video__image, .header-fav-card__image, ${EVOLVED_HEADER_COVER_SELECTOR}`;
    const MUTATION_RELEVANT_SELECTOR = `${VIDEO_LINK_SELECTOR}, ${PLAYLIST_ITEM_SELECTOR}, ${HEADER_POPOVER_SELECTOR}, ${HEADER_POPOVER_VIDEO_LINK_SELECTOR}`;
    const VIDEO_OBSERVER_ROOT_SELECTOR = [
        ENDING_RECOMMEND_ROOT_SELECTOR,
        '#reco_list',
        '.right-container',
        '.right-container-inner',
        '.recommend-list',
        '.recommend-list-v1',
        '.rec-list',
        '.rcmd-list',
        '.next-play',
        '.video-page-card-small',
        '.video-page-card',
        '.video-card-small',
        '.video-card-ad-small',
        '.bili-video-card',
        '.video-card',
        '.card-box',
        '.video-pod',
        '.video-pod__list',
        '.base-video-sections-v1',
        '.video-sections-v1',
        '.playlist-container',
        '.list-box',
        '.action-list',
        '.bpx-player-ctrl-eplist',
        '.bpx-player-ctrl-eplist-multi-menu',
        '.bpx-player-ctrl-eplist-episodes'
    ].join(', ');
    const LIST_OBSERVER_ROOT_SELECTOR = [
        '#app',
        '#i_cecream',
        '.bili-feed4-layout',
        '.bili-dyn-list__items',
        '.bili-dyn-card',
        '.bili-video-card',
        '.history-list',
        '.history-card',
        '.watch-later-list',
        '.search-page',
        '.video-list',
        '.fav-video-list',
        '.space-video',
        '.channel-list'
    ].join(', ');
    const OBSERVER_ROOT_DISCOVERY_SELECTOR = `${VIDEO_OBSERVER_ROOT_SELECTOR}, ${LIST_OBSERVER_ROOT_SELECTOR}, ${HEADER_POPOVER_SELECTOR}`;
    const DOM_MUTATION_WORK_LIMIT = 160;
    const DOM_LINK_BATCH_SIZE = 60;
    const DOM_PLAYLIST_BATCH_SIZE = 40;
    const DOM_PROCESS_TIME_BUDGET = 12;
    const DOM_RESCAN_DELAY = 350;

    const VideoKey = {
        fromUrl: (value) => {
            if (!value) return '';
            try {
                const url = new URL(value, location.href);
                const queryBvid = url.searchParams.get('bvid');
                const queryP = url.searchParams.get('p');
                if (queryBvid && VideoKey.isValid(queryBvid)) {
                    return VideoKey.normalize(queryP && queryP !== '1' ? `${queryBvid}?p=${queryP}` : queryBvid);
                }
                const pathKey = VideoKey.fromText(url.pathname);
                if (pathKey) {
                    return VideoKey.normalize(queryP && queryP !== '1' ? `${pathKey}?p=${queryP}` : pathKey);
                }
            } catch (e) { }
            return VideoKey.fromText(value);
        },
        fromText: (value) => {
            if (!value) return '';
            const match = String(value).match(BV_REGEX);
            return match ? VideoKey.normalize(match[0]) : '';
        },
        normalize: (value) => {
            if (!value) return '';
            const raw = String(value).trim();
            const match = raw.match(BV_REGEX);
            if (!match) return '';
            let key = match[0];
            key = key.replace(/^bv/i, 'BV').replace(/^AV/i, 'av');
            key = key.replace(/\?p=1$/, '');
            return key;
        },
        base: (value) => VideoKey.normalize(value).replace(/\?p=[0-9]+/, ''),
        page: (value) => {
            const match = VideoKey.normalize(value).match(/\?p=([0-9]+)/);
            return match ? parseInt(match[1], 10) : 1;
        },
        withPage: (base, page) => {
            const normalizedBase = VideoKey.base(base);
            const p = parseInt(page, 10) || 1;
            if (!normalizedBase) return '';
            return p <= 1 ? normalizedBase : `${normalizedBase}?p=${p}`;
        },
        isValid: (value) => !!VideoKey.fromText(value)
    };

    // 页面标记和设置预览共用同一套样式，草稿不会改变已保存的配置。
    const TagStyle = {
        signature: () => Object.keys(TAG_STYLE_DEFAULTS).map(key => CONFIG[key]),
        text: (record, scope = 'cover', compact = false, settings = CONFIG) => {
            if (compact || settings[`${scope}LabelMode`] === 'compact') {
                if (record.status === RECORD_STATUS.WATCHED) return record.percent || '看';
                if (record.status === RECORD_STATUS.VISITED) return '访';
            }
            return `${record.status}${record.percent || ''}`;
        },
        state: (record, settings = CONFIG) => {
            const p = parseInt(record.percent);
            if (record.status !== RECORD_STATUS.WATCHED || isNaN(p)) return 'Visited';
            return p < settings.lowThreshold ? 'Low' : p <= settings.highThreshold ? 'Mid' : 'High';
        },
        apply: (el, scope = 'cover', settings = CONFIG) => {
            const d = normalizeTagStyle(settings);
            el.classList.remove('bvh-tag-ring');
            for (const key of ['background-image', 'width', 'min-width', 'max-width', 'min-height', 'max-height', 'flex', 'display', 'margin', 'box-shadow', 'text-align', 'font-variant-numeric', 'font-weight', 'box-sizing']) el.style.removeProperty(key);
            const state = ['Visited', 'Low', 'Mid', 'High'].find(name => el.classList.contains(`bvh-tag-${name.toLowerCase()}`)) || 'Visited';
            const hex = d[`tag${state}Bg`];
            const rgb = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
            const grid = el.classList.contains('bvh-episode-tag-grid');
            const small = scope === 'cover' && el.classList.contains('bvh-tag-small');
            const size = Math.max(8, d[`${scope}FontSize`] - (grid ? 1 : small ? 2 : 0));
            const height = size + (scope === 'cover' ? 8 : grid ? 5 : 6);
            const padding = Math.max(0, d[`${scope}Padding`] - (grid || small ? 1 : 0));
            for (const [key, value] of Object.entries({
                'background-color': `rgba(${rgb.join(',')},0.9)`, color: d[`tag${state}Text`],
                'font-size': `${size}px`, 'border-radius': `${d[`${scope}Radius`]}px`,
                padding: `0 ${padding}px`, height: `${height}px`, 'line-height': `${height}px`
            })) el.style.setProperty(key, value, 'important');
            if (grid) el.style.setProperty('max-width', `${Math.max(30, size * 4 + padding * 2)}px`, 'important');
            el.style.opacity = String(Math.max(40, Math.min(100, Number(settings.tagOpacity) || 100)) / 100);
            // 无具体进度的访问记录、多 P 汇总仍用文字，避免误导为 0%。
            const match = el.textContent.match(/(-?\d+(?:\.\d+)?)%/);
            if (d[`${scope}Style`] === 'ring' && match) {
                const percent = Math.max(0, Math.min(100, Number(match[1])));
                // 直径独立于字号；小封面和网格保留上限，防止遮挡或撑坏布局。
                const requestedSize = d[`${scope}RingSize`];
                const diameter = small ? Math.min(36, requestedSize) : grid ? Math.min(27, requestedSize) : requestedSize;
                const ringSize = Math.min(size, diameter / 3);
                const stroke = 2;
                el.classList.add('bvh-tag-ring');
                el.textContent = `${Math.round(percent)}%`;
                for (const [key, value] of Object.entries({
                    width: `${diameter}px`, height: `${diameter}px`, 'max-width': `${diameter}px`,
                    'min-width': `${diameter}px`, 'min-height': `${diameter}px`, 'max-height': `${diameter}px`,
                    flex: `0 0 ${diameter}px`, display: 'inline-block', 'font-size': `${ringSize}px`,
                    padding: '0', 'line-height': `${diameter}px`, 'border-radius': '50%',
                    'box-sizing': 'border-box', 'text-align': 'center', 'font-weight': '600', 'font-variant-numeric': 'tabular-nums',
                    'background-color': 'transparent',
                    'box-shadow': '0 1px 3px rgba(0,0,0,.16)'
                })) el.style.setProperty(key, value, 'important');
                const ns = 'http://www.w3.org/2000/svg';
                const make = (name, attributes) => {
                    const node = document.createElementNS(ns, name);
                    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
                    return node;
                };
                const center = diameter / 2, radius = center - stroke / 2 - .5;
                const svg = make('svg', { viewBox: `0 0 ${diameter} ${diameter}`, role: 'img', 'aria-label': `观看进度 ${Math.round(percent)}%` });
                svg.style.cssText = 'display:block!important;width:100%!important;height:100%!important;overflow:visible!important';
                const track = make('circle', { cx: center, cy: center, r: radius, 'stroke-width': stroke });
                track.style.cssText = 'fill:var(--bvh-ring-surface)!important;stroke:var(--bvh-ring-track)!important';
                const progress = make('circle', { cx: center, cy: center, r: radius, fill: 'none', stroke: hex,
                    'stroke-width': stroke, pathLength: 100, 'stroke-dasharray': `${percent} 100`,
                    transform: `rotate(-90 ${center} ${center})`, 'stroke-linecap': 'round', opacity: percent === 0 ? 0 : 1 });
                const label = `${Math.round(percent)}%`;
                // 字体回退、页面字距和缩放都可能改变字宽；为内圈留白并明确约束文字长度。
                const textWidth = Math.min(diameter - stroke * 2 - 6, label.length * ringSize * .62);
                const text = make('text', { x: center, y: center, textLength: textWidth, lengthAdjust: 'spacingAndGlyphs' });
                text.style.cssText = `fill:var(--bvh-ring-ink)!important;stroke:none!important;font:600 ${ringSize}px system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important;letter-spacing:0!important;word-spacing:0!important;text-anchor:middle!important;dominant-baseline:central!important`;
                text.textContent = label;
                svg.append(track, progress, text);
                el.replaceChildren(svg);
                if (scope === 'cover') el.style.setProperty('margin', small ? '3px' : '5px', 'important');
            }
        }
    };

    // --- 样式注入 ---
    let stylesInjected = false;
    const injectStyles = () => {
        if (stylesInjected) return;
        const multi = ':is(#bvh-multi-history, .bvh-multi-history).bvh-multi-history';
        try {
            GM_addStyle(`
        .bvh-tag { position: absolute; margin: .5em!important; padding: 0 5px!important; height: 20px; line-height: 20px; border-radius: 4px; color: #fff; font-style: normal; font-size: 12px; white-space: nowrap; background-color: rgba(122, 134, 234, 0.7); z-index: 108; pointer-events: none; }
        .bvh-tag-visited { background-color: rgba(158, 158, 158, 0.9) !important; }
        .bvh-tag-low { background-color: rgba(255, 152, 0, 0.9) !important; }
        .bvh-tag-mid { background-color: rgba(66, 133, 244, 0.9) !important; }
        .bvh-tag-high { background-color: rgba(76, 175, 80, 0.9) !important; }
        .bvh-tag-ring { --bvh-ring-surface: #fff; --bvh-ring-ink: #18232f; --bvh-ring-track: #dde2e7; }
        @media (prefers-color-scheme: dark) {
            .bvh-tag-ring { --bvh-ring-surface: #181818; --bvh-ring-ink: #fff; --bvh-ring-track: #454545; }
        }
        .bvh-tag-small { margin: .2em!important; padding: 0 4px!important; height: 18px; line-height: 18px; font-size: 10px; }
        .bvh-tag-big { height: 22px; line-height: 23px; font-size: 14px; }
        .bvh-episode-tag { display: inline-block; flex-shrink: 0; margin-left: 6px; padding: 0 4px; height: 16px; line-height: 16px; border-radius: 4px; color: #fff; font-size: 10px; font-weight: 600; vertical-align: middle; white-space: nowrap; pointer-events: none; }
        .simple-base-item:has(> .bvh-episode-tag) > .title { min-width: 0; overflow: hidden; }
        .simple-base-item > .bvh-episode-tag { margin-left: 6px; margin-right: 0; }
        .action-list-item-wrap .cover, .action-list-item-wrap .cover-img, .video-pod__item .normal-base-item .cover { position: relative; }
        ${HEADER_POPOVER_COVER_SELECTOR} { position: relative; }
        ${ENDING_RECOMMEND_ITEM_SELECTOR} { position: relative; }
        .bvh-action-list-cover-tag { z-index: 109 !important; }
        .video-pod__list.grid .video-pod__item.page { position: relative; }
        .bvh-episode-tag-grid { position: absolute; top: 2px; right: 2px; margin: 0; padding: 0 3px; min-width: 14px; max-width: 30px; height: 14px; line-height: 14px; font-size: 9px; text-align: center; overflow: hidden; text-overflow: ellipsis; }
        .bpx-player-ctrl-eplist-multi-menu-item { position: relative; }
        .bpx-player-ctrl-eplist-multi-menu-item .bpx-player-ctrl-eplist-multi-menu-item-text { display: block; padding-right: var(--bvh-episode-label-space, 76px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .bpx-player-ctrl-eplist-multi-menu-item .bvh-episode-tag { position: absolute; right: 10px; top: 50%; margin-left: 0; transform: translateY(-50%); }
        .bvh-progress-bar { background: linear-gradient(90deg, rgba(122, 134, 234, 0.9), rgba(156, 166, 255, 0.7)); z-index: 108; position: absolute; height: 4px; bottom: 0px; border-bottom-left-radius: inherit; border-bottom-right-radius: inherit; pointer-events: none; }
        .bvh-toast-container { position: fixed; top: 24px; left: 50%; transform: translateX(-50%); z-index: 100010; display: flex; flex-direction: column; align-items: center; gap: 10px; width: min(420px, calc(100vw - 32px)); pointer-events: none; }
        .bvh-toast { max-width: 100%; min-width: 220px; background-color: #333; color: #fff; padding: 10px 20px; border-radius: 4px; font-size: 14px; text-align: center; opacity: 0; transition: opacity 0.3s; box-shadow: 0 2px 8px rgba(0,0,0,0.2); pointer-events: auto; }
        .bvh-toast.show { opacity: 1; }
        .bvh-toast.success { border-left: 4px solid #4CAF50; }
        .bvh-toast.error { border-left: 4px solid #F44336; }
        .bvh-progress-toast { width: min(360px, calc(100vw - 48px)); text-align: left; }
        .bvh-toast-progress-text { margin-bottom: 8px; font-weight: 700; }
        .bvh-toast-progress-track { height: 8px; border-radius: 999px; background: rgba(255,255,255,.28); overflow: hidden; }
        .bvh-toast-progress-fill { width: 0; height: 100%; border-radius: 999px; background: #00aeec; transition: width .18s ease; }
        .bvh-progress-toast.is-pending .bvh-toast-progress-fill { width: 35%; animation: bvh-undo-pending 1.2s ease-in-out infinite alternate; }
        @keyframes bvh-undo-pending { from { transform: translateX(0); } to { transform: translateX(185%); } }
        @media (prefers-reduced-motion: reduce) { .bvh-progress-toast.is-pending .bvh-toast-progress-fill { animation: none; } }
        .bvh-floating-entry { position: fixed; left: 15px; bottom: 15px; z-index: 9999; box-sizing: border-box; width: max-content; max-width: min(12em, calc(100vw - 16px)); min-width: 44px; min-height: 36px; margin: 0; padding: .7em .8em; border: 1px solid var(--bvh-float-line); border-radius: .9em; background: var(--bvh-float-bg); color: var(--bvh-float-ink); font: 500 var(--bvh-float-font)/1.35 "HarmonyOS Sans SC","Microsoft YaHei",sans-serif; font-variant-numeric: tabular-nums; text-align: left; box-shadow: 0 3px 12px #14253618, 0 1px 2px #14253612; cursor: pointer; user-select: none; touch-action: none; appearance: none; transition: transform .24s cubic-bezier(.22, 1, .36, 1), box-shadow .16s ease; }
        .bvh-floating-entry *, .bvh-floating-entry *::before { box-sizing: border-box; }
        .bvh-floating-entry [hidden] { display: none !important; }
        .bvh-floating-entry:hover { box-shadow: 0 4px 16px #1425362b, 0 1px 3px #14253618; }
        .bvh-floating-entry:focus-visible { outline: 3px solid var(--bvh-float-ink); outline-offset: 3px; }
        .bvh-floating-entry[data-dragging=true] { cursor: grabbing; transition: none; }
        .bvh-floating-entry > * { transition: opacity .16s ease; }
        .bvh-floating-entry[data-collapsed=true] > * { opacity: 0; }
        .bvh-floating-entry::after { content: ''; position: absolute; top: calc(50% - 9px); width: 3px; height: 18px; border-radius: 3px; background: var(--bvh-float-accent); opacity: 0; transition: opacity .16s ease; pointer-events: none; }
        .bvh-floating-entry[data-collapsed=true]::after { opacity: 1; }
        .bvh-floating-entry[data-dock=left]::after { right: 3px; }
        .bvh-floating-entry[data-dock=right]::after { left: 3px; }
        ${multi} { position: fixed; inset: auto; z-index: 2147482800; box-sizing: border-box; display: flex; flex-direction: column; width: min(340px, calc(100vw - 16px)); max-width: calc(100vw - 16px); height: auto; max-height: min(430px, calc(100dvh - 16px)); margin: 0; padding: 0; border: 1px solid var(--bvh-multi-line); border-radius: 14px; background: var(--bvh-multi-paper); color: var(--bvh-multi-ink); font: 400 13px/1.55 "HarmonyOS Sans SC","Microsoft YaHei",sans-serif; font-variant-numeric: tabular-nums; text-align: left; white-space: normal; box-shadow: 0 14px 36px #1425361f, 0 2px 8px #1425360a; animation: bvh-multi-enter .16s ease-out both; }
        ${multi} * { box-sizing: border-box; margin: 0; padding: 0; border: 0; font: inherit; color: inherit; text-align: inherit; letter-spacing: normal; text-indent: 0; white-space: normal; }
        ${multi}[popover] { overflow: visible; }
        ${multi}::backdrop { background: transparent; pointer-events: none; }
        ${multi}[data-side]::before { content: ''; position: absolute; top: 0; bottom: 0; width: 8px; }
        ${multi}[data-side=left]::before { right: -8px; }
        ${multi}[data-side=right]::before { left: -8px; }
        ${multi}[data-inline=true] { position: relative; inset: auto; width: auto; max-width: 100%; margin: 8px 0; }
        .custom-navbar ${multi}, .custom-navbar ${multi} * { transition: none; }
        .custom-navbar ${multi} { pointer-events: auto; }
        .custom-navbar .custom-navbar-item:not(.disabled)[data-bvh-multi-open=true] > .popup-container { top: 100%; }
        .custom-navbar .custom-navbar-item:not(.disabled)[data-bvh-multi-open=true] > .popup-container > .popup { opacity: 1; pointer-events: auto; }
        ${multi}.bvh-multi-leaving { pointer-events: none; animation: bvh-multi-exit .12s ease-in both; }
        @keyframes bvh-multi-enter { from { opacity: 0; } to { opacity: 1; } }
        @keyframes bvh-multi-exit { from { opacity: var(--bvh-multi-exit-opacity, 1); } to { opacity: 0; } }
        ${multi} .bvh-multi-heading, ${multi} .bvh-multi-heading>span, ${multi} .bvh-multi-status { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        ${multi} .bvh-multi-heading { flex-shrink: 0; padding: 14px 16px 12px; border-bottom: 1px solid var(--bvh-multi-line); }
        ${multi} .bvh-multi-heading { flex-wrap: wrap; }
        ${multi} .bvh-multi-tools { display: flex; align-items: center; gap: 6px; margin-left: auto; }
        ${multi} .bvh-multi-refresh { appearance: none; display: inline-flex; align-items: center; justify-content: center; min-width: 62px; min-height: 26px; padding: 3px 7px; border: 1px solid var(--bvh-multi-line); border-radius: 6px; background: var(--bvh-multi-paper); color: var(--bvh-multi-ink); font: inherit; font-size: 10px; line-height: 1.5; white-space: nowrap; cursor: pointer; }
        ${multi} .bvh-multi-refresh:hover:not(:disabled) { background: var(--bvh-multi-soft); border-color: var(--bvh-multi-accent); }
        ${multi} .bvh-multi-refresh:focus-visible { outline: 2px solid var(--bvh-multi-accent); outline-offset: 2px; }
        ${multi} .bvh-multi-refresh:disabled { opacity: .6; cursor: wait; }
        ${multi} .bvh-multi-icon { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 8px; background: var(--bvh-multi-soft); }
        ${multi} .bvh-multi-heading svg { display: block; width: 15px; height: 15px; color: var(--bvh-multi-accent); }
        ${multi} .bvh-multi-heading strong { font-size: 13px; font-weight: 600; }
        ${multi} .bvh-multi-heading small { flex-shrink: 0; padding: 2px 7px; border: 1px solid var(--bvh-multi-line); border-radius: 999px; font-size: 10px; color: var(--bvh-multi-muted); }
        ${multi}[data-shared-title=true] .bvh-multi-heading { padding-bottom: 8px; border-bottom: 0; }
        ${multi} .bvh-multi-video-title { flex-shrink: 0; padding: 0 16px 12px; border-bottom: 1px solid var(--bvh-multi-line); font-size: 12px; font-weight: 500; overflow-wrap: anywhere; }
        ${multi} .bvh-multi-video-title>span, ${multi} .bvh-multi-title { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        ${multi} .bvh-multi-rows { min-height: 0; padding: 0 16px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
        ${multi} .bvh-multi-row { display: flex; align-items: flex-start; gap: 10px; padding: 12px 0; }
        ${multi} .bvh-multi-row+.bvh-multi-row { border-top: 1px solid var(--bvh-multi-line); }
        ${multi} .bvh-multi-page { flex-shrink: 0; min-width: 32px; padding: 3px 6px; border-radius: 6px; background: var(--bvh-multi-surface); color: var(--bvh-multi-muted); font-size: 11px; font-weight: 600; text-align: center; }
        ${multi} .bvh-multi-detail { flex: 1; min-width: 0; }
        ${multi} .bvh-multi-title { margin-bottom: 5px; font-size: 12px; font-weight: 500; overflow-wrap: anywhere; }
        ${multi} .bvh-multi-status { font-size: 12px; overflow-wrap: anywhere; }
        ${multi} .bvh-multi-status strong { display: flex; align-items: center; flex-shrink: 0; gap: 4px; color: var(--bvh-multi-ink); font-size: 11px; font-weight: 600; }
        ${multi} .bvh-multi-row[data-complete=true] .bvh-multi-status strong { color: var(--bvh-multi-complete); }
        ${multi} .bvh-multi-status svg { width: 12px; height: 12px; }
        ${multi} .bvh-multi-track { height: 3px; margin: 7px 0; border-radius: 3px; background: var(--bvh-multi-line); overflow: hidden; }
        ${multi} .bvh-multi-track>span { display: block; height: 100%; border-radius: inherit; background: var(--bvh-multi-progress); }
        ${multi} .bvh-multi-row[data-complete=true] .bvh-multi-track>span { background: var(--bvh-multi-complete); opacity: .55; }
        ${multi} .bvh-multi-detail time { display: block; margin-top: 6px; font-size: 10px; line-height: 1.4; color: var(--bvh-multi-muted); }
        ${multi} .bvh-multi-note { display: flex; align-items: center; gap: 6px; flex-shrink: 0; padding: 9px 16px; border-top: 1px solid var(--bvh-multi-line); border-radius: 0 0 13px 13px; background: var(--bvh-multi-surface); color: var(--bvh-multi-muted); font-size: 10px; }
        ${multi} .bvh-multi-note::before { content: ''; width: 4px; height: 4px; border-radius: 50%; background: currentColor; opacity: .5; }
        ${multi} .bvh-multi-note[data-state=error] { color: var(--bvh-multi-error); }
        ${multi} .bvh-multi-note[data-state=success] { color: var(--bvh-multi-complete); }
        .bvh-float-heading { display: flex; align-items: center; gap: .5em; min-width: 0; }
        .bvh-float-icon { display: grid; place-items: center; color: var(--bvh-float-accent); flex: 0 0 auto; }
        .bvh-float-icon svg { width: 1.25em; height: 1.25em; }
        .bvh-float-status { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .85em; font-weight: 500; color: var(--bvh-float-muted); }
        .bvh-float-page { margin-left: auto; font-size: .8em; color: var(--bvh-float-muted); flex: 0 1 auto; max-width: 45%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
        .bvh-float-progress { display: flex; align-items: baseline; justify-content: flex-start; gap: .75em; margin-top: .65em; }
        .bvh-float-time { font-size: 1.85em; font-weight: 700; line-height: 1.1; letter-spacing: -.5px; }
        .bvh-float-percent { color: var(--bvh-float-muted); font-size: .85em; }
        .bvh-float-track { display: block; height: 2px; margin-top: .55em; background: var(--bvh-float-line); border-radius: 3px; overflow: hidden; }
        .bvh-float-fill { display: block; height: 100%; background: var(--bvh-float-accent); border-radius: inherit; }
        .bvh-float-saved { display: block; color: var(--bvh-float-muted); font-size: .75em; margin-top: .7em; overflow-wrap: anywhere; }
        .bvh-floating-entry[data-kind=quick] { width: max-content; border-radius: 999px; padding: .6em .85em; }
        .bvh-floating-entry[data-mode=compact] { width: max-content; border-radius: 999px; padding: .6em .8em; }
        .bvh-floating-entry[data-mode=compact] .bvh-float-heading { flex-wrap: nowrap; }
        .bvh-float-compact-percent { font-size: .92em; margin-left: 3px; color: var(--bvh-float-muted); flex-shrink: 0; }
        .bvh-floating-entry.bvh-floating-preview { position: relative; inset: auto; z-index: auto; max-width: 100%; cursor: default; touch-action: auto; }
        @media(prefers-reduced-motion:reduce) { .bvh-floating-entry, .bvh-floating-entry > *, .bvh-floating-entry::after { transition: none; } .bvh-multi-history { animation: none !important; } }
        .bvh-history-sync-float { position: fixed; right: 22px; bottom: 86px; z-index: 9998; border: 1px solid #00aeec; background: #00aeec; color: #fff; border-radius: 6px; padding: 9px 13px; cursor: pointer; font-weight: 800; font-size: 13px; line-height: 1.2; box-shadow: 0 4px 16px rgba(0,174,236,.28); transition: opacity .18s ease, transform .18s ease, background .18s ease; }
        .bvh-history-sync-float:hover { background: #0097d8; transform: translateY(-1px); }
        .bvh-history-sync-float.loading, .bvh-history-sync-float:disabled { opacity: .72; cursor: wait; transform: none; }
        .bvh-modal-mask { position: fixed; inset: 0; z-index: 100000; background: rgba(0,0,0,.42); display: flex; align-items: center; justify-content: center; }
        .bvh-modal { width: min(980px, calc(100vw - 28px)); max-height: min(760px, calc(100vh - 28px)); background: #fff; color: #18191c; border-radius: 10px; box-shadow: 0 18px 60px rgba(0,0,0,.28); display: flex; flex-direction: column; overflow: hidden; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
        .bvh-modal-header { display: flex; align-items: center; justify-content: space-between; padding: 18px 24px; border-bottom: 1px solid #edf0f2; background: #fff; }
        .bvh-modal-title { font-size: 20px; font-weight: 800; letter-spacing: 0; }
        .bvh-modal-close { border: 0; background: transparent; font-size: 24px; line-height: 1; cursor: pointer; color: #61666d; }
        .bvh-tabs { display: flex; gap: 12px; padding: 0 24px; border-bottom: 1px solid #edf0f2; background: #fff; }
        .bvh-tab { border: 0; border-bottom: 3px solid transparent; padding: 14px 4px 13px; background: transparent; cursor: pointer; color: #61666d; font-weight: 700; font-size: 15px; }
        .bvh-tab.active { color: #00aeec; border-color: #00aeec; }
        .bvh-modal-body { padding: 18px 24px 22px; overflow: auto; background: #f6f8fa; }
        .bvh-pane { display: none; }
        .bvh-pane.active { display: block; }
        .bvh-settings-card { border: 1px solid #e3e5e7; border-radius: 8px; background: #fff; padding: 18px; margin-bottom: 14px; }
        .bvh-section-title { margin: 0 0 14px; color: #18191c; font-size: 15px; font-weight: 800; }
        .bvh-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px 18px; }
        .bvh-field { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 38px; }
        .bvh-field label { font-weight: 700; color: #18191c; line-height: 1.25; }
        .bvh-field input[type="number"], .bvh-field input[type="range"], .bvh-field select, .bvh-search { min-width: 120px; border: 1px solid #d0d7de; border-radius: 7px; padding: 8px 10px; background: #fff; color: #18191c; font-size: 14px; }
        .bvh-field input[type="checkbox"] { width: 18px; height: 18px; accent-color: #00aeec; }
        .bvh-opacity-control { display: grid; grid-template-columns: minmax(120px, 1fr) 72px; align-items: center; gap: 10px; min-width: 230px; }
        .bvh-opacity-control input[type="range"] { min-width: 120px; }
        .bvh-opacity-control input[type="number"] { min-width: 0; width: 72px; }
        .bvh-actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0; align-items: center; }
        .bvh-actions-search { margin-bottom: 6px; }
        .bvh-actions-search .bvh-search { flex: 1; min-width: 0; }
        .bvh-actions-bar { margin-top: 0; }
        .bvh-actions-spacer { flex: 1; }
        .bvh-retention-cleanup { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
        .bvh-retention-cleanup input, .bvh-retention-cleanup select { border: 1px solid #d0d7de; border-radius: 7px; padding: 8px 10px; background: #fff; color: #18191c; font-size: 14px; }
        .bvh-retention-cleanup input { width: 72px; min-width: 72px; }
        .bvh-retention-label { color: #61666d; font-size: 13px; font-weight: 700; }
        .bvh-history-loading { text-align: center; color: #9499a0; font-size: 14px; padding: 40px 0; }
        .bvh-btn { border: 1px solid #d0d7de; background: #fff; color: #18191c; border-radius: 7px; padding: 8px 13px; cursor: pointer; font-weight: 700; }
        .bvh-btn.primary { background: #00aeec; border-color: #00aeec; color: #fff; }
        .bvh-btn.danger { background: #f85a54; border-color: #f85a54; color: #fff; }
        .bvh-btn:disabled { opacity: .45; cursor: not-allowed; }
        .bvh-history-summary { margin: 8px 0 10px; color: #61666d; font-size: 13px; }
        .bvh-pagination { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; margin: 12px 0 0; color: #61666d; font-size: 13px; }
        .bvh-page-jump { width: 66px; min-width: 66px!important; }
        .bvh-table { width: 100%; border-collapse: collapse; font-size: 13px; }
        .bvh-table th, .bvh-table td { padding: 8px 6px; border-bottom: 1px solid #edf0f2; text-align: left; vertical-align: middle; }
        .bvh-table th { color: #61666d; font-weight: 700; white-space: nowrap; }
        .bvh-table td:nth-child(2) { max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .bvh-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
        .bvh-stat { border: 1px solid #e3e5e7; border-radius: 8px; padding: 12px; background: #fafafa; }
        .bvh-stat strong { display: block; font-size: 22px; margin-top: 4px; color: #00aeec; }
        .bvh-resume { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%); z-index: 99998; background: #fff; color: #18191c; border: 1px solid #e3e5e7; border-radius: 8px; box-shadow: 0 8px 30px rgba(0,0,0,.2); padding: 12px; display: flex; align-items: center; gap: 10px; }
        .bvh-resume span { font-weight: 600; }
        .bvh-chart-toolbar { display: flex; justify-content: flex-end; margin: 14px 0; }
        .bvh-chart-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; margin-top: 14px; }
        .bvh-chart-card { border: 1px solid #e3e5e7; border-radius: 8px; background: #fff; padding: 14px; }
        .bvh-chart-card-wide { grid-column: 1 / -1; }
        .bvh-chart-title { margin: 0 0 12px; font-size: 14px; font-weight: 800; color: #18191c; }
        .bvh-chart-row { display: grid; grid-template-columns: 72px 1fr 44px; gap: 8px; align-items: center; margin: 8px 0; }
        .bvh-chart-label { font-size: 13px; color: #18191c; font-weight: 600; }
        .bvh-chart-value { font-size: 13px; color: #18191c; text-align: right; }
        .bvh-chart-bar-track { height: 10px; background: #edf0f2; border-radius: 999px; overflow: hidden; }
        .bvh-chart-bar-fill { height: 100%; border-radius: 999px; transition: width 0.4s ease; }
        .bvh-chart-empty { color: #9499a0; font-size: 13px; padding: 18px 0; text-align: center; }
        .bvh-completion-ring { display: flex; align-items: center; justify-content: center; gap: 16px; padding: 8px 0; }
        .bvh-ring-svg { width: 90px; height: 90px; flex-shrink: 0; }
        .bvh-ring-text { display: flex; flex-direction: column; align-items: center; }
        .bvh-ring-text strong { font-size: 28px; color: #00aeec; }
        .bvh-ring-text span { font-size: 12px; color: #9499a0; }
        .bvh-svg-chart { width: 100%; height: auto; }
        .bvh-chart-scroll { overflow-x: auto; }
        .bvh-chart-scroll .bvh-svg-chart { min-width: 560px; height: 180px; }
            `);
            stylesInjected = true;
        } catch (e) { }
    };

    // --- 工具类 ---
    const Utils = {
        _debugCounters: {},
        _debugLogs: [],
        _debugLogLimit: 3000,
        _debugSessionId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        _issueLogKey: 'bvh_debug_issue_logs',
        _issueLogLimit: 800,
        _issueFlushDelay: 500,
        _issuePending: new Map(),
        _issueFlushTimer: null,
        _issuePersistedSnapshot: null,
        _isCapturingIssue: false,
        _isFlushingIssueLogs: false,
        _isConsolePassthrough: false,
        _issueHooksInstalled: false,
        _issueLifecycleHooksInstalled: false,
        _truncate: (value, limit = 2000) => {
            const text = String(value ?? '');
            return text.length > limit ? `${text.slice(0, limit)}...<truncated ${text.length - limit} chars>` : text;
        },
        _isErrorLike: (value) => {
            if (!value || typeof value !== 'object') return false;
            const tag = Object.prototype.toString.call(value);
            return tag === '[object Error]' || tag === '[object DOMException]' || ('message' in value && 'stack' in value);
        },
        _errorInfo: (value) => {
            const name = Utils._truncate(value?.name || 'Error', 120);
            const message = Utils._truncate(value?.message || String(value), 1200);
            const stack = Utils._truncate(value?.stack || '', 5000);
            return { name, message, stack };
        },
        _domNodeSummary: (value) => {
            if (!value || typeof value !== 'object' || typeof value.nodeType !== 'number') return '';
            const tag = String(value.tagName || value.nodeName || 'node').toLowerCase();
            const id = value.id ? `#${Utils._truncate(value.id, 80)}` : '';
            const cls = typeof value.className === 'string'
                ? `.${Utils._truncate(value.className.trim().split(/\s+/).slice(0, 3).join('.'), 120)}`
                : '';
            const src = value.src ? ` src=${Utils._truncate(value.src, 160)}` : '';
            const href = value.href ? ` href=${Utils._truncate(value.href, 160)}` : '';
            return `[DOM ${tag}${id}${cls}${src}${href}]`;
        },
        _toSafeDebugValue: (value, depth = 0, seen = new WeakSet()) => {
            if (value === null || value === undefined) return value;
            const type = typeof value;
            if (type === 'string') return Utils._truncate(value, 2000);
            if (type === 'number' || type === 'boolean') return value;
            if (type === 'bigint' || type === 'symbol') return String(value);
            if (type === 'function') return `[Function ${value.name || 'anonymous'}]`;
            if (Utils._isErrorLike(value)) {
                const info = Utils._errorInfo(value);
                return { name: info.name, message: info.message, stack: info.stack };
            }
            const domSummary = Utils._domNodeSummary(value);
            if (domSummary) return domSummary;
            try {
                if (value === window || value === Utils._getPageWindow()) return '[Window]';
            } catch (e) { }
            if (depth >= 3) return '[MaxDepth]';
            if (seen.has(value)) return '[Circular]';
            seen.add(value);
            if (Array.isArray(value)) {
                const items = value.slice(0, 30).map(item => Utils._toSafeDebugValue(item, depth + 1, seen));
                if (value.length > 30) items.push(`...<${value.length - 30} more>`);
                return items;
            }
            const out = {};
            let keys = [];
            try {
                keys = Object.keys(value);
            } catch (e) {
                return '[Unreadable Object]';
            }
            keys.slice(0, 30).forEach(key => {
                try {
                    out[key] = Utils._toSafeDebugValue(value[key], depth + 1, seen);
                } catch (e) {
                    out[key] = '[Unreadable]';
                }
            });
            if (keys.length > 30) out.__truncatedKeys = keys.length - 30;
            return out;
        },
        _stringifyDebugArg: (arg) => {
            if (Utils._isErrorLike(arg)) {
                const info = Utils._errorInfo(arg);
                return `${info.name}: ${info.message}${info.stack ? `\n${info.stack}` : ''}`;
            }
            if (typeof arg === 'string') return arg;
            try {
                return Utils._truncate(JSON.stringify(Utils._toSafeDebugValue(arg)), 2000);
            } catch (e) {
                return Utils._truncate(String(arg), 2000);
            }
        },
        _normalizeIssueArgs: (args) => {
            const list = Array.isArray(args) ? args : [args];
            let stack = '';
            const parts = list.map(arg => {
                if (Utils._isErrorLike(arg)) {
                    const info = Utils._errorInfo(arg);
                    if (!stack) stack = info.stack;
                    return `${info.name}: ${info.message}`;
                }
                return Utils._stringifyDebugArg(arg);
            });
            return {
                message: Utils._truncate(parts.join(' '), 2000),
                stack: Utils._truncate(stack, 5000)
            };
        },
        _issueSignature: (record) => Utils._truncate([
            record.level || '',
            record.source || '',
            record.message || '',
            record.stack || record.url || ''
        ].join('\n'), 8000),
        _createIssueRecord: (level, source, payload) => {
            const at = new Date().toISOString();
            const info = Array.isArray(payload) ? Utils._normalizeIssueArgs(payload) : payload;
            const record = {
                sessionId: Utils._debugSessionId,
                lastSessionId: Utils._debugSessionId,
                firstAt: at,
                lastAt: at,
                count: 1,
                level,
                source,
                url: location.href,
                message: Utils._truncate(info?.message || '', 2000),
                stack: Utils._truncate(info?.stack || '', 5000),
                line: Utils._truncate(info?.line || '', 4000)
            };
            record.signature = Utils._issueSignature(record);
            return record;
        },
        _mergeIssueRecordInto: (map, incoming) => {
            if (!incoming) return;
            const signature = incoming.signature || Utils._issueSignature(incoming);
            const existing = map.get(signature);
            const next = Object.assign({}, incoming, { signature });
            next.count = Math.max(1, parseInt(next.count, 10) || 1);
            if (!existing) {
                map.set(signature, next);
                return;
            }
            existing.count = (parseInt(existing.count, 10) || 1) + next.count;
            existing.firstAt = existing.firstAt && existing.firstAt < next.firstAt ? existing.firstAt : next.firstAt;
            existing.lastAt = existing.lastAt && existing.lastAt > next.lastAt ? existing.lastAt : next.lastAt;
            existing.lastSessionId = next.lastSessionId || next.sessionId || existing.lastSessionId;
            existing.url = next.url || existing.url;
            existing.message = next.message || existing.message;
            existing.stack = next.stack || existing.stack;
            existing.line = next.line || existing.line;
        },
        _mergeIssueLogs: (base, incoming) => {
            const map = new Map();
            (Array.isArray(base) ? base : []).forEach(item => Utils._mergeIssueRecordInto(map, item));
            (Array.isArray(incoming) ? incoming : []).forEach(item => Utils._mergeIssueRecordInto(map, item));
            return Array.from(map.values())
                .sort((a, b) => new Date(a.lastAt || 0).getTime() - new Date(b.lastAt || 0).getTime())
                .slice(-Utils._issueLogLimit);
        },
        _queueIssueRecord: (record) => {
            if (!CONFIG.debug || !record) return;
            const signature = record.signature || Utils._issueSignature(record);
            const existing = Utils._issuePending.get(signature);
            if (existing) {
                existing.count += 1;
                existing.lastAt = record.lastAt;
                existing.lastSessionId = record.lastSessionId;
                existing.url = record.url;
                existing.line = record.line || existing.line;
            } else {
                if (Utils._issuePending.size >= Utils._issueLogLimit) {
                    const oldestKey = Utils._issuePending.keys().next().value;
                    if (oldestKey) Utils._issuePending.delete(oldestKey);
                }
                Utils._issuePending.set(signature, record);
            }
            Utils._scheduleIssueFlush();
        },
        _scheduleIssueFlush: () => {
            if (Utils._issueFlushTimer) return;
            Utils._issueFlushTimer = setTimeout(() => {
                Utils._issueFlushTimer = null;
                Utils._flushIssueLogs(false);
            }, Utils._issueFlushDelay);
        },
        _flushIssueLogs: (light = false) => {
            if (Utils._isFlushingIssueLogs || Utils._issuePending.size === 0) return false;
            Utils._isFlushingIssueLogs = true;
            const keys = Array.from(Utils._issuePending.keys());
            const pending = keys.map(key => Utils._issuePending.get(key)).filter(Boolean);
            try {
                let latest = Utils._issuePersistedSnapshot;
                if (!light) {
                    latest = GM_getValue(Utils._issueLogKey, []);
                } else if (!latest) {
                    return false;
                }
                const merged = Utils._mergeIssueLogs(Array.isArray(latest) ? latest : [], pending);
                GM_setValue(Utils._issueLogKey, merged);
                Utils._issuePersistedSnapshot = merged;
                keys.forEach(key => Utils._issuePending.delete(key));
                return true;
            } catch (e) {
                return false;
            } finally {
                Utils._isFlushingIssueLogs = false;
            }
        },
        _pushDebugLog: (level, label, args, options = {}) => {
            const line = `${new Date().toISOString()} ${label} ${args.map(Utils._stringifyDebugArg).join(' ')}`;
            Utils._debugLogs.push(line);
            if (Utils._debugLogs.length > Utils._debugLogLimit) {
                Utils._debugLogs.splice(0, Utils._debugLogs.length - Utils._debugLogLimit);
            }
            if (!options.skipIssue && (level === 'warn' || level === 'error')) {
                const issue = Utils._createIssueRecord(level, 'script', args);
                issue.line = line;
                Utils._queueIssueRecord(issue);
            }
        },
        _writeLog: (level, label, args, alwaysConsole = false) => {
            Utils._pushDebugLog(level, label, args);
            if (alwaysConsole || CONFIG.debug) {
                const writer = console[level] || console.log;
                try {
                    Utils._isConsolePassthrough = true;
                    writer.apply(console, [label, ...args]);
                } finally {
                    Utils._isConsolePassthrough = false;
                }
            }
        },
        log: (...args) => { if (CONFIG.debug) Utils._writeLog('log', '[BvH]', args); },
        warn: (...args) => { if (CONFIG.debug) Utils._writeLog('warn', '[BvH Warn]', args); },
        error: (...args) => Utils._writeLog('error', '[BvH Error]', args, true),
        debugTime: (name) => {
            const start = performance.now();
            return (extra = '') => {
                if (!CONFIG.debug) return;
                const cost = performance.now() - start;
                const suffix = extra ? ` ${extra}` : '';
                const level = cost >= 80 ? 'warn' : 'log';
                Utils._writeLog(level, '[BvH Perf]', [`${name}: ${cost.toFixed(1)}ms${suffix}`]);
            };
        },
        logSlow: (name, start, extra = '', threshold = 80, level = 'warn') => {
            if (!CONFIG.debug) return;
            const cost = performance.now() - start;
            if (cost >= threshold) {
                Utils._writeLog(level, '[BvH Slow]', [`${name}: ${cost.toFixed(1)}ms${extra ? ` ${extra}` : ''}`]);
            }
        },
        count: (name, step = 1) => {
            if (!CONFIG.debug) return 0;
            Utils._debugCounters[name] = (Utils._debugCounters[name] || 0) + step;
            return Utils._debugCounters[name];
        },
        logEvery: (name, interval, ...args) => {
            if (!CONFIG.debug) return;
            const count = Utils.count(name);
            if (count === 1 || count % interval === 0) {
                Utils._writeLog('log', '[BvH Count]', [`${name}: ${count}`, ...args]);
            }
        },
        _captureExternalIssue: (level, source, payload) => {
            if (!CONFIG.debug || Utils._isCapturingIssue || Utils._isFlushingIssueLogs) return;
            Utils._isCapturingIssue = true;
            try {
                const issue = Utils._createIssueRecord(level, source, payload);
                const line = issue.line || `${issue.lastAt} [BvH ${source}] ${issue.message}${issue.stack ? `\n${issue.stack}` : ''}`;
                Utils._pushDebugLog(level, `[BvH ${source}]`, [issue.message, issue.stack].filter(Boolean), { skipIssue: true });
                issue.line = line;
                Utils._queueIssueRecord(issue);
            } catch (e) {
            } finally {
                Utils._isCapturingIssue = false;
            }
        },
        _getPageWindow: () => {
            try {
                return typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
            } catch (e) {
                return window;
            }
        },
        _hookConsoleMethod: (consoleObj, level) => {
            try {
                if (!consoleObj || typeof consoleObj[level] !== 'function' || consoleObj[level].__bvhIssueHooked) return;
                const original = consoleObj[level];
                const hooked = function (...args) {
                    try {
                        if (!Utils._isConsolePassthrough) {
                            const info = Utils._normalizeIssueArgs(args);
                            Utils._captureExternalIssue(level, `console.${level}`, info);
                        }
                    } catch (e) { }
                    return original.apply(this, args);
                };
                Object.defineProperty(hooked, '__bvhIssueHooked', { value: true });
                consoleObj[level] = hooked;
            } catch (e) { }
        },
        _hookConsoleIssues: () => {
            const targets = [];
            const pageWindow = Utils._getPageWindow();
            try {
                if (pageWindow?.console) targets.push(pageWindow.console);
            } catch (e) { }
            try {
                if (window.console && !targets.includes(window.console)) targets.push(window.console);
            } catch (e) { }
            targets.forEach(consoleObj => {
                Utils._hookConsoleMethod(consoleObj, 'warn');
                Utils._hookConsoleMethod(consoleObj, 'error');
            });
        },
        _hookWindowIssues: () => {
            const bind = (targetWindow) => {
                try {
                    if (!targetWindow?.addEventListener) return false;
                    targetWindow.addEventListener('error', (event) => {
                        try {
                            const locationText = event.filename ? ` @ ${event.filename}:${event.lineno || 0}:${event.colno || 0}` : '';
                            const errorInfo = Utils._isErrorLike(event.error) ? Utils._errorInfo(event.error) : null;
                            Utils._captureExternalIssue('error', 'window.error', {
                                message: Utils._truncate(`${event.message || errorInfo?.message || 'window error'}${locationText}`, 2000),
                                stack: errorInfo?.stack || ''
                            });
                        } catch (e) { }
                    }, true);
                    targetWindow.addEventListener('unhandledrejection', (event) => {
                        try {
                            const info = Utils._normalizeIssueArgs([event.reason]);
                            Utils._captureExternalIssue('error', 'unhandledrejection', info);
                        } catch (e) { }
                    }, true);
                    return true;
                } catch (e) {
                    return false;
                }
            };
            if (!bind(Utils._getPageWindow())) {
                bind(window);
            }
        },
        installIssueLifecycleHooks: () => {
            if (Utils._issueLifecycleHooksInstalled) return;
            Utils._issueLifecycleHooksInstalled = true;
            const lightFlush = () => Utils._flushIssueLogs(true);
            try { window.addEventListener('pagehide', lightFlush, { capture: true }); } catch (e) { }
            try { window.addEventListener('beforeunload', lightFlush, { capture: true }); } catch (e) { }
            try {
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'hidden') lightFlush();
                }, { capture: true });
            } catch (e) { }
        },
        installIssueHooks: () => {
            if (Utils._issueHooksInstalled || !CONFIG.debug) return;
            Utils._issueHooksInstalled = true;
            Utils.installIssueLifecycleHooks();
            Utils._hookWindowIssues();
            Utils._hookConsoleIssues();
        },
        _getHistoricalIssueLogs: () => {
            Utils._flushIssueLogs(false);
            try {
                const logs = GM_getValue(Utils._issueLogKey, []);
                Utils._issuePersistedSnapshot = Array.isArray(logs) ? logs : [];
                return Utils._issuePersistedSnapshot.filter(item => item?.lastSessionId !== Utils._debugSessionId);
            } catch (e) {
                return [];
            }
        },
        _formatIssueLogRecord: (item) => {
            const count = parseInt(item.count, 10) || 1;
            const header = `${item.lastAt || item.firstAt || ''} [${String(item.level || '').toUpperCase()}] ${item.source || 'unknown'}${count > 1 ? ` x${count}` : ''} ${item.url || ''}`.trim();
            const body = [item.message, item.stack].filter(Boolean).join('\n');
            return `${header}${body ? `\n${body}` : ''}`;
        },
        clearDebugLogs: async () => {
            Utils._debugLogs = [];
            Utils._debugCounters = {};
            Utils._issuePending.clear();
            if (Utils._issueFlushTimer) {
                clearTimeout(Utils._issueFlushTimer);
                Utils._issueFlushTimer = null;
            }
            Utils._issuePersistedSnapshot = [];
            try { GM_deleteValue(Utils._issueLogKey); } catch (e) { }
            await ImportDiagnostics.clear();
        },
        downloadDebugLog: async () => {
            const historicalIssues = Utils._getHistoricalIssueLogs();
            const importDiagnostics = await ImportDiagnostics.collect();
            const version = typeof GM_info !== 'undefined' ? (GM_info.script?.version || 'unknown') : 'unknown';
            const lines = [
                '# Bilibili视频观看历史记录 调试日志',
                `导出时间: ${Utils.formatTime()}`,
                `脚本版本: ${version}`,
                `脚本管理器: ${importDiagnostics.environment.manager} ${importDiagnostics.environment.managerVersion}`,
                `日志会话: ${Utils._debugSessionId}`,
                `页面地址: ${location.href}`,
                `UserAgent: ${navigator.userAgent}`,
                `调试开关: ${CONFIG.debug}`,
                `页面状态: ${document.readyState}`,
                `可见状态: ${document.visibilityState}`,
                `当前页面日志条数: ${Utils._debugLogs.length}/${Utils._debugLogLimit}`,
                `历史异常日志条数: ${historicalIssues.length}/${Utils._issueLogLimit}`,
                '',
                '# 当前配置',
                JSON.stringify(CONFIG, null, 2),
                '',
                '# 调试计数器',
                JSON.stringify(Utils._debugCounters, null, 2),
                '',
                '# 存储缓存状态',
                typeof StorageManager === 'undefined'
                    ? 'StorageManager unavailable'
                    : JSON.stringify({
                        cachedShards: StorageManager._shardCache?.size || 0,
                        indexedBases: StorageManager._bvBaseIndex?.size || 0,
                        allKeysCached: !!StorageManager._allKeysCache,
                        allKeysCacheSize: StorageManager._allKeysCache?.length || 0,
                        cachedCommits: StorageManager._store?.commits.size || 0,
                        cachedCommitEntries: [...(StorageManager._store?.commits.values() || [])].reduce((count, commit) => count + (commit.entries?.length || 0), 0),
                        cachedHeaders: StorageManager._store?.headers.size || 0,
                        viewEntries: StorageManager._store?.entries.size || 0,
                        queuedWrites: StorageManager._queuedWrites || 0,
                        syncRetries: StorageManager._store?.scanRetries || 0,
                        backgroundRunning: !!StorageManager._maintenance,
                        maintenance: StorageManager._maintenanceStats || null,
                        storageIO: HistoryStoreIO.metrics,
                        foregroundPriority: { playing: HistoryWorkPriority.players.size, remoteBusy: HistoryWorkPriority.peers.size,
                            channelAvailable: !!HistoryWorkPriority.channel, unavailable: !!HistoryWorkPriority.unavailable },
                        playback: typeof VideoPlayerObserver === 'undefined' ? null : VideoPlayerObserver.metrics
                    }, null, 2),
                '',
                '# 导入失败诊断（无需开启调试，最多保留 20 条）',
                JSON.stringify(importDiagnostics, null, 2),
                '',
                '# 当前页面日志',
                ...Utils._debugLogs,
                '',
                '# 历史 warning/error 日志',
                ...(historicalIssues.length ? historicalIssues.map(Utils._formatIssueLogRecord) : ['(无历史 warning/error 日志)'])
            ];
            const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `bvh-debug-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.log`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            Utils.log('Debug log downloaded', `current=${Utils._debugLogs.length}`, `issues=${historicalIssues.length}`);
        },
        describeElement: (el) => {
            if (!el) return '(none)';
            const tag = (el.tagName || '').toLowerCase();
            const id = el.id ? `#${el.id}` : '';
            const cls = el.className && typeof el.className === 'string'
                ? `.${el.className.trim().split(/\s+/).slice(0, 3).join('.')}`
                : '';
            const key = el.getAttribute?.('data-key') || el.getAttribute?.('data-cid') || '';
            return `${tag}${id}${cls}${key ? `[data=${key}]` : ''}`;
        },
        formatTime: () => {
            const d = new Date();
            const pad = n => String(n).padStart(2, '0');
            return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        },
        timeToSeconds: (timeStr) => {
            if (!timeStr) return 0;
            return timeStr.split(":").reverse().reduce((total, item, index) => total + parseInt(item || 0) * Math.pow(60, index), 0);
        },
        resumeSeconds: value => {
            if (typeof value !== 'string' || !/^\d+(?::[0-5]\d){1,2}$/.test(value)) return null;
            const seconds = Utils.timeToSeconds(value);
            return Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : null;
        },
        escapeHTML: (value) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
        debounce: (fn, delay) => {
            let timer;
            return function (...args) {
                if (timer) clearTimeout(timer);
                timer = setTimeout(() => fn.apply(this, args), delay);
            };
        },
        throttle: (fn, interval) => {
            let lastRun = 0;
            return function (...args) {
                const now = Date.now();
                if (now - lastRun >= interval) {
                    lastRun = now;
                    fn.apply(this, args);
                }
            };
        }
    };

    Utils.installIssueLifecycleHooks();
    if (CONFIG.debug) Utils.installIssueHooks();

    const DISPLAY_SETTINGS = new Set([
        ...Object.keys(TAG_STYLE_DEFAULTS),
        'showProgressBar',
        'showVisitedTag',
        'showMultiPageHistory',
        'tagOpacity',
        'tagPosition',
        'lowThreshold',
        'highThreshold'
    ]);

    const SettingsManager = {
        save: async (patch = {}) => {
            const next = Object.assign({}, CONFIG, patch);
            next.resumeMode = normalizeResumeMode(next);
            next.autoResumePrompt = next.resumeMode !== 'off';
            Object.assign(next, normalizeTagStyle(next));
            Object.assign(next, normalizeFloatingStyle(next));
            next.showMultiPageHistory = next.showMultiPageHistory === true;
            await HistoryStoreIO.set('bvh_settings', next);
            Object.assign(CONFIG, next);
            if (patch.debug) Utils.installIssueHooks();
            const needsDomRefresh = Object.keys(patch).some(key => DISPLAY_SETTINGS.has(key));
            if (needsDomRefresh) {
                StorageManager._notifyChange({ settingsChanged: true });
            }
        },
        reset: () => {
            Object.keys(CONFIG).forEach(key => delete CONFIG[key]);
            Object.assign(CONFIG, DEFAULT_CONFIG);
            GM_setValue('bvh_settings', Object.assign({}, CONFIG));
            StorageManager._notifyChange();
        }
    };

    const EpisodeResolver = {
        documentBase: VideoKey.base(VideoKey.fromUrl(location.href)),
        getInitialState: () => Utils._getPageWindow()?.__INITIAL_STATE__ || window.__INITIAL_STATE__ || null,
        getPlayerManifest: () => {
            for (const win of [Utils._getPageWindow(), window]) {
                try {
                    const manifest = win?.player?.getManifest?.();
                    if (manifest && typeof manifest === 'object') return manifest;
                } catch {}
            }
            return null;
        },
        getBaseKey: () => VideoKey.base(VideoKey.fromUrl(location.href) || EpisodeResolver.getInitialState()?.bvid || ''),
        getVideoPageMeta: (base = EpisodeResolver.getBaseKey()) => {
            const meta = { confirmed: false, totalPages: 0, pageByCid: new Map(), seasonKeyByCid: new Map(), hasSeason: false };
            for (const state of [Utils._getPageWindow()?.__INITIAL_STATE__, window.__INITIAL_STATE__]) {
                if (!state) continue;
                const data = state.videoData;
                const id = data?.bvid || state.bvid;
                if (data?.ugc_season) {
                    meta.hasSeason = true;
                    for (const section of data.ugc_season.sections || []) {
                        for (const ep of section?.episodes || []) {
                            const epBase = VideoKey.base(ep?.bvid);
                            if (!epBase) continue;
                            if (ep?.cid !== undefined && ep?.cid !== null) meta.seasonKeyByCid.set(String(ep.cid), epBase);
                            if (Array.isArray(ep?.pages) && ep.pages.length > 0) {
                                if (base && epBase === base) {
                                    meta.confirmed = true;
                                    meta.totalPages = Math.max(meta.totalPages, ep.pages.length);
                                }
                                ep.pages.forEach((part, idx) => {
                                    const p = Number.isSafeInteger(part?.page) && part.page > 0 ? part.page : idx + 1;
                                    if (part?.cid !== undefined && part?.cid !== null) {
                                        meta.seasonKeyByCid.set(String(part.cid), VideoKey.withPage(epBase, p));
                                        if (base && epBase === base) meta.pageByCid.set(String(part.cid), p);
                                    }
                                });
                            } else if (base && epBase === base && ep?.cid !== undefined && ep?.cid !== null) {
                                meta.confirmed = true;
                                meta.totalPages = Math.max(meta.totalPages, 1);
                                meta.pageByCid.set(String(ep.cid), 1);
                            }
                        }
                    }
                }
                if (!base || !id || VideoKey.base(id) !== base) continue;
                if (Array.isArray(data?.pages) && data.pages.length > 0) {
                    meta.confirmed = true;
                    meta.totalPages = Math.max(meta.totalPages, data.pages.length);
                    data.pages.forEach((part, index) => {
                        const page = Number.isSafeInteger(part?.page) && part.page > 0 ? part.page : index + 1;
                        if (part?.cid !== undefined && part?.cid !== null) meta.pageByCid.set(String(part.cid), page);
                    });
                }
            }
            if (!meta.confirmed && base) {
                for (const podEl of document.querySelectorAll('.video-pod__item[data-key]')) {
                    if (VideoKey.base(VideoKey.fromText(podEl.getAttribute('data-key'))) !== base) continue;
                    const subPages = podEl.querySelectorAll('.page-list .simple-base-item.page-item');
                    if (subPages.length > 0) {
                        meta.confirmed = true;
                        meta.totalPages = subPages.length;
                    } else if (podEl.querySelector('.single-p')) {
                        meta.confirmed = true;
                        meta.totalPages = 1;
                    }
                    break;
                }
            }
            return meta;
        },
        _collectItems: () => {
            const seen = new Set();
            const items = [];
            const add = (el, cid, title, key = '', guessedPage = false) => {
                if (!cid || seen.has(cid)) return;
                seen.add(cid);
                const directKey = VideoKey.normalize(key);
                items.push({
                    el,
                    cid,
                    page: directKey ? VideoKey.page(directKey) : 1,
                    key: directKey,
                    base: directKey ? VideoKey.base(directKey) : '',
                    guessedPage: Boolean(directKey && guessedPage),
                    title: (title || '').trim()
                });
            };
            const normalizeTitle = (value) => String(value || '').replace(/\s+/g, '').trim();
            const sectionBaseByTitle = new Map();
            const keyByTitle = new Map();
            const sectionVideoKeys = [];
            const actionListVideoKeys = [];
            const sectionMultiBases = new Set();
            const currentBase = EpisodeResolver.getBaseKey();
            const pageMeta = EpisodeResolver.getVideoPageMeta(currentBase);
            const isListRoute = /\/(list|medialist\/play)\//.test(location.pathname);
            const podElements = Array.from(document.querySelectorAll('.video-pod__item[data-key]'));
            const hasCollectionPod = isListRoute
                || pageMeta.hasSeason
                || !!document.querySelector('.video-pod__list.section, .video-pod .single-p, .video-pod .multi-p, .video-pod .page-list, .action-list-item-wrap[data-key]')
                || podElements.some(el => !!VideoKey.fromText(el.getAttribute('data-key')));
            let numericPodPage = 0;

            podElements.forEach(el => {
                const dataKey = el.getAttribute('data-key');
                const cidStr = String(dataKey || '');
                const hasSubPages = !!el.querySelector('.page-list .simple-base-item.page-item');
                let guessedPage = false;
                let directKey = VideoKey.fromText(dataKey)
                    || pageMeta.seasonKeyByCid.get(cidStr)
                    || (currentBase && pageMeta.pageByCid.has(cidStr) ? VideoKey.withPage(currentBase, pageMeta.pageByCid.get(cidStr)) : '');
                if (!directKey && !pageMeta.confirmed && !hasCollectionPod && currentBase && /^\d+$/.test(cidStr)) {
                    numericPodPage += 1;
                    directKey = VideoKey.withPage(currentBase, numericPodPage);
                    guessedPage = true;
                }
                const title = el.querySelector('.multi-p > .simple-base-item.head .title-txt')?.textContent ||
                    el.querySelector('.single-p .title-txt')?.textContent ||
                    el.querySelector('.title-txt')?.textContent ||
                    el.querySelector('.title')?.getAttribute('title') ||
                    el.textContent;
                const normalizedTitle = normalizeTitle(title);
                if (directKey && !guessedPage && normalizedTitle) {
                    keyByTitle.set(normalizedTitle, directKey);
                    if (hasSubPages) sectionBaseByTitle.set(normalizedTitle, directKey);
                }
                if (directKey && !guessedPage && !hasSubPages) {
                    sectionVideoKeys.push(directKey);
                }
                if (directKey && hasSubPages) sectionMultiBases.add(directKey);
                add(el, dataKey, title, directKey, guessedPage);
            });
            const sectionPageIndexes = new Map();
            document.querySelectorAll('.video-pod__list.section .video-pod__item[data-key] .page-list .simple-base-item.page-item').forEach(el => {
                const parent = el.closest('.video-pod__item[data-key]');
                const baseKey = VideoKey.fromText(parent?.getAttribute('data-key'));
                if (!baseKey) return;
                const page = (sectionPageIndexes.get(parent) || 0) + 1;
                sectionPageIndexes.set(parent, page);
                const key = VideoKey.withPage(baseKey, page);
                add(el, `section-page:${baseKey}:${page}`, el.querySelector('.title-txt')?.textContent || el.querySelector('.title')?.getAttribute('title') || el.textContent, key);
            });
            document.querySelectorAll('.action-list-item-wrap[data-key]').forEach(el => {
                const key = VideoKey.fromText(el.getAttribute('data-key'));
                if (!key) return;
                const title = (el.querySelector('.info .title')?.getAttribute('title') || el.querySelector('.info .title')?.textContent || el.textContent || '').trim();
                const normalizedTitle = normalizeTitle(title);
                if (normalizedTitle && !keyByTitle.has(normalizedTitle)) keyByTitle.set(normalizedTitle, key);
                actionListVideoKeys.push(key);
                add(el, `action-list:${key}`, title, key);
            });
            document.querySelectorAll('.bpx-player-ctrl-eplist-episodes').forEach(group => {
                const groupTitle = group.querySelector('.bpx-player-ctrl-eplist-episodes-title-text')?.textContent || '';
                const isActiveGroup = group.querySelector('.bpx-state-multi-active-item') || group.querySelector('.bpx-player-ctrl-eplist-multi-menu-item.bpx-state-multi-active-item');
                const baseKey = sectionBaseByTitle.get(normalizeTitle(groupTitle)) || (isActiveGroup && sectionMultiBases.has(currentBase) ? currentBase : '');
                if (!baseKey) return;
                const episodes = Array.from(group.querySelectorAll('.bpx-player-ctrl-eplist-episodes-content .bpx-player-ctrl-eplist-multi-menu-item[data-cid]'));
                episodes.forEach((el, index) => {
                    const page = index + 1;
                    const cid = el.getAttribute('data-cid');
                    const key = VideoKey.withPage(baseKey, page);
                    add(el, cid, el.querySelector('.bpx-player-ctrl-eplist-multi-menu-item-text')?.textContent || el.textContent, key);
                });
            });
            const orderedCollectionKeys = sectionVideoKeys.length > 0 ? sectionVideoKeys : actionListVideoKeys;
            const playerMenuItems = Array.from(document.querySelectorAll('.bpx-player-ctrl-eplist-multi-menu-item[data-cid]'));
            const canMapPlayerByOrder = orderedCollectionKeys.length > 1 && orderedCollectionKeys.length === playerMenuItems.length;
            playerMenuItems.forEach((el, index) => {
                const cid = el.getAttribute('data-cid');
                const cidStr = String(cid || '');
                const title = el.querySelector('.bpx-player-ctrl-eplist-multi-menu-item-text')?.textContent || el.textContent;
                const resolvedKey = keyByTitle.get(normalizeTitle(title))
                    || (canMapPlayerByOrder ? orderedCollectionKeys[index] : '')
                    || pageMeta.seasonKeyByCid.get(cidStr)
                    || (currentBase && pageMeta.pageByCid.has(cidStr) ? VideoKey.withPage(currentBase, pageMeta.pageByCid.get(cidStr)) : '');
                add(el, cid, title, resolvedKey);
            });

            return items;
        },
        _itemsCache: null,
        _itemsCacheInvalidator: null,
        _invalidateItemsCache: () => {
            EpisodeResolver._itemsCache = null;
            EpisodeResolver._itemsCacheInvalidator = null;
        },
        _scheduleItemsCacheInvalidation: () => {
            if (EpisodeResolver._itemsCacheInvalidator) return;
            const schedule = typeof queueMicrotask === 'function'
                ? (cb) => queueMicrotask(cb)
                : (cb) => setTimeout(cb, 0);
            EpisodeResolver._itemsCacheInvalidator = schedule(() => {
                EpisodeResolver._invalidateItemsCache();
            });
        },
        getItems: () => {
            if (EpisodeResolver._itemsCache) return EpisodeResolver._itemsCache;
            const items = EpisodeResolver._collectItems();
            EpisodeResolver._itemsCache = items;
            EpisodeResolver._scheduleItemsCacheInvalidation();
            return items;
        },
        getActiveItem: () => {
            const currentBase = EpisodeResolver.getBaseKey();
            const items = EpisodeResolver.getItems().filter(item => currentBase ? (item.base === currentBase || VideoKey.base(item.key) === currentBase) : Boolean(item.key));
            const isVisible = (item) => !item.el.closest('.page-list[style*="display:none"], .page-list[style*="display: none"]');
            return items.find(item =>
                isVisible(item) &&
                VideoKey.normalize(item.key) === currentBase &&
                item.el.matches?.('.video-pod__item[data-key]') &&
                (item.el.getAttribute('data-scrolled') === 'true' ||
                    item.el.querySelector('.single-p .simple-base-item.active') ||
                    item.el.querySelector('.single-p .playing-gif:not([style*="display: none"]):not([style*="display:none"])'))
            ) || items.find(item =>
                isVisible(item) &&
                item.el.matches?.('.video-pod__list.section .simple-base-item.page-item') &&
                (item.el.classList.contains('active') || item.el.getAttribute('data-scrolled') === 'true')
            ) || items.find(item =>
                isVisible(item) &&
                item.el.matches?.('.video-pod__list.section .simple-base-item.page-item') &&
                item.el.querySelector('.playing-gif:not([style*="display: none"]):not([style*="display:none"])')
            ) || items.find(item =>
                isVisible(item) &&
                (item.el.classList.contains('active') || item.el.classList.contains('bpx-state-multi-active-item'))
            ) || items.find(item =>
                isVisible(item) &&
                item.el.getAttribute('data-scrolled') === 'true' &&
                !item.el.querySelector('.page-list .simple-base-item.page-item.active')
            );
        },
        getCurrentPage: () => {
            const fromUrl = VideoKey.page(VideoKey.fromUrl(location.href));
            if (fromUrl > 1) return fromUrl;

            const active = EpisodeResolver.getActiveItem();
            if (active?.guessedPage) return fromUrl || 1;
            return active?.page || fromUrl || 1;
        },
        getCurrentKey: () => {
            const base = EpisodeResolver.getBaseKey();
            const currentPage = EpisodeResolver.getCurrentPage();
            if (base && currentPage > 1) return VideoKey.withPage(base, currentPage);

            const active = EpisodeResolver.getActiveItem();
            if (!active?.guessedPage && active?.key && VideoKey.base(active.key) === base) return active.key;
            return base ? VideoKey.withPage(base, currentPage) : (active?.guessedPage ? '' : (active?.key || ''));
        },
        getPageLabel: (keyOrPage) => {
            const page = typeof keyOrPage === 'number' ? keyOrPage : VideoKey.page(keyOrPage);
            return `P${page || 1}`;
        },
        cleanTitle: value => String(value || '').trim().replace(/\s*(?:[_-]\s*哔哩哔哩(?:[_-]bilibili)?|_\s*bilibili)\s*$/i, '').trim(),
        getTitleInfo: base => {
            const info = { title: '', parts: new Map(), confirmed: false, totalPages: 0 };
            for (const state of [Utils._getPageWindow()?.__INITIAL_STATE__, window.__INITIAL_STATE__]) {
                const data = state?.videoData;
                // SPA 先更新路由字段时，只有视频数据自身的编号能够证明标题归属。
                const id = data?.bvid || (base === EpisodeResolver.documentBase && state?.bvid);
                if (!data || !id || VideoKey.base(id) !== base) continue;
                info.confirmed = true;
                info.title ||= EpisodeResolver.cleanTitle(data.title);
                const pages = Array.isArray(data.pages) ? data.pages : [];
                info.totalPages = Math.max(info.totalPages, pages.length, Number.isSafeInteger(data.videos) ? data.videos : 0);
                // 单 P 的 part 常是投稿文件名、曲名或编号，和视频主标题可以完全不同。
                if (info.totalPages < 2) continue;
                pages.forEach((part, index) => {
                    const page = part?.page ?? index + 1, title = typeof part?.part === 'string' ? EpisodeResolver.cleanTitle(part.part) : '';
                    if (Number.isSafeInteger(page) && page > 0 && title) info.parts.set(VideoKey.withPage(base, page), title);
                });
            }
            return info;
        },
        resolvePartTitle: (key, storedTitle, info) => {
            const stored = EpisodeResolver.cleanTitle(storedTitle), part = info.parts.get(key);
            // 已保存的独立标题可能来自手动刷新，不让仍在播放的旧页面元数据把它改回去。
            return part && (!stored || stored === info.title || stored === part) ? part : stored;
        },
        fetchTitleInfo: base => {
            if (!/^(?:BV[A-Za-z0-9]{10}|av[0-9]+)$/.test(base)) return Promise.reject(new Error('视频编号无效'));
            if (typeof GM_xmlhttpRequest !== 'function') return Promise.reject(new Error('用户脚本管理器不支持标题请求'));
            const query = base.startsWith('av') ? `aid=${encodeURIComponent(base.slice(2))}` : `bvid=${encodeURIComponent(base)}`;
            return new Promise((resolve, reject) => {
                GM_xmlhttpRequest({ method: 'GET', url: `https://api.bilibili.com/x/web-interface/view?${query}`, responseType: 'json', timeout: 15000,
                    headers: { Accept: 'application/json', Referer: 'https://www.bilibili.com/' },
                    onload: response => {
                        try {
                            if ([412, 429].includes(response.status)) throw new Error('B 站请求受限，请稍后重试');
                            if (response.status !== 200) throw new Error(`获取标题失败（HTTP ${response.status}）`);
                            const body = response.response && typeof response.response === 'object' ? response.response : JSON.parse(response.responseText || response.response || '');
                            if (body.code !== 0) throw new Error([-352, -412].includes(body.code) ? 'B 站请求受限，请稍后重试' : `B 站未能返回标题（${body.code ?? '未知错误'}）`);
                            const data = body.data;
                            const matches = base.startsWith('av') ? String(data?.aid) === base.slice(2).replace(/^0+(?=\d)/, '') : data?.bvid === base;
                            if (!matches || !Array.isArray(data.pages) || !data.pages.length) throw new Error('返回的视频信息不匹配，已保留原标题');
                            const info = { title: EpisodeResolver.cleanTitle(data.title), parts: new Map(), confirmed: true, totalPages: data.pages.length };
                            if (info.totalPages === 1) {
                                if (data.pages[0]?.page !== 1 || !info.title) throw new Error('返回的视频主标题不完整，已保留原标题');
                                resolve(info); return;
                            }
                            for (const part of data.pages) {
                                const title = typeof part?.part === 'string' ? EpisodeResolver.cleanTitle(part.part) : '';
                                if (!Number.isSafeInteger(part?.page) || part.page < 1 || !title) throw new Error('返回的分 P 标题不完整，已保留原标题');
                                const key = VideoKey.withPage(base, part.page);
                                if (info.parts.has(key)) throw new Error('返回的分 P 编号重复，已保留原标题');
                                info.parts.set(key, title);
                            }
                            resolve(info);
                        } catch (error) { reject(error instanceof SyntaxError ? new Error('标题响应格式无效，请稍后重试') : error); }
                    },
                    onerror: () => reject(new Error('网络请求失败，请稍后重试')),
                    ontimeout: () => reject(new Error('获取标题超时，请稍后重试')),
                    onabort: () => reject(new Error('标题请求已取消'))
                });
            });
        },
        getLatestRecord: (base) => {
            const done = Utils.debugTime('EpisodeResolver.getLatestRecord');
            const bvBase = VideoKey.base(base);
            if (!bvBase) {
                done('skip: empty base');
                return null;
            }
            const pageMeta = EpisodeResolver.getVideoPageMeta(bvBase);
            const keys = StorageManager.getRelatedKeys(bvBase, { loadAll: true });
            let best = null;
            keys.forEach(key => {
                if (pageMeta.confirmed && pageMeta.totalPages >= 1 && VideoKey.page(key) > pageMeta.totalPages) return;
                const record = StorageManager.getRecord(key);
                if (!record || record.status !== RECORD_STATUS.WATCHED || !record.currentTime) return;
                if (Utils.timeToSeconds(record.currentTime) < MIN_RESUME_SECONDS) return;
                const t = record.savedAt ? new Date(record.savedAt).getTime() : 0;
                if (!best || t > best.time) {
                    best = { key, record, page: VideoKey.page(key), time: t };
                }
            });
            done(`base=${bvBase} related=${keys.length} latest=${best?.key || 'none'}`);
            return best;
        },
        getEpisodeRecord: (item) => {
            if (!item?.key) return null;
            return StorageManager.getRecord(item.key);
        },
        getSeekUrl: (key) => {
            const base = VideoKey.base(key);
            const page = VideoKey.page(key);
            if (!base) return location.href;
            const url = new URL(`/video/${base}/`, location.origin);
            if (page > 1) url.searchParams.set('p', String(page));
            return url.href;
        }
    };

    // 播放期间暂停后台存储；同源标签页只交换短租约，不额外写入 GM 存储。
    const HistoryWorkPriority = {
        players: new Set(), peers: new Map(), waiters: new Set(), channel: null, lastSent: 0, lastBusy: null,
        now() { return performance.timeOrigin + performance.now(); },
        localBusy() { return this.players.size > 0 || (StorageManager._queuedWrites || 0) > 0; },
        start() {
            if (this.channel || this.unavailable || StorageManager._disposed || typeof BroadcastChannel !== 'function') return;
            try {
                this.channel = new BroadcastChannel('bvh_foreground_priority_v1');
                this.channel.onmessage = ({ data }) => {
                    if (!data || typeof data.writer !== 'string' || data.writer.length > 80 || data.writer === StorageManager._tabId) return;
                    if (data.kind === 'probe') { this.refresh(true); return; }
                    if (data.kind !== 'status' || typeof data.busy !== 'boolean') return;
                    if (data.busy) {
                        if (this.peers.size >= 64) this.peers.delete(this.peers.keys().next().value);
                        this.peers.set(data.writer, this.now() + 30000);
                    } else this.peers.delete(data.writer);
                    this.wake();
                };
                this.channel.postMessage({ kind: 'probe', writer: StorageManager._tabId });
            } catch (e) { try { this.channel?.close(); } catch (_) { } this.channel = null; this.unavailable = true; }
        },
        refresh(force = false) {
            const busy = this.localBusy(), now = this.now();
            this.start(); this.wake();
            if (this.channel && busy && !this.leaseTimer) this.leaseTimer = setInterval(() => this.refresh(), 5000);
            if ((!busy || !this.channel) && this.leaseTimer) { clearInterval(this.leaseTimer); this.leaseTimer = null; }
            if (!this.channel || StorageManager._disposed || !force && busy === this.lastBusy && (!busy || now - this.lastSent < 5000)) return;
            this.lastBusy = busy; this.lastSent = now;
            try { this.channel.postMessage({ kind: 'status', writer: StorageManager._tabId, busy }); }
            catch (e) {
                try { this.channel.close(); } catch (_) { } this.channel = null; this.unavailable = true;
                clearInterval(this.leaseTimer); this.leaseTimer = null;
            }
        },
        playing(token, active) {
            if (active) this.players.add(token); else this.players.delete(token);
            this.refresh();
        },
        busy() {
            const now = this.now();
            for (const [writer, expires] of this.peers) if (expires <= now) this.peers.delete(writer);
            return this.localBusy() || this.peers.size > 0;
        },
        wake() { for (const resume of [...this.waiters]) resume(); },
        async background() {
            this.start();
            const stats = StorageManager._maintenanceStats; let since = null;
            while (!StorageManager._disposed && this.busy()) {
                if (since === null) { since = this.now(); if (stats) stats.foregroundWaits = (stats.foregroundWaits || 0) + 1; }
                if (stats) stats.waitingForForeground = true;
                await new Promise(resolve => {
                    const resume = () => { clearTimeout(timer); this.waiters.delete(resume); resolve(); };
                    const timer = setTimeout(resume, 5000); this.waiters.add(resume);
                });
            }
            if (stats) {
                stats.waitingForForeground = false;
                if (since !== null) stats.foregroundWaitMs = (stats.foregroundWaitMs || 0) + Math.round(this.now() - since);
            }
            if (StorageManager._disposed) throw new Error('页面已关闭');
        },
        dispose() {
            clearInterval(this.leaseTimer); this.leaseTimer = null;
            try { this.channel?.postMessage({ kind: 'status', writer: StorageManager._tabId, busy: false }); } catch (e) { }
            try { this.channel?.close(); } catch (e) { }
            this.channel = null; this.players.clear(); this.peers.clear(); this.wake();
        }
    };

    // --- 不可变提交协议；旧分片仅作为兼容读取基线 ---
    const HistoryStoreIO = {
        metrics: {},
        canBatch(name) { return typeof GM !== 'undefined' && typeof GM[name] === 'function'; },
        async call(name, ...args) {
            const metric = this.metrics[name] ||= { calls: 0, failed: 0, totalMs: 0, maxMs: 0 };
            const started = performance.now(); metric.calls++;
            try {
                const modern = typeof GM !== 'undefined' && GM[name];
                if (typeof modern === 'function') return await modern.apply(GM, args);
                const legacy = { getValue: typeof GM_getValue === 'function' && GM_getValue,
                    setValue: typeof GM_setValue === 'function' && GM_setValue,
                    deleteValue: typeof GM_deleteValue === 'function' && GM_deleteValue,
                    listValues: typeof GM_listValues === 'function' && GM_listValues }[name];
                if (!legacy) throw new Error(`当前脚本环境缺少存储能力：${name}`);
                return await legacy(...args);
            } catch (error) { metric.failed++; throw error; }
            finally { const elapsed = performance.now() - started; metric.totalMs += Math.round(elapsed); metric.maxMs = Math.max(metric.maxMs, Math.round(elapsed)); }
        },
        get(key, fallback) { return this.call('getValue', key, fallback); },
        set(key, value) { return this.call('setValue', key, value); },
        list() { return this.call('listValues'); },
        delete(key) { return this.call('deleteValue', key); },
        async getMany(keys) {
            if (keys.length > 1 && this.canBatch('getValues')) return this.call('getValues', keys);
            const values = await readHistoryBatch(keys, key => this.get(key));
            return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
        },
        async setMany(values) {
            if (Object.keys(values).length > 1 && this.canBatch('setValues')) return this.call('setValues', values);
            for (const [key, value] of Object.entries(values)) await this.set(key, value);
        },
        async deleteMany(keys) {
            if (keys.length > 1 && this.canBatch('deleteValues')) return this.call('deleteValues', keys);
            for (const key of keys) await this.delete(key);
        }
    };

    // 导入失败独立留存，不依赖调试开关；不保存文件正文或视频标题。
    const ImportDiagnostics = {
        prefix: 'bvh_import_diagnostic_v1_', limit: 20, memory: new Map(), errors: new WeakMap(), queue: Promise.resolve(), sequence: 0,
        environment() {
            const info = typeof GM_info === 'undefined' ? {} : GM_info;
            return { scriptVersion: info.script?.version || 'unknown', manager: info.scriptHandler || 'unknown',
                managerVersion: info.version || 'unknown', userAgent: typeof navigator === 'undefined' ? 'unknown' : navigator.userAgent };
        },
        begin(filename = '', size = null) {
            return { id: `${String(Date.now()).padStart(16, '0')}_${String(++this.sequence).padStart(12, '0')}_${crypto.randomUUID()}`, at: new Date().toISOString(),
                environment: this.environment(), file: { format: /\.csv$/i.test(filename) ? 'csv' : 'json',
                    size: Number.isFinite(size) ? size : null }, stage: '读取文件' };
        },
        sample(value, includeValue = true) {
            const type = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
            const result = { type };
            if (typeof value === 'string' || Array.isArray(value)) result.length = value.length;
            if (includeValue && ['string', 'number', 'boolean'].includes(type)) result.value = Utils._truncate(value, 120);
            return result;
        },
        invalid(context, message, details) {
            if (context) context.validation = details;
            return new Error(message);
        },
        failureMessage(error) {
            const record = error && typeof error === 'object' ? this.errors.get(error) : null;
            return '导入失败：' + (error?.message || String(error))
                + (record?.persistence === 'memory' ? '。诊断仅保留在当前页面，请先下载再刷新。' : '');
        },
        errorInfo(error, parsing = false) {
            const info = Utils._errorInfo(error);
            // JSON.parse 的原生错误可能夹带文件正文，只保留通用提示和调用栈位置。
            if (parsing) {
                const position = info.message.match(/(?:position \d+|line \d+ column \d+)/g);
                info.message = 'JSON 格式无效，文件可能损坏或不完整' + (position ? `（${position.join('；')}）` : '');
                info.stack = info.stack.split('\n').filter(line => /^\s+at\s/.test(line) || /^[^@\n]*@(?:[a-z][\w+.-]*:|\/)/i.test(line)).join('\n');
            }
            return info;
        },
        async bounded(operation) {
            let timer;
            try {
                return await Promise.race([Promise.resolve().then(operation), new Promise((_, reject) => {
                    timer = setTimeout(() => reject(new Error('诊断存储响应超时')), 1500);
                })]);
            } finally { clearTimeout(timer); }
        },
        async capture(context, error) {
            if (context.reported) return;
            context.reported = true;
            const record = { id: context.id, at: context.at, environment: context.environment, file: context.file,
                stage: context.stage, recordCount: context.recordCount ?? null,
                validation: context.validation || null, storage: context.storage || null,
                error: this.errorInfo(error, context.stage === '解析 JSON'), persistence: 'GM' };
            this.memory.set(record.id, record);
            if (error && typeof error === 'object') this.errors.set(error, record);
            while (this.memory.size > this.limit) this.memory.delete(this.memory.keys().next().value);
            const save = async () => {
                const key = this.prefix + record.id;
                let saved = false;
                try {
                    await this.bounded(async () => {
                        await HistoryStoreIO.set(key, record);
                        if ((await HistoryStoreIO.get(key))?.id !== record.id) throw new Error('诊断写入未确认');
                    });
                    saved = true;
                } catch (failure) {
                    record.persistence = 'localStorage'; record.persistenceError = this.errorInfo(failure);
                    try { localStorage.setItem(key, JSON.stringify(record)); }
                    catch (fallbackError) { record.persistence = 'memory'; record.fallbackError = this.errorInfo(fallbackError); }
                }
                // 每条故障使用独立 key，避免多个页面互相覆盖；清理只影响诊断记录。
                if (saved) try {
                    await this.bounded(async () => {
                        const keys = (await HistoryStoreIO.list()).filter(key => key.startsWith(this.prefix)).sort().reverse();
                        for (const old of keys.slice(this.limit)) await HistoryStoreIO.delete(old);
                    });
                } catch (e) { }
                try {
                    const keys = this.localKeys().sort().reverse();
                    for (const old of keys.slice(this.limit)) localStorage.removeItem(old);
                } catch (e) { }
            };
            const pending = this.queue.then(save); this.queue = pending.catch(() => {});
            // 诊断自身失败不能替换原始导入错误，内存副本仍可直接下载。
            await pending.catch(() => {});
        },
        localKeys() {
            const keys = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key?.startsWith(this.prefix)) keys.push(key);
            }
            return keys;
        },
        validRecord(record) {
            try {
                return typeof record?.id === 'string' && /^\d{16}_\d{12}_[0-9a-f-]{36}$/.test(record.id)
                    && typeof record.stage === 'string' && record.error && typeof record.error.message === 'string'
                    && JSON.stringify(record).length <= 32768;
            } catch (e) { return false; }
        },
        async collect() {
            await this.queue;
            const records = new Map(), unavailable = [];
            try {
                const results = await this.bounded(async () => {
                    const keys = (await HistoryStoreIO.list()).filter(key => key.startsWith(this.prefix)).sort().reverse().slice(0, this.limit);
                    return Promise.allSettled(keys.map(key => HistoryStoreIO.get(key)));
                });
                for (const result of results) {
                    if (result.status === 'fulfilled' && this.validRecord(result.value)) records.set(result.value.id, result.value);
                    else unavailable.push('部分持久诊断读取失败或格式无效');
                }
            } catch (e) { unavailable.push('GM 诊断存储不可读'); }
            try {
                for (const key of this.localKeys().sort().reverse().slice(0, this.limit)) {
                    try { const record = JSON.parse(localStorage.getItem(key)); if (this.validRecord(record)) records.set(record.id, record);
                        else unavailable.push('部分本地诊断格式无效'); }
                    catch (e) { unavailable.push('部分本地诊断读取失败'); }
                }
            } catch (e) { unavailable.push('本地诊断存储不可读'); }
            for (const [id, record] of this.memory) records.set(id, record);
            return { format: 'bvh-import-diagnostics', version: 1, environment: this.environment(),
                unavailable: [...new Set(unavailable)], records: [...records.values()].sort((a, b) => b.id.localeCompare(a.id)).slice(0, this.limit) };
        },
        async download() {
            const report = await this.collect();
            const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' }));
            const a = document.createElement('a'); a.href = url; a.download = `bvh-import-diagnostics-${new Date().toISOString().slice(0, 10)}.json`;
            a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        async clear() {
            await this.queue; this.memory.clear(); this.errors = new WeakMap();
            const failures = [];
            try { await this.bounded(async () => { for (const key of (await HistoryStoreIO.list()).filter(key => key.startsWith(this.prefix))) await HistoryStoreIO.delete(key); }); }
            catch (e) { failures.push('GM'); }
            try { for (const key of this.localKeys()) localStorage.removeItem(key); }
            catch (e) { failures.push('本地'); }
            if (failures.length) throw new Error(`${failures.join('、')}诊断记录未能清除，请稍后重试`);
        }
    };

    // 只读请求有限并发；所有写入仍沿用原事务顺序。
    async function readHistoryBatch(items, read) {
        const results = [];
        for (let offset = 0; offset < items.length; offset += 4) {
            const batch = await Promise.allSettled(items.slice(offset, offset + 4).map(read));
            const failure = batch.find(result => result.status === 'rejected');
            if (failure) throw failure.reason;
            results.push(...batch.map(result => result.value));
        }
        return results;
    }

    class HistoryCommitStore {
        static batchKeys = 8;
        static batchBytes = 4 * 1024 * 1024;
        constructor(io = HistoryStoreIO) {
            this.io = io;
            this.writer = crypto.randomUUID();
            this.sequence = 0;
            this.clock = 0;
            this.entries = new Map();
            this.commits = new Map();
            this.baseline = new Map();
            this.initialized = false;
            this.syncing = null;
            this.scope = null;
            this.loadedBases = new Set();
            this.loadedShards = new Set();
            this.fullLegacyLoaded = false;
            this._scopeExpanded = false;
            this._recheckCommits = new Set();
            this.headers = new Map();
            this.epoch = 'initial';
            this.pruneKey = null;
            this.pruneAt = 0;
        }
        expandScope(nextScope, nextRequested, forceRecheck = false) {
            if (this.loadedBases === null && nextScope === null) {
                if (forceRecheck) this._scopeExpanded = true;
                this.scope = null;
                this.requestedKeys = null;
                return;
            }
            if (!this._hasView) {
                if (nextScope && !this.loadedBases) this.loadedBases = new Set();
                this.scope = nextScope;
                this.requestedKeys = nextScope ? nextRequested : null;
                return;
            }
            if (nextScope !== null && (this.loadedBases === null || [...this.loadedBases].some(base => !nextScope.has(base)))) {
                this.initialized = false;
                this.fullLegacyLoaded = false;
                this.loadedBases = new Set();
                this.loadedShards.clear();
                this.baseline.clear();
                this.commits.clear();
                this._recheckCommits.clear();
                this.seenKeys = null;
                this._hasView = false;
                this._scopeExpanded = false;
                this.scope = nextScope;
                this.requestedKeys = nextRequested;
                return;
            }
            const toFull = nextScope === null;
            const loaded = this.loadedBases;
            const addedBases = toFull ? null : [...nextScope].filter(base => !loaded.has(base));
            const grewRequested = !toFull && (nextRequested?.size || 0) > (this.requestedKeys?.size || 0);
            if (toFull || addedBases.length > 0 || grewRequested || forceRecheck) {
                this._scopeExpanded = true;
                for (const [key, commit] of [...this.commits]) {
                    const bases = commit.manifest?.bases || commit.bases;
                    const needsMore = !Array.isArray(bases) || (toFull
                        ? bases.some(base => !loaded.has(base))
                        : bases.some(base => !loaded.has(base) && nextScope.has(base)));
                    if (needsMore) {
                        this.commits.delete(key);
                        this._recheckCommits.add(key);
                    }
                }
            }
            this.scope = nextScope;
            this.requestedKeys = toFull ? null : nextRequested;
        }
        version(time = Date.now()) {
            this.clock = Math.max(this.clock + 1, time);
            return [this.clock, this.writer, ++this.sequence];
        }
        static compare(a, b) {
            return a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) || a[2] - b[2];
        }
        static checksum(value, canonical = true) {
            // GM 存储回读可能重排对象字段；只固定对象键顺序，数组顺序仍参与校验。
            const text = JSON.stringify(value, canonical ? (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
                ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item : undefined);
            let hash = 2166136261;
            // FNV-1a 的乘数为 1+2+16+128+256+16777216；保留低 32 位，避免逐字符跨沙箱访问 Math。
            for (let i = 0; i < text.length; i++) {
                hash ^= text.charCodeAt(i);
                hash = (hash + (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24)) | 0;
            }
            return `${canonical ? 'sorted:' : ''}${text.length}:${hash >>> 0}`;
        }
        static verifyChecksum(value, checksum) {
            // 无前缀的旧提交继续按原序列化方式校验，不改写已有数据。
            return typeof checksum === 'string' && HistoryCommitStore.checksum(value, checksum.startsWith('sorted:')) === checksum;
        }
        async readCommit(key, knownManifest, diagnostic, visit = null, collect = true) {
            const reject = reason => { if (diagnostic) diagnostic.storage = { ...diagnostic.storage, confirmationError: reason }; return null; };
            const manifest = knownManifest || await this.io.get(key);
            if (!manifest || manifest.protocol !== 1 || !Array.isArray(manifest.blocks)
                || (!manifest.blocks.length && !(['epoch', 'prune'].includes(manifest.kind) && manifest.count === 0))) return reject('提交清单缺失或格式无效');
            const entries = [], width = collect ? 4 : 1; let total = 0;
            // 限制同时留存的数据块；后台扫描只提取版本及位置，不收集记录正文。
            for (let offset = 0; offset < manifest.blocks.length; offset += width) {
                const refs = manifest.blocks.slice(offset, offset + width);
                for (const ref of refs) if (typeof ref.key !== 'string'
                    || !ref.key.startsWith(manifest.kind === 'checkpoint' ? 'bvh_checkpoint_' : 'bvh_tx_')) return reject('数据块引用无效');
                const values = this.io.getMany ? await this.io.getMany(refs.map(ref => ref.key)) : null;
                const blocks = values ? refs.map(ref => values[ref.key]) : await readHistoryBatch(refs, ref => this.io.get(ref.key));
                for (let index = 0; index < refs.length; index++) {
                    const ref = refs[index];
                    const block = blocks[index];
                    const segmentStart = performance.now();
                    if (diagnostic) diagnostic.storage = { ...diagnostic.storage, block: ref.key,
                        expectedChecksum: ref.checksum, actualChecksum: null,
                        expectedCount: ref.count, actualCount: Array.isArray(block?.entries) ? block.entries.length : null };
                    if (!block || block.id !== manifest.id || !Array.isArray(block.entries)
                        || block.entries.length !== ref.count || typeof ref.checksum !== 'string') return reject('数据块缺失、身份、条数或校验和不匹配');
                    const actualChecksum = HistoryCommitStore.checksum(block, ref.checksum.startsWith('sorted:'));
                    if (diagnostic) diagnostic.storage.actualChecksum = actualChecksum;
                    if (actualChecksum !== ref.checksum) return reject('数据块缺失、身份、条数或校验和不匹配');
                    for (let position = 0; position < block.entries.length; position++) {
                        const entry = block.entries[position];
                        if (!entry || !VideoKey.isValid(entry.key) || !Array.isArray(entry.version)
                            || !Number.isFinite(entry.version[0]) || typeof entry.version[1] !== 'string'
                            || !Number.isFinite(entry.version[2]) || (!entry.deleted && !entry.record)) return reject('数据块中的记录或版本无效');
                        total++;
                        if (collect) entries.push(entry);
                        if (visit) visit(entry, ref, position);
                        if (position && position % 256 === 0) await new Promise(resolve => setTimeout(resolve, 0));
                    }
                    HistoryQueries.recordSegment(performance.now() - segmentStart);
                    await new Promise(resolve => setTimeout(resolve, 0));
                }
            }
            if (diagnostic) Object.assign(diagnostic.storage, { manifestCount: manifest.count, actualEntryCount: total });
            return total === manifest.count ? { manifest, entries } : reject('提交清单总条数不匹配');
        }
        async sync() {
            if (this.syncing) return this.syncing;
            this.syncing = this._sync();
            try { return await this.syncing; } finally { this.syncing = null; }
        }
        async _sync() {
            const verified = new Map();
            // 并发追加时沿用本轮已完整校验的不可变提交，避免递归保留整批历史副本。
            for (;;) {
            const keys = await this.io.list();
            const commitKeys = keys.filter(key => key.startsWith('bvh_commit_'));
            if (this._hasView && !this._incomplete && !this._scopeExpanded && this.seenKeys && commitKeys.length === this.seenKeys.size && commitKeys.every(key => this.seenKeys.has(key))) return new Set();
            const index = this.scope ? await this.io.get(StorageManager._BASE_INDEX_KEY) : null;
            const covered = new Set(index?.complete ? index.coverage || [] : []);
            const targetShards = new Set();
            if (this.scope) for (const base of this.scope) {
                for (const shard of index?.index?.[base] || []) targetShards.add(shard);
            }
            // 大批量菜单导入也可能先建立局部视图；请求 key 只遍历一次。
            if (this.scope) for (const key of this.requestedKeys || []) if (this.scope.has(VideoKey.base(key))) targetShards.add(StorageManager._getShardId(key));
            let segmentStart = performance.now();
            const yieldIfNeeded = async () => {
                if (performance.now() - segmentStart < 8) return;
                await new Promise(resolve => setTimeout(resolve, 0)); segmentStart = performance.now();
            };
            const newlyAddedBaselineKeys = new Set();
            if (!this.initialized || (this._scopeExpanded && !this.fullLegacyLoaded)) {
                const pendingBases = this.scope && this.loadedBases ? new Set([...this.scope].filter(base => !this.loadedBases.has(base))) : null;
                const pendingShards = new Set();
                if (pendingBases) {
                    for (const base of pendingBases) for (const shard of index?.index?.[base] || []) pendingShards.add(shard);
                    for (const key of this.requestedKeys || []) if (pendingBases.has(VideoKey.base(key))) pendingShards.add(StorageManager._getShardId(key));
                }
                const shardKeys = Array.from({ length: SHARD_COUNT }, (_, shard) => shard)
                    .filter(shard => !this.scope ? !this.loadedShards.has(shard)
                        : (!index?.complete ? !this.loadedShards.has(shard) || pendingBases?.size : (this.initialized ? pendingShards.has(shard) : targetShards.has(shard))))
                    .map(shard => `bvh_shard_${shard}`).filter(key => keys.includes(key));
                if (shardKeys.length) {
                    const shards = await readHistoryBatch(shardKeys, key => this.io.get(key, {}));
                    if (!this.scope) shardKeys.forEach(key => this.loadedShards.add(Number(key.slice('bvh_shard_'.length))));
                    for (const data of shards) {
                        for (const [key, record] of Object.entries(data || {})) {
                            if (this.addBaseline(key, record)) newlyAddedBaselineKeys.add(VideoKey.normalize(key));
                        }
                        await yieldIfNeeded();
                    }
                } else if (!this.scope) {
                    for (let shard = 0; shard < SHARD_COUNT; shard++) this.loadedShards.add(shard);
                }
                // 旧版独立 key 直接参与兼容视图，不删除升级前的唯一副本。
                const legacyKeys = keys.filter(key => /^(?:BV[a-zA-Z0-9]{10}|av\d+)(?:\?p=\d+)?$/.test(key)
                    && (!this.scope || (this.initialized && pendingBases ? pendingBases.has(VideoKey.base(key)) : this.scope.has(VideoKey.base(key)))));
                if (legacyKeys.length) {
                    const legacyValues = await readHistoryBatch(legacyKeys, key => this.io.get(key));
                    for (let index = 0; index < legacyKeys.length; index++) {
                        const key = legacyKeys[index], value = legacyValues[index];
                        if (value && this.addBaseline(key, value)) newlyAddedBaselineKeys.add(VideoKey.normalize(key));
                    }
                }
                this.initialized = true;
                if (!this.scope) this.fullLegacyLoaded = true;
            }
            const commits = new Map();
            this._incomplete = false;
            const skippedLegacy = new Map();
            const intersectsShards = header => Number.isInteger(header.baseGroup)
                ? [...this.scope].some(base => StorageManager._getShardId(base) === header.baseGroup) : header.blocks.some(ref => {
                const shard = header.kind === 'checkpoint' ? Number(ref.key.split('_')[2]) : Number(ref.key.split('_').at(-1));
                return targetShards.has(shard);
            });
            const loadedCommits = await readHistoryBatch(commitKeys, async key => {
                if (this.commits.has(key)) return this.commits.get(key);
                if (verified.has(key)) return verified.get(key);
                if (!this.scope) { const commit = await this.readCommit(key); if (!commit) this._incomplete = true; return commit; }
                const route = covered.has(key) && index.routes?.[key];
                // v2 路由用 null 标记全局批次；普通无关事务可在读取清单前排除。
                if (index?.routeVersion === 2 && Array.isArray(route) && !route.some(base => this.scope.has(base))) return null;
                const header = this.headers.get(key) || await this.io.get(key);
                if (!header) { this._incomplete = true; return null; }
                this.headers.set(key, header);
                if (header.kind === 'epoch' || header.kind === 'prune') {
                    const commit = await this.readCommit(key, header);
                    if (!commit) this._incomplete = true;
                    return commit;
                }
                if (!this.scope.size) return null;
                if (Array.isArray(route) && !route.some(base => this.scope.has(base))) return null;
                if (Array.isArray(header.bases)) {
                    if (!header.bases.some(base => this.scope.has(base))) return null;
                } else if (covered.has(key) && Array.isArray(header.blocks) && !intersectsShards(header)) { skippedLegacy.set(key, header); return null; }
                // 命中一个视频也校验整个事务，缺失其他块的批次仍然不可见。
                const commit = await this.readCommit(key, header);
                if (!commit) this._incomplete = true;
                return commit;
            });
            for (let index = 0; index < commitKeys.length; index++) {
                const key = commitKeys[index], commit = loadedCommits[index];
                if (commit) { commits.set(key, commit); if (commit.entries) verified.set(key, commit); }
                await yieldIfNeeded();
            }
            // 旧索引不包含已删除的 P。批次带出的其他 P 必须追查其分片里的删除标记。
            if (this.scope) {
                for (const key of this.entries.keys()) if (this.scope.has(VideoKey.base(key))) targetShards.add(StorageManager._getShardId(key));
                for (;;) {
                    for (const commit of commits.values()) if (commit.entries) for (const entry of commit.entries) {
                        if (this.scope.has(VideoKey.base(entry.key))) targetShards.add(StorageManager._getShardId(entry.key));
                    }
                    const extra = [...skippedLegacy].filter(([, header]) => intersectsShards(header));
                    if (!extra.length) break;
                    const loaded = await readHistoryBatch(extra, ([key, header]) => this.readCommit(key, header));
                    extra.forEach(([key], index) => {
                        skippedLegacy.delete(key);
                        if (loaded[index]) { commits.set(key, loaded[index]); verified.set(key, loaded[index]); } else this._incomplete = true;
                    });
                }
            }
            const afterKeys = (await this.io.list()).filter(k => k.startsWith('bvh_commit_')).sort();
            if (JSON.stringify(afterKeys) !== JSON.stringify(commitKeys.sort())) {
                this.scanRetries = (this.scanRetries || 0) + 1;
                const present = new Set(afterKeys);
                for (const key of verified.keys()) if (!present.has(key)) verified.delete(key);
                continue;
            }
            const latestEpoch = [...commits].filter(([, commit]) => ['epoch', 'prune'].includes(commit.manifest.kind))
                .sort(([a], [b]) => b.localeCompare(a))[0];
            const activeEpoch = latestEpoch?.[1].manifest.epoch || 'initial';
            if (latestEpoch && activeEpoch !== 'initial' && !WebDavFormat.uuid.test(activeEpoch))
                throw new Error('本地回滚批次无效');
            const latestPrune = [...commits].filter(([, commit]) => commit.manifest.kind === 'prune'
                && (commit.manifest.epoch || 'initial') === activeEpoch).sort(([a], [b]) => b.localeCompare(a))[0];
            const pruneKey = latestPrune?.[0] || null, pruneAt = latestPrune?.[1].manifest.cutoverAt || 0;
            const pruneCheckpoints = new Set(latestPrune?.[1].manifest.checkpoints || []);
            if (latestPrune && (!Array.isArray(latestPrune[1].manifest.checkpoints)
                || (this.scope === null && [...pruneCheckpoints].some(key => !commits.has(key))))) throw new Error('本地回收检查点不完整');
            const removed = [...this.commits.keys(), ...this._recheckCommits].some(key => !commits.has(key));
            const rebuild = !this._hasView || removed || activeEpoch !== this.epoch || pruneKey !== this.pruneKey;
            if (rebuild) {
                const needReload = [...commits].filter(([container, commit]) => !commit.entries
                    && (commit.manifest.epoch || 'initial') === activeEpoch
                    && (!pruneKey || container === pruneKey || pruneCheckpoints.has(container)
                        || (commit.manifest.kind !== 'prune' && (commit.manifest.sampledAt || 0) > pruneAt)));
                if (needReload.length) {
                    const reloaded = await readHistoryBatch(needReload, ([key, commit]) => verified.get(key) || this.readCommit(key, commit.manifest));
                    let missing = false;
                    needReload.forEach(([key], index) => {
                        if (reloaded[index]) { commits.set(key, reloaded[index]); verified.set(key, reloaded[index]); }
                        else { commits.delete(key); this.commits.delete(key); this._recheckCommits.delete(key); missing = true; }
                    });
                    if (missing) { this._incomplete = true; continue; }
                }
            }
            const entries = new Map(rebuild ? (activeEpoch === 'initial' && !pruneKey ? this.baseline : []) : this.entries), candidates = new Set(rebuild ? entries.keys() : []);
            if (!rebuild && newlyAddedBaselineKeys.size && activeEpoch === 'initial' && !pruneKey) {
                for (const key of newlyAddedBaselineKeys) {
                    const baseEntry = this.baseline.get(key);
                    if (!baseEntry || (this.scope && !this.scope.has(VideoKey.base(key)))) continue;
                    candidates.add(key);
                    const previous = entries.get(key);
                    if (!previous || HistoryCommitStore.compare(baseEntry.version, previous.version) > 0) entries.set(key, baseEntry);
                }
            }
            let processed = 0;
            for (const [container, commit] of commits) if ((commit.manifest.epoch || 'initial') === activeEpoch
                && (!pruneKey || container === pruneKey || pruneCheckpoints.has(container)
                    || (commit.manifest.kind !== 'prune' && (commit.manifest.sampledAt || 0) > pruneAt))
                && (rebuild || !this.commits.has(container))) for (const entry of commit.entries || []) {
                if (this.scope && !this.scope.has(VideoKey.base(entry.key))) continue;
                candidates.add(entry.key);
                const previous = entries.get(entry.key);
                this.clock = Math.max(this.clock, entry.version[0]);
                const cmp = previous ? HistoryCommitStore.compare(entry.version, previous.version) : 1;
                if (cmp > 0 || (cmp === 0 && container > (previous.container || ''))) entries.set(entry.key, { ...entry, container });
                if (++processed % 128 === 0) await yieldIfNeeded();
            }
            const changed = new Set();
            let compared = 0;
            for (const key of candidates) {
                const entry = entries.get(key);
                const old = this.entries.get(key);
                if (!old || HistoryCommitStore.compare(old.version, entry.version) !== 0 || old.deleted !== entry.deleted) changed.add(key);
                if (++compared % 256 === 0) await yieldIfNeeded();
            }
            if (rebuild) for (const key of this.entries.keys()) {
                if (!entries.has(key)) changed.add(key);
                if (++compared % 256 === 0) await yieldIfNeeded();
            }
            const slimmed = new Map();
            for (const [key, commit] of commits) {
                const bases = Array.isArray(commit.manifest.bases) ? commit.manifest.bases
                    : commit.bases || [...new Set((commit.entries || []).map(entry => VideoKey.base(entry.key)))];
                slimmed.set(key, { manifest: commit.manifest, bases });
            }
            this.entries = entries;
            this.commits = slimmed;
            this.epoch = activeEpoch;
            this.pruneKey = pruneKey;
            this.pruneAt = pruneAt;
            this._hasView = true;
            this.loadedBases = this.scope ? new Set(this.scope) : null;
            this._scopeExpanded = false;
            this._recheckCommits.clear();
            this.seenKeys = new Set(commitKeys);
            for (const key of this.headers.keys()) if (!this.seenKeys.has(key)) this.headers.delete(key);
            return changed;
            }
        }
        addBaseline(rawKey, value) {
            const key = VideoKey.normalize(rawKey);
            if (!key || !value) return false;
            if (this.scope && !this.scope.has(VideoKey.base(key))) return false;
            let record = StorageManager._compact(value);
            const time = Array.isArray(value) ? Date.parse(value[3]) : value.a !== undefined ? value.a * 1000 : Date.parse(value.savedAt);
            if (!Number.isFinite(time)) record = { ...record, a: null };
            const entry = { key, record, deleted: false, source: 'legacy', version: [Number.isFinite(time) ? time : 0, '', 0] };
            const old = this.baseline.get(key);
            if (!old || HistoryCommitStore.compare(entry.version, old.version) > 0) {
                this.baseline.set(key, entry);
                return true;
            }
            return false;
        }
        transactionId() { return `${String(Date.now()).padStart(16, '0')}_${this.writer}_${String(++this.sequence).padStart(12, '0')}`; }
        async prepare(entries, kind = 'tx', identity, createdAt = Date.now(), epoch = this.epoch, sampledAt = performance.timeOrigin + performance.now(), cutoverAt = null, baseGroup = null) {
            const id = identity || this.transactionId();
            const grouped = new Map();
            await HistoryQueries.each(entries, entry => {
                const shard = baseGroup === null ? StorageManager._getShardId(entry.key) : baseGroup;
                if (!grouped.has(shard)) grouped.set(shard, []);
                // 深拷贝后重试沿用原采样版本，外部修改不会改变不可变块。
                const copy = JSON.parse(JSON.stringify(entry)); delete copy.container;
                grouped.get(shard).push(copy);
            });
            const blocks = [...grouped].map(([shard, entries]) => ({
                key: kind === 'checkpoint' ? `bvh_checkpoint_${shard}_${id}` : `bvh_tx_${id}_${shard}`,
                value: { id, createdAt, entries }
            }));
            const manifest = { protocol: 1, kind, id, createdAt, count: entries.length, epoch, sampledAt,
                bases: [...new Set(entries.map(entry => VideoKey.base(entry.key)))].sort(),
                blocks: blocks.map(block => ({ key: block.key, count: block.value.entries.length, checksum: HistoryCommitStore.checksum(block.value) })) };
            if (kind === 'prune') manifest.cutoverAt = cutoverAt;
            if (baseGroup !== null) manifest.baseGroup = baseGroup;
            return { key: `bvh_commit_${id}`, blocks, manifest };
        }
        async readValues(keys) {
            if (this.io.getMany) return this.io.getMany(keys);
            const values = await readHistoryBatch(keys, key => this.io.get(key));
            return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
        }
        async writeValues(values) {
            if (this.io.setMany) return this.io.setMany(values);
            for (const [key, value] of Object.entries(values)) await this.io.set(key, value);
        }
        async writeBlocks(blocks, diagnostic, transactionKey = '', references = []) {
            const expected = new Map(references.map(ref => [ref.key, ref.checksum]));
            // 批量补齐不可变块，清单仍须等所有块回读确认后才可发布。
            for (let offset = 0; offset < blocks.length;) {
                const batch = []; let bytes = 0;
                while (offset < blocks.length && batch.length < HistoryCommitStore.batchKeys) {
                    const block = blocks[offset], known = expected.get(block.key);
                    const checksum = typeof known === 'string' ? known : HistoryCommitStore.checksum(block.value);
                    const size = Number(checksum.split(':').at(-2)) * 3;
                    if (batch.length && bytes + size > HistoryCommitStore.batchBytes) break;
                    batch.push({ block, expectedChecksum: checksum }); bytes += size; offset++;
                }
                if (diagnostic) {
                    const { block, expectedChecksum } = batch[0];
                    diagnostic.stage = '读取待写数据块'; diagnostic.storage = { transaction: transactionKey, block: block.key,
                        blockCount: blocks.length, batchCount: batch.length, expectedCount: block.value.entries.length, expectedChecksum };
                }
                const current = await this.readValues(batch.map(({ block }) => block.key)), missing = {};
                for (const { block, expectedChecksum } of batch) {
                    if (!current[block.key]) missing[block.key] = block.value;
                    else {
                        const actualChecksum = HistoryCommitStore.checksum(current[block.key], expectedChecksum.startsWith('sorted:'));
                        if (diagnostic) { diagnostic.stage = '检查提交身份'; Object.assign(diagnostic.storage, { block: block.key, expectedChecksum,
                            actualChecksum }); }
                        if (actualChecksum !== expectedChecksum) throw new Error('提交身份冲突，已保留原数据');
                    }
                }
                if (Object.keys(missing).length) {
                    if (diagnostic) diagnostic.stage = '写入数据块';
                    await this.writeValues(missing);
                }
                if (diagnostic) diagnostic.stage = '回读数据块';
                const confirmed = await this.readValues(batch.map(({ block }) => block.key));
                const segmentStart = performance.now();
                for (const { block, expectedChecksum } of batch) {
                    const value = confirmed[block.key], actualChecksum = value ? HistoryCommitStore.checksum(value, expectedChecksum.startsWith('sorted:')) : null;
                    if (diagnostic) { diagnostic.stage = '校验数据块'; Object.assign(diagnostic.storage, { block: block.key, expectedChecksum,
                        actualChecksum, expectedCount: block.value.entries.length, actualCount: Array.isArray(value?.entries) ? value.entries.length : null }); }
                    if (actualChecksum !== expectedChecksum) throw new Error('历史数据块写入未确认，请重试');
                }
                HistoryQueries.recordSegment(performance.now() - segmentStart);
                await new Promise(resolve => setTimeout(resolve, 0));
            }
        }
        async publishCheckpoints(transactions) {
            await this.writeBlocks(transactions.flatMap(transaction => transaction.blocks), undefined, '',
                transactions.flatMap(transaction => transaction.manifest.blocks));
            const prior = await this.readValues(transactions.map(transaction => transaction.key)), missing = {};
            for (const transaction of transactions) {
                if (!prior[transaction.key]) missing[transaction.key] = transaction.manifest;
                else if (!HistoryCommitStore.verifyChecksum(prior[transaction.key], HistoryCommitStore.checksum(transaction.manifest))) throw new Error('提交清单身份冲突');
            }
            await this.writeValues(missing);
            for (const transaction of transactions) if (!await this.readCommit(transaction.key, undefined, null, null, false))
                throw new Error('历史提交未确认，请保留备份并重试');
        }
        _applyLocalTx(transaction) {
            const container = transaction.key, changed = new Set();
            for (const block of transaction.blocks) {
                for (const entry of block.value.entries) {
                    if (this.scope && !this.scope.has(VideoKey.base(entry.key))) continue;
                    const previous = this.entries.get(entry.key);
                    this.clock = Math.max(this.clock, entry.version[0]);
                    const cmp = previous ? HistoryCommitStore.compare(entry.version, previous.version) : 1;
                    if (cmp > 0 || (cmp === 0 && container > (previous.container || ''))) {
                        this.entries.set(entry.key, { ...entry, container });
                        if (!previous || HistoryCommitStore.compare(previous.version, entry.version) !== 0 || previous.deleted !== entry.deleted) {
                            changed.add(entry.key);
                        }
                    }
                }
            }
            const bases = Array.isArray(transaction.manifest.bases) ? transaction.manifest.bases : [];
            this.commits.set(container, { manifest: transaction.manifest, bases });
            this.headers.set(container, transaction.manifest);
            if (this.seenKeys) this.seenKeys.add(container);
            return changed;
        }
        async publish(transaction, guard, deferSync = false, diagnostic) {
            if (!transaction.blocks.length && !['epoch', 'prune'].includes(transaction.manifest.kind)) return new Set();
            await this.writeBlocks(transaction.blocks, diagnostic, transaction.key, transaction.manifest.blocks);
            if (diagnostic) diagnostic.stage = '检查并发变更';
            if (guard && !await guard()) { const error = new Error('准备期间记录发生变化，重新评估'); error.code = 'BVH_RETRY'; throw error; }
            if (diagnostic) { diagnostic.stage = '读取提交清单'; diagnostic.storage = { transaction: transaction.key, blockCount: transaction.blocks.length }; }
            const prior = await this.io.get(transaction.key);
            const comparable = prior && !prior.bases ? { ...transaction.manifest, bases: undefined } : transaction.manifest;
            const expectedChecksum = prior || diagnostic ? HistoryCommitStore.checksum(comparable) : null;
            const actualChecksum = prior ? HistoryCommitStore.checksum(prior) : null;
            if (diagnostic) Object.assign(diagnostic.storage, { expectedChecksum, actualChecksum });
            if (prior && actualChecksum !== expectedChecksum) throw new Error('提交清单身份冲突');
            if (diagnostic) diagnostic.stage = '写入提交清单';
            const signalPayload = {
                id: transaction.manifest.id,
                commitKey: transaction.key,
                kind: transaction.manifest.kind,
                epoch: transaction.manifest.epoch || 'initial',
                bases: Array.isArray(transaction.manifest.bases) && transaction.manifest.bases.length <= 32
                    ? transaction.manifest.bases
                    : null
            };
            let signalled = false;
            if (!prior && !deferSync && this.io.canBatch?.('setValues')) {
                try {
                    await this.writeValues({ [transaction.key]: transaction.manifest, bvh_change_signal: signalPayload });
                    signalled = true;
                } catch (error) {
                    if (!await this.readCommit(transaction.key)) throw error;
                    Utils.warn('历史已提交，跨页提示稍后通过枚举补齐', error); signalled = true;
                }
            } else if (!prior) await this.io.set(transaction.key, transaction.manifest);
            if (diagnostic) diagnostic.stage = '确认提交';
            if (diagnostic) {
                if (!await this.readCommit(transaction.key, undefined, diagnostic)) throw new Error('历史提交未确认，请保留备份并重试');
            } else if (!prior) {
                const confirmedManifest = await this.io.get(transaction.key);
                if (!confirmedManifest || HistoryCommitStore.checksum(confirmedManifest) !== HistoryCommitStore.checksum(transaction.manifest)) {
                    throw new Error('历史提交未确认，请保留备份并重试');
                }
            }
            if (deferSync) return new Set();
            if (diagnostic) diagnostic.stage = '同步已提交历史';
            const currentCommitKeys = !prior && !diagnostic && this._hasView && this.seenKeys
                ? (await this.io.list()).filter(key => key.startsWith('bvh_commit_'))
                : null;
            const noConcurrentCommits = Boolean(currentCommitKeys)
                && currentCommitKeys.length === this.seenKeys.size + (this.seenKeys.has(transaction.key) ? 0 : 1)
                && currentCommitKeys.every(key => key === transaction.key || this.seenKeys.has(key));
            const canFastApply = noConcurrentCommits && !this._incomplete && !this._scopeExpanded
                && transaction.manifest.kind === 'tx' && (transaction.manifest.epoch || 'initial') === this.epoch
                && (!this.pruneKey || (transaction.manifest.sampledAt || 0) > this.pruneAt);
            const changed = canFastApply ? this._applyLocalTx(transaction) : await this.sync();
            // 提示失败不把已经完整发布的事务伪报为失败；枚举会补齐丢失信号。
            try { if (!signalled) await this.io.set('bvh_change_signal', signalPayload); }
            catch (error) { Utils.warn('历史已提交，跨页提示稍后通过枚举补齐', error); }
            return changed;
        }
        async compact({ resume = false } = {}) {
            if (this.scope) throw new Error('内部整理需要先加载完整历史');
            await this.sync();
            if (this.epoch !== 'initial' || this.pruneKey) for (const [key, commit] of [...this.commits]) {
                if ((commit.manifest.epoch || 'initial') === this.epoch) continue;
                // 已确认的新批次本身就是旧事务的完整替代，空历史也能回收旧块。
                await this.io.delete(key);
                for (const ref of commit.manifest.blocks) await this.io.delete(ref.key);
            }
            await this.sync();
            if (this.pruneKey) {
                const cutoverAt = this.commits.get(this.pruneKey)?.manifest.cutoverAt || 0;
                const protectedKeys = new Set(this.commits.get(this.pruneKey)?.manifest.checkpoints || []);
                for (const [key, commit] of [...this.commits]) {
                    if (key === this.pruneKey || protectedKeys.has(key) || commit.manifest.kind === 'epoch') continue;
                    if (commit.manifest.kind !== 'prune' && (commit.manifest.sampledAt || 0) > cutoverAt) continue;
                    await this.io.delete(key);
                    for (const ref of commit.manifest.blocks) await this.io.delete(ref.key);
                }
                await this.sync();
            }
            if (!this.entries.size) return { before: this.commits.size, after: this.commits.size };
            const before = this.commits.size;
            // 每个 base 固定进入一个整理组，避免一个全量检查点迫使视频页读取全部历史。
            const groups = new Map();
            let grouped = 0;
            for (const entry of this.entries.values()) {
                const group = StorageManager._getShardId(VideoKey.base(entry.key));
                if (!groups.has(group)) groups.set(group, []);
                groups.get(group).push(entry);
                if (++grouped % 256 === 0) await new Promise(resolve => setTimeout(resolve, 0));
            }
            const replacements = [];
            const checkpointTime = [...this.commits.values()].reduce((time, commit) => Math.max(time, Number(commit.manifest.id.split('_')[0]) || 0), Date.now()) + 1;
            for (const entries of groups.values()) {
                // 已完成的组本身就是持久进度；中断重启后验证并复用，不依赖易失游标。
                const groupKeys = new Set(entries.map(entry => entry.key));
                let matchingKey = null;
                if (resume) {
                    for (const [key, commit] of this.commits) {
                        if (commit.manifest.kind !== 'checkpoint' || commit.manifest.count !== entries.length) continue;
                        const full = commit.entries ? commit : await this.readCommit(key, commit.manifest);
                        if (full?.entries.length === entries.length && full.entries.every(entry => {
                            const current = this.entries.get(entry.key);
                            return groupKeys.has(entry.key) && current?.container === key && HistoryCommitStore.compare(current.version, entry.version) === 0;
                        })) { matchingKey = key; break; }
                    }
                }
                if (matchingKey) { replacements.push(matchingKey); continue; }
                // 同毫秒的跨页提交也必须能被严格更新的物理副本覆盖，业务版本保持不变。
                const identity = `${String(checkpointTime).padStart(16, '0')}_${this.writer}_${String(++this.sequence).padStart(12, '0')}`;
                const transaction = await this.prepare(entries, 'checkpoint', identity);
                await this.publish(transaction, null, true); replacements.push(transaction.key);
            }
            await this.sync();
            const byKey = new Map(), retained = new Set(replacements);
            let indexed = 0;
            for (const key of replacements) {
                const replacement = await this.readCommit(key);
                for (const entry of replacement?.entries || []) {
                    byKey.set(entry.key, { ...entry, container: key });
                    if (++indexed % 256 === 0) await new Promise(resolve => setTimeout(resolve, 0));
                }
            }
            // 每个旧清单整体判断，禁止先删多分片事务的一部分数据块。
            // 替代副本若被其他整理回收，其严格更高的替代链仍完整保留这些版本。
            for (const [key, commit] of [...this.commits]) {
                if (retained.has(key)) continue;
                if (commit.manifest.kind === 'epoch' || commit.manifest.kind === 'prune') continue;
                if (this.pruneKey && (this.commits.get(this.pruneKey)?.manifest.checkpoints || []).includes(key)) continue;
                const full = commit.entries ? commit : await this.readCommit(key, commit.manifest);
                if (!full) continue;
                const covered = full.entries.every(entry => {
                    const next = byKey.get(entry.key);
                    if (!next) return false;
                    const cmp = HistoryCommitStore.compare(next.version, entry.version);
                    return cmp > 0 || (cmp === 0 && next.container > key);
                });
                if (!covered) continue;
                await this.io.delete(key);
                for (const ref of commit.manifest.blocks) await this.io.delete(ref.key);
            }
            await this.sync();
            return { before, after: this.commits.size };
        }
        async stagingInfo() {
            const keys = await this.io.list(), referenced = new Set();
            for (const key of keys.filter(k => k.startsWith('bvh_commit_'))) {
                const manifest = await this.io.get(key);
                for (const ref of manifest?.blocks || []) referenced.add(ref.key);
            }
            let count = 0, bytes = 0;
            for (const key of keys.filter(k => /^(bvh_tx_|bvh_checkpoint_)/.test(k) && !referenced.has(k))) {
                const value = await this.io.get(key); count++; bytes += new TextEncoder().encode(JSON.stringify(value)).length;
            }
            return { count, bytes };
        }
        async cleanupStaging({ writersStopped = false } = {}) {
            if (!writersStopped) throw new Error('请先停止所有写入页面，再执行离线清理');
            const keys = await this.io.list();
            const protectedBlocks = new Set();
            for (const key of keys.filter(key => key.startsWith('bvh_commit_'))) {
                const manifest = await this.io.get(key);
                for (const ref of manifest?.blocks || []) protectedBlocks.add(ref.key);
            }
            let removed = 0;
            for (const key of keys.filter(key => key.startsWith('bvh_tx_') || key.startsWith('bvh_checkpoint_'))) {
                if (protectedBlocks.has(key)) continue;
                const block = await this.io.get(key);
                if (!block || Date.now() - block.createdAt <= 86400000) continue;
                // 清单可能在枚举之后发布；删除前再次检查该事务身份。
                if (await this.io.get(`bvh_commit_${block.id}`)) continue;
                await this.io.delete(key); removed++;
            }
            return removed;
        }
    }

    // 后台整理仅保留版本和数据位置；正文按块读取，检查点按条数和字节预算分批发布。
    class HistoryMaintenance {
        static maxEntries = 256;
        static maxBytes = 256 * 1024;
        static bufferEntries = 2048;
        static bufferBytes = 2 * 1024 * 1024;
        constructor(io, stats) {
            this.io = io; this.stats = stats; this.store = new HistoryCommitStore(io);
            this.encoder = new TextEncoder();
            this.startedAt = performance.timeOrigin + performance.now();
            this.sources = new Map(); this.winners = new Map(); this.retained = new Set();
        }
        group(key) { return StorageManager._getShardId(VideoKey.base(key)); }
        changed() {
            const error = new Error('其他页面已整理来源，重新读取当前清单'); error.code = 'BVH_MAINTENANCE_RETRY'; return error;
        }
        legacy(rawKey, value) {
            this.store.addBaseline(rawKey, value);
            const entry = this.store.baseline.values().next().value;
            this.store.baseline.clear(); return entry;
        }
        add(source, entry, ref, position) {
            const member = { key: entry.key, version: entry.version, deleted: !!entry.deleted, source, ref, position };
            source.members.push(member); this.stats.scannedEntries++;
            const old = this.winners.get(entry.key), order = old ? HistoryCommitStore.compare(member.version, old.version) : 1;
            if (order > 0 || order === 0 && source.key > old.source.key) this.winners.set(entry.key, member);
        }
        reusable(source) {
            return source.manifest?.kind === 'checkpoint' && source.groups.size === 1
                && source.manifest.blocks.every(ref => ref.count <= HistoryMaintenance.maxEntries
                    // 新布局已经按实际 UTF-8 字节限量；旧块仅能按校验文本长度保守估算。
                    && (Number.isInteger(source.manifest.baseGroup) || ref.count === 1
                        || Number(String(ref.checksum).split(':').at(-2)) * 3 <= HistoryMaintenance.maxBytes));
        }
        async run(keys, done, prunePending, checkLocalDeleted = false) {
            const stats = this.stats, headers = new Map(); stats.phase = '读取清单';
            const snapshotKeys = (await this.io.list()), commits = snapshotKeys.filter(key => key.startsWith('bvh_commit_'));
            const index = await this.io.get(StorageManager._BASE_INDEX_KEY);
            for (const key of commits) {
                const manifest = StorageManager._store.commits.get(key)?.manifest || StorageManager._store.headers.get(key) || await this.io.get(key);
                if (!manifest) throw this.changed();
                if (manifest.protocol !== 1 || key !== `bvh_commit_${manifest.id}` || !Array.isArray(manifest.blocks)
                    || manifest.blocks.some(ref => typeof ref.key !== 'string' || !(manifest.kind === 'checkpoint'
                        ? /^bvh_checkpoint_\d+_/.test(ref.key) && ref.key.endsWith('_' + manifest.id)
                        : ref.key.startsWith(`bvh_tx_${manifest.id}_`) && /^\d+$/.test(ref.key.slice(`bvh_tx_${manifest.id}_`.length)))))
                    throw new Error('后台整理遇到无效提交清单');
                headers.set(key, manifest);
            }
            const controls = [...headers].filter(([, manifest]) => ['epoch', 'prune'].includes(manifest.kind)).sort(([a], [b]) => b.localeCompare(a));
            const epoch = controls[0]?.[1].epoch || 'initial';
            if (epoch !== 'initial' && !WebDavFormat.uuid.test(epoch)) throw new Error('本地回滚批次无效');
            const prune = controls.find(([, manifest]) => manifest.kind === 'prune' && (manifest.epoch || 'initial') === epoch);
            const pruneKey = prune?.[0] || null, cutoff = prune?.[1].cutoverAt || 0;
            const protectedKeys = new Set(prune?.[1].checkpoints || []);
            if (prune && (!Array.isArray(prune[1].checkpoints) || [...protectedKeys].some(key => !headers.has(key))))
                throw new Error('本地回收检查点不完整');
            if (cutoff >= this.startedAt) throw new Error('整理期间发生回滚或回收，稍后重新整理');
            const legacyKeys = epoch === 'initial' && !pruneKey ? snapshotKeys.filter(key => /^bvh_shard_\d+$/.test(key)
                || /^(?:BV[a-zA-Z0-9]{10}|av\d+)(?:\?p=\d+)?$/.test(key)) : [];
            const compatible = !checkLocalDeleted && !!index?.complete && index.routeVersion === 2 && !!done
                && (done.epoch || 'initial') === epoch && (done.pruneKey || null) === pruneKey && !prunePending && !legacyKeys.length;
            const covered = new Set(done?.coverage || []), dirty = new Set();
            let all = !compatible;
            for (const [key, manifest] of headers) {
                const groups = new Set((manifest.bases || []).map(base => this.group(base)));
                const active = (manifest.epoch || 'initial') === epoch && (!pruneKey || key === pruneKey
                    || protectedKeys.has(key) || manifest.kind !== 'prune' && (manifest.sampledAt || 0) > cutoff);
                const source = { key, manifest, groups, active, members: [], refs: new Map() };
                this.sources.set(key, source);
                // 已完整复制过的全局批次只参与批次判断，不再反复加载其正文。
                source.copiedControl = compatible && covered.has(key) && (['epoch', 'prune'].includes(manifest.kind) || protectedKeys.has(key));
                if (active && !source.copiedControl && !covered.has(key)) {
                    if (!Array.isArray(manifest.bases)) all = true;
                    for (const group of groups) dirty.add(group);
                }
            }
            if (all) for (let group = 0; group < SHARD_COUNT; group++) dirty.add(group);
            // 跨组旧事务必须整体替换，不能只回收其中一部分。
            for (let expanded = true; expanded;) {
                expanded = false;
                for (const source of this.sources.values()) if (source.active && !source.copiedControl) {
                    if (!Array.isArray(source.manifest.bases)) {
                        for (let group = 0; group < SHARD_COUNT; group++) if (!dirty.has(group)) { dirty.add(group); expanded = true; }
                    } else if ([...source.groups].some(group => dirty.has(group))) {
                        for (const group of source.groups) if (!dirty.has(group)) { dirty.add(group); expanded = true; }
                    }
                }
            }
            stats.groupsTotal = dirty.size; stats.phase = '校验来源';
            for (const source of this.sources.values()) {
                source.selected = source.active && !source.copiedControl && (!source.groups.size || [...source.groups].some(group => dirty.has(group)));
                if (!source.selected) continue;
                const valid = await this.store.readCommit(source.key, source.manifest, null, (entry, ref, position) => {
                    if (Array.isArray(source.manifest.bases) && !source.groups.has(this.group(entry.key))) throw new Error('提交路由与记录不匹配');
                    if (!source.refs.has(ref.key)) {
                        source.refs.set(ref.key, { key: ref.key, checksum: ref.checksum, type: 'block' }); stats.sourceBlockReads++;
                        stats.maxInputEntries = Math.max(stats.maxInputEntries, ref.count);
                    }
                    source.groups.add(this.group(entry.key));
                    this.add(source, entry, source.refs.get(ref.key), position);
                }, false);
                if (!valid) {
                    if (!await this.io.get(source.key)) throw this.changed();
                    throw new Error('存在未通过完整性校验的提交');
                }
            }
            // 旧基线只读兼容；一次只持有一个旧分片，不将正文并入全量缓存。
            for (const key of legacyKeys) {
                const value = await this.io.get(key), shard = key.startsWith('bvh_shard_');
                if (!value) continue;
                const ref = { key, checksum: HistoryCommitStore.checksum(value), type: shard ? 'legacy-shard' : 'legacy-key' };
                const source = { key: '', groups: new Set(), members: [], refs: new Map([[key, ref]]) };
                let count = 0;
                for (const [rawKey, raw] of shard ? Object.entries(value) : [[key, value]]) {
                    const entry = this.legacy(rawKey, raw); if (!entry) continue;
                    this.add(source, entry, ref, rawKey); source.groups.add(this.group(entry.key));
                    if (++count % 256 === 0) await new Promise(resolve => setTimeout(resolve, 0));
                }
                stats.sourceBlockReads++; stats.maxInputEntries = Math.max(stats.maxInputEntries, count);
            }
            stats.versionEntries = this.winners.size;
            const baseIndex = compatible ? { ...index.index } : {};
            for (const base of Object.keys(baseIndex)) if (dirty.has(this.group(base))) delete baseIndex[base];
            const jobs = new Map();
            for (const member of this.winners.values()) {
                if (!member.deleted) {
                    const base = VideoKey.base(member.key), shard = StorageManager._getShardId(member.key);
                    const shards = baseIndex[base] ||= []; if (!shards.includes(shard)) shards.push(shard);
                }
                if (this.reusable(member.source)) { member.replacement = member.source.key; this.retained.add(member.source.key); continue; }
                if (!jobs.has(member.ref)) jobs.set(member.ref, []);
                jobs.get(member.ref).push(member);
            }
            const checkpointTime = [...headers.values()].reduce((time, manifest) => Math.max(time, Number(manifest.id?.split('_')[0]) || 0), Date.now()) + 1;
            const routes = Object.fromEntries([...this.sources].map(([key, source]) => [key,
                ['epoch', 'prune'].includes(source.manifest.kind) ? null : Array.isArray(source.manifest.bases)
                    ? source.manifest.bases : [...new Set(source.members.map(member => VideoKey.base(member.key)))]]));
            stats.phase = '分批写入';
            const buffers = new Map(); let buffered = 0, bytes = 0;
            const staged = []; let stagedEntries = 0, stagedBytes = 0;
            const remaining = new Map();
            for (const members of jobs.values()) for (const member of members) {
                const group = this.group(member.key); remaining.set(group, (remaining.get(group) || 0) + 1);
            }
            stats.groupsDone = dirty.size - remaining.size;
            const publishStaged = async () => {
                if (!staged.length) return;
                await this.store.publishCheckpoints(staged.map(item => item.transaction));
                for (const { transaction, members, group } of staged) {
                    this.retained.add(transaction.key); routes[transaction.key] = transaction.manifest.bases;
                    for (const member of members) member.replacement = transaction.key;
                    stats.rewrittenEntries += members.length; stats.publishedBatches++;
                    remaining.set(group, remaining.get(group) - members.length);
                    if (!remaining.get(group)) stats.groupsDone++;
                }
                stats.publishRounds = (stats.publishRounds || 0) + 1;
                staged.length = 0; stagedEntries = 0; stagedBytes = 0;
            };
            const flush = async group => {
                const batch = buffers.get(group); if (!batch?.entries.length) return;
                if (staged.length && stagedBytes + batch.bytes > HistoryCommitStore.batchBytes) await publishStaged();
                buffers.delete(group); buffered -= batch.entries.length; bytes -= batch.bytes;
                const identity = `${String(checkpointTime).padStart(16, '0')}_${this.store.writer}_${String(++this.store.sequence).padStart(12, '0')}`;
                const transaction = await this.store.prepare(batch.entries, 'checkpoint', identity, Date.now(), epoch, this.startedAt, null, group);
                staged.push({ transaction, members: batch.members, group }); stagedEntries += batch.entries.length; stagedBytes += batch.bytes;
                if (staged.length >= HistoryCommitStore.batchKeys || stagedBytes >= HistoryCommitStore.batchBytes) await publishStaged();
            };
            // 每个来源块只回读一次；跨分 P 的记录在全局预算内按基础视频组缓冲。
            for (const [ref, members] of jobs) {
                const value = await this.io.get(ref.key); stats.sourceBlockReads++;
                if (!value || !HistoryCommitStore.verifyChecksum(value, ref.checksum)) {
                    if (ref.type === 'block' && !await this.io.get(members[0].source.key)) throw this.changed();
                    throw new Error('整理来源已变化，保留原提交并稍后重试');
                }
                for (const member of members) {
                    const entry = ref.type === 'block' ? value.entries[member.position]
                        : this.legacy(member.position, ref.type === 'legacy-shard' ? value[member.position] : value);
                    if (!entry || entry.key !== member.key || HistoryCommitStore.compare(entry.version, member.version) !== 0)
                        throw new Error('整理来源记录已变化');
                    const group = this.group(entry.key), size = this.encoder.encode(JSON.stringify(entry)).length + 1;
                    const current = buffers.get(group);
                    if (current?.entries.length && (current.entries.length >= HistoryMaintenance.maxEntries
                        || current.bytes + size > HistoryMaintenance.maxBytes - 1024)) await flush(group);
                    while (buffered + stagedEntries && (buffered + stagedEntries >= HistoryMaintenance.bufferEntries
                        || bytes + stagedBytes + size > HistoryMaintenance.bufferBytes)) {
                        const published = stats.publishedBatches;
                        while (buffers.size && stats.publishedBatches === published) {
                            const largest = [...buffers].sort((a, b) => b[1].bytes - a[1].bytes)[0]; await flush(largest[0]);
                        }
                        await publishStaged();
                    }
                    if (!buffers.has(group)) buffers.set(group, { entries: [], members: [], bytes: 0 });
                    const batch = buffers.get(group); batch.entries.push(entry); batch.members.push(member); batch.bytes += size;
                    // 单条超大记录不能拆字段或截断，允许其独占一个检查点。
                    buffered++; bytes += size;
                    stats.maxBufferedEntries = Math.max(stats.maxBufferedEntries, buffered + stagedEntries);
                    stats.maxBufferedBytes = Math.max(stats.maxBufferedBytes, bytes + stagedBytes);
                }
            }
            for (const group of [...buffers.keys()]) await flush(group);
            await publishStaged();
            stats.phase = '回收旧提交';
            const retired = [], retiredBlocks = [];
            for (const [key, source] of this.sources) {
                if (this.retained.has(key) || source.active && ['epoch', 'prune'].includes(source.manifest.kind) || protectedKeys.has(key)) continue;
                const covered = source.selected && source.members.every(member => {
                    const winner = this.winners.get(member.key), replacement = winner?.replacement;
                    if (!replacement) return false;
                    const order = HistoryCommitStore.compare(winner.version, member.version);
                    return order > 0 || order === 0 && replacement > key;
                });
                if (source.active && !covered) continue;
                retired.push(key); retiredBlocks.push(...source.manifest.blocks.map(ref => ref.key));
            }
            // 先移除已被完整替代的清单，再批量回收正文；任一步中断都保留有效副本。
            for (let offset = 0; offset < retired.length; offset += 64) {
                const keys = retired.slice(offset, offset + 64);
                if (this.io.deleteMany) await this.io.deleteMany(keys); else for (const key of keys) await this.io.delete(key);
                for (const key of keys) delete routes[key];
            }
            for (let offset = 0; offset < retiredBlocks.length; offset += 64) {
                const keys = retiredBlocks.slice(offset, offset + 64);
                if (this.io.deleteMany) await this.io.deleteMany(keys); else for (const key of keys) await this.io.delete(key);
            }
            stats.phase = '更新索引';
            const coverage = Object.keys(routes).sort();
            await this.io.set(StorageManager._BASE_INDEX_KEY, { version: 2, complete: true, routeVersion: 2,
                coverage, index: baseIndex, routes });
            if (prunePending && epoch === prunePending.epoch) {
                const pending = await this.io.get('bvh_prune_pending');
                if (pending && HistoryCommitStore.checksum(pending) === HistoryCommitStore.checksum(prunePending)) await this.io.delete('bvh_prune_pending');
            }
            const expiredDeleted = checkLocalDeleted ? [...this.winners.values()].filter(member => member.deleted
                && Date.now() - member.version[0] >= 30 * 86400000).map(member => member.key) : [];
            await this.io.set('bvh_grouping_complete_v1', { coverage, epoch, pruneKey,
                localPruneAt: checkLocalDeleted && !expiredDeleted.length ? Date.now() : done?.localPruneAt || 0 });
            stats.phase = '完成'; stats.groupsDone = stats.groupsTotal;
            return { before: keys.length, after: coverage.length, writer: this.store.writer,
                expiredDeleted };
        }
    }

    const SHARD_COUNT = 64;
    const STATUS_MAP = { 0: '已访问', 1: '已观看', 2: '已删除' };
    const STATUS_REVERSE = { '已访问': 0, '已观看': 1, '已删除': 2 };
    const HistoryCSV = {
        headers: ['标题', 'UP主', '分类', '视频链接', '观看时间', '视频时长', '观看进度', '完成度', '是否收藏'],
        exportHeaders: ['标题', '视频链接', '观看时间', '观看进度', '完成度'],
        parse(text) {
            const rows = [], row = [];
            let field = '', quoted = false, closed = false;
            const pushField = () => { row.push(field); field = ''; closed = false; };
            for (let i = 0; i < text.length; i++) {
                const c = text[i];
                if (quoted) {
                    if (c !== '"') field += c;
                    else if (text[i + 1] === '"') { field += '"'; i++; }
                    else { quoted = false; closed = true; }
                } else if (c === ',') pushField();
                else if (c === '\r' || c === '\n') {
                    pushField(); rows.push(row.splice(0));
                    if (c === '\r' && text[i + 1] === '\n') i++;
                } else if (c === '"' && !field && !closed) quoted = true;
                else {
                    if (closed || c === '"') throw new Error('CSV 引号格式错误');
                    field += c;
                }
            }
            if (quoted) throw new Error('CSV 存在未闭合的引号');
            if (field || closed || row.length) { pushField(); rows.push(row); }
            return rows.filter(cells => cells.length !== 1 || cells[0] !== '');
        },
        duration(value, fail) {
            if (!value) return null;
            if (value === '-1秒') return -1;
            const match = value.match(/^(?:(\d+)小时)?(?:(\d+)分钟)?(?:(\d+)秒)?$/);
            if (!match || !match.slice(1).some(v => v !== undefined)) fail('时长', value);
            const seconds = Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
            if (!Number.isSafeInteger(seconds)) fail('时长', value);
            return seconds;
        },
        validate(text, diagnostic) {
            if (diagnostic) diagnostic.stage = '解析 CSV';
            const table = HistoryCSV.parse(text), header = table.shift();
            if (diagnostic) { diagnostic.stage = '校验 CSV'; diagnostic.recordCount = table.length; }
            if (!header || ![HistoryCSV.headers, HistoryCSV.exportHeaders].some(expected => header.length === expected.length && header.every((v, i) => v === expected[i])))
                throw ImportDiagnostics.invalid(diagnostic, 'CSV 表头不匹配，请选择本脚本或历史记录导出工具的 CSV 文件', { field: '表头', columnCount: header?.length || 0 });
            const records = new Map();
            let duplicateCount = 0;
            table.forEach((cells, index) => {
                let valuesByHeader;
                const fail = (field, value) => {
                    const name = { '视频链接': '视频链接', '分 P 编号': '视频链接', '时长': '观看进度', '完成度': '完成度', '观看时间': '观看时间', '视频时长': '视频时长' }[field];
                    throw ImportDiagnostics.invalid(diagnostic, `CSV 第 ${index + 2} 条：${field} 无效`, {
                        row: index + 2, field, value: ImportDiagnostics.sample(value ?? (field === '列数' ? cells.length : valuesByHeader?.[name]), name !== '视频链接') });
                };
                if (cells.length !== header.length) fail('列数');
                valuesByHeader = Object.fromEntries(header.map((name, i) => [name, cells[i]]));
                const { 标题: title, 视频链接: link, 观看时间: time, 视频时长: durationText = '', 观看进度: progressText, 完成度: completion } = valuesByHeader;
                let url;
                try { url = new URL(link); } catch { fail('视频链接'); }
                if (!['http:', 'https:'].includes(url.protocol) || url.hostname !== 'www.bilibili.com'
                    || !/^\/video\/(?:[Bb][Vv][A-Za-z0-9]{10}|av\d+)\/?$/.test(url.pathname)) fail('视频链接');
                if (url.searchParams.has('p') && !/^[1-9]\d*$/.test(url.searchParams.get('p'))) fail('分 P 编号');
                const key = VideoKey.fromUrl(link);
                const duration = HistoryCSV.duration(durationText, fail), progress = HistoryCSV.duration(progressText, fail);
                if (duration !== null && duration < 0) fail('视频时长');
                let percent = null;
                if (completion) {
                    if (/^\d+(?:\.\d+)?%$/.test(completion)) percent = Math.min(100, Math.round(parseFloat(completion)));
                    else if (!(progress === -1 && (/^-\d+(?:\.\d+)?%$/.test(completion) || duration === 0 && completion === '-Infinity%')
                        || duration === 0 && ['NaN%', 'Infinity%'].includes(completion))) fail('完成度');
                }
                // B 站以 -1 表示已看完；附件脚本会将其写为 -1秒和负百分比。
                if (progress === -1) percent = 100;
                else if (percent === null && duration > 0 && progress !== null) percent = Math.min(100, Math.round(progress / duration * 100));
                let timestamp = null;
                if (time) {
                    const parts = time.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})\s+(\d{1,2}):(\d{2}):(\d{2})$/);
                    if (!parts) fail('观看时间');
                    const values = parts.slice(1).map(Number), [y, m, d, h, min, s] = values;
                    const date = new Date(y, m - 1, d, h, min, s);
                    if ([date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds()].some((v, i) => v !== values[i])) fail('观看时间');
                    timestamp = date.getTime() / 1000;
                }
                const seconds = progress === -1 ? duration : progress;
                const pad = n => String(n).padStart(2, '0');
                const currentTime = seconds === null ? '' : (seconds >= 3600 ? pad(Math.floor(seconds / 3600)) + ':' : '') + pad(Math.floor(seconds % 3600 / 60)) + ':' + pad(seconds % 60);
                const record = { s: progress !== null || percent !== null ? 1 : 0, t: currentTime, p: percent ?? 0, a: timestamp, n: title };
                const previous = records.get(key);
                if (previous) duplicateCount++;
                if (!previous || (timestamp ?? -Infinity) > (previous.a ?? -Infinity)
                    || timestamp === previous.a && record.p > previous.p) records.set(key, record);
            });
            return { rows: [...records].map(([key, record]) => ({ key, record })), duplicateCount };
        },
        formatDuration(seconds) {
            if (seconds >= 3600) return `${Math.floor(seconds / 3600)}小时${Math.floor(seconds % 3600 / 60)}分钟${seconds % 60}秒`;
            if (seconds >= 60) return `${Math.floor(seconds / 60)}分钟${seconds % 60}秒`;
            return `${seconds}秒`;
        },
        serialize(records) {
            const escape = value => '"' + String(value).replace(/"/g, '""') + '"';
            const rows = records.map(({ key, record }) => {
                const seconds = record.currentTime ? Utils.timeToSeconds(record.currentTime) : null;
                return [record.title || '', `https://www.bilibili.com/video/${key}`, record.savedAt || '',
                    seconds !== null ? HistoryCSV.formatDuration(seconds) : '', record.percent || ''].map(escape).join(',');
            });
            return '\uFEFF' + [HistoryCSV.exportHeaders.join(','), ...rows].join('\r\n');
        },
        async download() {
            await StorageManager.initialize();
            const url = URL.createObjectURL(new Blob([HistoryCSV.serialize(StorageManager.getAllRecords())], { type: 'text/csv;charset=utf-8' }));
            const a = document.createElement('a'); a.href = url; a.download = `bilibili-history-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
    };
    const StorageManager = {
        _store: new HistoryCommitStore(),
        _tabId: crypto.randomUUID(),
        _ready: null, _queue: Promise.resolve(), _dataVersion: 0, _migrationCount: 0,
        _shardCache: new Map(), _bvBaseIndex: new Map(), _shardForBase: new Map(),
        _allKeysCache: null, _changeCallbacks: new Set(), _pendingChange: null, _changeTimer: null,
        _BASE_INDEX_KEY: 'bvh_base_index',
        _MAINTENANCE_LEASE_KEY: 'bvh_maintenance_lease',
        _getShardId(id) {
            let hash = 0x811c9dc5;
            for (let i = 0; i < id.length; i++) { hash ^= id.charCodeAt(i); hash = (hash * 0x01000193) | 0; }
            return Math.abs(hash) % SHARD_COUNT;
        },
        _compact: (record) => {
            // 已经是 v3 紧凑格式
            if (typeof record.s === 'number') return record;

            // v1 数组格式: [status, currentTime, percent, savedAt, title]
            if (Array.isArray(record)) {
                const [status, currentTime, percent, savedAt, title] = record;
                return {
                    s: STATUS_REVERSE[status] ?? 0,
                    t: currentTime || '',
                    p: parseInt(percent) || 0,
                    a: savedAt ? Math.floor(new Date(savedAt).getTime() / 1000) : Math.floor(Date.now() / 1000),
                    n: title || ''
                };
            }

            // v2 对象格式: { v:2, status, currentTime, percent, savedAt, title }
            return {
                s: STATUS_REVERSE[record.status] ?? 0,
                t: record.currentTime || '',
                p: parseInt(record.percent) || 0,
                a: record.savedAt
                    ? Math.floor(new Date(record.savedAt).getTime() / 1000)
                    : Math.floor(Date.now() / 1000),
                n: record.title || ''
            };
        },

        _expand: (compact) => {
            const d = new Date(compact.a * 1000);
            const pad = n => String(n).padStart(2, '0');
            const savedAt = Number.isFinite(compact.a) ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` : '';
            return {
                v: 3,
                status: STATUS_MAP[compact.s] || '已访问',
                currentTime: compact.t || '',
                percent: compact.p ? compact.p + '%' : '',
                savedAt: savedAt,
                title: compact.n || ''
            };
        },


        onDataChange(cb) {
            StorageManager._changeCallbacks.add(cb);
            return () => StorageManager._changeCallbacks.delete(cb);
        },
        _notifyChange(event = { fullReset: true }) {
            const s = StorageManager;
            const pending = s._pendingChange ||= { changedKeys: new Set(), changedBases: new Set(), settingsChanged: false, fullReset: false };
            for (const key of event.changedKeys || []) { pending.changedKeys.add(key); pending.changedBases.add(VideoKey.base(key)); }
            for (const base of event.changedBases || []) pending.changedBases.add(base);
            pending.settingsChanged ||= !!event.settingsChanged; pending.fullReset ||= !!event.fullReset;
            if (s._changeTimer) clearTimeout(s._changeTimer);
            s._changeTimer = setTimeout(() => {
                const change = s._pendingChange; s._pendingChange = null; s._changeTimer = null;
                change.dataVersion = s._dataVersion;
                for (const cb of [...s._changeCallbacks]) { try { cb(change); } catch (error) { Utils.error('历史更新回调失败', error); } }
            }, 150);
        },
        _ensureChangeListener() {
            const s = StorageManager;
            if (s._listener !== undefined || typeof GM_addValueChangeListener !== 'function') return;
            s._listener = GM_addValueChangeListener('bvh_change_signal', (_key, _old, next, remote) => {
                if (remote) s._handleRemoteSignal(next);
            });
        },
        _handleRemoteSignal(signal) {
            const s = StorageManager;
            if (s._disposed) return;
            const panelOpen = typeof HistoryManagerPanel !== 'undefined' && HistoryManagerPanel.active && !HistoryManagerPanel.active.disposed;
            if (document.visibilityState === 'hidden' && !panelOpen) {
                s._remoteStale = true;
                return;
            }
            if (s._store.scope !== null && !s._fullRequested && signal && signal.kind === 'tx'
                && (signal.epoch || 'initial') === s._store.epoch && Array.isArray(signal.bases)) {
                if (!signal.bases.some(base => s._store.scope.has(base))) {
                    s._hasSkippedRemoteCommits = true;
                    return;
                }
            }
            s._remoteStale = false;
            s._syncIfStale().catch(error => Utils.warn('跨页同步失败', error));
        },
        initialize() {
            const s = StorageManager;
            if (!s._ready) s._ready = (async () => {
                await s._loadScope(null);
                await s._persistBaseIndex();
                await HistoryStoreIO.set('bvh_protocol', { version: 1, legacyRetained: true });
                s._scheduleCompaction();
                s._ensureChangeListener();
            })().catch(error => { s._ready = null; throw error; });
            return s._ready;
        },
        _loadScope(keys) {
            const s = StorageManager;
            const pending = (s._viewQueue || Promise.resolve()).then(async () => {
                if (s._store.syncing) await s._store.syncing;
                const full = keys === null || s._fullRequested;
                if (full) s._fullRequested = true;
                const scope = full ? null : new Set([...(s._store.scope || []), ...(keys || []).map(VideoKey.base).filter(Boolean)]);
                const requested = full ? null : new Set([...(s._store.requestedKeys || []), ...(keys || []).map(VideoKey.normalize).filter(Boolean)]);
                const hadView = s._store._hasView;
                const forceRecheck = !!s._hasSkippedRemoteCommits;
                s._hasSkippedRemoteCommits = false;
                s._store.expandScope(scope, requested, forceRecheck);
                const changed = await s._store.sync(); s._accept(changed);
                if (!hadView) s._scheduleCompaction();
                s._ensureChangeListener();
            });
            s._viewQueue = pending.catch(() => {}); return pending;
        },
        initializeForKeys(keys) { return StorageManager._ready || StorageManager._loadScope(keys); },
        _requestBase(key) {
            const s = StorageManager;
            if (!s._store.scope || s._store.scope.has(VideoKey.base(key))) return;
            (s._pendingBases ||= new Set()).add(key);
            if (s._baseTimer) return;
            s._baseTimer = setTimeout(() => {
                s._baseTimer = null; const keys = [...s._pendingBases]; s._pendingBases.clear();
                s.initializeForKeys(keys).catch(error => Utils.warn('视频历史读取失败', error));
            }, 80);
        },
        migrateIfNeeded() { return StorageManager.initialize(); },
        _accept(changed) {
            const s = StorageManager;
            if (!changed.size) return;
            for (const key of changed) {
                const base = VideoKey.base(key), entry = s._store.entries.get(key);
                const keys = s._bvBaseIndex.get(base) || new Set();
                if (keys.has(key) !== !!(entry && !entry.deleted)) s._allKeysCache = null;
                if (!entry || entry.deleted) keys.delete(key); else keys.add(key);
                if (keys.size) s._bvBaseIndex.set(base, keys); else s._bvBaseIndex.delete(base);
            }
            HistoryQueries.invalidate(changed);
            s._dataVersion++; s._notifyChange({ changedKeys: changed });
        },
        async _syncIfStale() {
            StorageManager._remoteStale = false;
            if (!StorageManager._ready && StorageManager._store.scope) {
                const before = StorageManager._dataVersion;
                await StorageManager._loadScope([]); return StorageManager._dataVersion !== before;
            }
            await StorageManager.initialize();
            const changed = await StorageManager._store.sync();
            StorageManager._accept(changed); return changed.size > 0;
        },
        async _persistBaseIndex(store = StorageManager._store) {
            const s = StorageManager, index = {};
            if (store.scope) return;
            let scanned = 0;
            for (const [key, entry] of store.entries) if (!entry.deleted) {
                const base = VideoKey.base(key), shard = s._getShardId(key);
                if (!index[base]) index[base] = [];
                if (!index[base].includes(shard)) index[base].push(shard);
                if (++scanned % 256 === 0) await new Promise(resolve => setTimeout(resolve, 0));
            }
            await HistoryStoreIO.set(s._BASE_INDEX_KEY, { version: 2, complete: true,
                coverage: [...store.commits.keys()].sort(), index,
                routeVersion: 2,
                routes: Object.fromEntries([...store.commits].map(([key, commit]) => [key, ['epoch', 'prune'].includes(commit.manifest.kind)
                    ? null : (Array.isArray(commit.manifest.bases) ? commit.manifest.bases
                        : commit.bases || [...new Set((commit.entries || []).map(entry => VideoKey.base(entry.key)))])])) });
        },
        async _rebuildBaseIndex() {
            await StorageManager.initialize();
            StorageManager._bvBaseIndex.clear();
            StorageManager._accept(new Set(StorageManager._store.entries.keys()));
            await StorageManager._persistBaseIndex();
        },
        invalidateCache() { return StorageManager._syncIfStale(); },
        getRecord(id) {
            StorageManager._requestBase(id);
            const entry = StorageManager._store.entries.get(VideoKey.normalize(id));
            return entry && !entry.deleted ? StorageManager._expand(entry.record) : null;
        },
        getAllKeys() { return StorageManager._allKeysCache ||= [...StorageManager._bvBaseIndex.values()].flatMap(keys => [...keys]); },
        getRelatedKeys(base) {
            StorageManager._requestBase(base);
            return [...(StorageManager._bvBaseIndex.get(VideoKey.base(base)) || [])].sort((a, b) => VideoKey.page(a) - VideoKey.page(b));
        },
        getAllRecords() { return StorageManager.getAllKeys().map(key => ({ key, record: StorageManager.getRecord(key) })); },
        async getCloudEntries() {
            const s = StorageManager;
            await s.initialize(); await s._syncIfStale();
            if (s._store._incomplete) throw new Error('本地历史存在不完整提交，已停止云同步');
            const rows = []; let index = 0;
            for (const entry of s._store.entries.values()) {
                const row = { key: entry.key, version: [...entry.version], deleted: !!entry.deleted };
                if (entry.deleted) {
                    if (entry.publishedRevision !== undefined) row.publishedRevision = entry.publishedRevision;
                    if (entry.publishedAt !== undefined) row.publishedAt = entry.publishedAt;
                } else row.record = { ...entry.record };
                rows.push(row);
                if (++index % 256 === 0) await new Promise(resolve => setTimeout(resolve, 0));
            }
            return rows;
        },
        async mergeCloudEntries(remote) {
            const s = StorageManager;
            return s._enqueue(async () => {
                await s.initialize(); await s._syncIfStale();
                if (s._store._incomplete) throw new Error('本地历史存在不完整提交，已停止云同步');
                const selected = [], observed = new Map();
                let index = 0;
                for (const candidate of remote) {
                    if (++index % 256 === 0) await new Promise(resolve => setTimeout(resolve, 0));
                    const current = s._store.entries.get(candidate.key);
                    const order = current ? HistoryCommitStore.compare(candidate.version, current.version) : 1;
                    if (!order && (current.deleted !== candidate.deleted || (!current.deleted && JSON.stringify(current.record) !== JSON.stringify(candidate.record))))
                        throw new Error(`云同步记录版本冲突：${candidate.key}`);
                    const published = !order && current.deleted && candidate.deleted && candidate.publishedRevision !== undefined
                        && (current.publishedRevision !== candidate.publishedRevision || current.publishedAt !== candidate.publishedAt);
                    if (order < 0 || (!order && !published)) continue;
                    observed.set(candidate.key, current?.version);
                    selected.push({ ...candidate, version: [...candidate.version], record: candidate.record && { ...candidate.record }, source: 'cloud' });
                }
                if (!selected.length) return 0;
                const transaction = await s._store.prepare(selected);
                const changed = await s._store.publish(transaction, async () => {
                    const concurrent = await s._store.sync(); s._accept(concurrent);
                    return [...observed].every(([key, version]) => {
                        const current = s._store.entries.get(key);
                        return JSON.stringify(current?.version) === JSON.stringify(version);
                    });
                });
                s._accept(new Set([...changed, ...selected.map(entry => entry.key)]));
                s._scheduleCompaction();
                return selected.length;
            });
        },
        async replaceCloudEntries(remote, epoch) {
            if (epoch !== 'initial' && !WebDavFormat.uuid.test(epoch)) throw new Error('云端回滚批次无效');
            const s = StorageManager;
            return s._enqueue(async () => {
                await s.initialize(); await s._syncIfStale();
                if (s._store._incomplete) throw new Error('本地历史存在不完整提交，已停止回滚');
                const entries = remote.map(entry => ({ ...entry, version: [...entry.version],
                    record: entry.record && { ...entry.record }, source: 'cloud' }));
                if (epoch === 'initial') {
                    const cutoverAt = performance.timeOrigin + performance.now(), groups = new Map(), checkpoints = [];
                    for (const entry of entries) {
                        const shard = s._getShardId(entry.key);
                        if (!groups.has(shard)) groups.set(shard, []);
                        groups.get(shard).push(entry);
                    }
                    for (const group of groups.values()) {
                        const checkpoint = await s._store.prepare(group, 'checkpoint', undefined, Date.now(), epoch, cutoverAt);
                        await s._store.publish(checkpoint, null, true); checkpoints.push(checkpoint.key);
                    }
                    const marker = await s._store.prepare([], 'prune', undefined, Date.now(), epoch, cutoverAt, cutoverAt);
                    marker.manifest.checkpoints = checkpoints;
                    const changed = await s._store.publish(marker);
                    s._accept(new Set([...changed, ...s._store.entries.keys()]));
                    await s._persistBaseIndex(); s._scheduleCompaction();
                    return entries.length;
                }
                const changed = await s._store.publish(await s._store.prepare(entries, 'epoch', undefined, Date.now(), epoch));
                s._accept(new Set([...changed, ...s._store.entries.keys()]));
                await s._persistBaseIndex();
                s._scheduleCompaction();
                return entries.length;
            });
        },
        pruneCloudDeleted(keys, minSyncRevision, epoch) {
            return StorageManager._pruneDeleted(keys, { minSyncRevision, epoch });
        },
        async _pruneDeleted(keys, { minSyncRevision, epoch, local = false } = {}) {
            const s = StorageManager;
            return s._enqueue(async () => {
                // 配置了 WebDAV（包括仅手动同步）时仍由云端确认删除传播后回收。
                if (local && (await WebDavSync.config()).url) return 0;
                await s.initialize(); await s._syncIfStale();
                if (local) epoch = s._store.epoch;
                if (s._store._incomplete || s._store.epoch !== epoch) throw new Error('清理前本地同步基线已变化');
                const now = Date.now(), tabKeys = (await HistoryStoreIO.list()).filter(key => key.startsWith('bvh_active_tab_'));
                for (const key of tabKeys) {
                    if (key === `bvh_active_tab_${s._tabId}`) continue;
                    const heartbeat = await HistoryStoreIO.get(key);
                    if (heartbeat && now - heartbeat.time < 120000) return 0;
                }
                const dropped = new Set(local ? keys.filter(key => {
                    const entry = s._store.entries.get(key);
                    return entry?.deleted && now - entry.version[0] >= 30 * 86400000;
                }) : keys);
                for (const key of dropped) {
                    const entry = s._store.entries.get(key);
                    if (!local && (!entry?.deleted || !entry.publishedRevision || entry.publishedRevision > minSyncRevision))
                        throw new Error('删除尚未确认传播，拒绝本地回收');
                }
                if (!dropped.size) return 0;
                const kept = [...s._store.entries.values()].filter(entry => !dropped.has(entry.key));
                const cutoverAt = performance.timeOrigin + performance.now();
                const groups = new Map();
                for (const entry of kept) {
                    const shard = s._getShardId(entry.key);
                    if (!groups.has(shard)) groups.set(shard, []);
                    groups.get(shard).push(entry);
                }
                const checkpoints = [];
                for (const group of groups.values()) {
                    const transaction = await s._store.prepare(group, 'checkpoint', undefined, Date.now(), epoch, cutoverAt);
                    await s._store.publish(transaction, null, true);
                    checkpoints.push(transaction.key);
                }
                const marker = await s._store.prepare([], 'prune', undefined, Date.now(), epoch, cutoverAt, cutoverAt);
                marker.manifest.checkpoints = checkpoints;
                if (local && (await WebDavSync.config()).url) return 0;
                const changed = await s._store.publish(marker);
                s._accept(new Set([...changed, ...dropped]));
                await HistoryStoreIO.set('bvh_prune_pending', { epoch, cutoverAt });
                s._scheduleCompaction();
                return dropped.size;
            });
        },
        validateImport(data, diagnostic) {
            if (!data || Array.isArray(data) || typeof data !== 'object') throw ImportDiagnostics.invalid(diagnostic, '文件必须是视频 key 对应记录的对象', { field: '根对象', value: ImportDiagnostics.sample(data, false) });
            if (diagnostic) diagnostic.recordCount = Object.keys(data).length;
            const result = [], seen = new Set();
            for (const [rawKey, input] of Object.entries(data)) {
                const fail = (field, value, includeValue = true) => { throw ImportDiagnostics.invalid(diagnostic, Utils._truncate(rawKey, 120) + '：' + field + ' 无效', {
                    key: VideoKey.normalize(rawKey) || '[无效视频编号]', field, value: ImportDiagnostics.sample(value, includeValue) }); };
                if (!/^(?:[Bb][Vv][A-Za-z0-9]{10}|av[0-9]+)(?:\?p=[1-9][0-9]*)?$/.test(rawKey)) fail('视频 key', rawKey, false);
                const key = VideoKey.normalize(rawKey);
                if (seen.has(key)) fail('规范化后的视频 key 重复'); seen.add(key);
                if (!input || typeof input !== 'object') fail('记录', input, false);
                const v = Array.isArray(input) ? { status: input[0], currentTime: input[1], percent: input[2], savedAt: input[3], title: input[4] } : input;
                const compact = v.s !== undefined;
                const status = compact ? v.s : v.status;
                if (status !== undefined && !(compact ? [0, 1, 2].includes(status) : Object.values(RECORD_STATUS).includes(status))) fail('状态', status);
                const percent = compact ? v.p : v.percent;
                if (percent !== undefined && percent !== '' && !(typeof percent === 'number' && Number.isFinite(percent) || typeof percent === 'string' && /^\d+(?:\.\d+)?%?$/.test(percent))) fail('百分比', percent);
                const numeric = parseFloat(percent || 0);
                if (!Number.isFinite(numeric) || numeric < 0) fail('百分比范围', percent);
                const time = compact ? v.a : v.savedAt;
                if (time !== undefined && time !== '' && !(compact ? typeof time === 'number' && Number.isFinite(time) && Number.isFinite(new Date(time * 1000).getTime()) : typeof time === 'string' && Number.isFinite(Date.parse(time)))) fail('保存时间', time);
                for (const field of compact ? ['t', 'n'] : ['currentTime', 'title']) if (v[field] !== undefined && typeof v[field] !== 'string') fail(field, v[field], !['n', 'title'].includes(field));
                // 旧版播放采样可能超过视频时长；与 CSV 导入一样将有限正进度封顶。
                const record = StorageManager._compact(v);
                result.push({ key, record: numeric > 100 ? { ...record, p: 100 } : record });
            }
            return result;
        },
        sampleVersion() { return StorageManager._store.version(); },
        async startPresence() {
            const s = StorageManager, key = `bvh_active_tab_${s._tabId}`;
            if (s._presenceTimer) return;
            await HistoryStoreIO.set(key, { time: Date.now() });
            s._presenceTimer = setInterval(() => HistoryStoreIO.set(key, { time: Date.now() }).catch(() => {}), 60000);
        },
        dispose() {
            StorageManager._disposed = true;
            HistoryWorkPriority.dispose();
            clearInterval(StorageManager._presenceTimer); StorageManager._presenceTimer = null;
            clearInterval(StorageManager._maintenanceRenewTimer); StorageManager._maintenanceRenewTimer = null;
            HistoryStoreIO.delete(`bvh_active_tab_${StorageManager._tabId}`).catch(() => {});
            StorageManager._releaseMaintenance().catch(() => {});
            clearTimeout(StorageManager._compactionTimer); StorageManager._compactionTimer = null;
            clearTimeout(StorageManager._localPruneTimer); StorageManager._localPruneTimer = null;
            if (StorageManager._listener !== undefined && typeof GM_removeValueChangeListener === 'function') GM_removeValueChangeListener(StorageManager._listener);
            StorageManager._listener = undefined;
            clearTimeout(StorageManager._baseTimer); StorageManager._baseTimer = null; StorageManager._pendingBases?.clear();
        },
        _enqueue(operation) {
            const s = StorageManager;
            s._queuedWrites = (s._queuedWrites || 0) + 1;
            HistoryWorkPriority.refresh();
            const promise = s._queue.then(operation), settled = () => { s._queuedWrites--; HistoryWorkPriority.refresh(); };
            promise.then(settled, settled);
            s._queue = promise.catch(() => {}); return promise;
        },
        saveRecord(key, record, notify = true, options = {}) {
            return StorageManager.saveRecords([{ key, record }], notify, options);
        },
        saveRecords(records, notify = true, options = {}) {
            const s = StorageManager;
            // 采样身份在入队前确定；等待或重试不把旧采样变成新采样。
            const version = options.version || s.sampleVersion();
            const epoch = s._store.epoch;
            const sampledAt = performance.timeOrigin + performance.now();
            return s._enqueue(async () => {
                for (;;) {
                await s.initializeForKeys(records.map(item => item.key)); await s._syncIfStale();
                if (epoch !== s._store.epoch) return options.details ? { count: 0, created: 0, updated: 0 } : 0;
                const entries = [], source = options.source || 'playback';
                const observed = new Map(records.map(item => { const key = VideoKey.normalize(item.key); return [key, JSON.stringify(s._store.entries.get(key)?.version)]; }));
                for (const item of records) {
                    const key = VideoKey.normalize(item.key); if (!key) throw new Error('视频 key 无效');
                    const current = s._store.entries.get(key), record = s._compact(item.record);
                    if ((source === 'import' || source === 'visit') && current && !current.deleted) continue;
                    if (source === 'visit' && current && HistoryCommitStore.compare(version, current.version) <= 0) continue;
                    if (source === 'title' || source === 'part-title') {
                        // 只修正采样时核对过的标题；提交时保留最新进度、时间及删除状态。
                        if (!current || current.deleted || (current.record.n || '') !== (item.expectedTitle ?? '') || !record.n?.trim()) continue;
                        Object.assign(record, current.record, { n: record.n.trim() });
                    }
                    if ((source === 'playback' || source === 'backup') && !record.n && !current?.deleted && current?.record.n)
                        record.n = current.record.n;
                    if (source === 'history' && current && !current.deleted) {
                        if (record.p - current.record.p <= 5) continue;
                        if (!record.t) record.t = current.record.t;
                        if (!record.n) record.n = current.record.n;
                        if (current.record.n && (VideoKey.page(key) > 1 || s._bvBaseIndex.get(VideoKey.base(key))?.size > 1)) record.n = current.record.n;
                    }
                    if (source === 'backup' && current && HistoryCommitStore.compare(version, current.version) <= 0) continue;
                    if (source === 'undo' && (!current?.deleted || current.deleteId !== options.deleteId)) continue;
                    entries.push({ key, record, deleted: false, source: options.transactionId ? 'playback' : source, version: ['playback', 'backup', 'visit'].includes(source) ? version : s.sampleVersion() });
                }
                if (!entries.length) return options.details ? { count: 0, created: 0, updated: 0 } : 0;
                const created = entries.filter(entry => !s.getRecord(entry.key)).length;
                if (options.diagnostic) options.diagnostic.stage = '准备提交';
                const transaction = await s._store.prepare(entries, 'tx', options.transactionId, options.transactionId ? version[0] : Date.now(), epoch, sampledAt);
                let changed;
                try {
                    changed = await s._store.publish(transaction, async () => {
                        const changes = await s._store.sync(); s._accept(changes);
                        return epoch === s._store.epoch && (source === 'playback'
                            || [...observed].every(([key, version]) => JSON.stringify(s._store.entries.get(key)?.version) === version));
                    }, false, options.diagnostic);
                } catch (error) { if (error.code === 'BVH_RETRY' && epoch === s._store.epoch) continue; if (epoch !== s._store.epoch) return 0; throw error; }
                s._accept(new Set([...changed, ...entries.map(e => e.key)]));
                // 新提交自带 bases；旧索引 coverage 之外的提交会独立读取，无需每次保存重写全量索引。
                // 完整派生索引由显式全量初始化、重建或后台整理维护。
                s._scheduleCompaction();
                return options.details ? { count: entries.length, created, updated: entries.length - created } : entries.length;
                }
            });
        },
        async importRecords(data, diagnostic = ImportDiagnostics.begin()) {
            try {
                diagnostic.stage = '校验 JSON';
                const rows = StorageManager.validateImport(data, diagnostic);
                diagnostic.stage = '读取现有历史';
                const count = await StorageManager.saveRecords(rows, true, { source: 'import', diagnostic });
                return { count, skipCount: rows.length - count };
            } catch (error) { await ImportDiagnostics.capture(diagnostic, error); throw error; }
        },
        async importFile(text, filename = '', diagnostic = ImportDiagnostics.begin(filename)) {
            try {
                if (diagnostic.file.size === null && typeof text === 'string') diagnostic.file.size = new TextEncoder().encode(text).length;
                diagnostic.stage = diagnostic.file.format === 'csv' ? '解析 CSV' : '解析 JSON';
                text = text.replace(/^\uFEFF/, '');
                if (diagnostic.file.format === 'json') return await StorageManager.importRecords(JSON.parse(text), diagnostic);
                const { rows, duplicateCount } = HistoryCSV.validate(text, diagnostic);
                diagnostic.stage = '读取现有历史';
                const count = await StorageManager.saveRecords(rows, true, { source: 'import', diagnostic });
                return { count, skipCount: rows.length - count + duplicateCount };
            } catch (error) { await ImportDiagnostics.capture(diagnostic, error); throw error; }
        },
        async importLocalFile(file) {
            const diagnostic = ImportDiagnostics.begin(file.name, file.size);
            let text;
            try {
                if (typeof file.text === 'function') text = await file.text();
                else text = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = event => resolve(event.target.result);
                    reader.onerror = () => reject(reader.error || new Error('文件读取失败'));
                    reader.onabort = () => reject(new Error('文件读取已取消'));
                    reader.readAsText(file);
                });
            } catch (error) { await ImportDiagnostics.capture(diagnostic, error); throw error; }
            return StorageManager.importFile(text, file.name, diagnostic);
        },
        deleteRecord(key, notify = true) { return StorageManager.deleteRecords([key], notify); },
        deleteRecords(keys, notify = true, options = {}) {
            const s = StorageManager;
            const epoch = s._store.epoch;
            const sampledAt = performance.timeOrigin + performance.now();
            return s._enqueue(async () => {
                await s.initialize(); await s._syncIfStale();
                if (epoch !== s._store.epoch) return options.details ? { count: 0, deleteId: '', backups: [] } : 0;
                const deleteId = crypto.randomUUID(), backups = [], entries = [];
                for (const rawKey of new Set(keys)) {
                    const key = VideoKey.normalize(rawKey), record = s.getRecord(key);
                    if (!record) continue;
                    backups.push({ key, record }); entries.push({ key, deleted: true, version: s.sampleVersion(), source: 'delete', deleteId });
                }
                if (entries.length) {
                    const changed = await s._store.publish(await s._store.prepare(entries, 'tx', undefined, Date.now(), epoch, sampledAt), async () => {
                        const concurrent = await s._store.sync(); s._accept(concurrent);
                        return epoch === s._store.epoch;
                    }); s._accept(new Set([...changed, ...entries.map(e => e.key)]));
                    for (const { key } of entries) { try { localStorage.removeItem(BACKUP_PREFIX + key); } catch {} }
                    try { await s._persistBaseIndex(); } catch (error) { Utils.warn('删除已提交，索引可重建', error); }
                }
                const result = { count: entries.length, deleteId, backups };
                return options.details ? result : result.count;
            });
        },
        async deleteRecordsWithProgress(keys, callback, notify = true) {
            callback?.({ processed: 0, total: keys.length, deleted: 0, shardsDone: 0, shardsTotal: 1 });
            const count = await StorageManager.deleteRecords(keys, notify);
            callback?.({ processed: keys.length, total: keys.length, deleted: count, shardsDone: 1, shardsTotal: 1 }); return count;
        },
        undoDelete(result) { return StorageManager.saveRecords(result.backups, true, { source: 'undo', deleteId: result.deleteId }); },
        async _leaseMaintenance() {
            const s = StorageManager, now = Date.now();
            const prior = await HistoryStoreIO.get(s._MAINTENANCE_LEASE_KEY);
            if (prior && prior.owner !== s._tabId && prior.until > now) return false;
            const token = `${s._tabId}:${crypto.randomUUID()}`;
            await HistoryStoreIO.set(s._MAINTENANCE_LEASE_KEY, { owner: s._tabId, token, until: now + 60000 });
            await new Promise(resolve => setTimeout(resolve, 35));
            if (s._disposed) return false;
            const confirmed = await HistoryStoreIO.get(s._MAINTENANCE_LEASE_KEY);
            if (confirmed?.owner === s._tabId && confirmed?.token === token) {
                s._maintenanceLeaseToken = token;
                return true;
            }
            return false;
        },
        async _releaseMaintenance() {
            const s = StorageManager, token = s._maintenanceLeaseToken;
            s._maintenanceLeaseToken = '';
            const prior = await HistoryStoreIO.get(s._MAINTENANCE_LEASE_KEY);
            if (prior?.owner === s._tabId && (!token || prior.token === token)) await HistoryStoreIO.delete(s._MAINTENANCE_LEASE_KEY);
        },
        _scheduleCompaction() {
            const s = StorageManager;
            if (s._disposed || s._compactionTimer || s._maintenance) return;
            s._compactionTimer = setTimeout(() => {
                s._compactionTimer = null;
                s._maintenance = s._maintainHistory().catch(error => Utils.warn('后台整理未完成，下次访问自动继续', error))
                    .finally(() => { s._maintenance = null; });
            }, 2000);
        },
        async _maintainHistory() {
            const s = StorageManager;
            if (s._compactionTimer) { clearTimeout(s._compactionTimer); s._compactionTimer = null; }
            const stats = s._maintenanceStats = { phase: '检查', groupsTotal: 0, groupsDone: 0, scannedEntries: 0,
                versionEntries: 0, sourceBlockReads: 0, maxInputEntries: 0, maxBufferedEntries: 0, maxBufferedBytes: 0,
                rewrittenEntries: 0, publishedBatches: 0, foregroundWaits: 0, foregroundWaitMs: 0, waitingForForeground: false };
            await new Promise(resolve => setTimeout(resolve, 0));
            if (s._disposed) return;
            await HistoryWorkPriority.background();
            if (s._disposed) return;
            // 独立实例且每次存储操作让出事件循环，不占用前台保存队列或升级局部缓存。
            const io = Object.fromEntries(['get', 'set', 'list', 'delete', 'getMany', 'setMany', 'deleteMany'].map(name => [name, async (...args) => {
                await new Promise(resolve => setTimeout(resolve, 0));
                await HistoryWorkPriority.background();
                const api = { getMany: 'getValues', setMany: 'setValues', deleteMany: 'deleteValues' }[name];
                if (api && !HistoryStoreIO.canBatch(api)) {
                    if (name === 'getMany') {
                        const values = await readHistoryBatch(args[0], key => io.get(key));
                        return Object.fromEntries(args[0].map((key, index) => [key, values[index]]));
                    }
                    if (name === 'setMany') { for (const [key, value] of Object.entries(args[0])) await io.set(key, value); return; }
                    for (const key of args[0]) await io.delete(key); return;
                }
                return HistoryStoreIO[name](...args);
            }]));
            const hasWidePending = async (pendingKeys, readManifest) => {
                for (const key of pendingKeys) {
                    const manifest = s._store.commits.get(key)?.manifest || s._store.headers.get(key) || await readManifest(key);
                    if (['epoch', 'prune'].includes(manifest?.kind) || !Array.isArray(manifest?.bases)
                        || new Set(manifest.bases.map(s._getShardId)).size > 1) return true;
                }
                return false;
            };
            const preKeys = (await io.list()).filter(key => key.startsWith('bvh_commit_'));
            const preDone = await io.get('bvh_grouping_complete_v1');
            const prePrunePending = await io.get('bvh_prune_pending');
            // 每天检查一次完整删除版本，避免局部视频缓存遗漏过期标记。
            const localOnly = !(await io.get('bvh_webdav_config', { url: '' }))?.url;
            if (localOnly && !s._localPruneTimer && !s._disposed) s._localPruneTimer = setTimeout(() => {
                s._localPruneTimer = null; s._scheduleCompaction();
            }, 86400000);
            const preCheckLocalDeleted = localOnly && Date.now() - (preDone?.localPruneAt || 0) >= 86400000;
            const preCovered = new Set(preDone?.coverage || []), prePending = preKeys.filter(key => !preCovered.has(key));
            if (preDone && prePending.length < 128 && !prePrunePending && !preCheckLocalDeleted) {
                if (!await hasWidePending(prePending, key => io.get(key))) {
                    stats.phase = '无需整理';
                    return;
                }
            }
            await HistoryWorkPriority.background();
            if (s._disposed) return;
            if (!await s._leaseMaintenance()) { stats.phase = '其他页面正在整理'; return; }
            clearInterval(s._maintenanceRenewTimer);
            s._maintenanceRenewTimer = setInterval(async () => {
                if (s._disposed || HistoryWorkPriority.busy()) return;
                try {
                    const current = await HistoryStoreIO.get(s._MAINTENANCE_LEASE_KEY);
                    if (current?.owner === s._tabId && (!s._maintenanceLeaseToken || current.token === s._maintenanceLeaseToken)) {
                        await HistoryStoreIO.set(s._MAINTENANCE_LEASE_KEY, { owner: s._tabId, token: s._maintenanceLeaseToken, until: Date.now() + 60000 });
                    }
                } catch {}
            }, 25000);
            try {
                const keys = (await io.list()).filter(key => key.startsWith('bvh_commit_'));
                const done = await io.get('bvh_grouping_complete_v1');
                const prunePending = await io.get('bvh_prune_pending');
                const checkLocalDeleted = localOnly && Date.now() - (done?.localPruneAt || 0) >= 86400000;
                const covered = new Set(done?.coverage || []), pending = keys.filter(key => !covered.has(key));
                if (done && pending.length < 128 && !prunePending && !checkLocalDeleted) {
                    if (!await hasWidePending(pending, key => io.get(key))) { stats.phase = '无需整理'; return; }
                }
                stats.phase = '准备';
                let result;
                try {
                    for (let attempt = 0; ; attempt++) {
                        stats.scanPasses = attempt + 1;
                        try { result = await new HistoryMaintenance(io, stats).run(keys,
                            attempt ? await io.get('bvh_grouping_complete_v1') : done,
                            attempt ? await io.get('bvh_prune_pending') : prunePending, checkLocalDeleted); break; }
                        catch (error) { if (error.code !== 'BVH_MAINTENANCE_RETRY' || attempt >= 2) throw error; }
                    }
                }
                catch (error) { stats.phase = '中断'; stats.error = Utils._truncate(error.message, 200); throw error; }
                await io.set('bvh_change_signal', { writer: result.writer, kind: 'compact', epoch: s._store.epoch, time: Date.now() });
                await s._syncIfStale();
                if (result.expiredDeleted.length) {
                    // 沿用回收检查点与多页面保护；真正回收时才加载完整视图。
                    if (await s._pruneDeleted(result.expiredDeleted, { local: true })) {
                        await new HistoryMaintenance(io, stats).run(await io.list(), await io.get('bvh_grouping_complete_v1'),
                            await io.get('bvh_prune_pending'), true);
                        await s._syncIfStale();
                    }
                }
                Utils.log('历史后台分组整理完成', `提交数=${result.before}→${result.after}`);
            } finally {
                clearInterval(s._maintenanceRenewTimer);
                s._maintenanceRenewTimer = null;
                await s._releaseMaintenance().catch(() => {});
            }
        },
        async createLegacySnapshot({ writersStopped = false } = {}) {
            if (!writersStopped) throw new Error('请先停止所有其他页面写入');
            await StorageManager.initialize();
            await StorageManager._syncIfStale();
            const shards = Array.from({ length: SHARD_COUNT }, () => ({}));
            for (const [key, entry] of StorageManager._store.entries) if (!entry.deleted) shards[StorageManager._getShardId(key)][key] = entry.record;
            for (let i = 0; i < SHARD_COUNT; i++) {
                await HistoryStoreIO.set('bvh_shard_' + i, shards[i]);
                if (HistoryCommitStore.checksum(await HistoryStoreIO.get('bvh_shard_' + i)) !== HistoryCommitStore.checksum(shards[i])) throw new Error('兼容快照写入未确认');
            }
            await HistoryStoreIO.set('bvh_meta', { version: 3, shardCount: SHARD_COUNT });
            return StorageManager.getAllKeys().length;
        },
        writeBackup(snapshot) {
            if (!snapshot?.key) return;
            const storageKey = BACKUP_PREFIX + snapshot.key;
            const payload = JSON.stringify({
                ...snapshot,
                tabId: snapshot.tabId || StorageManager._tabId,
                epoch: snapshot.epoch === undefined ? StorageManager._store.epoch : snapshot.epoch,
                pruneKey: snapshot.pruneKey === undefined ? StorageManager._store.pruneKey : snapshot.pruneKey,
                savedAt: snapshot.version?.[0] || Date.now()
            });
            try {
                localStorage.setItem(storageKey, payload);
            } catch (error) {
                StorageManager.cleanupLocalStorageBackups();
                try { localStorage.setItem(storageKey, payload); }
                catch (retryError) { Utils.error('临时备份无法写入', retryError); }
            }
        },
        clearBackupIfMatch(recordKey, transactionId) {
            if (!recordKey) return;
            try {
                const storageKey = BACKUP_PREFIX + recordKey;
                if (!transactionId) { localStorage.removeItem(storageKey); return; }
                const raw = localStorage.getItem(storageKey);
                if (!raw) return;
                const parsed = JSON.parse(raw);
                if (!parsed?.transactionId || parsed.transactionId === transactionId) localStorage.removeItem(storageKey);
            } catch {}
        },
        async restoreFromLocalStorage() {
            let keys;
            try { keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter(k => k?.startsWith(BACKUP_PREFIX)); }
            catch (error) { Utils.warn('无法读取临时备份', error); return; }
            if (!keys.length) return;
            const now = Date.now(), activeTabs = new Set([StorageManager._tabId]);
            try {
                const tabKeys = (await HistoryStoreIO.list()).filter(k => k.startsWith('bvh_active_tab_'));
                const heartbeats = await readHistoryBatch(tabKeys, k => HistoryStoreIO.get(k));
                tabKeys.forEach((k, idx) => {
                    const hb = heartbeats[idx];
                    if (hb && now - hb.time < 90000) activeTabs.add(k.slice('bvh_active_tab_'.length));
                });
            } catch {}
            let synced = false;
            const candidates = [];
            for (const storageKey of keys) {
                try {
                    const raw = localStorage.getItem(storageKey);
                    if (!raw) continue;
                    const backup = JSON.parse(raw);
                    const time = backup?.savedAt || Date.parse(backup?.value?.savedAt);
                    if (!Number.isFinite(time) || Date.now() - time > BACKUP_MAX_AGE) { localStorage.removeItem(storageKey); continue; }
                    if (backup?.tabId && backup.tabId !== StorageManager._tabId && activeTabs.has(backup.tabId)) continue;
                    candidates.push({ storageKey, backup });
                } catch (error) { Utils.warn('备份解析失败，跳过', error); }
            }
            if (!candidates.length) return;
            await StorageManager.initializeForKeys(candidates.map(item => item.backup?.key).filter(Boolean));
            await StorageManager._syncIfStale();
            synced = true;
            for (const { storageKey, backup } of candidates) {
                try {
                    if (!synced) await StorageManager._syncIfStale();
                    if ((backup.epoch || 'initial') !== StorageManager._store.epoch
                        || (backup.pruneKey || null) !== StorageManager._store.pruneKey) {
                        StorageManager.clearBackupIfMatch(backup.key, backup.transactionId);
                        continue;
                    }
                    const rows = StorageManager.validateImport({ [backup.key]: backup.value });
                    const version = backup.version || [Date.parse(backup.value.savedAt) || 0, '', 0];
                    const current = StorageManager._store.entries.get(VideoKey.normalize(backup.key));
                    if (current && HistoryCommitStore.compare(version, current.version) <= 0) {
                        StorageManager.clearBackupIfMatch(backup.key, backup.transactionId);
                        continue;
                    }
                    await StorageManager.saveRecords(rows, true, { source: 'backup', version, transactionId: backup.transactionId });
                    StorageManager.clearBackupIfMatch(backup.key, backup.transactionId);
                } catch (error) { Utils.warn('备份未恢复，保留以便重试', error); }
            }
        },
        cleanupLocalStorageBackups() {
            try {
                const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter(k => k?.startsWith(BACKUP_PREFIX));
                for (const key of keys) { const value = JSON.parse(localStorage.getItem(key)); const time = value?.savedAt || Date.parse(value?.value?.savedAt); if (time && Date.now() - time > BACKUP_MAX_AGE) localStorage.removeItem(key); }
            } catch (error) { Utils.warn('备份清理未完成', error); }
        },
        cleanupLocalStorageBackupsThrottled: null,
        getStatsBundle: (days = 30) => {
            const start = performance.now();
            const now = Date.now();
            const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
            const cutoff = now - days * 24 * 60 * 60 * 1000;
            const formatLocalMD = (ts) => {
                const d = new Date(ts);
                return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            };

            const cards = { total: 0, watched: 0, visited: 0, low: 0, mid: 0, high: 0, recent7Days: 0, unfinished: 0 };
            const chartStatus = { watched: 0, visited: 0 };
            const chartProgress = { low: 0, mid: 0, high: 0 };
            const dailyMap = new Map();

            StorageManager.getAllRecords().forEach(({ record }) => {
                cards.total++;
                if (record.status === RECORD_STATUS.WATCHED) { cards.watched++; chartStatus.watched++; }
                if (record.status === RECORD_STATUS.VISITED) { cards.visited++; chartStatus.visited++; }
                const percent = parseInt(record.percent);
                if (!isNaN(percent)) {
                    if (percent < CONFIG.lowThreshold) { cards.low++; chartProgress.low++; }
                    else if (percent <= CONFIG.highThreshold) { cards.mid++; chartProgress.mid++; }
                    else { cards.high++; chartProgress.high++; }
                    if (percent < CONFIG.highThreshold) cards.unfinished++;
                }
                const savedTime = record.savedAt ? new Date(record.savedAt).getTime() : 0;
                if (savedTime >= weekAgo) cards.recent7Days++;
                if (savedTime >= cutoff) {
                    const dateKey = formatLocalMD(savedTime);
                    dailyMap.set(dateKey, (dailyMap.get(dateKey) || 0) + 1);
                }
            });

            const recentDays = [];
            for (let d = days - 1; d >= 0; d--) {
                const key = formatLocalMD(now - d * 24 * 60 * 60 * 1000);
                recentDays.push({ date: key, value: dailyMap.get(key) || 0 });
            }

            const progressTotal = chartProgress.low + chartProgress.mid + chartProgress.high;

            Utils.logSlow('StorageManager.getStatsBundle', start, `days=${days} total=${cards.total}`, 80);
            return {
                cards,
                charts: {
                    status: [
                        { label: '已观看', value: chartStatus.watched },
                        { label: '已访问', value: chartStatus.visited }
                    ],
                    progress: [
                        { label: '低进度', value: chartProgress.low },
                        { label: '中进度', value: chartProgress.mid },
                        { label: '高进度', value: chartProgress.high }
                    ],
                    recentDays,
                    completion: {
                        total: cards.total,
                        unfinished: cards.total - chartProgress.high,
                        finished: chartProgress.high
                    }
                }
            };
        },


    };
    StorageManager.cleanupLocalStorageBackupsThrottled = Utils.throttle(StorageManager.cleanupLocalStorageBackups, 30000);
    VideoKey.latestRelatedRecord = (base) => EpisodeResolver.getLatestRecord(base);

    const WebDavFormat = {
        uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
        file(snapshotId) { return `history-${snapshotId}.json.gz`; },
        validateIndex(value) {
            const index = typeof value === 'string' ? JSON.parse(value) : value;
            if (!index || Array.isArray(index) || index.format !== 'bvh-webdav-index' || index.schemaVersion !== 1
                || !this.uuid.test(index.snapshotId) || index.file !== this.file(index.snapshotId)) throw new Error('云同步索引格式无效');
            return index;
        },
        validateSnapshot(value, expectedId = null) {
            const data = typeof value === 'string' ? JSON.parse(value) : value;
            const integer = number => Number.isSafeInteger(number) && number >= 0;
            if (!data || Array.isArray(data) || data.format !== 'bvh-webdav' || data.schemaVersion !== 1
                || !this.uuid.test(data.snapshotId) || (expectedId && data.snapshotId !== expectedId)
                || !(data.epoch === 'initial' || this.uuid.test(data.epoch))
                || !integer(data.revision) || !integer(data.minSyncRevision) || data.minSyncRevision > data.revision
                || !Number.isSafeInteger(data.backupRetentionDays) || data.backupRetentionDays < 1
                || typeof data.createdAt !== 'string' || !Number.isFinite(Date.parse(data.createdAt))
                || !['latest', 'daily', 'before-restore', 'before-resync-local', 'before-resync-cloud'].includes(data.kind)
                || !Array.isArray(data.entries)) throw new Error('云同步快照格式无效');
            const seen = new Set();
            for (const entry of data.entries) {
                if (!entry || !/^(?:BV[A-Za-z0-9]{10}|av[0-9]+)(?:\?p=(?:[2-9]|[1-9][0-9]+))?$/.test(entry.key)
                    || seen.has(entry.key) || !Array.isArray(entry.version) || entry.version.length !== 3
                    || !integer(entry.version[0]) || typeof entry.version[1] !== 'string'
                    || !integer(entry.version[2]) || typeof entry.deleted !== 'boolean') throw new Error('云同步记录或版本无效');
                seen.add(entry.key);
                if (entry.deleted) {
                    if ('record' in entry || (entry.publishedRevision !== undefined && (!integer(entry.publishedRevision)
                        || entry.publishedRevision > data.revision || entry.publishedRevision < 1))
                        || (entry.publishedAt !== undefined && (!integer(entry.publishedAt) || entry.publishedAt < 1))
                        || (entry.publishedRevision === undefined) !== (entry.publishedAt === undefined)) throw new Error('云同步删除标记无效');
                } else {
                    const record = entry.record;
                    if (!record || typeof record !== 'object' || Array.isArray(record)
                        || ![0, 1].includes(record.s) || typeof record.t !== 'string'
                        || !Number.isFinite(record.p) || record.p < 0 || record.p > 100
                        || !Number.isFinite(record.a) || typeof record.n !== 'string'
                        || entry.publishedRevision !== undefined || entry.publishedAt !== undefined) throw new Error('云同步观看记录无效');
                }
            }
            return data;
        }
    };

    const WebDavCodec = {
        async digest(snapshot) {
            const entries = snapshot.entries.map(entry => entry.deleted
                ? [entry.key, entry.version, true, entry.publishedRevision ?? null, entry.publishedAt ?? null]
                : [entry.key, entry.version, false, entry.record.s, entry.record.t, entry.record.p, entry.record.a, entry.record.n]);
            entries.sort((a, b) => a[0].localeCompare(b[0]));
            const data = new TextEncoder().encode(JSON.stringify([
                snapshot.epoch, snapshot.revision, snapshot.minSyncRevision, snapshot.backupRetentionDays, entries
            ]));
            const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
            return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
        },
        async encode(snapshot) {
            WebDavFormat.validateSnapshot(snapshot);
            if (typeof CompressionStream !== 'function') throw new Error('浏览器不支持 gzip 压缩');
            const input = new TextEncoder().encode(JSON.stringify(snapshot));
            const stream = new ReadableStream({ start(controller) { controller.enqueue(input); controller.close(); } });
            return new Response(stream.pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
        },
        async decode(bytes, expectedId = null) {
            if (typeof DecompressionStream !== 'function') throw new Error('浏览器不支持 gzip 解压');
            const stream = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(bytes)); controller.close(); } });
            const text = await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).text();
            return WebDavFormat.validateSnapshot(text, expectedId);
        }
    };

    const WebDavWorker = {
        async run(action, input, expectedId = null) {
            if (typeof Worker !== 'function' || typeof Blob !== 'function' || typeof URL.createObjectURL !== 'function')
                throw new Error('浏览器无法创建后台处理任务，云同步暂不可用');
            const code = `
                const WebDavFormat = { uuid: ${WebDavFormat.uuid}, ${WebDavFormat.validateSnapshot.toString()} };
                const WebDavCodec = { ${WebDavCodec.digest.toString()}, ${WebDavCodec.encode.toString()}, ${WebDavCodec.decode.toString()} };
                let header, entries = [], local = [], action, expectedId;
                onmessage = async event => {
                    try {
                        const message = event.data;
                        if (message.type === 'start') {
                            action = message.action; expectedId = message.expectedId;
                            if (action === 'decode') {
                                const snapshot = await WebDavCodec.decode(message.bytes, expectedId);
                                const { entries: rows, ...meta } = snapshot;
                                postMessage({ type: 'header', value: meta });
                                for (let index = 0; index < rows.length; index += 256) {
                                    postMessage({ type: 'batch', value: rows.slice(index, index + 256) });
                                    await new Promise(resolve => setTimeout(resolve, 0));
                                }
                                postMessage({ type: 'done' });
                            } else { header = message.header; entries = []; local = []; }
                        } else if (message.type === 'batch') entries.push(...message.value);
                        else if (message.type === 'local') local.push(...message.value);
                        else if (message.type === 'finish') {
                            if (action === 'difference') {
                                const known = new Map(local.map(entry => [entry.key, entry]));
                                const newer = [];
                                for (const entry of entries) {
                                    const old = known.get(entry.key);
                                    const a = entry.version, b = old?.version;
                                    const order = !b ? 1 : a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) || a[2] - b[2];
                                    if (!order && (entry.deleted !== old.deleted || (!entry.deleted && JSON.stringify(entry.record) !== JSON.stringify(old.record))))
                                        throw new Error('云同步记录版本冲突：' + entry.key);
                                    if (order > 0 || (!order && entry.deleted && old.publishedRevision !== entry.publishedRevision)) newer.push(entry);
                                }
                                for (let index = 0; index < newer.length; index += 256) {
                                    postMessage({ type: 'batch', value: newer.slice(index, index + 256) });
                                    await new Promise(resolve => setTimeout(resolve, 0));
                                }
                                postMessage({ type: 'done' }); return;
                            }
                            const snapshot = WebDavFormat.validateSnapshot({ ...header, entries }, expectedId);
                            if (action === 'digest') postMessage({ type: 'digest', value: await WebDavCodec.digest(snapshot) });
                            else { const bytes = await WebDavCodec.encode(snapshot); postMessage({ type: 'bytes', value: bytes }, [bytes]); }
                        }
                    } catch (error) { postMessage({ type: 'error', message: error.message || String(error) }); }
                };
            `;
            const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
            let worker;
            try {
                worker = new Worker(url);
                const completion = new Promise((resolve, reject) => {
                    let meta = null, rows = [];
                    worker.onerror = error => reject(new Error(error.message || '后台处理失败'));
                    worker.onmessage = event => {
                        const message = event.data;
                        if (message.type === 'error') reject(new Error(message.message));
                        else if (message.type === 'header') meta = message.value;
                        else if (message.type === 'batch') rows.push(...message.value);
                        else if (message.type === 'done') resolve(action === 'difference' ? rows : { ...meta, entries: rows });
                        else if (message.type === 'bytes' || message.type === 'digest') resolve(message.value);
                    };
                });
                if (action === 'decode') worker.postMessage({ type: 'start', action, expectedId, bytes: input }, [input]);
                else {
                    const { entries, local, ...header } = input;
                    worker.postMessage({ type: 'start', action, expectedId, header });
                    if (action === 'difference') for (let index = 0; index < local.length; index += 256) {
                        worker.postMessage({ type: 'local', value: local.slice(index, index + 256) });
                        await new Promise(resolve => setTimeout(resolve, 0));
                    }
                    for (let index = 0; index < entries.length; index += 256) {
                        worker.postMessage({ type: 'batch', value: entries.slice(index, index + 256) });
                        await new Promise(resolve => setTimeout(resolve, 0));
                    }
                    worker.postMessage({ type: 'finish' });
                }
                return await completion;
            } finally { worker?.terminate(); URL.revokeObjectURL(url); }
        },
        encode(snapshot) { return this.run('encode', snapshot, snapshot.snapshotId); },
        decode(bytes, expectedId) { return this.run('decode', bytes, expectedId); },
        digest(snapshot) { return this.run('digest', snapshot, snapshot.snapshotId); },
        difference(local, remote) { return this.run('difference', { local, entries: remote }); }
    };

    class WebDavClient {
        constructor(config) {
            const url = new URL(String(config.url || '').trim());
            if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
                throw new Error('请输入不含账号、参数和片段的 HTTP(S) WebDAV 地址');
            const directory = String(config.directory || '').trim().replace(/\/+$/g, '');
            const segments = directory ? directory.split('/') : [];
            if (directory.startsWith('/') || segments.some(part => !part || part === '.' || part === '..' || /[\\?#]/.test(part)))
                throw new Error('保存目录只能填写相对路径，不能包含 ..、问号或反斜杠');
            this.endpoint = url.href.endsWith('/') ? url.href : url.href + '/';
            this.segments = segments;
            this.root = new URL([...segments.map(encodeURIComponent), 'bilibili-history'].join('/') + '/', this.endpoint).href;
            this.username = String(config.username || '');
            this.password = String(config.password || '');
            this.timeout = 30000;
        }
        url(path = '') {
            if (path && (!/^[A-Za-z0-9._/-]+$/.test(path) || path.includes('..') || path.startsWith('/')))
                throw new Error('云端文件名无效');
            return new URL(path, this.root).href;
        }
        request(method, path = '', { body, headers = {}, responseType = 'text', allowed = [200, 201, 204, 207], targetUrl } = {}) {
            if (typeof GM_xmlhttpRequest !== 'function') throw new Error('用户脚本管理器不支持 WebDAV 网络请求');
            const auth = this.username || this.password
                ? 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode(`${this.username}:${this.password}`))) : null;
            return new Promise((resolve, reject) => {
                GM_xmlhttpRequest({ method, url: targetUrl || this.url(path), data: body, responseType, timeout: this.timeout,
                    headers: { ...(auth ? { Authorization: auth } : {}), ...headers },
                    onload: result => {
                        const response = { status: result.status, body: result.response, headers: result.responseHeaders || '' };
                        if (allowed.includes(result.status)) resolve(response);
                        else {
                            const error = new Error(result.status === 401 || result.status === 403 ? 'WebDAV 认证失败或无权限'
                                : result.status === 404 ? 'WebDAV 文件不存在'
                                : result.status === 412 ? 'WebDAV 文件已变化，请重新同步'
                                : `WebDAV 请求失败（HTTP ${result.status}）`);
                            error.status = result.status; reject(error);
                        }
                    },
                    onerror: () => reject(new Error('WebDAV 网络请求失败')),
                    ontimeout: () => reject(new Error('WebDAV 请求超时'))
                });
            });
        }
        static header(response, name) {
            const match = response.headers.match(new RegExp(`^${name}:\\s*(.+)$`, 'im'));
            return match?.[1]?.trim() || '';
        }
        get(path, binary = false) { return this.request('GET', path, { responseType: binary ? 'arraybuffer' : 'text',
            headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } }); }
        put(path, body, headers = {}) { return this.request('PUT', path, { body, headers }); }
        delete(path) { return this.request('DELETE', path, { allowed: [200, 202, 204, 404] }); }
        async mkdir(path, targetUrl) {
            try { await this.request('MKCOL', path, { allowed: [201, 405], targetUrl }); }
            catch (error) { if (error.status !== 405) throw error; }
        }
        async ensureDirectories() {
            for (let index = 0; index < this.segments.length; index++) {
                const path = this.segments.slice(0, index + 1).map(encodeURIComponent).join('/') + '/';
                await this.mkdir('', new URL(path, this.endpoint).href);
            }
            await this.mkdir(''); await this.mkdir('backups/');
        }
        async list(path = '') {
            const response = await this.request('PROPFIND', path, { body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:getlastmodified/><d:getcontentlength/><d:getetag/></d:prop></d:propfind>',
                headers: { Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' }, allowed: [207] });
            const xml = new DOMParser().parseFromString(response.body, 'application/xml');
            if (xml.querySelector('parsererror')) throw new Error('WebDAV 目录响应格式无效');
            const child = (node, name) => [...node.getElementsByTagNameNS('*', name)][0]?.textContent?.trim() || '';
            const base = this.url(path);
            return [...xml.getElementsByTagNameNS('*', 'response')].map(node => {
                const href = child(node, 'href'); let url;
                try { url = new URL(href, base); } catch { return null; }
                if (url.origin !== new URL(base).origin || !url.href.startsWith(base) || url.href === base) return null;
                const name = decodeURIComponent(url.href.slice(base.length));
                if (!name || name.includes('/')) return null;
                return { name, modifiedAt: Date.parse(child(node, 'getlastmodified')) || 0,
                    bytes: Number(child(node, 'getcontentlength')) || 0, etag: child(node, 'getetag') };
            }).filter(Boolean);
        }
        async readIndex() {
            try {
                const response = await this.get('state.json');
                return { index: WebDavFormat.validateIndex(response.body), etag: WebDavClient.header(response, 'ETag') };
            } catch (error) { if (error.status === 404) return null; throw error; }
        }
        async testConnection() {
            await this.ensureDirectories();
            const path = `probe-${crypto.randomUUID()}.bin`;
            const body = new TextEncoder().encode('bvh-webdav-probe').buffer;
            let conditional = false;
            let completed = false;
            try {
                await this.put(path, body, { 'If-None-Match': '*' });
                const read = await this.get(path, true);
                const expected = new Uint8Array(body), actual = new Uint8Array(read.body);
                if (actual.length !== expected.length || actual.some((byte, index) => byte !== expected[index]))
                    throw new Error('WebDAV 测试文件读取不一致');
                if (!(await this.list()).some(item => item.name === path)) throw new Error('WebDAV 目录无法列举测试文件');
                try {
                    await this.put(path, body, { 'If-None-Match': '*' });
                } catch (error) { if (error.status !== 412) throw error; conditional = true; }
                const etag = WebDavClient.header(read, 'ETag');
                if (!etag || etag.startsWith('W/')) conditional = false;
                if (conditional) {
                    try { await this.put(path, body, { 'If-Match': '"bvh-impossible-etag"' }); conditional = false; }
                    catch (error) { if (error.status !== 412) throw error; }
                }
                completed = true;
            } finally {
                if (completed) await this.delete(path);
                else await this.delete(path).catch(() => {});
            }
            return { conditional };
        }
    }

    const WebDavSync = {
        _listeners: new Set(), _running: null, _timer: null, _owner: crypto.randomUUID(),
        _status: { phase: 'idle', message: '' },
        onChange(callback) { this._listeners.add(callback); return () => this._listeners.delete(callback); },
        emit(patch) {
            this._status = { ...this._status, ...patch };
            for (const callback of this._listeners) callback(this._status);
        },
        async config() { return await HistoryStoreIO.get('bvh_webdav_config', {
            url: '', directory: '', username: '', password: '', frequency: 'off', backupRetentionDays: 7
        }); },
        async saveConfig(input) {
            const previous = await this.config();
            const config = { url: String(input.url || '').trim(), directory: String(input.directory || '').trim(),
                username: String(input.username || '').trim(),
                password: String(input.password || ''), frequency: input.frequency,
                backupRetentionDays: Number(input.backupRetentionDays) };
            if (!['off', 'hourly', 'daily'].includes(config.frequency)) throw new Error('同步频率无效');
            if (!Number.isSafeInteger(config.backupRetentionDays) || config.backupRetentionDays < 1) throw new Error('备份保留天数必须为正整数');
            if (config.url) new WebDavClient(config);
            if (config.frequency !== 'off' && !config.url) throw new Error('请先填写 WebDAV 目录地址');
            await HistoryStoreIO.set('bvh_webdav_config', config);
            if (previous.url === config.url && (previous.directory || '') === config.directory
                && previous.backupRetentionDays !== config.backupRetentionDays && config.url) {
                const state = await this.state(new WebDavClient(config).root);
                state.retentionPending = true; await this.saveState(state);
            }
            this.emit({ phase: 'idle', message: '' });
            this.check().catch(error => Utils.warn('云同步调度检查失败', error));
            return config;
        },
        async state(root) {
            const saved = await HistoryStoreIO.get('bvh_webdav_state', {});
            return saved.root === root ? saved : { root, lastSuccess: 0, lastAttempt: 0 };
        },
        async saveState(state) { await HistoryStoreIO.set('bvh_webdav_state', state); this.emit({ state }); },
        async adoptRetention(config, state) {
            if (state.retentionPending || !state.backupRetentionDays
                || config.backupRetentionDays === state.backupRetentionDays) return;
            const saved = await this.config();
            if (saved.url !== config.url || (saved.directory || '') !== config.directory
                || saved.backupRetentionDays !== config.backupRetentionDays) return;
            saved.backupRetentionDays = state.backupRetentionDays;
            await HistoryStoreIO.set('bvh_webdav_config', saved); this.emit({ config: saved });
        },
        async stamp() {
            const keys = await HistoryStoreIO.list();
            const commits = keys.filter(key => key.startsWith('bvh_commit_')).sort();
            let first = 2166136261, second = 5381;
            for (const key of commits) for (let i = 0; i < key.length; i++) {
                first = Math.imul(first ^ key.charCodeAt(i), 16777619);
                second = Math.imul(second, 33) ^ key.charCodeAt(i);
            }
            return `${commits.length}:${first >>> 0}:${second >>> 0}`;
        },
        async lease() {
            const now = Date.now(), prior = await HistoryStoreIO.get('bvh_webdav_lease');
            if (prior && prior.owner !== this._owner && prior.until > now) return false;
            await HistoryStoreIO.set('bvh_webdav_lease', { owner: this._owner, until: now + 90000 });
            return (await HistoryStoreIO.get('bvh_webdav_lease'))?.owner === this._owner;
        },
        async release() {
            const prior = await HistoryStoreIO.get('bvh_webdav_lease');
            if (prior?.owner === this._owner) await HistoryStoreIO.delete('bvh_webdav_lease');
        },
        start() {
            if (this._timer) return;
            this._timer = setInterval(() => this.check().catch(error => Utils.warn('云同步调度检查失败', error)), 60000);
            setTimeout(() => this.check().catch(error => Utils.warn('云同步启动检查失败', error)), 0);
        },
        stop() { clearInterval(this._timer); this._timer = null; this.release().catch(() => {}); },
        async check() {
            const config = await this.config();
            if (!config.url || config.frequency === 'off' || document.visibilityState === 'hidden') return;
            const client = new WebDavClient(config), state = await this.state(client.root), now = Date.now();
            const interval = config.frequency === 'hourly' ? 3600000 : 86400000;
            if (now - (state.lastSuccess || 0) < interval || now - (state.lastAttempt || 0) < 300000) return;
            await this.sync();
        },
        async sync(manual = false) {
            if (this._running) return this._running;
            this._running = this._sync(manual).finally(() => { this._running = null; });
            return this._running;
        },
        async _sync(manual) {
            const config = await this.config();
            if (!config.url) throw new Error('请先配置 WebDAV 目录地址');
            if (!await this.lease()) return { skipped: '另一个标签页正在同步' };
            const client = new WebDavClient(config), state = await this.state(client.root), started = Date.now();
            const renew = setInterval(async () => {
                try {
                    if ((await HistoryStoreIO.get('bvh_webdav_lease'))?.owner === this._owner)
                        await HistoryStoreIO.set('bvh_webdav_lease', { owner: this._owner, until: Date.now() + 90000 });
                } catch {}
            }, 30000);
            this.emit({ phase: 'running', message: manual ? '' : '正在同步历史记录…' });
            try {
                if (!manual && state.lastSuccess && started - state.lastSuccess
                    < (config.frequency === 'hourly' ? 3600000 : 86400000)) {
                    this.emit({ phase: 'idle', message: '其他标签页已完成本轮同步' });
                    return { skipped: '本轮已同步' };
                }
                state.lastAttempt = started; await this.saveState(state);
                if (state.conditional === undefined) {
                    const capability = await client.testConnection();
                    state.conditional = capability.conditional; await this.saveState(state);
                }
                const result = await this.synchronize(client, state, config, started);
                if (result.pendingChoice) {
                    this.emit({ phase: 'choice', message: manual ? '' : '长期未同步 WebDAV，请选择使用本地或云端记录' });
                    return result;
                }
                await this.adoptRetention(config, state);
                state.lastSuccess = Date.now(); state.pendingChoice = null;
                await this.saveState(state);
                this.emit({ phase: 'success', message: manual ? '' : result.changed ? '历史记录已同步' : '记录已是最新', lastSuccess: state.lastSuccess });
                try { await this.maintain(client, state, result.snapshot); }
                catch (error) { this.emit({ backupError: error.message, backupErrorAt: Date.now() }); }
                return result;
            } catch (error) {
                this.emit({ phase: 'error', message: manual ? '' : error.message, errorAt: Date.now() });
                if (manual) throw error;
                return { error: error.message };
            } finally { clearInterval(renew); await this.release(); }
        },
        async readSnapshot(client, index) {
            const response = await client.get(index.file, true);
            return WebDavWorker.decode(response.body, index.snapshotId);
        },
        async publish(client, state, previous, snapshot, started, expectedStamp = null) {
            if (Date.now() - started > 600000) throw new Error('同步耗时过长，请重新读取云端状态');
            const bytes = await WebDavWorker.encode(snapshot);
            const file = WebDavFormat.file(snapshot.snapshotId);
            await client.put(file, bytes, { 'Content-Type': 'application/gzip' });
            if (Date.now() - started > 600000) throw new Error('同步耗时过长，请重新读取云端状态');
            const currentConfig = await this.config();
            if (!currentConfig.url || new WebDavClient(currentConfig).root !== client.root)
                throw new Error('WebDAV 地址或保存目录已变化，请重新同步');
            if (expectedStamp !== null && expectedStamp !== await this.stamp())
                throw new Error('本地历史已变化，请重新确认操作');
            const header = state.conditional ? previous?.etag
                ? { 'If-Match': previous.etag } : { 'If-None-Match': '*' } : {};
            if (state.conditional && previous && (!previous.etag || previous.etag.startsWith('W/')))
                throw new Error('云端缺少可靠 ETag，请重新测试连接');
            await client.put('state.json', JSON.stringify({ format: 'bvh-webdav-index', schemaVersion: 1,
                snapshotId: snapshot.snapshotId, file }), { ...header, 'Content-Type': 'application/json; charset=utf-8' });
            state.lastAppliedSnapshotId = snapshot.snapshotId; state.epoch = snapshot.epoch;
            state.revision = snapshot.revision; state.minSyncRevision = snapshot.minSyncRevision;
            state.backupRetentionDays = snapshot.backupRetentionDays;
            state.contentDigest = await WebDavWorker.digest(snapshot);
            await this.saveState(state);
            return snapshot;
        },
        async synchronize(client, state, config, started) {
            const previous = await client.readIndex();
            if (state.pendingChoice && previous?.index.snapshotId === state.pendingChoice.snapshotId)
                return { pendingChoice: true, snapshot: null };
            const localStamp = await this.stamp();
            if (previous?.index.snapshotId === state.lastAppliedSnapshotId && state.localStamp === localStamp
                && state.contentDigest && !state.retentionPending && StorageManager._store.epoch === state.epoch) {
                await this.retryLocalPrune(state);
                return { changed: false, snapshot: null };
            }
            const remote = previous && (previous.index.snapshotId !== state.lastAppliedSnapshotId || !state.contentDigest
                || StorageManager._store.epoch !== state.epoch)
                ? await this.readSnapshot(client, previous.index) : null;
            const divergent = remote && state.lastAppliedSnapshotId && remote.epoch === state.epoch
                && (remote.revision < state.revision || remote.revision === state.revision
                    && remote.snapshotId !== state.lastAppliedSnapshotId || remote.minSyncRevision < state.minSyncRevision);
            if (divergent) {
                state.localStamp = null; state.contentDigest = null;
                if (remote.minSyncRevision || state.minSyncRevision) {
                    state.pendingChoice = { snapshotId: remote.snapshotId, revision: remote.revision };
                    await this.saveState(state); return { pendingChoice: true, snapshot: remote };
                }
            }
            if (remote && remote.minSyncRevision > 0
                && (!state.lastAppliedSnapshotId || state.epoch === remote.epoch
                    && state.revision < remote.minSyncRevision)
                && (await StorageManager.getCloudEntries()).some(entry => !entry.deleted)) {
                state.pendingChoice = { snapshotId: remote.snapshotId, revision: remote.revision, reason: 'stale' };
                await this.saveState(state); return { pendingChoice: true, snapshot: remote };
            }
            if (remote && !state.lastAppliedSnapshotId && StorageManager._store.epoch !== remote.epoch
                && remote.epoch === 'initial'
                && (await StorageManager.getCloudEntries()).some(entry => !entry.deleted)) {
                state.pendingChoice = { snapshotId: remote.snapshotId, revision: remote.revision, reason: 'different-batch' };
                await this.saveState(state); return { pendingChoice: true, snapshot: remote };
            }
            if (remote && StorageManager._store.epoch !== remote.epoch
                && (state.lastAppliedSnapshotId || remote.epoch !== 'initial'
                    || !(await StorageManager.getCloudEntries()).some(entry => !entry.deleted))) {
                await StorageManager.replaceCloudEntries(remote.entries, remote.epoch);
                state.lastAppliedSnapshotId = remote.snapshotId; state.epoch = remote.epoch;
                state.revision = remote.revision; state.minSyncRevision = remote.minSyncRevision;
                state.contentDigest = await WebDavWorker.digest(remote);
                state.localStamp = await this.stamp(); state.backupRetentionDays = remote.backupRetentionDays;
                await this.saveState(state);
                return { changed: true, snapshot: remote };
            }
            if (remote) {
                const current = await StorageManager.getCloudEntries();
                await StorageManager.mergeCloudEntries(await WebDavWorker.difference(current, remote.entries));
                state.lastAppliedSnapshotId = remote.snapshotId; state.epoch = remote.epoch;
                state.revision = remote.revision; state.minSyncRevision = remote.minSyncRevision;
                state.backupRetentionDays = remote.backupRetentionDays;
                state.contentDigest = await WebDavWorker.digest(remote);
            }
            const beforeRead = await this.stamp();
            let entries = await StorageManager.getCloudEntries();
            const epoch = remote?.epoch || state.epoch || 'initial';
            const revision = remote?.revision ?? state.revision ?? 0;
            const minSyncRevision = remote?.minSyncRevision ?? state.minSyncRevision ?? 0;
            const cloudKeys = new Set(remote?.entries.map(entry => entry.key) || []);
            entries = entries.filter(entry => !(entry.deleted && entry.publishedRevision <= minSyncRevision
                && remote && !cloudKeys.has(entry.key)));
            const retention = state.retentionPending ? config.backupRetentionDays
                : remote?.backupRetentionDays || state.backupRetentionDays || config.backupRetentionDays;
            const candidate = { format: 'bvh-webdav', schemaVersion: 1, snapshotId: crypto.randomUUID(),
                epoch, revision, minSyncRevision, createdAt: new Date().toISOString(), kind: 'latest',
                backupRetentionDays: retention, entries };
            const candidateDigest = await WebDavWorker.digest(candidate);
            if (previous && candidateDigest === state.contentDigest) {
                state.localStamp = beforeRead; state.retentionPending = false; await this.saveState(state);
                await this.pruneLocal(remote || candidate);
                return { changed: !!remote, snapshot: remote };
            }
            candidate.revision = revision + 1;
            candidate.entries = entries.map(entry => entry.deleted && entry.publishedRevision === undefined
                ? { ...entry, publishedRevision: candidate.revision, publishedAt: Date.now() } : entry);
            const prePublishStamp = await this.stamp();
            await this.publish(client, state, previous, candidate, started);
            const postPublishStamp = await this.stamp();
            await StorageManager.mergeCloudEntries(candidate.entries);
            state.localStamp = prePublishStamp === beforeRead && postPublishStamp === prePublishStamp
                ? await this.stamp() : null;
            state.retentionPending = false; await this.saveState(state);
            await this.pruneLocal(candidate);
            return { changed: true, snapshot: candidate };
        },
        async pruneLocal(snapshot) {
            if (!snapshot?.minSyncRevision) return;
            const remoteKeys = new Set(snapshot.entries.map(entry => entry.key));
            const local = await StorageManager.getCloudEntries();
            const dropped = local.filter(entry => entry.deleted && !remoteKeys.has(entry.key)
                && entry.publishedRevision && entry.publishedRevision <= snapshot.minSyncRevision).map(entry => entry.key);
            if (dropped.length) await StorageManager.pruneCloudDeleted(dropped, snapshot.minSyncRevision, snapshot.epoch);
        },
        async retryLocalPrune(state) {
            if (!state.pendingPruneKeys?.length) return;
            const local = await StorageManager.getCloudEntries();
            const pending = new Set(state.pendingPruneKeys);
            const keys = local.filter(entry => pending.has(entry.key) && entry.deleted && entry.publishedRevision
                && entry.publishedRevision <= state.minSyncRevision).map(entry => entry.key);
            if (!keys.length || await StorageManager.pruneCloudDeleted(keys, state.minSyncRevision, state.epoch)) {
                state.pendingPruneKeys = []; state.localStamp = await this.stamp(); await this.saveState(state);
            }
        },
        async listBackups(client) {
            const items = await client.list('backups/');
            return items.filter(item => /^(?:daily-\d{4}-\d{2}-\d{2}(?:-\d{6}-[0-9a-f-]{36})?|before-(?:restore|resync-local|resync-cloud)-\d{8}T\d{6}Z-[0-9a-f-]{36})\.json\.gz$/.test(item.name))
                .sort((a, b) => b.modifiedAt - a.modifiedAt);
        },
        async backup(client, snapshot, kind, conditional = false) {
            const date = new Date().toISOString(), id = crypto.randomUUID();
            const filename = kind === 'daily' && conditional ? `daily-${date.slice(0, 10)}.json.gz`
                : kind === 'daily' ? `daily-${date.slice(0, 10)}-${date.slice(11, 19).replaceAll(':', '')}-${id}.json.gz`
                : `${kind}-${date.replace(/[-:]/g, '').slice(0, 15)}Z-${id}.json.gz`;
            const data = { ...snapshot, snapshotId: id, kind, createdAt: date };
            await client.put(`backups/${filename}`, await WebDavWorker.encode(data),
                conditional ? { 'If-None-Match': '*', 'Content-Type': 'application/gzip' } : { 'Content-Type': 'application/gzip' });
            return filename;
        },
        async maintain(client, state, current) {
            const config = await this.config();
            if (!config.url || new WebDavClient(config).root !== client.root) return;
            const today = new Date().toISOString().slice(0, 10);
            if (state.backedUpDate === today && Date.now() - (state.maintenanceAt || 0) < 86400000) return;
            const backups = await this.listBackups(client);
            if (!backups.some(item => item.name.startsWith(`daily-${today}`))) {
                const latest = await client.readIndex();
                if (!latest) throw new Error('云端索引丢失，无法备份');
                const confirmed = current?.snapshotId === latest.index.snapshotId ? current
                    : await this.readSnapshot(client, latest.index);
                try { await this.backup(client, confirmed, 'daily', state.conditional); }
                catch (error) { if (!(state.conditional && error.status === 412)) throw error; }
            }
            state.backedUpDate = today;
            const retention = state.backupRetentionDays || 7, cutoff = Date.now() - retention * 86400000;
            for (const item of backups) if (item.modifiedAt && item.modifiedAt < cutoff) await client.delete(`backups/${item.name}`);
            const latest = await client.readIndex();
            if (!latest) return;
            const snapshot = current?.snapshotId === latest.index.snapshotId ? current
                : await this.readSnapshot(client, latest.index);
            const expired = snapshot.entries.filter(entry => entry.deleted && entry.publishedAt
                && Date.now() - entry.publishedAt >= 30 * 86400000);
            if (expired.length) {
                const ids = new Set(expired.map(entry => entry.key));
                const replacement = { ...snapshot, snapshotId: crypto.randomUUID(), revision: snapshot.revision + 1,
                    minSyncRevision: Math.max(snapshot.minSyncRevision, ...expired.map(entry => entry.publishedRevision)),
                    createdAt: new Date().toISOString(), entries: snapshot.entries.filter(entry => !ids.has(entry.key)) };
                await this.publish(client, state, latest, replacement, Date.now());
                state.pendingPruneKeys = expired.map(entry => entry.key);
                await this.pruneLocal(replacement);
                state.localStamp = await this.stamp(); await this.saveState(state);
                await this.retryLocalPrune(state);
            }
            if (Date.now() - (state.filesCleanedAt || 0) >= 86400000) {
                const files = await client.list();
                const check = await client.readIndex();
                if (check?.index.snapshotId !== (expired.length ? state.lastAppliedSnapshotId : latest.index.snapshotId)) return;
                for (const item of files) if (/^history-[0-9a-f-]{36}\.json\.gz$/i.test(item.name)
                    && item.name !== check.index.file && item.modifiedAt && Date.now() - item.modifiedAt > 86400000)
                    await client.delete(item.name);
                state.filesCleanedAt = Date.now(); await this.saveState(state);
            }
            state.maintenanceAt = Date.now(); await this.saveState(state);
            this.emit({ backupError: null, lastBackupCheck: Date.now() });
        },
        async backups() {
            const config = await this.config();
            if (!config.url) throw new Error('请先配置 WebDAV 目录地址');
            const client = new WebDavClient(config);
            try { return await this.listBackups(client); }
            catch (error) {
                if ([404, 409].includes(error.status) && !await client.readIndex()) return [];
                throw error;
            }
        },
        async loadBackup(filename) {
            const config = await this.config(), client = new WebDavClient(config);
            if (!(await this.listBackups(client)).some(item => item.name === filename)) throw new Error('备份文件不存在');
            return WebDavWorker.decode((await client.get(`backups/${filename}`, true)).body);
        },
        async restore(filename) {
            if (this._running) throw new Error('同步正在进行，请稍后重试');
            if (!await this.lease()) throw new Error('另一个标签页正在同步');
            try {
                const config = await this.config(), client = new WebDavClient(config), state = await this.state(client.root);
                const target = await this.loadBackup(filename);
                const previous = await client.readIndex();
                if (!previous) throw new Error('云端当前历史不存在');
                const current = await this.readSnapshot(client, previous.index);
                const initialStamp = await this.stamp();
                const local = await StorageManager.getCloudEntries();
                if (initialStamp !== await this.stamp()) throw new Error('本地历史正在变化，请重新确认恢复');
                const combined = current.epoch === StorageManager._store.epoch
                    ? await this.combine(local, current.entries) : local;
                await this.backup(client, { ...current, entries: combined }, 'before-restore');
                if ((await client.readIndex())?.index.snapshotId !== previous.index.snapshotId
                    || initialStamp !== await this.stamp()) throw new Error('恢复期间记录已变化，请重新确认');
                const epoch = crypto.randomUUID();
                const entries = target.entries.filter(entry => !entry.deleted).map(entry => ({ key: entry.key,
                    record: { ...entry.record }, deleted: false, version: StorageManager.sampleVersion() }));
                const replacement = { ...current, snapshotId: crypto.randomUUID(), epoch, revision: 1,
                    minSyncRevision: 0, createdAt: new Date().toISOString(), kind: 'latest',
                    backupRetentionDays: current.backupRetentionDays, entries };
                await this.publish(client, state, previous, replacement, Date.now(), initialStamp);
                await StorageManager.replaceCloudEntries(entries, epoch);
                state.localStamp = await this.stamp(); await this.saveState(state);
                this.emit({ phase: 'success', message: '' });
                return entries.length;
            } finally { await this.release(); }
        },
        async combine(local, remote) {
            const map = new Map(local.map(entry => [entry.key, entry]));
            for (const entry of remote) {
                const current = map.get(entry.key);
                if (!current || HistoryCommitStore.compare(entry.version, current.version) > 0) map.set(entry.key, entry);
            }
            return [...map.values()];
        },
        async resolveChoice(choice) {
            if (!['local', 'cloud'].includes(choice)) throw new Error('请选择记录来源');
            if (this._running) throw new Error('同步正在进行，请稍后重试');
            if (!await this.lease()) throw new Error('另一个标签页正在同步');
            try {
                const config = await this.config(), client = new WebDavClient(config), state = await this.state(client.root);
                const previous = await client.readIndex();
                if (!previous || previous.index.snapshotId !== state.pendingChoice?.snapshotId)
                    throw new Error('云端历史已变化，请刷新后重新选择');
                const cloud = await this.readSnapshot(client, previous.index);
                const localStamp = await this.stamp(), local = await StorageManager.getCloudEntries();
                if (localStamp !== await this.stamp()) throw new Error('本地历史已变化，请刷新后重新选择');
                const localSnapshot = { ...cloud, snapshotId: crypto.randomUUID(), entries: local };
                await this.backup(client, localSnapshot, 'before-resync-local');
                await this.backup(client, cloud, 'before-resync-cloud');
                if ((await client.readIndex())?.index.snapshotId !== previous.index.snapshotId
                    || localStamp !== await this.stamp()) throw new Error('备份期间历史已变化，请刷新后重新选择');
                if (choice === 'cloud') {
                    await StorageManager.replaceCloudEntries(cloud.entries, cloud.epoch);
                    state.lastAppliedSnapshotId = cloud.snapshotId; state.epoch = cloud.epoch;
                    state.revision = cloud.revision; state.minSyncRevision = cloud.minSyncRevision;
                    state.contentDigest = await WebDavWorker.digest(cloud);
                } else {
                    const epoch = crypto.randomUUID();
                    const entries = local.filter(entry => !entry.deleted).map(entry => ({ key: entry.key,
                        record: { ...entry.record }, deleted: false, version: StorageManager.sampleVersion() }));
                    const replacement = { ...cloud, snapshotId: crypto.randomUUID(), epoch, revision: 1,
                        minSyncRevision: 0, createdAt: new Date().toISOString(), kind: 'latest', entries };
                    await this.publish(client, state, previous, replacement, Date.now(), localStamp);
                    await StorageManager.replaceCloudEntries(entries, epoch);
                }
                state.pendingChoice = null; state.localStamp = await this.stamp();
                await this.saveState(state);
                this.emit({ phase: 'success', message: '' });
            } finally { await this.release(); }
        }
    };

    // --- UI层 ---
    const FloatingEntry = {
        current: null,
        render(el, record, key = '', settings = CONFIG) {
            const d = normalizeFloatingStyle(settings), dark = d.floatingTheme === 'dark', compact = d.floatingMode === 'compact';
            const fontSize = 13 * d.floatingSize / 100;
            const vars = {
                accent: d.floatingAccentColor, bg: `rgba(${dark ? '32,38,49' : '255,253,249'},${d.floatingOpacity / 100})`,
                ink: dark ? '#f3f6fa' : '#243040', muted: dark ? '#b7c3d1' : '#5e6c7a',
                line: dark ? '#ffffff26' : '#24304020', font: `${fontSize}px`
            };
            for (const [name, value] of Object.entries(vars)) el.style.setProperty(`--bvh-float-${name}`, value);
            el.classList.add('bvh-floating-entry'); el.dataset.mode = d.floatingMode; el.dataset.theme = d.floatingTheme; el.dataset.kind = record ? 'video' : 'quick';
            if (!el.querySelector('[data-float-status]')) el.innerHTML = `<span class="bvh-float-heading"><span class="bvh-float-icon">${workbenchIcon('history')}</span><span class="bvh-float-status" data-float-status></span><span class="bvh-float-page" data-float-page></span><span class="bvh-float-compact-percent" data-float-compact></span></span><span class="bvh-float-progress" data-float-progress><span class="bvh-float-time" data-float-time></span><span class="bvh-float-percent" data-float-percent></span></span><span class="bvh-float-track" data-float-track><span class="bvh-float-fill" data-float-fill></span></span><span class="bvh-float-saved" data-float-saved></span>`;
            const text = value => typeof value === 'string' ? value.trim() : '';
            const status = record ? text(record.status) || '观看记录' : '观看记录';
            const time = text(record?.currentTime), saved = text(record?.savedAt);
            const rawPercent = text(record?.percent), number = /^\d+(?:\.\d+)?%$/.test(rawPercent) ? Number(rawPercent.slice(0, -1)) : NaN;
            const percent = Number.isFinite(number) && number >= 0 && number <= 100 ? rawPercent : '';
            const page = key && VideoKey.page(key) > 1 ? EpisodeResolver.getPageLabel(key) : '';
            const set = (slot, value, visible = true) => { const node = el.querySelector(`[data-float-${slot}]`); node.textContent = value; node.hidden = !visible; };
            set('status', status); set('page', page, !!page && !compact); set('compact', percent, compact && !!percent);
            set('time', time, !!time); set('percent', percent, !!percent);
            el.querySelector('[data-float-progress]').hidden = compact || (!time && !percent);
            el.querySelector('[data-float-track]').hidden = compact || !percent;
            el.querySelector('[data-float-fill]').style.width = `${percent ? number : 0}%`;
            set('saved', saved, !compact && !!saved);

            const description = [key, page, status, time, percent, saved, '打开设置与历史管理'].filter(Boolean).join(' · ');
            el.setAttribute('aria-label', description); el.title = `${description}\n拖拽以移动入口`;
        },
        readPosition() {
            const pos = GM_getValue('bvh_panel_position');
            return pos && ['left', 'top'].every(key => typeof pos[key] === 'string' && /^-?\d+(?:\.\d+)?px$/.test(pos[key]) && Number.isFinite(parseFloat(pos[key])))
                ? { left: parseFloat(pos.left), top: parseFloat(pos.top), ...(['left', 'right'].includes(pos.dock) ? { dock: pos.dock } : {}) } : null;
        },
        place() {
            const state = this.current;
            if (!state || !state.el.isConnected) return;
            const { el, position } = state, rect = el.getBoundingClientRect();
            const width = document.documentElement.clientWidth, height = window.innerHeight;
            const limit = (value, extent, size) => Math.max(8, Math.min(value, Math.max(8, extent - size - 8)));
            const desiredLeft = CONFIG.floatingEdgeHide && position?.dock ? (position.dock === 'left' ? 8 : width - rect.width - 8) : position?.left;
            if (position) Object.assign(el.style, { left: `${limit(desiredLeft, width, rect.width)}px`, top: `${limit(position.top, height, rect.height)}px`, bottom: 'auto' });
            else Object.assign(el.style, { left: `${limit(15, width, rect.width)}px`, top: 'auto', bottom: `${Math.min(15, Math.max(8, height - rect.height - 8))}px` });
            let left = parseFloat(el.style.left);
            const right = width - left - rect.width;
            const side = CONFIG.floatingEdgeHide ? (left <= 24 ? 'left' : right <= 24 ? 'right' : '') : '';
            if (side) { left = side === 'left' ? 0 : width - rect.width; el.style.left = `${left}px`; }
            const collapsed = !!side && !state.hovered && !state.focused && !state.dragging;
            const edgeWidth = Math.min(rect.width, isFloatingStyleValid('floatingEdgeWidth', CONFIG.floatingEdgeWidth) ? Number(CONFIG.floatingEdgeWidth) : FLOATING_STYLE_DEFAULTS.floatingEdgeWidth);
            el.dataset.dock = side; el.dataset.collapsed = String(collapsed);
            el.style.transform = collapsed ? `translateX(${side === 'left' ? edgeWidth - left - rect.width : width - left - edgeWidth}px)` : '';
        },
        resetPosition() {
            GM_deleteValue('bvh_panel_position');
            if (this.current) { this.current.cancelDrag?.(); this.current.position = null; this.place(); }
        },
        remove() {
            const state = this.current;
            if (!state) return;
            state.cancelDrag?.(); state.cleanup?.(); state.el.remove(); this.current = null;
        },
        show(record, key = '') {
            const id = record ? 'bvh-view-panel' : 'bvh-quick-entry';
            if (this.current && (this.current.el.id !== id || !this.current.el.isConnected)) this.remove();
            if (!this.current) {
                const el = document.createElement('button'); el.id = id; el.type = 'button'; el.className = record ? 'bvh-view-panel' : 'bvh-quick-entry';
                this.current = { el, position: this.readPosition(), key };
                this.render(el, record, key); document.body.append(el); this.bind(this.current);
            }
            const state = this.current;
            if (state.key !== key) state.cancelDrag?.();
            state.key = key; state.el.dataset.bvhKey = key;
            this.render(state.el, record, key); this.place();
        },
        bind(state) {
            const { el } = state;
            let drag = null, suppressClick = false;
            const finish = cancelled => {
                if (!drag) return;
                const previous = drag; drag = null;
                if (previous.moved) {
                    suppressClick = true;
                    if (cancelled) state.position = previous.position;
                    else {
                        const rect = el.getBoundingClientRect(); state.position = { left: rect.left, top: rect.top };
                        const dock = CONFIG.floatingEdgeHide && el.dataset.dock ? { dock: el.dataset.dock } : {};
                        Object.assign(state.position, dock);
                        GM_setValue('bvh_panel_position', { left: `${rect.left}px`, top: `${rect.top}px`, ...dock });
                    }
                }
                state.dragging = false; el.removeAttribute('data-dragging');
                if (el.hasPointerCapture(previous.id)) el.releasePointerCapture(previous.id);
                this.place();
            };
            const down = event => {
                if (event.button !== 0 || !event.isPrimary) return;
                suppressClick = false;
                state.dragging = true; state.focused = false; el.dataset.dragging = 'true'; this.place();
                const rect = el.getBoundingClientRect();
                drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, moved: false, position: state.position && { ...state.position } };
                el.setPointerCapture(event.pointerId);
            };
            const move = event => {
                if (!drag || event.pointerId !== drag.id) return;
                const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
                if (!drag.moved && Math.max(Math.abs(dx), Math.abs(dy)) <= 5) return;
                drag.moved = true; el.dataset.dragging = 'true';
                state.position = { left: drag.left + dx, top: drag.top + dy }; this.place();
            };
            const up = event => { if (event.pointerId === drag?.id) finish(false); };
            const cancel = event => { if (event.pointerId === drag?.id) finish(true); };
            const click = event => {
                if (suppressClick && event.detail !== 0) { suppressClick = false; event.preventDefault(); return; }
                suppressClick = false;
                UIComponent.showManagerPanel({ activeTab: 'settings', ...(state.key ? { currentKey: state.key } : {}) });
            };
            const resize = () => this.place();
            const enter = () => { state.hovered = true; this.place(); };
            const leave = () => { state.hovered = false; this.place(); };
            const focus = () => { state.focused = el.matches(':focus-visible'); this.place(); };
            const blur = () => { state.focused = false; this.place(); };
            const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel, lostpointercapture: cancel, click,
                pointerenter: enter, pointerleave: leave, focus, blur };
            for (const [type, handler] of Object.entries(events)) el.addEventListener(type, handler);
            window.addEventListener('resize', resize);
            state.cancelDrag = () => finish(true);
            state.cleanup = () => { for (const [type, handler] of Object.entries(events)) el.removeEventListener(type, handler); window.removeEventListener('resize', resize); };
        }
    };

    const UIComponent = {
        toastContainer: null,
        initToastContainer: () => {
            if (!UIComponent.toastContainer) {
                UIComponent.toastContainer = document.createElement('div');
                UIComponent.toastContainer.className = 'bvh-toast-container';
                UIComponent.toastContainer.setAttribute('aria-live', 'polite');
                injectWorkbenchStyles();
                document.body.appendChild(UIComponent.toastContainer);
            }
        },
        toast: (msg, type = 'success', duration = 3000) => {
            UIComponent.initToastContainer();
            const el = document.createElement('div');
            el.className = `bvh-toast ${type}`;
            el.innerText = msg;
            UIComponent.toastContainer.appendChild(el);
            setTimeout(() => el.classList.add('show'), 10);
            setTimeout(() => {
                el.classList.remove('show');
                setTimeout(() => el.remove(), 300);
            }, duration);
            return el;
        },
        addImportDiagnosticButton: (el) => {
            if (!el?.appendChild) return;
            const button = document.createElement('button'); button.textContent = '下载诊断';
            button.addEventListener('click', () => ImportDiagnostics.download().catch(error => UIComponent.toast('诊断下载失败：' + error.message, 'error', 6000)));
            el.appendChild(button);
        },
        toastUndo: (msg, duration = 5000, onUndo) => {
            const el = UIComponent.toast(msg, 'success', duration);
            const button = document.createElement('button'); button.textContent = '撤销'; el.appendChild(button);
            button.addEventListener('click', async () => {
                if (button.disabled) return; button.disabled = true; button.textContent = '正在撤销…';
                const progress = UIComponent.progressToast('正在撤销，恢复记录中…', { indeterminate: true });
                try { const message = await onUndo(); progress.close(message || '撤销完成', 'success'); el.remove(); }
                catch (error) {
                    progress.close('撤销失败：' + error.message, 'error', 5000);
                    button.disabled = false; button.textContent = '重试撤销';
                    if (!el.isConnected || !el.classList.contains('show')) {
                        el.remove(); UIComponent.toastUndo('记录恢复失败，可以重试', 5000, onUndo);
                    }
                }
            });
            return el;
        },
        progressToast: (msg, { indeterminate = false } = {}) => {
            UIComponent.initToastContainer();
            const el = document.createElement('div');
            el.className = 'bvh-toast success bvh-progress-toast';
            if (indeterminate) el.classList.add('is-pending', 'show');

            const text = document.createElement('div');
            text.className = 'bvh-toast-progress-text';
            text.innerText = msg;

            const track = document.createElement('div');
            track.className = 'bvh-toast-progress-track';
            track.setAttribute('role', 'progressbar');
            track.setAttribute('aria-label', msg);
            if (!indeterminate) track.setAttribute('aria-valuenow', '0');
            const fill = document.createElement('div');
            fill.className = 'bvh-toast-progress-fill';
            track.appendChild(fill);

            el.appendChild(text);
            el.appendChild(track);
            UIComponent.toastContainer.appendChild(el);
            setTimeout(() => el.classList.add('show'), 10);

            const close = (message, type = 'success', duration = 2500) => {
                el.classList.remove('is-pending');
                track.setAttribute('aria-label', message);
                if (type === 'error') track.removeAttribute('aria-valuenow');
                else track.setAttribute('aria-valuenow', '100');
                text.innerText = message;
                fill.style.width = '100%';
                el.classList.toggle('error', type === 'error');
                el.classList.toggle('success', type !== 'error');
                setTimeout(() => {
                    el.classList.remove('show');
                    setTimeout(() => el.remove(), 300);
                }, duration);
            };

            return {
                element: el,
                message: message => { text.innerText = message; track.setAttribute('aria-label', message); },
                update: (percent, message) => {
                    el.classList.remove('is-pending');
                    const safePercent = Math.max(0, Math.min(100, Math.round(percent) || 0));
                    track.setAttribute('aria-valuenow', String(safePercent));
                    fill.style.width = `${safePercent}%`;
                    if (message) text.innerText = message;
                },
                close
            };
        },
        createTag: (text, title, className = 'bvh-tag') => {
            const el = document.createElement('div');
            el.className = className;
            el.title = title;
            el.innerText = text;
            TagStyle.apply(el);
            const pos = CONFIG.tagPosition;
            if (pos.includes('right')) el.style.right = '0';
            else el.style.left = '0';
            if (pos.includes('bottom')) el.style.bottom = '0';
            else el.style.top = '0';
            return el;
        },
        createProgressBar: (percent) => {
            const el = document.createElement('div');
            el.className = 'bvh-progress-bar';
            let width = parseFloat(percent);
            if (isNaN(width) || width < 3) width = 3;
            el.style.width = `${width}%`;
            return el;
        },
        showViewPanel: (record, bvId) => {
            if (shouldHideVideoPageFloat()) { FloatingEntry.remove(); return; }
            if (record) FloatingEntry.show(record, bvId);
        },
        updateViewPanelProgress: (record, key) => {
            const state = FloatingEntry.current;
            if (!state || state.el.id !== 'bvh-view-panel' || !record || key && key !== state.key) return;
            FloatingEntry.render(state.el, record, state.key); FloatingEntry.place();
        },
        showQuickEntry: () => {
            const videoPage = isVideoPageRoute();
            if (videoPage ? shouldHideVideoPageFloat() : shouldHideNonVideoPageFloat()) { FloatingEntry.remove(); return; }
            const key = videoPage ? EpisodeResolver.getCurrentKey() || VideoKey.fromUrl(location.href) || '' : '';
            if (videoPage && FloatingEntry.current?.el.id === 'bvh-view-panel' && FloatingEntry.current.key === key) return;
            FloatingEntry.show(null, key);
        },
        refreshFloatingButtons: () => {
            const videoPage = isVideoPageRoute();
            if (videoPage ? shouldHideVideoPageFloat() : shouldHideNonVideoPageFloat()) { FloatingEntry.remove(); return; }
            if (videoPage) {
                const key = EpisodeResolver.getCurrentKey() || VideoKey.fromUrl(location.href) || VideoKey.normalize(window.__INITIAL_STATE__?.bvid);
                const record = key ? StorageManager.getRecord(key) : null;
                FloatingEntry.show(record, key || '');
            } else FloatingEntry.show(null);
        },
        // 手动与自动续播共用有界的媒体等待和结果确认；取消不会改变播放状态。
        seekVideo: (video, seconds, { isValid = () => true, play = false, onSuccess = () => {}, onFailure = () => {} } = {}) => {
            let stopped = false, attempts = 0, retryTimer, timeout;
            const events = ['loadedmetadata', 'durationchange', 'canplay', 'seeked', 'timeupdate'];
            const cancel = () => {
                stopped = true; clearTimeout(retryTimer); clearTimeout(timeout);
                for (const event of events) video.removeEventListener(event, update);
                video.removeEventListener('seeking', onSeeking);
            };
            const onSeeking = () => { if (attempts && Math.abs(video.currentTime - seconds) > 1) cancel(); };
            const finish = success => {
                if (stopped) return;
                cancel();
                if (!success) { onFailure(); return; }
                onSuccess();
                if (play && isValid()) {
                    try { Promise.resolve(video.play()).catch(() => {
                        if (isValid()) UIComponent.toast('已恢复进度，请点击播放器开始播放', 'info');
                    }); } catch (error) { if (isValid()) UIComponent.toast('已恢复进度，请点击播放器开始播放', 'info'); }
                }
            };
            const update = () => {
                if (stopped) return;
                if (!isValid()) { finish(false); return; }
                if (video.readyState < 1 || !Number.isFinite(video.duration) || video.duration <= 0) return;
                if (!Number.isFinite(seconds) || seconds < 0 || seconds >= video.duration) { finish(false); return; }
                if (Math.abs(video.currentTime - seconds) <= 1 && !video.seeking) { finish(true); return; }
                if (attempts >= 2 || video.seeking) return;
                attempts++;
                try { video.currentTime = seconds; } catch (error) { Utils.log('续播等待媒体可跳转', error); }
                if (!stopped && Math.abs(video.currentTime - seconds) <= 1 && !video.seeking) finish(true);
            };
            for (const event of events) video.addEventListener(event, update);
            video.addEventListener('seeking', onSeeking);
            timeout = setTimeout(() => finish(false), 4000);
            retryTimer = setTimeout(update, 1200);
            update();
            return cancel;
        },
        jumpToProgress: (record) => {
            const seconds = Utils.resumeSeconds(record?.currentTime);
            if (seconds === null) return;
            const observer = VideoPlayerObserver.active;
            const video = VideoPlayerObserver.findPlayerVideo();
            if (!video) return;
            observer?.cancelResume();
            const key = EpisodeResolver.getCurrentKey();
            const valid = () => EpisodeResolver.getCurrentKey() === key
                && video === VideoPlayerObserver.findPlayerVideo();
            const cancel = UIComponent.seekVideo(video, seconds, { isValid: valid, play: true,
                onSuccess: () => UIComponent.toast(`已跳转到 ${record.currentTime}`, 'success', 2000),
                onFailure: () => { if (valid()) UIComponent.toast('未能恢复进度，请稍后重试', 'info'); } });
            if (observer) observer._cancelSeek = cancel;
        },
        resumeToRecord: (target) => {
            if (!target?.record?.currentTime) {
                Utils.log('UIComponent.resumeToRecord skipped: no target currentTime');
                return;
            }
            const currentKey = EpisodeResolver.getCurrentKey() || VideoKey.fromUrl(location.href);
            if (!target.key || VideoKey.normalize(target.key) === VideoKey.normalize(currentKey)) {
                Utils.log('UIComponent.resumeToRecord same page', `current=${currentKey}`, `target=${target.key || 'none'}`);
                UIComponent.jumpToProgress(target.record);
                return;
            }

            const targetUrl = EpisodeResolver.getSeekUrl(target.key);
            Utils.log('UIComponent.resumeToRecord navigate', `current=${currentKey}`, `target=${target.key}`, `url=${targetUrl}`);
            sessionStorage.setItem(PENDING_SEEK_KEY, JSON.stringify({
                key: target.key,
                currentTime: target.record.currentTime,
                savedAt: Date.now()
            }));
            location.href = targetUrl;
        },
        getPendingSeek: (currentKey) => {
            if (!currentKey) return null;
            let pending = null;
            try {
                pending = JSON.parse(sessionStorage.getItem(PENDING_SEEK_KEY) || 'null');
            } catch (e) { }
            if (!pending || VideoKey.normalize(pending.key) !== VideoKey.normalize(currentKey)) {
                if (pending) Utils.log('UIComponent.applyPendingSeek skip: key mismatch', `pending=${pending.key}`, `current=${currentKey}`);
                return null;
            }
            const pageMeta = EpisodeResolver.getVideoPageMeta(VideoKey.base(currentKey));
            if (pageMeta.confirmed && pageMeta.totalPages >= 1 && VideoKey.page(pending.key) > pageMeta.totalPages) {
                Utils.log('UIComponent.applyPendingSeek skip: page out of range', `pending=${pending.key}`, `totalPages=${pageMeta.totalPages}`);
                sessionStorage.removeItem(PENDING_SEEK_KEY);
                return null;
            }
            if (!Number.isFinite(pending.savedAt) || Date.now() - pending.savedAt > 60000
                || pending.savedAt > Date.now() || Utils.resumeSeconds(pending.currentTime) === null) {
                Utils.log('UIComponent.applyPendingSeek expired', pending);
                sessionStorage.removeItem(PENDING_SEEK_KEY);
                return null;
            }
            return pending;
        },
        applyPendingSeek: (currentKey, video, isValid = () => EpisodeResolver.getCurrentKey() === currentKey) => {
            const pending = UIComponent.getPendingSeek(currentKey);
            if (!pending || !video) return;
            return UIComponent.seekVideo(video, Utils.resumeSeconds(pending.currentTime), { isValid, play: true,
                onSuccess: () => {
                    sessionStorage.removeItem(PENDING_SEEK_KEY);
                    UIComponent.toast(`已跳转到 ${EpisodeResolver.getPageLabel(currentKey)} ${pending.currentTime}`, 'success', 2500);
                },
                onFailure: () => { if (isValid()) UIComponent.toast('未能恢复进度，请稍后重试', 'info'); }
            });
        },
        showResumePrompt: (target, onStartFresh, isValid = () => true) => {
            const record = target?.record || target;
            const resumeSeconds = Utils.resumeSeconds(record?.currentTime);
            if (CONFIG.resumeMode !== 'prompt' || resumeSeconds === null || resumeSeconds < MIN_RESUME_SECONDS) {
                Utils.log('UIComponent.showResumePrompt skipped', `auto=${CONFIG.autoResumePrompt}`, `hasTime=${!!record?.currentTime}`, `seconds=${resumeSeconds}`);
                return;
            }
            if (document.getElementById('bvh-resume')) {
                Utils.log('UIComponent.showResumePrompt skipped: prompt exists');
                return;
            }
            const label = target?.key ? `${EpisodeResolver.getPageLabel(target.key)} ` : '';
            Utils.log('UIComponent.showResumePrompt show', `key=${target?.key || 'current'}`, `time=${record.currentTime}`, `percent=${record.percent || ''}`);
            const el = document.createElement('div');
            el.id = 'bvh-resume';
            el.className = 'bvh-resume';
            el.innerHTML = `<span>上次看到 ${Utils.escapeHTML(label)}${Utils.escapeHTML(record.currentTime)} (${Utils.escapeHTML(record.percent || '')})</span>
                <button class="bvh-btn primary" data-action="resume">继续播放</button>
                <button class="bvh-btn" data-action="fresh">从头播放</button>
                <button class="bvh-btn" data-action="close">关闭</button>`;
            el.addEventListener('click', (e) => {
                const action = e.target?.dataset?.action;
                if (!action) return;
                if (!isValid()) { el.remove(); return; }
                if (action === 'resume') UIComponent.resumeToRecord(target?.record ? target : { record });
                if (action === 'fresh' && onStartFresh) onStartFresh();
                el.remove();
            });
            document.body.appendChild(el);
            const timer = setTimeout(() => el.remove(), 15000);
            return () => { clearTimeout(timer); el.remove(); };
        },
        showManagerPanel: (options = {}) => HistoryManagerPanel.show(options)
    };

    // 数据模型与查询任务独立于面板，翻页不重新读取或排序。
    const HistoryQueries = {
        version: -1, rows: [], building: null, results: new Map(), statsCache: new Map(),
        rowMap: new Map(), dirtyKeys: new Set(),
        invalidate(keys) { for (const key of keys) this.dirtyKeys.add(key); },
        metrics: { builds: 0, sorts: 0, segments: [] },
        recordSegment(ms) {
            this.metrics.maxSegment = Math.max(this.metrics.maxSegment || 0, ms);
            if (this.metrics.segments.length >= 512) this.metrics.segments.shift();
            this.metrics.segments.push(ms);
        },
        async each(items, fn, cancelled = () => false) {
            let start = performance.now();
            for (let i = 0; i < items.length; i++) {
                if (cancelled()) { const error = new Error('查询已取消'); error.name = 'AbortError'; throw error; }
                fn(items[i], i);
                if (performance.now() - start >= 8) {
                    this.recordSegment(performance.now() - start);
                    await new Promise(resolve => setTimeout(resolve, 0)); start = performance.now();
                }
            }
            this.recordSegment(performance.now() - start);
        },
        async model() {
            await StorageManager.initialize();
            const version = StorageManager._dataVersion;
            if (this.version === version) return this.rows;
            if (this.building?.version === version) return this.building.promise;
            const promise = (async () => {
                const rowMap = new Map(this.rowMap); this.metrics.builds++;
                const keys = this.version < 0 ? StorageManager.getAllKeys().slice() : [...this.dirtyKeys];
                await this.each(keys, key => {
                    const record = StorageManager.getRecord(key);
                    if (record) rowMap.set(key, { key, record, search: (key + ' ' + record.title).toLowerCase(), percent: parseInt(record.percent) || 0, time: Date.parse(record.savedAt) });
                    else rowMap.delete(key);
                });
                if (version !== StorageManager._dataVersion) return this.model();
                const rows = [...rowMap.values()]; this.rowMap = rowMap; this.dirtyKeys.clear();
                this.rows = rows; this.version = version; this.results.clear(); this.statsCache.clear(); return rows;
            })();
            this.building = { version, promise }; return promise;
        },
        async query({ query = '', status = 'all', sort = 'savedAt-desc' } = {}, { cancelled = () => false } = {}) {
            const rows = await this.model(), version = this.version;
            const text = query.trim().toLowerCase(), cacheKey = JSON.stringify([version, text, status, sort]);
            if (this.results.has(cacheKey)) return this.results.get(cacheKey);
            const promise = (async () => {
                const selected = [];
                await this.each(rows, row => { if ((!text || row.search.includes(text)) && (status === 'all' || row.record.status === status)) selected.push(row); }, cancelled);
                const compare = (a, b) => (sort === 'percent-desc' ? b.percent - a.percent : sort === 'percent-asc' ? a.percent - b.percent : sort === 'title-asc' ? a.record.title.localeCompare(b.record.title) : sort === 'savedAt-asc' ? a.time - b.time : b.time - a.time) || a.key.localeCompare(b.key);
                this.metrics.sorts++;
                let runs = [];
                for (let i = 0; i < selected.length; i += 256) {
                    runs.push(selected.slice(i, i + 256).sort(compare));
                    if (i % 1024 === 0) await new Promise(resolve => setTimeout(resolve, 0));
                }
                while (runs.length > 1) {
                    if (cancelled()) { const error = new Error('查询已取消'); error.name = 'AbortError'; throw error; }
                    const next = [];
                    for (let r = 0; r < runs.length; r += 2) {
                        const a = runs[r], b = runs[r + 1] || [], merged = []; let i = 0, j = 0, start = performance.now();
                        while (i < a.length || j < b.length) {
                            merged.push(j >= b.length || i < a.length && compare(a[i], b[j]) <= 0 ? a[i++] : b[j++]);
                            if (performance.now() - start >= 8) { this.recordSegment(performance.now() - start); await new Promise(resolve => setTimeout(resolve, 0)); start = performance.now(); }
                        }
                        next.push(merged);
                    }
                    runs = next;
                }
                if (version !== StorageManager._dataVersion) return this.query({ query, status, sort }, { cancelled });
                return runs[0] || [];
            })();
            const result = await promise;
            if (!cancelled() && version === StorageManager._dataVersion) this.results.set(cacheKey, result);
            if (this.results.size > 24) this.results.delete(this.results.keys().next().value);
            return result;
        },
        async stats(days) {
            const rows = await this.model(), version = this.version;
            const cacheKey = JSON.stringify([version, days, CONFIG.lowThreshold, CONFIG.highThreshold, Math.floor(Date.now() / 60000)]);
            if (this.statsCache.has(cacheKey)) return this.statsCache.get(cacheKey);
            const now = Date.now(), counts = { total: rows.length, watched: 0, visited: 0, recent7Days: 0, low: 0, mid: 0, high: 0, unfinished: 0 }, daily = new Map();
            const md = ts => { const d = new Date(ts); return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
            await this.each(rows, row => {
                if (row.record.status === RECORD_STATUS.WATCHED) counts.watched++;
                if (row.record.status === RECORD_STATUS.VISITED) counts.visited++;
                if (row.record.percent !== '') {
                    counts[row.percent < CONFIG.lowThreshold ? 'low' : row.percent <= CONFIG.highThreshold ? 'mid' : 'high']++;
                    if (row.percent < CONFIG.highThreshold) counts.unfinished++;
                }
                if (row.time >= now - 7 * 86400000) counts.recent7Days++;
                if (row.time >= now - days * 86400000) daily.set(md(row.time), (daily.get(md(row.time)) || 0) + 1);
            });
            const result = { counts, days: Array.from({ length: days }, (_, i) => { const date = md(now - (days - 1 - i) * 86400000); return { date, value: daily.get(date) || 0 }; }) };
            if (version !== StorageManager._dataVersion) return this.stats(days);
            this.statsCache.set(cacheKey, result); return result;
        }
    };

    const WorkbenchLayers = {
        stack: [],
        open(root, onEscape) {
            const trigger = document.activeElement;
            if (!this.stack.length) { this.overflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; document.addEventListener('keydown', this.keydown, true); }
            const previous = this.stack.at(-1);
            if (previous) previous.root.inert = true;
            const layer = { root, trigger, onEscape }; this.stack.push(layer);
            const first = root.querySelector('[autofocus],button,input,select,[tabindex="-1"]'); first?.focus();
            return () => {
                const index = this.stack.indexOf(layer); if (index < 0) return;
                this.stack.splice(index, 1); root.remove();
                const top = this.stack.at(-1); if (top) top.root.inert = false;
                if (!this.stack.length) { document.body.style.overflow = this.overflow; document.removeEventListener('keydown', this.keydown, true); }
                if (trigger?.isConnected) trigger.focus();
            };
        },
        keydown(event) {
            const top = WorkbenchLayers.stack.at(-1); if (!top) return;
            if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); top.onEscape(); }
            if (event.key === 'Tab') {
                const feedback = top.root.classList.contains('bvh-manager-mask') ? [...document.querySelectorAll('.bvh-toast button:not(:disabled)')] : [];
                const items = [...top.root.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],[tabindex="0"]'), ...feedback].filter(el => el.getClientRects().length && !el.closest('[hidden]'));
                if (!items.length) { event.preventDefault(); return; }
                const index = items.indexOf(document.activeElement);
                event.preventDefault();
                items[index < 0 ? (event.shiftKey ? items.length - 1 : 0) : (index + (event.shiftKey ? -1 : 1) + items.length) % items.length].focus();
            }
        },
        confirm(title, message, choices = [{ value: 'cancel', label: '取消' }, { value: 'confirm', label: '确认删除', danger: true }]) {
            return new Promise(resolve => {
                const root = document.createElement('div'); root.className = 'bvh-workbench bvh-dialog-mask';
                root.innerHTML = `<section class="bvh-confirm" role="dialog" aria-modal="true" aria-labelledby="bvh-confirm-title"><div class="bvh-eyebrow">操作确认</div><h2 id="bvh-confirm-title">${Utils.escapeHTML(title)}</h2><p class="bvh-confirm-message">${Utils.escapeHTML(message)}</p><div class="bvh-dialog-actions">${choices.map(c => `<button data-choice="${c.value}" class="${c.danger ? 'danger' : c.primary ? 'primary' : ''}">${c.label}</button>`).join('')}</div></section>`;
                document.body.append(root);
                const finish = value => { close(); resolve(value); };
                const close = this.open(root, () => finish('cancel'));
                root.addEventListener('click', event => { const button = event.target.closest('[data-choice]'); if (button) finish(button.dataset.choice); else if (event.target === root) finish('cancel'); });
            });
        }
    };

    const workbenchIcon = name => {
        const paths = { settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>', history: '<path d="M4 4v5h5M4 9a8 8 0 1 1 0 7M12 7v5l3 2"/>', stats: '<path d="M4 20h16M7 16V9M12 16V4M17 16v-5"/>', cloud: '<path d="M6 18h12a4 4 0 0 0 .2-8A6 6 0 0 0 6.4 9.2 4.5 4.5 0 0 0 6 18Z"/><path d="m9 14 3-3 3 3M12 11v7"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', mark: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3Z"/>' };
        return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.mark}</svg>`;
    };

    class HistoryManagerPanel {
        static active = null;
        static show(options = {}) {
            if (this.active && !this.active.disposed) { this.active.root.querySelector('[data-close]').focus(); return this.active; }
            this.active = new this(options); return this.active;
        }
        constructor(options) {
            this.options = options; this.draft = { ...CONFIG }; this.saved = { ...CONFIG }; this.tab = options.activeTab || 'settings';
            this.cloudDraft = null; this.cloudSaved = null; this.cloudBusy = false;
            this.state = { query: '', status: 'all', sort: 'savedAt-desc', page: 1, pageSize: 20, range: 30 };
            this.selected = new Set(); this.generation = 0; this.previewState = 'mid'; this.busy = false; this.disposed = false;
            this.root = document.createElement('div'); this.root.id = 'bvh-modal-mask'; this.root.className = 'bvh-workbench bvh-manager-mask';
            this.root.innerHTML = `<section class="bvh-shell" role="dialog" aria-modal="true" aria-labelledby="bvh-page-title">
                <aside class="bvh-nav"><div class="bvh-brand">${workbenchIcon('mark')}<span>观看记录<small>YOUR WATCH ARCHIVE</small></span></div><div class="bvh-nav-label">我的工作台</div><nav aria-label="管理面板">${[['settings', '偏好设置'], ['history', '历史管理'], ['stats', '数据统计'], ['cloud', '云同步']].map(([key, label]) => `<button data-tab="${key}">${workbenchIcon(key)}<span>${label}</span></button>`).join('')}</nav><div class="bvh-nav-note"><span class="bvh-dot"></span>记录每一次观看<small>数据保存在当前浏览器</small></div></aside>
                <div class="bvh-main"><header class="bvh-page-header"><div><div class="bvh-eyebrow">BILIBILI · WATCH HISTORY</div><h1 id="bvh-page-title"></h1><p data-subtitle></p></div><button data-close class="bvh-close" aria-label="关闭管理面板">${workbenchIcon('close')}</button></header><main class="bvh-content"><section data-pane="settings"></section><section data-pane="history" hidden></section><section data-pane="stats" hidden></section><section data-pane="cloud" hidden></section></main><footer class="bvh-footer"></footer></div></section>`;
            injectWorkbenchStyles(); document.body.append(this.root);
            this.renderSettings(); this.historyShell(); this.renderTab();
            this.loadCloud().catch(error => UIComponent.toast(error.message, 'error'));
            this.unsubscribeCloud = WebDavSync.onChange(status => this.updateCloudStatus(status));
            this.closeLayer = WorkbenchLayers.open(this.root, () => this.requestClose());
            this.root.addEventListener('click', event => this.click(event));
            this.root.addEventListener('input', event => this.input(event));
            this.root.addEventListener('change', event => this.change(event));
            this.unsubscribe = StorageManager.onDataChange(change => {
                if (this.disposed) return;
                for (const key of this.selected) if (!StorageManager.getRecord(key)) this.selected.delete(key);
                if (this.tab === 'history' || this.tab === 'stats') this.refresh({ background: true });
            });
        }
        q(selector) { return this.root.querySelector(selector); }
        get dirty() { return JSON.stringify(this.draft) !== JSON.stringify(this.saved); }
        get cloudDirty() { return !!this.cloudDraft && JSON.stringify(this.cloudDraft) !== JSON.stringify(this.cloudSaved); }
        renderTab() {
            const meta = { settings: ['偏好设置', '让观看记录，按照你的习惯呈现。'], history: ['历史管理', '找回看过的视频，继续尚未完成的内容。'], stats: ['数据统计', '从最近保存的记录，了解你的观看概况。'], cloud: ['云同步', '在设备间延续观看记录，按日期找回旧版本。'] }[this.tab];
            this.q('#bvh-page-title').textContent = meta[0]; this.q('[data-subtitle]').textContent = meta[1];
            this.root.querySelectorAll('[data-tab]').forEach(el => { el.setAttribute('aria-current', el.dataset.tab === this.tab ? 'page' : 'false'); });
            this.root.querySelectorAll('[data-pane]').forEach(el => el.hidden = el.dataset.pane !== this.tab);
            this.q('.bvh-settings-nav').hidden = this.tab !== 'settings';
            this.renderFooter(); this.refresh();
        }
        renderFooter(message = '') {
            const settingsNav = this.q('[data-tab="settings"]');
            settingsNav.dataset.dirty = String(this.dirty); settingsNav.title = this.dirty ? '偏好设置：有未保存的修改' : '偏好设置';
            const cloudNav = this.q('[data-tab="cloud"]');
            cloudNav.dataset.dirty = String(this.cloudDirty); cloudNav.title = this.cloudDirty ? '云同步：有未保存的修改' : '云同步';
            const footer = this.q('.bvh-footer');
            if (this.tab === 'settings') footer.innerHTML = `<button data-action="defaults">恢复默认</button><span class="bvh-save-status" role="status">${Utils.escapeHTML(message || (this.dirty ? '有未保存的修改' : '设置已同步'))}</span><button class="primary" data-action="save" ${this.saving ? 'disabled' : ''}>${this.saving ? '正在保存…' : '保存设置'}</button>`;
            else if (this.tab === 'history') footer.innerHTML = `<span data-page-info>正在准备记录…</span><label class="bvh-page-size">每页 <select data-page-size aria-label="每页记录数量">${[20, 30, 50, 100].map(n => `<option ${n === this.state.pageSize ? 'selected' : ''}>${n}</option>`).join('')}</select> 条</label><button data-action="prev" aria-label="上一页">上一页</button><button data-action="next" aria-label="下一页">下一页</button>`;
            else if (this.tab === 'cloud') footer.innerHTML = `<span class="bvh-save-status" role="status">${Utils.escapeHTML(message || (this.cloudDirty ? '云同步配置有未保存的修改' : '自动同步在后台安静运行'))}</span><button class="primary" data-action="cloud-save" ${this.cloudBusy || !this.cloudDraft ? 'disabled' : ''}>保存云同步配置</button>`;
            else footer.innerHTML = '<span>统计依据：每个视频 / 分 P 的最近保存记录，不代表累计观看时长。</span>';
        }
        async loadCloud() {
            const config = await WebDavSync.config();
            if (this.disposed) return;
            this.cloudSaved = { ...config }; this.cloudDraft = { ...config };
            this.renderCloud(); this.renderFooter(); this.updateCloudStatus(WebDavSync._status);
            if (this.tab === 'cloud') this.loadCloudBackups();
        }
        renderCloud() {
            if (!this.cloudDraft) return;
            const d = this.cloudDraft, esc = Utils.escapeHTML;
            let path = '/bilibili-history/';
            try { if (d.url) path = this.cloudPath(d); } catch { path = '请检查地址或保存目录'; }
            this.q('[data-pane="cloud"]').innerHTML = `<div class="bvh-cloud">
                <section class="bvh-cloud-hero"><div><div class="bvh-eyebrow">YOUR HISTORY · EVERYWHERE</div><h2>观看记录，跨设备接续</h2><p data-cloud-status role="status">${esc(WebDavSync._status.message || (d.url ? '等待下次同步' : '尚未配置 WebDAV'))}</p><small data-cloud-last>最近成功：${esc(WebDavSync._status.lastSuccess ? new Date(WebDavSync._status.lastSuccess).toLocaleString('zh-CN') : '暂无')}</small></div><button class="primary" data-action="cloud-sync" ${d.url ? '' : 'disabled'}>立即同步</button></section>
                <div class="bvh-cloud-grid"><section class="bvh-section"><div class="bvh-section-heading"><span>01</span><h2>连接配置</h2></div><p class="bvh-help">填写 WebDAV 地址和保存目录。脚本会在保存目录下自动创建专用子目录，不与其他文件混放。</p>
                    <label class="bvh-cloud-field">WebDAV 地址<input data-cloud-field="url" type="url" value="${esc(d.url)}" placeholder="https://example.com/dav/" autocomplete="url" spellcheck="false"></label>
                    <label class="bvh-cloud-field">保存目录<input data-cloud-field="directory" value="${esc(d.directory || '')}" placeholder="例如：脚本备份（可留空）" spellcheck="false"><small class="bvh-help">相对于上方地址；留空则直接在该地址下创建脚本专用目录。</small></label>
                    <div class="bvh-cloud-path">WebDAV 内保存路径 <code data-cloud-path>${esc(path)}</code></div>
                    <label class="bvh-cloud-field">用户名<input data-cloud-field="username" value="${esc(d.username)}" autocomplete="username"></label>
                    <label class="bvh-cloud-field">应用密码<div class="bvh-cloud-password"><input data-cloud-field="password" type="password" value="${esc(d.password)}" autocomplete="current-password"><button type="button" data-action="cloud-password" aria-label="显示密码">显示</button></div></label>
                    <button data-action="cloud-test" ${d.url ? '' : 'disabled'}>测试连接</button><p class="bvh-help">可直接测试当前填写的配置，无需先保存；测试只操作专用目录内的临时文件。</p></section>
                <section class="bvh-section"><div class="bvh-section-heading"><span>02</span><h2>同步与备份</h2></div><fieldset class="bvh-cloud-frequency"><legend>自动同步频率</legend><div>${[['off', '关闭'], ['hourly', '每小时'], ['daily', '每天']].map(([value, label]) => `<label><input data-cloud-field="frequency" type="radio" name="bvh-cloud-frequency" value="${value}" ${d.frequency === value ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset>
                    <label class="bvh-cloud-field">每日备份保留<input data-cloud-field="backupRetentionDays" type="text" inputmode="numeric" value="${esc(d.backupRetentionDays)}" aria-describedby="bvh-cloud-retention-help"><span class="bvh-cloud-unit">天</span></label>
                    <div class="bvh-cloud-presets">${[7, 14, 30].map(days => `<button type="button" data-cloud-days="${days}" aria-pressed="${Number(d.backupRetentionDays) === days}">${days} 天</button>`).join('')}</div>
                    <p class="bvh-help" id="bvh-cloud-retention-help">默认保留 7 天，可改为任意正整数。缩短天数会清理超期备份；删除标记另保留 30 天，两者互不影响。</p><p class="bvh-help">没有可靠条件写入的 WebDAV 也可同步；多设备同时上传时仍可能相互覆盖，请避免同时手动同步。</p></section></div>
                <section class="bvh-section bvh-cloud-backups"><div class="bvh-cloud-heading"><div><div class="bvh-section-heading"><span>03</span><h2>日期备份</h2></div><p class="bvh-help">按 UTC 日期创建。恢复会影响所有设备，恢复前自动备份当前记录。</p><p class="bvh-help" data-cloud-backup-status role="status"></p></div><button data-action="cloud-reload">刷新列表</button></div><div data-cloud-choice hidden></div><div data-cloud-backups class="bvh-cloud-list">打开此模块后可加载备份列表。</div></section></div>`;
        }
        cloudPath(config) {
            const client = new WebDavClient(config);
            return `/${[...client.segments, 'bilibili-history'].join('/')}/`;
        }
        updateCloudStatus(status) {
            if (this.disposed) return;
            if (status.config && this.cloudSaved && !this.cloudDirty
                && status.config.url === this.cloudSaved.url
                && (status.config.directory || '') === (this.cloudSaved.directory || '')) {
                this.cloudSaved = { ...status.config }; this.cloudDraft = { ...status.config };
                const input = this.q('[data-cloud-field="backupRetentionDays"]'); if (input) input.value = status.config.backupRetentionDays;
                this.root.querySelectorAll('[data-cloud-days]').forEach(button => button.setAttribute('aria-pressed',
                    Number(button.dataset.cloudDays) === status.config.backupRetentionDays));
            }
            const text = this.q('[data-cloud-status]'); if (text) text.textContent = status.message || '等待下次同步';
            const last = this.q('[data-cloud-last]'); if (last && status.lastSuccess) last.textContent = `最近成功：${new Date(status.lastSuccess).toLocaleString('zh-CN')}`;
            const backup = this.q('[data-cloud-backup-status]'); if (backup) backup.textContent = status.backupError
                ? `备份或维护失败：${status.backupError}` : status.lastBackupCheck
                    ? `最近备份检查：${new Date(status.lastBackupCheck).toLocaleString('zh-CN')}` : '尚无备份检查结果';
            this.updateCloudChoice();
        }
        updateCloudChoice() {
            const target = this.q('[data-cloud-choice]'); if (!target) return;
            const pending = WebDavSync._status.state?.pendingChoice;
            target.hidden = !pending;
            if (!pending) { target.replaceChildren(); delete target.dataset.snapshotId; return; }
            if (target.dataset.snapshotId === pending.snapshotId) return;
            target.dataset.snapshotId = pending.snapshotId;
            const differentBatch = pending.reason === 'different-batch';
            target.innerHTML = `<div class="bvh-cloud-choice"><strong>${differentBatch ? '当前记录与此 WebDAV 目录属于不同批次' : '长期未同步 WebDAV，需要选择记录来源'}</strong><p>${differentBatch ? '连接新目录前，请选择保留哪边的完整记录。' : '云端已清理过旧删除信息。'}选择前会分别备份本地与云端，未选择时不会自动合并或覆盖。</p><div><button class="bvh-cloud-source" data-action="cloud-choose-cloud"><strong>使用云端记录</strong><small>以云端为准，当前设备的独有记录会退出历史。</small></button><button class="bvh-cloud-source" data-action="cloud-choose-local"><strong>使用本地记录</strong><small>以当前设备为准，所有设备将采用新历史。</small></button></div></div>`;
        }
        async loadCloudBackups() {
            const target = this.q('[data-cloud-backups]'); if (!target || !this.cloudSaved?.url) {
                if (target) target.textContent = '保存 WebDAV 配置后，可在这里查看日期备份。'; return { count: 0 };
            }
            target.textContent = '正在读取备份目录…';
            try {
                const list = await WebDavSync.backups();
                if (this.disposed || this.tab !== 'cloud') return { cancelled: true };
                const esc = Utils.escapeHTML;
                target.innerHTML = list.length ? list.map(item => {
                    const daily = item.name.startsWith('daily-'), kind = daily ? '每日备份' : item.name.startsWith('before-restore') ? '恢复前' : item.name.includes('resync-local') ? '本地来源' : '云端来源';
                    const stamp = item.name.match(/-(\d{8})T/);
                    const date = daily ? item.name.slice(6, 16)
                        : stamp ? `${stamp[1].slice(0, 4)}-${stamp[1].slice(4, 6)}-${stamp[1].slice(6)}` : '日期未知';
                    return `<div class="bvh-cloud-backup"><div><strong>${esc(kind)}</strong><span>UTC ${esc(date)}</span><small>${item.modifiedAt ? new Date(item.modifiedAt).toLocaleString('zh-CN') : '实际时间未知'} · ${item.bytes ? (item.bytes / 1048576).toFixed(1) + ' MB' : '大小未知'}</small></div><button data-cloud-backup="${esc(item.name)}">查看并恢复</button></div>`;
                }).join('') : '<div class="bvh-empty-inline">暂无日期备份。首次成功同步后会创建当天备份。</div>';
                return { count: list.length };
            } catch (error) {
                if (!this.disposed) target.textContent = `备份列表读取失败：${error.message}`;
                return { error: error.message };
            }
        }
        renderTagStyleSettings() {
            const d = this.draft, esc = Utils.escapeHTML;
            const number = (key, label) => `<label class="bvh-number-field">${label}<div><input data-setting="${key}" type="number" min="${TAG_STYLE_RANGES[key][0]}" max="${TAG_STYLE_RANGES[key][1]}" step="1" value="${esc(d[key])}" aria-describedby="bvh-error-${key}"><span>px</span></div><small class="bvh-field-error" id="bvh-error-${key}"></small></label>`;
            const scope = (prefix, label) => `<fieldset class="bvh-tag-dimensions"><legend>${label}</legend><div class="bvh-setting-row"><label for="bvh-${prefix}-style">外观</label><select id="bvh-${prefix}-style" data-setting="${prefix}Style">${[['label', '经典标签'], ['ring', '圆环进度']].map(([value, text]) => `<option value="${value}" ${d[`${prefix}Style`] === value ? 'selected' : ''}>${text}</option>`).join('')}</select></div><div class="bvh-tag-size-fields">${number(`${prefix}FontSize`, '字号')}${number(`${prefix}Radius`, '圆角')}${number(`${prefix}Padding`, '左右留白')}${number(`${prefix}RingSize`, '圆环直径')}</div><div class="bvh-setting-row"><label for="bvh-${prefix}-mode">显示内容</label><select id="bvh-${prefix}-mode" data-setting="${prefix}LabelMode">${[['full', '完整 · 已观看80%'], ['compact', '精简 · 80% / 访']].map(([value, text]) => `<option value="${value}" ${d[`${prefix}LabelMode`] === value ? 'selected' : ''}>${text}</option>`).join('')}</select></div></fieldset>`;
            return `<section class="bvh-section"><div class="bvh-section-heading"><span>04</span><h2>颜色与尺寸</h2></div><p class="bvh-help">封面与合集分别调整大小，四种状态共用配色。</p><div class="bvh-tag-colors"><div class="bvh-color-heading"><span>记录状态</span><span>背景</span><span>文字</span></div>${[['Visited', '已访问'], ['Low', '低进度'], ['Mid', '中进度'], ['High', '高进度']].map(([state, label]) => `<div class="bvh-color-row"><span>${label}</span>${[['Bg', '背景'], ['Text', '文字']].map(([suffix, name]) => `<input type="color" data-setting="tag${state}${suffix}" value="${esc(d[`tag${state}${suffix}`])}" aria-label="${label}${name}颜色">`).join('')}</div>`).join('')}</div>${scope('cover', '视频封面')}${scope('episode', '合集列表')}<p class="bvh-help">圆环底色和文字随系统深浅色模式切换，背景色用作进度环颜色；圆环直径可单独调整，小封面最多 36px，合集网格最多 27px。圆角、留白和显示内容仅影响经典标签。圆环替代封面底部进度条。无进度记录仍显示文字。小封面略微缩小，合集网格始终精简显示；多 P 汇总保留“已记录 多P”。</p><button class="bvh-style-reset" data-action="style-defaults">恢复标签样式默认值</button></section>`;
        }
        renderFloatingSettings() {
            const d = this.draft, esc = Utils.escapeHTML;
            const field = (key, label, options) => `<div class="bvh-setting-row"><label for="bvh-${key}">${label}</label><div><select id="bvh-${key}" data-setting="${key}" aria-describedby="bvh-error-${key}">${options.map(([value, text]) => `<option value="${value}" ${d[key] === value ? 'selected' : ''}>${text}</option>`).join('')}</select><small class="bvh-field-error" id="bvh-error-${key}"></small></div></div>`;
            return `<details class="bvh-settings-details bvh-floating-settings"><summary>悬浮入口外观</summary><p class="bvh-help">左下角的小入口，按你的习惯呈现。</p>
                ${field('floatingTheme', '明暗主题', [['light', '浅色 · 暖白'], ['dark', '深色 · 石墨']])}
                <div class="bvh-setting-row"><label for="bvh-floatingAccentColor">强调色<small>用于图标与进度线。</small></label><div class="bvh-floating-color"><input type="color" data-setting="floatingAccentColor" value="${esc(d.floatingAccentColor)}" aria-label="选择悬浮入口强调色"><input id="bvh-floatingAccentColor" data-setting="floatingAccentColor" value="${esc(d.floatingAccentColor)}" maxlength="7" spellcheck="false" aria-describedby="bvh-error-floatingAccentColor"><small class="bvh-field-error" id="bvh-error-floatingAccentColor"></small></div></div>
                <div class="bvh-setting-row"><label for="bvh-floatingSize">入口大小<small>按比例调整文字与留白。</small></label><div><div class="bvh-opacity"><input type="range" data-setting="floatingSize" min="80" max="160" value="${esc(d.floatingSize)}" aria-label="悬浮入口大小滑块"><input id="bvh-floatingSize" type="number" data-setting="floatingSize" min="80" max="160" step="1" value="${esc(d.floatingSize)}" aria-describedby="bvh-error-floatingSize"><span>%</span></div><small class="bvh-field-error" id="bvh-error-floatingSize"></small></div></div>
                <div class="bvh-setting-row"><label for="bvh-floatingOpacity">背景不透明度<small>文字始终保持清晰。</small></label><div><div class="bvh-opacity"><input type="range" data-setting="floatingOpacity" min="60" max="100" value="${esc(d.floatingOpacity)}" aria-label="悬浮背景不透明度滑块"><input id="bvh-floatingOpacity" type="number" data-setting="floatingOpacity" min="60" max="100" step="1" value="${esc(d.floatingOpacity)}" aria-describedby="bvh-error-floatingOpacity"><span>%</span></div><small class="bvh-field-error" id="bvh-error-floatingOpacity"></small></div></div>
                ${field('floatingMode', '信息模式', [['compact', '简洁 · 胶囊'], ['detailed', '详细 · 小卡片']])}
                <div class="bvh-setting-row"><label for="bvh-floatingEdgeHide">贴边隐藏<small>默认关闭。拖到左侧或右侧边缘后收起，鼠标移入或键盘聚焦时展开。</small></label><input class="bvh-switch" id="bvh-floatingEdgeHide" data-setting="floatingEdgeHide" type="checkbox" ${d.floatingEdgeHide ? 'checked' : ''}></div>
                <div class="bvh-setting-row"><label for="bvh-floatingEdgeWidth">收起后露出宽度<small>默认 12px，左右贴边均生效。被浏览器滚动条遮挡时可调大，最多露出入口本身的宽度。</small></label><div><div class="bvh-opacity"><input type="range" data-setting="floatingEdgeWidth" min="8" max="64" step="1" value="${esc(d.floatingEdgeWidth)}" aria-label="收起后露出宽度滑块"><input id="bvh-floatingEdgeWidth" type="number" data-setting="floatingEdgeWidth" min="8" max="64" step="1" value="${esc(d.floatingEdgeWidth)}" aria-describedby="bvh-error-floatingEdgeWidth"><span>px</span></div><small class="bvh-field-error" id="bvh-error-floatingEdgeWidth"></small></div></div>
                <div class="bvh-floating-samples" aria-label="悬浮入口外观预览"><div><span class="bvh-help">视频页 · 示例</span><div class="bvh-floating-preview" data-floating-preview="video"></div></div><div><span class="bvh-help">其他页面</span><div class="bvh-floating-preview" data-floating-preview="quick"></div></div></div>
                <p class="bvh-help">预览不会改变页面入口，保存后生效。实际入口可拖拽移动。</p><button data-action="floating-defaults">恢复悬浮外观默认</button></details>`;
        }
        organizeSettings() {
            const groups = this.q('.bvh-setting-groups');
            const [common, marks, placement, appearance, diagnostics] = [...groups.children];
            const heading = (section, index, title) => {
                section.querySelector('.bvh-section-heading>span').textContent = index;
                section.querySelector('h2').textContent = title;
            };
            const disclosure = (title, nodes) => {
                const details = document.createElement('details'); details.className = 'bvh-settings-details';
                const summary = document.createElement('summary'); summary.textContent = title;
                details.append(summary, ...nodes); return details;
            };
            heading(common, '01', '常用设置');
            common.append(...[...marks.children].slice(1)); marks.remove();
            const floating = document.createElement('section'); floating.className = 'bvh-section';
            floating.innerHTML = this.renderFloatingSettings();
            const disclosureContent = floating.firstElementChild;
            disclosureContent.querySelector('summary').remove();
            const controls = document.createElement('div'); controls.className = 'bvh-floating-settings';
            controls.append(...disclosureContent.childNodes); floating.replaceChildren(controls);
            controls.insertAdjacentHTML('afterbegin', '<div class="bvh-section-heading"><h2>悬浮入口</h2></div>');
            controls.querySelector('.bvh-help').after(common.querySelector('[data-setting="floatingButtonVisibility"]').closest('.bvh-setting-row'));
            common.after(floating);
            heading(appearance, '02', '标签外观');
            appearance.querySelectorAll('.bvh-tag-dimensions').forEach((fieldset, index) => {
                const title = fieldset.querySelector('legend').textContent;
                fieldset.querySelector('legend').remove(); fieldset.setAttribute('aria-label', title);
                const section = disclosure(title, []); section.classList.add('bvh-scope-settings'); section.open = index === 0;
                fieldset.before(section); section.append(fieldset);
            });
            const colors = appearance.querySelector('.bvh-tag-colors');
            const palette = disclosure('状态配色', [colors]);
            const position = disclosure('位置、透明度与进度分界', [...placement.children].slice(1));
            placement.remove();
            const note = appearance.querySelector('.bvh-style-reset').previousElementSibling;
            note.textContent = '圆环随系统切换深浅底色；小封面最多 36px，合集网格最多 27px。无进度与多 P 汇总保留文字。';
            appearance.insertBefore(palette, note);
            appearance.insertBefore(position, note);
            const diagnosticDetails = disclosure('诊断与维护', [...diagnostics.children].slice(1));
            diagnostics.replaceChildren(diagnosticDetails);
            diagnostics.classList.add('bvh-diagnostics');
            diagnosticDetails.open = true;
            for (const [group, section] of [['common', common], ['floating', floating], ['marks', appearance], ['maintenance', diagnostics]]) {
                section.dataset.settingsGroup = group; section.id = `bvh-settings-${group}`;
            }
            const floatPreview = document.createElement('aside'); floatPreview.className = 'bvh-floating-preview-panel';
            floatPreview.innerHTML = '<div class="bvh-eyebrow">效果预览</div><h2>左下角入口</h2><p class="bvh-help">修改外观，即时查看两种页面的效果。</p>';
            floatPreview.append(controls.querySelector('.bvh-floating-samples'));
            groups.parentElement.append(floatPreview);
            this.q('.bvh-settings-nav')?.remove();
            const nav = document.createElement('nav'); nav.className = 'bvh-settings-nav'; nav.setAttribute('aria-label', '设置分类');
            nav.innerHTML = [['common', '常用设置'], ['floating', '悬浮入口'], ['marks', '观看标记'], ['maintenance', '维护']].map(([key, title]) => `<button type="button" data-settings-group="${key}" aria-controls="bvh-settings-${key}">${title}</button>`).join('');
            this.q('.bvh-content').before(nav);
            this.selectSettingsGroup(this.settingsGroup || 'common', false);
            this.syncStyleFields();
        }
        selectSettingsGroup(group, resetScroll = true) {
            this.settingsGroup = group;
            this.root.querySelectorAll('.bvh-setting-groups > [data-settings-group]').forEach(section => section.hidden = section.dataset.settingsGroup !== group);
            this.root.querySelectorAll('.bvh-settings-nav button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.settingsGroup === group)));
            this.q('.bvh-settings-layout').dataset.group = group;
            this.q('.bvh-preview-panel').hidden = group !== 'marks';
            this.q('.bvh-floating-preview-panel').hidden = group !== 'floating';
            if (resetScroll) this.q('.bvh-content').scrollTop = 0;
        }
        syncStyleFields() {
            for (const scope of ['cover', 'episode']) {
                const ring = this.draft[`${scope}Style`] === 'ring';
                for (const suffix of ['Radius', 'Padding', 'RingSize']) {
                    const input = this.q(`[data-setting="${scope}${suffix}"]`);
                    input.closest('label').hidden = suffix === 'RingSize' ? !ring : ring;
                }
                this.q(`[data-setting="${scope}LabelMode"]`).closest('.bvh-setting-row').hidden = ring;
            }
        }
        renderSettings() {
            const d = this.draft, esc = Utils.escapeHTML;
            const toggle = (key, label, note) => `<div class="bvh-setting-row"><label for="bvh-setting-${key}">${label}<small>${note}</small></label><input class="bvh-switch" id="bvh-setting-${key}" data-setting="${key}" type="checkbox" ${d[key] ? 'checked' : ''}></div>`;
            const threshold = (key, label) => `<label class="bvh-number-field">${label}<div><input id="bvh-setting-${key}" data-setting="${key}" type="number" min="1" max="99" value="${esc(d[key])}" aria-describedby="bvh-error-${key}"><span>%</span></div><small class="bvh-field-error" id="bvh-error-${key}"></small></label>`;
            this.q('[data-pane="settings"]').innerHTML = `<div class="bvh-settings-layout"><div class="bvh-setting-groups">
                <section class="bvh-section"><div class="bvh-section-heading"><span>01</span><h2>播放与提示</h2></div><div class="bvh-setting-row"><label for="bvh-setting-resumeMode">续播方式<small>默认提示。自动续播仅恢复当前分 P，并保持播放器的播放或暂停状态。</small></label><div><select id="bvh-setting-resumeMode" data-setting="resumeMode" aria-describedby="bvh-error-resumeMode">${[['off', '关闭'], ['prompt', '提示续播'], ['auto', '自动续播']].map(([value, text]) => `<option value="${value}" ${d.resumeMode === value ? 'selected' : ''}>${text}</option>`).join('')}</select><small class="bvh-field-error" id="bvh-error-resumeMode"></small></div></div><div class="bvh-setting-row"><label for="bvh-setting-floatingButtonVisibility">悬浮入口<small>选择在哪些页面显示快捷入口。</small></label><select id="bvh-setting-floatingButtonVisibility" data-setting="floatingButtonVisibility">${[['show-all', '所有页面显示'], ['hide-video', '仅非视频页显示'], ['hide-non-video', '仅视频页显示'], ['hide-all', '全部隐藏']].map(([value, text]) => `<option value="${value}" ${d.floatingButtonVisibility === value ? 'selected' : ''}>${text}</option>`).join('')}</select></div></section>
                <section class="bvh-section"><div class="bvh-section-heading"><span>02</span><h2>页面标记</h2></div>${toggle('showProgressBar', '观看进度条', '在视频封面上显示已观看的进度。')}${toggle('showVisitedTag', '已访问标签', '标记打开过、但还未开始观看的视频。')}${toggle('showMultiPageHistory', '多 P 悬停详情', '默认关闭。悬停显示分 P 记录；收藏夹、历史记录等悬浮菜单内优先在侧边显示，空间不足时在列表内展开。')}</section>
                <section class="bvh-section"><div class="bvh-section-heading"><span>03</span><h2>标签样式</h2></div><fieldset class="bvh-position"><legend>标签位置</legend><div>${[['top-left', '左上'], ['top-right', '右上'], ['bottom-left', '左下'], ['bottom-right', '右下']].map(([value, label]) => `<label><input type="radio" name="bvh-position" data-setting="tagPosition" value="${value}" ${d.tagPosition === value ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset><div class="bvh-setting-row"><label for="bvh-opacity-number">标签透明度<small>数值越高，标签越清晰。</small></label><div class="bvh-opacity"><input aria-label="标签透明度滑块" type="range" data-setting="tagOpacity" min="40" max="100" value="${d.tagOpacity}"><input id="bvh-opacity-number" type="number" data-setting="tagOpacity" min="40" max="100" value="${d.tagOpacity}"><span>%</span></div></div><div class="bvh-thresholds">${threshold('lowThreshold', '低进度分界')}${threshold('highThreshold', '高进度分界')}</div><p class="bvh-help">低于低分界为低进度；超过高分界为高进度。</p></section>
                ${this.renderTagStyleSettings()}
                <section class="bvh-section"><div class="bvh-section-heading"><span>05</span><h2>诊断与维护</h2></div>${toggle('debug', '调试日志', '需要排查问题时开启。导入失败诊断会自动保留，无需开启此开关。')}<div class="bvh-maintenance-links"><button data-action="download-log">下载日志</button><button data-action="download-import-diagnostic">下载导入诊断</button><button data-action="clear-log">清空日志</button><button data-action="reset-position">恢复悬浮位置</button>${this.options.currentKey && StorageManager.getRecord(this.options.currentKey)?.currentTime ? '<button data-action="jump">跳转到已记录进度</button>' : ''}</div><details class="bvh-storage-tools"><summary>存储维护</summary><p class="bvh-help">以下离线操作需要先关闭其他所有运行本脚本的页面。</p><button data-action="staging-info">检查暂存数据</button><button data-action="cleanup-staging">离线清理暂存数据</button><button data-action="legacy-snapshot">生成旧版兼容快照</button><p data-storage-info role="status"></p></details></section>
                </div><aside class="bvh-preview-panel"><div class="bvh-eyebrow">LIVE PREVIEW</div><h2>标记效果预览</h2><p>调整左侧选项，即时查看效果。</p><div class="bvh-preview-cover"><div class="bvh-preview-art">${workbenchIcon('mark')}<span>每一段观看，都有迹可循。</span><small>WATCH · PAUSE · CONTINUE</small></div><div data-preview-tag></div><div data-preview-bar></div><span class="bvh-preview-duration">12:48</span></div><h3>下一次，从这里继续</h3><p class="bvh-preview-caption">演示画幅 · 仅用于样式预览</p><div class="bvh-preview-states" aria-label="预览记录类型">${[['visited', '已访问'], ['low', '低进度'], ['mid', '中进度'], ['high', '高进度'], ['multi', '多 P']].map(([v, l]) => `<button data-preview="${v}" aria-pressed="${v === this.previewState}">${l}</button>`).join('')}</div><div class="bvh-preview-playlist"><span class="bvh-help">合集列表</span><div class="bvh-preview-episode-row"><span>01 · 下一段旅程</span><span data-preview-episode></span><span class="bvh-preview-episode-duration">12:48</span></div><div class="bvh-preview-grid-row"><span class="bvh-help">网格分 P</span><div class="bvh-preview-grid-cell">01<span data-preview-grid></span></div></div></div><div class="bvh-preview-note"><span class="bvh-dot"></span>预览不会修改实际记录<br><small>保存设置后，页面上的标记才会更新。</small></div></aside></div>`;
            this.organizeSettings();
            this.renderPreview();
        }
        renderPreview() {
            this.syncStyleFields();
            for (const el of this.root.querySelectorAll('[data-floating-preview]')) {
                const video = el.dataset.floatingPreview === 'video';
                FloatingEntry.render(el, video ? { status: '已观看', currentTime: '07:04', percent: '55%', savedAt: '2026-09-25 14:32' } : null, '', this.draft);
                el.removeAttribute('title');
            }
            const d = this.draft, state = this.previewState, p = { low: 15, mid: 55, high: 95, multi: 55 }[state];
            const tag = this.q('[data-preview-tag]'), bar = this.q('[data-preview-bar]');
            const record = { status: state === 'visited' ? RECORD_STATUS.VISITED : RECORD_STATUS.WATCHED, percent: p ? `${p}%` : '' };
            const colorState = state === 'multi' ? 'Mid' : TagStyle.state(record, d);
            tag.className = `bvh-preview-tag bvh-tag-${colorState.toLowerCase()}`;
            tag.textContent = state === 'multi' ? '已记录 多P' : TagStyle.text(record, 'cover', false, d);
            tag.style.cssText = `${d.tagPosition.includes('top') ? 'top' : 'bottom'}:12px;${d.tagPosition.includes('left') ? 'left' : 'right'}:12px`;
            TagStyle.apply(tag, 'cover', d);
            tag.hidden = state === 'visited' && !d.showVisitedTag;
            for (const compact of [false, true]) {
                const episode = this.q(compact ? '[data-preview-grid]' : '[data-preview-episode]');
                episode.className = `bvh-episode-tag bvh-tag-${TagStyle.state(record, d).toLowerCase()}${compact ? ' bvh-episode-tag-grid' : ''}`;
                episode.textContent = TagStyle.text(record, 'episode', compact, d);
                TagStyle.apply(episode, 'episode', d);
                episode.hidden = tag.hidden;
            }
            bar.className = 'bvh-preview-bar'; bar.style.width = `${p || 0}%`; bar.hidden = !d.showProgressBar || state === 'visited' || state === 'multi' || tag.classList.contains('bvh-tag-ring');
            this.root.querySelectorAll('[data-preview]').forEach(el => el.setAttribute('aria-pressed', el.dataset.preview === state));
        }
        historyShell() {
            this.q('[data-pane="history"]').innerHTML = `<div class="bvh-search-row"><label class="bvh-search">${workbenchIcon('history')}<input data-query aria-label="搜索标题或视频编号" placeholder="搜索视频标题、BV / AV 编号…"></label><button data-action="clear-query">清除</button></div><div class="bvh-history-tools"><label>状态 <select data-filter="status"><option value="all">全部记录</option><option>已观看</option><option>已访问</option></select></label><label>排序 <select data-filter="sort"><option value="savedAt-desc">最近保存优先</option><option value="savedAt-asc">最早保存优先</option><option value="percent-desc">进度从高到低</option><option value="percent-asc">进度从低到高</option><option value="title-asc">标题顺序</option></select></label><div class="bvh-tool-spacer"></div><button data-action="import">导入</button><button data-action="export">导出 JSON</button><button data-action="export-csv">导出 CSV</button></div><div class="bvh-selection-bar"><span data-selection-info>选择记录后可批量操作</span><button data-action="clear-selection">取消选择</button><button class="danger" data-action="delete-selected" disabled>删除选中</button></div><div data-results aria-live="polite"></div><details class="bvh-retention"><summary>数据维护 · 清理久远记录</summary><div><label>保留最近 <input data-retention-value type="number" min="1" step="1" value="6" aria-label="保留数量"></label><select data-retention-unit aria-label="保留时间单位"><option value="months">个月</option><option value="days">天</option><option value="years">年</option></select><button class="danger" data-action="retention">检查清理范围</button></div><p>清理全部历史中的过期记录，不受搜索、筛选或勾选范围影响；确认前会显示截止时间和记录数量。</p></details>`;
        }
        async refresh({ background = false } = {}) {
            if (this.tab === 'settings' || this.disposed) return;
            if (this.tab === 'cloud') { this.updateCloudStatus(WebDavSync._status); this.loadCloudBackups(); return; }
            const generation = ++this.generation, tab = this.tab;
            const target = this.q(tab === 'history' ? '[data-results]' : '[data-pane="stats"]');
            const keepHistory = background && tab === 'history' && !!target.querySelector('.bvh-table-scroll');
            if (!keepHistory) target.innerHTML = '<div class="bvh-empty" role="status"><span class="bvh-loader"></span><h3>正在整理记录…</h3><p>你可以继续搜索、切换页签或关闭面板。</p></div>';
            try {
                const result = tab === 'history' ? await HistoryQueries.query(this.state, { cancelled: () => this.disposed || generation !== this.generation }) : await HistoryQueries.stats(this.state.range);
                if (this.disposed || generation !== this.generation || tab !== this.tab) return;
                if (tab === 'history') { this.filtered = result; this.renderHistory(); } else this.renderStats(result);
            } catch (error) {
                if (this.disposed || generation !== this.generation) return;
                if (keepHistory) { UIComponent.toast('历史记录更新失败，已保留当前列表：' + error.message, 'error'); return; }
                target.innerHTML = `<div class="bvh-empty"><h3>记录暂时无法加载</h3><p>${Utils.escapeHTML(error.message)}</p><button data-action="retry">重试</button></div>`;
            }
        }
        renderHistory({ resetScroll = false } = {}) {
            const rows = this.filtered || [], pages = Math.max(1, Math.ceil(rows.length / this.state.pageSize));
            this.state.page = Math.min(pages, Math.max(1, this.state.page));
            this.pageRows = rows.slice((this.state.page - 1) * this.state.pageSize, this.state.page * this.state.pageSize);
            const target = this.q('[data-results]'), content = this.q('.bvh-content'), contentTop = content.scrollTop;
            const focus = document.activeElement;
            if (rows.length) {
                if (!target.querySelector('.bvh-table-scroll')) target.innerHTML = '<div class="bvh-table-scroll"><table><thead><tr><th><input data-select-page type="checkbox" aria-label="选择当前页全部记录"></th><th>视频记录</th><th>观看进度</th><th>最近保存</th><th><span class="bvh-sr-only">操作</span></th></tr></thead><tbody></tbody></table></div>';
                const scroll = target.querySelector('.bvh-table-scroll'), body = scroll.querySelector('tbody');
                const oldTop = scroll.scrollTop, oldLeft = scroll.scrollLeft, top = scroll.getBoundingClientRect().top;
                const visibleTop = top + scroll.querySelector('thead').getBoundingClientRect().height;
                const visible = Array.from(body.children).find(row => row.getBoundingClientRect().bottom > visibleTop);
                const offset = visible ? visible.getBoundingClientRect().top - top : 0;
                const nodes = new Map(Array.from(body.children, row => [row.dataset.historyKey, row]));
                const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
                this.pageRows.forEach((item, index) => {
                    const { key, record } = item;
                    const row = nodes.get(key) || document.createElement('tr');
                    if (!row.dataset.historyKey) {
                        row.dataset.historyKey = key;
                        row.innerHTML = '<td><input type="checkbox" data-select></td><td class="bvh-title-cell"><a target="_blank" rel="noopener"></a><small><span data-record-key></span> <span class="bvh-status-badge"></span></small></td><td><span class="bvh-progress-number"></span><div class="bvh-row-progress"><i></i></div></td><td class="bvh-time-cell"></td><td><button class="bvh-text-danger" data-delete>删除</button></td>';
                    }
                    const checkbox = row.querySelector('[data-select]'), link = row.querySelector('a'), button = row.querySelector('[data-delete]');
                    checkbox.dataset.select = key; checkbox.checked = this.selected.has(key); checkbox.setAttribute('aria-label', `选择 ${record.title || key}`);
                    link.href = `https://www.bilibili.com/video/${key}`; link.title = record.title || ''; text(link, record.title || '未记录标题');
                    text(row.querySelector('[data-record-key]'), key); text(row.querySelector('.bvh-status-badge'), record.status || '');
                    text(row.querySelector('.bvh-progress-number'), record.percent || '—'); row.querySelector('.bvh-row-progress i').style.width = `${item.percent}%`;
                    text(row.querySelector('.bvh-time-cell'), record.savedAt || ''); button.dataset.delete = key; button.setAttribute('aria-label', `删除 ${record.title || key}`);
                    if (body.children[index] !== row) body.insertBefore(row, body.children[index] || null);
                    nodes.delete(key);
                });
                for (const row of nodes.values()) row.remove();
                // 排序变化时保持当前阅读行；勾选及后台更新也复用滚动容器和控件。
                if (!resetScroll && focus?.isConnected && target.contains(focus) && document.activeElement !== focus) focus.focus({ preventScroll: true });
                content.scrollTop = contentTop;
                scroll.scrollLeft = resetScroll ? 0 : oldLeft;
                if (resetScroll) scroll.scrollTop = 0;
                else if (visible?.isConnected) scroll.scrollTop += visible.getBoundingClientRect().top - scroll.getBoundingClientRect().top - offset;
                else scroll.scrollTop = oldTop;
            } else target.innerHTML = `<div class="bvh-empty">${workbenchIcon('history')}<h3>${StorageManager.getAllKeys().length ? '没有匹配的记录' : '你的观看记录，从下一次播放开始'}</h3><p>${StorageManager.getAllKeys().length ? '试试其他关键词，或清除当前筛选条件。' : '观看视频后会自动记录，也可以导入已有备份。'}</p><button data-action="${StorageManager.getAllKeys().length ? 'clear-query' : 'import'}">${StorageManager.getAllKeys().length ? '清除筛选' : '导入历史备份'}</button></div>`;
            this.q('[data-page-info]').textContent = `共 ${rows.length.toLocaleString()} 条 · ${this.state.page} / ${pages} 页`;
            this.q('[data-action="prev"]').disabled = this.state.page <= 1;
            this.q('[data-action="next"]').disabled = this.state.page >= pages;
            this.selectionState();
        }
        selectionState() {
            const count = (this.pageRows || []).filter(row => this.selected.has(row.key)).length;
            const all = this.q('[data-select-page]'); if (all) { all.checked = count > 0 && count === this.pageRows.length; all.indeterminate = count > 0 && count < this.pageRows.length; }
            this.q('[data-selection-info]').textContent = this.selected.size ? `已选择 ${this.selected.size} 条记录（保留跨页选择）` : '选择记录后可批量操作';
            this.q('[data-action="delete-selected"]').disabled = !this.selected.size || this.busy;
        }
        renderStats({ counts: c, days }) {
            const ratio = c.total ? Math.round(c.high / c.total * 100) : 0, max = Math.max(1, ...days.map(d => d.value));
            const distribution = (title, items) => `<section class="bvh-section bvh-chart-card"><h2>${title}</h2>${items.map(([label, value, color]) => `<div class="bvh-distribution"><div><span>${label}</span><strong>${value.toLocaleString()}</strong></div><div><i style="width:${c.total ? value / c.total * 100 : 0}%;background:${color}"></i></div></div>`).join('')}</section>`;
            this.q('[data-pane="stats"]').innerHTML = `<div class="bvh-stat-summary">${[['全部记录', c.total], ['已观看', c.watched], ['已访问', c.visited], ['近七天记录', c.recent7Days]].map(([l, n], i) => `<section class="${i === 0 ? 'featured' : ''}"><span>${l}</span><strong>${n.toLocaleString()}</strong><small>${i === 0 ? '视频与分 P 独立计数' : i === 3 ? '按最近保存时间' : '条记录'}</small></section>`).join('')}</div>${!c.total ? '<p class="bvh-empty-inline">还没有历史记录。开始观看后，这里会展示你的记录概况。</p>' : ''}<div class="bvh-stats-grid"><section class="bvh-section bvh-chart-card"><h2>高进度占比</h2><div class="bvh-donut"><svg viewBox="0 0 160 160" role="img" aria-label="高进度占比 ${ratio}%"><circle cx="80" cy="80" r="61" fill="none" stroke="#E8EDEB" stroke-width="12"/><circle cx="80" cy="80" r="61" fill="none" stroke="#23734E" stroke-width="12" pathLength="100" stroke-dasharray="${ratio} 100" transform="rotate(-90 80 80)"/><text x="80" y="85" text-anchor="middle" fill="#20262E" font-size="30" font-weight="600">${ratio}%</text><text x="80" y="105" text-anchor="middle" fill="#626D78" font-size="10">${c.high} / ${c.total} 条</text></svg></div><p class="bvh-help">进度超过 ${CONFIG.highThreshold}% 的记录 ÷ 全部记录</p></section>${distribution('记录状态', [['已观看', c.watched, '#007EAD'], ['已访问', c.visited, '#A1ADB4']])}${distribution('观看进度分布', [['低进度', c.low, '#93611A'], ['中进度', c.mid, '#007EAD'], ['高进度', c.high, '#23734E']])}</div><section class="bvh-section bvh-trend"><div class="bvh-trend-heading"><div><h2>近期记录趋势</h2><p>最近 ${this.state.range} 天 · 按最近保存时间统计</p></div><div class="bvh-range-buttons">${[7, 30, 90].map(n => `<button data-range="${n}" aria-pressed="${n === this.state.range}">${n} 天</button>`).join('')}</div></div><div class="bvh-chart-scroll"><svg viewBox="0 0 720 180" role="img" aria-label="近 ${days.length} 天记录趋势，最多每天 ${max} 条"><path d="M16 140H704M16 80H704M16 20H704" stroke="#DFE4E8" stroke-dasharray="3 5"/>${days.map((d, i) => { const width = 680 / days.length, height = d.value / max * 110; return `<g><rect x="${20 + i * width}" y="${140 - height}" width="${Math.max(2, width - 3)}" height="${height}" rx="2" fill="#007EAD"><title>${d.date}：${d.value} 条</title></rect>${i === 0 || i === days.length - 1 || i % Math.ceil(days.length / 6) === 0 ? `<text x="${20 + i * width}" y="165" fill="#626D78" font-size="10">${d.date}</text>` : ''}</g>`; }).join('')}</svg></div><details><summary>查看每日数值</summary><div class="bvh-daily-values">${days.map(d => `<span>${d.date}<strong>${d.value} 条</strong></span>`).join('')}</div></details></section>`;
        }
        input(event) {
            const el = event.target;
            if (el.dataset.cloudField && this.cloudDraft) {
                if (el.type !== 'radio' || el.checked) this.cloudDraft[el.dataset.cloudField] = el.value;
                if (el.dataset.cloudField === 'url' || el.dataset.cloudField === 'directory') {
                    let path = '/bilibili-history/';
                    try { if (this.cloudDraft.url) path = this.cloudPath(this.cloudDraft); }
                    catch { path = '请检查地址或保存目录'; }
                    const preview = this.q('[data-cloud-path]'); if (preview) preview.textContent = path;
                    const test = this.q('[data-action="cloud-test"]'); if (test) test.disabled = !this.cloudDraft.url;
                }
                if (el.dataset.cloudField === 'backupRetentionDays') this.root.querySelectorAll('[data-cloud-days]')
                    .forEach(button => button.setAttribute('aria-pressed', Number(button.dataset.cloudDays) === Number(el.value)));
                this.renderFooter(); return;
            }
            if (el.matches('[data-query]')) { this.state.query = el.value; this.state.page = 1; clearTimeout(this.searchTimer); this.generation++; this.searchTimer = setTimeout(() => this.refresh(), 180); }
            if (el.dataset.setting) {
                const key = el.dataset.setting, value = el.type === 'checkbox' ? el.checked : el.value;
                // input 已更新草稿时，失焦触发的 change 不再重建页脚，避免吞掉保存点击。
                if (this.draft[key] === value) return;
                this.draft[key] = value;
                if (['tagOpacity', 'floatingOpacity', 'floatingSize', 'floatingAccentColor', 'floatingEdgeWidth'].includes(key)) this.root.querySelectorAll(`[data-setting="${key}"]`).forEach(other => { if (other !== el) other.value = el.value; });
                this.renderPreview(); this.renderFooter();
            }
        }
        change(event) {
            const el = event.target;
            if (el.dataset.cloudField) this.input(event);
            if (el.dataset.setting) this.input(event);
            if (el.dataset.filter) { this.state[el.dataset.filter] = el.value; this.state.page = 1; this.refresh(); }
            if (el.hasAttribute('data-page-size')) { this.state.pageSize = Number(el.value); this.state.page = 1; if (this.filtered) this.renderHistory({ resetScroll: true }); }
            if (el.dataset.select) { el.checked ? this.selected.add(el.dataset.select) : this.selected.delete(el.dataset.select); this.selectionState(); }
            if (el.hasAttribute('data-select-page')) { for (const row of this.pageRows) el.checked ? this.selected.add(row.key) : this.selected.delete(row.key); this.renderHistory(); }
        }
        async click(event) {
            const button = event.target.closest('button');
            if (event.target === this.root || button?.hasAttribute('data-close')) { await this.requestClose(); return; }
            if (!button) return;
            if (button.dataset.settingsGroup) { this.selectSettingsGroup(button.dataset.settingsGroup); return; }
            if (button.dataset.tab) { this.tab = button.dataset.tab; this.generation++; this.renderTab(); return; }
            if (button.dataset.cloudDays) {
                this.cloudDraft.backupRetentionDays = button.dataset.cloudDays;
                this.q('[data-cloud-field="backupRetentionDays"]').value = button.dataset.cloudDays;
                this.root.querySelectorAll('[data-cloud-days]').forEach(el => el.setAttribute('aria-pressed', el === button));
                this.renderFooter(); return;
            }
            if (button.dataset.cloudBackup) { await this.restoreCloudBackup(button.dataset.cloudBackup); return; }
            if (button.dataset.preview) { this.previewState = button.dataset.preview; this.renderPreview(); return; }
            if (button.dataset.range) { this.state.range = Number(button.dataset.range); this.refresh(); return; }
            if (button.dataset.delete) { await this.deleteKeys([button.dataset.delete]); return; }
            const action = button.dataset.action;
            if (action?.startsWith('cloud-')) { await this.cloudAction(action); return; }
            try {
                if (action === 'save') await this.save();
                if (action === 'defaults') { this.draft = { ...DEFAULT_CONFIG }; this.renderSettings(); this.renderFooter(); }
                if (action === 'style-defaults') {
                    for (const key of [...Object.keys(TAG_STYLE_DEFAULTS), 'tagPosition', 'tagOpacity']) this.draft[key] = DEFAULT_CONFIG[key];
                    this.renderSettings(); this.renderFooter();
                }
                if (action === 'floating-defaults') {
                    Object.assign(this.draft, FLOATING_STYLE_DEFAULTS);
                    for (const [key, value] of Object.entries(FLOATING_STYLE_DEFAULTS)) this.root.querySelectorAll(`[data-setting="${key}"]`).forEach(input => { if (input.type === 'checkbox') input.checked = value; else input.value = value; input.removeAttribute('aria-invalid'); });
                    this.q('.bvh-floating-settings').querySelectorAll('.bvh-field-error').forEach(el => el.textContent = '');
                    this.renderPreview(); this.renderFooter();
                }
                if (action === 'retry') this.refresh();
                if ((action === 'prev' || action === 'next') && this.filtered) { this.state.page += action === 'prev' ? -1 : 1; this.renderHistory({ resetScroll: true }); }
                if (action === 'clear-selection') { this.selected.clear(); this.renderHistory(); }
                if (action === 'clear-query') { this.state.query = ''; this.state.status = 'all'; this.q('[data-query]').value = ''; this.q('[data-filter="status"]').value = 'all'; this.state.page = 1; this.refresh(); }
                if (action === 'delete-selected') await this.deleteKeys([...this.selected]);
                if (action === 'retention') await this.retention();
                if (action === 'export') await this.export();
                if (action === 'export-csv') await this.export('csv');
                if (action === 'import') this.import();
                if (action === 'download-log') await Utils.downloadDebugLog();
                if (action === 'download-import-diagnostic') await ImportDiagnostics.download();
                if (action === 'clear-log') { await Utils.clearDebugLogs(); UIComponent.toast('日志已清空', 'success'); }
                if (action === 'reset-position') { FloatingEntry.resetPosition(); UIComponent.toast('悬浮位置已恢复', 'success'); }
                if (action === 'jump') {
                    if (EpisodeResolver.getCurrentKey() === this.options.currentKey) UIComponent.jumpToProgress(StorageManager.getRecord(this.options.currentKey));
                    else UIComponent.toast('视频已切换，请重新打开当前视频的管理面板', 'info');
                }
                if (action === 'staging-info') { const info = await StorageManager._store.stagingInfo(); this.q('[data-storage-info]').textContent = `未提交暂存块 ${info.count} 个，占用约 ${(info.bytes / 1024).toFixed(1)} KB；不会参与历史查询。`; }
                if (action === 'cleanup-staging' || action === 'legacy-snapshot') {
                    const choice = await WorkbenchLayers.confirm('确认所有其他写入页面已关闭', action === 'cleanup-staging' ? '只清理未提交的暂存块。请先关闭其他运行本脚本的页面，避免中断正在提交的记录。' : '将当前完整记录写成旧版可读快照。请先关闭其他运行本脚本的页面，并保存一份导出备份。', [{ value: 'cancel', label: '取消' }, { value: 'confirm', label: '已关闭其他页面，继续', primary: true }]);
                    if (choice === 'confirm') { await StorageManager._enqueue(async () => { if (action === 'cleanup-staging') await StorageManager._store.cleanupStaging({ writersStopped: true }); else await StorageManager.createLegacySnapshot({ writersStopped: true }); }); UIComponent.toast('离线维护完成', 'success'); }
                }
            } catch (error) { UIComponent.toast(error.message || '操作失败，请重试', 'error', 5000); }
        }
        async cloudAction(action) {
            if (this.cloudBusy) return;
            if (action === 'cloud-password') {
                const input = this.q('[data-cloud-field="password"]'); input.type = input.type === 'password' ? 'text' : 'password';
                this.q('[data-action="cloud-password"]').textContent = input.type === 'password' ? '显示' : '隐藏'; return;
            }
            if (action === 'cloud-reload') {
                const progress = UIComponent.progressToast('正在读取备份列表…', { indeterminate: true });
                const result = await this.loadCloudBackups();
                progress.close(result.cancelled ? '已取消读取备份列表' : result.error ? `备份列表读取失败：${result.error}`
                    : result.count ? `已找到 ${result.count} 份备份` : '暂无日期备份', result.error ? 'error' : 'success');
                return;
            }
            if (action === 'cloud-save') {
                this.cloudBusy = true; this.renderFooter();
                try {
                    const next = await WebDavSync.saveConfig(this.cloudDraft);
                    this.cloudSaved = { ...next }; this.cloudDraft = { ...next };
                    this.renderCloud(); UIComponent.toast('云同步配置已保存', 'success');
                    this.loadCloudBackups();
                } catch (error) { UIComponent.toast(`保存失败：${error.message}`, 'error', 5000); }
                finally { this.cloudBusy = false; this.renderFooter(); }
                return;
            }
            if (action !== 'cloud-test' && this.cloudDirty) {
                UIComponent.toast('请先保存云同步配置，再执行此操作', 'info'); return;
            }
            this.cloudBusy = true;
            const button = this.q(`[data-action="${action}"]`); if (button) button.disabled = true;
            let progress;
            try {
                if (action === 'cloud-test') {
                    if (button) button.textContent = '正在测试…';
                    progress = UIComponent.progressToast('正在测试 WebDAV 连接…', { indeterminate: true });
                    const result = await new WebDavClient({ ...this.cloudDraft }).testConnection();
                    progress.close(result.conditional ? '连接成功，支持条件写入' : '连接成功，将使用兼容模式');
                } else if (action === 'cloud-sync') {
                    progress = UIComponent.progressToast('正在同步历史记录…', { indeterminate: true });
                    const result = await WebDavSync.sync(true);
                    const backupError = result.skipped || result.pendingChoice ? null : WebDavSync._status.backupError;
                    progress.close(result.skipped || result.pendingChoice && '请选择本地或云端记录'
                        || backupError && `历史已同步，备份失败：${backupError}`
                        || (result.changed ? '历史记录已同步' : '记录已是最新'), backupError ? 'error' : 'success');
                    await this.loadCloudBackups();
                } else if (action === 'cloud-choose-local' || action === 'cloud-choose-cloud') {
                    const source = action.endsWith('local') ? 'local' : 'cloud';
                    const answer = await WorkbenchLayers.confirm('选择历史记录来源', source === 'local'
                        ? '将以本地有效记录为准，并让所有设备下次同步采用新历史。云端独有记录会退出当前历史。操作前会分别备份本地和云端。'
                        : '当前设备将完整采用云端历史。本地独有记录会退出当前历史。操作前会分别备份本地和云端。',
                    [{ value: 'cancel', label: '再想想' }, { value: 'confirm', label: '确认采用', primary: true }]);
                    if (answer !== 'confirm') return;
                    progress = UIComponent.progressToast('正在备份并切换记录来源…', { indeterminate: true });
                    await WebDavSync.resolveChoice(source); this.updateCloudChoice(); await this.loadCloudBackups();
                    progress.close(source === 'cloud' ? '已采用云端记录' : '已将本地记录设为所有设备的新历史');
                }
            } catch (error) {
                const message = action === 'cloud-test' ? `连接失败：${error.message}` : `操作失败：${error.message}`;
                if (progress) progress.close(message, 'error', 5000);
                else UIComponent.toast(message, 'error', 5000);
            } finally {
                this.cloudBusy = false;
                if (button) { button.disabled = false; if (action === 'cloud-test') button.textContent = '测试连接'; }
            }
        }
        async restoreCloudBackup(filename) {
            if (this.cloudBusy || this.cloudDirty) {
                if (this.cloudDirty) UIComponent.toast('请先保存云同步配置', 'info'); return;
            }
            this.cloudBusy = true;
            const progress = UIComponent.progressToast('正在读取备份详情…', { indeterminate: true });
            try {
                const backup = await WebDavSync.loadBackup(filename);
                const count = backup.entries.filter(entry => !entry.deleted).length;
                const answer = await WorkbenchLayers.confirm('恢复日期备份', `备份时间：${new Date(backup.createdAt).toLocaleString('zh-CN')}；有效记录 ${count} 条。恢复将影响所有设备；恢复前会自动备份当前本地和云端历史。`,
                    [{ value: 'cancel', label: '取消' }, { value: 'confirm', label: '恢复到此备份', primary: true }]);
                if (answer !== 'confirm') { progress.close('已取消恢复'); return; }
                progress.message('正在备份当前记录并恢复…');
                await WebDavSync.restore(filename); await this.loadCloudBackups();
                progress.close('备份已恢复，所有设备下次同步将采用这份记录');
            } catch (error) { progress.close(`恢复失败：${error.message}`, 'error', 5000); }
            finally { this.cloudBusy = false; }
        }
        async save() {
            if (this.saving) return false;
            const errors = {}, next = { ...this.draft };
            if (!['off', 'prompt', 'auto'].includes(next.resumeMode)) errors.resumeMode = '请选择有效的续播方式';
            next.autoResumePrompt = next.resumeMode !== 'off';
            for (const [key, [min, max]] of Object.entries({ lowThreshold: [1, 99], highThreshold: [1, 99], tagOpacity: [40, 100], ...TAG_STYLE_RANGES })) {
                const raw = String(next[key]).trim(), number = Number(raw);
                if (!raw || !Number.isFinite(number) || !Number.isInteger(number) || number < min || number > max) errors[key] = `请输入 ${min}–${max} 的整数`;
                else next[key] = number;
            }
            if (!errors.lowThreshold && !errors.highThreshold && next.lowThreshold >= next.highThreshold) errors.highThreshold = '高分界必须大于低分界';
            for (const key of Object.keys(FLOATING_STYLE_DEFAULTS)) {
                if (!isFloatingStyleValid(key, next[key])) errors[key] = key === 'floatingSize' ? '请输入 80–160 的整数' : key === 'floatingOpacity' ? '请输入 60–100 的整数' : key === 'floatingEdgeWidth' ? '请输入 8–64 的整数' : key === 'floatingAccentColor' ? '请输入 #RRGGBB 格式的颜色' : '请选择有效的悬浮外观';
                else if (['floatingOpacity', 'floatingSize', 'floatingEdgeWidth'].includes(key)) next[key] = Number(next[key]);
            }
            for (const key of Object.keys(TAG_STYLE_DEFAULTS).filter(key => !TAG_STYLE_RANGES[key])) {
                if (key.endsWith('Style') ? !['label', 'ring'].includes(next[key]) : key.endsWith('Mode') ? !['full', 'compact'].includes(next[key]) : !/^#[0-9a-f]{6}$/i.test(next[key])) errors[key] = '请选择有效的标签样式';
            }
            for (const key of ['resumeMode', 'lowThreshold', 'highThreshold', 'tagOpacity', ...Object.keys(TAG_STYLE_DEFAULTS), ...Object.keys(FLOATING_STYLE_DEFAULTS)]) {
                this.root.querySelectorAll(`[data-setting="${key}"]`).forEach(input => input.setAttribute('aria-invalid', !!errors[key]));
                const error = this.q(`#bvh-error-${key}`); if (error) error.textContent = errors[key] || '';
            }
            if (Object.keys(errors).length) {
                this.tab = 'settings'; this.renderTab(); this.renderFooter(Object.values(errors)[0]);
                const errorSelector = `[data-setting="${Object.keys(errors)[0]}"]`;
                const input = this.q(`${errorSelector}:not([type=range]):not([type=color])`) || this.q(errorSelector);
                const category = input.closest('[data-settings-group]');
                if (category) this.selectSettingsGroup(category.dataset.settingsGroup);
                for (let parent = input.parentElement; parent && parent !== this.root; parent = parent.parentElement) {
                    if (parent.tagName === 'DETAILS') parent.open = true;
                    if (parent.hidden) parent.hidden = false;
                }
                input.focus(); return false;
            }
            this.saving = true; this.renderFooter();
            try {
                await SettingsManager.save(next); this.saved = { ...next }; this.draft = { ...next };
                UIComponent.refreshFloatingButtons(); this.renderFooter('已保存'); return true;
            } catch (error) { this.renderFooter('保存失败：' + error.message); UIComponent.toast('设置保存失败，输入已保留', 'error'); return false; }
            finally { this.saving = false; const button = this.q('[data-action="save"]'); if (button) { button.disabled = false; button.textContent = '保存设置'; } }
        }
        async requestClose() {
            if (this.closing || this.disposed) return; this.closing = true;
            try {
                if (this.dirty || this.cloudDirty) {
                    const choice = await WorkbenchLayers.confirm('保存这次设置修改？', '你的设置草稿尚未应用。可以保存后关闭，或放弃本次修改。', [{ value: 'cancel', label: '继续编辑' }, { value: 'discard', label: '放弃修改' }, { value: 'save', label: '保存后关闭', primary: true }]);
                    if (choice === 'cancel') return;
                    if (choice === 'save') {
                        if (this.dirty && !await this.save()) return;
                        if (this.cloudDirty) try { await WebDavSync.saveConfig(this.cloudDraft); }
                        catch (error) { this.tab = 'cloud'; this.renderTab(); UIComponent.toast(`保存失败：${error.message}`, 'error', 5000); return; }
                    }
                }
                this.dispose();
            } finally { this.closing = false; }
        }
        dispose() { if (this.disposed) return; this.disposed = true; this.generation++; clearTimeout(this.searchTimer); this.unsubscribe?.(); this.unsubscribeCloud?.(); this.closeLayer?.(); if (HistoryManagerPanel.active === this) HistoryManagerPanel.active = null; }
        async export(format = 'json') {
            if (format === 'csv') return HistoryCSV.download();
            await StorageManager.initialize();
            const data = Object.fromEntries(StorageManager.getAllRecords().map(({ key, record }) => [key, record]));
            const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
            const a = document.createElement('a'); a.href = url; a.download = `bilibili-history-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        import() {
            if (this.busy) return;
            const input = document.createElement('input'); input.type = 'file'; input.accept = '.json,.csv';
            input.onchange = async () => {
                if (!input.files[0]) return; this.busy = true;
                const feedback = UIComponent.progressToast('正在校验并导入记录…');
                try { const result = await StorageManager.importLocalFile(input.files[0]); feedback.close(`导入 ${result.count} 条，跳过 ${result.skipCount} 条已有或重复记录`, 'success', 4000); if (!this.disposed) this.refresh(); }
                catch (error) { feedback.close(ImportDiagnostics.failureMessage(error), 'error', 15000); UIComponent.addImportDiagnosticButton(feedback.element); }
                finally { this.busy = false; }
            }; input.click();
        }
        async deleteKeys(keys, confirmed = false) {
            if (this.busy || !keys.length) return;
            if (!confirmed && await WorkbenchLayers.confirm('删除选中的记录？', `预计删除 ${keys.length} 条记录。成功后 5 秒内可以撤销。`) !== 'confirm') return;
            this.busy = true; this.selectionState(); const progress = UIComponent.progressToast(`正在提交 ${keys.length} 条删除…`);
            try {
                const result = await StorageManager.deleteRecords(keys, true, { details: true });
                progress.close(`已删除 ${result.count} 条记录`, 'success', 1800);
                UIComponent.toastUndo(`已删除 ${result.count} 条记录`, 5000, async () => { const count = await StorageManager.undoDelete(result); return `撤销完成：恢复 ${count} 条，跳过 ${result.count - count} 条已变化记录`; });
                for (const key of keys) this.selected.delete(key); if (!this.disposed) this.refresh();
            } catch (error) { progress.close('删除失败：' + error.message, 'error', 5000); }
            finally { this.busy = false; if (!this.disposed) this.selectionState(); }
        }
        async retention() {
            const raw = this.q('[data-retention-value]').value, amount = Number(raw), unit = this.q('[data-retention-unit]').value;
            if (!/^\d+$/.test(raw) || !Number.isSafeInteger(amount) || amount < 1) throw new Error('保留数量必须为正整数');
            const cutoff = new Date(); if (unit === 'months') cutoff.setMonth(cutoff.getMonth() - amount); else if (unit === 'years') cutoff.setFullYear(cutoff.getFullYear() - amount); else cutoff.setDate(cutoff.getDate() - amount);
            if (!Number.isFinite(cutoff.getTime())) throw new Error('保留范围过大，无法计算截止时间');
            const rows = await HistoryQueries.model(), keys = rows.filter(row => Number.isFinite(row.time) && row.time < cutoff.getTime()).map(row => row.key);
            if (!keys.length) { UIComponent.toast('没有需要清理的记录', 'success'); return; }
            const period = amount + { days: '天', months: '个月', years: '年' }[unit];
            const result = await WorkbenchLayers.confirm('清理久远的历史记录', `保留最近 ${period} 的记录。\n截止时间：${cutoff.toLocaleString('zh-CN', { hour12: false })}\n删除范围：全部历史中保存时间早于截止时间的记录（不受搜索、筛选或勾选影响）。\n预计删除：${keys.length} 条。`);
            if (result === 'confirm') await this.deleteKeys(keys, true);
        }
    }

    let workbenchStylesInjected = false;
    function injectWorkbenchStyles() {
        if (workbenchStylesInjected) return; workbenchStylesInjected = true;
        GM_addStyle(`
        .bvh-floating-settings .bvh-field-error:empty { display:none; }
        .bvh-floating-color { display:grid;grid-template-columns:36px 100px;gap:6px;align-items:center; }
        .bvh-workbench .bvh-floating-color input[type=color] { width:36px;min-height:36px;padding:3px; }
        .bvh-workbench .bvh-floating-color input:not([type=color]) { width:100px;padding:7px;font-size:12px; }
        .bvh-floating-color .bvh-field-error { grid-column:1/-1;max-width:142px; }
        .bvh-floating-samples { display:grid;gap:20px;margin:20px 0 14px;padding:18px 14px;border:1px solid #dfe4e8;border-radius:12px;background:repeating-linear-gradient(135deg,#e8eceb 0 12px,#eef1ef 12px 24px); }
        .bvh-floating-samples>div { min-width:0;display:grid;justify-items:start;gap:9px; }
        .bvh-workbench{--bvh-ink:#20262E;--bvh-muted:#626D78;--bvh-line:#DFE4E8;--bvh-blue:#007EAD;--bvh-paper:#F5F4F0;color:var(--bvh-ink);font:14px/1.6 "HarmonyOS Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums;text-align:left;color-scheme:light}
        .bvh-workbench *{box-sizing:border-box}.bvh-workbench [hidden]{display:none!important}.bvh-workbench h1,.bvh-workbench h2,.bvh-workbench h3,.bvh-workbench p{margin:0}.bvh-workbench h1{font-size:24px;line-height:1.4;font-weight:650}.bvh-workbench h2{font-size:15px;font-weight:650}.bvh-workbench h3{font-size:14px;font-weight:600}.bvh-workbench small{font-size:12px}.bvh-workbench button,.bvh-workbench input,.bvh-workbench select{font:inherit;color:inherit}.bvh-workbench button,.bvh-workbench select,.bvh-workbench input:not([type=checkbox]):not([type=radio]):not([type=range]){border:1px solid var(--bvh-line);border-radius:8px;background:white;min-height:40px;padding:8px 12px;line-height:1.4}.bvh-workbench button{cursor:pointer;transition:background .15s,border-color .15s;white-space:nowrap}.bvh-workbench button:hover{background:#EBF3F6;border-color:#B5CFDA}.bvh-workbench button:disabled{opacity:.45;cursor:default}.bvh-workbench button.primary{background:var(--bvh-blue);border-color:var(--bvh-blue);color:white}.bvh-workbench button.primary:hover{background:#00698F}.bvh-workbench button.danger{color:#BF414B;border-color:#E8BEC2;background:#FFF8F8}.bvh-workbench :focus-visible{outline:3px solid #007EAD;outline-offset:3px}.bvh-workbench input[type=checkbox],.bvh-workbench input[type=radio],.bvh-workbench input[type=range]{accent-color:var(--bvh-blue)}.bvh-workbench input[type=checkbox]{width:17px;height:17px;cursor:pointer}.bvh-workbench input[type=number]{width:80px}.bvh-workbench a{color:inherit;text-decoration:none}.bvh-workbench a:hover{color:var(--bvh-blue)}
        .bvh-manager-mask,.bvh-dialog-mask{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(21,30,39,.48);z-index:2147483000;isolation:isolate}.bvh-shell{display:grid;grid-template-columns:184px minmax(0,1fr);width:min(1120px,100%);height:min(840px,calc(100dvh - 48px));background:var(--bvh-paper);border-radius:18px;overflow:hidden;box-shadow:0 24px 100px #0D192D55}.bvh-nav{padding:32px 16px 24px;background:#20262E;color:#F7F8FA;display:flex;flex-direction:column}.bvh-brand{display:flex;align-items:center;gap:10px;padding:0 8px;font-size:17px;font-weight:600}.bvh-brand>svg{width:28px;height:28px;color:#56CCF3}.bvh-brand small{display:block;font-size:8px;letter-spacing:1.3px;color:#AAB4BD;margin-top:3px}.bvh-nav-label{font-size:10px;letter-spacing:2px;color:#9BA7B1;margin:44px 12px 12px}.bvh-nav nav{display:grid;gap:8px}.bvh-nav button{display:flex;align-items:center;gap:12px;text-align:left;background:transparent;border-color:transparent;color:#C0C9D0;border-radius:8px;padding:12px;min-height:46px}.bvh-nav button:hover{color:white;background:#2B3540;border-color:transparent}.bvh-nav button[aria-current=page]{color:#F7F8FA;background:#344551;box-shadow:inset 3px 0 #00AEEC}.bvh-nav button[aria-current=page] svg{color:#72D4F6}.bvh-nav-note{margin-top:auto;padding:20px 8px 0;font-size:11px;color:#C0C9D0}.bvh-nav-note small{display:block;font-size:10px;color:#9AA7B2;margin-top:6px}.bvh-dot{display:inline-block;width:6px;height:6px;background:#58C19D;border-radius:50%;margin-right:7px;vertical-align:middle}.bvh-main{display:flex;min-width:0;min-height:0;flex-direction:column}.bvh-page-header{display:flex;justify-content:space-between;gap:20px;padding:28px 32px 24px;border-bottom:1px solid var(--bvh-line);flex-shrink:0}.bvh-eyebrow{font-size:9px;font-weight:600;letter-spacing:2px;color:var(--bvh-muted);margin-bottom:8px}.bvh-page-header p{font-size:12px;color:var(--bvh-muted);margin-top:8px}.bvh-workbench .bvh-close{border-color:transparent;background:transparent;width:36px;min-height:36px;height:36px;display:grid;place-items:center;padding:8px}.bvh-content{overflow-y:auto;min-height:0;padding:24px 32px;flex:1;scrollbar-width:thin;overscroll-behavior:contain}.bvh-footer{padding:16px 32px;min-height:73px;border-top:1px solid var(--bvh-line);background:#FFFEFC;display:flex;align-items:center;gap:12px;flex-shrink:0;font-size:12px}.bvh-footer>span:first-child{margin-right:auto}.bvh-save-status{margin-left:auto;color:var(--bvh-muted)}.bvh-settings-layout{display:grid;grid-template-columns:minmax(0,1fr) 246px;gap:24px;align-items:start}.bvh-setting-groups{min-width:0;display:grid;gap:20px}.bvh-section{padding:20px;background:white;border:1px solid var(--bvh-line);border-radius:12px}.bvh-section-heading{display:flex;gap:10px;align-items:center;margin-bottom:8px}.bvh-section-heading>span{font-size:10px;color:#8C9BA5;letter-spacing:1px}.bvh-setting-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 0;border-bottom:1px solid #EEF0F2}.bvh-setting-row:last-child{border-bottom:0;padding-bottom:0}.bvh-setting-row label{font-size:13px;flex:1;min-width:0}.bvh-setting-row label small{display:block;color:var(--bvh-muted);font-size:11px;margin-top:4px}.bvh-setting-row select{max-width:160px;font-size:12px}.bvh-workbench input.bvh-switch{appearance:none;width:36px;height:21px;border:0;border-radius:14px;background:#C7CFD5;position:relative;flex-shrink:0;margin:0;transition:background .15s}.bvh-switch:before{content:"";position:absolute;width:15px;height:15px;top:3px;left:3px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0002;transition:transform .15s}.bvh-workbench input.bvh-switch:checked{background:var(--bvh-blue)}.bvh-switch:checked:before{transform:translateX(15px)}.bvh-position{border:0;padding:12px 0;margin:0}.bvh-position legend{font-size:12px;padding:0;margin:0 0 8px}.bvh-position>div{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.bvh-position label{cursor:pointer;position:relative}.bvh-position input{position:absolute;opacity:0;width:100%;height:100%;margin:0}.bvh-position span{display:block;text-align:center;border:1px solid var(--bvh-line);border-radius:7px;padding:9px 2px;font-size:12px}.bvh-position input:checked+span{border-color:var(--bvh-blue);color:var(--bvh-blue);background:#EFF8FB}.bvh-position input:focus-visible+span{outline:3px solid var(--bvh-blue);outline-offset:2px}.bvh-opacity{display:flex;align-items:center;gap:7px}.bvh-opacity input[type=range]{width:74px}.bvh-opacity input[type=number]{width:64px!important;padding:8px!important}.bvh-thresholds{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding-top:16px}.bvh-number-field{font-size:12px}.bvh-number-field>div{display:flex;align-items:center;gap:8px;margin-top:8px}.bvh-field-error{display:block;color:#BF414B;min-height:16px;padding-top:3px}.bvh-workbench [aria-invalid=true]{border-color:#BF414B!important}.bvh-help{font-size:11px;color:var(--bvh-muted);line-height:1.7}.bvh-maintenance-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}.bvh-maintenance-links button{font-size:11px;padding:7px 10px;min-height:34px}.bvh-storage-tools{font-size:11px;margin-top:16px}.bvh-storage-tools button{font-size:11px;margin:8px 4px 0 0}.bvh-workbench summary{cursor:pointer;padding:8px 0}.bvh-preview-panel{position:sticky;top:0;min-width:0;padding-top:4px}.bvh-preview-panel>p{font-size:11px;color:var(--bvh-muted);margin-top:8px}.bvh-preview-cover{position:relative;aspect-ratio:16/10;border-radius:10px;overflow:hidden;background:#DDE6E9;margin:20px 0 12px}.bvh-preview-art{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;background:linear-gradient(135deg,#D9E5E8,#EAEDEA);color:#576C76}.bvh-preview-art:before,.bvh-preview-art:after{content:"";position:absolute;border:1px solid #FFF8;border-radius:50%;width:190px;height:190px;right:-65px;top:-100px}.bvh-preview-art:after{width:140px;height:140px;right:-40px;top:-74px}.bvh-preview-art svg{width:36px;height:36px;margin-bottom:12px;color:#64818D}.bvh-preview-art span{font-size:11px}.bvh-preview-art small{font-size:7px;letter-spacing:2px;margin-top:7px}.bvh-preview-tag{position:absolute;border-radius:4px;font-size:10px;color:white;padding:4px 7px}.bvh-preview-bar{position:absolute;left:0;bottom:0;height:4px}.bvh-preview-duration{position:absolute;bottom:10px;right:10px;font-size:9px;color:#54636B}.bvh-preview-caption{font-size:10px!important}.bvh-preview-states{display:flex;flex-wrap:wrap;gap:6px;margin-top:18px}.bvh-preview-states button{font-size:10px;padding:6px 9px;min-height:30px;background:transparent}.bvh-workbench button[aria-pressed=true]{border-color:var(--bvh-blue);color:var(--bvh-blue);background:#EAF5F9}.bvh-preview-note{border-top:1px solid var(--bvh-line);font-size:11px;color:var(--bvh-muted);margin-top:24px;padding-top:16px;line-height:2}.bvh-preview-note small{font-size:10px;margin-left:13px}
        .bvh-search-row{display:flex;gap:10px}.bvh-search{display:flex;align-items:center;gap:10px;flex:1;background:white;border:1px solid var(--bvh-line);border-radius:9px;padding:0 12px;min-width:0;color:var(--bvh-muted)}.bvh-search input{border:0!important;outline:none!important;min-width:0;width:100%;background:transparent!important;padding-left:0!important}.bvh-search:focus-within{outline:2px solid var(--bvh-blue);outline-offset:2px}.bvh-history-tools{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:14px 0 20px;font-size:12px}.bvh-history-tools label{display:flex;align-items:center;gap:8px}.bvh-history-tools select{font-size:12px}.bvh-tool-spacer{flex:1}.bvh-selection-bar{padding:10px 12px;display:flex;align-items:center;gap:8px;background:#EBF0F1;border-radius:8px 8px 0 0;font-size:11px}.bvh-selection-bar>span{margin-right:auto}.bvh-selection-bar button{font-size:11px;min-height:32px;padding:5px 9px}.bvh-table-scroll{overflow:auto;background:white;border:1px solid var(--bvh-line);border-radius:0 0 10px 10px}.bvh-workbench table{border-collapse:collapse;width:100%;min-width:620px;table-layout:fixed;font-size:12px}.bvh-workbench th{position:sticky;top:0;background:#F9FAFA;color:var(--bvh-muted);font-size:10px;font-weight:500;text-align:left;z-index:1}.bvh-workbench td,.bvh-workbench th{padding:14px 10px;border-bottom:1px solid #EDF0F1;vertical-align:middle}.bvh-workbench th:first-child{width:36px}.bvh-workbench th:nth-child(2){width:43%}.bvh-workbench th:nth-child(3){width:100px}.bvh-workbench th:nth-child(4){width:134px}.bvh-workbench th:last-child{width:56px}.bvh-workbench tbody tr:last-child td{border-bottom:0}.bvh-workbench tr:has(input:checked){background:#F0F8FB}.bvh-title-cell a{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:500}.bvh-title-cell small{display:flex;align-items:center;flex-wrap:wrap;gap:6px;color:var(--bvh-muted);font-size:10px;margin-top:6px}.bvh-status-badge{padding:1px 5px;border-radius:4px;background:#EEF3F5;color:#5D7480;font-size:9px}.bvh-row-progress{height:3px;background:#E6EDF0;border-radius:3px;overflow:hidden;margin-top:6px}.bvh-row-progress i{display:block;height:100%;background:#007EAD}.bvh-progress-number{font-size:11px}.bvh-time-cell{color:var(--bvh-muted);font-size:10px}.bvh-workbench .bvh-text-danger{background:transparent;border:0;color:#BF414B;font-size:11px;padding:4px;min-height:30px}.bvh-retention{margin-top:20px;font-size:12px;color:var(--bvh-muted)}.bvh-retention>div{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px}.bvh-retention p{font-size:11px;margin-top:8px}.bvh-retention input{width:70px!important}.bvh-page-size{white-space:nowrap}.bvh-page-size select{min-height:32px;padding:5px 7px}.bvh-empty{padding:48px 12px;text-align:center;color:var(--bvh-muted);background:#FFF9;border-radius:10px}.bvh-empty>svg{width:32px;height:32px;margin-bottom:12px}.bvh-empty h3{color:var(--bvh-ink);margin-bottom:8px}.bvh-empty p{font-size:12px;margin-bottom:18px}.bvh-loader{display:inline-block;width:22px;height:22px;border:2px solid #DBE7EB;border-top-color:#007EAD;border-radius:50%;animation:bvh-spin 1s linear infinite;margin-bottom:12px}.bvh-empty-inline{padding:16px 0;font-size:12px;color:var(--bvh-muted)}
        .bvh-stat-summary{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:20px}.bvh-stat-summary section{padding:18px;border-radius:12px;background:white;border:1px solid var(--bvh-line)}.bvh-stat-summary span{font-size:11px;color:var(--bvh-muted)}.bvh-stat-summary strong{display:block;font-size:28px;letter-spacing:-1px;line-height:1.2;margin:12px 0 10px;font-weight:600}.bvh-stat-summary small{font-size:9px;color:var(--bvh-muted)}.bvh-stat-summary section.featured{background:#263D49;color:white;border-color:#263D49}.bvh-stat-summary .featured span,.bvh-stat-summary .featured small{color:#CCDDE5}.bvh-stats-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.bvh-chart-card{padding:18px}.bvh-chart-card h2{font-size:13px}.bvh-donut{max-width:160px;margin:10px auto 0}.bvh-donut svg{display:block;width:100%}.bvh-chart-card .bvh-help{font-size:9px}.bvh-distribution{margin-top:24px;font-size:11px}.bvh-distribution>div:first-child{display:flex;justify-content:space-between;margin-bottom:8px}.bvh-distribution>div:last-child{height:5px;background:#EDF1F2;border-radius:5px;overflow:hidden}.bvh-distribution i{display:block;height:100%;border-radius:5px}.bvh-trend{margin-top:20px}.bvh-trend-heading{display:flex;justify-content:space-between;align-items:center;gap:12px}.bvh-trend-heading p{font-size:10px;color:var(--bvh-muted);margin-top:4px}.bvh-range-buttons{display:flex;gap:5px}.bvh-range-buttons button{font-size:10px;min-height:32px;padding:6px 9px}.bvh-chart-scroll{overflow-x:auto;padding-top:18px}.bvh-chart-scroll svg{min-width:440px;width:100%;display:block}.bvh-trend summary{font-size:10px;color:var(--bvh-muted)}.bvh-daily-values{display:grid;grid-template-columns:repeat(auto-fill,minmax(85px,1fr));gap:10px;font-size:10px}.bvh-daily-values strong{display:block;font-weight:500}.bvh-dialog-mask{z-index:2147483100;background:#15202E66}.bvh-confirm{width:min(460px,100%);padding:28px;background:var(--bvh-paper);border:1px solid white;border-radius:16px;box-shadow:0 24px 100px #0004}.bvh-confirm h2{font-size:20px}.bvh-confirm-message{white-space:pre-line;overflow-wrap:anywhere;color:var(--bvh-muted);font-size:13px;margin:16px 0 24px!important}.bvh-dialog-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}.bvh-dialog-actions button{font-size:12px}.bvh-sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
        .bvh-toast-container{z-index:2147483200!important;max-width:calc(100vw - 32px)!important}.bvh-toast{font:13px/1.6 "Microsoft YaHei",sans-serif!important;border-radius:10px!important;box-shadow:0 8px 32px #14212F33!important;max-width:min(460px,calc(100vw - 32px))!important;overflow-wrap:anywhere}.bvh-toast button{font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:5px;padding:3px 10px;margin-left:14px;cursor:pointer}.bvh-resume{z-index:2147482900!important}.bvh-toast button:focus-visible{outline:3px solid #007EAD;outline-offset:3px}
        @keyframes bvh-spin{to{transform:rotate(360deg)}}
        .bvh-tag-colors{margin:16px 0}.bvh-color-heading,.bvh-color-row{display:grid;grid-template-columns:minmax(0,1fr) 52px 52px;align-items:center;gap:12px;padding:6px 0}.bvh-color-heading{font-size:10px;color:var(--bvh-muted)}.bvh-color-heading span:not(:first-child){text-align:center}.bvh-color-row>span{font-size:12px}.bvh-workbench .bvh-color-row input[type=color]{width:52px;height:32px;min-height:32px;padding:3px;border-radius:6px;cursor:pointer}.bvh-tag-dimensions{min-width:0;border:0;border-top:1px solid var(--bvh-line);padding:16px 0;margin:16px 0 0}.bvh-tag-dimensions legend{font-size:12px;font-weight:600;padding:0 8px 0 0}.bvh-tag-size-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.bvh-tag-size-fields .bvh-number-field input{width:100%;min-width:0;padding:8px}.bvh-tag-size-fields .bvh-number-field>div{gap:4px}.bvh-tag-size-fields .bvh-number-field span{font-size:10px;color:var(--bvh-muted)}.bvh-style-reset{margin-top:14px;font-size:11px!important}.bvh-preview-playlist{margin-top:20px;padding-top:14px;border-top:1px solid var(--bvh-line)}.bvh-preview-episode-row{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:8px;padding:12px 8px;border-radius:8px;background:white;min-width:0;overflow:hidden}.bvh-preview-episode-row>span:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px}.bvh-preview-episode-row .bvh-episode-tag{flex-shrink:0;margin-left:0}.bvh-preview-episode-duration{flex-shrink:0;font-size:11px;color:var(--bvh-muted);font-variant-numeric:tabular-nums}.bvh-preview-grid-row{display:flex;align-items:center;justify-content:space-between;margin-top:10px}.bvh-preview-grid-cell{position:relative;width:76px;height:44px;border:1px solid var(--bvh-line);border-radius:6px;background:white;padding:16px 8px 4px;font-size:11px}.bvh-preview-bar{background:linear-gradient(90deg,rgba(122,134,234,.9),rgba(156,166,255,.7))}
        .bvh-settings-details{border-top:1px solid var(--bvh-line);margin-top:16px;padding-top:6px}.bvh-settings-details>summary{font-size:12px;font-weight:600;min-height:38px;align-content:center}.bvh-settings-details[open]>summary{margin-bottom:8px}.bvh-diagnostics .bvh-settings-details{border-top:0;margin:0;padding:0}.bvh-workbench .bvh-setting-groups [hidden]{display:none!important}.bvh-tag-dimensions .bvh-tag-size-fields{padding-top:14px}.bvh-tag-dimensions .bvh-field-error:empty{display:none}
        @media(max-width:1050px){.bvh-settings-layout{grid-template-columns:minmax(0,1fr) 210px;gap:18px}.bvh-shell{grid-template-columns:164px minmax(0,1fr)}.bvh-page-header{padding:24px}.bvh-content{padding:20px 24px}.bvh-footer{padding:14px 24px}.bvh-section{padding:16px}.bvh-setting-row{gap:10px}.bvh-setting-row select{max-width:135px}.bvh-opacity input[type=range]{width:45px}.bvh-stat-summary section{padding:14px}.bvh-stat-summary strong{font-size:25px}}
        @media(max-width:779px){.bvh-manager-mask{padding:12px}.bvh-shell{display:flex;flex-direction:column;height:calc(100dvh - 24px);border-radius:14px}.bvh-nav{padding:12px 16px;flex-direction:row;align-items:center;gap:16px;flex-shrink:0}.bvh-brand{padding:0}.bvh-brand>svg{width:24px}.bvh-brand>span{font-size:12px}.bvh-brand small,.bvh-nav-label,.bvh-nav-note{display:none}.bvh-nav nav{display:flex;gap:4px;flex:1;justify-content:flex-end}.bvh-nav button{padding:8px;gap:5px;min-height:44px;font-size:12px}.bvh-nav button svg{width:16px;height:16px}.bvh-nav button[aria-current=page]{box-shadow:inset 0 -2px #00AEEC}.bvh-main{flex:1}.bvh-page-header{padding:20px}.bvh-content{padding:18px 20px}.bvh-footer{padding:12px 20px}.bvh-settings-layout{grid-template-columns:minmax(0,1fr) 220px}.bvh-setting-row{flex-wrap:wrap}.bvh-stats-grid{grid-template-columns:1fr 1fr}.bvh-stats-grid>.bvh-section:first-child{grid-row:span 2}.bvh-workbench button,.bvh-workbench select{min-height:44px}}
        @media(max-width:600px){.bvh-manager-mask{padding:8px}.bvh-shell{height:calc(100dvh - 16px)}.bvh-nav{padding:8px 12px;gap:8px}.bvh-brand>span{display:none}.bvh-nav nav{justify-content:space-between}.bvh-nav button{font-size:11px;padding:8px 9px}.bvh-nav button svg{display:none}.bvh-page-header{padding:18px 16px}.bvh-page-header h1{font-size:22px}.bvh-page-header p{font-size:11px}.bvh-eyebrow{font-size:8px}.bvh-content{padding:16px}.bvh-settings-layout{display:flex;flex-direction:column}.bvh-setting-groups{width:100%}.bvh-preview-panel{position:static;order:-1;width:100%;padding:16px;background:#EAEFEC;border-radius:10px}.bvh-preview-cover{margin-top:12px;aspect-ratio:16/8}.bvh-preview-note{margin-top:14px;padding-top:10px}.bvh-preview-panel>h3,.bvh-preview-caption{display:none}.bvh-preview-states{margin-top:12px;gap:5px}.bvh-preview-states button{min-height:44px;font-size:10px;padding:6px 8px}.bvh-setting-row{flex-wrap:nowrap}.bvh-setting-row select{max-width:132px}.bvh-opacity input[type=range]{width:48px}.bvh-footer{padding:12px 16px;gap:8px;flex-wrap:wrap;font-size:10px}.bvh-footer button{font-size:11px;padding:8px 10px}.bvh-save-status{font-size:10px}.bvh-footer:has([data-page-info])>span{width:100%}.bvh-history-tools{gap:8px}.bvh-history-tools label{font-size:10px}.bvh-history-tools select{font-size:11px;padding:7px}.bvh-tool-spacer{display:none}.bvh-selection-bar{flex-wrap:wrap}.bvh-selection-bar>span{width:100%}.bvh-selection-bar button{min-height:44px}.bvh-stat-summary{grid-template-columns:1fr 1fr;gap:10px}.bvh-stat-summary strong{font-size:28px}.bvh-stats-grid{grid-template-columns:1fr}.bvh-stats-grid>.bvh-section:first-child{grid-row:auto}.bvh-chart-card .bvh-help{text-align:center}.bvh-distribution{margin-top:18px}.bvh-trend-heading{flex-wrap:wrap}.bvh-confirm{padding:22px}.bvh-dialog-mask{padding:16px}.bvh-dialog-actions{justify-content:stretch}.bvh-dialog-actions button{flex:1}}
        .bvh-nav button[data-dirty=true]:after{content:"";width:6px;height:6px;border-radius:50%;background:#F0BD62;margin-left:auto;flex-shrink:0}
        .bvh-cloud{display:grid;gap:20px}.bvh-cloud-hero{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:28px;background:linear-gradient(122deg,#233541,#304B59 62%,#226786);border-radius:14px;color:white;box-shadow:0 16px 32px #1C344522}.bvh-cloud-hero h2{font-size:23px;line-height:1.35}.bvh-cloud-hero p{margin:10px 0 4px;font-size:13px;color:#DBEDF5}.bvh-cloud-hero small{color:#B9D5E1}.bvh-cloud-hero .bvh-eyebrow{color:#89CBE5}.bvh-cloud-hero button.primary{background:#E4F7FF;color:#164A64;border-color:#E4F7FF}.bvh-cloud-hero button.primary:hover{background:white}.bvh-cloud-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;align-items:stretch}.bvh-cloud-grid>.bvh-section{min-width:0;display:flex;flex-direction:column;gap:13px}.bvh-cloud-grid .bvh-section-heading{margin-bottom:0}.bvh-cloud-field{display:block;position:relative;font-size:12px;font-weight:600;color:#344652}.bvh-cloud-field>input,.bvh-cloud-password{display:block;width:100%;margin-top:6px}.bvh-workbench .bvh-cloud-field>input{width:100%;font-weight:400}.bvh-cloud-password{display:flex;border:1px solid var(--bvh-line);border-radius:8px;overflow:hidden;background:white}.bvh-workbench .bvh-cloud-password input{flex:1;min-width:0;border:0;border-radius:0;background:transparent}.bvh-workbench .bvh-cloud-password button{border:0;border-radius:0;min-width:58px;background:#F0F5F7;font-size:11px}.bvh-cloud-path{padding:10px 12px;background:#EFF5F7;border:1px solid #DCE9EF;border-radius:8px;color:#526B77;font-size:11px;overflow-wrap:anywhere}.bvh-cloud-path code{display:block;color:#24516A;font-family:ui-monospace,monospace;margin-top:2px}.bvh-cloud-frequency{border:0;padding:0;margin:0}.bvh-cloud-frequency legend{font-size:12px;font-weight:600;padding:0 0 7px}.bvh-cloud-frequency>div{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.bvh-cloud-frequency label{position:relative;cursor:pointer}.bvh-cloud-frequency input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;margin:0}.bvh-cloud-frequency span{display:block;text-align:center;padding:9px 4px;border:1px solid var(--bvh-line);border-radius:8px;background:#F8FAFA;font-size:12px}.bvh-cloud-frequency input:checked+span{border-color:#008CBF;background:#E9F7FC;color:#006C96;font-weight:650}.bvh-cloud-frequency input:focus-visible+span{outline:3px solid #007EAD;outline-offset:2px}.bvh-cloud-unit{position:absolute;right:14px;bottom:10px;color:#667986;font-size:12px;font-weight:400}.bvh-workbench .bvh-cloud-field input[data-cloud-field=backupRetentionDays]{padding-right:40px}.bvh-cloud-presets{display:flex;gap:7px}.bvh-workbench .bvh-cloud-presets button{font-size:11px;min-height:32px;padding:5px 11px}.bvh-cloud-heading{display:flex;align-items:start;justify-content:space-between;gap:12px}.bvh-cloud-heading .bvh-section-heading{margin:0}.bvh-cloud-list{margin-top:15px}.bvh-cloud-backup{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-top:1px solid #E8EEF0}.bvh-cloud-backup>div{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;min-width:0}.bvh-cloud-backup strong{font-size:12px}.bvh-cloud-backup span{font-size:11px;color:#557285}.bvh-cloud-backup small{font-size:10px;color:var(--bvh-muted)}.bvh-workbench .bvh-cloud-backup button{font-size:11px;min-height:34px;flex-shrink:0}.bvh-cloud-choice{padding:18px;margin-top:18px;background:#FFF7E9;border:1px solid #F2D8A8;border-radius:10px}.bvh-cloud-choice strong{font-size:13px}.bvh-cloud-choice p{font-size:11px;color:#785D3D;margin:6px 0 12px}.bvh-cloud-choice>div{display:flex;gap:8px;flex-wrap:wrap}.bvh-workbench .bvh-cloud-choice button{font-size:11px;min-height:34px}.bvh-workbench [data-cloud-days][aria-pressed=true]{border-color:var(--bvh-blue);color:var(--bvh-blue);background:#EAF5F9}
        @media(max-width:780px){.bvh-cloud-grid{grid-template-columns:1fr}.bvh-cloud-hero{padding:22px}.bvh-cloud-hero h2{font-size:20px}}
        .bvh-cloud-choice>div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.bvh-workbench .bvh-cloud-source{display:flex;min-width:0;min-height:88px;white-space:normal;text-align:left;align-items:flex-start;justify-content:center;flex-direction:column;padding:13px 15px;background:#FFFCF7;border:1px solid #E8CC9E;border-radius:9px}.bvh-cloud-source strong{color:#523B20;font-size:12px}.bvh-cloud-source small{display:block;color:#785D3D;font-size:11px;margin-top:4px;line-height:1.5}.bvh-workbench .bvh-cloud-source:hover,.bvh-workbench .bvh-cloud-source:focus-visible{border-color:#C3924C;background:#FFF5E1}
        .bvh-workbench .bvh-cloud-hero h2{color:#F7FBFD}.bvh-cloud-path code{font-size:12px}
        @media(max-width:600px){.bvh-nav nav{flex-wrap:wrap;justify-content:flex-start}.bvh-nav button{flex:1 1 auto;justify-content:center;min-width:0}.bvh-cloud-hero{align-items:stretch;flex-direction:column}.bvh-cloud-hero button{align-self:flex-start}.bvh-cloud-backup{align-items:flex-start;flex-direction:column}.bvh-cloud-backup>div{gap:4px 10px}.bvh-cloud-backup button{align-self:flex-start}}
        @media(max-width:600px){.bvh-cloud-choice>div{grid-template-columns:1fr}}
        .bvh-table-scroll{max-height:calc(100dvh - 390px);min-height:180px}
        .bvh-settings-nav{display:flex;gap:6px;padding:12px 32px;background:var(--bvh-paper);border-bottom:1px solid var(--bvh-line);flex-shrink:0}
        .bvh-settings-nav button{font-size:12px;min-height:36px;padding:8px 14px;background:transparent;border-color:transparent;transition:none}
        .bvh-settings-nav button[aria-pressed=true]{background:#e5f3f7;color:#007ead;border-color:#c7dce3;box-shadow:inset 0 -2px #007ead;font-weight:600}
        .bvh-scope-settings .bvh-tag-dimensions{border-top:0;margin-top:0;padding-top:0}
        .bvh-settings-layout[data-group=common],.bvh-settings-layout[data-group=maintenance]{grid-template-columns:minmax(0,1fr)}
        .bvh-setting-groups>.bvh-section>.bvh-section-heading>span{display:none}
        .bvh-floating-preview-panel{position:sticky;top:0;min-width:0;padding:4px 0}
        .bvh-floating-preview-panel h2{margin-bottom:8px}.bvh-floating-preview-panel .bvh-floating-samples{margin-top:16px}
        .bvh-floating-settings .bvh-setting-row{padding:12px 0}.bvh-floating-settings>button{margin-top:12px}
        @media(max-width:600px){.bvh-settings-nav{padding:8px 16px;gap:4px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}.bvh-settings-nav button{padding:8px 3px;font-size:11px;min-height:40px}.bvh-settings-layout>.bvh-setting-groups{display:grid;width:100%}.bvh-settings-layout>.bvh-preview-panel,.bvh-floating-preview-panel{position:static;order:1;width:100%}.bvh-floating-preview-panel .bvh-floating-samples{display:flex;flex-wrap:wrap;gap:16px}.bvh-table-scroll{max-height:calc(100dvh - 460px)}}
        @media(prefers-reduced-motion:reduce){.bvh-workbench *{animation:none!important;transition:none!important}.bvh-loader{border-color:#007EAD}}
        `);
    }

    const HistoryPageSync = {
        _button: null,
        _hasSynced: false,
        _syncing: false,
        _lastCardCount: 0,

        isHistoryPage: () => {
            if (location.hostname !== 'www.bilibili.com') return false;
            return /^\/(?:history|account\/history)(?:\/|$)/.test(location.pathname);
        },

        refreshControl: () => {
            if (!document.body) return;
            if (!HistoryPageSync.isHistoryPage()) {
                HistoryPageSync.removeButton();
                HistoryPageSync._hasSynced = false;
                HistoryPageSync._lastCardCount = 0;
                return;
            }
            HistoryPageSync.ensureButton();
        },

        ensureButton: () => {
            let button = document.getElementById('bvh-history-sync-float');
            if (!button) {
                button = document.createElement('button');
                button.id = 'bvh-history-sync-float';
                button.className = 'bvh-history-sync-float';
                button.type = 'button';
                button.addEventListener('click', () => HistoryPageSync.handleClick());
                document.body.appendChild(button);
            }
            HistoryPageSync._button = button;
            HistoryPageSync.updateButton();
        },

        removeButton: () => {
            const button = document.getElementById('bvh-history-sync-float');
            if (button) button.remove();
            HistoryPageSync._button = null;
            HistoryPageSync._syncing = false;
        },

        updateButton: (label, loading = false) => {
            const button = HistoryPageSync._button || document.getElementById('bvh-history-sync-float');
            if (!button) return;
            button.innerText = label || (HistoryPageSync._hasSynced ? '继续同步历史' : '同步当前历史');
            button.title = HistoryPageSync._hasSynced
                ? '滚动到底部，等待加载更多 Bilibili 历史卡片后继续同步'
                : '同步当前已加载的 Bilibili 历史卡片';
            button.disabled = !!loading;
            button.classList.toggle('loading', !!loading);
        },

        handleClick: async () => {
            if (HistoryPageSync._syncing) return;
            if (!HistoryPageSync.isHistoryPage()) {
                UIComponent.toast('请先打开 Bilibili 历史记录页面再同步', 'error', 2500);
                HistoryPageSync.refreshControl();
                return;
            }
            await HistoryPageSync.runSync(HistoryPageSync._hasSynced);
        },

        runSync: async (continueMode = false) => {
            HistoryPageSync._syncing = true;
            const progress = UIComponent.progressToast(continueMode ? '准备继续同步历史...' : '正在同步当前历史...');
            const beforeCount = HistoryPageSync.countCards();
            try {
                if (continueMode) {
                    HistoryPageSync.updateButton('加载更多...', true);
                    progress.update(10, `正在滚动到底部，当前已加载 ${beforeCount} 条...`);
                    await HistoryPageSync.scrollAndWaitForMore(beforeCount, progress);
                }

                HistoryPageSync.updateButton('同步中...', true);
                progress.update(continueMode ? 55 : 25, `正在解析 ${HistoryPageSync.countCards()} 条历史卡片...`);
                const result = await HistoryPageSync.syncLoadedCards();
                result.beforeCardCount = beforeCount;
                result.afterCardCount = HistoryPageSync.countCards();
                result.newLoaded = Math.max(0, result.afterCardCount - beforeCount);

                HistoryPageSync._hasSynced = true;
                HistoryPageSync._lastCardCount = result.afterCardCount;
                const message = HistoryPageSync.formatSummary(result, continueMode);
                progress.close(message, 'success', 3200);
            } catch (e) {
                Utils.error('HistoryPageSync.runSync failed', e);
                progress.close('同步失败，请稍后重试或查看调试日志', 'error', 3200);
            } finally {
                HistoryPageSync._syncing = false;
                HistoryPageSync.updateButton();
            }
        },

        countCards: () => document.querySelectorAll('.history-card').length,

        scrollAndWaitForMore: (beforeCount, progress) => new Promise(resolve => {
            const startedAt = Date.now();
            let lastCount = beforeCount;
            let lastHeight = HistoryPageSync.getPageHeight();
            let stableSince = Date.now();

            const tick = () => {
                window.scrollTo({ top: HistoryPageSync.getPageHeight(), behavior: 'smooth' });
                const count = HistoryPageSync.countCards();
                const height = HistoryPageSync.getPageHeight();
                if (count !== lastCount || height !== lastHeight) {
                    lastCount = count;
                    lastHeight = height;
                    stableSince = Date.now();
                }

                const elapsed = Date.now() - startedAt;
                const stableFor = Date.now() - stableSince;
                const percent = Math.min(50, 12 + elapsed / 120);
                progress.update(percent, `等待加载更多历史... 当前 ${count} 条`);

                if ((elapsed >= 1200 && stableFor >= 900) || elapsed >= 6500) {
                    resolve(count);
                    return;
                }
                setTimeout(tick, 300);
            };

            setTimeout(tick, 120);
        }),

        getPageHeight: () => Math.max(
            document.documentElement?.scrollHeight || 0,
            document.body?.scrollHeight || 0
        ),

        syncLoadedCards: async () => {
            await StorageManager._syncIfStale();
            const result = {
                scanned: 0,
                candidates: 0,
                created: 0,
                updated: 0,
                skipped: 0,
                failed: 0,
                saved: 0
            };
            const candidates = new Map();
            const cards = Array.from(document.querySelectorAll('.history-card'));
            result.scanned = cards.length;

            cards.forEach(card => {
                try {
                    const parsed = HistoryPageSync.parseCard(card);
                    if (!parsed) {
                        result.skipped++;
                        return;
                    }
                    const existing = candidates.get(parsed.key);
                    if (existing && existing.percentNumber >= parsed.percentNumber) {
                        result.skipped++;
                        return;
                    }
                    if (existing) result.skipped++;
                    candidates.set(parsed.key, parsed);
                } catch (e) {
                    result.failed++;
                    Utils.warn('HistoryPageSync.parseCard failed', e);
                }
            });

            result.candidates = candidates.size;
            const writes = [];
            candidates.forEach(candidate => {
                const merge = HistoryPageSync.mergeCandidate(candidate);
                if (merge.action === 'create') result.created++;
                else if (merge.action === 'update') result.updated++;
                else result.skipped++;
                if (merge.record) writes.push({ key: candidate.key, record: merge.record });
            });

            if (writes.length > 0) {
                const committed = await StorageManager.saveRecords(writes, false, { source: 'history', details: true });
                result.saved = committed.count; result.created = committed.created; result.updated = committed.updated;
                result.skipped += writes.length - committed.count;
            }
            return result;
        },

        mergeCandidate: (candidate) => {
            const existing = StorageManager.getRecord(candidate.key);
            const nextPercent = Math.max(0, Math.min(100, Math.round(candidate.percentNumber)));
            if (!existing) {
                return {
                    action: 'create',
                    record: {
                        v: 3,
                        status: RECORD_STATUS.WATCHED,
                        currentTime: candidate.currentTime || '',
                        percent: `${nextPercent}%`,
                        savedAt: candidate.savedAt,
                        title: candidate.title || ''
                    }
                };
            }

            const localPercent = parseInt(existing.percent, 10) || 0;
            const diff = nextPercent - localPercent;
            if (Math.abs(diff) <= 5 || diff <= 0) {
                return { action: 'skip', record: null };
            }

            return {
                action: 'update',
                record: {
                    v: 3,
                    status: RECORD_STATUS.WATCHED,
                    currentTime: candidate.currentTime || existing.currentTime || '',
                    percent: `${nextPercent}%`,
                    savedAt: candidate.savedAt,
                    title: candidate.title || existing.title || ''
                }
            };
        },

        parseCard: (card) => {
            if (!card) return null;
            const key = HistoryPageSync.extractKey(card);
            if (!key) return null;
            const progress = HistoryPageSync.extractProgress(card);
            if (!progress || !Number.isFinite(progress.percentNumber)) return null;
            const rawWatchTime = HistoryPageSync.extractWatchTimeText(card);
            const savedAt = HistoryPageSync.parseWatchTime(rawWatchTime);
            if (!savedAt) return null;
            return {
                key,
                title: HistoryPageSync.extractTitle(card),
                percentNumber: Math.max(0, Math.min(100, Math.round(progress.percentNumber))),
                currentTime: progress.currentTime || '',
                savedAt,
                rawWatchTime
            };
        },

        extractKey: (card) => {
            const link = card.querySelector('.bili-cover-card[href*="/video/"], a[href*="/video/"], a[href*="/v/"], a[href*="bvid="]');
            const href = link?.href || link?.getAttribute?.('href') || '';
            const hrefKey = VideoKey.fromUrl(href);
            const attrKey = VideoKey.fromText(card.getAttribute('data-bsb-bvid') || '');
            const base = VideoKey.base(hrefKey || attrKey);
            if (!base) return '';

            try {
                const url = new URL(href, location.href);
                const page = parseInt(url.searchParams.get('p'), 10);
                if (page > 1) return VideoKey.withPage(base, page);
            } catch (e) { }
            return hrefKey || attrKey || base;
        },

        extractTitle: (card) => {
            return (
                card.querySelector('.bili-video-card__title a')?.textContent ||
                card.querySelector('.bili-video-card__title')?.getAttribute('title') ||
                card.querySelector('.bili-cover-card img')?.getAttribute('alt') ||
                ''
            ).trim();
        },

        extractWatchTimeText: (card) => {
            return (card.querySelector('.bili-video-card__corner span')?.textContent || '').trim();
        },

        extractProgress: (card) => {
            const statText = HistoryPageSync.collectTexts(card, '.bili-cover-card__stats span, .bili-cover-card__stat span').join(' ');
            const timePair = statText.match(/(\d{1,2}:\d{2}(?::\d{2})?)\s*\/\s*(\d{1,2}:\d{2}(?::\d{2})?)/);
            if (timePair) {
                const currentSeconds = Utils.timeToSeconds(timePair[1]);
                const totalSeconds = Utils.timeToSeconds(timePair[2]);
                if (totalSeconds > 0 && currentSeconds >= 0) {
                    return {
                        percentNumber: (currentSeconds / totalSeconds) * 100,
                        currentTime: HistoryPageSync.normalizeTimeText(timePair[1])
                    };
                }
            }

            if (/已看完/.test(statText)) {
                return { percentNumber: 100, currentTime: '' };
            }

            const cssPercent = HistoryPageSync.extractProgressCssPercent(card);
            if (Number.isFinite(cssPercent)) {
                return { percentNumber: cssPercent, currentTime: '' };
            }

            const progressText = HistoryPageSync.collectTexts(card, '.bili-cover-card__tag span, .bili-cover-card__stats span, .bili-cover-card__stat span').join(' ');
            const percentMatch = progressText.match(/(?:已观看|观看)?\s*(\d+(?:\.\d+)?)\s*%/);
            if (percentMatch) {
                return { percentNumber: parseFloat(percentMatch[1]), currentTime: '' };
            }

            return null;
        },

        collectTexts: (root, selector) => Array.from(root.querySelectorAll(selector))
            .filter(el => !el.closest('.bvh-tag, .bvh-episode-tag'))
            .map(el => (el.textContent || '').trim())
            .filter(Boolean),

        extractProgressCssPercent: (card) => {
            const el = card.querySelector('.bili-cover-card__progress');
            if (!el) return NaN;
            const value = el.style.getPropertyValue('--bili-cover-card-progress-value')
                || (el.getAttribute('style') || '').match(/--bili-cover-card-progress-value:\s*([^;]+)/)?.[1]
                || '';
            const percent = parseFloat(value);
            return Number.isFinite(percent) ? percent : NaN;
        },

        normalizeTimeText: (value) => {
            const parts = String(value || '').trim().split(':').map(part => parseInt(part, 10));
            if (parts.some(part => Number.isNaN(part))) return '';
            const pad = v => String(v).padStart(2, '0');
            if (parts.length === 2) return `${pad(parts[0])}:${pad(parts[1])}`;
            if (parts.length === 3) return `${pad(parts[0])}:${pad(parts[1])}:${pad(parts[2])}`;
            return '';
        },

        parseWatchTime: (value) => {
            const raw = String(value || '').trim();
            if (!raw) return '';
            const now = new Date();
            const makeDate = (year, month, day, hour, minute, second = 0, adjustFuture = false) => {
                const date = new Date(year, month - 1, day, hour, minute, second);
                if (
                    date.getFullYear() !== year ||
                    date.getMonth() !== month - 1 ||
                    date.getDate() !== day ||
                    date.getHours() !== hour ||
                    date.getMinutes() !== minute
                ) {
                    return '';
                }
                if (adjustFuture && date.getTime() - now.getTime() > 24 * 60 * 60 * 1000) {
                    date.setFullYear(date.getFullYear() - 1);
                }
                return HistoryPageSync.formatDateTime(date);
            };

            let match = raw.match(/^今天\s*(\d{1,2}):(\d{2})$/);
            if (match) {
                return makeDate(now.getFullYear(), now.getMonth() + 1, now.getDate(), parseInt(match[1], 10), parseInt(match[2], 10));
            }

            match = raw.match(/^昨天\s*(\d{1,2}):(\d{2})$/);
            if (match) {
                const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, parseInt(match[1], 10), parseInt(match[2], 10), 0);
                return HistoryPageSync.formatDateTime(date);
            }

            match = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
            if (match) {
                return makeDate(
                    parseInt(match[1], 10),
                    parseInt(match[2], 10),
                    parseInt(match[3], 10),
                    parseInt(match[4], 10),
                    parseInt(match[5], 10),
                    parseInt(match[6] || '0', 10)
                );
            }

            match = raw.match(/^(\d{1,2})[-/](\d{1,2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
            if (match) {
                return makeDate(
                    now.getFullYear(),
                    parseInt(match[1], 10),
                    parseInt(match[2], 10),
                    parseInt(match[3], 10),
                    parseInt(match[4], 10),
                    parseInt(match[5] || '0', 10),
                    true
                );
            }

            return '';
        },

        formatDateTime: (date) => {
            const pad = n => String(n).padStart(2, '0');
            return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
        },

        formatSummary: (result, continueMode) => {
            const loadedText = continueMode
                ? `，加载前 ${result.beforeCardCount} 条，当前 ${result.afterCardCount} 条${result.newLoaded > 0 ? `，新增加载 ${result.newLoaded} 条` : '，未发现新增卡片'}`
                : `，当前 ${result.afterCardCount} 条`;
            const writeText = result.created + result.updated > 0
                ? `同步完成：新增 ${result.created}，更新 ${result.updated}，跳过 ${result.skipped}，失败 ${result.failed}`
                : `没有需要同步的记录：跳过 ${result.skipped}，失败 ${result.failed}`;
            return `${writeText}${loadedText}`;
        }
    };

    // --- 播放器监控层 ---
    class VideoPlayerObserver {
        static retired = new WeakMap();
        static active = null;
        static metrics = { activeSaves: 0, coalesced: 0, completed: 0, failed: 0 };
        static isAuxiliaryStreamMedia(el) {
            if (!el) return false;
            const srcObj = el.srcObject;
            if (srcObj && ((typeof MediaStream !== 'undefined' && srcObj instanceof MediaStream)
                || typeof srcObj.getTracks === 'function'
                || typeof srcObj.getVideoTracks === 'function')) {
                return true;
            }
            if (el.duration === Infinity && !el.currentSrc && !el.src) return true;
            return false;
        }
        static isMainPlayerContainerMedia(el) {
            return !!el?.closest?.('.bpx-player-video-wrap, .bpx-player-video-perch, .bilibili-player-video');
        }
        static hasFiniteDuration(el) {
            return !!el && Number.isFinite(el.duration) && el.duration > 0;
        }
        static findPlayerVideo() {
            if (typeof document.querySelectorAll === 'function') {
                const unique = [...new Set(document.querySelectorAll('#bilibili-player video, #bilibili-player bwp-video, .bpx-player-container video, bwp-video'))];
                const candidates = unique.filter(el => !VideoPlayerObserver.isAuxiliaryStreamMedia(el));
                if (candidates.length === 1) return candidates[0];
                if (candidates.length > 1) {
                    const score = (el) => {
                        let s = 0;
                        if (VideoPlayerObserver.isMainPlayerContainerMedia(el)) s += 100;
                        if (VideoPlayerObserver.hasFiniteDuration(el)) s += 40;
                        if (el.currentSrc || el.src) s += 20;
                        if (el.readyState >= 1) s += 10;
                        if (el.paused === false && el.ended !== true) s += 5;
                        return s;
                    };
                    return candidates.slice().sort((a, b) => score(b) - score(a))[0];
                }
                if (unique.length > 0) return null;
            }
            const fallback = document.querySelector('#bilibili-player video') || document.querySelector('bwp-video');
            return VideoPlayerObserver.isAuxiliaryStreamMedia(fallback) ? null : fallback;
        }
        constructor(onIdentityChange = null) {
            this.generation = crypto.randomUUID(); this.state = 'waiting'; this.destroyed = false;
            this.onIdentityChange = onIdentityChange; this.cid = null;
            this.bvId = null; this.title = ''; this.videoEl = null; this.hasPlayed = false;
            this._lastKnownState = null; this._source = ''; this._srcObject = null; this._metadataSeen = false; this._mediaGeneration = 0; this._titleCheckedKey = '';
            this._observedPlayTime = null; this._metadataRecoveryPending = false; this._lastConfirmReject = ''; this._lastCaptureSkip = '';
            this._lastSaveFailed = false;
            this._onResumeInput = event => {
                if (event.isTrusted === false) return;
                const target = event.target;
                if (event.type === 'keydown') {
                    if (target?.closest?.('input, textarea, select, [contenteditable="true"]')
                        || !['ArrowLeft', 'ArrowRight', 'Home', 'End', ' ', 'j', 'k', 'l'].includes(event.key)) return;
                } else if (!target?.closest?.('#bilibili-player, .bpx-player-container, bwp-video')) return;
                this.cancelResume();
            };
            this._onSeeking = () => {
                if (!this._resumePending) return;
                const expected = this._resumeExpectedSeconds;
                if (expected === undefined ? this.videoEl.currentTime > 2 : Math.abs(this.videoEl.currentTime - expected) > 1) this.cancelResume();
            };
            this._onResumeReady = () => {
                if (this._resumeStarted && this._resumePending && !this._autoResumeTimer && !this._cancelSeek) this.tryAutoResume();
            };
            this._onPlay = () => {
                HistoryWorkPriority.playing(this.generation, !this.destroyed && this.videoEl?.ended !== true);
                this.hasPlayed = true;
                if ((this.state === 'waiting' || this.state === 'switching') && this.videoEl?.readyState >= 2) this.scheduleMediaConfirm(true, false);
                const snap = this.capture();
                if (snap && snap !== this._savedSnapshot) this.saveProgressDebounced();
            };
            this._onTimeUpdate = () => {
                HistoryWorkPriority.playing(this.generation, this.isActivelyPlaying(this.videoEl));
                if (this.videoEl?.currentTime > 0) this.hasPlayed = true;
                if ((this.state === 'waiting' || this.state === 'switching') && this.trackPlaybackProgress(this.videoEl)) {
                    this.confirmMedia({ allowReadyRecovery: true });
                }
                const snap = this.capture();
                if (snap) {
                    this.backupSnapshotThrottled(snap);
                    this.previewProgressThrottled(snap);
                    if (snap !== this._savedSnapshot) this.saveProgressDebounced();
                }
            };
            this._onPause = () => {
                HistoryWorkPriority.playing(this.generation, false);
                if ((this.state === 'waiting' || this.state === 'switching') && this.videoEl?.currentTime >= MIN_WATCH_SAVE_SECONDS) {
                    this.confirmMedia({ allowReadyRecovery: true });
                }
                this.capture();
                this.persistSnapshot();
            };
            this._onEnded = () => {
                HistoryWorkPriority.playing(this.generation, false);
                if (this.videoEl?.currentTime > 0) this.hasPlayed = true;
                if (this.state === 'waiting' || this.state === 'switching') {
                    this.confirmMedia({ allowReadyRecovery: true });
                }
                this.capture();
                this.persistSnapshot();
            };
            this._onVisibilityChange = () => {
                if (document.visibilityState === 'hidden') {
                    this.capture();
                    this.persistSnapshot();
                } else {
                    this.previewLiveProgress(this.capture() || this._lastKnownState);
                }
            };
            this._onBeforeUnload = () => { HistoryWorkPriority.playing(this.generation, false); this.capture(); this.persistSnapshot(); };
            this._onLoadStart = () => {
                HistoryWorkPriority.playing(this.generation, false);
                if (this._metadataTimer) { clearTimeout(this._metadataTimer); this._metadataTimer = null; this._metadataRecoveryPending = false; }
                this.state = 'switching'; this._mediaGeneration++; this._metadataSeen = false; this._observedPlayTime = null;
                this.suspendResume();
                Utils.log('VideoPlayerObserver loadstart/emptied', `key=${this.bvId || 'none'}`);
            };
            this._onMetadata = () => {
                this._metadataSeen = true;
                this.scheduleMediaConfirm(false, true);
            };
            this._onMediaReady = () => {
                this._onResumeReady();
                if ((this.state === 'waiting' || this.state === 'switching') && this.videoEl?.readyState >= 2) {
                    this.scheduleMediaConfirm(true, false);
                }
            };
            this.backupSnapshotThrottled = Utils.throttle((snap) => {
                if (snap && snap !== this._savedSnapshot) StorageManager.writeBackup(this.ensureSnapshotIdentity(snap));
            }, 5000);
            this.previewProgressThrottled = Utils.throttle((snap) => this.previewLiveProgress(snap), 3000);
            this.saveProgressDebounced = Utils.throttle(() => this.saveProgress(), 15000);
        }
        init() {
            this.bvId = EpisodeResolver.getCurrentKey() || VideoKey.fromUrl(location.href);
            this.startVideoWatch();
            if (this.bvId) this.setupRecord();
        }
        identityMatches() {
            if (this.destroyed || !this.bvId || EpisodeResolver.getCurrentKey() !== this.bvId) return false;
            const base = VideoKey.base(this.bvId);
            const manifest = EpisodeResolver.getPlayerManifest();
            if (manifest) {
                if (base.startsWith('av')) {
                    if (manifest.aid !== undefined && manifest.aid !== null && `av${manifest.aid}` !== base) return false;
                } else if (manifest.bvid && VideoKey.base(manifest.bvid) !== base) {
                    return false;
                }
                if (this.cid && manifest.cid !== undefined && manifest.cid !== null && String(manifest.cid) !== this.cid) return false;
                return true;
            }
            // __INITIAL_STATE__ 在 SPA 跨视频跳转后不会更新，仅在首次加载的同一文档内作为回退校验。
            if (base && base === EpisodeResolver.documentBase) {
                const state = EpisodeResolver.getInitialState();
                const data = state?.videoData;
                if (base.startsWith('av')) {
                    if (data?.aid !== undefined && data?.aid !== null && `av${data.aid}` !== base) return false;
                } else if (data?.bvid && VideoKey.base(data.bvid) !== base) {
                    return false;
                }
                const cid = state?.cid;
                if (this.cid && cid && String(cid) !== this.cid) return false;
            }
            return true;
        }
        setupRecord() {
            if (this.destroyed) return;
            this.prepareResume();
            this.title = this.getConfirmedTitle();
            const record = StorageManager.getRecord(this.bvId);
            if (record) UIComponent.showViewPanel(record, this.bvId);
            this.ensureVisitedRecord();
            this.completeMissingTitle();
            this.waitForVideo().then(video => {
                if (!this.destroyed) this.bindVideo(video);
            }).catch(error => { if (!this.destroyed) Utils.warn('媒体尚未就绪，继续低频发现', error); });
        }
        getCurrentVideo() { return VideoPlayerObserver.findPlayerVideo(); }
        getMediaSource(video = this.videoEl) { return video?.currentSrc || video?.src || ''; }
        isActivelyPlaying(video = this.videoEl) { return !this.destroyed && !!video && video.paused === false && video.ended !== true; }
        getLiveManifestIdentity() {
            const manifest = EpisodeResolver.getPlayerManifest();
            if (!manifest) return null;
            const base = manifest.bvid ? VideoKey.base(manifest.bvid)
                : (manifest.aid !== undefined && manifest.aid !== null ? `av${manifest.aid}` : '');
            const cid = manifest.cid !== undefined && manifest.cid !== null ? String(manifest.cid) : null;
            return { base, cid };
        }
        trackPlaybackProgress(video = this.videoEl) {
            if (!this.isActivelyPlaying(video)) return false;
            const current = video.currentTime;
            if (!Number.isFinite(current) || current <= 0) return false;
            if (this._observedPlayTime === null || current < this._observedPlayTime) {
                this._observedPlayTime = current;
                return false;
            }
            return current - this._observedPlayTime >= 0.5;
        }
        isRetiredMediaReplaced(video, source, retired) {
            if (!retired || retired.key === this.bvId) return true;
            if (this._metadataSeen) return true;
            if (source && source !== retired.source) return true;
            if (video.srcObject && video.srcObject !== retired.srcObject) return true;
            const live = this.getLiveManifestIdentity();
            if (live && retired.cid && live.cid && live.cid === retired.cid) return false;
            if (live && retired.manifestBase && live.base && live.base === retired.manifestBase
                && VideoKey.base(this.bvId) !== retired.manifestBase) return false;
            const duration = video.duration, currentTime = video.currentTime;
            const durationChanged = retired.duration !== null && Number.isFinite(duration) && duration > 0
                && Math.abs(duration - retired.duration) > 1;
            const timeRewound = retired.currentTime !== null && retired.currentTime > 2
                && Number.isFinite(currentTime) && currentTime < retired.currentTime - 1;
            const playbackProgressed = this._observedPlayTime !== null
                && Number.isFinite(currentTime) && currentTime - this._observedPlayTime >= 0.5;
            return durationChanged || timeRewound || playbackProgressed;
        }
        scheduleMediaConfirm(allowReadyRecovery = false, resetTimer = false) {
            if (this.destroyed) return;
            if (allowReadyRecovery) this._metadataRecoveryPending = true;
            if (this._metadataTimer) {
                if (!resetTimer) return;
                clearTimeout(this._metadataTimer);
            }
            this._metadataTimer = setTimeout(() => {
                const recovery = this._metadataRecoveryPending;
                this._metadataTimer = null;
                this._metadataRecoveryPending = false;
                this.confirmMedia({ allowReadyRecovery: recovery });
            }, 500);
        }
        logConfirmReject(reason) {
            if (this._lastConfirmReject === reason) return;
            this._lastConfirmReject = reason;
            Utils.log('VideoPlayerObserver.confirmMedia deferred', `key=${this.bvId || 'none'}`, reason);
        }
        waitForVideo(timeout = 10000) {
            return new Promise((resolve, reject) => {
                const video = this.getCurrentVideo(); if (video) { resolve(video); return; }
                let settled = false;
                const finish = (video, error) => {
                    if (settled) return; settled = true; observer.disconnect(); clearTimeout(timer); this._cancelWait = null;
                    if (error) reject(error); else resolve(video);
                };
                const observer = new MutationObserver(() => { const video = this.getCurrentVideo(); if (video) finish(video); });
                const timer = setTimeout(() => finish(null, new Error('等待媒体超时')), timeout);
                this._cancelWait = () => finish(null, new Error('会话已结束'));
                observer.observe(document.body, { childList: true, subtree: true });
            });
        }
        bindVideo(video) {
            if (!video || this.destroyed || video === this.videoEl) return;
            this.prepareResume(); this.suspendResume();
            this.ensureVisitedRecord();
            this.persistSnapshot(); this.unbindVideoEvents(this.videoEl);
            this.videoEl = video; this._mediaGeneration++; this._metadataSeen = false; this._observedPlayTime = null; this._lastConfirmReject = ''; this.state = 'waiting';
            VideoPlayerObserver.active = this;
            HistoryWorkPriority.playing(this.generation, this.isActivelyPlaying(video));
            this.bindEvents();
            const source = this.getMediaSource(video);
            const retired = VideoPlayerObserver.retired.get(video);
            const hasLiveManifest = !!EpisodeResolver.getPlayerManifest();
            if (!retired
                || (retired.key === this.bvId && retired.source === source && (video.srcObject || null) === (retired.srcObject || null))
                || (retired.key !== this.bvId && hasLiveManifest && this.isRetiredMediaReplaced(video, source, retired))) this.confirmMedia();
        }
        confirmMedia({ allowReadyRecovery = false } = {}) {
            if (!this.identityMatches()) { this.logConfirmReject('identity-mismatch'); return false; }
            if (!this.videoEl || VideoPlayerObserver.isAuxiliaryStreamMedia(this.videoEl)) { this.logConfirmReject('aux-stream-media'); return false; }
            if (this.videoEl.readyState < 1) { this.logConfirmReject(`readyState=${this.videoEl.readyState}`); return false; }
            const source = this.getMediaSource(this.videoEl);
            const retired = VideoPlayerObserver.retired.get(this.videoEl);
            if (retired && retired.key !== this.bvId && !this.isRetiredMediaReplaced(this.videoEl, source, retired)) {
                this.logConfirmReject(`retired-unchanged tag=${(this.videoEl.tagName || '').toLowerCase()} src=${source ? 'set' : 'empty'} meta=${this._metadataSeen}`);
                return false;
            }
            if (this.state === 'switching' && !this._metadataSeen) {
                const readySameVideo = allowReadyRecovery
                    && this.videoEl.readyState >= 2
                    && Number.isFinite(this.videoEl.duration) && this.videoEl.duration > 0;
                if (!readySameVideo) {
                    this.logConfirmReject(`switching-wait-meta readyState=${this.videoEl.readyState} recovery=${allowReadyRecovery}`);
                    return false;
                }
            }
            this.state = 'bound'; this._source = source; this._srcObject = this.videoEl.srcObject || null;
            this._observedPlayTime = null; this._lastConfirmReject = ''; this._lastCaptureSkip = '';
            if (this._metadataTimer) { clearTimeout(this._metadataTimer); this._metadataTimer = null; this._metadataRecoveryPending = false; }
            if ((this.videoEl.paused === false || this.videoEl.ended === true) && this.videoEl.currentTime > 0) this.hasPlayed = true;
            const manifest = EpisodeResolver.getPlayerManifest();
            const initialState = VideoKey.base(this.bvId) === EpisodeResolver.documentBase ? EpisodeResolver.getInitialState() : null;
            const liveCid = manifest?.cid ?? initialState?.cid;
            this.cid = liveCid !== undefined && liveCid !== null ? String(liveCid) : null;
            const durText = Number.isFinite(this.videoEl.duration) ? Math.round(this.videoEl.duration) : String(this.videoEl.duration);
            Utils.log('VideoPlayerObserver.confirmMedia bound',
                `key=${this.bvId}`, `tag=${(this.videoEl.tagName || '').toLowerCase()}`,
                `cid=${this.cid || 'none'}`, `src=${source ? 'set' : 'empty'}`,
                `srcObj=${this._srcObject ? 'set' : 'none'}`, `dur=${durText}`,
                `wrap=${VideoPlayerObserver.isMainPlayerContainerMedia(this.videoEl)}`,
                `readyState=${this.videoEl.readyState}`, `meta=${this._metadataSeen}`, `recovery=${allowReadyRecovery}`);
            this.title = this.getConfirmedTitle() || this.title;
            this.ensureVisitedRecord();
            this.completeMissingTitle();
            this.beginResume();
            return true;
        }
        prepareResume() {
            if (this._resumePrepared || !this.bvId) return;
            this._resumePrepared = true;
            const record = StorageManager.getRecord(this.bvId);
            this._resumeRecord = record ? { ...record } : null;
            this._resumeEpoch = StorageManager._store.epoch; this._resumePruneKey = StorageManager._store.pruneKey;
            const seconds = Utils.resumeSeconds(record?.currentTime);
            this._resumePending = CONFIG.resumeMode === 'auto' && record?.status === RECORD_STATUS.WATCHED
                && seconds !== null && seconds >= MIN_RESUME_SECONDS;
            if (this._resumePending) {
                document.addEventListener('pointerdown', this._onResumeInput, true);
                document.addEventListener('keydown', this._onResumeInput, true);
            }
        }
        resumeValid(video, generation) {
            return this.state === 'bound' && this.identityMatches() && this.videoEl === video
                && video === this.getCurrentVideo() && this._mediaGeneration === generation
                && this.getMediaSource(video) === this._source
                && (video.srcObject || null) === this._srcObject;
        }
        hasExplicitStart() {
            const url = new URL(location.href);
            return url.searchParams.has('t') || url.searchParams.has('start_progress') || /(?:^#|[?&])t=/.test(url.hash);
        }
        beginResume() {
            if (this._resumeFinished || this._resumeStarted) return;
            const video = this.videoEl, generation = this._mediaGeneration;
            const valid = () => this.resumeValid(video, generation);
            // 用户已经点选的跨页续播优先于设置及链接中的默认起播位置。
            if (UIComponent.getPendingSeek(this.bvId)) {
                this.cancelResume();
                this._cancelSeek = UIComponent.applyPendingSeek(this.bvId, video, valid);
                return;
            }
            if (this.hasExplicitStart()) { this.cancelResume(); return; }
            if (CONFIG.resumeMode !== 'auto') {
                this._resumeFinished = true;
                const latest = CONFIG.resumeMode === 'prompt' ? EpisodeResolver.getLatestRecord(VideoKey.base(this.bvId)) : null;
                if (latest) this._cancelPrompt = UIComponent.showResumePrompt(latest, () => {
                    this.cancelResume();
                    if (valid()) this._cancelSeek = UIComponent.seekVideo(video, 0, { isValid: valid, play: true });
                }, valid);
                return;
            }
            if (!this._resumePending) { this.cancelResume(); return; }
            this._resumeStarted = true;
            this._autoResumeTimeout = setTimeout(() => this.cancelResume(), 4500);
            // 给站点初始化及原生续播留出短暂窗口，期间用户操作可直接取消。
            this._autoResumeTimer = setTimeout(() => { this._autoResumeTimer = null; this.tryAutoResume(); }, 350);
        }
        tryAutoResume() {
            const video = this.videoEl, generation = this._mediaGeneration;
            const valid = () => this.resumeValid(video, generation);
            if (!this._resumePending || this._resumeFinished) return;
            if (!valid() || this.hasExplicitStart() || CONFIG.resumeMode !== 'auto' || this._resumeEpoch !== StorageManager._store.epoch
                || this._resumePruneKey !== StorageManager._store.pruneKey
                || StorageManager.getRecord(this.bvId)?.status !== RECORD_STATUS.WATCHED) { this.cancelResume(); return; }
            const seconds = Utils.resumeSeconds(this._resumeRecord?.currentTime), duration = video.duration;
            if (!Number.isFinite(duration) || duration <= 0 || video.readyState < 1) return;
            if (seconds === null || seconds < MIN_RESUME_SECONDS || seconds >= duration
                || duration - seconds < Math.min(10, duration * .05)
                || video.currentTime > 2) { this.cancelResume(); return; }
            if (video.seeking) return;
            this._resumeExpectedSeconds = seconds;
            this._cancelSeek = UIComponent.seekVideo(video, seconds, { isValid: () => valid() && !this.hasExplicitStart() && CONFIG.resumeMode === 'auto',
                onSuccess: () => {
                    this._resumePending = false; this._resumeFinished = true;
                    clearTimeout(this._autoResumeTimeout); this.removeResumeInput();
                    const notice = UIComponent.toast(`已恢复至 ${this._resumeRecord.currentTime}`, 'success', 5000);
                    this._resumeNotice = notice;
                    const button = document.createElement('button'); button.textContent = '从头播放'; notice.appendChild(button);
                    button.addEventListener('click', () => {
                        if (!valid()) { notice.remove(); return; }
                        this.cancelResume();
                        this._cancelSeek = UIComponent.seekVideo(video, 0, { isValid: valid });
                    });
                },
                onFailure: () => { this.cancelResume(); }
            });
        }
        removeResumeInput() {
            document.removeEventListener('pointerdown', this._onResumeInput, true);
            document.removeEventListener('keydown', this._onResumeInput, true);
        }
        suspendResume() {
            clearTimeout(this._autoResumeTimer); clearTimeout(this._autoResumeTimeout);
            this._autoResumeTimer = null;
            this._resumeExpectedSeconds = undefined;
            this._cancelSeek?.(); this._cancelSeek = null;
            this._resumeNotice?.remove();
            if (!this._resumeFinished) this._resumeStarted = false;
        }
        cancelResume() {
            this._resumePending = false; this._resumeFinished = true;
            this.suspendResume(); this.removeResumeInput(); this._cancelPrompt?.();
        }
        ensureVisitedRecord() {
            // 访问身份来自当前路由，不等待媒体确认，也不读取旧媒体的时间或标题。
            if (this.destroyed || !this.bvId || EpisodeResolver.getCurrentKey() !== this.bvId || this._visitedSaved || StorageManager.getRecord(this.bvId)) return;
            this._visitedSaved = true;
            const title = this.getConfirmedTitle();
            const visited = { status: RECORD_STATUS.VISITED, currentTime: '', percent: '', savedAt: Utils.formatTime(), title };
            UIComponent.showViewPanel({ ...visited, status: '正在保存访问记录…' }, this.bvId);
            StorageManager.saveRecord(this.bvId, visited, true, { source: 'visit' })
                .then(() => {
                    if (!this.destroyed && EpisodeResolver.getCurrentKey() === this.bvId) {
                        const record = StorageManager.getRecord(this.bvId);
                        if (record) UIComponent.showViewPanel(record, this.bvId);
                        this.completeMissingTitle();
                    }
                })
                .catch(error => {
                    this._visitedSaved = false; Utils.warn('访问记录保存失败', error);
                    if (!this.destroyed && EpisodeResolver.getCurrentKey() === this.bvId) UIComponent.showViewPanel({ ...visited, status: '访问记录保存失败，等待重试', savedAt: '' }, this.bvId);
                });
        }
        completeMissingTitle(allowLookup = false) {
            if (this.destroyed || !this.bvId || EpisodeResolver.getCurrentKey() !== this.bvId || this._titlePending) return;
            const key = this.bvId, base = VideoKey.base(key);
            const info = this._fetchedTitleInfo || EpisodeResolver.getTitleInfo(base);
            const title = this.getConfirmedTitle(info);
            // 先让站点完成切换。低频检查仍不能区分主标题与分 P 时，每个播放会话最多按编号查询一次。
            if (allowLookup && (!title || !info.totalPages) && !this._titleLookupStarted && typeof GM_xmlhttpRequest === 'function') {
                this._titleLookupStarted = true;
                return EpisodeResolver.fetchTitleInfo(base).then(async result => {
                    await this._titlePending;
                    if (this.destroyed || this.bvId !== key || EpisodeResolver.getCurrentKey() !== key) return;
                    this._fetchedTitleInfo = result;
                    return this.completeMissingTitle();
                }).catch(error => Utils.warn('未能获取视频标题', error));
            }
            if (!title) return;
            this.title = title;
            const current = StorageManager.getRecord(this.bvId);
            const fixes = [];
            for (const [key, partTitle] of info.parts) {
                const record = StorageManager.getRecord(key);
                if (!record || record.title === partTitle) continue;
                const clean = EpisodeResolver.cleanTitle(record.title);
                if (!clean || clean === info.title || clean === partTitle)
                    fixes.push({ key, record: { title: partTitle }, expectedTitle: record.title });
            }
            const singleVideo = key === base && info.totalPages === 1 && !!info.title;
            if (current && !info.parts.has(key) && current.title !== title && (singleVideo || !current.title))
                fixes.push({ key, record: { title }, expectedTitle: current.title });
            // 单 P 元数据很小，继续随播放器低频核对，兼容站点先改编号、稍后才替换主标题。
            const checked = info.totalPages > 1 && info.parts.has(key);
            if (!fixes.length) {
                if (current?.title && checked) this._titleCheckedKey = `${key}:${StorageManager._dataVersion}`;
                return;
            }
            this._titlePending = StorageManager.saveRecords(fixes, true, { source: 'title' })
                .then(() => {
                    if (!this.destroyed && EpisodeResolver.getCurrentKey() === this.bvId) {
                        const record = StorageManager.getRecord(this.bvId);
                        if (record) UIComponent.showViewPanel(record, this.bvId);
                        if (checked && record?.title === title) this._titleCheckedKey = `${key}:${StorageManager._dataVersion}`;
                    }
                })
                .catch(error => Utils.warn('标题补全失败，稍后重试', error))
                .finally(() => { this._titlePending = null; });
            return this._titlePending;
        }
        getConfirmedTitle(info = this._fetchedTitleInfo || EpisodeResolver.getTitleInfo(VideoKey.base(this.bvId))) {
            if (this.destroyed || EpisodeResolver.getCurrentKey() !== this.bvId) return '';
            const base = VideoKey.base(this.bvId);
            if (info.parts.has(this.bvId)) return EpisodeResolver.resolvePartTitle(this.bvId, StorageManager.getRecord(this.bvId)?.title, info);
            const needsPart = this.bvId !== base || info.totalPages > 1;
            if (!needsPart && info.title) return info.title;
            // 列表可按分 P 键补标题。整页通用的 h1 和 meta 只在初次加载且身份一致时使用。
            const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute?.('href');
            const ogUrl = document.querySelector('meta[property="og:url"]')?.getAttribute?.('content');
            const urls = [canonical, ogUrl].filter(Boolean);
            const state = EpisodeResolver.getInitialState(), stateId = state?.videoData?.bvid || state?.bvid;
            const verifiedDocument = base === EpisodeResolver.documentBase && (!stateId || VideoKey.base(stateId) === base)
                && urls.length > 0 && urls.every(url => VideoKey.base(VideoKey.fromUrl(url)) === base);
            if (needsPart) {
                if (!info.confirmed && !verifiedDocument) return '';
                const item = EpisodeResolver.getItems().find(item => !item.guessedPage && item.key === this.bvId && item.title &&
                    (item.el.matches?.('.video-pod__list.section .simple-base-item.page-item, .bpx-player-ctrl-eplist-multi-menu-item')
                    || /^\d+$/.test(item.cid)));
                if (!item) return '';
                info.parts.set(this.bvId, EpisodeResolver.cleanTitle(item.title));
                return EpisodeResolver.resolvePartTitle(this.bvId, StorageManager.getRecord(this.bvId)?.title, info);
            }
            if (!verifiedDocument) return '';
            const heading = document.querySelector('h1.video-title, h1[title]');
            const title = heading?.getAttribute?.('title') || heading?.textContent
                || document.querySelector('meta[property="og:title"]')?.getAttribute?.('content');
            return typeof title === 'string' ? EpisodeResolver.cleanTitle(title) : '';
        }
        ensureSnapshotIdentity(snapshot) {
            if (!snapshot) return null;
            if (!snapshot.transactionId) snapshot.transactionId = StorageManager._store.transactionId();
            if (!snapshot.version) snapshot.version = StorageManager.sampleVersion();
            return snapshot;
        }
        capture() {
            if (this._resumePending || this.state !== 'bound' || !this.identityMatches() || !this.videoEl || !this.hasPlayed) return null;
            if (this.getMediaSource(this.videoEl) !== this._source || (this.videoEl.srcObject || null) !== this._srcObject) {
                const current = this.videoEl.currentTime;
                this.state = 'switching'; this._mediaGeneration++; this._metadataSeen = false;
                this._observedPlayTime = this.isActivelyPlaying(this.videoEl) && Number.isFinite(current) && current > 0 ? current : null;
                Utils.log('VideoPlayerObserver source changed -> switching', `key=${this.bvId || 'none'}`);
                return null;
            }
            const current = this.videoEl.currentTime, duration = this.videoEl.duration;
            if (!Number.isFinite(current) || !Number.isFinite(duration) || duration <= 0 || current < MIN_WATCH_SAVE_SECONDS) return null;
            const seconds = Math.floor(current), percent = Math.min(100, Math.round(current / duration * 100)) + '%';
            if (this._lastKnownState?.seconds === seconds && this._lastKnownState.mediaGeneration === this._mediaGeneration
                && this._lastKnownState.epoch === StorageManager._store.epoch && this._lastKnownState.pruneKey === StorageManager._store.pruneKey
                && this._lastKnownState.value.percent === percent && this._lastKnownState.value.title === this.title) return this._lastKnownState;
            const pad = n => String(n).padStart(2, '0');
            const h = Math.floor(seconds / 3600);
            const time = (h ? pad(h) + ':' : '') + pad(Math.floor(seconds % 3600 / 60)) + ':' + pad(seconds % 60);
            this._lastKnownState = { key: this.bvId, seconds, mediaGeneration: this._mediaGeneration,
                epoch: StorageManager._store.epoch, pruneKey: StorageManager._store.pruneKey,
                transactionId: null, version: null, value: {
                v: 3, status: RECORD_STATUS.WATCHED, currentTime: time, percent,
                savedAt: Utils.formatTime(), title: this.title
            } };
            return this._lastKnownState;
        }
        previewLiveProgress(snapshot = this._lastKnownState) {
            if (!snapshot || document.visibilityState === 'hidden' || this._lastSaveFailed || this._saveTask) return;
            if (!this._savedSnapshot || this._savedSnapshot.key !== this.bvId || snapshot.key !== this.bvId) return;
            if (this.state !== 'bound' || !this.identityMatches() || snapshot.mediaGeneration !== this._mediaGeneration) return;
            if (snapshot.epoch !== StorageManager._store.epoch || snapshot.pruneKey !== StorageManager._store.pruneKey) return;
            UIComponent.updateViewPanelProgress({
                ...snapshot.value,
                savedAt: this._savedSnapshot.value?.savedAt || ''
            }, snapshot.key);
        }
        persistSnapshot(snapshot = this._lastKnownState) {
            if (!snapshot || snapshot === this._savedSnapshot || snapshot === this._savingSnapshot || snapshot === this._pendingSnapshot)
                return this._saveTask || Promise.resolve();
            this.ensureSnapshotIdentity(snapshot);
            StorageManager.writeBackup(snapshot); this._pendingSnapshot = snapshot;
            if (this._saveTask) { VideoPlayerObserver.metrics.coalesced++; return this._saveTask; }
            // 最多一个写入在途、一个最新采样待存；慢扩展不再积压每个旧采样。
            const flush = async () => {
                while (this._pendingSnapshot) {
                    const next = this._pendingSnapshot; this._pendingSnapshot = null; this._savingSnapshot = next;
                    if (next.epoch !== StorageManager._store.epoch || next.pruneKey !== StorageManager._store.pruneKey) {
                        StorageManager.clearBackupIfMatch(next.key, next.transactionId);
                        this._savingSnapshot = null; continue;
                    }
                    VideoPlayerObserver.metrics.activeSaves++;
                    try {
                        const count = await StorageManager.saveRecord(next.key, next.value, true, { version: next.version, transactionId: next.transactionId });
                        StorageManager.clearBackupIfMatch(next.key, next.transactionId);
                        this._lastSaveFailed = false;
                        if (count > 0) {
                            this._savedSnapshot = next; VideoPlayerObserver.metrics.completed++;
                            // 新采样不妨碍显示已确认进度；离开路由或切换媒体后旧结果不能覆盖新界面。
                            if (this.identityMatches() && this.state === 'bound' && next.mediaGeneration === this._mediaGeneration
                                && next.epoch === StorageManager._store.epoch && next.pruneKey === StorageManager._store.pruneKey)
                                UIComponent.updateViewPanelProgress(next.value, next.key);
                        }
                    } catch (error) {
                        this._lastSaveFailed = true;
                        VideoPlayerObserver.metrics.failed++;
                        Utils.error('播放进度保存失败，保留原采样备份', error);
                    }
                    finally { this._savingSnapshot = null; VideoPlayerObserver.metrics.activeSaves--; }
                }
            };
            this._saveTask = flush().finally(() => {
                this._saveTask = null;
                if (this._pendingSnapshot) {
                    const next = this._pendingSnapshot; this._pendingSnapshot = null;
                    return this.persistSnapshot(next);
                }
            });
            return this._saveTask;
        }
        saveProgress() { this.capture(); return this.persistSnapshot(); }
        startVideoWatch() {
            if (this.videoWatchInterval) return;
            this.videoWatchInterval = setInterval(() => {
                if (this.destroyed) return;
                const activeKey = EpisodeResolver.getCurrentKey();
                if (this.bvId && activeKey && activeKey !== this.bvId) { this.state = 'switching'; this.onIdentityChange?.(); return; }
                if (!this.bvId) { this.bvId = EpisodeResolver.getCurrentKey(); if (this.bvId) this.setupRecord(); }
                if (this.bvId && this._titleCheckedKey !== `${this.bvId}:${StorageManager._dataVersion}`) this.completeMissingTitle(true);
                const video = this.getCurrentVideo();
                HistoryWorkPriority.playing(this.generation, this.isActivelyPlaying(video));
                if (video !== this.videoEl) this.bindVideo(video);
                if (video && (this.state === 'waiting' || this.state === 'switching')) {
                    const progressed = this.trackPlaybackProgress(video);
                    const allowReadyRecovery = progressed || (video.readyState >= 2 && (this._metadataSeen || video.ended === true));
                    if (this.state === 'waiting' || this._metadataSeen || allowReadyRecovery) {
                        this.confirmMedia({ allowReadyRecovery });
                    }
                }
                if (video && this.isActivelyPlaying(video)) {
                    this.hasPlayed = true;
                    const snap = this.capture();
                    if (snap) {
                        this._lastCaptureSkip = '';
                        this.backupSnapshotThrottled(snap);
                        this.previewProgressThrottled(snap);
                        if (snap !== this._savedSnapshot) this.saveProgressDebounced();
                    } else if (this.state === 'bound') {
                        const skipReason = `cur=${Number.isFinite(video.currentTime) ? Math.floor(video.currentTime) : String(video.currentTime)} dur=${Number.isFinite(video.duration) ? Math.round(video.duration) : String(video.duration)} resume=${!!this._resumePending}`;
                        if (this._lastCaptureSkip !== skipReason) {
                            this._lastCaptureSkip = skipReason;
                            Utils.log('VideoPlayerObserver.capture skipped', `key=${this.bvId || 'none'}`, skipReason);
                        }
                    }
                } else if (video && video.ended === true && this.state === 'bound' && this.hasPlayed) {
                    const snap = this.capture();
                    if (snap && snap !== this._savedSnapshot) this.persistSnapshot(snap);
                }
            }, 5000);
        }
        bindEvents() {
            for (const [event, fn] of this.events()) this.videoEl.addEventListener(event, fn);
            window.addEventListener('beforeunload', this._onBeforeUnload);
            document.addEventListener('visibilitychange', this._onVisibilityChange);
        }
        events() {
            return [
                ['play', this._onPlay], ['playing', this._onMediaReady], ['timeupdate', this._onTimeUpdate],
                ['pause', this._onPause], ['ended', this._onEnded], ['loadstart', this._onLoadStart],
                ['emptied', this._onLoadStart], ['loadedmetadata', this._onMetadata], ['loadeddata', this._onMediaReady],
                ['seeking', this._onSeeking], ['seeked', this._onResumeReady], ['durationchange', this._onResumeReady],
                ['canplay', this._onMediaReady]
            ];
        }
        unbindVideoEvents(video) { if (video) for (const [event, fn] of this.events()) video.removeEventListener(event, fn); }
        destroy() {
            if (this.destroyed) return;
            this.destroyed = true;
            const wasBound = this.state === 'bound';
            this.state = 'destroyed';
            HistoryWorkPriority.playing(this.generation, false);
            if (this.videoEl && (wasBound || !VideoPlayerObserver.retired.has(this.videoEl))) {
                const duration = this.videoEl.duration, currentTime = this.videoEl.currentTime;
                VideoPlayerObserver.retired.set(this.videoEl, {
                    key: this.bvId,
                    source: wasBound ? this._source : this.getMediaSource(this.videoEl),
                    srcObject: wasBound ? this._srcObject : (this.videoEl.srcObject || null),
                    cid: this.cid,
                    manifestBase: VideoKey.base(this.bvId),
                    duration: Number.isFinite(duration) && duration > 0 ? duration : null,
                    currentTime: Number.isFinite(currentTime) ? currentTime : null
                });
            }
            this.persistSnapshot(); this.unbindVideoEvents(this.videoEl);
            window.removeEventListener('beforeunload', this._onBeforeUnload);
            document.removeEventListener('visibilitychange', this._onVisibilityChange);
            this._cancelWait?.(); this.cancelResume();
            if (VideoPlayerObserver.active === this) VideoPlayerObserver.active = null;
            clearInterval(this.videoWatchInterval); clearTimeout(this._metadataTimer); this._metadataTimer = null; this._metadataRecoveryPending = false;
        }
    }

    // --- DOM监控与渲染层 ---
    const MultiPageHistoryPreview = {
        anchor: null, panel: null, menu: null, evolvedMenuHost: null, showTimer: null, hideTimer: null, closingPanel: null, removeTimer: null, initialized: false,
        titleRequest: null, titleFeedback: null,
        cardSelector: `.bili-video-card, .video-card, .video-page-card-small, .video-page-card, .card-box, .history-card, .header-history-card, .header-fav-card, .header-dynamic__box--right, .watchlater-card, .watch-later-card, .favorite-card, .fav-video-list .small-item, .fav-video-list .video-item, .watch-later-list .av-item, .watch-later-list .video-item, ${ENDING_RECOMMEND_ITEM_SELECTOR}, ${EVOLVED_HEADER_CARD_SELECTOR}`,
        coverSelector: '.bili-video-card__cover, .bili-cover-card__cover, .bili-cover-card, .cover-container, .cover, .header-history-video__image, .header-fav-card__image, .bpx-player-ending-related-item-img',
        actionSelector: 'button, [role="button"], [role="menuitem"], input, [class*="delete"], [class*="remove"], [aria-haspopup="menu"], .be-dropdown, .more, .more-btn, .more-button, .more-icon, .card-more, .bili-video-card__more, .bili-cover-card__more',
        getCard(anchor) {
            if (!anchor) return null;
            const card = anchor.closest(this.cardSelector);
            if (card) return card;
            // 收藏夹／稍后再看的变体：封面和同一视频的独立标题链接共同确定卡片边界。
            const base = anchor.dataset.bvhMultiBase;
            for (let parent = anchor.parentElement, depth = 0; parent && parent !== document.body && depth < 4; parent = parent.parentElement, depth++) {
                const links = Array.from(parent.querySelectorAll(VIDEO_LINK_SELECTOR));
                if (links.filter(link => link.querySelector('img, picture')).length > 1) break;
                if (links.some(link => link !== anchor && !anchor.contains(link) && !link.querySelector('img, picture')
                    && VideoKey.base(VideoKey.fromUrl(link.href)) === base && link.textContent.trim())) return parent;
            }
            return anchor;
        },
        getCover(anchor, card = this.getCard(anchor)) {
            if (!card) return null;
            const marked = anchor?._bvhMarkParent;
            const cover = anchor?.querySelector(this.coverSelector) || card.querySelector(this.coverSelector);
            return marked?.querySelector('img') || anchor?.querySelector('img') || cover?.querySelector('img')
                || marked?.querySelector('picture') || anchor?.querySelector('picture') || cover
                || card.querySelector('img, picture');
        },
        init() {
            if (this.initialized) return;
            this.initialized = true;
            const actions = this.actionSelector;
            const find = (node, event) => {
                const anchor = node?.closest?.('[data-bvh-multi-base]')
                    || node?.closest?.(this.cardSelector)?.querySelector('[data-bvh-multi-base]');
                if (!anchor) return null;
                if (node.closest(actions)) return null;
                const cover = this.getCover(anchor);
                if (!cover) return null;
                if (!event?.type.startsWith('pointer')) return (node.closest('a, [tabindex]') || node).contains(cover) ? anchor : null;
                const rect = cover.getBoundingClientRect();
                return event.clientX >= rect.left && event.clientX < rect.right && event.clientY >= rect.top && event.clientY < rect.bottom ? anchor : null;
            };
            const inside = node => !!node && !!this.panel?.contains(node);
            const enter = event => {
                if (!CONFIG.showMultiPageHistory) return;
                if (inside(event.target)) { clearTimeout(this.hideTimer); return; }
                const anchor = find(event.target, event);
                if (!anchor) {
                    const card = this.getCard(this.anchor);
                    if (card && card.contains(event.target)) {
                        const cover = this.getCover(this.anchor, card)?.getBoundingClientRect();
                        const action = event.target.closest(actions);
                        if (action || (this.panel?.dataset.cardBelow !== 'true' && this.panel?.dataset.inline !== 'true'
                            && (!event.type.startsWith('pointer') || !cover || event.clientY >= cover.bottom))) this.hide();
                    }
                    return;
                }
                clearTimeout(this.hideTimer);
                if (anchor === this.anchor) return;
                this.hide(); this.anchor = anchor;
                this.showTimer = setTimeout(() => this.show(), 180);
            };
            const leave = event => {
                if (!CONFIG.showMultiPageHistory) return;
                if (inside(event.relatedTarget) || (this.anchor && find(event.relatedTarget, event) === this.anchor)) return;
                // 下方展示时允许经过标题区域移入详情，但原生删除等操作仍立即让开。
                if ((this.panel?.dataset.cardBelow === 'true' || this.panel?.dataset.inline === 'true') && this.getCard(this.anchor)?.contains(event.relatedTarget)
                    && !event.relatedTarget.closest(actions)) return;
                // 禁用正在请求的按钮会触发 focusout，不能把这当作用户移出了详情。
                if (event.type === 'focusout' && (this.panel?.matches(':hover') || (this.titleRequest && inside(event.target)))) return;
                clearTimeout(this.hideTimer);
                this.hideTimer = setTimeout(() => this.hide(), 120);
            };
            document.addEventListener('pointerover', enter);
            document.addEventListener('pointerout', leave);
            document.addEventListener('focusin', enter);
            document.addEventListener('focusout', leave);
            document.addEventListener('keydown', event => { if (event.key === 'Escape') this.hide(); });
            window.addEventListener('scroll', event => {
                if (inside(event.target)) return;
                if (this.menu?.contains(event.target) && event.target.contains?.(this.anchor)) {
                    if (this.panel?.dataset.inline !== 'true') this.place();
                    return;
                }
                this.hide();
            }, true);
            window.addEventListener('resize', () => this.hide());
            StorageManager.onDataChange(change => {
                if (!CONFIG.showMultiPageHistory) { this.hide(); return; }
                if (!this.anchor) return;
                if (change.fullReset || change.settingsChanged || change.changedBases?.has(this.anchor.dataset.bvhMultiBase)) this.show();
            });
        },
        show() {
            if (!CONFIG.showMultiPageHistory) { this.hide(); return; }
            const anchor = this.anchor;
            if (!anchor?.isConnected || !anchor.dataset.bvhMultiBase) { this.hide(); return; }
            const titleInfo = EpisodeResolver.getTitleInfo(anchor.dataset.bvhMultiBase);
            const rows = StorageManager.getRelatedKeys(anchor.dataset.bvhMultiBase)
                .map(key => ({ key, record: StorageManager.getRecord(key) })).filter(row => row.record)
                .map(({ key, record }) => ({ key, record: { ...record, title: EpisodeResolver.resolvePartTitle(key, record.title, titleInfo) } }))
                .sort((a, b) => VideoKey.page(a.key) - VideoKey.page(b.key));
            if (!rows.length || (rows.length === 1 && VideoKey.page(rows[0].key) === 1)) { this.hide(); return; }
            if (!this.panel) {
                clearTimeout(this.removeTimer); this.closingPanel?.remove(); this.closingPanel = null;
                this.panel = document.createElement('section'); this.panel.id = 'bvh-multi-history';
                this.panel.className = 'bvh-multi-history'; this.panel.setAttribute('role', 'region'); this.panel.setAttribute('aria-label', '分 P 观看记录');
                this.panel.addEventListener('click', event => {
                    if (!event.target.closest('[data-refresh-titles]')) return;
                    event.preventDefault(); event.stopPropagation(); this.refreshTitles();
                });
                const evolvedMenu = anchor.closest(EVOLVED_HEADER_POPOVER_SELECTOR);
                this.evolvedMenuHost = evolvedMenu?.closest('.custom-navbar-item') || null;
                if (this.evolvedMenuHost) this.evolvedMenuHost.dataset.bvhMultiOpen = 'true';
                // Evolved 的 popup-container 宽高为零，定位与内嵌高度取实际 popup。
                this.menu = evolvedMenu ? (anchor.closest('.popup') || evolvedMenu) : anchor.closest(HEADER_POPOVER_SELECTOR);
                if (!evolvedMenu) {
                    for (let parent = this.menu?.parentElement?.closest(HEADER_POPOVER_SELECTOR); parent; parent = parent.parentElement?.closest(HEADER_POPOVER_SELECTOR)) this.menu = parent;
                }
                // 保留在原菜单的 DOM 内，移入详情仍属于菜单的悬停范围。
                // 顶层展示避免被菜单的滚动裁切或 transform 限制，也不触发其他菜单关闭。
                (evolvedMenu ? this.menu : this.menu ? anchor.parentElement : document.body).append(this.panel);
                if (this.menu) {
                    if (typeof this.panel.showPopover === 'function') {
                        this.panel.setAttribute('popover', 'manual');
                        try { this.panel.showPopover(); }
                        catch { this.showInline(); }
                    } else this.showInline();
                }
                // 保留页面原有的辅助说明；关闭时只移除本浮层的 ID。
                const ids = (anchor.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
                anchor.setAttribute('aria-describedby', [...new Set([...ids, this.panel.id])].join(' '));
            }
            const dark = CONFIG.floatingTheme === 'dark', panel = this.panel;
            const vars = { paper: dark ? '#202631' : '#fffdf9', ink: dark ? '#f3f6fa' : '#243040',
                muted: dark ? '#a4b1c1' : '#78838f', line: dark ? '#ffffff1a' : '#e8ecef', accent: CONFIG.floatingAccentColor,
                soft: `${CONFIG.floatingAccentColor}14`, surface: dark ? '#ffffff06' : '#f4f6f7',
                progress: `${CONFIG.floatingAccentColor}99`, complete: dark ? '#9bc3ae' : '#507b65', error: dark ? '#efa79a' : '#b24d42' };
            for (const [name, value] of Object.entries(vars)) panel.style.setProperty(`--bvh-multi-${name}`, value);
            const esc = Utils.escapeHTML;
            const titles = rows.map(({ record }) => String(record.title || '').trim()).filter(Boolean);
            const sharedTitle = titles.length > 1 && titles.every(title => title === titles[0]) ? titles[0] : '';
            panel.dataset.sharedTitle = String(!!sharedTitle);
            if (!panel.querySelector('.bvh-multi-rows')) panel.innerHTML = `<div class="bvh-multi-heading"><span><span class="bvh-multi-icon">${workbenchIcon('history')}</span><strong>分 P 观看记录</strong></span><div class="bvh-multi-tools"><small></small><button type="button" class="bvh-multi-refresh" data-refresh-titles title="从 B 站获取当前视频最新的分 P 标题">刷新标题</button></div></div><div class="bvh-multi-rows"></div><div class="bvh-multi-note" role="status" aria-live="polite">仅显示本地已记录的分 P</div>`;
            const list = panel.querySelector('.bvh-multi-rows'), oldScrollTop = list.scrollTop;
            const top = list.getBoundingClientRect().top;
            const visible = Array.from(list.children).find(row => row.getBoundingClientRect().bottom > top);
            const visibleOffset = visible ? visible.getBoundingClientRect().top - top : 0;
            panel.querySelector('.bvh-multi-heading small').textContent = `${rows.length} 条记录`;
            let heading = panel.querySelector('.bvh-multi-video-title');
            if (sharedTitle) {
                if (!heading) { heading = document.createElement('div'); heading.className = 'bvh-multi-video-title'; heading.append(document.createElement('span')); list.before(heading); }
                const text = heading.firstElementChild;
                if (text.textContent !== sharedTitle) { text.textContent = sharedTitle; text.title = sharedTitle; }
            } else heading?.remove();
            const nodes = new Map(Array.from(list.children, row => [row.dataset.key, row]));
            rows.forEach(({ key, record }, index) => {
                const raw = String(record.percent || ''), value = /^\d+(?:\.\d+)?%$/.test(raw) ? Number(raw.slice(0, -1)) : NaN;
                const progress = record.status === RECORD_STATUS.WATCHED && value >= 0 && value <= 100 ? value : null;
                const percent = progress === null ? '' : `${progress}%`;
                const complete = progress === 100;
                const check = complete ? '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 8 3 3 6-6"/></svg>' : '';
                const markup = `<span class="bvh-multi-page">P${VideoKey.page(key)}</span><div class="bvh-multi-detail">${record.title && !sharedTitle ? `<div class="bvh-multi-title" title="${esc(record.title)}">${esc(record.title)}</div>` : ''}<div class="bvh-multi-status"><span>${esc(record.status || '观看记录')}${record.currentTime ? ` · ${esc(record.currentTime)}` : ''}</span><strong>${check}${esc(percent)}</strong></div>${percent ? `<div class="bvh-multi-track"><span style="width:${progress}%"></span></div>` : ''}<time>${esc(record.savedAt || '暂无记录时间')}</time></div>`;
                const row = nodes.get(key) || document.createElement('div');
                row.className = 'bvh-multi-row'; row.dataset.key = key; row.dataset.complete = String(complete);
                if (row._bvhMarkup !== markup) { row.innerHTML = markup; row._bvhMarkup = markup; }
                if (list.children[index] !== row) list.insertBefore(row, list.children[index] || null);
                nodes.delete(key);
            });
            for (const row of nodes.values()) row.remove();
            // 保留正在阅读的分 P 及其相对位置，标题换行或记录增删也不把列表重置到顶部。
            if (visible?.isConnected) list.scrollTop += visible.getBoundingClientRect().top - list.getBoundingClientRect().top - visibleOffset;
            else list.scrollTop = oldScrollTop;
            this.syncTitleControls();
            this.place();
        },
        syncTitleControls() {
            const button = this.panel?.querySelector('[data-refresh-titles]');
            if (!button) return;
            const base = this.anchor?.dataset.bvhMultiBase, busy = !!this.titleRequest;
            button.disabled = busy; button.setAttribute('aria-busy', String(busy));
            button.textContent = busy ? (this.titleRequest.base === base ? '刷新中…' : '请稍候') : '刷新标题';
            const feedback = this.titleFeedback?.base === base ? this.titleFeedback : null;
            const note = this.panel.querySelector('.bvh-multi-note'), message = feedback?.message || '仅显示本地已记录的分 P';
            if (note.textContent !== message) note.textContent = message;
            note.dataset.state = feedback?.state || '';
        },
        refreshTitles() {
            if (this.titleRequest) return this.titleRequest.promise;
            const base = this.anchor?.dataset.bvhMultiBase;
            if (!base) return Promise.resolve();
            clearTimeout(this.hideTimer);
            const request = { base, promise: null };
            this.titleRequest = request;
            this.titleFeedback = { base, state: '', message: '正在从 B 站获取最新分 P 标题…' }; this.syncTitleControls();
            request.promise = (async () => {
                try {
                    const info = await EpisodeResolver.fetchTitleInfo(base);
                    await StorageManager.initializeForKeys([base]); await StorageManager._syncIfStale();
                    const fixes = []; let matched = 0;
                    for (const key of StorageManager.getRelatedKeys(base)) {
                        const record = StorageManager.getRecord(key), title = info.totalPages === 1 && key === base ? info.title : info.parts.get(key);
                        if (!record || !title) continue;
                        matched++;
                        if (record.title !== title) fixes.push({ key, record: { title }, expectedTitle: record.title });
                    }
                    if (!matched) throw new Error('未找到已有记录对应的分 P，已保留原标题');
                    const count = fixes.length ? await StorageManager.saveRecords(fixes, true, { source: 'part-title' }) : 0;
                    const message = !fixes.length ? '标题已是最新' : count ? `已更新 ${count} 条分 P 标题` : '记录已变化，请再次刷新标题';
                    this.titleFeedback = { base, state: 'success', message };
                    if (this.anchor?.dataset.bvhMultiBase === base) this.show();
                    else UIComponent.toast(message, 'success');
                } catch (error) {
                    this.titleFeedback = { base, state: 'error', message: `刷新失败：${error.message}` };
                    if (this.anchor?.dataset.bvhMultiBase !== base) UIComponent.toast(this.titleFeedback.message, 'error');
                } finally {
                    if (this.titleRequest === request) this.titleRequest = null;
                    this.syncTitleControls();
                }
            })();
            return request.promise;
        },
        showInline() {
            this.panel.removeAttribute('popover'); this.panel.removeAttribute('data-side');
            this.panel.style.removeProperty('left'); this.panel.style.removeProperty('top'); this.panel.style.removeProperty('width');
            this.panel.style.maxHeight = `${Math.max(100, Math.min(430, this.menu.clientHeight - 16, window.innerHeight - 16))}px`;
            // Evolved 卡片内部使用固定网格；详情放到整张卡片之后，避免挤乱标题和 UP 信息。
            this.panel.dataset.inline = 'true';
            this.getCard(this.anchor).after(this.panel);
        },
        place() {
            if (!this.anchor || !this.panel) return;
            const rect = this.anchor.getBoundingClientRect(), panel = this.panel;
            const width = document.documentElement.clientWidth, height = window.innerHeight;
            if (panel.dataset.inline === 'true') return;
            if (this.menu) {
                const menu = this.menu.getBoundingClientRect();
                const leftSpace = Math.max(0, menu.left - 16), rightSpace = Math.max(0, width - menu.right - 16);
                const side = rightSpace >= 340 || rightSpace >= leftSpace ? 'right' : 'left';
                const available = side === 'right' ? rightSpace : leftSpace;
                if (available < 240) { this.showInline(); return; }
                panel.style.width = `${Math.min(340, available)}px`; panel.dataset.side = side;
                const bounds = panel.getBoundingClientRect();
                panel.style.left = `${side === 'right' ? menu.right + 8 : menu.left - bounds.width - 8}px`;
                panel.style.top = `${Math.max(8, Math.min(rect.top, height - bounds.height - 8))}px`;
                return;
            }
            const cardElement = this.getCard(this.anchor), cover = this.getCover(this.anchor, cardElement)?.getBoundingClientRect();
            if (cardElement && cover) {
                const card = cardElement.getBoundingClientRect().toJSON(), list = panel.querySelector('.bvh-multi-rows'), scrollTop = list.scrollTop;
                // 部分原生操作按钮略超出卡片边框，侧边浮层及其悬停桥也要让开。
                cardElement.querySelectorAll(this.actionSelector).forEach(action => {
                    const box = action.getBoundingClientRect();
                    if (!box.width || !box.height) return;
                    card.left = Math.min(card.left, box.left); card.right = Math.max(card.right, box.right);
                    card.top = Math.min(card.top, box.top); card.bottom = Math.max(card.bottom, box.bottom);
                });
                card.height = card.bottom - card.top;
                // 每次从正常尺寸测量，不能沿用上次窄空间留下的高度；临时测量后恢复阅读位置。
                panel.style.removeProperty('width'); panel.style.removeProperty('max-height');
                const bounds = panel.getBoundingClientRect();
                const leftSpace = card.left - 16, rightSpace = width - card.right - 16;
                let lastColumn = false;
                for (let parent = cardElement.parentElement, depth = 0; parent && parent !== document.body && depth < 4; parent = parent.parentElement, depth++) {
                    const peers = new Set(Array.from(parent.querySelectorAll(`${this.cardSelector}, [data-bvh-multi-base]`), item => this.getCard(item)));
                    const row = Array.from(peers).filter(item => item && item !== cardElement && !item.contains(cardElement) && !cardElement.contains(item))
                        .map(item => item.getBoundingClientRect()).filter(box => box.width && box.height && Math.abs(box.top - card.top) < Math.min(box.height, card.height) / 2);
                    if (!row.length) continue;
                    lastColumn = row.some(box => box.right <= card.left) && !row.some(box => box.left >= card.right);
                    break;
                }
                // 列表最右列向内展开，即使列表右侧仍留有大片页面空白。
                const preferLeft = lastColumn || (cover.left + cover.width / 2 > width / 2);
                const sides = preferLeft ? ['left', 'right'] : ['right', 'left'];
                const makeSide = (side, size) => ({ side, width: size, height: bounds.height,
                    left: side === 'right' ? card.right + 8 : card.left - size - 8,
                    top: Math.max(8, Math.min(cover.top, height - bounds.height - 8)) });
                const left = Math.max(8, Math.min(cover.left, width - bounds.width - 8));
                const vertical = [
                    { left, top: card.bottom + 8, width: bounds.width, height: height - card.bottom - 16, below: true },
                    { left, top: 8, width: bounds.width, height: card.top - 16, below: false }
                ];
                // 只避让当前卡片；邻卡不能把正常详情切成封面高度的一条窄带。
                let position = sides.filter(side => (side === 'left' ? leftSpace : rightSpace) >= bounds.width)
                    .map(side => makeSide(side, bounds.width))[0];
                if (!position) {
                    const side = sides.find(side => (side === 'left' ? leftSpace : rightSpace) >= 240);
                    if (side) position = makeSide(side, Math.min(bounds.width, side === 'left' ? leftSpace : rightSpace));
                }
                if (!position) {
                    const full = vertical.find(pos => pos.height >= bounds.height);
                    if (full) position = { ...full, height: bounds.height, top: full.below ? full.top : card.top - bounds.height - 8 };
                }
                if (!position) {
                    const available = vertical.sort((a, b) => b.height - a.height)[0];
                    if (available.height >= 180) position = { ...available, height: Math.min(bounds.height, available.height) };
                }
                if (!position) { this.hide(); return; }
                panel.style.width = `${position.width}px`; panel.style.maxHeight = `${position.height}px`;
                panel.dataset.cardBelow = String(!!position.below);
                if (position.side) panel.dataset.side = position.side; else panel.removeAttribute('data-side');
                panel.style.left = `${position.left}px`; panel.style.top = `${position.top}px`;
                list.scrollTop = scrollTop;
                return;
            }
            const bounds = panel.getBoundingClientRect();
            let top = rect.bottom + 8;
            if (top + bounds.height > height - 8) top = rect.top - bounds.height - 8;
            panel.style.left = `${Math.max(8, Math.min(rect.left, width - bounds.width - 8))}px`;
            panel.style.top = `${Math.max(8, Math.min(top, height - bounds.height - 8))}px`;
        },
        hide() {
            clearTimeout(this.showTimer); clearTimeout(this.hideTimer);
            if (this.evolvedMenuHost) delete this.evolvedMenuHost.dataset.bvhMultiOpen;
            this.evolvedMenuHost = null;
            clearTimeout(this.removeTimer); this.closingPanel?.remove(); this.closingPanel = null;
            if (this.anchor && this.panel) {
                const ids = (this.anchor.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== this.panel.id);
                if (ids.length) this.anchor.setAttribute('aria-describedby', ids.join(' '));
                else this.anchor.removeAttribute('aria-describedby');
            }
            const panel = this.panel;
            if (panel && CONFIG.showMultiPageHistory && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                panel.style.setProperty('--bvh-multi-exit-opacity', getComputedStyle(panel).opacity);
                panel.removeAttribute('id'); panel.setAttribute('aria-hidden', 'true'); panel.classList.add('bvh-multi-leaving');
                this.closingPanel = panel;
                this.removeTimer = setTimeout(() => { panel.remove(); if (this.closingPanel === panel) this.closingPanel = null; }, 140);
            } else panel?.remove();
            this.panel = null; this.anchor = null; this.menu = null;
        }
    };

    class DOMWatcher {
        constructor() {
            this.intersectionObserver = null;
            this.rootObserver = null;
            this.contentObservers = new Map();
            this.processedLinks = new WeakSet();
            this.visibleElements = new Set();
            this.observedElements = new Set();
            this.pendingLinks = new Set();
            this.pendingPlaylistItems = new Set();
            this.pendingRescanRoots = new Map();
            this.flushScheduled = false;
            this.relatedKeysCache = new Map();
            this._initialScanInProgress = false;
            this.pageMode = this.getPageMode();
            this.scheduleHeaderPopoverRefresh = Utils.debounce(() => this.refreshHeaderPopoverCards(), 120);
            this.schedulePlaylistRefresh = Utils.debounce(() => this.refreshPlaylistItems(), 120);
            this.scheduleEndingRecommendRefresh = Utils.debounce(() => this.enqueueLinks(document.querySelectorAll(ENDING_RECOMMEND_ITEM_SELECTOR)), 120);
            this.scheduleObserverRootRefresh = Utils.debounce(() => this.refreshObserverRoots(), 180);
            this.scheduleFullRescan = Utils.debounce(() => this.flushRescanRoots(), DOM_RESCAN_DELAY);
            this.schedulePruneDisconnected = Utils.debounce(() => this.pruneDisconnected(), 1000);
            this.initIntersectionObserver();
            this.initMutationObserver();
            MultiPageHistoryPreview.init();
            document.addEventListener('pointerover', (e) => {
                if (e.target?.closest?.(HEADER_POPOVER_SELECTOR)) {
                    this.scheduleHeaderPopoverRefresh();
                }
            }, true);
            document.addEventListener('click', (e) => {
                if (e.target?.closest?.(HEADER_POPOVER_SELECTOR)) {
                    this.scheduleHeaderPopoverRefresh();
                    setTimeout(() => this.scheduleHeaderPopoverRefresh(), 450);
                }
            }, true);
            Utils.log('DOMWatcher constructed', `mode=${this.pageMode}`);

            // 事件驱动而非定时盲扫
            this._unsubscribe = StorageManager.onDataChange((change) => {
                const start = performance.now();
                let processed = 0;
                let removed = 0;
                this.relatedKeysCache.clear();
                this.visibleElements.forEach(el => {
                    if (document.contains(el)) {
                        const base = VideoKey.base(this.getVideoKeyFromLink(el) || el._bvhLastVideoKey);
                        if (change.fullReset || change.settingsChanged || change.changedBases.has(base)) this.enqueueElement(el);
                        processed++;
                    } else {
                        this.visibleElements.delete(el);
                        this.intersectionObserver.unobserve(el);
                        this.pendingLinks.delete(el); this.pendingPlaylistItems.delete(el);
                        removed++;
                    }
                });
                Utils.log('DOMWatcher data-change refresh', `visible=${this.visibleElements.size}`, `processed=${processed}`, `removed=${removed}`);
                Utils.logSlow('DOMWatcher data-change refresh', start, `processed=${processed}`, 50);
            });
        }

        initIntersectionObserver() {
            this.intersectionObserver = new IntersectionObserver((entries) => {
                const start = performance.now();
                let enterCount = 0;
                let leaveCount = 0;
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        this.visibleElements.add(entry.target);
                        this.enqueueElement(entry.target);
                        enterCount++;
                    } else {
                        this.visibleElements.delete(entry.target);
                        leaveCount++;
                    }
                });
                Utils.logEvery('intersectionBatches', 20, `entries=${entries.length}`, `enter=${enterCount}`, `leave=${leaveCount}`, `visible=${this.visibleElements.size}`);
                Utils.logSlow('DOMWatcher IntersectionObserver batch', start, `entries=${entries.length} enter=${enterCount}`, 50);
            }, { rootMargin: '200px 0px' });
            Utils.log('DOMWatcher IntersectionObserver initialized');
        }

        isHeaderPopoverNode(el) {
            return !!(el?.matches?.(HEADER_POPOVER_SELECTOR) || el?.closest?.(HEADER_POPOVER_SELECTOR));
        }

        isSkippedHeaderNode(el) {
            return !!(el?.closest?.(HEADER_SELECTOR) && !this.isHeaderPopoverNode(el) && !el?.querySelector?.(HEADER_POPOVER_SELECTOR));
        }

        isHeaderPopoverVideoLink(el) {
            return !!el?.matches?.(HEADER_POPOVER_VIDEO_LINK_SELECTOR);
        }

        getHeaderPopoverCover(el) {
            if (!this.isHeaderPopoverVideoLink(el)) return null;
            if (el.matches(EVOLVED_HEADER_VIDEO_LINK_SELECTOR)) {
                return el.matches('a.video-card') ? el.querySelector('.cover-container') : el;
            }
            return el.querySelector('.cover, .header-history-video__image, .header-fav-card__image');
        }

        getPageMode() {
            return /\/(video|v|medialist\/play|list)\//.test(location.href) || /[?&]bvid=/.test(location.href) || EpisodeResolver.getInitialState()?.bvid
                ? 'video'
                : 'list';
        }

        isIgnoredPlayerMutationTarget(node) {
            const el = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
            if (!el) return false;
            if (!el.closest?.('#bilibili-player, .bpx-player-container')) return false;
            if (el.closest?.('.bpx-player-ending-related, .bpx-player-ctrl-eplist')) return false;
            if (el.querySelector?.('.bpx-player-ending-related, .bpx-player-ctrl-eplist')) return false;
            return true;
        }

        refreshForRoute() {
            MultiPageHistoryPreview.hide();
            this.pruneDisconnected();
            const nextMode = this.getPageMode();
            if (nextMode !== this.pageMode) {
                Utils.log('DOMWatcher mode changed', `from=${this.pageMode}`, `to=${nextMode}`, `url=${location.href}`);
                this.pageMode = nextMode;
                this.disconnectContentObservers();
            }
            this.relatedKeysCache.clear();
            EpisodeResolver._invalidateItemsCache();
            this.refreshObserverRoots();
            this.scanExistingLinks();
        }

        initMutationObserver() {
            this.rootObserver = new MutationObserver((mutations) => {
                if (MultiPageHistoryPreview.anchor && !MultiPageHistoryPreview.anchor.isConnected) MultiPageHistoryPreview.hide();
                const start = performance.now();
                let shouldRefreshRoots = false;
                let shouldRefreshHeaderPopoverCards = false;
                let hasRelevantRemoval = false;
                let childListCount = 0;
                let addedNodeCount = 0;
                mutations.forEach(m => {
                    if (m.type !== 'childList') return;
                    if (this.isIgnoredPlayerMutationTarget(m.target)) return;
                    if (m.removedNodes.length) hasRelevantRemoval = true;
                    childListCount++;
                    m.addedNodes.forEach(node => {
                        addedNodeCount++;
                        if (node.nodeType !== Node.ELEMENT_NODE) return;
                        if (node.matches?.('[class*="bvh-"]') || node.closest?.('[class*="bvh-"]')) return;
                        if (node.matches?.(HEADER_POPOVER_SELECTOR) || node.querySelector?.(HEADER_POPOVER_SELECTOR)) {
                            shouldRefreshHeaderPopoverCards = true;
                        }
                        const discoverySelector = this.pageMode === 'video'
                            ? `${VIDEO_OBSERVER_ROOT_SELECTOR}, ${HEADER_POPOVER_SELECTOR}`
                            : OBSERVER_ROOT_DISCOVERY_SELECTOR;
                        if (node.matches?.(discoverySelector) || node.querySelector?.(discoverySelector)) {
                            shouldRefreshRoots = true;
                        }
                    });
                });
                if (hasRelevantRemoval) this.schedulePruneDisconnected();
                if (shouldRefreshRoots) this.scheduleObserverRootRefresh();
                if (shouldRefreshHeaderPopoverCards) this.scheduleHeaderPopoverRefresh();
                const cost = performance.now() - start;
                if (shouldRefreshRoots || shouldRefreshHeaderPopoverCards || cost >= 50) {
                    Utils.logEvery('rootMutationBatches', 50, `mode=${this.pageMode}`, `mutations=${mutations.length}`, `child=${childListCount}`, `nodes=${addedNodeCount}`, `refreshRoots=${shouldRefreshRoots}`, `headerPopover=${shouldRefreshHeaderPopoverCards}`, `cost=${cost.toFixed(1)}ms`);
                }
                Utils.logSlow('DOMWatcher root MutationObserver batch', start, `mutations=${mutations.length} child=${childListCount}`, 50);
            });
            this.rootObserver.observe(document.body, {
                childList: true,
                subtree: true
            });
            Utils.log('DOMWatcher root MutationObserver initialized: root discovery only');
            this.refreshObserverRoots();
        }

        getObserverRoots() {
            const selector = this.pageMode === 'video' ? VIDEO_OBSERVER_ROOT_SELECTOR : LIST_OBSERVER_ROOT_SELECTOR;
            const roots = new Set();
            document.querySelectorAll(selector).forEach(root => roots.add(root));
            document.querySelectorAll(HEADER_POPOVER_SELECTOR).forEach(root => roots.add(root));
            if (this.pageMode !== 'video' && roots.size === 0 && document.body) {
                roots.add(document.body);
            }
            return Array.from(roots).filter(root => {
                if (!root || !document.contains(root)) return false;
                if (root.matches?.('[class*="bvh-"]') || root.closest?.('[class*="bvh-"]')) return false;
                if (this.pageMode === 'video' && root === document.body) return false;
                if (this.isSkippedHeaderNode(root)) return false;
                return true;
            });
        }

        disconnectContentObservers() {
            this.contentObservers.forEach(observer => observer.disconnect());
            this.contentObservers.clear();
        }

        refreshObserverRoots() {
            const start = performance.now();
            let removed = 0;
            this.contentObservers.forEach((observer, root) => {
                if (!document.contains(root) || (this.pageMode === 'video' && root === document.body)) {
                    observer.disconnect();
                    this.contentObservers.delete(root);
                    removed++;
                }
            });

            let added = 0;
            this.getObserverRoots().forEach(root => {
                if (this.observeContentRoot(root)) added++;
            });
            Utils.log('DOMWatcher.refreshObserverRoots', `mode=${this.pageMode}`, `roots=${this.contentObservers.size}`, `added=${added}`, `removed=${removed}`, `cost=${(performance.now() - start).toFixed(1)}ms`);
            Utils.logSlow('DOMWatcher.refreshObserverRoots', start, `mode=${this.pageMode} roots=${this.contentObservers.size}`, 50);
        }

        observeContentRoot(root) {
            if (!root || this.contentObservers.has(root)) return false;
            if (this.pageMode === 'video' && root === document.body) return false;
            if (this.isSkippedHeaderNode(root)) return false;

            for (const existingRoot of this.contentObservers.keys()) {
                if (existingRoot !== root && existingRoot.contains(root) && !this.isHeaderPopoverNode(root)) {
                    return false;
                }
            }

            const observer = new MutationObserver(mutations => this.handleContentMutations(mutations, root));
            const endingRoot = root.matches(ENDING_RECOMMEND_ROOT_SELECTOR);
            const headerPopoverRoot = this.isHeaderPopoverNode(root);
            observer.observe(root, { childList: true, subtree: true, ...(endingRoot
                ? { attributes: true, attributeFilter: ['href', 'data-bvid', 'data-aid', 'style'], characterData: true }
                : headerPopoverRoot ? { attributes: true, attributeFilter: ['href'] } : {}) });
            this.contentObservers.set(root, observer);
            if (!this._initialScanInProgress) {
                this.rescanContentRoot(root, 'observe root');
            }
            return true;
        }

        handleContentMutations(mutations, root) {
            const start = performance.now();
            const links = new Set();
            const playlistItems = new Set();
            let shouldRefreshHeaderPopoverCards = false;
            let childListCount = 0;
            let addedNodeCount = 0;
            let limited = false;

            mutations.forEach(m => {
                if (limited) return;
                const target = m.target.nodeType === Node.ELEMENT_NODE ? m.target : m.target.parentElement;
                if (target?.closest?.('[class*="bvh-"]')) return;
                if (m.type === 'attributes' && m.attributeName === 'style'
                    && !target?.matches?.(`${ENDING_RECOMMEND_ITEM_SELECTOR}, .bpx-player-ending-related-item-img`)) return;
                // 菜单搜索/切换时会复用链接，也可能仅替换封面子节点。
                if (this.isHeaderPopoverNode(target)) {
                    const card = target?.closest?.('a');
                    if (this.isHeaderPopoverVideoLink(card) || card?._bvhLastVideoKey) links.add(card);
                }
                const endingItem = target?.closest?.(ENDING_RECOMMEND_ITEM_SELECTOR);
                if (endingItem) links.add(endingItem);
                if (m.type !== 'childList') return;
                childListCount++;
                m.addedNodes.forEach(node => {
                    if (limited) return;
                    addedNodeCount++;
                    if (node.nodeType !== Node.ELEMENT_NODE) return;
                    const result = this.collectWorkFromNode(node, links, playlistItems);
                    if (result.headerPopover) shouldRefreshHeaderPopoverCards = true;
                    if (links.size + playlistItems.size >= DOM_MUTATION_WORK_LIMIT) {
                        limited = true;
                    }
                });
            });

            if (limited) {
                Utils.warn('DOMWatcher content mutation limited, schedule rescan', `mode=${this.pageMode}`, `root=${Utils.describeElement(root)}`, `links=${links.size}`, `playlist=${playlistItems.size}`);
                this.requestContentRescan(root, 'mutation limit');
            } else {
                this.enqueueLinks(links);
                this.enqueuePlaylistItems(playlistItems);
            }
            if (playlistItems.size > 0) this.schedulePlaylistRefresh();
            // 右侧推荐晚于结束卡片加载时，补齐无 href 卡片的身份与标签。
            if (links.size > 0 && !root.matches(ENDING_RECOMMEND_ROOT_SELECTOR)) this.scheduleEndingRecommendRefresh();
            if (shouldRefreshHeaderPopoverCards) this.scheduleHeaderPopoverRefresh();

            const cost = performance.now() - start;
            const hasWork = links.size > 0 || playlistItems.size > 0 || shouldRefreshHeaderPopoverCards || limited;
            if (hasWork || cost >= 50) {
                Utils.logEvery('mutationBatches', 20, `mode=${this.pageMode}`, `mutations=${mutations.length}`, `child=${childListCount}`, `nodes=${addedNodeCount}`, `links=${links.size}`, `playlist=${playlistItems.size}`, `limited=${limited}`, `headerPopover=${shouldRefreshHeaderPopoverCards}`, `cost=${cost.toFixed(1)}ms`);
            }
            Utils.logSlow('DOMWatcher content MutationObserver batch', start, `mode=${this.pageMode} child=${childListCount} links=${links.size} playlist=${playlistItems.size} limited=${limited}`, 50);
        }

        collectWorkFromNode(node, links, playlistItems) {
            if (node.matches?.('[class*="bvh-"]') || node.closest?.('[class*="bvh-"]')) {
                return { headerPopover: false };
            }
            if (this.isSkippedHeaderNode(node)) {
                return { headerPopover: false };
            }

            const selfIsRelevantLink = node.matches?.(VIDEO_LINK_SELECTOR);
            const selfIsPlaylistItem = node.matches?.(PLAYLIST_ITEM_SELECTOR);
            const selfIsHeaderPopover = node.matches?.(HEADER_POPOVER_SELECTOR);
            const selfIsHeaderPopoverCard = node.matches?.(HEADER_POPOVER_VIDEO_LINK_SELECTOR);
            const hasRelevantChild = node.querySelector?.(MUTATION_RELEVANT_SELECTOR);
            if (!selfIsRelevantLink && !selfIsPlaylistItem && !selfIsHeaderPopover && !selfIsHeaderPopoverCard && !hasRelevantChild) {
                return { headerPopover: false };
            }

            if (selfIsRelevantLink) {
                links.add(node);
            }
            if (node.querySelectorAll) {
                node.querySelectorAll(VIDEO_LINK_SELECTOR).forEach(link => links.add(link));
                node.querySelectorAll(PLAYLIST_ITEM_SELECTOR).forEach(item => playlistItems.add(item));
            }
            if (selfIsPlaylistItem) {
                playlistItems.add(node);
            }

            const headerPopover = !!(selfIsHeaderPopover || selfIsHeaderPopoverCard || node.querySelector?.(HEADER_POPOVER_SELECTOR) || node.querySelector?.(HEADER_POPOVER_VIDEO_LINK_SELECTOR));
            return { headerPopover };
        }

        rescanContentRoot(root, reason = 'manual') {
            if (!root || !document.contains(root)) return;
            if (this.pageMode === 'video' && root === document.body) return;
            const start = performance.now();
            const links = new Set();
            const playlistItems = new Set();
            this.collectExistingFromRoot(root, links, playlistItems);
            this.enqueueLinks(links);
            this.enqueuePlaylistItems(playlistItems);
            if (links.size > 0 && !root.matches(ENDING_RECOMMEND_ROOT_SELECTOR)) this.scheduleEndingRecommendRefresh();
            Utils.log('DOMWatcher.rescanContentRoot', `mode=${this.pageMode}`, `reason=${reason}`, `root=${Utils.describeElement(root)}`, `links=${links.size}`, `playlist=${playlistItems.size}`, `cost=${(performance.now() - start).toFixed(1)}ms`);
            Utils.logSlow('DOMWatcher.rescanContentRoot', start, `mode=${this.pageMode} root=${Utils.describeElement(root)} links=${links.size} playlist=${playlistItems.size}`, 50);
        }

        requestContentRescan(root, reason = 'queued') {
            if (!root || !document.contains(root)) return;
            this.pendingRescanRoots.set(root, reason);
            this.scheduleFullRescan();
        }

        flushRescanRoots() {
            const roots = Array.from(this.pendingRescanRoots.entries());
            this.pendingRescanRoots.clear();
            roots.forEach(([root, reason]) => this.rescanContentRoot(root, reason));
            if (roots.length > 0) {
                Utils.log('DOMWatcher.flushRescanRoots', `count=${roots.length}`);
            }
        }

        collectExistingFromRoot(root, links, playlistItems) {
            if (!root || this.isSkippedHeaderNode(root)) return;
            if (root.matches?.(VIDEO_LINK_SELECTOR)) links.add(root);
            if (root.querySelectorAll) root.querySelectorAll(VIDEO_LINK_SELECTOR).forEach(link => links.add(link));
            if (root.matches?.(PLAYLIST_ITEM_SELECTOR)) playlistItems.add(root);
            if (root.querySelectorAll) root.querySelectorAll(PLAYLIST_ITEM_SELECTOR).forEach(item => playlistItems.add(item));
        }

        enqueueElement(el) {
            if (!el) return;
            if (el.matches?.(PLAYLIST_ITEM_SELECTOR)) {
                this.enqueuePlaylistItems([el]);
            } else {
                this.enqueueLinks([el]);
            }
        }

        enqueueLinks(links) {
            links.forEach(link => {
                if (!link || !document.contains(link)) return;
                if (link.matches?.(PLAYLIST_ITEM_SELECTOR)) {
                    this.enqueuePlaylistItems([link]);
                    return;
                }
                this.observeLink(link);
                this.pendingLinks.add(link);
            });
            this.scheduleQueueFlush();
        }

        enqueuePlaylistItems(items) {
            items.forEach(item => {
                if (!item || !document.contains(item)) return;
                this.observePlaylistItem(item);
                // 发现节点只注册观察；滚动进入视口附近后才解析身份和渲染。
                if (this.visibleElements.has(item)) this.pendingPlaylistItems.add(item);
            });
            this.scheduleQueueFlush();
        }

        scheduleQueueFlush() {
            if (this.flushScheduled || (this.pendingLinks.size === 0 && this.pendingPlaylistItems.size === 0)) return;
            this.flushScheduled = true;
            const run = (deadline) => this.flushQueues(deadline);
            if (typeof requestIdleCallback === 'function') {
                requestIdleCallback(run, { timeout: DOM_IDLE_TIMEOUT });
            } else {
                setTimeout(() => run(null), 0);
            }
        }

        flushQueues(deadline) {
            this.flushScheduled = false;
            const start = performance.now();
            let links = 0;
            let playlist = 0;
            let processedTotal = 0;
            const hasBudget = () => {
                if (processedTotal === 0) return true;
                if (performance.now() - start >= DOM_PROCESS_TIME_BUDGET) return false;
                if (deadline && typeof deadline.timeRemaining === 'function') return deadline.timeRemaining() > 3;
                return true;
            };
            const take = (set) => {
                const next = set.values().next().value;
                set.delete(next);
                return next;
            };

            while (this.pendingPlaylistItems.size > 0 && playlist < DOM_PLAYLIST_BATCH_SIZE && hasBudget()) {
                const item = take(this.pendingPlaylistItems);
                if (item && document.contains(item) && this.visibleElements.has(item)) this.processPlaylistItem(item);
                playlist++;
                processedTotal++;
            }
            while (this.pendingLinks.size > 0 && links < DOM_LINK_BATCH_SIZE && hasBudget()) {
                const link = take(this.pendingLinks);
                if (link && document.contains(link)) this.processLink(link);
                links++;
                processedTotal++;
            }

            if (links > 0 || playlist > 0) {
                Utils.logEvery('domProcessBatches', 20, `mode=${this.pageMode}`, `links=${links}`, `playlist=${playlist}`, `pendingLinks=${this.pendingLinks.size}`, `pendingPlaylist=${this.pendingPlaylistItems.size}`, `cost=${(performance.now() - start).toFixed(1)}ms`);
            }
            if (this.pendingLinks.size > 0 || this.pendingPlaylistItems.size > 0) {
                this.scheduleQueueFlush();
            }
        }

        observeLink(el) {
            if (this.isSkippedHeaderNode(el)) return;
            if (!this.processedLinks.has(el) && this.isValidLink(el)) {
                this.processedLinks.add(el);
                this.observedElements.add(el);
                this.intersectionObserver.observe(el);
                Utils.logEvery('observedLinks', 100, Utils.describeElement(el), el.href || '');
            }
        }

        scanExistingLinks() {
            const done = Utils.debugTime('DOMWatcher.scanExistingLinks');
            this._initialScanInProgress = true;
            try {
                this.refreshObserverRoots();
                const links = new Set();
                const playlistItems = new Set();
                const roots = Array.from(this.contentObservers.keys());
                roots.forEach(root => this.collectExistingFromRoot(root, links, playlistItems));
                this.enqueueLinks(links);
                this.enqueuePlaylistItems(playlistItems);
                this.refreshHeaderPopoverCards();
                done(`mode=${this.pageMode} roots=${this.contentObservers.size} links=${links.size} playlist=${playlistItems.size} visible=${this.visibleElements.size}`);
            } finally {
                this._initialScanInProgress = false;
            }
        }

        // 注册新条目，仅刷新视口附近的标签；屏幕外条目由 IntersectionObserver 补齐。
        refreshPlaylistItems() {
            const done = Utils.debugTime('DOMWatcher.refreshPlaylistItems');
            const items = document.querySelectorAll(PLAYLIST_ITEM_SELECTOR);
            let processed = 0;
            this.enqueuePlaylistItems(items);
            items.forEach(item => { if (this.visibleElements.has(item)) processed++; });
            done(`items=${items.length} processed=${processed}`);
        }

        // 头部弹窗会复用卡片节点并改写 href / 图片 / 标题，必须绕过 WeakSet 直接刷新
        refreshHeaderPopoverCards() {
            const done = Utils.debugTime('DOMWatcher.refreshHeaderPopoverCards');
            const cards = document.querySelectorAll(HEADER_POPOVER_VIDEO_LINK_SELECTOR);
            let processed = 0;
            cards.forEach(card => {
                if (card.href) {
                    this.observeLink(card);
                    this.pendingLinks.add(card);
                    processed++;
                }
            });
            this.scheduleQueueFlush();
            done(`cards=${cards.length} processed=${processed}`);
        }

        getVideoKeyFromLink(el) {
            if (!el) return '';
            const directKey = VideoKey.fromUrl(el.href);
            if (directKey || !el.matches?.(ENDING_RECOMMEND_ITEM_SELECTOR)) return directKey;
            const dataKey = VideoKey.fromText(el.getAttribute('data-bvid'))
                || VideoKey.fromText(el.getAttribute('data-aid') ? `av${el.getAttribute('data-aid')}` : '');
            if (dataKey) return dataKey;

            // 结束推荐只有背景封面和标题，通过右侧推荐的真实链接解析身份，不按排列顺序猜测。
            const cover = this.getEndingRecommendCoverPath(el.querySelector('.bpx-player-ending-related-item-img')?.style.backgroundImage);
            const title = el.querySelector('.bpx-player-ending-related-item-title')?.textContent.trim();
            if (!cover || !title) return '';
            const keys = new Set();
            document.querySelectorAll('.video-page-card-small, .video-page-card').forEach(card => {
                const img = card.querySelector('img');
                const cardCover = this.getEndingRecommendCoverPath(img?.getAttribute('src') || img?.getAttribute('data-src'));
                const titleNode = card.querySelector('.title');
                const cardTitle = (titleNode?.getAttribute('title') || titleNode?.textContent || '').trim();
                if (cover !== cardCover || title !== cardTitle) return;
                const link = card.querySelector('a[href*="/video/"], a[href*="/v/"], a[href*="bvid="]');
                const key = VideoKey.fromUrl(link?.href);
                if (key) keys.add(key);
            });
            return keys.size === 1 ? keys.values().next().value : '';
        }

        getEndingRecommendCoverPath(value) {
            if (!value) return '';
            const url = String(value).replace(/^url\(["']?/, '').replace(/["']?\)$/, '');
            try { return new URL(url, location.href).pathname.split('@')[0]; }
            catch (e) { return ''; }
        }

        removeExistingMark(el) {
            if (MultiPageHistoryPreview.anchor === el) MultiPageHistoryPreview.hide();
            if (el.dataset) delete el.dataset.bvhMultiBase;
            el._bvhTag?.remove(); el._bvhBar?.remove();
            el._bvhTag = null; el._bvhBar = null; el._bvhMarkParent = null; el._bvhSignature = null;
            const existingTags = el.querySelectorAll('.bvh-tag, .bvh-tag-small, .bvh-tag-big');
            existingTags.forEach(tag => tag.remove());
            const existingBars = el.querySelectorAll('.bvh-progress-bar');
            existingBars.forEach(bar => bar.remove());
        }

        pruneDisconnected() {
            for (const set of [this.visibleElements, this.observedElements, this.pendingLinks, this.pendingPlaylistItems]) {
                for (const el of set) if (!el.isConnected) {
                    set.delete(el);
                    this.processedLinks.delete(el);
                    this.intersectionObserver.unobserve(el);
                }
            }
            for (const root of this.pendingRescanRoots.keys()) if (!root.isConnected) this.pendingRescanRoots.delete(root);
        }

        isValidLink(el) {
            const href = el.href;
            if (el.matches?.(ENDING_RECOMMEND_ITEM_SELECTOR)) return true;
            if (!href || !this.getVideoKeyFromLink(el)) return false;
            const isHeaderPopoverLink = this.isHeaderPopoverVideoLink(el);

            if (this.isHeaderPopoverNode(el) && !isHeaderPopoverLink) {
                return false;
            }

            if (el.closest(HEADER_SELECTOR) && !isHeaderPopoverLink) {
                return false;
            }

            if (el.closest('.bili-footer, #biliMainFooter')) {
                return false;
            }

            const historyCard = el.closest('.history-card');
            if (historyCard && !el.closest('.bili-video-card__cover, .bili-cover-card')) {
                return false;
            }

            // 排除头像链接（头像子元素可能尚未渲染，需多重判断）
            if (el.querySelector('.bili-avatar')) return false;
            if (el.classList.contains('header-dynamic-avatar')) return false;
            if (el.closest('.bili-avatar, .header-dynamic-avatar')) return false;
            // 排除指向用户空间 dynamic 的链接（头像/用户名链接）
            if (/space\.bilibili\.com\/\d+\/dynamic/.test(href)) return false;

            if (isHeaderPopoverLink) {
                return true;
            }

            // 直接包含封面图的链接
            if (el.querySelector('img') || el.querySelector('picture') || el.querySelector('.bili-dyn-card-video__cover .bili-awesome-img')) {
                return true;
            }

            // 视频页右侧推荐 / 各种卡片容器内的链接（图片可能在 <a> 外部或懒加载）
            if (el.closest('.history-card, .video-page-card-small, .video-page-card, .bili-video-card, .video-card, .card-box, .rcmd-list, .next-play, .rec-list')) {
                return true;
            }

            // 常见的卡片链接 class
            if (el.classList.contains('card-box') || el.classList.contains('bili-video-card__image--wrap')) {
                return true;
            }

            return false;
        }

        // --- 合集播放列表项处理 ---
        observePlaylistItem(el) {
            if (!this.processedLinks.has(el)) {
                this.processedLinks.add(el);
                this.observedElements.add(el);
                this.intersectionObserver.observe(el);
                Utils.logEvery('observedPlaylistItems', 50, Utils.describeElement(el));
            }
        }

        getPlaylistItemInfo(el) {
            if (!el) return null;
            if (el.matches('.video-pod__list.section .simple-base-item.page-item')) {
                const parent = el.closest('.video-pod__item[data-key]');
                const baseKey = VideoKey.fromText(parent?.getAttribute('data-key'));
                if (!baseKey) return null;
                const pages = Array.from(parent.querySelectorAll('.page-list .simple-base-item.page-item'));
                const page = pages.indexOf(el) + 1;
                if (page < 1) return null;
                const key = VideoKey.withPage(baseKey, page);
                return {
                    el,
                    cid: key,
                    page,
                    base: VideoKey.base(key),
                    key,
                    title: (el.querySelector('.title-txt')?.textContent || el.querySelector('.title')?.getAttribute('title') || el.textContent || '').trim()
                };
            }
            if (el.matches('.video-pod__item[data-key], .bpx-player-ctrl-eplist-multi-menu-item[data-cid]')) {
                if (el.matches('.video-pod__list.section .video-pod__item[data-key]') && el.querySelector('.page-list .simple-base-item.page-item')) {
                    return null;
                }
                // 合集 data-key 已包含 BV 时无需为单个条目扫描整份合集。
                const directKey = VideoKey.fromText(el.getAttribute('data-key'));
                if (directKey) return {
                    el, cid: el.getAttribute('data-key'), key: directKey,
                    page: VideoKey.page(directKey), base: VideoKey.base(directKey),
                    title: (el.querySelector('.title-txt')?.textContent || el.querySelector('.title')?.getAttribute('title') || '').trim()
                };
                const items = EpisodeResolver.getItems();
                const cid = el.getAttribute('data-key') || el.getAttribute('data-cid');
                return items.find(item => item.cid === cid) || null;
            }
            if (el.matches('.action-list-item-wrap[data-key]')) {
                const key = VideoKey.fromText(el.getAttribute('data-key'));
                if (!key) return null;
                return {
                    el,
                    cid: `action-list:${key}`,
                    page: VideoKey.page(key),
                    base: VideoKey.base(key),
                    key,
                    title: (el.querySelector('.info .title')?.getAttribute('title') || el.querySelector('.info .title')?.textContent || el.textContent || '').trim()
                };
            }
            return null;
        }

        getRecordTagColorClass(record) {
            let tagColorClass = 'bvh-tag-visited';
            if (record.status === RECORD_STATUS.WATCHED && record.percent) {
                const p = parseInt(record.percent);
                if (!isNaN(p)) {
                    if (p < CONFIG.lowThreshold) tagColorClass = 'bvh-tag-low';
                    else if (p <= CONFIG.highThreshold) tagColorClass = 'bvh-tag-mid';
                    else tagColorClass = 'bvh-tag-high';
                }
            }
            return tagColorClass;
        }

        createEpisodeTag(record, compact = false) {
            const tagColorClass = this.getRecordTagColorClass(record);
            const tagEl = document.createElement('span');
            tagEl.className = `bvh-episode-tag ${tagColorClass}${compact ? ' bvh-episode-tag-grid' : ''}`;
            tagEl.textContent = TagStyle.text(record, 'episode', compact);
            tagEl.title = `${record.status}${record.percent || ''}${record.savedAt ? ` ${record.savedAt}` : ''}`;
            TagStyle.apply(tagEl, 'episode');
            return tagEl;
        }

        createPlaylistCoverTag(record, isSmall = false) {
            const tagText = TagStyle.text(record);
            const tagTitle = `${record.status}${record.percent || ''}${record.savedAt ? ` ${record.savedAt}` : ''}`;
            return UIComponent.createTag(tagText, tagTitle, `bvh-tag ${this.getRecordTagColorClass(record)}${isSmall ? ' bvh-tag-small' : ''} bvh-action-list-cover-tag`);
        }

        getPlaylistCoverTarget(el) {
            if (!el) return null;
            const cover = el.matches(ACTION_LIST_ITEM_SELECTOR)
                ? el.querySelector('.cover')
                : el.querySelector('.normal-base-item .cover');
            if (!cover) return null;
            const coverImg = cover.querySelector('.cover-img');
            if (coverImg && coverImg.tagName !== 'IMG' && coverImg.tagName !== 'PICTURE') {
                return coverImg;
            }
            return cover;
        }

        getRelatedKeysCached(bvBase) {
            if (!bvBase) return [];
            if (!this.relatedKeysCache.has(bvBase)) {
                this.relatedKeysCache.set(bvBase, StorageManager.getRelatedKeys(bvBase, { loadAll: true }));
            }
            return this.relatedKeysCache.get(bvBase) || [];
        }

        getPlaylistTagPlacement(el, { isGridItem = false, isPlayerMenuItem = false } = {}) {
            if (isGridItem || isPlayerMenuItem) {
                return { parent: el, beforeNode: null };
            }
            const row = el.matches('.simple-base-item')
                ? el
                : (el.querySelector('.single-p > .simple-base-item.normal')
                    || el.querySelector('.simple-base-item.normal')
                    || el);
            const anchor = row.querySelector(':scope > .stats')
                || row.querySelector(':scope > .stat-item.duration, :scope > .duration');
            if (anchor && anchor.parentNode === row) {
                return { parent: row, beforeNode: anchor };
            }
            const title = row.querySelector(':scope > .title');
            if (title) return { parent: title, beforeNode: null };
            return { parent: row, beforeNode: null };
        }

        processPlaylistItem(el) {
            const start = performance.now();
            const item = this.getPlaylistItemInfo(el);
            if (!item?.key) return;
            el._bvhLastVideoKey = item.key;

            let record = StorageManager.getRecord(item.key);
            const isActionListItem = el.matches(ACTION_LIST_ITEM_SELECTOR);
            const isCoverPlaylistItem = isActionListItem
                || (el.matches('.video-pod__item[data-key]') && !!el.querySelector('.normal-base-item'));
            const coverTarget = isCoverPlaylistItem ? this.getPlaylistCoverTarget(el) : null;
            const isGridItem = el.classList.contains('page') || !!el.closest('.video-pod__list.grid');
            const isPlayerMenuItem = el.matches('.bpx-player-ctrl-eplist-multi-menu-item');
            const placement = isCoverPlaylistItem ? null : this.getPlaylistTagPlacement(el, { isGridItem, isPlayerMenuItem });
            const signature = JSON.stringify([item.key, record?.status, record?.percent, record?.savedAt,
                CONFIG.showVisitedTag, CONFIG.tagOpacity, CONFIG.tagPosition, CONFIG.lowThreshold, CONFIG.highThreshold, isGridItem, isCoverPlaylistItem, TagStyle.signature()]);
            if (
                el._bvhEpisodeSignature === signature &&
                el._bvhEpisodeTag &&
                el.contains(el._bvhEpisodeTag) &&
                (isCoverPlaylistItem
                    ? (coverTarget && el._bvhEpisodeTag.parentNode === coverTarget)
                    : (!placement || (el._bvhEpisodeTag.parentNode === placement.parent && el._bvhEpisodeTag.nextElementSibling === placement.beforeNode)))
            ) return;
            el._bvhEpisodeSignature = null;
            el._bvhEpisodeTag = null;
            el.style.removeProperty('--bvh-episode-label-space');
            el.querySelectorAll('.bvh-episode-tag, .bvh-action-list-cover-tag').forEach(tag => tag.remove());
            if (!record) {
                Utils.logSlow('DOMWatcher.processPlaylistItem no-record', start, `key=${item.key} el=${Utils.describeElement(el)}`, 30, 'log');
                return;
            }
            if (record.status === RECORD_STATUS.VISITED && !CONFIG.showVisitedTag) {
                Utils.logSlow('DOMWatcher.processPlaylistItem hidden-visited', start, `key=${item.key}`, 30, 'log');
                return;
            }

            if (isCoverPlaylistItem) {
                const firstMedia = coverTarget?.querySelector('img, picture') || null;
                const hasCoverWrapper = !!coverTarget && coverTarget.classList.contains('cover-img');
                if (!coverTarget || (!hasCoverWrapper && !firstMedia)) {
                    if (!el._bvhActionListRetryCount) el._bvhActionListRetryCount = 0;
                    if (el._bvhActionListRetryCount < 5) {
                        el._bvhActionListRetryCount++;
                        Utils.log('DOMWatcher.processPlaylistItem retry playlist cover', `key=${item.key}`, `retry=${el._bvhActionListRetryCount}`);
                        setTimeout(() => this.enqueuePlaylistItems([el]), 600);
                    }
                    return;
                }
                el._bvhActionListRetryCount = 0;
                const rect = (firstMedia || coverTarget).getBoundingClientRect?.();
                const width = rect?.width || firstMedia?.width || 0;
                const height = rect?.height || firstMedia?.height || 0;
                const isSmall = (width > 0 && width < 83)
                    || (CONFIG.coverStyle === 'ring' && (!width || width < 160 || (height > 0 && height < 90)));
                const tagEl = this.createPlaylistCoverTag(record, isSmall);
                if (firstMedia?.parentNode === coverTarget) {
                    coverTarget.insertBefore(tagEl, firstMedia);
                } else {
                    coverTarget.insertBefore(tagEl, coverTarget.firstChild);
                }
                el._bvhEpisodeSignature = signature;
                el._bvhEpisodeTag = tagEl;
                Utils.logSlow('DOMWatcher.processPlaylistItem playlist-cover', start, `key=${item.key}`, 30, 'log');
                return;
            }

            const tagEl = this.createEpisodeTag(record, isGridItem);
            placement.parent.insertBefore(tagEl, placement.beforeNode);
            if (isPlayerMenuItem) {
                const size = parseFloat(tagEl.style.fontSize), padding = parseFloat(tagEl.style.paddingLeft);
                const width = tagEl.classList.contains('bvh-tag-ring') ? parseFloat(tagEl.style.width) : tagEl.textContent.length * size + padding * 2;
                el.style.setProperty('--bvh-episode-label-space', `${width + 20}px`);
            }
            el._bvhEpisodeSignature = signature;
            el._bvhEpisodeTag = tagEl;
            Utils.logSlow('DOMWatcher.processPlaylistItem', start, `key=${item.key} record=${record.status}${record.percent || ''}`, 30, 'log');
        }

        processLink(el) {
            const start = performance.now();
            if (this.isSkippedHeaderNode(el)) return;
            if (this.isHeaderPopoverNode(el) && !this.isHeaderPopoverVideoLink(el)) {
                if (el._bvhLastVideoKey) this.removeExistingMark(el);
                return;
            }

            // 合集播放列表项走专用处理（它们是 div 而非 a）
            if (el.matches && el.matches(PLAYLIST_ITEM_SELECTOR)) {
                return this.processPlaylistItem(el);
            }

            let bv = this.getVideoKeyFromLink(el);
            const isEndingRecommend = el.matches(ENDING_RECOMMEND_ITEM_SELECTOR);
            if (!bv) {
                if (isEndingRecommend) { this.removeExistingMark(el); el._bvhLastVideoKey = ''; }
                return;
            }
            let bvBase = VideoKey.base(bv);
            const isHeaderPopoverLink = this.isHeaderPopoverVideoLink(el);
            const headerPopoverCover = this.getHeaderPopoverCover(el);
            const existingVideoKey = el._bvhLastVideoKey;
            const isSameVideoKey = existingVideoKey === bv;
            if (!isSameVideoKey && MultiPageHistoryPreview.anchor === el) MultiPageHistoryPreview.hide();

            let record = StorageManager.getRecord(bv);
            const multiRecords = this.getRelatedKeysCached(bvBase);

            if (!record || (record.status === RECORD_STATUS.VISITED && !CONFIG.showVisitedTag)) {
                for (const key of multiRecords) {
                    const candidate = StorageManager.getRecord(key);
                    if (candidate && (CONFIG.showVisitedTag || candidate.status !== RECORD_STATUS.VISITED)) {
                        record = candidate; break;
                    }
                }
            }

            if (!record) {
                if (!isSameVideoKey || el.querySelector('.bvh-tag, .bvh-tag-small, .bvh-tag-big, .bvh-progress-bar')) {
                    this.removeExistingMark(el);
                }
                el._bvhLastVideoKey = bv;
                Utils.logSlow('DOMWatcher.processLink no-record', start, `key=${bv} el=${Utils.describeElement(el)}`, 30, 'log');
                return;
            }
            if (record.status === RECORD_STATUS.VISITED && !CONFIG.showVisitedTag) {
                this.removeExistingMark(el);
                el._bvhLastVideoKey = bv;
                Utils.logSlow('DOMWatcher.processLink hidden-visited', start, `key=${bv}`, 30, 'log');
                return;
            }

            const isMulti = multiRecords.length > 1 || multiRecords.some(key => VideoKey.page(key) > 1);
            if (!isMulti && el.dataset) delete el.dataset.bvhMultiBase;
            const tagText = isMulti ? "已记录 多P" : TagStyle.text(record);

            let tagTitle = record.savedAt || "";
            if (isMulti) {
                tagTitle = "";
                multiRecords.forEach(k => {
                    const v = StorageManager.getRecord(k);
                    if (v) {
                        const pMatch = k.match(/\?p=([0-9]+)/);
                        const pStr = pMatch ? `P${pMatch[1]}` : 'P1';
                        tagTitle += `${v.savedAt} ${pStr} ${v.status}${v.percent || ''}\n`;
                    }
                });
                tagTitle = tagTitle.trim();
            }

            const existingTags = el.querySelectorAll('.bvh-tag, .bvh-tag-small, .bvh-tag-big');
            const existingBars = el.querySelectorAll('.bvh-progress-bar');
            const signature = JSON.stringify([bv, tagText, tagTitle, record.percent, CONFIG.showProgressBar, CONFIG.tagPosition, CONFIG.tagOpacity, CONFIG.lowThreshold, CONFIG.highThreshold, TagStyle.signature()]);
            if (!CONFIG.showProgressBar && existingBars.length) {
                existingBars.forEach(bar => bar.remove?.());
                if (!existingBars[0].remove) this.removeExistingMark(el);
            }

            const endingCover = isEndingRecommend ? el.querySelector('.bpx-player-ending-related-item-img') : null;
            let img = endingCover || (headerPopoverCover
                ? (headerPopoverCover.querySelector('img') || headerPopoverCover.querySelector('picture'))
                : (el.querySelector('img') || el.querySelector('picture')));
            let isSmall = false;

            if (!img) {
                img = el.querySelector('.bili-dyn-card-video__cover .bili-awesome-img');
            }

            // 图片不在 <a> 内部时，向上查找最近的卡片容器中的封面图
            if (!img) {
                const card = el.closest('.video-page-card-small, .video-page-card, .bili-video-card, .video-card, .card-box');
                if (card) {
                    img = card.querySelector('img') || card.querySelector('picture') || card.querySelector('.b-img img');
                }
            }

            if (!img) {
                // 图片可能尚未懒加载完成，安排一次重试
                if (!el._bvhRetryCount) {
                    el._bvhRetryCount = 1;
                    Utils.log('DOMWatcher.processLink retry: image not ready', `key=${bv}`, `retry=${el._bvhRetryCount}`, Utils.describeElement(el));
                    setTimeout(() => this.processLink(el), 800);
                } else if (el._bvhRetryCount < 3) {
                    el._bvhRetryCount++;
                    Utils.log('DOMWatcher.processLink retry: image not ready', `key=${bv}`, `retry=${el._bvhRetryCount}`, Utils.describeElement(el));
                    setTimeout(() => this.processLink(el), 800);
                }
                return;
            }

            // 确保标签不会注入到头像图片上
            if (img.closest('.bili-avatar, .header-dynamic-avatar')) {
                Utils.logSlow('DOMWatcher.processLink skip avatar image', start, `key=${bv}`, 30, 'log');
                return;
            }

            if (img) {
                const rect = img.getBoundingClientRect();
                const width = rect.width || img.width;
                if (width > 0 && width < 83) isSmall = true;
                if (CONFIG.coverStyle === 'ring' && (headerPopoverCover || (width > 0 && width < 160) || (rect.height > 0 && rect.height < 90))) isSmall = true;
            }

            const markParent = headerPopoverCover || img.parentNode;
            let markBeforeNode = img;
            if (headerPopoverCover) {
                markBeforeNode = Array.from(headerPopoverCover.children).find(child => child === img || child.contains(img)) || headerPopoverCover.firstChild;
            }

            let tagColorClass = 'bvh-tag-visited';
            if (isMulti) {
                // 多P统一使用蓝色 (方案A)
                tagColorClass = 'bvh-tag-mid';
            } else if (record.status === RECORD_STATUS.WATCHED && record.percent) {
                const p = parseInt(record.percent);
                if (!isNaN(p)) {
                    if (p < CONFIG.lowThreshold) tagColorClass = 'bvh-tag-low';
                    else if (p <= CONFIG.highThreshold) tagColorClass = 'bvh-tag-mid';
                    else tagColorClass = 'bvh-tag-high';
                }
            }

            if (el._bvhSignature === signature && el._bvhMarkParent === markParent && el._bvhTag?.isConnected) return;
            const template = UIComponent.createTag(tagText, isMulti ? '' : tagTitle, `bvh-tag ${tagColorClass} ${isSmall ? 'bvh-tag-small' : ''}`);
            let tagEl = el._bvhTag;
            if (tagEl?.parentNode === markParent) {
                tagEl.className = template.className; tagEl.style.cssText = template.style.cssText;
                tagEl.replaceChildren(...template.childNodes); tagEl.title = isMulti ? '' : tagTitle;
            } else {
                this.removeExistingMark(el); tagEl?.remove(); tagEl = template;
                markParent.insertBefore(tagEl, markBeforeNode);
            }
            el._bvhTag = tagEl; el._bvhMarkParent = markParent; el._bvhSignature = signature;
            el._bvhBar?.remove(); el._bvhBar = null;
            el._bvhLastVideoKey = bv;
            if (isMulti && el.dataset) el.dataset.bvhMultiBase = bvBase;

            if (CONFIG.showProgressBar && record.percent && !isMulti && !tagEl.classList.contains('bvh-tag-ring')) {
                const barEl = UIComponent.createProgressBar(record.percent);
                el._bvhBar = barEl;
                const statsNode = el.querySelector('.bili-video-card__stats');
                if (!isHeaderPopoverLink && statsNode && el.children.length > 0) {
                    el.children[0].insertBefore(barEl, el.children[0].firstChild);
                } else {
                    markParent.insertBefore(barEl, markBeforeNode);
                }
            }
            Utils.logSlow('DOMWatcher.processLink', start, `key=${bv} record=${record.status}${record.percent || ''} multi=${isMulti} el=${Utils.describeElement(el)}`, 30, 'log');
        }
    }

    // --- 核心调度层 ---
    class AppController {
        constructor() {
            this.currentUrl = location.href;
            this.currentVideoKey = '';
            this.playerObserver = null;
            this.domWatcher = null;
            this._domStarted = false;
        }

        async start() {
            const done = Utils.debugTime('AppController.start');
            const currentVersion = typeof GM_info !== 'undefined' ? (GM_info.script?.version || 'unknown') : 'unknown';
            Utils.log(`Script started v${currentVersion}`, `url=${location.href}`, `readyState=${document.readyState}`, `debug=${CONFIG.debug}`);
            injectStyles();

            const initialKey = VideoKey.fromUrl(location.href);
            if (initialKey) UIComponent.showViewPanel({ status: '正在读取历史记录…', currentTime: '', percent: '', savedAt: '' }, initialKey);
            const storageStarted = performance.now();

            // 数据迁移（v1/v2 → v3 分片，仅首次执行）
            try { await StorageManager.initializeForKeys(initialKey ? [initialKey] : []); }
            catch (error) {
                Utils.error('历史存储初始化失败', error);
                if (initialKey) UIComponent.showViewPanel({ status: '历史读取失败，请刷新重试', currentTime: '', percent: '', savedAt: '' }, initialKey);
                UIComponent.toast('历史存储初始化失败，请重试刷新页面', 'error'); return;
            }
            Utils.log('启动历史读取完成', `耗时=${Math.round(performance.now() - storageStarted)}ms`, `提交数=${StorageManager._store.commits.size}`);

            StorageManager.startPresence().catch(error => Utils.warn('跨标签页状态登记失败', error));
            this.initMenuCommands();
            window.addEventListener('pagehide', event => { if (!event.persisted) { WebDavSync.stop(); StorageManager.dispose(); } });
            this.deferDomStart();
            // 备份按原版本条件恢复，不再阻塞当前视频界面与媒体监听。
            const restoreStarted = performance.now();
            StorageManager.restoreFromLocalStorage()
                .then(() => StorageManager.cleanupLocalStorageBackups())
                .catch(error => Utils.warn('启动备份恢复失败，已保留备份', error))
                .finally(() => Utils.log('启动备份恢复结束', `耗时=${Math.round(performance.now() - restoreStarted)}ms`));
            done('scheduled DOM start');
        }

        deferDomStart() {
            Utils.log('AppController.deferDomStart', `readyState=${document.readyState}`);
            const startWhenIdle = (reason) => {
                if (this._domStarted) return;
                Utils.log('DOM phase scheduled:', reason);
                const start = () => this.startDomPhase();
                if (typeof requestIdleCallback === 'function') {
                    requestIdleCallback(start, { timeout: DOM_IDLE_TIMEOUT });
                } else {
                    setTimeout(start, 0);
                }
            };

            const waitForHeader = () => {
                if (this._domStarted) return;
                Utils.log('AppController.waitForHeader start', `hasHeader=${!!document.querySelector(HEADER_SELECTOR)}`);

                let rootObserver = null;
                let headerObserver = null;
                let fallbackTimer = null;
                let settleTimer = null;
                const cleanup = () => {
                    if (rootObserver) rootObserver.disconnect();
                    if (headerObserver) headerObserver.disconnect();
                    if (fallbackTimer) clearTimeout(fallbackTimer);
                    if (settleTimer) clearTimeout(settleTimer);
                };
                const scheduleStart = (reason) => {
                    Utils.log('AppController.waitForHeader scheduleStart', reason);
                    cleanup();
                    startWhenIdle(reason);
                };
                const scheduleSettledStart = (reason) => {
                    if (settleTimer) clearTimeout(settleTimer);
                    Utils.log('AppController.waitForHeader scheduleSettledStart', reason);
                    settleTimer = setTimeout(() => {
                        scheduleStart(reason);
                    }, HEADER_SETTLE_DELAY);
                };
                const observeHeaderSettle = (header) => {
                    if (!header) return false;
                    Utils.log('AppController.waitForHeader observe header', Utils.describeElement(header));
                    if (rootObserver) {
                        rootObserver.disconnect();
                        rootObserver = null;
                    }
                    if (headerObserver) headerObserver.disconnect();
                    headerObserver = new MutationObserver(() => {
                        Utils.logEvery('headerMutationBatches', 10, 'header mutation observed');
                        scheduleSettledStart('header settled');
                    });
                    headerObserver.observe(header, { childList: true, subtree: true });
                    scheduleSettledStart('header ready and settled');
                    return true;
                };

                if (!observeHeaderSettle(document.querySelector(HEADER_SELECTOR))) {
                    Utils.log('AppController.waitForHeader observe document root for header');
                    rootObserver = new MutationObserver(() => {
                        observeHeaderSettle(document.querySelector(HEADER_SELECTOR));
                    });
                    rootObserver.observe(document.documentElement || document.body, { childList: true, subtree: true });
                }

                fallbackTimer = setTimeout(() => {
                    scheduleStart('header wait timeout');
                }, DOM_START_FALLBACK_DELAY);
            };

            const waitForPlayerSettled = (next) => {
                if (this._domStarted) return;
                if (!isVideoPageRoute()) { next(); return; }
                const findMedia = () => VideoPlayerObserver.findPlayerVideo();
                const initialMedia = findMedia();
                if (initialMedia && initialMedia.readyState >= 1) { next(); return; }
                Utils.log('AppController.waitForPlayerSettled waiting for video player');
                let settled = false;
                let boundMedia = null;
                const onMediaReady = () => finish('player media ready');
                const bindMedia = (media) => {
                    if (!media || media === boundMedia) return;
                    if (media.readyState >= 1) { finish('player media readyState>=1'); return; }
                    if (boundMedia) {
                        boundMedia.removeEventListener('loadedmetadata', onMediaReady);
                        boundMedia.removeEventListener('loadeddata', onMediaReady);
                        boundMedia.removeEventListener('canplay', onMediaReady);
                    }
                    boundMedia = media;
                    boundMedia.addEventListener('loadedmetadata', onMediaReady, { once: true });
                    boundMedia.addEventListener('loadeddata', onMediaReady, { once: true });
                    boundMedia.addEventListener('canplay', onMediaReady, { once: true });
                };
                const cleanup = () => {
                    observer.disconnect();
                    clearTimeout(timer);
                    window.removeEventListener('pagehide', onPageHide);
                    if (boundMedia) {
                        boundMedia.removeEventListener('loadedmetadata', onMediaReady);
                        boundMedia.removeEventListener('loadeddata', onMediaReady);
                        boundMedia.removeEventListener('canplay', onMediaReady);
                        boundMedia = null;
                    }
                };
                const finish = (reason) => {
                    if (settled) return;
                    settled = true;
                    cleanup();
                    Utils.log('AppController.waitForPlayerSettled complete:', reason);
                    next();
                };
                const onPageHide = event => { if (!event.persisted) cleanup(); };
                const observer = new MutationObserver(() => {
                    const media = findMedia();
                    if (media) bindMedia(media);
                });
                observer.observe(document.documentElement || document.body, { childList: true, subtree: true });
                const timer = setTimeout(() => finish('player wait timeout'), 5000);
                window.addEventListener('pagehide', onPageHide);
                if (initialMedia) bindMedia(initialMedia);
            };

            const ssrPendingSelector = '#app[data-server-rendered], #i_cecream[data-server-rendered]';
            const waitForPageReady = () => {
                // 播放记录和悬浮进度框只依赖 DOM 就绪，不等待页面接管或卡片扫描。
                this.checkAndInitVideoPage();
                const proceedAfterHydration = () => waitForPlayerSettled(waitForHeader);
                // SSR 顶栏也会长时间保持静止，不能据此判断 Vue 已完成接管。
                // 接管前修改选集/卡片会触发 hydration 回退，导致原生顶栏重复挂载或播放器容器黑屏。
                if (!document.querySelector(ssrPendingSelector)) { proceedAfterHydration(); return; }
                Utils.log('AppController.waitForPageReady waiting for SSR hydration');
                let doneHydration = false;
                const cleanup = () => {
                    observer.disconnect();
                    clearTimeout(fallbackTimer);
                    window.removeEventListener('pagehide', onPageHide);
                };
                const finishHydration = (reason) => {
                    if (doneHydration) return;
                    doneHydration = true;
                    cleanup();
                    Utils.log('AppController.waitForPageReady SSR gate complete:', reason);
                    proceedAfterHydration();
                };
                const onPageHide = event => { if (!event.persisted) cleanup(); };
                const observer = new MutationObserver(() => {
                    if (document.querySelector(ssrPendingSelector)) return;
                    finishHydration('hydrated');
                });
                observer.observe(document.documentElement || document.body, {
                    childList: true, subtree: true, attributes: true, attributeFilter: ['data-server-rendered']
                });
                const fallbackTimer = setTimeout(() => finishHydration('hydration timeout'), 5000);
                window.addEventListener('pagehide', onPageHide);
            };

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', waitForPageReady, { once: true });
            } else {
                waitForPageReady();
            }
        }

        startDomPhase() {
            if (this._domStarted) return;
            const done = Utils.debugTime('AppController.startDomPhase');
            this._domStarted = true;
            Utils.log('AppController.startDomPhase begin', `url=${location.href}`);

            this.checkFirstRun();

            // 显示迁移完成通知（等 B 站头部挂载后再写入自定义 UI）
            if (StorageManager._migrationCount > 0) {
                UIComponent.toast(`数据迁移完成：${StorageManager._migrationCount} 条记录已优化为分片存储`, 'success', 5000);
            }

            this.domWatcher = new DOMWatcher();
            this.domWatcher.scanExistingLinks();

            this.checkAndInitVideoPage();
            UIComponent.showQuickEntry();
            HistoryPageSync.refreshControl();
            this.hijackRouter();
            WebDavSync.start();
            done('initialized watchers/player/router');

            // 标签页切回时基于版本号判断是否需要同步（避免盲目全量刷新）
            document.addEventListener('visibilitychange', async () => {
                Utils.log('visibilitychange', document.visibilityState);
                if (document.visibilityState === 'visible') {
                    WebDavSync.check().catch(error => Utils.warn('云同步可见性检查失败', error));
                    const stale = await StorageManager._syncIfStale().catch(error => { Utils.warn('历史同步失败', error); return false; });
                    if (stale) {
                        StorageManager._notifyChange();
                    }
                }
            });
        }

        checkFirstRun() {
            const currentVersion = typeof GM_info !== 'undefined' ? (GM_info.script?.version || '2.1.0') : '2.1.0';
            const lastVersion = GM_getValue('bvh_last_version');
            Utils.log('AppController.checkFirstRun', `last=${lastVersion || 'none'}`, `current=${currentVersion}`);
            if (lastVersion !== currentVersion) {
                UIComponent.toast(`Bilibili视频观看历史记录 更新至 v${currentVersion}`, "success", 4000);
                GM_setValue('bvh_last_version', currentVersion);
            }
        }

        initMenuCommands() {
            if (typeof GM_registerMenuCommand === 'undefined') {
                Utils.warn('GM_registerMenuCommand unavailable');
                return;
            }
            Utils.log('AppController.initMenuCommands');

            GM_registerMenuCommand('打开设置与历史管理', () => {
                UIComponent.showManagerPanel({ activeTab: 'settings' });
            });
            GM_registerMenuCommand('打开云同步', () => UIComponent.showManagerPanel({ activeTab: 'cloud' }));

            GM_registerMenuCommand('导出历史记录', async () => {
                await StorageManager.initialize();
                const data = {};
                StorageManager.getAllRecords().forEach(({ key, record }) => data[key] = record);
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `bilibili-history-${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                URL.revokeObjectURL(url);
            });

            GM_registerMenuCommand('导出历史记录（CSV）', () => HistoryCSV.download().catch(error => UIComponent.toast('导出失败：' + error.message, 'error', 5000)));

            GM_registerMenuCommand('恢复面板默认位置', () => {
                FloatingEntry.resetPosition();
                UIComponent.toast('面板位置已恢复默认', 'success', 2000);
            });

            GM_registerMenuCommand('导入历史记录', () => {
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = '.json,.csv';
                input.onchange = async e => {
                    const file = e.target.files[0];
                    if (!file) return;
                    try {
                        const result = await StorageManager.importLocalFile(file);
                        UIComponent.toast(`成功导入 ${result.count} 条新记录 (跳过 ${result.skipCount} 条已有或重复记录)`, 'success', 4000);
                    } catch (err) {
                        UIComponent.addImportDiagnosticButton(UIComponent.toast(ImportDiagnostics.failureMessage(err), 'error', 15000));
                    }
                };
                input.click();
            });
        }

        getRouteVideoKey() {
            return VideoKey.fromUrl(location.href) || VideoKey.normalize(EpisodeResolver.getInitialState()?.bvid) || '';
        }

        async checkAndInitVideoPage() {
            const isVideoPage = isVideoPageRoute();
            const routeKey = this.getRouteVideoKey();
            const observerKey = this.playerObserver?.bvId ? VideoKey.normalize(this.playerObserver.bvId) : '';
            Utils.log('AppController.checkAndInitVideoPage', `isVideoPage=${!!isVideoPage}`, `routeKey=${routeKey || 'none'}`, `observerKey=${observerKey || 'none'}`, `url=${location.href}`, `stateBvid=${EpisodeResolver.getInitialState()?.bvid || 'none'}`, `manifestBvid=${EpisodeResolver.getPlayerManifest()?.bvid || 'none'}`);
            if (isVideoPage) {
                if (this.playerObserver && !this.playerObserver.destroyed && routeKey && observerKey === VideoKey.normalize(routeKey)) {
                    Utils.log('AppController.checkAndInitVideoPage skip: same video key');
                    this.currentVideoKey = routeKey;
                    return;
                }
                if (this.playerObserver) {
                    this.playerObserver.destroy();
                }
                const generation = this._videoInitGeneration = (this._videoInitGeneration || 0) + 1;
                try { await StorageManager.initializeForKeys(routeKey ? [routeKey] : []); }
                catch (error) { Utils.warn('当前视频历史读取失败', error); return; }
                if (generation !== this._videoInitGeneration || routeKey !== this.getRouteVideoKey()) return;
                this.currentVideoKey = routeKey;
                this.playerObserver = new VideoPlayerObserver(() => this.checkAndInitVideoPage());
                this.playerObserver.init();
            } else if (this.playerObserver) {
                Utils.log('AppController.checkAndInitVideoPage destroy: leave video page');
                this.playerObserver.destroy();
                this.playerObserver = null;
                this.currentVideoKey = '';
            }
        }

        hijackRouter() {
            if (this._routerBound) return;
            this._routerBound = true;
            let routeCheckScheduled = false;
            const handleRouteChange = () => {
                routeCheckScheduled = false;
                if (this.currentUrl === location.href) return;
                // 追加追踪参数不改变视频身份，保留媒体绑定和正在进行的保存。
                const prevKey = this.playerObserver?.bvId ? VideoKey.normalize(this.playerObserver.bvId) : '';
                const routeKey = this.getRouteVideoKey();
                const normalizedRouteKey = routeKey ? VideoKey.normalize(routeKey) : '';
                if (VideoKey.base(routeKey) !== EpisodeResolver.documentBase) EpisodeResolver.documentBase = '';
                if (!isVideoPageRoute() || !normalizedRouteKey || prevKey !== normalizedRouteKey) {
                    this.playerObserver?.destroy(); this.playerObserver = null;
                }
                this.currentUrl = location.href;
                Utils.log('Route changed:', this.currentUrl);
                // 跨视频或显式分 P 切换时立即接管播放会话，避免 500ms 盲窗错过 loadedmetadata。
                const initNow = isVideoPageRoute() && normalizedRouteKey
                    && (!prevKey || VideoKey.base(normalizedRouteKey) !== VideoKey.base(prevKey) || VideoKey.page(normalizedRouteKey) > 1);
                if (initNow) {
                    this.checkAndInitVideoPage();
                }
                setTimeout(() => {
                    const done = Utils.debugTime('AppController.locationchange delayed refresh');
                    if (!initNow) this.checkAndInitVideoPage();
                    UIComponent.showQuickEntry();
                    HistoryPageSync.refreshControl();
                    if (this.domWatcher) {
                        this.domWatcher.refreshForRoute();
                    }
                    done(`url=${location.href}`);
                }, 500);
            };
            const scheduleRouteCheck = () => {
                if (routeCheckScheduled) return;
                routeCheckScheduled = true;
                if (typeof queueMicrotask === 'function') queueMicrotask(handleRouteChange);
                else setTimeout(handleRouteChange, 0);
            };

            if (window.navigation && typeof window.navigation.addEventListener === 'function') {
                Utils.log('AppController.hijackRouter bind Navigation API');
                window.navigation.addEventListener('currententrychange', scheduleRouteCheck);
                window.navigation.addEventListener('navigatesuccess', scheduleRouteCheck);
            } else {
                const callbacks = history.pushState.__bvhCallbacks ||= new Set();
                callbacks.add(scheduleRouteCheck);
                if (!history.pushState.__bvh_patched) {
                    Utils.log('AppController.hijackRouter wrap history methods (internal callbacks only)');
                    const originalPushState = history.pushState;
                    const originalReplaceState = history.replaceState;
                    const notifyInternal = () => {
                        for (const cb of callbacks) {
                            try { cb(); } catch (error) { Utils.warn('路由回调执行异常', error); }
                        }
                    };
                    history.pushState = function (...args) {
                        try { return originalPushState.apply(this, args); }
                        finally { notifyInternal(); }
                    };
                    history.replaceState = function (...args) {
                        try { return originalReplaceState.apply(this, args); }
                        finally { notifyInternal(); }
                    };
                    history.pushState.__bvhCallbacks = callbacks;
                    history.pushState.__bvh_patched = true;
                }
            }

            window.addEventListener('popstate', scheduleRouteCheck);
            window.addEventListener('hashchange', scheduleRouteCheck);
        }
    }

    // --- 启动 ---
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            const app = new AppController();
            app.start();
        });
    } else {
        const app = new AppController();
        app.start();
    }

})();
